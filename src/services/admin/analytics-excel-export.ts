import * as XLSX from 'xlsx';
import type { AnalyticsD2Row, AnalyticsUnitRow } from '@/types/bgh-analytics';
import { VTVL_GROUP_META } from '@/types/bgh-analytics';
import type { HotspotFilter, OverviewSubTab } from '@/components/analytics/analytics-aggregate';
import { buildYearlyMatrixRows, groupYearlyRowsByUnit } from '@/components/analytics/AnalyticsYearlyPersonnelTable';
import { buildProgressWorkbook, buildRankingWorkbook, makeAnalyticsSheet, r2, sanitizeFileSlug } from './analytics-excel-sheets';

export interface RoadmapFilterState { unitCodes: string[]; vtvl: string; }

let roadmapFilter: RoadmapFilterState = { unitCodes: [], vtvl: 'ALL' };
const roadmapListeners = new Set<() => void>();

export const getRoadmapFilterState = (): RoadmapFilterState => roadmapFilter;

export function setRoadmapFilterState(patch: Partial<RoadmapFilterState>): void {
  const next: RoadmapFilterState = { unitCodes: patch.unitCodes ?? roadmapFilter.unitCodes, vtvl: patch.vtvl ?? roadmapFilter.vtvl };
  if (next.vtvl === roadmapFilter.vtvl && next.unitCodes.length === roadmapFilter.unitCodes.length && next.unitCodes.every((c, i) => c === roadmapFilter.unitCodes[i])) return;
  roadmapFilter = next;
  for (const fn of roadmapListeners) fn();
}

export function subscribeRoadmapFilterState(listener: () => void): () => void {
  roadmapListeners.add(listener);
  return () => { roadmapListeners.delete(listener); };
}

function buildRoadmapYearStats(units: AnalyticsUnitRow[], effectiveVtvl: string) {
  const isSingle = units.length === 1;
  const d2All: AnalyticsD2Row[] = [];
  for (const u of units) if (u.d2Rows?.length) d2All.push(...u.d2Rows);
  const byYear = new Map<string, { need: number; available: number; assigned: number; adjust: number }>();
  for (const r of d2All) {
    if (!r.year) continue;
    const vKey = isSingle ? r.maVtvl : r.pl1Code || r.maVtvl;
    if (effectiveVtvl !== 'ALL' && vKey.toUpperCase() !== effectiveVtvl.toUpperCase()) continue;
    const cur = byYear.get(r.year) || { need: 0, available: 0, assigned: 0, adjust: 0 };
    cur.need += r.need;
    cur.available += r.available;
    cur.assigned += r.assigned;
    cur.adjust += r.adjust;
    byYear.set(r.year, cur);
  }
  const years = Array.from(byYear.keys()).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  return years.map((year, idx) => {
    const cur = byYear.get(year)!;
    const prev = idx > 0 ? byYear.get(years[idx - 1])!.need : null;
    return {
      year,
      need: r2(cur.need),
      available: r2(cur.available),
      assigned: r2(cur.assigned),
      adjust: r2(cur.adjust),
      deltaFromPrev: prev === null ? null : r2(cur.need - prev)
    };
  });
}

