'use client';

import React, { useState } from 'react';
import { X, SlidersHorizontal, RotateCcw, Save } from 'lucide-react';
import { StaffWorkTicket } from '@/types/staff-ticket';
import { hasLeaderAdjustments, LeaderAdjustmentFields } from '@/services/tickets/leader-adjustment-helpers';

interface LeaderAdjustTicketModalProps {
  ticket: StaffWorkTicket | null;
  authHeaders: Record<string, string>;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function LeaderAdjustTicketModal({ ticket, authHeaders, onClose, onSaved }: LeaderAdjustTicketModalProps) {
  const existing = ticket?.leaderAdjustments;
  const f = existing?.fields || {};

  const [tenCongViec, setTenCongViec] = useState(f.tenCongViec ?? ticket?.tenCongViec ?? '');
  const [maNhiemVu, setMaNhiemVu] = useState(f.maNhiemVu ?? ticket?.maNhiemVu ?? '');
  const [maVtvl, setMaVtvl] = useState(f.maVtvl ?? ticket?.maVtvl ?? '');
  const [sanPham, setSanPham] = useState(f.sanPham ?? ticket?.sanPham ?? '');
  const [chatLuong, setChatLuong] = useState(f.chatLuong ?? ticket?.chatLuong ?? '');
  const [canCu, setCanCu] = useState(f.canCu ?? ticket?.canCu ?? '');
  const [soSpNam, setSoSpNam] = useState(String(f.soSpNam ?? ticket?.soSpNam ?? 0));
  const [phutThucTe, setPhutThucTe] = useState(String(f.phutThucTe ?? ticket?.phutThucTe ?? 0));
  const [gioBoSung, setGioBoSung] = useState(String(f.gioBoSung ?? ticket?.gioBoSung ?? 0));
  const [nguonSoLieu, setNguonSoLieu] = useState(f.nguonSoLieu ?? ticket?.nguonSoLieu ?? '');
  const [reason, setReason] = useState(existing?.reason || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!ticket) return null;

  const origHours = Math.round((((Number(ticket.soSpNam) || 0) * (Number(ticket.phutThucTe) || 0)) / 60 + (Number(ticket.gioBoSung) || 0)) * 10) / 10;
  const nextHours = Math.round((((Number(soSpNam) || 0) * (Number(phutThucTe) || 0)) / 60 + (Number(gioBoSung) || 0)) * 10) / 10;

  const submit = async (clear = false) => {
    if (clear && !window.confirm('Xóa toàn bộ nội dung điều chỉnh Cột 3 và khôi phục về bản khai gốc của cán bộ?')) return;
    if (!clear && !reason.trim()) {
      setError('Vui lòng nhập lý do hoặc đề nghị điều chỉnh của Lãnh đạo.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const fields: LeaderAdjustmentFields = {
        tenCongViec, maNhiemVu, maVtvl, sanPham, chatLuong, canCu, nguonSoLieu,
        soSpNam: Number(soSpNam), phutThucTe: Number(phutThucTe), gioBoSung: Number(gioBoSung)
      };
      const res = await fetch('/api/tickets/leader-adjust', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketId: ticket.id, fields, reason: reason.trim(), clear })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || `Không lưu được điều chỉnh (HTTP ${res.status}).`);
        return;
      }
      await onSaved();
      onClose();
    } catch {
      setError('Lỗi kết nối máy chủ khi lưu điều chỉnh.');
    } finally {
      setSaving(false);
    }
  };

  const inp = 'w-full px-2.5 py-1.5 rounded-lg border border-[#cbd5e1] bg-white text-xs text-[#004776] outline-none focus:border-[#006cee] leading-relaxed';

  return (
    <div className="fixed inset-0 z-50 bg-[#004776]/50 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[#cbd5e1] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-[#f8fbff] border-b border-[#e2e8f0] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-[#0072BC] flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#006cee] shrink-0" />
              <span>Lãnh đạo điều chỉnh / đề nghị (Cột 3) — [{ticket.maCongViec}]</span>
            </h3>
            <p className="text-xs text-[#20446c] mt-0.5">
              Giữ nguyên 100% lời khai gốc của <strong>{ticket.ownerName}</strong> ở Cột 2. Các mục chỉnh sẽ hiển thị ở Cột 3 và tự đồng bộ sang Biểu A2 &amp; B1 nếu phiếu đã duyệt.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="p-1.5 rounded-lg text-[#476885] hover:bg-[#e2e8f0] cursor-pointer shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs">
          {error && <div role="alert" className="p-2.5 rounded-lg bg-[#fdeceb] border border-[#f5c2c7] text-[#b42318] font-semibold">{error}</div>}

          <div className="overflow-x-auto rounded-xl border border-[#e2e8f0]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#f1f6fc] text-[#004776]">
                <tr>
                  <th className="px-3 py-2 font-bold w-[22%]">Tiêu chí</th>
                  <th className="px-3 py-2 font-bold w-[36%]">Cột 2: Cán bộ kê khai (gốc)</th>
                  <th className="px-3 py-2 font-bold w-[42%]">Cột 3: Lãnh đạo điều chỉnh / đề nghị</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef3f8] align-top">
                <tr>
                  <td className="px-3 py-2 font-semibold text-[#004776]">Mã nhiệm vụ · Mã VTVL</td>
                  <td className="px-3 py-2 text-[#476885] font-mono">{ticket.maNhiemVu} · {ticket.maVtvl}</td>
                  <td className="px-3 py-2 grid grid-cols-2 gap-2">
                    <input value={maNhiemVu} onChange={(e) => setMaNhiemVu(e.target.value)} aria-label="Mã nhiệm vụ" className={inp} />
                    <input value={maVtvl} onChange={(e) => setMaVtvl(e.target.value)} aria-label="Mã VTVL" className={inp} />
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-semibold text-[#004776]">Tên công việc</td>
                  <td className="px-3 py-2 text-[#476885]">{ticket.tenCongViec}</td>
                  <td className="px-3 py-2"><textarea rows={2} value={tenCongViec} onChange={(e) => setTenCongViec(e.target.value)} className={inp} /></td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-semibold text-[#004776]">Sản phẩm đầu ra</td>
                  <td className="px-3 py-2 text-[#476885]">{ticket.sanPham || '—'}</td>
                  <td className="px-3 py-2"><textarea rows={2} value={sanPham} onChange={(e) => setSanPham(e.target.value)} className={inp} /></td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-semibold text-[#004776]">Yêu cầu chất lượng</td>
                  <td className="px-3 py-2 text-[#476885]">{ticket.chatLuong || '—'}</td>
                  <td className="px-3 py-2"><textarea rows={2} value={chatLuong} onChange={(e) => setChatLuong(e.target.value)} className={inp} /></td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-semibold text-[#004776]">Căn cứ / Tài liệu</td>
                  <td className="px-3 py-2 text-[#476885]">{ticket.canCu || '—'}</td>
                  <td className="px-3 py-2"><textarea rows={2} value={canCu} onChange={(e) => setCanCu(e.target.value)} className={inp} /></td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-semibold text-[#004776]">Số SP · Phút/SP · Giờ BS</td>
                  <td className="px-3 py-2 text-[#476885] tabular-nums">
                    {ticket.soSpNam} SP · {ticket.phutThucTe} phút · +{ticket.gioBoSung}h → <strong>{origHours}h/năm</strong>
                  </td>
                  <td className="px-3 py-2 space-y-1.5">
                    <div className="grid grid-cols-3 gap-2">
                      <input type="number" min={0} step="any" value={soSpNam} onChange={(e) => setSoSpNam(e.target.value)} aria-label="Số SP/năm" className={inp} />
                      <input type="number" min={0} step="any" value={phutThucTe} onChange={(e) => setPhutThucTe(e.target.value)} aria-label="Phút/SP" className={inp} />
                      <input type="number" min={0} step="any" value={gioBoSung} onChange={(e) => setGioBoSung(e.target.value)} aria-label="Giờ bổ sung" className={inp} />
                    </div>
                    <div className="text-[11px] tabular-nums text-[#004776]">
                      Tổng giờ sau điều chỉnh: <strong className={nextHours !== origHours ? 'text-[#b45309]' : 'text-[#006cee]'}>{nextHours} giờ/năm</strong>
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-semibold text-[#004776]">Nguồn số liệu</td>
                  <td className="px-3 py-2 text-[#476885]">{ticket.nguonSoLieu || '—'}</td>
                  <td className="px-3 py-2"><input value={nguonSoLieu} onChange={(e) => setNguonSoLieu(e.target.value)} className={inp} /></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="space-y-1">
            <label className="block font-bold text-[#004776]">
              Ý kiến / Lý do điều chỉnh của Lãnh đạo đơn vị <span className="text-[#ED1C24]">*</span>
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ví dụ: Điều chỉnh định mức theo chuẩn chung của Khoa và chuẩn hóa tên sản phẩm đầu ra..."
              className={inp}
            />
          </div>
        </div>

        <div className="px-5 py-3 bg-[#f8fafc] border-t border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2">
          <div>
            {hasLeaderAdjustments(existing) && (
              <button type="button" disabled={saving} onClick={() => void submit(true)} className="h-9 px-3 rounded-lg border border-[#fcd34d] bg-white hover:bg-[#fff8eb] text-[#b45309] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                <RotateCcw className="w-3.5 h-3.5" /><span>Xóa điều chỉnh (về bản gốc)</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="h-9 px-3.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#f1f5f9] text-xs font-semibold text-[#004776] cursor-pointer">
              Hủy
            </button>
            <button type="button" disabled={saving} onClick={() => void submit(false)} className="h-9 px-4 rounded-lg bg-[#006cee] hover:bg-[#005ecc] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
              <Save className="w-3.5 h-3.5" /><span>{saving ? 'Đang lưu…' : 'Lưu điều chỉnh (Cột 3)'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
