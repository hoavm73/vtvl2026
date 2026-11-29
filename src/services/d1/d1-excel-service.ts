import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { GenericGridRow } from '@/components/excel-grid/excel-grid-types';

const D1_HEADERS = [
  'Mã CBVC (*)',
  'Mã VTVL (*)',
  'Loại nhân lực (*)',
  'Giờ quy đổi/năm (tự tính)',
  'Giờ dành cho VTVL (*)',
  'Giờ việc khác (*)',
  'Nơi tính BC (*)',
  'Nguồn (*)',
  'Trạng thái (*)',
  'Cảnh báo (tự tính)',
  'Giờ riêng theo chế độ'
];

const LOAI_NHAN_LUC_OPTS = 'Viên chức,Hợp đồng lao động,Hợp đồng khoán việc,Thuê dịch vụ';
const TRANG_THAI_OPTS = 'Đã kiểm chứng,Chưa kiểm chứng,Đang rà soát';
const D1_MAX_TEMPLATE_ROW = 200;

export interface D1ImportResult {
  ok: boolean;
  rows: GenericGridRow[];
  errors: string[];
}

export async function downloadD1TemplateExcel(
  unitCode: string,
  unitNameVi: string,
  c1Rows: GenericGridRow[]
): Promise<void> {
  const uc = unitCode.trim().toUpperCase();
  const safeUnitName = (unitNameVi || uc).replace(/"/g, '""');
  const refRows = c1Rows.length > 0
    ? c1Rows.map((c) => [String(c.maVtvl || '').trim(), Number(c.gioChuanPp2) || 1904, String(c.tenVtvl || '')])
    : [[`${uc}.QL31`, 1904, 'Trưởng đơn vị']];
  const refEnd = refRows.length + 1;
  const sampleVtvl = String(refRows[0][0] || `${uc}.QL31`);
  const sampleStd = Number(refRows[0][1] || 1904);

  const wb = XLSX.utils.book_new();
  const aoa: (string | number)[][] = [
    [`BIỂU 9. D1_NHANLUC — MẪU NHẬP NHÂN LỰC ĐƠN VỊ ${uc} (${unitNameVi})`],
    ['Hướng dẫn: Giữ nguyên dòng 3. Nhập từ dòng 4. Cột B, C, I có dropdown chọn. Cột D, G, J có hàm tự nhảy (không cần nhập).'],
    D1_HEADERS,
    [`${uc}-NL01`, sampleVtvl, 'Viên chức', sampleStd, sampleStd, 0, unitNameVi || uc, 'Danh sách nhân sự chốt ngày 30/9/2026', 'Đã kiểm chứng', 'Đạt', '']
  ];
  for (let r = 5; r <= D1_MAX_TEMPLATE_ROW; r += 1) {
    aoa.push(['', '', '', '', '', '', '', '', '', '', '']);
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 16 }, { wch: 16 }, { wch: 22 }, { wch: 20 }, { wch: 18 }, { wch: 15 }, { wch: 28 }, { wch: 30 }, { wch: 18 }, { wch: 20 }, { wch: 18 }];

  for (let r = 4; r <= D1_MAX_TEMPLATE_ROW; r += 1) {
    ws[`D${r}`] = {
      t: 'n',
      ...(r === 4 ? { v: sampleStd } : {}),
      f: `IF(B${r}="","",IF(ISNUMBER(K${r}),K${r},IFERROR(INDEX(DM_C1_VTVL!$B$2:$B$${refEnd},MATCH(B${r},DM_C1_VTVL!$A$2:$A$${refEnd},0)),"")))`
    };
    if (r >= 5) {
      ws[`G${r}`] = { t: 's', f: `IF(A${r}="","","${safeUnitName}")` };
    }
    ws[`J${r}`] = {
      t: 's',
      ...(r === 4 ? { v: 'Đạt' } : {}),
      f: `IF(A${r}="","",IF(COUNTIF($A$4:$A$${D1_MAX_TEMPLATE_ROW},A${r})>1,"TRÙNG MÃ CBVC",IF(G${r}="","THIẾU NƠI TÍNH BIÊN CHẾ",IF(OR(D${r}="",E${r}="",F${r}="",H${r}="",I${r}<>"Đã kiểm chứng"),"Chưa đủ căn cứ",IF(E${r}+F${r}>D${r},"Vượt quỹ giờ","Đạt")))))`
    };
  }

  XLSX.utils.book_append_sheet(wb, ws, '9. D1_NhanLuc');
  const wsRef = XLSX.utils.aoa_to_sheet([['Mã VTVL', 'Giờ chuẩn PP2', 'Tên VTVL'], ...refRows]);
  wsRef['!cols'] = [{ wch: 18 }, { wch: 16 }, { wch: 42 }];
  XLSX.utils.book_append_sheet(wb, wsRef, 'DM_C1_VTVL');

  const rawBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const zip = await JSZip.loadAsync(rawBuf);
  const sheetFile = zip.file('xl/worksheets/sheet1.xml');
  if (sheetFile) {
    let xml = await sheetFile.async('string');
    const dvXml =
      `<dataValidations count="6">` +
      `<dataValidation type="custom" allowBlank="1" showErrorMessage="1" errorTitle="Trùng mã CBVC" error="Mã này đã có ở dòng khác trong cột." sqref="A4:A${D1_MAX_TEMPLATE_ROW}"><formula1>COUNTIF($A$4:$A$${D1_MAX_TEMPLATE_ROW},A4)=1</formula1></dataValidation>` +
      `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" promptTitle="Chọn Mã VTVL" prompt="Chọn Mã VTVL từ danh mục C1 của đơn vị." errorTitle="Mã VTVL không hợp lệ" error="Vui lòng chọn đúng Mã VTVL trong danh mục." sqref="B4:B${D1_MAX_TEMPLATE_ROW}"><formula1>DM_C1_VTVL!$A$2:$A$${refEnd}</formula1></dataValidation>` +
      `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" promptTitle="Chọn Loại nhân lực" prompt="Chọn 1 trong 4 loại nhân lực." errorTitle="Giá trị không hợp lệ" error="Vui lòng chọn đúng trong danh sách." sqref="C4:C${D1_MAX_TEMPLATE_ROW}"><formula1>"${LOAI_NHAN_LUC_OPTS}"</formula1></dataValidation>` +
      `<dataValidation type="decimal" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorTitle="Phải nhập số" error="Chỉ nhập số lớn hơn hoặc bằng 0 (không nhập chữ, đơn vị tính)." sqref="E4:F${D1_MAX_TEMPLATE_ROW}"><formula1>0</formula1></dataValidation>` +
      `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" promptTitle="Chọn Trạng thái" prompt="Chọn trạng thái kiểm chứng." errorTitle="Giá trị không hợp lệ" error="Vui lòng chọn đúng trong danh sách." sqref="I4:I${D1_MAX_TEMPLATE_ROW}"><formula1>"${TRANG_THAI_OPTS}"</formula1></dataValidation>` +
      `<dataValidation type="decimal" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorTitle="Phải nhập số" error="Chỉ nhập số lớn hơn hoặc bằng 1 (không nhập chữ, đơn vị tính)." sqref="K4:K${D1_MAX_TEMPLATE_ROW}"><formula1>1</formula1></dataValidation>` +
      `</dataValidations>`;
    if (!xml.includes('<dataValidations')) {
      xml = xml.replace('</sheetData>', `</sheetData>${dvXml}`);
    }
    zip.file('xl/worksheets/sheet1.xml', xml);
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Mau_D1_NhanLuc_${uc}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportD1RowsToExcel(unitCode: string, unitNameVi: string, rows: GenericGridRow[]): void {
  const uc = unitCode.trim().toUpperCase();
  const wb = XLSX.utils.book_new();
  const aoa: (string | number)[][] = [
    [`BIỂU 9. D1_NHANLUC — ĐƠN VỊ ${uc} (${unitNameVi})`],
    [],
    D1_HEADERS,
    ...rows.map((r) => {
      const numOrBlank = (v: unknown): number | '' =>
        v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? '' : Number(v);
      return [
        String(r.maNguonLuc || ''), String(r.maVtvl || ''), String(r.loaiNhanLuc || 'Viên chức'),
        numOrBlank(r.gioQuyDoiNam), numOrBlank(r.gioChoVtvl), numOrBlank(r.gioViecKhac),
        String(r.noiTinhBc || ''), String(r.nguon || ''), String(r.trangThai || 'Đã kiểm chứng'),
        String(r.canhBao || ''), numOrBlank(r.gioRieng)
      ];
    })
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 16 }, { wch: 16 }, { wch: 20 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 26 }, { wch: 28 }, { wch: 18 }, { wch: 16 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, ws, '9. D1_NhanLuc');
  XLSX.writeFile(wb, `D1_NhanLuc_${uc}.xlsx`);
}

export async function parseD1ImportExcel(file: File, unitCode: string, c1Rows: GenericGridRow[]): Promise<D1ImportResult> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetName = wb.SheetNames.find((n) => n.toUpperCase().includes('D1')) || wb.SheetNames[0];
  if (!sheetName) return { ok: false, rows: [], errors: ['Không tìm thấy trang tính hợp lệ trong tệp Excel.'] };

  const aoa = XLSX.utils.sheet_to_json<(string | number | undefined)[]>(wb.Sheets[sheetName], { header: 1, defval: '' });
  const headerIdx = aoa.findIndex((r) => {
    const h = String(r[0] || '').toLowerCase();
    return h.includes('mã cbvc') || h.includes('mã nguồn lực');
  });
  const startIdx = headerIdx >= 0 ? headerIdx + 1 : 0;
  const c1StdMap = new Map(c1Rows.map((r) => [String(r.maVtvl || '').trim().toUpperCase(), Number(r.gioChuanPp2) || 1904]));
  const seenNl = new Set<string>();
  const rows: GenericGridRow[] = [];
  const errors: string[] = [];

  for (let i = startIdx; i < aoa.length; i += 1) {
    const r = aoa[i];
    const maNguonLuc = String(r[0] ?? '').trim();
    const maVtvl = String(r[1] ?? '').trim().toUpperCase();
    if (!maNguonLuc && !maVtvl) continue;
    const lineNo = i + 1;
    if (!maNguonLuc) { errors.push(`Dòng ${lineNo}: Thiếu Mã CBVC.`); continue; }
    if (seenNl.has(maNguonLuc.toUpperCase())) { errors.push(`Dòng ${lineNo}: Trùng Mã CBVC "${maNguonLuc}".`); continue; }
    seenNl.add(maNguonLuc.toUpperCase());
    if (!maVtvl) { errors.push(`Dòng ${lineNo}: Thiếu Mã VTVL.`); continue; }
    if (c1StdMap.size > 0 && !c1StdMap.has(maVtvl)) {
      errors.push(`Dòng ${lineNo}: Mã VTVL "${maVtvl}" chưa khai báo ở Biểu C1 của đơn vị ${unitCode}.`);
      continue;
    }
    const gioChoVtvl = Number(r[4] || 0);
    const gioViecKhac = Number(r[5] || 0);
    const gioRiengRaw = r[10] !== undefined && String(r[10]).trim() !== '' ? Number(r[10]) : '';
    rows.push({
      id: `d1-imp-${Date.now().toString(36)}-${i}`,
      maNguonLuc,
      maVtvl,
      loaiNhanLuc: String(r[2] || 'Viên chức').trim() || 'Viên chức',
      gioQuyDoiNam: Number(r[3]) || c1StdMap.get(maVtvl) || 1904,
      gioChoVtvl: Number.isFinite(gioChoVtvl) ? gioChoVtvl : 0,
      gioViecKhac: Number.isFinite(gioViecKhac) ? gioViecKhac : 0,
      noiTinhBc: String(r[6] || '').trim(),
      nguon: String(r[7] || 'Danh sách nhân sự chốt ngày 30/9/2026').trim(),
      trangThai: String(r[8] || 'Đã kiểm chứng').trim() || 'Đã kiểm chứng',
      canhBao: '',
      ...(gioRiengRaw !== '' && Number.isFinite(gioRiengRaw) ? { gioRieng: gioRiengRaw } : {})
    });
  }

  if (rows.length === 0 && errors.length === 0) errors.push('Không có dòng dữ liệu nào trong tệp Excel.');
  return { ok: errors.length === 0 && rows.length > 0, rows, errors };
}
