import { findHcmuteUnit } from '@/configs/hcmute-units';
import { GenericGridRow, ExcelSheetKey } from '@/components/excel-grid/excel-grid-types';
import { buildDefaultGridWorkbook } from '@/components/excel-grid/excel-grid-defaults';

export interface OperatorSession {
  email: string;
  unitCode: string;
  unitNameVi: string;
  title: string;
  startedAt: string;
  lastActiveAt: string;
  displayName?: string;
  avatarUrl?: string;
  authProvider?: 'google' | 'email';
  accessToken?: string;
  role?: 'admin' | 'bgh' | 'unit_leader' | 'staff';
  hasSelectedUnit?: boolean;
}

export interface EmailSessionRecord {
  email: string;
  unitCode: string;
  unitNameVi: string;
  title: string;
  lastSavedAt: string;
  touchedCells: string[];
  totalRows?: number;
  sheetSummaries?: Partial<Record<ExcelSheetKey, number>>;
  data?: Record<ExcelSheetKey, GenericGridRow[]>;
}

const CURRENT_OPERATOR_KEY = 'hcmute_vtvl_current_operator_v1';
const EMAIL_RECORDS_KEY = 'hcmute_vtvl_email_sessions_v1';
const TCNS_PREVIEW_ROLE_KEY = 'hcmute_vtvl_tcns_preview_role';

export function setTcnsPreviewRole(role: 'admin' | 'bgh' | 'unit_leader' | 'staff' | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!role || role === 'admin') sessionStorage.removeItem(TCNS_PREVIEW_ROLE_KEY);
    else sessionStorage.setItem(TCNS_PREVIEW_ROLE_KEY, role);
    window.dispatchEvent(new CustomEvent('vtvl-operator-changed', { detail: getCurrentOperatorSession() }));
  } catch { /* ignore */ }
}

export function normalizeEmail(raw: string): string {
  let e = (raw || '').trim().toLowerCase();
  if (!e) return '';
  if (!e.includes('@')) return `${e}@hcmute.edu.vn`;
  if (e.endsWith('@hcmute')) return `${e}.edu.vn`;
  return e;
}

export function getCurrentOperatorSession(): OperatorSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CURRENT_OPERATOR_KEY);
    if (!raw) {
      const p = new URLSearchParams(window.location.search);
      if (p.has('preview') || p.has('operator')) {
        const u = findHcmuteUnit(p.get('unit') || 'CNTT');
        const now = new Date().toISOString();
        return { email: normalizeEmail(p.get('email') || 'dfdfff@hcmute.edu.vn'), unitCode: u.code, unitNameVi: u.nameVi, title: 'Thư ký khoa / Trợ lý đào tạo', startedAt: now, lastActiveAt: now };
      }
      return null;
    }
    const session: OperatorSession = JSON.parse(raw);
    if (session) {
      session.email = normalizeEmail(session.email);
      if (session.email === 'tcns@hcmute.edu.vn') {
        let previewRole: OperatorSession['role'] = 'admin';
        try {
          const saved = sessionStorage.getItem(TCNS_PREVIEW_ROLE_KEY);
          if (saved === 'bgh' || saved === 'unit_leader' || saved === 'staff') previewRole = saved;
        } catch { /* ignore */ }
        const u = findHcmuteUnit(previewRole === 'bgh' ? 'BGH' : 'TCNS');
        session.unitCode = u.code; session.unitNameVi = u.nameVi; session.role = previewRole;
      }
    }
    return session;
  } catch {
    return null;
  }
}

export function registerOperatorSession(email: string, unitCode: string, title: string): EmailSessionRecord {
  const normEmail = normalizeEmail(email);
  const unit = findHcmuteUnit(normEmail === 'tcns@hcmute.edu.vn' ? 'TCNS' : unitCode);
  const now = new Date().toLocaleString('vi-VN');
  const all = getAllEmailSessions();
  const existingIdx = all.findIndex((s) => s.email === normEmail);
  const record: EmailSessionRecord = existingIdx >= 0
    ? { ...all[existingIdx], unitCode: unit.code, unitNameVi: unit.nameVi, title: title.trim() || all[existingIdx].title, lastSavedAt: all[existingIdx].lastSavedAt || `Khởi tạo ${now}` }
    : { email: normEmail, unitCode: unit.code, unitNameVi: unit.nameVi, title: title.trim() || 'Chuyên viên', lastSavedAt: `Khởi tạo ${now}`, touchedCells: [] };
  if (existingIdx >= 0) all[existingIdx] = record;
  else all.unshift(record);
  if (typeof window !== 'undefined') {
    try {
      const trimmed = all.slice(0, 30);
      localStorage.setItem(EMAIL_RECORDS_KEY, JSON.stringify(trimmed));
      window.dispatchEvent(new CustomEvent('vtvl-email-sessions-updated', { detail: trimmed }));
    } catch { /* ignore */ }
  }
  return record;
}

