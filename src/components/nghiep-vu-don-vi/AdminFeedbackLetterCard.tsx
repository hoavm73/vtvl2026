'use client';

import React, { useMemo, useState } from 'react';
import { FileText, Download, Eye, EyeOff, Shield } from 'lucide-react';
import { GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { buildFeedbackLetterContent } from '@/services/ra-soat/feedback-letter-content';
import { downloadFeedbackLetterDocx } from '@/services/ra-soat/feedback-letter-docx-builder';

interface AdminFeedbackLetterCardProps {
  unitCode: string;
  unitNameVi: string;
  revision?: number;
  workbookData: Record<string, GenericGridRow[]>;
}

export function AdminFeedbackLetterCard({
  unitCode,
  unitNameVi,
  revision = 1,
  workbookData
}: AdminFeedbackLetterCardProps) {
  const [docNumber, setDocNumber] = useState('…/ĐHCNKT-TCNS');
  const [deadlineText, setDeadlineText] = useState('…/…/2026');
  const [signerName, setSignerName] = useState('[Họ và tên người ký]');
  const [showPreview, setShowPreview] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const letterDoc = useMemo(
    () =>
      buildFeedbackLetterContent({
        unitCode,
        unitNameVi,
        revision,
        workbookData,
        docNumber,
        deadlineText,
        signerName
      }),
    [unitCode, unitNameVi, revision, workbookData, docNumber, deadlineText, signerName]
  );

  const handleExport = async () => {
    setExporting(true);
    setStatusMsg(null);
    try {
      const fileName = await downloadFeedbackLetterDocx(letterDoc);
      setStatusMsg(`Đã xuất công văn phản hồi: ${fileName}`);
    } catch {
      setStatusMsg('Không thể tạo tệp công văn .docx. Vui lòng thử lại.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <section className="rounded-[14px] border border-[#cfe2fc] bg-[#f8fbff] p-4 space-y-3.5 print:hidden">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#006cee]">
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CHỈ DÀNH CHO QUẢN TRỊ VIÊN (ADMIN) · NGHỊ ĐỊNH 30/2020/NĐ-CP</span>
          </div>
          <h3 className="text-sm sm:text-[15px] font-bold text-[#0072BC] flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-[#0072BC] shrink-0" aria-hidden="true" />
            <span>Xuất công văn phản hồi đề nghị chỉnh sửa biểu VTVL (.docx)</span>
          </h3>
          <p className="text-xs text-[#20446c]">
            Tự động tổng hợp nhận xét 10 biểu, bảng đối chiếu <strong>15 tiêu chí nguyên văn (Mục 8.1)</strong> và danh mục nội dung cần điều chỉnh chi tiết cho <strong>{unitNameVi}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[10px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] cursor-pointer transition-colors"
          >
            {showPreview ? <EyeOff className="w-3.5 h-3.5 text-[#006cee]" /> : <Eye className="w-3.5 h-3.5 text-[#006cee]" />}
            <span>{showPreview ? 'Ẩn xem trước' : 'Xem trước nhận xét'}</span>
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[10px] bg-[#006cee] hover:bg-[#0055c4] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? 'Đang xuất tệp…' : 'Xuất công văn phản hồi (.docx)'}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
        <span className="px-2.5 py-1 rounded-full bg-[#e6f9f1] text-[#008f5d] border border-[#a7f3d0] font-semibold">
          Đạt {letterDoc.stats.criteriaPassCount}/15 tiêu chí
        </span>
        <span className={`px-2.5 py-1 rounded-full border font-semibold ${letterDoc.stats.fixCount > 0 ? 'bg-[#fdeceb] text-[#b42318] border-[#f8b4af]' : 'bg-white text-[#004776] border-[#cbd5e1]'}`}>
          Phải sửa: {letterDoc.stats.fixCount}
        </span>
        <span className="px-2.5 py-1 rounded-full bg-white text-[#004776] border border-[#cbd5e1] font-semibold">
          Cần bổ sung căn cứ: {letterDoc.stats.evidenceCount}
        </span>
        <span className="px-2.5 py-1 rounded-full bg-[#eef5ff] text-[#006cee] border border-[#cfe2fc] font-semibold">
          Mục III chi tiết: {letterDoc.adjustmentRows.length} nhóm
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <label className="space-y-1">
          <span className="font-semibold text-[#004776]">Số công văn</span>
          <input
            type="text"
            value={docNumber}
            onChange={(e) => setDocNumber(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border border-[#cbd5e1] bg-white text-[#004776] outline-none focus:border-[#006cee]"
          />
        </label>
        <label className="space-y-1">
          <span className="font-semibold text-[#004776]">Hạn gửi lại hồ sơ</span>
          <input
            type="text"
            value={deadlineText}
            onChange={(e) => setDeadlineText(e.target.value)}
            placeholder="VD: 15/12/2026"
            className="w-full h-9 px-2.5 rounded-lg border border-[#cbd5e1] bg-white text-[#004776] outline-none focus:border-[#006cee]"
          />
        </label>
        <label className="space-y-1">
          <span className="font-semibold text-[#004776]">Người ký (Hiệu trưởng / TL. Hiệu trưởng)</span>
          <input
            type="text"
            value={signerName}
            onChange={(e) => setSignerName(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border border-[#cbd5e1] bg-white text-[#004776] outline-none focus:border-[#006cee]"
          />
        </label>
      </div>

      {statusMsg && (
        <div role="status" className="rounded-lg bg-[#e6f9f1] border border-[#a7f3d0] px-3 py-2 text-xs font-semibold text-[#008f5d]">
          {statusMsg}
        </div>
      )}

      {showPreview && (
        <div className="rounded-[10px] border border-[#dbe8f5] bg-white p-3.5 space-y-2.5 text-xs text-[#004776] max-h-[340px] overflow-y-auto">
          <div className="font-bold text-[#0072BC]">Kính gửi: {letterDoc.recipientTitle}</div>
          <p className="text-[#20446c] leading-relaxed">{letterDoc.openingParagraph}</p>
          <div className="font-bold text-[#004776] pt-1">I. NHẬN XÉT TỔNG QUAN BIỂU</div>
          {letterDoc.overviewSections.map((s, i) => (
            <p key={i} className="leading-relaxed">
              <strong>{s.lead}</strong>
              {s.body}
            </p>
          ))}
          <div className="font-bold text-[#004776] pt-1">III. NỘI DUNG CẦN ĐIỀU CHỈNH CHI TIẾT ({letterDoc.adjustmentRows.length} mục)</div>
          <ul className="list-disc pl-5 space-y-1 text-[#20446c]">
            {letterDoc.adjustmentRows.map((r) => (
              <li key={r.stt}>
                <strong className="text-[#004776]">[{r.location}]</strong> {r.issueText} → <em>{r.suggestion}</em>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
