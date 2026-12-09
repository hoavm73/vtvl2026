import { NextRequest, NextResponse } from 'next/server';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { enforceApiRateLimit } from '@/services/auth/api-rate-limiter';
import { getSyncDriftOverview, getSyncDriftUnitDetail } from '@/services/tickets/workbook-ticket-drift';

export async function GET(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (!caller.isAdmin) {
    return NextResponse.json({ error: 'Chỉ Quản trị viên mới được đối soát đồng bộ toàn Trường.', code: 'FORBIDDEN_ADMIN_ONLY' }, { status: 403 });
  }
  const rateErr = enforceApiRateLimit('read', caller.email);
  if (rateErr) return rateErr;

  try {
    const unitCode = (req.nextUrl.searchParams.get('unitCode') || '').trim().toUpperCase();
    if (unitCode) {
      const detail = await getSyncDriftUnitDetail(unitCode);
      return NextResponse.json({ ok: true, ...detail }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const forceRefresh = req.nextUrl.searchParams.get('refresh') === '1';
    const overview = await getSyncDriftOverview(forceRefresh);
    return NextResponse.json({ ok: true, ...overview }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[GET /api/admin/sync-drift]', err);
    return NextResponse.json({ error: 'Không thể đối soát dữ liệu đồng bộ lúc này.' }, { status: 500 });
  }
}
