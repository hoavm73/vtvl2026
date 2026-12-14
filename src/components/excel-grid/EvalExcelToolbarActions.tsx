'use client';

import React from 'react';
import { FileDown, Upload } from 'lucide-react';
import { EVAL_SHEET_LABELS, EvalImportSheetKey } from '@/services/workbooks/eval-sheets-excel-service';

interface EvalExcelToolbarActionsProps {
  sheetKey: EvalImportSheetKey;
  canImport: boolean;
  onDownloadCurrentTemplate: () => void;
  onDownloadAllTemplate: () => void;
  onOpenImport: () => void;
}

export function EvalExcelToolbarActions({
  sheetKey,
  canImport,
  onDownloadCurrentTemplate,
  onDownloadAllTemplate,
  onOpenImport
}: EvalExcelToolbarActionsProps) {
  const shortLabel = EVAL_SHEET_LABELS[sheetKey];
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={onDownloadCurrentTemplate}
        className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-semibold text-[#004776] bg-white hover:bg-[#f4f7fb] border border-[#cbd5e1] rounded-xl cursor-pointer transition-colors"
        title={`Tải tệp mẫu chỉ cột nhập của ${shortLabel} (đã chừa trống cột tự sinh)`}
      >
        <FileDown className="w-3.5 h-3.5 shrink-0 text-[#0072BC]" />
        <span>Tải mẫu {sheetKey === 'DU_BAO' ? 'Dự báo' : sheetKey}</span>
      </button>
      <button
        type="button"
        onClick={onDownloadAllTemplate}
        className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-semibold text-[#004776] bg-white hover:bg-[#f4f7fb] border border-[#cbd5e1] rounded-xl cursor-pointer transition-colors"
        title="Tải tệp mẫu gộp cả 5 biểu C1, C2, C3, DU_BAO_5_NAM, D2_PhuongAn (chỉ cột nhập)"
      >
        <FileDown className="w-3.5 h-3.5 shrink-0 text-[#13653f]" />
        <span>Mẫu gộp C1–D2</span>
      </button>
      {canImport && (
        <button
          type="button"
          onClick={onOpenImport}
          className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-semibold text-[#004776] bg-[#eef5ff] hover:bg-[#dfeeff] border border-[#0072BC]/35 rounded-xl cursor-pointer transition-colors"
          title="Nhập tự động 1 biểu hoặc cả 5 biểu C1, C2, C3, DU_BAO_5_NAM, D2_PhuongAn từ tệp Excel (.xlsx)"
        >
          <Upload className="w-3.5 h-3.5 shrink-0 text-[#0072BC]" />
          <span>Nhập Excel (C1–D2)</span>
        </button>
      )}
    </div>
  );
}
