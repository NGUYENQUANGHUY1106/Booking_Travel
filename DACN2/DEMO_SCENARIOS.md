# Demo ba nhân vật liên kết

Seed version `2`, namespace `demo-personas-v1`, múi giờ nghiệp vụ `Asia/Ho_Chi_Minh`. Chỉ chạy trên PostgreSQL **local** với database chính xác `booking_travel_demo_personas`. Script từ chối các host/database khác. Database `booking_travel` hiện có không bị sửa.

## Thiết lập và chạy lại

1. Dùng pgAdmin tạo database trống tên `booking_travel_demo_personas` trên cùng local PostgreSQL đã khai báo trong `DACN2/.env`. Không chạy `db:setup` trong database này vì đó là seed cũ khác bộ demo.
2. Từ `DACN2` chạy lần lượt:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action migrate
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action dry-run
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action seed
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action verify
```

3. Ở terminal riêng chạy API demo, sau đó chạy smoke test:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action api
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas-smoke.ps1
```

4. Terminal khác chạy Expo web demo:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action web
```

Để đăng nhập bộ tài khoản demo trên điện thoại, giữ API demo ở bước 3 đang chạy và dùng terminal khác chạy Expo với IPv4 LAN hiện tại của máy tính:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action mobile -LanIp 192.168.1.145
```

Thay `192.168.1.145` bằng IP máy tính nếu mạng đã đổi; điện thoại phải truy cập được cổng `3012`. Ứng dụng mở trên cổng Expo báo trong terminal (thường `http://localhost:8081`). API demo chạy cổng `3012`. Lệnh thường `npm.cmd run dev:mobile` đọc `DACN2/.env` và hiện trỏ đến API cổng `3000`/database chính, nên không dùng để đăng nhập các tài khoản demo. Script `web` chỉ cấu hình cho trình duyệt trên máy local. Dừng Expo cũ trước khi quét QR mới để tránh mở nhầm bản đang chạy.

Password ba nhân vật đã thống nhất được lưu tại `DACN2/.env.demo.personas` (Git ignore); password Admin hỗ trợ được tạo ngẫu nhiên. Tất cả được hash bằng `bcryptjs` 12 rounds. **Không commit/chụp ảnh/đưa file này lên PR.** Trên máy tạo demo, file được cấp quyền đọc cho tài khoản Windows `NITRO 5`. Người cần xem dùng `Get-Content .env.demo.personas` ở máy local. Trên máy khác, tạo file này với đủ bốn biến password trước khi chạy seed để dùng cùng mật khẩu demo; nếu không có file, seed sẽ sinh mật khẩu ngẫu nhiên. Seed lần sau dùng lại các password trong file đó; nếu làm mất file thì phải cấp/reset password lại trong database demo. Chỉ dùng trong môi trường local này; xóa database demo và file secret sau buổi trình bày.

Để kiểm thử ngày cố định, truyền `-AsOfDate 2026-12-16` cho `seed`/`verify`. Không truyền thì script dùng ngày hiện tại tại Việt Nam. Khi nâng cấp từ seed version 1, script đổi ba User ID cũ sang ID theo tên và cập nhật các liên kết; các lần chạy tiếp theo không nhân đôi bản ghi. Manifest thực tế (không có secret) nằm ở `.local-media/demo-personas-manifest.json`.

## Tài khoản

| Nhân vật | Role | Đăng nhập | Biến password trong file secret | User ID | Trạng thái |
|---|---|---|---|---|---|
| Mai Chí Phước (USER A) | USER | `mai.chi.phuoc.demo@example.com` | `DEMO_USER_A_PASSWORD` | `demo-personas-v1-user-mai-chi-phuoc` | ACTIVE, email verified |
| Nguyễn Quang Huy (USER B) | USER | `nguyen.quang.huy.demo@example.com` | `DEMO_USER_B_PASSWORD` | `demo-personas-v1-user-nguyen-quang-huy` | ACTIVE, email verified |
| Trần Minh Quân (Owner A) | HOTEL_OWNER | `tran.minh.quan.demo@example.com` | `DEMO_OWNER_PASSWORD` | `demo-personas-v1-user-tran-minh-quan` | ACTIVE, Owner VERIFIED |
| Admin hỗ trợ | ADMIN | `demo.admin@example.com` | `DEMO_ADMIN_PASSWORD` | `demo-personas-v1-user-admin` | ACTIVE, chỉ trong DB demo |

