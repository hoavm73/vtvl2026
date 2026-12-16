'use client';

import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { EXCEL_SHEET_METAS } from '@/components/excel-grid/excel-sheet-metas';
import { HD07_SHEET_MAPPINGS, injectRowsIntoHd07SheetXml, resolveSheetFileMap } from './hd07-template-injector';
import {
  extractRow3Formulas,
  sanitizeB1TimeFormulaXml,
  sanitizeC1ZeroCustomHoursFormulaXml,
  sanitizeKiemTraBrokenRefsXml,
  verifySheetFormulaContinuity,
  verifySheetXmlNoExcelErrors
} from './hd07-formula-cloner';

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

export function excelValue(value: unknown, isNumber = false): string | number | boolean | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  if (isNumber) {
    const n = Number(value);
    return Number.isNaN(n) ? String(value) : n;
  }
  return typeof value === 'number' || typeof value === 'boolean' ? value : String(value);
}

/**
 * Nút 1: Xuất Excel dữ liệu phẳng đã tính toán trên hệ thống web (bộ 10 biểu & bảng phụ trợ).
 */
export async function exportUserWorkbookToExcel(opts: UserWorkbookExportOptions): Promise<string> {
  const compactDate = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const fileName = `VTVL_2026_${opts.unitCode}_${compactDate}.xlsx`;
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
      aoa.push(meta.columns.map((c) => excelValue(r[c.field], c.type === 'number')));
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
  return fileName;
}

export function prepareHd07RowsForExport(
  key: ExcelSheetKey,
  rows: GenericGridRow[],
  period: string
): GenericGridRow[] {
  if (key === 'B1') {
    return rows.map((r) => {
      const rawStatus = String(r.trangThaiCanCu || '').trim();
      const isValidB1Status =
        rawStatus === 'Đã kiểm chứng' ||
        rawStatus === 'Có định mức' ||
        rawStatus === 'Kiểm đếm, ước lượng thực tế';
      const pp = String(r.ppThucTe || '').trim().toLowerCase();
      const resolvedStatus = isValidB1Status
        ? rawStatus
        : pp.includes('bấm giờ')
          ? 'Có định mức'
          : 'Đã kiểm chứng';
      return {
        ...r,
        ppThucTe: r.ppThucTe || 'Ước lượng chuyên gia',
        trangThaiCanCu: resolvedStatus,
        ky: r.ky || period,
        nguon: r.nguon || 'Số liệu đơn vị'
      };
    });
  }
  if (key === 'B2_CT') {
    return rows.map((r) => {
      const hasQuantified =
        r.spApDung !== '' && r.spApDung !== null && r.spApDung !== undefined &&
        r.phutTruoc !== '' && r.phutTruoc !== null && r.phutTruoc !== undefined &&
        r.phutSau !== '' && r.phutSau !== null && r.phutSau !== undefined && Number(r.spApDung) > 0;
      const diff = Number(r.gioBienDong) || 0;
      const directReduce = r.gioGiamTrucTiep !== '' && r.gioGiamTrucTiep !== null && r.gioGiamTrucTiep !== undefined
        ? Number(r.gioGiamTrucTiep)
        : (diff < 0 ? Math.abs(diff) : '');
      const newWork = r.gioViecMoi !== '' && r.gioViecMoi !== null && r.gioViecMoi !== undefined
        ? Number(r.gioViecMoi)
        : (diff > 0 ? diff : '');
      return {
        ...r,
        spApDung: hasQuantified ? Number(r.spApDung) : '',
        phutTruoc: hasQuantified ? Number(r.phutTruoc) : '',
        phutSau: hasQuantified ? Number(r.phutSau) : '',
        gioGiamTrucTiep: hasQuantified ? '' : directReduce,
        gioViecMoi: newWork,
        ky: r.ky || period,
        coSoB1: r.coSoB1 || 'Trước thực hiện',
        trangThai: r.trangThai || 'Đã kiểm chứng',
        doiChieuTrung: r.doiChieuTrung || 'Đã đối chiếu'
      };
    });
  }
  if (key === 'C1') {
    return rows.map((r) => {
      const rawCustomHours = r.gioRieng;
      const numericCustomHours =
        rawCustomHours === undefined || rawCustomHours === null || rawCustomHours === ''
          ? NaN
          : Number(rawCustomHours);
      const isCustomActive = !Number.isNaN(numericCustomHours) && numericCustomHours > 0;
      return {
        ...r,
        gioRieng: isCustomActive ? numericCustomHours : '',
        quyetDinh: r.quyetDinh || 'Chờ quyết định',
        canCuQuyGio: r.canCuQuyGio || 'Mức chung 1.904 giờ',
        xacNhanGioRieng: isCustomActive ? (r.xacNhanGioRieng || 'Không') : 'Không'
      };
    });
  }
  if (key === 'DU_BAO') {
    return rows.map((r) => ({
      ...r,
      trangThaiXacNhan: r.trangThaiXacNhan || r.trangThai || 'Đã kiểm chứng'
    }));
  }
  if (key === 'D2') {
    return rows.map((r) => ({
      ...r,
      dieuChuyen:
        r.dieuChuyen !== undefined && r.dieuChuyen !== null && r.dieuChuyen !== ''
          ? Number(r.dieuChuyen)
          : ''
    }));
  }
  return rows;
}

