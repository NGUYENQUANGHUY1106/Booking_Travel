# SCRUM-113 · Kiểm thử thông báo khi phòng có lại

1. Chạy Prisma generate, migrate, API và Expo với dữ liệu thử nghiệm. Dùng tài khoản chủ khách sạn khóa phòng trong một trong hai đêm liên tiếp.
2. Dùng tài khoản khách chọn đúng hạng phòng, kỳ hai đêm và yêu cầu hai phòng. Mở **Chi tiết phòng → Báo tôi khi có phòng**. Vào **Tài khoản → Theo dõi giá và tình trạng phòng**, xác nhận có lượt theo dõi.
3. Chỉ mở lại một phòng hoặc để một đêm thiếu phòng. Chờ lượt kiểm tra mỗi phút và kiểm tra chưa có thông báo. Sau đó mở đủ hai phòng mỗi đêm hoặc hủy booking chặn tồn kho. Xác nhận có đúng một thông báo và lượt theo dõi chuyển thành **Đã thông báo**.
4. Bấm thông báo rồi **Xem chỗ ở**, đối chiếu ngày và số khách/số phòng. Thử khóa lại phòng trước khi đặt để kiểm tra app cập nhật tồn kho mới. Lặp lại với cài đặt **Theo dõi phòng** tắt để kiểm tra lọc kênh.
