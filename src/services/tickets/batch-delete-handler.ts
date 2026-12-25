import { NextResponse } from 'next/server';
import { findHcmuteUnit } from '@/configs/hcmute-units';
import { recalculateGridFormulas } from '@/components/excel-grid/excel-grid-formulas';
import { CallerAuthContext } from '@/services/storage/server-auth-guard';
import { appendAuditLog, persistAuditLogToSupabase } from '@/services/storage/server-audit-store';
import { removeCoordinationDataForSurvey } from '@/services/storage/server-coordination-store';
import { withCrossProcessLock } from '@/services/storage/server-file-lock';
import { invalidateCacheTags, invalidateUnitMutationCache } from '@/services/storage/runtime-cache';
import { deleteTicketFromSupabase, isIsolatedLocalMode } from '@/services/storage/server-ticket-db';
import {
  appendTicketStatusHistory,
  bumpTicketMutationWatermark,
  getTicketById,
  loadTickets,
  persistTickets,
  syncSingleTicketFromSupabase,
  upsertTicketAndSyncUnit
} from '@/services/storage/server-ticket-store';
import { clearLocalMergeLinks, getTicketVersions } from '@/services/storage/server-ticket-version-store';
import {
  getOrCreateWorkbook,
  saveServerWorkbookAndPersist,
  syncServerWorkbooksFromSupabase,
  withUnitWorkbookLock
} from '@/services/storage/server-workbook-store';
import { isDatabaseConfigured, prisma } from '@/services/storage/prisma';
import { checkUnitWorkbookApprovedLock } from '@/services/workbooks/workbook-lock-guard';
import { StaffWorkTicket, toCanonicalStatus } from '@/types/staff-ticket';

async function batchUnmergeFromUnitWorkbook(
  unitCode: string,
  ticketsToRemove: StaffWorkTicket[],
  actorEmail: string,
  reasonLabel: string
): Promise<{ removedRows: number; unitWorkbookRevision: number }> {
  const unit = findHcmuteUnit(unitCode);
  const idSet = new Set(ticketsToRemove.map((t) => t.id));
  const a2IdSet = new Set(ticketsToRemove.map((t) => `a2-${t.id}`));
  const b1IdSet = new Set(ticketsToRemove.map((t) => `b1-${t.id}`));
  const codeSet = new Set(ticketsToRemove.map((t) => String(t.maCongViec || '').trim()).filter(Boolean));

  const res = await withUnitWorkbookLock(unit.code, async () => {
    await syncServerWorkbooksFromSupabase(false, unit.code);
    const wb = getOrCreateWorkbook(unit.code, '01/10/2025–30/9/2026', actorEmail, 'Quản trị viên / Lãnh đạo đơn vị');
    const curA2 = wb.data.A2 || [];
    const curB1 = wb.data.B1 || [];

    const matchA2 = (r: { id?: string; sourceTicketId?: unknown; maCongViec?: unknown }) => {
      const src = String(r.sourceTicketId || '').trim();
      if (src && idSet.has(src)) return true;
      if (r.id && a2IdSet.has(r.id)) return true;
      return !src && codeSet.has(String(r.maCongViec || '').trim());
    };
    const matchB1 = (r: { id?: string; sourceTicketId?: unknown; maCongViec?: unknown }) => {
      const src = String(r.sourceTicketId || '').trim();
      if (src && idSet.has(src)) return true;
      if (r.id && b1IdSet.has(r.id)) return true;
      return !src && codeSet.has(String(r.maCongViec || '').trim());
    };

    const nextA2 = curA2.filter((r) => !matchA2(r));
    const nextB1 = curB1.filter((r) => !matchB1(r));
    const removedRows = (curA2.length - nextA2.length) + (curB1.length - nextB1.length);
    let rev = wb.currentRevision;

    if (removedRows > 0) {
      const remainingCodes = new Set(nextA2.map((r) => String(r.maCongViec || '').trim()).filter(Boolean));
      const nextB2Ct = (wb.data.B2_CT || []).filter((c) => {
        const code = String(c.maCongViec || '').trim();
        return !codeSet.has(code) || remainingCodes.has(code);
      });
      const recalculated = recalculateGridFormulas({ ...wb.data, A2: nextA2, B1: nextB1, B2_CT: nextB2Ct }, unit.code, unit.nameVi);
      const saved = await saveServerWorkbookAndPersist({
        workbookId: wb.id, baseRevision: wb.currentRevision, data: recalculated,
        actorEmail, actorTitle: 'Quản trị viên / Lãnh đạo đơn vị',
        changeSummary: `[Xóa hàng loạt ${ticketsToRemove.length} phiếu] ${reasonLabel}`,
        unitCode: unit.code
      });
      if (saved.conflict) {
        throw Object.assign(new Error('Xung đột phiên bản bảng tính khi gỡ hàng loạt phiếu.'), { code: 'REVISION_CONFLICT', status: 409 });
      }
      rev = saved.currentRevision || wb.currentRevision;
    }
    return { removedRows, unitWorkbookRevision: rev };
  });

  for (const tid of idSet) clearLocalMergeLinks(tid);
  if (!isIsolatedLocalMode() && isDatabaseConfigured()) {
    await prisma.work_survey_merge_links.deleteMany({ where: { survey_id: { in: Array.from(idSet) } } }).catch(() => {});
  }
  return res;
}

