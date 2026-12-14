-- Bổ sung cột don_vi_tinh (Đơn vị tính của sản phẩm đầu ra) trên bảng phiếu công việc cá nhân.
-- Tương thích ngược 100% với toàn bộ phiếu hiện có (mặc định chuỗi rỗng, giữ nguyên dữ liệu đã kê khai).
ALTER TABLE public.staff_work_tickets
  ADD COLUMN IF NOT EXISTS don_vi_tinh VARCHAR(120) DEFAULT '';
