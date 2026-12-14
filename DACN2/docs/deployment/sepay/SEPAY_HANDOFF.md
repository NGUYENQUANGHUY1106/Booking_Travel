# Bàn giao SePay Test mode

- Nhánh `feat/sepay-test-mode`. [Tiến độ tích hợp](SEPAY_IMPLEMENTATION_REPORT.md)
- Luồng thử dùng thanh toán QR + SePay Webhooks Test mode. [Thiết lập tài khoản thử](SEPAY_SETUP_GUIDE.md)
- Backend và frontend build theo lệnh trong [báo cáo kiểm thử](SEPAY_TEST_REPORT.md). Endpoint live hiện có của Booking Travel được xác minh ở mức health. Chức năng SePay chưa mở trên website.
- Sau khi được duyệt GitHub, database và Render, thực hiện theo [checklist triển khai](SEPAY_DEPLOYMENT_GUIDE.md). Không gửi secret qua chat. Sử dụng tài khoản và khách sạn thử được duyệt.
- Kịch bản demo sau deploy gồm đăng nhập, chọn phòng, chọn SePay, lấy mã thanh toán, mô phỏng tiền vào đúng số tiền, xem booking mới xác nhận, hóa đơn, thông báo, gửi lại webhook, rồi thử giao dịch thiếu tiền trên đơn khác.
- Trạng thái Sandbox chính thức và Live vẫn chờ thử nghiệm SePay đã ký từ dashboard đối chiếu theo [kết quả kiểm thử](SEPAY_TEST_REPORT.md).

## Tiền kiểm cloud ngày 14/12/2026

| Mục | Trạng thái |
| --- | --- |
| SePay | Chủ dự án xác nhận tài khoản thử MBBank và gói Free. Gói này công bố 50 giao dịch/tháng, có thể tính phí vượt. Đợt này dùng giao dịch mô phỏng với tài khoản chính và webhook HMAC-SHA256. [Bảng giá](https://sepay.vn/bang-gia.html) |
| Website và API hiện tại | [Website](https://booking-travel-web.onrender.com/user), [DB readiness](https://booking-travel-api.onrender.com/api/health/database) và [phương thức thanh toán](https://booking-travel-api.onrender.com/api/payments/methods) trả HTTP 200. API hiện báo thanh toán tại khách sạn khả dụng. GitHub `develop` ở `c188323` khi kiểm tra. Deploy commit của từng service vẫn cần xác nhận trong Render Dashboard. |
| Migration | Rehearsal nâng cấp 90 → 91 bằng ảnh Supabase PostgreSQL 17.12 local. Xác nhận enum và các cột mới, giữ được biên nhận cũ. Đã restore archive trước migration vào DB riêng và xác nhận lịch sử 90 migration. Chưa chạy DDL hay backup dữ liệu thật trên Supabase. [Tiền kiểm và backup](SEPAY_DATABASE_MIGRATION.md) |
| Feature flags | Mặc định tắt trên bản chuẩn bị phát hành. Giữ `PAYMENT_SEPAY_LIVE_ENABLED=false`. Mã backend dùng khóa webhook HMAC cho đợt thử; API Token SePay chỉ cần nếu triển khai tra cứu API riêng. |
| Trạng thái phát hành | **LOCAL READY**. Các trạng thái **CLOUD DEPLOYED**, **SANDBOX VERIFIED**, **PRODUCTION READY** và **LIVE PAYMENT VERIFIED** chưa được xác minh. |
