# DEPLOY.PAYMENT.01 — Tiến độ tích hợp SePay

Nhánh `feat/sepay-test-mode` tách từ `develop` tại `c188323`. Phương án được triển khai là QR chuyển khoản kết hợp webhook HMAC-SHA256. SePay Test mode có giao dịch mô phỏng và webhook riêng. Payment Gateway có môi trường Sandbox và hợp đồng IPN riêng. Lựa chọn webhook tận dụng hồ sơ thanh toán và giữ phòng hiện có. [Webhooks Test mode](https://developer.sepay.vn/vi/sepay-webhooks/test-mode/bat-dau-nhanh) · [Sandbox Payment Gateway](https://developer.sepay.vn/vi/cong-thanh-toan/sandbox)

| Giai đoạn | Kết quả |
| --- | --- |
| PAY.01 | Xác định thanh toán tại khách sạn và simulator, deadline giữ phòng, invoice, refund, audit và đối soát. Web và readiness DB online trả HTTP 200. Không có quyền xem deploy commit hoặc cấu hình hiện tại qua dashboard riêng. |
| PAY.02–03 | Chọn luồng Webhooks Test mode. Chủ dự án xác nhận đã bật Test mode và có tài khoản thử. Cấu hình nhận diện mã và webhook cần được xác minh riêng. |
| PAY.04–06 | Thêm enum `SEPAY`, metadata biên nhận và adapter xác thực. Dùng chung booking, thanh toán, outbox, hóa đơn và trạng thái tồn phòng. |
| PAY.07–09 | Tích hợp phương thức và màn chờ thanh toán với Expo. AI đưa khách vào cùng luồng thanh toán. Admin có biên nhận, bộ lọc đối soát và danh sách giao dịch chưa khớp. Chủ khách sạn xem giao dịch qua booking thuộc quyền. |
| PAY.10 | Áp dụng chính sách và phê duyệt hoàn tiền hiện có. Quyền API hoàn theo giao dịch phụ thuộc tài khoản và ngân hàng, nên đợt này dùng hồ sơ đối soát thủ công. Bước xác minh và ghi nhận hoàn tất cần được nghiệm thu trước khi mở nhận tiền thật. [API hoàn tiền SePay](https://developer.sepay.vn/vi/sepay-api/v2/hoan-tien/hoan-tien-giao-dich) |
| PAY.11–13 | Ghi bền trạng thái trong PostgreSQL. Các kịch bản và kết quả thực tế nằm trong báo cáo kiểm thử. |
| PAY.14 | Chưa push, merge, migrate Supabase hoặc deploy. Chờ duyệt riêng từng thao tác theo yêu cầu. |

Các file thay đổi tập trung ở Prisma, `modules/payments`, `modules/bookings`, kiểm tra cấu hình production, màn traveler/admin của Expo, các file env mẫu và tài liệu này. `expo-clipboard` là dependency duy nhất bổ sung, dùng để sao chép thông tin quay lại ứng dụng ngân hàng.

Gói Free tại thời điểm kiểm tra công bố 50 giao dịch/tháng và có thể thu phí khi vượt. Chưa phát sinh giao dịch thật hoặc phí dịch vụ trong phạm vi triển khai này. [Bảng giá SePay](https://sepay.vn/bang-gia.html)
