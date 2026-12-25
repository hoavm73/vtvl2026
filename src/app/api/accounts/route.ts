import { NextRequest, NextResponse } from 'next/server';
import {
  syncAccountsFromSupabase,
  getUserAccountByEmail,
  upsertUserAccount,
  stripAccountSensitiveFields,
  UserAccountRecord,
  UserRole
} from '@/services/storage/server-account-store';
import {
  getServerAdminAuth,
  isVerifiedAdminAccount,
  generateAdminToken,
  setServerAdminCookie
} from '@/services/storage/server-admin-auth';
import {
  getCallerSession,
  generateUserSessionToken,
  setUserSessionCookie,
  USER_SESSION_COOKIE_NAME,
  DEFAULT_SESSION_TTL_HOURS,
  DEFAULT_SESSION_MAX_AGE_SECONDS
} from '@/services/storage/server-auth-guard';
import { normalizeEmail } from '@/services/storage/server-workbook-store';
import { BGH_ACCOUNT_EMAILS } from '@/configs/hcmute-units';

function extractBearer(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization') || '';
  return authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : null;
}

function sanitizeClientAccount(account: UserAccountRecord, isAdmin: boolean): UserAccountRecord {
  const clean = stripAccountSensitiveFields(account);
  if (clean.role === 'admin' && !isAdmin) {
    return { ...clean, role: 'staff' };
  }
  return clean;
}

export async function GET(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }

  const requestedEmail = normalizeEmail(req.nextUrl.searchParams.get('email') || caller.email);
  await syncAccountsFromSupabase();
  const rawAccount = getUserAccountByEmail(requestedEmail);

  if (!rawAccount) {
    return NextResponse.json({ account: null, isAdmin: false });
  }

  // IDOR Protection: Chỉ Admin hoặc Lãnh đạo đơn vị được xem hồ sơ người khác
  if (!caller.isAdmin && requestedEmail !== caller.email) {
    if (!caller.isUnitLeader || rawAccount.unitCode !== caller.unitCode) {
      return NextResponse.json(
        { error: 'Bạn không có quyền xem thông tin tài khoản này.', code: 'FORBIDDEN' },
        { status: 403 }
      );
    }
  }

  const account = sanitizeClientAccount(rawAccount, caller.isAdmin);
  return NextResponse.json({ account, isAdmin: caller.isAdmin });
}

