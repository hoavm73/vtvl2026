import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { getDbTestHook, isDatabaseConfigured, pgQuery } from './prisma';
import { isIsolatedLocalMode } from './server-ticket-db';
import { writeJsonFileAtomic } from './atomic-json-file';
import {
  LOCKABLE_SHEET_ITEMS,
  LockableSheetKey,
  SystemLocksConfig,
  createDefaultSystemLocks,
  normalizeSystemLocks
} from '@/types/system-locks';
import { EXCEL_SHEET_METAS } from '@/components/excel-grid/excel-sheet-metas';
import { recalculateGridFormulas } from '@/components/excel-grid/excel-grid-formulas';
import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';

const RO_DATA_DIR = process.env.VERCEL ? '/tmp/vtvl_data' : path.join(process.cwd(), '.data');
const RO_LOCAL_FILE = path.join(RO_DATA_DIR, 'system_readonly_mode.json');

export interface GlobalReadOnlyState {
  readOnly: boolean;
  message: string;
  locks: SystemLocksConfig;
  updatedAt: string;
  updatedBy: string;
}

const DEFAULT_READ_ONLY_MESSAGE =
  'Hệ thống đang ở chế độ chỉ đọc (Read-only). Bạn chỉ có thể xem và xuất dữ liệu; vui lòng liên hệ Phòng Tổ chức – Nhân sự nếu cần mở quyền chỉnh sửa.';

const CACHE_TTL_MS = 5000;

const roGlobal = globalThis as unknown as {
  __uteVtvlGlobalReadOnly?: { state: GlobalReadOnlyState; fetchedAt: number } | null;
};

function getDefaultState(): GlobalReadOnlyState {
  return {
    readOnly: false,
    message: DEFAULT_READ_ONLY_MESSAGE,
    locks: createDefaultSystemLocks(),
    updatedAt: new Date().toISOString(),
    updatedBy: 'system@hcmute.edu.vn'
  };
}

