# Render Free

Repo Git root là `Booking_Travel`. Workspace Node tại `DACN2`. [Blueprint mẫu](../../../render.yaml) chỉ khai báo hai dịch vụ Web và tắt auto-deploy. Duyệt biến và tên dịch vụ trước khi áp dụng. Chọn thủ công **Free** nếu thiết lập bằng dashboard. Render Free giới hạn 512 MB/0,1 CPU, filesystem tạm và có thể ngủ sau 15 phút không có traffic. Cold start do Render công bố khoảng một phút. Không coi mức miễn phí là SLA cho booking hoặc webhook. [Render Free](https://render.com/docs/free), [Blueprint reference](https://render.com/docs/blueprint-spec).

| Dịch vụ | Cấu hình |
| --- | --- |
| API | Web Service Free, root `DACN2`, Dockerfile `apps/booking-travel-be/Dockerfile`, Docker context `.`, CMD sẵn có. Bind `0.0.0.0` theo `PORT`. Health check `/api/health/database`, liveness `/api/health`. |
| Web | Static Site, root `DACN2`, build `npm ci --no-audit --no-fund --include=dev && npm run build:web`, publish `apps/booking-travel-app/dist`. Rewrite `/*` → `/index.html`. Nhập URL API HTTPS có `/api` và socket origin HTTPS. |

Đặt `CORS_ALLOWED_ORIGINS` khớp đúng hostname frontend được cấp, không thêm slash cuối. Dùng URL backend ở cả web và WS. Hai dịch vụ có thể được tạo theo thứ tự API rồi web. Cập nhật allowlist API đúng URL web trước smoke. Bật `RENDER_PROXY_TRUST=true` sau khi kiểm chứng một proxy tin cậy ở ngay trước service và header client IP được Render thiết lập. Gửi hai request từ client khác nhau qua hostname thật và thử X-Forwarded-For do client tự khai để kiểm tra không vượt được giới hạn. Mặc định dùng địa chỉ socket, rate limit theo account vẫn áp dụng cho Travel Chat khi đăng nhập. [Render Web Services](https://render.com/docs/web-services), [Static SPA rewrites](https://render.com/docs/redirects-rewrites), [Express behind proxies](https://expressjs.com/en/guide/behind-proxies.html).

## Khởi động và công việc nền

- Migrate từ release runner có credential riêng trước khi cấp runtime URL. Bảo vệ Supabase với TLS và pool đã xác minh. Chỉ hệ thống backend nhận secrets và không cần storage disk.
- Khi startup, payment expiry, stay completion và stay reminder chạy lại sweep từ dữ liệu DB. Payment expiry lock các booking đến hạn và lọc trạng thái khi ghi, outbox dùng khóa duy nhất. Stay completion đối chiếu trạng thái hiện tại và chống xử lý trùng. Hai mục này cho phép bắt kịp khi service có traffic trở lại. Thông báo trễ vẫn có thể xảy ra trong thời gian ngủ. Kiểm thử restart sau window quá hạn trên staging trước dùng production.
- BullMQ chỉ cần khi bật embedding. Với Redis mất dữ liệu, worker tự rà lại snapshot khách sạn và trạng thái vector trong PostgreSQL sau restart. Đo queue latency; backend không chạy Ollama hoặc tác vụ huấn luyện. Với webhook SePay sau này, cần đo cold start, đảm bảo retry/replay và reconciliation an toàn trước tích hợp.
- Expo production chỉ nhận URL HTTPS. Lặp lại browser smoke cho deep link, OTP, upload và Auth guard sau mỗi release. Source map, seed fixture và archive cần giữ ngoài public build.
- Đo RSS và thời gian readiness từ startup, gửi smoke, rồi thử trong tải pilot đã phê duyệt. Xem dashboard usage và Free limits. Rollback theo [hướng dẫn chung](DEPLOYMENT_GUIDE.md#rollback).
