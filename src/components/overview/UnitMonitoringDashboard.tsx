'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { useActiveHcmuteUnits } from '@/services/units/use-active-units';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import {
  UnitSummaryRow,
  MonitorTotals,
  MonitorTicketItem,
  MonitorHistoryItem,
  StageFilterKey,
  matchesMonitorSearch
} from './UnitMonitoringTypes';
import { UnitMonitoringKpiStrip } from './UnitMonitoringKpiStrip';
import { UnitMonitoringTable } from './UnitMonitoringTable';
import { UnitMonitoringHistoryPanel } from './UnitMonitoringHistoryPanel';
import { usePersistedListState } from '@/services/query/use-persisted-list-state';
import { getSystemReadCache, setSystemReadCache } from '@/services/query/system-read-cache';

interface CachedMonitorPayload {
  totals?: MonitorTotals;
  unitSummaries: UnitSummaryRow[];
  tickets: MonitorTicketItem[];
  history: MonitorHistoryItem[];
}

const STAGE_TO_TICKET_TAB: Record<StageFilterKey, string> = {
  ALL: 'ALL',
  has_draft: 'draft',
  has_pending: 'pending',
  has_changes: 'changes_requested',
  has_approved: 'approved',
  has_merged: 'merged',
  empty: 'ALL'
};

/**
 * Dashboard theo dõi tiến trình, số liệu kê khai & lịch sử đơn vị dành cho Phòng TCNS và Quản trị viên.
 */
