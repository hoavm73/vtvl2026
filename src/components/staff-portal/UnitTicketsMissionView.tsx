'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, ArrowUpDown, Plus, CheckSquare, Square } from 'lucide-react';
import { StaffWorkTicket } from '@/types/staff-ticket';
import { getEffectiveTicketValues } from '@/services/tickets/leader-adjustment-helpers';
import { MissionSummary, NO_MISSION_CODE, compareMissionCodes } from '@/services/tickets/ticket-mission-helpers';
import { MissionReorderPanel } from './MissionReorderPanel';

export type UnitTicketsViewMode = 'list' | 'mission';

interface UnitTicketsMissionViewProps {
  summaries: MissionSummary[];
  tickets: StaffWorkTicket[];
  renderCard: (ticket: StaffWorkTicket) => React.ReactNode;
  selectedIds?: Set<string>;
  onToggleSelectMission?: (ticketIds: string[]) => void;
  /** Cho phép sắp xếp (Lãnh đạo/Admin, đang xem đủ công việc không lọc). */
  canReorder?: boolean;
  onSaveOrder?: (missionCode: string, unitCode: string, orderedIds: string[]) => Promise<boolean>;
}

export function UnitTicketsMissionView({ summaries, tickets, renderCard, selectedIds, onToggleSelectMission, canReorder, onSaveOrder }: UnitTicketsMissionViewProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [reordering, setReordering] = useState<string | null>(null);

  const ticketsByMission = useMemo(() => {
    const map = new Map<string, StaffWorkTicket[]>();
    for (const t of tickets) {
      const code = String(getEffectiveTicketValues(t).maNhiemVu || '').trim().toUpperCase() || NO_MISSION_CODE;
      const arr = map.get(code);
      if (arr) arr.push(t);
      else map.set(code, [t]);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => (a.sortOrder ?? 1e9) - (b.sortOrder ?? 1e9) || compareMissionCodes(a.maCongViec || '', b.maCongViec || ''));
    }
    return map;
  }, [tickets]);

  const maxHours = Math.max(1, ...summaries.map((s) => s.hours));
  const withTasks = summaries.filter((s) => s.count > 0);
  const allOpen = withTasks.length > 0 && withTasks.every((s) => expanded.has(s.code));

  const toggle = (code: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });

  if (summaries.length === 0) {
    return <div className="p-6 text-center text-xs text-[#20446c]">Không có nhiệm vụ phù hợp điều kiện lọc.</div>;
  }

  return (
    <div>
      <div className="px-4 py-2 bg-[#f8fafc] border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#20446c]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#00b87a]" />Đã duyệt</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#f59e0b]" />Chờ duyệt / bổ sung</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-[#94a3b8]" />Nháp</span>
          <span>· Độ dài thanh theo tổng giờ/năm</span>
        </div>
        <button type="button" onClick={() => setExpanded(allOpen ? new Set() : new Set(withTasks.map((s) => s.code)))} className="h-7 px-2.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] font-semibold text-[#004776] cursor-pointer">
          {allOpen ? 'Thu gọn tất cả' : 'Mở tất cả'}
        </button>
      </div>

      <div className="divide-y divide-[#eef3f8]">
        {summaries.map((s) => {
          const open = expanded.has(s.code);
          const widthPct = Math.max(s.count > 0 ? 3 : 0, Math.round((s.hours / maxHours) * 100));
          const seg = (n: number) => (s.count > 0 ? `${(n / s.count) * 100}%` : '0%');
          const items = ticketsByMission.get(s.code) || [];
          return (
            <div key={s.code} className={s.isEmpty ? 'bg-[#fef2f2]/80 border-l-[3px] border-l-[#f4212e]/75' : ''}>
              <button
                type="button"
                onClick={() => toggle(s.code)}
                aria-expanded={open}
                className={`w-full text-left px-4 py-3 grid grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-2 lg:gap-4 items-center cursor-pointer ${s.isEmpty ? 'hover:bg-[#fdeceb]/90' : 'hover:bg-[#f8fbff]'}`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  {open ? <ChevronDown className={`w-4 h-4 shrink-0 mt-0.5 ${s.isEmpty ? 'text-[#b42318]' : 'text-[#006cee]'}`} /> : <ChevronRight className={`w-4 h-4 shrink-0 mt-0.5 ${s.isEmpty ? 'text-[#b42318]' : 'text-[#006cee]'}`} />}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`text-xs font-mono font-bold ${s.isEmpty ? 'text-[#b42318]' : 'text-[#006cee]'}`}>{s.code === NO_MISSION_CODE ? 'Chưa gắn nhiệm vụ' : s.code}</span>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${s.isEmpty ? 'bg-[#fdeceb] text-[#b42318] border border-[#f5c2c7]' : 'bg-[#eef5ff] text-[#004776]'}`}>{s.count} việc</span>
                      {s.isEmpty && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#fdeceb] text-[#b42318] border border-[#f5c2c7]">Chưa có công việc</span>}
                    </div>
                    <div className="text-[13px] text-[#004776] leading-snug mt-0.5">{s.name || '—'}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex-1 h-3 rounded-full bg-[#eef2f7] overflow-hidden">
                    <div className="h-full flex" style={{ width: `${widthPct}%` }}>
                      <div className="h-full bg-[#00b87a]" style={{ width: seg(s.approved) }} />
                      <div className="h-full bg-[#f59e0b]" style={{ width: seg(s.pending) }} />
                      <div className="h-full bg-[#94a3b8]" style={{ width: seg(s.draft) }} />
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[#004776] tabular-nums w-24 text-right">{s.hours.toLocaleString('vi-VN')} giờ</span>
                </div>
              </button>
              {open && reordering !== s.code && (s.code !== NO_MISSION_CODE || (items.length > 1 && canReorder && onSaveOrder)) && (
                <div className="border-t border-[#eef3f8] bg-[#f8fbff] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11.5px] text-[#476885]">
                    {items.length === 0 ? 'Nhiệm vụ này chưa có công việc nào được kê khai.' : `Gồm ${items.length} công việc thuộc nhiệm vụ ${s.code}`}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {items.length > 0 && onToggleSelectMission && (
                      <button
                        type="button"
                        onClick={() => onToggleSelectMission(items.map((t) => t.id))}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-[11.5px] font-semibold text-[#004776] cursor-pointer whitespace-nowrap"
                      >
                        {items.every((t) => selectedIds?.has(t.id)) ? <CheckSquare className="w-3.5 h-3.5 text-[#006cee]" /> : <Square className="w-3.5 h-3.5 text-[#476885]" />}
                        <span>{items.every((t) => selectedIds?.has(t.id)) ? `Bỏ chọn NV (${items.length})` : `Chọn cả NV (${items.length})`}</span>
                      </button>
                    )}
                    {s.code !== NO_MISSION_CODE && (
                      <Link
                        href={`/phieu-cong-viec?tab=create&maNhiemVu=${encodeURIComponent(s.code)}`}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#006cee] hover:bg-[#005ecc] text-white text-[11.5px] font-semibold transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" /><span>Thêm công việc</span>
                      </Link>
                    )}
                    {items.length > 1 && canReorder && onSaveOrder && s.code !== NO_MISSION_CODE && (
                      <button type="button" onClick={() => setReordering(s.code)} className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-[11.5px] font-semibold text-[#004776] cursor-pointer whitespace-nowrap">
                        <ArrowUpDown className="w-3.5 h-3.5 text-[#006cee]" /><span>Sắp xếp thứ tự công việc</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
              {open && reordering === s.code && onSaveOrder && (
                <MissionReorderPanel
                  missionCode={s.code}
                  tickets={items}
                  onSave={(ids) => onSaveOrder(s.code, items[0]?.unitCode || '', ids)}
                  onCancel={() => setReordering(null)}
                />
              )}
              {open && items.length > 0 && reordering !== s.code && (
                <div className="border-t border-[#eef3f8] bg-[#fcfdff] divide-y divide-[#eef3f8] pl-4 sm:pl-6">
                  {items.map((t) => <React.Fragment key={t.id}>{renderCard(t)}</React.Fragment>)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
