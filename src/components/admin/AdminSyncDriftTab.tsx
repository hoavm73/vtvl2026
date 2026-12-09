'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, ExternalLink, GitCompareArrows, RefreshCw, Search, Upload
} from 'lucide-react';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import type { SyncDriftOverviewResult, UnitDriftRowDetail, WorkbookRowPrefill } from '@/services/tickets/workbook-ticket-drift';
import { ImportWorkbookRowModal } from './ImportWorkbookRowModal';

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

const TYPE_BADGE: Record<UnitDriftRowDetail['type'], { label: string; cls: string }> = {
  value_diff: { label: 'Lệch giá trị', cls: 'bg-[#fef3c7] text-[#92400e] border-[#fcd34d]' },
  wb_only_a2: { label: 'Chỉ có trên bảng tính', cls: 'bg-[#eef5ff] text-[#0072BC] border-[#bfdbfe]' },
  missing_a2: { label: 'Thiếu trên Biểu A2', cls: 'bg-[#fdeceb] text-[#b42318] border-[#f5c2c7]' },
  missing_b1: { label: 'Thiếu trên Biểu B1', cls: 'bg-[#fdeceb] text-[#b42318] border-[#f5c2c7]' }
};

export function AdminSyncDriftTab() {
  const [data, setData] = useState<SyncDriftOverviewResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [onlyDrift, setOnlyDrift] = useState(true);
  const [expandedUnit, setExpandedUnit] = useState<string | null>(null);
  const [detailByUnit, setDetailByUnit] = useState<Record<string, UnitDriftRowDetail[]>>({});
  const [detailLoading, setDetailLoading] = useState<string | null>(null);
  const [reconcilingUnit, setReconcilingUnit] = useState<string | null>(null);
  const [importRow, setImportRow] = useState<WorkbookRowPrefill | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [detailFilter, setDetailFilter] = useState<'all' | UnitDriftRowDetail['type']>('all');

  const fetchOverview = useCallback(async (forceRefresh = false) => {
    setLoading(true); setError(null);
    try {
      const res = await fetch(`/api/admin/sync-drift${forceRefresh ? '?refresh=1' : ''}`, { headers: buildAdminHeaders(), cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || `Lỗi HTTP ${res.status}`);
      setData(json);
      if (forceRefresh) setDetailByUnit({});
    } catch (e) { setError(e instanceof Error ? e.message : 'Không thể tải dữ liệu đối soát.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void fetchOverview(false); }, [fetchOverview]);

  const reloadUnitDetail = useCallback(async (unitCode: string) => {
    const res = await fetch(`/api/admin/sync-drift?unitCode=${encodeURIComponent(unitCode)}`, { headers: buildAdminHeaders(), cache: 'no-store' });
    const json = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(json.rows)) setDetailByUnit((prev) => ({ ...prev, [unitCode]: json.rows }));
  }, []);

  const toggleUnit = async (unitCode: string) => {
    if (expandedUnit === unitCode) { setExpandedUnit(null); return; }
    setExpandedUnit(unitCode);
    setDetailFilter('all');
    if (detailByUnit[unitCode]) return;
    setDetailLoading(unitCode);
    try { await reloadUnitDetail(unitCode); } finally { setDetailLoading(null); }
  };

  const handleReconcileUnit = async (unitCode: string) => {
    setReconcilingUnit(unitCode); setError(null); setNotice(null);
    try {
      const res = await fetch('/api/tickets/reconcile', { method: 'POST', headers: { ...buildAdminHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ unitCode }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `Đồng bộ thất bại (HTTP ${res.status})`);
      setNotice(`Đã đồng bộ ${json.mergedCount ?? 0} phiếu đã duyệt của [${unitCode}] vào Biểu A2 & B1.`);
      await fetchOverview(true);
      await reloadUnitDetail(unitCode);
    } catch (e) { setError(e instanceof Error ? e.message : 'Không thể đồng bộ lại phiếu.'); }
    finally { setReconcilingUnit(null); }
  };

  const filteredUnits = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.units.filter((u) => {
      if (onlyDrift && u.diffValueCount === 0 && u.wbOnlyA2Count === 0 && u.missingA2Count === 0 && u.missingB1Count === 0) return false;
      if (!q) return true;
      return u.unitCode.toLowerCase().includes(q) || u.unitNameVi.toLowerCase().includes(q);
    });
  }, [data, search, onlyDrift]);

  return (
    <div className="space-y-4 text-[#004776]">
      <div className="bg-white rounded-[14px] border border-[#e2e8f0] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0072BC] flex items-center gap-2">
              <GitCompareArrows className="w-4 h-4 text-[#006cee]" />
              <span>Đối soát sai lệch giữa Bảng tính A2/B1 và Phiếu cá nhân</span>
            </h2>
            <p className="text-xs text-[#20446c] mt-0.5">
              Phát hiện các dòng đã bị sửa tay trực tiếp trên Biểu A2/B1 nhưng chưa đồng bộ với phiếu đã duyệt của cán bộ, dòng nhập tay không có phiếu, hoặc phiếu đã duyệt nhưng thiếu trên bảng tính.
            </p>
          </div>
          <button type="button" onClick={() => void fetchOverview(true)} disabled={loading} className="h-9 px-3 rounded-lg bg-[#006cee] hover:bg-[#005ecc] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /><span>Quét lại toàn Trường</span>
          </button>
        </div>

        {data && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs tabular-nums">
            {[
              { label: 'Đơn vị đã kiểm tra', val: data.totalUnitsChecked, box: 'bg-[#f8fbff] border-[#e2e8f0] text-[#476885]', num: 'text-[#004776]' },
              { label: 'Đơn vị có sửa lệch giá trị', val: data.unitsWithValueDiff, box: 'bg-[#fff8eb] border-[#fde68a] text-[#92400e]', num: 'text-[#b45309]' },
              { label: 'Dòng lệch giá trị A2/B1', val: data.totalValueDiffRows, box: 'bg-[#fff8eb] border-[#fde68a] text-[#92400e]', num: 'text-[#b45309]' },
              { label: 'Chỉ có trên bảng tính', val: data.totalWbOnlyRows, box: 'bg-[#eef5ff] border-[#bfdbfe] text-[#0072BC]', num: 'text-[#006cee]' },
              { label: 'Phiếu thiếu trên A2/B1', val: data.totalMissingRows, box: 'bg-[#fdeceb] border-[#f5c2c7] text-[#b42318]', num: 'text-[#b42318]' }
            ].map((k) => (
              <div key={k.label} className={`p-3 rounded-xl border ${k.box}`}>
                <div>{k.label}</div>
                <div className={`text-lg font-bold mt-0.5 ${k.num}`}>{k.val}</div>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <div className="relative flex-1 min-w-[220px] max-w-[340px]">
            <Search className="w-3.5 h-3.5 text-[#476885] absolute left-3 top-1/2 -translate-y-1/2" />
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm mã hoặc tên đơn vị..." className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#cbd5e1] text-xs text-[#004776] outline-none focus:border-[#006cee]" />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#004776] cursor-pointer select-none px-2">
            <input type="checkbox" checked={onlyDrift} onChange={(e) => setOnlyDrift(e.target.checked)} className="rounded" />
            <span>Chỉ hiện đơn vị có sai lệch</span>
          </label>
        </div>
      </div>

      {notice && <div className="p-3 rounded-xl bg-[#e6f9f1] border border-[#a7f3d0] text-xs font-semibold text-[#008f5d]">{notice}</div>}
      {error && <div className="p-3 rounded-xl bg-[#fdeceb] border border-[#f5c2c7] text-xs font-semibold text-[#b42318]">{error}</div>}

      <div className="bg-white rounded-[14px] border border-[#e2e8f0] overflow-hidden">
        {loading && !data ? (
          <div className="p-8 text-center text-xs text-[#20446c]">Đang đối soát bảng tính A2/B1 và phiếu cá nhân toàn Trường...</div>
        ) : filteredUnits.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#20446c] flex flex-col items-center gap-2">
            <CheckCircle2 className="w-6 h-6 text-[#008f5d]" />
            <span>Không phát hiện sai lệch nào trong bộ lọc hiện tại.</span>
          </div>
        ) : (
          <div className="divide-y divide-[#eef3f8]">
            {filteredUnits.map((u) => {
              const isOpen = expandedUnit === u.unitCode;
              const rows = detailByUnit[u.unitCode] || [];
              const visibleRows = detailFilter === 'all' ? rows : rows.filter((r) => r.type === detailFilter);
              const hasDrift = u.diffValueCount > 0 || u.wbOnlyA2Count > 0 || u.missingA2Count > 0 || u.missingB1Count > 0;
              return (
                <div key={u.unitCode}>
                  <button
                    type="button"
                    onClick={() => void toggleUnit(u.unitCode)}
                    className="w-full text-left px-4 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-[#f8fbff] cursor-pointer text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isOpen ? <ChevronDown className="w-4 h-4 text-[#006cee] shrink-0" /> : <ChevronRight className="w-4 h-4 text-[#006cee] shrink-0" />}
                      <span className="font-mono font-bold text-[#006cee]">{u.unitCode}</span>
                      <span className="font-semibold text-[#004776] truncate">{u.unitNameVi}</span>
                      <span className="text-[11px] text-[#476885] tabular-nums">v{u.revision}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                      <span className="px-2 py-0.5 rounded-md bg-[#f8fafc] border border-[#e2e8f0] text-[#20446c]">
                        Phiếu duyệt: <strong>{u.approvedTickets}</strong> · A2: <strong>{u.a2Rows}</strong>
                      </span>
                      {u.diffValueCount > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] font-bold inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />Lệch giá trị: {u.diffValueCount} (A2:{u.diffA2Count}, B1:{u.diffB1Count})
                        </span>
                      )}
                      {u.wbOnlyA2Count > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-[#eef5ff] border border-[#bfdbfe] text-[#0072BC] font-semibold">
                          Chỉ trên bảng: {u.wbOnlyA2Count}
                        </span>
                      )}
                      {(u.missingA2Count > 0 || u.missingB1Count > 0) && (
                        <span className="px-2 py-0.5 rounded-md bg-[#fdeceb] border border-[#f5c2c7] text-[#b42318] font-semibold">
                          Thiếu A2/B1: {u.missingA2Count}/{u.missingB1Count}
                        </span>
                      )}
                      {!hasDrift && (
                        <span className="px-2 py-0.5 rounded-md bg-[#e6f9f1] border border-[#a7f3d0] text-[#008f5d] font-semibold">Khớp 100%</span>
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#e2e8f0] bg-[#fcfdff] px-4 py-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(['all', 'value_diff', 'wb_only_a2', 'missing_a2', 'missing_b1'] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => setDetailFilter(f)}
                              className={`h-7 px-2.5 rounded-lg border text-[11.5px] font-semibold cursor-pointer ${
                                detailFilter === f ? 'bg-[#006cee] text-white border-[#006cee]' : 'bg-white text-[#004776] border-[#cbd5e1] hover:bg-[#eef5ff]'
                              }`}
                            >
                              {f === 'all' ? `Tất cả (${rows.length})` : `${TYPE_BADGE[f].label} (${rows.filter((r) => r.type === f).length})`}
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {(u.missingA2Count > 0 || u.missingB1Count > 0) && (
                            <button type="button" disabled={reconcilingUnit === u.unitCode} onClick={() => void handleReconcileUnit(u.unitCode)} className="h-7 px-2.5 rounded-lg bg-[#006cee] hover:bg-[#005ecc] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60">
                              <RefreshCw className={`w-3 h-3 ${reconcilingUnit === u.unitCode ? 'animate-spin' : ''}`} />
                              <span>{reconcilingUnit === u.unitCode ? 'Đang đồng bộ…' : 'Đồng bộ lại A2/B1 từ phiếu'}</span>
                            </button>
                          )}
                          <Link href={`/bang-tinh?unit=${encodeURIComponent(u.unitCode)}`} className="text-[#006cee] hover:underline font-semibold inline-flex items-center gap-1"><span>Mở Bảng tính</span><ExternalLink className="w-3 h-3" /></Link>
                          <Link href={`/phieu-don-vi?unitCode=${encodeURIComponent(u.unitCode)}`} className="text-[#006cee] hover:underline font-semibold inline-flex items-center gap-1"><span>Mở Phiếu đơn vị</span><ExternalLink className="w-3 h-3" /></Link>
                        </div>
                      </div>

                      {detailLoading === u.unitCode ? (
                        <div className="py-4 text-center text-xs text-[#20446c]">Đang tải chi tiết các dòng lệch...</div>
                      ) : visibleRows.length === 0 ? (
                        <div className="py-4 text-center text-xs text-[#20446c]">Không có dòng sai lệch trong nhóm này.</div>
                      ) : (
                        <div className="overflow-x-auto rounded-lg border border-[#e2e8f0] bg-white">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="bg-[#f8fbff] border-b border-[#e2e8f0] text-[#004776]">
                              <tr>
                                <th className="px-3 py-2 font-bold">Mã CV</th>
                                <th className="px-3 py-2 font-bold">Công việc / Người kê khai</th>
                                <th className="px-3 py-2 font-bold">Loại lệch</th>
                                <th className="px-3 py-2 font-bold">Chi tiết (Phiếu cá nhân → Bảng tính A2/B1)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#eef3f8]">
                              {visibleRows.map((r, idx) => (
                                <tr key={`${r.maCongViec}-${r.type}-${idx}`} className="align-top">
                                  <td className="px-3 py-2 font-mono font-bold text-[#006cee] whitespace-nowrap">{r.maCongViec}</td>
                                  <td className="px-3 py-2 max-w-[280px]">
                                    <div className="font-semibold text-[#004776]">{r.tenCongViec || '—'}</div>
                                    <div className="text-[11px] text-[#476885]">{r.ownerName}</div>
                                  </td>
                                  <td className="px-3 py-2 whitespace-nowrap">
                                    <span className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${TYPE_BADGE[r.type].cls}`}>
                                      {TYPE_BADGE[r.type].label}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2 space-y-1">
                                    {r.type === 'wb_only_a2' && r.wbPayload ? (
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-[#476885]">Chưa có phiếu cá nhân tương ứng</span>
                                        <button type="button" onClick={() => setImportRow(r.wbPayload!)} className="h-7 px-2.5 rounded-lg bg-[#006cee] hover:bg-[#005ecc] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap">
                                          <Upload className="w-3 h-3" /><span>Nhập lên hệ thống</span>
                                        </button>
                                      </div>
                                    ) : r.diffs.length === 0 ? (
                                      <span className="text-[#476885]">Không khớp sự tồn tại dòng giữa Phiếu và Bảng tính</span>
                                    ) : r.diffs.map((d, di) => (
                                      <div key={di} className="text-[11.5px]">
                                        <span className="font-bold text-[#0072BC]">[{d.sheet}] {d.label}:</span>{' '}
                                        <span className="text-[#476885] line-through">{d.ticketVal}</span>{' '}
                                        → <strong className="text-[#b45309]">{d.workbookVal}</strong>
                                      </div>
                                    ))}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {importRow && (
        <ImportWorkbookRowModal
          key={`${importRow.unitCode}-${importRow.maCongViec}`}
          row={importRow}
          authHeaders={buildAdminHeaders()}
          onClose={() => setImportRow(null)}
          onImported={async (uc, msg) => { setNotice(msg); await fetchOverview(true); await reloadUnitDetail(uc); }}
        />
      )}
    </div>
  );
}
