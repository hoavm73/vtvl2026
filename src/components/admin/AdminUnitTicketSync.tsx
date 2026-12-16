'use client';

import { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import type { UnitTicketSyncSummary } from '@/services/tickets/unit-ticket-sync-plan';

interface Props {
  unitCode: string;
  workbookStatus: string;
  authHeaders: Record<string, string>;
  onSynced: (summary: UnitTicketSyncSummary) => Promise<void>;
}

/** Mounted only inside the Admin-only sync-drift tab; the API checks the role again. */
export function AdminUnitTicketSync({ unitCode, workbookStatus, authHeaders, onSynced }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<UnitTicketSyncSummary | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const locked = ['submitted', 'under_review', 'reviewed', 'approved', 'archived'].includes(workbookStatus);

  async function request(action: 'preview' | 'apply') {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/admin/sync-drift/reconcile', {
        method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ unitCode, action, ...(action === 'apply' ? { snapshot: summary?.snapshot, reason: reason.trim() } : {}) })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409) setSummary(null);
        throw new Error(json.error || `Không thể đồng bộ (HTTP ${res.status}).`);
      }
      setSummary(json.summary);
      if (action === 'apply') {
        await onSynced(json.summary);
        setOpen(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể kết nối máy chủ.');
    } finally { setBusy(false); }
  }

  const close = () => { if (!busy) { setOpen(false); setSummary(null); setReason(''); setError(''); } };
  return (
    <>
      <button type="button" disabled={locked || busy} title={locked ? 'Mở lại hồ sơ thẩm định trước khi đồng bộ' : 'Admin cập nhật cả dòng thiếu và dòng lệch từ phiếu đã duyệt'}
        onClick={() => { setOpen(true); setSummary(null); setReason(''); void request('preview'); }}
        className="min-h-8 px-2.5 rounded-lg bg-[#006cee] hover:bg-[#005ecc] text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer">
        <RefreshCw className="w-3.5 h-3.5" /><span>Đồng bộ toàn bộ A2/B1</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 bg-[#004776]/50 flex items-center justify-center p-3" onKeyDown={(e) => { if (e.key === 'Escape') close(); }}>
          <section role="dialog" aria-modal="true" aria-labelledby={`unit-sync-title-${unitCode}`} aria-busy={busy}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl bg-white border border-[#cbd5e1] text-[#004776] shadow-xl">
            <header className="flex items-center justify-between gap-3 p-4 border-b border-[#e2e8f0]">
              <h3 id={`unit-sync-title-${unitCode}`} className="font-bold text-[#0072BC]">Đồng bộ toàn bộ A2/B1 — {unitCode}</h3>
              <button type="button" aria-label="Đóng xem trước đồng bộ" disabled={busy} onClick={close} className="p-2 cursor-pointer"><X className="w-4 h-4" /></button>
            </header>
            <div className="p-4 space-y-3 text-sm">
              <p>Lấy phiếu đã duyệt, gồm nội dung điều chỉnh khi duyệt, làm nguồn chuẩn để bổ sung dòng thiếu và thay thế giá trị đang lệch trên A2/B1.</p>
              <p className="text-xs text-[#476885]">Giữ nguyên nội dung phiếu gốc và các dòng nhập tay không gắn phiếu đã duyệt. Hệ thống tính lại các biểu liên quan và lưu lịch sử phiên bản.</p>
              {error && <p role="alert" className="p-3 rounded-lg bg-[#fdeceb] text-[#b42318]">{error}</p>}
              {busy && !summary && <div aria-label="Đang lập bản xem trước" className="h-24 animate-pulse rounded-lg bg-[#e9f0f8]" />}
              {summary && (
                <>
                  <p className="font-semibold">Phiên bản v{summary.revision} · {summary.approvedTickets} phiếu đã duyệt · {summary.changedTickets} phiếu cần đồng bộ</p>
                  <dl className="grid grid-cols-2 gap-2 border-y border-[#e2e8f0] py-3 text-xs">
                    <div><dt>Bổ sung A2</dt><dd className="font-bold">{summary.missingA2} dòng</dd></div>
                    <div><dt>Bổ sung B1</dt><dd className="font-bold">{summary.missingB1} dòng</dd></div>
                    <div><dt>Cập nhật A2</dt><dd className="font-bold">{summary.updatedA2} dòng</dd></div>
                    <div><dt>Cập nhật B1</dt><dd className="font-bold">{summary.updatedB1} dòng</dd></div>
                    <div><dt>Giữ nguyên ngoài phạm vi A2</dt><dd>{summary.preservedA2} dòng</dd></div>
                    <div><dt>Giữ nguyên ngoài phạm vi B1</dt><dd>{summary.preservedB1} dòng</dd></div>
                  </dl>
                  {summary.blockers.length > 0 && <div role="alert" className="text-[#b42318] text-xs"><p className="font-semibold">Cần xử lý trước khi đồng bộ:</p><ul className="list-disc pl-4">{summary.blockers.slice(0, 10).map((b, i) => <li key={i}>{b}</li>)}</ul></div>}
                  {summary.changedTickets > 0 ? (
                    <div>
                      <label htmlFor={`unit-sync-reason-${unitCode}`} className="block font-semibold mb-1">Lý do đồng bộ</label>
                      <textarea id={`unit-sync-reason-${unitCode}`} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy} maxLength={1000} rows={2}
                        className="w-full min-h-20 p-2 border border-[#cbd5e1] rounded-lg leading-relaxed text-[#004776]" placeholder="Ghi căn cứ chọn phiếu đã duyệt làm nguồn chuẩn…" />
                    </div>
                  ) : <p>Dữ liệu đã khớp; không cần ghi thêm phiên bản.</p>}
                </>
              )}
            </div>
            <footer className="flex flex-wrap justify-end gap-2 p-4 border-t border-[#e2e8f0]">
              <button type="button" onClick={close} disabled={busy} className="min-h-10 px-3 border border-[#cbd5e1] rounded-lg cursor-pointer">Hủy</button>
              {!summary && !busy && <button type="button" onClick={() => void request('preview')} className="min-h-10 px-3 border border-[#cbd5e1] rounded-lg cursor-pointer">Xem trước lại</button>}
              <button type="button" disabled={busy || !summary || !summary.changedTickets || summary.blockers.length > 0 || reason.trim().length < 5}
                onClick={() => void request('apply')} className="min-h-10 px-3 bg-[#006cee] text-white rounded-lg font-semibold disabled:opacity-50 cursor-pointer">
                {busy && summary ? 'Đang đồng bộ…' : 'Xác nhận đồng bộ từ phiếu đã duyệt'}
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
