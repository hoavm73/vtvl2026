'use client';

import React from 'react';
import {
  CheckCircle2, AlertTriangle, Eye, Printer, Layers, Link2, Edit3, RefreshCw, RotateCcw, Trash2, SlidersHorizontal, ArrowRightLeft
} from 'lucide-react';
import { CanonicalTicketStatus, StaffWorkTicket } from '@/types/staff-ticket';

interface UnitTicketActionButtonsProps {
  ticket: StaffWorkTicket;
  canonical: CanonicalTicketStatus;
  isLeader: boolean;
  isOwnTicket: boolean;
  isOwnLeaderTicket: boolean;
  onViewTicket: (ticket: StaffWorkTicket) => void;
  onPrintTicket: (ticket: StaffWorkTicket) => void;
  onEditTicket?: (ticket: StaffWorkTicket) => void;
  onCoordTicket?: (ticket: StaffWorkTicket) => void;
  onSubmitTicket?: (ticket: StaffWorkTicket, isResubmit: boolean) => void;
  onApproveTicket?: (ticket: StaffWorkTicket) => Promise<void>;
  onRequestChanges?: (ticket: StaffWorkTicket) => void;
  onLeaderAdjustTicket?: (ticket: StaffWorkTicket) => void;
  onMergeTicket?: (ticket: StaffWorkTicket) => void;
  onRevokeApproval?: (ticket: StaffWorkTicket) => void;
  onTransferUnit?: (ticket: StaffWorkTicket) => void;
  onCancelTicket?: (ticket: StaffWorkTicket) => void;
}

export function UnitTicketActionButtons({
  ticket: t, canonical, isLeader, isOwnTicket,
  onViewTicket, onPrintTicket, onEditTicket, onCoordTicket, onSubmitTicket,
  onApproveTicket, onRequestChanges, onLeaderAdjustTicket, onMergeTicket, onRevokeApproval, onTransferUnit, onCancelTicket
}: UnitTicketActionButtonsProps) {
  const canReview = isLeader && (canonical === 'submitted' || canonical === 'resubmitted');
  const canMerge = isLeader && canonical === 'approved' && !t.isMergedToB1B2;
  const canModerate = isLeader;

  return (
    <div className="flex flex-wrap md:flex-nowrap items-center xl:justify-end gap-1.5 w-full">
      <button type="button" onClick={() => onViewTicket(t)} className="h-8 px-2.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-medium text-[#004776] inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0">
        <Eye className="w-3.5 h-3.5 text-[#006cee] shrink-0" /> Xem chi tiết
      </button>

      <button type="button" onClick={() => onPrintTicket(t)} className="h-8 px-2.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-medium text-[#004776] inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0">
        <Printer className="w-3.5 h-3.5 text-[#006cee] shrink-0" /> In PDF
      </button>

      {isOwnTicket && onCoordTicket && (
        <button type="button" onClick={() => onCoordTicket(t)} className="h-8 px-2.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-medium text-[#004776] inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0">
          <Link2 className="w-3.5 h-3.5 text-[#006cee] shrink-0" /> Phối hợp
        </button>
      )}

      {(isOwnTicket || isLeader) && onEditTicket && !t.isMergedToB1B2 && (canonical === 'changes_requested' || canonical === 'draft' || canonical === 'submitted' || canonical === 'resubmitted') && (
        <button type="button" onClick={() => onEditTicket(t)} className="h-8 px-2.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0">
          <Edit3 className="w-3.5 h-3.5 text-[#006cee] shrink-0" /> Chỉnh sửa
        </button>
      )}

      {(isOwnTicket || isLeader) && onSubmitTicket && (canonical === 'changes_requested' || canonical === 'draft') && (
        <button type="button" onClick={() => onSubmitTicket(t, canonical === 'changes_requested')} className="h-8 px-2.5 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shadow-2xs transition-colors whitespace-nowrap shrink-0">
          <RefreshCw className="w-3.5 h-3.5 shrink-0" /> {canonical === 'draft' ? 'Nộp phiếu' : 'Nộp lại'}
        </button>
      )}

      {isLeader && onApproveTicket && canReview && (
        <>
          {onRequestChanges && (
            <button type="button" onClick={() => onRequestChanges(t)} className="h-8 px-2.5 rounded-lg border border-[#fcd34d] bg-white hover:bg-[#fff8eb] text-[#b45309] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0">
              <AlertTriangle className="w-3.5 h-3.5 text-[#f99c00] shrink-0" /> Yêu cầu bổ sung
            </button>
          )}
          <button type="button" onClick={() => onApproveTicket(t)} className="h-8 px-2.5 rounded-lg bg-[#00a86b] hover:bg-[#008f5d] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shadow-2xs transition-colors whitespace-nowrap shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Duyệt phiếu
          </button>
        </>
      )}

      {canMerge && onMergeTicket && (
        <button
          type="button"
          onClick={() => onMergeTicket(t)}
          className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shadow-2xs transition-colors whitespace-nowrap shrink-0 bg-[#006cee] hover:bg-[#005ecc] text-white"
        >
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span>Đưa vào Biểu A2 &amp; B1</span>
        </button>
      )}

      {canModerate && canonical !== 'draft' && onLeaderAdjustTicket && (
        <button
          type="button"
          onClick={() => onLeaderAdjustTicket(t)}
          className="h-8 px-2.5 rounded-lg border border-[#0072BC]/40 bg-[#eef6ff] hover:bg-[#dbeeff] text-[#0072BC] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          title="Lãnh đạo đơn vị điều chỉnh / đề nghị (hiện ở Cột 3, giữ nguyên lời khai gốc của cán bộ)"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" /> Điều chỉnh
        </button>
      )}

      {canModerate && canonical === 'approved' && onRevokeApproval && (
        <button
          type="button"
          onClick={() => onRevokeApproval(t)}
          className="h-8 px-2.5 rounded-lg border border-[#fcd34d] bg-white hover:bg-[#fff8eb] text-[#b45309] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          title="Thu hồi phê duyệt để chỉnh sửa lại phiếu (tự gỡ khỏi B1/A2 nếu đã gộp)"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#d97706] shrink-0" /> Thu hồi duyệt
        </button>
      )}

      {onTransferUnit && (
        <button
          type="button"
          onClick={() => onTransferUnit(t)}
          className="h-8 px-2.5 rounded-lg border border-[#c7d2fe] bg-[#eef2ff] hover:bg-[#e0e7ff] text-[#3730a3] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          title="Điều chuyển công việc này sang đơn vị khác và tự đồng bộ lại bộ biểu của cả 2 đơn vị (Admin)"
        >
          <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" /> Chuyển ĐV
        </button>
      )}

      {canModerate && (canonical === 'approved' || canonical === 'submitted' || canonical === 'resubmitted' || canonical === 'changes_requested' || canonical === 'draft') && onCancelTicket && (
        <button
          type="button"
          onClick={() => onCancelTicket(t)}
          className="h-8 px-2.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          title="Hủy / xóa phiếu kê khai sai khỏi đơn vị (tự gỡ khỏi B1/A2 nếu đã gộp)"
        >
          <Trash2 className="w-3.5 h-3.5 text-rose-600 shrink-0" /> Xóa phiếu
        </button>
      )}
    </div>
  );
}
