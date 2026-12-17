'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { FileSpreadsheet, FileText, FileCheck2, FolderDown, Loader2 } from 'lucide-react';
import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { buildWorkbookAuthHeaders } from '@/components/excel-grid/workbook-sync-queue';
import { exportStaffPresenceExcel } from '@/services/dossier-export/staff-list-excel-exporter';
import { exportSubmissionLetterDocx } from '@/services/dossier-export/submission-letter-docx';
import { exportJobDescriptionDocx } from '@/services/dossier-export/job-description-docx';
import { ExplanatoryReportModal } from './ExplanatoryReportModal';

interface UnitDossierExportCardProps {
  unitCode: string;
  unitNameVi: string;
}

export function UnitDossierExportCard({ unitCode, unitNameVi }: UnitDossierExportCardProps) {
  const [wbData, setWbData] = useState<Partial<Record<ExcelSheetKey, GenericGridRow[]>> | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [selectedVtvl, setSelectedVtvl] = useState('');
  const [showReportModal, setShowReportModal] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadWorkbookReadOnly = useCallback(async (): Promise<Partial<Record<ExcelSheetKey, GenericGridRow[]>> | null> => {
    setLoading(true);
    try {
      const op = getCurrentOperatorSession();
      const res = await fetch(`/api/workbooks/wb_${encodeURIComponent(unitCode)}_2026`, {
        headers: buildWorkbookAuthHeaders(op),
        cache: 'no-store'
      });
      if (!res.ok) return null;
      const json = await res.json();
      const data = (json?.workbook?.data || null) as Partial<Record<ExcelSheetKey, GenericGridRow[]>> | null;
      setWbData(data);
      const firstC1 = String(data?.C1?.[0]?.maVtvl || '').trim();
      setSelectedVtvl((prev) => prev || firstC1);
      return data;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, [unitCode]);

  useEffect(() => {
    setWbData(null);
    setSelectedVtvl('');
    setFeedback(null);
    void loadWorkbookReadOnly();
  }, [loadWorkbookReadOnly]);

  const ensureData = async () => {
    if (wbData) return wbData;
    const loaded = await loadWorkbookReadOnly();
    if (!loaded) setFeedback({ ok: false, text: 'Không tải được dữ liệu bộ biểu của đơn vị để xuất tệp.' });
    return loaded;
  };

  const handleExportStaff = async () => {
    setBusyKey('staff'); setFeedback(null);
    try {
      const data = await ensureData();
      if (!data) return;
      const count = exportStaffPresenceExcel(unitCode, data);
      setFeedback({ ok: true, text: `Đã xuất Danh sách nhân sự 30/9/2026 (${count} nhân sự).` });
    } catch {
      setFeedback({ ok: false, text: 'Không thể tạo tệp Excel danh sách nhân sự.' });
    } finally { setBusyKey(null); }
  };

  const handleExportSubmission = async () => {
    setBusyKey('ttr'); setFeedback(null);
    try {
      const data = await ensureData();
      if (!data) return;
      await exportSubmissionLetterDocx({ unitCode, unitNameVi, data });
      setFeedback({ ok: true, text: 'Đã xuất Tờ trình & Phụ lục I Danh mục VTVL (.docx).' });
    } catch {
      setFeedback({ ok: false, text: 'Không thể tạo tệp Word Tờ trình & Phụ lục I.' });
    } finally { setBusyKey(null); }
  };

  const handleExportJobDesc = async () => {
    if (!selectedVtvl) {
      setFeedback({ ok: false, text: 'Vui lòng chọn 1 Mã VTVL để xuất Phụ lục II.' });
      return;
    }
    setBusyKey('jd'); setFeedback(null);
    try {
      const data = await ensureData();
      if (!data) return;
      await exportJobDescriptionDocx({ unitCode, unitNameVi, maVtvl: selectedVtvl, data });
      setFeedback({ ok: true, text: `Đã xuất Phụ lục II — Bản mô tả công việc cho ${selectedVtvl} (.docx).` });
    } catch {
      setFeedback({ ok: false, text: 'Không thể tạo tệp Word Phụ lục II.' });
    } finally { setBusyKey(null); }
  };

  const c1Options = (wbData?.C1 || [])
    .map((r) => ({ code: String(r.maVtvl || '').trim(), name: String(r.tenVtvl || '').trim() }))
    .filter((x) => x.code);

  return (
    <div className="rounded-xl border border-[#d8e7f8] bg-[#f8fbff] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FolderDown className="w-4 h-4 text-[#0072BC] shrink-0" />
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#0072BC]">Xuất hồ sơ trình duyệt riêng từng tệp ({unitCode})</h3>
            <p className="text-[11px] text-[#476885]">Chỉ đọc dữ liệu từ Bộ biểu hiện có để đổ vào mẫu văn bản/Excel, không làm thay đổi dữ liệu bảng.</p>
          </div>
        </div>
        {loading && <span className="inline-flex items-center gap-1 text-[11px] text-[#476885]"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang tải dữ liệu…</span>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void handleExportStaff()} disabled={loading || busyKey !== null}
          className="h-9 px-3 rounded-[8px] border border-[#a3e2c3] bg-[#e3f5ec] hover:bg-[#ccecd9] text-[#13653f] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50">
          <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
          <span>{busyKey === 'staff' ? 'Đang xuất…' : '1. DS nhân sự 30/9/2026 (.xlsx)'}</span>
        </button>

        <button type="button" onClick={() => { void ensureData().then((d) => { if (d) setShowReportModal(true); }); }} disabled={loading || busyKey !== null}
          className="h-9 px-3 rounded-[8px] border border-[#bfdbfe] bg-white hover:bg-[#eef5ff] text-[#004776] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50">
          <FileText className="w-3.5 h-3.5 text-[#006cee] shrink-0" />
          <span>2. Báo cáo thuyết minh (.docx)</span>
        </button>

        <button type="button" onClick={() => void handleExportSubmission()} disabled={loading || busyKey !== null}
          className="h-9 px-3 rounded-[8px] border border-[#bfdbfe] bg-white hover:bg-[#eef5ff] text-[#004776] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50">
          <FileCheck2 className="w-3.5 h-3.5 text-[#0072BC] shrink-0" />
          <span>{busyKey === 'ttr' ? 'Đang xuất…' : '3. Tờ trình & Phụ lục I (.docx)'}</span>
        </button>

        <div className="inline-flex items-center gap-1.5 flex-wrap">
          <select aria-label="Chọn VTVL xuất Phụ lục II" value={selectedVtvl} onChange={(e) => setSelectedVtvl(e.target.value)}
            className="h-9 px-2.5 rounded-[8px] border border-[#cbd5e1] bg-white text-xs font-medium text-[#004776] max-w-[230px]">
            {c1Options.length === 0 ? <option value="">Chưa có VTVL (C1)</option> : c1Options.map((c) => (
              <option key={c.code} value={c.code}>{c.code}{c.name ? ` — ${c.name}` : ''}</option>
            ))}
          </select>
          <button type="button" onClick={() => void handleExportJobDesc()} disabled={loading || busyKey !== null || !selectedVtvl}
            className="h-9 px-3 rounded-[8px] bg-[#006cee] hover:bg-[#0058c4] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50">
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>{busyKey === 'jd' ? 'Đang xuất…' : '4. Phụ lục II (.docx)'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className={`text-xs font-medium px-3 py-2 rounded-lg border ${feedback.ok ? 'bg-[#e8fbf2] border-[#a3e2c3] text-[#13653f]' : 'bg-[#fdeceb] border-[#f8b4af] text-[#b42318]'}`}>
          {feedback.text}
        </div>
      )}

      {wbData && (
        <ExplanatoryReportModal
          isOpen={showReportModal}
          unitCode={unitCode}
          unitNameVi={unitNameVi}
          data={wbData}
          onClose={() => setShowReportModal(false)}
        />
      )}
    </div>
  );
}
