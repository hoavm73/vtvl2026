import { NextResponse } from 'next/server';
import {
  AUTH_AUDIT_ACTIONS,
  appendAuditLog,
  getAuditLogs,
  persistAuditLogToSupabase,
  syncAuditLogsFromSupabase
} from '@/services/storage/server-audit-store';
import { getServerAdminAuth } from '@/services/storage/server-admin-auth';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { normalizeEmail } from '@/services/storage/server-workbook-store';
import { REVIEW_ACTION_SET } from '@/services/workbooks/workbook-history-service';
import { checkGlobalReadOnly } from '@/services/storage/server-readonly-mode';
import { enforceApiRateLimit } from '@/services/auth/api-rate-limiter';
import { MAX_STANDARD_PAYLOAD_BYTES, readBoundedJsonBody } from '@/services/auth/payload-limiter';

const ADMIN_ACTION_PATTERN =
  /THAY_ĐỔI_TÀI_KHOẢN|THAY_ĐỔI_ĐƠN_VỊ|ĐỒNG_BỘ_ĐỔI_MÃ_ĐƠN_VỊ|PHÂN_CÔNG_VTVL_TÀI_KHOẢN|QUẢN_TRỊ|C1_LOCK|VTVL_CATALOG/;

function isReviewOrAdminAction(action: string): boolean {
  return REVIEW_ACTION_SET.has(action) || ADMIN_ACTION_PATTERN.test(action);
}

export async function POST(req: Request) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json(
      { error: 'Yêu cầu đăng nhập để ghi nhật ký thao tác.', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }
  if (caller.isSuspended) {
    return NextResponse.json(
      { error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' },
      { status: 403 }
    );
  }
  const roErr = await checkGlobalReadOnly(caller);
  if (roErr) return roErr;
  const rateErr = enforceApiRateLimit('ticket_write', caller.email);
  if (rateErr) return rateErr;

  try {
    const parsed = await readBoundedJsonBody<Record<string, unknown>>(req, MAX_STANDARD_PAYLOAD_BYTES);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error, code: parsed.code }, { status: parsed.status });
    }
    const { unitCode, unitName, action, details, actorEmail, workbookId } = parsed.data as Record<string, string | undefined>;

    if (!unitCode || !action || !details) {
      return NextResponse.json(
        { error: 'Thiếu trường bắt buộc cho nhật ký thao tác (unitCode, action, details).' },
        { status: 400 }
      );
    }

    const cleanAction = String(action).trim();
    if (!caller.isAdmin && isReviewOrAdminAction(cleanAction)) {
      return NextResponse.json(
        { error: 'Không được phép ghi trực tiếp sự kiện thẩm định hoặc quản trị qua API nhật ký.', code: 'FORBIDDEN_PROTECTED_AUDIT_ACTION' },
        { status: 403 }
      );
    }

    const headerSpoof = normalizeEmail(req.headers.get('x-actor-email') || '');
    const bodySpoof = normalizeEmail(actorEmail || '');
    if (
      (headerSpoof && headerSpoof !== normalizeEmail(caller.email)) ||
      (bodySpoof && bodySpoof !== normalizeEmail(caller.email))
    ) {
      return NextResponse.json(
        { error: 'Không được phép giả mạo danh tính người thực hiện.', code: 'FORBIDDEN_ACTOR_SPOOFING' },
        { status: 403 }
      );
    }

    if (!caller.isAdmin && String(unitCode).trim().toUpperCase() !== caller.unitCode.toUpperCase()) {
      return NextResponse.json(
        { error: 'Không được phép ghi nhật ký cho đơn vị khác.', code: 'FORBIDDEN_CROSS_UNIT' },
        { status: 403 }
      );
    }

    const cleanDetails = String(details).replace(/\s*\[Người thực hiện:\s*[^\]]+\]/g, '').trim();

    const log = appendAuditLog({
      unitCode: String(unitCode).trim().toUpperCase(),
      unitName: String(unitName || unitCode),
      action: cleanAction,
      details: cleanDetails,
      actorEmail: caller.email,
      actorRole: caller.role,
      workbookId: workbookId ? String(workbookId) : undefined
    });
    await persistAuditLogToSupabase(log);

    return NextResponse.json({ success: true, log }, { status: 201 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Lỗi hệ thống khi ghi nhật ký.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const caller = await getCallerSession(req);
  const isAuth = caller.isAdmin || (await getServerAdminAuth());
  if (!isAuth) {
    return NextResponse.json(
      { error: 'Yêu cầu quyền Quản trị viên để xem nhật ký kiểm toán hệ thống.' },
      { status: 401 }
    );
  }

  try {
    const url = new URL(req.url);
    const unitCode = url.searchParams.get('unitCode') || undefined;
    const workbookId = url.searchParams.get('workbookId') || undefined;
    const category = (url.searchParams.get('category') || 'all').trim().toLowerCase();
    const rawLimit = Number(url.searchParams.get('limit')) || 100;
    const limit = Math.max(1, Math.min(500, rawLimit));

    const onlyActions = category === 'auth' ? AUTH_AUDIT_ACTIONS : undefined;
    const syncWindow = category === 'review' ? Math.max(limit * 5, 1000) : Math.max(limit, 200);
    await syncAuditLogsFromSupabase(syncWindow, onlyActions).catch(() => {});

    const readLimit = category === 'review' ? Math.max(limit * 5, 1000) : category === 'workload' ? Math.max(limit * 3, 300) : limit;
    let logs = getAuditLogs({ unitCode, workbookId, actions: onlyActions, limit: readLimit });
    if (category === 'review') {
      logs = logs.filter((l) => isReviewOrAdminAction(l.action)).slice(0, limit);
    } else if (category === 'workload') {
      logs = logs.filter((l) => !AUTH_AUDIT_ACTIONS.has(l.action) && !isReviewOrAdminAction(l.action)).slice(0, limit);
    }
    return NextResponse.json({ success: true, category, logs, total: logs.length }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Lỗi khi đọc nhật ký.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
