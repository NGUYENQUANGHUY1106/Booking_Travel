# DEPLOY.FAST.01 — Chuẩn bị pilot Booking Travel

**PARTIALLY READY · 14/12/2026 · 0 đồng phát sinh.** Mã, cấu hình và hướng dẫn đã chuẩn bị cho pilot. Cần xác minh trên hạ tầng được cấp trước khi mở truy cập. Không có kết nối đến dự án Supabase, Render, Gemini hosted hay Resend bằng credential thật. Database nguồn, migration, lockfile và cấu hình bí mật hiện tại được giữ nguyên. GitHub chưa nhận thay đổi. SePay nằm ngoài đợt này.

## 1. Phạm vi và kết quả kế thừa

- DEPLOY.01 cung cấp audit hệ thống. DEPLOY.02.1 cung cấp entrypoint Nest, Expo SPA, CORS REST/Socket.IO, health, readiness và graceful shutdown. DEPLOY.02.2 đã nghiệm thu tại máy với 90 migration, đối chiếu 96 bảng và 48.121 dòng, backup mã hóa và provenance cho ba checksum legacy. Đợt này chạy hồi quy trên database fixture riêng và dùng lại bằng chứng restore đã duyệt. [Audit](DEPLOYMENT_READINESS_REPORT.md) · [Runtime](DEPLOY_02_01_RUNTIME_REPORT.md) · [Database](DEPLOY_02_02_DATABASE_REPORT.md).
- FAST bổ sung Supabase Storage, kiểm kê và chuyển media theo manifest, OTP HTTPS, Gemini Travel Chat và embedding tùy chọn, xác thực biến cấu hình, migration runner cho database pilot mới, CI và Render Blueprint. Giữ NestJS JWT, cơ chế xác nhận booking, model BTIM và 45 mục tri thức.

## 2. Kiểm thử tại máy

| Hạng mục | Kết quả và phạm vi |
| --- | --- |
| Build | Backend xuất `apps/booking-travel-be/dist/src/main.js`. Expo export production với URL HTTPS thử nghiệm tạo 109 file, 3.899.275 byte. Chrome/Playwright kiểm trực tiếp login, quên mật khẩu và Travel Chat ở 390 và 1440 px. Cả 6 lượt không tràn ngang hoặc lỗi runtime nghiêm trọng. Test chặn kết nối mạng ngoài máy. |
| TypeScript, lint và Jest | Typecheck frontend/backend và lint đạt sau khi chỉnh format. Jest cuối đạt 499 test trên 99 suite. 11 test trong 5 suite bị skip theo cấu hình. Hai test công cụ manifest cũng đạt. |
| Hồi quy PostgreSQL | 90 migration trên DB cô lập. 111/111 HTTP test qua 33 suite, thêm 3/3 pgvector trên fixture. Phạm vi gồm đăng nhập, User/Owner/Admin, ownership, khách sạn, tồn phòng, quote, đặt đồng thời, pay-at-hotel, hủy, review/report và chat. Bộ này chạy trước lần thêm guard trực tiếp chặn ghi media local. |
| OTP | Production build với PostgreSQL thật và HTTP Resend mô phỏng. Đạt đăng ký, resend phiên mới, xác minh, quên mật khẩu, reset và đăng nhập bằng mật khẩu mới. Recipient ngoài danh sách được duyệt nhận 503. Phát hiện lỗi metadata DI trên bản build cũ, khai báo rõ kiểu dependency, build và chạy lại luồng thành công. |
| Docker | Đã build image và chạy probe trên CPU giới hạn 0,1, RAM giới hạn 512 MiB. Kiểm tra PORT 10000, health/readiness, REST origin, ba ca Socket.IO, JWT, OTP tắt, AI ngoài phạm vi, hai artifact và 20 lượt readiness. Booking fixture quá hạn chuyển EXPIRED, SIGTERM thoát 0 và Docker ghi không OOM. Thiếu số đo RAM đã lưu và kết quả kiểm tra lặp sau restart. Lượt đo lại gặp Docker daemon không còn truy cập được. Cần chạy lại các phép đo này trên commit phát hành. |
| Storage | Contract S3 và hai test công cụ manifest. Kiểm thử upload thật, quyền bucket, signed URL và lưu qua restart chờ dự án Supabase. |
| Audit dependency | `npm audit --omit=dev --audit-level=high` exit 0, 7 moderate. Không ép nâng dependency. |

