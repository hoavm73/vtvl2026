'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { User, Link2 } from 'lucide-react';
import { StaffWorkTicket, toCanonicalStatus } from '@/types/staff-ticket';
import { getTicketCoordinatedVtvlBadges } from '@/services/tickets/vtvl-coordination-helpers';
import { TicketApprovalProgress, getTicketStatusMeta } from './TicketApprovalProgress';
import { formatApprovalDateTime } from './TicketApprovalHistoryTimeline';
import { UnitTicketActionButtons } from './UnitTicketActionButtons';
import { UnitTicketsBatchActionBar } from './UnitTicketsBatchActionBar';
import { UnitTicketsDuplicateBar } from './UnitTicketsDuplicateBar';
import { TicketListSkeleton } from '@/components/ui/Skeleton';
import { ApprovedSubFilter, PendingSubFilter, UnitReviewMode, UnitTicketsFilterBar } from './UnitTicketsFilterBar';
import { buildPendingCascadeState } from './unit-tickets-cascade-helpers';
import {
  buildTicketDuplicateIndex,
  DuplicateSimilarityThreshold,
  filterAndGroupDuplicateTickets
} from '@/services/tickets/ticket-duplicate-helpers';

interface UnitTicketsReviewListProps {
  tickets: StaffWorkTicket[];
  loading: boolean;
  currentUserRole?: 'admin' | 'unit_leader' | 'staff';
  currentUserEmail?: string;
  mode?: UnitReviewMode;
  unitFilter?: string;
  onUnitFilterChange?: (unitCode: string) => void;
  onViewTicket: (ticket: StaffWorkTicket) => void;
  onPrintTicket: (ticket: StaffWorkTicket) => void;
  onEditTicket?: (ticket: StaffWorkTicket) => void;
  onCoordTicket?: (ticket: StaffWorkTicket) => void;
  onSubmitTicket?: (ticket: StaffWorkTicket, isResubmit: boolean) => void;
  onApproveTicket?: (ticket: StaffWorkTicket) => Promise<void>;
  onBatchApprove?: (tickets: StaffWorkTicket[]) => Promise<void>;
  onRequestChanges?: (ticket: StaffWorkTicket) => void;
  onMergeTicket?: (ticket: StaffWorkTicket) => void;
  onRevokeApproval?: (ticket: StaffWorkTicket) => void;
  onCancelTicket?: (ticket: StaffWorkTicket) => void;
}

