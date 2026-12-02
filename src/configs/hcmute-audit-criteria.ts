/**
 * 15 tiêu chí tự kiểm tra tại đơn vị trước khi gửi hồ sơ
 * Trích nguyên văn 100% từ Mục H.8.1 — Công văn hướng dẫn rà soát, hoàn thiện VTVL,
 * xác định nhu cầu nhân lực giai đoạn 2027–2031 của Trường Đại học Công nghệ Kỹ thuật TP.HCM (HCM-UTE).
 * Tuyệt đối không tùy biến hay rút gọn câu chữ.
 */
export type PreSubmitEvalStatus = 'pass' | 'fail' | 'warning' | 'manual';

export interface PreSubmitCriterionEvaluation {
  code: string;
  status: PreSubmitEvalStatus;
  issueCount: number;
  remark: string;
}

export interface PreSubmitCriterionItem {
  stt: number;
  code: string;
  sheet: string;
  level: 'Phải sửa' | 'Cần bổ sung căn cứ' | 'Nên xem lại';
  textVerbatim: string;
}

export const PRE_SUBMIT_VERBATIM_CRITERIA: PreSubmitCriterionItem[] = [
  {
    stt: 1,
    code: 'TC-01',
    sheet: '1. A1_NhiemVu',
    level: 'Phải sửa',
    textVerbatim: 'Tất cả nhiệm vụ của đơn vị theo Quyết định 2266 đã được đối chiếu hay chưa?'
  },
  {
    stt: 2,
    code: 'TC-02',
    sheet: '1. A1_NhiemVu',
    level: 'Cần bổ sung căn cứ',
    textVerbatim: 'Nhiệm vụ mới, chuyển giao, chưa triển khai đã được giải trình hay chưa?'
  },
  {
    stt: 3,
    code: 'TC-03',
    sheet: '2. A2 & 4. B1',
    level: 'Phải sửa',
    textVerbatim: 'Công việc và sản phẩm có mã liên kết thống nhất hay chưa?'
  },
  {
    stt: 4,
    code: 'TC-04',
    sheet: '2. A2, 4. B1 & 5. B2_CT',
    level: 'Phải sửa',
    textVerbatim: 'Có sản phẩm hoặc thời gian lao động nào bị tính trùng hay không?'
  },
  {
    stt: 5,
    code: 'TC-05',
    sheet: '3. C1_VTVL',
    level: 'Phải sửa',
    textVerbatim: 'Tất cả VTVL đều sử dụng mã và tên đúng danh mục chung chưa?'
  },
  {
    stt: 6,
    code: 'TC-06',
    sheet: '3. C1_VTVL',
    level: 'Nên xem lại',
    textVerbatim: 'Các VTVL đề xuất bổ sung, điều chỉnh đã được tách riêng chưa?'
  },
  {
    stt: 7,
    code: 'TC-07',
    sheet: '7. C2_NangLuc',
    level: 'Nên xem lại',
    textVerbatim: 'Bản mô tả công việc và khung năng lực có phản ánh nhiệm vụ thực tế chưa?'
  },
  {
    stt: 8,
    code: 'TC-08',
    sheet: '4. B1_KhoiLuong',
    level: 'Phải sửa',
    textVerbatim: 'Các định mức sử dụng đã đúng đối tượng, thời điểm và phạm vi chưa?'
  },
  {
    stt: 9,
    code: 'TC-09',
    sheet: '4. B1 & 9. D1',
    level: 'Cần bổ sung căn cứ',
    textVerbatim: 'Các dữ liệu thiếu đã được ghi trạng thái chưa kiểm chứng chưa?'
  },
  {
    stt: 10,
    code: 'TC-10',
    sheet: '8. C3_NhuCau',
    level: 'Phải sửa',
    textVerbatim: 'Đã lựa chọn đúng phương pháp cho từng phần việc chưa?'
  },
  {
    stt: 11,
    code: 'TC-11',
    sheet: '8. C3 & 11. D2',
    level: 'Phải sửa',
    textVerbatim: 'Có nhầm lẫn giữa người quy đổi, người cần bố trí và biên chế không?'
  },
  {
    stt: 12,
    code: 'TC-12',
    sheet: '9. D1_NhanLuc',
    level: 'Phải sửa',
    textVerbatim: 'Nhân lực kiêm nhiệm đã được kiểm soát để tránh tính trùng chưa?'
  },
  {
    stt: 13,
    code: 'TC-13',
    sheet: '9. D1 & 10. DU_BAO',
    level: 'Phải sửa',
    textVerbatim: 'Nguồn lực hiện có và dự báo đã tách biệt chưa?'
  },
  {
    stt: 14,
    code: 'TC-14',
    sheet: '10. DU_BAO & 11. D2',
    level: 'Cần bổ sung căn cứ',
    textVerbatim: 'Phương án từng năm có giải trình và căn cứ hay chưa?'
  },
  {
    stt: 15,
    code: 'TC-15',
    sheet: 'Toàn bộ hồ sơ',
    level: 'Cần bổ sung căn cứ',
    textVerbatim: 'Hồ sơ có đầy đủ minh chứng, người kiểm tra và người xác nhận chưa?'
  }
];
