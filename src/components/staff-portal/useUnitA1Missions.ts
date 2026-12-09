'use client';

import { useEffect, useState } from 'react';
import { getCanonicalWorkbookId } from '@/services/context/workbook-context';

export interface UnitA1MissionsState {
  names: Record<string, string>;
  codes: string[];
  loading: boolean;
}

const EMPTY: UnitA1MissionsState = { names: {}, codes: [], loading: false };

/**
 * Đọc danh mục nhiệm vụ thực tế tại Biểu A1 của một đơn vị (chỉ đọc) để hiển thị tên nhiệm vụ
 * và các nhiệm vụ chưa có công việc. Không tải khi đang xem toàn trường (ALL) để tránh tải nặng.
 */
export function useUnitA1Missions(unitCode: string | null | undefined, authHeaders: Record<string, string>): UnitA1MissionsState {
  const [state, setState] = useState<UnitA1MissionsState>(EMPTY);
  const headerKey = JSON.stringify(authHeaders);

  useEffect(() => {
    const uc = String(unitCode || '').trim().toUpperCase();
    if (!uc || uc === 'ALL') {
      setState(EMPTY);
      return;
    }
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true }));
    fetch(`/api/workbooks/${encodeURIComponent(getCanonicalWorkbookId(uc))}`, {
      headers: JSON.parse(headerKey) as Record<string, string>,
      cache: 'no-store'
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled) return;
        const rows: Array<Record<string, unknown>> = Array.isArray(json?.workbook?.data?.A1) ? json.workbook.data.A1 : [];
        const names: Record<string, string> = {};
        const codes: string[] = [];
        for (const r of rows) {
          const code = String(r.maNhiemVu || '').trim().toUpperCase();
          if (!code || names[code] !== undefined) continue;
          names[code] = String(r.tenNhiemVu || '').trim();
          codes.push(code);
        }
        setState({ names, codes, loading: false });
      })
      .catch(() => {
        if (!cancelled) setState(EMPTY);
      });
    return () => {
      cancelled = true;
    };
  }, [unitCode, headerKey]);

  return state;
}
