'use client';

import { buildWorkbookAuthHeaders } from '@/components/excel-grid/workbook-sync-queue';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import type { ProductCatalogItem, ProductGroupRoman } from './product-catalog-clustering';

const CACHE_TTL_MS = 60_000;
let cache: { items: ProductCatalogItem[]; at: number } | null = null;
let inflight: Promise<ProductCatalogItem[]> | null = null;

export function productAuthHeaders(json = false): Record<string, string> {
  return buildWorkbookAuthHeaders(getCurrentOperatorSession(), json) as Record<string, string>;
}

function coerceItem(raw: Record<string, unknown>): ProductCatalogItem {
  return {
    code: String(raw.code || ''),
    name: String(raw.name || ''),
    dvt: String(raw.dvt || 'Sản phẩm'),
    groupRoman: (String(raw.groupRoman || 'V') as ProductGroupRoman),
    variants: Array.isArray(raw.variants) ? raw.variants.map((v) => String(v)) : [],
    usageCount: Number(raw.usageCount) || 0,
    unitCodes: Array.isArray(raw.unitCodes) ? raw.unitCodes.map((u) => String(u)) : [],
    isActive: raw.isActive !== false,
    updatedAt: String(raw.updatedAt || ''),
    updatedBy: String(raw.updatedBy || '')
  };
}

/** Tải danh mục sản phẩm đầu ra chuẩn (chỉ đọc) có bộ nhớ đệm 60 giây; lỗi mạng trả về danh mục rỗng. */
export async function fetchProductCatalogClient(force = false): Promise<ProductCatalogItem[]> {
  if (typeof window === 'undefined') return [];
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.items;
  if (!inflight) {
    inflight = fetch('/api/product-catalog', { headers: productAuthHeaders(), cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((json) => {
        const items = Array.isArray(json?.items) ? (json.items as Array<Record<string, unknown>>).map(coerceItem) : [];
        cache = { items, at: Date.now() };
        return items;
      })
      .catch(() => cache?.items || [])
      .finally(() => { inflight = null; });
  }
  return inflight;
}

export function invalidateProductCatalogClientCache(): void {
  cache = null;
}