export function saveCurrentOperatorSession(
  email: string, unitCode: string, title: string,
  meta?: { displayName?: string; avatarUrl?: string; authProvider?: 'google' | 'email'; accessToken?: string; role?: 'admin' | 'bgh' | 'unit_leader' | 'staff'; hasSelectedUnit?: boolean }
): OperatorSession {
  const normEmail = normalizeEmail(email);
  const unit = findHcmuteUnit(normEmail === 'tcns@hcmute.edu.vn' ? 'TCNS' : unitCode);
  const now = new Date().toLocaleString('vi-VN');
  const ex = getCurrentOperatorSession();
  const same = ex?.email === normEmail;
  const session: OperatorSession = {
    email: normEmail, unitCode: unit.code, unitNameVi: unit.nameVi, title: title.trim(), startedAt: now, lastActiveAt: now,
    displayName: meta?.displayName ?? (same ? ex.displayName : undefined), avatarUrl: meta?.avatarUrl ?? (same ? ex.avatarUrl : undefined),
    authProvider: meta?.authProvider ?? (same ? ex.authProvider : 'email'), accessToken: meta?.accessToken ?? (same ? ex.accessToken : undefined),
    role: meta?.role ?? (same ? ex.role : undefined), hasSelectedUnit: meta?.hasSelectedUnit ?? (same ? ex.hasSelectedUnit : undefined)
  };
  if (typeof window !== 'undefined') {
    try { localStorage.setItem(CURRENT_OPERATOR_KEY, JSON.stringify(session)); window.dispatchEvent(new CustomEvent('vtvl-operator-changed', { detail: session })); } catch { /* ignore */ }
    registerOperatorSession(normEmail, unit.code, title);
  }
  return session;
}

export function updateOperatorSessionUnit(unitCode: string): OperatorSession | null {
  const cur = getCurrentOperatorSession();
  if (!cur) return null;
  const unit = findHcmuteUnit(cur.email === 'tcns@hcmute.edu.vn' ? 'TCNS' : unitCode);
  const updated: OperatorSession = { ...cur, unitCode: unit.code, unitNameVi: unit.nameVi, hasSelectedUnit: true, lastActiveAt: new Date().toLocaleString('vi-VN') };
  if (typeof window !== 'undefined') {
    try { localStorage.setItem(CURRENT_OPERATOR_KEY, JSON.stringify(updated)); window.dispatchEvent(new CustomEvent('vtvl-operator-changed', { detail: updated })); } catch { /* ignore */ }
    registerOperatorSession(updated.email, unit.code, updated.title);
  }
  return updated;
}

export function clearCurrentOperatorSession(): void {
  if (typeof window !== 'undefined') {
    try { sessionStorage.removeItem(TCNS_PREVIEW_ROLE_KEY); } catch { /* ignore */ }
    localStorage.removeItem(CURRENT_OPERATOR_KEY);
    window.dispatchEvent(new CustomEvent('vtvl-operator-changed', { detail: null }));
  }
}

export function getAllEmailSessions(): EmailSessionRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(EMAIL_RECORDS_KEY);
    let list: EmailSessionRecord[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) list = [];

    list = list.map((item) => ({
      ...item,
      email: normalizeEmail(item.email)
    }));

    // Đồng bộ phiên hiện tại nếu chưa nằm trong danh sách
    const curRaw = localStorage.getItem(CURRENT_OPERATOR_KEY);
    if (curRaw) {
      try {
        const cur: OperatorSession = JSON.parse(curRaw);
        const curEmail = normalizeEmail(cur.email);
        if (curEmail && !list.some((s) => s.email === curEmail)) {
          const unit = findHcmuteUnit(cur.unitCode);
          list.unshift({
            email: curEmail, unitCode: cur.unitCode, unitNameVi: unit.nameVi, title: cur.title,
            lastSavedAt: cur.lastActiveAt || cur.startedAt || new Date().toLocaleString('vi-VN'), touchedCells: []
          });
          localStorage.setItem(EMAIL_RECORDS_KEY, JSON.stringify(list));
        }
      } catch { /* ignore */ }
    }
    return list;
  } catch {
    return [];
  }
}

export function getSessionStorageKey(email: string, unitCode: string): string {
  const normEmail = normalizeEmail(email);
  const unit = findHcmuteUnit(normEmail === 'tcns@hcmute.edu.vn' ? 'TCNS' : unitCode);
  return `hcmute_vtvl_session_data_${normEmail}::${unit.code}`;
}

