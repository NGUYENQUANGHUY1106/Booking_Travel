# SCRUM-117 · Thời tiết chuyến đi

1. Chạy API và Expo. Đăng nhập khách, tạo một booking đã xác nhận tại khách sạn có tọa độ và chọn ngày trong 7 ngày tới theo giờ Việt Nam.
2. Mở **Đặt phòng → Chi tiết đặt phòng → Thời tiết chuyến đi**. Đối chiếu ngày nhận/trả phòng, nhiệt độ thấp/cao, khả năng mưa, nguồn và thời điểm cập nhật.
3. Với kỳ ở kết thúc sau ngày thứ 7, kiểm tra mục này chỉ hiện những ngày đã có dự báo. Thử đặt cách hơn 7 ngày hoặc dùng khách sạn thiếu tọa độ để xem thông báo tương ứng.
4. Nếu Open-Meteo gián đoạn, nút **Thử lại** xuất hiện khi máy chủ thiếu cache hợp lệ. Mã QR, hóa đơn và các phần booking khác vẫn tải riêng.
5. Dùng tài khoản khác thử mở cùng booking. API phải từ chối trước khi gọi dịch vụ thời tiết.

Dự báo lấy từ Open-Meteo. Backend giữ cache tại tiến trình trong 1 giờ. Dấu hiệu dông hiển thị theo mã dự báo; nguồn hiện tại không trả cảnh báo chính thức qua endpoint này.
