'use client';

import React from 'react';
import { Copy, CheckCircle2, X } from 'lucide-react';
import type { DuplicateSimilarityThreshold } from '@/services/tickets/ticket-duplicate-helpers';

interface UnitTicketsDuplicateBarProps {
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
  duplicateTicketCount,
  duplicateGroupCount,
  exactTicketCount,
  similarTicketCount,
  threshold,
  duplicateOnly,
  onChangeThreshold,
  onToggleDuplicateOnly
}: UnitTicketsDuplicateBarProps) {
  const thresholdSelect = (
    <select
      aria-label="Ngưỡng phần trăm trùng hoặc tương đồng tên công việc"
      value={threshold}
      onChange={(e) => onChangeThreshold(Number(e.target.value) as DuplicateSimilarityThreshold)}
      className="h-8 px-2.5 rounded-lg border border-[#cbd5e1] bg-white text-xs font-semibold text-[#004776] outline-none focus:border-[#006cee] cursor-pointer"
    >
      <option value={100}>Trùng hệt (100%)</option>
      <option value={85}>Tương đồng ≥ 85%</option>
      <option value={75}>Tương đồng ≥ 75%</option>
      <option value={65}>Tương đồng ≥ 65%</option>
    </select>
  );

  if (duplicateTicketCount === 0 && !duplicateOnly) {
    return (
      <div className="px-3 py-2 bg-[#f8fbff] border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2 text-xs text-[#20446c]">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#008f5d] shrink-0" aria-hidden="true" />
          <span>Không phát hiện phiếu trùng/tương đồng Tên công việc + Sản phẩm đầu ra (ngưỡng ≥ {threshold}%) trong bộ lọc hiện tại.</span>
        </span>
        {thresholdSelect}
      </div>
    );
  }

  return (
    <div
      className={`px-3 py-2 border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2 text-xs ${
        duplicateOnly ? 'bg-[#fff8eb]' : 'bg-[#f8fbff]'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleDuplicateOnly}
          className={`h-8 px-3 rounded-lg font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            duplicateOnly
              ? 'bg-[#006cee] text-white border-[#006cee]'
              : 'bg-[#fef3c7] text-[#92400e] border-[#fcd34d] hover:bg-[#fde68a]'
          }`}
        >
          <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Lọc trùng &amp; tương đồng ({duplicateTicketCount} phiếu · {duplicateGroupCount} nhóm)
          </span>
        </button>
        {thresholdSelect}
        <span className="text-[11.5px] text-[#20446c]">
          {exactTicketCount > 0 && (
            <strong className="text-[#b42318]">{exactTicketCount} trùng 100%</strong>
          )}
          {exactTicketCount > 0 && similarTicketCount > 0 && ' · '}
          {similarTicketCount > 0 && (
            <strong className="text-[#92400e]">{similarTicketCount} tương đồng</strong>
          )}
          {' — '}
          {duplicateOnly
            ? 'đang gom từng nhóm cạnh nhau (xét Tên CV 70% + Sản phẩm 30%) để kiểm tra và bấm Hủy duyệt bản dư.'
            : 'xét Tên CV (70%) + Sản phẩm đầu ra (30%) — bấm để gom nhóm và hủy duyệt bản dư.'}
        </span>
      </div>
      {duplicateOnly && (
        <button
          type="button"
          onClick={onToggleDuplicateOnly}
          className="h-7 px-2.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-[11.5px] font-semibold text-[#004776] inline-flex items-center gap-1 cursor-pointer"
        >
          <X className="w-3 h-3" aria-hidden="true" />
          <span>Tắt lọc trùng</span>
        </button>
      )}
    </div>
  );
}
