# SCRUM-114 · Kiểm thử cài đặt thông báo

1. Chạy `npm.cmd run prisma:generate`, `npm.cmd run prisma:migrate`, API và Expo.
2. Đăng nhập Khách hàng, mở **Thông báo → Cài đặt**, thử tắt riêng Push và Trong ứng dụng của một nhóm.
3. Tải lại rồi đăng nhập cùng tài khoản trên thiết bị khác. Xác nhận các lựa chọn đã lưu. Đổi tài khoản và kiểm tra dữ liệu riêng.
4. Đăng nhập Chủ khách sạn, vào **Tổng quan → Cài đặt thông báo**. Xác nhận web vẫn lưu được tùy chọn khi chưa có token push.
5. Gửi thử thông báo tùy chọn qua NotificationsService trong môi trường test. So sánh bản ghi và lượt gọi push khi bật/tắt từng kênh. Nhắc lịch và thông báo giao dịch bắt buộc giữ nguyên.
