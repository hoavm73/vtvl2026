'use client';

import React, { useMemo, useState } from 'react';
import { TrendingUp, TrendingDown, Minus, CalendarRange, RotateCcw } from 'lucide-react';
import { GenericGridRow } from './excel-grid-types';

interface D2YearlySummaryPanelProps {
  rows: GenericGridRow[];
  c1Rows?: GenericGridRow[];
}

interface YearStat {
  year: string;
  vtvlCount: number;
  need: number;
  available: number;
  assigned: number;
  adjust: number;
  deltaFromPrev: number | null;
}

const toNum = (v: unknown): number => {
  if (v === '' || v === null || v === undefined) return 0;
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
};

export function D2YearlySummaryPanel({ rows, c1Rows = [] }: D2YearlySummaryPanelProps) {
  const [selectedVtvl, setSelectedVtvl] = useState<string>('ALL');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');

  const vtvlNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of c1Rows) {
      const code = String(r.maVtvl || '').trim().toUpperCase();
      const name = String(r.tenVtvl || '').trim();
      if (code && name) m.set(code, name);
    }
    return m;
  }, [c1Rows]);

  const { vtvlOptions, yearOptions } = useMemo(() => {
    const vSet = new Set<string>();
    const ySet = new Set<string>();
    for (const r of rows) {
      const v = String(r.maVtvl || '').trim();
      const y = String(r.nam || '').trim();
      if (v) vSet.add(v);
      if (y) ySet.add(y);
    }
    const vtvlOptions = Array.from(vSet).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    const yearOptions = Array.from(ySet).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    return { vtvlOptions, yearOptions };
  }, [rows]);

  const effectiveVtvl = selectedVtvl !== 'ALL' && !vtvlOptions.includes(selectedVtvl) ? 'ALL' : selectedVtvl;
  const effectiveYear = selectedYear !== 'ALL' && !yearOptions.includes(selectedYear) ? 'ALL' : selectedYear;

  const allYearStats = useMemo<YearStat[]>(() => {
    const byYear = new Map<string, { vtvls: Set<string>; need: number; available: number; assigned: number; adjust: number }>();
    for (const r of rows) {
      const year = String(r.nam || '').trim();
      const vCode = String(r.maVtvl || '').trim();
      if (!year) continue;
      if (effectiveVtvl !== 'ALL' && vCode.toUpperCase() !== effectiveVtvl.toUpperCase()) continue;
      let acc = byYear.get(year);
      if (!acc) {
        acc = { vtvls: new Set<string>(), need: 0, available: 0, assigned: 0, adjust: 0 };
        byYear.set(year, acc);
      }
      if (vCode) acc.vtvls.add(vCode.toUpperCase());
      acc.need += toNum(r.soNguoiCanBoTri);
      acc.available += toNum(r.soNguoiCoTheBoTri);
      acc.assigned += toNum(r.bienCheGiao);
      acc.adjust += toNum(r.deNghiDieuChinh);
    }

    const sortedYears = Array.from(byYear.keys()).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    return sortedYears.map((year, idx) => {
      const cur = byYear.get(year)!;
      const prevNeed = idx > 0 ? byYear.get(sortedYears[idx - 1])!.need : null;
      return {
        year,
        vtvlCount: cur.vtvls.size,
        need: Math.round(cur.need * 100) / 100,
        available: Math.round(cur.available * 100) / 100,
        assigned: Math.round(cur.assigned * 100) / 100,
        adjust: Math.round(cur.adjust * 100) / 100,
        deltaFromPrev: prevNeed === null ? null : Math.round((cur.need - prevNeed) * 100) / 100
      };
    });
  }, [rows, effectiveVtvl]);

  if (allYearStats.length === 0) return null;

  const visibleStats = effectiveYear === 'ALL' ? allYearStats : allYearStats.filter((s) => s.year === effectiveYear);
  const maxNeed = Math.max(1, ...allYearStats.map((s) => s.need));
  const first = allYearStats[0];
  const last = allYearStats[allYearStats.length - 1];
  const totalChange = Math.round((last.need - first.need) * 100) / 100;
  const hasFilter = effectiveVtvl !== 'ALL' || effectiveYear !== 'ALL';

  return (
    <div className="border-t border-[#dbe7f4] bg-[#f8fbff] px-4 py-3.5 text-[#004776]">
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
        <div className="flex items-center gap-2">
          <CalendarRange className="w-4 h-4 text-[#0072BC] shrink-0" />
          <h3 className="text-[13.5px] font-bold text-[#0072BC]">
            Thống kê số người cần bố trí theo từng năm ({first.year}–{last.year})
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={effectiveVtvl}
            onChange={(e) => setSelectedVtvl(e.target.value)}
            aria-label="Lọc thống kê theo mã VTVL"
            className="h-8 px-2.5 rounded-lg border border-[#cbd5e1] bg-white text-xs font-medium text-[#004776] outline-hidden focus:border-[#006cee] max-w-[260px]"
          >
            <option value="ALL">Tất cả mã VTVL ({vtvlOptions.length})</option>
            {vtvlOptions.map((code) => {
              const name = vtvlNameMap.get(code.toUpperCase());
              return (
                <option key={code} value={code}>
                  {name ? `${code} — ${name}` : code}
                </option>
              );
            })}
          </select>

          <select
            value={effectiveYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            aria-label="Lọc thống kê theo năm"
            className="h-8 px-2.5 rounded-lg border border-[#cbd5e1] bg-white text-xs font-medium text-[#004776] outline-hidden focus:border-[#006cee]"
          >
            <option value="ALL">Tất cả năm ({yearOptions.length})</option>
            {yearOptions.map((y) => (
              <option key={y} value={y}>Năm {y}</option>
            ))}
          </select>

          {hasFilter && (
            <button
              type="button"
              onClick={() => { setSelectedVtvl('ALL'); setSelectedYear('ALL'); }}
              className="h-8 px-2.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 text-[#006cee]" />
              <span>Đặt lại</span>
            </button>
          )}

          <span
            className={`inline-flex items-center gap-1 px-2.5 h-7 rounded-full border text-xs font-semibold tabular-nums ${
              totalChange > 0
                ? 'bg-[#e6f9f1] border-[#a7f3d0] text-[#008f5d]'
                : totalChange < 0
                  ? 'bg-[#fdeceb] border-[#f8b4af] text-[#b42318]'
                  : 'bg-white border-[#cbd5e1] text-[#476885]'
            }`}
            title={`Xu hướng tổng từ năm ${first.year} đến ${last.year}`}
          >
            {totalChange > 0 ? <TrendingUp className="w-3.5 h-3.5" /> : totalChange < 0 ? <TrendingDown className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
            {first.year}→{last.year}: {totalChange > 0 ? `+${totalChange}` : `${totalChange}`} người
          </span>
        </div>
      </div>

      <div className={`grid grid-cols-1 sm:grid-cols-2 ${visibleStats.length === 1 ? 'lg:grid-cols-1 max-w-md' : 'lg:grid-cols-5'} gap-2.5`}>
        {visibleStats.map((s) => {
          const pct = Math.max(s.need > 0 ? 8 : 0, Math.round((s.need / maxNeed) * 100));
          const delta = s.deltaFromPrev;
          const deltaBadge =
            delta === null ? (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#eef5ff] text-[#0072BC] border border-[#cfe2fc]">
                Năm đầu
              </span>
            ) : delta > 0 ? (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#e6f9f1] text-[#008f5d] border border-[#a7f3d0] tabular-nums">
                <TrendingUp className="w-3 h-3" />+{delta}
              </span>
            ) : delta < 0 ? (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#fdeceb] text-[#b42318] border border-[#f8b4af] tabular-nums">
                <TrendingDown className="w-3 h-3" />{delta}
              </span>
            ) : (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#f1f5f9] text-[#476885] border border-[#cbd5e1] tabular-nums">
                <Minus className="w-3 h-3" />0
              </span>
            );

          return (
            <div key={s.year} className="bg-white rounded-xl border border-[#dbe7f4] px-3.5 py-3 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-bold text-[#004776] tabular-nums">Năm {s.year}</span>
                {deltaBadge}
              </div>

              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold text-[#0072BC] tabular-nums leading-none">{s.need}</span>
                  <span className="text-[11.5px] text-[#476885]">người cần bố trí</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-[#eef3f8] overflow-hidden">
                  <div className="h-full rounded-full bg-[#006cee] transition-all" style={{ width: `${pct}%` }} />
                </div>
              </div>

              <div className="pt-1.5 border-t border-[#eef3f8] space-y-1 text-[11.5px] tabular-nums">
                <div className="flex items-center justify-between text-[#476885]">
                  <span>Có thể bố trí (D1):</span>
                  <strong className="text-[#004776]">{s.available}</strong>
                </div>
                <div className="flex items-center justify-between text-[#476885]">
                  <span>Biên chế được giao:</span>
                  <strong className="text-[#004776]">{s.assigned}</strong>
                </div>
                <div className="flex items-center justify-between text-[#476885]">
                  <span>Đề nghị điều chỉnh:</span>
                  <strong className={s.adjust > 0 ? 'text-[#008f5d]' : s.adjust < 0 ? 'text-[#b42318]' : 'text-[#004776]'}>
                    {s.adjust > 0 ? `+${s.adjust}` : s.adjust}
                  </strong>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
