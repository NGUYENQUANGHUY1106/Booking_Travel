# Chuẩn bị phát hành

1. Tạo PostgreSQL cho môi trường staging được cấp phép, kiểm tra PostGIS và pgvector. Áp dụng migration qua `npm run prisma:migrate` với cấu hình riêng. Chạy Redis riêng. Quay về artifact trước nếu kiểm tra hồi quy thất bại. Giữ database và sao lưu trước khi có migration.
2. Dùng Dockerfile API hiện hữu hoặc `npm run build`. Cấu hình API_PORT, DATABASE_URL, REDIS_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, BOOKING_QUOTE_SECRET và CORS_ALLOWED_ORIGINS. Với hội thoại AI, đặt `AI_TRAVEL_CHAT_PROVIDER=ollama`, `AI_TRAVEL_CHAT_OLLAMA_MODEL` theo model đã nghiệm thu, và chạy Ollama tại `127.0.0.1:11435` trong cùng network namespace của API. Chỉ proxy API qua HTTPS. Đặt thời gian chờ reverse proxy từ 110 giây và đo trước tải trên CPU. Dùng `AI_TRAVEL_CHAT_PROVIDER=disabled` để chạy chế độ tra cứu cơ bản nếu host thiếu tài nguyên. Không đặt BOOKING_AI_DEMO hoặc bật simulator trên môi trường thật.
3. Expo Web export với EXPO_PUBLIC_API_BASE_URL trỏ API HTTPS; triển khai SPA và rewrite về index cho route app. Dùng Cloudflare Pages hoặc host tĩnh tương đương. Chạy health, auth, scope, quote, mở đơn và kiểm tra fallback.
4. Không triển khai public từ task này. Khóa tài khoản demo và seed khỏi DB staging/production. Kiểm tra quota và quyền trước khi mở lưu lượng.

Có thể bật `AI_TRAVEL_CHAT_LOCAL_HOTEL_RAG=true` nếu đã có embeddings khách sạn 1.536 chiều, index pgvector đã đồng bộ và endpoint embedding tương thích chạy trên cùng host. Nhánh chat chỉ dùng endpoint loopback và hồ sơ khách sạn công khai đã duyệt. Giữ tùy chọn tắt nếu thiếu model local phù hợp.

Render free có sleep sau 15 phút không có inbound. Supabase Free ghi 500 MB cho DB và có thể pause sau một tuần. R2 có hạn mức free theo loại lưu trữ và tính phí vượt quota, mặc định tắt. [Render](https://render.com/docs/free) · [Supabase](https://supabase.com/pricing) · [Cloudflare Pages](https://developers.cloudflare.com/pages/) · [R2](https://developers.cloudflare.com/r2/pricing/)
