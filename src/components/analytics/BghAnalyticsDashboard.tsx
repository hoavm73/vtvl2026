'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { buildWorkbookAuthHeaders } from '@/components/excel-grid/workbook-sync-queue';
import { useSetPageBreadcrumbs } from '@/components/layout/PageHeaderContext';
import type { AnalyticsPayload } from '@/types/bgh-analytics';
import { AnalyticsFilterBar } from './AnalyticsFilterBar';
import { AnalyticsKpiStrip } from './AnalyticsKpiStrip';
import { ChartCard } from './charts/ChartCard';
import { aggregateUnits, normalizeSearchText } from './analytics-aggregate';
import { buildSchoolCharts, buildSchoolKpis, ChartSpec } from './school-chart-specs';
import { buildUnitCharts, buildUnitKpis } from './unit-chart-specs';
import { buildSchoolTicketSheetCharts, buildUnitTicketSheetCharts } from './ticket-sheet-chart-specs';
import { buildSheetAnalysis } from './sheet-analysis-specs';
import type { AnalyticsMode } from './AnalyticsModeSwitch';
import { findSheetAnalyticsConfig, getSheetColumnsMeta } from '@/configs/analytics-sheet-config';

const ZONE_TITLES: Partial<Record<ChartSpec['zone'], string>> = {
  bottom: 'Nhân lực & vị trí việc làm',
  tickets: 'Phiếu công việc',
  sheets: 'Bảng biểu'
};

const SPAN_CLASS: Record<ChartSpec['span'], string> = {
  third: 'lg:col-span-2',
  half: 'lg:col-span-3',
  full: 'lg:col-span-6'
};

function readUrlFilters() {
  if (typeof window === 'undefined') return { unit: 'ALL', group: 'ALL', mode: 'overview' as AnalyticsMode, sheet: 'A1', col: 'ALL' };
  const sp = new URLSearchParams(window.location.search);
  const sheet = findSheetAnalyticsConfig((sp.get('sheet') || 'A1').toUpperCase()).key;
  const rawCol = sp.get('col') || 'ALL';
  const validCol = rawCol !== 'ALL' && getSheetColumnsMeta(sheet).some((c) => c.field === rawCol) ? rawCol : 'ALL';
  return {
    unit: (sp.get('unit') || 'ALL').toUpperCase(),
    group: sp.get('group') || 'ALL',
    mode: (sp.get('mode') === 'sheets' ? 'sheets' : 'overview') as AnalyticsMode,
    sheet,
    col: validCol
  };
}

