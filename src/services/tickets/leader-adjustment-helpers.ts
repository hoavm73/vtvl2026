import type { StaffWorkTicket } from '@/types/staff-ticket';

export interface LeaderAdjustmentFields {
  maNhiemVu?: string;
  maVtvl?: string;
  maVtvlPhoiHop?: string;
  tenCongViec?: string;
  sanPham?: string;
  donViTinh?: string;
  chatLuong?: string;
  canCu?: string;
  soSpNam?: number;
  phutThucTe?: number;
  gioBoSung?: number;
  nguonSoLieu?: string;
}

export interface LeaderTicketAdjustment {
  fields: LeaderAdjustmentFields;
  reason: string;
  adjustedBy: string;
  adjustedByName?: string;
  adjustedAt: string;
}

export type LeaderAdjustableFieldKey = keyof LeaderAdjustmentFields;

export const LEADER_ADJUSTABLE_FIELD_KEYS: LeaderAdjustableFieldKey[] = [
  'maNhiemVu',
  'maVtvl',
  'maVtvlPhoiHop',
  'tenCongViec',
  'sanPham',
  'donViTinh',
  'chatLuong',
  'canCu',
  'soSpNam',
  'phutThucTe',
  'gioBoSung',
  'nguonSoLieu'
];

export function hasLeaderAdjustments(adj?: LeaderTicketAdjustment | null): boolean {
  if (!adj || !adj.fields) return false;
  return LEADER_ADJUSTABLE_FIELD_KEYS.some((k) => adj.fields[k] !== undefined);
}

/**
 * Chuẩn hóa đối tượng `leaderAdjustments`: chỉ giữ lại các trường thực sự khác với bản khai gốc của cán bộ (Cột 2).
 */
export function sanitizeLeaderAdjustmentFields(
  ticket: StaffWorkTicket,
  raw: Partial<Record<LeaderAdjustableFieldKey, unknown>>
): LeaderAdjustmentFields {
  const out: LeaderAdjustmentFields = {};
  const strKeys: LeaderAdjustableFieldKey[] = [
    'maNhiemVu', 'maVtvl', 'maVtvlPhoiHop', 'tenCongViec', 'sanPham', 'donViTinh', 'chatLuong', 'canCu', 'nguonSoLieu'
  ];
  for (const k of strKeys) {
    if (raw[k] === undefined || raw[k] === null) continue;
    const val = String(raw[k]).trim();
    const orig = String((ticket as unknown as Record<string, unknown>)[k] ?? '').trim();
    const normVal = k === 'maNhiemVu' || k === 'maVtvl' || k === 'maVtvlPhoiHop' ? val.toUpperCase() : val;
    const normOrig = k === 'maNhiemVu' || k === 'maVtvl' || k === 'maVtvlPhoiHop' ? orig.toUpperCase() : orig;
    if (normVal !== '' && normVal !== normOrig) {
      (out as Record<string, string>)[k] = normVal;
    }
  }
  const numKeys: Array<'soSpNam' | 'phutThucTe' | 'gioBoSung'> = ['soSpNam', 'phutThucTe', 'gioBoSung'];
  for (const k of numKeys) {
    if (raw[k] === undefined || raw[k] === null || raw[k] === '') continue;
    const n = Number(raw[k]);
    if (!Number.isFinite(n) || n < 0) continue;
    const orig = Number(ticket[k]) || 0;
    if (Math.round(n * 100) !== Math.round(orig * 100)) {
      out[k] = n;
    }
  }
  return out;
}

/**
 * Giá trị hiệu lực để đổ sang Biểu A2 & B1: ưu tiên Cột 3 (Lãnh đạo điều chỉnh) nếu có, ngược lại dùng Cột 2 (Cán bộ kê khai).
 */
export function getEffectiveTicketValues(ticket: StaffWorkTicket) {
  const f = ticket.leaderAdjustments?.fields || {};
  const soSpNam = f.soSpNam !== undefined ? Number(f.soSpNam) : Number(ticket.soSpNam) || 0;
  const phutThucTe = f.phutThucTe !== undefined ? Number(f.phutThucTe) : Number(ticket.phutThucTe) || 0;
  const gioBoSung = f.gioBoSung !== undefined ? Number(f.gioBoSung) : Number(ticket.gioBoSung) || 0;
  return {
    maNhiemVu: f.maNhiemVu !== undefined ? f.maNhiemVu : ticket.maNhiemVu,
    maVtvl: f.maVtvl !== undefined ? f.maVtvl : ticket.maVtvl,
    maVtvlPhoiHop: f.maVtvlPhoiHop !== undefined ? f.maVtvlPhoiHop : (ticket.maVtvlPhoiHop || ''),
    tenCongViec: f.tenCongViec !== undefined ? f.tenCongViec : ticket.tenCongViec,
    sanPham: f.sanPham !== undefined ? f.sanPham : ticket.sanPham,
    donViTinh: f.donViTinh !== undefined ? f.donViTinh : (ticket.donViTinh || ''),
    chatLuong: f.chatLuong !== undefined ? f.chatLuong : ticket.chatLuong,
    canCu: f.canCu !== undefined ? f.canCu : ticket.canCu,
    nguonSoLieu: f.nguonSoLieu !== undefined ? f.nguonSoLieu : ticket.nguonSoLieu,
    soSpNam,
    phutThucTe,
    gioBoSung,
    totalHours: Math.round(((soSpNam * phutThucTe) / 60 + gioBoSung) * 10) / 10
  };
}

export function formatLeaderCell(
  adj: LeaderTicketAdjustment | undefined,
  key: LeaderAdjustableFieldKey,
  suffix = ''
): { changed: boolean; text: string } {
  const val = adj?.fields?.[key];
  if (val === undefined) return { changed: false, text: 'Thống nhất' };
  return { changed: true, text: suffix ? `${val} ${suffix}` : String(val) };
}
