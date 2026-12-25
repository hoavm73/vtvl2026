# Phân quyền vai trò Ban Giám hiệu (`bgh`) — Chế độ điều hành chỉ đọc toàn trường

## 1. Mục tiêu kiến trúc

Tách riêng nhóm quyền **`bgh` (Ban Giám hiệu)** độc lập với `admin` (Phòng Tổ chức - Nhân sự), `unit_leader` (Lãnh đạo đơn vị) và `staff` (Cán bộ - Giảng viên) trên hệ thống **HCM-UTE VTVL 360**, đảm bảo:

- **Chỉ đọc 100% toàn trường (Zero Write Risk):** Cho phép đọc số liệu tổng hợp, thống kê điều hành, phiếu công việc, sơ đồ VTVL và cơ cấu nhân lực của toàn bộ đơn vị trực thuộc HCM-UTE, đồng thời chặn `HTTP 403` đối với mọi thao tác tạo, sửa, duyệt, gộp, xóa hoặc quản trị hệ thống.
- **Không gian điều hướng tối giản 5 mục:** Khi đăng nhập với vai trò `bgh`, thanh Sidebar và menu di động chỉ hiển thị đúng 5 màn hình điều hành chiến lược.

## 2. Lược đồ CSDL & Xác thực (PostgreSQL 16 + NextAuth v4)

- **Migration:** `prisma/migrations/20261225104000_add_bgh_executive_role/migration.sql`
  - Mở rộng ràng buộc `chk_user_accounts_role` trên bảng `public.user_accounts` thành `CHECK (role IN ('admin', 'bgh', 'unit_leader', 'staff'))`.
  - Chuyển 4 tài khoản email Ban Giám hiệu (`hientt@hcmute.edu.vn`, `haiqt@hcmute.edu.vn`, `gianglh@hcmute.edu.vn`, `chdthanh@hcmute.edu.vn`) sang `role = 'bgh'`, `unit_name_vi = 'Ban Giám hiệu'`.
- **Auth Guard (`src/services/storage/server-auth-guard.ts`):**
  - Bổ sung cờ `caller.isBgh` vào `CallerAuthContext`.
  - `canAccessUnit` cho phép `caller.isAdmin || caller.isBgh`; các hàm `canEditUnitWorkbook`, `canReviewTicket`, `canManageUnitAccounts` và toàn bộ endpoint ghi (`POST`/`PUT`/`PATCH`/`DELETE`) từ chối `caller.isBgh` với mã `403`.

## 3. Năm phân hệ điều hành của Ban Giám hiệu

1. **Tổng quan toàn trường (`/`)** — `src/components/bgh/BghSchoolOverviewHome.tsx`: Tiến độ thẩm định hồ sơ toàn trường + Bảng tổng quan VTVL từng đơn vị (Nhiệm vụ A1, Công việc A2, VTVL áp dụng C1, Người quy đổi PP2, Nhân sự hiện có D1, Nhu cầu năm 2026 C3 và dòng Tổng cộng toàn trường).
2. **Thống kê điều hành (`/thong-ke-dieu-hanh`)** — `src/components/analytics/BghAnalyticsDashboard.tsx`: Toàn bộ biểu đồ điều hành, lộ trình 2026–2031 và phân tích 12 biểu (ẩn liên kết sửa bảng tính gốc và thẩm định TCNS).
3. **Quản lý phiếu công việc toàn trường (`/bgh/phieu-cong-viec`)** — `src/components/bgh/BghSchoolTicketsView.tsx`: Bộ lọc Đơn vị, Vị trí việc làm, Tìm theo tên; mặc định để trống cho đến khi chọn đơn vị; chỉ hỗ trợ Xem chi tiết và In phiếu A4.
4. **Sơ đồ VTVL toàn trường (`/bgh/so-do-vtvl`)** — `src/app/bgh/so-do-vtvl/page.tsx`: Mặc định để trống; vẽ cây phân cấp VTVL và công việc chi tiết ngay khi chọn đơn vị.
5. **Biểu đồ cơ cấu nhân lực (`/bgh/co-cau-nhan-luc`)** — `src/components/bgh/BghWorkforceChartView.tsx`: Mở vào hiển thị sẵn tổng hợp Toàn trường, kèm bộ lọc chọn từng đơn vị, nhóm chức danh (`QL / CM / HT`) và loại nhân lực.
