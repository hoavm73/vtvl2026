import * as XLSX from 'xlsx';
import { GenericGridRow } from '@/components/excel-grid/excel-grid-types';

const D1_HEADERS = [
  'Mã nguồn lực (*)',
  'Mã VTVL (*)',
  'Loại nhân lực (*)',
  'Giờ quy đổi/năm (tự lấy)',
  'Giờ dành cho VTVL (*)',
  'Giờ việc khác (*)',
  'Nơi tính BC (*)',
  'Nguồn (*)',
  'Trạng thái (*)',
  'Cảnh báo (tự tính)',
  'Giờ riêng theo chế độ'
];

export interface D1ImportResult {
  ok: boolean;
  rows: GenericGridRow[];
  errors: string[];
}

export function downloadD1TemplateExcel(unitCode: string, unitNameVi: string, c1Rows: GenericGridRow[]): void {
  const uc = unitCode.trim().toUpperCase();
  const sampleVtvl = String(c1Rows[0]?.maVtvl || `${uc}.QL31`);
  const wb = XLSX.utils.book_new();
  const aoa: (string | number)[][] = [
    [`BIỂU 9. D1_NHANLUC — MẪU NHẬP NHÂN LỰC ĐƠN VỊ ${uc} (${unitNameVi})`],
    ['Lưu ý: Giữ nguyên dòng tiêu đề cột (dòng 3). Nhập dữ liệu từ dòng 4. Cột D và J tự tính trên hệ thống.'],
    D1_HEADERS,
    [`${uc}-NL01`, sampleVtvl, 'Viên chức', 1904, 1904, 0, unitNameVi || uc, 'Danh sách nhân sự chốt 30/9/2026', 'Đã kiểm chứng', 'Đạt', '']
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 16 }, { wch: 16 }, { wch: 20 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 26 }, { wch: 28 }, { wch: 18 }, { wch: 16 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, ws, '9. D1_NhanLuc');
  XLSX.writeFile(wb, `Mau_D1_NhanLuc_${uc}.xlsx`);
}

export function exportD1RowsToExcel(unitCode: string, unitNameVi: string, rows: GenericGridRow[]): void {
  const uc = unitCode.trim().toUpperCase();
  const wb = XLSX.utils.book_new();
  const aoa: (string | number)[][] = [
    [`BIỂU 9. D1_NHANLUC — ĐƠN VỊ ${uc} (${unitNameVi})`],
    [],
    D1_HEADERS,
    ...rows.map((r) => [
      String(r.maNguonLuc || ''), String(r.maVtvl || ''), String(r.loaiNhanLuc || 'Viên chức'),
      Number(r.gioQuyDoiNam || 0), Number(r.gioChoVtvl || 0), Number(r.gioViecKhac || 0),
      String(r.noiTinhBc || ''), String(r.nguon || ''), String(r.trangThai || 'Đã kiểm chứng'),
      String(r.canhBao || ''), r.gioRieng !== undefined && r.gioRieng !== '' ? Number(r.gioRieng) : ''
    ])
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
  const headerIdx = aoa.findIndex((r) => String(r[0] || '').toLowerCase().includes('mã nguồn lực'));
  const startIdx = headerIdx >= 0 ? headerIdx + 1 : 0;
  const validVtvlSet = new Set(c1Rows.map((r) => String(r.maVtvl || '').trim().toUpperCase()).filter(Boolean));
  const seenNl = new Set<string>();
  const rows: GenericGridRow[] = [];
  const errors: string[] = [];

  for (let i = startIdx; i < aoa.length; i += 1) {
    const r = aoa[i];
    const maNguonLuc = String(r[0] ?? '').trim();
    const maVtvl = String(r[1] ?? '').trim().toUpperCase();
    if (!maNguonLuc && !maVtvl) continue;
    const lineNo = i + 1;
    if (!maNguonLuc) { errors.push(`Dòng ${lineNo}: Thiếu Mã nguồn lực.`); continue; }
    if (seenNl.has(maNguonLuc.toUpperCase())) { errors.push(`Dòng ${lineNo}: Trùng Mã nguồn lực "${maNguonLuc}".`); continue; }
    seenNl.add(maNguonLuc.toUpperCase());
    if (!maVtvl) { errors.push(`Dòng ${lineNo}: Thiếu Mã VTVL.`); continue; }
    if (validVtvlSet.size > 0 && !validVtvlSet.has(maVtvl)) {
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
      gioQuyDoiNam: Number(r[3] || 1904),
      gioChoVtvl: Number.isFinite(gioChoVtvl) ? gioChoVtvl : 0,
      gioViecKhac: Number.isFinite(gioViecKhac) ? gioViecKhac : 0,
      noiTinhBc: String(r[6] || '').trim(),
      nguon: String(r[7] || 'Danh sách nhân sự chốt 30/9/2026').trim(),
      trangThai: String(r[8] || 'Đã kiểm chứng').trim() || 'Đã kiểm chứng',
      canhBao: '',
      ...(gioRiengRaw !== '' && Number.isFinite(gioRiengRaw) ? { gioRieng: gioRiengRaw } : {})
    });
  }

  if (rows.length === 0 && errors.length === 0) errors.push('Không có dòng dữ liệu nào trong tệp Excel.');
  return { ok: errors.length === 0 && rows.length > 0, rows, errors };
}
