import { ExcelSheetKey, ExcelSheetMeta } from './excel-grid-types';
import { A1_STATUS_OPTIONS } from '@/services/a1/a1-validation';

export const CORE_EXCEL_SHEET_METAS: Record<
  'A1' | 'A2' | 'B1' | 'B2_CT' | 'B2' | 'C1',
  ExcelSheetMeta
> = {
  A1: {
    key: 'A1',
    stepNum: 1,
    sheetNumberPrefix: '1',
    sheetName: '1. A1_NhiemVu',
    shortLabel: '1. A1_NhiemVu',
    title: 'Rà soát nhiệm vụ theo Quyết định 2266/QĐ-ĐHCNKT',
    guideDesc: 'Biểu 1 (Bước 1 nghiệp vụ): Rà soát chức năng, nhiệm vụ được giao theo QĐ chức năng nhiệm vụ (QĐ 2266, Phụ lục 18) và phân loại tiếp tục thực hiện.',
    ruleHint: 'Mã nhiệm vụ chuẩn: [MÃ_ĐV].NV[01..99] (ví dụ: TCNS.NV01). Mỗi nhiệm vụ có một mã riêng, tự động tăng dần khi thêm mới.',
    columns: [
      { colLetter: 'A', field: 'maNhiemVu', headerName: 'Mã nhiệm vụ ([ĐV].NVxx)', width: '170px', isFormula: true, formulaHint: 'Tự động cấp mã nhiệm vụ tăng dần ([MÃ_ĐV].NVxx)' },
      { colLetter: 'B', field: 'tenNhiemVu', headerName: 'Tên nhiệm vụ được giao', width: '480px', required: true },
      { colLetter: 'C', field: 'coQuan', headerName: 'Cơ quan / Đơn vị thực hiện', width: '250px', required: true },
      { colLetter: 'D', field: 'canCu', headerName: 'Căn cứ giao nhiệm vụ (QĐ 2266)', width: '280px', required: true },
      { colLetter: 'E', field: 'ky', headerName: 'Kỳ số liệu', width: '160px', required: true },
      { colLetter: 'F', field: 'trangThai', headerName: 'Trạng thái', width: '170px', type: 'select', required: true, selectOptions: [...A1_STATUS_OPTIONS] },
      { colLetter: 'G', field: 'nguon', headerName: 'Nguồn dữ liệu / Quyết định', width: '260px', required: true }
    ]
  },
  A2: {
    key: 'A2',
    stepNum: 2,
    sheetNumberPrefix: '2',
    sheetName: '2. A2_CongViec',
    shortLabel: '2. A2_CongViec',
    title: 'Phân rã công việc gắn Mã nhiệm vụ & Mã VTVL',
    guideDesc: 'Biểu 2 (Bước 2 nghiệp vụ): Dữ liệu được nhận và tổng hợp tự động từ Phiếu kê khai công việc cá nhân của đơn vị (hoặc nút Nhập Excel A2). Đơn vị rà soát danh mục công việc, sản phẩm đầu ra, đơn vị tính và Mã VTVL chịu trách nhiệm.',
    ruleHint: 'Dữ liệu nhận từ phiếu khai của đơn vị (không thêm dòng thủ công). Mã công việc chuẩn: [Mã nhiệm vụ].CV[01..99]. Tự động kế thừa mã nhiệm vụ A1.',
    columns: [
      { colLetter: 'A', field: 'maCongViec', headerName: 'Mã công việc ([NV].CVxx)', width: '170px', isFormula: true, formulaHint: 'Tự động sinh mã công việc theo Mã nhiệm vụ ([Mã NV].CVxx)' },
      { colLetter: 'B', field: 'maNhiemVu', headerName: 'Mã nhiệm vụ (A1)', width: '140px', type: 'select', required: true, dynamicOptionsKey: 'missionList' },
      { colLetter: 'C', field: 'maVtvl', headerName: 'Mã VTVL (từ C1)', width: '130px', type: 'select', required: true, dynamicOptionsKey: 'vtvlList' },
      { colLetter: 'D', field: 'tenCongViec', headerName: 'Tên công việc cụ thể', width: '420px', required: true },
      { colLetter: 'E', field: 'sanPham', headerName: 'Sản phẩm đầu ra', width: '250px', required: true },
      { colLetter: 'F', field: 'dvt', headerName: 'Đơn vị tính', width: '130px', required: true },
      { colLetter: 'G', field: 'chatLuong', headerName: 'Yêu cầu chất lượng', width: '250px', required: true },
      { colLetter: 'H', field: 'canCu', headerName: 'Căn cứ (nguồn tài liệu)', width: '240px', required: true },
      { colLetter: 'I', field: 'maVtvlPhoiHop', headerName: 'Mã VTVL phối hợp', width: '150px', type: 'select', dynamicOptionsKey: 'vtvlList' },
      { colLetter: 'J', field: 'trangThaiPhieu', headerName: 'Trạng thái phiếu', width: '120px', type: 'select', required: true, selectOptions: ['Đã duyệt', 'Đã nộp', 'Nháp'] }
    ]
  },
  C1: {
    key: 'C1',
    stepNum: 3,
    sheetNumberPrefix: '3',
    sheetName: '3. C1_VTVL',
    shortLabel: '3. C1_VTVL',
    title: 'Khai danh mục VTVL & Quỹ giờ chuẩn PP2',
    guideDesc: 'Biểu 3 (Bước 3 nghiệp vụ): Khai danh mục VTVL của đơn vị, chọn chế độ làm việc và xác định quỹ giờ chuẩn PP2 (1.904h hoặc 1.760h).',
    ruleHint: 'Áp dụng mã Phụ lục I (QL10–QL60, CM63–CM113, HT26–HT62) theo quy định HCM-UTE.',
    columns: [
      { colLetter: 'A', field: 'maVtvl', headerName: 'Mã VTVL (Danh mục chuẩn)', width: '170px', type: 'select', required: true, dynamicOptionsKey: 'pl1VtvlList', allowCustom: false },
      { colLetter: 'B', field: 'tenVtvl', headerName: 'Tên VTVL chuẩn (chỉ đọc)', width: '260px', isFormula: true, formulaHint: 'Tự động điền từ Danh mục VTVL chuẩn cấp Trường (chỉ Admin/TCNS được sửa)' },
      { colLetter: 'B1', field: 'nhomVtvl4', headerName: 'Nhóm VTVL chuẩn', width: '220px', isFormula: true, formulaHint: 'Tự động điền từ Danh mục VTVL chuẩn cấp Trường' },
      { colLetter: 'B2', field: 'maNgach', headerName: 'Ngạch / Chức danh chuẩn', width: '150px', isFormula: true, formulaHint: 'Tự động điền từ Danh mục VTVL chuẩn cấp Trường' },
      { colLetter: 'C', field: 'loaiNhanLuc', headerName: 'Loại nhân lực', width: '130px', type: 'select', required: true, selectOptions: ['Viên chức', 'Hợp đồng lao động', 'Hợp đồng khoán việc', 'Thuê dịch vụ'] },
      { colLetter: 'D', field: 'quyetDinh', headerName: 'Quyết định / Căn cứ VTVL', width: '200px', required: true },
      { colLetter: 'E', field: 'gioChuanPp2', headerName: 'Giờ chuẩn PP2', width: '110px', isFormula: true, formulaHint: '=IF(J="Đặc thù",1760,1904)' },
      { colLetter: 'F', field: 'canCuQuyGio', headerName: 'Căn cứ xác định quỹ giờ', width: '220px', required: true },
      { colLetter: 'G', field: 'trangThai', headerName: 'Trạng thái', width: '150px', type: 'select', required: true, selectOptions: ['Tiếp tục sử dụng', 'Cần cập nhật', 'Đề nghị bổ sung', 'Đề nghị sửa đổi', 'Đề nghị bãi bỏ'] },
      { colLetter: 'H', field: 'gioRieng', headerName: 'Giờ riêng được xác nhận', width: '110px' },
      { colLetter: 'I', field: 'xacNhanGioRieng', headerName: 'Xác nhận giờ riêng', width: '130px' },
      { colLetter: 'J', field: 'cheDoLamViec', headerName: 'Chế độ làm việc', width: '170px', type: 'select', required: true, selectOptions: ['Phổ biến (40 giờ/tuần)', 'Đặc thù'] },
      { colLetter: 'K', field: 'kiemTra', headerName: 'Kiểm tra quỹ giờ', width: '100px', type: 'status', isFormula: true, formulaHint: '=IF(E>0,"ĐẠT","LỖI")' }
    ]
  },
  B1: {
    key: 'B1',
    stepNum: 4,
    sheetNumberPrefix: '4',
    sheetName: '4. B1_KhoiLuong',
    shortLabel: '4. B1_KhoiLuong',
    title: 'Khối lượng sản phẩm & thời gian thực tế kỳ 2025–2026',
    guideDesc: 'Biểu 4 (Bước 4 nghiệp vụ): Kê khai sản lượng thực tế trong 12 tháng (Cột C), số phút đo thực tế (Cột D), công thức tự tính Giờ SP và Giờ tổng.',
    ruleHint: 'Mã VTVL (Cột B) tự lấy từ A2; Giờ SP (Cột F) = Cột C × Cột P / 60; Giờ tổng (Cột G) = F + E.',
    columns: [
      { colLetter: 'A', field: 'maCongViec', headerName: 'Mã công việc', width: '160px', type: 'select', required: true, dynamicOptionsKey: 'taskList' },
      { colLetter: 'B', field: 'maVtvl', headerName: 'Mã VTVL', width: '120px', isFormula: true, formulaHint: '=INDEX(A2!C,MATCH(A,A2!A,0))' },
      { colLetter: 'C', field: 'soSpNam', headerName: 'Số SP/năm', width: '100px', type: 'number', required: true },
      { colLetter: 'D', field: 'phutThucTe', headerName: 'Phút/SP (thực tế)', width: '120px', type: 'number', required: true },
      { colLetter: 'E', field: 'gioBoSung', headerName: 'Giờ bổ sung', width: '110px', type: 'number', required: true },
      { colLetter: 'F', field: 'gioSp', headerName: 'Giờ SP (công thức)', width: '130px', isFormula: true, formulaHint: '=ROUND(C*P/60,2)' },
      { colLetter: 'G', field: 'gioTong', headerName: 'Giờ tổng (công thức)', width: '130px', isFormula: true, formulaHint: '=ROUND(F+E,2)' },
      { colLetter: 'H', field: 'nguon', headerName: 'Nguồn số liệu sản lượng', width: '200px', required: true },
      { colLetter: 'I', field: 'ppThucTe', headerName: 'PP đo thực tế', width: '120px', type: 'select', required: true, selectOptions: ['bấm giờ', 'nhật ký công việc', 'ước lượng chuyên gia'] },
      { colLetter: 'P', field: 'phutApDung', headerName: 'Phút/SP áp dụng', width: '120px', isFormula: true, formulaHint: '=IF(D>0,D,INDEX(DM_SP!E,...))' },
      { colLetter: 'R', field: 'canhBao', headerName: 'Cảnh báo dữ liệu', width: '160px', type: 'status', isFormula: true, formulaHint: '=IF(AND(S<>"",LEFT(S,12)<>"Đã xác nhận:"),"CHỜ XÁC NHẬN KHÁC CHUẨN",IF(G>0,"ĐẠT","CHƯA ĐẠT"))' },
      { colLetter: 'S', field: 'giaiTrinhKhacChuan', headerName: 'Giải trình khác chuẩn (Cột S)', width: '260px' },
      { colLetter: 'T', field: 'trangThaiPhieu', headerName: 'Trạng thái phiếu', width: '120px', type: 'select', required: true, selectOptions: ['Đã duyệt', 'Đã nộp', 'Nháp'] }
    ]
  },
  B2_CT: {
    key: 'B2_CT',
    stepNum: 5,
    sheetNumberPrefix: '5',
    sheetName: '5. B2_CT_TacDong',
    shortLabel: '5. B2_CT_TacDong',
    title: 'Chuyển đổi số, tự chủ, thuê dịch vụ',
    guideDesc: 'Biểu 5 (chuẩn HD07 — 19 cột A–S): Kê khai chi tiết công đoạn số hóa, cải tiến quy trình, tự chủ, thuê dịch vụ hoặc công việc mới phát sinh; tự tính giờ giảm = SP áp dụng × (Phút trước − Phút sau) / 60.',
    ruleHint: 'Nhập SP áp dụng (E), Phút trước (F), Phút sau (G) để tự tính Giờ giảm trực tiếp (H); hoặc nhập Giờ việc mới (I) nếu phát sinh việc mới.',
    columns: [
      { colLetter: 'A', field: 'maCongViec', headerName: 'Mã công việc', width: '160px', type: 'select', required: true, dynamicOptionsKey: 'taskList' },
      { colLetter: 'B', field: 'maVtvl', headerName: 'Mã VTVL', width: '120px', isFormula: true, formulaHint: '=INDEX(A2!C,MATCH(A,A2!A,0))' },
      { colLetter: 'C', field: 'loaiTacDong', headerName: 'Loại tác động', width: '165px', type: 'select', required: true, selectOptions: ['Số hóa', 'Cải tiến quy trình', 'Thuê dịch vụ/đặt hàng', 'Tự chủ', 'Xã hội hóa', 'Công việc mới phát sinh'] },
      { colLetter: 'D', field: 'congDoan', headerName: 'Công đoạn', width: '230px', required: true },
      { colLetter: 'E', field: 'spApDung', headerName: 'SP áp dụng', width: '110px', type: 'number' },
      { colLetter: 'F', field: 'phutTruoc', headerName: 'Phút trước', width: '105px', type: 'number' },
      { colLetter: 'G', field: 'phutSau', headerName: 'Phút sau', width: '100px', type: 'number' },
      { colLetter: 'H', field: 'gioGiamTrucTiep', headerName: 'Giờ giảm trực tiếp', width: '130px', type: 'number', formulaHint: '=ROUND(E*(F-G)/60,2)' },
      { colLetter: 'I', field: 'gioViecMoi', headerName: 'Giờ việc mới', width: '115px', type: 'number' },
      { colLetter: 'J', field: 'vanBan', headerName: 'Nguồn/bằng chứng', width: '220px', required: true },
      { colLetter: 'K', field: 'ky', headerName: 'Kỳ', width: '140px' },
      { colLetter: 'L', field: 'coSoB1', headerName: 'Cơ sở B1', width: '135px', type: 'select', selectOptions: ['Trước thực hiện', 'Sau thực hiện'] },
      { colLetter: 'M', field: 'trangThai', headerName: 'Trạng thái', width: '150px', type: 'select', selectOptions: ['Đã kiểm chứng', 'Chưa kiểm chứng', 'Ước lượng tham khảo'] },
      { colLetter: 'N', field: 'gioGiamHopLe', headerName: 'Giờ giảm hợp lệ', width: '125px', isFormula: true, formulaHint: '=IF(M="Ước lượng tham khảo",0,H)' },
      { colLetter: 'O', field: 'gioTangHopLe', headerName: 'Giờ tăng hợp lệ', width: '125px', isFormula: true, formulaHint: '=IF(M="Ước lượng tham khảo",0,I)' },
      { colLetter: 'P', field: 'kiemTra', headerName: 'Kiểm tra', width: '165px', type: 'status', isFormula: true },
      { colLetter: 'Q', field: 'kinhPhiTruoc', headerName: 'Kinh phí trước', width: '125px', type: 'number' },
      { colLetter: 'R', field: 'kinhPhiSau', headerName: 'Kinh phí sau', width: '120px', type: 'number' },
      { colLetter: 'S', field: 'doiChieuTrung', headerName: 'Đối chiếu trùng/phạm vi', width: '165px', type: 'select', selectOptions: ['Đã đối chiếu', 'Chờ đối chiếu'] }
    ]
  },
  B2: {
    key: 'B2',
    stepNum: 6,
    sheetNumberPrefix: '6',
    sheetName: '6. B2_ThayDoi',
    shortLabel: '6. B2_ThayDoi',
    title: 'Tổng hợp giờ tăng/giảm tự động từ Biểu 5. B2_CT',
    guideDesc: 'Biểu 6 (chuẩn HD07 — 9 cột A–I): Bảng tổng hợp tự động bằng công thức SUMIFS từ Biểu 5. B2_CT_TacDong theo từng Mã công việc và Mã VTVL.',
    ruleHint: 'Giờ tác động ròng (Cột F) = Giờ việc mới (E) − Giờ giảm số hóa (C) − Giờ giảm thuê/TCh/XHH (D).',
    columns: [
      { colLetter: 'A', field: 'maCongViec', headerName: 'Mã công việc', width: '155px', isFormula: true, formulaHint: 'Tự động tổng hợp từ Biểu 5. B2_CT_TacDong' },
      { colLetter: 'B', field: 'maVtvl', headerName: 'Mã VTVL', width: '125px', isFormula: true, formulaHint: '=INDEX(B1!B,MATCH(A,B1!A,0))' },
      { colLetter: 'C', field: 'gioGiamSoHoa', headerName: 'Giờ giảm số hóa', width: '130px', isFormula: true, formulaHint: '=SUMIFS(B2_CT!N,B2_CT!A,A,B2_CT!C,"Số hóa")' },
      { colLetter: 'D', field: 'gioGiamThue', headerName: 'Giờ giảm thuê/TCh/XHH', width: '155px', isFormula: true, formulaHint: '=SUMIFS(B2_CT!N,B2_CT!A,A,...)' },
      { colLetter: 'E', field: 'gioViecMoi', headerName: 'Giờ việc mới', width: '120px', isFormula: true, formulaHint: '=SUMIFS(B2_CT!O,B2_CT!A,A)' },
      { colLetter: 'F', field: 'gioTacDongRong', headerName: 'Giờ tác động ròng', width: '140px', isFormula: true, formulaHint: '=ROUND(E-C-D,2)' },
      { colLetter: 'G', field: 'trangThai', headerName: 'Trạng thái', width: '145px', isFormula: true },
      { colLetter: 'H', field: 'soDongChiTiet', headerName: 'Số dòng chi tiết', width: '125px', isFormula: true, formulaHint: '=COUNTIF(B2_CT!A,A)' },
      { colLetter: 'I', field: 'canhBao', headerName: 'Cảnh báo', width: '165px', type: 'status', isFormula: true }
    ]
  }
};
