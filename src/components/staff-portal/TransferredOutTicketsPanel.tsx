'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, ArrowRight, ChevronDown, ChevronUp, Eye, Printer } from 'lucide-react';
import { StaffWorkTicket, WorkSurveyUnitTransferRecord } from '@/types/staff-ticket';

interface TransferredOutTicketsPanelProps {
  scope: 'my-transferred' | 'unit-out';
  unitCode: string;
  email?: string;
  accessToken?: string;
  refreshKey?: number | string;
  onViewSnapshot?: (ticket: StaffWorkTicket) => void;
  onPrintSnapshot?: (ticket: StaffWorkTicket) => void;
}

function hydrateSnapshotToReadOnlyTicket(rec: WorkSurveyUnitTransferRecord): StaffWorkTicket {
  const s = rec.snapshot || {};
  return {
    id: `transfer-snap-${rec.id}`,
    unitCode: rec.fromUnitCode,
    ownerEmail: rec.oldOwnerEmail,
    ownerName: rec.oldOwnerName,
    ownerTitle: s.ownerTitle || 'Cán bộ – Giảng viên',
    status: s.status || 'Đã nộp',
    maNhiemVu: rec.oldMissionCode,
    maCongViec: rec.oldWorkCode,
    tenCongViec: s.tenCongViec || 'Công việc đã điều chuyển',
    maVtvl: rec.oldVtvlCode,
    maVtvlPhoiHop: s.maVtvlPhoiHop || '',
    sanPham: s.sanPham || '',
    donViTinh: s.donViTinh || 'Sản phẩm / Hồ sơ',
    chatLuong: s.chatLuong || '',
    canCu: s.canCu || '',
    soSpNam: Number(s.soSpNam) || 0,
    phutThucTe: Number(s.phutThucTe) || 0,
    gioBoSung: Number(s.gioBoSung) || 0,
    nguonSoLieu: s.nguonSoLieu || '',
    submittedAt: s.submittedAt,
    approvedAt: s.approvedAt,
    createdAt: s.updatedAt || rec.transferredAt,
    updatedAt: rec.transferredAt
  };
}

export function TransferredOutTicketsPanel({
  scope, unitCode, email, accessToken, refreshKey, onViewSnapshot, onPrintSnapshot
}: TransferredOutTicketsPanelProps) {
  const [records, setRecords] = useState<WorkSurveyUnitTransferRecord[]>([]);
  const [expanded, setExpanded] = useState(scope === 'my-transferred');

  useEffect(() => {
    if (!unitCode) return;
    let cancelled = false;
    const headers: Record<string, string> = {};
    if (email) headers['x-actor-email'] = email;
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    const qs = scope === 'unit-out'
      ? `scope=unit-out&unitCode=${encodeURIComponent(unitCode)}`
      : 'scope=my-transferred';
    fetch(`/api/tickets/transfer?${qs}`, { headers, cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && Array.isArray(json?.transfers)) setRecords(json.transfers);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [scope, unitCode, email, accessToken, refreshKey]);

  if (records.length === 0) return null;

  const title = scope === 'my-transferred'
    ? `Công việc đã bàn giao / điều chuyển sang đơn vị khác (${records.length} — chỉ xem)`
    : `Lịch sử công việc đã điều chuyển khỏi đơn vị (${records.length} — chỉ xem, không còn tính giờ tại ${unitCode === 'ALL' ? 'đơn vị cũ' : unitCode})`;

  return (
    <div className="bg-white rounded-2xl border border-[#dbe8f5] overflow-hidden text-xs text-[#004776]">
      <button
        type="button"
        onClick={() => setExpanded((p) => !p)}
        className="w-full px-4 py-3 bg-[#f8fbff] hover:bg-[#eef5ff]/70 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
      >
        <div className="flex items-center gap-2 font-bold text-[#0072BC]">
          <ArrowRightLeft className="w-4 h-4 text-[#006cee] shrink-0" />
          <span>{title}</span>
        </div>
        {expanded ? <ChevronUp className="w-4 h-4 text-[#476885]" /> : <ChevronDown className="w-4 h-4 text-[#476885]" />}
      </button>

      {expanded && (
        <div className="divide-y divide-[#eef3f8]">
          {records.map((rec) => {
            const snapTicket = hydrateSnapshotToReadOnlyTicket(rec);
            return (
              <div key={rec.id} className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#fcfdff]">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#f1f5f9] border border-[#cbd5e1] text-[#476885] line-through">
                      {rec.oldWorkCode}
                    </span>
                    <ArrowRight className="w-3 h-3 text-[#006cee]" />
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[#eef5ff] border border-[#cfe2fc] text-[#006cee]">
                      [{rec.toUnitCode}] {rec.newWorkCode}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] text-[10.5px] font-bold">
                      Đã điều chuyển sang {rec.toUnitNameVi || rec.toUnitCode}
                    </span>
                  </div>
                  <div className="font-bold text-[#004776] leading-snug">{snapTicket.tenCongViec}</div>
                  <div className="text-[11px] text-[#476885]">
                    Người khai gốc: <strong>{rec.oldOwnerName}</strong> → Người tiếp nhận: <strong>{rec.newOwnerName}</strong> ({rec.toUnitCode})
                    {' · '}Ngày chuyển: {new Date(rec.transferredAt).toLocaleString('vi-VN')}
                  </div>
                  <div className="text-[11px] text-[#20446c]">
                    <strong>Lý do điều chuyển:</strong> {rec.reason}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onViewSnapshot && (
                    <button
                      type="button"
                      onClick={() => onViewSnapshot(snapTicket)}
                      className="h-8 px-2.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#006cee]" /> Xem bản gốc
                    </button>
                  )}
                  {onPrintSnapshot && (
                    <button
                      type="button"
                      onClick={() => onPrintSnapshot(snapTicket)}
                      className="h-8 px-2.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#006cee]" /> In bản gốc
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
