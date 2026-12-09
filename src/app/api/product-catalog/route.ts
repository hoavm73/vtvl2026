import { NextRequest, NextResponse } from 'next/server';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { getProductCatalog } from '@/services/storage/server-product-catalog-store';

/** Danh mục sản phẩm đầu ra chuẩn (chỉ đọc) cho mọi tài khoản đã đăng nhập — phục vụ gợi ý khi kê khai phiếu và kiểm tra trước khi gửi. */
export async function GET(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Chưa đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  try {
    const items = (await getProductCatalog({ activeOnly: true })).map((i) => ({
      code: i.code,
      name: i.name,
      dvt: i.dvt,
      groupRoman: i.groupRoman,
      variants: i.variants,
      isActive: true
    }));
    return NextResponse.json({ items, total: items.length }, { headers: { 'Cache-Control': 'private, max-age=60' } });
  } catch {
    return NextResponse.json({ items: [], total: 0 });
  }
}
