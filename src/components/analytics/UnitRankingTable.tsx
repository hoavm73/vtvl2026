'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUpDown, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import type { AnalyticsUnitRow } from '@/types/bgh-analytics';
import { REVIEW_STATUS_ORDER } from '@/types/bgh-analytics';
import { formatNumber, useChartExpanded } from './charts/ChartCard';
import type { HotspotFilter } from './analytics-aggregate';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';

type SortKey = 'unitCode' | 'progressPercent' | 'vtvlCount' | 'staffCurrent' | 'staffNeeded' | 'gap' | 'b1Hours' | 'b1HoursPerStaff' | 'b2NetHours' | 'errorCount';

const HOTSPOT_TABS: Array<{ key: HotspotFilter; label: string }> = [
  { key: 'all', label: 'Tất cả đơn vị' },
  { key: 'not_submitted', label: 'Chưa gửi hồ sơ' },
  { key: 'shortage', label: 'Thiếu nhân lực' },
  { key: 'errors', label: 'Còn cảnh báo / lỗi K' },
  { key: 'backlog', label: 'Tồn đọng phiếu' }
];

function matchesHotspot(u: AnalyticsUnitRow, h: HotspotFilter): boolean {
  if (h === 'not_submitted') return u.reviewStatus === 'chua_gui';
  if (h === 'shortage') return u.gap < 0;
  if (h === 'errors') return u.errorCount > 0 || u.kChecks.some((k) => k.hasData && !k.pass);
  if (h === 'backlog') return u.tickets.pending + u.tickets.changes > 0;
  return true;
}

