'use client';

import React from 'react';
import { AlertTriangle, Clock, ShieldAlert, TrendingDown } from 'lucide-react';
import type { AnalyticsTotals, HotspotFilter } from './analytics-aggregate';

/** Dải điểm nóng điều hành 1 dòng cho Ban Giám hiệu — bấm chip để mở ngay danh sách đơn vị cần lưu ý. */
export function ExecutiveHotspotsStrip({
  totals,
  activeHotspot,
  onSelectHotspot
}: {
  totals: AnalyticsTotals;
  activeHotspot: HotspotFilter;
  onSelectHotspot: (h: HotspotFilter) => void;
}) {
  const chips: Array<{
    key: Exclude<HotspotFilter, 'all'>;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
    tone: string;
    activeTone: string;
  }> = [
    {
      key: 'not_submitted',
      label: 'Chưa gửi hồ sơ',
      count: totals.notSubmittedUnits,
      icon: Clock,
      tone: 'border-[#cbd5e1] bg-white text-[#004776] hover:bg-[#eef5ff]',
      activeTone: 'border-[#004776] bg-[#004776] text-white'
    },
    {
      key: 'shortage',
      label: 'Thiếu nhân lực so với C3',
      count: totals.shortageUnits,
      icon: TrendingDown,
      tone: 'border-[#f8b4af] bg-[#fff7f7] text-[#b42318] hover:bg-[#fdeceb]',
      activeTone: 'border-[#ED1C24] bg-[#ED1C24] text-white'
    },
    {
      key: 'errors',
      label: 'Còn cảnh báo / lỗi K1–K6',
      count: totals.errorUnits,
      icon: ShieldAlert,
      tone: 'border-[#f9d28b] bg-[#fffaf0] text-[#8f4f00] hover:bg-[#fff3d6]',
      activeTone: 'border-[#f99c00] bg-[#f99c00] text-white'
    },
    {
      key: 'backlog',
      label: 'Có phiếu tồn đọng chờ xử lý',
      count: totals.backlogUnits,
      icon: AlertTriangle,
      tone: 'border-[#bdd6f7] bg-[#f4f9ff] text-[#006cee] hover:bg-[#e6f0ff]',
      activeTone: 'border-[#006cee] bg-[#006cee] text-white'
    }
  ];

  return (
    <div className="flex flex-wrap items-center gap-2 text-[12px]">
      <span className="font-bold text-[#476885] mr-0.5">Điểm nóng điều hành:</span>
      {chips.map((c) => {
        const Icon = c.icon;
        const active = activeHotspot === c.key;
        return (
          <button
            key={c.key}
            type="button"
            onClick={() => onSelectHotspot(active ? 'all' : c.key)}
            className={`h-8 px-3 rounded-full border font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              active ? c.activeTone : c.tone
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{c.label}:</span>
            <strong className="tabular-nums">{c.count}</strong>
            <span className={active ? 'text-white/85' : 'opacity-75'}>đơn vị</span>
          </button>
        );
      })}
      {activeHotspot !== 'all' && (
        <button
          type="button"
          onClick={() => onSelectHotspot('all')}
          className="text-[11.5px] font-semibold text-[#006cee] hover:underline cursor-pointer ml-1"
        >
          Bỏ lọc điểm nóng
        </button>
      )}
    </div>
  );
}
