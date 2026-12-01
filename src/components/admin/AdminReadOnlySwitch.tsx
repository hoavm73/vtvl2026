'use client';

import React, { useState } from 'react';
import { Lock, Unlock, Loader2 } from 'lucide-react';
import { useSystemReadOnly } from '@/services/context/use-system-readonly';

/**
 * Công tắc bật/tắt chế độ Chỉ đọc (Read-only) toàn hệ thống dành riêng cho Quản trị viên.
 * Khi bật: toàn bộ người dùng không phải Admin chỉ được xem và xuất dữ liệu.
 */
export function AdminReadOnlySwitch() {
  const { readOnly, loading, toggling, toggleReadOnly } = useSystemReadOnly();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleToggle = async () => {
    setErrorMsg(null);
    const res = await toggleReadOnly(!readOnly);
    if (!res.ok && res.error) setErrorMsg(res.error);
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        role="switch"
        aria-checked={readOnly}
        disabled={loading || toggling}
        onClick={handleToggle}
        title={
          readOnly
            ? 'Hệ thống đang khóa ở chế độ chỉ đọc (chỉ Admin được ghi). Bấm để mở lại quyền ghi cho các đơn vị.'
            : 'Các đơn vị đang được phép chỉnh sửa. Bấm để chuyển toàn hệ thống sang chế độ chỉ đọc.'
        }
        className={`h-9 inline-flex items-center gap-2 px-3 rounded-[9px] text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
          readOnly
            ? 'bg-[#fdeceb] hover:bg-[#fbd5d3] border-[#f8b4af] text-[#b42318]'
            : 'bg-[#e3f5ec] hover:bg-[#ccecd9] border-[#a3e2c3] text-[#13653f]'
        }`}
      >
        {toggling ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : readOnly ? (
          <Lock className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Unlock className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{readOnly ? 'Chỉ đọc: BẬT' : 'Quyền ghi: MỞ'}</span>
        <span
          className={`w-7 h-4 rounded-full relative transition-colors shrink-0 ${
            readOnly ? 'bg-[#ED1C24]' : 'bg-[#008f5d]'
          }`}
        >
          <span
            className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow-xs transition-transform ${
              readOnly ? 'left-3.5' : 'left-0.5'
            }`}
          />
        </span>
      </button>
      {errorMsg && <span className="text-[11px] font-semibold text-[#b42318]">{errorMsg}</span>}
    </div>
  );
}