/** Bảng tổng hợp toàn chiều ngang cho BGH — lọc điểm nóng, sắp xếp đa cột và mở thẳng dữ liệu gốc. */
export function UnitRankingTable({
  units,
  hotspot = 'all',
  onHotspotChange,
  onSelect
}: {
  units: AnalyticsUnitRow[];
  hotspot?: HotspotFilter;
  onHotspotChange?: (h: HotspotFilter) => void;
  onSelect: (code: string) => void;
}) {
  const [sortKey, setSortKey] = useState<SortKey>('progressPercent');
  const [asc, setAsc] = useState(false);
  const [ctrlH, setCtrlH] = useState(onHotspotChange ? 42 : 0);
  const ctrlRef = useRef<HTMLDivElement | null>(null);
  const expanded = useChartExpanded();
  const isBghViewer = typeof window !== 'undefined' && getCurrentOperatorSession()?.role === 'bgh';

  useEffect(() => {
    if (!onHotspotChange || !ctrlRef.current || typeof ResizeObserver === 'undefined') {
      setCtrlH(0);
      return;
    }
    const measure = () => { if (ctrlRef.current) setCtrlH(ctrlRef.current.offsetHeight); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(ctrlRef.current);
    return () => ro.disconnect();
  }, [onHotspotChange]);

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setAsc((p) => !p);
    else {
      setSortKey(k);
      setAsc(k === 'unitCode' || k === 'gap');
    }
  };

  const rows = useMemo(() => {
    const filtered = units.filter((u) => matchesHotspot(u, hotspot));
    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const cmp = typeof av === 'string' && typeof bv === 'string' ? av.localeCompare(bv, 'vi') : Number(av) - Number(bv);
      return asc ? cmp : -cmp;
    });
  }, [units, hotspot, sortKey, asc]);

  const thBtn = (k: SortKey, label: string, align: 'left' | 'right' = 'right') => (
    <th className={`${align === 'left' ? 'text-left' : 'text-right'} bg-[#f8fbff] font-semibold py-2.5 px-1 lg:px-1.5 align-middle whitespace-normal leading-tight shadow-[inset_0_-1px_0_#dbe4ef]`}>
      <button
        type="button"
        onClick={() => toggleSort(k)}
        className={`w-full inline-flex items-center gap-0.5 cursor-pointer hover:text-[#006cee] ${align === 'left' ? 'justify-start text-left' : 'justify-end text-right'} ${sortKey === k ? 'text-[#006cee] font-bold' : 'text-[#476885]'}`}
      >
        <span className="leading-tight">{label}</span>
        <ArrowUpDown className="w-3 h-3 opacity-70 shrink-0" />
      </button>
    </th>
  );

  const ctrlTop = expanded ? '0px' : 'var(--bgh-table-top, 162px)';
  const theadTop = expanded ? `${ctrlH}px` : `calc(var(--bgh-table-top, 162px) + ${ctrlH}px)`;

  return (
    <div>
      {onHotspotChange && (
        <div
          ref={ctrlRef}
          style={{ top: ctrlTop }}
          className="md:sticky z-[15] bg-white py-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#eef2f7]"
        >
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:text-[11.5px]">
            {HOTSPOT_TABS.map((t) => {
              const count = units.filter((u) => matchesHotspot(u, t.key)).length;
              const active = hotspot === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onHotspotChange(t.key)}
                  className={`h-7 px-2.5 rounded-full border font-semibold cursor-pointer transition-colors ${
                    active ? 'bg-[#006cee] border-[#006cee] text-white' : 'bg-white border-[#d8e3ef] text-[#20446c] hover:bg-[#eef5ff]'
                  }`}
                >
                  {t.label} ({count})
                </button>
              );
            })}
          </div>
          <span className="text-[11px] text-[#476885]">
            {isBghViewer ? 'Bấm mã đơn vị để lọc Dashboard chi tiết theo đơn vị' : 'Bấm mã đơn vị để lọc Dashboard · bấm biểu tượng cuối dòng để mở dữ liệu gốc'}
          </span>
        </div>
      )}

      {/* Giao diện thẻ dọc trên điện thoại (< 768px) — không cuộn ngang */}
      <div className="md:hidden divide-y divide-[#eef2f7]">
        {rows.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#476885]">Không có đơn vị nào thuộc nhóm lọc này.</div>
        ) : (
          rows.map((u) => {
            const st = REVIEW_STATUS_ORDER.find((s) => s.key === u.reviewStatus);
            return (
              <div key={`m-${u.unitCode}`} className="py-2.5 px-1 space-y-1.5">
                <div className="flex items-start justify-between gap-2 text-xs">
                  <button type="button" onClick={() => onSelect(u.unitCode)} className="text-left leading-snug cursor-pointer min-w-0">
                    <span className="font-bold text-[#006cee]">[{u.unitCode}]</span>{' '}
                    <span className="font-semibold text-[#004776]">{u.unitNameVi}</span>
                  </button>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#20446c] shrink-0">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: st?.color || '#cbd5e1' }} />
                    <span>{u.reviewStatusLabel}</span>
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-[10.5px] tabular-nums bg-[#f8fbff] rounded-[8px] p-2">
                  <div><span className="text-[#476885] block">Tiến độ</span><strong className="text-[#004776]">{u.progressPercent}%</strong></div>
                  <div><span className="text-[#476885] block">VTVL (C1)</span><strong className="text-[#004776]">{formatNumber(u.vtvlCount)}</strong></div>
                  <div><span className="text-[#476885] block">Hiện có</span><strong className="text-[#004776]">{formatNumber(u.staffCurrent)}</strong></div>
                  <div><span className="text-[#476885] block">Nhu cầu</span><strong className="text-[#0072BC]">{formatNumber(u.staffNeeded)}</strong></div>
                  <div><span className="text-[#476885] block">Chênh lệch</span><strong className={u.gap < 0 ? 'text-[#b42318]' : u.gap > 0 ? 'text-[#13653f]' : 'text-[#476885]'}>{u.gap > 0 ? '+' : ''}{formatNumber(u.gap)}</strong></div>
                  <div><span className="text-[#476885] block">Giờ B1</span><strong className="text-[#004776]">{formatNumber(u.b1Hours)}</strong></div>
                  <div><span className="text-[#476885] block">Phiếu duyệt</span><strong className="text-[#004776]">{formatNumber(u.tickets.approved)}/{formatNumber(u.tickets.total)}</strong></div>
                  <div><span className="text-[#476885] block">Cảnh báo</span><strong className={u.errorCount > 0 ? 'text-[#b42318]' : 'text-[#13653f]'}>{formatNumber(u.errorCount)}</strong></div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Giao diện bảng 100% bề ngang trên Tablet & Desktop (>= 768px) — không cuộn ngang */}
      <div className="hidden md:block w-full">
        <table className="w-full table-fixed text-[10.5px] lg:text-[11.5px] border-collapse">
          <colgroup>
            <col className={isBghViewer ? 'w-[18%]' : 'w-[16%]'} />
            <col className={isBghViewer ? 'w-[10%]' : 'w-[9.5%]'} />
            <col className={isBghViewer ? 'w-[8%]' : 'w-[7.5%]'} />
            <col className={isBghViewer ? 'w-[6.5%]' : 'w-[6%]'} />
            <col className={isBghViewer ? 'w-[7%]' : 'w-[6.5%]'} />
            <col className={isBghViewer ? 'w-[7%]' : 'w-[6.5%]'} />
            <col className={isBghViewer ? 'w-[7%]' : 'w-[6.5%]'} />
            <col className={isBghViewer ? 'w-[7.5%]' : 'w-[7%]'} />
            <col className="w-[7.5%]" />
            <col className={isBghViewer ? 'w-[7.5%]' : 'w-[7%]'} />
            <col className="w-[7.5%]" />
            <col className="w-[6.5%]" />
            {!isBghViewer && <col className="w-[6%]" />}
          </colgroup>
          <thead style={{ top: theadTop }} className="md:sticky z-[14] bg-[#f8fbff]">
            <tr>
              {thBtn('unitCode', 'Đơn vị', 'left')}
              <th className="bg-[#f8fbff] text-left font-semibold py-2.5 px-1 lg:px-1.5 text-[#476885] align-middle whitespace-normal leading-tight shadow-[inset_0_-1px_0_#dbe4ef]">Thẩm định</th>
              {thBtn('progressPercent', 'Tiến độ')}
              {thBtn('vtvlCount', 'VTVL (C1)')}
              {thBtn('staffCurrent', 'Hiện có (D1)')}
              {thBtn('staffNeeded', 'Nhu cầu (C3)')}
              {thBtn('gap', 'Chênh lệch')}
              {thBtn('b1Hours', 'Giờ B1')}
              {thBtn('b1HoursPerStaff', 'Giờ B1/người')}
              {thBtn('b2NetHours', 'Tác động B2')}
              <th className="bg-[#f8fbff] text-right font-semibold py-2.5 px-1 lg:px-1.5 text-[#476885] align-middle whitespace-normal leading-tight shadow-[inset_0_-1px_0_#dbe4ef]">Phiếu duyệt</th>
              {thBtn('errorCount', 'Cảnh báo')}
              {!isBghViewer && <th className="bg-[#f8fbff] text-center font-semibold py-2.5 px-1 lg:px-1.5 text-[#476885] align-middle whitespace-normal leading-tight shadow-[inset_0_-1px_0_#dbe4ef]">Gốc</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef2f7] bg-white">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={isBghViewer ? 12 : 13} className="py-8 text-center text-[#476885]">Không có đơn vị nào thuộc nhóm lọc này.</td>
              </tr>
            ) : (
              rows.map((u) => {
                const st = REVIEW_STATUS_ORDER.find((s) => s.key === u.reviewStatus);
                return (
                  <tr key={u.unitCode} className="hover:bg-[#f5f9ff]">
                    <td className="py-2 px-1.5 break-words leading-snug">
                      <button type="button" onClick={() => onSelect(u.unitCode)} title={u.unitNameVi} className="text-left group cursor-pointer leading-snug">
                        <span className="font-bold text-[#006cee] group-hover:underline">[{u.unitCode}]</span>{' '}
                        <span className="text-[#004776] font-medium">{u.unitNameVi}</span>
                      </button>
                    </td>
                    <td className="py-2 px-1.5 break-words leading-snug">
                      <span className="inline-flex items-center gap-1.5 text-[#20446c]">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: st?.color || '#cbd5e1' }} />
                        <span>{u.reviewStatusLabel}</span>
                      </span>
                    </td>
                    <td className="py-2 px-1.5 text-right tabular-nums text-[#004776] leading-snug">
                      <strong>{u.progressPercent}%</strong> <span className="text-[#476885] text-[10.5px]">({u.populatedSheets}/12)</span>
                    </td>
                    <td className="py-2 px-1.5 text-right tabular-nums text-[#004776]">{formatNumber(u.vtvlCount)}</td>
                    <td className="py-2 px-1.5 text-right tabular-nums text-[#004776]">{formatNumber(u.staffCurrent)}</td>
                    <td className="py-2 px-1.5 text-right tabular-nums text-[#004776]">{formatNumber(u.staffNeeded)}</td>
                    <td className={`py-2 px-1.5 text-right tabular-nums font-bold ${u.gap < 0 ? 'text-[#b42318]' : u.gap > 0 ? 'text-[#13653f]' : 'text-[#476885]'}`}>
                      {u.gap > 0 ? '+' : ''}{formatNumber(u.gap)}
                    </td>
                    <td className="py-2 px-1.5 text-right tabular-nums text-[#004776]">{formatNumber(u.b1Hours)}</td>
                    <td className={`py-2 px-1.5 text-right tabular-nums font-semibold ${u.b1HoursPerStaff > 1904 ? 'text-[#b42318]' : u.b1HoursPerStaff > 0 && u.b1HoursPerStaff < 1200 ? 'text-[#8f4f00]' : 'text-[#004776]'}`}>
                      {u.staffCurrent > 0 ? formatNumber(u.b1HoursPerStaff) : '—'}
                    </td>
                    <td className={`py-2 px-1.5 text-right tabular-nums font-semibold ${u.b2NetHours < 0 ? 'text-[#13653f]' : u.b2NetHours > 0 ? 'text-[#8f4f00]' : 'text-[#476885]'}`}>
                      {u.b2NetHours > 0 ? '+' : ''}{formatNumber(u.b2NetHours)}
                    </td>
                    <td className="py-2 px-1.5 text-right tabular-nums text-[#004776]">
                      {formatNumber(u.tickets.approved)}/{formatNumber(u.tickets.total)}
                    </td>
                    <td className={`py-2 px-1.5 text-right tabular-nums font-bold ${u.errorCount > 0 ? 'text-[#b42318]' : 'text-[#13653f]'}`}>
                      {formatNumber(u.errorCount)}
                    </td>
                    {!isBghViewer && (
                      <td className="py-2 px-1 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          <Link
                            href={`/bang-tinh?unit=${encodeURIComponent(u.unitCode)}`}
                            title={`Mở bảng tính gốc đơn vị ${u.unitCode}`}
                            className="p-1 rounded-md text-[#0072BC] hover:bg-[#e8f2ff]"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                          </Link>
                          <Link
                            href={`/admin/tham-dinh?unit=${encodeURIComponent(u.unitCode)}`}
                            title={`Mở hồ sơ thẩm định đơn vị ${u.unitCode}`}
                            className="p-1 rounded-md text-[#004776] hover:bg-[#e8f2ff]"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
