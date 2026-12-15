'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Layers, RefreshCw, Search, Upload } from 'lucide-react';
import { PRODUCT_GROUP_LABELS, ProductCatalogItem, ProductClusterProposal } from '@/services/products/product-catalog-clustering';
import { exportProductCatalogProposalExcel, ParsedProductCatalogItem, parseProductCatalogExcel } from '@/services/products/product-catalog-excel';
import { invalidateProductCatalogClientCache, productAuthHeaders } from '@/services/products/product-catalog-client';
import { ProductNormalizePanel } from './ProductNormalizePanel';
import { ProductCatalogImportModal } from './ProductCatalogImportModal';

/** Danh mục sản phẩm đầu ra chuẩn toàn Trường (2.1 gom nhóm · 2.2 xuất Excel · 2.3 nạp & chuẩn hoá). Mọi người xem được, chỉ Admin cập nhật. */
export function AdminProductCatalogTab({ canManage = true }: { canManage?: boolean }) {
  const [items, setItems] = useState<ProductCatalogItem[]>([]);
  const [proposal, setProposal] = useState<ProductClusterProposal[] | null>(null);
  const [stats, setStats] = useState<{ usageTotal: number; distinctNames: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [query, setQuery] = useState('');
  const [pendingImport, setPendingImport] = useState<{ fileName: string; items: ParsedProductCatalogItem[] } | null>(null);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async (withProposal: boolean) => {
    setLoading(true);
    setMsg(null);
    try {
      const url = canManage ? `/api/admin/product-catalog${withProposal ? '?proposal=1' : ''}` : '/api/product-catalog';
      const res = await fetch(url, { headers: productAuthHeaders(), cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setMsg({ ok: false, text: json.error || 'Không tải được danh mục sản phẩm.' }); return; }
      setItems(Array.isArray(json.items) ? json.items : []);
      if (withProposal && canManage) {
        setProposal(Array.isArray(json.proposal) ? json.proposal : []);
        setStats({ usageTotal: Number(json.usageTotal) || 0, distinctNames: Number(json.distinctNames) || 0 });
      }
    } catch {
      setMsg({ ok: false, text: 'Lỗi kết nối máy chủ.' });
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => { void load(false); }, [load]);

  const handleImport = async (file: File) => {
    try {
      const parsed = parseProductCatalogExcel(await file.arrayBuffer());
      if (parsed.error) { setMsg({ ok: false, text: parsed.error }); return; }
      setPendingImport({ fileName: file.name, items: parsed.items });
    } catch {
      setMsg({ ok: false, text: 'Không đọc được tệp Excel. Vui lòng dùng tệp xuất từ chức năng "Tải Excel đề xuất".' });
    }
  };

  const confirmImportCatalog = async () => {
    if (!pendingImport) return;
    setImporting(true);
    try {
      const res = await fetch('/api/admin/product-catalog', { method: 'POST', headers: productAuthHeaders(true), body: JSON.stringify({ action: 'import', items: pendingImport.items }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setMsg({ ok: false, text: json.error || 'Nạp danh mục thất bại.' }); return; }
      invalidateProductCatalogClientCache();
      setMsg({ ok: true, text: `Đã nạp ${json.total} sản phẩm chuẩn vào hệ thống.` });
      setPendingImport(null);
      await load(false);
    } finally { setImporting(false); }
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? items.filter((i) => `${i.code} ${i.name} ${i.variants.join(' ')}`.toLowerCase().includes(q)) : items;
    return list.slice(0, 300);
  }, [items, query]);

  const btn = 'inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] disabled:opacity-45 cursor-pointer whitespace-nowrap';

  return (
    <section className="rounded-[12px] border border-[#e2e8f0] bg-white overflow-hidden">
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h2 className="text-sm sm:text-[15px] font-bold text-[#0072BC] whitespace-nowrap">Danh mục sản phẩm đầu ra chuẩn</h2>
          <span className="text-[11.5px] font-semibold px-2 py-0.5 rounded-full bg-[#eef5ff] text-[#004776] tabular-nums whitespace-nowrap">
            {items.length.toLocaleString('vi-VN')} chuẩn
          </span>
          {!canManage && (
            <span className="text-[11.5px] text-[#476885]">· Chế độ chỉ xem (Phòng TCNS quản trị)</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {canManage && (
            <button type="button" disabled={loading} onClick={() => void load(true)} title="Quét Biểu A2 toàn Trường để gom nhóm sản phẩm đề xuất" className={btn}>
              {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#006cee]" /> : <Layers className="w-3.5 h-3.5 text-[#006cee]" />}
              <span>Tổng hợp từ A2</span>
            </button>
          )}
          {canManage && (
            <button type="button" disabled={!proposal || proposal.length === 0} onClick={() => proposal && exportProductCatalogProposalExcel(proposal)} className={btn}>
              <Download className="w-3.5 h-3.5 text-[#006cee]" /><span>Tải Excel đề xuất</span>
            </button>
          )}
          <button type="button" disabled={items.length === 0} onClick={() => exportProductCatalogProposalExcel(items, `DM_San_pham_dau_ra_hien_hanh_HCMUTE.xlsx`)} className={btn}>
            <Download className="w-3.5 h-3.5 text-[#006cee]" /><span>Tải hiện hành</span>
          </button>
          {canManage && (
            <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#006cee] hover:bg-[#0055c4] text-white text-xs font-semibold cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" /><span>Nạp danh mục</span>
            </button>
          )}
          <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImport(f); e.target.value = ''; }} />
        </div>
      </div>

      {canManage && <ProductNormalizePanel catalogSize={items.length} />}
      <ProductCatalogImportModal
        isOpen={Boolean(pendingImport)} fileName={pendingImport?.fileName || ''} items={pendingImport?.items || []}
        isSaving={importing} onClose={() => setPendingImport(null)} onConfirm={confirmImportCatalog}
      />

      {(stats && proposal) || msg || items.length > 0 ? (
        <div className="p-3.5 border-t border-[#e2e8f0] space-y-2.5">
          {stats && proposal && (
            <div className="rounded-lg bg-[#eef5ff] border border-[#cfe2fc] px-3 py-1.5 text-xs text-[#004776]">
              Đã quét <strong>{stats.usageTotal.toLocaleString('vi-VN')}</strong> dòng A2 · <strong>{stats.distinctNames.toLocaleString('vi-VN')}</strong> tên khác nhau → <strong>{proposal.length.toLocaleString('vi-VN')}</strong> sản phẩm đề xuất. Bấm <em>Tải Excel đề xuất</em> để rà soát.
            </div>
          )}
          {msg && <div role="status" className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${msg.ok ? 'bg-[#e6f9f1] text-[#008f5d] border-[#a7f3d0]' : 'bg-[#fdeceb] text-[#b42318] border-[#f8b4af]'}`}>{msg.text}</div>}

          {items.length > 0 && (
            <div className="space-y-2">
              <div className="relative max-w-sm">
                <Search className="w-3.5 h-3.5 text-[#20446c]/70 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm mã, tên chuẩn hoặc tên đang dùng..." className="w-full h-8 pl-8 pr-2.5 text-xs rounded-lg border border-[#cbd5e1] bg-white text-[#004776] outline-none focus:border-[#006cee]" />
              </div>
              <div className="max-h-[420px] overflow-y-auto rounded-lg border border-[#e2e8f0]">
                <table className="w-full text-xs text-left border-collapse min-w-[760px]">
                  <thead className="sticky top-0 bg-[#f1f6fc] text-[#004776]">
                    <tr><th className="px-2.5 py-2 w-24">Mã chuẩn</th><th className="px-2.5 py-2">Tên sản phẩm chuẩn</th><th className="px-2.5 py-2 w-28">Đơn vị tính</th><th className="px-2.5 py-2 w-16">Nhóm</th><th className="px-2.5 py-2 w-24 text-right">Biến thể</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[#e2e8f0] text-[#004776]">
                    {shown.map((i) => (
                      <tr key={i.code} className={i.isActive ? '' : 'opacity-50'}>
                        <td className="px-2.5 py-1.5 font-mono font-bold text-[#006cee]">{i.code}</td>
                        <td className="px-2.5 py-1.5">{i.name}</td>
                        <td className="px-2.5 py-1.5">{i.dvt}</td>
                        <td className="px-2.5 py-1.5" title={PRODUCT_GROUP_LABELS[i.groupRoman]}>{i.groupRoman}</td>
                        <td className="px-2.5 py-1.5 text-right tabular-nums">{i.variants.length}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
