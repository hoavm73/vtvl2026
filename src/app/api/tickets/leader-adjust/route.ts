import { NextRequest, NextResponse } from 'next/server';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { enforceApiRateLimit } from '@/services/auth/api-rate-limiter';
import { checkTicketReviewLock } from '@/services/storage/server-readonly-mode';
import { checkUnitWorkbookApprovedLock } from '@/services/workbooks/workbook-lock-guard';
import { parseTicketJsonWithGuard } from '@/services/tickets/ticket-route-helpers';
import { saveLeaderTicketAdjustment } from '@/services/tickets/server-leader-adjust';
import { getTicketById, syncSingleTicketFromSupabase } from '@/services/storage/server-ticket-store';
import { getUserAccountByEmail } from '@/services/storage/server-account-store';

export async function POST(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (caller.isSuspended) {
    return NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });
  }
  if (caller.isStaff || caller.isBgh) {
    return NextResponse.json({ error: 'Chỉ Lãnh đạo đơn vị hoặc Quản trị viên mới được điều chỉnh Cột 3.', code: 'FORBIDDEN_LEADER_ONLY' }, { status: 403 });
  }
  const roErr = await checkTicketReviewLock(caller);
  if (roErr) return roErr;
  const rateErr = enforceApiRateLimit('ticket_write', caller.email);
  if (rateErr) return rateErr;

  const parsed = await parseTicketJsonWithGuard(req);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data as {
    ticketId?: string;
    fields?: Record<string, unknown>;
    reason?: string;
    clear?: boolean;
  };

  const tid = String(body.ticketId || '').trim();
  const target = getTicketById(tid) || (await syncSingleTicketFromSupabase(tid).catch(() => null));
  if (target) {
    const lockErr = await checkUnitWorkbookApprovedLock(target.unitCode);
    if (lockErr) return lockErr;
  }

  try {
    const result = await saveLeaderTicketAdjustment({
      ticketId: tid,
      fields: body.fields,
      reason: body.reason,
      clear: Boolean(body.clear),
      actorEmail: caller.email,
      actorName: getUserAccountByEmail(caller.email)?.displayName || caller.email,
      actorRole: caller.isAdmin ? 'admin' : 'unit_leader',
      actorUnitCode: caller.unitCode
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error('[POST /api/tickets/leader-adjust]', err);
    return NextResponse.json({ error: 'Không thể lưu điều chỉnh của Lãnh đạo lúc này.' }, { status: 500 });
  }
}
