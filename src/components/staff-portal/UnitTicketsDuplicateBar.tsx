'use client';

import React from 'react';
import { Copy, CheckCircle2, X, LayoutList, ListTree } from 'lucide-react';
import type { DuplicateSimilarityThreshold } from '@/services/tickets/ticket-duplicate-helpers';
import type { UnitTicketsViewMode } from './UnitTicketsMissionView';

interface UnitTicketsDuplicateBarProps {
  viewMode: UnitTicketsViewMode;
  onViewModeChange: (next: UnitTicketsViewMode) => void;
  missionCount: number;
  taskCount: number;
  duplicateTicketCount: number;
  duplicateGroupCount: number;
  exactTicketCount: number;
  similarTicketCount: number;
  threshold: DuplicateSimilarityThreshold;
  duplicateOnly: boolean;
  onChangeThreshold: (next: DuplicateSimilarityThreshold) => void;
  onToggleDuplicateOnly: () => void;
}

export function UnitTicketsDuplicateBar({
  viewMode,
  onViewModeChange,
  missionCount,
  taskCount,
  duplicateTicketCount,
  duplicateGroupCount,
  exactTicketCount,
  similarTicketCount,
  threshold,
  duplicateOnly,
  onChangeThreshold,
  onToggleDuplicateOnly
}: UnitTicketsDuplicateBarProps) {
  const modeBtn = (active: boolean) =>
    `inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
      active ? 'bg-[#006cee] text-white' : 'bg-white text-[#004776] hover:bg-[#eef5ff]'
    }`;

  const dupTooltip = duplicateOnly
    ? 'Đang gom nhóm phiếu trùng/tương đồng (Tên CV 70% + Sản phẩm đầu ra 30%) để kiểm tra và hủy duyệt bản dư'
    : 'Xét Tên công việc (70%) + Sản phẩm đầu ra (30%) — bấm để gom nhóm và hủy duyệt bản dư';

  return (
    <div
      className={`px-3 py-2 border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2 text-xs ${
        duplicateOnly ? 'bg-[#fff8eb]' : 'bg-[#f8fbff]'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <div
          className="inline-flex rounded-lg border border-[#cbd5e1] overflow-hidden shrink-0"
          role="group"
          aria-label="Chế độ hiển thị phiếu"
        >
          <button
            type="button"
            onClick={() => onViewModeChange('list')}
            className={modeBtn(viewMode === 'list')}
            aria-pressed={viewMode === 'list'}
          >
            <LayoutList className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Danh sách</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('mission')}
            className={`${modeBtn(viewMode === 'mission')} border-l border-[#cbd5e1]`}
            aria-pressed={viewMode === 'mission'}
          >
            <ListTree className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Theo nhiệm vụ</span>
          </button>
        </div>

        <span className="hidden sm:inline-block h-5 w-px bg-[#cbd5e1] shrink-0" aria-hidden="true" />

        {duplicateTicketCount === 0 && !duplicateOnly ? (
          <span
            title={`Không phát hiện phiếu trùng/tương đồng Tên công việc (70%) + Sản phẩm đầu ra (30%) ở ngưỡng ≥ ${threshold}% trong bộ lọc hiện tại`}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white border border-[#e2e8f0] text-[#20446c] font-medium whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#008f5d] shrink-0" aria-hidden="true" />
            <span>Không trùng (0)</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={onToggleDuplicateOnly}
            title={dupTooltip}
            className={`h-8 px-2.5 rounded-lg font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              duplicateOnly
                ? 'bg-[#006cee] text-white border-[#006cee]'
                : 'bg-[#fef3c7] text-[#92400e] border-[#fcd34d] hover:bg-[#fde68a]'
            }`}
          >
            <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              Lọc trùng ({duplicateTicketCount} phiếu · {duplicateGroupCount} nhóm)
            </span>
          </button>
        )}

        <select
          aria-label="Ngưỡng phần trăm trùng hoặc tương đồng tên công việc"
          value={threshold}
          onChange={(e) => onChangeThreshold(Number(e.target.value) as DuplicateSimilarityThreshold)}
          className="h-8 px-2 rounded-lg border border-[#cbd5e1] bg-white text-xs font-semibold text-[#004776] outline-none focus:border-[#006cee] cursor-pointer"
        >
          <option value={100}>Trùng 100%</option>
          <option value={85}>Tương đồng ≥ 85%</option>
          <option value={75}>Tương đồng ≥ 75%</option>
          <option value={65}>Tương đồng ≥ 65%</option>
        </select>

        {duplicateTicketCount > 0 && (
          <span
            title={dupTooltip}
            className="hidden xl:inline text-[11.5px] text-[#20446c] whitespace-nowrap tabular-nums"
          >
            {exactTicketCount > 0 && (
              <strong className="text-[#b42318]">{exactTicketCount} trùng 100%</strong>
            )}
            {exactTicketCount > 0 && similarTicketCount > 0 && ' · '}
            {similarTicketCount > 0 && (
              <strong className="text-[#92400e]">{similarTicketCount} tương đồng</strong>
            )}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 ml-auto shrink-0">
        {duplicateOnly && (
          <button
            type="button"
            onClick={onToggleDuplicateOnly}
            className="h-7 px-2 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-[11.5px] font-semibold text-[#004776] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <X className="w-3 h-3" aria-hidden="true" />
            <span>Tắt lọc</span>
          </button>
        )}
        <span className="tabular-nums text-[#20446c] whitespace-nowrap">
          <strong className="text-[#004776]">{missionCount}</strong> nhiệm vụ ·{' '}
          <strong className="text-[#004776]">{taskCount}</strong> công việc
        </span>
      </div>
    </div>
  );
}
