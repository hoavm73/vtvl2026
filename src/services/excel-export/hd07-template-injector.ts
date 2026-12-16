import JSZip from 'jszip';
import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { extractRow3Formulas, shiftRow3Formula } from './hd07-formula-cloner';

export interface SheetCellMapping {
  sheetName: string;
  sheetKey: ExcelSheetKey;
  maxTemplateRow: number;
  clearCols: string[];
  columns: { col: string; field: string; isNumber?: boolean }[];
}

export const HD07_SHEET_MAPPINGS: SheetCellMapping[] = [
  {
    sheetName: '1. A1_NhiemVu',
    sheetKey: 'A1',
    maxTemplateRow: 693,
    clearCols: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
    columns: [
      { col: 'A', field: 'maNhiemVu' },
      { col: 'B', field: 'tenNhiemVu' },
      { col: 'C', field: 'coQuan' },
      { col: 'D', field: 'canCu' },
      { col: 'E', field: 'ky' },
      { col: 'F', field: 'trangThai' },
      { col: 'G', field: 'nguon' }
    ]
  },
  {
    sheetName: '2. A2_CongViec',
    sheetKey: 'A2',
    maxTemplateRow: 1129,
    clearCols: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
    columns: [
      { col: 'A', field: 'maCongViec' },
      { col: 'B', field: 'maNhiemVu' },
      { col: 'C', field: 'maVtvl' },
      { col: 'D', field: 'tenCongViec' },
      { col: 'E', field: 'sanPham' },
      { col: 'F', field: 'dvt' },
      { col: 'G', field: 'chatLuong' },
      { col: 'H', field: 'canCu' }
    ]
  },
  {
    sheetName: '3. B1_KhoiLuong',
    sheetKey: 'B1',
    maxTemplateRow: 856,
    clearCols: ['A', 'C', 'D', 'E', 'H', 'I', 'J', 'K', 'L', 'S'],
    columns: [
      { col: 'A', field: 'maCongViec' },
      { col: 'C', field: 'soSpNam', isNumber: true },
      { col: 'D', field: 'phutThucTe', isNumber: true },
      { col: 'E', field: 'gioBoSung', isNumber: true },
      { col: 'H', field: 'nguon' },
      { col: 'I', field: 'ppThucTe' },
      { col: 'J', field: 'trangThaiCanCu' },
      { col: 'K', field: 'ky' },
      { col: 'L', field: 'maSpChuan' },
      { col: 'S', field: 'giaiTrinhKhacChuan' }
    ]
  },
  {
    sheetName: '4. B2_CT_TacDong',
    sheetKey: 'B2_CT',
    maxTemplateRow: 202,
    clearCols: ['A', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'Q', 'R', 'S'],
    columns: [
      { col: 'A', field: 'maCongViec' },
      { col: 'C', field: 'loaiTacDong' },
      { col: 'D', field: 'congDoan' },
      { col: 'E', field: 'spApDung', isNumber: true },
      { col: 'F', field: 'phutTruoc', isNumber: true },
      { col: 'G', field: 'phutSau', isNumber: true },
      { col: 'H', field: 'gioGiamTrucTiep', isNumber: true },
      { col: 'I', field: 'gioViecMoi', isNumber: true },
      { col: 'J', field: 'vanBan' },
      { col: 'K', field: 'ky' },
      { col: 'L', field: 'coSoB1' },
      { col: 'M', field: 'trangThai' },
      { col: 'Q', field: 'kinhPhiTruoc', isNumber: true },
      { col: 'R', field: 'kinhPhiSau', isNumber: true },
      { col: 'S', field: 'doiChieuTrung' }
    ]
  },
  {
    sheetName: '6. C1_VTVL',
    sheetKey: 'C1',
    maxTemplateRow: 355,
    clearCols: ['A', 'B', 'C', 'D', 'F', 'G', 'H', 'I', 'J'],
    columns: [
      { col: 'A', field: 'maVtvl' },
      { col: 'B', field: 'tenVtvl' },
      { col: 'C', field: 'loaiNhanLuc' },
      { col: 'D', field: 'quyetDinh' },
      { col: 'F', field: 'canCuQuyGio' },
      { col: 'G', field: 'trangThai' },
      { col: 'H', field: 'gioRieng', isNumber: true },
      { col: 'I', field: 'xacNhanGioRieng' },
      { col: 'J', field: 'cheDoLamViec' }
    ]
  },
  {
    sheetName: '7. C2_NangLuc',
    sheetKey: 'C2',
    maxTemplateRow: 355,
    clearCols: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
    columns: [
      { col: 'A', field: 'maVtvl' },
      { col: 'B', field: 'trachNhiem' },
      { col: 'C', field: 'nangLucChung' },
      { col: 'D', field: 'chuyenMon' },
      { col: 'E', field: 'lanhDao' },
      { col: 'F', field: 'canCu' },
      { col: 'G', field: 'nguonBanMoTa' }
    ]
  },
  {
    sheetName: '8. C3_NhuCau',
    sheetKey: 'C3',
    maxTemplateRow: 355,
    clearCols: ['A', 'B', 'H', 'I', 'J', 'K', 'L'],
    columns: [
      { col: 'A', field: 'maVtvl' },
      { col: 'B', field: 'phuongPhap' },
      { col: 'H', field: 'nguoiPp1', isNumber: true },
      { col: 'I', field: 'nguoiPp3', isNumber: true },
      { col: 'J', field: 'nguoiCanBoTri', isNumber: true },
      { col: 'K', field: 'nguonGiaiTrinh' },
      { col: 'L', field: 'trangThai' }
    ]
  },
  {
    sheetName: '9. D1_NhanLuc',
    sheetKey: 'D1',
    maxTemplateRow: 1586,
    clearCols: ['A', 'B', 'C', 'E', 'F', 'G', 'H', 'I', 'K'],
    columns: [
      { col: 'A', field: 'maNguonLuc' },
      { col: 'B', field: 'maVtvl' },
      { col: 'C', field: 'loaiNhanLuc' },
      { col: 'E', field: 'gioChoVtvl', isNumber: true },
      { col: 'F', field: 'gioViecKhac', isNumber: true },
      { col: 'G', field: 'noiTinhBc' },
      { col: 'H', field: 'nguon' },
      { col: 'I', field: 'trangThai' },
      { col: 'K', field: 'gioRieng', isNumber: true }
    ]
  },
  {
    sheetName: '10. D2_PhuongAn',
    sheetKey: 'D2',
    maxTemplateRow: 1767,
    clearCols: ['A', 'B', 'E', 'F', 'G', 'H', 'I', 'N'],
    columns: [
      { col: 'A', field: 'maVtvl' },
      { col: 'B', field: 'nam', isNumber: true },
      { col: 'E', field: 'bienCheGiao', isNumber: true },
      { col: 'F', field: 'dieuChuyen', isNumber: true },
      { col: 'G', field: 'deNghiDieuChinh', isNumber: true },
      { col: 'H', field: 'nguonGiaiTrinh' },
      { col: 'I', field: 'trangThai' },
      { col: 'N', field: 'vanBan' }
    ]
  },
  {
    sheetName: 'DU_BAO_5_NAM',
    sheetKey: 'DU_BAO',
    maxTemplateRow: 1767,
    clearCols: ['A', 'B', 'C', 'D', 'E', 'F', 'J'],
    columns: [
      { col: 'A', field: 'maVtvl' },
      { col: 'B', field: 'nam', isNumber: true },
      { col: 'C', field: 'bienDong', isNumber: true },
      { col: 'D', field: 'noiDungThayDoi' },
      { col: 'E', field: 'canCuNguon' },
      { col: 'F', field: 'trangThaiXacNhan' }
    ]
  },
  {
    sheetName: '11. DM_SAN_PHAM',
    sheetKey: 'DM_SP',
    maxTemplateRow: 697,
    clearCols: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
    columns: [
      { col: 'A', field: 'maSpChuan' },
      { col: 'B', field: 'tenSp' },
      { col: 'C', field: 'linhVuc' },
      { col: 'D', field: 'nhom' },
      { col: 'E', field: 'phutChuan', isNumber: true },
      { col: 'F', field: 'vanBan' },
      { col: 'G', field: 'trangThai' },
      { col: 'H', field: 'coQuan' }
    ]
  },
  {
    sheetName: '15. S_NhatKy',
    sheetKey: 'S',
    maxTemplateRow: 202,
    clearCols: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
    columns: [
      { col: 'A', field: 'ky' },
      { col: 'B', field: 'bieu' },
      { col: 'C', field: 'ma' },
      { col: 'D', field: 'truong' },
      { col: 'E', field: 'giaTriCu' },
      { col: 'F', field: 'giaTriMoi' },
      { col: 'G', field: 'nguon' },
      { col: 'H', field: 'nguoiXacNhan' },
      { col: 'I', field: 'ngay' },
      { col: 'J', field: 'phienBan' }
    ]
  }
];

