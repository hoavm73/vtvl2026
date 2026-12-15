'use client';

import React, { useMemo, useState } from 'react';
import { X, Upload, FileDown, AlertTriangle, CheckCircle2, Loader2, FileSpreadsheet } from 'lucide-react';
import { ModalPortal } from '@/components/ui/ModalPortal';
import { GenericGridRow } from './excel-grid-types';
import { normalizeD1Rows } from './excel-c2-d1-helpers';
import { GridRowsImportPreviewTable } from './GridRowsImportPreviewTable';
import { parseD1ImportExcel, D1ImportResult } from '@/services/d1/d1-excel-service';

interface D1ImportModalProps {
  isOpen: boolean;
  unitCode: string;
  unitNameVi?: string;
  c1Rows: GenericGridRow[];
  isSaving: boolean;
  onClose: () => void;
  onDownloadTemplate: () => void;
  onConfirmImport: (rows: GenericGridRow[], mode: 'replace' | 'append') => Promise<boolean>;
}

export function D1ImportModal({
  isOpen, unitCode, unitNameVi = '', c1Rows, isSaving, onClose, onDownloadTemplate, onConfirmImport
}: D1ImportModalProps) {
  const [mode, setMode] = useState<'replace' | 'append'>('replace');
  const [parsed, setParsed] = useState<D1ImportResult | null>(null);
  const [fileName, setFileName] = useState('');

  const previewRows = useMemo(() => {
    if (!parsed || parsed.rows.length === 0) return [];
    return normalizeD1Rows(parsed.rows, c1Rows, unitNameVi || unitCode);
  }, [parsed, c1Rows, unitNameVi, unitCode]);

  if (!isOpen) return null;

  const resetAndClose = () => {
    setParsed(null);
    setFileName('');
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const res = await parseD1ImportExcel(file, unitCode, c1Rows);
    setParsed(res);
    e.target.value = '';
  };

  const handleConfirm = async () => {
    if (!parsed || !parsed.ok) return;
    const ok = await onConfirmImport(parsed.rows, mode);
    if (ok) resetAndClose();
  };

  const datCount = previewRows.filter((r) => String(r.canhBao || '').toUpperCase() === 'ĐẠT').length;
  const warnCount = previewRows.length - datCount;

  return (
    <ModalPortal>
      <div role="dialog" aria-modal="true" className="fixed inset-0 z-[120] bg-[#004776]/35 backdrop-blur-xs flex items-center justify-center p-3" onClick={resetAndClose}>
        <div className="w-[96vw] max-w-6xl max-h-[92vh] bg-white rounded-2xl border border-[#cbd5e1] shadow-2xl flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
          <div className="px-5 py-3.5 border-b border-[#cbd5e1] flex items-center justify-between bg-[#f8fafc] shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileSpreadsheet className="w-5 h-5 text-[#0072BC] shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#004776] truncate">Nhập Biểu 9. D1_NhanLuc từ Excel ({unitCode})</h3>
                <p className="text-xs text-[#476885] truncate">{unitNameVi || unitCode} · Xem trước nhân lực nhập vào và các cột Giờ quy đổi / Cảnh báo hệ thống tự sinh</p>
              </div>
            </div>
            <button type="button" onClick={resetAndClose} className="p-1.5 rounded-lg text-[#476885] hover:bg-[#e2e8f0]/60 cursor-pointer"><X className="w-4 h-4" /></button>
          </div>

          <div className="p-5 space-y-3.5 text-xs text-[#004776] overflow-y-auto flex-1">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-dashed border-[#94a3b8] bg-[#f8fbff]">
              <div className="space-y-1">
                <div className="font-bold text-[#004776]">Chọn tệp .xlsx Biểu 9. D1_NhanLuc</div>
                <div className="flex flex-wrap items-center gap-4 text-[#004776]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                    <input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} />
                    <span>Thay thế toàn bộ bảng D1 hiện tại</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                    <input type="radio" checked={mode === 'append'} onChange={() => setMode('append')} />
                    <span>Thêm tiếp vào cuối bảng D1</span>
                  </label>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button type="button" onClick={onDownloadTemplate} className="h-9 px-3 rounded-lg bg-white border border-[#cbd5e1] font-semibold text-[#004776] hover:bg-[#f1f5f9] inline-flex items-center gap-1.5 cursor-pointer">
                  <FileDown className="w-3.5 h-3.5 text-[#0072BC]" /> Tải mẫu D1
                </button>
                <label className="h-9 px-3.5 rounded-lg bg-[#006cee] hover:bg-[#0058c4] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{fileName ? 'Chọn tệp khác' : 'Chọn tệp Excel'}</span>
                  <input type="file" accept=".xlsx,.xls" onChange={handleFileChange} className="hidden" />
                </label>
              </div>
            </div>

            {fileName && <div className="text-xs text-[#476885]">Tệp đang kiểm tra: <strong className="text-[#004776]">{fileName}</strong></div>}

            {parsed && !parsed.ok && (
              <div className="rounded-xl p-3 border bg-[#fdeceb] border-[#f8b4af] text-[#b42318] space-y-1">
                <div className="flex items-center gap-1.5 font-bold"><AlertTriangle className="w-4 h-4 shrink-0" /> Phát hiện {parsed.errors.length} lỗi:</div>
                <ul className="list-disc pl-5 max-h-28 overflow-y-auto space-y-0.5">{parsed.errors.slice(0, 12).map((er, i) => <li key={i}>{er}</li>)}</ul>
              </div>
            )}

            {parsed && previewRows.length > 0 && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2.5 rounded-xl border border-[#cbd5e1] bg-[#f8fafc]">
                    <div className="text-[11px] text-[#476885]">Tổng nhân sự đọc được</div>
                    <div className="text-lg font-bold text-[#004776] tabular-nums">{previewRows.length}</div>
                  </div>
                  <div className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70">
                    <div className="text-[11px] text-emerald-800">Tự tính Cảnh báo: Đạt</div>
                    <div className="text-lg font-bold text-emerald-800 tabular-nums">{datCount}</div>
                  </div>
                  <div className={`p-2.5 rounded-xl border ${warnCount > 0 ? 'border-amber-300 bg-amber-50' : 'border-[#cbd5e1] bg-[#f8fafc]'}`}>
                    <div className="text-[11px] text-[#476885]">Chờ điền giờ / Cần rà soát</div>
                    <div className="text-lg font-bold text-amber-800 tabular-nums">{warnCount}</div>
                  </div>
                </div>

                <GridRowsImportPreviewTable sheetKey="D1" rows={previewRows} />

                {parsed.ok && (
                  <div className="rounded-xl p-2.5 border bg-emerald-50 border-emerald-200 text-emerald-900 flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Hợp lệ {previewRows.length} dòng nhân lực — sẵn sàng {mode === 'replace' ? 'thay thế' : 'thêm tiếp vào'} Biểu 9. D1_NhanLuc và tự động đếm sang Biểu 11. D2_PhuongAn.</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="px-5 py-3 border-t border-[#cbd5e1] bg-[#f8fafc] flex justify-end gap-2 shrink-0">
            <button type="button" onClick={resetAndClose} className="h-9 px-4 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#f1f5f9] text-xs font-semibold text-[#004776] cursor-pointer">Đóng</button>
            <button type="button" disabled={!parsed?.ok || isSaving} onClick={handleConfirm} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#006cee] hover:bg-[#0058c4] text-white text-xs font-bold disabled:opacity-45 cursor-pointer">
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSaving ? 'Đang lưu…' : `Xác nhận nạp (${previewRows.length} nhân sự)`}</span>
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
