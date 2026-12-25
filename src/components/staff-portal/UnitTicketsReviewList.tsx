'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { StaffWorkTicket, toCanonicalStatus } from '@/types/staff-ticket';
import { UnitTicketsBatchActionBar } from './UnitTicketsBatchActionBar';
import { UnitTicketsDuplicateBar } from './UnitTicketsDuplicateBar';
import { TicketListSkeleton } from '@/components/ui/Skeleton';
import { ApprovedSubFilter, PendingSubFilter, UnitReviewMode, UnitTicketsFilterBar } from './UnitTicketsFilterBar';
import { buildPendingCascadeState } from './unit-tickets-cascade-helpers';
import { getEffectiveTicketValues } from '@/services/tickets/leader-adjustment-helpers';
import { UnitTicketCard, UnitTicketCardHandlers } from './UnitTicketCard';
import { UnitTicketsMissionView, UnitTicketsViewMode } from './UnitTicketsMissionView';
import { buildTicketDuplicateIndex, DuplicateSimilarityThreshold, filterAndGroupDuplicateTickets } from '@/services/tickets/ticket-duplicate-helpers';
import { buildMissionFilterOptions, buildMissionSummaries, createMissionNameResolver } from '@/services/tickets/ticket-mission-helpers';

interface UnitTicketsReviewListProps extends UnitTicketCardHandlers {
  tickets: StaffWorkTicket[];
  loading: boolean;
  currentUserRole?: 'admin' | 'bgh' | 'unit_leader' | 'staff';
  currentUserEmail?: string;
  mode?: UnitReviewMode;
  unitFilter?: string;
  onUnitFilterChange?: (unitCode: string) => void;
  onBatchApprove?: (tickets: StaffWorkTicket[]) => Promise<void>;
  onBatchDelete?: (tickets: StaffWorkTicket[]) => Promise<void>;
  /** Tên nhiệm vụ theo Biểu A1 thực tế của đơn vị đang xem (mã → tên). */
  missionNames?: Record<string, string>;
  /** Danh sách mã nhiệm vụ tại Biểu A1 (để hiện cả nhiệm vụ chưa có công việc). */
  a1MissionCodes?: string[];
  /** Lưu thứ tự công việc trong nhiệm vụ (chỉ Lãnh đạo/Admin). */
  onReorderMission?: (unitCode: string, missionCode: string, orderedIds: string[]) => Promise<boolean>;
}

const sameMission = (t: StaffWorkTicket, code: string) => String(getEffectiveTicketValues(t).maNhiemVu || '').trim().toUpperCase() === code.toUpperCase();

