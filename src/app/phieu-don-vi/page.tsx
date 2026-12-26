'use client';

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentOperatorSession, OperatorSession } from '@/services/telemetry/operator-session';
import { syncOperatorAccountWithServer } from '@/services/auth/account-client';
import { findHcmuteUnit } from '@/configs/hcmute-units';
import { StaffWorkTicket, toCanonicalStatus } from '@/types/staff-ticket';
import { UnitTicketsReviewList } from '@/components/staff-portal/UnitTicketsReviewList';
import { UnitReviewMode } from '@/components/staff-portal/UnitTicketsFilterBar';
import { UnitTicketsHeaderBar } from '@/components/staff-portal/UnitTicketsHeaderBar';
import { StaffTicketDetailModal } from '@/components/staff-portal/StaffTicketDetailModal';
import { StaffTicketPrintModal } from '@/components/staff-portal/StaffTicketPrintModal';
import { StaffTicketRevisionModal, TicketModerationModalMode } from '@/components/staff-portal/StaffTicketRevisionModal';
import { StaffTicketMergePreviewModal } from '@/components/staff-portal/StaffTicketMergePreviewModal';
import { LeaderAdjustTicketModal } from '@/components/staff-portal/LeaderAdjustTicketModal';
import { TransferTicketUnitModal } from '@/components/staff-portal/TransferTicketUnitModal';
import { TransferredOutTicketsPanel } from '@/components/staff-portal/TransferredOutTicketsPanel';
import { AdminA2TicketImportModal } from '@/components/staff-portal/AdminA2TicketImportModal';
import { syncContextQueryParams } from '@/services/context/workbook-context';
import { PageWorkspaceSkeleton } from '@/components/ui/Skeleton';
import { fetchWithRetry, readJsonSafe } from '@/services/network/resilient-fetch';
import { useUnitA1Missions } from '@/components/staff-portal/useUnitA1Missions';
import { saveMissionTaskOrder } from '@/services/tickets/ticket-reorder-client';
import { runBatchApproveRequest, runBatchDeleteRequest } from '@/services/tickets/ticket-batch-client';
import { useSystemReadOnly } from '@/services/context/use-system-readonly';
import { getSystemReadCache, invalidateSystemReadCache, setSystemReadCache } from '@/services/query/system-read-cache';
export default function UnitTicketsManagementPage() {
  const router = useRouter();
  const [session, setSession] = useState<OperatorSession | null>(null);
  const [tickets, setTickets] = useState<StaffWorkTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<UnitReviewMode>('all');
  const [selectedUnit, setSelectedUnit] = useState<string>('ALL');
  const [detailTicket, setDetailTicket] = useState<StaffWorkTicket | null>(null);
  const [printTicket, setPrintTicket] = useState<StaffWorkTicket | null>(null);
  const [mergeTicket, setMergeTicket] = useState<StaffWorkTicket | null>(null), [adjustTicket, setAdjustTicket] = useState<StaffWorkTicket | null>(null);
  const [transferTicket, setTransferTicket] = useState<StaffWorkTicket | null>(null);
  const [moderationModal, setModerationModal] = useState<{ ticket: StaffWorkTicket; mode: TicketModerationModalMode; seq: number } | null>(null);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [serverUnitCounts, setServerUnitCounts] = useState<Record<string, number>>({});
  const [serverTotalCount, setServerTotalCount] = useState<number | null>(null);
  const isSyncingTokenRef = useRef(false);
  const loadSeqRef = useRef(0);
  const selectedUnitRef = useRef<string>('ALL');
  selectedUnitRef.current = selectedUnit;
  const resolveAuthHeaders = useCallback(async (op: OperatorSession) => {
    let token = op.accessToken;
    if (!token && !isSyncingTokenRef.current) {
      isSyncingTokenRef.current = true;
      try { await syncOperatorAccountWithServer(op); token = getCurrentOperatorSession()?.accessToken || token; }
      finally { isSyncingTokenRef.current = false; }
    }
    const headers: Record<string, string> = { 'x-actor-email': op.email };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }, []);
  const loadAdminUnitCounts = useCallback(async (op: OperatorSession) => {
    if (op.role !== 'admin') return;
    const cachedCounts = getSystemReadCache<{ unitCounts: Record<string, number>; totalCount: number }>('tickets-counts', 90_000);
    if (cachedCounts) {
      setServerUnitCounts(cachedCounts.unitCounts);
      setServerTotalCount(cachedCounts.totalCount);
    }
    try {
      const res = await fetch('/api/tickets?countsOnly=1', { headers: await resolveAuthHeaders(op), cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      if (json.unitCounts && typeof json.unitCounts === 'object') setServerUnitCounts(json.unitCounts);
      if (typeof json.totalCount === 'number') setServerTotalCount(json.totalCount);
      if (json.unitCounts && typeof json.totalCount === 'number') setSystemReadCache('tickets-counts', { unitCounts: json.unitCounts, totalCount: json.totalCount });
    } catch { /* bỏ qua lỗi mạng khi đếm tổng */ }
  }, [resolveAuthHeaders]);

  const loadTicketsData = useCallback(async (op: OperatorSession, showSpinner = false, unitOverride?: string) => {
    const seq = ++loadSeqRef.current;
    const targetUnit = op.role === 'admin' ? (unitOverride || selectedUnitRef.current || op.unitCode || 'ALL') : op.unitCode;
    const cacheKey = `tickets-mgmt:${op.role}:${targetUnit.toUpperCase()}`;
    const cachedList = getSystemReadCache<StaffWorkTicket[]>(cacheKey, 90_000);
    if (cachedList) { setTickets(cachedList); setLoading(false); }
    else if (showSpinner) setLoading(true);
    try {
      const res = await fetch(`/api/tickets?email=${encodeURIComponent(op.email)}&unitCode=${encodeURIComponent(targetUnit)}`, { headers: await resolveAuthHeaders(op), cache: 'no-store' });
      if (res.ok && seq === loadSeqRef.current) {
        const list: StaffWorkTicket[] = (await res.json()).unitTickets || [];
        setTickets(setSystemReadCache(cacheKey, list));
        if (op.role === 'admin' && targetUnit !== 'ALL') setServerUnitCounts((prev) => ({ ...prev, [targetUnit.toUpperCase()]: list.length }));
      }
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [resolveAuthHeaders]);

  useEffect(() => {
    const cur = getCurrentOperatorSession();
    if (!cur) { router.replace('/login?redirect=/phieu-don-vi'); return; }
    setSession(cur);

    const applyUrlParams = (reload = false) => {
      const params = new URLSearchParams(window.location.search);
      const uParam = (params.get('unitCode') || params.get('unit') || '').trim().toUpperCase();
      const nextU = cur.role !== 'admin' ? cur.unitCode : (uParam ? (uParam === 'ALL' ? 'ALL' : findHcmuteUnit(uParam).code) : (cur.unitCode || 'TCNS'));
      setSelectedUnit(nextU);
      const mParam = params.get('tab') || params.get('mode');
      setMode(mParam === 'pending' || mParam === 'approved' || mParam === 'draft' || mParam === 'all' ? mParam : 'all');
      if (reload) loadTicketsData(cur, true, nextU);
      return nextU;
    };
    const initialUnit = applyUrlParams(false);
    const onPopState = () => applyUrlParams(true);
    const onOperatorChanged = () => {
      const next = getCurrentOperatorSession();
      if (!next) { router.replace('/login'); return; }
      setSession(next);
      loadTicketsData(next, false, next.role === 'admin' ? selectedUnitRef.current : next.unitCode);
      if (next.role === 'admin') loadAdminUnitCounts(next);
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('vtvl-operator-changed', onOperatorChanged);
    loadTicketsData(cur, true, initialUnit);
    if (cur.role === 'admin') loadAdminUnitCounts(cur);
    return () => { window.removeEventListener('popstate', onPopState); window.removeEventListener('vtvl-operator-changed', onOperatorChanged); };
  }, [router, loadTicketsData, loadAdminUnitCounts]);

  const { readOnly: isSystemReadOnly, locks: systemLocks } = useSystemReadOnly();
  const isAdmin = session?.role === 'admin';
  const isReviewLocked = Boolean(!isAdmin && session?.role === 'unit_leader' && (isSystemReadOnly || systemLocks.ticketReview.unit_leader));
  const isLeader = isAdmin || (session?.role === 'unit_leader' && !isReviewLocked);
  const authHeaders = useMemo<Record<string, string>>(() => {
    const h: Record<string, string> = {};
    if (session?.email) h['x-actor-email'] = session.email;
    if (session?.accessToken) h.Authorization = `Bearer ${session.accessToken}`;
    return h;
  }, [session]);
  const a1Missions = useUnitA1Missions(session ? (isAdmin ? selectedUnit : session.unitCode) : null, authHeaders);

  const unitCounts = useMemo(() => {
    if (isAdmin && Object.keys(serverUnitCounts).length > 0) return serverUnitCounts;
    const map: Record<string, number> = {};
    for (const t of tickets) {
      const uc = (t.unitCode || '').toUpperCase();
      if (uc) map[uc] = (map[uc] || 0) + 1;
    }
    return map;
  }, [isAdmin, serverUnitCounts, tickets]);
  const totalTicketsCount = isAdmin && serverTotalCount !== null ? serverTotalCount : tickets.length;

  const scopedTickets = useMemo(() => {
    if (!isAdmin || selectedUnit === 'ALL') return tickets;
    const uc = selectedUnit.toUpperCase();
    return tickets.filter((t) => (t.unitCode || '').toUpperCase() === uc);
  }, [tickets, isAdmin, selectedUnit]);

  const { pendingCount, approvedCount, draftCount } = useMemo(() => {
    let pending = 0, approved = 0, draft = 0;
    for (const t of scopedTickets) {
      const c = toCanonicalStatus(t.status);
      if (c === 'submitted' || c === 'resubmitted' || c === 'changes_requested') pending += 1;
      else if (c === 'approved') approved += 1;
      else if (c === 'draft') draft += 1;
    }
    return { pendingCount: pending, approvedCount: approved, draftCount: draft };
  }, [scopedTickets]);

  const sendPatchAction = async (payload: Record<string, unknown>) => {
    if (!session) return false;
    const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(await resolveAuthHeaders(session)) };
    try {
      const res = await fetchWithRetry('/api/tickets', { method: 'PATCH', headers, body: JSON.stringify(payload) }, 2, 30000);
      if (res.ok) { invalidateSystemReadCache(); loadTicketsData(session, false); return true; }
      const err = await readJsonSafe<{ error?: string }>(res);
      alert(err?.error || `Thao tác xử lý phiếu không thành công (HTTP ${res.status}).`);
      return false;
    } catch {
      alert('Không kết nối được với máy chủ sau nhiều lần thử. Vui lòng thử lại sau vài giây.');
      return false;
    }
  };

  const handleApprove = async (t: StaffWorkTicket) => {
    if (!session || !window.confirm(`Xác nhận phê duyệt phiếu [${t.maCongViec} - ${t.tenCongViec}] của đơn vị [${t.unitCode}] và tự động đưa vào Biểu A2 & B1?`)) return;
    await sendPatchAction({ ticketId: t.id, action: 'approve', unitCode: t.unitCode });
  };

  const handleBatchApprove = async (targetTickets: StaffWorkTicket[]) => {
    if (!session || targetTickets.length === 0) return;
    await runBatchApproveRequest(targetTickets, await resolveAuthHeaders(session), async () => {
      invalidateSystemReadCache(); await loadTicketsData(session, true); if (isAdmin) await loadAdminUnitCounts(session);
    });
  };
  const handleBatchDelete = async (targetTickets: StaffWorkTicket[]) => {
    if (!session || targetTickets.length === 0) return;
    await runBatchDeleteRequest(targetTickets, await resolveAuthHeaders(session), async () => {
      invalidateSystemReadCache(); await loadTicketsData(session, true); if (isAdmin) await loadAdminUnitCounts(session);
    });
  };

  const handleRevisionSubmit = (t: StaffWorkTicket, m: TicketModerationModalMode) => setModerationModal({ ticket: t, mode: m, seq: Date.now() });
  const handleModerationSubmit = async (t: StaffWorkTicket, reason: string) => {
    const m = moderationModal?.mode || 'request_changes';
    await sendPatchAction({ ticketId: t.id, action: m === 'request_changes' ? 'changes_requested' : m, reason, unitCode: t.unitCode });
  };
  const handleMergeSubmit = async (t: StaffWorkTicket) => { await sendPatchAction({ ticketId: t.id, action: 'merge', unitCode: t.unitCode }); };
  const handleSubmitTicket = async (t: StaffWorkTicket) => {
    const isResubmit = toCanonicalStatus(t.status) === 'changes_requested';
    if (!window.confirm(`Xác nhận ${isResubmit ? 'nộp lại' : 'nộp'} phiếu [${t.maCongViec} - ${t.tenCongViec}] thay cho ${t.ownerName || t.ownerEmail}?`)) return;
    await sendPatchAction({ ticketId: t.id, action: isResubmit ? 'resubmit' : 'submit', unitCode: t.unitCode });
  };
  const handleCancelOrDelete = async (t: StaffWorkTicket) => {
    if (toCanonicalStatus(t.status) === 'draft') {
      if (!session || !window.confirm(`Xác nhận xóa vĩnh viễn phiếu nháp [${t.maCongViec} - ${t.tenCongViec}] của ${t.ownerName || t.ownerEmail}?`)) return;
      const res = await fetch(`/api/tickets?id=${encodeURIComponent(t.id)}`, { method: 'DELETE', headers: await resolveAuthHeaders(session) });
      if (res.ok) { invalidateSystemReadCache(); loadTicketsData(session, false); return; }
      const err = await readJsonSafe<{ error?: string }>(res);
      alert(err?.error || `Không thể xóa phiếu nháp (HTTP ${res.status}).`);
      return;
    }
    handleRevisionSubmit(t, 'cancel_ticket');
  };

  if (!session) return <div className="min-h-screen bg-[#f8fbff] p-3 sm:p-6"><PageWorkspaceSkeleton statusText="Đang tải không gian quản lý phiếu đơn vị..." /></div>;

  return (
    <div className="min-h-screen bg-[#f8fbff] text-[#004776] px-3.5 sm:px-5 lg:px-6 py-4 sm:py-5 print:p-0 print:m-0 print:bg-white print:min-h-0">
      <div className={`w-full space-y-4 print:space-y-0 print:max-w-none print:w-full ${(printTicket || detailTicket) ? 'print:hidden' : ''}`}>
        <UnitTicketsHeaderBar
          isAdmin={Boolean(isAdmin)} sessionUnitCode={session.unitCode} sessionUnitNameVi={session.unitNameVi} selectedUnit={selectedUnit}
          totalTicketsCount={totalTicketsCount} scopedCount={scopedTickets.length} pendingCount={pendingCount} approvedCount={approvedCount} draftCount={draftCount}
          unitCounts={unitCounts} mode={mode} loading={loading}
          onSelectUnit={(nextU) => { setSelectedUnit(nextU); syncContextQueryParams({ unitCode: nextU, tab: mode === 'all' ? null : mode }, 'push'); loadTicketsData(session, true, nextU); }}
          onSelectMode={(nextM) => { setMode(nextM); syncContextQueryParams({ tab: nextM === 'all' ? null : nextM, unitCode: selectedUnit }, 'push'); }}
          onRefresh={() => { loadTicketsData(session, true, selectedUnit); if (isAdmin) loadAdminUnitCounts(session); }}
          onOpenBulkImport={isAdmin ? () => setShowBulkImport(true) : undefined}
        />

        {isReviewLocked && (
          <div className="px-4 py-2.5 rounded-xl border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-900">
            Phòng Tổ chức – Nhân sự đang tạm khóa quyền duyệt, điều chỉnh và sắp xếp phiếu đối với Lãnh đạo đơn vị (chế độ chỉ xem).
          </div>
        )}

        <UnitTicketsReviewList
          tickets={tickets} loading={loading} mode={mode} unitFilter={selectedUnit}
          onUnitFilterChange={(u) => { setSelectedUnit(u); syncContextQueryParams({ unitCode: u, tab: mode === 'all' ? null : mode }, 'push'); loadTicketsData(session, true, u); }}
          currentUserRole={session.role} currentUserEmail={session.email}
          missionNames={a1Missions.names} a1MissionCodes={a1Missions.codes}
          onReorderMission={isLeader ? async (uc, mission, ids) => { const ok = await saveMissionTaskOrder(uc, mission, ids, authHeaders); if (ok) await loadTicketsData(session, false); return ok; } : undefined}
          onViewTicket={setDetailTicket} onPrintTicket={setPrintTicket}
          onEditTicket={(t) => router.push(`/phieu-cong-viec?editId=${encodeURIComponent(t.id)}`)}
          onSubmitTicket={isLeader ? handleSubmitTicket : undefined}
          onApproveTicket={isLeader ? handleApprove : undefined}
          onBatchApprove={isLeader ? handleBatchApprove : undefined}
          onBatchDelete={isLeader ? handleBatchDelete : undefined}
          onRequestChanges={isLeader ? (t) => handleRevisionSubmit(t, 'request_changes') : undefined}
          onLeaderAdjustTicket={isLeader ? setAdjustTicket : undefined}
          onMergeTicket={isLeader ? setMergeTicket : undefined}
          onRevokeApproval={isLeader ? (t) => handleRevisionSubmit(t, 'revoke_approval') : undefined}
          onTransferUnit={isAdmin ? setTransferTicket : undefined}
          onCancelTicket={isLeader ? handleCancelOrDelete : undefined}
        />
        <TransferredOutTicketsPanel
          scope="unit-out" unitCode={isAdmin ? selectedUnit : session.unitCode}
          email={session.email} accessToken={session.accessToken} refreshKey={tickets.length}
          onViewSnapshot={setDetailTicket} onPrintSnapshot={setPrintTicket}
        />
      </div>

      <StaffTicketDetailModal
        ticket={detailTicket} unitNameVi={detailTicket ? findHcmuteUnit(detailTicket.unitCode).nameVi : session.unitNameVi}
        currentUserRole={session.role} currentUserEmail={session.email} onClose={() => setDetailTicket(null)}
        onApprove={isLeader && !detailTicket?.id.startsWith('transfer-snap-') ? async (t) => { setDetailTicket(null); await handleApprove(t); } : undefined}
        onRequestChanges={isLeader && !detailTicket?.id.startsWith('transfer-snap-') ? (t) => { setDetailTicket(null); handleRevisionSubmit(t, 'request_changes'); } : undefined}
        onLeaderAdjust={isLeader && !detailTicket?.id.startsWith('transfer-snap-') ? (t) => { setDetailTicket(null); setAdjustTicket(t); } : undefined}
        onRevokeApproval={isLeader && !detailTicket?.id.startsWith('transfer-snap-') ? (t) => { setDetailTicket(null); handleRevisionSubmit(t, 'revoke_approval'); } : undefined}
        onCancelTicket={isLeader && !detailTicket?.id.startsWith('transfer-snap-') ? (t) => { setDetailTicket(null); handleCancelOrDelete(t); } : undefined}
      />
      <StaffTicketPrintModal ticket={printTicket} unitNameVi={printTicket ? findHcmuteUnit(printTicket.unitCode).nameVi : session.unitNameVi} onClose={() => setPrintTicket(null)} />
      {moderationModal && <StaffTicketRevisionModal key={`${moderationModal.ticket.id}-${moderationModal.mode}-${moderationModal.seq}`} ticket={moderationModal.ticket} mode={moderationModal.mode} onClose={() => setModerationModal(null)} onSubmit={handleModerationSubmit} />}
      <StaffTicketMergePreviewModal ticket={mergeTicket} onClose={() => setMergeTicket(null)} onConfirmMerge={handleMergeSubmit} />
      {adjustTicket && <LeaderAdjustTicketModal key={adjustTicket.id} ticket={adjustTicket} authHeaders={authHeaders} onClose={() => setAdjustTicket(null)} onSaved={() => { invalidateSystemReadCache(); loadTicketsData(session, false, selectedUnit); }} />}
      {isAdmin && transferTicket && <TransferTicketUnitModal key={transferTicket.id} ticket={transferTicket} authHeaders={authHeaders} onClose={() => setTransferTicket(null)} onTransferred={() => { invalidateSystemReadCache(); loadTicketsData(session, false, selectedUnit); loadAdminUnitCounts(session); }} />}
      {isAdmin && (
        <AdminA2TicketImportModal
          isOpen={showBulkImport} defaultUnitCode={selectedUnit} allTickets={tickets} authHeaders={authHeaders}
          onClose={() => setShowBulkImport(false)} onImported={() => { invalidateSystemReadCache(); loadTicketsData(session, false); }}
        />
      )}
    </div>
  );
}
