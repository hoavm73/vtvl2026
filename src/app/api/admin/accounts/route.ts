import { NextRequest, NextResponse } from 'next/server';
import {
  syncAccountsFromSupabase,
  getAllUserAccounts,
  getUserAccountByEmail,
  upsertUserAccount,
  updateUserAccountRole,
  deleteUserAccount,
  UserRole
} from '@/services/storage/server-account-store';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { syncUnitsFromSupabase } from '@/services/storage/server-unit-store';
import { getActiveHcmuteUnits, BGH_ACCOUNT_EMAILS } from '@/configs/hcmute-units';
import { hashAccountPassword, stripAccountSensitiveFields } from '@/services/storage/account-crypto';
import { appendAuditLog, persistAuditLogToSupabase } from '@/services/storage/server-audit-store';
import { normalizeEmail } from '@/services/storage/server-workbook-store';

export async function GET(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập để quản lý tài khoản.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (caller.isSuspended) {
    return NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });
  }
  if (caller.isStaff || caller.isBgh) {
    return NextResponse.json({ error: 'Tài khoản của bạn không có quyền truy cập trang quản trị tài khoản.', code: 'FORBIDDEN_STAFF_ADMIN' }, { status: 403 });
  }

  try {
    await Promise.all([
      syncUnitsFromSupabase().catch(() => {}),
      syncAccountsFromSupabase(true)
    ]);
    const activeCodes = new Set(getActiveHcmuteUnits().map((u) => u.code.toUpperCase()));
    let accounts = getAllUserAccounts().filter(
      (a) => a.role === 'admin' || a.role === 'bgh' || BGH_ACCOUNT_EMAILS.has(a.email.toLowerCase()) || activeCodes.has(a.unitCode.toUpperCase())
    );
    // Lãnh đạo đơn vị chỉ xem danh sách tài khoản thuộc đơn vị mình
    if (!caller.isAdmin) {
      accounts = accounts.filter((a) => a.unitCode.toUpperCase() === caller.unitCode.toUpperCase());
    }
    return NextResponse.json({ accounts, total: accounts.length });
  } catch (err: unknown) {
    const errorObj = err as { code?: string; status?: number };
    if (errorObj?.code === 'SUPABASE_NOT_CONFIGURED' || errorObj?.status === 503) {
      return NextResponse.json({ error: 'Dịch vụ CSDL máy chủ chưa được cấu hình.', code: 'SUPABASE_NOT_CONFIGURED' }, { status: 503 });
    }
    return NextResponse.json({ error: 'Không thể đồng bộ danh sách tài khoản từ CSDL máy chủ.', code: 'PERSISTENCE_FAILED' }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (caller.isSuspended) {
    return NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });
  }
  if (caller.isStaff || caller.isBgh) {
    return NextResponse.json({ error: 'Tài khoản của bạn không có quyền tạo tài khoản.', code: 'FORBIDDEN_STAFF_ADMIN' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const email = normalizeEmail(body.email || '');
    if (!email) return NextResponse.json({ error: 'Email công vụ không hợp lệ.' }, { status: 400 });

    const existing = getUserAccountByEmail(email);

    // Ràng buộc bảo mật Lãnh đạo đơn vị
    if (!caller.isAdmin) {
      const targetUnit = String(body.unitCode || caller.unitCode).toUpperCase();
      if (targetUnit !== caller.unitCode.toUpperCase()) {
        return NextResponse.json({ error: 'Lãnh đạo đơn vị chỉ có quyền tạo tài khoản trong đơn vị mình.', code: 'FORBIDDEN_CROSS_UNIT' }, { status: 403 });
      }
      if (body.role === 'admin' || body.role === 'bgh') {
        return NextResponse.json({ error: 'Lãnh đạo đơn vị không thể cấp quyền Quản trị viên hoặc Ban Giám hiệu.', code: 'FORBIDDEN_GRANT_ADMIN' }, { status: 403 });
      }
      if (existing && (existing.role === 'admin' || existing.role === 'bgh' || existing.email === 'tcns@hcmute.edu.vn')) {
        return NextResponse.json({ error: 'Lãnh đạo đơn vị không thể sửa tài khoản Quản trị viên hoặc Ban Giám hiệu.', code: 'FORBIDDEN_EDIT_ADMIN' }, { status: 403 });
      }
    }

    const rawPassword = typeof body.password === 'string' ? body.password.trim() : '';
    if (rawPassword && !caller.isAdmin) {
      return NextResponse.json({ error: 'Chỉ Quản trị viên (Admin) mới được phép đặt mật khẩu cho tài khoản.', code: 'FORBIDDEN_PASSWORD_ADMIN_ONLY' }, { status: 403 });
    }
    if (rawPassword && rawPassword.length < 8) {
      return NextResponse.json({ error: 'Mật khẩu phải có tối thiểu 8 ký tự.', code: 'INVALID_PASSWORD' }, { status: 400 });
    }

    const assignedUnit = caller.isAdmin ? (body.unitCode || existing?.unitCode || 'TCNS') : caller.unitCode;
    const assignedRole = caller.isAdmin ? (body.role as UserRole || 'staff') : (body.role === 'unit_leader' ? 'unit_leader' : 'staff');

    const account = await upsertUserAccount(
      {
        email,
        displayName: body.displayName,
        unitCode: assignedUnit,
        title: body.title,
        role: assignedRole,
        authProvider: body.authProvider === 'google' ? 'google' : 'email',
        status: body.status === 'suspended' ? 'suspended' : 'active',
        hasSelectedUnit: true,
        ...(rawPassword ? { passwordHash: hashAccountPassword(rawPassword) } : {})
      },
      true
    );

    const audit = appendAuditLog({
      unitCode: account.unitCode,
      unitName: account.unitNameVi,
      action: 'THAY_ĐỔI_TÀI_KHOẢN',
      targetId: account.email,
      targetEntity: 'user_accounts',
      details: `Tạo/cập nhật tài khoản ${account.email} (${account.displayName}) - Vai trò: ${account.role}${rawPassword ? ' (đã cấp mật khẩu)' : ''}`,
      actorEmail: caller.email,
      actorRole: caller.role,
      oldValues: existing ? { role: existing.role, unitCode: existing.unitCode, status: existing.status } : null,
      newValues: { role: account.role, unitCode: account.unitCode, status: account.status }
    });
    await persistAuditLogToSupabase(audit);

    return NextResponse.json({ account: stripAccountSensitiveFields(account) });
  } catch (err: unknown) {
    const errorObj = err as { code?: string; status?: number };
    if (errorObj?.code === 'SUPABASE_NOT_CONFIGURED' || errorObj?.status === 503) {
      return NextResponse.json({ error: 'Dịch vụ CSDL máy chủ chưa được cấu hình.', code: 'SUPABASE_NOT_CONFIGURED' }, { status: 503 });
    }
    return NextResponse.json({ error: 'Không thể lưu tài khoản.' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (caller.isSuspended) {
    return NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });
  }
  if (caller.isStaff || caller.isBgh) {
    return NextResponse.json({ error: 'Tài khoản của bạn không có quyền thay đổi phân quyền tài khoản.', code: 'FORBIDDEN_STAFF_ADMIN' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const email = normalizeEmail(body.email || '');
    const role = body.role as UserRole;
    if (!email) return NextResponse.json({ error: 'Thiếu email tài khoản cần cập nhật.' }, { status: 400 });

    const existing = getUserAccountByEmail(email);
    if (!existing) return NextResponse.json({ error: 'Không tìm thấy tài khoản.', code: 'ACCOUNT_NOT_FOUND' }, { status: 404 });

    // Ràng buộc bảo mật Lãnh đạo đơn vị
    if (!caller.isAdmin) {
      if (existing.unitCode.toUpperCase() !== caller.unitCode.toUpperCase()) {
        return NextResponse.json({ error: 'Lãnh đạo đơn vị chỉ có quyền quản lý tài khoản thuộc đơn vị mình.', code: 'FORBIDDEN_CROSS_UNIT' }, { status: 403 });
      }
      if (existing.role === 'admin' || existing.role === 'bgh' || existing.email === 'tcns@hcmute.edu.vn') {
        return NextResponse.json({ error: 'Lãnh đạo đơn vị không thể sửa hoặc khóa tài khoản Quản trị viên hoặc Ban Giám hiệu.', code: 'FORBIDDEN_EDIT_ADMIN' }, { status: 403 });
      }
      if (role === 'admin' || role === 'bgh') {
        return NextResponse.json({ error: 'Lãnh đạo đơn vị không thể cấp quyền Quản trị viên hoặc Ban Giám hiệu.', code: 'FORBIDDEN_GRANT_ADMIN' }, { status: 403 });
      }
      if (body.unitCode && body.unitCode.toUpperCase() !== caller.unitCode.toUpperCase()) {
        return NextResponse.json({ error: 'Lãnh đạo đơn vị không thể chuyển tài khoản sang đơn vị khác.', code: 'FORBIDDEN_CHANGE_UNIT' }, { status: 403 });
      }
    }

    const rawPassword = typeof body.password === 'string' ? body.password.trim() : '';
    if (rawPassword && !caller.isAdmin) {
      return NextResponse.json({ error: 'Chỉ Quản trị viên (Admin) mới được phép đặt lại mật khẩu.', code: 'FORBIDDEN_PASSWORD_ADMIN_ONLY' }, { status: 403 });
    }
    if (rawPassword && rawPassword.length < 8) {
      return NextResponse.json({ error: 'Mật khẩu phải có tối thiểu 8 ký tự.', code: 'INVALID_PASSWORD' }, { status: 400 });
    }

    const assignedRole = caller.isAdmin ? (role || existing.role) : (role === 'unit_leader' ? 'unit_leader' : 'staff');
    const assignedUnit = caller.isAdmin ? (body.unitCode || existing.unitCode) : caller.unitCode;

    const updated = await updateUserAccountRole(email, assignedRole, {
      unitCode: assignedUnit,
      title: body.title,
      displayName: body.displayName,
      status: body.status,
      hasSelectedUnit: true,
      ...(rawPassword ? { passwordHash: hashAccountPassword(rawPassword) } : {})
    });

    if (!updated) return NextResponse.json({ error: 'Cập nhật phân quyền không thành công.' }, { status: 400 });

    const audit = appendAuditLog({
      unitCode: updated.unitCode,
      unitName: updated.unitNameVi,
      action: rawPassword ? 'ĐẶT_MẬT_KHẨU_TÀI_KHOẢN' : 'THAY_ĐỔI_TÀI_KHOẢN',
      targetId: updated.email,
      targetEntity: 'user_accounts',
      details: rawPassword
        ? `Quản trị viên đặt mật khẩu đăng nhập cho tài khoản ${updated.email}`
        : `Cập nhật phân quyền tài khoản ${updated.email} - Vai trò: ${updated.role}`,
      actorEmail: caller.email,
      actorRole: caller.role,
      oldValues: { role: existing.role, unitCode: existing.unitCode, status: existing.status },
      newValues: { role: updated.role, unitCode: updated.unitCode, status: updated.status }
    });
    await persistAuditLogToSupabase(audit);

    return NextResponse.json({ account: stripAccountSensitiveFields(updated) });
  } catch (err: unknown) {
    const errorObj = err as { code?: string; status?: number };
    if (errorObj?.code === 'SUPABASE_NOT_CONFIGURED' || errorObj?.status === 503) {
      return NextResponse.json({ error: 'Dịch vụ CSDL máy chủ chưa được cấu hình.', code: 'SUPABASE_NOT_CONFIGURED' }, { status: 503 });
    }
    return NextResponse.json({ error: 'Lỗi khi cập nhật phân quyền tài khoản.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (caller.isSuspended) {
    return NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });
  }
  if (caller.isStaff || caller.isBgh) {
    return NextResponse.json({ error: 'Tài khoản của bạn không có quyền xóa tài khoản.', code: 'FORBIDDEN_STAFF_ADMIN' }, { status: 403 });
  }

  const email = normalizeEmail(req.nextUrl.searchParams.get('email') || '');
  if (!email) return NextResponse.json({ error: 'Thiếu email tài khoản cần xóa.' }, { status: 400 });
  if (email === 'tcns@hcmute.edu.vn') {
    return NextResponse.json({ error: 'Không thể xóa tài khoản quản trị gốc TCNS.' }, { status: 400 });
  }

  const existing = getUserAccountByEmail(email);
  if (!caller.isAdmin && existing) {
    if (existing.unitCode.toUpperCase() !== caller.unitCode.toUpperCase()) {
      return NextResponse.json({ error: 'Lãnh đạo đơn vị chỉ có quyền xóa tài khoản thuộc đơn vị mình.', code: 'FORBIDDEN_CROSS_UNIT' }, { status: 403 });
    }
    if (existing.role === 'admin' || existing.role === 'bgh') {
      return NextResponse.json({ error: 'Lãnh đạo đơn vị không thể xóa tài khoản Quản trị viên hoặc Ban Giám hiệu.', code: 'FORBIDDEN_DELETE_ADMIN' }, { status: 403 });
    }
  }

  try {
    const ok = await deleteUserAccount(email);
    appendAuditLog({
      unitCode: existing?.unitCode || caller.unitCode,
      unitName: existing?.unitNameVi || caller.unitCode,
      action: 'THAY_ĐỔI_TÀI_KHOẢN',
      details: `Xóa tài khoản ${email}`,
      actorEmail: caller.email,
      actorRole: caller.role
    });
    return NextResponse.json({ success: ok });
  } catch (err: unknown) {
    const errorObj = err as { code?: string; status?: number };
    if (errorObj?.code === 'SUPABASE_NOT_CONFIGURED' || errorObj?.status === 503) {
      return NextResponse.json({ error: 'Dịch vụ CSDL máy chủ chưa được cấu hình.', code: 'SUPABASE_NOT_CONFIGURED' }, { status: 503 });
    }
    return NextResponse.json({ error: 'Xóa tài khoản trên CSDL máy chủ thất bại.', code: 'PERSISTENCE_FAILED' }, { status: 502 });
  }
}

