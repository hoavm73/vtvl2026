# Danh mục sản phẩm đầu ra chuẩn toàn Trường (`dm_san_pham_dau_ra`)

Ghi nhận quyết định kỹ thuật (Rule 9 – AGENTS.md) cho chức năng chuẩn hoá sản phẩm đầu ra của công việc (Biểu `2. A2_CongViec` và phiếu công việc) trên HCM-UTE VTVL 360.

## 1. Lược đồ CSDL

- Bảng mới **`public.dm_san_pham_dau_ra`**, migration `prisma/migrations/20261209190000_add_dm_san_pham_dau_ra/migration.sql`, model Prisma `dm_san_pham_dau_ra`.
- Bảng **độc lập**, không có khóa ngoại và không sửa bảng hiện có (khác với bảng `dm_san_pham` là danh mục định mức phút/SP của biểu `11. DM_SAN_PHAM`).
- Cột chính: `ma_sp` (khóa, dạng `SP.<Nhóm I–VI>.<STT>`), `ten_chuan`, `don_vi_tinh`, `nhom_la_ma`, `bien_the` (JSONB – các tên đang dùng đã ánh xạ về tên chuẩn), `so_lan_dung`, `don_vi_dung` (JSONB), `dang_dung`.
- Môi trường chưa cấu hình `DATABASE_URL` dùng tệp `.data/product_output_catalog.json` (chỉ phục vụ phát triển cục bộ).

## 2. Luồng nghiệp vụ

1. **Gom nhóm đề xuất (2.1):** `GET /api/admin/product-catalog?proposal=1` đọc sản phẩm tại Biểu A2 của hồ sơ mới nhất từng đơn vị, chuẩn hóa chuỗi, chia khối theo từ đầu tiên và gom tương đồng ≥ 80% (`src/services/products/product-catalog-clustering.ts`).
2. **Xuất Excel để TCNS duyệt (2.2):** sheet `DM_SP_CHUAN` (mã, tên chuẩn, ĐVT, nhóm) và `ANH_XA_TEN_DANG_DUNG` (tên đang dùng → mã chuẩn).
3. **Nạp danh mục & chuẩn hoá (2.3):** nạp lại tệp đã duyệt (`action: 'import'`, ghi đè trong 1 giao dịch). Chuẩn hoá hàng loạt (`action: 'normalize'`) luôn **xem trước** trước khi áp dụng; chỉ thay các tên là *biến thể đã ánh xạ*, bỏ qua hồ sơ `approved`/`archived`, mỗi đơn vị tạo 1 phiên bản mới (khôi phục được tại *Lịch sử & khôi phục*) và ghi `audit_logs`.
4. **Gợi ý & cảnh báo (2.3, 2.4):** ô *Sản phẩm đầu ra* trên phiếu gợi ý tên chuẩn (vẫn cho ghi tự do); bộ kiểm tra trước khi gửi thêm quy tắc `R-A2-SP` (mức *Nên xem lại*, gom theo từng tên) và đưa vào tiêu chí `TC-03`, công văn phản hồi.

## 3. Phân quyền

- Quản lý danh mục, gom nhóm, nạp, chuẩn hoá: **chỉ Admin** (tab *7. Danh mục sản phẩm* tại `/admin`).
- `GET /api/product-catalog` (chỉ đọc, sản phẩm đang dùng): mọi tài khoản đã đăng nhập.

## 4. Thứ tự công việc trong nhiệm vụ (`staff_work_tickets.sort_order`)

- Migration `prisma/migrations/20261209193000_add_staff_ticket_sort_order/migration.sql`: thêm cột `sort_order INTEGER NULL` và chỉ mục `(unit_code, ma_nhiem_vu, sort_order)`. Phiếu cũ để `NULL`, hiển thị theo mã công việc như trước.
- **Không đổi mã công việc.** `POST /api/tickets/reorder` (Lãnh đạo đơn vị của chính đơn vị đó hoặc Admin) gán `sort_order = 10, 20, 30…` cho các phiếu của một nhiệm vụ, chạy dưới khóa `ticket_unit_<MÃ_ĐV>`.
- Đồng thời hoán vị đúng các dòng của nhiệm vụ đó tại Biểu A2 & B1 (theo mã công việc, giữ nguyên vị trí các dòng khác), tạo 1 phiên bản bảng tính mới; hồ sơ đã phê duyệt chỉ cập nhật thứ tự phiếu.
- Giao diện: chế độ *Theo nhiệm vụ* tại Quản lý phiếu đơn vị → *Sắp xếp thứ tự công việc* (nút ↑ ↓, *Lưu thứ tự*); chỉ bật khi đang xem đủ công việc (không lọc, không tìm kiếm).

## 5. Trường Đơn vị tính trên phiếu công việc (`staff_work_tickets.don_vi_tinh`)

- Migration `prisma/migrations/20261214153000_add_staff_ticket_don_vi_tinh/migration.sql`: bổ sung cột `don_vi_tinh VARCHAR(120) DEFAULT ''` trên `public.staff_work_tickets` (và trường `donViTinh` trong `leader_adjustments` Cột 3).
- Quy tắc đồng bộ sang cột F (`dvt`) của Biểu `2. A2_CongViec` (`buildMergedA2B1Rows` & `applyTicketsToSheetArrays`): ưu tiên `eff.donViTinh` (Cột 3 → Cột 2 trên phiếu) → giữ nguyên `dvt` hiện có trên dòng A2 của đơn vị (bảo toàn các dòng đơn vị đã tự chỉnh trên bảng tính) → mặc định `'Sản phẩm / Hồ sơ'`.
