'use client';

import React from 'react';
import { User, Link2, Package, ArrowRightLeft } from 'lucide-react';
import { StaffWorkTicket } from '@/types/staff-ticket';
import { getTicketCoordinatedVtvlBadges } from '@/services/tickets/vtvl-coordination-helpers';
import { TicketDuplicateMeta } from '@/services/tickets/ticket-duplicate-helpers';
import { getTicketHours, truncateText } from '@/services/tickets/ticket-mission-helpers';
import { getEffectiveTicketValues, hasLeaderAdjustments } from '@/services/tickets/leader-adjustment-helpers';
import { TicketApprovalProgress, getTicketStatusMeta } from './TicketApprovalProgress';
import { formatApprovalDateTime } from './TicketApprovalHistoryTimeline';
import { UnitTicketActionButtons } from './UnitTicketActionButtons';

export interface UnitTicketCardHandlers {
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

interface UnitTicketCardProps extends UnitTicketCardHandlers {
  ticket: StaffWorkTicket;
  missionName?: string;
  isLeader: boolean;
  currentUserRole?: 'admin' | 'bgh' | 'unit_leader' | 'staff';
  currentUserEmail?: string;
  selectable: boolean;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  dupMeta?: TicketDuplicateMeta;
  duplicateOnly: boolean;
}

export function UnitTicketCard({
  ticket: t, missionName, isLeader, currentUserRole, currentUserEmail,
  selectable, selected, onToggleSelect, dupMeta, duplicateOnly, ...handlers
}: UnitTicketCardProps) {
  const eff = getEffectiveTicketValues(t);
  const hours = hasLeaderAdjustments(t.leaderAdjustments) ? eff.totalHours : Math.round(getTicketHours(t) * 10) / 10;
  const meta = getTicketStatusMeta(t);
  const StatusIcon = meta.Icon;
  const canonical = meta.canonical;
  const coordBadges = getTicketCoordinatedVtvlBadges(t);
  const isOwnTicket = t.ownerEmail.toLowerCase() === (currentUserEmail || '').toLowerCase();
  const isOwnLeaderTicket = currentUserRole === 'unit_leader' && isOwnTicket;
  const submittedDateIso = t.resubmittedAt || t.submittedAt;
  const chip = 'px-2.5 py-1 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] text-[#20446c]';

  return (
    <div className="relative pl-4 sm:pl-5 pr-4 sm:pr-5 py-4 hover:bg-[#f8fbff]/80 transition-colors">
      <div className={`absolute left-0 top-3 bottom-3 w-1 rounded-r-full ${meta.stripeCls}`} />
      <div className="flex flex-col xl:flex-row xl:items-stretch justify-between gap-4">
        <div className="flex-1 min-w-0 flex flex-col justify-between space-y-2.5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {selectable && (
                <input type="checkbox" checked={selected} onChange={() => onToggleSelect(t.id)} aria-label={`Chọn duyệt phiếu ${t.maCongViec}`} className="w-4 h-4 rounded border-[#cbd5e1] text-[#006cee] focus:ring-[#006cee] cursor-pointer mr-1" />
              )}
              <span className="text-xs font-mono font-bold text-[#006cee] bg-[#eef5ff] border border-[#cfe2fc] px-2.5 py-0.5 rounded-md tabular-nums">{t.maCongViec}</span>
              <span className="text-xs font-semibold text-[#004776] bg-[#f1f6fc] border border-[#dbe8f5] px-2.5 py-0.5 rounded-md">VTVL: {eff.maVtvl}</span>
              {eff.maNhiemVu && (
                <span title={missionName ? `${eff.maNhiemVu} — ${missionName}` : eff.maNhiemVu} className="text-[11px] font-medium text-[#20446c] bg-[#f8fafc] border border-[#e2e8f0] px-2 py-0.5 rounded-md max-w-full truncate">
                  NV: <strong className="text-[#004776]">{eff.maNhiemVu}</strong>{missionName ? ` · ${truncateText(missionName, 60)}` : ''}
                </span>
              )}
              {(t.currentVersionNo || 0) > 0 && <span className="text-[11px] font-bold text-[#004776] bg-white border border-[#cbd5e1] px-2 py-0.5 rounded-md tabular-nums">v{t.currentVersionNo}</span>}
              {dupMeta && (
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border tabular-nums ${dupMeta.isExact ? 'text-[#b42318] bg-[#fdeceb] border-[#f5c2c7]' : 'text-[#92400e] bg-[#fef3c7] border-[#fcd34d]'}`}>
                  {duplicateOnly ? `Nhóm #${dupMeta.groupIndex} · ` : ''}
                  {dupMeta.isExact ? `Trùng 100% (×${dupMeta.count})` : `Tương đồng ${dupMeta.similarityPct}% (×${dupMeta.count})`}
                </span>
              )}
            </div>

