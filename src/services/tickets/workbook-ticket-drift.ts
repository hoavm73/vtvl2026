import { findHcmuteUnit, getActiveHcmuteUnits } from '@/configs/hcmute-units';
import { isDatabaseConfigured, prisma } from '@/services/storage/prisma';
import { cacheGetOrSet } from '@/services/storage/runtime-cache';
import { isIsolatedLocalMode } from '@/services/storage/server-ticket-db';
import { loadTickets } from '@/services/storage/server-ticket-store';
import { syncUnitsFromSupabase } from '@/services/storage/server-unit-store';
import { getAllActiveServerWorkbooks } from '@/services/storage/server-workbook-store';
import { normStr, normCode, normNum, type RawWb, type RawTk, type DriftReason } from './workbook-drift-types';
import { explainWorkbookDrift } from './workbook-drift-reasons';

export interface DriftFieldDiff { sheet: 'A2' | 'B1'; field: string; label: string; ticketVal: string; workbookVal: string; }

export interface WorkbookRowPrefill {
  unitCode: string; maCongViec: string; maNhiemVu: string; maVtvl: string; maVtvlPhoiHop: string;
  tenCongViec: string; sanPham: string; donViTinh?: string; chatLuong: string; canCu: string;
  soSpNam: number; phutThucTe: number; gioBoSung: number; nguonSoLieu: string;
}

export interface UnitDriftRowDetail {
  maCongViec: string; tenCongViec: string; ownerName: string;
  type: 'value_diff' | 'wb_only_a2' | 'missing_a2' | 'missing_b1';
  diffs: DriftFieldDiff[]; wbPayload?: WorkbookRowPrefill; reason?: DriftReason;
}

export interface UnitDriftSummary {
  unitCode: string;
  unitNameVi: string;
  revision: number;
  workbookStatus: string;
  updatedAt: string;
  approvedTickets: number;
  a2Rows: number;
  b1Rows: number;
  diffValueCount: number;
  diffA2Count: number;
  diffB1Count: number;
  wbOnlyA2Count: number;
  missingA2Count: number;
  missingB1Count: number;
}

export interface SyncDriftOverviewResult {
  checkedAt: string;
  totalUnitsChecked: number;
  unitsWithValueDiff: number;
  unitsWithAnyDrift: number;
  totalValueDiffRows: number;
  totalWbOnlyRows: number;
  totalMissingRows: number;
  units: UnitDriftSummary[];
}

