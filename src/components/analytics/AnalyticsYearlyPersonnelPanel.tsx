'use client';

import React, { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { AnalyticsD2Row, AnalyticsUnitRow } from '@/types/bgh-analytics';
import {
  getRoadmapFilterState,
  setRoadmapFilterState,
  subscribeRoadmapFilterState
} from '@/services/admin/analytics-excel-export';
import { ChartEmpty, formatNumber, useChartExpanded } from './charts/ChartCard';
import { AnalyticsYearlyPersonnelTable, buildYearlyMatrixRows } from './AnalyticsYearlyPersonnelTable';
import { UnitMultiSelectPopover } from './UnitMultiSelectPopover';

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
 * Khối thống kê nhân sự hằng năm (2026 D1/C3 → 2027–2031 D2) theo chuẩn Flat Divider-First:
 * - Không lồng viền hộp bên trong thẻ cha, thanh điều khiển tối giản còn 2 tab phẳng & 2 bộ lọc nghiệp vụ.
 * - Bộ lọc Đơn vị phụ thuộc trực tiếp theo Khối đơn vị đang chọn trên thanh đầu trang.
 */
export function AnalyticsYearlyPersonnelPanel({
  units,
  selectedUnit,
  onSelectUnit
}: {
  units: AnalyticsUnitRow[];
  selectedUnit: AnalyticsUnitRow | null;
  onSelectUnit?: (unitCode: string) => void;
}) {
  const uid = useId();
  const expanded = useChartExpanded();
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [ctrlH, setCtrlH] = useState(38);
  const ctrlRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!ctrlRef.current || typeof ResizeObserver === 'undefined') return;
    const measure = () => { if (ctrlRef.current) setCtrlH(ctrlRef.current.offsetHeight); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(ctrlRef.current);
    return () => ro.disconnect();
  }, []);
  const roadmapFilter = useSyncExternalStore(
    subscribeRoadmapFilterState,
    getRoadmapFilterState,
    getRoadmapFilterState
  );
  const selectedUnitCodes = roadmapFilter.unitCodes;
  const selectedVtvl = roadmapFilter.vtvl;
  const setSelectedUnitCodes = (codes: string[]) => setRoadmapFilterState({ unitCodes: codes });
  const setSelectedVtvl = (vtvl: string) => setRoadmapFilterState({ vtvl });

  const effectiveSelectedCodes = useMemo(() => {
    if (selectedUnit || selectedUnitCodes.length === 0) return [];
    const valid = new Set(units.map((u) => u.unitCode));
    return selectedUnitCodes.filter((c) => valid.has(c));
  }, [selectedUnit, selectedUnitCodes, units]);

  const effectiveUnits = useMemo<AnalyticsUnitRow[]>(() => {
    if (selectedUnit) return [selectedUnit];
    if (effectiveSelectedCodes.length > 0 && effectiveSelectedCodes.length < units.length) {
      const picked = new Set(effectiveSelectedCodes);
      return units.filter((u) => picked.has(u.unitCode));
    }
    return units;
  }, [selectedUnit, effectiveSelectedCodes, units]);

  const isSingleUnitScope = effectiveUnits.length === 1;
  const allMatrixRows = useMemo(() => buildYearlyMatrixRows(effectiveUnits), [effectiveUnits]);

  const vtvlOptions = useMemo(() => {
    const vMap = new Map<string, string>();
    for (const r of allMatrixRows) {
      if (r.isEmptyUnit) continue;
      const vKey = isSingleUnitScope ? r.maVtvl : (r.pl1Code || r.maVtvl);
      if (vKey && !vMap.has(vKey)) vMap.set(vKey, r.tenVtvl);
    }
    return Array.from(vMap.entries())
      .map(([code, name]) => ({ code, label: name && name !== code ? `${code} — ${name}` : code }))
      .sort((a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true }));
  }, [allMatrixRows, isSingleUnitScope]);

  const effectiveVtvl = selectedVtvl !== 'ALL' && !vtvlOptions.some((o) => o.code === selectedVtvl) ? 'ALL' : selectedVtvl;

  const filteredMatrixRows = useMemo(() => {
    if (effectiveVtvl === 'ALL') return allMatrixRows;
    return allMatrixRows.filter((r) => {
      if (r.isEmptyUnit) return false;
      const vKey = isSingleUnitScope ? r.maVtvl : (r.pl1Code || r.maVtvl);
      return vKey.toUpperCase() === effectiveVtvl.toUpperCase();
    });
  }, [allMatrixRows, effectiveVtvl, isSingleUnitScope]);

  const allYearStats = useMemo<YearStat[]>(() => {
    const d2RowsInScope: AnalyticsD2Row[] = [];
    for (const u of effectiveUnits) if (u.d2Rows?.length) d2RowsInScope.push(...u.d2Rows);
    const byYear = new Map<string, { need: number; available: number; assigned: number; adjust: number }>();
    for (const r of d2RowsInScope) {
      if (!r.year) continue;
      const vKey = isSingleUnitScope ? r.maVtvl : (r.pl1Code || r.maVtvl);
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
  }, [effectiveUnits, isSingleUnitScope, effectiveVtvl]);

  const hasUnitFilter = !selectedUnit && effectiveSelectedCodes.length > 0 && effectiveSelectedCodes.length < units.length;
  const hasFilter = hasUnitFilter || effectiveVtvl !== 'ALL';

  const tabCls = (active: boolean) =>
    `pb-2 text-[12.5px] font-semibold border-b-[1.8px] cursor-pointer transition-colors ${
      active ? 'border-[#FD8C73] text-[#004776] font-bold' : 'border-transparent text-[#476885] hover:text-[#004776]'
    }`;

  const ctrlTop = expanded ? '0px' : 'var(--bgh-table-top, 162px)';
  const roadmapVars = {
    '--bgh-roadmap-thead-top': expanded ? `${ctrlH}px` : `calc(var(--bgh-table-top, 162px) + ${ctrlH}px)`
  } as React.CSSProperties;

  return (
    <div style={roadmapVars} className="text-[#004776]">
      <div
        ref={ctrlRef}
        style={{ top: ctrlTop }}
        className="md:sticky z-[16] bg-white pt-1 flex flex-wrap items-center justify-between gap-3 border-b border-[#eef2f7]"
      >
        <div role="tablist" aria-label="Chế độ xem nhân sự hằng năm" className="flex items-center gap-4">
          <button type="button" role="tab" aria-selected={viewMode === 'table'} onClick={() => setViewMode('table')} className={tabCls(viewMode === 'table')}>
            Bảng chi tiết
          </button>
          <button type="button" role="tab" aria-selected={viewMode === 'cards'} onClick={() => setViewMode('cards')} className={tabCls(viewMode === 'cards')}>
            5 năm tổng hợp
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pb-1.5">
          {!selectedUnit && (
            <UnitMultiSelectPopover
              units={units}
              selectedCodes={effectiveSelectedCodes}
              onChange={setSelectedUnitCodes}
            />
          )}

          <label htmlFor={`${uid}-vtvl`} className="sr-only">Lọc thống kê theo mã VTVL</label>
          <select
            id={`${uid}-vtvl`}
            name="yearlyVtvl"
            value={effectiveVtvl}
            onChange={(e) => setSelectedVtvl(e.target.value)}
            className="h-7 px-2 rounded-md border border-[#e2e8f0] bg-[#f8fafc] hover:bg-white text-xs font-medium text-[#004776] outline-hidden focus:border-[#006cee] max-w-[210px]"
          >
            <option value="ALL">Tất cả VTVL ({vtvlOptions.length})</option>
            {vtvlOptions.map((o) => (
              <option key={o.code} value={o.code}>{o.label}</option>
            ))}
          </select>

          {hasFilter && (
            <button
              type="button"
              onClick={() => { setSelectedUnitCodes([]); setSelectedVtvl('ALL'); }}
              className="text-xs font-semibold text-[#006cee] hover:underline cursor-pointer px-1"
            >
              Xóa lọc
            </button>
          )}
        </div>
      </div>

      {viewMode === 'table' ? (
        <AnalyticsYearlyPersonnelTable rows={filteredMatrixRows} onSelectUnit={selectedUnit ? undefined : onSelectUnit} />
      ) : allYearStats.length === 0 ? (
        <ChartEmpty text="Chưa có dữ liệu phương án nhân sự hằng năm (2027–2031) trong phạm vi đang chọn" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#eef2f7]">
          {allYearStats.map((s) => {
            const maxNeed = Math.max(1, ...allYearStats.map((x) => x.need));
            const barPct = Math.max(s.need > 0 ? 8 : 0, Math.round((s.need / maxNeed) * 100));
            const delta = s.deltaFromPrev;
            return (
              <div key={s.year} className="px-3.5 py-2.5 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-[#004776] tabular-nums">Năm {s.year}</span>
                  {delta === null ? (
                    <span className="text-[11px] font-medium text-[#476885]">Năm cơ sở dự báo</span>
                  ) : (
                    <span className={`text-[11px] font-bold tabular-nums ${delta > 0 ? 'text-[#008f5d]' : delta < 0 ? 'text-[#b42318]' : 'text-[#476885]'}`}>
                      {delta > 0 ? `+${formatNumber(delta)}` : formatNumber(delta)}
                    </span>
                  )}
                </div>
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-extrabold text-[#0072BC] tabular-nums leading-none">{formatNumber(s.need)}</span>
                    <span className="text-[11.5px] text-[#476885]">người cần bố trí</span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-[#eef3f8] overflow-hidden">
                    <div className="h-full rounded-full bg-[#006cee] transition-all" style={{ width: `${barPct}%` }} />
                  </div>
                </div>
                <div className="pt-1.5 space-y-1 text-[11.5px] tabular-nums">
                  <div className="flex items-center justify-between text-[#476885]"><span>Có thể bố trí (D1)</span><strong className="text-[#004776]">{formatNumber(s.available)}</strong></div>
                  <div className="flex items-center justify-between text-[#476885]"><span>Biên chế giao</span><strong className="text-[#004776]">{formatNumber(s.assigned)}</strong></div>
                  <div className="flex items-center justify-between text-[#476885]">
                    <span>Đề nghị điều chỉnh</span>
                    <strong className={s.adjust > 0 ? 'text-[#008f5d]' : s.adjust < 0 ? 'text-[#b42318]' : 'text-[#004776]'}>{s.adjust > 0 ? `+${formatNumber(s.adjust)}` : formatNumber(s.adjust)}</strong>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
