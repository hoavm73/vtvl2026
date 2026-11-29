'use client';

import React from 'react';
import { Download, FileDown, Upload } from 'lucide-react';

interface D1ExcelToolbarActionsProps {
  canImport: boolean;
  onDownloadTemplate: () => void;
  onExportD1: () => void;
  onOpenImport: () => void;
}

export function D1ExcelToolbarActions({
  canImport,
  onDownloadTemplate,
  onExportD1,
  onOpenImport
}: D1ExcelToolbarActionsProps) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={onDownloadTemplate}
        className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-semibold text-[#004776] bg-white hover:bg-[#f4f7fb] border border-[#cbd5e1] rounded-xl cursor-pointer transition-colors"
        title="Tải tệp mẫu trống Biểu 9. D1_NhanLuc (.xlsx)"
      >
        <FileDown className="w-3.5 h-3.5 shrink-0 text-[#0072BC]" />
        <span>Tải mẫu D1</span>
      </button>
      <button
        type="button"
        onClick={onExportD1}
        className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-semibold text-[#004776] bg-white hover:bg-[#f4f7fb] border border-[#cbd5e1] rounded-xl cursor-pointer transition-colors"
        title="Xuất dữ liệu Biểu 9. D1_NhanLuc hiện tại ra Excel (.xlsx)"
      >
        <Download className="w-3.5 h-3.5 shrink-0 text-[#0072BC]" />
        <span>Xuất D1</span>
      </button>
      {canImport && (
        <button
          type="button"
          onClick={onOpenImport}
          className="inline-flex items-center gap-1.5 h-9 px-2.5 text-xs font-semibold text-[#004776] bg-[#eef5ff] hover:bg-[#dfeeff] border border-[#0072BC]/35 rounded-xl cursor-pointer transition-colors"
          title="Nhập nhân lực Biểu D1 từ tệp Excel (.xlsx)"
        >
          <Upload className="w-3.5 h-3.5 shrink-0 text-[#0072BC]" />
          <span>Nhập Excel D1</span>
        </button>
      )}
    </div>
  );
}
