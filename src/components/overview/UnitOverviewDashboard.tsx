'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Briefcase, Building2, CalendarClock, ClipboardList, FileSpreadsheet, ListTree, Users
} from 'lucide-react';
import { findHcmuteUnit } from '@/configs/hcmute-units';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { InlineSkeleton } from '@/components/ui/Skeleton';
import { computeUnitDashboardMetrics, UnitDashboardMetrics } from '@/services/workbooks/unit-dashboard-metrics';
import { getSystemReadCache, setSystemReadCache } from '@/services/query/system-read-cache';
import type { GenericGridRow } from '@/components/excel-grid/excel-grid-types';

interface UnitDashboardResponse extends UnitDashboardMetrics {
  unitCode: string;
  unitNameVi: string;
  workbookRevision?: number;
  tickets?: { total: number; approved: number; pending: number; draft: number };
}

interface UnitOverviewDashboardProps {
  unitCode: string;
  role?: 'admin' | 'bgh' | 'unit_leader' | 'staff';
  /** Khi đã có sẵn dữ liệu workbook (tại /nghiep-vu-don-vi), truyền vào để hiển thị tức thì không cần gọi thêm API. */
  workbookData?: Record<string, GenericGridRow[]> | null;
  compact?: boolean;
}

export function UnitOverviewDashboard({ unitCode, role = 'staff', workbookData, compact = false }: UnitOverviewDashboardProps) {
  const unit = findHcmuteUnit(unitCode);
  const cacheKey = `unit-overview:${unit.code}`;
  const [stats, setStats] = useState<UnitDashboardResponse | null>(() => getSystemReadCache<UnitDashboardResponse>(cacheKey, 120_000));
  const [loading, setLoading] = useState(() => !workbookData && !getSystemReadCache<UnitDashboardResponse>(cacheKey, 120_000));

  const fetchUnitStats = useCallback(async () => {
    if (workbookData) return;
    const cur = getCurrentOperatorSession();
    if (!cur) return;
    const headers: Record<string, string> = { 'x-actor-email': cur.email };
    if (cur.accessToken) headers.Authorization = `Bearer ${cur.accessToken}`;
    try {
      const res = await fetch(`/api/stats/unit?unitCode=${encodeURIComponent(unit.code)}`, { headers, cache: 'no-store' });
      if (res.ok) setStats(setSystemReadCache(cacheKey, await res.json()));
    } catch { /* bỏ qua lỗi mạng tạm thời */ }
    finally { setLoading(false); }
  }, [cacheKey, unit.code, workbookData]);

  useEffect(() => {
    if (workbookData) {
      setStats({ unitCode: unit.code, unitNameVi: unit.nameVi, ...computeUnitDashboardMetrics(workbookData) });
      setLoading(false);
      return;
    }
    const cached = getSystemReadCache<UnitDashboardResponse>(cacheKey, 120_000);
    if (cached) {
      setStats(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    void fetchUnitStats();
    const onRefresh = () => { void fetchUnitStats(); };
    window.addEventListener('vtvl-activity-updated', onRefresh);
    window.addEventListener('vtvl-operator-changed', onRefresh);
    return () => {
      window.removeEventListener('vtvl-activity-updated', onRefresh);
      window.removeEventListener('vtvl-operator-changed', onRefresh);
    };
  }, [cacheKey, fetchUnitStats, unit.code, unit.nameVi, workbookData]);

  const m = stats;
  const fmt = (n?: number) => (n ?? 0).toLocaleString('vi-VN');

  const kpis = [
    {
      label: 'Số nhiệm vụ của đơn vị',
      value: fmt(m?.missionCount),
      sub: 'Biểu 1. A1_NhiemVu',
      icon: ListTree,
      iconCls: 'text-[#0072BC]',
      wash: 'from-[#eef6ff] via-[#f5f9ff] to-white'
    },
    {
      label: 'Số công việc của đơn vị',
      value: fmt(m?.taskCount),
      sub: m?.tickets ? `Phiếu duyệt: ${fmt(m.tickets.approved)} · Chờ: ${fmt(m.tickets.pending)}` : 'Biểu 2. A2_CongViec',
      icon: ClipboardList,
      iconCls: 'text-[#006cee]',
      wash: 'from-[#ecfeff]/85 via-[#f2f9ff] to-white'
    },
    {
      label: 'Số vị trí việc làm (VTVL)',
      value: fmt(m?.vtvlCount),
      sub: 'Biểu 3. C1_VTVL',
      icon: Briefcase,
      iconCls: 'text-[#6d28d9]',
      wash: 'from-[#f3efff]/90 via-[#f9f7ff] to-white'
    },
    {
      label: 'Số lượt ngày quy đổi',
      value: fmt(m?.convertedWorkDays),
      sub: m ? `${fmt(m.totalHours)} giờ/năm · 8 giờ/ngày` : 'Quy đổi từ Biểu B1 & C3',
      icon: CalendarClock,
      iconCls: 'text-[#b45309]',
      wash: 'from-[#fff6e5] via-[#fffaf0] to-white'
    },
    {
      label: 'Dự kiến số lượng nhân sự',
      value: `${fmt(m?.projectedStaff)} người`,
      sub: m ? `Hiện có: ${fmt(m.currentStaffD1)} (D1) · FTE: ${fmt(m.totalFte)}` : 'Nhu cầu bố trí (Biểu C3)',
      icon: Users,
      iconCls: 'text-[#008f5d]',
      wash: 'from-[#e8fbf2] via-[#f3fcf8] to-white'
    }
  ];

  return (
    <section className={compact ? 'space-y-2.5' : 'bg-white rounded-[16px] border border-[#e2e8f0] p-4 sm:p-6 space-y-4'}>
      {!compact && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-[#eef5ff] text-[11px] font-bold text-[#006cee]">{unit.code}</span>
              <h2 className="text-base sm:text-lg font-bold text-[#0072BC] flex items-center gap-1.5">
                <Building2 className="w-4.5 h-4.5 text-[#0072BC] shrink-0" />
                <span>Tổng quan đơn vị — {unit.nameVi}</span>
              </h2>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link href={`/bang-tinh?unit=${encodeURIComponent(unit.code)}`} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776]">
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#006cee]" /><span>Bảng tính 10 biểu</span>
            </Link>
            <Link href={role === 'staff' ? '/phieu-cong-viec' : `/phieu-don-vi?unitCode=${encodeURIComponent(unit.code)}`} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] bg-[#006cee] hover:bg-[#005ecc] text-white text-xs font-semibold">
              <ClipboardList className="w-3.5 h-3.5" /><span>{role === 'staff' ? 'Phiếu cá nhân' : 'Quản lý phiếu ĐV'}</span>
            </Link>
          </div>
        </div>
      )}

      <div className="border-y border-[#e2e8f0] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y lg:divide-y-0 divide-x divide-[#e2e8f0]">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className={`py-3.5 px-3.5 sm:px-4 bg-gradient-to-br ${k.wash}`}>
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#476885]">
                <Icon className={`w-3.5 h-3.5 shrink-0 ${k.iconCls}`} aria-hidden="true" />
                <span className="truncate" title={k.label}>{k.label}</span>
              </div>
              <div className="text-xl sm:text-2xl font-extrabold text-[#004776] tabular-nums tracking-tight mt-1">
                {loading ? <InlineSkeleton className="h-7 w-16 mt-0.5" /> : k.value}
              </div>
              <div className="text-[11px] text-[#476885] tabular-nums mt-0.5 truncate" title={k.sub}>
                {loading ? <InlineSkeleton className="h-3 w-24 mt-1" /> : k.sub}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
