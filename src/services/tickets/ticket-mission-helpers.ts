import { getQd2266A1RowsForUnit } from '@/configs/hcmute-qd2266-missions';
import { StaffWorkTicket, toCanonicalStatus } from '@/types/staff-ticket';
import { getEffectiveTicketValues } from './leader-adjustment-helpers';

export const NO_MISSION_CODE = '__NO_MISSION__';

export interface MissionSummary {
  code: string;
  name: string;
  count: number;
  hours: number;
  approved: number;
  pending: number;
  draft: number;
  isEmpty: boolean;
}

export interface MissionOption {
  value: string;
  label: string;
}

/** So sánh mã nhiệm vụ theo số tự nhiên (NV2 < NV10), đẩy "Chưa gắn nhiệm vụ" xuống cuối. */
export function compareMissionCodes(a: string, b: string): number {
  if (a === NO_MISSION_CODE) return 1;
  if (b === NO_MISSION_CODE) return -1;
  return a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' });
}

export function truncateText(text: string, maxLen = 48): string {
  const clean = String(text || '').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function getTicketHours(t: StaffWorkTicket): number {
  return ((Number(t.soSpNam) || 0) * (Number(t.phutThucTe) || 0)) / 60 + (Number(t.gioBoSung) || 0);
}

/**
 * Tạo hàm tra tên nhiệm vụ theo thứ tự ưu tiên:
 * 1. Biểu A1 thực tế của đơn vị (overrides) → 2. Ảnh chụp tên nhiệm vụ trong phiên bản phiếu → 3. Danh mục QĐ 2266.
 */
export function createMissionNameResolver(overrides: Record<string, string> = {}) {
  const normalizedOverrides = new Map<string, string>();
  for (const [code, name] of Object.entries(overrides)) {
    if (code && name) normalizedOverrides.set(code.trim().toUpperCase(), name.trim());
  }
  const qdCache = new Map<string, Map<string, string>>();

  const fromQd2266 = (unitCode: string, code: string): string => {
    const uc = unitCode.trim().toUpperCase();
    if (!uc) return '';
    let byCode = qdCache.get(uc);
    if (!byCode) {
      byCode = new Map<string, string>();
      for (const row of getQd2266A1RowsForUnit(uc)) {
        const c = String(row.maNhiemVu || '').trim().toUpperCase();
        const n = String(row.tenNhiemVu || '').trim();
        if (c && n && !byCode.has(c)) byCode.set(c, n);
      }
      qdCache.set(uc, byCode);
    }
    return byCode.get(code) || '';
  };

  return (code: string, unitCode: string, ticket?: StaffWorkTicket): string => {
    const key = String(code || '').trim().toUpperCase();
    if (!key || key === NO_MISSION_CODE) return '';
    const fromA1 = normalizedOverrides.get(key);
    if (fromA1) return fromA1;
    const snap = ticket?.versions?.[ticket.versions.length - 1]?.snapshot?.tenNhiemVuSnapshot?.trim();
    if (snap) return snap;
    return fromQd2266(unitCode || key.split('.')[0] || '', key);
  };
}

/** Tổng hợp số công việc, tổng giờ và trạng thái theo từng nhiệm vụ (kèm nhiệm vụ A1 chưa có công việc). */
export function buildMissionSummaries(
  tickets: StaffWorkTicket[],
  resolveName: ReturnType<typeof createMissionNameResolver>,
  a1MissionCodes: string[] = []
): MissionSummary[] {
  const map = new Map<string, MissionSummary>();
  for (const t of tickets) {
    const eff = getEffectiveTicketValues(t);
    const code = String(eff.maNhiemVu || '').trim().toUpperCase() || NO_MISSION_CODE;
    let s = map.get(code);
    if (!s) {
      s = { code, name: resolveName(code, t.unitCode, t), count: 0, hours: 0, approved: 0, pending: 0, draft: 0, isEmpty: false };
      map.set(code, s);
    } else if (!s.name) {
      s.name = resolveName(code, t.unitCode, t);
    }
    s.count += 1;
    s.hours += eff.totalHours;
    const c = toCanonicalStatus(t.status);
    if (c === 'approved') s.approved += 1;
    else if (c === 'draft') s.draft += 1;
    else s.pending += 1;
  }
  for (const raw of a1MissionCodes) {
    const code = String(raw || '').trim().toUpperCase();
    if (!code || map.has(code)) continue;
    map.set(code, { code, name: resolveName(code, code.split('.')[0] || ''), count: 0, hours: 0, approved: 0, pending: 0, draft: 0, isEmpty: true });
  }
  return Array.from(map.values())
    .map((s) => ({ ...s, hours: Math.round(s.hours * 10) / 10 }))
    .sort((a, b) => compareMissionCodes(a.code, b.code));
}

export function formatMissionOptionLabel(s: Pick<MissionSummary, 'code' | 'name' | 'count'>, maxNameLen = 48): string {
  if (s.code === NO_MISSION_CODE) return `Chưa gắn nhiệm vụ (${s.count} việc)`;
  const namePart = s.name ? ` · ${truncateText(s.name, maxNameLen)}` : '';
  return `${s.code}${namePart} (${s.count} việc)`;
}

/** Tùy chọn bộ lọc nhiệm vụ: chỉ gồm nhiệm vụ có công việc, sắp xếp NV01 → NVxx. */
export function buildMissionFilterOptions(summaries: MissionSummary[]): MissionOption[] {
  return summaries
    .filter((s) => s.count > 0 && s.code !== NO_MISSION_CODE)
    .map((s) => ({ value: s.code, label: formatMissionOptionLabel(s) }));
}
