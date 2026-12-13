export type LockableSheetKey =
  | 'A1'
  | 'A2'
  | 'C1'
  | 'B1'
  | 'B2_CT'
  | 'B2'
  | 'C2'
  | 'C3'
  | 'D1'
  | 'DU_BAO'
  | 'D2';

export interface SystemLocksConfig {
  ticketInput: {
    staff: boolean;
    unit_leader: boolean;
  };
  ticketReview: {
    unit_leader: boolean;
  };
  lockedSheets: Record<LockableSheetKey, boolean>;
}

export const LOCKABLE_SHEET_ITEMS: Array<{ key: LockableSheetKey; label: string }> = [
  { key: 'A1', label: '1. A1_NhiemVu' },
  { key: 'A2', label: '2. A2_CongViec' },
  { key: 'C1', label: '3. C1_VTVL' },
  { key: 'B1', label: '4. B1_KhoiLuong' },
  { key: 'B2_CT', label: '5. B2_CT_TacDong' },
  { key: 'B2', label: '6. B2_ThayDoi' },
  { key: 'C2', label: '7. C2_NangLuc' },
  { key: 'C3', label: '8. C3_NhuCau' },
  { key: 'D1', label: '9. D1_NhanLuc' },
  { key: 'DU_BAO', label: '10. DU_BAO_5_NAM' },
  { key: 'D2', label: '11. D2_PhuongAn' }
];

export function createDefaultSystemLocks(): SystemLocksConfig {
  return {
    ticketInput: { staff: false, unit_leader: false },
    ticketReview: { unit_leader: false },
    lockedSheets: {
      A1: false, A2: false, C1: false, B1: false, B2_CT: false, B2: false,
      C2: false, C3: false, D1: false, DU_BAO: false, D2: false
    }
  };
}

export function normalizeSystemLocks(raw: unknown): SystemLocksConfig {
  const def = createDefaultSystemLocks();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;
  const ti = (obj.ticketInput && typeof obj.ticketInput === 'object' ? obj.ticketInput : {}) as Record<string, unknown>;
  const tr = (obj.ticketReview && typeof obj.ticketReview === 'object' ? obj.ticketReview : {}) as Record<string, unknown>;
  const ls = (obj.lockedSheets && typeof obj.lockedSheets === 'object' ? obj.lockedSheets : {}) as Record<string, unknown>;
  const lockedSheets = { ...def.lockedSheets };
  for (const item of LOCKABLE_SHEET_ITEMS) {
    lockedSheets[item.key] = Boolean(ls[item.key]);
  }
  return {
    ticketInput: { staff: Boolean(ti.staff), unit_leader: Boolean(ti.unit_leader) },
    ticketReview: { unit_leader: Boolean(tr.unit_leader) },
    lockedSheets
  };
}

export function countActiveGranularLocks(locks: SystemLocksConfig): number {
  let count = 0;
  if (locks.ticketInput.staff) count += 1;
  if (locks.ticketInput.unit_leader) count += 1;
  if (locks.ticketReview.unit_leader) count += 1;
  for (const item of LOCKABLE_SHEET_ITEMS) {
    if (locks.lockedSheets[item.key]) count += 1;
  }
  return count;
}