export function BghAnalyticsDashboard() {
  const [payload, setPayload] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<AnalyticsMode>('overview');
  const [sheetKey, setSheetKey] = useState('A1');
  const [colFilter, setColFilter] = useState('ALL');
  const [urlReady, setUrlReady] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  useSetPageBreadcrumbs([{ label: 'Tổng quan', href: '/' }, { label: 'Thống kê điều hành', icon: 'chart' }]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await fetch('/api/admin/analytics', { headers: buildWorkbookAuthHeaders(getCurrentOperatorSession()), cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Không tải được số liệu (HTTP ${res.status}).`);
      setPayload(json as AnalyticsPayload);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không kết nối được máy chủ.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const f = readUrlFilters();
    setUnitFilter(f.unit); setGroupFilter(f.group); setMode(f.mode); setSheetKey(f.sheet); setColFilter(f.col);
    setUrlReady(true);
    void load();
  }, [load]);

  useEffect(() => {
    if (!urlReady || typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (unitFilter === 'ALL') sp.delete('unit'); else sp.set('unit', unitFilter);
    if (groupFilter === 'ALL') sp.delete('group'); else sp.set('group', groupFilter);
    if (mode === 'overview') {
      sp.delete('mode'); sp.delete('sheet'); sp.delete('col');
    } else {
      sp.set('mode', mode); sp.set('sheet', sheetKey);
      if (colFilter === 'ALL') sp.delete('col'); else sp.set('col', colFilter);
    }
    const qs = sp.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
  }, [urlReady, unitFilter, groupFilter, mode, sheetKey, colFilter]);

  const units = useMemo(() => payload?.units || [], [payload]);
  const scopedUnits = useMemo(() => units.filter((u) => groupFilter === 'ALL' || u.group === groupFilter), [units, groupFilter]);
  const selectedUnit = unitFilter !== 'ALL' ? units.find((u) => u.unitCode === unitFilter) || null : null;
  const sheetCols = useMemo(() => getSheetColumnsMeta(sheetKey), [sheetKey]);
  const activeColMeta = colFilter !== 'ALL' ? sheetCols.find((c) => c.field === colFilter) || null : null;

  const selectUnit = useCallback((code: string) => {
    setUnitFilter(code); setQuery('');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const selectCol = useCallback((field: string) => {
    setColFilter(field); setQuery('');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const { kpis, charts } = useMemo(() => {
    if (mode === 'sheets') return buildSheetAnalysis({ units: scopedUnits, selectedUnit, sheetKey, colFilter, onSelect: selectUnit, onSelectColumn: selectCol });
    if (selectedUnit) return { kpis: buildUnitKpis(selectedUnit), charts: [...buildUnitCharts(selectedUnit), ...buildUnitTicketSheetCharts(selectedUnit)] };
    const totals = aggregateUnits(scopedUnits);
    return { kpis: buildSchoolKpis(totals), charts: [...buildSchoolCharts(scopedUnits, totals, selectUnit), ...buildSchoolTicketSheetCharts(scopedUnits, selectUnit)] };
  }, [mode, sheetKey, colFilter, selectedUnit, scopedUnits, selectUnit, selectCol]);

  const normQ = normalizeSearchText(query);
  const visible = normQ ? charts.filter((c) => normalizeSearchText(`${c.title} ${c.keywords}`).includes(normQ)) : charts;

  const jumpToFirst = () => {
    const first = visible[0];
    if (!first) return;
    document.getElementById(first.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightId(first.id);
    window.setTimeout(() => setHighlightId(null), 1800);
  };

  const renderGrid = (zone: ChartSpec['zone']) => {
    const list = visible.filter((c) => c.zone === zone);
    if (list.length === 0) return null;
    const title = mode === 'sheets'
      ? (zone === 'bottom'
          ? (activeColMeta ? `So sánh giữa các đơn vị · Cột ${activeColMeta.colLetter}` : `Phân tích theo tiêu đề từng cột (${sheetCols.length} cột)`)
          : undefined)
      : ZONE_TITLES[zone];
    return (
      <div className="space-y-3.5">
        {title && (
          <div className="flex items-center gap-3 pt-2">
            <span className="text-[12px] font-bold text-[#476885] uppercase tracking-wide">{title}</span>
            <span className="flex-1 h-px bg-[#e2e8f0]" />
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-6 gap-3.5">
          {list.map((c) => (
            <ChartCard key={c.id} id={c.id} title={c.title} meta={c.meta} legend={c.legend} highlighted={highlightId === c.id} className={SPAN_CLASS[c.span]}>
              {c.node}
            </ChartCard>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-3.5 sm:px-5 lg:px-6 pb-8 space-y-4">
      <h1 className="lg:hidden pt-4 text-[16.5px] font-bold text-[#0072BC]">Thống kê điều hành</h1>
      <AnalyticsFilterBar
        units={units} mode={mode} sheetKey={sheetKey} colFilter={colFilter}
        onModeChange={(m) => { setMode(m); setColFilter('ALL'); setQuery(''); }}
        onSheetChange={(k) => { setSheetKey(k); setColFilter('ALL'); setQuery(''); }}
        onColChange={selectCol}
        groupFilter={groupFilter} unitFilter={unitFilter} query={query}
        matchCount={visible.length} totalCount={charts.length} loading={loading}
        onGroupChange={(g) => { setGroupFilter(g); if (selectedUnit && g !== 'ALL' && selectedUnit.group !== g) setUnitFilter('ALL'); }}
        onUnitChange={selectUnit} onQueryChange={setQuery} onSubmitQuery={jumpToFirst} onRefresh={() => void load()}
      />

      {error && <div role="alert" className="px-4 py-3 rounded-[12px] border border-[#f8b4af] bg-[#fdeceb] text-[13px] font-semibold text-[#b42318]">{error}</div>}

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] sm:text-base font-bold text-[#0072BC]">
          {selectedUnit ? `[${selectedUnit.unitCode}] ${selectedUnit.unitNameVi}` : 'Toàn trường'}
          {mode === 'sheets' && <span className="ml-1.5 text-[#004776]">· {findSheetAnalyticsConfig(sheetKey).label}</span>}
          {mode === 'sheets' && activeColMeta && (
            <span className="ml-1.5 text-[#006cee]">· Cột {activeColMeta.colLetter}: {activeColMeta.headerName}</span>
          )}
          {!selectedUnit && groupFilter !== 'ALL' && <span className="ml-1.5 text-[13px] font-semibold text-[#476885]">· {scopedUnits.length} đơn vị</span>}
        </h2>
        {payload && <span className="text-[11px] text-[#476885] tabular-nums">Cập nhật {new Date(payload.generatedAt).toLocaleTimeString('vi-VN')}</span>}
      </div>

      <AnalyticsKpiStrip tiles={kpis} loading={loading && !payload} />

      {loading && !payload ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5" aria-busy="true">
          {[0, 1, 2].map((i) => <div key={i} className="h-[300px] rounded-[14px] bg-white border border-[#e2e8f0] animate-pulse" />)}
        </div>
      ) : (
        <>
          {renderGrid('top')}
          {renderGrid('bottom')}
          {renderGrid('tickets')}
          {renderGrid('sheets')}
          {normQ && visible.length === 0 && (
            <div className="py-10 text-center text-[13px] text-[#476885] bg-white rounded-[14px] border border-[#e2e8f0]">Không có biểu đồ khớp “{query}”.</div>
          )}
        </>
      )}
    </div>
  );
}
