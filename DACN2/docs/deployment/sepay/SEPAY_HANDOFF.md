# Bàn giao thanh toán SePay

Thanh toán SePay Live đã bật trên Booking Travel. Đã xác minh một giao dịch ngân hàng thật đi hết luồng xác nhận booking, biên nhận và thông báo. Chi tiết môi trường và các bài kiểm thử nằm trong [báo cáo kiểm thử](SEPAY_TEST_REPORT.md).

- Mã phát hành nằm trên nhánh `develop`. [Tiến độ tích hợp](SEPAY_IMPLEMENTATION_REPORT.md)
- Dùng tài khoản và khách sạn thử đã được duyệt khi chạy [kịch bản Test mode](SEPAY_SETUP_GUIDE.md).
- Thực hiện các bước trong [checklist triển khai](SEPAY_DEPLOYMENT_GUIDE.md) khi thay đổi cấu hình hoặc phát hành backend. Lưu khóa trong biến môi trường bảo mật trên Render.

## Các mốc triển khai ngày 14–15/12/2026

| Mục | Trạng thái |
| --- | --- |
| SePay | Chủ dự án xác nhận tài khoản thử MBBank và gói Free. Gói này công bố 50 giao dịch/tháng, có thể tính phí vượt. Test mode đã lưu mẫu `BTSBX` với đúng 12 ký tự chữ và số. Webhook hiện có thuộc Quang Huy Sports. Booking Travel sẽ tạo webhook HMAC-SHA256 riêng sau khi xác minh endpoint trên Render. [Bảng giá](https://sepay.vn/bang-gia.html) |
| Website và API | [Website](https://booking-travel-web.onrender.com/user) và [DB readiness](https://booking-travel-api.onrender.com/api/health/database) đã qua kiểm tra. Cấu hình GitHub của hai dịch vụ Render tắt Auto-Deploy. Bản tích hợp SePay ban đầu được merge qua [PR #103](https://github.com/NGUYENQUANGHUY1106/Booking_Travel/pull/103). |
| Migration | Supabase production PostgreSQL 17.12 đã lên 91 migration ngày 14/12/2026 qua SQL Editor sau khi được duyệt. Bản backup DPAPI trước migration đã được phục hồi cô lập. Sau khi áp dụng, 27 booking, 21 payment và 5 hóa đơn khớp bản backup. Backend Live vượt qua health và DB readiness. Khi rollback ứng dụng, giữ lại schema mở rộng để bảo toàn dữ liệu. [Tiền kiểm và backup](SEPAY_DATABASE_MIGRATION.md) |
| Cờ cấu hình | Render đã công bố `sepay=live` sau khi chủ dự án duyệt. Với môi trường thử, dùng `SEPAY_ENVIRONMENT=test`, `PAYMENT_SEPAY_LIVE_ENABLED=false` và giới hạn rõ tài khoản, khách sạn thử. |
| Nghiệm thu Sandbox | Chủ dự án xác nhận backend Render Live với bản sửa timeout tại `57ff2ad` từ [PR #104](https://github.com/NGUYENQUANGHUY1106/Booking_Travel/pull/104). **SANDBOX VERIFIED** cho một đơn Bemx story. Webhook trả HTTP 200 khi nhận lần đầu và khi phát lại, với một biên nhận và một thông báo xác nhận. |
| Đối soát đơn thử hết hạn | Giao dịch mô phỏng `#62491` được phát lại qua SePay Test mode và trả HTTP 200. Đơn `BT-D4E32722` vẫn hết hạn và có một hồ sơ đối soát mở. |
| Tạo đơn sau bản sửa transaction | Chủ dự án xác nhận backend `f40c32a` từ [PR #105](https://github.com/NGUYENQUANGHUY1106/Booking_Travel/pull/105) đã Live. Hai lần gửi cùng báo giá trả lại đúng một đơn `BT-92FF777E`. Đã hủy đơn thử chưa thanh toán để giải phóng phòng. |

## Kiểm tra cấu hình Live ngày 15/12/2026

SePay Live có một tài khoản MBBank đang hoạt động. Nhận diện mã thanh toán đang bật. Chủ dự án đã lưu mẫu `BTPAY` với hậu tố đúng 12 ký tự chữ hoặc số. SePay CLI xác nhận hai mẫu `DH` và `BTPAY` đều đang hoạt động. [Cấu hình mã thanh toán trên SePay](https://developer.sepay.vn/vi/sepay-webhooks/cau-hinh-ma-thanh-toan)

SePay CLI xác nhận webhook Booking Travel Live trỏ đúng endpoint, nhận tiền vào từ tài khoản MBBank chính, dùng HMAC-SHA256, lọc tiền tố `BTPAY`, yêu cầu có mã thanh toán và bật retry khi server trả lỗi. Đã đối chiếu thông tin QR và hủy đơn kiểm tra chưa thanh toán để giải phóng phòng. **LIVE PAYMENT VERIFIED** cho một giao dịch thật ngày 15/12/2026.

Hồ sơ đối soát của giao dịch Live đầu tiên vẫn mở trong Supabase. Đơn đã hết hạn giữ phòng. Mã đơn và mã giao dịch dùng để tra cứu nằm trong hệ thống quản trị. Bản sửa mốc giờ MBBank đã merge qua [PR #106](https://github.com/NGUYENQUANGHUY1106/Booking_Travel/pull/106). Đối chiếu commit đang chạy trong Render khi kiểm tra bản sửa.
