import * as XLSX from 'xlsx';
import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { EVAL_IMPORT_SHEET_KEYS, EvalImportSheetKey } from './eval-sheets-excel-service';

export function downloadEvalSheetsTemplateExcel(
  unitCode: string,
  unitNameVi: string,
  data: Partial<Record<ExcelSheetKey, GenericGridRow[]>>,
  target: EvalImportSheetKey | 'ALL' = 'ALL'
): void {
  const uc = unitCode.trim().toUpperCase();
  const wb = XLSX.utils.book_new();
  const keys = target === 'ALL' ? EVAL_IMPORT_SHEET_KEYS : [target];
  const c1Rows = (data.C1 && data.C1.length > 0)
    ? data.C1
    : [{
        maVtvl: `${uc}.QL33`, loaiNhanLuc: 'Viên chức', quyetDinh: 'QĐ 2266/QĐ-ĐHCNKT',
        canCuQuyGio: 'PP1 – theo cơ cấu và chức danh quản lý', trangThai: 'Tiếp tục sử dụng',
        gioRieng: '', xacNhanGioRieng: '', cheDoLamViec: 'Phổ biến (40 giờ/tuần)'
      }];
  const numOrBlank = (v: unknown): number | '' =>
    v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? '' : Number(v);

  if (keys.includes('B2_CT')) {
    const a2First = String(data.A2?.[0]?.maCongViec || `${uc}.NV01.CV01`);
    const src: Partial<GenericGridRow>[] = (data.B2_CT && data.B2_CT.length > 0)
      ? data.B2_CT
      : [{ maCongViec: a2First, loaiTacDong: 'Số hóa', congDoan: '', spApDung: '', phutTruoc: '', phutSau: '', gioGiamTrucTiep: '', gioViecMoi: '', vanBan: '', ky: '01/10/2025–30/9/2026', coSoB1: 'Trước thực hiện', trangThai: 'Đã kiểm chứng', kinhPhiTruoc: '', kinhPhiSau: '', doiChieuTrung: 'Đã đối chiếu' }];
    const aoa: (string | number)[][] = [
      [`BIỂU 5. B2_CT_TACDONG — ĐƠN VỊ ${uc} (${unitNameVi}) · CHỈ ĐIỀN CỘT NHẬP; CÁC CỘT B, N, O, P (TỰ SINH) ĐỂ TRỐNG`],
      ['Mã công việc (*)', 'Mã VTVL (Tự sinh — để trống)', 'Loại tác động (*)', 'Công đoạn (*)', 'SP áp dụng', 'Phút trước', 'Phút sau', 'Giờ giảm trực tiếp', 'Giờ việc mới', 'Nguồn/bằng chứng (*)', 'Kỳ', 'Cơ sở B1', 'Trạng thái', 'Giờ giảm hợp lệ (Tự sinh — để trống)', 'Giờ tăng hợp lệ (Tự sinh — để trống)', 'Kiểm tra (Tự sinh — để trống)', 'Kinh phí trước', 'Kinh phí sau', 'Đối chiếu trùng/phạm vi'],
      ...src.map((r) => [String(r.maCongViec || ''), '', String(r.loaiTacDong || 'Số hóa'), String(r.congDoan || ''), numOrBlank(r.spApDung), numOrBlank(r.phutTruoc), numOrBlank(r.phutSau), numOrBlank(r.gioGiamTrucTiep), numOrBlank(r.gioViecMoi), String(r.vanBan || ''), String(r.ky || '01/10/2025–30/9/2026'), String(r.coSoB1 || 'Trước thực hiện'), String(r.trangThai || 'Đã kiểm chứng'), '', '', '', numOrBlank(r.kinhPhiTruoc), numOrBlank(r.kinhPhiSau), String(r.doiChieuTrung || 'Đã đối chiếu')])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), '5. B2_CT_TacDong');
  }
  if (keys.includes('C1')) {
    const aoa: (string | number)[][] = [
      [`BIỂU 3. C1_VTVL — ĐƠN VỊ ${uc} (${unitNameVi}) · CHỈ ĐIỀN CỘT NHẬP; CÁC CỘT (TỰ SINH) ĐỂ TRỐNG ĐỂ HỆ THỐNG TỰ TÍNH`],
      ['Mã VTVL (*)', 'Tên VTVL (Tự sinh — để trống)', 'Nhóm VTVL (Tự sinh — để trống)', 'Ngạch/CD (Tự sinh — để trống)', 'Loại nhân lực (*)', 'Quyết định / Căn cứ VTVL (*)', 'Giờ chuẩn PP2 (Tự sinh — để trống)', 'Căn cứ xác định quỹ giờ (*)', 'Trạng thái (*)', 'Giờ riêng được xác nhận', 'Xác nhận giờ riêng', 'Chế độ làm việc (*)', 'Kiểm tra quỹ giờ (Tự sinh — để trống)'],
      ...c1Rows.map((r) => [String(r.maVtvl || ''), '', '', '', String(r.loaiNhanLuc || 'Viên chức'), String(r.quyetDinh || 'QĐ 2266/QĐ-ĐHCNKT'), '', String(r.canCuQuyGio || ''), String(r.trangThai || 'Tiếp tục sử dụng'), numOrBlank(r.gioRieng), String(r.xacNhanGioRieng || ''), String(r.cheDoLamViec || 'Phổ biến (40 giờ/tuần)'), ''])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), '3. C1_VTVL');
  }
  if (keys.includes('C2')) {
    const src: Partial<GenericGridRow>[] = (data.C2 && data.C2.length > 0) ? data.C2 : c1Rows.map((c) => ({ maVtvl: c.maVtvl }));
    const aoa: (string | number)[][] = [
      [`BIỂU 7. C2_NANGLUC — ĐƠN VỊ ${uc} (${unitNameVi}) · 7 CỘT NHẬP BẢN MÔ TẢ NĂNG LỰC`],
      ['Mã VTVL (*)', 'Trách nhiệm (*)', 'Năng lực chung (*)', 'Chuyên môn (*)', 'Lãnh đạo (*)', 'Căn cứ (*)', 'Nguồn bản mô tả (*)'],
      ...src.map((r) => [String(r.maVtvl || ''), String(r.trachNhiem || ''), String(r.nangLucChung || ''), String(r.chuyenMon || ''), String(r.lanhDao || ''), String(r.canCu || ''), String(r.nguonBanMoTa || '')])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), '7. C2_NangLuc');
  }
  if (keys.includes('C3')) {
    const src = (data.C3 && data.C3.length > 0)
      ? data.C3
      : c1Rows.map((c) => ({
          maVtvl: c.maVtvl, phuongPhap: String(c.maVtvl || '').includes('.QL') ? 'PP1' : 'PP2',
          nguoiPp1: String(c.maVtvl || '').includes('.QL') ? 1 : 0, nguoiCanBoTri: 1, nguonGiaiTrinh: '', trangThai: 'Đã kiểm chứng'
        }));
    const aoa: (string | number)[][] = [
      [`BIỂU 8. C3_NHUCAU — ĐƠN VỊ ${uc} (${unitNameVi}) · CÁC CỘT GIỜ B1/B2/RÒNG/CHUẨN, NGƯỜI QUY ĐỔI & CẢNH BÁO ĐỂ TRỐNG ĐỂ HỆ THỐNG TỰ TÍNH`],
      ['Mã VTVL (*)', 'Phương pháp (*)', 'Giờ B1 (Tự sinh — để trống)', 'Giờ tác động B2 (Tự sinh — để trống)', 'Giờ ròng (Tự sinh — để trống)', 'Giờ chuẩn từ C1 (Tự sinh — để trống)', 'Người quy đổi PP2 (Tự sinh — để trống)', 'Người PP1 (*)', 'Người cần bố trí (*)', 'Nguồn / Giải trình (*)', 'Cảnh báo C3 (Tự sinh — để trống)', 'Trạng thái (*)'],
      ...src.map((r) => [String(r.maVtvl || ''), String(r.phuongPhap || 'PP2'), '', '', '', '', '', numOrBlank(r.nguoiPp1) === '' ? 0 : Number(r.nguoiPp1), numOrBlank(r.nguoiCanBoTri), String(r.nguonGiaiTrinh || ''), '', String(r.trangThai || 'Đã kiểm chứng')])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), '8. C3_NhuCau');
  }
  if (keys.includes('DU_BAO')) {
    const years = ['2027', '2028', '2029', '2030', '2031'];
    const src = (data.DU_BAO && data.DU_BAO.length > 0)
      ? data.DU_BAO
      : c1Rows.flatMap((c) => years.map((nam) => ({ maVtvl: c.maVtvl, nam, bienDong: 0, noiDungThayDoi: 'Không đổi', canCuNguon: 'KHCL Trường 2025-2030' })));
    const aoa: (string | number)[][] = [
      [`BIỂU 10. DU_BAO_5_NAM — ĐƠN VỊ ${uc} (${unitNameVi}) · BIẾN ĐỘNG CỘNG DỒN TỪNG NĂM; CỘT NGƯỜI C3, NGƯỜI CẦN BỐ TRÍ NĂM & KIỂM TRA ĐỂ TRỐNG`],
      ['Mã VTVL (*)', 'Năm dự báo (*)', 'Biến động từng năm (+/- người, 0 nếu không đổi) (*)', 'Nội dung thay đổi (*)', 'Căn cứ nguồn (*)', 'Người C3 năm cơ sở (Tự sinh — để trống)', 'Người cần bố trí trong năm (Tự sinh — để trống)', 'Kiểm tra, đối chiếu (Tự sinh — để trống)'],
      ...src.map((r) => [String(r.maVtvl || ''), String(r.nam || '2027'), numOrBlank(r.bienDong), String(r.noiDungThayDoi || ''), String(r.canCuNguon || ''), '', '', ''])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), '10. DU_BAO_5_NAM');
  }
  if (keys.includes('D2')) {
    const years = ['2027', '2028', '2029', '2030', '2031'];
    const src = (data.D2 && data.D2.length > 0)
      ? data.D2
      : c1Rows.flatMap((c) => years.map((nam) => ({ maVtvl: c.maVtvl, nam, bienCheGiao: 0, deNghiDieuChinh: 0, nguonGiaiTrinh: '', trangThai: 'Đã hoàn thành ở đơn vị' })));
    const aoa: (string | number)[][] = [
      [`BIỂU 11. D2_PHUONGAN — ĐƠN VỊ ${uc} (${unitNameVi}) · CỘT NGƯỜI CẦN BỐ TRÍ (TỪ DỰ BÁO), NGƯỜI CÓ THỂ BỐ TRÍ (TỪ D1) & CẢNH BÁO ĐỂ TRỐNG`],
      ['Mã VTVL (*)', 'Năm phương án (*)', 'Người cần bố trí trong năm (Tự sinh — để trống)', 'Người có thể bố trí từ D1 (Tự sinh — để trống)', 'Biên chế được giao (*)', 'Đề nghị điều chỉnh (0 nếu không đổi) (*)', 'Nguồn / Giải trình (*)', 'Cảnh báo D2 (Tự sinh — để trống)', 'Trạng thái (*)'],
      ...src.map((r) => [String(r.maVtvl || ''), String(r.nam || '2027'), '', '', numOrBlank(r.bienCheGiao), numOrBlank(r.deNghiDieuChinh), String(r.nguonGiaiTrinh || ''), '', String(r.trangThai || 'Đã hoàn thành ở đơn vị')])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), '11. D2_PhuongAn');
  }

  const suffix = target === 'ALL' ? 'C1_C2_C3_DuBao_D2' : target;
  XLSX.writeFile(wb, `Mau_ChiCotNhap_${suffix}_${uc}.xlsx`);
}
