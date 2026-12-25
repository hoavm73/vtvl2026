'use client';

import React from 'react';
import { ChevronDown, ChevronRight, ClipboardList, Eye, Printer } from 'lucide-react';
import { findPl1Item } from '@/configs/hcmute-pl1-builder';
import { getEffectiveTicketValues } from '@/services/tickets/leader-adjustment-helpers';
import { StaffWorkTicket, toCanonicalStatus } from '@/types/staff-ticket';

export interface BghMissionGroupItem {
  code: string;
  name: string;
  items: StaffWorkTicket[];
  totalHours: number;
}

export function computeBghTicketHours(t: StaffWorkTicket): number {
  return getEffectiveTicketValues(t).totalHours;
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
  vtvlMap: Record<string, string>;
  totalTickets: number;
  expandedMissions: Set<string>;
  onToggleMission: (code: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onViewTicket: (ticket: StaffWorkTicket) => void;
  onPrintTicket: (ticket: StaffWorkTicket) => void;
}

const fmtNum = (n: number) => (Math.round(n * 100) / 100).toLocaleString('vi-VN');

export function BghMissionTicketsAccordion({
  unitCode,
  unitNameVi,
  missionGroups,
  vtvlMap,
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
                  <div className="ml-4 sm:ml-9 border-l-2 border-[#bfdbfe] bg-[#f8fbff]/80 border-t border-[#eef2f7] divide-y divide-[#e6eef7]">
                    {g.items.map((t) => {
                      const badge = getStatusBadge(t.status);
                      const eff = getEffectiveTicketValues(t);
                      const hours = eff.totalHours;
                      const vtvlCode = String(eff.maVtvl || '').trim();
                      const mappedName = vtvlMap[vtvlCode] || findPl1Item(vtvlCode)?.positionName || '';
                      const hasDistinctName = Boolean(mappedName && mappedName.toUpperCase() !== vtvlCode.toUpperCase());
                      const spCount = Number(eff.soSpNam) || 0;
                      const minsPerSp = Number(eff.phutThucTe) || 0;
                      const unitLabel = String(eff.donViTinh || 'SP').trim() || 'SP';
                      return (
                        <div key={t.id} className="pl-3.5 pr-3.5 sm:pl-5 sm:pr-5 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs hover:bg-[#eff6ff]/80 transition-colors">
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#0072BC]">{t.maCongViec}</span>
                              <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${badge.cls}`}>{badge.label}</span>
                            </div>

                            <div className="text-xs sm:text-[13.5px] font-bold text-[#004776] leading-snug break-words">
                              {eff.tenCongViec}
                            </div>

                            <div className="pl-2.5 border-l border-[#dbe6f3] space-y-1 text-xs leading-relaxed">
                              <div className="break-words">
                                <span className="text-[#476885] font-medium">VTVL: </span>
                                <strong className="font-bold text-[#0072BC]">{vtvlCode || 'Chưa gắn mã'}</strong>
                                {hasDistinctName && (
                                  <span className="font-semibold text-[#004776]"> - {mappedName}</span>
                                )}
                              </div>

                              <div className="break-words">
                                <span className="text-[#476885] font-medium">SP đầu ra: </span>
                                <span className="font-medium text-[#004776]">{eff.sanPham?.trim() || 'Chưa cập nhật'}</span>
                              </div>

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 tabular-nums">
                                <span className="font-semibold text-[#20446c]">
                                  {fmtNum(spCount)} {unitLabel} × {fmtNum(minsPerSp)} phút/{unitLabel}
                                  {Number(eff.gioBoSung) > 0 ? ` (+${fmtNum(Number(eff.gioBoSung))} giờ bổ sung)` : ''}
                                </span>
                                <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-[#eef5ff] border border-[#cfe2fc] font-bold text-[#0072BC]">
                                  {fmtNum(hours)} giờ/năm
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 w-full sm:w-auto sm:pt-0.5">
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
