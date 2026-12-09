-- Danh mục sản phẩm đầu ra chuẩn dùng chung toàn Trường (HCM-UTE VTVL 360)
-- Phục vụ chuẩn hoá tên sản phẩm đầu ra của công việc (Biểu A2 / phiếu công việc) cho tất cả đơn vị.
-- Bảng độc lập, KHÔNG thay đổi hay ràng buộc khóa ngoại với các bảng hiện có (an toàn 100% dữ liệu cũ).

CREATE TABLE IF NOT EXISTS public.dm_san_pham_dau_ra (
  ma_sp        VARCHAR(40)  PRIMARY KEY,
  ten_chuan    VARCHAR(300) NOT NULL,
  don_vi_tinh  VARCHAR(60)  NOT NULL DEFAULT 'Sản phẩm',
  nhom_la_ma   VARCHAR(4)   NOT NULL DEFAULT 'V',
  bien_the     JSONB        NOT NULL DEFAULT '[]'::jsonb,
  so_lan_dung  INTEGER      NOT NULL DEFAULT 0,
  don_vi_dung  JSONB        NOT NULL DEFAULT '[]'::jsonb,
  dang_dung    BOOLEAN      NOT NULL DEFAULT TRUE,
  updated_by   VARCHAR(255),
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dm_san_pham_dau_ra_nhom ON public.dm_san_pham_dau_ra (nhom_la_ma);
