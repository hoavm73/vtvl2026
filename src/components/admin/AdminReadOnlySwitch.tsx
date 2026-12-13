'use client';

import React, { useState } from 'react';
import { Lock, Unlock, ShieldAlert, Loader2 } from 'lucide-react';
import { useSystemReadOnly } from '@/services/context/use-system-readonly';
import { countActiveGranularLocks } from '@/types/system-locks';
import { AdminLocksModal } from './AdminLocksModal';

/**
 * Nút mở bảng Khóa quản trị chi tiết (Khóa toàn hệ thống, khóa nhập/duyệt phiếu, khóa từng biểu bảng tính).
 */
export function AdminReadOnlySwitch() {
  const { readOnly, locks, loading, toggling, updateGovernanceLocks } = useSystemReadOnly();
  const [openModal, setOpenModal] = useState(false);

  const activeLocks = countActiveGranularLocks(locks);
  const isPartial = !readOnly && activeLocks > 0;

  return (
    <>
      <button
        type="button"
        disabled={loading}
        onClick={() => setOpenModal(true)}
        title="Bấm để cấu hình khóa quản trị: khóa toàn hệ thống, khóa nhập/duyệt phiếu và khóa từng biểu bảng tính"
        className={`h-9 inline-flex items-center gap-2 px-3 rounded-[9px] text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
          readOnly
            ? 'bg-[#fdeceb] hover:bg-[#fbd5d3] border-[#f8b4af] text-[#b42318]'
            : isPartial
              ? 'bg-[#fff8eb] hover:bg-[#fef0d1] border-[#f5c26b] text-[#92400e]'
              : 'bg-[#e3f5ec] hover:bg-[#ccecd9] border-[#a3e2c3] text-[#13653f]'
        }`}
      >
        {toggling ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : readOnly ? (
          <Lock className="w-3.5 h-3.5 shrink-0" />
        ) : isPartial ? (
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Unlock className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>
          {readOnly
            ? 'Khóa toàn hệ thống'
            : isPartial
              ? `Khóa quản trị (${activeLocks})`
              : 'Quyền ghi: MỞ'}
        </span>
      </button>

      <AdminLocksModal
        isOpen={openModal}
        readOnly={readOnly}
        locks={locks}
        saving={toggling}
        onClose={() => setOpenModal(false)}
        onSave={updateGovernanceLocks}
      />
    </>
  );
}
