'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { getFlatHcmuteUnitOptions } from '@/configs/hcmute-units';
import { useActiveHcmuteUnits } from '@/services/units/use-active-units';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { buildWorkbookAuthHeaders } from '@/components/excel-grid/workbook-sync-queue';
import { useSetPageBreadcrumbs } from '@/components/layout/PageHeaderContext';
import { ShadcnSelect } from '@/components/ui/ShadcnSelect';
import { PageWorkspaceSkeleton } from '@/components/ui/Skeleton';
import { WorkforceChartBody, WorkforceChartStats } from '@/components/excel-grid/WorkforceChartBody';
import { classifyVtvlGroup, CombinedWorkforceItem, GROUP_OPTS, LABOR_OPTS } from '@/components/excel-grid/workforce-chart-helpers';
import { normalizeSearchText } from '@/components/analytics/analytics-aggregate';
import type { AnalyticsPayload, AnalyticsUnitRow } from '@/types/bgh-analytics';

interface RawPositionItem extends CombinedWorkforceItem {
  pl1Key: string;
  baseTitle: string;
  unitCode: string;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function extractUnitPositions(u: AnalyticsUnitRow): RawPositionItem[] {
  const d2ByCode = new Map<string, { need: number; available: number; assigned: number; adjust: number }>();
  const sortedD2 = [...(u.d2Rows || [])].sort((a, b) => String(a.year).localeCompare(String(b.year)));
  for (const row of sortedD2) {
    const key = row.maVtvl.trim().toUpperCase();
    if (key && !d2ByCode.has(key)) {
      d2ByCode.set(key, { need: row.need, available: row.available, assigned: row.assigned, adjust: row.adjust });
    }
  }

  return (u.vtvlRows || [])
    .filter((v) => v.inC1)
    .map((v) => {
      const d2 = d2ByCode.get(v.code.trim().toUpperCase());
      const canBoTri = r2(d2 ? d2.need : v.needed);
      const coTheBoTri = r2(d2 ? d2.available : v.current);
      const bienCheGiao = r2(d2 ? d2.assigned : coTheBoTri);
      const deNghiDieuChinh = r2(d2 ? d2.adjust : canBoTri - coTheBoTri);
      const groupKind: 'QL' | 'CM' | 'HT' = v.group === 'ql' ? 'QL' : v.group === 'cm' ? 'CM' : classifyVtvlGroup(v.code);
      return {
        maVtvl: v.code,
        tenVtvl: v.name || v.code,
        groupKind,
        loaiNhanLuc: v.laborType || 'Viên chức',
        canBoTri,
        coTheBoTri,
        bienCheGiao,
        deNghiDieuChinh,
        pl1Key: (v.pl1Code || v.name || v.code).trim().toUpperCase(),
        baseTitle: v.name || v.code,
        unitCode: u.unitCode
      };
    });
}

export function BghWorkforceChartView() {
  useActiveHcmuteUnits();
  useSetPageBreadcrumbs([
    { label: 'Tổng quan toàn trường', href: '/' },
    { label: 'Biểu đồ cơ cấu nhân lực', icon: 'chart' }
  ]);

  const [payload, setPayload] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedUnit, setSelectedUnit] = useState<string>('ALL');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [laborFilter, setLaborFilter] = useState<string>('all');
  const [query, setQuery] = useState<string>('');

