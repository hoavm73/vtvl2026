'use client';

import React, { useEffect, useState } from 'react';
import { X, Upload, Save, Send } from 'lucide-react';
import type { WorkbookRowPrefill } from '@/services/tickets/workbook-ticket-drift';

interface UnitAccountOption {
  email: string;
  displayName: string;
  role: string;
}

interface ImportWorkbookRowModalProps {
  row: WorkbookRowPrefill | null;
  authHeaders: Record<string, string>;
  onClose: () => void;
  onImported: (unitCode: string, message: string) => Promise<void> | void;
}

export function ImportWorkbookRowModal({ row, authHeaders, onClose, onImported }: ImportWorkbookRowModalProps) {
  const [accounts, setAccounts] = useState<UnitAccountOption[]>([]);
  const [ownerEmail, setOwnerEmail] = useState('');
  const [maNhiemVu, setMaNhiemVu] = useState(row?.maNhiemVu || '');
  const [maVtvl, setMaVtvl] = useState(row?.maVtvl || '');
  const [maVtvlPhoiHop, setMaVtvlPhoiHop] = useState(row?.maVtvlPhoiHop || '');
  const [tenCongViec, setTenCongViec] = useState(row?.tenCongViec || '');
  const [sanPham, setSanPham] = useState(row?.sanPham || '');
  const [chatLuong, setChatLuong] = useState(row?.chatLuong || '');
  const [canCu, setCanCu] = useState(row?.canCu || '');
  const [soSpNam, setSoSpNam] = useState(String(row?.soSpNam ?? ''));
  const [phutThucTe, setPhutThucTe] = useState(String(row?.phutThucTe ?? ''));
  const [gioBoSung, setGioBoSung] = useState(String(row?.gioBoSung ?? 0));
  const [nguonSoLieu, setNguonSoLieu] = useState(row?.nguonSoLieu || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!row) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/accounts', { headers: authHeaders, cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        const all = Array.isArray(json.accounts) ? json.accounts : [];
        const uc = row.unitCode.toUpperCase();
        const filtered: UnitAccountOption[] = all
          .filter((a: { unitCode?: string; status?: string }) => String(a.unitCode || '').toUpperCase() === uc && a.status !== 'suspended')
          .map((a: { email: string; displayName?: string; role?: string }) => ({
            email: a.email,
            displayName: a.displayName || a.email,
            role: a.role || 'staff'
          }))
          .sort((a: UnitAccountOption, b: UnitAccountOption) => (a.role === 'unit_leader' ? -1 : b.role === 'unit_leader' ? 1 : a.displayName.localeCompare(b.displayName, 'vi')));
        if (!cancelled) {
          setAccounts(filtered);
          if (filtered.length > 0) setOwnerEmail(filtered[0].email);
        }
      } catch { /* bỏ qua */ }
    })();
    return () => { cancelled = true; };
  }, [row, authHeaders]);

  if (!row) return null;

  const hours = Math.round((((Number(soSpNam) || 0) * (Number(phutThucTe) || 0)) / 60 + (Number(gioBoSung) || 0)) * 10) / 10;

  const handleSubmit = async (targetStatus: 'draft' | 'submitted') => {
    if (!ownerEmail.trim()) { setError('Vui lòng chọn tài khoản cán bộ / đơn vị kê khai.'); return; }
    if (!maNhiemVu.trim() || !maVtvl.trim() || !tenCongViec.trim()) {
      setError('Vui lòng điền đủ Mã nhiệm vụ (A1), Mã VTVL (C1) và Tên công việc.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/tickets/bulk-import', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          unitCode: row.unitCode,
          targetStatus,
          rows: [{
            ownerEmail: ownerEmail.trim(),
            maNhiemVu: maNhiemVu.trim().toUpperCase(),
            maCongViec: row.maCongViec,
            maVtvl: maVtvl.trim().toUpperCase(),
            maVtvlPhoiHop: maVtvlPhoiHop.trim().toUpperCase(),
            tenCongViec: tenCongViec.trim(),
            sanPham: sanPham.trim(),
            donViTinh: (row.donViTinh || '').trim(),
            chatLuong: chatLuong.trim(),
            canCu: canCu.trim(),
            soSpNam: Number(soSpNam) || 0,
            phutThucTe: Number(phutThucTe) || 0,
            gioBoSung: Number(gioBoSung) || 0,
            nguonSoLieu: nguonSoLieu.trim()
          }]
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || `Không thể nhập phiếu (HTTP ${res.status}).`);
        return;
      }
      const statusLabel = json.autoDraftedCount > 0 ? 'Lưu Nháp (do thiếu trường bắt buộc)' : targetStatus === 'submitted' ? 'Đã nộp (Chờ duyệt)' : 'Lưu Nháp';
      await onImported(row.unitCode, `Đã nhập công việc [${row.maCongViec}] lên hệ thống phiếu (${statusLabel}).`);
      onClose();
    } catch {
      setError('Lỗi kết nối máy chủ khi nhập phiếu.');
    } finally {
      setSaving(false);
    }
  };

  const inp = (missing = false) =>
    `w-full px-2.5 py-1.5 rounded-lg border text-xs text-[#004776] outline-none focus:border-[#006cee] leading-relaxed ${
      missing ? 'border-[#fcd34d] bg-[#fffbeb]' : 'border-[#cbd5e1] bg-white'
    }`;

  return (
    <div className="fixed inset-0 z-50 bg-[#004776]/50 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[#cbd5e1] shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden text-xs text-[#004776]">
        <div className="px-5 py-3.5 bg-[#f8fbff] border-b border-[#e2e8f0] flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#0072BC] flex items-center gap-2">
              <Upload className="w-4 h-4 text-[#006cee]" />
              <span>Nhập công việc từ Bảng tính lên hệ thống phiếu — [{row.maCongViec}]</span>
            </h3>
            <p className="text-xs text-[#20446c] mt-0.5">
              Đã tự điền dữ liệu từ Biểu A2 &amp; B1 của <strong>{row.unitCode}</strong>. Ô tô vàng nhạt là thông tin còn thiếu — bổ sung rồi bấm <strong>Gửi nộp</strong>.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="p-1.5 rounded-lg text-[#476885] hover:bg-[#e2e8f0] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3">
          {error && <div role="alert" className="p-2.5 rounded-lg bg-[#fdeceb] border border-[#f5c2c7] text-[#b42318] font-semibold">{error}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3">
              <label className="block font-bold mb-1">Người kê khai (@hcmute.edu.vn) <span className="text-[#ED1C24]">*</span></label>
              {accounts.length > 0 ? (
                <select value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} className={inp(!ownerEmail)}>
                  {accounts.map((a) => (
                    <option key={a.email} value={a.email}>
                      {a.displayName} ({a.email}){a.role === 'unit_leader' ? ' — Lãnh đạo ĐV' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <input value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder="email@hcmute.edu.vn" className={inp(!ownerEmail)} />
              )}
            </div>
            <div>
              <label className="block font-bold mb-1">Mã nhiệm vụ (A1) <span className="text-[#ED1C24]">*</span></label>
              <input value={maNhiemVu} onChange={(e) => setMaNhiemVu(e.target.value)} className={inp(!maNhiemVu.trim())} />
            </div>
            <div>
              <label className="block font-bold mb-1">Mã VTVL (C1) <span className="text-[#ED1C24]">*</span></label>
              <input value={maVtvl} onChange={(e) => setMaVtvl(e.target.value)} className={inp(!maVtvl.trim())} />
            </div>
            <div>
              <label className="block font-bold mb-1">Mã VTVL phối hợp</label>
              <input value={maVtvlPhoiHop} onChange={(e) => setMaVtvlPhoiHop(e.target.value)} placeholder="Nếu có" className={inp(false)} />
            </div>
          </div>

          <div>
            <label className="block font-bold mb-1">Tên công việc cụ thể <span className="text-[#ED1C24]">*</span></label>
            <textarea rows={2} value={tenCongViec} onChange={(e) => setTenCongViec(e.target.value)} className={inp(!tenCongViec.trim())} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold mb-1">Sản phẩm đầu ra <span className="text-[#ED1C24]">*</span></label>
              <textarea rows={2} value={sanPham} onChange={(e) => setSanPham(e.target.value)} className={inp(!sanPham.trim())} />
            </div>
            <div>
              <label className="block font-bold mb-1">Yêu cầu chất lượng <span className="text-[#ED1C24]">*</span></label>
              <textarea rows={2} value={chatLuong} onChange={(e) => setChatLuong(e.target.value)} className={inp(!chatLuong.trim())} />
            </div>
            <div>
              <label className="block font-bold mb-1">Căn cứ / Tài liệu <span className="text-[#ED1C24]">*</span></label>
              <textarea rows={2} value={canCu} onChange={(e) => setCanCu(e.target.value)} className={inp(!canCu.trim())} />
            </div>
            <div>
              <label className="block font-bold mb-1">Nguồn số liệu <span className="text-[#ED1C24]">*</span></label>
              <textarea rows={2} value={nguonSoLieu} onChange={(e) => setNguonSoLieu(e.target.value)} className={inp(!nguonSoLieu.trim())} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-bold mb-1">Số SP/năm <span className="text-[#ED1C24]">*</span></label>
              <input type="number" min={0} step="any" value={soSpNam} onChange={(e) => setSoSpNam(e.target.value)} className={inp(!(Number(soSpNam) > 0))} />
            </div>
            <div>
              <label className="block font-bold mb-1">Phút/SP <span className="text-[#ED1C24]">*</span></label>
              <input type="number" min={0} step="any" value={phutThucTe} onChange={(e) => setPhutThucTe(e.target.value)} className={inp(!(Number(phutThucTe) > 0))} />
            </div>
            <div>
              <label className="block font-bold mb-1">Giờ bổ sung</label>
              <input type="number" min={0} step="any" value={gioBoSung} onChange={(e) => setGioBoSung(e.target.value)} className={inp(false)} />
            </div>
          </div>
          <div className="text-xs text-[#20446c] tabular-nums">
            Tổng thời gian quy đổi: <strong className="text-[#006cee]">{hours} giờ/năm</strong>
          </div>
        </div>

        <div className="px-5 py-3 bg-[#f8fafc] border-t border-[#e2e8f0] flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="h-9 px-3.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#f1f5f9] font-semibold cursor-pointer">Hủy</button>
          <button type="button" disabled={saving} onClick={() => void handleSubmit('draft')} className="h-9 px-3.5 rounded-lg border border-[#0072BC]/40 bg-[#eef6ff] hover:bg-[#dbeeff] text-[#0072BC] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <Save className="w-3.5 h-3.5" /><span>Lưu Nháp</span>
          </button>
          <button type="button" disabled={saving} onClick={() => void handleSubmit('submitted')} className="h-9 px-4 rounded-lg bg-[#006cee] hover:bg-[#005ecc] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <Send className="w-3.5 h-3.5" /><span>{saving ? 'Đang gửi…' : 'Gửi nộp phiếu'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
