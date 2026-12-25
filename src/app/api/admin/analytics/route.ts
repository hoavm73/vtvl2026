import { NextRequest, NextResponse } from 'next/server';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { enforceApiRateLimit } from '@/services/auth/api-rate-limiter';
import { isDatabaseConfigured, prisma } from '@/services/storage/prisma';
import { syncUnitsFromSupabase } from '@/services/storage/server-unit-store';
import { fetchTicketsFromSupabase } from '@/services/storage/server-ticket-db';
import { syncTicketsFromSupabase } from '@/services/storage/server-ticket-store';
import { fetchWorkbooksFromSupabase } from '@/services/storage/server-supabase-store';
import { syncServerWorkbooksFromSupabase } from '@/services/storage/server-workbook-store';
import { syncAuditLogsFromSupabase } from '@/services/storage/server-audit-store';
import { buildBghAnalyticsPayload } from '@/services/admin/analytics-builder';
import { cacheGetOrSet, invalidateCacheTags } from '@/services/storage/runtime-cache';

export const dynamic = 'force-dynamic';

/** Dashboard thống kê điều hành dành cho Ban Giám hiệu & Phòng TCNS — đọc trực tiếp dữ liệu gốc từ PostgreSQL. */
export async function GET(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (caller.isSuspended || (!caller.isAdmin && !caller.isBgh)) {
    return NextResponse.json({ error: 'Chỉ Ban Giám hiệu và Phòng TCNS được xem thống kê điều hành.', code: 'FORBIDDEN_ADMIN_ONLY' }, { status: 403 });
  }
  const rateErr = enforceApiRateLimit('read', caller.email);
  if (rateErr) return rateErr;

  const forceRefresh = req.nextUrl.searchParams.get('refresh') === '1';
  if (forceRefresh) invalidateCacheTags(['overview-stats']);

  try {
    const computeFresh = async () => {
      let usePg = isDatabaseConfigured() && process.env.VTVL_ISOLATED_LOCAL_STORE !== 'true';
      if (usePg) {
        try {
          await prisma.$queryRaw`SELECT 1`;
        } catch {
          usePg = false;
        }
      }
      const [units, pgWorkbooks, pgTickets] = await Promise.all([
        syncUnitsFromSupabase().catch(() => undefined),
        usePg ? fetchWorkbooksFromSupabase(forceRefresh) : Promise.resolve(undefined),
        usePg ? fetchTicketsFromSupabase().catch(() => null) : Promise.resolve(null),
        usePg ? syncTicketsFromSupabase(undefined, forceRefresh, false).catch(() => {}) : Promise.resolve(),
        usePg ? syncServerWorkbooksFromSupabase(forceRefresh).catch(() => {}) : Promise.resolve(),
        usePg ? syncAuditLogsFromSupabase(1500).catch(() => {}) : Promise.resolve()
      ]);
      return buildBghAnalyticsPayload({
        units,
        workbooks: usePg ? pgWorkbooks : undefined,
        tickets: usePg ? pgTickets : null,
        source: usePg ? 'postgresql' : 'local'
      });
    };

    const payload = forceRefresh
      ? await computeFresh()
      : await cacheGetOrSet('api:bgh-analytics:v6', ['tickets', 'workbooks', 'units', 'overview-stats'], 10000, computeFresh, { forceSingleFlight: true });

    return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi tổng hợp số liệu từ cơ sở dữ liệu.';
    return NextResponse.json({ error: msg, code: 'ANALYTICS_FAILED' }, { status: 500 });
  }
}
