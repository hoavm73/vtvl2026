'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Database, Eye, EyeOff, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { fetchBghAnalyticsClient, getCachedBghAnalytics } from '@/services/bgh/bgh-client-cache';
import { useSetPageBreadcrumbs } from '@/components/layout/PageHeaderContext';
import type { AnalyticsPayload } from '@/types/bgh-analytics';
import { AnalyticsFilterBar } from './AnalyticsFilterBar';
import { AnalyticsKpiStrip } from './AnalyticsKpiStrip';
import { ExecutiveHotspotsStrip } from './ExecutiveHotspotsStrip';
import { OverviewSubTabsBar } from './OverviewSubTabsBar';
import { ChartCard } from './charts/ChartCard';
import { ChartFullscreenModal } from './charts/ChartFullscreenModal';
import { aggregateUnits, HotspotFilter, normalizeSearchText, OverviewSubTab } from './analytics-aggregate';
import { buildSchoolCharts, buildSchoolKpis, ChartSpec } from './school-chart-specs';
import { buildUnitCharts, buildUnitKpis } from './unit-chart-specs';
import { buildSchoolTicketSheetCharts, buildUnitTicketSheetCharts } from './ticket-sheet-chart-specs';
import { buildSheetAnalysis } from './sheet-analysis-specs';
import type { AnalyticsMode } from './AnalyticsModeSwitch';
import { findSheetAnalyticsConfig, getSheetColumnsMeta } from '@/configs/analytics-sheet-config';
import { UNIT_GROUPS } from '@/configs/hcmute-units';
import { exportOverviewSubTabExcel } from '@/services/admin/analytics-excel-export';

const SPAN_CLASS: Record<ChartSpec['span'], string> = {
  third: 'lg:col-span-2',
  half: 'lg:col-span-3',
  full: 'lg:col-span-6'
};

function readUrlFilters() {
  if (typeof window === 'undefined') return { unit: 'ALL', group: 'ALL', mode: 'overview' as AnalyticsMode, sheet: 'A1', col: 'ALL', tab: 'roadmap' as OverviewSubTab };
  const sp = new URLSearchParams(window.location.search);
  const sheet = findSheetAnalyticsConfig((sp.get('sheet') || 'A1').toUpperCase()).key;
  const rawCol = sp.get('col') || 'ALL';
  const validCol = rawCol !== 'ALL' && getSheetColumnsMeta(sheet).some((c) => c.field === rawCol) ? rawCol : 'ALL';
  const rawTab = sp.get('tab');
  const tab: OverviewSubTab = rawTab === 'staff' || rawTab === 'workload' || rawTab === 'progress' || rawTab === 'ranking' ? rawTab : 'roadmap';
  return { unit: (sp.get('unit') || 'ALL').toUpperCase(), group: sp.get('group') || 'ALL', mode: (sp.get('mode') === 'sheets' ? 'sheets' : 'overview') as AnalyticsMode, sheet, col: validCol, tab };
}

