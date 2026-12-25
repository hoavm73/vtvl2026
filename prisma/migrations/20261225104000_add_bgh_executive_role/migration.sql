-- Bổ sung vai trò Ban Giám hiệu ('bgh' — Chỉ đọc toàn trường) vào bảng public.user_accounts
-- và chuyển thẳng 4 tài khoản email Ban Giám hiệu HCM-UTE sang nhóm quyền 'bgh'.
-- An toàn tuyệt đối: không xóa hay sửa dữ liệu bảng tính, phiếu công việc hoặc mật khẩu tài khoản hiện có.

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
      AND t.relname = 'user_accounts'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE public.user_accounts DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.user_accounts
  ADD CONSTRAINT chk_user_accounts_role
  CHECK (role IN ('admin', 'bgh', 'unit_leader', 'staff'));

WITH bgh_official_accounts(email, default_display_name) AS (
  VALUES
    ('hientt@hcmute.edu.vn',   'Ban Giám hiệu (hientt)'),
    ('haiqt@hcmute.edu.vn',    'Ban Giám hiệu (haiqt)'),
    ('gianglh@hcmute.edu.vn',  'Ban Giám hiệu (gianglh)'),
    ('chdthanh@hcmute.edu.vn', 'Ban Giám hiệu (chdthanh)')
)
INSERT INTO public.user_accounts (
  email,
  display_name,
  full_name,
  unit_code,
  unit_id,
  unit_name_vi,
  title,
  role,
  auth_provider,
  status,
  is_active,
  has_selected_unit,
  created_at,
  last_active_at,
  updated_at
)
SELECT
  LOWER(TRIM(v.email)),
  v.default_display_name,
  v.default_display_name,
  d.ma_don_vi,
  d.ma_don_vi,
  'Ban Giám hiệu',
  'Ban Giám hiệu',
  'bgh',
  'google',
  'active',
  true,
  true,
  NOW(),
  NOW(),
  NOW()
FROM bgh_official_accounts v
JOIN public.dm_don_vi d ON d.ma_don_vi = 'TCNS'
ON CONFLICT (email) DO UPDATE SET
  unit_name_vi = 'Ban Giám hiệu',
  title = 'Ban Giám hiệu',
  role = 'bgh',
  status = 'active',
  is_active = true,
  has_selected_unit = true,
  updated_at = NOW();
