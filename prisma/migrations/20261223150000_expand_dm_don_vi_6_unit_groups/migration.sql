-- Mở rộng ràng buộc CHECK cột khoi_don_vi của bảng public.dm_don_vi lên 6 khối phân nhóm chuẩn HCM-UTE
-- Không xóa hay thay đổi bất kỳ dữ liệu bảng biểu, phiếu công việc hoặc tài khoản nào.

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'dm_don_vi'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%khoi_don_vi%'
  LOOP
    EXECUTE format('ALTER TABLE public.dm_don_vi DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
END $$;

UPDATE public.dm_don_vi
SET khoi_don_vi = 'phong-ban',
    updated_at = NOW()
WHERE khoi_don_vi = 'dang-doanthe';

ALTER TABLE public.dm_don_vi
  ADD CONSTRAINT dm_don_vi_khoi_don_vi_check
  CHECK (khoi_don_vi IN (
    'khoa-vien',
    'dao-tao-dac-thu',
    'trung-tam-dao-tao',
    'phong-ban',
    'trung-tam',
    'khoi-khac',
    'dang-doanthe'
  ));
