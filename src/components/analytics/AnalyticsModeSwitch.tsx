'use client';

import React from 'react';
import { LayoutDashboard, Table2 } from 'lucide-react';
import { SHEET_ANALYTICS_CONFIG } from '@/configs/analytics-sheet-config';

export type AnalyticsMode = 'overview' | 'sheets';

const modeBtn = (active: boolean) =>
  `h-8 px-3 rounded-[7px] text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
    active ? 'bg-white text-[#004776] shadow-[0_1px_2px_rgba(0,71,118,0.08)]' : 'text-[#20446c] hover:text-[#004776]'
  }`;

/** Cụm nút chuyển chế độ Tổng quan ↔ Phân tích bảng biểu (gọn trong 1 dòng). */
export function AnalyticsModeSwitch({
  mode,
  onModeChange
}: {
  mode: AnalyticsMode;
  onModeChange: (m: AnalyticsMode) => void;
}) {
  return (
    <div role="tablist" aria-label="Chế độ phân tích" className="inline-flex items-center gap-0.5 bg-[#e9f0f8] p-0.5 rounded-[9px] shrink-0">
      <button type="button" role="tab" aria-selected={mode === 'overview'} onClick={() => onModeChange('overview')} className={modeBtn(mode === 'overview')}>
        <LayoutDashboard className="w-3.5 h-3.5 shrink-0" /> Tổng quan
      </button>
      <button type="button" role="tab" aria-selected={mode === 'sheets'} onClick={() => onModeChange('sheets')} className={modeBtn(mode === 'sheets')}>
        <Table2 className="w-3.5 h-3.5 shrink-0" /> Phân tích bảng biểu
      </button>
    </div>
  );
}

/** Dải chọn 1 trong 12 biểu (chỉ hiện ở hàng phụ khi bật chế độ Phân tích bảng biểu). */
export function AnalyticsSheetTabsStrip({
  sheetKey,
  onSheetChange
}: {
  sheetKey: string;
  onSheetChange: (k: string) => void;
}) {
  return (
    <div role="tablist" aria-label="Chọn biểu" className="flex items-center gap-1 overflow-x-auto min-w-0 flex-1">
      {SHEET_ANALYTICS_CONFIG.map((s) => {
        const active = s.key === sheetKey;
        const [num] = s.label.split('. ');
        return (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={active}
            title={s.label}
            onClick={() => onSheetChange(s.key)}
            className={`h-7 px-2 rounded-[7px] border text-[11.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              active ? 'bg-[#006cee] border-[#006cee] text-white' : 'bg-white border-[#dbe4ef] text-[#20446c] hover:bg-[#eef5ff]'
            }`}
          >
            <span className={active ? 'text-white/80' : 'text-[#476885]'}>{num}.</span> {s.key}
          </button>
        );
      })}
    </div>
  );
}
