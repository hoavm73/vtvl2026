import * as XLSX from 'xlsx';
import { PRODUCT_GROUP_LABELS, ProductCatalogItem, ProductClusterProposal, ProductGroupRoman } from './product-catalog-clustering';

const SHEET_CATALOG = 'DM_SP_CHUAN';
const SHEET_MAPPING = 'ANH_XA_TEN_DANG_DUNG';
const ROMANS: ProductGroupRoman[] = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/** 2.2 — Xuất danh mục đề xuất ra Excel để Phòng TCNS rà soát, chỉnh sửa trước khi ban hành. */
export function exportProductCatalogProposalExcel(proposals: Array<ProductClusterProposal | ProductCatalogItem>, fileName?: string): string {
  const wb = XLSX.utils.book_new();

  const guide = XLSX.utils.aoa_to_sheet([
    ['HƯỚNG DẪN RÀ SOÁT DANH MỤC SẢN PHẨM ĐẦU RA CHUẨN — HCM-UTE'],
    ['1. Sheet DM_SP_CHUAN: sửa trực tiếp cột "Tên sản phẩm chuẩn", "Đơn vị tính", "Nhóm (I–VI)". Không đổi cột "Mã chuẩn" của dòng đã có.'],
    ['2. Muốn gộp 2 sản phẩm: tại sheet ANH_XA_TEN_DANG_DUNG, đổi "Mã chuẩn" của tên đang dùng sang mã cần gộp, rồi xóa dòng mã thừa ở DM_SP_CHUAN.'],
    ['3. Muốn bỏ một sản phẩm: ghi "Không" tại cột "Sử dụng".'],
    ['4. Lưu tệp và nạp lại tại chức năng "Nạp danh mục đã duyệt" (chỉ Quản trị viên).'],
    [],
    ['Nhóm', 'Tên nhóm'],
    ...ROMANS.map((r) => [r, PRODUCT_GROUP_LABELS[r]])
  ]);
  guide['!cols'] = [{ wch: 10 }, { wch: 110 }];
  XLSX.utils.book_append_sheet(wb, guide, 'HUONG_DAN');

  const catalogRows = proposals.map((p, i) => [i + 1, p.code, p.name, p.dvt, p.groupRoman, p.usageCount, p.unitCodes.length, p.unitCodes.join(', '), p.isActive ? 'Có' : 'Không']);
  const wsCatalog = XLSX.utils.aoa_to_sheet([
    ['STT', 'Mã chuẩn', 'Tên sản phẩm chuẩn', 'Đơn vị tính', 'Nhóm (I–VI)', 'Số lần đang dùng', 'Số đơn vị', 'Đơn vị đang dùng', 'Sử dụng'],
    ...catalogRows
  ]);
  wsCatalog['!cols'] = [{ wch: 6 }, { wch: 12 }, { wch: 60 }, { wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 50 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, wsCatalog, SHEET_CATALOG);

  const mappingRows: Array<Array<string | number>> = [];
  for (const p of proposals) {
    const members = 'members' in p && Array.isArray(p.members) && p.members.length > 0
      ? p.members
      : [{ name: p.name, count: p.usageCount, unitCodes: p.unitCodes }, ...p.variants.map((v) => ({ name: v, count: 0, unitCodes: [] as string[] }))];
    for (const m of members) mappingRows.push([m.name, p.code, p.name, m.count, m.unitCodes.join(', ')]);
  }
  const wsMap = XLSX.utils.aoa_to_sheet([
    ['Tên sản phẩm đang dùng', 'Mã chuẩn', 'Tên sản phẩm chuẩn (tham khảo)', 'Số lần', 'Đơn vị đang dùng'],
    ...mappingRows
  ]);
  wsMap['!cols'] = [{ wch: 60 }, { wch: 12 }, { wch: 50 }, { wch: 8 }, { wch: 40 }];
  XLSX.utils.book_append_sheet(wb, wsMap, SHEET_MAPPING);

  const name = fileName || `DM_San_pham_dau_ra_chuan_HCMUTE_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`;
  XLSX.writeFile(wb, name);
  return name;
}

export interface ParsedProductCatalogItem extends Pick<ProductCatalogItem, 'code' | 'name' | 'dvt' | 'groupRoman' | 'variants' | 'usageCount' | 'unitCodes' | 'isActive'> {
  isAutoCode?: boolean;
}

export interface ParsedProductCatalog {
  items: ParsedProductCatalogItem[];
  error?: string;
}

/** 2.3 — Đọc tệp Excel danh mục đã được TCNS duyệt để nạp vào hệ thống. */
export function parseProductCatalogExcel(buffer: ArrayBuffer): ParsedProductCatalog {
  const wb = XLSX.read(buffer, { type: 'array' });
  const wsCatalog = wb.Sheets[SHEET_CATALOG];
  if (!wsCatalog) return { items: [], error: `Không tìm thấy sheet "${SHEET_CATALOG}" trong tệp Excel.` };
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wsCatalog, { header: 1, defval: '' }).slice(1);

  const byCode = new Map<string, ParsedProductCatalogItem>();
  let autoSeq = 1;
  for (const r of rows) {
    const rawCode = String(r[1] || '').trim().toUpperCase();
    const name = String(r[2] || '').replace(/\s+/g, ' ').trim();
    if (!name) continue;
    const roman = String(r[4] || '').trim().toUpperCase() as ProductGroupRoman;
    const groupRoman = ROMANS.includes(roman) ? roman : 'V';
    let code = rawCode;
    let isAutoCode = false;
    if (!code) {
      isAutoCode = true;
      do {
        code = `SP-${groupRoman}-${String(autoSeq++).padStart(3, '0')}`;
      } while (byCode.has(code));
    }
    byCode.set(code, {
      code,
      isAutoCode,
      name,
      dvt: String(r[3] || '').trim() || 'Sản phẩm',
      groupRoman,
      variants: [],
      usageCount: Number(r[5]) || 0,
      unitCodes: String(r[7] || '').split(',').map((s) => s.trim()).filter(Boolean),
      isActive: !/^không$/i.test(String(r[8] || '').trim())
    });
  }
  if (byCode.size === 0) return { items: [], error: 'Sheet DM_SP_CHUAN chưa có dòng sản phẩm hợp lệ (cần nhập Tên sản phẩm chuẩn).' };

  const wsMap = wb.Sheets[SHEET_MAPPING];
  if (wsMap) {
    const mapRows = XLSX.utils.sheet_to_json<unknown[]>(wsMap, { header: 1, defval: '' }).slice(1);
    for (const r of mapRows) {
      const variant = String(r[0] || '').replace(/\s+/g, ' ').trim();
      const code = String(r[1] || '').trim().toUpperCase();
      const target = byCode.get(code);
      if (!variant || !target) continue;
      if (variant.toLowerCase() !== target.name.toLowerCase() && !target.variants.includes(variant)) target.variants.push(variant);
    }
  }
  return { items: Array.from(byCode.values()) };
}
