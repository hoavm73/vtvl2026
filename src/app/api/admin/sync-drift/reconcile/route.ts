import { NextRequest, NextResponse } from 'next/server';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { getActiveHcmuteUnits } from '@/configs/hcmute-units';
import { readBoundedJsonBody } from '@/services/auth/payload-limiter';
import { enforceApiRateLimit } from '@/services/auth/api-rate-limiter';
import { withHeavyMutationBudget } from '@/services/storage/heavy-mutation-gate';
import { previewUnitTicketSync, applyUnitTicketSync } from '@/services/storage/server-unit-ticket-sync';
import { appendAuditLog, persistAuditLogToSupabase } from '@/services/storage/server-audit-store';
import { handleTicketRouteError } from '@/services/tickets/ticket-route-helpers';

export async function POST(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) return NextResponse.json({ error: 'Yêu cầu đăng nhập.' }, { status: 401 });
  if (caller.isSuspended || !caller.isAdmin) {
    return NextResponse.json({ error: 'Chỉ Admin được đồng bộ toàn bộ A2/B1 từ phiếu đã duyệt.', code: 'FORBIDDEN_ADMIN_ONLY' }, { status: 403 });
  }
  try {
    const parsed = await readBoundedJsonBody<{ unitCode?: string; action?: string; snapshot?: string; reason?: string }>(req, 8192);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    const body = parsed.data;
    const unitCode = String(body.unitCode || '').trim().toUpperCase();
    const unit = getActiveHcmuteUnits().find((u) => u.code === unitCode);
    if (!unit) return NextResponse.json({ error: 'Vui lòng chọn đúng một đơn vị hoạt động.' }, { status: 400 });
    if (body.action !== 'preview' && body.action !== 'apply') return NextResponse.json({ error: 'Thao tác không hợp lệ.' }, { status: 400 });
    const rateErr = enforceApiRateLimit('unit_reconcile', caller.email);
    if (rateErr) return rateErr;
    if (body.action === 'preview') return NextResponse.json({ ok: true, summary: await previewUnitTicketSync(unitCode) }, { headers: { 'Cache-Control': 'no-store' } });
    const snapshot = String(body.snapshot || '');
    const reason = String(body.reason || '').trim();
    if (!/^[a-f0-9]{64}$/.test(snapshot) || reason.length < 5 || reason.length > 1000) {
      return NextResponse.json({ error: 'Cần bản xem trước hợp lệ và lý do đồng bộ từ 5 đến 1.000 ký tự.' }, { status: 400 });
    }
    const result = await withHeavyMutationBudget(
      { kind: 'unit_reconcile', op: 'reconcile_unit', unitCode, actorEmail: caller.email },
      () => applyUnitTicketSync(unitCode, caller.email, snapshot, reason)
    );
    if (result.workbookWrites) {
      const audit = appendAuditLog({ unitCode, unitName: unit.nameVi, action: 'ĐỒNG_BỘ_TOÀN_BỘ_A2_B1',
        details: `Admin đồng bộ ${result.changedTickets} phiếu đã duyệt vào A2/B1, phiên bản v${result.revision}. ${reason}`,
        actorEmail: caller.email, actorRole: caller.role, targetEntity: 'workbooks' });
      void persistAuditLogToSupabase(audit).catch(() => {});
    }
    return NextResponse.json({ ok: true, summary: result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return handleTicketRouteError(err, 'Không thể đồng bộ toàn bộ A2/B1 của đơn vị.');
  }
}
