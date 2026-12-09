import { appendAuditLog, persistAuditLogToSupabase } from './server-audit-store';
import { invalidateUnitMutationCache } from './runtime-cache';
import { getAllActiveServerWorkbooks, saveServerWorkbookAndPersist, ServerWorkbook } from './server-workbook-store';
import { loadProductCatalogPersisted, saveProductCatalogPersisted } from './server-product-catalog-db';
import { isWorkbookStatusLocked } from '@/services/workbooks/workbook-lock-guard';
import { ProductCatalogItem, ProductGroupRoman, ProductUsageEntry } from '@/services/products/product-catalog-clustering';
import { buildProductCatalogIndex, matchProductToCatalog } from '@/services/products/product-catalog-matcher';

const ROMANS: ProductGroupRoman[] = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const CACHE_TTL_MS = 60_000;
let memoryCatalog: { items: ProductCatalogItem[]; loadedAt: number } | null = null;
let inflight: Promise<ProductCatalogItem[]> | null = null;

async function loadCatalog(): Promise<ProductCatalogItem[]> {
  if (memoryCatalog && Date.now() - memoryCatalog.loadedAt < CACHE_TTL_MS) return memoryCatalog.items;
  if (!inflight) {
    inflight = loadProductCatalogPersisted()
      .then((items) => { memoryCatalog = { items, loadedAt: Date.now() }; return items; })
      .catch(() => memoryCatalog?.items || [])
      .finally(() => { inflight = null; });
  }
  return inflight;
}

export async function getProductCatalog(options?: { activeOnly?: boolean }): Promise<ProductCatalogItem[]> {
  const all = await loadCatalog();
  return options?.activeOnly ? all.filter((i) => i.isActive) : all;
}

/** Lấy hồ sơ mới nhất của từng đơn vị (bỏ bản cũ trùng đơn vị). */
function latestWorkbookPerUnit(): ServerWorkbook[] {
  const seen = new Set<string>();
  const out: ServerWorkbook[] = [];
  for (const wb of getAllActiveServerWorkbooks()) {
    const uc = String(wb.unitId || '').toUpperCase();
    if (!uc || seen.has(uc)) continue;
    seen.add(uc);
    out.push(wb);
  }
  return out;
}

/** 2.1 — Thu thập toàn bộ sản phẩm đầu ra đang dùng tại Biểu A2 của tất cả đơn vị (chỉ đọc). */
export function collectProductUsages(): ProductUsageEntry[] {
  const out: ProductUsageEntry[] = [];
  for (const wb of latestWorkbookPerUnit()) {
    const uc = String(wb.unitId || '').toUpperCase();
    for (const row of Array.isArray(wb.data?.A2) ? wb.data.A2 : []) {
      const name = String(row.sanPham || '').trim();
      if (name) out.push({ unitCode: uc, name, dvt: String(row.dvt || '').trim() });
    }
  }
  return out;
}

export async function replaceProductCatalog(
  rawItems: unknown,
  actorEmail: string
): Promise<{ ok: true; total: number } | { ok: false; status: number; error: string }> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return { ok: false, status: 400, error: 'Danh mục nạp vào đang trống.' };
  if (rawItems.length > 5000) return { ok: false, status: 400, error: 'Danh mục vượt quá 5.000 sản phẩm, vui lòng rà soát lại tệp.' };
  const now = new Date().toISOString();
  const seen = new Set<string>();
  const items: ProductCatalogItem[] = [];
  for (const raw of rawItems as Array<Record<string, unknown>>) {
    const code = String(raw?.code || '').trim().toUpperCase();
    const name = String(raw?.name || '').replace(/\s+/g, ' ').trim();
    if (!code || !name) continue;
    if (seen.has(code)) return { ok: false, status: 400, error: `Mã sản phẩm "${code}" bị trùng trong danh mục.` };
    seen.add(code);
    const roman = String(raw?.groupRoman || '').toUpperCase() as ProductGroupRoman;
    items.push({
      code,
      name: name.slice(0, 300),
      dvt: String(raw?.dvt || 'Sản phẩm').trim().slice(0, 60) || 'Sản phẩm',
      groupRoman: ROMANS.includes(roman) ? roman : 'V',
      variants: Array.isArray(raw?.variants) ? (raw.variants as unknown[]).map((v) => String(v || '').trim().slice(0, 300)).filter(Boolean).slice(0, 200) : [],
      usageCount: Number(raw?.usageCount) || 0,
      unitCodes: Array.isArray(raw?.unitCodes) ? (raw.unitCodes as unknown[]).map((u) => String(u || '').trim().toUpperCase()).filter(Boolean) : [],
      isActive: raw?.isActive !== false,
      updatedAt: now,
      updatedBy: actorEmail
    });
  }
  if (items.length === 0) return { ok: false, status: 400, error: 'Không có dòng sản phẩm hợp lệ (cần Mã chuẩn và Tên sản phẩm chuẩn).' };

  const previousTotal = (await loadCatalog()).length;
  try {
    await saveProductCatalogPersisted(items);
  } catch {
    return { ok: false, status: 503, error: 'Không lưu được danh mục vào cơ sở dữ liệu. Vui lòng kiểm tra migration bảng dm_san_pham_dau_ra.' };
  }
  memoryCatalog = { items, loadedAt: Date.now() };
  const log = appendAuditLog({
    unitCode: 'TCNS', unitName: 'Danh mục sản phẩm đầu ra chuẩn HCM-UTE',
    action: 'PRODUCT_CATALOG_IMPORT',
    details: `Nạp danh mục sản phẩm đầu ra chuẩn: ${items.length} sản phẩm (trước đó ${previousTotal}).`,
    actorEmail, actorRole: 'admin', targetEntity: 'product_output_catalog', targetId: 'ALL'
  });
  void persistAuditLogToSupabase(log).catch(() => {});
  return { ok: true, total: items.length };
}

