'use client';

import React from 'react';
import type { AnalyticsTotals, HotspotFilter } from './analytics-aggregate';

/** Cụm chỉ báo điểm nóng dạng chấm màu tối giản (không dùng dải nút viên thuốc nhiều màu). */
export function ExecutiveHotspotsStrip({
  totals,
  activeHotspot,
  onSelectHotspot
}: {
  totals: AnalyticsTotals;
  activeHotspot: HotspotFilter;
  onSelectHotspot: (h: HotspotFilter) => void;
}) {
  const items: Array<{
    key: Exclude<HotspotFilter, 'all'>;
    label: string;
    count: number;
    dot: string;
  }> = [
    { key: 'not_submitted', label: 'Chưa gửi', count: totals.notSubmittedUnits, dot: '#94a3b8' },
    { key: 'shortage', label: 'Thiếu nhân lực', count: totals.shortageUnits, dot: '#ED1C24' },
    { key: 'errors', label: 'Có cảnh báo K1–K6', count: totals.errorUnits, dot: '#f99c00' },
    { key: 'backlog', label: 'Chờ duyệt phiếu', count: totals.backlogUnits, dot: '#006cee' }
  ];

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px]">
      {items.map((it) => {
        const active = activeHotspot === it.key;
        return (
          <button
            key={it.key}
            type="button"
            onClick={() => onSelectHotspot(active ? 'all' : it.key)}
            title={`Bấm để lọc ${it.count} đơn vị: ${it.label}`}
            className={`inline-flex items-center gap-1.5 py-0.5 px-2 rounded-md cursor-pointer transition-colors ${
              active
                ? 'bg-[#eef5ff] text-[#006cee] font-bold ring-1 ring-[#006cee]/30'
                : 'text-[#476885] hover:text-[#004776] hover:bg-[#f1f6fc]'
            }`}
          >
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: it.dot }} />
            <span>{it.label}:</span>
            <strong className="text-[#004776] tabular-nums">{it.count}</strong>
          </button>
        );
      })}
      {activeHotspot !== 'all' && (
        <button
          type="button"
          onClick={() => onSelectHotspot('all')}
          className="text-[11.5px] font-semibold text-[#006cee] hover:underline cursor-pointer"
        >
          Bỏ lọc
        </button>
      )}
    </div>
  );
}
