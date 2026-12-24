'use client';

import { useEffect, useState } from 'react';
import type { HcmuteUnit } from '@/types/vtvl';
import { getActiveHcmuteUnits, HCMUTE_UNITS } from '@/configs/hcmute-units';
import { UNITS_UPDATED_EVENT } from './unit-management';

/**
 * Hook trả về danh sách đơn vị đang hoạt động (khởi tạo khớp SSR tránh Hydration #418,
 * tự cập nhật ngay sau khi mount và mỗi khi CSDL đồng bộ xong hoặc Admin sửa/xóa đơn vị).
 */
export function useActiveHcmuteUnits(): HcmuteUnit[] {
  const [units, setUnits] = useState<HcmuteUnit[]>(HCMUTE_UNITS);

  useEffect(() => {
    const refresh = () => setUnits(getActiveHcmuteUnits());
    refresh();
    window.addEventListener(UNITS_UPDATED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(UNITS_UPDATED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  return units;
}
