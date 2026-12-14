# DEPLOY.02.2 — An toàn migration và chuẩn bị Supabase

**Kết luận PARTIAL.** Cả hai đường migration đã qua kiểm thử trên PostgreSQL cô lập. Bản sao lưu nguồn phục hồi đầy đủ schema ứng dụng, dữ liệu và lịch sử. Bộ hồi quy nghiệp vụ chạy trên bản sao đã restore từ dữ liệu test. Việc chuyển archive nguyên trạng lên Supabase còn phụ thuộc vào major PostgreSQL, vị trí extension và quyền của dự án đích. Đã tái hiện lỗi restore với PostGIS ngoài `public`. Chi phí phát sinh **0 đồng**.

Phạm vi đối chiếu gồm hai báo cáo đã duyệt, workspace tại baseline Git `ad121cc` cùng thay đổi DEPLOY.02.1, và database local đọc ở mức `RepeatableRead` với `SET TRANSACTION READ ONLY`. Các thao tác DDL/DML, migration và kiểm thử booking chỉ chạy trên môi trường test cô lập. [DEPLOY.01](DEPLOYMENT_READINESS_REPORT.md), [DEPLOY.02.1](DEPLOY_02_01_RUNTIME_REPORT.md).

## 1. Database hiện tại

| Hạng mục | Quan sát trực tiếp |
| --- | --- |
| PostgreSQL và Prisma | PostgreSQL **18.7**, Prisma **6.19.3**. Timezone `Etc/UTC`, search path hiệu lực của Prisma là `"public"`. |
| Dung lượng | **42.464.959 byte** (~40,5 MiB) ở nguồn và **38.999.743 byte** sau restore. Kích thước lưu trữ vật lý thay đổi khi nạp lại. Số dòng và fingerprint logic khớp. |
| Schema `public` | **96 bảng**, **1.064 cột**, **48.121 dòng** tổng, gồm bảng PostgreSQL extension `spatial_ref_sys` và bảng lịch sử Prisma. Số dòng từng bảng ở phụ lục. |
| Ràng buộc | **1.045** gồm **135 FK**, **96 PK**, **4 UNIQUE**, **27 CHECK** và **783 NOT NULL** theo catalog PostgreSQL 18. Tất cả đã được validate. |
| Indexes | **340**, trong đó **176 unique** tính cả các index PK. Tất cả hợp lệ. |
| Sequences và RLS | **0 sequence** và **0 bảng bật RLS** trong `public`. Supabase Data API cần được khóa riêng trước khi đưa dữ liệu lên. |
| Extensions trong `public` | `pg_trgm 1.6`, `postgis 3.6.4`, `vector 0.8.7`, `fuzzystrmatch 1.2`. |
| Extension ngoài `public` | `plpgsql 1.0` trong `pg_catalog`, `postgis_tiger_geocoder 3.6.4` trong `tiger`, `postgis_topology 3.6.4` trong `topology`. Archive ứng dụng khoanh vùng `public`; restore test không cần hai schema Tiger/Topology. |

**Media.** Cột ảnh đại diện khách sạn `Hotel.coverImageUrl` và ảnh hồ sơ duyệt `HotelOwnerApplication.hotelCoverImageUrl` mỗi cột có 5 tham chiếu, gồm 4 đường dẫn tương đối và 1 địa chỉ local. `Review.images` có 4 và `User.avatarUrl` có 2 tham chiếu tương đối. Có 33 object key trong `HotelMedia`, 1 trong `ChatAttachment` và 0 trong `PrivateMediaObject`. Restore kiểm chứng bản ghi tham chiếu. Tệp media phải được kiểm kê, chuyển sang storage phù hợp và kiểm tra URL riêng trước cutover.

## 2. Đối chiếu migration và cách xử lý drift

Lịch sử có **91 bản ghi**, gồm **90 migration hoàn tất đang áp dụng**, 1 lần chạy được đánh dấu rolled back trước đợt này (`20261125000100_st_ai_14_hotel_embeddings`) và 0 migration failed đang mở. Chuẩn hóa xuống dòng khi so SQL, **87/90** checksum khớp workspace. Cả ba checksum còn lại khớp với SQL được áp dụng ở commit gốc.

