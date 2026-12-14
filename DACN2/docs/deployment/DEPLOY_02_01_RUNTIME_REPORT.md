# DEPLOY.02.1 — Production Runtime & Configuration

Baseline `ad121cc` trên `develop`, đối chiếu toàn bộ [báo cáo DEPLOY.01](DEPLOYMENT_READINESS_REPORT.md). Kiểm thử trên workspace DACN2 và PostgreSQL cục bộ tạo riêng từ image PostgreSQL 18 có PostGIS/pgvector. Các tài khoản, phiên và dữ liệu đặt phòng của test đều là fixture. Ưu tiên của đợt này là runtime production, bảo vệ cấu hình và khả năng xuất bản Web tĩnh. Nghiệm thu cloud, dữ liệu thật và tích hợp nhà cung cấp thuộc các đợt sau.

**Kết luận: PASS trong phạm vi DEPLOY.02.1.** Build backend/frontend, startup production, CORS, xác thực WebSocket, artifact AI và shutdown đã kiểm chứng tại máy. Kết quả này đủ để duyệt bước chuẩn bị runtime, chưa phải quyết định mở production công khai.

## 1. Các vấn đề đã xử lý

| Vấn đề | Thay đổi |
| --- | --- |
| `start:prod` báo `MODULE_NOT_FOUND` | Script và CMD của Docker chạy `node dist/src/main.js` từ workspace API. `tsconfig.build.json` đặt `rootDir` để cùng một cấu trúc artifact xuất hiện ở workspace và Docker. |
| Render port và lifecycle | API production ưu tiên `PORT`, local ưu tiên `API_PORT`. API bind `0.0.0.0`; demo server bind loopback. OpenAPI được sinh khi có request tài liệu đầu tiên để Swagger không chặn startup. Xử lý `SIGTERM`/`SIGINT` qua `app.close()` để đóng Nest, Socket.IO và Prisma trước khi thoát. |
| Database readiness | Production cần kết nối Prisma, từ chối cờ `SKIP_DATABASE_CONNECT`. `/api/health` là liveness. `/api/health/database` chạy `SELECT 1`, trả `503` với trạng thái `unavailable` nếu query thất bại. |
| CORS REST và Socket.IO | Cùng một chính sách origin theo danh sách từ `CORS_ALLOWED_ORIGINS`. Engine.IO dùng `allowRequest` để áp dụng cả với WebSocket upgrade. Origin ngoài danh sách không được cấp CORS trên REST và bị từ chối handshake socket. Client native/CLI không gửi Origin vẫn đi qua kiểm tra token, phiên và quyền của gateway. Local giữ cách kết nối đã có khi chưa đặt allowlist. |
| Expo Web production | `npm run build:web` bắt buộc API HTTPS có đường dẫn và socket HTTPS dạng origin, bỏ đọc `.env` ở Expo và ép hai cờ demo về `false`. Hai realtime client dùng chung socket resolver. App release chỉ dùng URL đã cấu hình. Dev Metro vẫn có fallback LAN/localhost. Static preview Booking Travel AI chỉ bật khi có cờ preview và mở trên web loopback, hoặc ở dev; bản export production chính thức luôn đặt cờ này tắt. |
| Biến môi trường production | API dùng biến inject vào tiến trình production, bỏ đọc file `.env` cục bộ. Kiểm tra DSN PostgreSQL, port, danh sách origin HTTPS và 5 secret riêng cho JWT/OTP/quote/QR. Từ chối secret ngắn, placeholder, trùng nhau và cờ bypass/demo/simulator. Thông báo lỗi nêu tên biến. Env mẫu tách nhóm API, frontend, AI, storage và OTP. Các nhóm tích hợp tùy chọn để trống trong mẫu. |
| Build context và runtime image | Loại env, dump, media, thư mục demo và artifact nhạy cảm khỏi Docker context. Build chỉ copy source API và các cấu hình/schema cần thiết. Runtime lấy Prisma Client đã sinh và cài dependency production của workspace API ở stage riêng, chạy bằng user `node`. Local Compose dùng cấu hình development theo mặc định và có thể đặt `API_NODE_ENV` để kiểm thử production có chủ đích. |
| Booking Travel AI | Mã BTIM, trọng số, kho kiến thức, provider Ollama, conversation memory, RAG, tool calling và Booking Agent giữ nguyên. Build đưa `intent-model.json` và `knowledge-seed.json` vào server artifact. Container không chứa model Ollama. Phase này chưa chọn hoặc cấu hình hosted LLM. |

## 2. File thay đổi

