'use client';

import React from 'react';
import { Search, X, RefreshCw, ArrowLeft, Columns3 } from 'lucide-react';
import { UNIT_GROUPS } from '@/configs/hcmute-units';
import { getSheetColumnsMeta } from '@/configs/analytics-sheet-config';
import type { AnalyticsUnitRow } from '@/types/bgh-analytics';
import { AnalyticsMode, AnalyticsModeSwitch } from './AnalyticsModeSwitch';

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
}

const QUICK_KEYWORDS = ['Chênh lệch', 'Dự báo', 'Thẩm định', 'Phiếu', 'Người kê khai', 'Bảng biểu', 'Kiểm tra chéo', 'Khối lượng'];

export function AnalyticsFilterBar(p: AnalyticsFilterBarProps) {
  const unitOptions = p.units.filter((u) => p.groupFilter === 'ALL' || u.group === p.groupFilter);
  const sheetCols = p.mode === 'sheets' ? getSheetColumnsMeta(p.sheetKey) : [];

  return (
    <div className="sticky top-16 z-20 -mx-3.5 sm:-mx-5 lg:-mx-6 px-3.5 sm:px-5 lg:px-6 py-2.5 bg-[#f8fafc]/95 backdrop-blur-sm border-b border-[#e2e8f0] space-y-2">
      <AnalyticsModeSwitch mode={p.mode} sheetKey={p.sheetKey} onModeChange={p.onModeChange} onSheetChange={p.onSheetChange} />
      <div className="flex flex-wrap items-center gap-2">
        {p.unitFilter !== 'ALL' && (
          <button type="button" onClick={() => p.onUnitChange('ALL')} className="h-10 px-3 rounded-[10px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] inline-flex items-center gap-1.5 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5 text-[#006cee]" /> Toàn trường
          </button>
        )}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-3 text-[#94a3b8]" />
          <input
            id="bgh-chart-search"
            name="q"
            type="search"
            aria-label="Tìm biểu đồ theo từ khóa"
            value={p.query}
            onChange={(e) => p.onQueryChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') p.onSubmitQuery(); }}
            placeholder={p.mode === 'sheets' ? 'Tìm tiêu đề cột: căn cứ, kỳ số liệu, trạng thái, cột D…' : 'Tìm biểu đồ: chênh lệch, dự báo, cơ cấu, phiếu…'}
            className="w-full min-h-10 pl-9 pr-9 rounded-[10px] border border-[#cbd5e1] bg-white text-[13px] text-[#004776] focus:outline-none focus:border-[#006cee] focus:ring-2 focus:ring-[#006cee]/15"
          />
          {p.query && (
            <button type="button" aria-label="Xóa từ khóa" onClick={() => p.onQueryChange('')} className="absolute right-2 top-2 p-1 rounded-md text-[#476885] hover:bg-[#eef5ff] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <label htmlFor="bgh-group-filter" className="sr-only">Lọc theo khối đơn vị</label>
        <select id="bgh-group-filter" value={p.groupFilter} onChange={(e) => p.onGroupChange(e.target.value)} className="min-h-10 px-3 rounded-[10px] border border-[#cbd5e1] bg-white text-[13px] font-medium text-[#004776] max-w-[220px]">
          <option value="ALL">Tất cả khối đơn vị</option>
          {UNIT_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
        </select>
        <label htmlFor="bgh-unit-filter" className="sr-only">Chọn đơn vị</label>
        <select id="bgh-unit-filter" value={p.unitFilter} onChange={(e) => p.onUnitChange(e.target.value)} className="min-h-10 px-3 rounded-[10px] border border-[#cbd5e1] bg-white text-[13px] font-semibold text-[#004776] max-w-[260px]">
          <option value="ALL">Toàn trường ({unitOptions.length} đơn vị)</option>
          {unitOptions.map((u) => <option key={u.unitCode} value={u.unitCode}>[{u.unitCode}] {u.unitNameVi}</option>)}
        </select>
        <button type="button" onClick={p.onRefresh} disabled={p.loading} aria-label="Làm mới số liệu" title="Làm mới số liệu" className="h-10 w-10 rounded-[10px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] inline-flex items-center justify-center cursor-pointer disabled:opacity-50">
          <RefreshCw className={`w-4 h-4 text-[#006cee] ${p.loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {p.mode === 'overview' ? (
        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
          {QUICK_KEYWORDS.map((k) => (
            <button key={k} type="button" onClick={() => p.onQueryChange(p.query === k ? '' : k)}
              className={`h-7 px-2.5 rounded-full border cursor-pointer transition-colors ${p.query === k ? 'bg-[#006cee] border-[#006cee] text-white' : 'bg-white border-[#d8e3ef] text-[#20446c] hover:bg-[#eef5ff]'}`}>
              {k}
            </button>
          ))}
          {p.query && <span className="ml-1 text-[#476885] tabular-nums">{p.matchCount}/{p.totalCount} biểu đồ khớp</span>}
        </div>
      ) : (
        <div role="tablist" aria-label="Chọn tiêu đề cột phân tích" className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5 text-[11.5px]">
          <span className="inline-flex items-center gap-1 text-[#476885] font-semibold shrink-0 pr-0.5">
            <Columns3 className="w-3.5 h-3.5 text-[#0072BC]" /> Cột:
          </span>
          <button
            type="button"
            role="tab"
            aria-selected={p.colFilter === 'ALL'}
            onClick={() => p.onColChange('ALL')}
            className={`h-7 px-2.5 rounded-full border font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              p.colFilter === 'ALL' ? 'bg-[#004776] border-[#004776] text-white' : 'bg-white border-[#d8e3ef] text-[#20446c] hover:bg-[#eef5ff]'
            }`}
          >
            Tất cả cột ({sheetCols.length})
          </button>
          {sheetCols.map((c) => {
            const active = p.colFilter === c.field;
            return (
              <button
                key={c.field}
                type="button"
                role="tab"
                aria-selected={active}
                title={`Cột ${c.colLetter}: ${c.headerName}`}
                onClick={() => p.onColChange(active ? 'ALL' : c.field)}
                className={`h-7 px-2.5 rounded-full border font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  active ? 'bg-[#006cee] border-[#006cee] text-white' : 'bg-white border-[#d8e3ef] text-[#20446c] hover:bg-[#eef5ff]'
                }`}
              >
                <span className={active ? 'text-white/85 font-semibold' : 'text-[#0072BC] font-semibold'}>[{c.colLetter}]</span>{' '}
                {c.headerName}
                {c.required && <span className={active ? 'text-white/90 ml-0.5' : 'text-[#ED1C24] ml-0.5'}>*</span>}
              </button>
            );
          })}
          {p.query && <span className="ml-1 text-[#476885] tabular-nums shrink-0">{p.matchCount}/{p.totalCount} khớp</span>}
        </div>
      )}
    </div>
  );
}
