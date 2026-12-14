'use client';

import React, { useState } from 'react';
import { X, SlidersHorizontal, RotateCcw, Save, Undo2, ArrowRight } from 'lucide-react';
import { StaffWorkTicket } from '@/types/staff-ticket';
import { hasLeaderAdjustments, LeaderAdjustmentFields } from '@/services/tickets/leader-adjustment-helpers';

interface LeaderAdjustTicketModalProps {
  ticket: StaffWorkTicket | null;
  authHeaders: Record<string, string>;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

const sameStr = (a: string, b: string) => a.trim() === b.trim();
const sameCode = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();
const sameNum = (a: string | number, b: number) => Math.round((Number(a) || 0) * 100) === Math.round((Number(b) || 0) * 100);

export function LeaderAdjustTicketModal({ ticket, authHeaders, onClose, onSaved }: LeaderAdjustTicketModalProps) {
  const existing = ticket?.leaderAdjustments;
  const f = existing?.fields || {};

  const [tenCongViec, setTenCongViec] = useState(f.tenCongViec ?? ticket?.tenCongViec ?? '');
  const [maNhiemVu, setMaNhiemVu] = useState(f.maNhiemVu ?? ticket?.maNhiemVu ?? '');
  const [maVtvl, setMaVtvl] = useState(f.maVtvl ?? ticket?.maVtvl ?? '');
  const [sanPham, setSanPham] = useState(f.sanPham ?? ticket?.sanPham ?? '');
  const [donViTinh, setDonViTinh] = useState(f.donViTinh ?? ticket?.donViTinh ?? '');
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

  const chCode = !sameCode(maNhiemVu, ticket.maNhiemVu) || !sameCode(maVtvl, ticket.maVtvl);
  const chTen = !sameStr(tenCongViec, ticket.tenCongViec);
  const chSp = !sameStr(sanPham, ticket.sanPham || '');
  const chDvt = !sameStr(donViTinh, ticket.donViTinh || '');
  const chCl = !sameStr(chatLuong, ticket.chatLuong || '');
  const chCc = !sameStr(canCu, ticket.canCu || '');
  const chNum = !sameNum(soSpNam, ticket.soSpNam) || !sameNum(phutThucTe, ticket.phutThucTe) || !sameNum(gioBoSung, ticket.gioBoSung);
  const chNguon = !sameStr(nguonSoLieu, ticket.nguonSoLieu || '');
  const changedCount = [chCode, chTen, chSp, chDvt, chCl, chCc, chNum, chNguon].filter(Boolean).length;

  const submit = async (clear = false) => {
    if (clear && !window.confirm('Xóa toàn bộ nội dung điều chỉnh Cột 3 và khôi phục về bản khai gốc của cán bộ?')) return;
    if (!clear && !reason.trim()) { setError('Vui lòng nhập ý kiến hoặc lý do điều chỉnh của Lãnh đạo.'); return; }
    setSaving(true);
    setError(null);
    try {
      const fields: LeaderAdjustmentFields = {
        tenCongViec, maNhiemVu, maVtvl, sanPham, donViTinh, chatLuong, canCu, nguonSoLieu,
        soSpNam: Number(soSpNam), phutThucTe: Number(phutThucTe), gioBoSung: Number(gioBoSung)
      };
      const res = await fetch('/api/tickets/leader-adjust', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketId: ticket.id, fields, reason: reason.trim(), clear })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setError(json.error || `Không lưu được điều chỉnh (HTTP ${res.status}).`); return; }
      await onSaved();
      onClose();
    } catch {
      setError('Lỗi kết nối máy chủ khi lưu điều chỉnh.');
    } finally {
      setSaving(false);
    }
  };

  const fieldCls = (changed: boolean) =>
    `w-full px-3 py-2 rounded-lg border text-xs text-[#004776] outline-none transition-colors leading-relaxed resize-none ${
      changed
        ? 'border-[#f59e0b] bg-[#fffbeb] font-medium focus:border-[#d97706]'
        : 'border-[#cbd5e1] bg-white focus:border-[#006cee]'
    }`;

  const renderLabelCell = (title: string, changed: boolean, onReset: () => void) => (
    <td className={`px-3.5 py-2.5 align-top border-l-[3px] ${changed ? 'border-l-[#f59e0b] bg-[#fffdf5]' : 'border-l-transparent'}`}>
      <div className="font-semibold text-[#004776] leading-snug">{title}</div>
      {changed && (
        <div className="flex items-center gap-1.5 mt-1.5">
          <span className="px-1.5 py-0.5 rounded bg-[#fef3c7] text-[#92400e] text-[10.5px] font-bold">Đã sửa</span>
          <button type="button" onClick={onReset} title="Trả riêng mục này về bản gốc Cột 2" className="inline-flex items-center gap-0.5 text-[10.5px] text-[#006cee] hover:underline font-medium cursor-pointer">
            <Undo2 className="w-3 h-3" /><span>Giữ gốc</span>
          </button>
        </div>
      )}
    </td>
  );

  return (
    <div className="fixed inset-0 z-50 bg-[#004776]/45 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[#cbd5e1] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden text-xs text-[#004776]">
        <div className="px-5 py-3.5 bg-[#f8fbff] border-b border-[#e2e8f0] flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#006cee] shrink-0" />
              <h3 className="text-sm sm:text-[15px] font-bold text-[#0072BC]">Lãnh đạo điều chỉnh / đề nghị (Cột 3)</h3>
              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#eef5ff] border border-[#cfe2fc] text-[#006cee]">{ticket.maCongViec}</span>
              {changedCount > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] tabular-nums">{changedCount} mục đã sửa</span>
              )}
            </div>
            <p className="text-[11.5px] text-[#20446c]">
              Bản kê khai gốc của <strong className="text-[#004776]">{ticket.ownerName}</strong> được giữ nguyên ở Cột 2 · các mục sửa sẽ hiện ở Cột 3 và tự đồng bộ sang Biểu A2 &amp; B1.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="p-1.5 rounded-lg text-[#476885] hover:bg-[#e2e8f0] cursor-pointer shrink-0">
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5">
          {error && <div role="alert" className="p-2.5 rounded-xl bg-[#fdeceb] border border-[#f5c2c7] text-[#b42318] font-semibold">{error}</div>}

          <div className="overflow-x-auto rounded-xl border border-[#e2e8f0]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#f1f6fc] text-[#004776] border-b border-[#e2e8f0]">
                <tr>
                  <th className="px-3.5 py-2.5 font-bold w-[22%]">Tiêu chí</th>
                  <th className="px-3.5 py-2.5 font-bold w-[34%]">Cột 2 · Cán bộ kê khai (gốc)</th>
                  <th className="px-3.5 py-2.5 font-bold w-[44%]">Cột 3 · Lãnh đạo điều chỉnh / đề nghị</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef3f8]">
                <tr>
                  {renderLabelCell('Mã nhiệm vụ · VTVL', chCode, () => { setMaNhiemVu(ticket.maNhiemVu); setMaVtvl(ticket.maVtvl); })}
                  <td className="px-3.5 py-2.5 align-top bg-[#f8fafc]/70">
                    <div className="flex flex-wrap gap-1.5 font-mono text-[11.5px]">
                      <span className="px-2 py-0.5 rounded bg-white border border-[#e2e8f0] font-semibold text-[#004776]">{ticket.maNhiemVu}</span>
                      <span className="px-2 py-0.5 rounded bg-white border border-[#e2e8f0] font-semibold text-[#004776]">{ticket.maVtvl}</span>
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 align-top grid grid-cols-2 gap-2">
                    <div>
                      <span className="block text-[10.5px] font-semibold text-[#476885] mb-1">Mã nhiệm vụ (A1)</span>
                      <input value={maNhiemVu} onChange={(e) => setMaNhiemVu(e.target.value)} className={fieldCls(!sameCode(maNhiemVu, ticket.maNhiemVu))} />
                    </div>
                    <div>
                      <span className="block text-[10.5px] font-semibold text-[#476885] mb-1">Mã VTVL (C1)</span>
                      <input value={maVtvl} onChange={(e) => setMaVtvl(e.target.value)} className={fieldCls(!sameCode(maVtvl, ticket.maVtvl))} />
                    </div>
                  </td>
                </tr>

                {[
                  { title: 'Tên công việc', orig: ticket.tenCongViec, val: tenCongViec, set: setTenCongViec, ch: chTen, rows: 2 },
                  { title: 'Sản phẩm đầu ra', orig: ticket.sanPham || '', val: sanPham, set: setSanPham, ch: chSp, rows: 2 }
                ].map((item) => (
                  <tr key={item.title}>
                    {renderLabelCell(item.title, item.ch, () => item.set(item.orig))}
                    <td className="px-3.5 py-2.5 align-top bg-[#f8fafc]/70 text-[#20446c] whitespace-pre-wrap leading-relaxed">{item.orig || '—'}</td>
                    <td className="px-3.5 py-2.5 align-top">
                      <textarea rows={item.rows} value={item.val} onChange={(e) => item.set(e.target.value)} className={fieldCls(item.ch)} />
                    </td>
                  </tr>
                ))}

                <tr>
                  {renderLabelCell('Đơn vị tính (cột F A2)', chDvt, () => setDonViTinh(ticket.donViTinh || ''))}
                  <td className="px-3.5 py-2.5 align-top bg-[#f8fafc]/70 text-[#20446c] leading-relaxed">
                    {ticket.donViTinh?.trim() || 'Sản phẩm / Hồ sơ (mặc định)'}
                  </td>
                  <td className="px-3.5 py-2.5 align-top">
                    <input
                      value={donViTinh}
                      onChange={(e) => setDonViTinh(e.target.value)}
                      placeholder="Nhập đơn vị tính cụ thể (vd: Hồ sơ, Văn bản, Báo cáo, Buổi...)"
                      className={fieldCls(chDvt)}
                    />
                  </td>
                </tr>

                {[
                  { title: 'Yêu cầu chất lượng', orig: ticket.chatLuong || '', val: chatLuong, set: setChatLuong, ch: chCl, rows: 2 },
                  { title: 'Căn cứ / Tài liệu', orig: ticket.canCu || '', val: canCu, set: setCanCu, ch: chCc, rows: 2 }
                ].map((item) => (
                  <tr key={item.title}>
                    {renderLabelCell(item.title, item.ch, () => item.set(item.orig))}
                    <td className="px-3.5 py-2.5 align-top bg-[#f8fafc]/70 text-[#20446c] whitespace-pre-wrap leading-relaxed">{item.orig || '—'}</td>
                    <td className="px-3.5 py-2.5 align-top">
                      <textarea rows={item.rows} value={item.val} onChange={(e) => item.set(e.target.value)} className={fieldCls(item.ch)} />
                    </td>
                  </tr>
                ))}

                <tr>
                  {renderLabelCell('Khối lượng & định mức', chNum, () => { setSoSpNam(String(ticket.soSpNam)); setPhutThucTe(String(ticket.phutThucTe)); setGioBoSung(String(ticket.gioBoSung)); })}
                  <td className="px-3.5 py-2.5 align-top bg-[#f8fafc]/70 tabular-nums space-y-1">
                    <div className="text-[#20446c]">{ticket.soSpNam} SP · {ticket.phutThucTe} phút/SP · +{ticket.gioBoSung}h BS</div>
                    <div className="inline-block px-2 py-0.5 rounded bg-white border border-[#e2e8f0] font-bold text-[#004776]">Tổng: {origHours} giờ/năm</div>
                  </td>
                  <td className="px-3.5 py-2.5 align-top space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <span className="block text-[10.5px] font-semibold text-[#476885] mb-1">Số SP/năm</span>
                        <input type="number" min={0} step="any" value={soSpNam} onChange={(e) => setSoSpNam(e.target.value)} className={fieldCls(!sameNum(soSpNam, ticket.soSpNam))} />
                      </div>
                      <div>
                        <span className="block text-[10.5px] font-semibold text-[#476885] mb-1">Phút/SP</span>
                        <input type="number" min={0} step="any" value={phutThucTe} onChange={(e) => setPhutThucTe(e.target.value)} className={fieldCls(!sameNum(phutThucTe, ticket.phutThucTe))} />
                      </div>
                      <div>
                        <span className="block text-[10.5px] font-semibold text-[#476885] mb-1">Giờ bổ sung</span>
                        <input type="number" min={0} step="any" value={gioBoSung} onChange={(e) => setGioBoSung(e.target.value)} className={fieldCls(!sameNum(gioBoSung, ticket.gioBoSung))} />
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1.5 text-[11.5px] tabular-nums px-2.5 py-1 rounded-lg bg-[#eef5ff] border border-[#cfe2fc]">
                      <span className="text-[#20446c]">Quy đổi:</span>
                      <span className="text-[#476885]">{origHours}h</span>
                      <ArrowRight className="w-3 h-3 text-[#006cee]" />
                      <strong className={nextHours !== origHours ? 'text-[#b45309]' : 'text-[#006cee]'}>{nextHours} giờ/năm</strong>
                    </div>
                  </td>
                </tr>

                <tr>
                  {renderLabelCell('Nguồn số liệu', chNguon, () => setNguonSoLieu(ticket.nguonSoLieu || ''))}
                  <td className="px-3.5 py-2.5 align-top bg-[#f8fafc]/70 text-[#20446c] leading-relaxed">{ticket.nguonSoLieu || '—'}</td>
                  <td className="px-3.5 py-2.5 align-top">
                    <input value={nguonSoLieu} onChange={(e) => setNguonSoLieu(e.target.value)} className={fieldCls(chNguon)} />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="rounded-xl bg-[#f8fbff] border border-[#dbe8f5] p-3.5 space-y-1.5">
            <label className="block font-bold text-[#004776]">
              Ý kiến / Lý do điều chỉnh của Lãnh đạo đơn vị <span className="text-[#ED1C24]">*</span>
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ví dụ: Điều chỉnh định mức theo chuẩn chung của Khoa và chuẩn hóa tên sản phẩm đầu ra..."
              className="w-full px-3 py-2 rounded-lg border border-[#cbd5e1] bg-white text-xs text-[#004776] outline-none focus:border-[#006cee] leading-relaxed resize-none"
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
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Đang lưu…' : changedCount > 0 ? `Lưu điều chỉnh (${changedCount} mục)` : 'Lưu điều chỉnh (Cột 3)'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