async function fetchWorkbooksAndApprovedTickets(targetUnit?: string): Promise<{ wbs: RawWb[]; tks: RawTk[] }> {
  const scope = targetUnit ? normCode(targetUnit) : '';
  const synced = !scope ? await syncUnitsFromSupabase().catch(() => null) : null;
  const activeCodes = !scope
    ? new Set((synced && synced.length > 0 ? synced : getActiveHcmuteUnits()).map((u) => normCode(u.code)))
    : null;
  if (!isIsolatedLocalMode() && isDatabaseConfigured()) {
    const [wbRows, tkRows] = await Promise.all([
      prisma.workbooks.findMany({
        where: { is_deleted: false, ...(scope ? { unit_id: scope } : {}) },
        orderBy: [{ unit_id: 'asc' }, { updated_at: 'desc' }],
        select: { unit_id: true, current_revision: true, status: true, updated_at: true, data: true }
      }),
      prisma.staff_work_tickets.findMany({
        where: {
          is_archived: false,
          is_test_data: false,
          ...(scope ? { unit_code: scope } : {}),
          OR: [{ status: { in: ['approved', 'Đã duyệt', 'Đã gộp'] } }, { is_merged_to_b1_b2: true }]
        },
        select: {
          unit_code: true, ma_cong_viec: true, ma_nhiem_vu: true, ten_cong_viec: true,
          ma_vtvl: true, san_pham: true, don_vi_tinh: true, so_sp_nam: true, phut_thuc_te: true, gio_bo_sung: true, owner_name: true,
          id: true, status: true, current_version_no: true, is_merged_to_b1_b2: true, leader_adjustments: true
        }
      })
    ]);
    const seen = new Set<string>();
    const wbs: RawWb[] = [];
    for (const w of wbRows) {
      const uc = normCode(w.unit_id);
      if (activeCodes && !activeCodes.has(uc)) continue;
      if (seen.has(uc)) continue;
      seen.add(uc);
      const data = (w.data || {}) as { A2?: Record<string, unknown>[]; B1?: Record<string, unknown>[] };
      wbs.push({
        unitCode: uc, revision: w.current_revision || 1, status: w.status || 'draft',
        updatedAt: w.updated_at ? w.updated_at.toISOString() : '',
        a2: Array.isArray(data.A2) ? data.A2 : [], b1: Array.isArray(data.B1) ? data.B1 : []
      });
    }
    const tks: RawTk[] = tkRows
      .filter((t) => !activeCodes || activeCodes.has(normCode(t.unit_code)))
      .map((t) => {
      const adjustment = t.leader_adjustments as { fields?: Record<string, unknown>; reason?: string; adjustedBy?: string; adjustedAt?: string } | null;
      const adj = adjustment?.fields || {};
      return {
        id: t.id, status: t.status || '', currentVersionNo: t.current_version_no || 0, isMergedToB1B2: Boolean(t.is_merged_to_b1_b2),
        adjustedFields: Object.keys(adj), adjustmentReason: normStr(adjustment?.reason), adjustedBy: normStr(adjustment?.adjustedBy), adjustedAt: normStr(adjustment?.adjustedAt),
        unitCode: normCode(t.unit_code), maCongViec: normCode(t.ma_cong_viec),
        maNhiemVu: normCode(adj.maNhiemVu ?? t.ma_nhiem_vu),
        tenCongViec: normStr(adj.tenCongViec ?? t.ten_cong_viec),
        maVtvl: normCode(adj.maVtvl ?? t.ma_vtvl),
        sanPham: normStr(adj.sanPham ?? t.san_pham), donViTinh: normStr(adj.donViTinh ?? t.don_vi_tinh),
        soSpNam: normNum(adj.soSpNam ?? t.so_sp_nam),
        phutThucTe: normNum(adj.phutThucTe ?? t.phut_thuc_te),
        gioBoSung: normNum(adj.gioBoSung ?? t.gio_bo_sung),
        ownerName: normStr(t.owner_name)
      };
    });
    return { wbs, tks };
  }

  const wbs: RawWb[] = [];
  for (const wb of getAllActiveServerWorkbooks()) {
    const uc = normCode(wb.unitId);
    if (scope && uc !== scope) continue;
    if (activeCodes && !activeCodes.has(uc)) continue;
    wbs.push({
      unitCode: uc, revision: wb.currentRevision || 1, status: wb.status || 'draft', updatedAt: wb.updatedAt || '',
      a2: Array.isArray(wb.data?.A2) ? (wb.data.A2 as Record<string, unknown>[]) : [],
      b1: Array.isArray(wb.data?.B1) ? (wb.data.B1 as Record<string, unknown>[]) : []
    });
  }
  const tks: RawTk[] = [];
  for (const t of loadTickets().values()) {
    if (t.isArchived || t.isTestData) continue;
    const uc = normCode(t.unitCode);
    if (scope && uc !== scope) continue;
    if (activeCodes && !activeCodes.has(uc)) continue;
    if (!(['approved', 'Đã duyệt', 'Đã gộp'].includes(String(t.status)) || t.isMergedToB1B2)) continue;
    const adj = t.leaderAdjustments?.fields || {};
    tks.push({
      id: t.id, status: t.status, currentVersionNo: t.currentVersionNo, isMergedToB1B2: t.isMergedToB1B2,
      adjustedFields: Object.keys(adj), adjustmentReason: normStr(t.leaderAdjustments?.reason), adjustedBy: normStr(t.leaderAdjustments?.adjustedBy), adjustedAt: normStr(t.leaderAdjustments?.adjustedAt),
      unitCode: uc, maCongViec: normCode(t.maCongViec), maNhiemVu: normCode(adj.maNhiemVu ?? t.maNhiemVu),
      tenCongViec: normStr(adj.tenCongViec ?? t.tenCongViec), maVtvl: normCode(adj.maVtvl ?? t.maVtvl), sanPham: normStr(adj.sanPham ?? t.sanPham), donViTinh: normStr(adj.donViTinh ?? t.donViTinh),
      soSpNam: normNum(adj.soSpNam ?? t.soSpNam), phutThucTe: normNum(adj.phutThucTe ?? t.phutThucTe), gioBoSung: normNum(adj.gioBoSung ?? t.gioBoSung),
      ownerName: normStr(t.ownerName)
    });
  }
  return { wbs, tks };
}

