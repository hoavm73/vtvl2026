import { HcmuteUnit } from '@/types/vtvl';
import { HCMUTE_UNITS, normalizeUnitGroup } from '@/configs/hcmute-units';
import { syncUnitCodeAndNameInBrowser } from './unit-synchronizer';

export const CUSTOM_UNITS_STORAGE_KEY = 'hcmute_vtvl_custom_units_v1';
export const UNITS_UPDATED_EVENT = 'vtvl-units-updated';

/**
 * Lấy danh sách toàn bộ đơn vị hiện hành trong hệ thống.
 * Ưu tiên danh sách đã chỉnh sửa trong localStorage, fallback về 48 đơn vị chuẩn HCM-UTE.
 */
export function getAdminUnits(): HcmuteUnit[] {
  if (typeof window === 'undefined') return [...HCMUTE_UNITS];
  try {
    const raw = localStorage.getItem(CUSTOM_UNITS_STORAGE_KEY);
    if (!raw) return [...HCMUTE_UNITS];
    const parsed: HcmuteUnit[] = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((u) => ({ ...u, group: normalizeUnitGroup(u.group) }));
    }
    return [...HCMUTE_UNITS];
  } catch {
    return [...HCMUTE_UNITS];
  }
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const adminToken = sessionStorage.getItem('hcmute_vtvl_admin_token');
    if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  } catch {
    // ignore
  }
  return headers;
}

/**
 * Lưu hoặc cập nhật một đơn vị vào danh mục đồng bộ.
 * Phát sự kiện để tất cả bảng biểu cập nhật thời gian thực và đồng bộ máy chủ.
 */
export function saveAdminUnit(unit: HcmuteUnit, originalCode?: string): void {
  if (typeof window === 'undefined') return;
  const currentUnits = getAdminUnits();
  const normCode = unit.code.trim().toUpperCase();
  const cleanUnit: HcmuteUnit = {
    ...unit,
    code: normCode,
    nameVi: unit.nameVi.trim(),
    nameEn: unit.nameEn.trim(),
    domain: unit.domain?.trim() || `${normCode.toLowerCase()}.hcmute.edu.vn`,
    headTitleVi: unit.headTitleVi?.trim() || 'Trưởng đơn vị',
    headTitleEn: unit.headTitleEn?.trim() || 'Head of Department',
    defaultStaffCount: Number(unit.defaultStaffCount) || 10
  };

  const lookupCode = (originalCode || normCode).toUpperCase();
  const existingIndex = currentUnits.findIndex((u) => u.code.toUpperCase() === lookupCode);
  const oldUnit = existingIndex >= 0 ? currentUnits[existingIndex] : null;
  if (originalCode && lookupCode !== normCode && currentUnits.some((u, idx) => idx !== existingIndex && u.code.toUpperCase() === normCode)) {
    return;
  }

  let updatedList: HcmuteUnit[];
  if (existingIndex >= 0) {
    updatedList = [...currentUnits];
    updatedList[existingIndex] = {
      ...cleanUnit,
      immutableUnitId: cleanUnit.immutableUnitId || oldUnit?.immutableUnitId || lookupCode
    };
  } else {
    updatedList = [{ ...cleanUnit, immutableUnitId: cleanUnit.immutableUnitId || normCode }, ...currentUnits];
  }

  try {
    const prevSnapshot = [...currentUnits];
    localStorage.setItem(CUSTOM_UNITS_STORAGE_KEY, JSON.stringify(updatedList));
    window.dispatchEvent(new CustomEvent(UNITS_UPDATED_EVENT, { detail: updatedList }));
    fetch('/api/admin/units', {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ unit: cleanUnit, originalCode })
    })
      .then((res) => {
        if (!res.ok) {
          localStorage.setItem(CUSTOM_UNITS_STORAGE_KEY, JSON.stringify(prevSnapshot));
          window.dispatchEvent(new CustomEvent(UNITS_UPDATED_EVENT, { detail: prevSnapshot }));
          return;
        }
        if (oldUnit && (oldUnit.code.toUpperCase() !== normCode || oldUnit.nameVi !== cleanUnit.nameVi)) {
          syncUnitCodeAndNameInBrowser(oldUnit.code, normCode, oldUnit.nameVi, cleanUnit.nameVi, true);
        }
      })
      .catch(() => {});
  } catch {
    /* ignore localStorage errors */
  }
}

/**
 * Xóa một đơn vị khỏi danh mục.
 */
export function deleteAdminUnit(code: string): boolean {
  if (typeof window === 'undefined') return false;
  const currentUnits = getAdminUnits();
  const normCode = code.trim().toUpperCase();
  const filtered = currentUnits.filter((u) => u.code.toUpperCase() !== normCode);

  if (filtered.length === currentUnits.length) {
    return false; // Không tìm thấy đơn vị để xóa
  }

  try {
    localStorage.setItem(CUSTOM_UNITS_STORAGE_KEY, JSON.stringify(filtered));
    window.dispatchEvent(new CustomEvent(UNITS_UPDATED_EVENT, { detail: filtered }));
    fetch(`/api/admin/units?code=${encodeURIComponent(normCode)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    }).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

/**
 * Khôi phục danh mục về 48 đơn vị chuẩn gốc của HCM-UTE.
 */
export function resetAdminUnitsToDefault(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(CUSTOM_UNITS_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(UNITS_UPDATED_EVENT, { detail: [...HCMUTE_UNITS] }));
    fetch('/api/admin/units', {
      method: 'PUT',
      headers: getAuthHeaders(),
      credentials: 'include'
    }).catch(() => {});
  } catch {
    /* ignore localStorage errors */
  }
}

export async function syncUnitsWithServer(): Promise<HcmuteUnit[]> {
  if (typeof window === 'undefined') return [...HCMUTE_UNITS];
  try {
    const res = await fetch('/api/admin/units', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.units) && data.units.length > 0) {
        localStorage.setItem(CUSTOM_UNITS_STORAGE_KEY, JSON.stringify(data.units));
        window.dispatchEvent(new CustomEvent(UNITS_UPDATED_EVENT, { detail: data.units }));
        return data.units;
      }
    }
  } catch {
    // ignore
  }
  return getAdminUnits();
}

/**
 * Đăng ký lắng nghe sự kiện đồng bộ danh mục đơn vị thời gian thực.
 */
export function subscribeToUnitsChange(callback: (units: HcmuteUnit[]) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handler = (e: Event) => {
    const customEvt = e as CustomEvent<HcmuteUnit[]>;
    if (customEvt.detail) {
      callback(customEvt.detail);
    } else {
      callback(getAdminUnits());
    }
  };

  window.addEventListener(UNITS_UPDATED_EVENT, handler);
  window.addEventListener('storage', (e) => {
    if (e.key === CUSTOM_UNITS_STORAGE_KEY) {
      callback(getAdminUnits());
    }
  });

  return () => {
    window.removeEventListener(UNITS_UPDATED_EVENT, handler);
  };
}

