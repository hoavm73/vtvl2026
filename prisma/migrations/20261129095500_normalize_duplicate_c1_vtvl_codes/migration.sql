-- Chuẩn hóa các mã VTVL bị gắn hậu tố -02, -03... về mã VTVL gốc duy nhất
-- Bảo toàn 100% phiếu công việc cá nhân (staff_work_tickets) và nhân sự (D1), tuyệt đối không xóa phiếu.

UPDATE public.staff_work_tickets
SET ma_vtvl = regexp_replace(ma_vtvl, '-\d+$', '')
WHERE ma_vtvl ~ '-\d+$';
