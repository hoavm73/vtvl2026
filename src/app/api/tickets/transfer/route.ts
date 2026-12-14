import { NextRequest, NextResponse } from 'next/server';
import { findHcmuteUnit } from '@/configs/hcmute-units';
import { enforceApiRateLimit } from '@/services/auth/api-rate-limiter';
import { getAllUserAccounts, syncAccountsFromSupabase } from '@/services/storage/server-account-store';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { withHeavyMutationBudget } from '@/services/storage/heavy-mutation-gate';
import { checkGlobalReadOnly } from '@/services/storage/server-readonly-mode';
import { allocateNextTaskCodeAsync, getTicketById, getTicketsByUnit, syncSingleTicketFromSupabase } from '@/services/storage/server-ticket-store';
import { getTransfersOutForStaffOwner, getTransfersOutOfUnit, syncUnitTransfersFromDb } from '@/services/storage/server-ticket-transfer-store';
import { getOrCreateWorkbook, syncServerWorkbooksFromSupabase } from '@/services/storage/server-workbook-store';
import { checkUnitWorkbookApprovedLock } from '@/services/workbooks/workbook-lock-guard';
import { handleTicketRouteError, parseTicketJsonWithGuard } from '@/services/tickets/ticket-route-helpers';
import { executeSingleTicketUnitTransfer } from '@/services/tickets/server-unit-transfer';

export async function GET(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (caller.isSuspended) {
    return NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });
  }

  const scope = (req.nextUrl.searchParams.get('scope') || 'my-transferred').trim();

  if (scope === 'target-meta') {
    if (!caller.isAdmin) {
      return NextResponse.json({ error: 'Chỉ Quản trị viên (Admin) mới được phép điều chuyển phiếu liên đơn vị.', code: 'FORBIDDEN_ADMIN_ONLY' }, { status: 403 });
    }
    const rawTo = (req.nextUrl.searchParams.get('toUnitCode') || '').trim().toUpperCase();
    if (!rawTo) return NextResponse.json({ error: 'Thiếu mã đơn vị nhận.', code: 'MISSING_TARGET_UNIT' }, { status: 400 });
    const toUnit = findHcmuteUnit(rawTo);
    await Promise.all([
      syncServerWorkbooksFromSupabase(false, toUnit.code).catch(() => {}),
      syncAccountsFromSupabase().catch(() => {})
    ]);
    const wb = getOrCreateWorkbook(toUnit.code, '01/10/2025–30/9/2026', caller.email, 'Quản trị viên');
    const a1Missions = (wb.data.A1 || [])
      .map((r) => ({ code: String(r.maNhiemVu || '').trim().toUpperCase(), name: String(r.tenNhiemVu || '').trim() }))
      .filter((m) => Boolean(m.code));
    const c1Vtvls = (wb.data.C1 || [])
      .map((r) => ({ code: String(r.maVtvl || '').trim().toUpperCase(), name: String(r.tenVtvl || '').trim() }))
      .filter((v) => Boolean(v.code));
    const accounts = getAllUserAccounts()
      .filter((a) => a.unitCode.toUpperCase() === toUnit.code.toUpperCase() && a.status !== 'suspended')
      .map((a) => ({ email: a.email, displayName: a.displayName || a.email, role: a.role, title: a.title || '' }));

    const previewMission = (req.nextUrl.searchParams.get('missionCode') || a1Missions[0]?.code || '').trim().toUpperCase();
    const nextWorkCode = previewMission
      ? await allocateNextTaskCodeAsync(toUnit.code, previewMission, wb.data.A2 || [], getTicketsByUnit(toUnit.code, true))
      : '';

    return NextResponse.json(
      { ok: true, unitCode: toUnit.code, unitNameVi: toUnit.nameVi, a1Missions, c1Vtvls, accounts, nextWorkCode },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await syncUnitTransfersFromDb(false);

  if (scope === 'unit-out') {
    const reqUnit = (req.nextUrl.searchParams.get('unitCode') || caller.unitCode || '').trim().toUpperCase();
    if (!caller.isAdmin && reqUnit !== caller.unitCode.toUpperCase()) {
      return NextResponse.json({ error: 'Bạn không có quyền xem lịch sử điều chuyển của đơn vị khác.', code: 'FORBIDDEN_CROSS_UNIT' }, { status: 403 });
    }
    return NextResponse.json(
      { ok: true, transfers: getTransfersOutOfUnit(reqUnit) },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    { ok: true, transfers: getTransfersOutForStaffOwner(caller.email, caller.unitCode) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (caller.isSuspended) {
    return NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });
  }
  if (!caller.isAdmin) {
    return NextResponse.json(
      { error: 'Chỉ Quản trị viên (Phòng TCNS) mới được phép điều chuyển công việc sang đơn vị khác.', code: 'FORBIDDEN_ADMIN_ONLY' },
      { status: 403 }
    );
  }
  const roErr = await checkGlobalReadOnly(caller);
  if (roErr) return roErr;
  const rateErr = enforceApiRateLimit('unit_reconcile', caller.email);
  if (rateErr) return rateErr;

  const parsed = await parseTicketJsonWithGuard(req);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data as {
    ticketId?: string;
    toUnitCode?: string;
    newMissionCode?: string;
    newVtvlCode?: string;
    ownerMode?: 'move_account' | 'reassign_in_target';
    newOwnerEmail?: string;
    targetStatus?: 'draft' | 'submitted' | 'approved';
    reason?: string;
  };

  const tid = String(body.ticketId || '').trim();
  const target = getTicketById(tid) || (await syncSingleTicketFromSupabase(tid).catch(() => null));
  if (target) {
    const srcLockErr = await checkUnitWorkbookApprovedLock(target.unitCode);
    if (srcLockErr) return srcLockErr;
  }
  const toUnitRaw = String(body.toUnitCode || '').trim().toUpperCase();
  if (toUnitRaw) {
    const dstLockErr = await checkUnitWorkbookApprovedLock(findHcmuteUnit(toUnitRaw).code);
    if (dstLockErr) return dstLockErr;
  }

  try {
    const res = await withHeavyMutationBudget(
      { kind: 'unit_reconcile', op: 'submit_ticket', unitCode: toUnitRaw || caller.unitCode, actorEmail: caller.email },
      () =>
        executeSingleTicketUnitTransfer({
          ticketId: tid,
          toUnitCode: toUnitRaw,
          newMissionCode: String(body.newMissionCode || ''),
          newVtvlCode: String(body.newVtvlCode || ''),
          ownerMode: body.ownerMode === 'move_account' ? 'move_account' : 'reassign_in_target',
          newOwnerEmail: body.newOwnerEmail ? String(body.newOwnerEmail) : undefined,
          targetStatus: body.targetStatus === 'draft' ? 'draft' : body.targetStatus === 'approved' ? 'approved' : 'submitted',
          reason: String(body.reason || ''),
          actorEmail: caller.email
        })
    );
    return NextResponse.json({ ok: true, ...res });
  } catch (err: unknown) {
    return handleTicketRouteError(err, 'Không thể điều chuyển công việc sang đơn vị nhận.');
  }
}
