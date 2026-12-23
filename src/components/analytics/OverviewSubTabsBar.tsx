'use client';

import React from 'react';
import { BarChart3, CalendarRange, CheckSquare, TableProperties, Users } from 'lucide-react';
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
  onSelectTab
}: {
  activeTab: OverviewSubTab;
  isSingleUnit: boolean;
  onSelectTab: (tab: OverviewSubTab) => void;
}) {
  const visibleTabs = TABS.filter((t) => !(isSingleUnit && t.unitHide));
  return (
    <div
      role="tablist"
      aria-label="Chuyên đề phân tích chi tiết"
      className="flex items-center gap-1 sm:gap-2 px-3.5 sm:px-5 bg-[#f8fbff] border-b border-[#e8eef5] rounded-t-[16px] overflow-x-auto"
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
  );
}
