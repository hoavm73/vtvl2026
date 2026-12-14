'use client';

import React from 'react';
import { CheckSquare, Square, CheckCircle2, Loader2, Trash2, X } from 'lucide-react';

interface UnitTicketsBatchActionBarProps {
  totalSelectableCount: number;
  approvableCount: number;
  selectedCount: number;
  selectedApprovableCount: number;
  allSelected: boolean;
  isApproving: boolean;
  isDeleting?: boolean;
  onToggleSelectAll: () => void;
  onSelectOnlyApprovable?: () => void;
  onClearSelection: () => void;
  onBatchApprove?: () => void;
  onBatchDelete?: () => void;
}

export function UnitTicketsBatchActionBar({
  totalSelectableCount,
  approvableCount,
  selectedCount,
  selectedApprovableCount,
  allSelected,
  isApproving,
  isDeleting = false,
  onToggleSelectAll,
  onSelectOnlyApprovable,
  onClearSelection,
  onBatchApprove,
  onBatchDelete
}: UnitTicketsBatchActionBarProps) {
  const busy = isApproving || isDeleting;
  if (totalSelectableCount === 0 && selectedCount === 0) return null;

  return (
    <div className="px-4 sm:px-5 py-2.5 bg-[#f4f8fd] border-b border-[#dbe7f4] flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleSelectAll}
          disabled={busy || totalSelectableCount === 0}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#004776] hover:text-[#006cee] disabled:opacity-50 cursor-pointer"
        >
          {allSelected ? (
            <CheckSquare className="w-4 h-4 text-[#006cee] shrink-0" />
          ) : (
            <Square className="w-4 h-4 text-[#476885] shrink-0" />
          )}
          <span>
            {allSelected
              ? `Bỏ chọn tất cả (${totalSelectableCount} phiếu)`
              : onBatchDelete
                ? `Chọn tất cả đang hiển thị (${totalSelectableCount} phiếu)`
                : `Chọn tất cả (${approvableCount} phiếu chờ duyệt)`}
          </span>
        </button>

        {onBatchDelete && onSelectOnlyApprovable && approvableCount > 0 && approvableCount < totalSelectableCount && (
          <button
            type="button"
            onClick={onSelectOnlyApprovable}
            disabled={busy}
            className="h-7 px-2.5 rounded-lg border border-[#cfe2fc] bg-white hover:bg-[#eef5ff] text-[11.5px] font-semibold text-[#006cee] cursor-pointer disabled:opacity-50"
          >
            Chọn riêng chờ duyệt ({approvableCount})
          </button>
        )}

        {selectedCount > 0 && (
          <span className="text-xs font-bold text-[#004776] bg-white border border-[#cfe2fc] px-2.5 py-0.5 rounded-full tabular-nums">
            Đã chọn {selectedCount} phiếu
          </span>
        )}
      </div>

      {selectedCount > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onClearSelection}
            disabled={busy}
            className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold text-[#20446c] bg-white hover:bg-[#f1f5f9] border border-[#cbd5e1] rounded-lg disabled:opacity-50 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Bỏ chọn</span>
          </button>

          {onBatchApprove && selectedApprovableCount > 0 && (
            <button
              type="button"
              onClick={onBatchApprove}
              disabled={busy}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-bold text-white bg-[#006cee] hover:bg-[#0058c4] rounded-lg shadow-2xs disabled:opacity-60 cursor-pointer transition-colors"
            >
              {isApproving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{isApproving ? `Đang duyệt ${selectedApprovableCount} phiếu...` : `Duyệt ${selectedApprovableCount} phiếu chờ duyệt`}</span>
            </button>
          )}

          {onBatchDelete && (
            <button
              type="button"
              onClick={onBatchDelete}
              disabled={busy}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-2xs disabled:opacity-60 cursor-pointer transition-colors"
            >
              {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              <span>{isDeleting ? `Đang xóa ${selectedCount} phiếu...` : `Xóa ${selectedCount} phiếu đã chọn`}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
