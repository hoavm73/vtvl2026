'use client';

import React, { useEffect, useRef } from 'react';
import { ArrowLeft, RefreshCw, Search, X } from 'lucide-react';
import { UNIT_GROUPS } from '@/configs/hcmute-units';
import { getSheetColumnsMeta } from '@/configs/analytics-sheet-config';
import type { AnalyticsUnitRow } from '@/types/bgh-analytics';
import { AnalyticsMode, AnalyticsModeSwitch, AnalyticsSheetTabsStrip } from './AnalyticsModeSwitch';

interface AnalyticsFilterBarProps {
  units: AnalyticsUnitRow[];
  mode: AnalyticsMode;
  sheetKey: string;
  colFilter: string;
  onModeChange: (m: AnalyticsMode) => void;
  onSheetChange: (k: string) => void;
  onColChange: (field: string) => void;
  groupFilter: string;
  unitFilter: string;
  query: string;
  matchCount: number;
  totalCount: number;
  loading: boolean;
  onGroupChange: (g: string) => void;
  onUnitChange: (u: string) => void;
  onQueryChange: (q: string) => void;
  onSubmitQuery: () => void;
  onRefresh: () => void;
  onHeightChange?: (h: number) => void;
}

/** Thanh bộ lọc cố định tối giản 1 dòng duy nhất cho Tổng quan (2 dòng gọn khi Phân tích 12 biểu). */
export function AnalyticsFilterBar(p: AnalyticsFilterBarProps) {
  const barRef = useRef<HTMLDivElement | null>(null);
  const onHeightChange = p.onHeightChange;
  useEffect(() => {
    if (!onHeightChange || !barRef.current || typeof ResizeObserver === 'undefined') return;
    const measure = () => { if (barRef.current) onHeightChange(barRef.current.offsetHeight); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(barRef.current);
    return () => ro.disconnect();
  }, [onHeightChange]);

  const unitOptions = p.units.filter((u) => p.groupFilter === 'ALL' || u.group === p.groupFilter);
  const sheetCols = p.mode === 'sheets' ? getSheetColumnsMeta(p.sheetKey) : [];

  return (
    <div ref={barRef} className="relative md:sticky md:top-16 z-20 -mx-3.5 sm:-mx-5 lg:-mx-6 px-3.5 sm:px-5 lg:px-6 py-2 bg-[#f8fafc]/95 backdrop-blur-sm border-b border-[#e2e8f0] space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <AnalyticsModeSwitch mode={p.mode} onModeChange={p.onModeChange} />

        {p.unitFilter !== 'ALL' && (
          <button
            type="button"
            onClick={() => p.onUnitChange('ALL')}
            className="h-9 px-2.5 rounded-[9px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#006cee]" /> Toàn trường
          </button>
        )}

        <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[190px] order-2 sm:order-none">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#94a3b8] pointer-events-none" />
          <input
            id="bgh-chart-search"
            name="q"
            type="text"
            role="searchbox"
            aria-label="Tìm biểu đồ theo từ khóa"
            value={p.query}
            onChange={(e) => p.onQueryChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') p.onSubmitQuery(); }}
            placeholder={p.mode === 'sheets' ? 'Tìm tiêu đề cột: căn cứ, kỳ số liệu, cột D…' : 'Tìm nhanh biểu đồ…'}
            className={`w-full h-9 pl-8 ${p.query ? 'pr-20' : 'pr-3'} rounded-[9px] border border-[#cbd5e1] bg-white text-[12.5px] text-[#004776] focus:outline-none focus:border-[#006cee] focus:ring-2 focus:ring-[#006cee]/15`}
          />
          {p.query && (
            <div className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1">
              <span className="px-1.5 py-0.5 rounded bg-[#eef5ff] text-[10.5px] font-semibold text-[#004776] tabular-nums">
                {p.matchCount}/{p.totalCount}
              </span>
              <button
                type="button"
                aria-label="Xóa từ khóa"
                onClick={() => p.onQueryChange('')}
                className="p-0.5 rounded text-[#476885] hover:text-[#004776] hover:bg-[#e2ecf7] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <label htmlFor="bgh-group-filter" className="sr-only">Lọc theo khối đơn vị</label>
        <select
          id="bgh-group-filter"
          value={p.groupFilter}
          onChange={(e) => p.onGroupChange(e.target.value)}
          className="order-3 sm:order-none flex-1 min-w-[130px] sm:flex-initial h-9 px-2.5 rounded-[9px] border border-[#cbd5e1] bg-white text-[12px] sm:text-[12.5px] font-medium text-[#004776] sm:max-w-[205px]"
        >
          <option value="ALL">Tất cả khối đơn vị</option>
          {UNIT_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
        </select>

        <label htmlFor="bgh-unit-filter" className="sr-only">Chọn đơn vị</label>
        <select
          id="bgh-unit-filter"
          value={p.unitFilter}
          onChange={(e) => p.onUnitChange(e.target.value)}
          className="order-3 sm:order-none flex-1 min-w-[140px] sm:flex-initial h-9 px-2.5 rounded-[9px] border border-[#cbd5e1] bg-white text-[12px] sm:text-[12.5px] font-semibold text-[#004776] sm:max-w-[235px]"
        >
          <option value="ALL">Toàn trường ({unitOptions.length} đơn vị)</option>
          {unitOptions.map((u) => <option key={u.unitCode} value={u.unitCode}>[{u.unitCode}] {u.unitNameVi}</option>)}
        </select>

        <button
          type="button"
          onClick={p.onRefresh}
          disabled={p.loading}
          aria-label="Làm mới số liệu"
          title="Làm mới số liệu từ CSDL"
          className="ml-auto sm:ml-0 h-9 w-9 rounded-[9px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] inline-flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#006cee] ${p.loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {p.mode === 'sheets' && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <AnalyticsSheetTabsStrip sheetKey={p.sheetKey} onSheetChange={p.onSheetChange} />
          <div className="inline-flex items-center gap-1.5 w-full sm:w-auto shrink-0">
            <label htmlFor="bgh-col-filter" className="text-[11.5px] font-semibold text-[#476885] shrink-0">Cột:</label>
            <select
              id="bgh-col-filter"
              value={p.colFilter}
              onChange={(e) => p.onColChange(e.target.value)}
              className="flex-1 sm:flex-initial min-w-0 h-8 sm:h-7 px-2 rounded-[7px] border border-[#cbd5e1] bg-white text-xs font-semibold text-[#004776] sm:max-w-[260px]"
            >
              <option value="ALL">Tất cả cột ({sheetCols.length})</option>
              {sheetCols.map((c) => (
                <option key={c.field} value={c.field}>
                  [{c.colLetter}] {c.headerName}{c.required ? ' *' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