function readLocalFallbackState(): GlobalReadOnlyState | null {
  try {
    if (!fs.existsSync(RO_LOCAL_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(RO_LOCAL_FILE, 'utf8')) as Partial<GlobalReadOnlyState>;
    if (raw && typeof raw.readOnly === 'boolean') {
      return {
        readOnly: raw.readOnly,
        message: String(raw.message || DEFAULT_READ_ONLY_MESSAGE),
        locks: normalizeSystemLocks(raw.locks),
        updatedAt: String(raw.updatedAt || new Date().toISOString()),
        updatedBy: String(raw.updatedBy || 'tcns@hcmute.edu.vn')
      };
    }
  } catch { /* ignore */ }
  return null;
}

export function clearGlobalReadOnlyCache(): void {
  roGlobal.__uteVtvlGlobalReadOnly = null;
}

export async function getGlobalReadOnlyState(forceFresh = false): Promise<GlobalReadOnlyState> {
  if (!forceFresh && roGlobal.__uteVtvlGlobalReadOnly && Date.now() - roGlobal.__uteVtvlGlobalReadOnly.fetchedAt < CACHE_TTL_MS) {
    return roGlobal.__uteVtvlGlobalReadOnly.state;
  }

  if (isIsolatedLocalMode() || !isDatabaseConfigured() || getDbTestHook()) {
    const state = roGlobal.__uteVtvlGlobalReadOnly?.state || { ...getDefaultState(), readOnly: false };
    roGlobal.__uteVtvlGlobalReadOnly = { state, fetchedAt: Date.now() };
    return state;
  }

  try {
    const res = await pgQuery<{ cfg: unknown }>(
      `SELECT du_lieu_ho_so_json -> 'systemReadOnlyMode' AS cfg
       FROM public.t_tien_do
       WHERE ma_don_vi = 'TCNS'
       LIMIT 1`
    );
    const raw = res.rows[0]?.cfg as Partial<GlobalReadOnlyState> | null | undefined;
    const state: GlobalReadOnlyState =
      raw && typeof raw === 'object' && typeof raw.readOnly === 'boolean'
        ? {
            readOnly: raw.readOnly,
            message: String(raw.message || DEFAULT_READ_ONLY_MESSAGE),
            locks: normalizeSystemLocks(raw.locks),
            updatedAt: String(raw.updatedAt || new Date().toISOString()),
            updatedBy: String(raw.updatedBy || 'tcns@hcmute.edu.vn')
          }
        : (readLocalFallbackState() || getDefaultState());
    roGlobal.__uteVtvlGlobalReadOnly = { state, fetchedAt: Date.now() };
    return state;
  } catch {
    return roGlobal.__uteVtvlGlobalReadOnly?.state || readLocalFallbackState() || getDefaultState();
  }
}

export async function setGlobalReadOnlyState(params: {
  readOnly?: boolean;
  locks?: SystemLocksConfig;
  updatedBy: string;
  message?: string;
}): Promise<GlobalReadOnlyState> {
  const prev = await getGlobalReadOnlyState();
  const nextState: GlobalReadOnlyState = {
    readOnly: typeof params.readOnly === 'boolean' ? params.readOnly : prev.readOnly,
    message: String(params.message || prev.message || DEFAULT_READ_ONLY_MESSAGE).trim() || DEFAULT_READ_ONLY_MESSAGE,
    locks: params.locks ? normalizeSystemLocks(params.locks) : normalizeSystemLocks(prev.locks),
    updatedAt: new Date().toISOString(),
    updatedBy: String(params.updatedBy || 'tcns@hcmute.edu.vn').trim().toLowerCase()
  };

  if (!isIsolatedLocalMode() && isDatabaseConfigured() && !getDbTestHook()) {
    await pgQuery(
      `UPDATE public.t_tien_do
       SET du_lieu_ho_so_json = jsonb_set(
             COALESCE(du_lieu_ho_so_json, '{}'::jsonb),
             '{systemReadOnlyMode}',
             $1::jsonb,
             true
           ),
           updated_at = NOW()
       WHERE ma_don_vi = 'TCNS'`,
      [JSON.stringify(nextState)]
    );
  }

  if (!isIsolatedLocalMode()) {
    try { writeJsonFileAtomic(RO_LOCAL_FILE, nextState, true); } catch { /* ignore */ }
  }
  roGlobal.__uteVtvlGlobalReadOnly = { state: nextState, fetchedAt: Date.now() };
  return nextState;
}

export function buildGlobalReadOnlyResponse(state: GlobalReadOnlyState): NextResponse {
  return NextResponse.json(
    {
      error: state.message || DEFAULT_READ_ONLY_MESSAGE,
      code: 'SYSTEM_READ_ONLY_MODE',
      readOnly: true
    },
    { status: 403 }
  );
}

/**
 * Chặn mọi API ghi đối với người dùng không phải Admin khi hệ thống đang bật chế độ Chỉ đọc.
 */
export async function checkGlobalReadOnly(caller: { isAdmin?: boolean } | null | undefined): Promise<NextResponse | null> {
  if (caller?.isAdmin) return null;
  const state = await getGlobalReadOnlyState();
  if (!state.readOnly) return null;
  return buildGlobalReadOnlyResponse(state);
}

/** Kiểm tra khóa nhập/sửa/nộp phiếu cá nhân theo vai trò (Cán bộ hoặc Lãnh đạo đơn vị). */
export async function checkTicketInputLock(caller: { isAdmin?: boolean; role?: string } | null | undefined): Promise<NextResponse | null> {
  if (caller?.isAdmin) return null;
  const state = await getGlobalReadOnlyState();
  if (state.readOnly) return buildGlobalReadOnlyResponse(state);
  if (caller?.role === 'staff' && state.locks.ticketInput.staff) {
    return NextResponse.json({ error: 'Phòng Tổ chức – Nhân sự đang tạm khóa chức năng nhập/chỉnh sửa phiếu đối với Cán bộ – Giảng viên.', code: 'LOCKED_TICKET_INPUT' }, { status: 403 });
  }
  if (caller?.role === 'unit_leader' && state.locks.ticketInput.unit_leader) {
    return NextResponse.json({ error: 'Phòng Tổ chức – Nhân sự đang tạm khóa chức năng kê khai/chỉnh sửa phiếu cá nhân đối với Lãnh đạo đơn vị.', code: 'LOCKED_TICKET_INPUT' }, { status: 403 });
  }
  return null;
}

/** Kiểm tra khóa duyệt / điều chỉnh / sắp xếp phiếu đơn vị đối với Lãnh đạo đơn vị. */
export async function checkTicketReviewLock(caller: { isAdmin?: boolean; role?: string } | null | undefined): Promise<NextResponse | null> {
  if (caller?.isAdmin) return null;
  const state = await getGlobalReadOnlyState();
  if (state.readOnly) return buildGlobalReadOnlyResponse(state);
  if (caller?.role === 'unit_leader' && state.locks.ticketReview.unit_leader) {
    return NextResponse.json({ error: 'Phòng Tổ chức – Nhân sự đang tạm khóa quyền duyệt, điều chỉnh và sắp xếp phiếu đối với Lãnh đạo đơn vị.', code: 'LOCKED_TICKET_REVIEW' }, { status: 403 });
  }
  return null;
}

function canonicalizeSheetRowsForLock(sheetKey: LockableSheetKey, rows: unknown, ignoreProjectedTicketIds?: Set<string>): string {
  if (!Array.isArray(rows)) return '[]';
  const meta = EXCEL_SHEET_METAS[sheetKey];
  const editableCols = meta ? meta.columns.filter((c) => !c.isFormula && c.type !== 'status') : [];
  const numFields = new Set(editableCols.filter((c) => c.type === 'number').map((c) => c.field));
  const fieldOrder = editableCols.map((c) => c.field);

  const filtered = (sheetKey === 'A2' || sheetKey === 'B1') && ignoreProjectedTicketIds
    ? rows.filter((raw) => {
        const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        const stId = String(r.sourceTicketId ?? '').trim();
        return !stId || ignoreProjectedTicketIds.has(stId);
      })
    : rows;

  const normalized = filtered.map((raw) => {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const keys = fieldOrder.length > 0 ? fieldOrder : Object.keys(r).sort();
    const out: Record<string, string | number> = { _id: String(r.id ?? '').trim() };
    for (const k of keys) {
      const v = r[k];
      if (v === undefined || v === null || String(v).trim() === '') out[k] = '';
      else if (numFields.has(k) && !Number.isNaN(Number(v))) out[k] = Number(v);
      else out[k] = String(v).trim();
    }
    return out;
  });
  return JSON.stringify(normalized);
}

/**
 * Kiểm tra khóa từng biểu cụ thể trên Bảng tính đối với Lãnh đạo đơn vị:
 * - So sánh chuẩn hóa độc lập thứ tự key JSONB của PostgreSQL và bỏ qua cột công thức / dòng phiếu mới chiếu tạm.
 * - Nếu người dùng đang lưu thay đổi trên các biểu MỞ KHÓA (ví dụ sửa/nhập A1 khi khóa B1), tự động giữ nguyên dữ liệu gốc máy chủ của biểu đang khóa để không bao giờ chặn nhầm biểu mở.
 */
export async function checkWorkbookSheetsLock(
  caller: { isAdmin?: boolean; role?: string } | null | undefined,
  prevData: Record<string, unknown> | undefined,
  nextData: Record<string, unknown> | undefined,
  unitCode = 'TCNS',
  unitNameVi = ''
): Promise<NextResponse | null> {
  if (caller?.isAdmin || !nextData) return null;
  const state = await getGlobalReadOnlyState();
  if (state.readOnly) return buildGlobalReadOnlyResponse(state);
  const lockedKeys = LOCKABLE_SHEET_ITEMS.filter((item) => state.locks.lockedSheets[item.key]);
  if (lockedKeys.length === 0) return null;

  const lockedSet = new Set<LockableSheetKey>(lockedKeys.map((i) => i.key));
  const unlockedChanged = LOCKABLE_SHEET_ITEMS.some((item) => {
    if (lockedSet.has(item.key)) return false;
    return canonicalizeSheetRowsForLock(item.key, prevData?.[item.key]) !== canonicalizeSheetRowsForLock(item.key, nextData[item.key]);
  });

  if (unlockedChanged) {
    const c1Unlocked = !lockedSet.has('C1') && Array.isArray(nextData.C1);
    const activeC1Codes = c1Unlocked
      ? new Set((nextData.C1 as Record<string, unknown>[]).map((c) => String(c?.maVtvl ?? '').trim().toUpperCase()).filter(Boolean))
      : null;
    for (const item of lockedKeys) {
      if (prevData && Object.prototype.hasOwnProperty.call(prevData, item.key)) {
        const prevRows = prevData[item.key];
        if (activeC1Codes && ['C2', 'C3', 'D1', 'DU_BAO', 'D2'].includes(item.key) && Array.isArray(prevRows)) {
          nextData[item.key] = (prevRows as Record<string, unknown>[]).filter((r) => activeC1Codes.has(String(r?.maVtvl ?? '').trim().toUpperCase()));
        } else {
          nextData[item.key] = prevRows;
        }
      }
    }
    if ((Array.isArray(nextData.C1) && nextData.C1.length > 0) || (prevData && Array.isArray(prevData.C1) && prevData.C1.length > 0)) {
      const recalced = recalculateGridFormulas(nextData as Record<ExcelSheetKey, GenericGridRow[]>, unitCode, unitNameVi || unitCode);
      Object.assign(nextData, recalced);
    }
    return null;
  }

  const violated: string[] = [];
  for (const item of lockedKeys) {
    const prevArr = Array.isArray(prevData?.[item.key]) ? (prevData![item.key] as Record<string, unknown>[]) : [];
    const existingTicketIds = new Set(prevArr.map((r) => String(r?.sourceTicketId ?? '').trim()).filter(Boolean));
    const prevStr = canonicalizeSheetRowsForLock(item.key, prevArr, existingTicketIds);
    const nextStr = canonicalizeSheetRowsForLock(item.key, nextData[item.key], existingTicketIds);
    if (prevStr !== nextStr) violated.push(item.label);
  }
  if (violated.length > 0) {
    return NextResponse.json(
      { error: `Phòng Tổ chức – Nhân sự đang khóa chỉnh sửa các biểu: ${violated.join(', ')}.`, code: 'LOCKED_WORKBOOK_SHEET', lockedSheets: violated },
      { status: 403 }
    );
  }
  return null;
}
