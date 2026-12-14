# Hợp đồng chatbot

| Route | Hành vi |
| --- | --- |
| POST /api/ai/travel-chat/messages | Nhận message tối đa 720 ký tự và clientMessageId UUID. Phiên cũ gửi conversationId và token khách nếu chưa đăng nhập. Kết quả có revision, slots, nhóm hiển thị, nguồn, phòng hoặc đơn của bạn. |
| POST /api/ai/travel-chat/quote | Chỉ khách đã đăng nhập. Nhận conversationId, revision và resultId. Kiểm tra lại lựa chọn, khách, tồn phòng và giá bằng dịch vụ booking hiện hữu. |
| DELETE /api/ai/travel-chat/sessions/:id | Chủ phiên đăng nhập có thể kết thúc và xóa context. |
| POST /api/bookings | API hiện hữu được gọi từ nút xác nhận. Quote và phiên được xác minh ở server. |
| GET /api/bookings/:id/cancellation-preview, POST /api/bookings/:id/cancel | API hiện hữu của màn hủy. Chủ đơn xem trước và xác nhận riêng. |

Các mode `structured_fallback`, `retrieval_only`, `local_llm` biểu thị đường xử lý. Token khách chỉ trả về client và hash trong DB. Provider không có công cụ ghi.
