import { NextRequest, NextResponse } from 'next/server';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { readBoundedJsonBody, MAX_WORKBOOK_PAYLOAD_BYTES } from '@/services/auth/payload-limiter';
import { clusterProductUsages } from '@/services/products/product-catalog-clustering';
import {
  collectProductUsages,
  getProductCatalog,
  normalizeWorkbookProducts,
  replaceProductCatalog
} from '@/services/storage/server-product-catalog-store';

async function requireAdmin(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return { ok: false as const, res: NextResponse.json({ error: 'Chưa đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 }) };
  }
  if (caller.isSuspended) {
    return { ok: false as const, res: NextResponse.json({ error: 'Tài khoản đang bị tạm khóa.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 }) };
  }
  if (!caller.isAdmin) {
    return { ok: false as const, res: NextResponse.json({ error: 'Chỉ Quản trị viên được quản lý danh mục sản phẩm đầu ra chuẩn.', code: 'FORBIDDEN_ADMIN_ONLY' }, { status: 403 }) };
  }
  return { ok: true as const, caller };
}

/** GET: danh mục hiện hành; `?proposal=1` để gom nhóm đề xuất từ sản phẩm đang dùng tại Biểu A2 toàn Trường. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  try {
    const items = await getProductCatalog();
    const wantProposal = req.nextUrl.searchParams.get('proposal') === '1';
    if (!wantProposal) return NextResponse.json({ items, total: items.length });
    const usages = collectProductUsages();
    const proposal = clusterProductUsages(usages, 80, auth.caller.email);
    const distinctNames = new Set(usages.map((u) => u.name.trim().toLowerCase())).size;
    return NextResponse.json({ items, total: items.length, proposal, usageTotal: usages.length, distinctNames });
  } catch {
    return NextResponse.json({ error: 'Không thể tổng hợp danh mục sản phẩm đầu ra.', code: 'PRODUCT_CATALOG_READ_FAILED' }, { status: 500 });
  }
}

/** POST: `{ action: 'import', items }` nạp danh mục đã duyệt; `{ action: 'normalize', dryRun }` chuẩn hoá hàng loạt Biểu A2. */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const body = await readBoundedJsonBody<{ action?: string; items?: unknown; dryRun?: boolean }>(req, MAX_WORKBOOK_PAYLOAD_BYTES);
  if (!body.ok) return NextResponse.json({ error: body.error, code: body.code }, { status: body.status });

  try {
    if (body.data.action === 'import') {
      const res = await replaceProductCatalog(body.data.items, auth.caller.email);
      if (!res.ok) return NextResponse.json({ error: res.error, code: 'PRODUCT_CATALOG_INVALID' }, { status: res.status });
      return NextResponse.json({ ok: true, total: res.total });
    }
    if (body.data.action === 'normalize') {
      const result = await normalizeWorkbookProducts({ dryRun: body.data.dryRun !== false, actorEmail: auth.caller.email });
      if ('error' in result && result.error) return NextResponse.json({ error: result.error, code: 'PRODUCT_CATALOG_EMPTY' }, { status: 400 });
      return NextResponse.json({ ok: true, dryRun: body.data.dryRun !== false, ...result });
    }
    return NextResponse.json({ error: 'Thao tác không hợp lệ.', code: 'INVALID_ACTION' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Lỗi khi xử lý danh mục sản phẩm đầu ra.', code: 'PRODUCT_CATALOG_WRITE_FAILED' }, { status: 500 });
  }
}
