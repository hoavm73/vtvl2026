-- Thêm cột thứ tự hiển thị công việc trong từng nhiệm vụ (sắp xếp theo tiến trình hoàn tất công việc).
-- KHÔNG đổi mã công việc; cột cho phép NULL (phiếu cũ giữ nguyên, sắp theo mã công việc như trước).
-- Chỉ thêm siêu dữ liệu cột trong PostgreSQL 16 (không viết lại bảng, bảo toàn 100% dữ liệu hiện có).

ALTER TABLE public.staff_work_tickets
  ADD COLUMN IF NOT EXISTS sort_order INTEGER;

CREATE INDEX IF NOT EXISTS idx_swt_unit_mission_sort
  ON public.staff_work_tickets (unit_code, ma_nhiem_vu, sort_order);
