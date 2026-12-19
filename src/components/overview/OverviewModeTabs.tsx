'use client';

import React from 'react';
import Link from 'next/link';
import { BarChart3, LayoutDashboard, PieChart } from 'lucide-react';

type HomeTab = 'overview' | 'unit-monitor';

const tabCls = (active: boolean) =>
  `h-9 px-3.5 sm:px-4 rounded-[8px] text-xs sm:text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006cee] focus-visible:ring-offset-1 ${
    active ? 'bg-white text-[#004776]' : 'text-[#20446c] hover:text-[#004776]'
  }`;

/** Thanh chuyển chế độ xem trên trang Tổng quan (dành cho Ban Giám hiệu, TCNS & Admin). */
export function OverviewModeTabs({ activeTab, onSwitch }: { activeTab: HomeTab; onSwitch: (t: HomeTab) => void }) {
  return (
    <div role="tablist" aria-label="Chế độ xem tổng quan" className="inline-flex flex-wrap items-center gap-1 bg-[#e9f0f8] p-1 rounded-[10px]">
      <button type="button" role="tab" aria-selected={activeTab === 'overview'} onClick={() => onSwitch('overview')} className={tabCls(activeTab === 'overview')}>
        <LayoutDashboard className="w-4 h-4 stroke-[2] shrink-0" />
        <span>Tổng quan toàn trường</span>
      </button>
      <Link href="/thong-ke-dieu-hanh" role="tab" aria-selected={false} className={tabCls(false)}>
        <PieChart className="w-4 h-4 stroke-[2] shrink-0" />
        <span>Thống kê điều hành</span>
      </Link>
      <button type="button" role="tab" aria-selected={activeTab === 'unit-monitor'} onClick={() => onSwitch('unit-monitor')} className={tabCls(activeTab === 'unit-monitor')}>
        <BarChart3 className="w-4 h-4 stroke-[2] shrink-0" />
        <span>Theo dõi đơn vị</span>
      </button>
    </div>
  );
}