## 3. Supabase, Storage và OTP

**Database.** Đề xuất **A**, tạo database mới và nhập catalog đã duyệt. Runner kiểm tra target, TLS, project, role, major, extension, search path, trạng thái/schema và bằng chứng phiên bản được duyệt. Chạy migration riêng trước runtime. **B** chuyển dữ liệu hiện tại chỉ sau khi xác minh PostgreSQL major, layout extension và quyền trên đích cô lập. Rehearsal trước đã tái hiện lỗi `public.geography` khi PostGIS ngoài `public`. Giữ archive, extension layout và history theo runbook, dừng B khi chưa chứng minh tương thích. Database nguồn có 0 bảng bật RLS trong `public`. Kiểm tra grant, Data API và quyền anon/authenticated trước khi đưa dữ liệu lên. [Thiết lập Supabase](SUPABASE_SETUP.md) · [Migration](SUPABASE_MIGRATION_GUIDE.md) · [Backup và rollback](DATABASE_BACKUP_ROLLBACK.md).

**Storage.** Kiểm kê chỉ đọc 71 file, 39.804.855 byte. Đối chiếu 5 cover khách sạn, 5 cover hồ sơ, 2 avatar, 4 ảnh review và 33 key HotelMedia theo ID. PrivateMediaObject chưa có bản ghi. Còn một key chat cần kiểm chứng tại kho gốc. Adapter tái dùng biến S3/R2 với ba bucket độc lập, chặn upload local ở luồng production, và giữ local development. Công cụ manifest mặc định dry-run, kiểm đường dẫn, MIME, kích thước và SHA-256, retry có giới hạn và tránh ghi đè. Chờ duyệt từng file, đặc biệt tài liệu riêng và ảnh người dùng. Chưa chuyển URL trong database. Đối chiếu quyền đọc, checksum, URL tham chiếu và giới hạn dung lượng khi làm pilot. [Storage và manifest](SUPABASE_SETUP.md).

**OTP.** Resend dùng HTTPS với timeout, giới hạn gửi, retry theo trạng thái, idempotency, HMAC, TTL và giới hạn lần thử. Production chặn cấp OTP khi chưa cấu hình. Trạng thái SENT xác nhận nhà cung cấp nhận yêu cầu. Pilot dùng hộp thư được phép bằng test sender. Để mở ngoài hộp thư sở hữu cần miền đã xác minh và thử gửi thật. Cấp tài khoản pilot theo quyền được duyệt. Giữ seed demo và OTP phát triển ngoài pilot. Khi chọn B cần rà và thu hồi tài khoản hoặc phiên demo trên đích trước khi mở truy cập. [Cấu hình OTP](PRODUCTION_ENVIRONMENT.md).

## 4. Booking Travel AI

