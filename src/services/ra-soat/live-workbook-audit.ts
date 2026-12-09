import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { recalculateGridFormulas } from '@/components/excel-grid/excel-grid-formulas';
import { buildWorkbookAuthHeaders } from '@/components/excel-grid/workbook-sync-queue';
import { validateWorkbookData } from '@/services/validation/vtvl-data-quality-checker';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { evaluatePreSubmitCriteriaFromWorkbook } from '@/services/ra-soat/evaluate-pre-submit-criteria';
import { fetchProductCatalogClient } from '@/services/products/product-catalog-client';
import { buildProductCatalogIndex } from '@/services/products/product-catalog-matcher';
import { AuditIssue, AuditReportResult, AuditSheetCode, HcmuteUnit } from '@/types/vtvl';

export type LiveWorkbookAuditOutcome =
  | { ok: true; report: AuditReportResult; revision: number }
  | { ok: false; error: string; notInitialized?: boolean };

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

  if (remoteRev === null && (!localData || (localRev ?? 0) <= 0)) {
    return {
      ok: false,
      notInitialized: true,
      error: 'Đơn vị chưa có phiên bảng tính để kiểm tra.'
    };
  }

  let chosenData: Record<ExcelSheetKey, GenericGridRow[]> | null = null;
  let chosenRev = 0;

  if (typeof opts.expectedRevision === 'number') {
    if (opts.expectedRevision <= 0 && remoteRev === null) {
      return {
        ok: false,
        notInitialized: true,
        error: 'Đơn vị chưa có phiên bảng tính để kiểm tra.'
      };
    }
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
  } else if (localData && (localRev ?? 0) > 0) {
    chosenData = localData;
    chosenRev = localRev ?? 0;
  }

  if (!chosenData || chosenRev <= 0) {
    return {
      ok: false,
      notInitialized: chosenRev <= 0 && remoteRev === null,
      error: chosenRev <= 0 && remoteRev === null
        ? 'Đơn vị chưa có phiên bảng tính để kiểm tra.'
        : 'Không tìm thấy dữ liệu kiểm tra cho phiên hiện tại.'
    };
  }

  const normalizedData = recalculateGridFormulas(chosenData, opts.unit.code, opts.unit.nameVi);
  const productIndex = buildProductCatalogIndex(await fetchProductCatalogClient().catch(() => []));
  const validation = validateWorkbookData(normalizedData, opts.unit.code, opts.unit.nameVi, { productIndex });
  const fileName = `BangTinh_Live_${uc}_v${chosenRev}.xlsx`;

  const seenKeys = new Set<string>();
  const issues: AuditIssue[] = [];
  for (const item of validation.issues) {
    const dedupeKey = `${item.sheetKey}::${item.cellRef}::${item.ruleId}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    issues.push({
      id: item.id,
      ruleId: item.ruleId,
      fileName,
      unitCode: opts.unit.code,
      sheet: mapSheetKeyToAuditCode(item.sheetKey),
      cellRef: item.cellRef,
      rowId: item.rowId,
      field: item.field,
      severity: item.severity,
      title: item.title,
      currentValue: item.currentValue,
      suggestion: item.suggestion
    });
  }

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
    templateFeedbackItems: [],
    criteriaEvaluations: evaluatePreSubmitCriteriaFromWorkbook(normalizedData, issues)
  };

  return { ok: true, report, revision: chosenRev };
}

export async function applyQuickFixToLiveWorkbook(opts: {
  unit: HcmuteUnit;
  canonicalWbId: string;
  sheet: AuditSheetCode;
  rowId: string;
  field: string;
  value: string;
}): Promise<{ ok: true; revision?: number } | { ok: false; error: string }> {
  const uc = opts.unit.code.toUpperCase();
  const sheetKey = (opts.sheet === 'DM' ? 'DM_SP' : opts.sheet) as ExcelSheetKey;
  const op = getCurrentOperatorSession();
  let currentData: Record<ExcelSheetKey, GenericGridRow[]> | null = null;
  let currentRev = 0;

  try {
    const res = await fetch(`/api/workbooks/${encodeURIComponent(opts.canonicalWbId)}`, {
      headers: buildWorkbookAuthHeaders(op),
      cache: 'no-store'
    });
    if (res.ok) {
      const json = (await res.json()) as { revision?: number; data?: Record<ExcelSheetKey, GenericGridRow[]>; workbook?: { revision?: number; data?: Record<ExcelSheetKey, GenericGridRow[]> } };
      const wb = json.workbook ?? json;
      if (wb?.data) currentData = wb.data;
      if (typeof wb?.revision === 'number') currentRev = wb.revision;
    }
  } catch { /* fallback to localStorage */ }

  if (!currentData && typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(`hcmute_vtvl_grid_${uc}`);
      if (raw) currentData = JSON.parse(raw) as Record<ExcelSheetKey, GenericGridRow[]>;
      const revRaw = localStorage.getItem(`hcmute_vtvl_grid_rev_${uc}`);
      if (revRaw && !Number.isNaN(Number(revRaw))) currentRev = Number(revRaw);
    } catch { /* ignore */ }
  }

  if (!currentData) return { ok: false, error: 'Không tìm thấy dữ liệu kiểm tra cho phiên hiện tại.' };

  const numericFields = new Set(['deNghiDieuChinh', 'bienCheGiao', 'nguoiCanBoTri']);
  const trimmed = opts.value.trim();
  const parsedValue: string | number = numericFields.has(opts.field)
    ? (trimmed === '' ? '' : Number(trimmed))
    : opts.value;

  if (numericFields.has(opts.field) && trimmed !== '' && Number.isNaN(Number(trimmed))) {
    return { ok: false, error: 'Vui lòng nhập số hợp lệ (ví dụ: 0, 1, -1).' };
  }

  const nextRows = (currentData[sheetKey] || []).map((r) =>
    r.id === opts.rowId ? { ...r, [opts.field]: parsedValue } : r
  );
  const nextData = recalculateGridFormulas({ ...currentData, [sheetKey]: nextRows }, opts.unit.code, opts.unit.nameVi);

  try {
    const putRes = await fetch(`/api/workbooks/${encodeURIComponent(opts.canonicalWbId)}`, {
      method: 'PUT',
      headers: buildWorkbookAuthHeaders(op, true),
      body: JSON.stringify({
        unitCode: opts.unit.code,
        unitNameVi: opts.unit.nameVi,
        expectedRevision: currentRev || undefined,
        data: nextData
      })
    });
    const putJson = await putRes.json().catch(() => null);
    if (!putRes.ok) {
      return { ok: false, error: putJson?.error || 'Không thể lưu thay đổi lên máy chủ.' };
    }
    const nextRev = typeof putJson?.revision === 'number' ? putJson.revision : currentRev + 1;
    if (typeof window !== 'undefined') {
      localStorage.setItem(`hcmute_vtvl_grid_${uc}`, JSON.stringify(nextData));
      localStorage.setItem(`hcmute_vtvl_grid_rev_${uc}`, String(nextRev));
    }
    return { ok: true, revision: nextRev };
  } catch {
    return { ok: false, error: 'Lỗi kết nối máy chủ khi lưu dữ liệu.' };
  }
}
