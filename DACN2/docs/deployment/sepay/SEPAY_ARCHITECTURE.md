# Kiến trúc SePay của Booking Travel

1. Checkout hoặc chatbot lấy báo giá đã ký. Khách tự chọn `SEPAY` và xác nhận gửi booking. Backend xác minh người dùng, sở hữu báo giá, phòng, giá, khuyến mãi và tồn phòng dưới khóa hotel/room hiện có.
2. Booking chuyển `PENDING_PAYMENT`, với deadline và cơ chế giữ phòng hiện có. Endpoint khởi tạo dùng khóa dòng booking để trả lại một payment chờ thanh toán khi khách thử lại.
3. Màn thanh toán lấy dữ liệu chuyển khoản từ backend. Test mode hiển thị QR dữ liệu thử và dùng dashboard để mô phỏng. Live dùng URL VietQR cho tài khoản ngân hàng đủ điều kiện. [Tài liệu VietQR](https://developer.sepay.vn/vi/tien-ich-khac/tao-qr-code)
4. Webhook xác thực bytes gốc và ký HMAC, đối chiếu ngân hàng, tài khoản nhận, mã thanh toán, hướng tiền và số tiền VND. Transaction ID của SePay và `PaymentWebhookReceipt` bảo vệ retry. Các khóa hotel, room rồi booking bảo vệ deadline và việc xác nhận tồn phòng.
5. Thanh toán đúng trong hạn cập nhật payment, booking, giữ voucher, biên nhận hóa đơn và thông báo trong cùng transaction. Hết hạn, giao dịch thêm hoặc chênh lệch chuyển sang đối soát. Giao dịch thiếu mã hoặc mã chưa khớp tạo biên nhận không gắn booking cho Admin.

| API | Phạm vi |
| --- | --- |
| `GET /api/payments/methods?hotelId=…` | Phương thức có sẵn. SePay thử chỉ hiện cho người dùng và khách sạn đã cấu hình. |
| `POST /api/bookings` | Booking mới từ quote, chọn `paymentMethod=SEPAY`. |
| `POST /api/payments/bookings/:bookingId/init` | Chủ booking khởi tạo giao dịch hoặc nối lại giao dịch đang chờ. |
| `GET /api/payments/:id` và `GET /api/payments/bookings/:bookingId/latest` | Chủ booking xem trạng thái và dữ liệu QR còn hiệu lực. |
| `POST /api/payments/sepay/webhook` | Webhook dạng JSON có HMAC và timestamp. |
| `GET /api/admin/payments/sepay-unmatched` | Admin có quyền BOOKING_SUPPORT truy xuất tối đa 50 giao dịch chưa khớp gần nhất. |

SePay được gọi qua chức năng thanh toán dùng chung. Tài khoản, số tiền, khóa ký và dữ liệu giao dịch không đi qua prompt, RAG hoặc tool của LLM.