- **BTIM và Qwen3.** Artifact intent 1.318.052 byte, seed 45 mục. Parity 216 ca, sai số tối đa 1,97 × 10⁻¹¹, macro F1 0,606, challenge 4/12. Một truy vấn Ollama lạnh hết hạn sau khoảng 48 giây. Sau khi warm, câu hỏi ẩm thực tiếng Việt không dấu về Huế chọn tool searchRestaurants trong khoảng 3,06 giây. Ollama tiếp tục dùng local.
- **Gemini hosted** qua HTTPS riêng cho Travel Chat. Kiểm thử mock schema plan/compose, prompt injection với tool lạ, giới hạn pilot, input nhạy cảm, timeout, 429 và quota. Conversation Memory lưu trong DB. Hosted chỉ nhận prompt pilot đã lọc, slot cần thiết và seed công khai cho compose. Bộ lọc PII có giới hạn. Quota theo tiến trình cần phối hợp quota dự án, vì bộ đếm local đặt lại sau restart. UI hiện trạng thái suy giảm khi gặp lỗi. Chưa đo chất lượng hội thoại hosted, gồm tiếng Việt có lỗi chính tả, di chuyển, lịch trình, ngân sách, thay ngày/điểm đến nhiều lượt, so sánh và đặt phòng từ chat.
- **RAG.** Benchmark tri thức top 5 đạt 50/50. HotelEmbeddingChunk nguồn rỗng theo DEPLOY.02.2. Adapter online giữ 1536 chiều và cô lập theo model, provider và snapshot được duyệt. Dry-run với 3 hotel fixture dự kiến 2 index và 1 loại bỏ, queue disabled, 0 lượt index thực. Backfill thật, Redis/TLS và phục hồi worker qua restart còn chờ.
- **Booking Agent.** Backend giữ quyền xác thực, kiểm sở hữu và tồn, tạo quote, yêu cầu người dùng xác nhận và sử dụng luồng hủy riêng. Đã có test ngày, bộ lọc, tìm phòng, xác nhận, ngoài phạm vi, đặt đồng thời và chống lặp theo API. Chưa chạy chuỗi từ hosted prompt đến xác nhận trên hostname thật. [Kiến trúc, biến và kịch bản AI](AI_PRODUCTION_GUIDE.md).

## 5. GitHub, bảo mật và chuẩn bị PR

Workspace Git ở `develop`, baseline `ad121cc`. Worktree có thay đổi DEPLOY.02.1 và DEPLOY.02.2 đang dở từ trước cùng thư mục skill ngoài scope. Giữ riêng khi stage. Gitleaks trên diff và file nguồn mới được chọn không báo finding. Lịch sử nguồn đã quét redacted có 27 cảnh báo tập trung ở fixture auth, tài liệu và catalog địa chỉ. Chưa xác minh hết từng cảnh báo. Bản quét lịch sử đầy đủ trên Windows lỗi đọc hiện vật Office, bản quét dùng để báo cáo loại trừ DOCX. Rà file bị loại và xử lý cảnh báo thực trước public release. Thu hồi và cấp lại key nào từng được chia sẻ qua chat hoặc Git. Thiết lập workspace để tránh stage `.env`, archive, local media, model Ollama. Giữ BTIM nhỏ trong release.

Các nhóm file FAST cần stage sau khi review:

| Nhóm | Đường dẫn |
| --- | --- |
| Render và CI | `render.yaml`, `.github/workflows/tk08-booking-gates.yml` tại Git root. |
| Cấu hình workspace | `DACN2/.env.production.example`, `.gitignore`, `.dockerignore`. Các trường trong `src/config/configuration.ts` và `production-environment.ts`, bootstrap và test cấu hình có thay đổi runtime được kế thừa. |
| Storage | `apps/booking-travel-be/src/infrastructure/storage/{s3-client,s3-client.spec,storage.service,private-media.service,avatar-local.service,owner-cover-local.service}.ts`, `src/modules/chat/chat-media.service.ts`, `src/modules/hotels/hotel-media.service.ts`. |
| OTP | `src/modules/auth/{auth.module,auth.service,otp-email-provider,otp-email-provider.spec}.ts`, Expo `src/features/traveler/AuthScreens.tsx` và `src/app/auth/[id].tsx`. |
| AI | `src/modules/ai/embedding-provider{,.spec}.ts`, `hotel-embedding.service.ts`, `hotel-embedding-queue.service.ts`, `travel-chat/{gemini-travel-transport,gemini-travel-transport.spec,local-provider,travel-chat.service}.ts`, `apps/booking-travel-be/scripts/hotel-embeddings-backfill.ts`, Expo `TravelChatScreen.tsx`. |
| Release và tài liệu | `scripts/deployment/{media-inventory,migrate-pilot,transfer-media,transfer-media.test}.cjs` và sáu tài liệu FAST trong `docs/deployment/`. |

Đề xuất commit `DEPLOY.FAST.01 Prepare Booking Travel production pilot` trên nhánh riêng và PR vào `develop` sau phê duyệt, dựa trên runtime/database đã duyệt. Xác minh diff, CI và scan lại toàn bộ tập stage. [Blueprint](../../../render.yaml).

