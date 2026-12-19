import type { StaffWorkTicket } from '@/types/staff-ticket';
import { toCanonicalStatus } from '@/types/staff-ticket';
import type { AnalyticsKCheck, AnalyticsOwnerRow } from '@/types/bgh-analytics';

type Row = Record<string, unknown>;
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const r2 = (n: number) => Math.round(n * 100) / 100;

export const ANALYTICS_SHEET_KEYS = ['A1', 'A2', 'C1', 'B1', 'B2_CT', 'B2', 'C2', 'C3', 'D1', 'DU_BAO', 'D2', 'DM_SP'] as const;

const K_DEFAULT_LABELS = ['A2 ↔ A1', 'B1 ↔ C1', 'B1 cảnh báo', 'B2_CT ↔ B1', 'D1 ↔ C1', 'C3 ↔ D2'];

/** Phân tích chỉ-đọc phiếu công việc của 1 đơn vị (giữ nguyên văn tên người kê khai, mã nhiệm vụ, số lẻ giờ). */
export function buildTicketMetrics(tickets: StaffWorkTicket[]) {
  const owners = new Map<string, AnalyticsOwnerRow>();
  const byMission = new Map<string, number>();
  let hours = 0;
  let approvedHours = 0;
  let merged = 0;
  let revised = 0;

  for (const t of tickets) {
    const h = (num(t.soSpNam) * num(t.phutThucTe)) / 60 + num(t.gioBoSung);
    const canon = toCanonicalStatus(t.status);
    hours += h;
    if (canon === 'approved') approvedHours += h;
    if (t.isMergedToB1B2) merged++;
    if ((t.currentVersionNo || 1) > 1) revised++;

    const rawOwner = String(t.ownerName || t.ownerEmail || '(Trống)').trim();
    const key = String(t.ownerEmail || rawOwner).trim().toLowerCase();
    const o = owners.get(key) || { name: rawOwner, count: 0, approved: 0, hours: 0 };
    o.count += 1;
    if (canon === 'approved') o.approved += 1;
    o.hours = r2(o.hours + h);
    owners.set(key, o);

    const nv = String(t.maNhiemVu || '').trim() || '(Trống)';
    byMission.set(nv, (byMission.get(nv) || 0) + 1);
  }

  return {
    ticketOwners: owners.size,
    topOwners: Array.from(owners.values()).sort((a, b) => b.count - a.count).slice(0, 20),
    ticketsByMission: Array.from(byMission.entries()).map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count),
    ticketHours: r2(hours),
    approvedTicketHours: r2(approvedHours),
    mergedCount: merged,
    revisedCount: revised
  };
}

/** Phân tích chỉ-đọc 12 bảng biểu và 6 chỉ tiêu kiểm tra chéo K_KiemTra nguyên văn từ CSDL. */
export function buildSheetMetrics(data: Record<string, Row[]> | undefined) {
  const sheetRows: Record<string, number> = {};
  for (const k of ANALYTICS_SHEET_KEYS) sheetRows[k] = Array.isArray(data?.[k]) ? data![k].length : 0;
  const kRows = Array.isArray(data?.K) ? data!.K : [];
  const kChecks: AnalyticsKCheck[] = K_DEFAULT_LABELS.map((label, i) => {
    const r = kRows.find((x) => num(x.stt) === i + 1);
    const errors = num(r?.soDongLoi);
    return {
      code: `K${i + 1}`,
      label: String(r?.nhomBieu || label),
      pass: Boolean(r) && String(r?.ketLuan || '').trim().toUpperCase() === 'ĐẠT',
      errors,
      hasData: Boolean(r)
    };
  });
  const populatedSheets = Object.values(sheetRows).filter((n) => n > 0).length;
  return { sheetRows, kChecks, populatedSheets };
}
