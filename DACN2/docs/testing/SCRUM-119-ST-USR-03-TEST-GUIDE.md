# SCRUM-119 · Ngôn ngữ và tiền tệ

1. Chạy `npm.cmd run prisma:generate` và `npm.cmd run prisma:migrate`, rồi khởi động API và Expo. Migration giữ nguyên ngân sách, tiền tệ đặt phòng và giao dịch hiện có.
2. Mở **Tài khoản → Ngôn ngữ** hoặc **Tài khoản → Tiền tệ**. Chọn **English**. Kiểm tra các tab và nhãn chính ở tài khoản, trang chủ, tìm kiếm, khách sạn, phòng và booking. Đổi lại **Tiếng Việt** để kiểm tra cập nhật tức thì. Ghi chú, tên khách sạn, mô tả và đánh giá vẫn hiện nguyên văn. Một số hướng dẫn nghiệp vụ và nội dung backend vẫn dùng tiếng Việt.
3. Khi chưa đăng nhập, chọn ngôn ngữ rồi tải lại trên cùng trình duyệt. Khi đăng nhập, kiểm tra ứng dụng lấy cài đặt từ tài khoản. Thay đổi, sau đó đăng nhập trên trình duyệt khác hoặc thiết bị khác để kiểm tra đồng bộ. Đổi giữa hai tài khoản và kiểm tra lựa chọn không bị dùng chéo.
4. Chọn **USD**. Có tỷ giá hợp lệ thì Trang chủ, Tìm kiếm, Chi tiết khách sạn và hạng phòng hiển thị giá tham khảo có dấu **≈**. Nếu backend không liên hệ được Frankfurter và không còn tỷ giá hợp lệ, các màn hình quay về tiền gốc.
5. Lấy báo giá cùng khách sạn, phòng, ngày và voucher trước/sau khi đổi tiền hiển thị. Đối chiếu tổng tiền và đơn vị gốc ở bước xác nhận, bản ghi thanh toán và hóa đơn.
