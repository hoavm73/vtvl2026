import { NextRequest, NextResponse } from 'next/server';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { syncAccountsFromSupabase } from '@/services/storage/server-account-store';
import { syncTicketsFromSupabase } from '@/services/storage/server-ticket-store';
import { syncVtvlAssignmentsFromSupabase } from '@/services/storage/server-vtvl-assignment-store';
import { syncCoordinationTicketsFromSupabase, syncVersionsCacheFromSupabase } from '@/services/storage/server-coordination-store';
import { getAllActiveServerWorkbooks, normalizeEmail, syncServerWorkbooksFromSupabase } from '@/services/storage/server-workbook-store';
import { getDbTestHook } from '@/services/storage/prisma';
import { isIsolatedLocalMode } from '@/services/storage/server-ticket-db';
import {
  computeWorkRelationshipsAndEnrichProposals,
  getWorkRelationshipById,
  setRelationshipManualApproval,
  syncWorkRelationshipsFromSupabase
} from '@/services/storage/server-work-relationship-store';
import { resolveUnitCodeSafe } from '@/services/tickets/vtvl-coordination-helpers';
import { invalidateCacheTags, cacheGetOrSet } from '@/services/storage/runtime-cache';
import { enforceApiRateLimit } from '@/services/auth/api-rate-limiter';
import { readBoundedJsonBody, MAX_STANDARD_PAYLOAD_BYTES } from '@/services/auth/payload-limiter';
import { getAssignmentsForEmail } from '@/services/storage/server-vtvl-assignment-store';
import {
  queryProposedTaskDetailForUser,
  queryProposedTasksForUser
} from '@/services/tickets/vtvl-coordination-service';
import { appendAuditLog, persistAuditLogToSupabase } from '@/services/storage/server-audit-store';
import { checkGlobalReadOnly } from '@/services/storage/server-readonly-mode';

async function syncAllCoordinationSources(): Promise<void> {
  if (isIsolatedLocalMode()) return;
  const useHook = Boolean(getDbTestHook());
  await Promise.all([
    syncAccountsFromSupabase().catch(() => {}),
    syncVtvlAssignmentsFromSupabase().catch(() => {}),
    (useHook ? syncTicketsFromSupabase() : syncCoordinationTicketsFromSupabase()).catch(() => {}),
    syncVersionsCacheFromSupabase().catch(() => {}),
    (useHook || getAllActiveServerWorkbooks().length === 0 ? syncServerWorkbooksFromSupabase() : Promise.resolve()).catch(() => {}),
    syncWorkRelationshipsFromSupabase().catch(() => {})
  ]);
}

