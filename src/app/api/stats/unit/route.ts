import { NextRequest, NextResponse } from 'next/server';
import { findHcmuteUnit } from '@/configs/hcmute-units';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { enforceApiRateLimit } from '@/services/auth/api-rate-limiter';
import { cacheGetOrSet } from '@/services/storage/runtime-cache';
import { getWorkbookForUnitReadOnly, syncServerWorkbooksFromSupabase } from '@/services/storage/server-workbook-store';
import { getAdminOverviewSqlAggregate } from '@/services/tickets/ticket-query-service';
import { computeUnitDashboardMetrics } from '@/services/workbooks/unit-dashboard-metrics';

export async function GET(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (caller.isSuspended) {
    return NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });
  }
  const rateErr = enforceApiRateLimit('read', caller.email);
  if (rateErr) return rateErr;

  const reqUnit = (req.nextUrl.searchParams.get('unitCode') || '').trim().toUpperCase();
  const targetCode = (caller.isAdmin || caller.isBgh) && reqUnit && reqUnit !== 'ALL' ? findHcmuteUnit(reqUnit).code : caller.unitCode;
  const unit = findHcmuteUnit(targetCode);

  try {
    const payload = await cacheGetOrSet(
      `stats:unit-dashboard:${unit.code.toUpperCase()}`,
      ['workbooks', 'tickets', 'overview-stats'],
      45000,
      async () => {
        await syncServerWorkbooksFromSupabase(false, unit.code);
        const wb = getWorkbookForUnitReadOnly(unit.code);
        const metrics = computeUnitDashboardMetrics(wb?.data || null);
        const agg = await getAdminOverviewSqlAggregate(unit.code);
        return {
          ok: true,
          unitCode: unit.code,
          unitNameVi: unit.nameVi,
          workbookRevision: wb?.currentRevision || 1,
          ...metrics,
          tickets: {
            total: agg.totals.total,
            approved: agg.totals.approved,
            pending: agg.totals.submitted + agg.totals.resubmitted + agg.totals.changesRequested,
            draft: agg.totals.draft
          }
        };
      },
      { forceSingleFlight: true }
    );
    return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[GET /api/stats/unit]', err);
    return NextResponse.json({ error: 'Không thể tải thống kê đơn vị lúc này.' }, { status: 500 });
  }
}
