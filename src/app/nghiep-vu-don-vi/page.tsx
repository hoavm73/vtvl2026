'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { Building2, LayoutDashboard, FileSpreadsheet, ClipboardList, History, ShieldCheck, ExternalLink, Network, BarChart3, FileText } from 'lucide-react';
import { findHcmuteUnit, UNIT_GROUPS } from '@/configs/hcmute-units';
import { useActiveHcmuteUnits } from '@/services/units/use-active-units';
import { useOperatorSession } from '@/components/excel-grid/useOperatorSession';
import { ExcelWorkbookViewer } from '@/components/excel-grid/ExcelWorkbookViewer';
import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { buildDefaultGridWorkbook } from '@/components/excel-grid/excel-grid-defaults';
import { normalizeDuplicateC1Data } from '@/components/excel-grid/excel-grid-a1-helpers';
import { UnitWorkbookHistoryPanel } from '@/components/nghiep-vu-don-vi/UnitWorkbookHistoryPanel';
import { UnitProfileOverviewPanel } from '@/components/nghiep-vu-don-vi/UnitProfileOverviewPanel';
import { AdminFeedbackLetterCard } from '@/components/nghiep-vu-don-vi/AdminFeedbackLetterCard';
import { UnitWorkspaceTicketsPanel } from '@/components/nghiep-vu-don-vi/UnitWorkspaceTicketsPanel';
import { UnitWorkbookCheckPanel } from '@/components/ra-soat/UnitWorkbookCheckPanel';
import { UnitOrgTreeModal } from '@/components/admin/UnitOrgTreeModal';
import { WorkforceStructureChartModal } from '@/components/excel-grid/WorkforceStructureChartModal';
import { UnitSummaryRow } from '@/components/overview/UnitMonitoringTypes';
import { WorkbookHistoryTimelineEvent, WorkbookReviewMeta } from '@/services/workbooks/workbook-history-service';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { syncOperatorAccountWithServer } from '@/services/auth/account-client';
import { getCanonicalWorkbookId, persistUnitContextSelection, resolveSafeUnitCode, syncContextQueryParams } from '@/services/context/workbook-context';
import { StaffWorkTicket } from '@/types/staff-ticket';
import { WorkbookReviewProgressStepper } from '@/components/workbooks/WorkbookReviewProgressStepper';
import { PageHeaderActions, useSetPageBreadcrumbs } from '@/components/layout/PageHeaderContext';
import { getSystemReadCache, invalidateSystemReadCache, setSystemReadCache } from '@/services/query/system-read-cache';

interface CachedUnitWorkspacePayload {
  summary: UnitSummaryRow | null; reviewMeta: WorkbookReviewMeta | null; recentEvents: WorkbookHistoryTimelineEvent[];
  unitTickets: StaffWorkTicket[]; workbookData: Record<string, GenericGridRow[]>; liveWorkbookRev?: number;
}

type UnitWorkspaceTabKey = 'overview' | 'workbook' | 'tickets' | 'org-tree' | 'workforce-chart' | 'history' | 'check' | 'feedback';

const UNIT_TABS: { key: UnitWorkspaceTabKey; label: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }[] = [
  { key: 'overview', label: 'Tổng quan đơn vị', icon: LayoutDashboard },
  { key: 'workbook', label: 'Bảng tính 10 biểu', icon: FileSpreadsheet },
  { key: 'tickets', label: 'Phiếu đơn vị', icon: ClipboardList },
  { key: 'org-tree', label: 'Sơ đồ VTVL dự kiến', icon: Network },
  { key: 'workforce-chart', label: 'Biểu đồ cơ cấu nhân lực', icon: BarChart3 },
  { key: 'history', label: 'Lịch sử & khôi phục', icon: History },
  { key: 'check', label: 'Kiểm tra trước khi gửi', icon: ShieldCheck },
  { key: 'feedback', label: 'CV phản hồi', icon: FileText, adminOnly: true }
];

const VALID_UNIT_TABS: ReadonlySet<string> = new Set(['overview', 'workbook', 'tickets', 'org-tree', 'workforce-chart', 'history', 'check', 'feedback']);
const parseTab = (raw: string | null): UnitWorkspaceTabKey => (raw && VALID_UNIT_TABS.has(raw) ? (raw as UnitWorkspaceTabKey) : 'overview');

