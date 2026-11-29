import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { recalculateGridFormulas } from '@/components/excel-grid/excel-grid-formulas';
import { buildWorkbookAuthHeaders } from '@/components/excel-grid/workbook-sync-queue';
import { validateWorkbookData } from '@/services/validation/vtvl-data-quality-checker';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { AuditIssue, AuditReportResult, AuditSheetCode, HcmuteUnit } from '@/types/vtvl';

export type LiveWorkbookAuditOutcome =
  | { ok: true; report: AuditReportResult; revision: number }
  | { ok: false; error: string };

function mapSheetKeyToAuditCode(sheetKey: ExcelSheetKey): AuditSheetCode {
  if (sheetKey === 'DU_BAO') return 'DU_BAO';
  if (sheetKey === 'DM_SP') return 'DM';
  if (sheetKey === 'B2_CT') return 'B2_CT';
  return sheetKey as AuditSheetCode;
}

export async function runLiveWorkbookAudit(opts: {
  unit: HcmuteUnit;
  canonicalWbId: string;
  expectedRevision?: number;
}): Promise<LiveWorkbookAuditOutcome> {
  const uc = opts.unit.code.toUpperCase();
  let localData: Record<ExcelSheetKey, GenericGridRow[]> | null = null;
  let localRev: number | null = null;

  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(`hcmute_vtvl_grid_${uc}`);
      const revRaw = localStorage.getItem(`hcmute_vtvl_grid_rev_${uc}`);
      if (raw) localData = JSON.parse(raw) as Record<ExcelSheetKey, GenericGridRow[]>;
      if (revRaw !== null && revRaw !== '') {
        const parsedRev = Number(revRaw);
        if (!Number.isNaN(parsedRev)) localRev = parsedRev;
      }
    } catch {
      /* ignore invalid localStorage cache */
    }
  }

  let remoteData: Record<ExcelSheetKey, GenericGridRow[]> | null = null;
  let remoteRev: number | null = null;
  try {
    const op = getCurrentOperatorSession();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 10000) : null;
    try {
      const res = await fetch(`/api/workbooks/${encodeURIComponent(opts.canonicalWbId)}`, {
        headers: buildWorkbookAuthHeaders(op),
        cache: 'no-store',
        ...(controller ? { signal: controller.signal } : {})
      });
      if (res.ok) {
        const json = (await res.json()) as {
          revision?: number;
          data?: Record<ExcelSheetKey, GenericGridRow[]>;
          workbook?: { revision?: number; data?: Record<ExcelSheetKey, GenericGridRow[]> };
        };
        const wb = json.workbook ?? json;
        if (wb?.data) remoteData = wb.data;
        if (typeof wb?.revision === 'number') remoteRev = wb.revision;
      }
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  } catch {
    /* fallback to local cache if network unavailable or timed out */
  }

  let chosenData: Record<ExcelSheetKey, GenericGridRow[]> | null = null;
  let chosenRev = 0;

  if (typeof opts.expectedRevision === 'number') {
    if (localData && localRev === opts.expectedRevision) {
      chosenData = localData;
      chosenRev = localRev;
    } else if (remoteData && remoteRev === opts.expectedRevision) {
      chosenData = remoteData;
      chosenRev = remoteRev;
    } else {
      return {
        ok: false,
        error: 'Dữ liệu kiểm tra không cùng phiên với bảng tính hiện tại.'
      };
    }
  } else if (remoteData && (remoteRev ?? 0) >= (localRev ?? -1)) {
    chosenData = remoteData;
    chosenRev = remoteRev ?? 0;
  } else if (localData) {
    chosenData = localData;
    chosenRev = localRev ?? 0;
  }

  if (!chosenData) {
    return {
      ok: false,
      error: 'Không tìm thấy dữ liệu kiểm tra cho phiên hiện tại.'
    };
  }

  const normalizedData = recalculateGridFormulas(chosenData, opts.unit.code, opts.unit.nameVi);
  const validation = validateWorkbookData(normalizedData, opts.unit.code, opts.unit.nameVi);
  const fileName = `BangTinh_Live_${uc}_v${chosenRev}.xlsx`;

  const issues: AuditIssue[] = validation.issues.map((item) => ({
    id: item.id,
    ruleId: item.ruleId,
    fileName,
    unitCode: opts.unit.code,
    sheet: mapSheetKeyToAuditCode(item.sheetKey),
    cellRef: item.cellRef,
    severity: item.severity,
    title: item.title,
    currentValue: item.currentValue,
    suggestion: item.suggestion
  }));

  const fixCount = issues.filter((i) => i.severity === 'fix').length;
  const evidenceCount = issues.filter((i) => i.severity === 'evidence').length;
  const reviewCount = issues.filter((i) => i.severity === 'review').length;
  const countsBySheet: Record<string, number> = {};
  for (const iss of issues) {
    countsBySheet[iss.sheet] = (countsBySheet[iss.sheet] || 0) + 1;
  }

  const proposedFte = (normalizedData.C3 || []).reduce((acc, r) => acc + (Number(r.fteDeXuat) || 0), 0);
  const report: AuditReportResult = {
    filesCount: 1,
    totalIssues: issues.length,
    countsBySeverity: { fix: fixCount, evidence: evidenceCount, review: reviewCount },
    countsBySheet,
    unitSummaries: [
      {
        fileName,
        unitCode: opts.unit.code,
        unitName: opts.unit.nameVi,
        version: `v${chosenRev}`,
        vtvlCount: (normalizedData.C1 || []).length,
        taskCount: (normalizedData.A2 || []).length,
        staffCount: (normalizedData.D1 || []).length,
        proposedFte: Math.round(proposedFte * 100) / 100,
        fixCount,
        evidenceCount,
        reviewCount
      }
    ],
    issues,
    vtvlRecalcRows: [],
    evidenceItems: [],
    templateFeedbackItems: []
  };

  return { ok: true, report, revision: chosenRev };
}
