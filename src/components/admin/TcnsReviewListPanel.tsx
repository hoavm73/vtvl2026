'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { RefreshCw, Search, ShieldCheck, AlertTriangle, ArrowRight, Bell } from 'lucide-react';
import { UNIT_GROUPS } from '@/configs/hcmute-units';
import { UnitSummaryRow, formatCompactTime } from '@/components/overview/UnitMonitoringTypes';
import { REVIEW_STATUS_LABELS, WorkbookReviewStatus } from '@/services/workbooks/workbook-history-service';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { getCanonicalWorkbookId } from '@/services/context/workbook-context';
import { TableRowsSkeleton } from '@/components/ui/Skeleton';
import { SchoolReviewProgressBar, SchoolReviewProgressStats } from '@/components/workbooks/SchoolReviewProgressBar';
import { SchoolMasterExportBar } from '@/components/admin/SchoolMasterExportBar';
import { getSystemReadCache, setSystemReadCache } from '@/services/query/system-read-cache';

interface TcnsReviewListPanelProps {
  onSelectUnit: (unitCode: string, workbookId: string) => void;
}

function buildAdminHeaders(): Record<string, string> {
  const cur = getCurrentOperatorSession();
  const headers: Record<string, string> = {};
  if (typeof window !== 'undefined') {
    try { const tok = sessionStorage.getItem('hcmute_vtvl_admin_token') || ''; if (tok) headers.Authorization = `Bearer ${tok}`; } catch { /* ignore */ }
  }
  if (!headers.Authorization && cur?.accessToken) headers.Authorization = `Bearer ${cur.accessToken}`;
  if (cur?.email) headers['x-actor-email'] = cur.email;
  return headers;
}

const STATUS_BADGE: Record<string, string> = {
  chua_gui: 'bg-[#f1f5f9] text-[#476885]', cho_tham_dinh: 'bg-[#eef5ff] text-[#006cee]',
  dang_tham_dinh: 'bg-[#fffbeb] text-[#a16207]', can_bo_sung: 'bg-[#fdeceb] text-[#b42318]',
  da_gui_lai: 'bg-[#fff7ed] text-[#c2410c]', dat_yeu_cau: 'bg-[#ecfdf5] text-[#13653f]', da_khoa: 'bg-[#004776] text-white'
};

