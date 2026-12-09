-- Thêm cột leader_adjustments (Cột 3: Lãnh đạo đơn vị điều chỉnh / đề nghị) trên bảng phiếu công việc.
-- An toàn 100% với dữ liệu hiện có (NULL mặc định, giữ nguyên lời khai gốc của cán bộ).
ALTER TABLE public.staff_work_tickets
  ADD COLUMN IF NOT EXISTS leader_adjustments JSONB NULL;
