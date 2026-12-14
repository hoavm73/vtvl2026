'use client';

import React, { useState } from 'react';
import { X, Upload, FileDown, AlertTriangle, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { ExcelSheetKey, GenericGridRow } from './excel-grid-types';
import {
  EVAL_IMPORT_SHEET_KEYS,
  EVAL_SHEET_LABELS,
  EvalImportSheetKey,
  EvalSheetsImportResult,
  downloadEvalSheetsTemplateExcel,
  parseEvalSheetsExcelBuffer
} from '@/services/workbooks/eval-sheets-excel-service';

interface EvalSheetsImportModalProps {
  isOpen: boolean;
  unitCode: string;
  unitNameVi: string;
  activeSheet: ExcelSheetKey;
  workbookData: Record<ExcelSheetKey, GenericGridRow[]>;
  isSaving: boolean;
  onClose: () => void;
  onConfirmImport: (selectedRows: Partial<Record<EvalImportSheetKey, GenericGridRow[]>>) => Promise<boolean>;
}

export function EvalSheetsImportModal({
  isOpen, unitCode, unitNameVi, activeSheet, workbookData, isSaving, onClose, onConfirmImport
}: EvalSheetsImportModalProps) {
  const [parsed, setParsed] = useState<EvalSheetsImportResult | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<EvalImportSheetKey>>(new Set());
  const [fileName, setFileName] = useState('');

  if (!isOpen) return null;

  const activeEvalKey: EvalImportSheetKey | null =
    EVAL_IMPORT_SHEET_KEYS.includes(activeSheet as EvalImportSheetKey) ? (activeSheet as EvalImportSheetKey) : null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const res = parseEvalSheetsExcelBuffer(buf, unitCode, workbookData.C1 || []);
      setParsed(res);
      const validDetected = res.detectedSheets.filter((k) => (res.sheets[k]?.errors.length || 0) === 0 && (res.sheets[k]?.rows.length || 0) > 0);
      setSelectedKeys(new Set(validDetected));
    } catch {
      setParsed({ ok: false, detectedSheets: [], sheets: {}, errors: ['Không thể đọc tệp Excel. Vui lòng kiểm tra định dạng .xlsx.'] });
      setSelectedKeys(new Set());
    }
    e.target.value = '';
  };

  const toggleKey = (key: EvalImportSheetKey) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectedErrors = parsed
    ? Array.from(selectedKeys).flatMap((k) => parsed.sheets[k]?.errors || [])
    : [];
  const canConfirm = Boolean(parsed && selectedKeys.size > 0 && selectedErrors.length === 0 && !isSaving);

  const handleConfirm = async () => {
    if (!parsed || !canConfirm) return;
    const payload: Partial<Record<EvalImportSheetKey, GenericGridRow[]>> = {};
    for (const k of EVAL_IMPORT_SHEET_KEYS) {
      if (selectedKeys.has(k) && parsed.sheets[k]) payload[k] = parsed.sheets[k]!.rows;
    }
    const ok = await onConfirmImport(payload);
    if (ok) {
      setParsed(null);
      setSelectedKeys(new Set());
      setFileName('');
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[120] bg-[#004776]/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#cbd5e1] shadow-xl w-full max-w-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#e2e8f0] flex items-center justify-between bg-[#f8fafc]">
          <h3 className="text-sm font-bold text-[#004776]">Nhập Excel tự động Biểu C1 · C2 · C3 · Dự báo 5 năm · D2</h3>
          <button type="button" onClick={onClose} className="p-1 text-[#476885] hover:text-[#004776] cursor-pointer"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-5 space-y-3.5 text-xs text-[#004776] max-h-[75vh] overflow-y-auto">
          <div className="rounded-xl p-3 bg-[#e3f5ec]/70 border border-[#a3e2c3] flex items-start gap-2.5 text-[#13653f]">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-bold">Tách biệt 100% trường tự nhập và trường hệ thống tự sinh</div>
              <p className="leading-relaxed">Hệ thống chỉ đọc các cột người dùng nhập; toàn bộ cột công thức (Tên VTVL, Nhóm/Ngạch, Giờ chuẩn PP2, Giờ B1/B2/Ròng, Người quy đổi, Người C3, Người cần bố trí năm, Người có thể bố trí từ D1, Cảnh báo…) được bỏ qua khi đọc tệp và do hệ thống tự động tính toán lại.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#eef5ff] border border-[#bfe0fa] rounded-xl p-3">
            <span>Tải tệp mẫu chuẩn (đã chừa trống cột tự sinh) của đơn vị <strong>{unitCode}</strong>:</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {activeEvalKey && (
                <button type="button" onClick={() => downloadEvalSheetsTemplateExcel(unitCode, unitNameVi, workbookData, activeEvalKey)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#0072BC]/35 font-semibold text-[#0072BC] hover:bg-[#f4f9ff] cursor-pointer">
                  <FileDown className="w-3.5 h-3.5" /> Mẫu {EVAL_SHEET_LABELS[activeEvalKey]}
                </button>
              )}
              <button type="button" onClick={() => downloadEvalSheetsTemplateExcel(unitCode, unitNameVi, workbookData, 'ALL')} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0072BC] text-white font-semibold hover:bg-[#005e9c] cursor-pointer">
                <FileDown className="w-3.5 h-3.5" /> Mẫu gộp 5 biểu (C1–D2)
              </button>
            </div>
          </div>

          <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-[#cbd5e1] hover:border-[#006cee] rounded-xl p-4 cursor-pointer bg-[#f8fafc]">
            <Upload className="w-6 h-6 text-[#0072BC]" />
            <span className="font-semibold text-center">{fileName || 'Chọn tệp Excel (.xlsx) chứa 1 hoặc cả 5 biểu C1, C2, C3, DU_BAO_5_NAM, D2_PhuongAn'}</span>
            <input type="file" accept=".xlsx,.xls" onChange={handleFileChange} className="hidden" />
          </label>

          {parsed && parsed.detectedSheets.length > 0 && (
            <div className="space-y-2">
              <div className="font-bold text-[#004776]">Chọn các biểu muốn cập nhật từ tệp ({selectedKeys.size}/{parsed.detectedSheets.length} biểu):</div>
              <div className="space-y-1.5">
                {parsed.detectedSheets.map((k) => {
                  const s = parsed.sheets[k]!;
                  const hasErr = s.errors.length > 0;
                  const checked = selectedKeys.has(k);
                  return (
                    <label key={k} className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer ${hasErr ? 'bg-[#fdeceb]/60 border-[#f8b4af]' : checked ? 'bg-[#eef5ff] border-[#93c5fd]' : 'bg-white border-[#e2e8f0]'}`}>
                      <div className="flex items-center gap-2 min-w-0">
                        <input type="checkbox" checked={checked} disabled={hasErr || s.rows.length === 0} onChange={() => toggleKey(k)} />
                        <span className="font-bold">{EVAL_SHEET_LABELS[k]}</span>
                        <span className="text-[#476885] truncate">({s.rows.length} dòng nhập)</span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ${hasErr ? 'bg-[#fdeceb] text-[#b42318]' : 'bg-emerald-50 text-emerald-800'}`}>
                        {hasErr ? `${s.errors.length} lỗi` : s.ignoredAutoColumns.length > 0 ? `Tự tính lại ${s.ignoredAutoColumns.length} cột công thức` : 'Hợp lệ'}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {parsed && parsed.errors.length > 0 && (
            <div className="rounded-xl p-3 border bg-[#fdeceb] border-[#f8b4af] text-[#b42318] space-y-1">
              <div className="flex items-center gap-1.5 font-bold"><AlertTriangle className="w-4 h-4 shrink-0" /> Phát hiện {parsed.errors.length} lỗi dữ liệu cần kiểm tra:</div>
              <ul className="list-disc pl-5 max-h-32 overflow-y-auto space-y-0.5">{parsed.errors.slice(0, 12).map((er, i) => <li key={i}>{er}</li>)}</ul>
            </div>
          )}

          {parsed && parsed.errors.length === 0 && selectedKeys.size > 0 && (
            <div className="rounded-xl p-2.5 border bg-emerald-50 border-emerald-200 text-emerald-900 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Dữ liệu đầu vào hợp lệ — sẵn sàng cập nhật {selectedKeys.size} biểu và tự động đồng bộ công thức toàn bộ hồ sơ.</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#e2e8f0] bg-[#f8fafc] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-xl border border-[#cbd5e1] bg-white text-xs font-semibold text-[#004776] cursor-pointer">Hủy</button>
          <button type="button" disabled={!canConfirm} onClick={handleConfirm} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#006cee] hover:bg-[#0058c4] text-white text-xs font-bold disabled:opacity-50 cursor-pointer">
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isSaving ? 'Đang đồng bộ...' : `Xác nhận nhập (${selectedKeys.size} biểu)`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
