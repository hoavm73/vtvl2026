import { NextRequest, NextResponse } from 'next/server';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { enforceApiRateLimit } from '@/services/auth/api-rate-limiter';
import { syncTicketsFromSupabase } from '@/services/storage/server-ticket-store';
import { syncServerWorkbooksFromSupabase } from '@/services/storage/server-workbook-store';
import { syncAuditLogsFromSupabase } from '@/services/storage/server-audit-store';
import { buildBghAnalyticsPayload } from '@/services/admin/analytics-builder';
import { cacheGetOrSet } from '@/services/storage/runtime-cache';

export const dynamic = 'force-dynamic';

/** Dashboard thống kê điều hành dành cho Ban Giám hiệu & Phòng TCNS (chỉ đọc). */
export async function GET(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (caller.isSuspended || !caller.isAdmin) {
    return NextResponse.json({ error: 'Chỉ Ban Giám hiệu và Phòng TCNS được xem thống kê điều hành.', code: 'FORBIDDEN_ADMIN_ONLY' }, { status: 403 });
  }
  const rateErr = enforceApiRateLimit('read', caller.email);
  if (rateErr) return rateErr;

  try {
    const payload = await cacheGetOrSet(
      'api:bgh-analytics:v2',
      ['tickets', 'workbooks', 'overview-stats'],
      15000,
      async () => {
        await Promise.all([
          syncTicketsFromSupabase().catch(() => {}),
          syncServerWorkbooksFromSupabase(false).catch(() => {}),
          syncAuditLogsFromSupabase(1000).catch(() => {})
        ]);
        return buildBghAnalyticsPayload();
      },
      { forceSingleFlight: true }
    );
    return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi tổng hợp số liệu.';
    return NextResponse.json({ error: msg, code: 'ANALYTICS_FAILED' }, { status: 500 });
  }
}
