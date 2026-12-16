import * as XLSX from 'xlsx';
import { GenericGridRow } from '@/components/excel-grid/excel-grid-types';

const VALID_LOAI_TD = [
  'Số hóa',
  'Cải tiến quy trình',
  'Thuê dịch vụ/đặt hàng',
  'Tự chủ',
  'Xã hội hóa',
  'Công việc mới phát sinh'
];
const VALID_CO_SO = ['Trước thực hiện', 'Sau thực hiện'];
const VALID_TRANG_THAI = ['Đã kiểm chứng', 'Chưa kiểm chứng', 'Ước lượng tham khảo'];
const VALID_DOI_CHIEU = ['Đã đối chiếu', 'Chờ đối chiếu'];

const normH = (v: unknown): string =>
  String(v ?? '').toLowerCase().replace(/\(\*\)/g, '').replace(/\s+/g, ' ').trim();

const parseOptNum = (v: unknown): number | '' => {
  if (v === undefined || v === null || String(v).trim() === '') return '';
  const n = Number(String(v).replace(/,/g, '.').trim());
  return Number.isNaN(n) ? '' : n;
};

function findB2CtHeaderRow(aoa: unknown[][]): number {
  for (let i = 0; i < Math.min(aoa.length, 10); i += 1) {
    const joined = (aoa[i] || []).map(normH).join(' | ');
    if (joined.includes('mã công việc') || joined.includes('ma cong viec')) return i;
  }
  return -1;
}

