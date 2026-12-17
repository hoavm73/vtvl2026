import * as XLSX from 'xlsx';
import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';

export interface StaffPresenceExportRow {
  stt: number;
  staffCode: string;
  fullName: string;
  cmnvCode: string;
  cmnvName: string;
  mgmtCode: string;
  mgmtName: string;
  personnelType: string;
}

function isMgmtVtvl(code: string, group4: string): boolean {
  const u = code.trim().toUpperCase();
  return u.includes('.QL') || u.startsWith('QL') || group4.toLowerCase().includes('quản lý');
}

/**
 * Chuyển đổi chỉ-đọc dữ liệu Biểu D1 + C1 sang bảng 8 cột chuẩn
 * "DANH SÁCH NHÂN SỰ CÓ MẶT TẠI THỜI ĐIỂM 30/9/2026".
 * Tự động gộp nhân sự kiêm nhiệm theo Mã Viên chức để tách cột VTVL CMNV/HT và VTVL quản lý.
 */
export function buildStaffPresenceRows(data: Partial<Record<ExcelSheetKey, GenericGridRow[]>>): StaffPresenceExportRow[] {
  const c1Map = new Map<string, { name: string; group4: string }>();
  for (const c of data.C1 || []) {
    const code = String(c.maVtvl || '').trim();
    if (!code) continue;
    c1Map.set(code.toUpperCase(), { name: String(c.tenVtvl || '').trim(), group4: String(c.nhomVtvl4 || '').trim() });
  }

  const byStaff = new Map<string, StaffPresenceExportRow>();
  let fallbackIdx = 0;

  for (const r of data.D1 || []) {
    const staffCode = String(r.maNguonLuc ?? r.hoTen ?? '').trim();
    const fullName = String(r.hoVaTen ?? r.hoTen ?? '').trim();
    const vtvlCode = String(r.maVtvl || '').trim();
    const personnelType = String(r.loaiNhanLuc || '').trim();
    if (!staffCode && !fullName && !vtvlCode) continue;

    const key = staffCode ? staffCode.toUpperCase() : `ROW_${++fallbackIdx}`;
    let entry = byStaff.get(key);
    if (!entry) {
      entry = {
        stt: byStaff.size + 1,
        staffCode,
        fullName,
        cmnvCode: '',
        cmnvName: '',
        mgmtCode: '',
        mgmtName: '',
        personnelType
      };
      byStaff.set(key, entry);
    } else {
      if (!entry.fullName && fullName) entry.fullName = fullName;
      if (!entry.personnelType && personnelType) entry.personnelType = personnelType;
    }

    if (vtvlCode) {
      const meta = c1Map.get(vtvlCode.toUpperCase());
      const vtvlName = meta?.name || '';
      if (isMgmtVtvl(vtvlCode, meta?.group4 || '')) {
        entry.mgmtCode = entry.mgmtCode ? `${entry.mgmtCode}; ${vtvlCode}` : vtvlCode;
        if (vtvlName) entry.mgmtName = entry.mgmtName ? `${entry.mgmtName}; ${vtvlName}` : vtvlName;
      } else {
        entry.cmnvCode = entry.cmnvCode ? `${entry.cmnvCode}; ${vtvlCode}` : vtvlCode;
        if (vtvlName) entry.cmnvName = entry.cmnvName ? `${entry.cmnvName}; ${vtvlName}` : vtvlName;
      }
    }
  }

  return Array.from(byStaff.values());
}

export function exportStaffPresenceExcel(
  unitCode: string,
  data: Partial<Record<ExcelSheetKey, GenericGridRow[]>>
): number {
  const rows = buildStaffPresenceRows(data);
  const aoa: (string | number)[][] = [
    ['DANH SÁCH NHÂN SỰ CÓ MẶT TẠI THỜI ĐIỂM 30/9/2026'],
    [],
    [
      'STT',
      'Mã Viên chức',
      'Họ và tên',
      'Mã VTVL CMNV/HT áp dụng',
      'Tên VTVL CMNV/HT áp dụng',
      'Mã VTVL quản lý nếu có',
      'Tên VTVL quản lý nếu có',
      'Loại nhân sự'
    ],
    ...rows.map((r) => [
      r.stt,
      r.staffCode,
      r.fullName,
      r.cmnvCode,
      r.cmnvName,
      r.mgmtCode,
      r.mgmtName,
      r.personnelType
    ])
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 7 } }];
  ws['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 26 },
    { wch: 24 },
    { wch: 30 },
    { wch: 24 },
    { wch: 28 },
    { wch: 20 }
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const uc = unitCode.trim().toUpperCase();
  XLSX.writeFile(wb, `DS_NhanSu_30_09_2026_${uc}.xlsx`);
  return rows.length;
}
