import { computeWorkNameSimilarityPct, normalizeWorkNameForDuplicate } from '@/services/tickets/ticket-duplicate-helpers';
import type { ProductCatalogItem } from './product-catalog-clustering';

export interface ProductCatalogIndex {
  size: number;
  exact: Map<string, ProductCatalogItem>;
  entries: Array<{ norm: string; tokens: string[]; item: ProductCatalogItem }>;
}

export type ProductMatchResult =
  | { kind: 'standard'; item: ProductCatalogItem }
  | { kind: 'variant'; item: ProductCatalogItem }
  | { kind: 'suggest'; item: ProductCatalogItem; similarityPct: number }
  | { kind: 'none' }
  | { kind: 'empty' };

/** Lập chỉ mục danh mục sản phẩm chuẩn để tra cứu O(1) theo tên chuẩn và các biến thể đã ánh xạ. */
export function buildProductCatalogIndex(items: ProductCatalogItem[]): ProductCatalogIndex {
  const exact = new Map<string, ProductCatalogItem>();
  const entries: ProductCatalogIndex['entries'] = [];
  for (const item of items) {
    if (!item.isActive) continue;
    const normName = normalizeWorkNameForDuplicate(item.name);
    if (normName) {
      exact.set(`std::${normName}`, item);
      entries.push({ norm: normName, tokens: normName.split(' '), item });
    }
    for (const v of item.variants || []) {
      const nv = normalizeWorkNameForDuplicate(v);
      if (nv && !exact.has(`std::${nv}`)) exact.set(`var::${nv}`, item);
    }
  }
  return { size: entries.length, exact, entries };
}

/**
 * Đối chiếu một tên sản phẩm với danh mục chuẩn:
 * - standard: trùng tên chuẩn; variant: là biến thể đã được TCNS ánh xạ (có thể chuẩn hóa tự động);
 * - suggest: chưa thuộc danh mục nhưng tương đồng ≥ ngưỡng với một sản phẩm chuẩn; none: chưa thuộc danh mục.
 */
export function matchProductToCatalog(name: string, index: ProductCatalogIndex, suggestThreshold = 85): ProductMatchResult {
  const norm = normalizeWorkNameForDuplicate(name);
  if (!norm) return { kind: 'empty' };
  const std = index.exact.get(`std::${norm}`);
  if (std) return { kind: 'standard', item: std };
  const variant = index.exact.get(`var::${norm}`);
  if (variant) return { kind: 'variant', item: variant };
  const tokens = norm.split(' ');
  let best: { item: ProductCatalogItem; pct: number } | null = null;
  for (const e of index.entries) {
    if (e.tokens[0] !== tokens[0]) continue;
    const pct = computeWorkNameSimilarityPct(e.norm, norm, e.tokens, tokens);
    if (pct >= suggestThreshold && (!best || pct > best.pct)) best = { item: e.item, pct };
  }
  return best ? { kind: 'suggest', item: best.item, similarityPct: best.pct } : { kind: 'none' };
}
