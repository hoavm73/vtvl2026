'use client';

import React, { useMemo, useState } from 'react';
import { ChartEmpty, formatNumber } from './charts/ChartCard';
import {
  buildYearlyMatrixRows,
  groupYearlyRowsByUnit,
  r2,
  YearlyMatrixRow,
  YearlySortField,
  YearlyUnitGroup
} from './yearly-personnel-matrix';

export { buildYearlyMatrixRows, groupYearlyRowsByUnit };
export type { YearlyMatrixRow, YearlySortField, YearlyUnitGroup };

/**
 * Bảng phẳng Divider-First 9 cột:
 * - Hàng Tổng cộng toàn phạm vi ở trên cùng (#dfeeff).
 * - Mỗi đơn vị có 1 hàng Tổng đơn vị đứng ngay dòng tên đơn vị (#f2f7fe), ở dưới mới liệt kê các VTVL thuộc đơn vị.
 */
export function AnalyticsYearlyPersonnelTable({
  rows,
  onSelectUnit
}: {
  rows: YearlyMatrixRow[];
  onSelectUnit?: (unitCode: string) => void;
}) {
  const [sortKey, setSortKey] = useState<YearlySortField>('unitCode');
  const [asc, setAsc] = useState(true);

  const toggleSort = (k: YearlySortField) => {
    if (sortKey === k) setAsc((p) => !p);
    else {
      setSortKey(k);
      setAsc(k === 'unitCode' || k === 'maVtvl');
    }
  };

  const unitGroups = useMemo(
    () => groupYearlyRowsByUnit(rows, sortKey, asc),
    [rows, sortKey, asc]
  );

  const totals = useMemo(() => {
    const unitSet = new Set<string>();
    let vtvlRowCount = 0;
    const acc = { d1_2026: 0, pp2_2026: 0, c3_2026: 0, d2_2027: 0, d2_2028: 0, d2_2029: 0, d2_2030: 0, d2_2031: 0 };
    for (const r of rows) {
      unitSet.add(r.unitCode);
      if (!r.isEmptyUnit) vtvlRowCount += 1;
      acc.d1_2026 += r.d1_2026;
      acc.pp2_2026 += r.pp2_2026;
      acc.c3_2026 += r.c3_2026;
      acc.d2_2027 += r.d2_2027 ?? 0;
      acc.d2_2028 += r.d2_2028 ?? 0;
      acc.d2_2029 += r.d2_2029 ?? 0;
      acc.d2_2030 += r.d2_2030 ?? 0;
      acc.d2_2031 += r.d2_2031 ?? 0;
    }
    return {
      unitCount: unitSet.size, vtvlRowCount,
      d1_2026: r2(acc.d1_2026), pp2_2026: r2(acc.pp2_2026), c3_2026: r2(acc.c3_2026),
      d2_2027: r2(acc.d2_2027), d2_2028: r2(acc.d2_2028), d2_2029: r2(acc.d2_2029),
      d2_2030: r2(acc.d2_2030), d2_2031: r2(acc.d2_2031)
    };
  }, [rows]);

  if (rows.length === 0) {
    return <ChartEmpty text="Không có dòng nào khớp với Mã VTVL đang lọc trong phạm vi này" />;
  }

  const thCell = (k: YearlySortField, label: string, align: 'left' | 'right' = 'right') => {
    const active = sortKey === k && !(k === 'unitCode' && asc);
    return (
      <th
        onClick={() => toggleSort(k)}
        title="Bấm để sắp xếp"
        className={`${align === 'left' ? 'text-left' : 'text-right'} bg-[#f8fbff] py-2.5 px-1.5 lg:px-2 text-[10.5px] lg:text-[11.5px] font-semibold align-middle whitespace-normal leading-snug select-none cursor-pointer transition-colors shadow-[inset_0_-1px_0_#dbe4ef] ${
          active ? 'text-[#006cee]' : 'text-[#476885] hover:text-[#004776]'
        }`}
      >
        {label}
        {active && <span className="ml-1 text-[10px]">{asc ? '↑' : '↓'}</span>}
      </th>
    );
  };

  const renderD2Cell = (val: number | null, baseD1: number, bold = false) => {
    if (val === null) return <span className="text-[#cbd5e1]">—</span>;
    const tone = val > baseD1
      ? `text-[#0072BC] ${bold ? 'font-bold' : 'font-semibold'}`
      : val < baseD1
        ? `text-[#8f4f00] ${bold ? 'font-bold' : 'font-semibold'}`
        : `text-[#004776] ${bold ? 'font-bold' : ''}`;
    return <span className={tone}>{formatNumber(val)}</span>;
  };

  return (
    <div className="w-full">
      {/* Giao diện thẻ dọc trên điện thoại (< 768px) — không cuộn ngang */}
      <div className="md:hidden divide-y divide-[#dbe4ef]">
        <div className="p-3 bg-[#dfeeff] border-y border-[#9fc4ee] border-l-[3px] border-l-[#0072BC] space-y-2">
          <div className="flex items-center justify-between text-xs font-extrabold text-[#004776]">
            <span>Tổng cộng ({totals.unitCount} đơn vị)</span>
            <span className="text-[11px] font-bold text-[#20446c]">{formatNumber(totals.vtvlRowCount)} vị trí</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-[10.5px] tabular-nums">
            <div><span className="text-[#476885] block">Hiện có 2026 (D1)</span><strong className="text-xs text-[#004776]">{formatNumber(totals.d1_2026)}</strong></div>
            <div><span className="text-[#476885] block">Người quy đổi PP2</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.pp2_2026)}</strong></div>
            <div><span className="text-[#476885] block">Nhu cầu 2026 (C3)</span><strong className="text-xs text-[#004776]">{formatNumber(totals.c3_2026)}</strong></div>
            <div><span className="text-[#476885] block">Nhu cầu 2027</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.d2_2027)}</strong></div>
            <div><span className="text-[#476885] block">Nhu cầu 2028</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.d2_2028)}</strong></div>
            <div><span className="text-[#476885] block">Nhu cầu 2029</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.d2_2029)}</strong></div>
            <div><span className="text-[#476885] block">Nhu cầu 2030</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.d2_2030)}</strong></div>
            <div><span className="text-[#476885] block">Nhu cầu 2031</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.d2_2031)}</strong></div>
          </div>
        </div>

        {unitGroups.map((g) => (
          <div key={`mg-${g.unitCode}`} className="divide-y divide-[#eef2f7]">
            <div className="p-2.5 bg-[#f2f7fe] border-l-[2.5px] border-l-[#006cee] space-y-1.5">
              <div className="flex items-start justify-between gap-2 text-xs">
                <button type="button" onClick={onSelectUnit ? () => onSelectUnit(g.unitCode) : undefined} className="text-left leading-snug min-w-0">
                  <strong className="text-[#004776]">{g.unitCode}</strong><span className="font-semibold text-[#20446c] ml-1.5">{g.unitNameVi}</span>
                </button>
                <span className="text-[11px] font-bold text-[#0072BC] shrink-0">{g.isEmptyUnit ? 'Chưa kê khai' : `Tổng ĐV (${g.vtvlCount} vị trí)`}</span>
              </div>
              {!g.isEmptyUnit && (
                <div className="grid grid-cols-4 gap-1.5 text-[10.5px] tabular-nums pt-0.5">
                  <div><span className="text-[#476885] block">Hiện có 2026</span><strong className="text-[#004776]">{formatNumber(g.d1_2026)}</strong></div>
                  <div><span className="text-[#476885] block">Quy đổi PP2</span><strong className="text-[#20446c]">{formatNumber(g.pp2_2026)}</strong></div>
                  <div><span className="text-[#476885] block">Nhu cầu 2026</span><strong className={g.c3_2026 > g.d1_2026 ? 'text-[#b42318]' : 'text-[#004776]'}>{formatNumber(g.c3_2026)}</strong></div>
                  <div><span className="text-[#476885] block">Nhu cầu 2027</span>{renderD2Cell(g.d2_2027, g.d1_2026, true)}</div>
                  <div><span className="text-[#476885] block">Nhu cầu 2028</span>{renderD2Cell(g.d2_2028, g.d1_2026, true)}</div>
                  <div><span className="text-[#476885] block">Nhu cầu 2029</span>{renderD2Cell(g.d2_2029, g.d1_2026, true)}</div>
                  <div><span className="text-[#476885] block">Nhu cầu 2030</span>{renderD2Cell(g.d2_2030, g.d1_2026, true)}</div>
                  <div><span className="text-[#476885] block">Nhu cầu 2031</span>{renderD2Cell(g.d2_2031, g.d1_2026, true)}</div>
                </div>
              )}
            </div>

            {g.rows.map((r) => (
              <div key={`mr-${r.key}`} className="py-2 px-3 space-y-1 bg-white">
                <div className="text-xs font-semibold text-[#004776] leading-snug">
                  {r.maVtvl}{r.tenVtvl && r.tenVtvl !== r.maVtvl ? <span className="font-normal text-[#476885]"> · {r.tenVtvl}</span> : ''}
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-[10.5px] tabular-nums">
                  <div><span className="text-[#476885] block">Hiện có 2026</span><strong className="text-[#004776]">{formatNumber(r.d1_2026)}</strong></div>
                  <div><span className="text-[#476885] block">Quy đổi PP2</span><strong className="text-[#20446c]">{formatNumber(r.pp2_2026)}</strong></div>
                  <div><span className="text-[#476885] block">Nhu cầu 2026</span><strong className={r.c3_2026 > r.d1_2026 ? 'text-[#b42318]' : 'text-[#004776]'}>{formatNumber(r.c3_2026)}</strong></div>
                  <div><span className="text-[#476885] block">Nhu cầu 2027</span>{renderD2Cell(r.d2_2027, r.d1_2026)}</div>
                  <div><span className="text-[#476885] block">Nhu cầu 2028</span>{renderD2Cell(r.d2_2028, r.d1_2026)}</div>
                  <div><span className="text-[#476885] block">Nhu cầu 2029</span>{renderD2Cell(r.d2_2029, r.d1_2026)}</div>
                  <div><span className="text-[#476885] block">Nhu cầu 2030</span>{renderD2Cell(r.d2_2030, r.d1_2026)}</div>
                  <div><span className="text-[#476885] block">Nhu cầu 2031</span>{renderD2Cell(r.d2_2031, r.d1_2026)}</div>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Giao diện bảng 10 cột cố định 100% bề ngang trên Tablet & Desktop (>= 768px) — không cuộn ngang */}
      <table className="hidden md:table w-full table-fixed text-[11px] lg:text-[12px] border-collapse">
        <colgroup>
          <col className="w-[16%]" /><col className="w-[20%]" />
          <col className="w-[8%]" /><col className="w-[8%]" /><col className="w-[8%]" />
          <col className="w-[8%]" /><col className="w-[8%]" /><col className="w-[8%]" /><col className="w-[8%]" /><col className="w-[8%]" />
        </colgroup>
        <thead style={{ top: 'var(--bgh-roadmap-thead-top, 200px)' }} className="md:sticky z-[14]">
          <tr>
            {thCell('unitCode', 'Đơn vị', 'left')}
            {thCell('maVtvl', 'Mã VTVL', 'left')}
            {thCell('d1_2026', 'Hiện có 2026 (D1)')}
            {thCell('pp2_2026', 'Người quy đổi PP2')}
            {thCell('c3_2026', 'Nhu cầu 2026 (C3)')}
            {thCell('d2_2027', 'Nhu cầu 2027 (D2)')}
            {thCell('d2_2028', 'Nhu cầu 2028 (D2)')}
            {thCell('d2_2029', 'Nhu cầu 2029 (D2)')}
            {thCell('d2_2030', 'Nhu cầu 2030 (D2)')}
            {thCell('d2_2031', 'Nhu cầu 2031 (D2)')}
          </tr>
          <tr className="text-[11.5px] lg:text-[12.5px] font-extrabold text-[#004776]">
            <td className="bg-[#dfeeff] py-2.5 px-1.5 lg:px-2 border-l-[3px] border-l-[#0072BC] break-words leading-snug shadow-[inset_0_-1px_0_#9fc4ee]">Tổng cộng ({totals.unitCount} đơn vị)</td>
            <td className="bg-[#dfeeff] py-2.5 px-1.5 lg:px-2 text-[11px] lg:text-[12px] font-bold text-[#20446c] break-words leading-snug shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.vtvlRowCount)} vị trí</td>
            <td className="bg-[#dfeeff] py-2.5 px-1 lg:px-2 text-right tabular-nums shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.d1_2026)}</td>
            <td className="bg-[#dfeeff] py-2.5 px-1 lg:px-2 text-right tabular-nums text-[#0060b6] shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.pp2_2026)}</td>
            <td className="bg-[#dfeeff] py-2.5 px-1 lg:px-2 text-right tabular-nums shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.c3_2026)}</td>
            <td className="bg-[#dfeeff] py-2.5 px-1 lg:px-2 text-right tabular-nums text-[#0060b6] shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.d2_2027)}</td>
            <td className="bg-[#dfeeff] py-2.5 px-1 lg:px-2 text-right tabular-nums text-[#0060b6] shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.d2_2028)}</td>
            <td className="bg-[#dfeeff] py-2.5 px-1 lg:px-2 text-right tabular-nums text-[#0060b6] shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.d2_2029)}</td>
            <td className="bg-[#dfeeff] py-2.5 px-1 lg:px-2 text-right tabular-nums text-[#0060b6] shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.d2_2030)}</td>
            <td className="bg-[#dfeeff] py-2.5 px-1 lg:px-2 text-right tabular-nums text-[#0060b6] shadow-[inset_0_-1px_0_#9fc4ee]">{formatNumber(totals.d2_2031)}</td>
          </tr>
        </thead>
        <tbody>
          {unitGroups.map((g, gIdx) => (
            <React.Fragment key={g.unitCode}>
              <tr className={`${gIdx > 0 ? 'border-t border-[#cbd5e1]' : ''} border-b border-[#e2ecf7] bg-[#f2f7fe] hover:bg-[#e8f2fd]`}>
                <td className="py-2 px-1.5 lg:px-2 border-l-[2.5px] border-l-[#006cee] break-words leading-snug">
                  <span onClick={onSelectUnit ? () => onSelectUnit(g.unitCode) : undefined} title={onSelectUnit ? `Bấm để xem riêng đơn vị ${g.unitNameVi}` : g.unitNameVi} className={onSelectUnit ? 'cursor-pointer hover:text-[#006cee] hover:underline' : ''}>
                    <strong className="text-[#004776]">{g.unitCode}</strong><span className="font-semibold text-[#20446c] ml-1.5">{g.unitNameVi}</span>
                  </span>
                </td>
                <td className="py-2 px-1.5 lg:px-2 break-words leading-snug">
                  {g.isEmptyUnit ? <span className="text-[11.5px] text-[#94a3b8]">Chưa kê khai</span> : <span className="text-[11.5px] font-bold text-[#0072BC]">Tổng đơn vị ({formatNumber(g.vtvlCount)} vị trí)</span>}
                </td>
                <td className="py-2 px-1 lg:px-2 text-right tabular-nums font-bold text-[#004776]">{g.isEmptyUnit ? <span className="text-[#cbd5e1] font-normal">—</span> : formatNumber(g.d1_2026)}</td>
                <td className="py-2 px-1 lg:px-2 text-right tabular-nums font-bold text-[#20446c]">{g.isEmptyUnit ? <span className="text-[#cbd5e1] font-normal">—</span> : formatNumber(g.pp2_2026)}</td>
                <td className={`py-2 px-1 lg:px-2 text-right tabular-nums font-bold ${!g.isEmptyUnit && g.c3_2026 > g.d1_2026 ? 'text-[#b42318]' : !g.isEmptyUnit && g.c3_2026 < g.d1_2026 ? 'text-[#13653f]' : 'text-[#004776]'}`}>
                  {g.isEmptyUnit ? <span className="text-[#cbd5e1] font-normal">—</span> : formatNumber(g.c3_2026)}
                </td>
                <td className="py-2 px-1 lg:px-2 text-right tabular-nums">{g.isEmptyUnit ? <span className="text-[#cbd5e1]">—</span> : renderD2Cell(g.d2_2027, g.d1_2026, true)}</td>
                <td className="py-2 px-1 lg:px-2 text-right tabular-nums">{g.isEmptyUnit ? <span className="text-[#cbd5e1]">—</span> : renderD2Cell(g.d2_2028, g.d1_2026, true)}</td>
                <td className="py-2 px-1 lg:px-2 text-right tabular-nums">{g.isEmptyUnit ? <span className="text-[#cbd5e1]">—</span> : renderD2Cell(g.d2_2029, g.d1_2026, true)}</td>
                <td className="py-2 px-1 lg:px-2 text-right tabular-nums">{g.isEmptyUnit ? <span className="text-[#cbd5e1]">—</span> : renderD2Cell(g.d2_2030, g.d1_2026, true)}</td>
                <td className="py-2 px-1 lg:px-2 text-right tabular-nums">{g.isEmptyUnit ? <span className="text-[#cbd5e1]">—</span> : renderD2Cell(g.d2_2031, g.d1_2026, true)}</td>
              </tr>

              {g.rows.map((r, rIdx) => (
                <tr key={r.key} className={`${rIdx > 0 ? 'border-t border-[#f3f6fa]' : ''} hover:bg-[#f8fbff]`}>
                  <td className="py-2 px-1.5 lg:px-2" />
                  <td className="py-2 px-1.5 lg:px-2 break-words leading-snug">
                    <div className="leading-snug">
                      <span className="font-semibold text-[#004776]">{r.maVtvl}</span>
                      {r.tenVtvl && r.tenVtvl !== r.maVtvl && <span className="text-[11.5px] text-[#476885]" title={r.tenVtvl}> · {r.tenVtvl}</span>}
                    </div>
                  </td>
                  <td className="py-2 px-1 lg:px-2 text-right tabular-nums text-[#004776]">{formatNumber(r.d1_2026)}</td>
                  <td className="py-2 px-1 lg:px-2 text-right tabular-nums text-[#20446c]">{formatNumber(r.pp2_2026)}</td>
                  <td className={`py-2 px-1 lg:px-2 text-right tabular-nums ${r.c3_2026 > r.d1_2026 ? 'text-[#b42318] font-semibold' : r.c3_2026 < r.d1_2026 ? 'text-[#13653f] font-semibold' : 'text-[#004776]'}`}>
                    {formatNumber(r.c3_2026)}
                  </td>
                  <td className="py-2 px-1 lg:px-2 text-right tabular-nums">{renderD2Cell(r.d2_2027, r.d1_2026)}</td>
                  <td className="py-2 px-1 lg:px-2 text-right tabular-nums">{renderD2Cell(r.d2_2028, r.d1_2026)}</td>
                  <td className="py-2 px-1 lg:px-2 text-right tabular-nums">{renderD2Cell(r.d2_2029, r.d1_2026)}</td>
                  <td className="py-2 px-1 lg:px-2 text-right tabular-nums">{renderD2Cell(r.d2_2030, r.d1_2026)}</td>
                  <td className="py-2 px-1 lg:px-2 text-right tabular-nums">{renderD2Cell(r.d2_2031, r.d1_2026)}</td>
                </tr>
              ))}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
