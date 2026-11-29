'use client';

import React, { useState } from 'react';
import { X, Upload, FileDown, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { GenericGridRow } from './excel-grid-types';
import { parseD1ImportExcel, D1ImportResult } from '@/services/d1/d1-excel-service';

interface D1ImportModalProps {
  isOpen: boolean;
  unitCode: string;
  c1Rows: GenericGridRow[];
  isSaving: boolean;
  onClose: () => void;
  onDownloadTemplate: () => void;
  onConfirmImport: (rows: GenericGridRow[], mode: 'replace' | 'append') => Promise<boolean>;
}

export function D1ImportModal({
  isOpen, unitCode, c1Rows, isSaving, onClose, onDownloadTemplate, onConfirmImport
}: D1ImportModalProps) {
  const [mode, setMode] = useState<'replace' | 'append'>('replace');
  const [parsed, setParsed] = useState<D1ImportResult | null>(null);
  const [fileName, setFileName] = useState('');

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const res = await parseD1ImportExcel(file, unitCode, c1Rows);
    setParsed(res);
  };

  const handleConfirm = async () => {
    if (!parsed || !parsed.ok) return;
    const ok = await onConfirmImport(parsed.rows, mode);
    if (ok) { setParsed(null); setFileName(''); onClose(); }
  };

  return (
    <div className="fixed inset-0 z-[120] bg-[#004776]/40 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#cbd5e1] shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#e2e8f0] flex items-center justify-between bg-[#f8fafc]">
          <h3 className="text-sm font-bold text-[#004776]">Nhập dữ liệu Biểu 9. D1_NhanLuc từ Excel</h3>
          <button type="button" onClick={onClose} className="p-1 text-[#476885] hover:text-[#004776] cursor-pointer"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-5 space-y-4 text-xs text-[#004776]">
          <div className="flex items-center justify-between gap-2 bg-[#eef5ff] border border-[#bfe0fa] rounded-xl p-3">
            <span>Chưa có tệp mẫu chuẩn? Tải tệp mẫu có sẵn mã VTVL của đơn vị <strong>{unitCode}</strong>.</span>
            <button type="button" onClick={onDownloadTemplate} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#0072BC]/40 font-semibold text-[#0072BC] hover:bg-[#f4f9ff] shrink-0 cursor-pointer">
              <FileDown className="w-3.5 h-3.5" /> Tải mẫu D1
            </button>
          </div>

          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} />
              <span>Thay thế toàn bộ bảng D1 hiện tại</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="radio" checked={mode === 'append'} onChange={() => setMode('append')} />
              <span>Thêm tiếp vào cuối bảng D1</span>
            </label>
          </div>

          <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-[#cbd5e1] hover:border-[#006cee] rounded-xl p-5 cursor-pointer bg-[#f8fafc]">
            <Upload className="w-6 h-6 text-[#0072BC]" />
            <span className="font-semibold">{fileName || 'Chọn tệp Excel (.xlsx) Biểu D1'}</span>
            <input type="file" accept=".xlsx,.xls" onChange={handleFileChange} className="hidden" />
          </label>

          {parsed && (
            <div className={`rounded-xl p-3 border ${parsed.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-[#fdeceb] border-[#f8b4af] text-[#b42318]'}`}>
              {parsed.ok ? (
                <div className="flex items-center gap-2 font-semibold"><CheckCircle2 className="w-4 h-4 shrink-0" /> Hợp lệ {parsed.rows.length} dòng nhân lực, sẵn sàng nhập vào Biểu D1.</div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-bold"><AlertTriangle className="w-4 h-4 shrink-0" /> Phát hiện {parsed.errors.length} lỗi:</div>
                  <ul className="list-disc pl-5 max-h-28 overflow-y-auto">{parsed.errors.slice(0, 8).map((er, i) => <li key={i}>{er}</li>)}</ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#e2e8f0] bg-[#f8fafc] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-xl border border-[#cbd5e1] bg-white text-xs font-semibold text-[#004776] cursor-pointer">Hủy</button>
          <button type="button" disabled={!parsed?.ok || isSaving} onClick={handleConfirm} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#006cee] hover:bg-[#0058c4] text-white text-xs font-bold disabled:opacity-50 cursor-pointer">
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isSaving ? 'Đang lưu...' : 'Xác nhận nhập D1'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
