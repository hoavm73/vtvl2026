import { NextResponse } from 'next/server';
import { getActiveHcmuteUnits, UNIT_GROUPS, normalizeUnitGroup } from '@/configs/hcmute-units';
import { ND232_2026_VTVL_CATALOG } from '@/configs/hcmute-nd232-catalog';
import { syncUnitsFromSupabase } from '@/services/storage/server-unit-store';
import { loadTickets, syncTicketsFromSupabase } from '@/services/storage/server-ticket-store';
import { toCanonicalStatus } from '@/types/staff-ticket';
import { getAllActiveServerWorkbooks, syncServerWorkbooksFromSupabase } from '@/services/storage/server-workbook-store';
import { getAuditLogs, syncAuditLogsFromSupabase } from '@/services/storage/server-audit-store';
import { deriveReviewMetaFromWorkbook, REVIEW_ACTION_SET } from '@/services/workbooks/workbook-history-service';
import { cacheGetOrSet } from '@/services/storage/runtime-cache';
import { getCallerSession } from '@/services/storage/server-auth-guard';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập để xem thống kê tổng quan.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (caller.isSuspended) {
    return NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });
  }
  const payload = await cacheGetOrSet('api:stats:overview:v2', ['units', 'tickets', 'workbooks', 'overview-stats'], 45000, async () => {
    let syncedUnits = null;
    try {
      const [uRes] = await Promise.all([
        syncUnitsFromSupabase().catch(() => null),
        syncTicketsFromSupabase().catch(() => {}),
        syncServerWorkbooksFromSupabase(false).catch(() => {}),
        syncAuditLogsFromSupabase(500).catch(() => {})
      ]);
      syncedUnits = uRes;
    } catch {
      // ignore
    }

    const activeUnits = syncedUnits && syncedUnits.length > 0 ? syncedUnits : getActiveHcmuteUnits();
    const activeCodes = new Set(activeUnits.map((u) => u.code.toUpperCase()));
    const ticketCounts = { total: 0, approved: 0, pending: 0, draft: 0 };
    const appliedVtvlSet = new Set<string>();
    for (const t of loadTickets().values()) {
      if (t.isTestData || t.isArchived || !activeCodes.has(t.unitCode.toUpperCase())) continue;
      ticketCounts.total += 1;
      const st = toCanonicalStatus(t.status);
      if (st === 'approved') ticketCounts.approved += 1;
      else if (st === 'draft') ticketCounts.draft += 1;
      else ticketCounts.pending += 1;
      const code = String(t.maVtvl || '').trim().toUpperCase();
      if (code) appliedVtvlSet.add(`${t.unitCode.toUpperCase()}__${code}`);
    }
    const appliedPositions = appliedVtvlSet.size;
    const totalUnits = activeUnits.length;

    const workbooks = getAllActiveServerWorkbooks();
    const wbByUnit = new Map(workbooks.map((w) => [w.unitId.toUpperCase(), w]));

    let totalC1Positions = 0;
    let chuaGui = 0;
    let daGuiTcns = 0;
    let dangThamDinh = 0;
    let canBoSung = 0;
    let datVaKhoa = 0;
    const allLogs = getAuditLogs({ actions: REVIEW_ACTION_SET, limit: 2000 });
    for (const u of activeUnits) {
      const codeUpper = u.code.toUpperCase();
      const wb = wbByUnit.get(codeUpper);
      const c1Rows = Array.isArray(wb?.data?.C1) ? wb.data.C1 : [];
      const validRows = c1Rows.filter((r) => String(r?.maVtvl || r?.tenVtvl || '').trim().length > 0);
      totalC1Positions += validRows.length;

      const unitLogs = allLogs.filter((l) => (l.unitCode || '').toUpperCase() === codeUpper);
      const meta = deriveReviewMetaFromWorkbook(wb, unitLogs);
      if (meta.status === 'dat_yeu_cau' || meta.status === 'da_khoa') datVaKhoa++;
      else if (meta.status === 'can_bo_sung') canBoSung++;
      else if (meta.status === 'dang_tham_dinh') dangThamDinh++;
      else if (meta.status === 'cho_tham_dinh' || meta.status === 'da_gui_lai') daGuiTcns++;
      else chuaGui++;
    }

    const reviewProgress = {
      totalUnits,
      chuaGui,
      daGuiTcns,
      dangThamDinh,
      canBoSung,
      datVaKhoa,
      approvedPercent: totalUnits > 0 ? Math.round((datVaKhoa / totalUnits) * 100) : 0
    };

    const unitGroups = UNIT_GROUPS.map((g) => ({
      id: g.id,
      label: g.label,
      count: activeUnits.filter((u) => normalizeUnitGroup(u.group) === g.id).length,
      shortDesc: g.shortDesc
    }));

    return {
      totalUnits,
      totalPositions: totalC1Positions,
      frameworkPositions: ND232_2026_VTVL_CATALOG.length,
      appliedPositions,
      approvedPositions: ticketCounts.approved,
      pendingPositions: ticketCounts.pending,
      draftPositions: ticketCounts.draft,
      totalTickets: ticketCounts.total,
      reviewProgress,
      unitGroups,
      updatedAt: new Date().toISOString()
    };
  });

  return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
}
