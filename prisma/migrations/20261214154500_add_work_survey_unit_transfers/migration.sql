-- Bảng lưu vết điều chuyển phiếu công việc liên đơn vị (bất biến, phục vụ hậu kiểm & hiển thị lưu vết chỉ-đọc ở đơn vị cũ / người khai gốc).
CREATE TABLE IF NOT EXISTS public.work_survey_unit_transfers (
  id                  VARCHAR(100) PRIMARY KEY,
  survey_id           VARCHAR(100) NOT NULL,
  from_unit_code      VARCHAR(50)  NOT NULL,
  to_unit_code        VARCHAR(50)  NOT NULL,
  old_mission_code    VARCHAR(50)  NOT NULL,
  new_mission_code    VARCHAR(50)  NOT NULL,
  old_work_code       VARCHAR(100) NOT NULL,
  new_work_code       VARCHAR(100) NOT NULL,
  old_vtvl_code       VARCHAR(50)  NOT NULL,
  new_vtvl_code       VARCHAR(50)  NOT NULL,
  old_owner_email     VARCHAR(255) NOT NULL,
  old_owner_name      VARCHAR(255) NOT NULL,
  new_owner_email     VARCHAR(255) NOT NULL,
  new_owner_name      VARCHAR(255) NOT NULL,
  moved_owner_account BOOLEAN      NOT NULL DEFAULT FALSE,
  target_status       VARCHAR(30)  NOT NULL,
  reason              TEXT         NOT NULL,
  snapshot            JSONB        NOT NULL DEFAULT '{}'::jsonb,
  transferred_by      VARCHAR(255) NOT NULL,
  transferred_at      TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wsut_survey_id  ON public.work_survey_unit_transfers (survey_id);
CREATE INDEX IF NOT EXISTS idx_wsut_from_unit  ON public.work_survey_unit_transfers (from_unit_code, transferred_at DESC);
CREATE INDEX IF NOT EXISTS idx_wsut_to_unit    ON public.work_survey_unit_transfers (to_unit_code, transferred_at DESC);
CREATE INDEX IF NOT EXISTS idx_wsut_old_owner  ON public.work_survey_unit_transfers (old_owner_email, transferred_at DESC);
