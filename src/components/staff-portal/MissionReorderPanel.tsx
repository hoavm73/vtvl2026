'use client';

import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Save, X } from 'lucide-react';
import { StaffWorkTicket } from '@/types/staff-ticket';

interface MissionReorderPanelProps {
  missionCode: string;
  tickets: StaffWorkTicket[];
  onSave: (orderedIds: string[]) => Promise<boolean>;
  onCancel: () => void;
}

/** Sắp xếp thứ tự công việc trong một nhiệm vụ theo tiến trình hoàn tất (không đổi mã công việc). */
export function MissionReorderPanel({ missionCode, tickets, onSave, onCancel }: MissionReorderPanelProps) {
  const [order, setOrder] = useState<StaffWorkTicket[]>(tickets);
  const [saving, setSaving] = useState(false);
  const dirty = order.some((t, i) => t.id !== tickets[i]?.id);

  const move = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= order.length) return;
    setOrder((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      const ok = await onSave(order.map((t) => t.id));
      if (ok) onCancel();
    } finally {
      setSaving(false);
    }
  };

  const iconBtn = 'w-7 h-7 inline-flex items-center justify-center rounded-md border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-[#004776] disabled:opacity-30 cursor-pointer';

  return (
    <div className="border-t border-[#eef3f8] bg-[#f8fbff] px-4 sm:px-6 py-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#20446c]">
        <span>Sắp xếp các công việc của <strong className="text-[#004776]">{missionCode}</strong> theo trình tự thực hiện. Mã công việc giữ nguyên; thứ tự dòng tại Biểu A2 &amp; B1 được đồng bộ theo.</span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onCancel} disabled={saving} className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#f1f5f9] font-semibold text-[#004776] cursor-pointer">
            <X className="w-3.5 h-3.5" /><span>Hủy</span>
          </button>
          <button type="button" onClick={() => void save()} disabled={saving || !dirty} className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#006cee] hover:bg-[#0055c4] disabled:opacity-50 text-white font-semibold cursor-pointer">
            <Save className="w-3.5 h-3.5" /><span>{saving ? 'Đang lưu…' : 'Lưu thứ tự'}</span>
          </button>
        </div>
      </div>
      <ol className="space-y-1.5">
        {order.map((t, idx) => (
          <li key={t.id} className="flex items-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-2.5 py-2">
            <span className="w-7 text-center text-xs font-bold text-[#006cee] tabular-nums">{idx + 1}</span>
            <div className="flex flex-col gap-1">
              <button type="button" aria-label={`Đưa ${t.maCongViec} lên trên`} disabled={idx === 0} onClick={() => move(idx, -1)} className={iconBtn}><ArrowUp className="w-3.5 h-3.5" /></button>
              <button type="button" aria-label={`Đưa ${t.maCongViec} xuống dưới`} disabled={idx === order.length - 1} onClick={() => move(idx, 1)} className={iconBtn}><ArrowDown className="w-3.5 h-3.5" /></button>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-mono font-bold text-[#006cee]">{t.maCongViec}</div>
              <div className="text-[13px] text-[#004776] leading-snug">{t.tenCongViec}</div>
              {t.sanPham && <div className="text-[11px] text-[#476885] truncate">Sản phẩm: {t.sanPham}</div>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