function buildRoadmapWorkbook(wb: XLSX.WorkBook, scopedUnits: AnalyticsUnitRow[], baseScopeMeta: string): string {
  const validCodes = roadmapFilter.unitCodes.filter((c) => scopedUnits.some((u) => u.unitCode === c));
  const hasTickFilter = scopedUnits.length > 1 && validCodes.length > 0 && validCodes.length < scopedUnits.length;
  const effectiveUnits = hasTickFilter
    ? scopedUnits.filter((u) => validCodes.includes(u.unitCode))
    : scopedUnits;
  const isSingle = effectiveUnits.length === 1;
  const allRows = buildYearlyMatrixRows(effectiveUnits);
  const vtvl = roadmapFilter.vtvl;
  const hasValidVtvl =
    vtvl !== 'ALL' &&
    allRows.some((r) => !r.isEmptyUnit && (isSingle ? r.maVtvl : r.pl1Code || r.maVtvl).toUpperCase() === vtvl.toUpperCase());
  const effVtvl = hasValidVtvl ? vtvl : 'ALL';

  const rows =
    effVtvl === 'ALL'
      ? allRows
      : allRows.filter(
          (r) => !r.isEmptyUnit && (isSingle ? r.maVtvl : r.pl1Code || r.maVtvl).toUpperCase() === effVtvl.toUpperCase()
        );

  const notes: string[] = [baseScopeMeta];
  if (hasTickFilter) notes.push(`Đơn vị đã chọn (${validCodes.length}): ${validCodes.join(', ')}`);
  if (effVtvl !== 'ALL') notes.push(`Mã VTVL: ${effVtvl}`);
  const note = notes.join(' | ');

  const unitMap = new Map(effectiveUnits.map((u) => [u.unitCode, u]));
  const unitSet = new Set<string>();
  let vtvlCount = 0;
  const sum = { d1: 0, pp2: 0, c3: 0, y27: 0, y28: 0, y29: 0, y30: 0, y31: 0 };
  for (const r of rows) {
    unitSet.add(r.unitCode);
    if (!r.isEmptyUnit) vtvlCount++;
    sum.d1 += r.d1_2026;
    sum.pp2 += r.pp2_2026;
    sum.c3 += r.c3_2026;
    sum.y27 += r.d2_2027 ?? 0;
    sum.y28 += r.d2_2028 ?? 0;
    sum.y29 += r.d2_2029 ?? 0;
    sum.y30 += r.d2_2030 ?? 0;
    sum.y31 += r.d2_2031 ?? 0;
  }

  const headers = [
    'Mã đơn vị', 'Tên đơn vị', 'Khối đơn vị', 'Mã VTVL', 'Tên vị trí việc làm',
    'Hiện có 2026 (D1)', 'Người quy đổi PP2', 'Nhu cầu 2026 (C3)', 'Chênh lệch 2026 (D1 − C3)',
    'Nhu cầu 2027 (D2)', 'Nhu cầu 2028 (D2)', 'Nhu cầu 2029 (D2)', 'Nhu cầu 2030 (D2)', 'Nhu cầu 2031 (D2)'
  ];
  const grouped = groupYearlyRowsByUnit(rows, 'unitCode', true);
  const body: Array<Array<string | number | null>> = [
    [
      'TỔNG CỘNG', `${unitSet.size} đơn vị`, '', `${vtvlCount} vị trí`, '',
      r2(sum.d1), r2(sum.pp2), r2(sum.c3), r2(sum.d1 - sum.c3),
      r2(sum.y27), r2(sum.y28), r2(sum.y29), r2(sum.y30), r2(sum.y31)
    ]
  ];
  for (const g of grouped) {
    const u = unitMap.get(g.unitCode);
    if (g.isEmptyUnit) {
      body.push([g.unitCode, g.unitNameVi, u?.groupLabel || '', 'Chưa kê khai', '', null, null, null, null, null, null, null, null, null]);
      continue;
    }
    body.push([
      g.unitCode, g.unitNameVi, u?.groupLabel || '', `Tổng đơn vị (${g.vtvlCount} vị trí)`, '',
      g.d1_2026, g.pp2_2026, g.c3_2026, r2(g.d1_2026 - g.c3_2026),
      g.d2_2027, g.d2_2028, g.d2_2029, g.d2_2030, g.d2_2031
    ]);
    for (const r of g.rows) {
      body.push([
        '', '', u?.groupLabel || '', r.maVtvl, r.tenVtvl || r.maVtvl,
        r.d1_2026, r.pp2_2026, r.c3_2026, r2(r.d1_2026 - r.c3_2026),
        r.d2_2027, r.d2_2028, r.d2_2029, r.d2_2030, r.d2_2031
      ]);
    }
  }
  XLSX.utils.book_append_sheet(
    wb,
    makeAnalyticsSheet('CHUYÊN ĐỀ 1: LỘ TRÌNH NHÂN SỰ THEO TỪNG NĂM (2026–2031)', note, headers, body),
    '1_Lo_Trinh_2026_2031'
  );

  const yStats = buildRoadmapYearStats(effectiveUnits, effVtvl);
  if (yStats.length > 0) {
    const yHeaders = ['Năm dự báo', 'Người cần bố trí (D2)', 'Tăng/giảm so năm trước', 'Có thể bố trí (D1)', 'Biên chế giao', 'Đề nghị điều chỉnh'];
    const yRows = yStats.map((s) => [`Năm ${s.year}`, s.need, s.deltaFromPrev, s.available, s.assigned, s.adjust]);
    XLSX.utils.book_append_sheet(wb, makeAnalyticsSheet('TỔNG HỢP PHƯƠNG ÁN NHÂN SỰ 5 NĂM (2027–2031)', note, yHeaders, yRows), '2_Tong_Hop_5_Nam');
  }

  if (hasTickFilter) {
    return validCodes.length <= 3 ? `So_sanh_${validCodes.join('_')}` : `So_sanh_${validCodes.length}_don_vi`;
  }
  return '';
}

