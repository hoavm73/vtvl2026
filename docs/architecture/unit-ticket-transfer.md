# Điều chuyển phiếu công việc liên đơn vị (`public.work_survey_unit_transfers`)

Ghi nhận quyết định kỹ thuật (Rule 9 – AGENTS.md) cho tính năng Quản trị viên (Phòng TCNS) điều chuyển công việc từ một đơn vị sang đơn vị khác kèm đồng bộ tự động hai bộ biểu HD07.

## 1. Lược đồ CSDL

- Bảng mới **`public.work_survey_unit_transfers`**, migration `prisma/migrations/20261214154500_add_work_survey_unit_transfers/migration.sql`, model Prisma `work_survey_unit_transfers`.
- Bảng độc lập, bất biến (lưu vết kiểm toán kể cả khi phiếu đích sau này thay đổi), gồm:
  - Đầu nguồn: `from_unit_code`, `old_mission_code`, `old_work_code`, `old_vtvl_code`, `old_owner_email`, `old_owner_name`, `snapshot` (JSONB nội dung hiệu lực trước khi chuyển).
  - Đầu đích: `to_unit_code`, `new_mission_code`, `new_work_code`, `new_vtvl_code`, `new_owner_email`, `new_owner_name`, `moved_owner_account`, `target_status` (`draft`, `submitted` hoặc `approved`), `reason`, `transferred_by`, `transferred_at`.
  - Chỉ mục: `survey_id`, `(from_unit_code, transferred_at DESC)`, `(to_unit_code, transferred_at DESC)`, `(old_owner_email, transferred_at DESC)`.

## 2. Xử lý nguyên tử và phân quyền hai trường hợp của người kê khai gốc

1. **Chỉ Admin (`tcns@hcmute.edu.vn` / `role = 'admin'`)** được gọi `POST /api/tickets/transfer`; kiểm tra khóa phê duyệt cấp Trường ở cả 2 đơn vị nguồn và đích, khóa tuần tự theo thứ tự từ điển `ticket_unit_<A>` → `ticket_unit_<B>` để chống deadlock.
2. **Hai trường hợp người kê khai gốc (`ownerMode` — luôn hiển thị đủ 2 lựa chọn trên Popup):**
   - **TH1 (`move_account` — Chuyển kèm người làm):** Giữ nguyên `ownerEmail` trên phiếu và đồng thời chuyển `unitCode` tài khoản người đó sang đơn vị nhận (riêng tài khoản Quản trị viên vẫn giữ quyền toàn trường). Người đó tiếp tục thấy và thao tác phiếu trong *Phiếu của tôi* tại đơn vị mới.
   - **TH2 (`reassign_in_target` — Giữ người làm ở lại đơn vị cũ):** Gán `ownerEmail` sang người tiếp nhận thuộc đơn vị nhận (mặc định Lãnh đạo đơn vị nhận hoặc chuyên viên được chọn). Người khai gốc tại đơn vị cũ không còn bị tính giờ nhưng vẫn xem được thẻ **Đã điều chuyển sang đơn vị khác (chỉ xem)** từ bảng `work_survey_unit_transfers`.
3. **Đồng bộ hai bộ biểu HD07 qua quy trình duyệt phiếu:**
   - **Đơn vị cũ:** Tự động rút dòng công việc khỏi `2. A2_CongViec`, `4. B1_KhoiLuong`, `5. B2_CT_TacDong` và chạy `recalculateGridFormulas` để giảm tương ứng giờ và định biên PP2 tại `6. B2_ThayDoi`, `8. C3_NhuCau`, `10. DU_BAO_5_NAM`, `11. D2_PhuongAn` ngay khi chuyển.
   - **Đơn vị nhận:** Cấp mã công việc mới theo nhiệm vụ Biểu A1 đích, ánh xạ VTVL Biểu C1 đích và đặt trạng thái phiếu là **`Đã nộp` (`submitted` — Gửi duyệt)** hoặc **`Nháp` (`draft` — Lưu nháp)**. Khi Lãnh đạo đơn vị nhận (hoặc Admin) bấm **Duyệt phiếu**, phiếu mới tự động đưa vào `A2 & B1` và tính lại `C3 → DU_BAO → D2` của đơn vị nhận.
