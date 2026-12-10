'use client';

import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { EXCEL_SHEET_METAS } from '@/components/excel-grid/excel-sheet-metas';
import { excelValue, prepareHd07RowsForExport } from './user-workbook-exporter';
import { HD07_SHEET_MAPPINGS, injectRowsIntoHd07SheetXml, resolveSheetFileMap } from './hd07-template-injector';
import {
  extractRow3Formulas,
  sanitizeB1TimeFormulaXml,
  sanitizeC1ZeroCustomHoursFormulaXml,
  sanitizeKiemTraBrokenRefsXml,
  verifySheetFormulaContinuity,
  verifySheetXmlNoExcelErrors
} from './hd07-formula-cloner';
import { appendOverflowHd07RowsXml, expandFormulaRangeBoundsXml } from './hd07-range-expander';
import type { SchoolExportUnitWorkbook } from '@/app/api/admin/workbooks/export-all/route';

function triggerDownloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * File 1: Xuất tổng hợp toàn Trường (gọn — 1 sheet Tổng hợp có công thức SUM + bộ 10 biểu & bảng phụ trợ gắn Mã/Tên đơn vị).
 */
export async function exportSchoolMasterConciseExcel(
  units: SchoolExportUnitWorkbook[],
  reportingPeriod = '01/10/2025–30/9/2026'
): Promise<string> {
  const compactDate = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const fileName = `VTVL_2026_TOAN_TRUONG_HCMUTE_${compactDate}.xlsx`;
  const wb = XLSX.utils.book_new();

  // Sheet 0: TONG_HOP_TOAN_TRUONG
  const summaryAoa: unknown[][] = [
    ['TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT TP.HCM (HCM-UTE)'],
    [`BÁO CÁO TỔNG HỢP VỊ TRÍ VIỆC LÀM TOÀN TRƯỜNG (${units.length} ĐƠN VỊ) — KỲ ${reportingPeriod}`],
    [`Xuất ngày: ${new Date().toLocaleDateString('vi-VN')}`],
    [],
    ['STT', 'Mã đơn vị', 'Tên đơn vị', 'Phiên bản', 'Số NV (A1)', 'Số CV (A2)', 'Tổng giờ B1', 'Giờ tác động B2', 'Số VTVL (C1)', 'Nhu cầu (C3)', 'Nhân lực (D1)', 'Chênh lệch (C3-D1)']
  ];
  units.forEach((u, idx) => {
    const rNum = idx + 6;
    const sumB1 = (u.data.B1 || []).reduce((acc, r) => acc + (Number(r.gioTong) || 0), 0);
    const sumB2 = (u.data.B2 || []).reduce((acc, r) => acc + (Number(r.gioGiam) || 0), 0);
    const sumC3 = (u.data.C3 || []).reduce((acc, r) => acc + (Number(r.nguoiCanBoTri) || 0), 0);
    const cntD1 = (u.data.D1 || []).length;
    summaryAoa.push([
      idx + 1, u.unitCode, u.unitNameVi, `v${u.revision}`,
      (u.data.A1 || []).length, (u.data.A2 || []).length,
      Math.round(sumB1 * 10) / 10, Math.round(sumB2 * 10) / 10,
      (u.data.C1 || []).length, sumC3, cntD1,
      { f: `J${rNum}-K${rNum}` }
    ]);
  });
  const endRow = units.length + 5;
  summaryAoa.push([
    '', 'TOÀN TRƯỜNG', `Tổng cộng (${units.length} đơn vị)`, '',
    { f: `SUM(E6:E${endRow})` }, { f: `SUM(F6:F${endRow})` },
    { f: `SUM(G6:G${endRow})` }, { f: `SUM(H6:H${endRow})` },
    { f: `SUM(I6:I${endRow})` }, { f: `SUM(J6:J${endRow})` },
    { f: `SUM(K6:K${endRow})` }, { f: `SUM(L6:L${endRow})` }
  ]);
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryAoa);
  wsSummary['!cols'] = [
    { wch: 6 }, { wch: 12 }, { wch: 38 }, { wch: 10 }, { wch: 12 }, { wch: 12 },
    { wch: 14 }, { wch: 16 }, { wch: 13 }, { wch: 13 }, { wch: 14 }, { wch: 18 }
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, '0. TONG_HOP_TOAN_TRUONG');

  // 15 core sheets merged across all units
  const keys = Object.keys(EXCEL_SHEET_METAS) as ExcelSheetKey[];
  for (const key of keys) {
    const meta = EXCEL_SHEET_METAS[key];
    const aoa: unknown[][] = [
      ['TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT TP.HCM (HCM-UTE)'],
      [`TỔNG HỢP TOÀN TRƯỜNG (${units.length} ĐƠN VỊ) — ${meta.title}`],
      [`Kỳ báo cáo: ${reportingPeriod} • Xuất ngày: ${new Date().toLocaleDateString('vi-VN')}`],
      [],
      ['Mã đơn vị', 'Tên đơn vị', ...meta.columns.map((c) => `${c.colLetter}. ${c.headerName}`)]
    ];
    for (const u of units) {
      for (const r of u.data[key] || []) {
        aoa.push([u.unitCode, u.unitNameVi, ...meta.columns.map((c) => excelValue(r[c.field], c.type === 'number'))]);
      }
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 12 }, { wch: 32 },
      ...meta.columns.map((c) => ({ wch: Math.max(12, Math.round(parseInt(c.width || '120', 10) / 8)) }))
    ];
    XLSX.utils.book_append_sheet(wb, ws, meta.sheetName.slice(0, 31));
  }

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  triggerDownloadBlob(
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    fileName
  );
  return fileName;
}

