import { NextResponse } from 'next/server';
import { getDbTestHook, isDatabaseConfigured, pgQuery } from './prisma';
import { isIsolatedLocalMode } from './server-ticket-db';

export interface GlobalReadOnlyState {
  readOnly: boolean;
  message: string;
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
    readOnly: true,
    message: DEFAULT_READ_ONLY_MESSAGE,
    updatedAt: new Date().toISOString(),
    updatedBy: 'system@hcmute.edu.vn'
  };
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
            updatedAt: String(raw.updatedAt || new Date().toISOString()),
            updatedBy: String(raw.updatedBy || 'tcns@hcmute.edu.vn')
          }
        : getDefaultState();
    roGlobal.__uteVtvlGlobalReadOnly = { state, fetchedAt: Date.now() };
    return state;
  } catch {
    return roGlobal.__uteVtvlGlobalReadOnly?.state || getDefaultState();
  }
}

export async function setGlobalReadOnlyState(params: {
  readOnly: boolean;
  updatedBy: string;
  message?: string;
}): Promise<GlobalReadOnlyState> {
  const nextState: GlobalReadOnlyState = {
    readOnly: Boolean(params.readOnly),
    message: String(params.message || DEFAULT_READ_ONLY_MESSAGE).trim() || DEFAULT_READ_ONLY_MESSAGE,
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
