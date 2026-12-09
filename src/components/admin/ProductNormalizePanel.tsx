'use client';

import React, { useState } from 'react';
import { Eye, Wand2 } from 'lucide-react';
import { invalidateProductCatalogClientCache, productAuthHeaders } from '@/services/products/product-catalog-client';

interface NormalizeResult {
  units: Array<{ unitCode: string; changed: number; samples: Array<{ from: string; to: string }> }>;
  skippedLocked: string[];
  totalChanged: number;
  dryRun: boolean;
}

/** 2.3 — Chuẩn hoá hàng loạt tên sản phẩm tại Biểu A2 theo danh mục chuẩn: xem trước rồi mới áp dụng. */
export function ProductNormalizePanel({ catalogSize }: { catalogSize: number }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<NormalizeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (dryRun: boolean) => {
    if (!dryRun && !window.confirm(`Áp dụng chuẩn hoá ${result?.totalChanged || 0} dòng sản phẩm tại ${result?.units.length || 0} đơn vị? Mỗi đơn vị sẽ có 1 phiên bản mới (khôi phục được tại Lịch sử & khôi phục).`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/product-catalog', {
        method: 'POST',
        headers: productAuthHeaders(true),
        body: JSON.stringify({ action: 'normalize', dryRun })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setError(json.error || 'Không thể chuẩn hoá sản phẩm.'); return; }
      setResult(json as NormalizeResult);
      if (!dryRun) invalidateProductCatalogClientCache();
    } catch {
      setError('Lỗi kết nối máy chủ khi chuẩn hoá sản phẩm.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-t border-[#e2e8f0] bg-[#f8fbff] px-4 py-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="font-bold text-[#004776] whitespace-nowrap">Chuẩn hoá hàng loạt (Biểu A2):</span>
          {catalogSize === 0 ? (
            <span className="text-[#92400e] font-medium">Chưa có danh mục chuẩn — hãy nạp danh mục trước khi chuẩn hoá.</span>
          ) : (
            <span className="text-[#20446c]">Chỉ thay tên đã ánh xạ trong danh mục · bỏ qua hồ sơ đã phê duyệt.</span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button type="button" disabled={busy || catalogSize === 0} onClick={() => void run(true)} className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] disabled:opacity-45 cursor-pointer whitespace-nowrap">
            <Eye className="w-3.5 h-3.5 text-[#006cee]" /><span>Xem trước</span>
          </button>
          <button type="button" disabled={busy || !result?.dryRun || result.totalChanged === 0} onClick={() => void run(false)} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#006cee] hover:bg-[#0055c4] text-white text-xs font-semibold disabled:opacity-45 cursor-pointer whitespace-nowrap">
            <Wand2 className="w-3.5 h-3.5" /><span>{busy ? 'Đang xử lý…' : 'Áp dụng chuẩn hoá'}</span>
          </button>
        </div>
      </div>

      {error && <div role="alert" className="text-xs text-[#b42318] bg-[#fdeceb] border border-[#f8b4af] rounded-lg px-3 py-1.5">{error}</div>}

      {result && (
        <div className="space-y-2 text-xs text-[#004776]">
          <div className={`rounded-lg px-3 py-1.5 border font-semibold ${result.dryRun ? 'bg-[#eef5ff] border-[#cfe2fc]' : 'bg-[#e6f9f1] border-[#a7f3d0] text-[#008f5d]'}`}>
            {result.dryRun ? 'Xem trước: ' : 'Đã áp dụng: '}{result.totalChanged} dòng tại {result.units.length} đơn vị
            {result.skippedLocked.length > 0 ? ` · Bỏ qua ${result.skippedLocked.length} hồ sơ đã khóa (${result.skippedLocked.join(', ')})` : ''}
          </div>
          {result.units.length > 0 && (
            <div className="max-h-[320px] overflow-y-auto rounded-lg border border-[#e2e8f0] bg-white">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-[#f1f6fc]">
                  <tr><th className="px-2.5 py-1.5 w-24">Đơn vị</th><th className="px-2.5 py-1.5 w-20 text-right">Số dòng</th><th className="px-2.5 py-1.5">Ví dụ thay đổi</th></tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]">
                  {result.units.map((u) => (
                    <tr key={u.unitCode}>
                      <td className="px-2.5 py-1.5 font-bold">{u.unitCode}</td>
                      <td className="px-2.5 py-1.5 text-right tabular-nums">{u.changed}</td>
                      <td className="px-2.5 py-1.5 text-[#20446c]">{u.samples.map((s, i) => <div key={i}>“{s.from}” → <strong className="text-[#004776]">“{s.to}”</strong></div>)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