| Migration | Commit có SQL khớp lịch sử | Thay đổi sau khi tích hợp `bb57ba8` |
| --- | --- | --- |
| `20261127010000_st_rev_01_verified_stay` | `92530ec` | Thêm điều kiện `to_regclass` quanh thao tác tạo bảng và index review để xử lý trường hợp schema review đã có. |
| `20261127020000_st_rev_02_review_lifecycle` | `a5e6eb5` | Tạo `updatedAt` với `IF NOT EXISTS`, backfill chỉ các dòng đang NULL. |
| `20261128010000_st_rev_05_review_reports` | `22b5b39` | Bổ sung guard cho enum, bảng và index của report hiện hữu. |

Migration tiếp theo `20261128130000_unify_review_lifecycle` hội tụ cấu trúc review, rating, report, snapshot và partial unique index. Schema clean và schema legacy có cùng bộ index. Catalog ghi nhận cách đặt ngoặc khác trong biểu thức sinh `Hotel.location` với cùng điều kiện, hai tên ràng buộc NOT NULL của Review khác do đổi tên cột và cùng tám giá trị enum `ContentReportReason` với thứ tự khác. Service kiểm duyệt lọc giá trị enum theo phép bằng và sắp xếp theo trạng thái. Dữ liệu nguồn có 4 review, 2 phản hồi, 1 report review. Không phát hiện review mất booking, report mất review hoặc tổng hợp review khách sạn lệch.