export function parseB2CtExcelSheet(params: {
  ws: XLSX.WorkSheet;
  sheetName: string;
  unitCode: string;
  existingA2: GenericGridRow[];
  ts: string;
}): { rows: GenericGridRow[]; ignoredAutoColumns: string[]; errors: string[] } {
  const { ws, sheetName: sName, existingA2, ts } = params;
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  const hIdx = findB2CtHeaderRow(aoa);
  const errors: string[] = [];
  const rows: GenericGridRow[] = [];
  const ignoredAutoColumns: string[] = [];
  if (hIdx < 0) {
    errors.push(`[${sName}] Không tìm thấy dòng tiêu đề có cột "Mã công việc".`);
    return { rows, ignoredAutoColumns, errors };
  }

  const colIdx: Record<string, number> = {};
  (aoa[hIdx] || []).forEach((cell, idx) => {
    const h = normH(cell);
    if (!h) return;
    if (h.includes('tự sinh') || h.includes('mã vtvl') || h.includes('giờ giảm hợp lệ') || h.includes('giờ tăng hợp lệ') || h === 'kiểm tra') {
      ignoredAutoColumns.push(String(cell).trim());
      return;
    }
    if (h.includes('mã công việc') || h.includes('ma cong viec')) colIdx.maCongViec = idx;
    else if (h.includes('loại tác động')) colIdx.loaiTacDong = idx;
    else if (h.includes('công đoạn')) colIdx.congDoan = idx;
    else if (h.includes('sp áp dụng') || h.includes('số sp')) colIdx.spApDung = idx;
    else if (h.includes('phút trước')) colIdx.phutTruoc = idx;
    else if (h.includes('phút sau')) colIdx.phutSau = idx;
    else if (h.includes('giờ giảm trực tiếp')) colIdx.gioGiamTrucTiep = idx;
    else if (h.includes('giờ việc mới')) colIdx.gioViecMoi = idx;
    else if (h.includes('giờ biến động')) colIdx.gioBienDong = idx;
    else if (h.includes('nguồn') || h.includes('bằng chứng') || h.includes('văn bản')) colIdx.vanBan = idx;
    else if (h === 'kỳ' || h.startsWith('kỳ ')) colIdx.ky = idx;
    else if (h.includes('cơ sở b1')) colIdx.coSoB1 = idx;
    else if (h.includes('trạng thái')) colIdx.trangThai = idx;
    else if (h.includes('kinh phí trước')) colIdx.kinhPhiTruoc = idx;
    else if (h.includes('kinh phí sau')) colIdx.kinhPhiSau = idx;
    else if (h.includes('đối chiếu')) colIdx.doiChieuTrung = idx;
  });

  const validA2 = new Set(existingA2.map((r) => String(r.maCongViec || '').trim().toUpperCase()).filter(Boolean));

  for (let i = hIdx + 1; i < aoa.length; i += 1) {
    const r = aoa[i] || [];
    const maCongViec = colIdx.maCongViec !== undefined ? String(r[colIdx.maCongViec] ?? '').trim() : '';
    if (!maCongViec && r.every((c) => String(c ?? '').trim() === '')) continue;
    const ln = i + 1;
    if (!maCongViec) { errors.push(`[${sName} dòng ${ln}] Thiếu Mã công việc.`); continue; }
    if (validA2.size > 0 && !validA2.has(maCongViec.toUpperCase())) {
      errors.push(`[${sName} dòng ${ln}] Mã công việc "${maCongViec}" chưa có trong Biểu A2.`);
      continue;
    }

    const loaiTacDong = colIdx.loaiTacDong !== undefined ? String(r[colIdx.loaiTacDong] ?? '').trim() : '';
    const congDoan = colIdx.congDoan !== undefined ? String(r[colIdx.congDoan] ?? '').trim() : '';
    const vanBan = colIdx.vanBan !== undefined ? String(r[colIdx.vanBan] ?? '').trim() : '';
    if (!VALID_LOAI_TD.includes(loaiTacDong)) errors.push(`[${sName} dòng ${ln}] Loại tác động "${loaiTacDong}" không hợp lệ.`);
    if (!congDoan) errors.push(`[${sName} dòng ${ln}] Thiếu Công đoạn.`);
    if (!vanBan) errors.push(`[${sName} dòng ${ln}] Thiếu Nguồn/bằng chứng.`);

    const rawCoSo = colIdx.coSoB1 !== undefined ? String(r[colIdx.coSoB1] ?? '').trim() : '';
    const rawSt = colIdx.trangThai !== undefined ? String(r[colIdx.trangThai] ?? '').trim() : '';
    const rawDc = colIdx.doiChieuTrung !== undefined ? String(r[colIdx.doiChieuTrung] ?? '').trim() : '';
    const gioBienDong = colIdx.gioBienDong !== undefined ? parseOptNum(r[colIdx.gioBienDong]) : '';

    rows.push({
      id: `b2ct-imp-${ts}-${i}`,
      maCongViec,
      loaiTacDong: loaiTacDong || 'Số hóa',
      congDoan,
      spApDung: colIdx.spApDung !== undefined ? parseOptNum(r[colIdx.spApDung]) : '',
      phutTruoc: colIdx.phutTruoc !== undefined ? parseOptNum(r[colIdx.phutTruoc]) : '',
      phutSau: colIdx.phutSau !== undefined ? parseOptNum(r[colIdx.phutSau]) : '',
      gioGiamTrucTiep: colIdx.gioGiamTrucTiep !== undefined ? parseOptNum(r[colIdx.gioGiamTrucTiep]) : '',
      gioViecMoi: colIdx.gioViecMoi !== undefined ? parseOptNum(r[colIdx.gioViecMoi]) : '',
      ...(gioBienDong !== '' ? { gioBienDong } : {}),
      vanBan,
      ky: (colIdx.ky !== undefined ? String(r[colIdx.ky] ?? '').trim() : '') || '01/10/2025–30/9/2026',
      coSoB1: VALID_CO_SO.includes(rawCoSo) ? rawCoSo : 'Trước thực hiện',
      trangThai: VALID_TRANG_THAI.includes(rawSt) ? rawSt : 'Đã kiểm chứng',
      kinhPhiTruoc: colIdx.kinhPhiTruoc !== undefined ? parseOptNum(r[colIdx.kinhPhiTruoc]) : '',
      kinhPhiSau: colIdx.kinhPhiSau !== undefined ? parseOptNum(r[colIdx.kinhPhiSau]) : '',
      doiChieuTrung: VALID_DOI_CHIEU.includes(rawDc) ? rawDc : 'Đã đối chiếu'
    });
  }
  if (rows.length === 0 && errors.length === 0) errors.push(`[${sName}] Không có dòng dữ liệu nào.`);
  return { rows, ignoredAutoColumns, errors };
}