/**
 * File 2: Xuất tổng hợp chuẩn 30 sheet HD07 toàn Trường (tự động mở rộng vùng công thức động, không mất công thức, 0 #REF!).
 */
export async function exportSchoolMasterHd07Excel(
  units: SchoolExportUnitWorkbook[],
  reportingPeriod = '01/10/2025–30/9/2026'
): Promise<string> {
  const compactDate = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const fileName = `HCMUTE_Bo_bieu_VTVL_HD07_TOAN_TRUONG_${compactDate}.xlsx`;

  const res = await fetch('/mau/HCMUTE_Bo_bieu_VTVL_HD07_DoiChieu.xlsx', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Không tải được tệp mẫu HD07 (HTTP ${res.status})`);
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  const sheetFileMap = await resolveSheetFileMap(zip);

  const mergedByKey: Record<ExcelSheetKey, GenericGridRow[]> = {
    A1: [], A2: [], B1: [], B2_CT: [], B2: [], C1: [], C2: [], C3: [],
    D1: [], DU_BAO: [], D2: [], DM_SP: [], K: [], T: [], S: []
  };
  for (const u of units) {
    for (const key of Object.keys(mergedByKey) as ExcelSheetKey[]) {
      const unitRows = u.data[key] || [];
      if (unitRows.length > 0) mergedByKey[key].push(...unitRows);
    }
  }

  const expansions: Array<{ sheetName: string; oldMax: number; newMax: number }> = [];
  const continuityErrors: string[] = [];

  for (const mapping of HD07_SHEET_MAPPINGS) {
    const targetFile = sheetFileMap.get(mapping.sheetName);
    if (!targetFile) continue;
    const f = zip.file(targetFile);
    if (!f) continue;
    const xml = await f.async('string');
    const formulaCols = Array.from(extractRow3Formulas(xml).keys());
    const rows = prepareHd07RowsForExport(mapping.sheetKey, mergedByKey[mapping.sheetKey] || [], reportingPeriod);

    let updatedXml = injectRowsIntoHd07SheetXml(xml, mapping, rows);
    const overflow = appendOverflowHd07RowsXml(updatedXml, mapping, rows);
    updatedXml = overflow.xml;
    if (overflow.effectiveMaxRow > mapping.maxTemplateRow) {
      expansions.push({ sheetName: mapping.sheetName, oldMax: mapping.maxTemplateRow, newMax: overflow.effectiveMaxRow });
    }
    if (mapping.sheetKey === 'B1') updatedXml = sanitizeB1TimeFormulaXml(updatedXml);
    if (mapping.sheetKey === 'C1') updatedXml = sanitizeC1ZeroCustomHoursFormulaXml(updatedXml);

    continuityErrors.push(...verifySheetFormulaContinuity(updatedXml, mapping.sheetName, overflow.effectiveMaxRow, formulaCols));
    zip.file(targetFile, updatedXml);
  }

  const kTarget = sheetFileMap.get('13. K_KiemTra');
  if (kTarget && zip.file(kTarget)) {
    const cleanK = sanitizeKiemTraBrokenRefsXml(await zip.file(kTarget)!.async('string'));
    zip.file(kTarget, cleanK);
  }

  // Mở rộng dải tham chiếu liên sheet trên toàn bộ 30 sheet và kiểm tra 0 lỗi Excel
  for (const [sName, sPath] of sheetFileMap.entries()) {
    const sf = zip.file(sPath);
    if (!sf) continue;
    let sXml = await sf.async('string');
    if (expansions.length > 0) {
      sXml = expandFormulaRangeBoundsXml(sXml, expansions);
      zip.file(sPath, sXml);
    }
    continuityErrors.push(...verifySheetXmlNoExcelErrors(sName, sXml));
  }

  if (continuityErrors.length > 0) {
    throw new Error(`Lỗi kiểm tra công thức Excel toàn Trường: ${continuityErrors.slice(0, 3).join('; ')}`);
  }

  const wbFile = zip.file('xl/workbook.xml');
  if (wbFile) {
    let wbXml = await wbFile.async('string');
    wbXml = wbXml.includes('<calcPr')
      ? wbXml.replace(/<calcPr([^>]*?)\/>/, (_, a: string) => `<calcPr${a.replace(/\s*fullCalcOnLoad="[^"]*"/g, "")} fullCalcOnLoad="1"/>`)
      : wbXml.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>');
    zip.file('xl/workbook.xml', wbXml);
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });
  triggerDownloadBlob(blob, fileName);
  return fileName;
}
