# Sao lưu, phục hồi và rollback PostgreSQL

Runbook này đi kèm [báo cáo DEPLOY.02.2](DEPLOY_02_02_DATABASE_REPORT.md) và [hướng dẫn Supabase](SUPABASE_MIGRATION_GUIDE.md). Mọi thao tác ghi cloud, cutover và đồng bộ ngược đều cần phê duyệt riêng.

## Sao lưu và restore đã diễn tập trên Windows

1. Xác nhận máy nguồn, schema, PostgreSQL major, extension, phiên bản `pg_dump`, dung lượng và bản build sẽ phát hành. Ghi mốc thời gian, trạng thái kết nối và một inventory trước sao lưu. Chạy từ `DACN2`, với workspace nguyên bản chỉ ở chế độ đọc.

   ```powershell
   node --env-file=.env scripts/database/audit.cjs --fingerprints
   ```

2. Tạo thư mục riêng ngoài repository, ví dụ dưới `D:\BookingTravel-DatabaseBackups`. Hạn chế ACL cho tài khoản vận hành và `SYSTEM`. Hai archive DEPLOY.02.2 ở `D:\BookingTravel-DatabaseBackups\dacn-deploy0202-596e7cb6`. Lệnh Windows dưới đây đọc DSN loopback từ `DATABASE_AUDIT_URL` hoặc `DATABASE_URL` và xác nhận cổng khớp container được nêu. `pg_dump` chạy với `default_transaction_read_only=on`. Dữ liệu thô đi qua bộ nhớ rồi được mã hóa DPAPI `CurrentUser`, với giới hạn bộ đệm 128 MiB mỗi subprocess. Dùng luồng mã hóa streaming đã được phê duyệt nếu vượt giới hạn. [Script archive](../../scripts/database/local-archive.cjs), [PostgreSQL pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html).

   ```powershell
   node --env-file=.env scripts/database/local-archive.cjs backup <source-container> '<absolute-path>.pgdump.dpapi'
   ```

3. Archive chỉ gồm schema ứng dụng `public` và dữ liệu của nó, gồm `_prisma_migrations`. `--no-owner`, `--no-privileges`, `--no-tablespaces` tránh mang quyền, owner role và tablespace nguồn vào đích. Không dùng `pg_dumpall`; tạo role đích riêng. Xác minh SHA-256 của file mã hóa, giải mã dưới tài khoản đã tạo và đọc TOC bằng `pg_restore --list`. Backup DB giữ URI/object key trong bản ghi. Cần bản sao riêng và checksum cho object storage, ảnh local và tệp đính kèm theo quyền truy cập của từng bucket.

4. Dựng container PostgreSQL mới cổng loopback, label `booking.travel.deploy-phase=02.2`, tạo database tên `rehearsal_*`. Đích phải trống các đối tượng ứng dụng. Cài extension `postgis`, `vector`, `pg_trgm` đúng schema như nguồn cho restore. Clone chính đã cài thêm `fuzzystrmatch` để khớp extension trong `public`. Hai extension nguồn ở `tiger` và `topology` không được restore trong phạm vi `public`. Inject `REHEARSAL_TARGET_URL` riêng. Chỉ chọn DB test mới, không dùng lại DSN nguồn.

   ```powershell
   node scripts/database/local-archive.cjs restore <test-container> '<absolute-path>.pgdump.dpapi'
   ```

   Script kiểm tra SHA và TOC, bỏ đúng dòng `CREATE SCHEMA public` khỏi danh sách restore vì đích đã có `public`, rồi chạy `pg_restore --single-transaction --exit-on-error`. Archive gốc được giữ nguyên. Restore sai schema extension đã bị từ chối và rollback toàn transaction trong thử nghiệm; `_prisma_migrations` không xuất hiện ở đích thử hỏng. [PostgreSQL pg_restore](https://www.postgresql.org/docs/current/app-pgrestore.html).

5. Chạy inventory trên bản restore, đối chiếu per-table count và fingerprint, cột/type/default, FK, PK, unique, index, enum, sequence state và toàn bộ lịch sử. Kiểm tra hotel/review/report, AI context, số liệu booking/payment, URL media và quyền API. Trên bản sao có dữ liệu nhạy cảm chỉ dùng kiểm tra đọc và số liệu tổng hợp. Chạy kiểm thử có ghi trên bản restore fixture riêng.

DPAPI của bản bàn giao gắn với tài khoản Windows đã mã hóa. Sao lưu này đã kiểm chứng restore trên máy hiện tại. Để phục hồi trên máy khác, trước khi cutover cần export bản backup mới qua kênh mã hóa di động được phê duyệt, cất key ngoài archive và xác minh mở/restore từ máy dự phòng. Không đưa dump, file giải mã, log có secret hoặc snapshot có dữ liệu cá nhân lên Git, Docker image hay ticket.

## Kế hoạch cutover và rollback

| Mốc | Hành động |
| --- | --- |
| Trước cutover | Giữ source hoạt động. Kiểm tra bản dry run, hash, thời gian restore, extension, role runtime, các URL media và kế hoạch cutover. Chốt khoảng đóng ghi với chủ dự án. |
| Đồng bộ cuối | Dừng mutation, jobs, tác vụ owner và webhook nhận tiền nếu đã có trong đợt sau. Chờ giao dịch đang mở kết thúc. Chụp snapshot cuối, ghi mốc đồng bộ, backup dữ liệu và media. Restore vào đích trống đúng kế hoạch, đối chiếu trước mở ghi. Không dùng `--clean` để sửa đích đã có dữ liệu. |
| Sự cố trước khi có ghi ở đích | Giữ đích cô lập, trỏ dịch vụ về nguồn theo bản cấu hình trước cutover, kiểm tra health/readiness và smoke booking. Bật lại ghi ở một hướng duy nhất. Lưu log, snapshot và archive cho điều tra. |
| Sự cố sau khi có ghi ở đích | Đóng ghi cả hai đường. Xuất phần phát sinh kể từ mốc cutover. Đối soát ID và idempotency của booking/payment/refund, trạng thái phòng, phiên, review, chat và object mới. Chỉ đồng bộ ngược theo thiết kế đã được duyệt hoặc chọn sửa tiến để tránh mất/nhân đôi dữ liệu. Không tự kéo lại DSN nguồn rồi bỏ qua phần phát sinh. |
| Sau khi ổn định | Giữ nguồn và archive theo thời gian lưu đã duyệt. Duy trì backup logic định kỳ, kiểm tra ngẫu nhiên phục hồi sang DB mới và rà giới hạn storage/egress. Chỉ xóa snapshot theo chính sách và phê duyệt riêng. |

Supabase Free không có backup tự động như các gói trả phí. Xác minh chính sách hiện hành trên dự án đích và vẫn duy trì bản backup mã hóa ngoài nhà cung cấp. [Supabase Database Backups](https://supabase.com/docs/guides/platform/backups).
