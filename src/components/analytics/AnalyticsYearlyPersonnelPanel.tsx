'use client';

import React, { useMemo, useState } from 'react';
import { CalendarRange, Minus, RotateCcw, TrendingDown, TrendingUp } from 'lucide-react';
import type { AnalyticsD2Row, AnalyticsUnitRow } from '@/types/bgh-analytics';
import { ChartEmpty, formatNumber } from './charts/ChartCard';

interface YearStat {
  year: string;
  need: number;
  available: number;
  assigned: number;
  adjust: number;
  deltaFromPrev: number | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Bảng thống kê số người cần bố trí theo từng năm (2027–2031) đồng bộ 100% với chân Biểu D2/D1,
 * hoạt động cho cả Toàn trường, Khối đơn vị và Từng đơn vị trên Dashboard Thống kê điều hành.
 */
export function AnalyticsYearlyPersonnelPanel({
  units,
  selectedUnit
}: {
  units: AnalyticsUnitRow[];
  selectedUnit: AnalyticsUnitRow | null;
}) {
  const [selectedVtvl, setSelectedVtvl] = useState<string>('ALL');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');

  const sourceRows = useMemo<AnalyticsD2Row[]>(() => {
    if (selectedUnit) return selectedUnit.d2Rows || [];
    const all: AnalyticsD2Row[] = [];
    for (const u of units) if (u.d2Rows?.length) all.push(...u.d2Rows);
    return all;
  }, [units, selectedUnit]);

  const { vtvlOptions, yearOptions } = useMemo(() => {
    const vMap = new Map<string, string>();
    const ySet = new Set<string>();
    for (const r of sourceRows) {
      // Khi xem 1 đơn vị: giữ nguyên văn Mã VTVL trong CSDL (vd: TCNS.QL44); khi xem Toàn trường/Khối: gom theo Mã chuẩn PL1 (vd: QL44).
      const vKey = selectedUnit ? r.maVtvl : (r.pl1Code || r.maVtvl);
      if (vKey && !vMap.has(vKey)) vMap.set(vKey, r.tenVtvl);
      if (r.year) ySet.add(r.year);
    }
    const vtvlOptions = Array.from(vMap.entries())
      .map(([code, name]) => ({ code, label: name ? `${code} — ${name}` : code }))
      .sort((a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true }));
    const yearOptions = Array.from(ySet).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    return { vtvlOptions, yearOptions };
  }, [sourceRows, selectedUnit]);

  const effectiveVtvl = selectedVtvl !== 'ALL' && !vtvlOptions.some((o) => o.code === selectedVtvl) ? 'ALL' : selectedVtvl;
  const effectiveYear = selectedYear !== 'ALL' && !yearOptions.includes(selectedYear) ? 'ALL' : selectedYear;

  const allYearStats = useMemo<YearStat[]>(() => {
    const byYear = new Map<string, { need: number; available: number; assigned: number; adjust: number }>();
    for (const r of sourceRows) {
      if (!r.year) continue;
      const vKey = selectedUnit ? r.maVtvl : (r.pl1Code || r.maVtvl);
      if (effectiveVtvl !== 'ALL' && vKey.toUpperCase() !== effectiveVtvl.toUpperCase()) continue;
      const cur = byYear.get(r.year) || { need: 0, available: 0, assigned: 0, adjust: 0 };
      cur.need += r.need;
      cur.available += r.available;
      cur.assigned += r.assigned;
      cur.adjust += r.adjust;
      byYear.set(r.year, cur);
    }
    const sortedYears = Array.from(byYear.keys()).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
    return sortedYears.map((year, idx) => {
      const cur = byYear.get(year)!;
      const prevNeed = idx > 0 ? byYear.get(sortedYears[idx - 1])!.need : null;
      return {
        year,
        need: r2(cur.need),
        available: r2(cur.available),
        assigned: r2(cur.assigned),
        adjust: r2(cur.adjust),
        deltaFromPrev: prevNeed === null ? null : r2(cur.need - prevNeed)
      };
    });
  }, [sourceRows, selectedUnit, effectiveVtvl]);

  if (allYearStats.length === 0) {
    return <ChartEmpty text="Chưa có dữ liệu phương án nhân sự hằng năm (2027–2031) trong phạm vi đang chọn" />;
  }