export async function POST(req: NextRequest) {
  try {
    const caller = await getCallerSession(req);
    const body = await req.json();
    const email = normalizeEmail(body.email || (caller.isAuthenticated ? caller.email : ''));
    if (!email) {
      return NextResponse.json({ error: 'Email công vụ không hợp lệ.' }, { status: 400 });
    }

    if (caller.isAuthenticated && !caller.isAdmin && email !== caller.email) {
      return NextResponse.json(
        { error: 'Bạn không có quyền thao tác trên tài khoản khác.', code: 'FORBIDDEN_IDOR' },
        { status: 403 }
      );
    }

    await syncAccountsFromSupabase(true);
    const existing = getUserAccountByEmail(email);
    const cookieAdmin = await getServerAdminAuth();
    const bearer = extractBearer(req);
    const verifiedGoogleAdmin = bearer ? await isVerifiedAdminAccount(email, bearer) : false;
    const isExplicitAdmin = email === 'tcns@hcmute.edu.vn' || existing?.role === 'admin' || body.role === 'admin';
    const isAdmin = isExplicitAdmin && (cookieAdmin || verifiedGoogleAdmin || caller.isAdmin);

    if (body.role === 'admin' && !isAdmin) {
      return NextResponse.json(
        { error: 'Chỉ Quản trị viên hệ thống mới có quyền thiết lập vai trò Quản trị.' },
        { status: 403 }
      );
    }

    const hasExistingAssignment = Boolean(
      existing?.hasSelectedUnit ||
      existing?.role === 'unit_leader' ||
      existing?.role === 'admin' ||
      existing?.role === 'bgh' ||
      BGH_ACCOUNT_EMAILS.has(email) ||
      (Boolean(existing?.unitCode) && existing?.unitCode !== 'CNTT' && existing?.unitCode !== 'FIT')
    );
    const isTcns = email === 'tcns@hcmute.edu.vn';
    const targetUnitCode = isTcns ? 'TCNS' : (hasExistingAssignment ? existing!.unitCode : (body.unitCode || existing?.unitCode || 'CNTT'));
    const targetTitle = hasExistingAssignment ? existing!.title : (body.title || existing?.title);
    const targetRole = hasExistingAssignment ? existing!.role : undefined;
    const targetHasSelectedUnit = hasExistingAssignment
      ? true
      : (body.hasSelectedUnit !== undefined ? Boolean(body.hasSelectedUnit) : false);

    const rawAccount = await upsertUserAccount({
      email,
      displayName: body.displayName || existing?.displayName,
      unitCode: targetUnitCode,
      title: targetTitle,
      avatarUrl: body.avatarUrl || existing?.avatarUrl,
      authProvider: body.authProvider === 'google' ? 'google' : (existing?.authProvider || 'email'),
      role: targetRole,
      hasSelectedUnit: targetHasSelectedUnit
    });

    if (verifiedGoogleAdmin && !cookieAdmin) {
      await setServerAdminCookie(generateAdminToken());
    }

    const sessionToken = generateUserSessionToken({
      email: rawAccount.email,
      role: rawAccount.role,
      unitCode: rawAccount.unitCode,
      ttlHours: DEFAULT_SESSION_TTL_HOURS
    });
    await setUserSessionCookie(sessionToken);

    const account = sanitizeClientAccount(rawAccount, isAdmin);
    const res = NextResponse.json({ account, isAdmin, sessionToken });
    res.cookies.set(USER_SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: DEFAULT_SESSION_MAX_AGE_SECONDS
    });
    return res;
  } catch (err: unknown) {
    const errorObj = err as { code?: string; status?: number };
    if (errorObj?.code === 'SUPABASE_NOT_CONFIGURED' || errorObj?.status === 503) {
      return NextResponse.json(
        { error: 'Dịch vụ CSDL máy chủ chưa được cấu hình.', code: 'SUPABASE_NOT_CONFIGURED' },
        { status: 503 }
      );
    }
    if (errorObj?.code === 'DB_ERROR' || errorObj?.code === 'PERSISTENCE_FAILED') {
      return NextResponse.json(
        { error: 'Không thể đồng bộ tài khoản lên CSDL máy chủ.', code: 'PERSISTENCE_FAILED' },
        { status: 502 }
      );
    }
    return NextResponse.json({ error: 'Không thể đồng bộ tài khoản người dùng.' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const caller = await getCallerSession(req);
    const body = await req.json();
    const email = normalizeEmail(body.email || (caller.isAuthenticated ? caller.email : ''));
    if (!email) {
      return NextResponse.json({ error: 'Email công vụ không hợp lệ.' }, { status: 400 });
    }

    if (caller.isAuthenticated && !caller.isAdmin && email !== caller.email) {
      return NextResponse.json(
        { error: 'Bạn không có quyền sửa thông tin của tài khoản khác.', code: 'FORBIDDEN_IDOR' },
        { status: 403 }
      );
    }

    await syncAccountsFromSupabase(true);
    const existing = getUserAccountByEmail(email);
    const bearer = extractBearer(req);
    const isAdmin = caller.isAdmin || (await getServerAdminAuth(email, bearer));

    if (existing?.status === 'suspended' && !isAdmin) {
      return NextResponse.json(
        { error: 'Tài khoản đang tạm khóa, không thể tự cập nhật hồ sơ.' },
        { status: 403 }
      );
    }

    const isFirstTimeOnboarding = !existing || !existing.hasSelectedUnit;
    const requestedRole = body.role as UserRole | undefined;

    if ((requestedRole === 'admin' || requestedRole === 'bgh') && !isAdmin && email !== 'tcns@hcmute.edu.vn' && !(requestedRole === 'bgh' && BGH_ACCOUNT_EMAILS.has(email))) {
      return NextResponse.json(
        { error: 'Chỉ Quản trị viên hệ thống mới có quyền thiết lập vai trò Quản trị hoặc Ban Giám hiệu.' },
        { status: 403 }
      );
    }

    if (requestedRole && !isAdmin && !isFirstTimeOnboarding && requestedRole !== existing?.role) {
      return NextResponse.json(
        { error: 'Chỉ Quản trị viên hệ thống mới có quyền thay đổi vai trò sau khi đã xác nhận.' },
        { status: 403 }
      );
    }

    const targetUnitCode = email === 'tcns@hcmute.edu.vn' ? 'TCNS' : (body.unitCode || existing?.unitCode);
    const targetHasSelectedUnit = body.hasSelectedUnit !== undefined
      ? Boolean(body.hasSelectedUnit)
      : (Boolean(body.unitCode) || Boolean(existing?.hasSelectedUnit));

    const canChangeRole = isAdmin || isFirstTimeOnboarding || email === 'tcns@hcmute.edu.vn';
    const effectiveRole = canChangeRole && requestedRole ? requestedRole : existing?.role;

    const rawAccount = await upsertUserAccount(
      {
        email,
        displayName: body.displayName || existing?.displayName,
        unitCode: targetUnitCode,
        title: body.title || existing?.title,
        avatarUrl: body.avatarUrl || existing?.avatarUrl,
        role: effectiveRole,
        hasSelectedUnit: targetHasSelectedUnit
      },
      canChangeRole && Boolean(requestedRole)
    );

    const sessionToken = generateUserSessionToken({
      email: rawAccount.email,
      role: rawAccount.role,
      unitCode: rawAccount.unitCode,
      ttlHours: DEFAULT_SESSION_TTL_HOURS
    });
    await setUserSessionCookie(sessionToken);

    const account = sanitizeClientAccount(rawAccount, isAdmin);
    const res = NextResponse.json({ account, isAdmin, sessionToken });
    res.cookies.set(USER_SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: DEFAULT_SESSION_MAX_AGE_SECONDS
    });
    return res;
  } catch (err: unknown) {
    const errorObj = err as { code?: string; status?: number };
    if (errorObj?.code === 'SUPABASE_NOT_CONFIGURED' || errorObj?.status === 503) {
      return NextResponse.json(
        { error: 'Dịch vụ CSDL máy chủ chưa được cấu hình.', code: 'SUPABASE_NOT_CONFIGURED' },
        { status: 503 }
      );
    }
    if (errorObj?.code === 'DB_ERROR' || errorObj?.code === 'PERSISTENCE_FAILED') {
      return NextResponse.json(
        { error: 'Lỗi cập nhật CSDL máy chủ.', code: 'PERSISTENCE_FAILED' },
        { status: 502 }
      );
    }
    return NextResponse.json({ error: 'Không thể cập nhật thông tin tài khoản.' }, { status: 400 });
  }
}
