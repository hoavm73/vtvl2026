'use client';

import React, { useState } from 'react';
import { ExcelSheetKey, GenericGridRow } from './excel-grid-types';
import { A1ExcelToolbarActions } from './A1ExcelToolbarActions';
import { A1ImportModal } from './A1ImportModal';
import { D1ExcelToolbarActions } from './D1ExcelToolbarActions';
import { D1ImportModal } from './D1ImportModal';
import { EvalExcelToolbarActions } from './EvalExcelToolbarActions';
import { EvalSheetsImportModal } from './EvalSheetsImportModal';
import { downloadD1TemplateExcel, exportD1RowsToExcel } from '@/services/d1/d1-excel-service';
import {
  EVAL_IMPORT_SHEET_KEYS,
  EVAL_SHEET_LABELS,
  EvalImportSheetKey,
  downloadEvalSheetsTemplateExcel
} from '@/services/workbooks/eval-sheets-excel-service';
import { recalculateGridFormulas } from './excel-grid-formulas';
import { A1ImportPreviewResult } from '@/services/a1/a1-excel-service';
import { syncActivityToSupabase } from '@/services/storage/vtvl-sync';

export function renderSheetToolbarActions(params: {
  activeSheet: ExcelSheetKey;
  unitCode: string;
  unitNameVi: string;
  data: Record<ExcelSheetKey, GenericGridRow[]>;
  isReadOnlyViewer: boolean;
  isC1Unlocked: boolean;
  onDownloadA1Template: () => void;
  onExportA1: () => void;
  onOpenA1Import: () => void;
  onSortA1: () => void;
  onOpenD1Import: () => void;
  onOpenEvalImport: () => void;
}): React.ReactNode {
  const { activeSheet, unitCode, unitNameVi, data, isReadOnlyViewer, isC1Unlocked } = params;
  if (activeSheet === 'A1') {
    return (
      <A1ExcelToolbarActions
        canImport={!isReadOnlyViewer}
        onDownloadTemplate={params.onDownloadA1Template}
        onExportA1={params.onExportA1}
        onOpenImport={params.onOpenA1Import}
        onSortByCode={params.onSortA1}
      />
    );
  }
  if (activeSheet === 'D1') {
    return (
      <D1ExcelToolbarActions
        canImport={!isReadOnlyViewer}
        onDownloadTemplate={() => downloadD1TemplateExcel(unitCode, unitNameVi, data.C1 || [])}
        onExportD1={() => exportD1RowsToExcel(unitCode, unitNameVi, data.D1 || [])}
        onOpenImport={params.onOpenD1Import}
      />
    );
  }
  if (EVAL_IMPORT_SHEET_KEYS.includes(activeSheet as EvalImportSheetKey)) {
    const evalKey = activeSheet as EvalImportSheetKey;
    const canImport = !isReadOnlyViewer && (evalKey !== 'C1' || isC1Unlocked);
    return (
      <EvalExcelToolbarActions
        sheetKey={evalKey}
        canImport={canImport}
        onDownloadCurrentTemplate={() => downloadEvalSheetsTemplateExcel(unitCode, unitNameVi, data, evalKey)}
        onDownloadAllTemplate={() => downloadEvalSheetsTemplateExcel(unitCode, unitNameVi, data, 'ALL')}
        onOpenImport={params.onOpenEvalImport}
      />
    );
  }
  return undefined;
}

interface ExcelSheetImportModalsProps {
  unitCode: string;
  unitNameVi: string;
  activeSheet: ExcelSheetKey;
  data: Record<ExcelSheetKey, GenericGridRow[]>;
  showA1ImportModal: boolean;
  isImportingA1: boolean;
  onCloseA1ImportModal: () => void;
  onDownloadA1Template: () => void;
  onConfirmA1Import: (preview: A1ImportPreviewResult, decisions?: Record<number, 'skip' | 'add_new'>) => Promise<boolean>;
  showD1Import: boolean;
  onCloseD1Import: () => void;
  showEvalImport: boolean;
  onCloseEvalImport: () => void;
  persistDataForSession: (next: Record<ExcelSheetKey, GenericGridRow[]>, forceImmediate?: boolean, unitOverride?: string) => Promise<boolean>;
  restoreWorkbookData: (next: Record<ExcelSheetKey, GenericGridRow[]>, unitCode?: string) => void;
  syncWorkbookBaseline: (next: Partial<Record<ExcelSheetKey, GenericGridRow[]>>) => void;
}

export function ExcelSheetImportModals({
  unitCode, unitNameVi, activeSheet, data,
  showA1ImportModal, isImportingA1, onCloseA1ImportModal, onDownloadA1Template, onConfirmA1Import,
  showD1Import, onCloseD1Import, showEvalImport, onCloseEvalImport,
  persistDataForSession, restoreWorkbookData, syncWorkbookBaseline
}: ExcelSheetImportModalsProps) {
  const [isImportingD1, setIsImportingD1] = useState(false);
  const [isImportingEval, setIsImportingEval] = useState(false);

  return (
    <>
      <A1ImportModal
        isOpen={showA1ImportModal} unitCode={unitCode} unitNameVi={unitNameVi}
        existingA1={data.A1 || []} isSaving={isImportingA1}
        onClose={onCloseA1ImportModal} onDownloadTemplate={onDownloadA1Template} onConfirmImport={onConfirmA1Import}
      />
      <D1ImportModal
        isOpen={showD1Import} unitCode={unitCode} unitNameVi={unitNameVi} c1Rows={data.C1 || []} isSaving={isImportingD1}
        onClose={onCloseD1Import} onDownloadTemplate={() => downloadD1TemplateExcel(unitCode, unitNameVi, data.C1 || [])}
        onConfirmImport={async (rows, mode) => {
          setIsImportingD1(true);
          try {
            const nextWb = recalculateGridFormulas({ ...data, D1: mode === 'replace' ? rows : [...(data.D1 || []), ...rows] }, unitCode, unitNameVi);
            const ok = await persistDataForSession(nextWb, true, unitCode);
            if (ok) { restoreWorkbookData(nextWb, unitCode); syncWorkbookBaseline(nextWb); }
            return ok;
          } finally { setIsImportingD1(false); }
        }}
      />
      <EvalSheetsImportModal
        isOpen={showEvalImport} unitCode={unitCode} unitNameVi={unitNameVi}
        activeSheet={activeSheet} workbookData={data} isSaving={isImportingEval}
        onClose={onCloseEvalImport}
        onConfirmImport={async (selectedRows) => {
          setIsImportingEval(true);
          try {
            const nextWb = recalculateGridFormulas({ ...data, ...selectedRows }, unitCode, unitNameVi);
            const ok = await persistDataForSession(nextWb, true, unitCode);
            if (ok) {
              restoreWorkbookData(nextWb, unitCode);
              syncWorkbookBaseline(nextWb);
              const updatedLabels = (Object.keys(selectedRows) as EvalImportSheetKey[]).map((k) => `${EVAL_SHEET_LABELS[k]} (${selectedRows[k]?.length || 0} dòng)`).join(', ');
              void syncActivityToSupabase(unitCode, unitNameVi, 'NHẬP_EXCEL_BIỂU_C1_D2', `Nhập Excel tự động (chỉ cột nhập, hệ thống tự tính công thức): ${updatedLabels}.`);
            }
            return ok;
          } finally { setIsImportingEval(false); }
        }}
      />
    </>
  );
}