export function TcnsReviewListPanel({ onSelectUnit }: TcnsReviewListPanelProps) {
  const initMonitor = getSystemReadCache<{ unitSummaries?: UnitSummaryRow[] }>('unit-monitor:ALL:false', 90_000);
  const [units, setUnits] = useState<UnitSummaryRow[]>(() => initMonitor?.unitSummaries || []);
  const [loading, setLoading] = useState(() => !initMonitor?.unitSummaries);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [reviewerFilter, setReviewerFilter] = useState('ALL');
  const [onlyErrors, setOnlyErrors] = useState(false);
  const filterRef = useRef<HTMLDivElement | null>(null);
  const [filterH, setFilterH] = useState(0);

  useEffect(() => {
    const el = filterRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const sync = () => setFilterH(el.getBoundingClientRect().height);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const loadUnits = useCallback(async (forceSpinner = false) => {
    const cached = !forceSpinner ? getSystemReadCache<{ unitSummaries?: UnitSummaryRow[] }>('unit-monitor:ALL:false', 90_000) : null;
    if (cached?.unitSummaries) { setUnits(cached.unitSummaries); setLoading(false); }
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/unit-monitor', { headers: buildAdminHeaders(), cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) { setError(json.error || 'Không thể tải danh sách hồ sơ đơn vị để thẩm định.'); return; }
      const nextUnits: UnitSummaryRow[] = Array.isArray(json.unitSummaries) ? json.unitSummaries : [];
      setUnits(nextUnits);
      setSystemReadCache('unit-monitor:ALL:false', {
        totals: json.totals, unitSummaries: nextUnits, tickets: json.tickets || [], history: json.history || []
      });
    } catch {
      setError('Lỗi kết nối khi tải danh sách hồ sơ thẩm định.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void loadUnits();
    const onUpdated = () => void loadUnits();
    window.addEventListener('vtvl-unit-session-updated', onUpdated);
    return () => window.removeEventListener('vtvl-unit-session-updated', onUpdated);
  }, [loadUnits]);

  const reviewers = useMemo(() => {
    const s = new Set<string>();
    for (const u of units) if (u.reviewerEmail) s.add(u.reviewerEmail);
    return Array.from(s).sort();
  }, [units]);

  const filtered = useMemo(() => {
    return units.filter((u) => {
      if (groupFilter !== 'ALL' && u.group !== groupFilter) return false;
      const st = u.reviewStatus || 'chua_gui';
      if (statusFilter === 'STEP_SUBMITTED') {
        if (st !== 'cho_tham_dinh' && st !== 'da_gui_lai') return false;
      } else if (statusFilter === 'STEP_APPROVED') {
        if (st !== 'dat_yeu_cau' && st !== 'da_khoa') return false;
      } else if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      if (reviewerFilter !== 'ALL' && (u.reviewerEmail || '') !== reviewerFilter) return false;
      if (onlyErrors && (u.errorCount ?? 0) === 0) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!`${u.unitCode} ${u.unitNameVi} ${u.reviewerEmail || ''}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [units, groupFilter, statusFilter, reviewerFilter, onlyErrors, search]);

  const countWithErr = loading || error ? '—' : String(units.filter((u) => (u.errorCount ?? 0) > 0).length);

  const schoolProgress = useMemo<SchoolReviewProgressStats>(() => {
    const total = units.length || 38;
    let chuaGui = 0, daGuiTcns = 0, dangThamDinh = 0, canBoSung = 0, datVaKhoa = 0;
    for (const u of units) {
      const st = u.reviewStatus || 'chua_gui';
      if (st === 'dat_yeu_cau' || st === 'da_khoa') datVaKhoa++;
      else if (st === 'can_bo_sung') canBoSung++;
      else if (st === 'dang_tham_dinh') dangThamDinh++;
      else if (st === 'cho_tham_dinh' || st === 'da_gui_lai') daGuiTcns++;
      else chuaGui++;
    }
    return { totalUnits: total, chuaGui, daGuiTcns, dangThamDinh, canBoSung, datVaKhoa, approvedPercent: total > 0 ? Math.round((datVaKhoa / total) * 100) : 0 };
  }, [units]);

  const recentSubmissions = useMemo(
    () => units.filter((u) => Boolean(u.submittedAt)).slice().sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || '')).slice(0, 6),
    [units]
  );

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-[16px] border border-[#e2e8f0] p-3.5 sm:p-5 space-y-3.5">
        <SchoolReviewProgressBar
          progress={schoolProgress}
          loading={loading || Boolean(error)}
          hideHeader={false}
          activeFilter={statusFilter}
          onSelectFilter={(st) => setStatusFilter((prev) => (prev === st ? 'ALL' : st))}
        />
        {!loading && recentSubmissions.length > 0 && (
          <div className="pt-2 border-t border-[#eef2f7] space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0072BC]">
              <Bell className="w-3.5 h-3.5 text-[#006cee]" />
              <span>Hồ sơ gửi thẩm định gần đây ({recentSubmissions.length})</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
              {recentSubmissions.map((u) => (
                <div key={`sub-${u.unitCode}`} className="flex items-center justify-between gap-2 text-xs text-[#004776] bg-[#f8fbff] border border-[#dbe7f5] rounded-[8px] px-3 py-1.5">
                  <div className="min-w-0 truncate">
                    <strong className="text-[#0072BC]">[{u.unitCode}]</strong> <span className="font-semibold">{u.unitNameVi}</span>
                    <span className="text-[#476885] text-[11px] ml-1.5 tabular-nums">· {formatCompactTime(u.submittedAt)}</span>
                  </div>
                  <button type="button" onClick={() => onSelectUnit(u.unitCode, getCanonicalWorkbookId(u.unitCode))} className="text-[11px] font-bold text-[#006cee] hover:underline cursor-pointer shrink-0">
                    Thẩm định →
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <SchoolMasterExportBar />

      <section className="bg-white rounded-[16px] border border-[#e2e8f0] overflow-visible">
        <div ref={filterRef} className="md:sticky md:top-16 z-[15] bg-white/95 backdrop-blur-xs px-3.5 sm:px-4 py-3 border-b border-[#e2e8f0] rounded-t-[16px] flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#476885]" />
            <input type="search" aria-label="Tìm đơn vị cần thẩm định" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm mã hoặc tên đơn vị…" className="w-full h-9 pl-8 pr-3 rounded-[8px] border border-[#cbd5e1] bg-white text-xs text-[#004776] outline-none focus:border-[#006cee]" />
          </div>
          <select aria-label="Lọc theo nhóm đơn vị" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className="h-9 px-2.5 rounded-[8px] border border-[#cbd5e1] bg-white text-xs font-semibold text-[#004776]">
            <option value="ALL">Mọi khối đơn vị ({units.length})</option>
            {UNIT_GROUPS.map((g) => (<option key={g.id} value={g.id}>{g.label}</option>))}
          </select>
          <select aria-label="Lọc theo trạng thái thẩm định" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 px-2.5 rounded-[8px] border border-[#cbd5e1] bg-white text-xs font-semibold text-[#004776]">
            <option value="ALL">Mọi trạng thái thẩm định</option>
            <option value="STEP_SUBMITTED">Đã gửi TCNS (Chờ / Gửi lại)</option>
            <option value="STEP_APPROVED">Đạt &amp; khóa (Đạt / Đã khóa)</option>
            {(Object.keys(REVIEW_STATUS_LABELS) as WorkbookReviewStatus[]).map((st) => (<option key={st} value={st}>{REVIEW_STATUS_LABELS[st]}</option>))}
          </select>
          {reviewers.length > 0 && (
            <select aria-label="Lọc theo người thẩm định" value={reviewerFilter} onChange={(e) => setReviewerFilter(e.target.value)} className="h-9 px-2.5 rounded-[8px] border border-[#cbd5e1] bg-white text-xs font-semibold text-[#004776]">
              <option value="ALL">Mọi chuyên viên TCNS</option>
              {reviewers.map((r) => (<option key={r} value={r}>{r}</option>))}
            </select>
          )}
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#004776] cursor-pointer px-2">
            <input type="checkbox" checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} className="accent-[#006cee]" />
            <span>Có cảnh báo ({countWithErr})</span>
          </label>
          <button type="button" onClick={() => void loadUnits(true)} disabled={loading} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[8px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 text-[#006cee] ${loading ? 'animate-spin' : ''}`} /><span>Làm mới</span>
          </button>
        </div>

        {loading ? (
          <div className="p-4"><TableRowsSkeleton rows={6} /></div>
        ) : error ? (
          <div className="p-4 m-4 rounded-[10px] bg-[#fdeceb] border border-[#f8b4af] flex items-center justify-between gap-2 text-xs text-[#b42318]">
            <span>{error}</span>
            <button type="button" onClick={() => void loadUnits(true)} className="h-8 px-3 rounded-[8px] bg-white border border-[#f8b4af] font-semibold cursor-pointer">Thử lại</button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#476885]">Không có hồ sơ đơn vị nào khớp bộ lọc.</div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-[#e2e8f0]">
              {filtered.map((u) => {
                const st = u.reviewStatus || 'chua_gui';
                const err = u.errorCount ?? 0;
                return (
                  <div key={u.unitCode} className="p-3.5 space-y-2 hover:bg-[#f8fbff]">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs leading-snug min-w-0">
                        <span className="font-bold text-[#0072BC]">[{u.unitCode}]</span>{' '}
                        <span className="font-semibold text-[#004776]">{u.unitNameVi}</span>
                        <div className="text-[11px] text-[#476885] mt-0.5">{u.groupLabel} · {u.populatedSheetsCount}/10 biểu · v{u.workbookRevision || 1}</div>
                      </div>
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${STATUS_BADGE[st] || STATUS_BADGE.chua_gui}`}>
                        {u.reviewStatusLabel || 'Chưa gửi'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#f1f5f9] text-[11px] text-[#476885]">
                      <div className="min-w-0 truncate">
                        {err > 0 && <span className="font-bold text-[#b42318] mr-2">{err} cảnh báo</span>}
                        <span>{u.submittedAt ? `Gửi: ${u.submittedByName || u.submittedBy || '—'}` : 'Chưa gửi hồ sơ'}</span>
                      </div>
                      <button type="button" onClick={() => onSelectUnit(u.unitCode, getCanonicalWorkbookId(u.unitCode))} className="inline-flex items-center gap-1 h-8 px-3 rounded-[8px] bg-[#006cee] text-white text-xs font-semibold shrink-0 cursor-pointer">
                        <ShieldCheck className="w-3.5 h-3.5" /><span>Thẩm định</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block w-full">
              <table className="w-full table-fixed text-xs border-collapse">
                <colgroup><col className="w-[27%]" /><col className="w-[8%]" /><col className="w-[15%]" /><col className="w-[9%]" /><col className="w-[27%]" /><col className="w-[14%]" /></colgroup>
                <thead className="md:sticky z-[14] text-[#004776]" style={{ top: filterH > 0 ? `calc(4rem + ${filterH}px)` : undefined }}>
                  <tr>
                    <th className="bg-[#f8fbff] py-2.5 px-3 text-left font-bold shadow-[inset_0_-1px_0_#dbe4ef]">Đơn vị</th>
                    <th className="bg-[#f8fbff] py-2.5 px-2 text-left font-bold shadow-[inset_0_-1px_0_#dbe4ef]">Phiên bản</th>
                    <th className="bg-[#f8fbff] py-2.5 px-2.5 text-left font-bold shadow-[inset_0_-1px_0_#dbe4ef]">Trạng thái thẩm định</th>
                    <th className="bg-[#f8fbff] py-2.5 px-2.5 text-right font-bold shadow-[inset_0_-1px_0_#dbe4ef]">Cảnh báo</th>
                    <th className="bg-[#f8fbff] py-2.5 px-3 text-left font-bold shadow-[inset_0_-1px_0_#dbe4ef]">Người gửi / Giờ gửi &amp; Phụ trách TCNS</th>
                    <th className="bg-[#f8fbff] py-2.5 px-3 text-right font-bold shadow-[inset_0_-1px_0_#dbe4ef]">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2f7] bg-white">
                  {filtered.map((u) => {
                    const st = u.reviewStatus || 'chua_gui';
                    const err = u.errorCount ?? 0;
                    return (
                      <tr key={u.unitCode} className="hover:bg-[#f5f9ff] transition-colors">
                        <td className="py-2.5 px-3 break-words leading-snug">
                          <div className="font-bold text-[#004776]"><span className="text-[#0072BC]">[{u.unitCode}]</span> {u.unitNameVi}</div>
                          <div className="text-[11px] text-[#476885]">{u.groupLabel} · {u.populatedSheetsCount}/10 biểu</div>
                        </td>
                        <td className="py-2.5 px-2 font-semibold text-[#004776] tabular-nums">v{u.workbookRevision || 1}</td>
                        <td className="py-2.5 px-2.5"><span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${STATUS_BADGE[st] || STATUS_BADGE.chua_gui}`}>{u.reviewStatusLabel || 'Chưa gửi'}</span></td>
                        <td className="py-2.5 px-2.5 text-right tabular-nums">{err > 0 ? <span className="inline-flex items-center gap-1 font-bold text-[#b42318]"><AlertTriangle className="w-3.5 h-3.5" />{err}</span> : <span className="font-semibold text-[#13653f]">0</span>}</td>
                        <td className="py-2.5 px-3 text-[#476885] break-words leading-snug">
                          {u.submittedAt ? <div className="text-[#004776] font-medium">Gửi: <strong>{u.submittedByName || u.submittedBy || '—'}</strong> · <span className="tabular-nums">{formatCompactTime(u.submittedAt)}</span></div> : <div>Chưa gửi hồ sơ</div>}
                          <div className="text-[11px]">TCNS: {u.reviewerName || u.reviewerEmail || 'Chưa tiếp nhận'}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button type="button" onClick={() => onSelectUnit(u.unitCode, getCanonicalWorkbookId(u.unitCode))} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] bg-[#006cee] hover:bg-[#005ecc] text-white font-semibold cursor-pointer">
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" /><span>Thẩm định</span><ArrowRight className="w-3 h-3 shrink-0" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
