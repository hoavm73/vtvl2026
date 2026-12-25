'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { ArrowUpDown, Download, RefreshCw, Search } from 'lucide-react';
import { fetchBghAnalyticsClient, getCachedBghAnalytics } from '@/services/bgh/bgh-client-cache';
import { SchoolReviewProgressBar, SchoolReviewProgressStats } from '@/components/workbooks/SchoolReviewProgressBar';
import { TableRowsSkeleton } from '@/components/ui/Skeleton';
import { UNIT_GROUPS } from '@/configs/hcmute-units';
import { formatNumber } from '@/components/analytics/charts/ChartCard';
import { normalizeSearchText } from '@/components/analytics/analytics-aggregate';
import type { AnalyticsPayload, AnalyticsUnitRow } from '@/types/bgh-analytics';
import { REVIEW_STATUS_ORDER } from '@/types/bgh-analytics';

type SortField = 'unitCode' | 'missionCount' | 'taskCount' | 'vtvlCount' | 'staffConvertedPp2' | 'staffCurrent' | 'staffNeeded';

function computeReviewProgress(units: AnalyticsUnitRow[]): SchoolReviewProgressStats {
  const totalUnits = units.length;
  let chuaGui = 0, daGuiTcns = 0, dangThamDinh = 0, canBoSung = 0, datVaKhoa = 0;
  for (const u of units) {
    if (u.reviewStatus === 'chua_gui') chuaGui++;
    else if (u.reviewStatus === 'cho_tham_dinh' || u.reviewStatus === 'da_gui_lai') daGuiTcns++;
    else if (u.reviewStatus === 'dang_tham_dinh') dangThamDinh++;
    else if (u.reviewStatus === 'can_bo_sung') canBoSung++;
    else if (u.reviewStatus === 'dat_yeu_cau' || u.reviewStatus === 'da_khoa') datVaKhoa++;
  }
  const approvedPercent = totalUnits > 0 ? Math.round((datVaKhoa / totalUnits) * 100) : 0;
  return { totalUnits, chuaGui, daGuiTcns, dangThamDinh, canBoSung, datVaKhoa, approvedPercent };
}

