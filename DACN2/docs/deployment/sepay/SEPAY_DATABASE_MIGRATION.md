# Migration thanh toán SePay

`20261214180000_sepay_payments` thêm `SEPAY` vào `BookingPaymentMethod` và ba cột nullable `receivedAmount`, `paymentCode`, `occurredAt` trên `PaymentWebhookReceipt`. Các bảng hiện có giữ quan hệ, `Decimal(14,2)` và khóa duy nhất. ID giao dịch được phân namespace `SEPAY_TEST` và `SEPAY`. Các biên nhận cũ hợp lệ với giá trị null.

Trước khi áp dụng lên Supabase, xác nhận đúng project, schema owner, phiên bản PostgreSQL, extension, lịch sử migration và kết quả backup. Dùng `migrate status`, sau đó `migrate deploy` với DSN đã được xác nhận. So khớp schema và kiểm tra role runtime sau khi chạy. Đọc [quy trình Supabase](../SUPABASE_MIGRATION_GUIDE.md) và [backup/rollback](../DATABASE_BACKUP_ROLLBACK.md).

Migration forward-only. Giữ enum và cột khi rollback ứng dụng. Sau khi có booking `SEPAY`, dùng bản backend hiểu enum mới để đọc dữ liệu.

## Tiền kiểm trên dự án Supabase đích

Dùng SQL Editor trên đúng project. Phiên dưới đây chỉ đọc catalog và lịch sử migration. Lưu các số đếm Booking, Payment, Invoice và RefundRequest trước và sau đợt phát hành để đối chiếu trong cùng phạm vi thời gian vận hành.

```sql
BEGIN READ ONLY;
SELECT current_database() AS database_name, current_setting('server_version') AS postgres_version;
SELECT extname, extnamespace::regnamespace AS extension_schema, extversion
FROM pg_extension WHERE extname IN ('postgis', 'vector', 'pg_trgm') ORDER BY extname;
SELECT count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) AS applied,
       count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL) AS unresolved,
       count(*) FILTER (WHERE migration_name = '20261214180000_sepay_payments'
                        AND finished_at IS NOT NULL AND rolled_back_at IS NULL) AS sepay_applied
FROM public._prisma_migrations;
SELECT count(*) AS sepay_receipt_columns FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'PaymentWebhookReceipt'
  AND column_name IN ('receivedAmount', 'paymentCode', 'occurredAt');
COMMIT;
```

Dùng lịch sử đầy đủ để so tên và checksum trước khi duyệt. Nếu thấy migration thất bại chưa xử lý, schema lệch hoặc migration pending ngoài danh sách đã review, dừng ở bước kiểm tra. Runner `migrate-pilot.cjs apply` chỉ dành cho schema pilot rỗng. Database Booking Travel đang phục vụ cần quy trình migration production đã duyệt và tài khoản sở hữu đối tượng cần sửa.

Backup lấy từ Supabase đang phục vụ, dùng `pg_dump` cùng major PostgreSQL khi có thể và giới hạn schema ứng dụng `public` với định dạng custom. Lưu bản mã hóa ngoài repository và xác minh restore trong môi trường cô lập trước khi dùng làm phương án dự phòng. Archive lấy trước lần nhập dữ liệu Supabase chỉ đại diện cho nguồn cũ. [Hướng dẫn backup/restore Supabase](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
