'use client';

import React from 'react';
import { BarChart3, CheckSquare, TableProperties, Users } from 'lucide-react';
import type { OverviewSubTab } from './analytics-aggregate';

const TABS: Array<{
  key: OverviewSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  unitHide?: boolean;
}> = [
  { key: 'staff', label: 'Nhân lực & vị trí việc làm', icon: Users },
  { key: 'workload', label: 'Khối lượng & chuyển đổi số (B1–B2)', icon: BarChart3 },
  { key: 'progress', label: 'Tiến độ, phiếu & kiểm tra chéo', icon: CheckSquare },
  { key: 'ranking', label: 'Bảng tổng hợp đơn vị', icon: TableProperties, unitHide: true }
];

/** Thanh chuyển chuyên đề ở nửa dưới chế độ Tổng quan — gạch chân chuẩn HCM-UTE #FD8C73. */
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
    <div role="tablist" aria-label="Chuyên đề phân tích chi tiết" className="flex items-center gap-1 sm:gap-2 border-b border-[#e2e8f0] overflow-x-auto pt-1">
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
            className={`px-3 py-2.5 text-[12.5px] sm:text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer border-b-[1.8px] transition-colors ${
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
