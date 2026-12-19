'use client';

import React from 'react';
import { LayoutDashboard, Table2 } from 'lucide-react';
import { SHEET_ANALYTICS_CONFIG } from '@/configs/analytics-sheet-config';

export type AnalyticsMode = 'overview' | 'sheets';

const modeBtn = (active: boolean) =>
  `h-9 px-3.5 rounded-[8px] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
    active ? 'bg-white text-[#004776] shadow-[0_1px_2px_rgba(0,71,118,0.08)]' : 'text-[#20446c] hover:text-[#004776]'
  }`;

/** Chuyển chế độ Tổng quan ↔ Phân tích bảng biểu và chọn 1 trong 12 biểu. */
export function AnalyticsModeSwitch({ mode, sheetKey, onModeChange, onSheetChange }: {
  mode: AnalyticsMode;
  sheetKey: string;
  onModeChange: (m: AnalyticsMode) => void;
  onSheetChange: (k: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="tablist" aria-label="Chế độ phân tích" className="inline-flex items-center gap-1 bg-[#e9f0f8] p-1 rounded-[10px]">
        <button type="button" role="tab" aria-selected={mode === 'overview'} onClick={() => onModeChange('overview')} className={modeBtn(mode === 'overview')}>
          <LayoutDashboard className="w-4 h-4 shrink-0" /> Tổng quan
        </button>
        <button type="button" role="tab" aria-selected={mode === 'sheets'} onClick={() => onModeChange('sheets')} className={modeBtn(mode === 'sheets')}>
          <Table2 className="w-4 h-4 shrink-0" /> Phân tích bảng biểu
        </button>
      </div>
      {mode === 'sheets' && (
        <div role="tablist" aria-label="Chọn biểu" className="flex items-center gap-1 overflow-x-auto max-w-full pb-0.5">
          {SHEET_ANALYTICS_CONFIG.map((s) => {
            const active = s.key === sheetKey;
            const [num, name] = s.label.split('. ');
            return (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={active}
                title={s.label}
                onClick={() => onSheetChange(s.key)}
                className={`h-8 px-2.5 rounded-[8px] border text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  active ? 'bg-[#006cee] border-[#006cee] text-white' : 'bg-white border-[#d8e3ef] text-[#20446c] hover:bg-[#eef5ff]'
                }`}
              >
                <span className={active ? 'text-white/80' : 'text-[#476885]'}>{num}.</span> {name.split('_')[0]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