export default function NghiepVuDonViPage() {
  const { session } = useOperatorSession();
  const activeUnits = useActiveHcmuteUnits();
  const isAdmin = session?.role === 'admin';
  const userRole = session?.role || 'staff';

  const [activeTab, setActiveTab] = useState<UnitWorkspaceTabKey>('overview'), [selectedUnitCode, setSelectedUnitCode] = useState<string>('TCNS');
  const [sheetParam, setSheetParam] = useState<ExcelSheetKey | undefined>(undefined), [summary, setSummary] = useState<UnitSummaryRow | null>(null);
  const [reviewMeta, setReviewMeta] = useState<WorkbookReviewMeta | null>(null), [recentEvents, setRecentEvents] = useState<WorkbookHistoryTimelineEvent[]>([]);
  const [unitTickets, setUnitTickets] = useState<StaffWorkTicket[]>([]), [workbookData, setWorkbookData] = useState<Record<string, GenericGridRow[]> | undefined>(undefined);
  const [liveWorkbookRev, setLiveWorkbookRev] = useState<number | undefined>(undefined), [loading, setLoading] = useState(true), [error, setError] = useState<string | null>(null);
  const isSyncingTokenRef = useRef(false);

  useEffect(() => {
    const applyFromUrl = () => {
      const p = new URLSearchParams(window.location.search);
      setActiveTab(parseTab(p.get('tab')));
      setSelectedUnitCode(resolveSafeUnitCode(session, p.get('unitCode') || p.get('unit')));
      setSheetParam((p.get('sheet') as ExcelSheetKey | null) || undefined);
    };
    const onUnitTab = (ev: Event) => {
      const next = (ev as CustomEvent<{ tab?: string }>).detail?.tab;
      if (next) setActiveTab(parseTab(next));
    };
    applyFromUrl();
    window.addEventListener('popstate', applyFromUrl);
    window.addEventListener('vtvl-unit-tab-changed', onUnitTab);
    return () => { window.removeEventListener('popstate', applyFromUrl); window.removeEventListener('vtvl-unit-tab-changed', onUnitTab); };
  }, [session]);

  const canonicalWbId = getCanonicalWorkbookId(selectedUnitCode);
  const activeUnit = findHcmuteUnit(selectedUnitCode);
  const visibleTabs = UNIT_TABS.filter((t) => !t.adminOnly || isAdmin);
  const effectiveTab: UnitWorkspaceTabKey = activeTab === 'feedback' && !isAdmin ? 'overview' : activeTab;
  const activeTabLabel = visibleTabs.find((t) => t.key === effectiveTab)?.label || 'Tổng quan đơn vị';
  const activeTabIcon = activeTab === 'workbook' ? 'sheet' : activeTab === 'tickets' ? 'tickets' : activeTab === 'org-tree' ? 'org' : activeTab === 'workforce-chart' ? 'chart' : activeTab === 'check' ? 'shield' : 'unit';
  useSetPageBreadcrumbs([
    { label: 'Tổng quan', href: '/' },
    { label: `Hồ sơ đơn vị [${activeUnit.code}]`, href: `/nghiep-vu-don-vi?tab=overview&unitCode=${encodeURIComponent(activeUnit.code)}` },
    { label: activeTabLabel, icon: activeTabIcon }
  ]);
  const groupLabel = UNIT_GROUPS.find((g) => g.id === activeUnit.group)?.label || activeUnit.group;

  const loadUnitWorkspaceData = useCallback(async (forceFresh = false) => {
    const cacheKey = `unit-ws:${selectedUnitCode}`;
    const cached = !forceFresh ? getSystemReadCache<CachedUnitWorkspacePayload>(cacheKey, 90_000) : null;
    if (cached) {
      setSummary(cached.summary); setReviewMeta(cached.reviewMeta); setRecentEvents(cached.recentEvents);
      setUnitTickets(cached.unitTickets); setWorkbookData(cached.workbookData); setLiveWorkbookRev(cached.liveWorkbookRev);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const curOp = session || getCurrentOperatorSession();
      let activeToken = curOp?.accessToken || '';
      if (curOp && !activeToken && !isSyncingTokenRef.current) {
        isSyncingTokenRef.current = true;
        try { await syncOperatorAccountWithServer(curOp); activeToken = getCurrentOperatorSession()?.accessToken || activeToken; }
        finally { isSyncingTokenRef.current = false; }
      }
      const headers: Record<string, string> = {};
      if (curOp?.email) headers['x-actor-email'] = curOp.email;
      if (activeToken) headers.Authorization = `Bearer ${activeToken}`;

      const [histRes, ticketRes, wbRes] = await Promise.all([
        fetch(`/api/workbooks/${encodeURIComponent(canonicalWbId)}/history`, { headers, cache: 'no-store' }),
        fetch(`/api/tickets?unitCode=${encodeURIComponent(selectedUnitCode)}`, { headers, cache: 'no-store' }),
        fetch(`/api/workbooks/${encodeURIComponent(canonicalWbId)}`, { headers, cache: 'no-store' })
      ]);
      const histJson = await histRes.json();
      let nextSummary: UnitSummaryRow | null = null, nextMeta: WorkbookReviewMeta | null = null, nextEvents: WorkbookHistoryTimelineEvent[] = [];
      if (!histRes.ok) {
        setError(histJson.error || 'Không thể tải thông tin hồ sơ đơn vị.');
      } else {
        nextSummary = histJson.unitSummary || null; nextMeta = histJson.reviewMeta || null;
        nextEvents = Array.isArray(histJson.timeline) ? histJson.timeline : [];
        setSummary(nextSummary); setReviewMeta(nextMeta); setRecentEvents(nextEvents);
      }
      let nextTickets: StaffWorkTicket[] = [];
      if (ticketRes.ok) {
        const tJson = await ticketRes.json();
        nextTickets = Array.isArray(tJson.unitTickets) ? tJson.unitTickets : Array.isArray(tJson.tickets) ? tJson.tickets : [];
        setUnitTickets(nextTickets);
      }
      let nextWb: Record<string, GenericGridRow[]> | undefined, resolvedRev: number | undefined;
      if (wbRes.ok) {
        const wbJson = await wbRes.json().catch(() => null);
        if (wbJson?.workbook?.data) nextWb = normalizeDuplicateC1Data(wbJson.workbook.data);
        if (typeof wbJson?.workbook?.revision === 'number') {
          resolvedRev = wbJson.workbook.revision;
          nextSummary = nextSummary ? { ...nextSummary, workbookRevision: wbJson.workbook.revision } : nextSummary;
          setSummary(nextSummary);
        }
      }
      if (resolvedRev === undefined && typeof window !== 'undefined') {
        try {
          const revRaw = localStorage.getItem(`hcmute_vtvl_grid_rev_${selectedUnitCode}`);
          if (revRaw !== null && revRaw !== '' && !Number.isNaN(Number(revRaw))) resolvedRev = Number(revRaw);
        } catch { /* ignore */ }
      }
      const finalRev = resolvedRev ?? (typeof histJson?.unitSummary?.workbookRevision === 'number' ? histJson.unitSummary.workbookRevision : undefined);
      if (finalRev !== undefined) setLiveWorkbookRev(finalRev);
      if (!nextWb && typeof window !== 'undefined') {
        try { const raw = localStorage.getItem(`hcmute_vtvl_grid_${selectedUnitCode}`); if (raw) nextWb = normalizeDuplicateC1Data(JSON.parse(raw)); } catch { /* ignore */ }
      }
      const finalWb = nextWb || buildDefaultGridWorkbook(selectedUnitCode);
      setWorkbookData(finalWb);
      if (histRes.ok) setSystemReadCache(cacheKey, { summary: nextSummary, reviewMeta: nextMeta, recentEvents: nextEvents, unitTickets: nextTickets, workbookData: finalWb, liveWorkbookRev: finalRev });
    } catch {
      setError('Lỗi kết nối khi đồng bộ dữ liệu hồ sơ đơn vị.');
    } finally {
      setLoading(false);
    }
  }, [canonicalWbId, selectedUnitCode, session]);

  useEffect(() => {
    void loadUnitWorkspaceData(false);
    const onSync = () => { invalidateSystemReadCache(); void loadUnitWorkspaceData(true); };
    window.addEventListener('vtvl-unit-session-updated', onSync);
    return () => window.removeEventListener('vtvl-unit-session-updated', onSync);
  }, [loadUnitWorkspaceData]);

  const handleSelectTab = (tab: UnitWorkspaceTabKey) => {
    setActiveTab(tab);
    syncContextQueryParams({ tab, unitCode: selectedUnitCode, workbookId: canonicalWbId }, 'push');
    window.dispatchEvent(new CustomEvent('vtvl-unit-tab-changed', { detail: { tab } }));
    if (tab === 'check' || tab === 'history' || tab === 'overview') {
      void loadUnitWorkspaceData();
    }
  };

  const handleUnitChange = (nextUnit: string) => {
    const safe = resolveSafeUnitCode(session, nextUnit);
    setSelectedUnitCode(safe);
    persistUnitContextSelection(safe);
    syncContextQueryParams({ tab: activeTab, unitCode: safe, workbookId: getCanonicalWorkbookId(safe) }, 'push');
  };

  const headerActionControls = (
    <div className="flex flex-wrap items-center gap-2">
      {isAdmin ? (
        <div className="flex items-center gap-2">
          <label htmlFor="unit-workspace-select" className="text-xs font-semibold text-[#20446c] whitespace-nowrap">Đơn vị:</label>
          <select
            id="unit-workspace-select"
            aria-label="Chọn đơn vị để xem hồ sơ"
            value={selectedUnitCode}
            onChange={(e) => handleUnitChange(e.target.value)}
            className="h-9 px-3 rounded-[8px] border border-[#cbd5e1] bg-white text-xs font-semibold text-[#004776] max-w-[240px]"
          >
            {activeUnits.map((u) => (
              <option key={u.code} value={u.code}>[{u.code}] {u.nameVi}</option>
            ))}
          </select>
        </div>
      ) : (
        <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[8px] border border-[#cbd5e1] bg-[#f8fafc] text-xs font-semibold text-[#004776] max-w-[260px] truncate" title={`[${activeUnit.code}] ${activeUnit.nameVi}`}>
          <Building2 className="w-3.5 h-3.5 text-[#006cee] shrink-0" />
          <span className="truncate">[{activeUnit.code}] {activeUnit.nameVi}</span>
        </span>
      )}
      <Link href={`/bang-tinh?unit=${encodeURIComponent(selectedUnitCode)}`} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[8px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] whitespace-nowrap">
        <ExternalLink className="w-3.5 h-3.5 text-[#006cee]" /><span>Mở bảng tính toàn trang</span>
      </Link>
    </div>
  );

  return (
    <div className="w-full px-3.5 sm:px-5 lg:px-6 py-4 sm:py-5 space-y-4 print:p-0 print:m-0 print:max-w-none print:space-y-0">
      <PageHeaderActions>{headerActionControls}</PageHeaderActions>

      <header className="flex lg:hidden flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e2e8f0] pb-3 print:hidden">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#006cee]">
            <Building2 className="w-4 h-4" />
            <span>Hồ sơ Vị trí việc làm theo đơn vị</span>
          </div>
          <h1 className="page-title text-[#0072BC]">Hồ sơ &amp; nghiệp vụ đơn vị [{activeUnit.code}]</h1>
        </div>
        {headerActionControls}
      </header>

      <div className="sm:hidden print:hidden">
        <label htmlFor="unit-workspace-mobile-tab" className="block text-xs font-semibold text-[#20446c] mb-1">Phân hệ hồ sơ đơn vị</label>
        <select
          id="unit-workspace-mobile-tab"
          aria-label="Chọn phân hệ hồ sơ đơn vị"
          value={effectiveTab}
          onChange={(e) => handleSelectTab(parseTab(e.target.value))}
          className="w-full min-h-[44px] px-3 rounded-[10px] border border-[#cbd5e1] bg-white text-sm font-bold text-[#004776]"
        >
          {visibleTabs.map((t) => (<option key={t.key} value={t.key}>{t.label}</option>))}
        </select>
      </div>

      <nav role="tablist" aria-label="Phân hệ hồ sơ đơn vị" className="hidden sm:flex md:sticky md:top-16 z-[18] bg-[#f8fbff]/95 backdrop-blur-xs items-center gap-1 border-b border-[#e2e8f0] overflow-x-auto no-scrollbar print:hidden">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = effectiveTab === t.key;
          return (
            <button key={t.key} type="button" role="tab" aria-selected={active} onClick={() => handleSelectTab(t.key)} className={`inline-flex items-center gap-1.5 h-10 px-3.5 text-xs sm:text-[13px] border-b-[1.8px] whitespace-nowrap cursor-pointer transition-colors ${active ? 'border-[#FD8C73] text-[#004776] font-semibold' : 'border-transparent text-[#476885] hover:text-[#004776]'}`}>
              <Icon className="w-4 h-4 shrink-0" /><span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {effectiveTab === 'overview' && (
        <>
          <WorkbookReviewProgressStepper unitCode={activeUnit.code} unitNameVi={activeUnit.nameVi} status={summary?.reviewStatus} statusLabel={summary?.reviewStatusLabel} submittedBy={summary?.submittedBy} submittedByName={summary?.submittedByName} submittedAt={summary?.submittedAt} submittedRevision={summary?.submittedRevision} submissionCount={summary?.submissionCount} reviewerEmail={summary?.reviewerEmail} reviewerName={summary?.reviewerName} reviewedAt={summary?.reviewedAt} reviewNote={summary?.reviewNote} submissionLogs={reviewMeta?.submissionLogs} loading={loading} onOpenHistory={() => handleSelectTab('history')} />
          <UnitProfileOverviewPanel unitCode={activeUnit.code} unitNameVi={activeUnit.nameVi} groupLabel={groupLabel} summary={summary} loading={loading} error={error} recentEvents={recentEvents} workbookData={workbookData} onSelectTab={(t) => handleSelectTab(t)} />
        </>
      )}

      {activeTab === 'workbook' && (
        <ExcelWorkbookViewer initialUnitCode={selectedUnitCode} requestedUnitCode={selectedUnitCode} initialSheet={sheetParam} hideUnitSelector={true} />
      )}
      {activeTab === 'tickets' && (
        <UnitWorkspaceTicketsPanel unitCode={selectedUnitCode} unitNameVi={activeUnit.nameVi} tickets={unitTickets} loading={loading} session={session || getCurrentOperatorSession()} onRefresh={() => { invalidateSystemReadCache(); void loadUnitWorkspaceData(true); }} />
      )}
      {activeTab === 'org-tree' && (
        <UnitOrgTreeModal isOpen={true} inline={true} hideUnitSelector={true} onClose={() => handleSelectTab('overview')} defaultUnitCode={selectedUnitCode} workbookData={workbookData} />
      )}
      {activeTab === 'workforce-chart' && (
        <WorkforceStructureChartModal isOpen={true} inline={true} onClose={() => handleSelectTab('overview')} unitCode={selectedUnitCode} unitNameVi={activeUnit.nameVi} c1Rows={workbookData?.C1 || []} d2Rows={workbookData?.D2 || []} onSelectSheet={(sh) => { setSheetParam(sh); handleSelectTab('workbook'); }} />
      )}
      {activeTab === 'history' && (
        <UnitWorkbookHistoryPanel unitCode={selectedUnitCode} workbookId={canonicalWbId} userRole={userRole} allowRollback={userRole !== 'staff'} onRestored={() => { invalidateSystemReadCache(); void loadUnitWorkspaceData(true); }} />
      )}
      {effectiveTab === 'check' && (
        <div className="space-y-4">
          <WorkbookReviewProgressStepper unitCode={activeUnit.code} unitNameVi={activeUnit.nameVi} status={summary?.reviewStatus} statusLabel={summary?.reviewStatusLabel} submittedBy={summary?.submittedBy} submittedByName={summary?.submittedByName} submittedAt={summary?.submittedAt} submittedRevision={summary?.submittedRevision} submissionCount={summary?.submissionCount} reviewerEmail={summary?.reviewerEmail} reviewerName={summary?.reviewerName} reviewedAt={summary?.reviewedAt} reviewNote={summary?.reviewNote} submissionLogs={reviewMeta?.submissionLogs} loading={loading} onOpenHistory={() => handleSelectTab('history')} />
          <UnitWorkbookCheckPanel unitCode={activeUnit.code} workbookId={canonicalWbId} revision={liveWorkbookRev ?? summary?.workbookRevision} mode="unit" userRole={userRole} reviewStatusLabel={summary?.reviewStatusLabel} isSubmissionLocked={Boolean(reviewMeta?.isLocked)} onSubmittedToTcns={() => { invalidateSystemReadCache(); void loadUnitWorkspaceData(true); }} onRevisionSynced={(rev) => { setLiveWorkbookRev(rev); setSummary((prev) => (prev ? { ...prev, workbookRevision: rev } : prev)); }} />
        </div>
      )}
      {effectiveTab === 'feedback' && isAdmin && workbookData && (
        <AdminFeedbackLetterCard unitCode={activeUnit.code} unitNameVi={activeUnit.nameVi} revision={liveWorkbookRev ?? summary?.workbookRevision} workbookData={workbookData} />
      )}
    </div>
  );
}
