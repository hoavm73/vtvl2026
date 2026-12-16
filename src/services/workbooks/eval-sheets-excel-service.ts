import * as XLSX from 'xlsx';
import { GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { findPl1Item } from '@/configs/hcmute-pl1-builder';
import { parseB2CtExcelSheet } from './b2-ct-excel-import';

export type EvalImportSheetKey = 'B2_CT' | 'C1' | 'C2' | 'C3' | 'DU_BAO' | 'D2';
export const EVAL_IMPORT_SHEET_KEYS: EvalImportSheetKey[] = ['B2_CT', 'C1', 'C2', 'C3', 'DU_BAO', 'D2'];
export const EVAL_SHEET_LABELS: Record<EvalImportSheetKey, string> = {
  B2_CT: '5. B2_CT_TacDong', C1: '3. C1_VTVL', C2: '7. C2_NangLuc', C3: '8. C3_NhuCau', DU_BAO: '10. DU_BAO_5_NAM', D2: '11. D2_PhuongAn'
};

export interface ParsedEvalSheetSummary {
  sheetKey: EvalImportSheetKey; sourceSheetName: string; rows: GenericGridRow[]; ignoredAutoColumns: string[]; errors: string[];
}
export interface EvalSheetsImportResult {
  ok: boolean; detectedSheets: EvalImportSheetKey[]; sheets: Partial<Record<EvalImportSheetKey, ParsedEvalSheetSummary>>; errors: string[];
}

const C1_LOAI_NL = ['Viên chức', 'Hợp đồng lao động', 'Hợp đồng khoán việc', 'Thuê dịch vụ'];
const C1_TRANG_THAI = ['Tiếp tục sử dụng', 'Cần cập nhật', 'Đề nghị bổ sung', 'Đề nghị sửa đổi', 'Đề nghị bãi bỏ'];
const C1_CHE_DO = ['Phổ biến (40 giờ/tuần)', 'Đặc thù'];
const C3_PHUONG_PHAP = ['PP1', 'PP2', 'PP3', 'PP1+PP2', 'PP1+PP3', 'PP2+PP3'];
const C3_TRANG_THAI = ['Tính thử', 'Chưa đủ dữ liệu', 'Đã kiểm chứng', 'Không áp dụng'];
const D2_TRANG_THAI = ['Đang xây dựng', 'Đã hoàn thành ở đơn vị', 'Đã thẩm định', 'Đã được quyết định'];
const VALID_YEARS = new Set(['2027', '2028', '2029', '2030', '2031']);

const normH = (v: unknown): string =>
  String(v ?? '').toLowerCase().replace(/\(\*\)/g, '').replace(/\s+/g, ' ').trim();

function detectSheetKey(rawName: string): EvalImportSheetKey | null {
  const u = rawName.trim().toUpperCase();
  if (u.includes('B2_CT') || u.includes('TACDONG')) return 'B2_CT';
  if (u.includes('C1')) return 'C1';
  if (u.includes('C2')) return 'C2';
  if (u.includes('C3')) return 'C3';
  if (u.includes('DU_BAO') || u.includes('DỰ BÁO') || u.includes('DUBAO')) return 'DU_BAO';
  if (u.includes('D2')) return 'D2';
  return null;
}

function normalizeVtvlCode(raw: unknown, uc: string): string {
  const clean = String(raw ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!clean) return '';
  return clean.includes('.') ? clean : `${uc}.${clean}`;
}

function parseReqNumber(raw: unknown): number | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  const n = Number(String(raw).trim().replace(/,/g, '.'));
  return Number.isFinite(n) ? n : null;
}

function findHeaderRow(aoa: unknown[][]): number {
  for (let i = 0; i < Math.min(15, aoa.length); i += 1) {
    if ((aoa[i] || []).some((cell) => normH(cell).includes('mã vtvl'))) return i;
  }
  return -1;
}

