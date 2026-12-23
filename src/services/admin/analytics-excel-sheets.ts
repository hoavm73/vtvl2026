import * as XLSX from 'xlsx';
import type { AnalyticsUnitRow } from '@/types/bgh-analytics';
import type { HotspotFilter } from '@/components/analytics/analytics-aggregate';

export const r2 = (n: number) => Math.round(n * 100) / 100;
const SHEETS_12 = ['A1', 'A2', 'C1', 'B1', 'B2_CT', 'B2', 'C2', 'C3', 'D1', 'DU_BAO', 'D2', 'DM_SP'] as const;

export function matchesHotspot(u: AnalyticsUnitRow, h: HotspotFilter): boolean {
  if (h === 'not_submitted') return u.reviewStatus === 'chua_gui';
  if (h === 'shortage') return u.gap < 0;
  if (h === 'errors') return u.errorCount > 0 || u.kChecks.some((k) => k.hasData && !k.pass);
  if (h === 'backlog') return u.tickets.pending + u.tickets.changes > 0;
  return true;
}

export function makeAnalyticsSheet(
  title: string,
  subtitle: string,
  headers: string[],
  dataRows: Array<Array<string | number | null>>
): XLSX.WorkSheet {
  const aoa: Array<Array<string | number | null>> = [
    ['TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT TP.HCM (HCM-UTE) — THỐNG KÊ ĐIỀU HÀNH ĐỀ ÁN VỊ TRÍ VIỆC LÀM'],
    [title],
    [subtitle],
    [],
    headers,
    ...dataRows
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = headers.map((h, colIdx) => {
    let maxLen = h.length;
    for (const row of dataRows) {
      const cell = row[colIdx];
      const len = cell === null || cell === undefined ? 0 : String(cell).length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(52, Math.max(12, maxLen + 3)) };
  });
  return ws;
}

export function sanitizeFileSlug(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/gi, 'd')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || 'Toan_truong'
  );
}

export function buildProgressWorkbook(wb: XLSX.WorkBook, units: AnalyticsUnitRow[], scopeMeta: string): void {
  const kFmt = (u: AnalyticsUnitRow, idx: number) => {
    const k = u.kChecks?.[idx];
    if (!k || !k.hasData) return 'Chưa có';
    return k.pass ? 'Đạt' : `${k.errors} lỗi`;
  };
  const headers = [
    'Mã đơn vị', 'Tên đơn vị', 'Khối đơn vị', 'Trạng thái thẩm định', 'Tiến độ (%)', 'Số biểu có dữ liệu (/12)',
    'Người kê khai phiếu', 'Tổng phiếu', 'Phiếu đã duyệt', 'Phiếu chờ duyệt', 'Phiếu yêu cầu bổ sung', 'Phiếu nháp',
    'Số cảnh báo bảng biểu', 'K1', 'K2', 'K3', 'K4', 'K5', 'K6'
  ];
  const rows: Array<Array<string | number | null>> = [
    [
      'TỔNG CỘNG', `${units.length} đơn vị`, '', '',
      units.length ? Math.round(units.reduce((s, u) => s + u.progressPercent, 0) / units.length) : 0, '',
      units.reduce((s, u) => s + u.ticketOwners, 0),
      units.reduce((s, u) => s + u.tickets.total, 0),
      units.reduce((s, u) => s + u.tickets.approved, 0),
      units.reduce((s, u) => s + u.tickets.pending, 0),
      units.reduce((s, u) => s + u.tickets.changes, 0),
      units.reduce((s, u) => s + u.tickets.draft, 0),
      units.reduce((s, u) => s + u.errorCount, 0),
      '', '', '', '', '', ''
    ],
    ...units.map((u) => [
      u.unitCode, u.unitNameVi, u.groupLabel, u.reviewStatusLabel, u.progressPercent, u.populatedSheets,
      u.ticketOwners, u.tickets.total, u.tickets.approved, u.tickets.pending, u.tickets.changes, u.tickets.draft,
      u.errorCount, kFmt(u, 0), kFmt(u, 1), kFmt(u, 2), kFmt(u, 3), kFmt(u, 4), kFmt(u, 5)
    ])
  ];
  XLSX.utils.book_append_sheet(
    wb,
    makeAnalyticsSheet('CHUYÊN ĐỀ 4: TIẾN ĐỘ HỒ SƠ, PHIẾU CÔNG VIỆC & KIỂM TRA CHÉO K1–K6', scopeMeta, headers, rows),
    '1_Tien_Do_Phieu_K1_K6'
  );

  const sHeaders = ['Mã đơn vị', 'Tên đơn vị', ...SHEETS_12];
  const sRows = units.map((u) => [u.unitCode, u.unitNameVi, ...SHEETS_12.map((k) => u.sheetRows?.[k] || 0)]);
  XLSX.utils.book_append_sheet(
    wb,
    makeAnalyticsSheet('SỐ DÒNG DỮ LIỆU CHI TIẾT TRÊN 12 BIỂU THEO ĐƠN VỊ', scopeMeta, sHeaders, sRows),
    '2_So_Dong_12_Bieu'
  );
}

