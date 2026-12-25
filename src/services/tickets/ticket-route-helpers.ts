import { NextRequest, NextResponse } from 'next/server';
import { getWorkbookForUnitReadOnly, normalizeEmail, syncServerWorkbooksFromSupabase } from '@/services/storage/server-workbook-store';
import { getTicketById, getTicketsByOwner, getTicketsByUnit, loadTickets, syncTicketsFromSupabase } from '@/services/storage/server-ticket-store';
import { ensureLegacyBaselineVersion, fetchTicketVersionsFromSupabase } from '@/services/storage/server-ticket-version-store';
import { findHcmuteUnit, getActiveHcmuteUnits } from '@/configs/hcmute-units';
import { CallerAuthContext } from '@/services/storage/server-auth-guard';
import { CanonicalTicketStatus, StaffWorkTicket, toCanonicalStatus } from '@/types/staff-ticket';
import { normalizeCoordinatedVtvls, resolveUnitCodeSafe } from './vtvl-coordination-helpers';
import { getAdminOverviewSqlAggregate, paginateTicketsWithCursor, queryTicketsFromPostgresPaginated } from './ticket-query-service';
import { MAX_STANDARD_PAYLOAD_BYTES, readBoundedJsonBody } from '@/services/auth/payload-limiter';

export async function executeGetTicketsRoute(req: NextRequest, caller: CallerAuthContext): Promise<NextResponse> {
  const canReadAll = caller.isAdmin || caller.isBgh;
  if (req.nextUrl.searchParams.get('countsOnly') === '1') {
    if (!canReadAll) {
      return NextResponse.json({ error: 'Chỉ Ban Giám hiệu và Quản trị viên mới được xem thống kê toàn trường.', code: 'FORBIDDEN_CROSS_UNIT' }, { status: 403 });
    }
    const agg = await getAdminOverviewSqlAggregate('ALL');
    const unitCounts: Record<string, number> = {};
    for (const u of agg.units) unitCounts[u.unitCode.toUpperCase()] = u.total;
    return NextResponse.json({ ok: true, unitCounts, totalCount: agg.totals.total }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const singleTicketId = (req.nextUrl.searchParams.get('id') || '').trim();
  if (singleTicketId) {
    await fetchTicketVersionsFromSupabase(singleTicketId).catch(() => []);
    let found = getTicketById(singleTicketId);
    if (!found) { await syncTicketsFromSupabase().catch(() => {}); found = getTicketById(singleTicketId); }
    if (!found || (found.isArchived && !canReadAll)) return NextResponse.json({ error: 'Không tìm thấy phiếu.', code: 'TICKET_NOT_FOUND' }, { status: 404 });
    if (!canReadAll && found.unitCode.toUpperCase() !== caller.unitCode.toUpperCase()) return NextResponse.json({ error: 'Bạn không có quyền xem phiếu hoặc lịch sử phiên bản của đơn vị khác.', code: 'FORBIDDEN_CROSS_UNIT' }, { status: 403 });
    if (!canReadAll && !caller.isUnitLeader && toCanonicalStatus(found.status) === 'draft' && normalizeEmail(found.ownerEmail) !== normalizeEmail(caller.email)) return NextResponse.json({ error: 'Phiếu Nháp chỉ chủ sở hữu, Lãnh đạo đơn vị và Quản trị viên mới được xem.', code: 'FORBIDDEN_DRAFT_ACCESS' }, { status: 403 });
    return NextResponse.json({ ticket: found, versions: ensureLegacyBaselineVersion(found) });
  }

  const unitCodeParam = (req.nextUrl.searchParams.get('unitCode') || '').trim().toUpperCase();
  if (!canReadAll && unitCodeParam && unitCodeParam !== caller.unitCode) return NextResponse.json({ error: 'Bạn không có quyền truy cập dữ liệu của đơn vị khác.', code: 'FORBIDDEN_CROSS_UNIT' }, { status: 403 });
  const isAllUnits = canReadAll && unitCodeParam === 'ALL';
  const requestedCode = canReadAll && unitCodeParam && !isAllUnits ? resolveUnitCodeSafe(unitCodeParam) : caller.unitCode;
  const unit = findHcmuteUnit(requestedCode);
  const queryCode = isAllUnits ? 'ALL' : (canReadAll && unitCodeParam ? requestedCode : unit.code);
  const isKnownUnit = isAllUnits || unit.code.toUpperCase() === queryCode.toUpperCase();

  const cursorParam = req.nextUrl.searchParams.get('cursor');
  const limitParam = req.nextUrl.searchParams.get('limit');
  const viewParam = req.nextUrl.searchParams.get('view') === 'full' ? 'full' : 'list';
  const statusParam = (req.nextUrl.searchParams.get('status') || '').trim();
  const isPaginatedQuery = cursorParam !== null || limitParam !== null || req.nextUrl.searchParams.get('view') === 'list';

  if (isPaginatedQuery) {
    const dbPage = await queryTicketsFromPostgresPaginated({
      unitCode: queryCode, callerEmail: caller.email, includeDraftsOfOthers: canReadAll || caller.isUnitLeader,
      status: statusParam ? (toCanonicalStatus(statusParam) as CanonicalTicketStatus) : undefined,
      cursor: cursorParam, limit: limitParam ? Number(limitParam) : 50, view: viewParam
    });
    if (dbPage) {
      return NextResponse.json({
        ok: true, items: dbPage.items, tickets: dbPage.items, unitTickets: dbPage.items,
        nextCursor: dbPage.nextCursor, hasMore: dbPage.hasMore, totalCount: dbPage.totalCount, limit: dbPage.limit,
        unitCode: queryCode === 'ALL' ? unit.code : queryCode, unitNameVi: isKnownUnit ? unit.nameVi : queryCode
      }, { headers: { 'Cache-Control': 'no-store' } });
    }
  }

  await syncTicketsFromSupabase(isAllUnits ? undefined : queryCode, false);
  if (isPaginatedQuery) {
    const uc = queryCode.toUpperCase();
    const activeCodes = uc === 'ALL' ? new Set(getActiveHcmuteUnits().map((u) => u.code.toUpperCase())) : null;
    const normCaller = normalizeEmail(caller.email);
    const rawFiltered = Array.from(loadTickets().values()).filter((t) => {
      if (t.isTestData || t.isArchived) return false;
      if (uc !== 'ALL' && t.unitCode.toUpperCase() !== uc) return false;
      if (activeCodes && !activeCodes.has(t.unitCode.toUpperCase())) return false;
      if (!canReadAll && !caller.isUnitLeader && normalizeEmail(t.ownerEmail) !== normCaller && toCanonicalStatus(t.status) === 'draft') return false;
      if (statusParam && toCanonicalStatus(t.status) !== toCanonicalStatus(statusParam)) return false;
      return true;
    });
    const page = paginateTicketsWithCursor(rawFiltered, {
      cursor: cursorParam,
      limit: limitParam ? Number(limitParam) : 50,
      view: viewParam,
      alreadyEnriched: false
    });
    return NextResponse.json({
      ok: true, items: page.items, tickets: page.items, unitTickets: page.items,
      nextCursor: page.nextCursor, hasMore: page.hasMore, totalCount: page.totalCount, limit: page.limit,
      unitCode: queryCode === 'ALL' ? unit.code : queryCode, unitNameVi: isKnownUnit ? unit.nameVi : queryCode
    }, { headers: { 'Cache-Control': 'no-store' } });
  }

  if (isKnownUnit) await syncServerWorkbooksFromSupabase(false, isAllUnits ? undefined : unit.code);
  const latestWb = isKnownUnit ? getWorkbookForUnitReadOnly(unit.code) : null;
  const rawMyTickets = getTicketsByOwner(caller.email, queryCode === 'ALL' ? unit.code : queryCode);
  const rawUnitTickets = getTicketsByUnit(queryCode);
  const visibleUnitTickets = (canReadAll || caller.isUnitLeader)
    ? rawUnitTickets
    : rawUnitTickets.filter((t) => normalizeEmail(t.ownerEmail) === normalizeEmail(caller.email) || toCanonicalStatus(t.status) !== 'draft');

  return NextResponse.json({
    myTickets: rawMyTickets,
    unitTickets: visibleUnitTickets,
    unitCode: queryCode === 'ALL' ? unit.code : queryCode,
    unitNameVi: isKnownUnit ? unit.nameVi : queryCode,
    a1Missions: latestWb?.data.A1 || [],
    c1Vtvls: latestWb?.data.C1 || [],
    unitA2Tasks: latestWb?.data.A2 || [],
    unitB1Volumes: latestWb?.data.B1 || []
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function parseTicketJsonWithGuard<T = Record<string, unknown>>(
  req: Request,
  maxBytes = MAX_STANDARD_PAYLOAD_BYTES
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  const parsed = await readBoundedJsonBody<T>(req, maxBytes);
  if (parsed.ok) return { ok: true, data: parsed.data };
  return {
    ok: false,
    response: NextResponse.json({ error: parsed.error, code: parsed.code }, { status: parsed.status })
  };
}

export function handleTicketRouteError(err: unknown, defaultMessage: string) {
  const errObj = err as { code?: string; status?: number; retryAfterSeconds?: number; message?: string };
  if (
    errObj?.code === 'LOCK_ACQUIRE_TIMEOUT' ||
    errObj?.code === 'LOCK_QUEUE_FULL' ||
    errObj?.code === 'SERVER_BUSY_RETRY' ||
    errObj?.code === 'RATE_LIMITED' ||
    errObj?.status === 429
  ) {
    const retryAfter = Math.max(1, Number(errObj?.retryAfterSeconds || 3));
    return NextResponse.json(
      { error: errObj?.message || 'Hệ thống đang bận xử lý nhiều thao tác đồng thời. Vui lòng thử lại sau.', code: errObj?.code || 'SERVER_BUSY_RETRY', retryAfterSeconds: retryAfter },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    );
  }
  if (errObj?.code === 'REVISION_CONFLICT' || errObj?.code === 'DUPLICATE_BUSINESS_CODE' || errObj?.status === 409) {
    return NextResponse.json(
      { error: errObj.message || 'Xung đột phiên bản dữ liệu máy chủ.', code: errObj.code || 'REVISION_CONFLICT' },
      { status: 409 }
    );
  }
  if (errObj?.code === 'DATABASE_SCHEMA_OUTDATED') {
    return NextResponse.json({ error: errObj.message || 'Lược đồ CSDL chưa cập nhật.', code: 'DATABASE_SCHEMA_OUTDATED' }, { status: 500 });
  }
  if (errObj?.code === 'VERSION_SNAPSHOT_FAILED' || errObj?.code === 'DB_VERSION_WRITE_FAILED') {
    return NextResponse.json({ error: errObj.message || 'Lỗi lưu phiên bản phiếu.', code: errObj.code }, { status: 500 });
  }
  return NextResponse.json({ error: errObj?.message || defaultMessage, code: errObj?.code || 'PERSISTENCE_FAILED' }, { status: errObj?.status || 502 });
}

export function isSameEditablePayload(
  ex: StaffWorkTicket,
  body: Record<string, unknown>,
  effectiveUnit: string,
  changeSummary?: string
): boolean {
  const nextCoord = normalizeCoordinatedVtvls(body.coordinatedVtvls as StaffWorkTicket['coordinatedVtvls'], ex.unitCode || effectiveUnit);
  return (
    ex.tenCongViec.trim() === String(body.tenCongViec || '').trim() &&
    ex.maVtvl.trim() === String(body.maVtvl || '').trim() &&
    (ex.maVtvlPhoiHop || '').trim() === String(body.maVtvlPhoiHop || '').trim() &&
    (ex.coordinationNote || '').trim() === String(body.coordinationNote || '').trim() &&
    JSON.stringify(ex.coordinatedVtvls || []) === JSON.stringify(nextCoord) &&
    (ex.sanPham || '').trim() === String(body.sanPham || '').trim() &&
    (ex.donViTinh || '').trim() === String(body.donViTinh || '').trim() &&
    (ex.chatLuong || '').trim() === String(body.chatLuong || '').trim() &&
    (ex.canCu || '').trim() === String(body.canCu || '').trim() &&
    Number(ex.soSpNam) === (Number(body.soSpNam) || 0) &&
    (ex.nguonSoLieu || '').trim() === String(body.nguonSoLieu || '').trim() &&
    Number(ex.phutThucTe) === (Number(body.phutThucTe) || 0) &&
    Number(ex.gioBoSung) === (Number(body.gioBoSung) || 0) &&
    (!changeSummary || changeSummary === (ex.lastChangeSummary || ''))
  );
}

export function canManageTicketRecord(
  caller: Pick<CallerAuthContext, 'email' | 'isAdmin' | 'isUnitLeader' | 'unitCode'>,
  ticket: Pick<StaffWorkTicket, 'ownerEmail' | 'unitCode'>
): boolean {
  if (normalizeEmail(ticket.ownerEmail) === normalizeEmail(caller.email)) return true;
  if (caller.isAdmin) return true;
  return Boolean(caller.isUnitLeader && ticket.unitCode.toUpperCase() === caller.unitCode.toUpperCase());
}

export function validateMutableTicket(
  ex: StaffWorkTicket | null,
  caller: Pick<CallerAuthContext, 'email' | 'isAdmin' | 'isUnitLeader' | 'unitCode'>
): NextResponse | null {
  if (!ex) return null;
  if (!canManageTicketRecord(caller, ex)) {
    return NextResponse.json({ error: 'Chỉ chủ sở hữu, Lãnh đạo đơn vị hoặc Quản trị viên mới được phép sửa nội dung phiếu này.', code: 'FORBIDDEN_IDOR' }, { status: 403 });
  }
  if (ex.isMergedToB1B2) {
    return NextResponse.json({ error: 'Phiếu đã được gộp vào Biểu B1/B2 nên không thể chỉnh sửa nội dung nguồn.', code: 'FORBIDDEN_TICKET_MERGED' }, { status: 403 });
  }
  if (toCanonicalStatus(ex.status) === 'approved') {
    return NextResponse.json({ error: 'Phiếu đã được duyệt nên không thể tiếp tục chỉnh sửa. Vui lòng tải lại dữ liệu.', code: 'FORBIDDEN_TICKET_APPROVED' }, { status: 403 });
  }
  if (ex.isArchived) {
    return NextResponse.json({ error: 'Phiếu đã bị hủy hoặc khóa nên không thể chỉnh sửa.', code: 'FORBIDDEN_TICKET_LOCKED' }, { status: 403 });
  }
  return null;
}
