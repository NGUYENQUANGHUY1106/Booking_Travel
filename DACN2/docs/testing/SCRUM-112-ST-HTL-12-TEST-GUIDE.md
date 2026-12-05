# SCRUM-112 · Kiểm thử theo dõi giảm giá

1. Áp dụng migration SCRUM-114 và SCRUM-112, chạy API và Expo. Đăng nhập khách hàng. Chọn khách sạn công khai, hạng phòng còn bán, kỳ ở trong tương lai và số phòng.
2. Vào chi tiết khách sạn hoặc hạng phòng, bấm **Theo dõi giảm giá**. Chọn giá mục tiêu thấp hơn tổng giá đang có hoặc đặt phần trăm giảm. Xem lượt theo dõi tại **Tài khoản → Theo dõi giá**, hoặc bấm **Xem theo dõi giảm giá** ở hạng phòng.
3. Dùng tài khoản chủ khách sạn đổi giá theo ngày, hoặc đổi giá cơ bản nếu ngày đó không có ghi đè. Chờ một lượt kiểm tra (mỗi phút). Kiểm tra mức chưa đạt không gửi, mức bằng mục tiêu tạo một thông báo. Bấm thông báo, mở lại phòng và kiểm tra giá mới.
4. Lặp lượt kiểm tra và xác nhận không trùng. Thử tạm dừng, tiếp tục và xóa. Tắt cả hai kênh **Theo dõi phòng** mà không thay đổi ngưỡng, xác nhận không gửi khi tắt.
