import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';

export interface SheetCellMapping {
  sheetFile: string;
  sheetKey: ExcelSheetKey;
  maxTemplateRow: number;
  clearCols: string[];
  columns: { col: string; field: string; isNumber?: boolean }[];
}

export const HD07_SHEET_MAPPINGS: SheetCellMapping[] = [
  {
    sheetFile: 'xl/worksheets/sheet3.xml',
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
    sheetFile: 'xl/worksheets/sheet4.xml',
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
    sheetFile: 'xl/worksheets/sheet5.xml',
    sheetKey: 'B1',
    maxTemplateRow: 856,
    clearCols: ['A', 'C', 'D', 'E', 'H', 'I', 'S'],
    columns: [
      { col: 'A', field: 'maCongViec' },
      { col: 'C', field: 'soSpNam', isNumber: true },
      { col: 'D', field: 'phutThucTe', isNumber: true },
      { col: 'E', field: 'gioBoSung', isNumber: true },
      { col: 'H', field: 'nguon' },
      { col: 'I', field: 'ppThucTe' },
      { col: 'S', field: 'giaiTrinhKhacChuan' }
    ]
  },
  {
    sheetFile: 'xl/worksheets/sheet6.xml',
    sheetKey: 'B2_CT',
    maxTemplateRow: 202,
    clearCols: ['A', 'C', 'D', 'E', 'F', 'G', 'I', 'J', 'M'],
    columns: [
      { col: 'A', field: 'maCongViec' },
      { col: 'C', field: 'loaiTacDong' },
      { col: 'D', field: 'congDoan' },
      { col: 'J', field: 'vanBan' }
    ]
  },
  {
    sheetFile: 'xl/worksheets/sheet8.xml',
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
    sheetFile: 'xl/worksheets/sheet9.xml',
    sheetKey: 'C2',
    maxTemplateRow: 355,
    clearCols: ['B', 'C', 'D', 'E', 'F', 'G'],
    columns: [
      { col: 'B', field: 'trachNhiem' },
      { col: 'C', field: 'nangLucChung' },
      { col: 'D', field: 'chuyenMon' },
      { col: 'E', field: 'lanhDao' },
      { col: 'F', field: 'canCu' },
      { col: 'G', field: 'nguonBanMoTa' }
    ]
  },
  {
    sheetFile: 'xl/worksheets/sheet10.xml',
    sheetKey: 'C3',
    maxTemplateRow: 355,
    clearCols: ['A', 'B', 'H', 'I', 'J', 'K', 'L'],
    columns: [
      { col: 'A', field: 'maVtvl' },
      { col: 'B', field: 'phuongPhap' },
      { col: 'H', field: 'nguoiPp1', isNumber: true },
      { col: 'J', field: 'nguoiCanBoTri', isNumber: true },
      { col: 'K', field: 'nguonGiaiTrinh' },
      { col: 'L', field: 'trangThai' }
    ]
  },
  {
    sheetFile: 'xl/worksheets/sheet11.xml',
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
    sheetFile: 'xl/worksheets/sheet12.xml',
    sheetKey: 'D2',
    maxTemplateRow: 1768,
    clearCols: ['A', 'B', 'E', 'F', 'G', 'H', 'I'],
    columns: [
      { col: 'A', field: 'maVtvl' },
      { col: 'B', field: 'nam', isNumber: true },
      { col: 'E', field: 'bienCheGiao', isNumber: true },
      { col: 'G', field: 'deNghiDieuChinh', isNumber: true },
      { col: 'H', field: 'nguonGiaiTrinh' },
      { col: 'I', field: 'trangThai' }
    ]
  },
  {
    sheetFile: 'xl/worksheets/sheet30.xml',
    sheetKey: 'DU_BAO',
    maxTemplateRow: 1768,
    clearCols: ['A', 'B', 'C', 'D', 'E', 'F', 'J'],
    columns: [
      { col: 'A', field: 'maVtvl' },
      { col: 'B', field: 'nam', isNumber: true },
      { col: 'C', field: 'bienDong', isNumber: true },
      { col: 'D', field: 'noiDungThayDoi' },
      { col: 'E', field: 'canCuNguon' }
    ]
  },
  {
    sheetFile: 'xl/worksheets/sheet17.xml',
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

function escapeXml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildCellXml(ref: string, styleAttr: string, rawVal: unknown, isNumber?: boolean): string {
  if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
    return `<c r="${ref}"${styleAttr}/>`;
  }
  if (isNumber) {
    const num = Number(rawVal);
    if (!Number.isNaN(num) && Number.isFinite(num)) {
      return `<c r="${ref}"${styleAttr}><v>${num}</v></c>`;
    }
  }
  return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t>${escapeXml(String(rawVal))}</t></is></c>`;
}

/**
 * Nạp dữ liệu đơn vị vào XML của sheet gốc HD07 (từ dòng 3 trở đi),
 * giữ nguyên toàn bộ style, viền bảng, công thức (<f>) và cấu trúc gốc.
 */
export function injectRowsIntoHd07SheetXml(
  xml: string,
  mapping: SheetCellMapping,
  rows: GenericGridRow[]
): string {
  const clearSet = new Set(mapping.clearCols);
  const colLookup = new Map(mapping.columns.map((c) => [c.col, c]));
  const limitRow = Math.min(mapping.maxTemplateRow, Math.max(rows.length + 2, 220));

  return xml.replace(/<row r="(\d+)"([^>]*)>([\s\S]*?)<\/row>/g, (fullRow, rowStr: string, rowAttrs: string, rowBody: string) => {
    const rowNum = Number(rowStr);
    if (rowNum < 3 || rowNum > limitRow) return fullRow;
    const dataRow = rows[rowNum - 3];

    const updatedBody = rowBody.replace(
      /<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g,
      (fullCell, colLetter: string, attrs: string, inner: string | undefined) => {
        if (inner && /<f[\s>]/.test(inner)) {
          // Bảo toàn nguyên vẹn ô công thức, chỉ xóa giá trị cache cũ để Excel tính lại khi mở
          const cleanInner = inner.replace(/<v>[\s\S]*?<\/v>/g, '<v></v>');
          return `<c r="${colLetter}${rowNum}"${attrs}>${cleanInner}</c>`;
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