**Quyết định.** Giữ nguyên lịch sử gốc. Không cần corrective migration cho schema đã quan sát. Ghi nhận rõ ba checksum legacy và tái kiểm tra theo commit gốc khi preflight. Chỉ phê duyệt ngoại lệ này khi đúng ba migration, provenance Git và các bất biến schema/dữ liệu. Nếu phát hiện drift khác hoặc migration failed đang mở, dừng apply để xác định nguyên nhân. Prisma CLI trả trạng thái up-to-date trên bản restore, vì vậy preflight cần đối chiếu checksum độc lập. [Hướng dẫn preflight và apply](SUPABASE_MIGRATION_GUIDE.md#5-đề-xuất-runner-phát-hành-theo-hai-bước).

## 3. Diễn tập backup và hai đường migration

| Đường | Kết quả thực tế |
| --- | --- |
| A — Database mới | `prisma migrate deploy` áp dụng **90/90** migration trên PostgreSQL 18.7, với extension nằm trong `public`. Một database test mới khác cũng áp dụng **90/90** với extension trong `extensions` và search path phù hợp. |
| B — Database đã có dữ liệu | `pg_dump -Fc` tạo archive nguồn với 716 mục TOC. Lượt restore đầu gặp `schema "public" already exists`. Bỏ đúng mục tạo `public` đã có sẵn khỏi TOC restore, rồi nạp lại trong một transaction. Preserve **91** bản ghi lịch sử. `prisma migrate status` báo schema up-to-date, `migrate deploy` báo no pending, cả hai exit 0. |
| So sánh nguồn và restore | Khớp toàn bộ tên bảng, cột/default, catalog enum, constraints, indexes, sequences, lịch sử migrations, số dòng và fingerprint trên **96/96 bảng**. Đọc lại nguồn sau backup cho cùng kết quả. |
| Đối chiếu nghiệp vụ | Không có orphan giữa review và booking, report và review, AI message và conversation. Tổng hợp điểm review khớp. Số context AI không rỗng là **28**. |
| Cách ly test | Dùng container loopback với các database rehearsal riêng. Kiểm thử nghiệp vụ trên archive fixture được seed độc lập rồi restore. Bản sao nguồn thật chỉ dùng để đối chiếu và kiểm tra tính toàn vẹn. Sau kiểm thử, đã dừng container rehearsal dùng bộ nhớ tạm. Hai archive mã hóa đã được kiểm lại checksum, container database nguồn vẫn chạy. |

Thư mục archive **`D:\BookingTravel-DatabaseBackups\dacn-deploy0202-596e7cb6`** nằm ngoài repository. ACL giới hạn cho người dùng Windows hiện tại và `SYSTEM`. Archive chỉ sao lưu schema ứng dụng `public`, không mang owner, grants, tablespaces, role hay mật khẩu kết nối. Dữ liệu ứng dụng vẫn nhạy cảm. Script mã hóa DPAPI `CurrentUser` trước khi ghi file và kiểm tra SHA-256 của bản giải mã thử, bên cạnh checksum của file mã hóa. Không lưu bản dump thô trong workspace.

| Bản sao | Kích thước mã hóa | SHA-256 của file mã hóa |
| --- | ---: | --- |
| `booking-source.pgdump.dpapi` | 1.510.310 byte | `f6ebdb7c15a638f126d5be448e2500225ab515ac9b35718248bd3c48e1668568` |
| `booking-synthetic.pgdump.dpapi` | 331.334 byte | `0adc918ebd0a3d9dd66558d529096ef2b572bd43da7c5d8ca2eb1f0f783c05eb` |

Hướng dẫn vận hành gồm lệnh kiểm tra kết nối, audit/restore và cutover. Nếu chưa có ghi mới, rollback bằng cách trỏ backend về nguồn còn nguyên và kiểm lại readiness. Nếu đã có ghi mới ở đích, đóng ghi và sao lưu cả hai phía, đối soát theo ID giao dịch/nghiệp vụ rồi mới đổi đích. Archive DPAPI cần cùng tài khoản Windows để giải mã. Chuẩn bị bản mã hóa di động ở kho được phê duyệt trước cutover. [Runbook backup và rollback](DATABASE_BACKUP_ROLLBACK.md).

## 4. Tương thích Supabase

| Hạng mục | Đã thử cục bộ | Cần xác nhận trên Supabase Free |
| --- | --- | --- |
| Phiên bản và phục hồi | Đã restore nguyên archive theo đường **18→18**. | Major thực tế, phiên bản và quyền cài extension. Nếu đích có major thấp hơn nguồn, dừng nhập archive và diễn tập phương án chuyển riêng. |
| Extension và search path | `?schema=public` làm Prisma chỉ dùng `public`, tái hiện lỗi `gin_trgm_ops` ở schema khác. Bỏ tham số schema tường minh và dùng `options=-csearch_path%3Dpublic%2Cextensions` thì **90/90** migration clean chạy được. | Kiểm tra schema thực của từng extension và hiệu lực `search_path` qua Supavisor, từ cả CLI và runtime. |
| Archive khi PostGIS ngoài `public` | Restore thật từ archive fixture thất bại vì `public.geography` không tồn tại. Transaction rollback và không tạo `_prisma_migrations` trên bản test lỗi. | Chứng minh dự án đích cho phép cùng layout với nguồn hoặc phê duyệt và diễn tập quy trình chuyển đổi có kiểm tra kiểu dữ liệu, enum, quyền và history. |
| IPv4, TLS và pool | Prisma TCP IPv4 với TLS strict và CA test sử dụng TLSv1.2. Không có CA phù hợp thì kết nối bị từ chối. Role runtime với `connection_limit=3` truy vấn được. | Session Pooler IPv4, CA/hostname, DSN và thời gian reconnect/readiness ở Render. Tách URL runtime và migration. |
| Role và Data API | Role migration không có superuser nhưng áp dụng 90 migration khi extension đã được provision. Runtime truy vấn được và không có quyền DDL hoặc lịch sử Prisma. Role mô phỏng `anon` và `authenticated` không đọc được `Booking` và `AiConversation`. | Xác minh quyền trên dự án thật và thử PostgREST. Tắt hoặc giới hạn exposed schemas, thu hồi grants kể cả mặc định và xác minh RLS nếu có schema được expose. |
| PostGIS, pgvector và pg_trgm | `ST_DWithin` và kiểm thử tọa độ đạt, `vector_dims` trả 1536 và 3 test truy xuất pgvector đạt. `similarity` chạy được qua runtime role. | Kiểm tra các query trên layout và phiên bản extension được cấp. |

Cấu hình khởi điểm, connection timeout, retry chỉ đọc có giới hạn, cơ chế kiểm tra backup và hai bước preflight/apply được ghi trong guide. Backend giữ NestJS Authentication. Migration là bước phát hành riêng, không chạy tự động từ startup. Gói Free và quyền thực tế phải được kiểm tra trước khi cấp DSN hoặc mở traffic. [Hướng dẫn Supabase và migration runner](SUPABASE_MIGRATION_GUIDE.md).

## 5. Dữ liệu và chức năng Booking Travel AI

- Backend build giữ đủ `intent-model.json` (**1.318.052 byte** output) và `knowledge-seed.json` (**26.104 byte** output). Cả hai bằng dữ liệu source khi so theo JSON. Trọng số BTIM, provider, mô hình embedding và schema `vector(1536)` được giữ nguyên.
- PostgreSQL giữ `AiConversation` và `AiMessage`, context, dữ liệu hotel/destination/landmark, phòng/tồn kho/booking, dữ liệu thanh toán và `UserPreference` phục vụ Agent. Đã đối chiếu các bảng này theo số dòng lẫn fingerprint. Nguồn có **22** AI message và **28** context không rỗng.
- `HotelEmbeddingChunk` và trạng thái embedding có **0 bản ghi** ở nguồn. Ba test pgvector chỉ dùng fixture trong DB test. Backfill embedding thật thuộc giai đoạn AI production.
- Trên production build chạy cục bộ với DB fixture restore, đã thấy context lưu và đọc lại, nguồn RAG có citation, câu hỏi ngoài phạm vi trả `OUT_OF_SCOPE` và các thao tác quote/booking dùng dữ liệu thật của fixture. Test dùng chế độ local xác định để kiểm tra orchestration. Chất lượng hội thoại qua LLM thật và hosted provider vẫn cần nghiệm thu riêng.

## 6. Kiểm thử thực tế

| Bộ kiểm thử | Kết quả |
| --- | --- |
| Backend Jest | **485 test đạt**, 11 skip theo điều kiện suite, **96 suite đạt**, 5 suite skip. |
| Regression HTTP/PostgreSQL | **111/111 test**, **33/33 suite** trên database fixture đã restore. Bao phủ đăng nhập, quyền User/Owner/Admin, tìm kiếm khách sạn, geo/SRID, phòng trống, tính giá, quote, booking, thanh toán tại khách sạn, hủy, review/report và chat. |
| pgvector | **3/3** trên clone fixture đã restore với tên DB được suite E2E cho phép. Lượt đầu ở DB tên rehearsal bị suite skip theo cấu hình. |
| Smoke runtime production | Health và readiness đều `200`. Quote hai đêm fixture **980.000 đ**. Hai người đặt cùng một phòng còn trống trả **201 và 409**. Gửi lại idempotency key được cùng booking. Tài khoản khác bị từ chối truy cập. Thanh toán tại khách sạn và hủy khôi phục tồn phòng. |
| AI sau restore | BTIM và hai artifact đã kiểm tra, đánh dấu ngoài phạm vi, citation RAG, conversation memory và Agent/quote chạy với fixture. Thử nghiệm không gọi dịch vụ gửi email, OTP, push, thanh toán hay LLM trả phí. |
| Migration/catalog | A và B đạt ở layout đã ghi. Layout cross-schema tái hiện lỗi và rollback. Kiểm tra TLS đã thử cả chứng thư tin cậy và chứng thư bị từ chối. |
| Kiểm tra công cụ bàn giao | Audit từ chối URL có tham số đổi host, snapshot nguồn xác nhận transaction read-only. Restore lại archive tổng hợp với script cuối thành công. Chạy restore lần hai vào cùng schema bị từ chối vì đích đã có bảng và lịch sử vẫn đủ 90 bản ghi. |

## 7. File bàn giao và điều kiện trước cutover

- Báo cáo này, [hướng dẫn Supabase](SUPABASE_MIGRATION_GUIDE.md) và [runbook backup/rollback](DATABASE_BACKUP_ROLLBACK.md).
- [Audit read-only](../../scripts/database/audit.cjs) đếm dòng, kiểm tra catalog và so sánh fingerprint. [Archive và restore cô lập](../../scripts/database/local-archive.cjs) bảo vệ backup trên Windows và chỉ cho phép restore vào database rehearsal trên container có nhãn DEPLOY.02.2.
- Các file migration, checksum gốc, `.env`, artifact AI nguồn và mã DEPLOY.02.1 giữ nguyên. Không có thao tác Render, Supabase, SePay, Git push hoặc merge.

### Checklist nghiệm thu

- [x] Audit database nguồn chỉ đọc. Ghi số dòng từng bảng và đối chiếu cả 90 migration áp dụng.
- [x] Backup mã hóa ngoài repository, xác minh toàn vẹn và restore transaction vào PostgreSQL cô lập.
- [x] Rehearsal migration clean và restore, đối chiếu mọi bảng cùng schema và history.
- [x] Kiểm thử hồi quy nghiệp vụ, quyền ứng dụng, health, PostGIS và pgvector trên fixture.
- [x] Kiểm tra BTIM, knowledge seed và conversation memory. Ghi nhận embedding nguồn bằng 0.
- [x] Diễn tập TLS IPv4, runtime/migration roles và kiểm tra quyền SQL của Data API mô phỏng.
- [ ] Xác minh PostgreSQL major, extension layout, quyền, SSL và pool trên Supabase Free sau phê duyệt.
- [ ] Chứng minh restore tương thích trên layout được cấp. Kiểm tra Data API, giới hạn, media, health và rollback trước cutover.
- [ ] Chờ duyệt trước DEPLOY.02.3.

## Phụ lục — Số dòng theo bảng

Snapshot chỉ đọc từ `public`. Tổng **48.121** dòng trên **96** bảng.

| Table (public) | Rows | Table (public) | Rows |
| --- | ---: | --- | ---: |
| `AIReviewSummary` | 1 | `Message` | 20 |
| `AdminAuditEvent` | 0 | `NearbyPlaceCache` | 31 |
| `AdminProfile` | 2 | `NotificationPreference` | 0 |
| `AdminUserAudit` | 0 | `OwnerApplicationAudit` | 5 |
| `AdministrativeTransition` | 10629 | `OwnerApplicationNotification` | 5 |
| `AdministrativeUnit` | 14149 | `OwnerForecastResult` | 4 |
| `AdministrativeUnitAlias` | 14145 | `OwnerPromotion` | 1 |
| `AiConversation` | 28 | `OwnerPromotionAudit` | 2 |
| `AiMessage` | 22 | `OwnerPromotionUsage` | 0 |
| `AmenityCatalog` | 9 | `Payment` | 20 |
| `AuthSession` | 134 | `PaymentOutboxEvent` | 0 |
| `Booking` | 26 | `PaymentReconciliationCase` | 0 |
| `BookingStayTransition` | 10 | `PaymentWebhookReceipt` | 0 |
| `ChatAttachment` | 2 | `PlatformVoucher` | 1 |
| `Conversation` | 5 | `PlatformVoucherAudit` | 3 |
| `DataSource` | 3 | `PricingSuggestion` | 0 |
| `Favorite` | 1 | `PrivateMediaObject` | 0 |
| `FraudDetectorConfig` | 0 | `PushDeviceToken` | 0 |
| `FraudDetectorConfigEvent` | 0 | `RefundEvent` | 0 |
| `FraudEvidence` | 0 | `RefundRequest` | 0 |
| `FraudFlag` | 0 | `RefundWebhookReceipt` | 0 |
| `FraudFlagEvent` | 0 | `ReportModerationAction` | 1 |
| `FraudFlagView` | 0 | `Review` | 4 |
| `FraudNotice` | 0 | `ReviewActionAudit` | 2 |
| `FraudScanRun` | 56 | `ReviewHelpful` | 0 |
| `Hotel` | 9 | `ReviewReply` | 2 |
| `HotelAiSupportAudit` | 0 | `ReviewReplyReport` | 0 |
| `HotelAiSupportConfig` | 0 | `ReviewReport` | 1 |
| `HotelAiSupportDraft` | 0 | `Room` | 10 |
| `HotelAmenity` | 29 | `RoomInventoryAudit` | 0 |
| `HotelBookingOperationalTask` | 0 | `RoomInventoryBlock` | 2 |
| `HotelEmbeddingChunk` | 0 | `RoomInventoryOverride` | 1 |
| `HotelEmbeddingState` | 0 | `RoomPricingAudit` | 1 |
| `HotelMedia` | 33 | `RoomPricingRule` | 0 |
| `HotelOwnerApplication` | 7 | `RoomWatch` | 0 |
| `HotelOwnerProfile` | 7 | `SavedAddress` | 0 |
| `HotelPolicy` | 6 | `StayHandoverAlert` | 1 |
| `HotelReport` | 0 | `StayReminder` | 6 |
| `HotelRestrictionAudit` | 2 | `Street` | 0 |
| `HotelRestrictionNotification` | 2 | `StreetAdministrativeUnit` | 0 |
| `HotelSearchHistory` | 0 | `User` | 18 |
| `HotelSubmission` | 5 | `UserNotification` | 13 |
| `HotelSubmissionAudit` | 10 | `UserPreference` | 1 |
| `HotelSubmissionNotification` | 10 | `VerificationCode` | 14 |
| `HotelViewHistory` | 2 | `VoucherRedemption` | 1 |
| `ImportRun` | 2 | `Wishlist` | 6 |
| `Invoice` | 5 | `_prisma_migrations` | 91 |
| `Landmark` | 3 | `spatial_ref_sys` | 8500 |
