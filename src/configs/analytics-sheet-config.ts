import { EXCEL_SHEET_METAS } from '@/components/excel-grid/excel-sheet-metas';

/** Cấu hình phân tích theo từng biểu và từng tiêu đề cột (12 biểu nghiệp vụ) — dùng chung client & server. */

export type AnalyticsColumnKind = 'id' | 'text' | 'category' | 'select' | 'status' | 'number';

export interface SheetColumnAnalyticsMeta {
  colLetter: string;
  field: string;
  headerName: string;
  kind: AnalyticsColumnKind;
  required: boolean;
  isFormula: boolean;
  discreteNumber?: boolean;
}

export interface SheetAnalyticsConfig {
  key: string;
  label: string;
  primaryNumFields: string[];
}

export const SHEET_ANALYTICS_CONFIG: SheetAnalyticsConfig[] = [
  { key: 'A1', label: '1. A1_NhiemVu', primaryNumFields: [] },
  { key: 'A2', label: '2. A2_CongViec', primaryNumFields: [] },
  { key: 'C1', label: '3. C1_VTVL', primaryNumFields: ['gioChuanPp2'] },
  { key: 'B1', label: '4. B1_KhoiLuong', primaryNumFields: ['gioTong', 'soSpNam', 'gioBoSung'] },
  { key: 'B2_CT', label: '5. B2_CT_TacDong', primaryNumFields: ['gioGiamHopLe', 'gioTangHopLe', 'spApDung'] },
  { key: 'B2', label: '6. B2_ThayDoi', primaryNumFields: ['gioTacDongRong', 'gioGiamSoHoa', 'gioViecMoi'] },
  { key: 'C2', label: '7. C2_NangLuc', primaryNumFields: [] },
  { key: 'C3', label: '8. C3_NhuCau', primaryNumFields: ['nguoiCanBoTri', 'gioRong', 'nguoiQuyDoi'] },
  { key: 'D1', label: '9. D1_NhanLuc', primaryNumFields: ['gioChoVtvl', 'gioViecKhac', 'gioQuyDoiNam'] },
  { key: 'DU_BAO', label: '10. DU_BAO_5_NAM', primaryNumFields: ['bienDong', 'nguoiCanBoTriNam'] },
  { key: 'D2', label: '11. D2_PhuongAn', primaryNumFields: ['bienCheGiao', 'deNghiDieuChinh', 'soNguoiCanBoTri'] },
  { key: 'DM_SP', label: '12. DM_SAN_PHAM', primaryNumFields: ['phutChuan'] }
];

const ID_FIELDS = new Set(['maNhiemVu', 'maCongViec', 'maNguonLuc', 'maSpChuan']);
const TEXT_FIELDS = new Set([
  'tenNhiemVu', 'tenCongViec', 'chatLuong', 'giaiTrinhKhacChuan', 'congDoan',
  'trachNhiem', 'nangLucChung', 'chuyenMon', 'lanhDao', 'hoVaTen', 'tenSp'
]);
const NUMERIC_FORMULA_FIELDS = new Set([
  'gioChuanPp2', 'gioRieng', 'gioSp', 'gioTong', 'phutApDung',
  'gioGiamHopLe', 'gioTangHopLe', 'gioGiamSoHoa', 'gioGiamThue', 'gioViecMoi', 'gioTacDongRong', 'soDongChiTiet',
  'gioB1', 'gioB2', 'gioRong', 'gioPp2', 'nguoiQuyDoi', 'nguoiPp1',
  'nguoiC3', 'nguoiCanBoTriNam', 'soNguoiCanBoTri', 'soNguoiCoTheBoTri', 'phutChuan'
]);
const DISCRETE_NUM_FIELDS = new Set(['gioChuanPp2', 'gioPp2', 'gioQuyDoiNam', 'nguoiPp1']);

export function classifySheetColumn(
  sheetKey: string,
  col: { field: string; type?: string; isFormula?: boolean }
): AnalyticsColumnKind {
  // Ở A2, maNhiemVu là khóa ngoại chọn từ A1 (select), còn ở A1 là mã định danh dòng (id).
  if (col.field === 'maNhiemVu' && sheetKey !== 'A1') return 'select';
  if (col.field === 'nam') return 'category';
  if (col.type === 'status') return 'status';
  if (col.type === 'number' || NUMERIC_FORMULA_FIELDS.has(col.field)) return 'number';
  if (ID_FIELDS.has(col.field)) return 'id';
  if (col.type === 'select') return 'select';
  if (TEXT_FIELDS.has(col.field)) return 'text';
  return 'category';
}

export function getSheetColumnsMeta(sheetKey: string): SheetColumnAnalyticsMeta[] {
  const meta = (EXCEL_SHEET_METAS as Record<string, {
    columns: Array<{ colLetter: string; field: string; headerName: string; type?: string; required?: boolean; isFormula?: boolean }>;
  }>)[sheetKey];
  if (!meta) return [];
  return meta.columns.map((c) => ({
    colLetter: c.colLetter,
    field: c.field,
    headerName: c.headerName,
    kind: classifySheetColumn(sheetKey, c),
    required: Boolean(c.required),
    isFormula: Boolean(c.isFormula),
    discreteNumber: DISCRETE_NUM_FIELDS.has(c.field)
  }));
}

export const findSheetAnalyticsConfig = (key: string): SheetAnalyticsConfig =>
  SHEET_ANALYTICS_CONFIG.find((s) => s.key === key) || SHEET_ANALYTICS_CONFIG[0];
