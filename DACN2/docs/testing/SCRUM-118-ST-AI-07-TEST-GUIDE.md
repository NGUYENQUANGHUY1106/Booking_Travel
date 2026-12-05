# SCRUM-118 · AI Travel Planner sau booking

1. Dùng nhánh SCRUM-118, đã bao gồm mã SCRUM-117. Cài dữ liệu theo README và chạy API/Expo.
2. Để thử Gemini, thêm `GEMINI_TRAVEL_PLANNER_ENABLED=true` và `GEMINI_API_KEY` vào .env riêng, chọn `GEMINI_TRAVEL_PLANNER_MODEL` nếu cần và khởi động lại API. Khi tắt Gemini hoặc khi provider unavailable, giao diện ghi rõ **Lịch trình cơ bản**.
3. Đăng nhập khách, đặt khách sạn có tọa độ, xác nhận booking. Vào **Đặt phòng → Chi tiết đặt phòng → Lập lịch trình**. Chọn loại hoạt động, nhập ngân sách nếu muốn rồi tạo lịch. Ngày đến có buổi chiều, ngày trả phòng có buổi sáng.
4. Đổi sở thích và bấm **Tạo lại lịch trình**. Kiểm tra địa điểm khớp nguồn lân cận, forecast chỉ xuất hiện ở ngày có dữ liệu.
5. Thử booking chờ thanh toán, đã huỷ hoặc thuộc tài khoản khác. Backend phải từ chối yêu cầu tạo lịch.