Các thông tin trên đã được kiểm tra qua `POST /api/auth/login` với password thực trong file local. Admin là actor hỗ trợ, không tính là nhân vật chính.

## Hành trình dữ liệu

| Bước | Account | Entity liên kết | Màn/API | Điều kiện |
|---|---|---|---|---|
| Khám phá 3 hotel đã duyệt | USER A/B | `demo-personas-v1-hotel-danang`, `-hoian`, `-hue` | `/user/search`, `GET /api/hotels` | Hotel APPROVED + visible, mỗi hotel 2 loại phòng, ảnh local signed URL. Ảnh loại phòng dùng lại asset demo của hotel làm placeholder, không phải ảnh cơ sở thật. |
| Hotel chờ duyệt | Owner/Admin | `demo-personas-v1-hotel-pending` | `/hotel-owner/hotels`, `/admin/hotels` | PENDING + hidden; User mở trực tiếp nhận 403. |
| Chuyến đi đã xong | USER A | `DEMO-A-COMPLETED`, `DEMO-PAY-A-COMPLETED` | `/user/bookings`, `/hotel-owner/bookings` | 2 đêm quá khứ, pay-at-hotel đã thu trong ledger fixture, lịch sử CHECK_IN/CHECK_OUT. |
| Review và phản hồi | USER A/Owner | `demo-personas-v1-review-a-completed`, `demo-personas-v1-reply-a-completed` | Booking detail, reviews | Review chỉ gắn booking COMPLETED; Hotel rating aggregate 5/1. |
| Booking tương lai + QR | USER A | `DEMO-A-FUTURE` | Booking detail / confirmation | CONFIRMED, QR được API phát động; không lưu QR cũ cố định. |
| Booking đang diễn ra | USER B | `DEMO-B-FUTURE` | Booking detail / Owner bookings | CONFIRMED, PAY_AT_HOTEL payment PENDING là trạng thái bình thường. |
| Hủy chưa thu tiền | USER B | `DEMO-B-CANCELLED` | Booking detail | CANCELLED, payment CANCELLED, không sinh refund giả. |
| Hủy đã hoàn tiền | USER B/Admin | `DEMO-B-REFUNDED`, refund `demo-personas-v1-refund-b-refunded` | `GET /api/admin/refunds`, booking detail | SIMULATOR ledger fixture, thu 1.800.000đ/hoàn 1.800.000đ, trước check-in hơn 48h. Không tạo webhook giả. |
| Chat và thông báo | USER A/B/Owner | `demo-personas-v1-conversation-a/b` | `/user/messages`, `/hotel-owner/messages` | User/Owner đúng quan hệ, 2 tin nhắn mỗi hội thoại. |

`DEMO_B_REFUNDED` và các trạng thái lịch sử là **fixture database cô lập**, không chứng minh callback thanh toán thực đã chạy. Quote được API tạo theo thời điểm yêu cầu, không có bảng quote lưu bền trong schema hiện tại; seed không giả một quote đã hết hạn. AI, thời tiết, Google OAuth, push thật, gateway thật cần provider riêng; ma trận chi tiết ở [DEMO_COVERAGE.md](DEMO_COVERAGE.md).

## Kết quả local đã kiểm tra (2026-12-16)

- Migration: 91 migration áp dụng trên database demo trống.
- Seed chạy 2 lần, verify cùng số lượng: 4 user, 4 hotel, 8 room, 12 ảnh hotel/phòng, 5 booking, 5 payment, 1 refund, 1 review, 4 message, 3 notification.
- Đăng nhập: 4/4 thành công. API: Hotel đã duyệt 200, hotel chờ duyệt 403; booking USER A 200 và USER B mở booking A 403; Owner bookings 200, Admin bookings/refunds/dashboard 200; QR booking tương lai 200, invoice booking hoàn thành 200, review 200, conversations 200.
- Ảnh bìa hotel public: signed local URL trả `image/png` HTTP 200.
- Chưa kiểm thử thủ công trên Expo iPhone/Android; không đánh dấu UI/AI/provider hay 90 Story là đã PASS. Ma trận chỉ ghi PASS cho endpoint đã đo.

Không có cleanup tự động vì xóa cả database là hành động phá hủy. Sau demo, xác nhận đúng tên DB `booking_travel_demo_personas`, rồi xóa bằng pgAdmin; xóa file secret riêng sau khi không cần login nữa. **Không xóa database `booking_travel`.**
