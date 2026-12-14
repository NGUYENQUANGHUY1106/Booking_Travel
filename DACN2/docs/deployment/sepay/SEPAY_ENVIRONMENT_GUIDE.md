# Biến môi trường SePay

Điền vào dịch vụ backend. Frontend dùng API URL và Socket URL vốn có của dự án.

| Tên | Giá trị và nguồn |
| --- | --- |
| `PAYMENT_SEPAY_ENABLED` | Mặc định `false`. Bật trên môi trường thử đã được phê duyệt. |
| `PAYMENT_SEPAY_LIVE_ENABLED` | Giữ `false` cho đồ án. Live cần phê duyệt riêng. |
| `SEPAY_ENVIRONMENT` | `test` cho SePay Test mode. |
| `SEPAY_BANK_CODE` | Tên/mã đúng với trường `gateway` do SePay gửi và danh sách VietQR. |
| `SEPAY_ACCOUNT_NUMBER` | Số tài khoản nhận vào chính, lấy từ tài khoản thử. |
| `SEPAY_ACCOUNT_NAME` | Tên chủ tài khoản thử. |
| `SEPAY_PAYMENT_PREFIX` | `BTSBX` khi cấu trúc SePay sử dụng tiền tố đó. |
| `SEPAY_WEBHOOK_SECRET` | Secret HMAC của webhook, tối thiểu 32 ký tự. Chỉ nhập vào cấu hình backend và SePay. |
| `SEPAY_TEST_USER_IDS` | Các ID nội bộ tài khoản kiểm thử, phân tách bằng dấu phẩy. Bắt buộc trong Test mode. |
| `SEPAY_TEST_HOTEL_ID` | ID khách sạn thử. Bắt buộc trong Test mode. |

Khi đổi account, cần kiểm tra giao dịch đang chờ và dùng đúng cấu hình gốc để đối soát. Môi trường Live và Test mode dùng tài khoản nhận, secret và dữ liệu riêng. Chuyển sang Live yêu cầu kiểm tra ngân hàng, quy tắc QR, hạn mức và phí trước. [Bảng giá SePay](https://sepay.vn/bang-gia.html)