function compareUnit(wb: RawWb, tickets: RawTk[], includeDetails: boolean): { summary: UnitDriftSummary; rows: UnitDriftRowDetail[] } {
  const a2Map = new Map<string, Record<string, unknown>>();
  for (const r of wb.a2) { const c = normCode(r.maCongViec); if (c) a2Map.set(c, r); }
  const b1Map = new Map<string, Record<string, unknown>>();
  for (const r of wb.b1) { const c = normCode(r.maCongViec); if (c) b1Map.set(c, r); }
  const tkMap = new Map<string, RawTk>();
  const codeCounts = new Map<string, number>();
  for (const t of tickets) codeCounts.set(t.maCongViec, (codeCounts.get(t.maCongViec) || 0) + 1);
  for (const t of tickets) { if (t.maCongViec) tkMap.set(t.maCongViec, t); }

  let diffValueCount = 0, diffA2Count = 0, diffB1Count = 0, missingA2Count = 0, missingB1Count = 0, wbOnlyA2Count = 0;
  const rows: UnitDriftRowDetail[] = [];

  for (const [code, t] of tkMap.entries()) {
    const rA2 = a2Map.get(code);
    const rB1 = b1Map.get(code);
    if (!rA2) {
      missingA2Count++;
      if (includeDetails) rows.push({ maCongViec: code, tenCongViec: t.tenCongViec, ownerName: t.ownerName, type: 'missing_a2', diffs: [] });
    }
    if (!rB1) {
      missingB1Count++;
      if (includeDetails) rows.push({ maCongViec: code, tenCongViec: t.tenCongViec, ownerName: t.ownerName, type: 'missing_b1', diffs: [] });
    }
    const diffs: DriftFieldDiff[] = [];
    if (rA2) {
      if (normStr(rA2.tenCongViec) !== t.tenCongViec) diffs.push({ sheet: 'A2', field: 'tenCongViec', label: 'Tên công việc', ticketVal: t.tenCongViec || '—', workbookVal: normStr(rA2.tenCongViec) || '—' });
      if (normCode(rA2.maVtvl) !== t.maVtvl) diffs.push({ sheet: 'A2', field: 'maVtvl', label: 'Mã VTVL', ticketVal: t.maVtvl || '—', workbookVal: normCode(rA2.maVtvl) || '—' });
      if (normCode(rA2.maNhiemVu) !== t.maNhiemVu) diffs.push({ sheet: 'A2', field: 'maNhiemVu', label: 'Mã nhiệm vụ', ticketVal: t.maNhiemVu || '—', workbookVal: normCode(rA2.maNhiemVu) || '—' });
      if (normStr(rA2.sanPham) !== t.sanPham) diffs.push({ sheet: 'A2', field: 'sanPham', label: 'Sản phẩm đầu ra', ticketVal: t.sanPham || '—', workbookVal: normStr(rA2.sanPham) || '—' });
      if (t.donViTinh && normStr(rA2.dvt) !== t.donViTinh) diffs.push({ sheet: 'A2', field: 'dvt', label: 'Đơn vị tính', ticketVal: t.donViTinh, workbookVal: normStr(rA2.dvt) || '—' });
    }
    if (rB1) {
      const wbSoSp = normNum(rB1.soSpNam);
      if (wbSoSp !== t.soSpNam) diffs.push({ sheet: 'B1', field: 'soSpNam', label: 'Số SP/năm', ticketVal: String(t.soSpNam), workbookVal: String(wbSoSp) });
      const wbPhut = normNum(rB1.phutSpThucTe ?? rB1.phutThucTe ?? rB1.phutSp);
      if (wbPhut !== t.phutThucTe) diffs.push({ sheet: 'B1', field: 'phutThucTe', label: 'Phút/SP', ticketVal: String(t.phutThucTe), workbookVal: String(wbPhut) });
      const wbGioBs = normNum(rB1.gioBoSung);
      if (wbGioBs !== t.gioBoSung) diffs.push({ sheet: 'B1', field: 'gioBoSung', label: 'Giờ bổ sung', ticketVal: String(t.gioBoSung), workbookVal: String(wbGioBs) });
    }
    if (diffs.length > 0) {
      diffValueCount++;
      if (diffs.some((d) => d.sheet === 'A2')) diffA2Count++;
      if (diffs.some((d) => d.sheet === 'B1')) diffB1Count++;
      if (includeDetails) rows.push({ maCongViec: code, tenCongViec: t.tenCongViec, ownerName: t.ownerName, type: 'value_diff', diffs });
    }
  }

  for (const [code, rA2] of a2Map.entries()) {
    if (!tkMap.has(code)) {
      wbOnlyA2Count++;
      if (includeDetails) {
        const rB1 = b1Map.get(code);
        rows.push({
          maCongViec: code,
          tenCongViec: normStr(rA2.tenCongViec),
          ownerName: '— (Chưa khớp phiếu đã duyệt)',
          type: 'wb_only_a2',
          diffs: [],
          wbPayload: {
            unitCode: wb.unitCode,
            maCongViec: code,
            maNhiemVu: normCode(rA2.maNhiemVu),
            maVtvl: normCode(rA2.maVtvl),
            maVtvlPhoiHop: normStr(rA2.maVtvlPhoiHop),
            tenCongViec: normStr(rA2.tenCongViec),
            sanPham: normStr(rA2.sanPham), donViTinh: normStr(rA2.dvt),
            chatLuong: normStr(rA2.chatLuong),
            canCu: normStr(rA2.canCu),
            soSpNam: rB1 ? normNum(rB1.soSpNam) : 0,
            phutThucTe: rB1 ? normNum(rB1.phutSpThucTe ?? rB1.phutThucTe ?? rB1.phutSp) : 0,
            gioBoSung: rB1 ? normNum(rB1.gioBoSung) : 0,
            nguonSoLieu: rB1 ? normStr(rB1.nguon ?? rB1.nguonSoLieu) : ''
          }
        });
      }
    }
  }

  if (includeDetails) {
    const sourceKey = (r: Record<string, unknown>, prefix: string) => String(r.sourceTicketId || (String(r.id || '').startsWith(prefix) ? String(r.id).slice(prefix.length) : ''));
    const bySource = (rs: Record<string, unknown>[], prefix: string) => new Map(rs.map((r) => [sourceKey(r, prefix), r]));
    const a2Sources = bySource(wb.a2, 'a2-'), b1Sources = bySource(wb.b1, 'b1-');
    const ticketsById = new Map(tickets.filter((t) => t.id).map((t) => [t.id!, t]));
    for (const row of rows) {
      const a2 = a2Map.get(row.maCongViec);
      const ticket = tkMap.get(row.maCongViec) || (a2 ? ticketsById.get(sourceKey(a2, 'a2-')) : undefined);
      row.reason = explainWorkbookDrift({ row, ticket,
        a2: a2Map.get(row.maCongViec) || a2Sources.get(ticket?.id || ''), b1: b1Map.get(row.maCongViec) || b1Sources.get(ticket?.id || ''),
        ambiguous: (codeCounts.get(row.maCongViec) || 0) > 1 });
    }
  }
  return {
    summary: {
      unitCode: wb.unitCode, unitNameVi: findHcmuteUnit(wb.unitCode).nameVi, revision: wb.revision,
      workbookStatus: wb.status, updatedAt: wb.updatedAt, approvedTickets: tkMap.size,
      a2Rows: a2Map.size, b1Rows: b1Map.size, diffValueCount, diffA2Count, diffB1Count,
      wbOnlyA2Count, missingA2Count, missingB1Count
    },
    rows
  };
}

