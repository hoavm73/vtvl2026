'use client';

import React, { useMemo, useState } from 'react';
import type { AnalyticsUnitRow } from '@/types/bgh-analytics';
import { ChartEmpty, formatNumber } from './charts/ChartCard';

export interface YearlyMatrixRow {
  key: string;
  unitCode: string;
  unitNameVi: string;
  maVtvl: string;
  tenVtvl: string;
  pl1Code: string;
  isEmptyUnit?: boolean;
  d1_2026: number;
  c3_2026: number;
  d2_2027: number | null;
  d2_2028: number | null;
  d2_2029: number | null;
  d2_2030: number | null;
  d2_2031: number | null;
}

type SortField = 'unitCode' | 'maVtvl' | 'd1_2026' | 'c3_2026' | 'd2_2027' | 'd2_2028' | 'd2_2029' | 'd2_2030' | 'd2_2031';

const r2 = (n: number) => Math.round(n * 100) / 100;

export function buildYearlyMatrixRows(units: AnalyticsUnitRow[]): YearlyMatrixRow[] {
  const out: YearlyMatrixRow[] = [];
  for (const u of units) {
    const byVtvl = new Map<string, YearlyMatrixRow>();
    const ensureRow = (code: string, pl1: string, name: string): YearlyMatrixRow => {
      const k = code.trim().toUpperCase();
      let row = byVtvl.get(k);
      if (!row) {
        row = {
          key: `${u.unitCode}__${k}`, unitCode: u.unitCode, unitNameVi: u.unitNameVi, maVtvl: code, tenVtvl: name, pl1Code: pl1 || code,
          d1_2026: 0, c3_2026: 0, d2_2027: null, d2_2028: null, d2_2029: null, d2_2030: null, d2_2031: null
        };
        byVtvl.set(k, row);
      }
      if (!row.tenVtvl && name) row.tenVtvl = name;
      return row;
    };

    for (const v of u.vtvlRows || []) {
      if (!v.code || (!v.inC1 && v.current === 0 && v.needed === 0)) continue;
      const row = ensureRow(v.code, v.pl1Code || v.code, v.name);
      row.d1_2026 = r2(v.current);
      row.c3_2026 = r2(v.needed);
    }

    for (const d of u.d2Rows || []) {
      if (!d.maVtvl) continue;
      const row = ensureRow(d.maVtvl, d.pl1Code || d.maVtvl, d.tenVtvl);
      if (d.year === '2027') row.d2_2027 = r2((row.d2_2027 ?? 0) + d.need);
      else if (d.year === '2028') row.d2_2028 = r2((row.d2_2028 ?? 0) + d.need);
      else if (d.year === '2029') row.d2_2029 = r2((row.d2_2029 ?? 0) + d.need);
      else if (d.year === '2030') row.d2_2030 = r2((row.d2_2030 ?? 0) + d.need);
      else if (d.year === '2031') row.d2_2031 = r2((row.d2_2031 ?? 0) + d.need);
    }

    if (byVtvl.size === 0) {
      out.push({
        key: `${u.unitCode}__EMPTY`, unitCode: u.unitCode, unitNameVi: u.unitNameVi, maVtvl: '', tenVtvl: '', pl1Code: '', isEmptyUnit: true,
        d1_2026: 0, c3_2026: 0, d2_2027: null, d2_2028: null, d2_2029: null, d2_2030: null, d2_2031: null
      });
    } else {
      out.push(...byVtvl.values());
    }
  }
  return out;
}

