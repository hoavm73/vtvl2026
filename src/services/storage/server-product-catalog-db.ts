import fs from 'fs';
import path from 'path';
import { isDatabaseConfigured, pgQuery, withPgTransaction } from './prisma';
import { writeJsonFileAtomic } from './atomic-json-file';
import { ProductCatalogItem, ProductGroupRoman } from '@/services/products/product-catalog-clustering';

const DATA_DIR = process.env.VERCEL ? '/tmp' : path.join(process.cwd(), '.data');
const CATALOG_FILE = path.join(DATA_DIR, 'product_output_catalog.json');

interface CatalogRow {
  ma_sp: string;
  ten_chuan: string;
  don_vi_tinh: string;
  nhom_la_ma: string;
  bien_the: unknown;
  so_lan_dung: number;
  don_vi_dung: unknown;
  dang_dung: boolean;
  updated_by: string | null;
  updated_at: Date | string;
}

const toStringArray = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => String(x || '')).filter(Boolean) : []);

/** Đọc danh mục sản phẩm đầu ra chuẩn: PostgreSQL (Production) hoặc tệp JSON cục bộ (môi trường chưa cấu hình DB). */
export async function loadProductCatalogPersisted(): Promise<ProductCatalogItem[]> {
  if (isDatabaseConfigured()) {
    const res = await pgQuery<CatalogRow>(
      `SELECT ma_sp, ten_chuan, don_vi_tinh, nhom_la_ma, bien_the, so_lan_dung, don_vi_dung, dang_dung, updated_by, updated_at
         FROM public.dm_san_pham_dau_ra ORDER BY nhom_la_ma, ma_sp`
    );
    return res.rows.map((r) => ({
      code: r.ma_sp,
      name: r.ten_chuan,
      dvt: r.don_vi_tinh,
      groupRoman: (r.nhom_la_ma || 'V') as ProductGroupRoman,
      variants: toStringArray(r.bien_the),
      usageCount: Number(r.so_lan_dung) || 0,
      unitCodes: toStringArray(r.don_vi_dung),
      isActive: Boolean(r.dang_dung),
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || ''),
      updatedBy: r.updated_by || ''
    }));
  }
  try {
    if (fs.existsSync(CATALOG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CATALOG_FILE, 'utf8'));
      return Array.isArray(parsed) ? (parsed as ProductCatalogItem[]) : [];
    }
  } catch {
    /* tệp hỏng → coi như chưa có danh mục */
  }
  return [];
}

/** Ghi đè toàn bộ danh mục trong 1 giao dịch (xóa cũ → chèn mới theo lô 200 dòng). */
export async function saveProductCatalogPersisted(items: ProductCatalogItem[]): Promise<void> {
  if (!isDatabaseConfigured()) {
    writeJsonFileAtomic(CATALOG_FILE, items);
    return;
  }
  await withPgTransaction(async (client) => {
    await client.query('DELETE FROM public.dm_san_pham_dau_ra');
    for (let i = 0; i < items.length; i += 200) {
      const chunk = items.slice(i, i + 200);
      const values: unknown[] = [];
      const placeholders = chunk.map((it, idx) => {
        const b = idx * 9;
        values.push(it.code, it.name, it.dvt, it.groupRoman, JSON.stringify(it.variants), it.usageCount, JSON.stringify(it.unitCodes), it.isActive, it.updatedBy);
        return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}::jsonb, $${b + 6}, $${b + 7}::jsonb, $${b + 8}, $${b + 9}, now(), now())`;
      });
      await client.query(
        `INSERT INTO public.dm_san_pham_dau_ra
           (ma_sp, ten_chuan, don_vi_tinh, nhom_la_ma, bien_the, so_lan_dung, don_vi_dung, dang_dung, updated_by, created_at, updated_at)
         VALUES ${placeholders.join(', ')}`,
        values
      );
    }
  });
}
