# Deploy SePay lên môi trường thử

1. Xin duyệt push và merge riêng. GitHub phải hiển thị đúng commit đã kiểm thử. Giữ feature flag tắt trong lần build đầu.
2. Dùng database thử cách ly dữ liệu thật hoặc phạm vi khách sạn và tài khoản thử đã được duyệt riêng. Kiểm tra migration status và backup. Xin duyệt riêng nếu migration tác động Supabase đang dùng cho site.
3. Sau khi migration sẵn sàng, xin duyệt deploy backend và static site. Blueprint hiện tắt auto-deploy; chọn **Manual Deploy → Deploy a specific commit** trên hai service. Xác minh `/api/health/database` và kiểm tra trực tiếp route checkout.
4. Khi xác minh endpoint của bản mới, URL trên service hiện tại sẽ là `https://booking-travel-api.onrender.com/api/payments/sepay/webhook`. Nếu môi trường Sandbox có hostname riêng, dùng URL trực tiếp mà dashboard công bố. Chỉ cấu hình URL sau khi kiểm tra endpoint đã có trên đúng commit. Bật biến Test mode ở backend rồi kiểm tra theo [hướng dẫn test](SEPAY_SETUP_GUIDE.md).

Render Free có cold start khi không hoạt động. SePay yêu cầu phản hồi trong 30 giây và có thể gửi lại khi nhận lỗi hoặc timeout. Theo dõi delivery log, replay bản ghi bị lỗi và xác minh cùng transaction ID không gây side effect lặp. Không coi môi trường Free đủ độ tin cậy cho tiền thật khi chưa làm cold-start test và chưa có đối soát định kỳ. [Render Free](https://render.com/docs/free) · [Xử lý lỗi SePay](https://developer.sepay.vn/vi/sepay-webhooks/xu-ly-loi)