- Cấu hình chung và kiểm thử CI gồm `package.json`, `.env.production.example`, `.dockerignore`, `docker-compose.yml`, `.github/workflows/tk08-booking-gates.yml` tại Git root.
- Tại `apps/booking-travel-be/` gồm `package.json`, `Dockerfile`, `tsconfig.build.json`, `src/main.ts`, `src/app.module.ts`, `src/app.controller.ts`, `src/app.controller.spec.ts`, `src/config/configuration.ts`, `src/config/production-environment.ts`, `src/config/production-environment.spec.ts`, `src/config/browser-origin.ts`, `src/infrastructure/database/prisma.service.ts`, `src/modules/chat/chat.gateway.ts`, `src/modules/fraud/fraud.gateway.ts`.
- Tại `apps/booking-travel-app/` gồm `app.json`, `package.json`, `scripts/export-web.cjs`, `src/services/production-url.cjs`, `src/services/api-client.ts`, `src/features/chat/realtime.ts`, `src/features/admin/fraud/realtime.tsx`, `src/app/admin/_layout.tsx`, `src/app/auth/admin-demo.tsx`, `src/features/traveler/AuthScreens.tsx`, `src/features/traveler/TravelChatScreen.tsx`, `test/production-url.test.mjs`.
- Bàn giao `docs/deployment/DEPLOY_02_01_RUNTIME_REPORT.md`. Báo cáo DEPLOY.01, migration, lockfile, `.env` đang dùng và source `travel-chat` được giữ nguyên.

## 3. Lệnh build/start và cấu hình Render

Chạy từ `DACN2`. Node trên máy là `22.13.0` với npm `10.9.2`. Docker build dùng `node:22-alpine` và cài từ `package-lock.json`. Local build dùng dependency workspace sẵn có. Trước khi chạy production, inject biến backend theo [env mẫu](../../.env.production.example), đặc biệt `NODE_ENV=production`, `DATABASE_URL`, `PORT` hoặc `API_PORT`, `CORS_ALLOWED_ORIGINS` và các secret riêng.

```sh
npm run prisma:generate
npm run build
npm run start:prod --workspace @booking-travel/api
```

