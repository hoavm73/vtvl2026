# Đồng bộ toàn bộ A2/B1 theo đơn vị từ phần đối soát

## Nguồn dữ liệu và phân quyền

- Chỉ Admin được mở nút tại `/admin?tab=sync-drift`; trang quản trị không render phân hệ này cho lãnh đạo. API `POST /api/admin/sync-drift/reconcile` kiểm tra đăng nhập, tài khoản hoạt động và `isAdmin` ở cả bước xem trước lẫn ghi.
- Chiều đồng bộ: phiếu đã duyệt → bảng tính A2/B1. Giá trị hiệu lực gồm điều chỉnh đã lưu khi duyệt; không thay đổi kê khai gốc, trạng thái hay phiên bản phiếu.
- Bỏ qua phiếu nháp/chờ duyệt, phiếu thử nghiệm, phiếu lưu trữ và phiếu ngoài đơn vị. Không tạo phiếu từ dòng nhập tay. API chỉ nhận một mã đơn vị hoạt động.

## Xem trước, đồng thời và lưu phiên bản

1. `action=preview` đọc lại dữ liệu máy chủ của đơn vị, trả số dòng thiếu/cập nhật/ngoài phạm vi và SHA-256 của dữ liệu nguồn. Bước này không ghi bảng tính.
2. Admin nhập lý do và xác nhận `action=apply` cùng `snapshot`. Hệ thống giữ khóa `ticket_unit_<unit>` rồi `unit_wb_<unit>` theo thứ tự thống nhất, đọc lại nguồn và từ chối HTTP 409 nếu phiếu hoặc bảng tính đổi sau xem trước.
3. Lập chỉ mục O(N) theo `sourceTicketId`/ID dòng. Nhiều người cùng mã công việc vẫn có dòng riêng. Dòng cũ chưa có liên kết chỉ được nhận diện theo mã nếu mã tương ứng đúng một phiếu đã duyệt; dòng đã gắn nguồn khác được bảo toàn.
4. Bổ sung dòng thiếu và thay giá trị các dòng đã khớp phiếu. Nếu một phiếu có nhiều dòng cùng nguồn hoặc thiếu mã tham chiếu A1/C1, dừng để Admin rà soát.
5. Tính lại công thức một lần, thêm nhật ký vào `15. S_NhatKy`, lưu một phiên bản qua luồng lưu nghiêm ngặt hiện có, bắt buộc RPC nguyên tử trên PostgreSQL. Bảo toàn dòng và trường ngoài phạm vi; không tự ghi dữ liệu giả vào B2.
6. Nếu dữ liệu đã khớp, trả kết quả không ghi thêm phiên bản. Hồ sơ đã gửi/đang thẩm định/đã chốt không được ghi; Admin phải mở lại hồ sơ bằng quy trình sẵn có.
7. Audit log được gửi nền sau khi lưu thành công; giao diện quét lại số liệu máy chủ và chi tiết đơn vị.

Không đổi Prisma schema. Thao tác này sửa nội dung bảng tính và liên kết nguồn trong các dòng A2/B1; không phải chuyển trạng thái phiếu hoặc tạo lại lịch sử duyệt/gộp phiếu.

## Giải thích lý do lệch tại từng dòng

- API chi tiết đối soát trả `reason` gồm căn cứ, diễn giải và hướng xử lý; giao diện hiển thị cột “Lý do lệch / Hướng xử lý” cạnh các giá trị so sánh. Không thay đổi quyền truy cập Admin.
- Phân loại theo bằng chứng hiện có: thiếu dòng khi chưa ghi nhận gộp; đã ghi nhận gộp nhưng dòng đang thiếu; bảng giữ phiên bản nguồn cũ; mã công việc đổi nhưng còn dòng cùng nguồn; liên kết nguồn khác; giá trị không khớp điều chỉnh khi duyệt; hoặc chưa xác định nguyên nhân.
- Khi trường lệch có điều chỉnh đã lưu, hiển thị nguyên văn lý do đã lưu cùng người/thời gian điều chỉnh (giờ Việt Nam). Đây là thông tin của bản điều chỉnh phiếu, không suy luận người sửa bảng tính từ người lưu cuối cùng.
- Mã công việc có nhiều phiếu được ghi rõ cần kiểm tra liên kết; không kết luận nguyên nhân từ phép ghép theo mã. Dòng chỉ trên bảng được diễn đạt là chưa khớp phiếu đã duyệt, không khẳng định là dữ liệu sai hoặc nhập tay.
- Trường hợp không đủ bằng chứng ghi “Cần kiểm tra nhật ký”. Không suy diễn chênh giá trị thành sửa tay hay lỗi đồng bộ cụ thể.
- Trường hợp thiếu đồng thời A2 và B1 trả đủ hai chi tiết; số lượt thiếu trong tổng quan giữ cách tính hiện có. Đọc thêm metadata trong cùng truy vấn phiếu, lập lookup O(N) trong một đơn vị, không truy vấn nhật ký riêng cho từng dòng.

## Kiểm chứng ngày 16/12/2026

- Kiểm thử cô lập `tests/admin-unit-ticket-sync.test.mjs`: quyền 401/403, hai bước xem trước/ghi, dữ liệu nhiều phiếu cùng mã, nguồn điều chỉnh, bảo toàn dòng nhập tay và phiếu gốc, chặn nguồn đổi, rollback khi lưu lỗi, tính lại giờ và ghi một phiên bản, bấm lặp không ghi, hồ sơ khóa.
- Prisma generate, TypeScript, audit tĩnh và toàn bộ `npm test` được chạy với dữ liệu tạm cô lập.
- Kiểm tra HTTP trên Next.js cục bộ: trang Admin 200; đăng nhập giả 200; preview 200; apply 200, revision 7 → 8; kiểm tra lại 200, số phiếu cần đồng bộ về 0.
- Chưa nghiệm thu trực quan trên trình duyệt vì công cụ điều khiển giao diện mất kết nối. Không thực hiện đồng bộ dữ liệu production và chưa triển khai thay đổi.
- Phần bổ sung lý do lệch: kiểm thử phân loại, render nội dung và API chi tiết đạt; TypeScript và audit tĩnh đạt. Lần xin chạy lại toàn bộ bộ kiểm thử sau bổ sung này bị từ chối cấp quyền ngoài sandbox, nên chưa có kết quả chạy lại đầy đủ cho phần lý do.
