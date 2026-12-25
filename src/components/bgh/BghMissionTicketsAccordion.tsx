'use client';

import React from 'react';
import { ChevronDown, ChevronRight, ClipboardList, Eye, Printer } from 'lucide-react';
import { StaffWorkTicket, toCanonicalStatus } from '@/types/staff-ticket';

export interface BghMissionGroupItem {
  code: string;
  name: string;
  items: StaffWorkTicket[];
  totalHours: number;
}

export function computeBghTicketHours(t: StaffWorkTicket): number {
  const sp = Number(t.soSpNam) || 0;
  const mins = Number(t.phutThucTe) || 0;
  const extra = Number(t.gioBoSung) || 0;
  return Math.round(((sp * mins) / 60 + extra) * 10) / 10;
}

function getStatusBadge(status: string) {
  const canon = toCanonicalStatus(status);
  if (canon === 'approved') return { label: 'Đã duyệt', cls: 'bg-[#e6f9f1] text-[#13653f] border-[#a7f3d0]' };
  if (canon === 'changes_requested') return { label: 'Yêu cầu bổ sung', cls: 'bg-[#fff6e5] text-[#8f4f00] border-[#fcd34d]' };
  if (canon === 'submitted' || canon === 'resubmitted') return { label: 'Chờ duyệt', cls: 'bg-[#eef5ff] text-[#006cee] border-[#bfdbfe]' };
  return { label: 'Lưu nháp', cls: 'bg-[#f1f5f9] text-[#476885] border-[#cbd5e1]' };
}

interface BghMissionTicketsAccordionProps {
  unitCode: string;
  unitNameVi: string;
  missionGroups: BghMissionGroupItem[];
  totalTickets: number;
  expandedMissions: Set<string>;
  onToggleMission: (code: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onViewTicket: (ticket: StaffWorkTicket) => void;
  onPrintTicket: (ticket: StaffWorkTicket) => void;
}

export function BghMissionTicketsAccordion({
  unitCode,
  unitNameVi,
  missionGroups,
  totalTickets,
  expandedMissions,
  onToggleMission,
  onExpandAll,
  onCollapseAll,
  onViewTicket,
  onPrintTicket
}: BghMissionTicketsAccordionProps) {
  return (
    <section className="bg-white rounded-[16px] border border-[#e2e8f0] overflow-visible">
      <div className="md:sticky md:top-16 z-10 rounded-t-[16px] px-3.5 sm:px-5 py-3 border-b border-[#e2e8f0] bg-[#f8fbff]/98 backdrop-blur-xs flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-bold text-[#0072BC] min-w-0">
          [{unitCode}] {unitNameVi} · <span className="text-[#004776]">{missionGroups.length} nhiệm vụ · {totalTickets} phiếu công việc</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={onExpandAll} className="min-h-[34px] sm:min-h-0 px-2.5 py-1 rounded-[8px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] font-semibold text-[#004776] cursor-pointer">
            Mở tất cả
          </button>
          <button type="button" onClick={onCollapseAll} className="min-h-[34px] sm:min-h-0 px-2.5 py-1 rounded-[8px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] font-semibold text-[#476885] cursor-pointer">
            Thu gọn
          </button>
        </div>
      </div>

      {missionGroups.length === 0 ? (
        <div className="py-12 px-4 text-center text-xs text-[#476885] space-y-1.5">
          <ClipboardList className="w-7 h-7 text-[#cbd5e1] mx-auto" />
          <p className="font-semibold text-[#004776]">Không có nhiệm vụ hoặc phiếu công việc nào khớp điều kiện lọc.</p>
        </div>
      ) : (
        <div className="divide-y divide-[#e2e8f0]">
          {missionGroups.map((g) => {
            const isOpen = expandedMissions.has(g.code);
            return (
              <div key={g.code}>
                <button
                  type="button"
                  onClick={() => onToggleMission(g.code)}
                  className="w-full px-3.5 sm:px-5 py-3 flex items-start sm:items-center justify-between gap-3 text-left hover:bg-[#f8fbff] transition-colors cursor-pointer"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {isOpen ? <ChevronDown className="w-4 h-4 text-[#006cee] shrink-0 mt-0.5" /> : <ChevronRight className="w-4 h-4 text-[#476885] shrink-0 mt-0.5" />}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#006cee]">{g.code}</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#eef5ff] text-[#004776] text-[11px] font-semibold tabular-nums">{g.items.length} công việc</span>
                        <span className="sm:hidden text-[11.5px] font-bold text-[#0072BC] tabular-nums ml-auto">{g.totalHours} giờ/năm</span>
                      </div>
                      <p className="text-xs sm:text-[13px] font-semibold text-[#004776] mt-0.5 leading-snug break-words">{g.name}</p>
                    </div>
                  </div>
                  <span className="hidden sm:inline text-xs font-bold text-[#0072BC] tabular-nums shrink-0">{g.totalHours} giờ/năm</span>
                </button>

                {isOpen && g.items.length > 0 && (
                  <div className="bg-[#fafcff] border-t border-[#eef2f7] divide-y divide-[#eef2f7]">
                    {g.items.map((t) => {
                      const badge = getStatusBadge(t.status);
                      const hours = computeBghTicketHours(t);
                      return (
                        <div key={t.id} className="px-3.5 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs hover:bg-[#f2f7fe]">
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                              <span className="font-mono font-bold text-[#0072BC]">{t.maCongViec}</span>
                              <span className="px-2 py-0.5 rounded-full bg-white border border-[#dbe4ef] text-[11px] font-semibold text-[#004776]">{t.maVtvl}</span>
                              <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${badge.cls}`}>{badge.label}</span>
                            </div>
                            <div className="font-semibold text-[#004776] leading-snug break-words">{t.tenCongViec}</div>
                            <div className="text-[11px] text-[#476885] break-words leading-relaxed">
                              Người kê khai: <strong className="text-[#20446c]">{t.ownerName || t.ownerEmail}</strong>
                              {t.sanPham ? ` · Sản phẩm: ${t.sanPham}` : ''}
                              {` · ${Number(t.soSpNam) || 0} ${t.donViTinh || 'SP'} × ${Number(t.phutThucTe) || 0} phút (${hours} giờ/năm)`}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 w-full sm:w-auto">
                            <button type="button" onClick={() => onViewTicket(t)} className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-8 px-2.5 rounded-[8px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] cursor-pointer">
                              <Eye className="w-3.5 h-3.5 text-[#006cee]" /><span>Xem</span>
                            </button>
                            <button type="button" onClick={() => onPrintTicket(t)} className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-8 px-2.5 rounded-[8px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] cursor-pointer">
                              <Printer className="w-3.5 h-3.5 text-[#0072BC]" /><span>In</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
