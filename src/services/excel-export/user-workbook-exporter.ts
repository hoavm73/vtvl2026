'use client';

import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { EXCEL_SHEET_METAS } from '@/components/excel-grid/excel-sheet-metas';
import { HD07_SHEET_MAPPINGS, injectRowsIntoHd07SheetXml } from './hd07-template-injector';

export interface UserWorkbookExportOptions {
  unitCode: string;
  unitNameVi: string;
  reportingPeriod?: string;
  operatorEmail?: string;
  data: Record<ExcelSheetKey, GenericGridRow[]>;
}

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

function exportFallbackSimpleWorkbook(opts: UserWorkbookExportOptions, fileName: string): void {
  const wb = XLSX.utils.book_new();
  const keys = Object.keys(EXCEL_SHEET_METAS) as ExcelSheetKey[];
  for (const key of keys) {
    const meta = EXCEL_SHEET_METAS[key];
    const rows = opts.data[key] || [];
    const aoa: unknown[][] = [
      ['TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT TP.HCM (HCM-UTE)'],
      [`ĐƠN VỊ: [${opts.unitCode}] ${opts.unitNameVi.toUpperCase()}`],
      [`${meta.title} - Kỳ báo cáo: ${opts.reportingPeriod || '01/10/2025–30/9/2026'}`],
      [`Người thực hiện: ${opts.operatorEmail || 'tcns@hcmute.edu.vn'} • Xuất ngày: ${new Date().toLocaleDateString('vi-VN')}`],
      [],
      meta.columns.map((c) => `${c.colLetter}. ${c.headerName}`)
    ];
    for (const r of rows) {
      aoa.push(meta.columns.map((c) => {
        const val = r[c.field];
        if (val === undefined || val === null) return '';
        if (c.type === 'number') { const n = Number(val); return isNaN(n) ? val : n; }
        return val;
      }));
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = meta.columns.map((c) => ({ wch: Math.max(12, Math.round(parseInt(c.width || '120', 10) / 8)) }));
    XLSX.utils.book_append_sheet(wb, ws, meta.sheetName.slice(0, 31));
  }
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  triggerDownloadBlob(
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    fileName
  );
}

export async function exportUserWorkbookToExcel(opts: UserWorkbookExportOptions): Promise<string> {
  const compactDate = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const fileName = `HCMUTE_Bo_bieu_VTVL_HD07_${opts.unitCode}_${compactDate}.xlsx`;

  try {
    const res = await fetch('/mau/TCNS_HCMUTE_Bo_bieu_HD07.xlsx', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    const zip = await JSZip.loadAsync(buf);

    for (const mapping of HD07_SHEET_MAPPINGS) {
      const f = zip.file(mapping.sheetFile);
      if (!f) continue;
      const xml = await f.async('string');
      const rows = opts.data[mapping.sheetKey] || [];
      zip.file(mapping.sheetFile, injectRowsIntoHd07SheetXml(xml, mapping, rows));
    }

    // Cập nhật thông tin đơn vị & kỳ báo cáo tại sheet 14. T_TienDo (sheet16.xml)
    const tFile = zip.file('xl/worksheets/sheet16.xml');
    if (tFile) {
      const tXml = await tFile.async('string');
      const tInjected = injectRowsIntoHd07SheetXml(
        tXml,
        {
          sheetFile: 'xl/worksheets/sheet16.xml',
          sheetKey: 'T',
          maxTemplateRow: 7,
          clearCols: ['A', 'B'],
          columns: [{ col: 'A', field: 'donVi' }, { col: 'B', field: 'ky' }]
        },
        [{ id: 't-1', donVi: opts.unitNameVi || opts.unitCode, ky: opts.reportingPeriod || '01/10/2025–30/9/2026' }]
      );
      zip.file('xl/worksheets/sheet16.xml', tInjected);
    }

    // Bật fullCalcOnLoad="1" để Excel tự động tính lại toàn bộ công thức 30 sheet khi mở
    const wbFile = zip.file('xl/workbook.xml');
    if (wbFile) {
      let wbXml = await wbFile.async('string');
      if (wbXml.includes('<calcPr')) {
        wbXml = wbXml.replace(/<calcPr([^>]*?)\/>/, (_, attrs: string) => {
          const clean = attrs.replace(/\s*fullCalcOnLoad="[^"]*"/g, '');
          return `<calcPr${clean} fullCalcOnLoad="1"/>`;
        });
      } else {
        wbXml = wbXml.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>');
      }
      zip.file('xl/workbook.xml', wbXml);
    }

    const blob = await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    triggerDownloadBlob(blob, fileName);
    return fileName;
  } catch {
    exportFallbackSimpleWorkbook(opts, fileName);
    return fileName;
  }
}
