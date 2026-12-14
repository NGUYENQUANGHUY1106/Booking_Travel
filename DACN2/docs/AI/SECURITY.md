# Bảo mật

- DTO whitelist và rate limit theo tài khoản đã xác thực hoặc IP của khách. Phiên chỉ lấy theo chủ hoặc token khách đã hash, có hạn truy cập. Có thể kết thúc phiên qua tài khoản đã đăng nhập. Chưa có job xóa bản ghi hết hạn.
- Gói Ollama chỉ được gọi qua loopback, redirect bị chặn, có giới hạn thời gian, một request đồng thời và thời gian chờ sau lỗi. Yêu cầu, email, thông tin khách và booking không được đưa vào prompt. Provider chỉ nhận mục nguồn công khai và trả ID trong tập cho phép.
- Người dùng xác nhận trên UI trước khi gọi core booking. Service kiểm tra dấu chữ ký, chủ, session, revision, khóa tồn phòng và idempotency. Hủy yêu cầu xác nhận riêng cùng API quyền sở hữu.
- Demo sinh credential DB cục bộ, cấu hình nằm trong thư mục ignored và mở cổng loopback. API tắt đọc .env dự án khi chạy cờ demo. Không gọi cloud, R2 hoặc cổng tiền thật.