export function UnitMonitoringDashboard({ compactOverviewMode = false }: { compactOverviewMode?: boolean }) {
  const { state: filterState, setField: setFilterField } = usePersistedListState('unit-monitor-filters', {
    unit: 'ALL',
    group: 'ALL',
    stage: 'ALL',
    q: '',
    test: false
  });
  const selectedUnit = filterState.unit;
  const selectedGroup = filterState.group;
  const stageFilter = filterState.stage as StageFilterKey;
  const searchQuery = filterState.q;
  const includeTest = filterState.test;
  const setSelectedUnit = (val: string) => setFilterField('unit', val);
  const setSelectedGroup = (val: string) => setFilterField('group', val);
  const setStageFilter = (val: StageFilterKey) => setFilterField('stage', val);
  const setSearchQuery = (val: string) => setFilterField('q', val);
  const setIncludeTest = (val: boolean) => setFilterField('test', val);

  const cacheKey = `unit-monitor:${selectedUnit}:${includeTest}`;
  const initCache = getSystemReadCache<CachedMonitorPayload>(cacheKey, 90_000);
  const [loading, setLoading] = useState<boolean>(() => !initCache);
  const [lastSyncedTime, setLastSyncedTime] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [totals, setTotals] = useState<MonitorTotals>(() => initCache?.totals || {
    totalUnits: 38, unitsWithTickets: 0, unitsWithApproved: 0, totalTickets: 0, draftCount: 0, submittedCount: 0,
    resubmittedCount: 0, changesRequestedCount: 0, approvedCount: 0, mergedCount: 0, testTicketCount: 0, totalAccounts: 0
  });
  const [unitSummaries, setUnitSummaries] = useState<UnitSummaryRow[]>(() => initCache?.unitSummaries || []);
  const [tickets, setTickets] = useState<MonitorTicketItem[]>(() => initCache?.tickets || []);
  const [history, setHistory] = useState<MonitorHistoryItem[]>(() => initCache?.history || []);

  const fetchMonitorData = useCallback(async (forceSpinner = false) => {
    const hit = !forceSpinner ? getSystemReadCache<CachedMonitorPayload>(cacheKey, 90_000) : null;
    if (hit) {
      if (hit.totals) setTotals(hit.totals);
      setUnitSummaries(hit.unitSummaries); setTickets(hit.tickets); setHistory(hit.history);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError('');
    try {
      const cur = getCurrentOperatorSession();
      const headers: Record<string, string> = {};
      let adminToken = '';
      if (typeof window !== 'undefined') {
        try { adminToken = sessionStorage.getItem('hcmute_vtvl_admin_token') || ''; } catch { /* ignore */ }
      }
      if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
      else if (cur?.accessToken) headers.Authorization = `Bearer ${cur.accessToken}`;
      if (cur?.email) headers['x-actor-email'] = cur.email;

      const params = new URLSearchParams();
      if (selectedUnit !== 'ALL') params.set('unitCode', selectedUnit);
      if (includeTest) params.set('includeTest', 'true');

      const res = await fetch(`/api/admin/unit-monitor?${params.toString()}`, { headers, cache: 'no-store' });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        setError(errJson.error || 'Không thể tải dữ liệu theo dõi đơn vị.');
        return;
      }
      const data = await res.json();
      const next: CachedMonitorPayload = {
        totals: data.totals, unitSummaries: data.unitSummaries || [], tickets: data.tickets || [], history: data.history || []
      };
      setSystemReadCache(cacheKey, next);
      if (next.totals) setTotals(next.totals);
      setUnitSummaries(next.unitSummaries); setTickets(next.tickets); setHistory(next.history);
      const now = new Date();
      setLastSyncedTime(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
    } catch {
      setError('Lỗi kết nối máy chủ khi tải Dashboard theo dõi đơn vị.');
    } finally {
      setLoading(false);
    }
  }, [cacheKey, selectedUnit, includeTest]);

  useEffect(() => {
    void fetchMonitorData(false);
  }, [fetchMonitorData]);

  const filteredUnitRows = useMemo(() => {
    return unitSummaries.filter((u) => {
      if (selectedUnit !== 'ALL' && u.unitCode !== selectedUnit) return false;
      if (selectedGroup !== 'ALL' && u.group !== selectedGroup) return false;
      if (stageFilter === 'has_pending' && u.submittedCount === 0) return false;
      if (stageFilter === 'has_draft' && u.draftCount === 0) return false;
      if (stageFilter === 'has_changes' && u.changesRequestedCount === 0) return false;
      if (stageFilter === 'has_approved' && u.approvedCount === 0) return false;
      if (stageFilter === 'has_merged' && u.mergedCount === 0) return false;
      if (stageFilter === 'empty' && u.totalTickets > 0) return false;
      if (!matchesMonitorSearch([u.unitCode, u.unitNameVi], searchQuery)) {
        return false;
      }
      return true;
    });
  }, [unitSummaries, selectedUnit, selectedGroup, stageFilter, searchQuery]);

  const activeUnits = useActiveHcmuteUnits();
  const activeUnitInfo = useMemo(
    () => (selectedUnit === 'ALL' ? null : activeUnits.find((u) => u.code === selectedUnit)),
    [selectedUnit, activeUnits]
  );

  const activeUnitRow = useMemo(
    () => (selectedUnit === 'ALL' ? null : unitSummaries.find((u) => u.unitCode === selectedUnit) || null),
    [selectedUnit, unitSummaries]
  );

  const isInitialSkeleton = loading && unitSummaries.length === 0;

  return (
    <section className="space-y-5 text-[#004776] w-full max-w-full min-w-0">
      {/* Header điều hành phẳng + bộ chọn đơn vị */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 min-w-0">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-xl font-bold tracking-tight text-[#0072BC]">
              Dashboard theo dõi đơn vị
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#e6f9f1] text-[#008f5d] text-[11px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00b87a] animate-pulse" />
              <span>Cập nhật liên tục</span>
            </span>
          </div>
          {activeUnitInfo && (
            <p className="text-xs text-[#20446c]">
              Đơn vị đang lọc: [{activeUnitInfo.code}] {activeUnitInfo.nameVi}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto min-w-0">
          <button
            type="button"
            onClick={() => setSelectedUnit('ALL')}
            className={`h-9.5 px-3.5 sm:px-4 rounded-[10px] text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
              selectedUnit === 'ALL'
                ? 'bg-[#006cee] hover:bg-[#005ecc] text-white'
                : 'bg-[#e9f0f8] hover:bg-[#dce8f5] text-[#004776]'
            }`}
          >
            Toàn trường ({activeUnits.length})
          </button>

          <select
            aria-label="Chọn đơn vị cần theo dõi"
            value={selectedUnit}
            onChange={(e) => setSelectedUnit(e.target.value)}
            className="min-h-[40px] sm:h-9.5 px-3 rounded-[10px] border border-[#cbd5e1] bg-white text-xs font-semibold text-[#004776] leading-normal outline-none focus:border-[#006cee] focus:ring-2 focus:ring-[#006cee]/15 w-full sm:w-auto sm:min-w-[210px] sm:max-w-[270px] order-last sm:order-none"
          >
            <option value="ALL">Lọc theo từng đơn vị…</option>
            {activeUnits.map((u) => (
              <option key={u.code} value={u.code}>
                [{u.code}] {u.nameVi}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void fetchMonitorData(true)}
            className="h-9.5 px-3.5 rounded-[10px] bg-white hover:bg-[#eef5ff] border border-[#cbd5e1] text-xs font-semibold text-[#004776] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#006cee] ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
            {lastSyncedTime && (
              <span className="text-[11px] font-medium text-[#20446c]/75 tabular-nums">
                {lastSyncedTime}
              </span>
            )}
          </button>
          <Link
            href="/admin/tham-dinh"
            className="h-9.5 px-3.5 rounded-[10px] bg-[#006cee] hover:bg-[#005ecc] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Thẩm định TCNS</span>
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-[12px] bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#b42318]">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchMonitorData(true)}
            className="px-3 h-8 rounded-[8px] bg-[#b42318] hover:bg-[#991b1b] text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}

      {isInitialSkeleton ? (
        <div className="rounded-[14px] border border-[#e2e8f0] bg-white overflow-hidden animate-pulse">
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 divide-x divide-[#e2e8f0]">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-[84px] bg-[#f8fafc]" />
            ))}
          </div>
          <div className="h-10 border-t border-[#e2e8f0] bg-[#f1f5f9]" />
        </div>
      ) : (
        <UnitMonitoringKpiStrip
          selectedUnit={selectedUnit}
          activeUnitRow={activeUnitRow}
          stageFilter={stageFilter}
          totals={totals}
          onSelectStageFilter={setStageFilter}
          onClearUnit={() => setSelectedUnit('ALL')}
        />
      )}

      {isInitialSkeleton ? (
        <div className="h-72 rounded-2xl bg-white border border-[#dbe8f5] p-5 animate-pulse space-y-3">
          <div className="h-9 rounded-full bg-[#f1f6fc] w-2/3" />
          <div className="h-44 rounded-xl bg-[#f8fbff]" />
        </div>
      ) : (
        <>
          <UnitMonitoringTable
            selectedUnit={selectedUnit}
            selectedGroup={selectedGroup}
            stageFilter={stageFilter}
            searchQuery={searchQuery}
            includeTest={includeTest}
            filteredUnitRows={filteredUnitRows}
            onSelectUnit={setSelectedUnit}
            onSelectGroup={setSelectedGroup}
            onResetStageFilter={() => setStageFilter('ALL')}
            onChangeSearch={setSearchQuery}
            onToggleIncludeTest={setIncludeTest}
          />

          {!compactOverviewMode && (
            <UnitMonitoringHistoryPanel
              selectedUnit={selectedUnit}
              tickets={tickets}
              history={history}
              externalStatusSync={STAGE_TO_TICKET_TAB[stageFilter]}
              onSelectUnit={setSelectedUnit}
            />
          )}
        </>
      )}
    </section>
  );
}