export function buildRankingWorkbook(
  wb: XLSX.WorkBook,
  units: AnalyticsUnitRow[],
  hotspot: HotspotFilter,
  scopeMeta: string
): void {
  const list = units.filter((u) => matchesHotspot(u, hotspot));
  const sumCur = r2(list.reduce((s, u) => s + u.staffCurrent, 0));
  const sumNeed = r2(list.reduce((s, u) => s + u.staffNeeded, 0));
  const sumB1 = r2(list.reduce((s, u) => s + u.b1Hours, 0));
  const headers = [
    'Mã đơn vị', 'Tên đơn vị', 'Khối đơn vị', 'Trạng thái thẩm định', 'Tiến độ (%)', 'Biểu có dữ liệu (/12)',
    'VTVL (C1)', 'Hiện có (D1)', 'Nhu cầu (C3)', 'Chênh lệch (D1 − C3)',
    'Giờ B1', 'Giờ B1/người', 'Tác động ròng B2', 'Phiếu đã duyệt', 'Tổng phiếu', 'Cảnh báo', 'Cập nhật gần nhất'
  ];
  const rows: Array<Array<string | number | null>> = [
    [
      'TỔNG CỘNG', `${list.length} đơn vị`, '', '',
      list.length ? Math.round(list.reduce((s, u) => s + u.progressPercent, 0) / list.length) : 0, '',
      list.reduce((s, u) => s + u.vtvlCount, 0),
      sumCur, sumNeed, r2(sumCur - sumNeed),
      sumB1, sumCur > 0 ? r2(sumB1 / sumCur) : 0,
      r2(list.reduce((s, u) => s + u.b2NetHours, 0)),
      list.reduce((s, u) => s + u.tickets.approved, 0),
      list.reduce((s, u) => s + u.tickets.total, 0),
      list.reduce((s, u) => s + u.errorCount, 0), ''
    ],
    ...list.map((u) => [
      u.unitCode, u.unitNameVi, u.groupLabel, u.reviewStatusLabel, u.progressPercent, u.populatedSheets,
      u.vtvlCount, u.staffCurrent, u.staffNeeded, u.gap,
      r2(u.b1Hours), u.staffCurrent > 0 ? r2(u.b1HoursPerStaff) : null, r2(u.b2NetHours),
      u.tickets.approved, u.tickets.total, u.errorCount, u.lastUpdatedAt || ''
    ])
  ];
  XLSX.utils.book_append_sheet(
    wb,
    makeAnalyticsSheet('CHUYÊN ĐỀ 5: BẢNG TỔNG HỢP & ĐỐI CHIẾU ĐƠN VỊ', scopeMeta, headers, rows),
    '1_Bang_Tong_Hop_Don_Vi'
  );
}