  const loadData = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError('');
    try {
      const url = forceRefresh ? '/api/admin/analytics?refresh=1' : '/api/admin/analytics';
      const res = await fetch(url, { headers: buildWorkbookAuthHeaders(getCurrentOperatorSession()), cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Không tải được cơ cấu nhân lực (HTTP ${res.status}).`);
      setPayload(json as AnalyticsPayload);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không kết nối được máy chủ.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const units = useMemo(() => payload?.units || [], [payload]);
  const unitOptions = useMemo(
    () => [
      { value: 'ALL', label: `Toàn trường (${units.length || 38} đơn vị)` },
      ...getFlatHcmuteUnitOptions()
    ],
    [units.length]
  );

  const scopedRawPositions = useMemo(() => {
    const targetUnits = selectedUnit === 'ALL' ? units : units.filter((u) => u.unitCode.toUpperCase() === selectedUnit.toUpperCase());
    const all = targetUnits.flatMap(extractUnitPositions);
    const q = normalizeSearchText(query);
    return all.filter((item) => {
      if (groupFilter !== 'all' && item.groupKind !== groupFilter) return false;
      if (laborFilter !== 'all' && item.loaiNhanLuc !== laborFilter) return false;
      if (!q) return true;
      return normalizeSearchText(`${item.maVtvl} ${item.tenVtvl} ${item.pl1Key} ${item.unitCode}`).includes(q);
    });
  }, [units, selectedUnit, groupFilter, laborFilter, query]);

  const displayItems = useMemo<CombinedWorkforceItem[]>(() => {
    if (selectedUnit !== 'ALL') return scopedRawPositions;
    const grouped = new Map<string, CombinedWorkforceItem & { unitsSet: Set<string> }>();
    for (const item of scopedRawPositions) {
      const key = `${item.pl1Key}::${item.groupKind}::${item.loaiNhanLuc}`;
      const prev = grouped.get(key);
      if (!prev) {
        grouped.set(key, {
          maVtvl: item.pl1Key,
          tenVtvl: item.baseTitle,
          groupKind: item.groupKind,
          loaiNhanLuc: item.loaiNhanLuc,
          canBoTri: item.canBoTri,
          coTheBoTri: item.coTheBoTri,
          bienCheGiao: item.bienCheGiao,
          deNghiDieuChinh: item.deNghiDieuChinh,
          unitsSet: new Set([item.unitCode])
        });
      } else {
        prev.canBoTri = r2(prev.canBoTri + item.canBoTri);
        prev.coTheBoTri = r2(prev.coTheBoTri + item.coTheBoTri);
        prev.bienCheGiao = r2(prev.bienCheGiao + item.bienCheGiao);
        prev.deNghiDieuChinh = r2(prev.deNghiDieuChinh + item.deNghiDieuChinh);
        prev.unitsSet.add(item.unitCode);
      }
    }
    return Array.from(grouped.values())
      .map(({ unitsSet, ...rest }) => ({
        ...rest,
        tenVtvl: `${rest.tenVtvl} (${unitsSet.size} đơn vị)`
      }))
      .sort((a, b) => b.canBoTri - a.canBoTri);
  }, [scopedRawPositions, selectedUnit]);

  const stats = useMemo<WorkforceChartStats>(() => {
    const totalPositions = scopedRawPositions.length;
    const totalRequired = r2(scopedRawPositions.reduce((s, i) => s + i.canBoTri, 0));
    const totalAvailable = r2(scopedRawPositions.reduce((s, i) => s + i.coTheBoTri, 0));
    const totalAdjustment = r2(scopedRawPositions.reduce((s, i) => s + i.deNghiDieuChinh, 0));
    const maxHeadcount = Math.max(1, ...displayItems.map((i) => Math.max(i.canBoTri, i.coTheBoTri, i.bienCheGiao, 1)));

    const byGroup = [
      { key: 'QL', label: 'Lãnh đạo, quản lý (QL)', color: '#0072BC' },
      { key: 'CM', label: 'Chuyên môn, nghề nghiệp (CM)', color: '#004776' },
      { key: 'HT', label: 'Hỗ trợ, phục vụ (HT)', color: '#ED1C24' }
    ].map((g) => {
      const m = scopedRawPositions.filter((i) => i.groupKind === g.key);
      return {
        ...g,
        count: m.length,
        people: r2(m.reduce((s, i) => s + i.canBoTri, 0)),
        pct: totalPositions > 0 ? Math.round((m.length / totalPositions) * 100) : 0
      };
    });

    const laborTypes = ['Viên chức', 'Hợp đồng lao động', 'Hợp đồng khoán việc', 'Thuê dịch vụ'].map((lt, idx) => {
      const m = scopedRawPositions.filter((i) => i.loaiNhanLuc === lt);
      return {
        label: lt,
        count: m.length,
        pct: totalPositions > 0 ? Math.round((m.length / totalPositions) * 100) : 0,
        color: idx % 2 === 0 ? '#0072BC' : '#ED1C24'
      };
    });

    return { totalPositions, totalRequired, totalAvailable, totalAdjustment, maxHeadcount, byGroup, laborTypes };
  }, [scopedRawPositions, displayItems]);

  if (loading && !payload) {
    return (
      <div className="w-full min-h-[60vh]">
        <PageWorkspaceSkeleton statusText="Đang tổng hợp biểu đồ cơ cấu nhân lực toàn trường…" />
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1440px] mx-auto px-3.5 sm:px-5 lg:px-6 py-5 space-y-4 text-[#004776]">
      {error && (
        <div role="alert" className="px-4 py-3 rounded-[12px] border border-[#f8b4af] bg-[#fdeceb] text-xs font-semibold text-[#b42318]">
          {error}
        </div>
      )}

      <section className="bg-white rounded-[16px] border border-[#e2e8f0] overflow-hidden flex flex-col">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h1 className="text-base sm:text-lg font-bold text-[#0072BC]">Biểu đồ cơ cấu nhân lực</h1>
            <p className="text-xs text-[#476885]">
              {selectedUnit === 'ALL'
                ? `Tổng hợp cơ cấu vị trí việc làm (Biểu C1) và phương án nhân lực (Biểu D2) trên toàn bộ ${units.length} đơn vị`
                : `Chi tiết cơ cấu vị trí việc làm và phương án nhân lực của đơn vị [${selectedUnit}]`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[10px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] cursor-pointer disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#006cee] ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>

        <div className="px-4 sm:px-5 py-2.5 bg-[#f8fafc] border-b border-[#e2e8f0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2">
          <div className="lg:col-span-4">
            <ShadcnSelect
              ariaLabel="Chọn toàn trường hoặc từng đơn vị"
              value={selectedUnit}
              onValueChange={setSelectedUnit}
              options={unitOptions}
              searchable={true}
              size="sm"
            />
          </div>
          <div className="lg:col-span-3 relative flex items-center">
            <Search className="w-4 h-4 text-[#476885] absolute left-3 pointer-events-none" />
            <input
              type="text"
              role="searchbox"
              aria-label="Tìm theo mã VTVL hoặc tên vị trí"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã hoặc tên vị trí việc làm…"
              className="w-full min-h-[36px] pl-9 pr-3 text-xs rounded-[8px] border border-[#cbd5e1] bg-white text-[#004776] outline-none focus:border-[#006cee]"
            />
          </div>
          <div className="lg:col-span-3">
            <ShadcnSelect size="sm" value={groupFilter} ariaLabel="Lọc theo nhóm VTVL" onValueChange={setGroupFilter} options={GROUP_OPTS} />
          </div>
          <div className="lg:col-span-2">
            <ShadcnSelect size="sm" value={laborFilter} ariaLabel="Lọc theo loại nhân lực" onValueChange={setLaborFilter} options={LABOR_OPTS} />
          </div>
        </div>

        <WorkforceChartBody stats={stats} filteredItems={displayItems} />
      </section>
    </div>
  );
}