export function BghAnalyticsDashboard() {
  const [payload, setPayload] = useState<AnalyticsPayload | null>(() => getCachedBghAnalytics(false));
  const [loading, setLoading] = useState(() => !getCachedBghAnalytics(false));
  const [error, setError] = useState('');
  const [unitFilter, setUnitFilter] = useState('ALL');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<AnalyticsMode>('overview');
  const [sheetKey, setSheetKey] = useState('A1');
  const [colFilter, setColFilter] = useState('ALL');
  const [subTab, setSubTab] = useState<OverviewSubTab>('roadmap');
  const [hotspot, setHotspot] = useState<HotspotFilter>('all');
  const [showEmptyCols, setShowEmptyCols] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [urlReady, setUrlReady] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [isBghViewer, setIsBghViewer] = useState(false);
  const [filterBarH, setFilterBarH] = useState(53);
  const [subTabsH, setSubTabsH] = useState(45);

  useEffect(() => {
    setIsBghViewer(getCurrentOperatorSession()?.role === 'bgh');
  }, []);

  useSetPageBreadcrumbs([{ label: 'Tổng quan', href: '/' }, { label: 'Thống kê điều hành', icon: 'chart' }]);

  const load = useCallback(async (forceRefresh = false, wantSheets = false) => {
    setLoading(true); setError('');
    try {
      const next = await fetchBghAnalyticsClient({ includeSheets: wantSheets, forceRefresh });
      setPayload(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không kết nối được máy chủ.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const f = readUrlFilters();
    setUnitFilter(f.unit); setGroupFilter(f.group); setMode(f.mode); setSheetKey(f.sheet); setColFilter(f.col); setSubTab(f.tab);
    setUrlReady(true);
    void load(false, f.mode === 'sheets');
  }, [load]);

  useEffect(() => {
    if (urlReady && mode === 'sheets' && !getCachedBghAnalytics(true)) void load(false, true);
  }, [urlReady, mode, load]);

  useEffect(() => {
    if (!urlReady || typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (unitFilter === 'ALL') sp.delete('unit'); else sp.set('unit', unitFilter);
    if (groupFilter === 'ALL') sp.delete('group'); else sp.set('group', groupFilter);
    if (mode === 'overview') {
      sp.delete('mode'); sp.delete('sheet'); sp.delete('col');
      if (subTab === 'roadmap') sp.delete('tab'); else sp.set('tab', subTab);
    } else {
      sp.delete('tab');
      sp.set('mode', mode); sp.set('sheet', sheetKey);
      if (colFilter === 'ALL') sp.delete('col'); else sp.set('col', colFilter);
    }
    const qs = sp.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
  }, [urlReady, unitFilter, groupFilter, mode, sheetKey, colFilter, subTab]);

  const units = useMemo(() => payload?.units || [], [payload]);
  const scopedUnits = useMemo(() => units.filter((u) => groupFilter === 'ALL' || u.group === groupFilter), [units, groupFilter]);
  const selectedUnit = unitFilter !== 'ALL' ? units.find((u) => u.unitCode === unitFilter) || null : null;
  const effectiveSubTab: OverviewSubTab = selectedUnit && subTab === 'ranking' ? 'roadmap' : subTab;
  const sheetCols = useMemo(() => getSheetColumnsMeta(sheetKey), [sheetKey]);
  const activeColMeta = colFilter !== 'ALL' ? sheetCols.find((c) => c.field === colFilter) || null : null;
  const totals = useMemo(() => aggregateUnits(scopedUnits), [scopedUnits]);

  const selectUnit = useCallback((code: string) => {
    setUnitFilter(code); setQuery(''); setExpandedId(null);
    if (code !== 'ALL' && subTab === 'ranking') setSubTab('roadmap');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [subTab]);

  const selectCol = useCallback((field: string) => {
    setColFilter(field); setQuery(''); setExpandedId(null);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectHotspot = useCallback((h: HotspotFilter) => {
    setHotspot(h);
    if (h !== 'all') setSubTab('ranking');
  }, []);

  const { kpis, charts, emptyCols } = useMemo(() => {
    if (mode === 'sheets') {
      return buildSheetAnalysis({ units: scopedUnits, selectedUnit, sheetKey, colFilter, showEmptyCols, onSelect: selectUnit, onSelectColumn: selectCol });
    }
    if (selectedUnit) {
      return {
        kpis: buildUnitKpis(selectedUnit, setSubTab),
        charts: [...buildUnitCharts(selectedUnit), ...buildUnitTicketSheetCharts(selectedUnit)],
        emptyCols: []
      };
    }
    return {
      kpis: buildSchoolKpis(totals, setSubTab),
      charts: [...buildSchoolCharts({ units: scopedUnits, totals, hotspot, onHotspotChange: setHotspot, onSelectUnit: selectUnit }), ...buildSchoolTicketSheetCharts(scopedUnits, selectUnit)],
      emptyCols: []
    };
  }, [mode, sheetKey, colFilter, showEmptyCols, selectedUnit, scopedUnits, totals, hotspot, selectUnit, selectCol]);

  const normQ = normalizeSearchText(query);
  const visible = useMemo(() => {
    if (normQ) return charts.filter((c) => normalizeSearchText(`${c.title} ${c.keywords}`).includes(normQ));
    if (mode === 'overview') return charts.filter((c) => c.zone === 'top' || !c.subTab || c.subTab === effectiveSubTab);
    return charts;
  }, [charts, normQ, mode, effectiveSubTab]);

  const jumpToFirst = () => {
    const first = visible[0];
    if (!first) return;
    document.getElementById(first.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightId(first.id);
    window.setTimeout(() => setHighlightId(null), 1800);
  };

  const renderFlatGrid = (list: ChartSpec[]) => (
    <div className="grid grid-cols-1 lg:grid-cols-6 gap-px bg-[#e8eef5]">
      {list.map((c) => (
        <ChartCard key={c.id} id={c.id} variant="cell" title={c.title} meta={c.meta} legend={c.legend} highlighted={highlightId === c.id} onExpand={() => setExpandedId(c.id)} className={SPAN_CLASS[c.span]}>
          {c.node}
        </ChartCard>
      ))}
    </div>
  );

  const topCharts = visible.filter((c) => c.zone === 'top');
  const bottomCharts = visible.filter((c) => c.zone === 'bottom');
  const activeGroupLabel = groupFilter !== 'ALL' ? UNIT_GROUPS.find((g) => g.id === groupFilter)?.label : null;
  const baseScope = selectedUnit ? `[${selectedUnit.unitCode}] ${selectedUnit.unitNameVi}` : activeGroupLabel ? `${activeGroupLabel} (${scopedUnits.length} đơn vị)` : 'Toàn trường';
  const scopeLabel = `${baseScope}${mode === 'sheets' ? ` · ${findSheetAnalyticsConfig(sheetKey).label}` : ''}`;

  const stickyVars = {
    '--bgh-subtabs-top': `calc(4rem + ${filterBarH}px)`,
    '--bgh-table-top': `calc(4rem + ${filterBarH + (mode === 'overview' && !normQ ? subTabsH : 0)}px)`
  } as React.CSSProperties;

  return (
    <div style={stickyVars} className="w-full px-3.5 sm:px-5 lg:px-6 pb-8 space-y-4">
      <h1 className="lg:hidden pt-3 text-[16.5px] font-bold text-[#0072BC]">Thống kê điều hành</h1>
      <AnalyticsFilterBar
        units={units} mode={mode} sheetKey={sheetKey} colFilter={colFilter}
        onModeChange={(m) => { setMode(m); setColFilter('ALL'); setQuery(''); }}
        onSheetChange={(k) => { setSheetKey(k); setColFilter('ALL'); setShowEmptyCols(false); setQuery(''); }}
        onColChange={selectCol}
        groupFilter={groupFilter} unitFilter={unitFilter} query={query}
        matchCount={visible.length} totalCount={charts.length} loading={loading}
        onGroupChange={(g) => { setGroupFilter(g); if (selectedUnit && g !== 'ALL' && selectedUnit.group !== g) setUnitFilter('ALL'); }}
        onUnitChange={selectUnit} onQueryChange={setQuery} onSubmitQuery={jumpToFirst} onRefresh={() => void load(true, mode === 'sheets')}
        onHeightChange={setFilterBarH}
      />

      {error && <div role="alert" className="px-4 py-3 rounded-[12px] border border-[#f8b4af] bg-[#fdeceb] text-[13px] font-semibold text-[#b42318]">{error}</div>}

      {/* KHỐI 1: MẶT PHẲNG TỔNG QUAN ĐIỀU HÀNH HỢP NHẤT (Header + 6 KPI + Biểu đồ chiến lược) */}
      <section className="bg-white rounded-[16px] border border-[#e2e8f0] overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-[#e8eef5] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0">
            <h2 className="text-[15.5px] sm:text-[16.5px] font-bold text-[#0072BC]">
              {selectedUnit ? `[${selectedUnit.unitCode}] ${selectedUnit.unitNameVi}` : 'Toàn trường'}
              {mode === 'sheets' && <span className="ml-1.5 text-[#004776]">· {findSheetAnalyticsConfig(sheetKey).label}</span>}
              {mode === 'sheets' && activeColMeta && <span className="ml-1.5 text-[#006cee]">· Cột {activeColMeta.colLetter}: {activeColMeta.headerName}</span>}
              {!selectedUnit && groupFilter !== 'ALL' && <span className="ml-1.5 text-[13px] font-semibold text-[#476885]">({scopedUnits.length} đơn vị)</span>}
            </h2>
            {mode === 'overview' && !selectedUnit && !loading && (
              <ExecutiveHotspotsStrip totals={totals} activeHotspot={hotspot} onSelectHotspot={handleSelectHotspot} />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isBghViewer && (selectedUnit || mode === 'sheets') && (
              <Link href={`/bang-tinh?unit=${encodeURIComponent(selectedUnit?.unitCode || 'TCNS')}${mode === 'sheets' ? `&sheet=${encodeURIComponent(sheetKey)}` : ''}`} className="h-7 px-2.5 rounded-[7px] border border-[#dbe4ef] bg-white hover:bg-[#eef5ff] text-[11.5px] font-semibold text-[#004776] inline-flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#0072BC]" /> Bảng tính gốc
              </Link>
            )}
            {!isBghViewer && selectedUnit && (
              <Link href={`/admin/tham-dinh?unit=${encodeURIComponent(selectedUnit.unitCode)}`} className="h-7 px-2.5 rounded-[7px] border border-[#dbe4ef] bg-white hover:bg-[#eef5ff] text-[11.5px] font-semibold text-[#004776] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#006cee]" /> Hồ sơ thẩm định
              </Link>
            )}
            {payload && (
              <span className="inline-flex items-center gap-1 text-[11px] text-[#476885] tabular-nums">
                <Database className="w-3 h-3 text-[#00b87a]" />
                {payload.source === 'postgresql' ? 'PostgreSQL' : 'Cục bộ'} · {new Date(payload.generatedAt).toLocaleTimeString('vi-VN')}
              </span>
            )}
          </div>
        </div>

        <AnalyticsKpiStrip tiles={kpis} loading={loading && !payload} />

        {loading && !payload ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-[#e8eef5]" aria-busy="true">
            {[0, 1, 2].map((i) => <div key={i} className="h-[260px] bg-white animate-pulse" />)}
          </div>
        ) : (
          topCharts.length > 0 && <div className="border-t border-[#e8eef5]">{renderFlatGrid(topCharts)}</div>
        )}
      </section>

      {/* KHỐI 2: MẶT PHẲNG PHÂN TÍCH CHI TIẾT HỢP NHẤT (5 Tab chuyên đề hoặc Phân tích từng tiêu đề cột) */}
      {!(loading && !payload) && (mode === 'overview' || bottomCharts.length > 0 || emptyCols.length > 0) && (
        <section className="bg-white rounded-[16px] border border-[#e2e8f0] overflow-visible">
          {mode === 'overview' && !normQ && (
            <OverviewSubTabsBar
              activeTab={effectiveSubTab}
              isSingleUnit={Boolean(selectedUnit)}
              onSelectTab={setSubTab}
              onHeightChange={setSubTabsH}
              onExportExcel={() => exportOverviewSubTabExcel({ subTab: effectiveSubTab, units: selectedUnit ? [selectedUnit] : scopedUnits, scopeLabel, hotspot, onError: setError })}
            />
          )}

          {mode === 'sheets' && bottomCharts.length > 0 && (
            <div className="px-4 sm:px-5 py-2.5 bg-[#f8fbff] border-b border-[#e8eef5] flex items-center justify-between gap-2">
              <span className="text-[12px] font-bold text-[#004776]">
                {activeColMeta ? `So sánh giữa các đơn vị · Cột ${activeColMeta.colLetter}` : `Phân tích theo tiêu đề từng cột (${bottomCharts.length}/${sheetCols.length} cột có dữ liệu)`}
              </span>
            </div>
          )}

          {bottomCharts.length > 0 && renderFlatGrid(bottomCharts)}

          {mode === 'sheets' && !activeColMeta && emptyCols.length > 0 && !normQ && (
            <div className="px-4 sm:px-5 py-2.5 border-t border-[#e8eef5] bg-[#fafcff] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#476885]">
              <span>
                <strong className="text-[#004776]">{emptyCols.length} cột chưa có dữ liệu (0%):</strong>{' '}
                {emptyCols.map((c) => `[${c.colLetter}] ${c.headerName}`).join(', ')}
              </span>
              <button type="button" onClick={() => setShowEmptyCols((v) => !v)} className="h-7 px-2.5 rounded-[7px] border border-[#dbe4ef] bg-white hover:bg-[#eef5ff] font-semibold text-[#006cee] inline-flex items-center gap-1 cursor-pointer shrink-0">
                {showEmptyCols ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showEmptyCols ? 'Thu gọn' : 'Hiện cột trống'}
              </button>
            </div>
          )}
        </section>
      )}

      {normQ && visible.length === 0 && !loading && (
        <div className="py-10 text-center text-[13px] text-[#476885] bg-white rounded-[16px] border border-[#e2e8f0]">
          Không có biểu đồ khớp “{query}”.
        </div>
      )}

      <ChartFullscreenModal charts={visible} activeId={expandedId} scopeLabel={scopeLabel} onSelectChart={setExpandedId} onClose={() => setExpandedId(null)} />
    </div>
  );
}
