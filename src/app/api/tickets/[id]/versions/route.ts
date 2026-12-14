import { NextRequest, NextResponse } from 'next/server';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { getTicketById, syncTicketsFromSupabase } from '@/services/storage/server-ticket-store';
import { ensureLegacyBaselineVersion, fetchTicketVersionsFromSupabase } from '@/services/storage/server-ticket-version-store';
import { normalizeEmail } from '@/services/storage/server-workbook-store';
import { toCanonicalStatus } from '@/types/staff-ticket';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  if (caller.isSuspended) return NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });

  const { id } = await context.params;
  const ticketId = (id || '').trim();
  if (!ticketId) return NextResponse.json({ error: 'Thiếu mã phiếu.', code: 'MISSING_ID' }, { status: 400 });

  let found = getTicketById(ticketId);
  if (!found) {
    await syncTicketsFromSupabase(undefined, false).catch(() => {});
    found = getTicketById(ticketId);
  }
  if (!found || (found.isArchived && !caller.isAdmin)) {
    return NextResponse.json({ error: 'Không tìm thấy phiếu.', code: 'TICKET_NOT_FOUND' }, { status: 404 });
  }
  if (!caller.isAdmin && found.unitCode.toUpperCase() !== caller.unitCode.toUpperCase()) {
    return NextResponse.json({ error: 'Bạn không có quyền xem phiên bản phiếu của đơn vị khác.', code: 'FORBIDDEN_CROSS_UNIT' }, { status: 403 });
  }
  if (!caller.isAdmin && !caller.isUnitLeader && toCanonicalStatus(found.status) === 'draft' && normalizeEmail(found.ownerEmail) !== normalizeEmail(caller.email)) {
    return NextResponse.json({ error: 'Phiếu Nháp chỉ chủ sở hữu, Lãnh đạo đơn vị và Quản trị viên mới được xem.', code: 'FORBIDDEN_DRAFT_ACCESS' }, { status: 403 });
  }

  await fetchTicketVersionsFromSupabase(ticketId).catch(() => []);
  const versions = ensureLegacyBaselineVersion(found);
  return NextResponse.json({ ok: true, surveyId: ticketId, versions }, { headers: { 'Cache-Control': 'no-store' } });
}