export interface ProductNormalizeUnitResult {
  unitCode: string;
  changed: number;
  samples: Array<{ from: string; to: string }>;
}

/**
 * 2.3 — Chuẩn hoá hàng loạt: chỉ thay các tên là "biến thể đã được TCNS ánh xạ" bằng tên chuẩn tại Biểu A2.
 * Bỏ qua hồ sơ đã phê duyệt/lưu trữ; mỗi thay đổi tạo phiên bản mới (khôi phục được tại Lịch sử & khôi phục).
 */
export async function normalizeWorkbookProducts(params: { dryRun: boolean; actorEmail: string }) {
  const index = buildProductCatalogIndex(await getProductCatalog({ activeOnly: true }));
  const units: ProductNormalizeUnitResult[] = [];
  const skippedLocked: string[] = [];
  let totalChanged = 0;
  if (index.size === 0) return { units, skippedLocked, totalChanged, error: 'Chưa có danh mục sản phẩm chuẩn. Vui lòng nạp danh mục đã duyệt trước.' };

  for (const wb of latestWorkbookPerUnit()) {
    const uc = String(wb.unitId || '').toUpperCase();
    const a2 = Array.isArray(wb.data?.A2) ? wb.data.A2 : [];
    const samples: Array<{ from: string; to: string }> = [];
    let changed = 0;
    const nextA2 = a2.map((row) => {
      const current = String(row.sanPham || '').trim();
      const m = matchProductToCatalog(current, index);
      if (m.kind !== 'variant' || m.item.name === current) return row;
      changed += 1;
      if (samples.length < 5) samples.push({ from: current, to: m.item.name });
      return { ...row, sanPham: m.item.name };
    });
    if (changed === 0) continue;
    if (isWorkbookStatusLocked(wb.status)) { skippedLocked.push(uc); continue; }
    units.push({ unitCode: uc, changed, samples });
    totalChanged += changed;
    if (!params.dryRun) {
      await saveServerWorkbookAndPersist({
        workbookId: wb.id, baseRevision: wb.currentRevision, data: { ...wb.data, A2: nextA2 },
        actorEmail: params.actorEmail, actorTitle: 'Chuẩn hoá sản phẩm đầu ra',
        changeSummary: `Chuẩn hoá ${changed} sản phẩm đầu ra tại Biểu A2 theo danh mục chuẩn HCM-UTE`
      });
      invalidateUnitMutationCache(uc, wb.id);
    }
  }

  if (!params.dryRun && totalChanged > 0) {
    const log = appendAuditLog({
      unitCode: 'TCNS', unitName: 'Danh mục sản phẩm đầu ra chuẩn HCM-UTE',
      action: 'PRODUCT_CATALOG_NORMALIZE',
      details: `Chuẩn hoá ${totalChanged} dòng sản phẩm đầu ra tại ${units.length} đơn vị; bỏ qua ${skippedLocked.length} hồ sơ đã khóa.`,
      actorEmail: params.actorEmail, actorRole: 'admin', targetEntity: 'workbooks', targetId: 'A2'
    });
    void persistAuditLogToSupabase(log).catch(() => {});
  }
  return { units, skippedLocked, totalChanged };
}
