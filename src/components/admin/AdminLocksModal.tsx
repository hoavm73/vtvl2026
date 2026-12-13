'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Lock, Unlock, Shield, X, Loader2, CheckCircle2, FileText, Table2 } from 'lucide-react';
import {
  LOCKABLE_SHEET_ITEMS,
  LockableSheetKey,
  SystemLocksConfig,
  countActiveGranularLocks,
  createDefaultSystemLocks
} from '@/types/system-locks';

interface AdminLocksModalProps {
  isOpen: boolean;
  readOnly: boolean;
  locks: SystemLocksConfig;
  saving: boolean;
  onClose: () => void;
  onSave: (patch: { readOnly: boolean; locks: SystemLocksConfig }) => Promise<{ ok: boolean; error?: string }>;
}

export function AdminLocksModal({ isOpen, readOnly, locks, saving, onClose, onSave }: AdminLocksModalProps) {
  const [draftReadOnly, setDraftReadOnly] = useState(readOnly);
  const [draftLocks, setDraftLocks] = useState<SystemLocksConfig>(locks);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDraftReadOnly(readOnly);
    setDraftLocks({
      ticketInput: { ...locks.ticketInput },
      ticketReview: { ...locks.ticketReview },
      lockedSheets: { ...locks.lockedSheets }
    });
    setErrorMsg(null);
    setSavedNotice(false);
  }, [isOpen, readOnly, locks]);

  if (!isOpen || typeof document === 'undefined') return null;

  const toggleSheet = (key: LockableSheetKey) => {
    setDraftLocks((prev) => ({ ...prev, lockedSheets: { ...prev.lockedSheets, [key]: !prev.lockedSheets[key] } }));
  };

  const setAllSheets = (locked: boolean) => {
    const next = { ...draftLocks.lockedSheets };
    for (const item of LOCKABLE_SHEET_ITEMS) next[item.key] = locked;
    setDraftLocks((prev) => ({ ...prev, lockedSheets: next }));
  };

  const lockedSheetCount = LOCKABLE_SHEET_ITEMS.filter((i) => draftLocks.lockedSheets[i.key]).length;
  const activeCount = countActiveGranularLocks(draftLocks);

  const handleSave = async () => {
    setErrorMsg(null);
    setSavedNotice(false);
    const res = await onSave({ readOnly: draftReadOnly, locks: draftLocks });
    if (!res.ok) {
      setErrorMsg(res.error || 'Không thể lưu cấu hình khóa.');
      return;
    }
    setSavedNotice(true);
    setTimeout(() => onClose(), 500);
  };

  const handleUnlockAll = () => {
    setDraftReadOnly(false);
    setDraftLocks(createDefaultSystemLocks());
  };

  return createPortal(
    <div className="fixed inset-0 z-[200] bg-[#004776]/35 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white w-full max-w-2xl rounded-2xl border border-[#dbe7f4] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-[#e2ecf6] flex items-center justify-between gap-3 bg-[#f8fbff]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#eef5ff] border border-[#cfe2fc] flex items-center justify-center text-[#0072BC]">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#0072BC] leading-tight">Khóa quản trị hệ thống</h2>
              <p className="text-xs text-[#476885] mt-0.5">Tích chọn để khóa hoặc bỏ tích để mở quyền thao tác cho Lãnh đạo đơn vị và Cán bộ (Admin luôn được miễn trừ).</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="w-8 h-8 rounded-lg hover:bg-[#e8f0fa] text-[#476885] inline-flex items-center justify-center cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto text-[#004776]">
          {/* 1. Khóa tổng toàn hệ thống */}
          <label className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${draftReadOnly ? 'bg-[#fdeceb] border-[#f8b4af]' : 'bg-[#f8fbff] border-[#dbe7f4] hover:border-[#006cee]/40'}`}>
            <div className="flex items-start gap-2.5">
              {draftReadOnly ? <Lock className="w-4 h-4 text-[#b42318] mt-0.5 shrink-0" /> : <Unlock className="w-4 h-4 text-[#008f5d] mt-0.5 shrink-0" />}
              <div>
                <div className="text-sm font-bold text-[#004776]">Khóa toàn hệ thống (Chế độ chỉ đọc)</div>
                <div className="text-xs text-[#476885] mt-0.5">Khi bật: khóa toàn bộ nhập phiếu, duyệt phiếu và chỉnh sửa bảng tính của tất cả 51 đơn vị.</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={draftReadOnly}
              onChange={(e) => setDraftReadOnly(e.target.checked)}
              className="w-4 h-4 rounded border-[#cbd5e1] accent-[#ED1C24] cursor-pointer shrink-0"
            />
          </label>

          {/* 2. Khóa nhập & duyệt phiếu */}
          <div className={`space-y-2.5 ${draftReadOnly ? 'opacity-50 pointer-events-none' : ''}`}>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#0072BC]">
              <FileText className="w-3.5 h-3.5" />
              <span>1. Khóa nhập và duyệt phiếu công việc</span>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-[#e2e8f0] hover:bg-[#f8fbff] cursor-pointer">
                <div>
                  <div className="text-[13px] font-semibold text-[#004776]">Khóa Cán bộ – Giảng viên nhập / sửa / nộp phiếu</div>
                  <div className="text-[11.5px] text-[#476885]">Cán bộ chỉ xem và in phiếu, không thể tạo mới, sửa hoặc nộp phiếu.</div>
                </div>
                <input
                  type="checkbox"
                  checked={draftLocks.ticketInput.staff}
                  onChange={(e) => setDraftLocks((p) => ({ ...p, ticketInput: { ...p.ticketInput, staff: e.target.checked } }))}
                  className="w-4 h-4 rounded border-[#cbd5e1] accent-[#006cee] cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-[#e2e8f0] hover:bg-[#f8fbff] cursor-pointer">
                <div>
                  <div className="text-[13px] font-semibold text-[#004776]">Khóa Lãnh đạo đơn vị nhập / sửa / nộp phiếu cá nhân</div>
                  <div className="text-[11.5px] text-[#476885]">Lãnh đạo không tạo mới hoặc sửa phiếu cá nhân tại trang Phiếu công việc.</div>
                </div>
                <input
                  type="checkbox"
                  checked={draftLocks.ticketInput.unit_leader}
                  onChange={(e) => setDraftLocks((p) => ({ ...p, ticketInput: { ...p.ticketInput, unit_leader: e.target.checked } }))}
                  className="w-4 h-4 rounded border-[#cbd5e1] accent-[#006cee] cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-[#e2e8f0] hover:bg-[#f8fbff] cursor-pointer">
                <div>
                  <div className="text-[13px] font-semibold text-[#004776]">Khóa Lãnh đạo đơn vị duyệt / điều chỉnh / sắp xếp phiếu</div>
                  <div className="text-[11.5px] text-[#476885]">Chặn duyệt phiếu, yêu cầu bổ sung, điều chỉnh Cột 3, thu hồi duyệt và sắp xếp thứ tự.</div>
                </div>
                <input
                  type="checkbox"
                  checked={draftLocks.ticketReview.unit_leader}
                  onChange={(e) => setDraftLocks((p) => ({ ...p, ticketReview: { unit_leader: e.target.checked } }))}
                  className="w-4 h-4 rounded border-[#cbd5e1] accent-[#006cee] cursor-pointer shrink-0"
                />
              </label>
            </div>
          </div>

          {/* 3. Khóa từng thành phần của Bảng tính */}
          <div className={`space-y-2.5 ${draftReadOnly ? 'opacity-50 pointer-events-none' : ''}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#0072BC]">
                <Table2 className="w-3.5 h-3.5" />
                <span>2. Khóa từng biểu trên Bảng tính (Lãnh đạo đơn vị) · {lockedSheetCount}/{LOCKABLE_SHEET_ITEMS.length}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11.5px]">
                <button type="button" onClick={() => setAllSheets(true)} className="px-2.5 py-1 rounded-lg border border-[#cbd5e1] hover:bg-[#eef5ff] text-[#004776] font-semibold cursor-pointer">Khóa tất cả biểu</button>
                <button type="button" onClick={() => setAllSheets(false)} className="px-2.5 py-1 rounded-lg border border-[#cbd5e1] hover:bg-[#eef5ff] text-[#004776] font-semibold cursor-pointer">Mở tất cả biểu</button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {LOCKABLE_SHEET_ITEMS.map((item) => {
                const checked = draftLocks.lockedSheets[item.key];
                return (
                  <label
                    key={item.key}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      checked ? 'bg-[#fff8eb] border-[#f5c26b] text-[#92400e]' : 'bg-white border-[#e2e8f0] hover:bg-[#f8fbff] text-[#004776]'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSheet(item.key)}
                      className="w-4 h-4 rounded border-[#cbd5e1] accent-[#006cee] cursor-pointer shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {errorMsg && <div className="px-3.5 py-2 rounded-xl bg-[#fdeceb] border border-[#f8b4af] text-xs font-semibold text-[#b42318]">{errorMsg}</div>}
          {savedNotice && (
            <div className="px-3.5 py-2 rounded-xl bg-[#e3f5ec] border border-[#a3e2c3] text-xs font-semibold text-[#13653f] inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Đã lưu và áp dụng cấu hình khóa quản trị thành công.
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#e2ecf6] bg-[#f8fbff] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleUnlockAll}
            disabled={saving || (!draftReadOnly && activeCount === 0)}
            className="h-9 px-3 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] disabled:opacity-45 cursor-pointer"
          >
            Mở khóa tất cả
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} disabled={saving} className="h-9 px-3.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#f1f5f9] text-xs font-semibold text-[#004776] cursor-pointer">
              Đóng
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[#006cee] hover:bg-[#0058c4] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Lưu cấu hình khóa</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