function buildStaffWorkbook(wb: XLSX.WorkBook, units: AnalyticsUnitRow[], scopeMeta: string) {
  const sumCur = r2(units.reduce((s, u) => s + u.staffCurrent, 0));
  const sumNeed = r2(units.reduce((s, u) => s + u.staffNeeded, 0));
  const sumVtvl = units.reduce((s, u) => s + u.vtvlCount, 0);
  const uHeaders = [
    'Mã đơn vị', 'Tên đơn vị', 'Khối đơn vị', 'Số VTVL (C1)',
    'Nhóm Quản lý', 'Nhóm Chuyên môn', 'Nhóm Hỗ trợ', 'Nhóm Phục vụ',
    'Hiện có 30/9/2026 (D1)', 'Nhu cầu (C3)', 'Chênh lệch (D1 − C3)'
  ];
  const uRows: Array<Array<string | number | null>> = [
    [
      'TỔNG CỘNG', `${units.length} đơn vị`, '', sumVtvl,
      units.reduce((s, u) => s + u.vtvlByGroup.ql, 0),
      units.reduce((s, u) => s + u.vtvlByGroup.cm, 0),
      units.reduce((s, u) => s + u.vtvlByGroup.ht, 0),
      units.reduce((s, u) => s + u.vtvlByGroup.pv, 0),
      sumCur, sumNeed, r2(sumCur - sumNeed)
    ],
    ...units.map((u) => [
      u.unitCode, u.unitNameVi, u.groupLabel, u.vtvlCount,
      u.vtvlByGroup.ql, u.vtvlByGroup.cm, u.vtvlByGroup.ht, u.vtvlByGroup.pv,
      u.staffCurrent, u.staffNeeded, u.gap
    ])
  ];
  XLSX.utils.book_append_sheet(wb, makeAnalyticsSheet('CHUYÊN ĐỀ 2: NHÂN LỰC & VỊ TRÍ VIỆC LÀM THEO ĐƠN VỊ', scopeMeta, uHeaders, uRows), '1_Nhan_Luc_Don_Vi');

  const vRows: Array<Array<string | number | null>> = [];
  const pTypes = new Map<string, number>();
  for (const u of units) {
    for (const [k, cnt] of Object.entries(u.personnelTypes || {})) pTypes.set(k, (pTypes.get(k) || 0) + cnt);
    for (const v of u.vtvlRows || []) {
      if (!v.code || (!v.inC1 && v.current === 0 && v.needed === 0)) continue;
      vRows.push([
        u.unitCode, u.unitNameVi, v.code, v.name, VTVL_GROUP_META[v.group]?.label || v.group,
        v.taskCount, r2(v.current), r2(v.needed), r2(v.current - v.needed)
      ]);
    }
  }
  XLSX.utils.book_append_sheet(
    wb,
    makeAnalyticsSheet('CHI TIẾT NHÂN LỰC & SỐ CÔNG VIỆC THEO TỪNG MÃ VTVL', scopeMeta, ['Mã đơn vị', 'Tên đơn vị', 'Mã VTVL', 'Tên vị trí việc làm', 'Nhóm VTVL', 'Số công việc (A2)', 'Hiện có (D1)', 'Nhu cầu (C3)', 'Chênh lệch (D1 − C3)'], vRows),
    '2_Chi_Tiet_Ma_VTVL'
  );
  const totalP = Array.from(pTypes.values()).reduce((s, n) => s + n, 0);
  const pRows = Array.from(pTypes.entries()).sort((a, b) => b[1] - a[1]).map(([label, cnt]) => [label, cnt, totalP > 0 ? r2((cnt / totalP) * 100) : 0]);
  XLSX.utils.book_append_sheet(wb, makeAnalyticsSheet('CƠ CẤU LOẠI NHÂN LỰC (BIỂU D1)', scopeMeta, ['Loại nhân lực (D1)', 'Số người', 'Tỷ trọng (%)'], pRows), '3_Loai_Nhan_Luc_D1');
}

