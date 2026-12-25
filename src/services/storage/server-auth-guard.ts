import { cookies } from 'next/headers';
import crypto from 'crypto';
import {
  getUserAccountByEmail,
  syncAccountsFromSupabase,
  UserRole
} from './server-account-store';
import {
  verifyAdminToken,
  verifySupabaseAccessTokenEmail,
  normalizeTokenExpirationMs
} from './server-admin-auth';
import { normalizeEmail } from './server-workbook-store';
import { getAuthSecret, safeCompareSignature } from './account-crypto';
import { recordUserLastSeen } from './active-presence-tracker';

export const USER_SESSION_COOKIE_NAME = 'hcmute_vtvl_session_token';
export const ADMIN_COOKIE_NAME = 'hcmute_vtvl_admin_token_v2';
export const DEFAULT_SESSION_TTL_HOURS = 168;
export const DEFAULT_SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export interface UserSessionPayload {
  email: string;
  role: UserRole;
  unitCode: string;
  issuedAt: string;
  expiresAt: number;
}

export interface CallerAuthContext {
  isAuthenticated: boolean;
  isSuspended: boolean;
  email: string;
  role: UserRole;
  unitCode: string;
  isAdmin: boolean;
  isBgh: boolean;
  isUnitLeader: boolean;
  isStaff: boolean;
}

