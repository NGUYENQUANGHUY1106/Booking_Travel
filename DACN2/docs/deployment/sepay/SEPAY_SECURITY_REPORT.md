# Kiểm soát bảo mật thanh toán SePay

- Webhook kiểm HMAC-SHA256 trên raw body, so sánh constant-time, giới hạn 16 KiB và sai lệch 300 giây. Dữ liệu sai định dạng hoặc sai tài khoản được từ chối trước khi áp dụng. [Hợp đồng xác thực](https://developer.sepay.vn/vi/sepay-webhooks/xac-thuc)
- ID giao dịch kèm namespace và receipt có unique constraint. Original raw body được băm để kiểm tra replay, không lưu thông tin người gửi hoặc số dư. Lưu số tiền, thời điểm và mã thanh toán phục vụ đối soát trong môi trường bảo vệ theo quyền.
- So sánh giá trong DB với tiền nhận bằng Prisma Decimal. Webhook xác nhận tiền vào của tài khoản đúng, đủ tiền, đúng mã và còn giữ phòng. Hai webhook đồng thời dùng khóa bền trong PostgreSQL.
- Khách hàng chỉ xem booking của mình. Admin dùng quyền `BOOKING_SUPPORT`. Chủ khách sạn dùng quyền sở hữu booking hiện có. Hồ sơ SePay không được gửi sang LLM.
- Yêu cầu gửi lại đối soát từ dashboard dùng webhook đã xác thực. Hệ thống không dùng redirect hoặc lời báo của khách để xác nhận tiền. Quy trình hoàn chưa tự chuyển tiền và chỉ duyệt qua phân quyền, chính sách và audit hiện có.
- Chỉ mở tiền thật sau khi có kiểm tra đầy đủ permission, hồi phục webhook, đối soát giao dịch, bằng chứng hoàn tiền và quy tắc ngân hàng. Xem [kết quả kiểm thử](SEPAY_TEST_REPORT.md).
