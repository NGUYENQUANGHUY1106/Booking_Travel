# SCRUM-115 · Kiểm thử đánh dấu đánh giá hữu ích

1. Chạy Prisma generate, migrate, API và Expo. Mở khách sạn có một đánh giá công khai sau lưu trú. Nếu chưa có, tạo đánh giá bằng tài khoản có booking đã hoàn thành.
2. Khi chưa đăng nhập, kiểm tra số lượt hiện tại và bấm **Hữu ích**. Đăng nhập, kiểm tra app quay về đúng khách sạn và cuộn lại tới đánh giá.
3. Dùng tài khoản A đánh dấu, tải lại trang rồi kiểm tra trạng thái. Dùng tài khoản B đánh dấu cùng review, xác nhận tổng tăng thêm một. Bỏ đánh dấu bằng A rồi kiểm tra lượt của B vẫn còn.
4. Gọi hai PUT cùng lúc và hai DELETE liên tiếp vào `/api/reviews/{reviewId}/helpful` với access token của A. Kiểm tra số lượt chỉ thay đổi một lần cho mỗi trạng thái.
5. Đăng nhập Admin và ẩn review. Mở lại khách sạn để xác nhận review biến mất và API từ chối đánh dấu. Kiểm tra thêm phản hồi và báo cáo review vẫn truy cập được trên đánh giá công khai khác.
