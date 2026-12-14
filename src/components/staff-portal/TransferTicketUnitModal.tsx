'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRightLeft, ArrowRight, Save, X } from 'lucide-react';
import { getActiveHcmuteUnits, findHcmuteUnit } from '@/configs/hcmute-units';
import { StaffWorkTicket } from '@/types/staff-ticket';

interface TargetMeta {
  unitCode: string;
  unitNameVi: string;
  a1Missions: { code: string; name: string }[];
  c1Vtvls: { code: string; name: string }[];
  accounts: { email: string; displayName: string; role: string; title: string }[];
  nextWorkCode: string;
}

interface TransferTicketUnitModalProps {
  ticket: StaffWorkTicket | null;
  authHeaders: Record<string, string>;
  onClose: () => void;
  onTransferred: () => Promise<void> | void;
}

export function TransferTicketUnitModal({ ticket, authHeaders, onClose, onTransferred }: TransferTicketUnitModalProps) {
  const units = getActiveHcmuteUnits().filter((u) => u.code.toUpperCase() !== (ticket?.unitCode || '').toUpperCase());
  const [toUnitCode, setToUnitCode] = useState(units[0]?.code || '');
  const [meta, setMeta] = useState<TargetMeta | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [newMissionCode, setNewMissionCode] = useState('');
  const [newVtvlCode, setNewVtvlCode] = useState('');
  const [nextCodePreview, setNextCodePreview] = useState('');
  const [ownerMode, setOwnerMode] = useState<'reassign_in_target' | 'move_account'>('reassign_in_target');
  const [newOwnerEmail, setNewOwnerEmail] = useState('');
  const [targetStatus, setTargetStatus] = useState<'draft' | 'submitted' | 'approved'>('submitted');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ticket || !toUnitCode) return;
    let cancelled = false;
    setLoadingMeta(true);
    setError(null);
    (async () => {
      try {
        const res = await fetch(`/api/tickets/transfer?scope=target-meta&toUnitCode=${encodeURIComponent(toUnitCode)}`, {
          headers: authHeaders, cache: 'no-store'
        });
        const json = await res.json().catch(() => null);
        if (cancelled || !res.ok || !json) return;
        setMeta(json);
        const firstMission = json.a1Missions?.[0]?.code || '';
        const firstVtvl = json.c1Vtvls?.[0]?.code || '';
        setNewMissionCode(firstMission);
        setNewVtvlCode(firstVtvl);
        setNextCodePreview(json.nextWorkCode || '');
        const leaderAcc = (json.accounts || []).find((a: { role: string }) => a.role === 'unit_leader') || json.accounts?.[0];
        setNewOwnerEmail(leaderAcc?.email || '');
      } finally {
        if (!cancelled) setLoadingMeta(false);
      }
    })();
    return () => { cancelled = true; };
  }, [ticket, toUnitCode, authHeaders]);

  const handleMissionSelect = async (mCode: string) => {
    setNewMissionCode(mCode);
    if (!mCode || !toUnitCode) { setNextCodePreview(''); return; }
    try {
      const res = await fetch(`/api/tickets/transfer?scope=target-meta&toUnitCode=${encodeURIComponent(toUnitCode)}&missionCode=${encodeURIComponent(mCode)}`, {
        headers: authHeaders, cache: 'no-store'
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.nextWorkCode) setNextCodePreview(json.nextWorkCode);
    } catch { /* ignore */ }
  };

  if (!ticket || typeof document === 'undefined') return null;
  const fromUnit = findHcmuteUnit(ticket.unitCode);
  const isOwnerAdmin = ticket.ownerEmail.toLowerCase() === 'tcns@hcmute.edu.vn';
  const inpCls = 'w-full px-3 py-2 rounded-lg border border-[#cbd5e1] bg-white text-xs text-[#004776] outline-none focus:border-[#006cee] leading-relaxed';

  const handleSubmit = async () => {
    if (!toUnitCode) { setError('Vui lòng chọn đơn vị nhận.'); return; }
    if (!newMissionCode || !newVtvlCode) { setError('Đơn vị nhận chưa có Mã nhiệm vụ (A1) hoặc Mã VTVL (C1) để ánh xạ.'); return; }
    if (ownerMode === 'reassign_in_target' && !newOwnerEmail.trim()) { setError('Vui lòng chọn người tiếp nhận tại đơn vị mới.'); return; }
    if (!reason.trim()) { setError('Vui lòng nhập lý do điều chuyển công việc.'); return; }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/tickets/transfer', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketId: ticket.id, toUnitCode, newMissionCode, newVtvlCode,
          ownerMode, newOwnerEmail: ownerMode === 'reassign_in_target' ? newOwnerEmail : ticket.ownerEmail,
          targetStatus, reason: reason.trim()
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setError(json.error || `Điều chuyển không thành công (HTTP ${res.status}).`); return; }
      await onTransferred();
      onClose();
    } catch {
      setError('Không thể kết nối máy chủ khi điều chuyển công việc.');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-[#004776]/50 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[#cbd5e1] shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden text-xs text-[#004776]">
        <div className="px-5 py-3.5 bg-[#f8fbff] border-b border-[#e2e8f0] flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-[#006cee]" />
              <h3 className="text-sm sm:text-[15px] font-bold text-[#0072BC]">Điều chuyển công việc sang đơn vị khác</h3>
              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#eef5ff] border border-[#cfe2fc] text-[#006cee]">{ticket.maCongViec}</span>
            </div>
            <p className="text-[11.5px] text-[#20446c]">
              Đơn vị hiện tại: <strong>[{fromUnit.code}] {fromUnit.nameVi}</strong> · Người khai gốc: <strong>{ticket.ownerName}</strong> ({ticket.ownerEmail})
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="p-1.5 rounded-lg text-[#476885] hover:bg-[#e2e8f0] cursor-pointer">
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3.5">
          {error && <div role="alert" className="p-2.5 rounded-xl bg-[#fdeceb] border border-[#f5c2c7] text-[#b42318] font-semibold">{error}</div>}

          <div className="p-3 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] space-y-1">
            <div className="font-bold text-[#004776]">{ticket.tenCongViec}</div>
            <div className="text-[11px] text-[#476885]">
              Sản phẩm: {ticket.sanPham || '—'} · Khối lượng: {ticket.soSpNam} SP × {ticket.phutThucTe} phút (+{ticket.gioBoSung}h BS)
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-12 space-y-1">
              <label className="block font-bold">1. Đơn vị tiếp nhận công việc <span className="text-[#ED1C24]">*</span></label>
              <select value={toUnitCode} onChange={(e) => setToUnitCode(e.target.value)} className={inpCls}>
                {units.map((u) => <option key={u.code} value={u.code}>[{u.code}] {u.nameVi}</option>)}
              </select>
            </div>

            <div className="sm:col-span-8 space-y-1">
              <label className="block font-bold">2. Nhiệm vụ đích (Biểu A1 của {toUnitCode}) <span className="text-[#ED1C24]">*</span></label>
              {loadingMeta ? (
                <div className="px-3 py-2 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] text-[#476885]">Đang tải Biểu A1 &amp; C1 của {toUnitCode}...</div>
              ) : (meta?.a1Missions.length || 0) > 0 ? (
                <select value={newMissionCode} onChange={(e) => void handleMissionSelect(e.target.value)} className={inpCls}>
                  {meta!.a1Missions.map((m) => <option key={m.code} value={m.code}>{m.code} — {m.name}</option>)}
                </select>
              ) : (
                <input value={newMissionCode} onChange={(e) => setNewMissionCode(e.target.value.toUpperCase())} placeholder={`Ví dụ: ${toUnitCode}.NV01`} className={inpCls} />
              )}
            </div>

            <div className="sm:col-span-4 space-y-1">
              <label className="block font-bold">Mã CV mới dự kiến</label>
              <div className="h-[34px] px-2.5 rounded-lg border border-[#cfe2fc] bg-[#eef5ff] flex items-center gap-1 font-mono text-[11px] font-bold text-[#006cee]">
                <span className="text-[#476885] line-through">{ticket.maCongViec}</span>
                <ArrowRight className="w-3 h-3 shrink-0" />
                <span>{nextCodePreview || `${newMissionCode || toUnitCode}.CV...`}</span>
              </div>
            </div>

            <div className="sm:col-span-12 space-y-1">
              <label className="block font-bold">3. VTVL phụ trách chính (Biểu C1 của {toUnitCode}) <span className="text-[#ED1C24]">*</span></label>
              {(meta?.c1Vtvls.length || 0) > 0 ? (
                <select value={newVtvlCode} onChange={(e) => setNewVtvlCode(e.target.value)} className={inpCls}>
                  {meta!.c1Vtvls.map((v) => <option key={v.code} value={v.code}>{v.code} — {v.name}</option>)}
                </select>
              ) : (
                <input value={newVtvlCode} onChange={(e) => setNewVtvlCode(e.target.value.toUpperCase())} placeholder={`Ví dụ: ${toUnitCode}.CV01`} className={inpCls} />
              )}
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-[#dbe8f5] bg-[#f8fbff] p-3.5">
            <div className="font-bold text-[#004776]">4. Chế độ người làm công việc này ({ticket.ownerName})</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className={`p-2.5 rounded-lg border cursor-pointer flex items-start gap-2 ${ownerMode === 'reassign_in_target' ? 'border-[#006cee] bg-white shadow-2xs' : 'border-[#dbe8f5] bg-white/70'}`}>
                <input type="radio" name="ownerMode" checked={ownerMode === 'reassign_in_target'} onChange={() => setOwnerMode('reassign_in_target')} className="mt-0.5" />
                <div>
                  <div className="font-semibold text-[#004776]">Giữ người làm ở lại [{fromUnit.code}], giao cho nhân sự [{toUnitCode}]</div>
                  <div className="text-[11px] text-[#476885] mt-0.5">Người cũ giữ ở [{fromUnit.code}] (vẫn có thẻ lưu vết chỉ-đọc), đầu việc giao cho người tiếp nhận tại [{toUnitCode}].</div>
                </div>
              </label>

              <label className={`p-2.5 rounded-lg border cursor-pointer flex items-start gap-2 ${ownerMode === 'move_account' ? 'border-[#006cee] bg-white shadow-2xs' : 'border-[#dbe8f5] bg-white/70'}`}>
                <input type="radio" name="ownerMode" checked={ownerMode === 'move_account'} onChange={() => setOwnerMode('move_account')} className="mt-0.5" />
                <div>
                  <div className="font-semibold text-[#004776]">Chuyển kèm người làm ({ticket.ownerName}) sang [{toUnitCode}]</div>
                  <div className="text-[11px] text-[#476885] mt-0.5">
                    {isOwnerAdmin
                      ? `Giữ nguyên ${ticket.ownerName} đứng tên phiếu tại [${toUnitCode}] (tài khoản Quản trị viên vẫn giữ quyền toàn trường).`
                      : `Giữ nguyên ${ticket.ownerName} trên phiếu và chuyển đơn vị tài khoản ${ticket.ownerEmail} sang [${toUnitCode}].`}
                  </div>
                </div>
              </label>
            </div>

            {ownerMode === 'reassign_in_target' && (
              <div className="pt-1 space-y-1">
                <label className="block text-[11.5px] font-semibold text-[#004776]">Chọn người tiếp nhận tại [{toUnitCode}]:</label>
                {(meta?.accounts.length || 0) > 0 ? (
                  <select value={newOwnerEmail} onChange={(e) => setNewOwnerEmail(e.target.value)} className={inpCls}>
                    {meta!.accounts.map((a) => (
                      <option key={a.email} value={a.email}>
                        {a.displayName} ({a.email}){a.role === 'unit_leader' ? ' — Lãnh đạo đơn vị' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input value={newOwnerEmail} onChange={(e) => setNewOwnerEmail(e.target.value)} placeholder="Nhập email người tiếp nhận @hcmute.edu.vn" className={inpCls} />
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5 rounded-xl border border-[#e2e8f0] p-3.5">
            <div className="font-bold text-[#004776]">5. Chế độ chuyển phiếu sang [{toUnitCode}]</div>
            <p className="text-[11px] text-[#476885]">
              Phiếu được chuyển sang [{toUnitCode}] ở trạng thái đã chọn, sau đó tiếp tục đi theo đúng quy trình đồng bộ <strong>Phiếu → Biểu</strong> hiện có của hệ thống (đồng thời tự gỡ khỏi biểu của [{fromUnit.code}]).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <label className={`p-2.5 rounded-lg border cursor-pointer flex items-start gap-2 ${targetStatus === 'draft' ? 'border-[#006cee] bg-[#eef5ff]' : 'border-[#e2e8f0]'}`}>
                <input type="radio" name="targetStatus" checked={targetStatus === 'draft'} onChange={() => setTargetStatus('draft')} className="mt-0.5" />
                <div>
                  <div className="font-semibold">Phiếu lưu nháp</div>
                  <div className="text-[11px] text-[#476885]">Vào mục Nháp của [{toUnitCode}] để chỉnh sửa → nộp → duyệt → vào biểu.</div>
                </div>
              </label>
              <label className={`p-2.5 rounded-lg border cursor-pointer flex items-start gap-2 ${targetStatus === 'submitted' ? 'border-[#006cee] bg-[#eef5ff]' : 'border-[#e2e8f0]'}`}>
                <input type="radio" name="targetStatus" checked={targetStatus === 'submitted'} onChange={() => setTargetStatus('submitted')} className="mt-0.5" />
                <div>
                  <div className="font-semibold">Phiếu chờ duyệt</div>
                  <div className="text-[11px] text-[#476885]">Vào mục Chờ duyệt của [{toUnitCode}]; Lãnh đạo bấm Duyệt → tự vào biểu.</div>
                </div>
              </label>
              <label className={`p-2.5 rounded-lg border cursor-pointer flex items-start gap-2 ${targetStatus === 'approved' ? 'border-[#006cee] bg-[#eef5ff]' : 'border-[#e2e8f0]'}`}>
                <input type="radio" name="targetStatus" checked={targetStatus === 'approved'} onChange={() => setTargetStatus('approved')} className="mt-0.5" />
                <div>
                  <div className="font-semibold">Phiếu đã duyệt</div>
                  <div className="text-[11px] text-[#476885]">Vào mục Phiếu đã duyệt của [{toUnitCode}] và tự đồng bộ Phiếu → Biểu như chuẩn.</div>
                </div>
              </label>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block font-bold">6. Lý do điều chuyển công việc <span className="text-[#ED1C24]">*</span></label>
            <textarea
              rows={2} value={reason} onChange={(e) => setReason(e.target.value)}
              placeholder="Ví dụ: Điều chuyển mảng công tác từ Phòng Đào tạo sang Phòng Khảo thí và ĐBCL theo Quyết định phân công chức năng..."
              className={`${inpCls} resize-none`}
            />
          </div>
        </div>

        <div className="px-5 py-3 bg-[#f8fafc] border-b-0 border-t border-[#e2e8f0] flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="h-9 px-3.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#f1f5f9] font-semibold cursor-pointer">
            Hủy
          </button>
          <button type="button" disabled={saving || loadingMeta} onClick={() => void handleSubmit()} className="h-9 px-4 rounded-lg bg-[#006cee] hover:bg-[#005ecc] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Đang điều chuyển & đồng bộ biểu...' : `Xác nhận chuyển sang [${toUnitCode}]`}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