export function BghSchoolOverviewHome() {
  const [payload, setPayload] = useState<AnalyticsPayload | null>(() => getCachedBghAnalytics(false));
  const [loading, setLoading] = useState(() => !getCachedBghAnalytics(false));
  const [error, setError] = useState('');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortField>('unitCode');
  const [asc, setAsc] = useState(true);

  const loadData = useCallback(async (forceRefresh = false) => {
    setLoading(true); setError('');
    try {
      const next = await fetchBghAnalyticsClient({ includeSheets: false, forceRefresh });
      setPayload(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không kết nối được máy chủ.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadData(false); }, [loadData]);

  const units = useMemo(() => payload?.units || [], [payload]);
  const reviewProgress = useMemo(() => computeReviewProgress(units), [units]);

  const filteredUnits = useMemo(() => {
    const q = normalizeSearchText(query);
    const list = units.filter((u) => {
      if (groupFilter !== 'ALL' && u.group !== groupFilter) return false;
      return !q || normalizeSearchText(`${u.unitCode} ${u.unitNameVi} ${u.groupLabel}`).includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortKey === 'unitCode') {
        const cmp = a.unitCode.localeCompare(b.unitCode, 'vi');
        return asc ? cmp : -cmp;
      }
      const av = Number(a[sortKey] ?? 0), bv = Number(b[sortKey] ?? 0);
      return asc ? av - bv : bv - av;
    });
  }, [units, groupFilter, query, sortKey, asc]);

  const totals = useMemo(() => {
    let missions = 0, tasks = 0, vtvls = 0, converted = 0, current = 0, needed = 0;
    for (const u of filteredUnits) {
      missions += u.missionCount; tasks += u.taskCount; vtvls += u.vtvlCount;
      converted += u.staffConvertedPp2 || 0; current += u.staffCurrent; needed += u.staffNeeded;
    }
    const r2 = (n: number) => Math.round(n * 100) / 100;
    return { missions, tasks, vtvls, converted: r2(converted), current, needed: r2(needed) };
  }, [filteredUnits]);

  const toggleSort = (k: SortField) => {
    if (sortKey === k) setAsc((p) => !p);
    else { setSortKey(k); setAsc(k === 'unitCode'); }
  };

  const totalLabel = groupFilter === 'ALL' && !query.trim()
    ? `Tổng cộng toàn trường (${filteredUnits.length} đơn vị)`
    : `Tổng cộng (${filteredUnits.length} đơn vị đang lọc)`;

  const handleExportExcel = () => {
    const rows = [
      ['Đơn vị', 'Mã đơn vị', 'Khối đơn vị', 'Số nhiệm vụ được kê khai', 'Số công việc được triển khai', 'Số VTVL áp dụng', 'Số lượt người quy đổi', 'Số nhân sự hiện có', 'Nhu cầu năm 2026 (C3.NhuCau)', 'Tiến độ thẩm định'],
      [totalLabel, 'ALL', '', totals.missions, totals.tasks, totals.vtvls, totals.converted, totals.current, totals.needed, `${reviewProgress.datVaKhoa}/${reviewProgress.totalUnits} đạt`],
      ...filteredUnits.map((u) => [u.unitNameVi, u.unitCode, u.groupLabel, u.missionCount, u.taskCount, u.vtvlCount, u.staffConvertedPp2 || 0, u.staffCurrent, u.staffNeeded, u.reviewStatusLabel])
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Tong_quan_VTVL_toan_truong');
    XLSX.writeFile(wb, `HCM-UTE_Tong_quan_VTVL_${groupFilter === 'ALL' ? 'ToanTruong' : groupFilter}.xlsx`);
  };

  const renderSortHeader = (k: SortField, label: string, align: 'left' | 'right' = 'right') => (
    <th className={`bg-[#f8fbff] py-2.5 px-1.5 lg:px-2 font-semibold align-middle whitespace-normal leading-snug shadow-[inset_0_-1px_0_#dbe4ef] ${align === 'left' ? 'text-left' : 'text-right'}`}>
      <button
        type="button"
        onClick={() => toggleSort(k)}
        className={`w-full inline-flex items-center gap-1 cursor-pointer hover:text-[#006cee] ${align === 'left' ? 'justify-start text-left' : 'justify-end text-right'} ${sortKey === k ? 'text-[#006cee] font-bold' : 'text-[#004776]'}`}
      >
        <span className="leading-snug">{label}</span>
        <ArrowUpDown className="w-3 h-3 opacity-70 shrink-0" />
      </button>
    </th>
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      {error && <div role="alert" className="px-4 py-3 rounded-[12px] border border-[#f8b4af] bg-[#fdeceb] text-xs font-semibold text-[#b42318]">{error}</div>}

      {/* 1. Tiến độ thẩm định hồ sơ toàn trường */}
      <section className="bg-white rounded-[16px] border border-[#e2e8f0] p-3.5 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-bold text-[#0072BC]">Tiến độ thẩm định hồ sơ toàn trường</h2>
            <p className="text-xs text-[#476885]">Tổng hợp trực tiếp trạng thái thẩm định Đề án Vị trí việc làm của các đơn vị thuộc HCM-UTE</p>
          </div>
          <button type="button" onClick={() => void loadData(true)} disabled={loading} className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-[10px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] cursor-pointer disabled:opacity-50 transition-colors shrink-0">
            <RefreshCw className={`w-3.5 h-3.5 text-[#006cee] ${loading ? 'animate-spin' : ''}`} /><span>Làm mới</span>
          </button>
        </div>
        <SchoolReviewProgressBar progress={reviewProgress} />
      </section>

      {/* 2. Bảng tổng quan VTVL từng đơn vị */}
      <section className="bg-white rounded-[16px] border border-[#e2e8f0] overflow-visible">
        <div className="px-3.5 sm:px-5 py-3.5 border-b border-[#e2e8f0] rounded-t-[16px] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0072BC]">Bảng tổng quan vị trí việc làm từng đơn vị</h2>
            <p className="text-xs text-[#476885]">Đối chiếu nhiệm vụ (A1), công việc (A2), VTVL áp dụng (C1), người quy đổi, nhân sự hiện có (D1) và nhu cầu năm 2026 (C3)</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#476885] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input type="text" role="searchbox" aria-label="Tìm nhanh đơn vị" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm mã hoặc tên đơn vị…" className="w-full min-h-[40px] sm:min-h-[38px] pl-8 pr-3 rounded-[10px] border border-[#cbd5e1] bg-white text-xs font-medium text-[#004776] outline-none focus:border-[#006cee]" />
            </div>
            <select aria-label="Lọc theo khối đơn vị" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className="flex-1 min-w-0 sm:flex-initial min-h-[40px] sm:min-h-[38px] px-3 rounded-[10px] border border-[#cbd5e1] bg-white text-xs font-semibold text-[#004776] outline-none focus:border-[#006cee]">
              <option value="ALL">Tất cả khối đơn vị ({units.length})</option>
              {UNIT_GROUPS.map((g) => (<option key={g.id} value={g.id}>{g.label}</option>))}
            </select>
            <select aria-label="Sắp xếp danh sách đơn vị" value={`${sortKey}:${asc ? 'asc' : 'desc'}`} onChange={(e) => { const [k, dir] = e.target.value.split(':'); setSortKey(k as SortField); setAsc(dir === 'asc'); }} className="md:hidden flex-1 min-w-[140px] min-h-[40px] px-2.5 rounded-[10px] border border-[#cbd5e1] bg-white text-xs font-semibold text-[#004776]">
              <option value="unitCode:asc">Sắp xếp: Mã ĐV (A→Z)</option>
              <option value="staffNeeded:desc">Nhu cầu 2026 (Cao→Thấp)</option>
              <option value="staffCurrent:desc">Nhân sự hiện có (Cao→Thấp)</option>
              <option value="taskCount:desc">Số công việc (Nhiều→Ít)</option>
              <option value="vtvlCount:desc">Số VTVL (Nhiều→Ít)</option>
            </select>
            <button type="button" onClick={handleExportExcel} disabled={filteredUnits.length === 0} className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[38px] px-3.5 rounded-[10px] bg-[#006cee] hover:bg-[#005ecc] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors shrink-0">
              <Download className="w-3.5 h-3.5 shrink-0" /><span>Xuất Excel</span>
            </button>
          </div>
        </div>

        {loading && !payload ? (
          <div className="p-4"><TableRowsSkeleton rows={8} /></div>
        ) : (
          <>
            {/* Chế độ thẻ dọc trên điện thoại (< 768px) — không cần cuộn ngang */}
            <div className="md:hidden divide-y divide-[#e2e8f0]">
              <div className="p-3.5 bg-[#dfeeff] border-b border-[#9fc4ee] border-l-[3px] border-l-[#0072BC] space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-[#004776]">{totalLabel}</span>
                  <span className="font-bold text-[#13653f] shrink-0">{reviewProgress.datVaKhoa}/{reviewProgress.totalUnits} đạt ({reviewProgress.approvedPercent}%)</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                  <div><span className="text-[#476885] block">Nhiệm vụ</span><strong className="text-xs text-[#004776]">{formatNumber(totals.missions)}</strong></div>
                  <div><span className="text-[#476885] block">Công việc</span><strong className="text-xs text-[#004776]">{formatNumber(totals.tasks)}</strong></div>
                  <div><span className="text-[#476885] block">VTVL áp dụng</span><strong className="text-xs text-[#004776]">{formatNumber(totals.vtvls)}</strong></div>
                  <div><span className="text-[#476885] block">Người quy đổi</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.converted)}</strong></div>
                  <div><span className="text-[#476885] block">Hiện có (D1)</span><strong className="text-xs text-[#004776]">{formatNumber(totals.current)}</strong></div>
                  <div><span className="text-[#476885] block">Nhu cầu 2026</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.needed)}</strong></div>
                </div>
              </div>
              {filteredUnits.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs text-[#476885]">Không có đơn vị nào khớp điều kiện lọc.</div>
              ) : (
                filteredUnits.map((u) => {
                  const st = REVIEW_STATUS_ORDER.find((s) => s.key === u.reviewStatus);
                  return (
                    <div key={u.unitCode} className="p-3.5 space-y-2 hover:bg-[#f8fbff]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs leading-snug min-w-0">
                          <span className="font-bold text-[#0072BC]">[{u.unitCode}]</span>{' '}
                          <span className="font-semibold text-[#004776]">{u.unitNameVi}</span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#20446c] shrink-0">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: st?.color || '#cbd5e1' }} />
                          <span>{u.reviewStatusLabel}</span>
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-x-2 gap-y-1.5 pt-1 border-t border-[#f1f5f9] text-[11px] tabular-nums">
                        <div><span className="text-[#476885] block">Nhiệm vụ</span><strong className="text-[#004776]">{formatNumber(u.missionCount)}</strong></div>
                        <div><span className="text-[#476885] block">Công việc</span><strong className="text-[#004776]">{formatNumber(u.taskCount)}</strong></div>
                        <div><span className="text-[#476885] block">VTVL</span><strong className="text-[#004776]">{formatNumber(u.vtvlCount)}</strong></div>
                        <div><span className="text-[#476885] block">Quy đổi</span><strong className="text-[#20446c]">{formatNumber(u.staffConvertedPp2 || 0)}</strong></div>
                        <div><span className="text-[#476885] block">Hiện có (D1)</span><strong className="text-[#004776]">{formatNumber(u.staffCurrent)}</strong></div>
                        <div><span className="text-[#476885] block">Nhu cầu 2026</span><strong className="text-[#0072BC]">{formatNumber(u.staffNeeded)}</strong></div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Chế độ bảng cố định 100% bề ngang trên Tablet & Desktop (>= 768px) — không cuộn ngang */}
            <div className="hidden md:block w-full">
              <table className="w-full table-fixed text-[11px] lg:text-xs border-collapse">
                <colgroup>
                  <col className="w-[24%]" />
                  <col className="w-[10.5%]" />
                  <col className="w-[10.5%]" />
                  <col className="w-[9.5%]" />
                  <col className="w-[10.5%]" />
                  <col className="w-[9.5%]" />
                  <col className="w-[11.5%]" />
                  <col className="w-[14%]" />
                </colgroup>
                <thead className="md:sticky md:top-16 z-[14] text-[#004776]">
                  <tr>
                    {renderSortHeader('unitCode', 'Đơn vị', 'left')}
                    {renderSortHeader('missionCount', 'Số nhiệm vụ được kê khai')}
                    {renderSortHeader('taskCount', 'Số công việc được triển khai')}
                    {renderSortHeader('vtvlCount', 'Số VTVL áp dụng')}
                    {renderSortHeader('staffConvertedPp2', 'Số lượt người quy đổi')}
                    {renderSortHeader('staffCurrent', 'Số nhân sự hiện có')}
                    {renderSortHeader('staffNeeded', 'Nhu cầu năm 2026 (C3.NhuCau)')}
                    <th className="bg-[#f8fbff] py-2.5 px-1.5 lg:px-2 text-left font-semibold text-[#004776] align-middle whitespace-normal leading-snug shadow-[inset_0_-1px_0_#dbe4ef]">Tiến độ thẩm định</th>
                  </tr>
                  <tr className="font-extrabold text-[#004776]">
                    <td className="bg-[#dfeeff] py-2.5 px-1.5 lg:px-2 border-l-[3px] border-l-[#0072BC] break-words leading-snug shadow-[inset_0_-1px_0_#9fc4ee]">{totalLabel}</td>
                    <td className="bg-[#dfeeff] py-2.5 px-1.5 lg:px-2 text-right tabular-nums shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.missions)}</td>
                    <td className="bg-[#dfeeff] py-2.5 px-1.5 lg:px-2 text-right tabular-nums shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.tasks)}</td>
                    <td className="bg-[#dfeeff] py-2.5 px-1.5 lg:px-2 text-right tabular-nums shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.vtvls)}</td>
                    <td className="bg-[#dfeeff] py-2.5 px-1.5 lg:px-2 text-right tabular-nums text-[#0060b6] shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.converted)}</td>
                    <td className="bg-[#dfeeff] py-2.5 px-1.5 lg:px-2 text-right tabular-nums shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.current)}</td>
                    <td className="bg-[#dfeeff] py-2.5 px-1.5 lg:px-2 text-right tabular-nums text-[#0060b6] shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.needed)}</td>
                    <td className="bg-[#dfeeff] py-2.5 px-1.5 lg:px-2 text-left font-bold text-[#13653f] break-words leading-snug shadow-[inset_0_-1px_0_#9fc4ee]">{reviewProgress.datVaKhoa}/{reviewProgress.totalUnits} đạt ({reviewProgress.approvedPercent}%)</td>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2f7] bg-white text-[#004776]">
                  {filteredUnits.length === 0 ? (
                    <tr><td colSpan={8} className="py-8 text-center text-[#476885]">Không có đơn vị nào khớp điều kiện lọc.</td></tr>
                  ) : (
                    filteredUnits.map((u) => {
                      const st = REVIEW_STATUS_ORDER.find((s) => s.key === u.reviewStatus);
                      return (
                        <tr key={u.unitCode} className="hover:bg-[#f5f9ff] transition-colors">
                          <td className="py-2 px-1.5 lg:px-2 break-words leading-snug"><span className="font-bold text-[#0072BC]">[{u.unitCode}]</span> <span className="font-medium text-[#004776]">{u.unitNameVi}</span></td>
                          <td className="py-2 px-1.5 lg:px-2 text-right tabular-nums">{formatNumber(u.missionCount)}</td>
                          <td className="py-2 px-1.5 lg:px-2 text-right tabular-nums">{formatNumber(u.taskCount)}</td>
                          <td className="py-2 px-1.5 lg:px-2 text-right tabular-nums font-semibold">{formatNumber(u.vtvlCount)}</td>
                          <td className="py-2 px-1.5 lg:px-2 text-right tabular-nums text-[#20446c]">{formatNumber(u.staffConvertedPp2 || 0)}</td>
                          <td className="py-2 px-1.5 lg:px-2 text-right tabular-nums font-semibold">{formatNumber(u.staffCurrent)}</td>
                          <td className="py-2 px-1.5 lg:px-2 text-right tabular-nums font-bold text-[#0072BC]">{formatNumber(u.staffNeeded)}</td>
                          <td className="py-2 px-1.5 lg:px-2 break-words leading-snug">
                            <span className="inline-flex items-center gap-1.5 text-[#20446c] font-medium">
                              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: st?.color || '#cbd5e1' }} /><span>{u.reviewStatusLabel}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
