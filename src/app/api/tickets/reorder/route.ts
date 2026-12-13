import { NextRequest, NextResponse } from 'next/server';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { enforceApiRateLimit } from '@/services/auth/api-rate-limiter';
import { checkTicketReviewLock } from '@/services/storage/server-readonly-mode';
import { checkUnitWorkbookApprovedLock } from '@/services/workbooks/workbook-lock-guard';
import { withCrossProcessLock } from '@/services/storage/server-file-lock';
import { readBoundedJsonBody } from '@/services/auth/payload-limiter';
import { reorderMissionTickets } from '@/services/tickets/server-ticket-reorder';

/** POST { unitCode, missionCode, orderedIds } — Lãnh đạo đơn vị / Admin lưu thứ tự công việc trong một nhiệm vụ. */
export async function POST(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) return NextResponse.json({ error: 'Chưa đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  if (caller.isSuspended) return NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });
  const roErr = await checkTicketReviewLock(caller);
  if (roErr) return roErr;

  const body = await readBoundedJsonBody<{ unitCode?: string; missionCode?: string; orderedIds?: unknown }>(req);
  if (!body.ok) return NextResponse.json({ error: body.error, code: body.code }, { status: body.status });
  const unitCode = String(body.data.unitCode || '').trim().toUpperCase();
  const missionCode = String(body.data.missionCode || '').trim().toUpperCase();
  const orderedIds = Array.isArray(body.data.orderedIds) ? body.data.orderedIds.map((x) => String(x)).slice(0, 500) : [];

  const isLeaderOfUnit = caller.role === 'unit_leader' && caller.unitCode.toUpperCase() === unitCode;
  if (!caller.isAdmin && !isLeaderOfUnit) {
    return NextResponse.json({ error: 'Chỉ Lãnh đạo đơn vị hoặc Quản trị viên được sắp xếp thứ tự công việc của đơn vị.', code: 'FORBIDDEN_REORDER' }, { status: 403 });
  }
  const rateErr = enforceApiRateLimit('ticket_write', caller.email);
  if (rateErr) return rateErr;
  const lockErr = await checkUnitWorkbookApprovedLock(unitCode);
  if (lockErr) return lockErr;

  try {
    const res = await withCrossProcessLock(`ticket_unit_${unitCode}`, () =>
      reorderMissionTickets({ unitCode, missionCode, orderedIds, actorEmail: caller.email, actorRole: caller.role })
    );
    if (!res.ok) return NextResponse.json({ error: res.error, code: 'REORDER_INVALID' }, { status: res.status });
    return NextResponse.json(res);
  } catch {
    return NextResponse.json({ error: 'Không thể lưu thứ tự công việc. Vui lòng thử lại.', code: 'REORDER_FAILED' }, { status: 500 });
  }
}