/** Bảng phẳng Divider-First 9 cột: gom nhóm theo đơn vị thoáng mắt, không viền hộp lồng nhau, không nút thừa. */
export function AnalyticsYearlyPersonnelTable({
  rows,
  onSelectUnit
}: {
  rows: YearlyMatrixRow[];
  onSelectUnit?: (unitCode: string) => void;
}) {
  const [sortKey, setSortKey] = useState<SortField>('unitCode');
  const [asc, setAsc] = useState(true);

  const toggleSort = (k: SortField) => {
    if (sortKey === k) setAsc((p) => !p);
    else {
      setSortKey(k);
      setAsc(k === 'unitCode' || k === 'maVtvl');
    }
  };

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      if (sortKey === 'unitCode') {
        const c1 = a.unitCode.localeCompare(b.unitCode, 'vi', { numeric: true });
        const cmp = c1 !== 0 ? c1 : a.maVtvl.localeCompare(b.maVtvl, 'vi', { numeric: true });
        return asc ? cmp : -cmp;
      }
      if (sortKey === 'maVtvl') {
        if (Boolean(a.isEmptyUnit) !== Boolean(b.isEmptyUnit)) return a.isEmptyUnit ? 1 : -1;
        const cmp = a.maVtvl.localeCompare(b.maVtvl, 'vi', { numeric: true });
        return asc ? cmp : -cmp;
      }
      const av = a[sortKey] ?? -1;
      const bv = b[sortKey] ?? -1;
      return asc ? av - bv : bv - av;
    });
  }, [rows, sortKey, asc]);

  const totals = useMemo(() => {
    const unitSet = new Set<string>();
    let vtvlRowCount = 0;
    const acc = { d1_2026: 0, c3_2026: 0, d2_2027: 0, d2_2028: 0, d2_2029: 0, d2_2030: 0, d2_2031: 0 };
    for (const r of rows) {
      unitSet.add(r.unitCode);
      if (!r.isEmptyUnit) vtvlRowCount += 1;
      acc.d1_2026 += r.d1_2026;
      acc.c3_2026 += r.c3_2026;
      acc.d2_2027 += r.d2_2027 ?? 0;
      acc.d2_2028 += r.d2_2028 ?? 0;
      acc.d2_2029 += r.d2_2029 ?? 0;
      acc.d2_2030 += r.d2_2030 ?? 0;
      acc.d2_2031 += r.d2_2031 ?? 0;
    }
    return {
      unitCount: unitSet.size, vtvlRowCount,
      d1_2026: r2(acc.d1_2026), c3_2026: r2(acc.c3_2026), d2_2027: r2(acc.d2_2027),
      d2_2028: r2(acc.d2_2028), d2_2029: r2(acc.d2_2029), d2_2030: r2(acc.d2_2030), d2_2031: r2(acc.d2_2031)
    };
  }, [rows]);

  if (rows.length === 0) {
    return <ChartEmpty text="Không có dòng nào khớp với Mã VTVL đang lọc trong phạm vi này" />;
  }

  const thCell = (k: SortField, label: string, align: 'left' | 'right' = 'right') => {
    const active = sortKey === k && !(k === 'unitCode' && asc);
    return (
      <th
        onClick={() => toggleSort(k)}
        title="Bấm để sắp xếp"
        className={`${align === 'left' ? 'text-left' : 'text-right'} py-2.5 px-1.5 lg:px-2 text-[10.5px] lg:text-[11.5px] font-semibold align-middle whitespace-normal leading-snug select-none cursor-pointer transition-colors ${
          active ? 'text-[#006cee]' : 'text-[#476885] hover:text-[#004776]'
        }`}
      >
        {label}
        {active && <span className="ml-1 text-[10px]">{asc ? '↑' : '↓'}</span>}
      </th>
    );
  };

  const renderD2Cell = (val: number | null, baseD1: number) => {
    if (val === null) return <span className="text-[#cbd5e1]">—</span>;
    const tone = val > baseD1 ? 'text-[#0072BC] font-semibold' : val < baseD1 ? 'text-[#8f4f00] font-semibold' : 'text-[#004776]';
    return <span className={tone}>{formatNumber(val)}</span>;
  };

  const groupedByUnit = sortKey === 'unitCode';

  return (
    <div className="w-full">
      {/* Giao diện thẻ dọc trên điện thoại (< 768px) — không cuộn ngang */}
      <div className="md:hidden divide-y divide-[#eef2f7]">
        <div className="p-3 bg-[#dfeeff] border-y border-[#9fc4ee] border-l-[3px] border-l-[#0072BC] space-y-2">
          <div className="flex items-center justify-between text-xs font-extrabold text-[#004776]">
            <span>Tổng cộng ({totals.unitCount} đơn vị)</span>
            <span className="text-[11px] font-bold text-[#20446c]">{formatNumber(totals.vtvlRowCount)} vị trí</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-[10.5px] tabular-nums">
            <div><span className="text-[#476885] block">Hiện có 2026 (D1)</span><strong className="text-xs text-[#004776]">{formatNumber(totals.d1_2026)}</strong></div>
            <div><span className="text-[#476885] block">Nhu cầu 2026 (C3)</span><strong className="text-xs text-[#004776]">{formatNumber(totals.c3_2026)}</strong></div>
            <div><span className="text-[#476885] block">Nhu cầu 2027</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.d2_2027)}</strong></div>
            <div><span className="text-[#476885] block">Nhu cầu 2028</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.d2_2028)}</strong></div>
            <div><span className="text-[#476885] block">Nhu cầu 2029</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.d2_2029)}</strong></div>
            <div><span className="text-[#476885] block">Nhu cầu 2030</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.d2_2030)}</strong></div>
            <div className="col-span-2"><span className="text-[#476885] block">Nhu cầu 2031</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.d2_2031)}</strong></div>
          </div>
        </div>
        {sortedRows.map((r) => (
          <div key={`m-${r.key}`} className="py-2.5 px-2 space-y-1.5">
            <div className="flex items-start justify-between gap-2 text-xs">
              <div className="min-w-0 leading-snug">
                <button type="button" onClick={onSelectUnit ? () => onSelectUnit(r.unitCode) : undefined} className="font-bold text-[#0072BC] hover:underline">{r.unitCode}</button>
                <span className="text-[#476885] ml-1 text-[11px]">{r.unitNameVi}</span>
                {!r.isEmptyUnit && <div className="font-semibold text-[#004776] mt-0.5">{r.maVtvl}{r.tenVtvl && r.tenVtvl !== r.maVtvl ? ` · ${r.tenVtvl}` : ''}</div>}
              </div>
              {r.isEmptyUnit && <span className="text-[11px] text-[#94a3b8] shrink-0">Chưa kê khai</span>}
            </div>
            {!r.isEmptyUnit && (
              <div className="grid grid-cols-4 gap-1.5 text-[10.5px] tabular-nums bg-[#f8fbff] rounded-[8px] p-2">
                <div><span className="text-[#476885] block">Hiện có 2026</span><strong className="text-[#004776]">{formatNumber(r.d1_2026)}</strong></div>
                <div><span className="text-[#476885] block">Nhu cầu 2026</span><strong className={r.c3_2026 > r.d1_2026 ? 'text-[#b42318]' : 'text-[#004776]'}>{formatNumber(r.c3_2026)}</strong></div>
                <div><span className="text-[#476885] block">Nhu cầu 2027</span>{renderD2Cell(r.d2_2027, r.d1_2026)}</div>
                <div><span className="text-[#476885] block">Nhu cầu 2028</span>{renderD2Cell(r.d2_2028, r.d1_2026)}</div>
                <div><span className="text-[#476885] block">Nhu cầu 2029</span>{renderD2Cell(r.d2_2029, r.d1_2026)}</div>
                <div><span className="text-[#476885] block">Nhu cầu 2030</span>{renderD2Cell(r.d2_2030, r.d1_2026)}</div>
                <div className="col-span-2"><span className="text-[#476885] block">Nhu cầu 2031</span>{renderD2Cell(r.d2_2031, r.d1_2026)}</div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Giao diện bảng 100% bề ngang trên Tablet & Desktop (>= 768px) — không cuộn ngang */}
      <table className="hidden md:table w-full table-fixed text-[11px] lg:text-[12px] border-collapse">
        <colgroup>
          <col className="w-[18%]" />
          <col className="w-[22.5%]" />
          <col className="w-[8.5%]" />
          <col className="w-[8.5%]" />
          <col className="w-[8.5%]" />
          <col className="w-[8.5%]" />
          <col className="w-[8.5%]" />
          <col className="w-[8.5%]" />
          <col className="w-[8.5%]" />
        </colgroup>
        <thead>
          <tr className="border-b border-[#dbe4ef]">
            {thCell('unitCode', 'Đơn vị', 'left')}
            {thCell('maVtvl', 'Mã VTVL', 'left')}
            {thCell('d1_2026', 'Hiện có 2026 (D1)')}
            {thCell('c3_2026', 'Nhu cầu 2026 (C3)')}
            {thCell('d2_2027', 'Nhu cầu 2027 (D2)')}
            {thCell('d2_2028', 'Nhu cầu 2028 (D2)')}
            {thCell('d2_2029', 'Nhu cầu 2029 (D2)')}
            {thCell('d2_2030', 'Nhu cầu 2030 (D2)')}
            {thCell('d2_2031', 'Nhu cầu 2031 (D2)')}
          </tr>
          <tr className="bg-[#dfeeff] border-y border-[#9fc4ee] text-[11.5px] lg:text-[12.5px] font-extrabold text-[#004776]">
            <td className="py-2.5 px-1.5 lg:px-2 border-l-[3px] border-l-[#0072BC] break-words leading-snug">Tổng cộng ({totals.unitCount} đơn vị)</td>
            <td className="py-2.5 px-1.5 lg:px-2 text-[11px] lg:text-[12px] font-bold text-[#20446c] break-words leading-snug">{formatNumber(totals.vtvlRowCount)} vị trí</td>
            <td className="py-2.5 px-1 lg:px-2 text-right tabular-nums">{formatNumber(totals.d1_2026)}</td>
            <td className="py-2.5 px-1 lg:px-2 text-right tabular-nums">{formatNumber(totals.c3_2026)}</td>
            <td className="py-2.5 px-1 lg:px-2 text-right tabular-nums text-[#0060b6]">{formatNumber(totals.d2_2027)}</td>
            <td className="py-2.5 px-1 lg:px-2 text-right tabular-nums text-[#0060b6]">{formatNumber(totals.d2_2028)}</td>
            <td className="py-2.5 px-1 lg:px-2 text-right tabular-nums text-[#0060b6]">{formatNumber(totals.d2_2029)}</td>
            <td className="py-2.5 px-1 lg:px-2 text-right tabular-nums text-[#0060b6]">{formatNumber(totals.d2_2030)}</td>
            <td className="py-2.5 px-1 lg:px-2 text-right tabular-nums text-[#0060b6]">{formatNumber(totals.d2_2031)}</td>
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((r, idx) => {
            const prevUnit = idx > 0 ? sortedRows[idx - 1].unitCode : null;
            const isFirstOfUnit = !groupedByUnit || prevUnit !== r.unitCode;
            const rowDivider = idx === 0 ? '' : isFirstOfUnit ? 'border-t border-[#e2e8f0]' : 'border-t border-[#f3f6fa]';

            return (
              <tr key={r.key} className={`${rowDivider} hover:bg-[#f8fbff]`}>
                <td className="py-2 px-2 align-top break-words leading-snug">
                  {isFirstOfUnit && (
                    <span
                      onClick={onSelectUnit ? () => onSelectUnit(r.unitCode) : undefined}
                      title={onSelectUnit ? `Bấm để xem riêng đơn vị ${r.unitNameVi}` : r.unitNameVi}
                      className={onSelectUnit ? 'cursor-pointer hover:text-[#006cee] hover:underline' : ''}
                    >
                      <strong className="text-[#004776]">{r.unitCode}</strong>
                      <span className="text-[#476885] ml-1.5">{r.unitNameVi}</span>
                    </span>
                  )}
                </td>
                <td className="py-2 px-2 break-words leading-snug">
                  {r.isEmptyUnit ? (
                    <span className="text-[11.5px] text-[#94a3b8]">Chưa kê khai</span>
                  ) : (
                    <div className="leading-snug">
                      <span className="font-semibold text-[#004776]">{r.maVtvl}</span>
                      {r.tenVtvl && r.tenVtvl !== r.maVtvl && (
                        <span className="text-[11.5px] text-[#476885]" title={r.tenVtvl}> · {r.tenVtvl}</span>
                      )}
                    </div>
                  )}
                </td>
                <td className="py-2 px-2 text-right tabular-nums text-[#004776]">
                  {r.isEmptyUnit ? <span className="text-[#cbd5e1]">—</span> : formatNumber(r.d1_2026)}
                </td>
                <td className={`py-2 px-2 text-right tabular-nums ${!r.isEmptyUnit && r.c3_2026 > r.d1_2026 ? 'text-[#b42318] font-semibold' : !r.isEmptyUnit && r.c3_2026 < r.d1_2026 ? 'text-[#13653f] font-semibold' : 'text-[#004776]'}`}>
                  {r.isEmptyUnit ? <span className="text-[#cbd5e1]">—</span> : formatNumber(r.c3_2026)}
                </td>
                <td className="py-2 px-2 text-right tabular-nums">{renderD2Cell(r.d2_2027, r.d1_2026)}</td>
                <td className="py-2 px-2 text-right tabular-nums">{renderD2Cell(r.d2_2028, r.d1_2026)}</td>
                <td className="py-2 px-2 text-right tabular-nums">{renderD2Cell(r.d2_2029, r.d1_2026)}</td>
                <td className="py-2 px-2 text-right tabular-nums">{renderD2Cell(r.d2_2030, r.d1_2026)}</td>
                <td className="py-2 px-2 text-right tabular-nums">{renderD2Cell(r.d2_2031, r.d1_2026)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