export async function resolveSheetFileMap(zip: JSZip): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const wbXml = await zip.file('xl/workbook.xml')?.async('string');
  const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('string');
  if (!wbXml || !relsXml) return map;
  for (const m of wbXml.matchAll(/<sheet\b[^>]*>/g)) {
    const tag = m[0];
    const name = tag.match(/name="([^"]+)"/)?.[1];
    const rid = tag.match(/r:id="([^"]+)"/)?.[1];
    if (!name || !rid) continue;
    const rel = relsXml.match(new RegExp(`<Relationship[^>]*Id="${rid}"[^>]*>`))?.[0];
    const targetRaw = rel?.match(/Target="([^"]+)"/)?.[1];
    if (!targetRaw) continue;
    map.set(name, targetRaw.startsWith('/') ? targetRaw.slice(1) : `xl/${targetRaw}`);
  }
  return map;
}

function escapeXml(val: string): string {
  return val.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function buildCellXml(ref: string, styleAttr: string, rawVal: unknown, isNumber?: boolean): string {
  if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') return `<c r="${ref}"${styleAttr}/>`;
  if (isNumber) {
    const num = Number(rawVal);
    if (!Number.isNaN(num) && Number.isFinite(num)) return `<c r="${ref}"${styleAttr}><v>${num}</v></c>`;
  }
  return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t>${escapeXml(String(rawVal))}</t></is></c>`;
}

export function injectRowsIntoHd07SheetXml(xml: string, mapping: SheetCellMapping, rows: GenericGridRow[]): string {
  const clearSet = new Set(mapping.clearCols);
  const colLookup = new Map(mapping.columns.map((c) => [c.col, c]));
  const row3Formulas = extractRow3Formulas(xml);
  const limitRow = mapping.maxTemplateRow;

  return xml.replace(/<row r="(\d+)"([^>]*)>([\s\S]*?)<\/row>/g, (fullRow, rowStr: string, rowAttrs: string, rowBody: string) => {
    const rowNum = Number(rowStr);
    if (rowNum < 3 || rowNum > limitRow) return fullRow;
    const dataRow = rows[rowNum - 3];

    const updatedBody = rowBody.replace(
      /<c r="([A-Z]+)\d+"((?:[^>"/]|"[^"]*")*)(?:\/>|>([\s\S]*?)<\/c>)/g,
      (fullCell, colLetter: string, attrs: string, inner: string | undefined) => {
        if (inner && /<f[\s>]/.test(inner)) {
          return `<c r="${colLetter}${rowNum}"${attrs}>${inner.replace(/<v>[\s\S]*?<\/v>/g, '<v></v>')}</c>`;
        }
        const tmpl = row3Formulas.get(colLetter);
        if (tmpl) {
          const shifted = shiftRow3Formula(tmpl.formula, rowNum);
          const cleanAttrs = attrs.replace(/\s*t="[^"]*"/g, '');
          const typeAttr = tmpl.hasTypeStr ? ' t="str"' : '';
          return `<c r="${colLetter}${rowNum}"${cleanAttrs}${typeAttr}><f>${shifted}</f><v></v></c>`;
        }
        if (!clearSet.has(colLetter)) return fullCell;
        const cleanAttrs = attrs.replace(/\s*t="[^"]*"/g, '');
        const colDef = colLookup.get(colLetter);
        const val = dataRow && colDef ? dataRow[colDef.field] : '';
        return buildCellXml(`${colLetter}${rowNum}`, cleanAttrs, val, colDef?.isNumber);
      }
    );

    return `<row r="${rowNum}"${rowAttrs}>${updatedBody}</row>`;
  });
}
