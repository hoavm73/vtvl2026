'use client';

import React, { useState, useEffect } from 'react';
import { X, FileDown, FileText } from 'lucide-react';
import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { ModalPortal } from '@/components/ui/ModalPortal';
import {
  ExplanatoryReportNarratives,
  buildExplanatoryReportDefaults,
  computeExplanatoryMetrics,
  exportExplanatoryReportDocx
} from '@/services/dossier-export/explanatory-report-docx';

interface ExplanatoryReportModalProps {
  isOpen: boolean;
  unitCode: string;
  unitNameVi: string;
  data: Partial<Record<ExcelSheetKey, GenericGridRow[]>>;
  onClose: () => void;
}

const FIELDS: Array<{ key: keyof ExplanatoryReportNarratives; label: string; rows: number }> = [
  { key: 'mainFunction', label: 'I.1. Chức năng chính của đơn vị', rows: 2 },
  { key: 'keyChanges', label: 'II.2. Những nội dung thay đổi chủ yếu', rows: 2 },
  { key: 'needBasis', label: 'III.1. Cơ sở xác định nhu cầu nhân lực', rows: 2 },
  { key: 'gapExplanation', label: 'III.2. Giải trình chênh lệch và các trường hợp đặc thù', rows: 3 },
  { key: 'forecastPlan', label: 'IV.2. Thuyết minh và đề xuất phương án 2027–2031', rows: 3 },
  { key: 'recommendations', label: 'V.1. Kiến nghị, đề xuất', rows: 2 }
];

export function ExplanatoryReportModal({
  isOpen,
  unitCode,
  unitNameVi,
  data,
  onClose
}: ExplanatoryReportModalProps) {
  const [narratives, setNarratives] = useState<ExplanatoryReportNarratives>(() =>
    buildExplanatoryReportDefaults(unitNameVi, data)
  );
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (isOpen) setNarratives(buildExplanatoryReportDefaults(unitNameVi, data));
  }, [isOpen, unitNameVi, data]);

  if (!isOpen) return null;
  const metrics = computeExplanatoryMetrics(data);

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportExplanatoryReportDocx({ unitCode, unitNameVi, data, narratives });
      onClose();
    } finally {
      setExporting(false);
    }
  };

  return (
    <ModalPortal>
      <div role="dialog" aria-modal="true" className="fixed inset-0 z-[120] bg-[#004776]/40 backdrop-blur-xs flex items-center justify-center p-3" onClick={onClose}>
        <div className="w-[96vw] max-w-3xl max-h-[90vh] bg-white rounded-2xl border border-[#cbd5e1] shadow-2xl flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
          <div className="px-5 py-3.5 border-b border-[#e2e8f0] bg-[#f8fafc] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4.5 h-4.5 text-[#0072BC] shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#004776] truncate">Soạn & Xuất Báo cáo thuyết minh ({unitCode})</h3>
                <p className="text-[11px] text-[#476885] truncate">Số liệu tổng hợp được lấy tự động từ Bộ biểu (chỉ đọc, không sửa dữ liệu bảng).</p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-[#476885] hover:bg-[#e2e8f0]/60 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>

          <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs text-[#004776]">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-[#f5f9ff] border border-[#d8e7f8]">
              <div><span className="text-[#476885]">Nhiệm vụ (A1):</span> <strong className="tabular-nums">{metrics.missionCount}</strong></div>
              <div><span className="text-[#476885]">Công việc (A2):</span> <strong className="tabular-nums">{metrics.taskCount}</strong></div>
              <div><span className="text-[#476885]">VTVL (C1):</span> <strong className="tabular-nums">{metrics.vtvlCount}</strong></div>
              <div><span className="text-[#476885]">Nhân lực 30/9 (D1):</span> <strong className="tabular-nums">{metrics.currentStaffCount} người</strong></div>
              <div><span className="text-[#476885]">Nhu cầu (C3):</span> <strong className="tabular-nums">{metrics.neededStaffCount} người</strong></div>
              <div><span className="text-[#476885]">Chênh lệch:</span> <strong>{metrics.gapText}</strong></div>
            </div>

            {FIELDS.map((f) => (
              <div key={f.key} className="space-y-1">
                <label className="block font-semibold text-[#004776]">{f.label}</label>
                <textarea
                  rows={f.rows}
                  value={narratives[f.key]}
                  onChange={(e) => setNarratives((prev) => ({ ...prev, [f.key]: e.target.value }))}
                  className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 text-xs leading-relaxed text-[#004776] focus:outline-none focus:border-[#006cee]"
                />
              </div>
            ))}
          </div>

          <div className="px-5 py-3 border-t border-[#e2e8f0] bg-[#f8fafc] flex items-center justify-end gap-2">
            <button type="button" onClick={onClose} className="h-9 px-3.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#f1f5f9] text-xs font-semibold text-[#004776] cursor-pointer">Đóng</button>
            <button type="button" onClick={() => void handleExport()} disabled={exporting} className="h-9 px-4 rounded-lg bg-[#006cee] hover:bg-[#0058c4] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
              <FileDown className="w-3.5 h-3.5" />
              <span>{exporting ? 'Đang tạo file…' : 'Xuất Báo cáo thuyết minh (.docx)'}</span>
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
