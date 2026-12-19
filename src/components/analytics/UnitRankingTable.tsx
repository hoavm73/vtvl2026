'use client';

import React from 'react';
import type { AnalyticsUnitRow } from '@/types/bgh-analytics';
import { REVIEW_STATUS_ORDER } from '@/types/bgh-analytics';
import { formatNumber } from './charts/ChartCard';

/** Bảng tổng hợp gọn theo đơn vị — nhấp tên đơn vị để chuyển sang phân tích chi tiết. */
export function UnitRankingTable({ units, onSelect }: { units: AnalyticsUnitRow[]; onSelect: (code: string) => void }) {
  const rows = [...units].sort((a, b) => b.progressPercent - a.progressPercent);
  return (
    <div className="max-h-[360px] overflow-auto -mx-1">
      <table className="w-full text-[11.5px] border-collapse">
        <thead className="sticky top-0 bg-white z-[1]">
          <tr className="text-[#476885] border-b border-[#e2e8f0]">
            <th className="text-left font-semibold py-1.5 px-1.5">Đơn vị</th>
            <th className="text-left font-semibold py-1.5 px-1.5">Thẩm định</th>
            <th className="text-right font-semibold py-1.5 px-1.5">VTVL</th>
            <th className="text-right font-semibold py-1.5 px-1.5">Hiện có</th>
            <th className="text-right font-semibold py-1.5 px-1.5">Nhu cầu</th>
            <th className="text-right font-semibold py-1.5 px-1.5">Chênh</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#eef2f7]">
          {rows.map((u) => {
            const st = REVIEW_STATUS_ORDER.find((s) => s.key === u.reviewStatus);
            return (
              <tr key={u.unitCode} className="hover:bg-[#f5f9ff]">
                <td className="py-1.5 px-1.5">
                  <button type="button" onClick={() => onSelect(u.unitCode)} title={u.unitNameVi} className="font-bold text-[#006cee] hover:underline cursor-pointer">
                    {u.unitCode}
                  </button>
                </td>
                <td className="py-1.5 px-1.5 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 text-[#20446c]">
                    <span className="w-2 h-2 rounded-full" style={{ background: st?.color || '#cbd5e1' }} />
                    {u.reviewStatusLabel}
                  </span>
                </td>
                <td className="py-1.5 px-1.5 text-right tabular-nums text-[#004776]">{u.vtvlCount}</td>
                <td className="py-1.5 px-1.5 text-right tabular-nums text-[#004776]">{u.staffCurrent}</td>
                <td className="py-1.5 px-1.5 text-right tabular-nums text-[#004776]">{formatNumber(u.staffNeeded)}</td>
                <td className={`py-1.5 px-1.5 text-right tabular-nums font-bold ${u.gap < 0 ? 'text-[#b42318]' : u.gap > 0 ? 'text-[#13653f]' : 'text-[#476885]'}`}>
                  {u.gap > 0 ? '+' : ''}{formatNumber(u.gap)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
