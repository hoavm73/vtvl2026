import { HCMUTE_UNITS, UNIT_GROUPS } from '@/configs/hcmute-units';
import { findPl1Item } from '@/configs/hcmute-pl1-builder';
import type { HcmuteUnit } from '@/types/vtvl';
import { getTicketsByUnit } from '@/services/storage/server-ticket-store';
import { getAllActiveServerWorkbooks, type ServerWorkbook } from '@/services/storage/server-workbook-store';
import { getAuditLogs } from '@/services/storage/server-audit-store';
import { toCanonicalStatus, type StaffWorkTicket } from '@/types/staff-ticket';
import {
  computeUnitProgressStage,
  deriveReviewMetaFromWorkbook,
  REVIEW_ACTION_SET,
  REVIEW_STATUS_LABELS,
  summarizeErrorCountFromWorkbookData
} from '@/services/workbooks/workbook-history-service';
import type { AnalyticsD2Row, AnalyticsPayload, AnalyticsUnitRow, AnalyticsVtvlRow } from '@/types/bgh-analytics';
import { buildSheetMetrics, buildTicketMetrics } from './analytics-ticket-sheet-metrics';
import { buildSheetStats } from './analytics-sheet-stats';

type Row = Record<string, unknown>;
const YEARS = ['2027', '2028', '2029', '2030', '2031'];
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const r2 = (n: number): number => Math.round(n * 100) / 100;
const str = (v: unknown): string => String(v ?? '').trim();

function classifyVtvl(code: string, group4: string): AnalyticsVtvlRow['group'] {
  const u = code.toUpperCase();
  const g = group4.toLowerCase();
  if (u.includes('.QL') || /^QL\d/i.test(u) || g.includes('quản lý')) return 'ql';
  if (u.includes('.PV') || /^PV\d/i.test(u) || g.includes('phục vụ')) return 'pv';
  if (u.includes('.HT') || /^HT\d/i.test(u) || g.includes('hỗ trợ')) return 'ht';
  return 'cm';
}

