'use client';

import { useState, useEffect, useCallback } from 'react';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { SystemLocksConfig, createDefaultSystemLocks, normalizeSystemLocks } from '@/types/system-locks';

export interface SystemReadOnlyInfo {
  readOnly: boolean;
  message: string;
  locks: SystemLocksConfig;
  updatedAt?: string;
  updatedBy?: string;
}

const DEFAULT_INFO: SystemReadOnlyInfo = {
  readOnly: false,
  message: 'Hệ thống đang ở chế độ chỉ đọc (Read-only). Bạn chỉ có thể xem và xuất dữ liệu.',
  locks: createDefaultSystemLocks()
};

let cachedInfo: SystemReadOnlyInfo | null = null;
let lastFetchedAt = 0;

export function useSystemReadOnly() {
  const [info, setInfo] = useState<SystemReadOnlyInfo>(() => cachedInfo || DEFAULT_INFO);
  const [loading, setLoading] = useState<boolean>(!cachedInfo);
  const [toggling, setToggling] = useState<boolean>(false);

  const refresh = useCallback(async (force = false) => {
    if (!force && cachedInfo && Date.now() - lastFetchedAt < 15000) {
      setInfo(cachedInfo);
      setLoading(false);
      return cachedInfo;
    }
    try {
      const res = await fetch('/api/system/read-only', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const next: SystemReadOnlyInfo = {
          readOnly: Boolean(json.readOnly),
          message: String(json.message || DEFAULT_INFO.message),
          locks: normalizeSystemLocks(json.locks),
          updatedAt: json.updatedAt,
          updatedBy: json.updatedBy
        };
        cachedInfo = next;
        lastFetchedAt = Date.now();
        setInfo(next);
        setLoading(false);
        return next;
      }
    } catch { /* ignore */ }
    setLoading(false);
    return cachedInfo || DEFAULT_INFO;
  }, []);

  useEffect(() => {
    void refresh(false);
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<SystemReadOnlyInfo>).detail;
      if (detail && typeof detail.readOnly === 'boolean') {
        cachedInfo = detail;
        lastFetchedAt = Date.now();
        setInfo(detail);
      } else {
        void refresh(true);
      }
    };
    window.addEventListener('vtvl-readonly-changed', onChanged);
    return () => window.removeEventListener('vtvl-readonly-changed', onChanged);
  }, [refresh]);

  const updateGovernanceLocks = useCallback(async (patch: { readOnly?: boolean; locks?: SystemLocksConfig }): Promise<{ ok: boolean; error?: string }> => {
    setToggling(true);
    try {
      const cur = getCurrentOperatorSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      let adminToken = '';
      try { adminToken = sessionStorage.getItem('hcmute_vtvl_admin_token') || ''; } catch { /* ignore */ }
      if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
      else if (cur?.accessToken) headers.Authorization = `Bearer ${cur.accessToken}`;
      if (cur?.email) headers['x-actor-email'] = cur.email;

      const res = await fetch('/api/system/read-only', {
        method: 'POST',
        headers,
        body: JSON.stringify(patch)
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: json.error || 'Không thể cập nhật cấu hình khóa quản trị.' };

      const next: SystemReadOnlyInfo = {
        readOnly: Boolean(json.readOnly),
        message: String(json.message || DEFAULT_INFO.message),
        locks: normalizeSystemLocks(json.locks),
        updatedAt: json.updatedAt,
        updatedBy: json.updatedBy
      };
      cachedInfo = next;
      lastFetchedAt = Date.now();
      setInfo(next);
      window.dispatchEvent(new CustomEvent('vtvl-readonly-changed', { detail: next }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Lỗi kết nối máy chủ.' };
    } finally {
      setToggling(false);
    }
  }, []);

  const toggleReadOnly = useCallback((nextReadOnly: boolean) => updateGovernanceLocks({ readOnly: nextReadOnly }), [updateGovernanceLocks]);

  return { ...info, loading, toggling, refresh, toggleReadOnly, updateGovernanceLocks };
}