export function generateUserSessionToken(payload: {
  email: string;
  role: UserRole;
  unitCode: string;
  ttlHours?: number;
}): string {
  const normEmail = normalizeEmail(payload.email);
  const ttl = payload.ttlHours || DEFAULT_SESSION_TTL_HOURS;
  const data: UserSessionPayload = {
    email: normEmail,
    role: payload.role,
    unitCode: payload.unitCode.toUpperCase(),
    issuedAt: new Date().toISOString(),
    expiresAt: Date.now() + ttl * 60 * 60 * 1000
  };
  const secret = getAuthSecret();
  const body = Buffer.from(JSON.stringify(data)).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${signature}`;
}

export function verifyUserSessionToken(token: string): UserSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [body, signature] = parts;
  const secret = getAuthSecret();
  const expectedSig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  if (!safeCompareSignature(signature, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const payload = parsed as Record<string, unknown>;
    if (typeof payload.email !== 'string' || !payload.email.includes('@')) return null;
    if (payload.role !== 'admin' && payload.role !== 'bgh' && payload.role !== 'unit_leader' && payload.role !== 'staff') return null;
    if (typeof payload.unitCode !== 'string' || !payload.unitCode.trim()) return null;

    const nowMs = Date.now();
    const expTime = normalizeTokenExpirationMs(payload, nowMs);
    if (expTime === null || nowMs >= expTime) return null;

    return {
      email: normalizeEmail(payload.email),
      role: payload.role,
      unitCode: payload.unitCode.trim().toUpperCase(),
      issuedAt: typeof payload.issuedAt === 'string' ? payload.issuedAt : new Date(nowMs).toISOString(),
      expiresAt: expTime
    };
  } catch {
    return null;
  }
}

export async function setUserSessionCookie(
  token: string,
  maxAge = DEFAULT_SESSION_MAX_AGE_SECONDS
): Promise<void> {
  try {
    const cookieStore = await cookies();
    cookieStore.set(USER_SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge
    });
  } catch { /* ignore */ }
}

export async function clearUserSessionCookie(): Promise<void> {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(USER_SESSION_COOKIE_NAME);
  } catch { /* ignore */ }
}

function extractBearer(req?: Request | null): string | null {
  if (!req) return null;
  const authHeader = req.headers.get('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function getCallerSession(req?: Request | null): Promise<CallerAuthContext> {
  const ctx = await resolveCallerSession(req);
  if (ctx.isAuthenticated && !ctx.isSuspended && ctx.email) {
    recordUserLastSeen(ctx.email, ctx.unitCode, ctx.role);
  }
  return ctx;
}

async function resolveCallerSession(req?: Request | null): Promise<CallerAuthContext> {
  const unauthContext: CallerAuthContext = {
    isAuthenticated: false, isSuspended: false, email: '', role: 'staff', unitCode: '',
    isAdmin: false, isBgh: false, isUnitLeader: false, isStaff: false
  };

  let tokenCandidate: string | null = extractBearer(req);

  // 1. Kiểm tra cookie nếu chưa có bearer token
  if (!tokenCandidate) {
    try {
      const cookieStore = await cookies();
      const adminCookie = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
      if (adminCookie) tokenCandidate = adminCookie;
      else {
        const sessionCookie = cookieStore.get(USER_SESSION_COOKIE_NAME)?.value;
        if (sessionCookie) tokenCandidate = sessionCookie;
      }
    } catch { /* ignore */ }
  }

  // 2. Thử giải mã Admin Token
  if (tokenCandidate) {
    const adminPayload = verifyAdminToken(tokenCandidate);
    if (adminPayload && adminPayload.role === 'admin') {
      return {
        isAuthenticated: true, isSuspended: false, email: 'tcns@hcmute.edu.vn', role: 'admin', unitCode: 'TCNS',
        isAdmin: true, isBgh: false, isUnitLeader: false, isStaff: false
      };
    }

    // 3. Thử giải mã User Session Token
    const userPayload = verifyUserSessionToken(tokenCandidate);
    if (userPayload) {
      await syncAccountsFromSupabase();
      const acc = getUserAccountByEmail(userPayload.email);
      // Trên production: không tin cậy token nếu tài khoản không còn tồn tại trong DB source-of-truth
      if (!acc && process.env.NODE_ENV === 'production' && userPayload.email !== 'tcns@hcmute.edu.vn') {
        return unauthContext;
      }
      if (acc && acc.status === 'suspended') {
        return { ...unauthContext, isSuspended: true, email: acc.email };
      }
      const effectiveRole = acc?.role || userPayload.role;
      const effectiveUnit = (acc?.unitCode || userPayload.unitCode).toUpperCase();
      const isAdmin = effectiveRole === 'admin' || userPayload.email === 'tcns@hcmute.edu.vn';
      return {
        isAuthenticated: true, isSuspended: false, email: userPayload.email, role: effectiveRole, unitCode: effectiveUnit,
        isAdmin, isBgh: effectiveRole === 'bgh', isUnitLeader: effectiveRole === 'unit_leader', isStaff: effectiveRole === 'staff'
      };
    }

    // 4. Thử xác thực Supabase OAuth JWT token (Bearer token Google)
    const verifiedGoogleEmail = await verifySupabaseAccessTokenEmail(tokenCandidate);
    if (verifiedGoogleEmail) {
      await syncAccountsFromSupabase();
      const acc = getUserAccountByEmail(verifiedGoogleEmail);
      if (acc && acc.status === 'suspended') {
        return { ...unauthContext, isSuspended: true, email: verifiedGoogleEmail };
      }
      const role = acc?.role || (verifiedGoogleEmail === 'tcns@hcmute.edu.vn' ? 'admin' : 'staff');
      const unitCode = (acc?.unitCode || 'CNTT').toUpperCase();
      const isAdmin = role === 'admin' || verifiedGoogleEmail === 'tcns@hcmute.edu.vn';
      return {
        isAuthenticated: true, isSuspended: false, email: verifiedGoogleEmail, role, unitCode,
        isAdmin, isBgh: role === 'bgh', isUnitLeader: role === 'unit_leader', isStaff: role === 'staff'
      };
    }
  }

  // 5. Kiểm tra phiên NextAuth (Google OAuth + PrismaAdapter)
  try {
    const { getServerSession } = await import('next-auth');
    const { getAuthOptions } = await import('@/services/auth/auth-options');
    const nextAuthSess = await getServerSession(getAuthOptions());
    if (nextAuthSess?.user?.email) {
      const sessEmail = normalizeEmail(nextAuthSess.user.email);
      await syncAccountsFromSupabase();
      const acc = getUserAccountByEmail(sessEmail);
      if (!acc && process.env.NODE_ENV === 'production' && sessEmail !== 'tcns@hcmute.edu.vn') {
        return unauthContext;
      }
      if (acc && acc.status === 'suspended') {
        return { ...unauthContext, isSuspended: true, email: sessEmail };
      }
      const role = acc?.role || nextAuthSess.user.role || (sessEmail === 'tcns@hcmute.edu.vn' ? 'admin' : 'staff');
      const unitCode = (acc?.unitCode || nextAuthSess.user.unitCode || 'CNTT').toUpperCase();
      const isAdmin = role === 'admin' || sessEmail === 'tcns@hcmute.edu.vn';
      return {
        isAuthenticated: true, isSuspended: false, email: sessEmail, role, unitCode,
        isAdmin, isBgh: role === 'bgh', isUnitLeader: role === 'unit_leader', isStaff: role === 'staff'
      };
    }
  } catch { /* ignore outside request context */ }

  // 6. Kiểm tra tài khoản Quản trị qua cookie
  try {
    const cookieStore = await cookies();
    const adminToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
    if (adminToken && verifyAdminToken(adminToken) !== null) {
      return {
        isAuthenticated: true, isSuspended: false, email: 'tcns@hcmute.edu.vn',
        role: 'admin', unitCode: 'TCNS', isAdmin: true, isBgh: false, isUnitLeader: false, isStaff: false
      };
    }
  } catch { /* ignore */ }
  return unauthContext;
}

export function canAccessUnit(caller: CallerAuthContext, targetUnitCode: string): boolean {
  if (!caller.isAuthenticated || caller.isSuspended) return false;
  if (caller.isAdmin || caller.isBgh) return true;
  return targetUnitCode.trim().toUpperCase() === caller.unitCode.trim().toUpperCase();
}
export function canEditUnitWorkbook(caller: CallerAuthContext, targetUnitCode: string): boolean {
  if (!caller.isAuthenticated || caller.isSuspended || caller.isStaff || caller.isBgh) return false;
  if (caller.isAdmin) return true;
  return caller.isUnitLeader && targetUnitCode.trim().toUpperCase() === caller.unitCode.trim().toUpperCase();
}
export function canReviewTicket(caller: CallerAuthContext, ticketUnitCode: string): boolean {
  if (!caller.isAuthenticated || caller.isSuspended || caller.isStaff || caller.isBgh) return false;
  if (caller.isAdmin) return true;
  return caller.isUnitLeader && ticketUnitCode.trim().toUpperCase() === caller.unitCode.trim().toUpperCase();
}
export function canManageUnitAccounts(caller: CallerAuthContext, targetUnitCode?: string): boolean {
  if (!caller.isAuthenticated || caller.isSuspended || caller.isStaff || caller.isBgh) return false;
  if (caller.isAdmin) return true;
  if (!targetUnitCode) return caller.isUnitLeader;
  return caller.isUnitLeader && targetUnitCode.trim().toUpperCase() === caller.unitCode.trim().toUpperCase();
}
