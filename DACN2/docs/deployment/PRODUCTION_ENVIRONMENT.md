# Biến môi trường production

Dùng [.env.production.example](../../.env.production.example) như danh sách biến. Nhập secret trực tiếp trong Render hoặc môi trường release được duyệt. Mỗi JWT/OTP/quote/QR secret nên là giá trị ngẫu nhiên độc lập từ 32 byte entropy. Tất cả chỉ thuộc runtime server, dùng các biến dưới đây theo nhóm.

| Nơi nhận | Các biến |
| --- | --- |
| Render Web Service | `NODE_ENV`, `PORT` (Render cấp), `API_PORT` (fallback), `API_PREFIX`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`, `RENDER_PROXY_TRUST`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `OTP_HASH_SECRET`, `BOOKING_QUOTE_SECRET`, `BOOKING_QR_SECRET`. |
| S3 runtime | `S3_REGION`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BUCKET`, `R2_PUBLIC_BASE_URL`, `R2_BUCKET`, `R2_CHAT_BUCKET`. |
| OTP runtime | `OTP_EMAIL_PROVIDER`, `OTP_EMAIL_API_KEY`, `OTP_EMAIL_FROM`, `OTP_EMAIL_PILOT_RECIPIENTS`, `OTP_TTL_SECONDS`, `OTP_RESEND_COOLDOWN_SECONDS`, `OTP_MAX_ATTEMPTS`, `OTP_MAX_SENDS`. |
| AI runtime pilot | `AI_TRAVEL_CHAT_PROVIDER`, `AI_TRAVEL_CHAT_GEMINI_API_KEY`, `AI_TRAVEL_CHAT_GEMINI_MODEL`, `AI_TRAVEL_CHAT_GEMINI_PUBLIC_PILOT`, `AI_TRAVEL_CHAT_GEMINI_ALLOWED_USER_IDS`, `AI_TRAVEL_CHAT_GEMINI_RPM`, `AI_TRAVEL_CHAT_GEMINI_RPD`, `AI_TRAVEL_CHAT_HOSTED_HOTEL_RAG`. |
| Embedding runtime tùy chọn | `REDIS_URL`, `AI_EMBEDDING_ENABLED`, `AI_EMBEDDING_PROVIDER`, `AI_EMBEDDING_MODEL`, `AI_EMBEDDING_API_KEY`, `AI_EMBEDDING_GEMINI_PUBLIC_PILOT`, `AI_EMBEDDING_GEMINI_APPROVED_VERSIONS`. Các provider OpenAI-compatible cũ dùng `AI_EMBEDDING_API_URL`. |
| Render Static Site | `EXPO_PUBLIC_API_BASE_URL` và `EXPO_PUBLIC_SOCKET_URL`. Script production ép `EXPO_PUBLIC_ENABLE_ADMIN_DEMO` và `EXPO_PUBLIC_BOOKING_AI_DEMO` về false. |
| Release runner migration | `MIGRATION_DATABASE_URL`, `MIGRATION_EXPECTED_HOST`, `MIGRATION_EXPECTED_ROLE`, `MIGRATION_EXPECTED_MAJOR`, `SUPABASE_PROJECT_REF`, `MIGRATION_APPROVED_PILOT`, `MIGRATION_APPROVED_COMMIT`. |
| Release runner media | `SUPABASE_MEDIA_PROJECT_REF`, `SUPABASE_MEDIA_SERVICE_ROLE_KEY`, tên ba bucket, `MEDIA_PRIVATE_IMPORT_APPROVED` chỉ khi có phê duyệt riêng. |

Giữ `AUTH_EXPOSE_DEVELOPMENT_OTP=false` và `PAYMENT_SIMULATOR_ENABLED=false`. Public frontend chỉ nhận hai URL. NestJS auth giữ JWT/RBAC và session database. Backend pilot có thể chạy với OTP tắt để sử dụng tài khoản được cấp riêng. Mở đăng ký/khôi phục email sau khi test OTP thực.

## Resend

Dùng HTTPS API vì Render Free giới hạn SMTP outbound. Tạo sending API key. Test domain Resend chỉ gửi về địa chỉ của chính tài khoản, cấu hình địa chỉ đó trong allowlist pilot. Để gửi tới khách bất kỳ, cần domain do chủ dự án sở hữu và xác minh DNS. Pricing đã đối chiếu Free **3.000 email/tháng, 100/ngày**, kiểm lại quota dashboard trước bật. Không cần mua domain cho pilot giới hạn. [Render Free](https://render.com/docs/free), [Resend test sender](https://resend.com/changelog/v0-integration), [Verified domains](https://resend.com/docs/dashboard/domains/introduction), [Resend pricing](https://resend.com/pricing).

Giữ OTP mặc định 10 phút, cooldown 60 giây và giới hạn attempt/send hiện có. Thiết lập provider rõ ràng trước mở luồng. Dùng mã ngẫu nhiên HMAC, không trả OTP production trong API/log. Khi chưa cấu hình hoặc provider mở backoff, cấp OTP công khai trả lỗi. Ở lần gửi thất bại không xác định, đăng ký giữ phiên pending để resend. Forgot password trả phản hồi chung để tránh lộ tài khoản. Đối chiếu inbox và provider dashboard, không lấy scaffold hay mock HTTP làm bằng chứng email thực.