export function clearUnitLocalGridCache(unitCode: string, email?: string): void {
  if (typeof window === 'undefined') return;
  const uc = findHcmuteUnit(unitCode).code;
  try {
    localStorage.removeItem(`hcmute_vtvl_grid_${uc}`);
    localStorage.removeItem(`hcmute_vtvl_grid_rev_${uc}`);
    if (email) {
      const normEmail = normalizeEmail(email);
      localStorage.removeItem(getSessionStorageKey(normEmail, uc));
      localStorage.removeItem(`hcmute_vtvl_session_data_${normEmail}`);
    }
  } catch { /* ignore */ }
}

export function loadSessionData(email: string, unitCode: string): Record<ExcelSheetKey, GenericGridRow[]> {
  if (typeof window === 'undefined') return buildDefaultGridWorkbook(unitCode);
  const normEmail = normalizeEmail(email);
  const scopedKey = getSessionStorageKey(normEmail, unitCode);
  try {
    const raw = localStorage.getItem(scopedKey);
    if (raw) return JSON.parse(raw);
  } catch { /* fallback */ }
  try {
    const rawUnit = localStorage.getItem(`hcmute_vtvl_grid_${findHcmuteUnit(unitCode).code}`);
    if (rawUnit) return JSON.parse(rawUnit);
  } catch { /* fallback */ }
  return buildDefaultGridWorkbook(unitCode);
}

export function getSessionByEmail(email: string, withData = false): EmailSessionRecord | null {
  const normEmail = normalizeEmail(email);
  const all = getAllEmailSessions();
  const found = all.find((s) => s.email === normEmail || s.email.split('@')[0] === normEmail.split('@')[0]);
  if (!found) return null;
  return withData ? { ...found, data: loadSessionData(found.email, found.unitCode) } : found;
}

export function saveEmailSessionData(
  email: string, unitCode: string, title: string, data: Record<ExcelSheetKey, GenericGridRow[]>, touchedCells: string[]
): void {
  if (typeof window === 'undefined') return;
  const normEmail = normalizeEmail(email);
  const unit = findHcmuteUnit(normEmail === 'tcns@hcmute.edu.vn' ? 'TCNS' : unitCode);
  const now = new Date().toLocaleString('vi-VN');
  const sheetSummaries: Partial<Record<ExcelSheetKey, number>> = {};
  let totalRows = 0;
  if (data && typeof data === 'object') {
    for (const [key, rows] of Object.entries(data)) {
      const len = Array.isArray(rows) ? rows.length : 0;
      sheetSummaries[key as ExcelSheetKey] = len;
      totalRows += len;
    }
  }
  const newRecord: EmailSessionRecord = {
    email: normEmail, unitCode: unit.code, unitNameVi: unit.nameVi,
    title: title.trim() || 'Chuyên viên', lastSavedAt: now, touchedCells: touchedCells || [], totalRows, sheetSummaries
  };
  try {
    const trimmed = [newRecord, ...getAllEmailSessions().filter((s) => s.email !== normEmail)].slice(0, 30);
    localStorage.setItem(EMAIL_RECORDS_KEY, JSON.stringify(trimmed));
    window.dispatchEvent(new CustomEvent('vtvl-email-sessions-updated', { detail: trimmed }));
  } catch { /* ignore */ }
  try {
    localStorage.setItem(getSessionStorageKey(normEmail, unit.code), JSON.stringify(data));
    localStorage.setItem(`hcmute_vtvl_grid_${unit.code}`, JSON.stringify(data));
  } catch { /* ignore */ }
}

export function deleteEmailSession(email: string): boolean {
  if (typeof window === 'undefined') return false;
  const normEmail = normalizeEmail(email);
  try {
    const all = getAllEmailSessions();
    const filtered = all.filter((s) => s.email !== normEmail);
    if (filtered.length === all.length) return false;
    localStorage.setItem(EMAIL_RECORDS_KEY, JSON.stringify(filtered));
    try {
      localStorage.removeItem(`hcmute_vtvl_session_data_${normEmail}`);
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(`hcmute_vtvl_session_data_${normEmail}::`)) localStorage.removeItem(k);
      }
    } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent('vtvl-email-sessions-updated', { detail: filtered }));
    return true;
  } catch {
    return false;
  }
}

export function clearAllEmailSessions(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(EMAIL_RECORDS_KEY);
    window.dispatchEvent(new CustomEvent('vtvl-email-sessions-updated', { detail: [] }));
  } catch { /* ignore */ }
}
