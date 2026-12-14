'use client';

import React from 'react';
import { CoordinatedVtvlEntry, StaffWorkTicket } from '@/types/staff-ticket';
import { formatTicketCoordinatedVtvlsText } from '@/services/tickets/vtvl-coordination-helpers';
import { StaffTicketSignatureBlock } from './StaffTicketSignatureBlock';
import { TicketA4FieldsTable } from './TicketA4FieldsTable';

interface StaffTicketA4PreviewProps {
  unitNameVi: string;
  unitCode: string;
  ownerName: string;
  ownerEmail: string;
  ownerTitle: string;
  editingTicket: StaffWorkTicket | null;
  maNhiemVu: string;
  maCongViec: string;
  tenCongViec: string;
  maVtvl: string;
  maVtvlPhoiHop: string;
  coordinationNote?: string;
  coordinatedVtvls?: CoordinatedVtvlEntry[];
  sanPham: string;
  donViTinh?: string;
  chatLuong: string;
  canCu: string;
  soSpNam: string;
  nguonSoLieu: string;
  phutThucTe: string;
  gioBoSung: string;
  missionOptions: { value: string; label: string }[];
  vtvlOptions: { value: string; label: string }[];
}

export function StaffTicketA4Preview(props: StaffTicketA4PreviewProps) {
  const soSp = Number(props.soSpNam) || 0;
  const phut = Number(props.phutThucTe) || 0;
  const gioBs = Number(props.gioBoSung) || 0;

  const missionLabel = props.missionOptions.find((m) => m.value === props.maNhiemVu)?.label || props.maNhiemVu || '—';
  const vtvlLabel = props.vtvlOptions.find((v) => v.value === props.maVtvl)?.label || props.maVtvl || '—';
  const vtvlPhoiHopLabel = formatTicketCoordinatedVtvlsText(
    {
      unitCode: props.unitCode,
      maVtvlPhoiHop: props.maVtvlPhoiHop,
      coordinationNote: props.coordinationNote,
      coordinatedVtvls: props.coordinatedVtvls
    },
    props.vtvlOptions
  );

  const previewTicket: StaffWorkTicket = {
    ...(props.editingTicket || {
      id: 'preview',
      status: 'Nháp',
      createdAt: '',
      updatedAt: ''
    }),
    unitCode: props.unitCode,
    ownerName: props.ownerName,
    ownerEmail: props.ownerEmail,
    ownerTitle: props.ownerTitle,
    maNhiemVu: props.maNhiemVu,
    maCongViec: props.maCongViec,
    tenCongViec: props.tenCongViec,
    maVtvl: props.maVtvl,
    maVtvlPhoiHop: props.maVtvlPhoiHop,
    coordinationNote: props.coordinationNote,
    coordinatedVtvls: props.coordinatedVtvls,
    sanPham: props.sanPham,
    donViTinh: props.donViTinh,
    chatLuong: props.chatLuong,
    canCu: props.canCu,
    soSpNam: soSp,
    nguonSoLieu: props.nguonSoLieu,
    phutThucTe: phut,
    gioBoSung: gioBs
  };

  return (
    <div className="flex justify-center print:block">
      <div
        id="vtvl-a4-print-sheet"
        className="vtvl-printable-sheet bg-white w-full max-w-[210mm] min-h-[297mm] pt-[20mm] pr-[20mm] pb-[20mm] pl-[30mm] shadow-md border border-[#cbd5e1] text-[#004776] text-[13px] leading-relaxed mx-auto print:p-0 print:m-0 print:border-none print:shadow-none print:w-full print:max-w-none print:min-h-0"
        style={{ fontFamily: '"Times New Roman", Times, serif' }}
      >
        {/* Quốc hiệu & Tên đơn vị theo thể thức Nghị định 30/2020/NĐ-CP */}
        <div className="grid grid-cols-12 gap-2 text-center mb-5">
          <div className="col-span-6">
            <div className="text-[11px] uppercase font-normal whitespace-nowrap">TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT TP.HCM</div>
            <div className="text-[11px] font-bold uppercase mt-0.5">{props.unitNameVi}</div>
            <div className="w-24 h-[1px] bg-[#004776] mx-auto mt-1" />
          </div>
          <div className="col-span-6">
            <div className="text-[11px] font-bold uppercase whitespace-nowrap">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
            <div className="text-[12px] font-bold">Độc lập – Tự do – Hạnh phúc</div>
            <div className="w-32 h-[1px] bg-[#004776] mx-auto mt-1" />
          </div>
        </div>

        {/* Tiêu đề biểu mẫu */}
        <div className="text-center mb-6">
          <h2 className="text-[16px] sm:text-[18px] font-bold uppercase tracking-tight text-[#004776]">
            PHIẾU KHẢO SÁT KHỐI LƯỢNG CÔNG VIỆC CÁ NHÂN
          </h2>
          <div className="text-[12px] italic text-[#476885] mt-0.5">
            (Kỳ thống kê: Từ ngày 01/10/2025 đến ngày 30/9/2026)
          </div>
        </div>

        {/* Thông tin nhân sự kê khai */}
        <div className="space-y-1.5 mb-5 text-[13px] border-b border-[#e2e8f0] pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><strong>Họ và tên người lập phiếu:</strong> {props.ownerName} ({props.ownerEmail})</div>
            <div><strong>Trạng thái:</strong> <span className="font-bold text-[#0072BC]">{props.editingTicket?.status || 'Đang tạo mới'}</span></div>
          </div>
          <div><strong>Chức danh / Chức vụ:</strong> {props.ownerTitle || 'Chuyên viên'} &nbsp;|&nbsp; <strong>Đơn vị:</strong> {props.unitNameVi} ({props.unitCode})</div>
        </div>

        {/* Bảng chi tiết dạng văn bản hành chính (tự động mở Cột 3 khi Lãnh đạo có điều chỉnh) */}
        <div className="overflow-x-auto mb-5">
          <TicketA4FieldsTable
            ticket={previewTicket}
            missionLabel={missionLabel}
            vtvlLabel={vtvlLabel}
            vtvlPhoiHopLabel={vtvlPhoiHopLabel}
          />
        </div>

        {/* Khối chữ ký xác nhận */}
        <StaffTicketSignatureBlock ownerName={props.ownerName} />
      </div>
    </div>
  );
}
