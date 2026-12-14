'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Lightbulb } from 'lucide-react';
import type { ProductCatalogItem } from '@/services/products/product-catalog-clustering';
import { buildProductCatalogIndex, matchProductToCatalog } from '@/services/products/product-catalog-matcher';
import { fetchProductCatalogClient } from '@/services/products/product-catalog-client';
import { normalizeWorkNameForDuplicate } from '@/services/tickets/ticket-duplicate-helpers';

const COMMON_DVT_SUGGESTIONS = ['Hồ sơ', 'Văn bản', 'Báo cáo', 'Kế hoạch', 'Buổi', 'Đợt', 'Sản phẩm / Hồ sơ'];

interface ProductCatalogFieldProps {
  id: string;
  value: string;
  onChange: (next: string) => void;
  donViTinh?: string;
  onChangeDonViTinh?: (next: string) => void;
  className: string;
  placeholder?: string;
}

/**
 * Ô "Sản phẩm đầu ra" kèm ô "Đơn vị tính" (đồng bộ thẳng sang cột F của Biểu 2. A2_CongViec).
 */
export function ProductCatalogField({
  id, value, onChange, donViTinh = '', onChangeDonViTinh, className, placeholder
}: ProductCatalogFieldProps) {
  const [catalog, setCatalog] = useState<ProductCatalogItem[]>([]);
  useEffect(() => {
    let alive = true;
    void fetchProductCatalogClient().then((items) => { if (alive) setCatalog(items); });
    return () => { alive = false; };
  }, []);

  const index = useMemo(() => buildProductCatalogIndex(catalog), [catalog]);
  const match = useMemo(() => (index.size > 0 ? matchProductToCatalog(value, index) : null), [index, value]);

  useEffect(() => {
    if (match?.kind === 'standard' && match.item.dvt && onChangeDonViTinh && !donViTinh.trim()) {
      onChangeDonViTinh(match.item.dvt);
    }
  }, [match, donViTinh, onChangeDonViTinh]);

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

  const pickCatalogItem = (item: ProductCatalogItem) => {
    onChange(item.name);
    if (onChangeDonViTinh && item.dvt && !donViTinh.trim()) onChangeDonViTinh(item.dvt);
  };

  const chip = 'inline-flex items-center px-2 py-0.5 rounded-md border border-[#cfe2fc] bg-[#eef5ff] text-[#004776] hover:bg-[#dbeafe] text-[11px] font-medium cursor-pointer';

  return (
    <div className="space-y-2.5">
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
            <button type="button" className={chip} onClick={() => pickCatalogItem(match.item)}>{match.item.name}</button>
          </div>
        )}
        {match?.kind === 'none' && quickPicks.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#20446c]">
            <span>Chưa thuộc danh mục chuẩn · Có thể chọn:</span>
            {quickPicks.map((c) => <button key={c.code} type="button" className={chip} onClick={() => pickCatalogItem(c)}>{c.name}</button>)}
          </div>
        )}
      </div>

      {onChangeDonViTinh && (
        <div className="space-y-1.5 pt-0.5">
          <label htmlFor="field-don-vi-tinh" className="block text-xs sm:text-[13px] font-bold text-[#004776]">
            Đơn vị tính <span className="font-normal text-[11px] text-[#476885]">(đồng bộ cột F Biểu A2)</span>
          </label>
          <input
            id="field-don-vi-tinh"
            name="donViTinh"
            type="text"
            value={donViTinh}
            onChange={(e) => onChangeDonViTinh(e.target.value)}
            placeholder="Ví dụ: Hồ sơ, Văn bản, Báo cáo, Buổi... (bỏ trống sẽ mặc định: Sản phẩm / Hồ sơ)"
            className={`w-full h-9 px-3 text-xs sm:text-sm rounded-[10px] border text-[#004776] placeholder:text-[#94a3b8] focus:border-[#0072BC] focus:ring-2 focus:ring-[#0072BC]/20 outline-hidden transition-colors ${
              donViTinh.trim() ? 'border-[#7cc4f5] bg-[#eff8ff] font-medium' : 'border-[#cbd5e1] bg-white'
            }`}
          />
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[11px] text-[#476885] mr-0.5">Chọn nhanh:</span>
            {COMMON_DVT_SUGGESTIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onChangeDonViTinh(d)}
                className={`px-2 py-0.5 rounded-md border text-[11px] cursor-pointer transition-colors ${
                  donViTinh.trim() === d
                    ? 'border-[#006cee] bg-[#006cee] text-white font-semibold'
                    : 'border-[#cfe2fc] bg-[#f8fbff] text-[#004776] hover:bg-[#eef5ff]'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
