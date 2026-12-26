'use client';

import React from 'react';
import Link from 'next/link';
import { formatNumber } from '@/components/analytics/charts/ChartCard';
import type { SchoolReviewProgressStats } from '@/components/workbooks/SchoolReviewProgressBar';
import { REVIEW_STATUS_ORDER, type AnalyticsUnitRow } from '@/types/bgh-analytics';

interface BghOverviewMobileCardsProps {
  filteredUnits: AnalyticsUnitRow[];
  totalLabel: string;
  reviewProgress: SchoolReviewProgressStats;
  totals: {
    missions: number;
    tasks: number;
    vtvls: number;
    converted: number;
    current: number;
    needed: number;
  };
  isAdminMode?: boolean;
}

export function BghOverviewMobileCards({
  filteredUnits,
  totalLabel,
  reviewProgress,
  totals,
  isAdminMode = false
}: BghOverviewMobileCardsProps) {
  return (
    <div className="md:hidden divide-y divide-[#e2e8f0]">
      <div className="p-3.5 bg-[#dfeeff] border-b border-[#9fc4ee] border-l-[3px] border-l-[#0072BC] space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-extrabold text-[#004776]">{totalLabel}</span>
          <span className="font-bold text-[#13653f] shrink-0">
            {reviewProgress.datVaKhoa}/{reviewProgress.totalUnits} đạt ({reviewProgress.approvedPercent}%)
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
          <div><span className="text-[#476885] block">Nhiệm vụ</span><strong className="text-xs text-[#004776]">{formatNumber(totals.missions)}</strong></div>
          <div><span className="text-[#476885] block">Công việc</span><strong className="text-xs text-[#004776]">{formatNumber(totals.tasks)}</strong></div>
          <div><span className="text-[#476885] block">VTVL áp dụng</span><strong className="text-xs text-[#004776]">{formatNumber(totals.vtvls)}</strong></div>
          <div><span className="text-[#476885] block">Người quy đổi</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.converted)}</strong></div>
          <div><span className="text-[#476885] block">Hiện có (D1)</span><strong className="text-xs text-[#004776]">{formatNumber(totals.current)}</strong></div>
          <div><span className="text-[#476885] block">Nhu cầu 2026</span><strong className="text-xs text-[#0060b6]">{formatNumber(totals.needed)}</strong></div>
        </div>
      </div>

      {filteredUnits.length === 0 ? (
        <div className="py-8 px-4 text-center text-xs text-[#476885]">Không có đơn vị nào khớp điều kiện lọc.</div>
      ) : (
        filteredUnits.map((u) => {
          const st = REVIEW_STATUS_ORDER.find((s) => s.key === u.reviewStatus);
          const uc = encodeURIComponent(u.unitCode);
          return (
            <div key={u.unitCode} className="p-3.5 space-y-2 hover:bg-[#f8fbff]">
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs leading-snug min-w-0">
                  <span className="font-bold text-[#0072BC]">[{u.unitCode}]</span>{' '}
                  <span className="font-semibold text-[#004776]">{u.unitNameVi}</span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#20446c] shrink-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: st?.color || '#cbd5e1' }} />
                  <span>{u.reviewStatusLabel}</span>
                </span>
              </div>
              <div className="grid grid-cols-3 gap-x-2 gap-y-1.5 pt-1 border-t border-[#f1f5f9] text-[11px] tabular-nums">
                <div><span className="text-[#476885] block">Nhiệm vụ</span><strong className="text-[#004776]">{formatNumber(u.missionCount)}</strong></div>
                <div><span className="text-[#476885] block">Công việc</span><strong className="text-[#004776]">{formatNumber(u.taskCount)}</strong></div>
                <div><span className="text-[#476885] block">VTVL</span><strong className="text-[#004776]">{formatNumber(u.vtvlCount)}</strong></div>
                <div><span className="text-[#476885] block">Quy đổi</span><strong className="text-[#20446c]">{formatNumber(u.staffConvertedPp2 || 0)}</strong></div>
                <div><span className="text-[#476885] block">Hiện có (D1)</span><strong className="text-[#004776]">{formatNumber(u.staffCurrent)}</strong></div>
                <div><span className="text-[#476885] block">Nhu cầu 2026</span><strong className="text-[#0072BC]">{formatNumber(u.staffNeeded)}</strong></div>
              </div>
              {isAdminMode && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#f1f5f9]">
                  <Link href={`/admin/tham-dinh?unitCode=${uc}`} className="inline-flex items-center h-7 px-2.5 rounded-[8px] bg-[#eef5ff] hover:bg-[#006cee] text-[#006cee] hover:text-white text-[11px] font-semibold transition-colors">
                    Thẩm định
                  </Link>
                  <Link href={`/bang-tinh?unit=${uc}`} className="inline-flex items-center h-7 px-2.5 rounded-[8px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-[#004776] text-[11px] font-semibold transition-colors">
                    10 biểu
                  </Link>
                  <Link href={`/phieu-don-vi?unitCode=${uc}`} className="inline-flex items-center h-7 px-2.5 rounded-[8px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-[#004776] text-[11px] font-semibold transition-colors">
                    Phiếu
                  </Link>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