export async function getSyncDriftOverview(forceRefresh = false): Promise<SyncDriftOverviewResult> {
  const compute = async (): Promise<SyncDriftOverviewResult> => {
    const { wbs, tks } = await fetchWorkbooksAndApprovedTickets();
    const tkByUnit = new Map<string, RawTk[]>();
    for (const t of tks) {
      const arr = tkByUnit.get(t.unitCode);
      if (arr) arr.push(t); else tkByUnit.set(t.unitCode, [t]);
    }
    const units = wbs.map((wb) => compareUnit(wb, tkByUnit.get(wb.unitCode) || [], false).summary);
    units.sort((a, b) => (b.diffValueCount - a.diffValueCount) || (b.wbOnlyA2Count + b.missingA2Count) - (a.wbOnlyA2Count + a.missingA2Count) || a.unitCode.localeCompare(b.unitCode));
    return {
      checkedAt: new Date().toISOString(),
      totalUnitsChecked: units.length,
      unitsWithValueDiff: units.filter((u) => u.diffValueCount > 0).length,
      unitsWithAnyDrift: units.filter((u) => u.diffValueCount > 0 || u.wbOnlyA2Count > 0 || u.missingA2Count > 0 || u.missingB1Count > 0).length,
      totalValueDiffRows: units.reduce((s, u) => s + u.diffValueCount, 0),
      totalWbOnlyRows: units.reduce((s, u) => s + u.wbOnlyA2Count, 0),
      totalMissingRows: units.reduce((s, u) => s + u.missingA2Count + u.missingB1Count, 0),
      units
    };
  };
  if (forceRefresh) return compute();
  return cacheGetOrSet('admin:sync-drift:overview', ['workbooks', 'tickets'], 15000, compute, { forceSingleFlight: true });
}

export async function getSyncDriftUnitDetail(unitCode: string): Promise<{ summary: UnitDriftSummary | null; rows: UnitDriftRowDetail[] }> {
  const uc = normCode(unitCode);
  const { wbs, tks } = await fetchWorkbooksAndApprovedTickets(uc);
  if (wbs.length === 0) return { summary: null, rows: [] };
  return compareUnit(wbs[0], tks, true);
}