export function parseEvalSheetsExcelBuffer(
  buf: ArrayBuffer,
  unitCode: string,
  existingC1: GenericGridRow[] = [],
  existingA2: GenericGridRow[] = []
): EvalSheetsImportResult {
  const uc = unitCode.trim().toUpperCase();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetNameByKey: Partial<Record<EvalImportSheetKey, string>> = {};
  for (const name of wb.SheetNames) {
    const k = detectSheetKey(name);
    if (k && !sheetNameByKey[k]) sheetNameByKey[k] = name;
  }

  const detectedSheets = EVAL_IMPORT_SHEET_KEYS.filter((k) => Boolean(sheetNameByKey[k]));
  if (detectedSheets.length === 0) {
    return { ok: false, detectedSheets: [], sheets: {}, errors: ['Không tìm thấy trang tính B2_CT, C1, C2, C3, DU_BAO_5_NAM hoặc D2_PhuongAn trong tệp Excel.'] };
  }

  const sheets: Partial<Record<EvalImportSheetKey, ParsedEvalSheetSummary>> = {};
  const allErrors: string[] = [];
  const ts = Date.now().toString(36);

  // 1. Đọc C1 trước (nếu có) để lấy danh mục Mã VTVL hợp lệ cho C2, C3, DU_BAO, D2
  if (sheetNameByKey.C1) {
    const sName = sheetNameByKey.C1;
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sName], { header: 1, defval: '' });
    const hIdx = findHeaderRow(aoa);
    const errors: string[] = [];
    const rows: GenericGridRow[] = [];
    const ignoredAutoColumns: string[] = [];
    if (hIdx < 0) {
      errors.push(`[${sName}] Không tìm thấy dòng tiêu đề chứa cột "Mã VTVL".`);
    } else {
      const colIdx: Record<string, number> = {};
      (aoa[hIdx] || []).forEach((cell, idx) => {
        const h = normH(cell);
        if (!h) return;
        if (h.includes('mã vtvl')) colIdx.maVtvl = idx;
        else if (h.includes('loại nhân lực')) colIdx.loaiNhanLuc = idx;
        else if (h.includes('quyết định')) colIdx.quyetDinh = idx;
        else if (h.includes('căn cứ') && h.includes('giờ')) colIdx.canCuQuyGio = idx;
        else if (h.includes('trạng thái')) colIdx.trangThai = idx;
        else if (h.includes('xác nhận giờ riêng')) colIdx.xacNhanGioRieng = idx;
        else if (h.includes('giờ riêng')) colIdx.gioRieng = idx;
        else if (h.includes('chế độ làm việc')) colIdx.cheDoLamViec = idx;
        else if (h.includes('tên vtvl') || h.includes('nhóm vtvl') || h.includes('ngạch') || h.includes('giờ chuẩn') || h.includes('kiểm tra')) {
          ignoredAutoColumns.push(String(cell).trim());
        }
      });
      const seen = new Set<string>();
      for (let i = hIdx + 1; i < aoa.length; i += 1) {
        const r = aoa[i] || [];
        const maVtvl = normalizeVtvlCode(r[colIdx.maVtvl], uc);
        if (!maVtvl && r.every((c) => String(c ?? '').trim() === '')) continue;
        const ln = i + 1;
        if (!maVtvl) { errors.push(`[${sName} dòng ${ln}] Thiếu Mã VTVL.`); continue; }
        if (!maVtvl.startsWith(`${uc}.`)) { errors.push(`[${sName} dòng ${ln}] Mã VTVL "${maVtvl}" không khớp mã đơn vị ${uc}.`); continue; }
        if (!findPl1Item(maVtvl)) { errors.push(`[${sName} dòng ${ln}] Mã VTVL "${maVtvl}" không thuộc Danh mục VTVL chuẩn Phụ lục I.`); continue; }
        if (seen.has(maVtvl)) { errors.push(`[${sName} dòng ${ln}] Trùng Mã VTVL "${maVtvl}".`); continue; }
        seen.add(maVtvl);
        const rawNl = String(r[colIdx.loaiNhanLuc] ?? '').trim();
        const loaiNhanLuc = /^hđlđ$/i.test(rawNl) ? 'Hợp đồng lao động' : rawNl;
        const quyetDinh = String(r[colIdx.quyetDinh] ?? '').trim();
        const canCuQuyGio = String(r[colIdx.canCuQuyGio] ?? '').trim();
        const trangThai = String(r[colIdx.trangThai] ?? '').trim();
        const rawMode = String(r[colIdx.cheDoLamViec] ?? '').trim();
        const cheDoLamViec = rawMode === 'Phổ biến' ? 'Phổ biến (40 giờ/tuần)' : rawMode;
        if (!C1_LOAI_NL.includes(loaiNhanLuc)) errors.push(`[${sName} dòng ${ln}] Loại nhân lực "${rawNl}" không hợp lệ.`);
        if (!quyetDinh) errors.push(`[${sName} dòng ${ln}] Thiếu Quyết định / Căn cứ VTVL.`);
        if (!canCuQuyGio) errors.push(`[${sName} dòng ${ln}] Thiếu Căn cứ xác định quỹ giờ.`);
        if (!C1_TRANG_THAI.includes(trangThai)) errors.push(`[${sName} dòng ${ln}] Trạng thái "${trangThai}" không hợp lệ.`);
        if (!C1_CHE_DO.includes(cheDoLamViec)) errors.push(`[${sName} dòng ${ln}] Chế độ làm việc "${rawMode}" không hợp lệ.`);
        const gioRiengNum = colIdx.gioRieng !== undefined ? parseReqNumber(r[colIdx.gioRieng]) : null;
        const xacNhanGioRieng = colIdx.xacNhanGioRieng !== undefined ? String(r[colIdx.xacNhanGioRieng] ?? '').trim() : '';
        // Chỉ ghi các trường nhập; các cột tự sinh (tenVtvl, nhomVtvl4, maNgach, gioChuanPp2, kiemTra) để trống cho hệ thống tự tính
        rows.push({
          id: `c1-imp-${ts}-${i}`,
          maVtvl, loaiNhanLuc, quyetDinh, canCuQuyGio, trangThai,
          gioRieng: gioRiengNum !== null ? gioRiengNum : '',
          xacNhanGioRieng, cheDoLamViec
        });
      }
      if (rows.length === 0 && errors.length === 0) errors.push(`[${sName}] Không có dòng dữ liệu nào.`);
    }
    sheets.C1 = { sheetKey: 'C1', sourceSheetName: sName, rows, ignoredAutoColumns, errors };
    allErrors.push(...errors);
  }

  const validC1Set = new Set<string>(
    ((sheets.C1 && sheets.C1.rows.length > 0) ? sheets.C1.rows : existingC1)
      .map((r) => String(r.maVtvl || '').trim().toUpperCase())
      .filter(Boolean)
  );

  if (sheetNameByKey.B2_CT) {
    const sName = sheetNameByKey.B2_CT;
    const b2Res = parseB2CtExcelSheet({ ws: wb.Sheets[sName], sheetName: sName, unitCode: uc, existingA2, ts });
    sheets.B2_CT = { sheetKey: 'B2_CT', sourceSheetName: sName, ...b2Res };
    allErrors.push(...b2Res.errors);
  }

  // 2. Đọc C2, C3, DU_BAO, D2 (chỉ nhận cột người dùng nhập, bỏ qua toàn bộ cột công thức hệ thống)
  for (const key of (['C2', 'C3', 'DU_BAO', 'D2'] as const)) {
    const sName = sheetNameByKey[key];
    if (!sName) continue;
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sName], { header: 1, defval: '' });
    const hIdx = findHeaderRow(aoa);
    const errors: string[] = [];
    const rows: GenericGridRow[] = [];
    const ignoredAutoColumns: string[] = [];
    if (hIdx < 0) {
      errors.push(`[${sName}] Không tìm thấy dòng tiêu đề chứa cột "Mã VTVL".`);
      sheets[key] = { sheetKey: key, sourceSheetName: sName, rows, ignoredAutoColumns, errors };
      allErrors.push(...errors);
      continue;
    }

    const colIdx: Record<string, number> = {};
    (aoa[hIdx] || []).forEach((cell, idx) => {
      const h = normH(cell);
      if (!h) return;
      if (h.includes('mã vtvl')) { colIdx.maVtvl = idx; return; }
      if (key === 'C2') {
        if (h.includes('trách nhiệm')) colIdx.trachNhiem = idx;
        else if (h.includes('năng lực chung')) colIdx.nangLucChung = idx;
        else if (h.includes('chuyên môn')) colIdx.chuyenMon = idx;
        else if (h.includes('lãnh đạo')) colIdx.lanhDao = idx;
        else if (h.includes('nguồn')) colIdx.nguonBanMoTa = idx;
        else if (h.includes('căn cứ')) colIdx.canCu = idx;
      } else if (key === 'C3') {
        if (h.includes('phương pháp')) colIdx.phuongPhap = idx;
        else if (h.includes('người pp1')) colIdx.nguoiPp1 = idx;
        else if (h.includes('người cần bố trí') && !h.includes('cơ sở') && !h.includes('trong năm')) colIdx.nguoiCanBoTri = idx;
        else if (h.startsWith('nguồn')) colIdx.nguonGiaiTrinh = idx;
        else if (h.includes('trạng thái')) colIdx.trangThai = idx;
        else ignoredAutoColumns.push(String(cell).trim());
      } else if (key === 'DU_BAO') {
        if (h === 'năm' || h.startsWith('năm ')) colIdx.nam = idx;
        else if (h.includes('biến động')) colIdx.bienDong = idx;
        else if (h.includes('nội dung thay đổi')) colIdx.noiDungThayDoi = idx;
        else if (h.includes('căn cứ')) colIdx.canCuNguon = idx;
        else ignoredAutoColumns.push(String(cell).trim());
      } else if (key === 'D2') {
        if (h === 'năm' || h.startsWith('năm ')) colIdx.nam = idx;
        else if (h.includes('biên chế được giao')) colIdx.bienCheGiao = idx;
        else if (h.includes('đề nghị điều chỉnh')) colIdx.deNghiDieuChinh = idx;
        else if (h.startsWith('nguồn')) colIdx.nguonGiaiTrinh = idx;
        else if (h.includes('trạng thái')) colIdx.trangThai = idx;
        else ignoredAutoColumns.push(String(cell).trim());
      }
    });

    const seenKey = new Set<string>();
    for (let i = hIdx + 1; i < aoa.length; i += 1) {
      const r = aoa[i] || [];
      const maVtvl = normalizeVtvlCode(r[colIdx.maVtvl], uc);
      if (!maVtvl && r.every((c) => String(c ?? '').trim() === '')) continue;
      const ln = i + 1;
      if (!maVtvl) { errors.push(`[${sName} dòng ${ln}] Thiếu Mã VTVL.`); continue; }
      if (validC1Set.size > 0 && !validC1Set.has(maVtvl)) {
        errors.push(`[${sName} dòng ${ln}] Mã VTVL "${maVtvl}" chưa có trong danh mục Biểu C1.`);
        continue;
      }

      if (key === 'C2') {
        if (seenKey.has(maVtvl)) { errors.push(`[${sName} dòng ${ln}] Trùng Mã VTVL "${maVtvl}".`); continue; }
        seenKey.add(maVtvl);
        const rec = {
          trachNhiem: String(r[colIdx.trachNhiem] ?? '').trim(),
          nangLucChung: String(r[colIdx.nangLucChung] ?? '').trim(),
          chuyenMon: String(r[colIdx.chuyenMon] ?? '').trim(),
          lanhDao: String(r[colIdx.lanhDao] ?? '').trim(),
          canCu: String(r[colIdx.canCu] ?? '').trim(),
          nguonBanMoTa: String(r[colIdx.nguonBanMoTa] ?? '').trim()
        };
        for (const [f, label] of [['trachNhiem', 'Trách nhiệm'], ['nangLucChung', 'Năng lực chung'], ['chuyenMon', 'Chuyên môn'], ['lanhDao', 'Lãnh đạo'], ['canCu', 'Căn cứ'], ['nguonBanMoTa', 'Nguồn bản mô tả']] as const) {
          if (!rec[f]) errors.push(`[${sName} dòng ${ln}] Thiếu ${label}.`);
        }
        rows.push({ id: `c2-imp-${ts}-${i}`, maVtvl, ...rec });
      } else if (key === 'C3') {
        if (seenKey.has(maVtvl)) { errors.push(`[${sName} dòng ${ln}] Trùng Mã VTVL "${maVtvl}".`); continue; }
        seenKey.add(maVtvl);
        const phuongPhap = String(r[colIdx.phuongPhap] ?? '').trim().toUpperCase();
        const pp1Num = parseReqNumber(r[colIdx.nguoiPp1]) ?? 0;
        const canBoTri = parseReqNumber(r[colIdx.nguoiCanBoTri]);
        const nguonGiaiTrinh = String(r[colIdx.nguonGiaiTrinh] ?? '').trim();
        const trangThai = String(r[colIdx.trangThai] ?? '').trim();
        if (!C3_PHUONG_PHAP.includes(phuongPhap)) errors.push(`[${sName} dòng ${ln}] Phương pháp "${phuongPhap}" không hợp lệ.`);
        if (canBoTri === null || canBoTri < 0) errors.push(`[${sName} dòng ${ln}] Người cần bố trí phải là số >= 0.`);
        if (!nguonGiaiTrinh) errors.push(`[${sName} dòng ${ln}] Thiếu Nguồn / Giải trình.`);
        if (!C3_TRANG_THAI.includes(trangThai)) errors.push(`[${sName} dòng ${ln}] Trạng thái "${trangThai}" không hợp lệ.`);
        rows.push({
          id: `c3-imp-${ts}-${i}`,
          maVtvl, phuongPhap, nguoiPp1: pp1Num, nguoiCanBoTri: canBoTri ?? 0, nguonGiaiTrinh, trangThai
        });
      } else if (key === 'DU_BAO') {
        const nam = String(r[colIdx.nam] ?? '').trim();
        const uniq = `${maVtvl}_${nam}`;
        if (!VALID_YEARS.has(nam)) { errors.push(`[${sName} dòng ${ln}] Năm dự báo "${nam}" phải từ 2027 đến 2031.`); continue; }
        if (seenKey.has(uniq)) { errors.push(`[${sName} dòng ${ln}] Trùng dự báo "${maVtvl}" năm ${nam}.`); continue; }
        seenKey.add(uniq);
        const bienDong = parseReqNumber(r[colIdx.bienDong]);
        const noiDungThayDoi = String(r[colIdx.noiDungThayDoi] ?? '').trim();
        const canCuNguon = String(r[colIdx.canCuNguon] ?? '').trim();
        if (bienDong === null) errors.push(`[${sName} dòng ${ln}] Biến động (+/- người) bắt buộc nhập số (nhập 0 nếu không đổi).`);
        if (!noiDungThayDoi) errors.push(`[${sName} dòng ${ln}] Thiếu Nội dung thay đổi.`);
        if (!canCuNguon) errors.push(`[${sName} dòng ${ln}] Thiếu Căn cứ nguồn.`);
        rows.push({ id: `dubao-imp-${ts}-${i}`, maVtvl, nam, bienDong: bienDong ?? 0, noiDungThayDoi, canCuNguon });
      } else if (key === 'D2') {
        const nam = String(r[colIdx.nam] ?? '').trim();
        const uniq = `${maVtvl}_${nam}`;
        if (!VALID_YEARS.has(nam)) { errors.push(`[${sName} dòng ${ln}] Năm phương án "${nam}" phải từ 2027 đến 2031.`); continue; }
        if (seenKey.has(uniq)) { errors.push(`[${sName} dòng ${ln}] Trùng phương án "${maVtvl}" năm ${nam}.`); continue; }
        seenKey.add(uniq);
        const bienCheGiao = parseReqNumber(r[colIdx.bienCheGiao]);
        const deNghiDieuChinh = parseReqNumber(r[colIdx.deNghiDieuChinh]);
        const nguonGiaiTrinh = String(r[colIdx.nguonGiaiTrinh] ?? '').trim();
        const rawSt = String(r[colIdx.trangThai] ?? '').trim();
        const trangThai = rawSt === 'Đã kiểm chứng' ? 'Đã hoàn thành ở đơn vị' : rawSt;
        if (bienCheGiao === null || bienCheGiao < 0) errors.push(`[${sName} dòng ${ln}] Biên chế được giao bắt buộc nhập số >= 0.`);
        if (deNghiDieuChinh === null) errors.push(`[${sName} dòng ${ln}] Đề nghị điều chỉnh bắt buộc nhập số (nhập 0 nếu không đổi).`);
        if (!nguonGiaiTrinh) errors.push(`[${sName} dòng ${ln}] Thiếu Nguồn / Giải trình.`);
        if (!D2_TRANG_THAI.includes(trangThai)) errors.push(`[${sName} dòng ${ln}] Trạng thái "${rawSt}" không hợp lệ.`);
        rows.push({
          id: `d2-imp-${ts}-${i}`,
          maVtvl, nam, bienCheGiao: bienCheGiao ?? 0, deNghiDieuChinh: deNghiDieuChinh ?? 0, nguonGiaiTrinh, trangThai
        });
      }
    }
    if (rows.length === 0 && errors.length === 0) errors.push(`[${sName}] Không có dòng dữ liệu nào.`);
    sheets[key] = { sheetKey: key, sourceSheetName: sName, rows, ignoredAutoColumns, errors };
    allErrors.push(...errors);
  }

  return { ok: allErrors.length === 0 && detectedSheets.length > 0, detectedSheets, sheets, errors: allErrors };
}

export { downloadEvalSheetsTemplateExcel } from './eval-sheets-excel-template';
