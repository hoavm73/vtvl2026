/** Kiểu dữ liệu dùng chung (client + server) cho Dashboard thống kê điều hành Ban Giám hiệu. */

export interface AnalyticsVtvlRow {
  code: string;
  pl1Code: string;
  name: string;
  group: 'ql' | 'cm' | 'ht' | 'pv';
  laborType?: string;
  convertedPp2?: number;
  needed: number;
  current: number;
  b1Hours: number;
  taskCount: number;
  inC1: boolean;
}

export interface AnalyticsYearRow {
  year: string;
  need: number;
  available: number;
  assigned: number;
  adjust: number;
}

export interface AnalyticsD2Row {
  maVtvl: string;
  tenVtvl: string;
  pl1Code: string;
  year: string;
  need: number;
  available: number;
  assigned: number;
  adjust: number;
}

export interface AnalyticsOwnerRow {
  name: string;
  count: number;
  approved: number;
  hours: number;
}

export interface AnalyticsKCheck {
  code: string;
  label: string;
  pass: boolean;
  errors: number;
  hasData: boolean;
}

export interface AnalyticsColumnStat {
  filled: number;
  distinct: number;
  dupRows: number;
  top: Record<string, number>;
  lenBuckets?: Record<string, number>;
  sum?: number;
  nonZero?: number;
  min?: number | null;
  max?: number | null;
}

export interface AnalyticsSheetStat {
  rows: number;
  filledCells: number;
  totalCells: number;
  cols: Record<string, AnalyticsColumnStat>;
}

export interface AnalyticsUnitRow {
  unitCode: string;
  unitNameVi: string;
  group: string;
  groupLabel: string;
  reviewStatus: string;
  reviewStatusLabel: string;
  progressPercent: number;
  missionCount: number;
  taskCount: number;
  vtvlCount: number;
  vtvlByGroup: { ql: number; cm: number; ht: number; pv: number };
  staffConvertedPp2?: number;
  staffCurrent: number;
  staffNeeded: number;
  gap: number;
  b1Hours: number;
  b1HoursPerStaff: number;
  b2ReducedHours: number;
  b2NewWorkHours: number;
  b2NetHours: number;
  personnelTypes: Record<string, number>;
  tickets: { total: number; draft: number; pending: number; changes: number; approved: number };
  errorCount: number;
  forecast: AnalyticsYearRow[];
  d2Rows: AnalyticsD2Row[];
  vtvlRows: AnalyticsVtvlRow[];
  ticketOwners: number;
  topOwners: AnalyticsOwnerRow[];
  ticketsByMission: Array<{ code: string; count: number }>;
  ticketHours: number;
  approvedTicketHours: number;
  mergedCount: number;
  revisedCount: number;
  sheetRows: Record<string, number>;
  kChecks: AnalyticsKCheck[];
  populatedSheets: number;
  sheetStats: Record<string, AnalyticsSheetStat>;
  lastUpdatedAt: string | null;
}

export interface AnalyticsPayload {
  generatedAt: string;
  source: 'postgresql' | 'local';
  units: AnalyticsUnitRow[];
}

export const REVIEW_STATUS_ORDER: Array<{ key: string; label: string; color: string }> = [
  { key: 'chua_gui', label: 'Chưa gửi', color: '#cbd5e1' },
  { key: 'cho_tham_dinh', label: 'Chờ thẩm định', color: '#8fb8de' },
  { key: 'da_gui_lai', label: 'Đã gửi lại', color: '#5b9bd5' },
  { key: 'dang_tham_dinh', label: 'Đang thẩm định', color: '#006cee' },
  { key: 'can_bo_sung', label: 'Cần bổ sung', color: '#f99c00' },
  { key: 'dat_yeu_cau', label: 'Đạt yêu cầu', color: '#00b87a' },
  { key: 'da_khoa', label: 'Đã khóa', color: '#004776' }
];

export const VTVL_GROUP_META: Record<AnalyticsVtvlRow['group'], { label: string; color: string }> = {
  ql: { label: 'Quản lý', color: '#004776' },
  cm: { label: 'Chuyên môn, nghiệp vụ', color: '#0072BC' },
  ht: { label: 'Hỗ trợ', color: '#5b9bd5' },
  pv: { label: 'Phục vụ', color: '#a7c7e7' }
};

/** Bảng màu biểu đồ chuẩn nhận diện HCM-UTE (xanh thương hiệu → xanh nhạt, đỏ nhấn). */
export const HCMUTE_CHART_COLORS = ['#0072BC', '#004776', '#006cee', '#5b9bd5', '#8fb8de', '#ED1C24', '#00b87a', '#f99c00'];
