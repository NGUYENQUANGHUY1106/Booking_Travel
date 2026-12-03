# Kiểm thử SCRUM-111 · AI so sánh khách sạn

1. Mở **Trang chủ**, bấm **+ So sánh** trên hai khách sạn rồi mở bảng **So sánh khách sạn**.
2. Cuộn xuống **AI phân tích khách sạn**. Chọn **Giá thấp**, **Điểm khách chấm** hoặc **Hủy miễn phí**, rồi bấm **Phân tích các lựa chọn**. Đối chiếu các con số và khách sạn được gợi ý với bảng so sánh. Thiếu giá, đánh giá hoặc chính sách thì màn hình báo thiếu dữ liệu.
3. Thử lại với ngày lưu trú cụ thể. Kiểm tra giá là tổng cho kỳ lưu trú và gợi ý theo ưu tiên bỏ qua khách sạn hết phòng. Nếu đổi tiêu chí hoặc bỏ một khách sạn, kết quả cũ được xóa.
4. Để thử Gemini, đặt `GEMINI_COMPARISON_ENABLED=true` trong `.env`, điền `GEMINI_API_KEY` và khởi động lại API. Khi Gemini xử lý thành công, màn hình hiện tên model. Khi tắt cấu hình hoặc Gemini bị lỗi, màn hình hiện **Tóm tắt từ dữ liệu khách sạn**. Lượng gọi Gemini phụ thuộc vào quota của dự án Google.

```powershell
npm.cmd run test --workspace @booking-travel/api -- --runInBand hotel-comparison-insight review-summary.provider
```
