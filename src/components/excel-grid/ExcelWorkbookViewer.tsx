'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Eye } from 'lucide-react';
import { useExcelGridState } from './excel-grid-state';
import { EXCEL_SHEET_METAS } from './excel-sheet-metas';
import { ExcelSheetTabs } from './ExcelSheetTabs';
import { ExcelTableRenderer } from './ExcelTableRenderer';
import { ScientificWorkspaceCard } from './ScientificWorkspaceCard';
import { GuidanceDrawerModal } from './GuidanceDrawerModal';
import { ExcelSheetKey, getStepFromSheet } from './excel-grid-types';
import { C1AdminLockModal } from './C1AdminLockModal';
import { DataQualityReportModal } from './DataQualityReportModal';
import { OperatorSessionModal } from './OperatorSessionModal';
import { WorkforceStructureChartModal } from './WorkforceStructureChartModal';
import { UnitOrgTreeModal } from '@/components/admin/UnitOrgTreeModal';
import { MobileStickyActionBar } from './MobileStickyActionBar';
import { useOperatorSession } from './useOperatorSession';
import { useA1ExcelWorkflow } from './useA1ExcelWorkflow';
import { D2YearlySummaryPanel } from './D2YearlySummaryPanel';
import { ExcelSheetImportModals, renderSheetToolbarActions } from './ExcelSheetImportHost';
import { validateWorkbookData } from '@/services/validation';
import { findHcmuteUnit } from '@/configs/hcmute-units';
import { syncContextQueryParams } from '@/services/context/workbook-context';
import { shouldApplyRemoteWorkbook, persistUnitGridCache } from './workbook-sync-queue';
import { useSystemReadOnly } from '@/services/context/use-system-readonly';
interface ExcelWorkbookViewerProps {
  initialUnitCode?: string; requestedUnitCode?: string; initialSheet?: ExcelSheetKey; hideUnitSelector?: boolean; targetRowId?: string; targetField?: string;
}
export function ExcelWorkbookViewer({ initialUnitCode = 'TCNS', requestedUnitCode, initialSheet, hideUnitSelector = false, targetRowId, targetField }: ExcelWorkbookViewerProps) {
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [showQualityModal, setShowQualityModal] = useState(false);
  const [showGuidanceModal, setShowGuidanceModal] = useState(false);
  const [showChartModal, setShowChartModal] = useState(false);
  const [showOrgTreeModal, setShowOrgTreeModal] = useState(false);
  const [showD1Import, setShowD1Import] = useState(false);
  const [showEvalImport, setShowEvalImport] = useState(false);
  const [dirtySheets, setDirtySheets] = useState<Set<ExcelSheetKey>>(new Set());
  const markSheetDirty = (sheetKey: ExcelSheetKey) => setDirtySheets((p) => (p.has(sheetKey) ? p : new Set(p).add(sheetKey)));
  const clearSheetDirty = (sheetKey: ExcelSheetKey) => setDirtySheets((p) => { if (!p.has(sheetKey)) return p; const n = new Set(p); n.delete(sheetKey); return n; });
  const {
    session, isModalOpen, touchedCells, currentRevision, syncStatus, dataSource, remoteWorkbook, staleClientDetected, setStaleClientDetected,
    apiError, lastSyncedAt, markCellTouched, submitSession, updateSessionUnit, reloadLatestFromServer, forceOverwriteConflict, switchSession, closeModal, persistDataForSession
  } = useOperatorSession(requestedUnitCode);

  const lastRemoteHandledRef = useRef<string>('');
  const lastAutoSyncedSnapshotRef = useRef<string>('');
  const lastRequestedUnitRef = useRef<string | null>(null);
  const didApplyRoleSheetRef = useRef<boolean>(false);
  const isAdmin = session?.role === 'admin';

  const {
    unitCode, currentUnit, orderMode, setOrderMode, currentSheetOrder, activeSheet, activeSheetIndex, data, lastSaved, lastSavedSheet,
    isExporting, dynamicOptionsMap, isC1Unlocked, unlockC1, handleUnitChange: gridHandleUnitChange, handleLoadTcnsData, restoreWorkbookData,
    loadRecommendedVtvls, setActiveSheet, updateCell, addRow, splitRow, moveRow, sortA1ByCode, restoreDeletedRow, deleteRow, saveSheetData, confirmSheetSaved, exportFullWorkbook, exportHd07ComparisonWorkbook, goToNextSheet, goToPrevSheet
  } = useExcelGridState(requestedUnitCode || session?.unitCode || initialUnitCode, isAdmin, initialSheet, Boolean(requestedUnitCode));

  useEffect(() => {
    if (!session) return;
    if (session.role !== 'admin') {
      if (session.unitCode && session.unitCode.toUpperCase() !== unitCode.toUpperCase()) gridHandleUnitChange(session.unitCode);
      return;
    }
    if (requestedUnitCode) {
      const reqCode = findHcmuteUnit(requestedUnitCode).code;
      const reqUpper = reqCode.toUpperCase();
      if (lastRequestedUnitRef.current !== reqUpper) {
        lastRequestedUnitRef.current = reqUpper;
        lastRemoteHandledRef.current = '';
        setDirtySheets(new Set());
        if (unitCode.toUpperCase() !== reqUpper) gridHandleUnitChange(reqCode);
        updateSessionUnit(reqCode);
      }
    } else if (!lastRequestedUnitRef.current && session.unitCode) {
      const sesUpper = session.unitCode.toUpperCase();
      lastRequestedUnitRef.current = sesUpper;
      if (unitCode.toUpperCase() !== sesUpper) gridHandleUnitChange(session.unitCode);
    }
  }, [session, requestedUnitCode, unitCode, gridHandleUnitChange, updateSessionUnit]);

  useEffect(() => {
    if (!initialSheet && session?.role === 'staff' && !didApplyRoleSheetRef.current) {
      didApplyRoleSheetRef.current = true;
      setActiveSheet('A2');
    }
  }, [initialSheet, session?.role, setActiveSheet]);

  const activeMeta = EXCEL_SHEET_METAS[activeSheet];
  const activeRows = data[activeSheet] || [];
  const { readOnly: isSystemReadOnly, locks: systemLocks } = useSystemReadOnly();
  const isWorkbookLocked = ['submitted', 'reviewed', 'approved', 'archived'].includes(remoteWorkbook?.status || '');
  const isSheetLockedByAdmin = !isAdmin && Boolean((systemLocks.lockedSheets as Record<string, boolean>)[activeSheet]);
  const isReadOnlyViewer = session?.role === 'staff' || isWorkbookLocked || (isSystemReadOnly && !isAdmin) || isSheetLockedByAdmin;
  const effectiveC1Unlocked = !isWorkbookLocked && (isC1Unlocked || session?.role === 'admin' || session?.role === 'unit_leader');

  const a1Flow = useA1ExcelWorkflow({ unitCode, unitNameVi: currentUnit.nameVi, data, isReadOnly: isReadOnlyViewer, restoreWorkbookData, persistDataForSession });
  const { checkSheetBeforeSave, isSheetValidForAutoSave, syncWorkbookBaseline, clearCellError } = a1Flow;

  const handleSave = useCallback((): boolean => {
    if (isReadOnlyViewer) return false;
    if (!checkSheetBeforeSave(activeSheet, data[activeSheet] || [], true)) return false;
    const synced = saveSheetData(activeSheet, false);
    lastAutoSyncedSnapshotRef.current = `${unitCode}:${JSON.stringify(synced)}`;
    void persistDataForSession(synced, true, unitCode).then((ok) => {
      if (ok) {
        confirmSheetSaved(activeSheet);
        clearSheetDirty(activeSheet);
        syncWorkbookBaseline(synced);
      } else {
        lastAutoSyncedSnapshotRef.current = '';
      }
    });
    return true;
  }, [isReadOnlyViewer, activeSheet, data, saveSheetData, confirmSheetSaved, persistDataForSession, unitCode, checkSheetBeforeSave, syncWorkbookBaseline]);

  useEffect(() => {
    if (isReadOnlyViewer || dirtySheets.size === 0 || staleClientDetected) return;
    if (!isSheetValidForAutoSave(activeSheet, data[activeSheet] || [])) return;
    const snapKey = `${unitCode}:${JSON.stringify(data)}`;
    if (snapKey === lastAutoSyncedSnapshotRef.current) return;
    lastAutoSyncedSnapshotRef.current = snapKey;
    const targetSheet = activeSheet;
    void persistDataForSession(data, false, unitCode).then((ok) => {
      if (ok) {
        confirmSheetSaved(targetSheet);
        clearSheetDirty(targetSheet);
        syncWorkbookBaseline(data);
      }
    });
  }, [dirtySheets, activeSheet, data, unitCode, isReadOnlyViewer, staleClientDetected, persistDataForSession, isSheetValidForAutoSave, confirmSheetSaved, syncWorkbookBaseline]);

  useEffect(() => {
    if (isReadOnlyViewer) return;
    const hasPending = dirtySheets.size > 0 || syncStatus === 'saving' || syncStatus === 'unsaved';
    if (!hasPending) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirtySheets.size, syncStatus, isReadOnlyViewer]);

  useEffect(() => {
    if (!remoteWorkbook || remoteWorkbook.unitCode.toUpperCase() !== unitCode.toUpperCase()) return;
    const key = `${unitCode}:${remoteWorkbook.revision}:${remoteWorkbook.syncToken || 0}`;
    if (lastRemoteHandledRef.current === key) return;
    const ucUpper = unitCode.toUpperCase();
    const gridKey = `hcmute_vtvl_grid_${ucUpper}`;
    const revKey = `hcmute_vtvl_grid_rev_${ucUpper}`;
    let hasLocalGrid = false;
    let savedRev = 0;
    try {
      hasLocalGrid = Boolean(typeof window !== 'undefined' && localStorage.getItem(gridKey));
      savedRev = typeof window !== 'undefined' ? Number(localStorage.getItem(revKey) || 0) : 0;
    } catch { /* ignore */ }
    const serverTicketDiff = (data.A2 || []).filter((r) => r.sourceTicketId).length !== (remoteWorkbook.data?.A2 || []).filter((r) => r.sourceTicketId).length;
    const decision = shouldApplyRemoteWorkbook({
      isReadOnlyViewer,
      hasDirtySheets: dirtySheets.size > 0,
      isSavingOrUnsaved: syncStatus === 'saving' || syncStatus === 'unsaved' || syncStatus === 'conflict',
      hasLocalGrid,
      savedRev,
      remoteRev: remoteWorkbook.revision,
      serverTicketDiff,
      forceReload: Boolean(remoteWorkbook.syncToken)
    });

    if (decision === 'mark_stale') {
      setStaleClientDetected(true);
      return;
    }
    lastRemoteHandledRef.current = key;
    if (decision === 'apply') {
      lastAutoSyncedSnapshotRef.current = `${unitCode}:${JSON.stringify(remoteWorkbook.data)}`;
      restoreWorkbookData(remoteWorkbook.data, unitCode);
      syncWorkbookBaseline(remoteWorkbook.data);
      persistUnitGridCache(ucUpper, remoteWorkbook.data, remoteWorkbook.revision);
      setDirtySheets(new Set());
      setStaleClientDetected(false);
    }
  }, [remoteWorkbook, unitCode, dirtySheets.size, syncStatus, isReadOnlyViewer, data.A2, restoreWorkbookData, syncWorkbookBaseline, setStaleClientDetected]);

  const handleSaveAndNext = useCallback(() => { if (handleSave()) goToNextSheet(); }, [handleSave, goToNextSheet]);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); handleSave(); } };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave]);

  const handleSelectSheetSafe = (targetKey: ExcelSheetKey) => {
    if (dirtySheets.has(activeSheet) && !handleSave()) return;
    setActiveSheet(targetKey);
    if (typeof window !== 'undefined' && (window.location.pathname === '/bang-tinh' || window.location.pathname === '/nghiep-vu-don-vi')) {
      syncContextQueryParams(window.location.pathname === '/bang-tinh' ? { unit: unitCode, sheet: targetKey } : { sheet: targetKey }, 'replace');
    }
  };

  const qualityReport = useMemo(() => {
    return validateWorkbookData(data, unitCode, currentUnit.nameVi);
  }, [data, unitCode, currentUnit.nameVi]);

  return (
    <div className="w-full max-w-full min-w-0 bg-white border border-[var(--border)] rounded-xl flex flex-col">
      <ScientificWorkspaceCard
        activeSheet={activeSheet} currentUnit={currentUnit} unitCode={unitCode} activeStep={getStepFromSheet(activeSheet)}
        activeSheetIndex={activeSheetIndex} totalSheets={currentSheetOrder.length} rowsCount={activeRows.length}
        isDirty={dirtySheets.has(activeSheet)} qualityReport={qualityReport} session={session} revision={currentRevision}
        syncStatus={syncStatus} dataSource={dataSource} apiError={apiError} lastSyncedAt={lastSyncedAt}
        orderMode={orderMode} canNext={activeSheetIndex < currentSheetOrder.length - 1} isExporting={isExporting}
        isC1Unlocked={effectiveC1Unlocked} hideUnitSelector={hideUnitSelector} onSelectSheet={handleSelectSheetSafe}
        onUnitChange={(u) => { lastRequestedUnitRef.current = u.toUpperCase(); gridHandleUnitChange(u); updateSessionUnit(u); setDirtySheets(new Set()); if (typeof window !== 'undefined' && window.location.pathname === '/bang-tinh') syncContextQueryParams({ unit: u.toUpperCase(), sheet: activeSheet }, 'replace'); }}
        onSwitchSession={switchSession} onSaveNow={handleSave} onToggleOrderMode={setOrderMode}
        onOpenGuidance={() => setShowGuidanceModal(true)} onOpenQualityModal={() => setShowQualityModal(true)}
        onOpenChartModal={() => setShowChartModal(true)} onOpenOrgTreeModal={() => setShowOrgTreeModal(true)}
        onSaveSheet={handleSave} onSaveAndNext={handleSaveAndNext} onExportWorkbook={exportFullWorkbook} onExportHd07Comparison={exportHd07ComparisonWorkbook}
        onLoadTcnsData={() => { if (!isReadOnlyViewer) { markSheetDirty('C1'); handleLoadTcnsData(); } }}
        onLoadRecommendedVtvls={() => { if (!isReadOnlyViewer) { markSheetDirty('C1'); loadRecommendedVtvls(); } }}
        onOpenEvalImportModal={!isReadOnlyViewer ? () => setShowEvalImport(true) : undefined}
        onOpenUnlockModal={() => setShowUnlockModal(true)}
      />
      <ExcelSheetTabs activeSheet={activeSheet} sheetOrder={currentSheetOrder} orderMode={orderMode} dirtySheets={dirtySheets} onSelectSheet={handleSelectSheetSafe} onPrev={goToPrevSheet} onNext={goToNextSheet} canPrev={activeSheetIndex > 0} canNext={activeSheetIndex < currentSheetOrder.length - 1} />

      {/* 4. BANNER CẢNH BÁO CACHE CŨ / LỖI A1 / CHỈ XEM / LƯỚI DỮ LIỆU */}
      {staleClientDetected && !isReadOnlyViewer && (
        <div className="px-4 py-2.5 border-b border-[#f8b4af] bg-[#fdeceb] flex flex-wrap items-center justify-between gap-2 text-xs text-[#004776]">
          <span className="font-semibold">Phát hiện phiên bản máy chủ đã thay đổi. Dữ liệu bạn đang nhập vẫn được giữ an toàn — hãy chọn tải bản mới hoặc lưu đè bản đang soạn.</span>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => { import('@/services/storage/indexeddb-storage').then((m) => m.downloadStaleDraftJson(unitCode, data, currentRevision)); }} className="px-3 py-1 rounded-lg border border-[#004776]/30 bg-white hover:bg-[#f4f7fb] text-[#004776] font-semibold cursor-pointer whitespace-nowrap">Tải bản nháp cũ (.json)</button>
            <button type="button" onClick={() => { if (!checkSheetBeforeSave(activeSheet, data[activeSheet] || [], true)) return; void forceOverwriteConflict(data, unitCode).then((ok) => { if (ok) { setDirtySheets(new Set()); syncWorkbookBaseline(data); } }); }} className="px-3 py-1 rounded-lg border border-[#006cee]/40 bg-[#eef5ff] hover:bg-[#dcebff] text-[#004776] font-semibold cursor-pointer whitespace-nowrap">Lưu bản đang soạn</button>
            <button type="button" onClick={() => { lastRemoteHandledRef.current = ''; setDirtySheets(new Set()); void reloadLatestFromServer(unitCode); }} className="px-3 py-1 rounded-lg bg-[#006cee] hover:bg-[#0058c4] text-white font-semibold cursor-pointer whitespace-nowrap">Tải lại dữ liệu máy chủ</button>
          </div>
        </div>
      )}
      {a1Flow.validationBanner && (
        <div role="alert" className="px-4 py-2.5 border-b border-[#f8b4af] bg-[#fdeceb] text-xs font-semibold text-[#b42318]">{a1Flow.validationBanner}</div>
      )}
      {apiError && !staleClientDetected && (
        <div role="alert" className="px-4 py-2.5 border-b border-[#f8b4af] bg-[#fdeceb] flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#b42318]">
          <span>Chưa lưu được lên máy chủ: {apiError.message} — vui lòng kiểm tra lại trước khi tải lại trang.</span>
          {apiError.retryable && <button type="button" onClick={handleSave} className="px-3 py-1 rounded-lg bg-[#006cee] hover:bg-[#0058c4] text-white font-semibold cursor-pointer whitespace-nowrap">Thử lưu lại</button>}
        </div>
      )}
      {isReadOnlyViewer && (
        <div className="px-4 py-2.5 border-b border-amber-200 bg-amber-50 flex items-center gap-2 text-xs font-semibold text-amber-900">
          <Eye className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{isSystemReadOnly && !isAdmin ? 'Hệ thống đang bật chế độ chỉ đọc (Read-only) — chỉ Quản trị viên mới có quyền chỉnh sửa' : isSheetLockedByAdmin ? 'Biểu này đang được Phòng Tổ chức – Nhân sự khóa chỉnh sửa — chế độ chỉ xem' : isWorkbookLocked ? 'Hồ sơ đơn vị đã khóa (Đã nộp / Đã phê duyệt) — chế độ chỉ xem' : 'Chế độ chỉ xem (Cán bộ – Giảng viên)'}</span>
        </div>
      )}

      <ExcelTableRenderer
        key={`${unitCode.toUpperCase()}-${activeSheet}`}
        meta={activeMeta} rows={activeRows} dynamicOptionsMap={dynamicOptionsMap} lastSaved={lastSaved} lastSavedSheet={lastSavedSheet}
        isC1Unlocked={effectiveC1Unlocked} isReadOnly={isReadOnlyViewer} touchedCells={touchedCells}
        cellErrors={a1Flow.cellErrors} targetRowId={targetRowId} targetField={targetField}
        a1Actions={renderSheetToolbarActions({
          activeSheet, unitCode, unitNameVi: currentUnit.nameVi, data, isReadOnlyViewer, isC1Unlocked: effectiveC1Unlocked,
          onDownloadA1Template: a1Flow.handleDownloadA1Template, onExportA1: a1Flow.handleExportA1,
          onOpenA1Import: () => a1Flow.setShowA1ImportModal(true),
          onSortA1: () => { if (!isReadOnlyViewer) { markSheetDirty('A1'); sortA1ByCode(); } },
          onOpenD1Import: () => setShowD1Import(true),
          onOpenEvalImport: () => setShowEvalImport(true)
        })}
        onCellTouch={markCellTouched}
        onCellChange={(rowId, field, val) => { if (isReadOnlyViewer) return; const key = `${rowId}_${field}`; markCellTouched(key); clearCellError(key); markSheetDirty(activeSheet); updateCell(activeSheet, rowId, field, val); }}
        onAddRow={!isReadOnlyViewer ? () => { markSheetDirty(activeSheet); addRow(activeSheet); } : undefined}
        onSplitRow={(rowId) => { if (isReadOnlyViewer) return; markSheetDirty(activeSheet); splitRow(activeSheet, rowId); }}
        onMoveRow={(rowId, dir) => { if (isReadOnlyViewer) return; if (moveRow(activeSheet, rowId, dir)) markSheetDirty(activeSheet); }}
        onRestoreRow={(row, index) => { if (isReadOnlyViewer) return; restoreDeletedRow(activeSheet, row, index); markSheetDirty(activeSheet); }}
        onDeleteRow={(rowId) => { if (isReadOnlyViewer) return false; const ok = deleteRow(activeSheet, rowId); if (ok) markSheetDirty(activeSheet); return ok; }}
        onSaveSheet={handleSave} onSaveAndNext={handleSaveAndNext} canNext={activeSheetIndex < currentSheetOrder.length - 1}
      />
      {activeSheet === 'D2' && <D2YearlySummaryPanel rows={activeRows} c1Rows={data.C1 || []} />}

      <GuidanceDrawerModal isOpen={showGuidanceModal} onClose={() => setShowGuidanceModal(false)} meta={activeMeta} />
      <C1AdminLockModal isOpen={showUnlockModal} onClose={() => setShowUnlockModal(false)} onUnlock={unlockC1} />
      <DataQualityReportModal isOpen={showQualityModal} onClose={() => setShowQualityModal(false)} report={qualityReport} onSelectSheet={handleSelectSheetSafe} />
      <ExcelSheetImportModals
        unitCode={unitCode} unitNameVi={currentUnit.nameVi} activeSheet={activeSheet} data={data}
        showA1ImportModal={a1Flow.showA1ImportModal} isImportingA1={a1Flow.isImportingA1}
        onCloseA1ImportModal={() => a1Flow.setShowA1ImportModal(false)} onDownloadA1Template={a1Flow.handleDownloadA1Template} onConfirmA1Import={a1Flow.handleConfirmA1Import}
        showD1Import={showD1Import} onCloseD1Import={() => setShowD1Import(false)}
        showEvalImport={showEvalImport} onCloseEvalImport={() => setShowEvalImport(false)}
        persistDataForSession={persistDataForSession} restoreWorkbookData={restoreWorkbookData} syncWorkbookBaseline={syncWorkbookBaseline}
      />
      {a1Flow.feedbackToast && (
        <div role="status" className={`fixed bottom-5 right-5 z-[110] max-w-md rounded-xl border px-4 py-3 shadow-lg text-xs flex items-start justify-between gap-3 ${a1Flow.feedbackToast.kind === 'error' ? 'bg-[#fdeceb] border-[#f8b4af] text-[#b42318]' : a1Flow.feedbackToast.kind === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-[#eef5ff] border-[#bfe0fa] text-[#004776]'}`}>
          <div className="space-y-0.5"><div className="font-bold">{a1Flow.feedbackToast.title}</div>{a1Flow.feedbackToast.detail && <div className="opacity-90">{a1Flow.feedbackToast.detail}</div>}</div>
          <button type="button" onClick={a1Flow.dismissToast} aria-label="Đóng thông báo" className="font-bold opacity-70 hover:opacity-100 cursor-pointer shrink-0">✕</button>
        </div>
      )}
      <WorkforceStructureChartModal isOpen={showChartModal} onClose={() => setShowChartModal(false)} unitCode={unitCode} unitNameVi={currentUnit.nameVi} c1Rows={data.C1 || []} d2Rows={data.D2 || []} onSelectSheet={handleSelectSheetSafe} />
      <UnitOrgTreeModal isOpen={showOrgTreeModal} onClose={() => setShowOrgTreeModal(false)} defaultUnitCode={unitCode} workbookData={data} hideUnitSelector={hideUnitSelector} />
      <OperatorSessionModal
        isOpen={isModalOpen} currentSession={session} defaultUnitCode={unitCode} onClose={closeModal}
        onSubmit={async (em, u, tit, wbId) => { const res = await submitSession(em, u, tit, wbId); if (res.restoredData) restoreWorkbookData(res.restoredData, u); else gridHandleUnitChange(u); setDirtySheets(new Set()); }}
      />
      <MobileStickyActionBar fixCount={qualityReport.summary.fixCount} isDirty={dirtySheets.has(activeSheet)} isSaving={syncStatus === 'saving'} isReadOnly={isReadOnlyViewer} canNext={activeSheetIndex < currentSheetOrder.length - 1} onOpenQualityModal={() => setShowQualityModal(true)} onSaveNow={handleSave} onSaveAndNext={handleSaveAndNext} />
    </div>
  );
}