  const visibleStats = effectiveYear === 'ALL' ? allYearStats : allYearStats.filter((s) => s.year === effectiveYear);
  const maxNeed = Math.max(1, ...allYearStats.map((s) => s.need));
  const first = allYearStats[0];
  const last = allYearStats[allYearStats.length - 1];
  const totalChange = r2(last.need - first.need);
  const hasFilter = effectiveVtvl !== 'ALL' || effectiveYear !== 'ALL';
  const unitsWithD2 = selectedUnit ? (sourceRows.length > 0 ? 1 : 0) : units.filter((u) => (u.d2Rows?.length || 0) > 0).length;

  return (
    <div className="rounded-[12px] border border-[#dbe7f4] bg-[#f8fbff] p-3.5 text-[#004776] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#476885]">
          <CalendarRange className="w-4 h-4 text-[#0072BC] shrink-0" />
          <span className="font-semibold text-[#004776]">
            Giai đoạn {first.year}–{last.year}
            {!selectedUnit && <span className="text-[#476885] font-normal"> · tổng hợp từ {unitsWithD2}/{units.length} đơn vị có dữ liệu</span>}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="bgh-yearly-vtvl" className="sr-only">Lọc thống kê theo mã VTVL</label>
          <select
            id="bgh-yearly-vtvl"
            name="yearlyVtvl"
            value={effectiveVtvl}
            onChange={(e) => setSelectedVtvl(e.target.value)}
            className="h-8 px-2.5 rounded-lg border border-[#cbd5e1] bg-white text-xs font-medium text-[#004776] outline-hidden focus:border-[#006cee] max-w-[260px]"
          >
            <option value="ALL">Tất cả mã VTVL ({vtvlOptions.length})</option>
            {vtvlOptions.map((o) => (
              <option key={o.code} value={o.code}>{o.label}</option>
            ))}
          </select>

          <label htmlFor="bgh-yearly-year" className="sr-only">Lọc thống kê theo năm</label>
          <select
            id="bgh-yearly-year"
            name="yearlyYear"
            value={effectiveYear}
            onChange={(e) => setSelectedYear(e.target.value)}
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
            {first.year}→{last.year}: {totalChange > 0 ? `+${formatNumber(totalChange)}` : formatNumber(totalChange)} người
          </span>
        </div>
      </div>

      <div className={`grid grid-cols-1 sm:grid-cols-2 ${visibleStats.length === 1 ? 'lg:grid-cols-1 max-w-md' : 'lg:grid-cols-5'} gap-2.5`}>
        {visibleStats.map((s) => {
          const barPct = Math.max(s.need > 0 ? 8 : 0, Math.round((s.need / maxNeed) * 100));
          const delta = s.deltaFromPrev;
          const deltaBadge =
            delta === null ? (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#eef5ff] text-[#0072BC] border border-[#cfe2fc]">
                Năm đầu
              </span>
            ) : delta > 0 ? (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#e6f9f1] text-[#008f5d] border border-[#a7f3d0] tabular-nums">
                <TrendingUp className="w-3 h-3" />+{formatNumber(delta)}
              </span>
            ) : delta < 0 ? (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#fdeceb] text-[#b42318] border border-[#f8b4af] tabular-nums">
                <TrendingDown className="w-3 h-3" />{formatNumber(delta)}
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
                  <span className="text-2xl font-bold text-[#0072BC] tabular-nums leading-none">{formatNumber(s.need)}</span>
                  <span className="text-[11.5px] text-[#476885]">người cần bố trí</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-[#eef3f8] overflow-hidden">
                  <div className="h-full rounded-full bg-[#006cee] transition-all" style={{ width: `${barPct}%` }} />
                </div>
              </div>

              <div className="pt-1.5 border-t border-[#eef3f8] space-y-1 text-[11.5px] tabular-nums">
                <div className="flex items-center justify-between text-[#476885]">
                  <span>Có thể bố trí (D1):</span>
                  <strong className="text-[#004776]">{formatNumber(s.available)}</strong>
                </div>
                <div className="flex items-center justify-between text-[#476885]">
                  <span>Biên chế được giao:</span>
                  <strong className="text-[#004776]">{formatNumber(s.assigned)}</strong>
                </div>
                <div className="flex items-center justify-between text-[#476885]">
                  <span>Đề nghị điều chỉnh:</span>
                  <strong className={s.adjust > 0 ? 'text-[#008f5d]' : s.adjust < 0 ? 'text-[#b42318]' : 'text-[#004776]'}>
                    {s.adjust > 0 ? `+${formatNumber(s.adjust)}` : formatNumber(s.adjust)}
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
