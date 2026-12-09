'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Lightbulb } from 'lucide-react';
import type { ProductCatalogItem } from '@/services/products/product-catalog-clustering';
import { buildProductCatalogIndex, matchProductToCatalog } from '@/services/products/product-catalog-matcher';
import { fetchProductCatalogClient } from '@/services/products/product-catalog-client';
import { normalizeWorkNameForDuplicate } from '@/services/tickets/ticket-duplicate-helpers';

interface ProductCatalogFieldProps {
  id: string;
  value: string;
  onChange: (next: string) => void;
  className: string;
  placeholder?: string;
}

/**
 * Ô "Sản phẩm đầu ra" có gợi ý từ danh mục sản phẩm chuẩn toàn Trường.
 * Vẫn cho phép ghi tự do; chỉ gợi ý tên chuẩn để đơn vị chọn nhanh khi phù hợp.
 */
export function ProductCatalogField({ id, value, onChange, className, placeholder }: ProductCatalogFieldProps) {
  const [catalog, setCatalog] = useState<ProductCatalogItem[]>([]);
  useEffect(() => {
    let alive = true;
    void fetchProductCatalogClient().then((items) => { if (alive) setCatalog(items); });
    return () => { alive = false; };
  }, []);

  const index = useMemo(() => buildProductCatalogIndex(catalog), [catalog]);
  const match = useMemo(() => (index.size > 0 ? matchProductToCatalog(value, index) : null), [index, value]);

  const quickPicks = useMemo(() => {
    if (index.size === 0 || !match || match.kind === 'standard') return [];
    const norm = normalizeWorkNameForDuplicate(value);
    if (norm.length < 3) return [];
    const words = norm.split(' ').filter((w) => w.length > 1).slice(0, 4);
    return catalog
      .filter((c) => c.isActive)
      .map((c) => {
        const n = normalizeWorkNameForDuplicate(c.name);
        return { c, hit: words.filter((w) => n.includes(w)).length };
      })
      .filter((x) => x.hit >= Math.min(2, words.length))
      .sort((a, b) => b.hit - a.hit || a.c.name.length - b.c.name.length)
      .slice(0, 5)
      .map((x) => x.c);
  }, [catalog, index.size, match, value]);

  const chip = 'inline-flex items-center px-2 py-0.5 rounded-md border border-[#cfe2fc] bg-[#eef5ff] text-[#004776] hover:bg-[#dbeafe] text-[11px] font-medium cursor-pointer';

  return (
    <div className="space-y-1.5">
      <textarea id={id} name="sanPham" rows={2} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={className} />
      {match?.kind === 'standard' && (
        <div className="inline-flex items-center gap-1 text-[11.5px] text-[#008f5d] font-semibold">
          <CheckCircle2 className="w-3.5 h-3.5" /> Thuộc danh mục sản phẩm chuẩn ({match.item.code} · ĐVT: {match.item.dvt})
        </div>
      )}
      {(match?.kind === 'variant' || match?.kind === 'suggest') && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#92400e]">
          <Lightbulb className="w-3.5 h-3.5 shrink-0" />
          <span>{match.kind === 'variant' ? 'Tên chuẩn tương ứng:' : `Gợi ý tên chuẩn (${match.similarityPct}%):`}</span>
          <button type="button" className={chip} onClick={() => onChange(match.item.name)}>{match.item.name}</button>
        </div>
      )}
      {match?.kind === 'none' && quickPicks.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#20446c]">
          <span>Chưa thuộc danh mục chuẩn · Có thể chọn:</span>
          {quickPicks.map((c) => <button key={c.code} type="button" className={chip} onClick={() => onChange(c.name)}>{c.name}</button>)}
        </div>
      )}
    </div>
  );
}