export function UnitTicketsReviewList({
  tickets, loading, currentUserRole, currentUserEmail, mode = 'all', unitFilter: controlledUnitFilter,
  onBatchApprove, onBatchDelete, missionNames, a1MissionCodes, onReorderMission, onUnitFilterChange: _onUnitFilterChange, ...handlers
}: UnitTicketsReviewListProps) {
  void _onUnitFilterChange;
  const isLeader = currentUserRole === 'unit_leader' || currentUserRole === 'admin';
  const isAdmin = currentUserRole === 'admin';
  const [internalUnitFilter, setInternalUnitFilter] = useState('ALL');
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setInternalUnitFilter((new URLSearchParams(window.location.search).get('unitCode') || 'ALL').toUpperCase());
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
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);
  const [missionFilter, setMissionFilter] = useState('ALL');
  const [duplicateOnly, setDuplicateOnly] = useState(false);
  const [duplicateThreshold, setDuplicateThreshold] = useState<DuplicateSimilarityThreshold>(75);
  const [viewMode, setViewMode] = useState<UnitTicketsViewMode>('mission');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const resolveMissionName = useMemo(() => createMissionNameResolver(missionNames || {}), [missionNames]);

  const unitScopedTickets = useMemo(() => {
    if (!isAdmin || !activeUnitFilter || activeUnitFilter === 'ALL') return tickets;
    const uc = activeUnitFilter.toUpperCase();
    return tickets.filter((t) => (t.unitCode || '').toUpperCase() === uc);
  }, [tickets, isAdmin, activeUnitFilter]);

  const owners = useMemo(() => Array.from(new Set(unitScopedTickets.map((t) => t.ownerName || t.ownerEmail))), [unitScopedTickets]);
  const missionOptions = useMemo(() => {
    const pool = mode === 'draft' ? unitScopedTickets.filter((t) => toCanonicalStatus(t.status) === 'draft') : unitScopedTickets;
    return buildMissionFilterOptions(buildMissionSummaries(pool, resolveMissionName));
  }, [unitScopedTickets, mode, resolveMissionName]);

  const { unmergedCount, mergedCount } = useMemo(() => {
    let unmergedCount = 0, mergedCount = 0;
    for (const t of unitScopedTickets) {
      if (toCanonicalStatus(t.status) === 'approved') { if (t.isMergedToB1B2) mergedCount += 1; else unmergedCount += 1; }
    }
    return { unmergedCount, mergedCount };
  }, [unitScopedTickets]);

  const pendingCascade = useMemo(
    () => buildPendingCascadeState(unitScopedTickets, pendingMissionFilter, pendingOwnerFilter, pendingSubFilter, resolveMissionName),
    [unitScopedTickets, pendingMissionFilter, pendingOwnerFilter, pendingSubFilter, resolveMissionName]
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
      if (missionFilter !== 'ALL') list = list.filter((t) => sameMission(t, missionFilter));
      list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    } else {
      if (statusFilter !== 'ALL') list = list.filter((t) => toCanonicalStatus(t.status) === statusFilter);
      if (ownerFilter !== 'ALL') list = list.filter((t) => (t.ownerName || t.ownerEmail) === ownerFilter);
      if (missionFilter !== 'ALL') list = list.filter((t) => sameMission(t, missionFilter));
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((t) => {
        const eff = getEffectiveTicketValues(t);
        return t.tenCongViec.toLowerCase().includes(q) || eff.tenCongViec.toLowerCase().includes(q) || t.maCongViec.toLowerCase().includes(q) ||
          (t.sanPham || '').toLowerCase().includes(q) || (eff.sanPham || '').toLowerCase().includes(q) ||
          (t.maNhiemVu || '').toLowerCase().includes(q) || (eff.maNhiemVu || '').toLowerCase().includes(q) ||
          t.ownerName.toLowerCase().includes(q) || t.ownerEmail.toLowerCase().includes(q);
      });
    }
    return list;
  }, [unitScopedTickets, mode, pendingCascade, approvedSubFilter, statusFilter, ownerFilter, missionFilter, search]);

  const duplicateIndex = useMemo(() => buildTicketDuplicateIndex(baseDisplayedTickets, duplicateThreshold), [baseDisplayedTickets, duplicateThreshold]);
  const displayedTickets = useMemo(
    () => (duplicateOnly ? filterAndGroupDuplicateTickets(baseDisplayedTickets, duplicateIndex) : baseDisplayedTickets),
    [baseDisplayedTickets, duplicateIndex, duplicateOnly]
  );

  const canReorderMissions = mode === 'all' && statusFilter === 'ALL' && ownerFilter === 'ALL' && !search.trim() && !duplicateOnly;
  const showEmptyA1 = canReorderMissions && missionFilter === 'ALL';
  const missionSummaries = useMemo(
    () => buildMissionSummaries(displayedTickets, resolveMissionName, showEmptyA1 ? a1MissionCodes : []),
    [displayedTickets, resolveMissionName, showEmptyA1, a1MissionCodes]
  );

  const totalPages = Math.max(1, Math.ceil(displayedTickets.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedTickets = useMemo(() => displayedTickets.slice((safePage - 1) * pageSize, safePage * pageSize), [displayedTickets, safePage, pageSize]);

  const emptyText = mode === 'pending' ? 'Hiện tại không có phiếu nào đang chờ duyệt hoặc yêu cầu bổ sung.' : mode === 'approved' ? 'Chưa có phiếu nào được phê duyệt.' : mode === 'draft' ? 'Hiện tại không có phiếu nào đang lưu nháp.' : 'Không có phiếu công việc phù hợp điều kiện lọc.';
  const approvableTickets = useMemo(() => {
    if (!isLeader || !onBatchApprove) return [];
    return displayedTickets.filter((t) => { const c = toCanonicalStatus(t.status); return c === 'submitted' || c === 'resubmitted'; });
  }, [displayedTickets, isLeader, onBatchApprove]);
  const selectableTickets = useMemo(
    () => (isLeader && onBatchDelete ? displayedTickets : approvableTickets),
    [isLeader, onBatchDelete, displayedTickets, approvableTickets]
  );
  const selectableIdSet = useMemo(() => new Set(selectableTickets.map((t) => t.id)), [selectableTickets]);
  const selectedTickets = useMemo(() => selectableTickets.filter((t) => selectedIds.has(t.id)), [selectableTickets, selectedIds]);
  const selectedApprovable = useMemo(() => approvableTickets.filter((t) => selectedIds.has(t.id)), [approvableTickets, selectedIds]);
  const allSelected = selectableTickets.length > 0 && selectedTickets.length === selectableTickets.length;
  const toggleSelectOne = (id: string) => setSelectedIds((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleSelectAll = () => setSelectedIds(allSelected ? new Set() : new Set(selectableTickets.map((t) => t.id)));
  const toggleSelectMission = (ids: string[]) => setSelectedIds((prev) => {
    const next = new Set(prev);
    const everyIn = ids.length > 0 && ids.every((id) => next.has(id));
    for (const id of ids) { if (everyIn) next.delete(id); else next.add(id); }
    return next;
  });
  const runBatchApprove = async () => { if (!onBatchApprove || selectedApprovable.length === 0) return; setIsBatchApproving(true); try { await onBatchApprove(selectedApprovable); setSelectedIds(new Set()); } finally { setIsBatchApproving(false); } };
  const runBatchDelete = async () => { if (!onBatchDelete || selectedTickets.length === 0) return; setIsBatchDeleting(true); try { await onBatchDelete(selectedTickets); setSelectedIds(new Set()); } finally { setIsBatchDeleting(false); } };

  const renderCard = (t: StaffWorkTicket) => (
    <UnitTicketCard
      key={t.id} ticket={t} missionName={resolveMissionName(getEffectiveTicketValues(t).maNhiemVu, t.unitCode, t)}
      isLeader={isLeader} currentUserRole={currentUserRole} currentUserEmail={currentUserEmail}
      selectable={selectableIdSet.has(t.id)} selected={selectedIds.has(t.id)} onToggleSelect={toggleSelectOne}
      dupMeta={duplicateIndex.byTicketId.get(t.id)} duplicateOnly={duplicateOnly} {...handlers}
    />
  );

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
        ownerFilter={ownerFilter} onOwnerFilterChange={setOwnerFilter} missionFilter={missionFilter} onMissionFilterChange={(v) => { setMissionFilter(v); setPage(1); }}
        owners={owners} missions={missionOptions}
      />
      <UnitTicketsDuplicateBar
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        missionCount={missionSummaries.filter((s) => s.count > 0).length}
        taskCount={displayedTickets.length}
        duplicateTicketCount={duplicateIndex.duplicateTicketCount}
        duplicateGroupCount={duplicateIndex.duplicateGroupCount}
        exactTicketCount={duplicateIndex.exactTicketCount}
        similarTicketCount={duplicateIndex.similarTicketCount}
        threshold={duplicateThreshold}
        duplicateOnly={duplicateOnly}
        onChangeThreshold={(v) => { setDuplicateThreshold(v); setPage(1); }}
        onToggleDuplicateOnly={() => { setDuplicateOnly((v) => !v); setPage(1); }}
      />
      {isLeader && (onBatchApprove || onBatchDelete) && (
        <UnitTicketsBatchActionBar
          totalSelectableCount={selectableTickets.length} approvableCount={approvableTickets.length}
          selectedCount={selectedTickets.length} selectedApprovableCount={selectedApprovable.length}
          allSelected={allSelected} isApproving={isBatchApproving} isDeleting={isBatchDeleting}
          onToggleSelectAll={toggleSelectAll}
          onSelectOnlyApprovable={() => setSelectedIds(new Set(approvableTickets.map((t) => t.id)))}
          onClearSelection={() => setSelectedIds(new Set())}
          onBatchApprove={onBatchApprove ? runBatchApprove : undefined}
          onBatchDelete={onBatchDelete ? runBatchDelete : undefined}
        />
      )}

      {loading && tickets.length === 0 ? (
        <TicketListSkeleton rows={3} />
      ) : viewMode === 'mission' ? (
        <UnitTicketsMissionView
          summaries={missionSummaries} tickets={displayedTickets} renderCard={renderCard}
          selectedIds={isLeader && (onBatchApprove || onBatchDelete) ? selectedIds : undefined}
          onToggleSelectMission={isLeader && onBatchDelete ? toggleSelectMission : undefined}
          canReorder={isLeader && canReorderMissions && Boolean(onReorderMission)}
          onSaveOrder={onReorderMission ? (mission, uc, ids) => onReorderMission(uc, mission, ids) : undefined}
        />
      ) : displayedTickets.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#20446c]">{emptyText}</div>
      ) : (
        <div className="divide-y divide-[#eef3f8]">{pagedTickets.map(renderCard)}</div>
      )}

      {viewMode === 'list' && displayedTickets.length > pageSize && (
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