export async function executeBatchDeleteTickets(
  caller: CallerAuthContext,
  body: Record<string, unknown>
): Promise<NextResponse> {
  if (caller.isStaff || caller.isBgh) {
    return NextResponse.json({ error: 'Cán bộ không có quyền xóa hàng loạt phiếu đơn vị.', code: 'FORBIDDEN_STAFF_REVIEW' }, { status: 403 });
  }

  const rawIds = Array.isArray(body.ticketIds) ? body.ticketIds : [];
  const ticketIds = Array.from(new Set(rawIds.map((x) => String(x || '').trim()).filter(Boolean)));
  if (ticketIds.length === 0) {
    return NextResponse.json({ error: 'Chưa chọn phiếu nào để xóa.', code: 'INVALID_ID' }, { status: 400 });
  }
  const maxLimit = caller.isAdmin ? 400 : 150;
  if (ticketIds.length > maxLimit) {
    return NextResponse.json({ error: `Mỗi lượt chỉ xóa tối đa ${maxLimit} phiếu.`, code: 'BATCH_TOO_LARGE' }, { status: 400 });
  }

  const rawReason = String(body.reason || body.note || '').trim();
  const resolved: StaffWorkTicket[] = [];
  const failed: string[] = [];

  for (const tid of ticketIds) {
    let t = getTicketById(tid);
    if (!t) t = await syncSingleTicketFromSupabase(tid).catch(() => null);
    if (!t || t.isArchived) { failed.push(tid); continue; }
    if (!caller.isAdmin && t.unitCode.toUpperCase() !== caller.unitCode.toUpperCase()) {
      return NextResponse.json({ error: 'Lãnh đạo đơn vị chỉ thao tác trên phiếu thuộc đơn vị mình.', code: 'FORBIDDEN_CROSS_UNIT' }, { status: 403 });
    }
    resolved.push(t);
  }

  const hasNonDraft = resolved.some((t) => toCanonicalStatus(t.status) !== 'draft');
  if (hasNonDraft && !rawReason) {
    return NextResponse.json({ error: 'Vui lòng nhập lý do hủy / xóa đối với các phiếu đã nộp hoặc đã duyệt.', code: 'MISSING_REVISION_REASON' }, { status: 400 });
  }
  const cleanReason = rawReason || 'Xóa hàng loạt phiếu nháp';

  const byUnit = new Map<string, StaffWorkTicket[]>();
  for (const t of resolved) {
    const uc = t.unitCode.toUpperCase();
    const arr = byUnit.get(uc) || [];
    arr.push(t);
    byUnit.set(uc, arr);
  }

  for (const uc of byUnit.keys()) {
    const lockErr = await checkUnitWorkbookApprovedLock(uc);
    if (lockErr) return lockErr;
  }

  let deletedCount = 0;
  let removedWorkbookRows = 0;
  const unitWorkbookRevisions: Record<string, number> = {};

  for (const [uc, unitTickets] of byUnit.entries()) {
    await withCrossProcessLock(`ticket_unit_${uc}`, async () => {
      const nowIso = new Date().toISOString();
      const unmerged = await batchUnmergeFromUnitWorkbook(uc, unitTickets, caller.email, cleanReason);
      removedWorkbookRows += unmerged.removedRows;
      unitWorkbookRevisions[uc] = unmerged.unitWorkbookRevision;

      const store = loadTickets();
      const codes: string[] = [];
      const CHUNK_SIZE = 15;

      for (let i = 0; i < unitTickets.length; i += CHUNK_SIZE) {
        const chunk = unitTickets.slice(i, i + CHUNK_SIZE);
        await Promise.all(chunk.map(async (item) => {
          const latest = store.get(item.id) || item;
          const curCanon = toCanonicalStatus(latest.status);
          removeCoordinationDataForSurvey(latest.id);
          const hasHistory = getTicketVersions(latest.id).length > 0 || (latest.statusHistory || []).length > 0;

          if (curCanon === 'draft' && !hasHistory) {
            await deleteTicketFromSupabase(latest.id);
            store.delete(latest.id);
            bumpTicketMutationWatermark(uc, latest.id);
          } else {
            const archived = await upsertTicketAndSyncUnit({
              ...latest,
              isArchived: true,
              revisionReason: `[Đã hủy hàng loạt] ${cleanReason}`,
              revisionRequestedBy: caller.email,
              revisionRequestedAt: nowIso,
              isMergedToB1B2: false,
              mergedAt: undefined, mergedBy: undefined, mergedByName: undefined,
              a2RowId: undefined, b1RowId: undefined, b2RowId: undefined
            });
            await appendTicketStatusHistory(archived.ticket, {
              surveyId: latest.id, fromStatus: curCanon, toStatus: curCanon,
              action: 'CANCEL_TICKET', reason: cleanReason,
              actorId: caller.email, actorRole: caller.role, unitId: uc
            });
          }
          deletedCount += 1;
          codes.push(latest.maCongViec);
        }));
      }

      persistTickets();
      invalidateUnitMutationCache(uc);

      if (codes.length > 0) {
        const audit = appendAuditLog({
          unitCode: uc, unitName: findHcmuteUnit(uc).nameVi, action: 'XÓA_HÀNG_LOẠT_PHIẾU',
          targetId: unitTickets[0].id, targetEntity: 'staff_work_tickets',
          details: `Xóa hàng loạt ${codes.length} phiếu (${codes.slice(0, 5).join(', ')}${codes.length > 5 ? '…' : ''}, gỡ ${unmerged.removedRows} dòng A2/B1): ${cleanReason}`,
          actorEmail: caller.email, actorRole: caller.role
        });
        void persistAuditLogToSupabase(audit).catch(() => {});
      }
    });
  }

  invalidateCacheTags(['tickets', 'workbooks', 'overview-stats', 'unit-monitor', 'coordination']);
  return NextResponse.json({ ok: true, deletedCount, removedWorkbookRows, failed, unitWorkbookRevisions });
}