## 6. Lệnh và quy trình cloud

Chạy ở `DACN2` sau khi cấp biến theo guide. Backend Docker giữ lệnh khởi động đã kiểm chứng và dùng health `/api/health/database`. Frontend Render Static publish `apps/booking-travel-app/dist`, rewrite `/*` sang `/index.html`. Cả hai tắt auto deploy, API chọn Free. Thiết lập proxy Render chỉ khi đã thử IP thực và cách xử lý forwarded header.

```text
npm ci --no-audit --no-fund --include=dev
npm run prisma:generate
npm run build
npm run start:prod --workspace @booking-travel/api
npm run build:web
docker build -f apps/booking-travel-be/Dockerfile .
```

1. Duyệt A hoặc B và phạm vi dữ liệu. Chủ dự án cấp GitHub repository, Supabase Free và Render Free. Chuẩn bị tài khoản User/Owner/Admin riêng cho pilot.
2. Xác nhận major PostgreSQL, TLS, extension, quyền và Data API, đặt DSN runtime và credential migration riêng. Chạy preflight, duyệt commit, migrate hoặc restore theo đường được chọn. Chuẩn bị S3 credentials, bucket và manifest đã duyệt.
3. Nhập bí mật backend qua dashboard. Frontend chỉ nhận `EXPO_PUBLIC_API_BASE_URL` và `EXPO_PUBLIC_SOCKET_URL`. Tên biến JWT, DB, Storage, OTP, AI, Redis và migration nằm trong bảng phân nhóm. Deploy thủ công khi target sẵn sàng.
4. Chủ dự án cấp Resend sending key, hộp thư hoặc sender đã xác minh. Cấp Gemini key mới từ project được duyệt có billing tắt và tài khoản pilot. Chỉ cấp Redis TLS nếu chạy embedding. Kiểm tra quota/region trước bật tích hợp.
5. Chạy smoke và checklist trên hostname thật. Đo RAM, cold start, restart, expiry/stay reminders, retry và khả năng replay. Chỉ đánh giá webhook SePay khi triển khai đợt riêng. Chuẩn bị rollback trước khi cho phép ghi dữ liệu.

Tài liệu bàn giao gồm quy trình từng bước, biến môi trường, checklist sau deploy và rollback. [Triển khai](DEPLOYMENT_GUIDE.md) · [Supabase](SUPABASE_SETUP.md) · [Render](RENDER_SETUP.md) · [Biến môi trường](PRODUCTION_ENVIRONMENT.md) · [AI production](AI_PRODUCTION_GUIDE.md).

**Điều kiện nghiệm thu còn mở** gồm tương thích Supabase thật, quyền Storage và URL, OTP thực, ma trận Gemini, đo restart và bộ nhớ Render, rà cảnh báo lịch sử Git. Chờ chủ dự án duyệt phương án dữ liệu và quyền cloud.


## 7. Checklist nghiệm thu pilot

- [ ] Xác nhận đúng Git SHA, hai dịch vụ Free và giới hạn của Supabase, Storage, Resend và Gemini.
- [ ] Xác minh TLS/pool, major, extension, quyền Data API và backup ở môi trường đích.
- [ ] Thử public/private media, quyền theo chủ sở hữu, URL hết hạn, MIME/size và dữ liệu còn sau restart.
- [ ] Chạy đăng ký, xác minh, resend và reset bằng email thật của pilot. Kiểm tra rate limit và log.
- [ ] Chạy bảo vệ vai trò, tìm/so sánh/phòng trống, quote, đặt đồng thời, chống lặp, pay-at-hotel, hủy, review và chat.
- [ ] Thử Gemini bằng prompt được duyệt, gồm ngoài phạm vi, hội thoại nhiều lượt, nguồn RAG và xác nhận của Booking Agent. Thử provider gặp quota hoặc không phản hồi.
- [ ] Đo startup, reconnect, RAM và scheduler catch-up sau restart. Nếu bật embedding, thử Redis và backfill snapshot đã duyệt.
- [ ] Thử deep link, CORS REST và WebSocket qua hostname thật, kiểm khả năng rollback trước khi cấp thêm quyền truy cập.