function buildWorkbookMetrics(data: Record<string, Row[]> | undefined) {
  const sheet = (k: string): Row[] => (Array.isArray(data?.[k]) ? (data![k] as Row[]) : []);
  const c1 = sheet('C1');
  const c3 = sheet('C3');
  const d1 = sheet('D1');
  const b1 = sheet('B1');
  const b2 = sheet('B2');
  const a2 = sheet('A2');

  const vtvlMap = new Map<string, AnalyticsVtvlRow>();
  const makeRow = (code: string, pl1Code: string, name: string, group4: string, inC1: boolean, laborType = 'Viên chức'): AnalyticsVtvlRow => ({
    code, pl1Code, name, group: classifyVtvl(code, group4), laborType, convertedPp2: 0, needed: 0, current: 0, b1Hours: 0, taskCount: 0, inC1
  });
  const parseC3Pp2 = (r: Row): number => {
    const raw = r.nguoiQuyDoi ?? r.nguoiQuyDoiPp2;
    if (raw !== undefined && raw !== null && raw !== '') return num(raw);
    const std = num(r.gioPp2 ?? r.gioChuanPp2) || 1904;
    return std > 0 ? num(r.gioRong ?? r.gioRongNam) / std : 0;
  };
  for (const r of c1) {
    const code = str(r.maVtvl);
    if (!code) continue;
    const pl1 = findPl1Item(code);
    // Giữ nguyên văn tên VTVL và nhóm VTVL lưu trong C1 (nếu ô trống mới tra danh mục chuẩn PL1).
    vtvlMap.set(code.toUpperCase(), makeRow(code, pl1?.pl1Code || code, str(r.tenVtvl) || pl1?.positionName || code, str(r.nhomVtvl4) || pl1?.vtvlGroup4 || '', true, str(r.loaiNhanLuc) || 'Viên chức'));
  }
  const ensure = (rawCode: unknown): AnalyticsVtvlRow | null => {
    const code = str(rawCode);
    if (!code) return null;
    const key = code.toUpperCase();
    let v = vtvlMap.get(key);
    if (!v) {
      const pl1 = findPl1Item(code);
      v = makeRow(code, pl1?.pl1Code || code, pl1?.positionName || code, pl1?.vtvlGroup4 || '', false);
      vtvlMap.set(key, v);
    }
    return v;
  };
  for (const r of c3) {
    const v = ensure(r.maVtvl);
    if (v) {
      v.needed = r2(v.needed + num(r.nguoiCanBoTri));
      v.convertedPp2 = r2((v.convertedPp2 ?? 0) + parseC3Pp2(r));
    }
  }
  for (const r of b1) {
    const v = ensure(r.maVtvl);
    if (v) v.b1Hours = r2(v.b1Hours + num(r.gioTong));
  }
  for (const r of a2) {
    const v = ensure(r.maVtvl);
    if (v) v.taskCount += 1;
  }

  const staffKeys = new Set<string>();
  const personnelTypes: Record<string, number> = {};
  const staffPerVtvl = new Map<string, Set<string>>();
  d1.forEach((r, idx) => {
    const key = (str(r.maNguonLuc) || str(r.hoVaTen) || `row-${idx}`).toUpperCase();
    const vt = str(r.maVtvl).toUpperCase();
    if (vt) {
      const set = staffPerVtvl.get(vt) || new Set<string>();
      set.add(key);
      staffPerVtvl.set(vt, set);
    }
    if (staffKeys.has(key)) return;
    staffKeys.add(key);
    // Giữ nguyên văn 100% giá trị cột Loại nhân lực lưu trong CSDL (không chuẩn hóa/đổi từ ngữ).
    const rawType = str(r.loaiNhanLuc) || '(Trống)';
    personnelTypes[rawType] = (personnelTypes[rawType] || 0) + 1;
  });
  for (const [vt, set] of staffPerVtvl) {
    const v = ensure(vt);
    if (v) v.current = set.size;
  }

  const vtvlRows = Array.from(vtvlMap.values());
  const vtvlByGroup = { ql: 0, cm: 0, ht: 0, pv: 0 };
  vtvlRows.filter((v) => v.inC1).forEach((v) => { vtvlByGroup[v.group] += 1; });

  const d2 = sheet('D2');
  const d2Rows: AnalyticsD2Row[] = d2
    .filter((r) => str(r.nam))
    .map((r) => {
      const maVtvl = str(r.maVtvl);
      const vRow = maVtvl ? vtvlMap.get(maVtvl.toUpperCase()) : undefined;
      const pl1 = maVtvl ? findPl1Item(maVtvl) : undefined;
      return {
        maVtvl,
        tenVtvl: vRow?.name || pl1?.positionName || '',
        pl1Code: pl1?.pl1Code || maVtvl,
        year: str(r.nam),
        need: r2(num(r.soNguoiCanBoTri)),
        available: r2(num(r.soNguoiCoTheBoTri)),
        assigned: r2(num(r.bienCheGiao)),
        adjust: r2(num(r.deNghiDieuChinh))
      };
    });

  const forecast = YEARS.map((year) => {
    const rows = d2.filter((r) => str(r.nam) === year);
    return {
      year,
      need: r2(rows.reduce((s, r) => s + num(r.soNguoiCanBoTri), 0)),
      available: r2(rows.reduce((s, r) => s + num(r.soNguoiCoTheBoTri), 0)),
      assigned: r2(rows.reduce((s, r) => s + num(r.bienCheGiao), 0)),
      adjust: r2(rows.reduce((s, r) => s + num(r.deNghiDieuChinh), 0))
    };
  });

  const b1Hours = r2(b1.reduce((s, r) => s + num(r.gioTong), 0));
  const b2ReducedHours = r2(b2.reduce((s, r) => {
    const hasSplit = r.gioGiamSoHoa !== undefined || r.gioGiamThue !== undefined;
    return s + (hasSplit ? num(r.gioGiamSoHoa) + num(r.gioGiamThue) : Math.max(0, -num(r.gioGiam)));
  }, 0));
  const b2NewWorkHours = r2(b2.reduce((s, r) => s + num(r.gioViecMoi ?? r.gioMoi), 0));
  const b2NetHours = r2(b2.reduce((s, r) => s + num(r.gioTacDongRong ?? r.gioGiam), 0));
  const staffCurrent = staffKeys.size;
  const staffNeeded = r2(c3.reduce((s, r) => s + num(r.nguoiCanBoTri), 0));
  const staffConvertedPp2 = r2(c3.reduce((s, r) => s + parseC3Pp2(r), 0));

  return {
    missionCount: sheet('A1').length,
    taskCount: a2.length,
    vtvlCount: c1.filter((r) => str(r.maVtvl)).length,
    vtvlByGroup,
    staffConvertedPp2,
    staffCurrent,
    staffNeeded,
    b1Hours,
    b1HoursPerStaff: staffCurrent > 0 ? r2(b1Hours / staffCurrent) : 0,
    b2ReducedHours,
    b2NewWorkHours,
    b2NetHours,
    personnelTypes,
    forecast,
    d2Rows,
    vtvlRows
  };
}