            <h3 className="text-sm sm:text-[15px] font-bold text-[#004776] leading-snug">
              {eff.tenCongViec}
              {t.leaderAdjustments?.fields?.tenCongViec && (
                <span className="ml-2 text-[11px] font-normal text-[#92400e]">(gốc: {t.tenCongViec})</span>
              )}
            </h3>
            <div className="flex items-start gap-1.5 text-xs text-[#20446c]">
              <Package className="w-3.5 h-3.5 text-[#0072BC] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Sản phẩm đầu ra:{' '}
                {eff.sanPham?.trim() ? <strong className="text-[#004776]">{eff.sanPham}</strong> : <em className="text-[#b45309]">Chưa ghi sản phẩm</em>}
                {eff.donViTinh?.trim() && <span className="ml-1.5 text-[11px] px-1.5 py-0.5 rounded bg-[#eef5ff] border border-[#cfe2fc] text-[#004776] font-medium">ĐVT: {eff.donViTinh}</span>}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#20446c]">
              <span className="inline-flex items-center gap-1"><User className="w-3.5 h-3.5 text-[#006cee] shrink-0" />Người kê khai: <strong className="text-[#004776]">{t.ownerName}</strong> ({t.ownerTitle || t.ownerEmail})</span>
              <span>• Đơn vị: <strong className="text-[#004776]">{t.unitCode}</strong></span>
              {submittedDateIso && <span className="tabular-nums">• Nộp: {new Date(submittedDateIso).toLocaleDateString('vi-VN')}</span>}
              {t.updatedAt && <span className="tabular-nums">• Cập nhật: <strong className="text-[#004776]">{formatApprovalDateTime(t.updatedAt)}</strong></span>}
            </div>
            {t.unitTransfers && t.unitTransfers.length > 0 && (
              <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#eef2ff] border border-[#c7d2fe] text-[11px] font-medium text-[#3730a3]">
                <ArrowRightLeft className="w-3 h-3 shrink-0" />
                <span>Điều chuyển từ <strong>{t.unitTransfers[0].fromUnitNameVi || t.unitTransfers[0].fromUnitCode}</strong> (mã gốc: <span className="font-mono">{t.unitTransfers[0].oldWorkCode}</span> · người khai gốc: {t.unitTransfers[0].oldOwnerName})</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
            <span className={chip}>Sản lượng: <strong className="text-[#004776]">{eff.soSpNam}</strong> SP</span>
            <span className={chip}>Thời gian: <strong className="text-[#004776]">{eff.phutThucTe}</strong> phút/SP</span>
            {eff.gioBoSung > 0 && <span className={chip}>Giờ bổ sung: <strong className="text-[#004776]">+{eff.gioBoSung}</strong> giờ</span>}
            <span className="px-2.5 py-1 rounded-lg bg-[#eef5ff] border border-[#cfe2fc] text-[#004776] font-semibold">Tổng: <strong className="text-[#006cee]">{hours}</strong> giờ/năm</span>
            {t.coordinatedTasks && t.coordinatedTasks.length > 0 && <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#f1f6fc] border border-[#dbe8f5] text-[#006cee] font-medium"><Link2 className="w-3 h-3" /> {t.coordinatedTasks.length} việc phối hợp</span>}
          </div>
          {coordBadges.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {coordBadges.map((b) => (
                <span key={b.key} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#eef5ff] border border-[#bfdbfe] text-[#004776] font-medium">
                  <Link2 className="w-3 h-3 text-[#006cee] shrink-0" />
                  <span>Phối hợp: <strong>{b.label}</strong>{b.note ? ` (${b.note})` : ''}</span>
                </span>
              ))}
            </div>
          )}
          {t.revisionReason && canonical === 'changes_requested' && (
            <div className="p-2.5 rounded-lg bg-[#fff8eb] border-l-2 border-[#f99c00] text-xs text-[#004776]">
              <strong className="text-[#b45309]">Yêu cầu bổ sung: </strong>{t.revisionReason}
            </div>
          )}
          {t.lastChangeSummary && canonical === 'resubmitted' && (
            <div className="p-2.5 rounded-lg bg-[#f5f3ff] border-l-2 border-[#7c3aed] text-xs text-[#004776]">
              <strong className="text-[#6d28d9]">Giải trình nộp lại: </strong>{t.lastChangeSummary}
            </div>
          )}
        </div>

        <div className="xl:w-auto xl:min-w-[440px] shrink-0 flex flex-col xl:items-end justify-between gap-2.5 pt-3 xl:pt-0 border-t xl:border-t-0 xl:border-l border-[#e8eff7] xl:pl-4">
          <div className="flex flex-wrap items-center xl:justify-end gap-1.5">
            <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${meta.pillCls}`}><StatusIcon className="w-3 h-3" />{meta.label}</span>
            {hasLeaderAdjustments(t.leaderAdjustments) && (
              <span title={t.leaderAdjustments?.reason || 'Lãnh đạo đơn vị đã có đề nghị điều chỉnh ở Cột 3'} className="text-[11px] font-bold text-[#92400e] bg-[#fef3c7] px-2.5 py-0.5 rounded-full border border-[#fcd34d]">Lãnh đạo đã điều chỉnh (Cột 3)</span>
            )}
            {t.isMergedToB1B2 && <span className="text-[11px] font-bold text-[#008f5d] bg-[#e6f9f1] px-2.5 py-0.5 rounded-full border border-[#a7f3d0]">Đã đưa vào Biểu A2 &amp; B1</span>}
          </div>
          <TicketApprovalProgress ticket={t} />
          <UnitTicketActionButtons
            ticket={t} canonical={canonical} isLeader={isLeader} isOwnTicket={isOwnTicket} isOwnLeaderTicket={isOwnLeaderTicket}
            {...handlers}
          />
        </div>
      </div>
    </div>
  );
}
