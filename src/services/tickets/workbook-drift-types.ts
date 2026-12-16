export interface DriftReason {
  code: string;
  basis: 'data' | 'recorded_adjustment' | 'unconfirmed';
  title: string;
  explanation: string;
  suggestion: string;
  adjustment?: { reason: string; by: string; at: string };
}

export interface RawWb {
  unitCode: string;
  revision: number;
  status: string;
  updatedAt: string;
  a2: Record<string, unknown>[];
  b1: Record<string, unknown>[];
}

export interface RawTk {
  id?: string;
  status?: string;
  currentVersionNo?: number;
  isMergedToB1B2?: boolean;
  adjustedFields?: string[];
  adjustmentReason?: string;
  adjustedBy?: string;
  adjustedAt?: string;
  unitCode: string;
  maCongViec: string;
  maNhiemVu: string;
  tenCongViec: string;
  maVtvl: string;
  sanPham: string;
  donViTinh: string;
  soSpNam: number;
  phutThucTe: number;
  gioBoSung: number;
  ownerName: string;
}

export const normStr = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ');
export const normCode = (v: unknown) => String(v ?? '').trim().toUpperCase();
export const normNum = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
};