/** Tổng hợp chỉ-đọc nguyên văn từ danh sách đơn vị & bảng tính PostgreSQL (không ghi CSDL). */
export function buildBghAnalyticsPayload(opts?: {
  units?: HcmuteUnit[];
  workbooks?: ServerWorkbook[];
  tickets?: StaffWorkTicket[] | null;
  source?: 'postgresql' | 'local';
  includeSheetStats?: boolean;
}): AnalyticsPayload {
  const withSheets = opts?.includeSheetStats !== false;
  const unitCatalog = opts?.units?.length ? opts.units : HCMUTE_UNITS;
  const activeWorkbooks = opts?.workbooks ?? getAllActiveServerWorkbooks();
  const ticketsByUnitMap = opts?.tickets
    ? (() => {
        const map = new Map<string, StaffWorkTicket[]>();
        for (const t of opts.tickets) {
          const uc = (t.unitCode || '').trim().toUpperCase();
          const list = map.get(uc) || [];
          list.push(t);
          map.set(uc, list);
        }
        return map;
      })()
    : null;
  const wbByUnit = new Map<string, ServerWorkbook>();
  for (const w of activeWorkbooks) {
    if (w.isDeleted) continue;
    const uc = w.unitId.toUpperCase();
    const prev = wbByUnit.get(uc);
    if (!prev || (w.currentRevision || 0) >= (prev.currentRevision || 0)) wbByUnit.set(uc, w);
  }

  const reviewLogs = getAuditLogs({ actions: REVIEW_ACTION_SET, limit: 3000 });
  const logsByUnit = new Map<string, typeof reviewLogs>();
  for (const log of reviewLogs) {
    const uc = (log.unitCode || '').toUpperCase();
    const list = logsByUnit.get(uc) || [];
    list.push(log);
    logsByUnit.set(uc, list);
  }

  const units: AnalyticsUnitRow[] = unitCatalog.map((unit) => {
    const uc = unit.code.toUpperCase();
    const wb = wbByUnit.get(uc);
    const rawUnitTickets = ticketsByUnitMap ? (ticketsByUnitMap.get(uc) || []) : getTicketsByUnit(unit.code, true);
    const tickets = rawUnitTickets.filter((t) => !t.isTestData && !t.isArchived);
    const tk = { total: tickets.length, draft: 0, pending: 0, changes: 0, approved: 0 };
    let merged = 0;
    for (const t of tickets) {
      const c = toCanonicalStatus(t.status);
      if (c === 'draft') tk.draft++;
      else if (c === 'submitted' || c === 'resubmitted') tk.pending++;
      else if (c === 'changes_requested') tk.changes++;
      else if (c === 'approved') tk.approved++;
      if (t.isMergedToB1B2) merged++;
    }

    const m = buildWorkbookMetrics(wb?.data as Record<string, Row[]> | undefined);
    const sm = buildSheetMetrics(wb?.data as Record<string, Row[]> | undefined);
    const tm = buildTicketMetrics(tickets);
    const corePopulated = wb?.data
      ? ['A1', 'A2', 'B1', 'B2_CT', 'B2', 'C1', 'C2', 'C3', 'D1', 'D2'].filter((k) => ((wb.data as Record<string, unknown[]>)[k] || []).length > 0).length
      : 0;
    const { progressPercent } = computeUnitProgressStage({
      mergedCount: merged, populatedSheetsCount: corePopulated, approvedCount: tk.approved,
      submittedCount: tk.pending, changesRequestedCount: tk.changes, draftCount: tk.draft
    });
    const meta = deriveReviewMetaFromWorkbook(wb, logsByUnit.get(uc) || []);

    return {
      unitCode: unit.code,
      unitNameVi: unit.nameVi,
      group: unit.group,
      groupLabel: UNIT_GROUPS.find((g) => g.id === unit.group)?.label || unit.group,
      reviewStatus: meta.status,
      reviewStatusLabel: REVIEW_STATUS_LABELS[meta.status],
      progressPercent,
      ...m,
      ...sm,
      ...tm,
      sheetStats: withSheets ? buildSheetStats(wb?.data as Record<string, Row[]> | undefined) : {},
      gap: r2(m.staffCurrent - m.staffNeeded),
      tickets: tk,
      errorCount: wb ? summarizeErrorCountFromWorkbookData(wb.data) : 0,
      lastUpdatedAt: wb?.updatedAt || null
    };
  });

  return { generatedAt: new Date().toISOString(), source: opts?.source || 'local', units };
}