/**
 * Nút 2: Xuất file đối chiếu chuẩn 30 sheet HD07 (chỉ điền ô nhập liệu, giữ nguyên toàn bộ công thức Excel).
 */
export async function exportHd07ComparisonWorkbookToExcel(opts: UserWorkbookExportOptions): Promise<string> {
  const compactDate = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const fileName = `HCMUTE_Bo_bieu_VTVL_HD07_DoiChieu_${opts.unitCode}_${compactDate}.xlsx`;
  const period = opts.reportingPeriod || '01/10/2025–30/9/2026';

  const res = await fetch('/mau/HCMUTE_Bo_bieu_VTVL_HD07_DoiChieu.xlsx', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Không tải được tệp mẫu HD07 (HTTP ${res.status})`);
  const buf = await res.arrayBuffer();
  const zip = await JSZip.loadAsync(buf);
  const sheetFileMap = await resolveSheetFileMap(zip);

  const continuityErrors: string[] = [];
  for (const mapping of HD07_SHEET_MAPPINGS) {
    const targetFile = sheetFileMap.get(mapping.sheetName);
    if (!targetFile) continue;
    const f = zip.file(targetFile);
    if (!f) continue;
    const xml = await f.async('string');
    const formulaCols = Array.from(extractRow3Formulas(xml).keys());
    const rows = prepareHd07RowsForExport(mapping.sheetKey, opts.data[mapping.sheetKey] || [], period);
    let updatedXml = injectRowsIntoHd07SheetXml(xml, mapping, rows);
    if (mapping.sheetKey === 'B1') {
      updatedXml = sanitizeB1TimeFormulaXml(updatedXml);
    }
    if (mapping.sheetKey === 'C1') {
      updatedXml = sanitizeC1ZeroCustomHoursFormulaXml(updatedXml);
    }
    continuityErrors.push(...verifySheetFormulaContinuity(updatedXml, mapping.sheetName, mapping.maxTemplateRow, formulaCols));
    zip.file(targetFile, updatedXml);
  }

  const kTarget = sheetFileMap.get('13. K_KiemTra');
  const kFile = kTarget ? zip.file(kTarget) : null;
  if (kFile && kTarget) {
    const kXml = await kFile.async('string');
    const cleanKXml = sanitizeKiemTraBrokenRefsXml(kXml);
    zip.file(kTarget, cleanKXml);
  }

  for (const [sName, sPath] of sheetFileMap.entries()) {
    const sf = zip.file(sPath);
    if (!sf) continue;
    const sXml = await sf.async('string');
    continuityErrors.push(...verifySheetXmlNoExcelErrors(sName, sXml));
  }

  if (continuityErrors.length > 0) {
    throw new Error(`Lỗi kiểm tra công thức Excel: ${continuityErrors.slice(0, 3).join('; ')}`);
  }

  const tTarget = sheetFileMap.get('14. T_TienDo');
  const tFile = tTarget ? zip.file(tTarget) : null;
  if (tFile && tTarget) {
    const tXml = await tFile.async('string');
    const tInjected = injectRowsIntoHd07SheetXml(
      tXml,
      {
        sheetName: '14. T_TienDo',
        sheetKey: 'T',
        maxTemplateRow: 7,
        clearCols: ['A', 'B'],
        columns: [{ col: 'A', field: 'donVi' }, { col: 'B', field: 'ky' }]
      },
      [{ id: 't-1', donVi: opts.unitNameVi || opts.unitCode, ky: opts.reportingPeriod || '01/10/2025–30/9/2026' }]
    );
    zip.file(tTarget, tInjected);
  }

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
}
