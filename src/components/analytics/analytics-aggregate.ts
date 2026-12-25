import type { AnalyticsUnitRow, AnalyticsYearRow } from '@/types/bgh-analytics';
import { HCMUTE_CHART_COLORS } from '@/types/bgh-analytics';

export type OverviewSubTab = 'roadmap' | 'staff' | 'workload' | 'progress' | 'ranking';
export type HotspotFilter = 'all' | 'not_submitted' | 'shortage' | 'errors' | 'backlog';

export interface AnalyticsTotals {
  unitCount: number;
  submittedUnits: number;
  approvedUnits: number;
  notSubmittedUnits: number;
  shortageUnits: number;
  errorUnits: number;
  backlogUnits: number;
  missionCount: number;
  taskCount: number;
  vtvlCount: number;
  vtvlByGroup: { ql: number; cm: number; ht: number; pv: number };
  staffConvertedPp2: number;
  staffCurrent: number;
  staffNeeded: number;
  gap: number;
  b1Hours: number;
  b1HoursPerStaff: number;
  b2ReducedHours: number;
  b2NewWorkHours: number;
  b2NetHours: number;
  ticketHours: number;
  approvedTicketHours: number;
  personnelTypes: Record<string, number>;
  tickets: { total: number; draft: number; pending: number; changes: number; approved: number };
  statusCounts: Record<string, number>;
  forecast: AnalyticsYearRow[];
  errorCount: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function aggregateUnits(units: AnalyticsUnitRow[]): AnalyticsTotals {
  const t: AnalyticsTotals = {
    unitCount: units.length, submittedUnits: 0, approvedUnits: 0,
    notSubmittedUnits: 0, shortageUnits: 0, errorUnits: 0, backlogUnits: 0,
    missionCount: 0, taskCount: 0, vtvlCount: 0,
    vtvlByGroup: { ql: 0, cm: 0, ht: 0, pv: 0 }, staffConvertedPp2: 0, staffCurrent: 0, staffNeeded: 0, gap: 0,
    b1Hours: 0, b1HoursPerStaff: 0, b2ReducedHours: 0, b2NewWorkHours: 0, b2NetHours: 0,
    ticketHours: 0, approvedTicketHours: 0,
    personnelTypes: {}, tickets: { total: 0, draft: 0, pending: 0, changes: 0, approved: 0 }, statusCounts: {},
    forecast: ['2027', '2028', '2029', '2030', '2031'].map((year) => ({ year, need: 0, available: 0, assigned: 0, adjust: 0 })), errorCount: 0
  };
  for (const u of units) {
    if (u.reviewStatus !== 'chua_gui') t.submittedUnits++;
    else t.notSubmittedUnits++;
    if (u.reviewStatus === 'dat_yeu_cau' || u.reviewStatus === 'da_khoa') t.approvedUnits++;
    if (u.gap < 0) t.shortageUnits++;
    if (u.errorCount > 0 || u.kChecks.some((k) => k.hasData && !k.pass)) t.errorUnits++;
    if (u.tickets.pending + u.tickets.changes > 0) t.backlogUnits++;

    t.statusCounts[u.reviewStatus] = (t.statusCounts[u.reviewStatus] || 0) + 1;
    t.missionCount += u.missionCount;
    t.taskCount += u.taskCount;
    t.vtvlCount += u.vtvlCount;
    (Object.keys(t.vtvlByGroup) as Array<keyof AnalyticsTotals['vtvlByGroup']>).forEach((k) => { t.vtvlByGroup[k] += u.vtvlByGroup[k]; });
    t.staffConvertedPp2 += u.staffConvertedPp2 || 0;
    t.staffCurrent += u.staffCurrent;
    t.staffNeeded += u.staffNeeded;
    t.b1Hours += u.b1Hours;
    t.b2ReducedHours += u.b2ReducedHours || 0;
    t.b2NewWorkHours += u.b2NewWorkHours || 0;
    t.b2NetHours += u.b2NetHours;
    t.ticketHours += u.ticketHours;
    t.approvedTicketHours += u.approvedTicketHours;
    t.errorCount += u.errorCount;
    for (const [k, v] of Object.entries(u.personnelTypes)) t.personnelTypes[k] = (t.personnelTypes[k] || 0) + v;
    (Object.keys(t.tickets) as Array<keyof AnalyticsTotals['tickets']>).forEach((k) => { t.tickets[k] += u.tickets[k]; });
    u.forecast.forEach((f, i) => {
      if (!t.forecast[i]) return;
      t.forecast[i].need += f.need;
      t.forecast[i].available += f.available;
      t.forecast[i].assigned += f.assigned || 0;
      t.forecast[i].adjust += f.adjust || 0;
    });
  }
  t.staffConvertedPp2 = r2(t.staffConvertedPp2);
  t.staffNeeded = r2(t.staffNeeded);
  t.gap = r2(t.staffCurrent - t.staffNeeded);
  t.b1Hours = r2(t.b1Hours);
  t.b1HoursPerStaff = t.staffCurrent > 0 ? r2(t.b1Hours / t.staffCurrent) : 0;
  t.b2ReducedHours = r2(t.b2ReducedHours);
  t.b2NewWorkHours = r2(t.b2NewWorkHours);
  t.b2NetHours = r2(t.b2NetHours);
  t.ticketHours = r2(t.ticketHours);
  t.approvedTicketHours = r2(t.approvedTicketHours);
  t.forecast = t.forecast.map((f) => ({
    ...f,
    need: r2(f.need),
    available: r2(f.available),
    assigned: r2(f.assigned),
    adjust: r2(f.adjust)
  }));
  return t;
}

/** Chuẩn hóa tiếng Việt không dấu CHỈ dùng để so khớp ô tìm kiếm (không làm thay đổi dữ liệu hiển thị). */
export function normalizeSearchText(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().trim();
}

export function personnelColorOf(rawLabel: string, idx: number): string {
  if (rawLabel === '(Trống)') return '#cbd5e1';
  if (rawLabel === 'Viên chức') return '#0072BC';
  if (rawLabel === 'Hợp đồng lao động') return '#5b9bd5';
  if (rawLabel === 'Hợp đồng khoán việc') return '#8fb8de';
  if (rawLabel === 'Thuê dịch vụ') return '#f99c00';
  return HCMUTE_CHART_COLORS[idx % HCMUTE_CHART_COLORS.length];
}

export const TICKET_PARTS = [
  { key: 'approved', label: 'Đã duyệt', color: '#00b87a' },
  { key: 'pending', label: 'Chờ duyệt', color: '#006cee' },
  { key: 'changes', label: 'Yêu cầu bổ sung', color: '#f99c00' },
  { key: 'draft', label: 'Nháp', color: '#cbd5e1' }
] as const;

export const GROUP_SHORT_LABEL: Record<string, string> = {
  'khoa-vien': 'Khoa/Viện ĐT',
  'dao-tao-dac-thu': 'ĐT đặc thù',
  'trung-tam-dao-tao': 'TT đào tạo',
  'phong-ban': 'ĐV chức năng',
  'trung-tam': 'TT chức năng',
  'khoi-khac': 'Khối khác',
  'dang-doanthe': 'ĐV chức năng'
};
