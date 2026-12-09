'use client';

import React from 'react';
import { FeedbackLetterDocument } from '@/services/ra-soat/feedback-letter-content';

interface FeedbackLetterA4PreviewProps {
  doc: FeedbackLetterDocument;
}

export function FeedbackLetterA4Preview({ doc }: FeedbackLetterA4PreviewProps) {
  const statusColorCls = (st: string) => {
    if (st === 'pass') return 'text-[#13653f]';
    if (st === 'fail') return 'text-[#b42318]';
    if (st === 'warning') return 'text-[#92400e]';
    return 'text-[#006cee]';
  };

  return (
    <div className="bg-[#eef2f7] p-3 sm:p-6 rounded-[14px] border border-[#dbe3ee] overflow-x-auto print:bg-white print:p-0 print:border-none print:rounded-none print:overflow-visible">
      <div
        id="vtvl-a4-print-sheet"
        className="vtvl-printable-sheet bg-white w-full max-w-[210mm] min-h-[297mm] pt-[20mm] pr-[15mm] pb-[20mm] pl-[30mm] shadow-md border border-[#cbd5e1] text-[#004776] text-[13px] leading-[1.45] mx-auto print:p-0 print:m-0 print:border-none print:shadow-none print:w-full print:max-w-none print:min-h-0 print:text-[#004776]"
        style={{ fontFamily: '"Times New Roman", Times, serif' }}
      >
        <div className="text-right text-[11px] font-bold italic text-[#595959] mb-1">DỰ THẢO</div>

        {/* Quốc hiệu & Cơ quan ban hành theo Nghị định 30/2020/NĐ-CP */}
        <div className="grid grid-cols-12 gap-3 text-center mb-5">
          <div className="col-span-5">
            <div className="text-[11.5px] uppercase leading-tight">BỘ GIÁO DỤC VÀ ĐÀO TẠO</div>
            <div className="text-[11.5px] font-bold uppercase leading-tight mt-0.5">
              TRƯỜNG ĐẠI HỌC<br />CÔNG NGHỆ KỸ THUẬT<br />THÀNH PHỐ HỒ CHÍ MINH
            </div>
            <div className="w-24 h-[1px] bg-[#004776] mx-auto my-1.5" />
            <div className="text-[12px]">Số: {doc.docNumber}</div>
            <div className="text-[11.5px] leading-snug mt-1">
              V/v chỉnh sửa, hoàn thiện<br />các biểu kê khai vị trí việc làm
            </div>
          </div>
          <div className="col-span-7">
            <div className="text-[11.5px] font-bold uppercase leading-tight">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
            <div className="text-[13px] font-bold leading-tight mt-0.5">Độc lập - Tự do - Hạnh phúc</div>
            <div className="w-36 h-[1px] bg-[#004776] mx-auto my-1.5" />
            <div className="text-[12px] italic mt-3">{doc.dateLine}</div>
          </div>
        </div>

        {/* Kính gửi & Mở đầu */}
        <div className="text-center font-bold text-[13.5px] mb-3">Kính gửi: {doc.recipientTitle}</div>
        <p className="text-justify indent-[10mm] mb-3">{doc.openingParagraph}</p>

        {/* Mục I */}
        <div className="font-bold text-[13px] uppercase mt-3 mb-1.5">I. NHẬN XÉT TỔNG QUAN BIỂU</div>
        <div className="space-y-1.5 mb-3">
          {doc.overviewSections.map((s, idx) => (
            <p key={idx} className="text-justify indent-[10mm]">
              <strong>{s.lead}</strong>
              {s.body}
            </p>
          ))}
        </div>

        {/* Mục II: 15 tiêu chí nguyên văn */}
        <div className="font-bold text-[13px] uppercase mt-4 mb-1.5">
          II. ĐỐI CHIẾU 15 TIÊU CHÍ TỰ KIỂM TRA TRƯỚC KHI GỬI (MỤC 8.1)
        </div>
        <table className="w-full border-collapse border border-[#004776] text-[11.5px] leading-[1.35] mb-4">
          <thead>
            <tr className="bg-[#e8f1fa]">
              <th className="border border-[#004776] px-1.5 py-1.5 text-center w-9">STT</th>
              <th className="border border-[#004776] px-2 py-1.5 text-center w-[38%]">Tiêu chí kiểm tra trước khi gửi (nguyên văn)</th>
              <th className="border border-[#004776] px-1.5 py-1.5 text-center w-[16%]">Kết quả</th>
              <th className="border border-[#004776] px-2 py-1.5 text-center">Nhận xét tự động theo dữ liệu đơn vị</th>
            </tr>
          </thead>
          <tbody>
            {doc.criteriaRows.map((r) => (
              <tr key={r.code}>
                <td className="border border-[#004776] px-1.5 py-1 text-center align-top">{r.stt}</td>
                <td className="border border-[#004776] px-2 py-1 align-top">
                  <strong>{r.code}. </strong>
                  {r.textVerbatim}
                </td>
                <td className={`border border-[#004776] px-1.5 py-1 text-center font-bold align-top ${statusColorCls(r.status)}`}>
                  {r.statusLabel}
                </td>
                <td className="border border-[#004776] px-2 py-1 text-justify align-top">{r.remark}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Mục III: Nội dung cần điều chỉnh chi tiết */}
        <div className="font-bold text-[13px] uppercase mt-4 mb-1">III. NỘI DUNG CẦN ĐIỀU CHỈNH CHI TIẾT</div>
        <p className="italic text-[12.5px] mb-2">
          Các vị trí được dẫn theo biểu, mã và ô/dòng trên hồ sơ bảng tính trực tuyến của {doc.unitNameVi} (phiên bản v{doc.revision}).
        </p>
        <table className="w-full border-collapse border border-[#004776] text-[11.5px] leading-[1.35] mb-4">
          <thead>
            <tr className="bg-[#e8f1fa]">
              <th className="border border-[#004776] px-1.5 py-1.5 text-center w-9">STT</th>
              <th className="border border-[#004776] px-2 py-1.5 text-center w-[24%]">Vị trí cần sửa</th>
              <th className="border border-[#004776] px-2 py-1.5 text-center w-[34%]">Nội dung cần sửa</th>
              <th className="border border-[#004776] px-2 py-1.5 text-center">Đề xuất sửa</th>
            </tr>
          </thead>
          <tbody>
            {doc.adjustmentRows.map((r) => (
              <tr key={r.stt}>
                <td className="border border-[#004776] px-1.5 py-1 text-center align-top">{r.stt}</td>
                <td className="border border-[#004776] px-2 py-1 font-bold align-top break-words">{r.location}</td>
                <td className="border border-[#004776] px-2 py-1 text-justify align-top">{r.issueText}</td>
                <td className="border border-[#004776] px-2 py-1 text-justify align-top">{r.suggestion}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Kết luận & Chữ ký */}
        <p className="text-justify indent-[10mm] mb-6">{doc.closingParagraph}</p>
        <div className="grid grid-cols-12 gap-4 pt-2 break-inside-avoid">
          <div className="col-span-6 text-[11.5px] leading-snug">
            <div className="font-bold italic text-[12px]">Nơi nhận:</div>
            <div>- Như trên (để thực hiện);</div>
            <div>- Lưu: VT, TCNS.</div>
          </div>
          <div className="col-span-6 text-center">
            <div className="font-bold text-[13px] uppercase">HIỆU TRƯỞNG</div>
            <div className="h-20" />
            <div className="font-bold text-[13px]">{doc.signerName}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
