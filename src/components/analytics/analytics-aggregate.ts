import type { AnalyticsUnitRow, AnalyticsYearRow } from '@/types/bgh-analytics';

export interface AnalyticsTotals {
  unitCount: number;
  submittedUnits: number;
  approvedUnits: number;
  missionCount: number;
  taskCount: number;
  vtvlCount: number;
  vtvlByGroup: { ql: number; cm: number; ht: number; pv: number };
  staffCurrent: number;
  staffNeeded: number;
  gap: number;
  b1Hours: number;
  b2NetHours: number;
  personnelTypes: Record<string, number>;
  tickets: { total: number; draft: number; pending: number; changes: number; approved: number };
  statusCounts: Record<string, number>;
  forecast: AnalyticsYearRow[];
  errorCount: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function aggregateUnits(units: AnalyticsUnitRow[]): AnalyticsTotals {
  const t: AnalyticsTotals = {
    unitCount: units.length, submittedUnits: 0, approvedUnits: 0, missionCount: 0, taskCount: 0, vtvlCount: 0,
    vtvlByGroup: { ql: 0, cm: 0, ht: 0, pv: 0 }, staffCurrent: 0, staffNeeded: 0, gap: 0, b1Hours: 0, b2NetHours: 0,
    personnelTypes: {}, tickets: { total: 0, draft: 0, pending: 0, changes: 0, approved: 0 }, statusCounts: {},
    forecast: ['2027', '2028', '2029', '2030', '2031'].map((year) => ({ year, need: 0, available: 0 })), errorCount: 0
  };
  for (const u of units) {
    if (u.reviewStatus !== 'chua_gui') t.submittedUnits++;
    if (u.reviewStatus === 'dat_yeu_cau' || u.reviewStatus === 'da_khoa') t.approvedUnits++;
    t.statusCounts[u.reviewStatus] = (t.statusCounts[u.reviewStatus] || 0) + 1;
    t.missionCount += u.missionCount;
    t.taskCount += u.taskCount;
    t.vtvlCount += u.vtvlCount;
    (Object.keys(t.vtvlByGroup) as Array<keyof AnalyticsTotals['vtvlByGroup']>).forEach((k) => { t.vtvlByGroup[k] += u.vtvlByGroup[k]; });
    t.staffCurrent += u.staffCurrent;
    t.staffNeeded += u.staffNeeded;
    t.b1Hours += u.b1Hours;
    t.b2NetHours += u.b2NetHours;
    t.errorCount += u.errorCount;
    for (const [k, v] of Object.entries(u.personnelTypes)) t.personnelTypes[k] = (t.personnelTypes[k] || 0) + v;
    (Object.keys(t.tickets) as Array<keyof AnalyticsTotals['tickets']>).forEach((k) => { t.tickets[k] += u.tickets[k]; });
    u.forecast.forEach((f, i) => {
      if (!t.forecast[i]) return;
      t.forecast[i].need += f.need;
      t.forecast[i].available += f.available;
    });
  }
  t.staffNeeded = r2(t.staffNeeded);
  t.gap = r2(t.staffCurrent - t.staffNeeded);
  t.b1Hours = Math.round(t.b1Hours);
  t.b2NetHours = Math.round(t.b2NetHours);
  t.forecast = t.forecast.map((f) => ({ ...f, need: r2(f.need), available: r2(f.available) }));
  return t;
}

/** Chuẩn hóa tiếng Việt không dấu để tìm kiếm từ khóa biểu đồ. */
export function normalizeSearchText(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().trim();
}

export function gapLabel(gap: number): string {
  if (gap > 0) return `Thừa ${gap}`;
  if (gap < 0) return `Thiếu ${Math.abs(gap)}`;
  return 'Cân bằng';
}

export const PERSONNEL_COLORS: Record<string, string> = {
  'Viên chức': '#0072BC',
  'Hợp đồng lao động': '#5b9bd5',
  'Hợp đồng khoán việc': '#8fb8de',
  'Thuê dịch vụ': '#f99c00',
  'Chưa phân loại': '#cbd5e1'
};

export const TICKET_PARTS = [
  { key: 'approved', label: 'Đã duyệt', color: '#00b87a' },
  { key: 'pending', label: 'Chờ duyệt', color: '#006cee' },
  { key: 'changes', label: 'Yêu cầu bổ sung', color: '#f99c00' },
  { key: 'draft', label: 'Nháp', color: '#cbd5e1' }
] as const;

export const GROUP_SHORT_LABEL: Record<string, string> = {
  'khoa-vien': 'Khoa & Viện',
  'phong-ban': 'Phòng & Ban',
  'trung-tam': 'Trung tâm',
  'dang-doanthe': 'Đảng – Đoàn thể'
};