function buildWorkloadWorkbook(wb: XLSX.WorkBook, units: AnalyticsUnitRow[], scopeMeta: string) {
  const sumCur = r2(units.reduce((s, u) => s + u.staffCurrent, 0));
  const sumB1 = r2(units.reduce((s, u) => s + u.b1Hours, 0));
  const sumRed = r2(units.reduce((s, u) => s + u.b2ReducedHours, 0));
  const sumNew = r2(units.reduce((s, u) => s + u.b2NewWorkHours, 0));
  const sumNet = r2(units.reduce((s, u) => s + u.b2NetHours, 0));
  const headers = [
    'Mã đơn vị', 'Tên đơn vị', 'Khối đơn vị', 'Số nhiệm vụ (A1)', 'Số công việc (A2)',
    'Giờ phiếu kê khai', 'Giờ phiếu đã duyệt', 'Tổng giờ Biểu B1', 'Hiện có (D1)',
    'Giờ B1 bình quân / người', 'Giờ giảm hợp lệ (B2)', 'Giờ việc mới (B2)', 'Tác động ròng B2', 'Giờ ròng sau B2'
  ];
  const rows: Array<Array<string | number | null>> = [
    [
      'TỔNG CỘNG', `${units.length} đơn vị`, '',
      units.reduce((s, u) => s + u.missionCount, 0),
      units.reduce((s, u) => s + u.taskCount, 0),
      r2(units.reduce((s, u) => s + u.ticketHours, 0)),
      r2(units.reduce((s, u) => s + u.approvedTicketHours, 0)),
      sumB1, sumCur, sumCur > 0 ? r2(sumB1 / sumCur) : 0,
      sumRed, sumNew, sumNet, r2(Math.max(0, sumB1 + sumNet))
    ],
    ...units.map((u) => [
      u.unitCode, u.unitNameVi, u.groupLabel, u.missionCount, u.taskCount,
      r2(u.ticketHours), r2(u.approvedTicketHours), r2(u.b1Hours), u.staffCurrent,
      u.staffCurrent > 0 ? r2(u.b1HoursPerStaff) : null,
      r2(u.b2ReducedHours), r2(u.b2NewWorkHours), r2(u.b2NetHours), r2(Math.max(0, u.b1Hours + u.b2NetHours))
    ])
  ];
  XLSX.utils.book_append_sheet(wb, makeAnalyticsSheet('CHUYÊN ĐỀ 3: KHỐI LƯỢNG CÔNG VIỆC & CHUYỂN ĐỔI SỐ (BIỂU B1 – B2)', scopeMeta, headers, rows), '1_Khoi_Luong_B1_B2');

  const vRows: Array<Array<string | number | null>> = [];
  for (const u of units) {
    for (const v of u.vtvlRows || []) {
      if (!v.code || (v.b1Hours === 0 && v.taskCount === 0 && !v.inC1)) continue;
      vRows.push([u.unitCode, u.unitNameVi, v.code, v.name, v.taskCount, r2(v.b1Hours), r2(v.current), r2(v.needed)]);
    }
  }
  XLSX.utils.book_append_sheet(
    wb,
    makeAnalyticsSheet('KHỐI LƯỢNG GIỜ BIỂU B1 CHI TIẾT THEO MÃ VTVL', scopeMeta, ['Mã đơn vị', 'Tên đơn vị', 'Mã VTVL', 'Tên vị trí việc làm', 'Số công việc (A2)', 'Tổng giờ B1', 'Hiện có (D1)', 'Nhu cầu (C3)'], vRows),
    '2_Gio_B1_Theo_VTVL'
  );
}

const TAB_FILE_PREFIX: Record<OverviewSubTab, string> = {
  roadmap: '1_Lo_Trinh_Nhan_Su_2026_2031',
  staff: '2_Nhan_Luc_Va_VTVL',
  workload: '3_Khoi_Luong_Va_So_Hoa_B1_B2',
  progress: '4_Tien_Do_Phieu_Va_K1_K6',
  ranking: '5_Bang_Tong_Hop_Don_Vi'
};

export function exportOverviewSubTabExcel(params: {
  subTab: OverviewSubTab;
  units: AnalyticsUnitRow[];
  scopeLabel: string;
  hotspot?: HotspotFilter;
  onError?: (message: string) => void;
}): void {
  try {
    const { subTab, units, scopeLabel, hotspot = 'all' } = params;
    const wb = XLSX.utils.book_new();
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const scopeMeta = `Phạm vi: ${scopeLabel} | Thời điểm xuất: ${now.toLocaleString('vi-VN')}`;

    let customSlug = '';
    if (subTab === 'roadmap') customSlug = buildRoadmapWorkbook(wb, units, scopeMeta);
    else if (subTab === 'staff') buildStaffWorkbook(wb, units, scopeMeta);
    else if (subTab === 'workload') buildWorkloadWorkbook(wb, units, scopeMeta);
    else if (subTab === 'progress') buildProgressWorkbook(wb, units, scopeMeta);
    else buildRankingWorkbook(wb, units, hotspot, scopeMeta);

    const slug = customSlug || sanitizeFileSlug(scopeLabel);
    const fileName = `HCM-UTE_VTVL_${TAB_FILE_PREFIX[subTab]}_${slug}_${stamp}.xlsx`;
    XLSX.writeFile(wb, fileName);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Không thể xuất tệp Excel.';
    params.onError?.(`Lỗi khi tạo tệp Excel: ${msg}`);
  }
}
