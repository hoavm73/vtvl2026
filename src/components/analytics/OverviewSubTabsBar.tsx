'use client';

import React, { useEffect, useRef } from 'react';
import { BarChart3, CalendarRange, CheckSquare, Download, TableProperties, Users } from 'lucide-react';
import type { OverviewSubTab } from './analytics-aggregate';

const TABS: Array<{
  key: OverviewSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  unitHide?: boolean;
}> = [
  { key: 'roadmap', label: 'Lộ trình nhân sự 2026–2031', icon: CalendarRange },
  { key: 'staff', label: 'Nhân lực & VTVL', icon: Users },
  { key: 'workload', label: 'Khối lượng & số hóa (B1–B2)', icon: BarChart3 },
  { key: 'progress', label: 'Tiến độ, phiếu & K1–K6', icon: CheckSquare },
  { key: 'ranking', label: 'Bảng tổng hợp đơn vị', icon: TableProperties, unitHide: true }
];

/** Thanh chuyển 5 chuyên đề đặt ngay đầu Khối phân tích chi tiết — gạch chân chuẩn HCM-UTE #FD8C73. */
export function OverviewSubTabsBar({
  activeTab,
  isSingleUnit,
  onSelectTab,
  onExportExcel,
  onHeightChange
}: {
  activeTab: OverviewSubTab;
  isSingleUnit: boolean;
  onSelectTab: (tab: OverviewSubTab) => void;
  onExportExcel?: () => void;
  onHeightChange?: (h: number) => void;
}) {
  const barRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!onHeightChange || !barRef.current || typeof ResizeObserver === 'undefined') return;
    const measure = () => { if (barRef.current) onHeightChange(barRef.current.offsetHeight); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(barRef.current);
    return () => ro.disconnect();
  }, [onHeightChange]);

  const visibleTabs = TABS.filter((t) => !(isSingleUnit && t.unitHide));
  const activeLabel = TABS.find((t) => t.key === activeTab)?.label || '';
  return (
    <div
      ref={barRef}
      style={{ top: 'var(--bgh-subtabs-top, 117px)' }}
      className="md:sticky z-[18] flex items-center justify-between gap-2 px-3 sm:px-5 py-2 sm:py-0 bg-[#f8fbff]/98 backdrop-blur-xs border-b border-[#dbe4ef] rounded-t-[16px]"
    >
      <div className="sm:hidden flex-1 min-w-0">
        <label htmlFor="bgh-overview-subtab-mobile" className="sr-only">Chọn chuyên đề phân tích chi tiết</label>
        <select
          id="bgh-overview-subtab-mobile"
          value={activeTab}
          onChange={(e) => onSelectTab(e.target.value as OverviewSubTab)}
          className="w-full min-h-[38px] px-2.5 rounded-[8px] border border-[#cbd5e1] bg-white text-xs font-bold text-[#004776]"
        >
          {visibleTabs.map((t) => (
            <option key={t.key} value={t.key}>{t.label}</option>
          ))}
        </select>
      </div>

      <div
        role="tablist"
        aria-label="Chuyên đề phân tích chi tiết"
        className="hidden sm:flex items-center gap-1 sm:gap-2 min-w-0 overflow-x-auto no-scrollbar"
      >
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectTab(t.key)}
              className={`px-3 py-3 text-[12.5px] sm:text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer border-b-[1.8px] transition-colors ${
                active
                  ? 'border-[#FD8C73] text-[#004776] font-bold'
                  : 'border-transparent text-[#476885] hover:text-[#004776]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#006cee]' : 'text-[#64748b]'}`} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {onExportExcel && (
        <button
          type="button"
          onClick={onExportExcel}
          title={`Xuất tệp Excel chuyên đề: ${activeLabel}`}
          className="min-h-[38px] sm:min-h-0 sm:h-7 px-2.5 rounded-[7px] border border-[#cbd5e1] bg-white hover:bg-[#eef6ff] hover:border-[#006cee] text-xs font-semibold text-[#004776] inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
        >
          <Download className="w-3.5 h-3.5 text-[#006cee] shrink-0" />
          <span>Xuất Excel</span>
        </button>
      )}
    </div>
  );
}
