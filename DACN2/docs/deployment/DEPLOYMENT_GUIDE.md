# Phát hành Booking Travel pilot

DEPLOY.FAST.01 chuẩn bị mã và quy trình. Các thao tác dưới đây dành cho lượt cloud được chủ dự án phê duyệt. Dùng **Render Static Site**, **Render Web Service Free**, **Supabase Free** và **Supabase Storage**. Pilot dùng thanh toán tại khách sạn. Giữ BTIM, kho tri thức, Agent và NestJS JWT.

## Thứ tự thực hiện

1. Chọn dữ liệu **A** (pilot mới, catalog được duyệt) hoặc **B** (chuyển dữ liệu hiện tại). Với B, đo target major, extension layout, quyền và archive restore thực tế trên đích cô lập trước khi lên lịch cutover. Giữ bản sao DPAPI, kiểm tra checksum và chuẩn bị bản sao mã hóa phục hồi được trên máy dự phòng. [Quy trình Supabase](SUPABASE_SETUP.md), [Backup và rollback](DATABASE_BACKUP_ROLLBACK.md).
2. Rà soát nhánh phát hành và CI. Commit có chủ đích các file ghi trong báo cáo. Yêu cầu review trước khi hợp nhất. Nếu secret nào từng được gửi qua chat hoặc commit, thu hồi ở nhà cung cấp và cấp lại riêng bằng dashboard. Không dùng tài khoản hoặc mật khẩu seed demo trên pilot.
3. Chủ dự án cho quyền GitHub chỉ repository này, tạo Supabase Free và chọn region. Provision PostgreSQL, khóa Data API, tách role, chọn đường migration, sau đó tạo buckets. [Hướng dẫn Supabase](SUPABASE_SETUP.md).
4. Chuẩn bị thông số Render, secret JWT/OTP, URL API/WS và CORS. Chạy migration bằng credential phát hành riêng. Sau khi target sẵn sàng mới chạy deploy thủ công. [Hướng dẫn Render](RENDER_SETUP.md), [Biến môi trường](PRODUCTION_ENVIRONMENT.md).
5. Smoke cả ba vai trò bằng tài khoản pilot riêng. Thử OTP qua hộp thư sở hữu, cấu hình Gemini miễn phí cho người lớn được duyệt và dữ liệu công khai hoặc tổng hợp. Chỉ bật embedding nếu đã duyệt catalog cụ thể và chuẩn bị Redis. [AI production](AI_PRODUCTION_GUIDE.md).
6. Chốt giới hạn người dùng, thời gian theo dõi và người phụ trách rollback. Ghi nhận kết quả từng ca rồi mới mời người thử nghiệm.

## Checklist nghiệm thu trên địa chỉ thật

- [ ] Deploy đúng commit và plan Free, không có phương thức thanh toán hay nâng hạng ngoài phê duyệt.
- [ ] Sau cold start, liveness và DB readiness đạt. TLS, Supavisor, REST CORS và Socket.IO nhận đúng origin, chặn origin khác và từ chối phiên không hợp lệ.
- [ ] Mở sâu login, khách sạn, booking và chat trên web hẹp và desktop. Refresh không 404. Kiểm tra API/WS URL, thông báo lỗi và demo tắt.
- [ ] Xác minh phạm vi User/Owner/Admin, account switching, ownership, đăng nhập, refresh và logout. OTP thật vào đúng inbox, xác minh, resend, reset, TTL và tỷ lệ giới hạn.
- [ ] Thử upload và mở ảnh hotel/room/avatar/review từ web mobile. Chat và hồ sơ chỉ người được cấp quyền đọc, signed URL hết hạn hoạt động đúng, truy cập trực tiếp bucket private bị chặn. Bản upload vẫn còn sau restart.
- [ ] Tìm/so sánh khách sạn, kiểm tra tồn, quote, đặt đồng thời, replay idempotency, xác nhận và hủy pay-at-hotel bằng dữ liệu thử. Chạy review, báo cáo, chat và kiểm tra dữ liệu sau thao tác.
- [ ] AI hosted xử lý tập prompt pilot, từ chối chủ đề ngoài phạm vi và trạng thái lỗi provider. Đặt hoặc hủy cần UI xác nhận và backend xác thực. Đối soát nội dung upstream với chính sách dữ liệu.
- [ ] Đo cold start, RAM, tốc độ OTP/AI, Supabase quota, egress, phiên WS nối lại và hàng đợi sau restart. Đối chiếu snapshot/backup và nguồn trước khi cấp mở ghi.

## Rollback

Tắt cờ Gemini, embeddings hoặc OTP có sự cố qua env và redeploy nếu API còn sử dụng được. Với lỗi frontend/API chọn cặp release tương thích, phục hồi build trước đó và retest. Với lỗi DB, đóng ghi và thực hiện quyết định rollback theo mốc có ghi mới. Không reset target hay bỏ qua dữ liệu phát sinh. [Runbook dữ liệu](DATABASE_BACKUP_ROLLBACK.md).
