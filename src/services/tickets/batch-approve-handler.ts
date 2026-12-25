import { NextResponse } from 'next/server';
import { CallerAuthContext } from '@/services/storage/server-auth-guard';
import { normalizeEmail } from '@/services/storage/server-workbook-store';
import {
  appendTicketStatusHistory,
  getTicketById,
  syncSingleTicketFromSupabase,
  upsertTicketAndSyncUnit
} from '@/services/storage/server-ticket-store';
import { batchReconcileUnitTicketsUnlocked } from '@/services/storage/server-ticket-merge';
import { withCrossProcessLock } from '@/services/storage/server-file-lock';
import { appendAuditLog, persistAuditLogToSupabase } from '@/services/storage/server-audit-store';
import { getRecordedIdempotencyResponse, saveIdempotencyResponse } from '@/services/storage/server-mission-counter';
import { checkUnitWorkbookApprovedLock } from '@/services/workbooks/workbook-lock-guard';
import { findHcmuteUnit } from '@/configs/hcmute-units';
import { StaffWorkTicket, toCanonicalStatus } from '@/types/staff-ticket';

export async function executeBatchApproveTickets(
  caller: CallerAuthContext,
  body: Record<string, unknown>
): Promise<NextResponse> {
  if (caller.isStaff || caller.isBgh) {
    return NextResponse.json(
      { error: 'Cán bộ không có quyền duyệt hàng loạt phiếu.', code: 'FORBIDDEN_STAFF_REVIEW' },
      { status: 403 }
    );
  }
  const rawIds = Array.isArray(body.ticketIds) ? body.ticketIds : [];
  const ticketIds = Array.from(new Set(rawIds.map((x) => String(x || '').trim()).filter(Boolean)));
  if (ticketIds.length === 0) {
    return NextResponse.json({ error: 'Chưa chọn phiếu nào để duyệt.', code: 'INVALID_ID' }, { status: 400 });
  }
  if (ticketIds.length > 100) {
    return NextResponse.json({ error: 'Mỗi lượt chỉ duyệt tối đa 100 phiếu.', code: 'BATCH_TOO_LARGE' }, { status: 400 });
  }

  const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
  if (idempotencyKey) {
    const cached = await getRecordedIdempotencyResponse(idempotencyKey, 'patch_batch_approve');
    if (cached) return NextResponse.json({ ...cached, idempotent: true });
  }

  const resolvedTickets: StaffWorkTicket[] = [];
  const failed: string[] = [];
  for (const tid of ticketIds) {
    let t = getTicketById(tid);
    if (!t) t = await syncSingleTicketFromSupabase(tid).catch(() => null);
    if (!t) { failed.push(tid); continue; }
    if (!caller.isAdmin && t.unitCode.toUpperCase() !== caller.unitCode.toUpperCase()) {
      return NextResponse.json(
        { error: 'Lãnh đạo đơn vị chỉ thao tác trên phiếu thuộc đơn vị mình.', code: 'FORBIDDEN_CROSS_UNIT' },
        { status: 403 }
      );
    }
    resolvedTickets.push(t);
  }

  const byUnit = new Map<string, StaffWorkTicket[]>();
  for (const t of resolvedTickets) {
    const uc = t.unitCode.toUpperCase();
    const arr = byUnit.get(uc) || [];
    arr.push(t);
    byUnit.set(uc, arr);
  }

  let approvedCount = 0;
  const approvedCodes: string[] = [];
  const unitWorkbookRevisions: Record<string, number> = {};

  for (const [uc, unitTickets] of byUnit.entries()) {
    const lockErr = await checkUnitWorkbookApprovedLock(uc);
    if (lockErr) return lockErr;

    await withCrossProcessLock(`ticket_unit_${uc}`, async () => {
      const nowIso = new Date().toISOString();
      const eligible: Array<{ latest: StaffWorkTicket; curCanon: string }> = [];
      for (const item of unitTickets) {
        const latest = getTicketById(item.id) || item;
        const curCanon = toCanonicalStatus(latest.status);
        if (curCanon === 'approved' && idempotencyKey && normalizeEmail(latest.approvedBy || '') === normalizeEmail(caller.email)) {
          approvedCount += 1;
          continue;
        }
        if (curCanon !== 'submitted' && curCanon !== 'resubmitted') {
          failed.push(latest.maCongViec || latest.id);
          continue;
        }
        eligible.push({ latest, curCanon });
      }

      let unitApproved = 0;
      const CHUNK_SIZE = 10;
      for (let i = 0; i < eligible.length; i += CHUNK_SIZE) {
        const chunk = eligible.slice(i, i + CHUNK_SIZE);
        await Promise.all(chunk.map(async ({ latest, curCanon }) => {
          const res = await upsertTicketAndSyncUnit({
            ...latest, status: 'Đã duyệt', approvedBy: caller.email, approvedAt: nowIso
          });
          await appendTicketStatusHistory(res.ticket, {
            surveyId: latest.id, fromStatus: curCanon as 'submitted' | 'resubmitted', toStatus: 'approved', action: 'APPROVE',
            actorId: caller.email, actorRole: caller.role, unitId: latest.unitCode
          });
          approvedCount += 1;
          unitApproved += 1;
          approvedCodes.push(latest.maCongViec);
        }));
      }

      if (unitApproved > 0 && body.autoMerge !== false) {
        const reconcile = await batchReconcileUnitTicketsUnlocked(uc, caller.email);
        unitWorkbookRevisions[uc] = reconcile.unitWorkbookRevision;
      }

      if (unitApproved > 0) {
        const audit = appendAuditLog({
          unitCode: uc, unitName: findHcmuteUnit(uc).nameVi, action: 'DUYỆT_HÀNG_LOẠT_PHIẾU',
          targetId: unitTickets[0].id, targetEntity: 'staff_work_tickets',
          details: `Duyệt hàng loạt ${unitApproved} phiếu (${approvedCodes.slice(0, 5).join(', ')}${unitApproved > 5 ? '…' : ''}) và gộp 1 lần vào A2 & B1`,
          actorEmail: caller.email, actorRole: caller.role,
          oldValues: { count: unitApproved }, newValues: { status: 'approved', unitWorkbookRevision: unitWorkbookRevisions[uc] }
        });
        void persistAuditLogToSupabase(audit).catch(() => {});
      }
    });
  }

  const payload = { ok: true, approvedCount, failed, unitWorkbookRevisions };
  if (idempotencyKey) {
    await saveIdempotencyResponse({
      idempotencyKey, actionScope: 'patch_batch_approve', actorEmail: caller.email,
      targetId: resolvedTickets[0]?.id || 'batch', response: payload
    });
  }
  return NextResponse.json(payload);
}
