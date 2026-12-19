'use client';

import React, { useState } from 'react';
import type { AnalyticsUnitRow } from '@/types/bgh-analytics';
import { HorizontalBarChart, StackedBarList } from './charts/HorizontalBarChart';
import { TICKET_PARTS } from './analytics-aggregate';

type ViewMode = 'backlog' | 'rate' | 'all';

/** Gộp 3 biểu đồ phiếu công việc trùng lặp thành 1 thẻ duy nhất có nút chuyển góc nhìn. */
export function MergedUnitTicketsCard({
  units,
  onSelect
}: {
  units: AnalyticsUnitRow[];
  onSelect: (code: string) => void;
}) {
  const [view, setView] = useState<ViewMode>('backlog');

  const btnCls = (active: boolean) =>
    `h-6 px-2 rounded-[6px] text-[11px] font-semibold cursor-pointer transition-colors ${
      active ? 'bg-[#006cee] text-white' : 'bg-[#eef4fb] text-[#20446c] hover:bg-[#dfeaf8]'
    }`;

  const withTickets = units.filter((u) => u.tickets.total > 0);
  const backlogUnits = [...units]
    .filter((u) => u.tickets.pending + u.tickets.changes > 0)
    .sort((a, b) => (b.tickets.pending + b.tickets.changes) - (a.tickets.pending + a.tickets.changes));

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div role="tablist" aria-label="Góc nhìn phiếu công việc" className="inline-flex items-center gap-1">
          <button type="button" role="tab" aria-selected={view === 'backlog'} onClick={() => setView('backlog')} className={btnCls(view === 'backlog')}>
            Chờ xử lý ({backlogUnits.length})
          </button>
          <button type="button" role="tab" aria-selected={view === 'rate'} onClick={() => setView('rate')} className={btnCls(view === 'rate')}>
            Tỷ lệ duyệt (%)
          </button>
          <button type="button" role="tab" aria-selected={view === 'all'} onClick={() => setView('all')} className={btnCls(view === 'all')}>
            Tổng phiếu ({withTickets.length})
          </button>
        </div>
      </div>

      {view === 'backlog' && (
        <StackedBarList
          onSelect={onSelect}
          rows={backlogUnits.map((u) => ({
            key: u.unitCode,
            label: u.unitCode,
            parts: [
              { label: 'Chờ duyệt', value: u.tickets.pending, color: '#006cee' },
              { label: 'Yêu cầu bổ sung', value: u.tickets.changes, color: '#f99c00' }
            ]
          }))}
        />
      )}

      {view === 'rate' && (
        <HorizontalBarChart
          unit="%"
          color="#00b87a"
          onSelect={onSelect}
          rows={withTickets
            .map((u) => ({
              key: u.unitCode,
              label: u.unitCode,
              value: Math.round((u.tickets.approved / u.tickets.total) * 100),
              hint: `${u.unitNameVi}: ${u.tickets.approved}/${u.tickets.total} phiếu đã duyệt`
            }))
            .sort((a, b) => a.value - b.value)}
        />
      )}

      {view === 'all' && (
        <StackedBarList
          onSelect={onSelect}
          rows={[...withTickets]
            .sort((a, b) => b.tickets.total - a.tickets.total)
            .map((u) => ({
              key: u.unitCode,
              label: u.unitCode,
              parts: TICKET_PARTS.map((p) => ({ label: p.label, color: p.color, value: u.tickets[p.key] }))
            }))}
        />
      )}
    </div>
  );
}
