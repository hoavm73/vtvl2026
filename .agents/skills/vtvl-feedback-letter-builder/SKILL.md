---
name: vtvl-feedback-letter-builder
description: Quy chuẩn soạn thảo và xuất Công văn phản hồi đề nghị chỉnh sửa, hoàn thiện các biểu kê khai Vị trí việc làm (.docx) theo thể thức Nghị định 30/2020/NĐ-CP, học từ 12 công văn mẫu cấp Khoa của HCM-UTE kết hợp bộ máy đối chiếu tự động 15 tiêu chí Mục 8.1 và kiểm tra chéo 10 biểu HD07.
---

# Skill: Soạn thảo & Xuất Công văn Phản hồi Chỉnh sửa Biểu VTVL (`vtvl-feedback-letter-builder`)

Skill này chuẩn hóa cách tạo **Công văn đề nghị chỉnh sửa, hoàn thiện các biểu kê khai vị trí việc làm** (`.docx`) gửi từng đơn vị thuộc **Trường Đại học Công nghệ Kỹ thuật TP.HCM (HCM-UTE)** dựa trên dữ liệu thực tế của đơn vị trên hệ thống **HCM-UTE VTVL 360**.

---

## 1. Thể thức văn bản hành chính bắt buộc (Nghị định 30/2020/NĐ-CP)

- **Khổ giấy & lề chuẩn A4:** Lề trên `2,0 cm`, lề dưới `2,0 cm`, lề trái `3,0 cm`, lề phải `1,5 cm`.
- **Phông chữ:** `Times New Roman`, cỡ chữ `13 pt` cho nội dung chính, `11 pt` cho bảng biểu, giãn dòng `1.15`.
- **Nhãn dự thảo:** `DỰ THẢO` căn phải phía trên đầu trang.
- **Quốc hiệu & Cơ quan ban hành (bảng 2 cột không viền):**
  - Cột trái: `BỘ GIÁO DỤC VÀ ĐÀO TẠO` / **`TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT THÀNH PHỐ HỒ CHÍ MINH`** / `Số: …/ĐHCNKT-TCNS` / `V/v chỉnh sửa, hoàn thiện các biểu kê khai vị trí việc làm`.
  - Cột phải: **`CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM`** / **`Độc lập - Tự do - Hạnh phúc`** / *`TP. Hồ Chí Minh, ngày … tháng … năm 2026`*.
- **Kính gửi (tự nhận diện theo loại hình đơn vị):**
  - Khoa → `Trưởng Khoa …`
  - Phòng → `Trưởng Phòng …`
  - Viện → `Viện trưởng Viện …`
  - Trung tâm → `Giám đốc Trung tâm …`
  - Ban / BQL → `Trưởng Ban …`
  - Phân hiệu → `Giám đốc Phân hiệu …`

---

## 2. Cấu trúc nội dung 3 phần chuẩn hóa (kết hợp 12 công văn mẫu & 15 tiêu chí Mục 8.1)

1. **Mục I. NHẬN XÉT TỔNG QUAN BIỂU** *(5 đoạn đánh số `1.` → `5.`, in đậm tiêu đề đoạn)*:
   - `1. Nhận xét chung về toàn bộ biểu.` — Nêu tổng số nhiệm vụ (`A1`), công việc (`A2`), khối lượng (`B1`), danh mục VTVL (`C1`), nhân sự (`D1`), dự báo (`DU_BAO_5_NAM`), kết quả đối chiếu 15 tiêu chí (`Đạt X/15`) và ưu tiên chỉnh sửa trọng tâm.
   - `2. Biểu A1 – Nhiệm vụ.` — Đánh giá kỳ số liệu (`01/10/2025–30/9/2026`), nhiệm vụ chưa có công việc ở `A2`, nhiệm vụ mới/chuyển giao thiếu giải trình.
   - `3. Biểu A2 – Công việc, sản phẩm.` — Đánh giá liên kết mã `A1`/`C1`, trùng/tương đồng `Tên công việc + Sản phẩm đầu ra`, văn bản pháp lý hết hiệu lực (`TT 40/2020`).
   - `4. Biểu B1 – Khối lượng, thời gian và Biểu B2.` — Đánh giá sản lượng, phút/SP thực tế, nguồn minh chứng / dòng `"Chưa kiểm chứng"`, lệch > 30% chưa giải trình cột S và dòng `B2_CT` đang `"Chờ đối chiếu"`.
   - `5. Biểu C1, C2, C3, D1, D2 và Dự báo 5 năm.` — Đánh giá VTVL đề xuất bổ sung/điều chỉnh (`C1`), VTVL chưa có việc liên kết, độ phủ khung năng lực (`C2`), phương pháp & giờ ròng (`C3`), trùng CBVC & vượt quỹ giờ (`D1`), biên chế/giải trình (`D2` & `DU_BAO_5_NAM`).
2. **Mục II. ĐỐI CHIẾU 15 TIÊU CHÍ TỰ KIỂM TRA TRƯỚC KHI GỬI (MỤC 8.1)**:
   - Bảng 4 cột (`STT` | `Tiêu chí kiểm tra trước khi gửi (nguyên văn Mục 8.1)` | `Kết quả` | `Nhận xét tự động`).
   - Giữ **nguyên văn 100%** 15 câu tiêu chí từ `src/configs/hcmute-audit-criteria.ts` (tuyệt đối không tùy biến).
3. **Mục III. NỘI DUNG CẦN ĐIỀU CHỈNH CHI TIẾT**:
   - Bảng 4 cột theo đúng mẫu 12 công văn Khoa: `STT` | `Vị trí cần sửa` | `Nội dung cần sửa` | `Đề xuất sửa`.
   - **Quy tắc gom nhóm thông minh:** Gom các lỗi cùng quy tắc trong cùng 1 biểu thành 1 dòng bảng kèm dải ô/mã tiêu biểu (ví dụ: `1. A1_NhiemVu!E3..E39 (37 dòng)`) để công văn cô đọng, dễ đọc, đúng văn phong hành chính công vụ.

---

## 3. Tích hợp trong hệ thống HCM-UTE VTVL 360

- **Dịch vụ tạo nội dung:** `src/services/ra-soat/feedback-letter-content.ts`
- **Dịch vụ xuất tệp `.docx` (OOXML dùng `jszip`):** `src/services/ra-soat/feedback-letter-docx-builder.ts`
- **Giao diện (chỉ Admin thấy):** `src/components/nghiep-vu-don-vi/AdminFeedbackLetterCard.tsx` gắn tại tab `Tổng quan đơn vị` của `/nghiep-vu-don-vi`.
- **Tên tệp đầu ra chuẩn:** `CV_<MA_DV>_De_nghi_chinh_sua_bieu_ke_khai_VTVL.docx`.
