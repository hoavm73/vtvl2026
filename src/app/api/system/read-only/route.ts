import { NextRequest, NextResponse } from 'next/server';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { getServerAdminAuth } from '@/services/storage/server-admin-auth';
import { getGlobalReadOnlyState, setGlobalReadOnlyState } from '@/services/storage/server-readonly-mode';
import { appendAuditLog, persistAuditLogToSupabase } from '@/services/storage/server-audit-store';
import { MAX_STANDARD_PAYLOAD_BYTES, readBoundedJsonBody } from '@/services/auth/payload-limiter';
import { SystemLocksConfig, countActiveGranularLocks } from '@/types/system-locks';

export async function GET() {
  try {
    const state = await getGlobalReadOnlyState();
    return NextResponse.json(state, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json(
      { readOnly: true, message: 'Hệ thống đang ở chế độ chỉ đọc (Read-only).', updatedAt: new Date().toISOString(), updatedBy: 'system' },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function POST(req: NextRequest) {
  const caller = await getCallerSession(req);
  const isAdmin = caller.isAdmin || (await getServerAdminAuth());
  if (!isAdmin) {
    return NextResponse.json(
      { error: 'Chỉ Quản trị viên hệ thống (Admin) mới có quyền bật/tắt chế độ chỉ đọc.', code: 'UNAUTHORIZED_ADMIN' },
      { status: 403 }
    );
  }

  const parsed = await readBoundedJsonBody<{ readOnly?: boolean; locks?: SystemLocksConfig; message?: string }>(req, MAX_STANDARD_PAYLOAD_BYTES);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error, code: parsed.code }, { status: parsed.status });
  }
  if (typeof parsed.data.readOnly !== 'boolean' && !parsed.data.locks) {
    return NextResponse.json({ error: 'Thiếu tham số readOnly hoặc cấu hình khóa (locks).', code: 'INVALID_PARAMS' }, { status: 400 });
  }

  const actorEmail = caller.email || 'tcns@hcmute.edu.vn';
  const nextState = await setGlobalReadOnlyState({
    readOnly: parsed.data.readOnly,
    locks: parsed.data.locks,
    updatedBy: actorEmail,
    message: parsed.data.message
  });

  const activeLocks = countActiveGranularLocks(nextState.locks);
  const audit = appendAuditLog({
    unitCode: 'TCNS',
    unitName: 'Hệ thống HCM-UTE VTVL 360',
    action: nextState.readOnly ? 'BẬT_CHẾ_ĐỘ_CHỈ_ĐỌC' : activeLocks > 0 ? 'CẬP_NHẬT_KHÓA_QUẢN_TRỊ' : 'TẮT_CHẾ_ĐỘ_CHỈ_ĐỌC',
    details: nextState.readOnly
      ? 'Bật chế độ chỉ đọc toàn hệ thống (chỉ Admin được ghi dữ liệu)'
      : activeLocks > 0
        ? `Cập nhật khóa quản trị chi tiết (${activeLocks} mục đang khóa)`
        : 'Mở toàn bộ quyền ghi cho các đơn vị và cán bộ',
    actorEmail,
    actorRole: 'admin',
    targetEntity: 'system_config',
    targetId: 'systemReadOnlyMode',
    newValues: { readOnly: nextState.readOnly, locks: nextState.locks }
  });
  void persistAuditLogToSupabase(audit).catch(() => {});

  return NextResponse.json({ ok: true, ...nextState }, { headers: { 'Cache-Control': 'no-store' } });
}
