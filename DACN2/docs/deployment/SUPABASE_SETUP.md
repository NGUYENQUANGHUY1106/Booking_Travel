# Thiết lập Supabase Free cho pilot

## Database và quyền

1. Tạo project Free sau khi được giao quyền, chọn region gần Render. Lưu mật khẩu và CA ở kho secret. Giữ direct endpoint hoặc dùng **Session Pooler cổng 5432** nếu cần IPv4. Kiểm tra server major, extension versions và khả năng cài dưới quyền project admin. Tách role migration và runtime, bật TLS xác minh CA/hostname. [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres), [SSL enforcement](https://supabase.com/docs/guides/platform/ssl-enforcement).
2. Cài PostGIS, vector và pg_trgm. Kiểm tra Prisma `SHOW search_path` và query tên `geography`, `vector`, `similarity`. Khi extension ngoài `public`, bỏ `schema=public` và điều chỉnh search path đã diễn tập. Khóa Data API trước khi nạp dữ liệu, thu hồi grants hiện tại và mặc định của các role truy cập API, tách schema exposed và xác minh RLS nếu cần expose. Thử PostgREST bằng quyền anon và authenticated ở đích. [Hướng dẫn đã diễn tập local](SUPABASE_MIGRATION_GUIDE.md), [Supabase Data API security](https://supabase.com/docs/guides/api/securing-your-api).
3. **Phương án A.** Giữ đích trống các object nghiệp vụ. Dùng [pilot migration runner](../../scripts/deployment/migrate-pilot.cjs) với credential phát hành riêng. Chạy `node scripts/deployment/migrate-pilot.cjs check`, ghi nhận target và 90 migration pending. Sau phê duyệt ghi cloud, chạy `node scripts/deployment/migrate-pilot.cjs apply <project-ref>` từ commit đã chốt. Script kiểm tra DSN, major, TLS, extension path, schema và history. Apply giới hạn ở schema trống, hậu kiểm đủ lịch sử và bảng Booking. Nếu lỗi một phần, dừng, kiểm chứng target và mở review. Không seed bộ demo. Tạo User/Owner/Admin pilot riêng, nhập chỉ khách sạn/phòng/giá/tiện nghi/ảnh đã duyệt bằng luồng owner đăng hồ sơ và admin duyệt của ứng dụng. Xác minh lại địa chỉ, trạng thái bán và số phòng. Cần quyền quản trị ban đầu được cấp qua quy trình có kiểm soát ở đích, không cấp tài khoản seed mặc định.
4. **Phương án B.** Ưu tiên giữ layout nguồn và major tương thích. Nguồn PostgreSQL 18.7 có archive tham chiếu `public.geography`. Nếu target đặt PostGIS ngoài `public` và archive không restore được, dừng tại đây. Lập và nghiệm thu chuyển đổi riêng trước khi nạp. Giữ 91 hàng lịch sử và ba checksum legacy theo báo cáo. Pilot runner từ chối lịch sử legacy theo thiết kế. Dùng phương án xác minh/cutover trong [hướng dẫn migration](SUPABASE_MIGRATION_GUIDE.md) và [runbook rollback](DATABASE_BACKUP_ROLLBACK.md). Chủ dự án phê duyệt phạm vi B và cửa sổ khóa ghi.

## Storage

Bật S3 protocol, lấy endpoint, region và access key S3 cho backend. Tạo ba bucket khác tên. `R2_PUBLIC_BUCKET` public chỉ chứa ảnh đã được phép public như ảnh bìa, avatar và review. `R2_BUCKET` private chứa ảnh khách sạn/phòng đi qua scope owner/admin/public của NestJS và tài liệu xác minh. `R2_CHAT_BUCKET` private chỉ chứa attachment chat. Đặt `R2_PUBLIC_BASE_URL` tới endpoint public của đúng bucket, không dùng URL S3 cho ảnh public. Chọn bucket allowed MIME và size theo luồng app, tối đa 10 MiB cho các nhóm pilot đã kiểm kê. Giới hạn bộ nhớ ảnh/chat hiện có của API tiếp tục áp dụng. Credentials S3 máy chủ dùng TLS và SigV4. [S3 authentication](https://supabase.com/docs/guides/storage/s3/authentication), [S3 compatibility](https://supabase.com/docs/guides/storage/s3/compatibility), [Bucket access models](https://supabase.com/docs/guides/storage/buckets/fundamentals).

Trên trình duyệt thật, thử PUT ký trước và đúng Content-Type, public GET, ảnh private qua NestJS, chat attachment, request khác owner và URL hết hạn. Tài liệu riêng đi qua quyền signed URL, cấm đọc bucket từ frontend trực tiếp không có xác thực. Nếu preflight browser không đạt, dừng bật luồng upload và xử lý hợp đồng CORS với target trước khi đưa pilot cho khách.

## Chuyển media đã duyệt

`node --env-file=.env scripts/deployment/media-inventory.cjs` đếm file và đối chiếu DB cục bộ chỉ đọc, không in URI hay object key. Lập manifest ngoài Git bằng nguồn đã chọn, mỗi dòng cần `file` tương đối trong thư mục nguồn, `group` (`public`, `private`, `chat`), `key`, `mime`, `sha256`, `approved`. Cấp quyền upload theo từng nhóm. Ví dụ manifest chỉ minh họa hình thức, SHA lấy từ file được duyệt.

```json
{
  "version": 1,
  "projectRef": "<project-ref>",
  "entries": [
    {
      "file": "catalog/pilot-cover.webp",
      "group": "public",
      "key": "pilot-catalog/pilot-cover.webp",
      "mime": "image/webp",
      "sha256": "<sha256-lowercase>",
      "approved": true
    }
  ]
}
```

```sh
node scripts/deployment/transfer-media.cjs <source-dir> <manifest.json>
node scripts/deployment/transfer-media.cjs <source-dir> <manifest.json> --apply <project-ref>
```

Lệnh đầu chỉ đọc file local và kiểm toàn bộ manifest. Lệnh hai cần project ref khớp env và manifest, REST credential tạm chỉ chạy trên máy release, và bật phê duyệt riêng nếu có private/chat. Dùng đường REST chuẩn Supabase với `x-upsert: false` song song với app S3. So SHA-256 tệp đích trước khi bỏ qua và sau upload, retry có giới hạn, dừng khi đích khác checksum. Import media từng batch nhỏ. Tại B, giữ key của các hàng dùng S3, lập mapping được duyệt cho URL local trong Hotel, Review, User và hồ sơ Owner. Áp dụng mapping dữ liệu trong luồng migration B đã review, kiểm media thật trước đổi traffic. Script transfer chỉ chuyển object. [Standard uploads](https://supabase.com/docs/guides/storage/uploads/standard-uploads).