export function UnitTicketsReviewList({
  tickets, loading, currentUserRole, currentUserEmail, mode = 'all',
  unitFilter: controlledUnitFilter,
  onViewTicket, onPrintTicket, onEditTicket, onCoordTicket, onSubmitTicket,
  onApproveTicket, onBatchApprove, onRequestChanges, onMergeTicket, onRevokeApproval, onCancelTicket
}: UnitTicketsReviewListProps) {
  const isLeader = currentUserRole === 'unit_leader' || currentUserRole === 'admin';
  const isAdmin = currentUserRole === 'admin';
  const [internalUnitFilter, setInternalUnitFilter] = useState('ALL');
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const param = (new URLSearchParams(window.location.search).get('unitCode') || 'ALL').toUpperCase();
    setInternalUnitFilter(param);
  }, []);
  const activeUnitFilter = controlledUnitFilter !== undefined ? controlledUnitFilter : internalUnitFilter;
  const [search, setSearch] = useState('');
  const [pendingSubFilter, setPendingSubFilter] = useState<PendingSubFilter>('ALL');
  const [pendingMissionFilter, setPendingMissionFilter] = useState('ALL');
  const [pendingOwnerFilter, setPendingOwnerFilter] = useState('ALL');
  const [approvedSubFilter, setApprovedSubFilter] = useState<ApprovedSubFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [ownerFilter, setOwnerFilter] = useState('ALL');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBatchApproving, setIsBatchApproving] = useState(false);
  const [missionFilter, setMissionFilter] = useState('ALL');
  const [duplicateOnly, setDuplicateOnly] = useState(false);
  const [duplicateThreshold, setDuplicateThreshold] = useState<DuplicateSimilarityThreshold>(75);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const unitScopedTickets = useMemo(() => {
    if (!isAdmin || !activeUnitFilter || activeUnitFilter === 'ALL') return tickets;
    const uc = activeUnitFilter.toUpperCase();
    return tickets.filter((t) => (t.unitCode || '').toUpperCase() === uc);
  }, [tickets, isAdmin, activeUnitFilter]);

  const owners = useMemo(() => Array.from(new Set(unitScopedTickets.map((t) => t.ownerName || t.ownerEmail))), [unitScopedTickets]);
  const missions = useMemo(() => Array.from(new Set(unitScopedTickets.map((t) => t.maNhiemVu).filter(Boolean))), [unitScopedTickets]);

  const { unmergedCount, mergedCount } = useMemo(() => {
    let unmergedCount = 0, mergedCount = 0;
    for (const t of unitScopedTickets) {
      if (toCanonicalStatus(t.status) === 'approved') {
        if (t.isMergedToB1B2) mergedCount += 1; else unmergedCount += 1;
      }
    }
    return { unmergedCount, mergedCount };
  }, [unitScopedTickets]);

  const pendingCascade = useMemo(
    () => buildPendingCascadeState(unitScopedTickets, pendingMissionFilter, pendingOwnerFilter, pendingSubFilter),
    [unitScopedTickets, pendingMissionFilter, pendingOwnerFilter, pendingSubFilter]
  );

  const handlePendingMissionChange = (val: string) => { setPendingMissionFilter(val); setPendingOwnerFilter('ALL'); setPendingSubFilter('ALL'); setPage(1); };
  const handlePendingOwnerChange = (val: string) => { setPendingOwnerFilter(val); setPendingSubFilter('ALL'); setPage(1); };
  const handleResetPendingFilters = () => { setPendingMissionFilter('ALL'); setPendingOwnerFilter('ALL'); setPendingSubFilter('ALL'); setSearch(''); setPage(1); };

  const baseDisplayedTickets = useMemo(() => {
    let list = [...unitScopedTickets];
    if (mode === 'pending') {
      list = pendingCascade.filteredTickets;
    } else if (mode === 'approved') {
      list = list.filter((t) => {
        if (toCanonicalStatus(t.status) !== 'approved') return false;
        if (approvedSubFilter === 'UNMERGED') return !t.isMergedToB1B2;
        if (approvedSubFilter === 'MERGED') return Boolean(t.isMergedToB1B2);
        return true;
      });
      list.sort((a, b) => (b.approvedAt || b.updatedAt).localeCompare(a.approvedAt || a.updatedAt));
    } else if (mode === 'draft') {
      list = list.filter((t) => toCanonicalStatus(t.status) === 'draft');
      if (ownerFilter !== 'ALL') list = list.filter((t) => (t.ownerName || t.ownerEmail) === ownerFilter);
      if (missionFilter !== 'ALL') list = list.filter((t) => t.maNhiemVu === missionFilter);
      list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    } else {
      if (statusFilter !== 'ALL') list = list.filter((t) => toCanonicalStatus(t.status) === statusFilter);
      if (ownerFilter !== 'ALL') list = list.filter((t) => (t.ownerName || t.ownerEmail) === ownerFilter);
      if (missionFilter !== 'ALL') list = list.filter((t) => t.maNhiemVu === missionFilter);
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((t) =>
        t.tenCongViec.toLowerCase().includes(q) || t.maCongViec.toLowerCase().includes(q) ||
        (t.maNhiemVu || '').toLowerCase().includes(q) || t.ownerName.toLowerCase().includes(q) || t.ownerEmail.toLowerCase().includes(q)
      );
    }
    return list;
  }, [unitScopedTickets, mode, pendingCascade, approvedSubFilter, statusFilter, ownerFilter, missionFilter, search]);

  const duplicateIndex = useMemo(() => buildTicketDuplicateIndex(baseDisplayedTickets, duplicateThreshold), [baseDisplayedTickets, duplicateThreshold]);
  const displayedTickets = useMemo(
    () => (duplicateOnly ? filterAndGroupDuplicateTickets(baseDisplayedTickets, duplicateIndex) : baseDisplayedTickets),
    [baseDisplayedTickets, duplicateIndex, duplicateOnly]
  );

  const totalPages = Math.max(1, Math.ceil(displayedTickets.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedTickets = useMemo(
    () => displayedTickets.slice((safePage - 1) * pageSize, safePage * pageSize),
    [displayedTickets, safePage, pageSize]
  );

  const emptyText = mode === 'pending' ? 'Hiện tại không có phiếu nào đang chờ duyệt hoặc yêu cầu bổ sung.' : mode === 'approved' ? 'Chưa có phiếu nào được phê duyệt.' : mode === 'draft' ? 'Hiện tại không có phiếu nào đang lưu nháp.' : 'Không có phiếu công việc phù hợp điều kiện lọc.';
  const approvableTickets = useMemo(() => {
    if (!isLeader || !onBatchApprove) return [];
    const curEmail = (currentUserEmail || '').toLowerCase();
    return displayedTickets.filter((t) => { const c = toCanonicalStatus(t.status); return (c === 'submitted' || c === 'resubmitted') && !(currentUserRole === 'unit_leader' && t.ownerEmail.toLowerCase() === curEmail); });
  }, [displayedTickets, isLeader, onBatchApprove, currentUserRole, currentUserEmail]);
  const approvableIdSet = useMemo(() => new Set(approvableTickets.map((t) => t.id)), [approvableTickets]);
  const selectedApprovable = useMemo(() => approvableTickets.filter((t) => selectedIds.has(t.id)), [approvableTickets, selectedIds]);
  const allApprovableSelected = approvableTickets.length > 0 && selectedApprovable.length === approvableTickets.length;
  const toggleSelectOne = (id: string) => setSelectedIds((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleSelectAll = () => setSelectedIds(allApprovableSelected ? new Set() : new Set(approvableTickets.map((t) => t.id)));
  const runBatchApprove = async () => { if (!onBatchApprove || selectedApprovable.length === 0) return; setIsBatchApproving(true); try { await onBatchApprove(selectedApprovable); setSelectedIds(new Set()); } finally { setIsBatchApproving(false); } };

  return (
    <div className="bg-white rounded-[14px] border border-[#e2e8f0] overflow-hidden">
      <UnitTicketsFilterBar
        mode={mode} search={search} onSearchChange={(val) => { setSearch(val); setPage(1); }}
        pendingSubFilter={pendingCascade.effectiveStatus} onPendingSubFilterChange={(val) => { setPendingSubFilter(val); setPage(1); }}
        pendingMissionFilter={pendingCascade.effectiveMission} onPendingMissionFilterChange={handlePendingMissionChange}
        pendingMissionOptions={pendingCascade.missionOptions} pendingOwnerFilter={pendingCascade.effectiveOwner}
        onPendingOwnerFilterChange={handlePendingOwnerChange} pendingOwnerOptions={pendingCascade.ownerOptions}
        pendingStatusOptions={pendingCascade.statusOptions} onResetPendingFilters={handleResetPendingFilters}
        approvedSubFilter={approvedSubFilter} onApprovedSubFilterChange={setApprovedSubFilter}
        unmergedCount={unmergedCount} mergedCount={mergedCount} statusFilter={statusFilter} onStatusFilterChange={setStatusFilter}
        ownerFilter={ownerFilter} onOwnerFilterChange={setOwnerFilter} missionFilter={missionFilter} onMissionFilterChange={setMissionFilter}
        owners={owners} missions={missions}
      />

      <UnitTicketsDuplicateBar duplicateTicketCount={duplicateIndex.duplicateTicketCount} duplicateGroupCount={duplicateIndex.duplicateGroupCount} exactTicketCount={duplicateIndex.exactTicketCount} similarTicketCount={duplicateIndex.similarTicketCount} threshold={duplicateThreshold} duplicateOnly={duplicateOnly} onChangeThreshold={(v) => { setDuplicateThreshold(v); setPage(1); }} onToggleDuplicateOnly={() => { setDuplicateOnly((v) => !v); setPage(1); }} />

      {isLeader && onBatchApprove && (
        <UnitTicketsBatchActionBar approvableCount={approvableTickets.length} selectedCount={selectedApprovable.length} allSelected={allApprovableSelected} isApproving={isBatchApproving} onToggleSelectAll={toggleSelectAll} onClearSelection={() => setSelectedIds(new Set())} onBatchApprove={runBatchApprove} />
      )}

      <div className="divide-y divide-[#eef3f8]">
        {loading && tickets.length === 0 ? (
          <TicketListSkeleton rows={3} />
        ) : displayedTickets.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#20446c]">{emptyText}</div>
        ) : (
          pagedTickets.map((t) => {
            const hours = Math.round((((t.soSpNam * t.phutThucTe) / 60) + t.gioBoSung) * 10) / 10;
            const meta = getTicketStatusMeta(t);
            const StatusIcon = meta.Icon;
            const canonical = meta.canonical;
            const coordBadges = getTicketCoordinatedVtvlBadges(t);
            const isOwnTicket = t.ownerEmail.toLowerCase() === (currentUserEmail || '').toLowerCase();
            const isOwnLeaderTicket = currentUserRole === 'unit_leader' && isOwnTicket;
            const submittedDateIso = t.resubmittedAt || t.submittedAt;
            const dupMeta = duplicateIndex.byTicketId.get(t.id);

            return (
              <div key={t.id} className="relative pl-4 sm:pl-5 pr-4 sm:pr-5 py-4 hover:bg-[#f8fbff]/80 transition-colors">
                <div className={`absolute left-0 top-3 bottom-3 w-1 rounded-r-full ${meta.stripeCls}`} />

                <div className="flex flex-col xl:flex-row xl:items-stretch justify-between gap-4">
                  <div className="flex-1 min-w-0 flex flex-col justify-between space-y-2.5">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {approvableIdSet.has(t.id) && (
                          <input type="checkbox" checked={selectedIds.has(t.id)} onChange={() => toggleSelectOne(t.id)} aria-label={`Chọn duyệt phiếu ${t.maCongViec}`} className="w-4 h-4 rounded border-[#cbd5e1] text-[#006cee] focus:ring-[#006cee] cursor-pointer mr-1" />
                        )}
                        <span className="text-xs font-mono font-bold text-[#006cee] bg-[#eef5ff] border border-[#cfe2fc] px-2.5 py-0.5 rounded-md tabular-nums">{t.maCongViec}</span>
                        <span className="text-xs font-semibold text-[#004776] bg-[#f1f6fc] border border-[#dbe8f5] px-2.5 py-0.5 rounded-md">VTVL: {t.maVtvl}</span>
                        {t.maNhiemVu && <span className="text-[11px] font-medium text-[#20446c] bg-[#f8fafc] border border-[#e2e8f0] px-2 py-0.5 rounded-md">NV: {t.maNhiemVu}</span>}
                        {(t.currentVersionNo || 0) > 0 && <span className="text-[11px] font-bold text-[#004776] bg-white border border-[#cbd5e1] px-2 py-0.5 rounded-md tabular-nums">v{t.currentVersionNo}</span>}
                        {dupMeta && (
                          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border tabular-nums ${dupMeta.isExact ? 'text-[#b42318] bg-[#fdeceb] border-[#f5c2c7]' : 'text-[#92400e] bg-[#fef3c7] border-[#fcd34d]'}`}>
                            {duplicateOnly ? `Nhóm #${dupMeta.groupIndex} · ` : ''}
                            {dupMeta.isExact ? `Trùng 100% (×${dupMeta.count})` : `Tương đồng ${dupMeta.similarityPct}% (×${dupMeta.count})`}
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm sm:text-[15px] font-bold text-[#004776] leading-snug">{t.tenCongViec}</h3>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#20446c]">
                        <span className="inline-flex items-center gap-1"><User className="w-3.5 h-3.5 text-[#006cee] shrink-0" />Người kê khai: <strong className="text-[#004776]">{t.ownerName}</strong> ({t.ownerTitle || t.ownerEmail})</span>
                        <span>• Đơn vị: <strong className="text-[#004776]">{t.unitCode}</strong></span>
                        {submittedDateIso && <span className="tabular-nums">• Nộp: {new Date(submittedDateIso).toLocaleDateString('vi-VN')}</span>}
                        {t.updatedAt && <span className="tabular-nums">• Cập nhật: <strong className="text-[#004776]">{formatApprovalDateTime(t.updatedAt)}</strong></span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                      <span className="px-2.5 py-1 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] text-[#20446c]">Sản lượng: <strong className="text-[#004776]">{t.soSpNam}</strong> SP</span>
                      <span className="px-2.5 py-1 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] text-[#20446c]">Thời gian: <strong className="text-[#004776]">{t.phutThucTe}</strong> phút/SP</span>
                      {t.gioBoSung > 0 && <span className="px-2.5 py-1 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] text-[#20446c]">Giờ bổ sung: <strong className="text-[#004776]">+{t.gioBoSung}</strong> giờ</span>}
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
                      {t.isMergedToB1B2 && <span className="text-[11px] font-bold text-[#008f5d] bg-[#e6f9f1] px-2.5 py-0.5 rounded-full border border-[#a7f3d0]">Đã đưa vào Biểu A2 &amp; B1</span>}
                    </div>
                    <TicketApprovalProgress ticket={t} />
                    <UnitTicketActionButtons
                      ticket={t} canonical={canonical} isLeader={isLeader} isOwnTicket={isOwnTicket} isOwnLeaderTicket={isOwnLeaderTicket}
                      onViewTicket={onViewTicket} onPrintTicket={onPrintTicket} onEditTicket={onEditTicket} onCoordTicket={onCoordTicket}
                      onSubmitTicket={onSubmitTicket} onApproveTicket={onApproveTicket} onRequestChanges={onRequestChanges}
                      onMergeTicket={onMergeTicket} onRevokeApproval={onRevokeApproval} onCancelTicket={onCancelTicket}
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
      {displayedTickets.length > pageSize && (
        <div className="px-4 py-2.5 bg-[#f8fafc] border-t border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2 text-xs text-[#004776] tabular-nums">
          <span>Hiển thị <strong>{pagedTickets.length}</strong> / <strong>{displayedTickets.length}</strong> phiếu</span>
          <div className="flex items-center gap-2">
            <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} aria-label="Số phiếu mỗi trang" className="h-7 px-2 rounded border border-[#cbd5e1] bg-white text-[#004776]">
              <option value={25}>25 / trang</option>
              <option value={50}>50 / trang</option>
            </select>
            <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-7 px-2.5 rounded border border-[#cbd5e1] bg-white disabled:opacity-40 cursor-pointer">Trước</button>
            <span className="font-semibold">Trang {safePage}/{totalPages}</span>
            <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-7 px-2.5 rounded border border-[#cbd5e1] bg-white disabled:opacity-40 cursor-pointer">Sau</button>
          </div>
        </div>
      )}
    </div>
  );
}