Render Native Start Command có thể gọi thẳng `node apps/booking-travel-be/dist/src/main.js` để Node nhận tín hiệu dừng trực tiếp. Render Docker dùng `apps/booking-travel-be/Dockerfile` với context `DACN2`. Health check đề xuất `/api/health/database` sau khi chứng minh Supabase đáp ứng readiness khi bị pause/kết nối lại. [Render Web Services](https://render.com/docs/web-services#port-binding), [Render Health Checks](https://render.com/docs/health-checks).

```sh
docker build -f apps/booking-travel-be/Dockerfile -t booking-travel-runtime .
npm run build:web
```

Lệnh export Web đã kiểm thử cả dạng `npm run build:web -- --output-dir <thư-mục-tạm>`. Khi vào Render Static Site, đặt Root Directory `DACN2`, Build Command `npm ci --no-audit --no-fund --include=dev && npm run build:web`, Publish Directory `apps/booking-travel-app/dist`. Trong Redirects/Rewrites đặt **Source `/*`, Destination `/index.html`, Action `Rewrite`**. Giữ asset có sẵn được phục vụ ở URL gốc. Hai biến public duy nhất bắt buộc là `EXPO_PUBLIC_API_BASE_URL` có prefix API và `EXPO_PUBLIC_SOCKET_URL` là origin HTTPS, không thêm `/api` vào socket. [Render SPA rewrites](https://render.com/docs/redirects-rewrites), [Expo Web export](https://docs.expo.dev/guides/publishing-websites/), [Expo environment variables](https://docs.expo.dev/guides/environment-variables/).

## 4. Kết quả kiểm thử

| Hạng mục | Kết quả ghi nhận |
| --- | --- |
| Backend build | `npm run build` tạo `dist/src/main.js` và hai artifact AI. Prisma Client `6.19.3` sinh trong Docker build. |
| Lint và typecheck | PASS `npm run lint` và `npm run typecheck` cho cả hai workspace. `git diff --check` sạch lỗi khoảng trắng. |
| Frontend production export | PASS. 40 bundle JS, 109 tệp, tổng 3.898.777 byte chưa nén. Có hai URL cấu hình, không phát hiện fallback `http://localhost:3000` trong JS production. Export với API loopback bị từ chối trước khi tạo output. |
| SPA và demo local | PASS trên Chrome headless viewport 390 px. Truy cập trực tiếp `/auth/login`, `/admin`, `/auth/admin-demo` và `/user/screen/travel-chat`. Trang admin/demo admin đưa khách chưa đăng nhập về login, Travel Chat production ẩn nhãn demo. Bundle local preview riêng hiển thị nhãn demo khi mở từ loopback. Các request ngoài máy bị chặn trong bài test trình duyệt. |
| Production startup, port và CORS | PASS với `npm run start:prod --workspace @booking-travel/api` và DB test. `PORT` dùng được khi đặt đồng thời `API_PORT` khác. Cả health và readiness trả `200`. REST GET/preflight cấp CORS cho origin hợp lệ và không cấp cho origin khác. Startup từ chối DB không kết nối được, wildcard, signing secret mẫu và bypass DB. Kiểm tra đủ 5 secret mẫu trong `.env.example` đều bị từ chối; lỗi chỉ liệt kê tên biến. |
| Socket.IO | PASS 9 ca WebSocket cho hai namespace và 2 ca Engine.IO polling. Có ca user vào chat, client không có Origin với token hợp lệ, admin có `BOOKING_SUPPORT` vào fraud, browser origin không được phép, thiếu token, phiên revoke hoặc user thường vào fraud. |
| Jest/unit | 485 test đạt, 11 skip theo cờ, 96 suite đạt và 5 suite skip. Bao gồm startup config, port, CORS policy, readiness lỗi `503` và các unit suite hiện tại. |
| Mobile logic và cấu hình URL | 55/55 test hiện có, cộng 3/3 test mới về API path, socket origin và từ chối loopback/URL thiếu hoặc sai. |
| PostgreSQL regression | Lượt đầu ngoài cấu hình CI đạt 110/111, fail một ca review. Lượt chạy lại bằng `.env.example` và ghi đè DSN cô lập đạt **33/33 suite, 111/111 test HTTP/PostgreSQL** và **3/3 test pgvector**. Chạy clean migration 90 file, seed và verify chỉ trong container test. E2E dùng fixture vectors và tắt gọi Gemini thật. |
| Booking Travel AI | Sau build, so sánh sâu JSON artifact với source cho kết quả bằng nhau, gồm toàn bộ trọng số. Artifact JS build có `intent-model.json` 1.318.052 byte và `knowledge-seed.json` 26.104 byte. Khác biệt hash ở lần so sánh raw là do định dạng JSON do TypeScript phát sinh. Endpoint production trên DB test trả `OUT_OF_SCOPE` đúng cho câu hỏi giá điện thoại. Ca này kiểm tra guard và runtime, chưa đo hội thoại Qwen/LLM thật. |
| Docker build/start | PASS với Node `22.24.0`, UID `1000`. Image inspect báo **656.476.592 byte**, so với **1.410.669.258 byte** ở bản build trung gian trước khi tách install production của workspace API. Hai artifact AI hiện diện. Prisma Client chạy được; không thấy `.env` hay Prisma CLI ở đường dẫn runtime đã kiểm tra. Container kết nối được PostgreSQL test trên network cô lập, bind port `10000` đã publish. |
| RAM và readiness Docker | Với giới hạn **512 MiB RAM, 0,1 CPU**, readiness xuất hiện sau **27,52 giây tính từ lúc bắt đầu probe**. `docker stats` đọc **81,70 MiB** lúc idle, hai mẫu trong/sau đợt smoke **81,95 MiB** và **83,21 MiB**. Dùng 4 luồng gửi tổng 40 request health/readiness và đều nhận `200`. Đây là mẫu quan sát tải nhẹ ở máy local, không phải RAM đỉnh; chưa thử PDF, tải khách thật, hosted AI hoặc độ trễ Supabase/Render. |
| Graceful shutdown Docker | PASS sau khi service đã ready. `docker stop` gửi `SIGTERM`, log `Shutdown complete (SIGTERM)`, thời gian đo **875 ms**, exit `0`, `OOMKilled=false`. Bản thử trước từng bị kill `137` khi smoke chưa xác nhận readiness. Chuyển sang xử lý tín hiệu gọi `app.close()` và sinh Swagger khi có request đã cho phép kiểm thử lại từ trạng thái ready. |

## 5. Giới hạn và điểm chặn còn lại

- Sẵn sàng runtime cục bộ không đồng nghĩa đã sẵn sàng mở công khai. Còn cần nghiệm thu connection/pool/TLS và migration Supabase, xử lý 3 checksum review theo báo cáo trước, thử object storage bền, OTP delivery thật, scheduler khi Render ngủ, webhook SePay và staging HTTPS. Mẫu env chỉ chuẩn bị tên biến cho các tích hợp tiếp theo.
- Booking Travel AI trên cloud vẫn cần hosted LLM phù hợp hoặc đường kết nối Qwen/Ollama được xác thực, kiểm tra bảo mật dữ liệu và quota, backfill vector rồi nghiệm thu hội thoại/quote trên staging. Không có LLM nào được kích hoạt hoặc đổi trong đợt này.
- Workflow GitHub Actions đã cập nhật cho cấu hình production mới, kiểm tra artifact và SIGTERM. Chưa có lượt CI từ GitHub trong đợt này; Docker runtime và các lệnh tương ứng đã chạy cục bộ.
- **Chi phí phát sinh 0 đồng.** Kiểm thử bằng Docker Engine, công cụ dự án và trình duyệt local. Không tạo tài khoản, cấp key, dùng DB cloud, thực hiện giao dịch thật, push, merge hoặc deploy.

## 6. Checklist nghiệm thu

- [x] `start:prod`, entrypoint, ưu tiên `PORT`, DB readiness và API production trên DB cô lập.
- [x] Cùng allowlist REST/WebSocket, test origin bị từ chối và quyền xác thực của gateway.
- [x] Production Expo Web export, deep link SPA và tách preview local.
- [x] Env mẫu, từ chối signing secret mẫu, cờ dev/test và DB không kết nối được.
- [x] Kiểm tra artifact BTIM và kho kiến thức, chạy regression HTTP/PostgreSQL, pgvector, API unit và frontend logic.
- [x] Docker build/start, 40 probe, mẫu RAM dưới giới hạn và shutdown bằng `SIGTERM`.
- [ ] Chờ duyệt trước khi chuyển sang DEPLOY.02.2.
