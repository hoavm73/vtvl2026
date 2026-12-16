'use client';

import React, { useMemo, useState } from 'react';
import { X, Upload, FileDown, AlertTriangle, CheckCircle2, Loader2, FileSpreadsheet } from 'lucide-react';
import { ModalPortal } from '@/components/ui/ModalPortal';
import { ExcelSheetKey, GenericGridRow } from './excel-grid-types';
import { recalculateGridFormulas } from './excel-grid-formulas';
import { GridRowsImportPreviewTable } from './GridRowsImportPreviewTable';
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
  const [previewTab, setPreviewTab] = useState<EvalImportSheetKey>('C1');
  const [fileName, setFileName] = useState('');

  const activeEvalKey: EvalImportSheetKey | null =
    EVAL_IMPORT_SHEET_KEYS.includes(activeSheet as EvalImportSheetKey) ? (activeSheet as EvalImportSheetKey) : null;

  const selectedPayload = useMemo(() => {
    const out: Partial<Record<EvalImportSheetKey, GenericGridRow[]>> = {};
    if (!parsed) return out;
    for (const k of EVAL_IMPORT_SHEET_KEYS) {
      if (selectedKeys.has(k) && parsed.sheets[k]) out[k] = parsed.sheets[k]!.rows;
    }
    return out;
  }, [parsed, selectedKeys]);

  const previewWorkbook = useMemo(() => {
    if (!parsed || parsed.detectedSheets.length === 0) return null;
    const allParsedPayload: Partial<Record<EvalImportSheetKey, GenericGridRow[]>> = {};
    for (const k of parsed.detectedSheets) {
      if (parsed.sheets[k] && parsed.sheets[k]!.rows.length > 0) {
        allParsedPayload[k] = parsed.sheets[k]!.rows;
      }
    }
    return recalculateGridFormulas({ ...workbookData, ...allParsedPayload, ...selectedPayload }, unitCode, unitNameVi);
  }, [parsed, workbookData, selectedPayload, unitCode, unitNameVi]);

  const currentPreviewRows = useMemo(() => {
    if (!parsed || !previewWorkbook) return [];
    const importedIds = new Set((parsed.sheets[previewTab]?.rows || []).map((r) => String(r.id)));
    const importedCodes = new Set((parsed.sheets[previewTab]?.rows || []).map((r) => `${r.maVtvl}_${r.nam ?? ''}`));
    const full = previewWorkbook[previewTab] || [];
    const filtered = full.filter((r) => importedIds.has(String(r.id)) || importedCodes.has(`${r.maVtvl}_${r.nam ?? ''}`));
    return filtered.length > 0 ? filtered : (parsed.sheets[previewTab]?.rows || []);
  }, [parsed, previewWorkbook, previewTab]);

  if (!isOpen) return null;

  const resetAndClose = () => {
    setParsed(null);
    setSelectedKeys(new Set());
    setFileName('');
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const res = parseEvalSheetsExcelBuffer(buf, unitCode, workbookData.C1 || [], workbookData.A2 || []);
      setParsed(res);
      const validDetected = res.detectedSheets.filter((k) => (res.sheets[k]?.errors.length || 0) === 0 && (res.sheets[k]?.rows.length || 0) > 0);
      setSelectedKeys(new Set(validDetected));
      if (res.detectedSheets.length > 0) {
        setPreviewTab(activeEvalKey && res.detectedSheets.includes(activeEvalKey) ? activeEvalKey : res.detectedSheets[0]);
      }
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

  const selectedErrors = parsed ? Array.from(selectedKeys).flatMap((k) => parsed.sheets[k]?.errors || []) : [];
  const canConfirm = Boolean(parsed && selectedKeys.size > 0 && selectedErrors.length === 0 && !isSaving);
  const totalSelectedRows = Array.from(selectedKeys).reduce((sum, k) => sum + (parsed?.sheets[k]?.rows.length || 0), 0);

  const handleConfirm = async () => {
    if (!canConfirm) return;
    const ok = await onConfirmImport(selectedPayload);
    if (ok) resetAndClose();
  };

  return (
    <ModalPortal>
      <div role="dialog" aria-modal="true" className="fixed inset-0 z-[120] bg-[#004776]/35 backdrop-blur-xs flex items-center justify-center p-3" onClick={resetAndClose}>
        <div className="w-[96vw] max-w-6xl max-h-[92vh] bg-white rounded-2xl border border-[#cbd5e1] shadow-2xl flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
          <div className="px-5 py-3.5 border-b border-[#cbd5e1] flex items-center justify-between bg-[#f8fafc] shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileSpreadsheet className="w-5 h-5 text-[#0072BC] shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#004776] truncate">Nhập Excel tự động Biểu B2_CT · C1 · C2 · C3 · Dự báo 5 năm · D2 ({unitCode})</h3>
                <p className="text-xs text-[#476885] truncate">{unitNameVi} · Xem trước toàn bộ dữ liệu nhập và giá trị hệ thống tự sinh trước khi nạp</p>
              </div>
            </div>
            <button type="button" onClick={resetAndClose} className="p-1.5 rounded-lg text-[#476885] hover:bg-[#e2e8f0]/60 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>

          <div className="p-5 space-y-3.5 text-xs text-[#004776] overflow-y-auto flex-1">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-dashed border-[#94a3b8] bg-[#f8fbff]">
              <div className="space-y-0.5">
                <div className="font-bold text-[#004776]">Chọn tệp .xlsx chứa 1 hoặc nhiều biểu (B2_CT, C1, C2, C3, DU_BAO_5_NAM, D2_PhuongAn)</div>
                <div className="text-[#476885]">Hệ thống chỉ đọc cột tự nhập, bỏ qua mọi cột công thức trong tệp và hiển thị kết quả tự tính ngay bên dưới để kiểm tra.</div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeEvalKey && (
                  <button type="button" onClick={() => downloadEvalSheetsTemplateExcel(unitCode, unitNameVi, workbookData, activeEvalKey)} className="h-9 px-3 rounded-lg bg-white border border-[#cbd5e1] font-semibold text-[#004776] hover:bg-[#f1f5f9] inline-flex items-center gap-1.5 cursor-pointer">
                    <FileDown className="w-3.5 h-3.5 text-[#0072BC]" /> Mẫu {EVAL_SHEET_LABELS[activeEvalKey]}
                  </button>
                )}
                <button type="button" onClick={() => downloadEvalSheetsTemplateExcel(unitCode, unitNameVi, workbookData, 'ALL')} className="h-9 px-3 rounded-lg bg-white border border-[#0072BC]/40 font-semibold text-[#0072BC] hover:bg-[#eef5ff] inline-flex items-center gap-1.5 cursor-pointer">
                  <FileDown className="w-3.5 h-3.5" /> Mẫu gộp 6 biểu
                </button>
                <label className="h-9 px-3.5 rounded-lg bg-[#006cee] hover:bg-[#0058c4] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{fileName ? 'Chọn tệp khác' : 'Chọn tệp Excel'}</span>
                  <input type="file" accept=".xlsx,.xls" onChange={handleFileChange} className="hidden" />
                </label>
              </div>
            </div>

            {fileName && <div className="text-xs text-[#476885]">Tệp đang kiểm tra: <strong className="text-[#004776]">{fileName}</strong></div>}

            {parsed && parsed.errors.length > 0 && (
              <div className="rounded-xl p-3 border bg-[#fdeceb] border-[#f8b4af] text-[#b42318] space-y-1">
                <div className="flex items-center gap-1.5 font-bold"><AlertTriangle className="w-4 h-4 shrink-0" /> Phát hiện {parsed.errors.length} lỗi dữ liệu cần chỉnh trong tệp:</div>
                <ul className="list-disc pl-5 max-h-28 overflow-y-auto space-y-0.5">{parsed.errors.slice(0, 12).map((er, i) => <li key={i}>{er}</li>)}</ul>
              </div>
            )}

            {parsed && parsed.detectedSheets.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {parsed.detectedSheets.map((k) => {
                    const s = parsed.sheets[k]!;
                    const hasErr = s.errors.length > 0;
                    const checked = selectedKeys.has(k);
                    const isViewing = previewTab === k;
                    return (
                      <div
                        key={k}
                        onClick={() => setPreviewTab(k)}
                        className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer transition-colors ${isViewing ? 'ring-2 ring-[#006cee] bg-[#eef5ff] border-[#006cee]' : hasErr ? 'bg-[#fdeceb]/60 border-[#f8b4af]' : 'bg-white border-[#cbd5e1] hover:bg-[#f8fafc]'}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={hasErr || s.rows.length === 0}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleKey(k)}
                          aria-label={`Chọn nạp ${EVAL_SHEET_LABELS[k]}`}
                        />
                        <span className="font-bold">{EVAL_SHEET_LABELS[k]}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/90 border border-[#cbd5e1] text-[11px] font-semibold tabular-nums">
                          {s.rows.length} dòng
                        </span>
                        {hasErr && <span className="px-1.5 py-0.5 rounded bg-[#fdeceb] text-[#b42318] text-[10.5px] font-bold">{s.errors.length} lỗi</span>}
                      </div>
                    );
                  })}
                </div>

                <GridRowsImportPreviewTable
                  sheetKey={previewTab}
                  rows={currentPreviewRows}
                  title={`Xem trước ${EVAL_SHEET_LABELS[previewTab]} (${currentPreviewRows.length} dòng · ${selectedKeys.has(previewTab) ? 'Đang chọn nạp' : 'Đang bỏ chọn'})`}
                />

                {selectedErrors.length === 0 && selectedKeys.size > 0 && (
                  <div className="rounded-xl p-2.5 border bg-emerald-50 border-emerald-200 text-emerald-900 flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Hợp lệ {selectedKeys.size} biểu ({totalSelectedRows} dòng) — dữ liệu nhập và các cột hệ thống tự sinh đã sẵn sàng lưu vào hồ sơ.</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="px-5 py-3 border-t border-[#cbd5e1] bg-[#f8fafc] flex items-center justify-end gap-2 shrink-0">
            <button type="button" onClick={resetAndClose} className="h-9 px-4 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#f1f5f9] text-xs font-semibold text-[#004776] cursor-pointer">Đóng</button>
            <button type="button" disabled={!canConfirm} onClick={handleConfirm} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#006cee] hover:bg-[#0058c4] text-white text-xs font-bold disabled:opacity-45 cursor-pointer">
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSaving ? 'Đang nạp…' : `Xác nhận nạp (${selectedKeys.size} biểu · ${totalSelectedRows} dòng)`}</span>
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