export async function GET(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (caller.isSuspended) {
    return NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });
  }

  const rateErr = enforceApiRateLimit('read', caller.email);
  if (rateErr) return rateErr;

  const sp = req.nextUrl.searchParams;
  const spoofEmail = sp.get('actorEmail') || sp.get('actor_id') || sp.get('asEmail') || '';
  if (spoofEmail && normalizeEmail(spoofEmail) !== normalizeEmail(caller.email)) {
    return NextResponse.json(
      { error: 'Không được phép giả mạo danh tính người nhận phối hợp.', code: 'FORBIDDEN_ACTOR_SPOOFING' },
      { status: 403 }
    );
  }

  await cacheGetOrSet(
    'coord:sources:sync',
    ['coordination'],
    15000,
    async () => {
      await syncAllCoordinationSources();
      return true;
    },
    { forceSingleFlight: true }
  );

  const surveyId = (sp.get('surveyId') || sp.get('id') || '').trim();
  const taskRowId = (sp.get('taskRowId') || '').trim() || undefined;
  const scope = (sp.get('scope') || '').trim();
  const scopeLower = scope.toLowerCase();
  const myAsg = getAssignmentsForEmail(caller.email);
  const asgFp = myAsg.map((a) => `${a.unitCode.toUpperCase()}:${a.maVtvl.toUpperCase()}`).sort().join(',');
  const isSharedUnitScope = !surveyId && (scopeLower === 'unit' || (scopeLower === 'all_units' && caller.isAdmin));
  const coordKey = isSharedUnitScope
    ? ['coord:unit', `r:${caller.role}`, `u:${caller.unitCode.toUpperCase()}`, `sc:${scopeLower}`].join('|')
    : [
        'coord:get',
        `e:${caller.email.toLowerCase()}`,
        `r:${caller.role}`,
        `u:${caller.unitCode.toUpperCase()}`,
        `sc:${scopeLower}`,
        `sid:${surveyId}`,
        `tid:${taskRowId || ''}`,
        `asg:${asgFp}`
      ].join('|');

  if (surveyId) {
    const cachedDetail = await cacheGetOrSet(
      coordKey,
      ['coordination', 'accounts'],
      15000,
      async () => {
        const result = queryProposedTaskDetailForUser(caller.email, surveyId, taskRowId, { unitCode: caller.unitCode, scope });
        if (!result.ok) {
          return { ok: false as const, status: result.status, error: result.error, code: result.code };
        }
        await computeWorkRelationshipsAndEnrichProposals([result.item], caller.unitCode, caller.isAdmin, true);
        return { ok: true as const, item: result.item };
      },
      { forceSingleFlight: true }
    );
    if (!cachedDetail.ok) {
      return NextResponse.json({ error: cachedDetail.error, code: cachedDetail.code }, { status: cachedDetail.status });
    }
    return NextResponse.json({ item: cachedDetail.item }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const listPayload = await cacheGetOrSet(
    coordKey,
    ['coordination', 'accounts'],
    15000,
    async () => {
      const { items } = queryProposedTasksForUser(caller.email, { unitCode: caller.unitCode, scope });
      const relationships = await computeWorkRelationshipsAndEnrichProposals(items, caller.unitCode, caller.isAdmin, true);
      return { items, total: items.length, relationships };
    },
    { forceSingleFlight: true }
  );

  return NextResponse.json(
    {
      ...listPayload,
      myAssignments: myAsg.map((a) => ({ id: a.id, unitCode: a.unitCode, maVtvl: a.maVtvl, tenVtvl: a.tenVtvl }))
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function PATCH(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (caller.isSuspended) {
    return NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });
  }
  const rateErr = enforceApiRateLimit('ticket_review', caller.email);
  if (rateErr) return rateErr;
  const roErr = await checkGlobalReadOnly(caller);
  if (roErr) return roErr;

  try {
    const parsed = await readBoundedJsonBody<{ relationshipId?: string; side?: string; approved?: boolean }>(req, MAX_STANDARD_PAYLOAD_BYTES);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error, code: parsed.code }, { status: parsed.status });
    }
    const body = parsed.data;
    const relationshipId = String(body.relationshipId || '').trim();
    const side = body.side === 'host' || body.side === 'target' || body.side === 'tcns' ? body.side : null;
    if (!relationshipId || !side) {
      return NextResponse.json({ error: 'Thiếu thông tin mối quan hệ công việc hoặc phía phê duyệt.', code: 'INVALID_PARAMS' }, { status: 400 });
    }

    await syncAllCoordinationSources();
    await computeWorkRelationshipsAndEnrichProposals([], caller.unitCode, caller.isAdmin);
    const rel = getWorkRelationshipById(relationshipId);
    if (!rel) {
      return NextResponse.json({ error: 'Không tìm thấy mối quan hệ công việc.', code: 'RELATIONSHIP_NOT_FOUND' }, { status: 404 });
    }

    const callerUnit = resolveUnitCodeSafe(caller.unitCode);
    if (side === 'tcns' && !caller.isAdmin) {
      return NextResponse.json({ error: 'Chỉ Phòng Tổ chức – Nhân sự (Admin) mới được xác nhận duyệt cấp trường.', code: 'FORBIDDEN_TCNS_ONLY' }, { status: 403 });
    }
    if (side === 'host' && !caller.isAdmin && !(caller.isUnitLeader && callerUnit === rel.hostUnitCode)) {
      return NextResponse.json({ error: 'Chỉ Lãnh đạo đơn vị đề xuất mới được duyệt xác nhận phía đơn vị này.', code: 'FORBIDDEN_HOST_LEADER_ONLY' }, { status: 403 });
    }
    if (side === 'target' && !caller.isAdmin && !(caller.isUnitLeader && callerUnit === rel.targetUnitCode)) {
      return NextResponse.json({ error: 'Chỉ Lãnh đạo đơn vị phối hợp mới được duyệt xác nhận phía đơn vị này.', code: 'FORBIDDEN_TARGET_LEADER_ONLY' }, { status: 403 });
    }

    const updated = await setRelationshipManualApproval({
      relationshipId,
      side,
      approved: body.approved !== false,
      actorEmail: caller.email
    });
    const sideLabel = side === 'tcns' ? 'Phòng TCNS' : side === 'host' ? 'Đơn vị đề xuất' : 'Đơn vị phối hợp';
    const coordAudit = appendAuditLog({
      unitCode: callerUnit || rel.hostUnitCode,
      unitName: callerUnit || rel.hostUnitCode,
      action: 'PHẢN_HỒI_PHỐI_HỢP_VTVL',
      details: `${body.approved !== false ? 'Xác nhận' : 'Hủy xác nhận'} đề xuất phối hợp VTVL (${sideLabel}): ${rel.hostUnitCode} → ${rel.targetUnitCode}`,
      actorEmail: caller.email,
      actorRole: caller.role,
      targetId: relationshipId,
      targetEntity: 'work_relationships'
    });
    await persistAuditLogToSupabase(coordAudit).catch(() => {});
    invalidateCacheTags(['coordination']);
    return NextResponse.json({ ok: true, relationship: updated });
  } catch {
    return NextResponse.json({ error: 'Không thể cập nhật trạng thái phê duyệt mối quan hệ công việc.' }, { status: 500 });
  }
}
