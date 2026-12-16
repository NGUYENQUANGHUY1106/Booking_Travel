# Bộ dữ liệu trình bày ba vai trò

Seed version `3`, namespace nội bộ `demo-personas-v1`, ngày nghiệp vụ theo `Asia/Ho_Chi_Minh`. Script chỉ chấp nhận PostgreSQL local và database tên chính xác `booking_travel_demo_personas`; không dùng `db:setup` cho database này. Ảnh, giao dịch, review và tên cơ sở đều là dữ liệu tổng hợp. Khoản thanh toán tại chỗ và hoàn qua SIMULATOR chỉ là ledger local, không chứng minh ngân hàng hoặc webhook đã chạy.

## Chạy trên máy local

Tạo database trống `booking_travel_demo_personas` bằng pgAdmin; giữ `DACN2/.env` trỏ đến PostgreSQL local. Từ `DACN2`:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action migrate
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action dry-run
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action seed
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action verify
```

Trong các terminal khác, chạy API, smoke và Expo web:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action api
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas-smoke.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action web
```

Expo mobile dùng `-Action mobile -LanIp <IPv4-LAN>` khi điện thoại truy cập được API cổng 3012. Dừng Expo cũ trước khi quét QR. Có thể cố định ngày bằng `-AsOfDate 2026-12-16` cho seed và verify. Manifest ở `.local-media/demo-personas-manifest.json` (Git ignore).

## Bàn giao sau khi PR #107 và #108 được merge

PR #107 bổ sung điều hướng web, bước ảnh phòng và `knowledge-seed.json` được backend đọc từ mã nguồn; không có bước import knowledge vào PostgreSQL riêng. PR #108 bổ sung seed demo và ảnh tổng hợp. Hai PR không sửa trùng file tại thời điểm bàn giao, nhưng người merge cần kiểm tra lại CI của `develop` sau từng lần merge.

Git chỉ chuyển mã nguồn và 36 ảnh trong PR #108. Database PostgreSQL, file `.env`, `.env.demo.personas` và thư mục `.local-media` trên máy này bị Git ignore. Vì vậy, `git pull` và `npm.cmd run db:setup` trên máy khác **không** tạo bộ dữ liệu này. Có hai cách bàn giao:

1. **Tái tạo từ seed (khuyến nghị):** sau khi cả hai PR đã được merge vào `develop`, chạy `git switch develop`, `git pull --ff-only origin develop`, rồi vào `DACN2` chạy `npm.cmd install`. Cấu hình `.env` cho PostgreSQL local và tạo database trống tên chính xác `booking_travel_demo_personas` bằng pgAdmin. Chuyển riêng file `.env.demo.personas` qua kênh kín nếu cần giữ nguyên bốn mật khẩu; không đưa file đó vào Git, PR hoặc ảnh chụp. Chạy các lệnh sau từ `DACN2`:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action migrate
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action dry-run -AsOfDate 2026-12-16
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action seed -AsOfDate 2026-12-16
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/demo-personas.ps1 -Action verify -AsOfDate 2026-12-16
   ```

   Cùng ngày `AsOfDate` giữ các ngày booking và ID ổn định. Nếu không chuyển secret file, script tạo mật khẩu ngẫu nhiên mới cho người nhận; không thể dùng mật khẩu trên máy này. Seed chỉ nhận database demo local, không chạy vào `booking_travel` thông thường. Sau seed, mở API bằng `-Action api` và chạy `scripts/demo-personas-smoke.ps1` để đối chiếu quyền, ảnh và số liệu.

2. **Chuyển đúng snapshot local, gồm cả thay đổi thủ công:** chuyển riêng file nén `.local-media/demo-personas-rich-2026-12-16-private.zip` trên máy nguồn qua kênh kín; file này bị Git ignore, không nằm trong PR. Giải nén, dùng pgAdmin Restore để khôi phục `.pgdump` vào **database trống** `booking_travel_demo_personas`, rồi chép thư mục `demo-personas` vào `DACN2/.local-media/demo-personas` trên máy nhận. Chuyển `.env.demo.personas` riêng nếu sau này sẽ chạy seed lại với cùng mật khẩu. Không restore lên database `booking_travel` đang dùng và không dùng tùy chọn xóa schema của database khác. Snapshot là bản chụp tại 2026-12-16; các thao tác phát sinh sau thời điểm đó sẽ không có trong file.

Ở cả hai cách, chạy app ở chế độ API với cùng DB demo; tài khoản Admin mock `admin@bookingtravel.vn` không truy cập dữ liệu này. Không đưa dump hoặc secret vào commit: dump chứa toàn bộ nội dung và hash mật khẩu của DB demo. Các ảnh trong PR #108 sẽ được seed tự chép vào thư mục local; cách restore snapshot cần chép thư mục media như trên.

Password được giữ trong `.env.demo.personas` (Git ignore), không in vào log hoặc PR. Trên máy đã seed, đọc file này trực tiếp khi cần đăng nhập. Trên máy khác, chuẩn bị bốn biến password trong file đó trước khi seed; nếu không có file, script tạo secret ngẫu nhiên. Ba tài khoản chính giữ nguyên ID và mật khẩu của seed v2. Email cũ không còn đăng nhập được sau khi cập nhật. Khi không cần trình bày nữa, xóa database và file secret riêng bằng thao tác có kiểm tra tên; **không xóa database `booking_travel`**.

| Vai trò | Tên | Email mới | Email v2 | ID không đổi | Password |
|---|---|---|---|---|---|
| User A | Mai Chí Phước | `mai.chi.phuoc.booking@example.com` | `mai.chi.phuoc.demo@example.com` | `demo-personas-v1-user-mai-chi-phuoc` | `DEMO_USER_A_PASSWORD` trong file local |
| User B | Nguyễn Quang Huy | `nguyen.quang.huy.booking@example.com` | `nguyen.quang.huy.demo@example.com` | `demo-personas-v1-user-nguyen-quang-huy` | `DEMO_USER_B_PASSWORD` trong file local |
| Owner | Trần Minh Quân | `tran.minh.quan.booking@example.com` | `tran.minh.quan.demo@example.com` | `demo-personas-v1-user-tran-minh-quan` | `DEMO_OWNER_PASSWORD` trong file local |
| Admin hỗ trợ | Ngọc Anh Quản trị | `quantri.booking@example.com` | `demo.admin@example.com` | `demo-personas-v1-user-admin` | `DEMO_ADMIN_PASSWORD` trong file local |

Các email thuộc miền hư cấu `example.com`; không gửi thư thật. 12 khách phụ và hai Owner phụ có password ngẫu nhiên không được phân phát; chỉ phục vụ lịch sử và phân quyền.

## Phân bố dữ liệu

| Khu vực | Địa phương | Hotel public | Phòng |
|---|---|---:|---:|
| Bắc | Hà Nội, Hạ Long, Ninh Bình, Sa Pa | 4 | 8 |
| Trung | Đà Nẵng, Hội An, Huế, Quy Nhơn | 4 | 8 |
| Nam | Nha Trang, Đà Lạt, TP. Hồ Chí Minh, Cần Thơ | 4 | 8 |

Ngoài ra có một hồ sơ chờ duyệt tại Đà Nẵng với hai phòng, không hiện trong tìm kiếm công khai. 60 booking khách phụ rolling qua khoảng năm tháng, mỗi khách sạn có mô tả/tiện nghi/giá và ba ảnh riêng. 36 JPEG được tạo tổng hợp; nguồn và cách dùng ở `apps/booking-travel-be/prisma/demo-personas-media/README.md`. Hotel pending dùng lại bộ ảnh Đà Nẵng và bị ẩn khỏi public.

Đối chiếu trực tiếp từ database demo sau seed v3 (`Hotel` cùng số `Room`, `Booking`, `Review` liên kết):

| Địa phương | Hotel public | Hotel chờ duyệt | Phòng | Booking | Review |
|---|---:|---:|---:|---:|---:|
| Hà Nội | 1 | 0 | 2 | 5 | 3 |
| Hạ Long | 1 | 0 | 2 | 5 | 2 |
| Ninh Bình | 1 | 0 | 2 | 5 | 3 |
| Sa Pa | 1 | 0 | 2 | 5 | 2 |
| Đà Nẵng | 1 | 1 | 4 | 8 | 4 |
| Hội An | 1 | 0 | 2 | 7 | 3 |
| Huế | 1 | 0 | 2 | 7 | 4 |
| Quy Nhơn | 1 | 0 | 2 | 5 | 2 |
| Nha Trang | 1 | 0 | 2 | 5 | 3 |
| Đà Lạt | 1 | 0 | 2 | 5 | 2 |
| TP. Hồ Chí Minh | 1 | 0 | 2 | 5 | 3 |
| Cần Thơ | 1 | 0 | 2 | 5 | 2 |
| **Tổng** | **12** | **1** | **26** | **67** | **33** |

| Entity | Seed v2 | Seed v3 |
|---|---:|---:|
| Account | 4 | 18 (3 chính, 1 Admin, 14 phụ) |
| Hotel | 4 | 13 (12 public, 1 pending) |
| Room | 8 | 26 |
| Hotel/room media | 12 | 39 |
| Booking/payment | 5/5 | 67/67 |
| Refund | 1 | 1 |
| Review/reply | 1/1 | 33/12 |
| Conversation/message | 2/4 | 14/28 |
| Notification | 3 | 15 |
| Hotel/review report | 0/0 | 1/1 |

## Hành trình liên kết

1. User A mở **Mây Gió Mỹ An** (`demo-personas-v1-hotel-danang`). Booking lịch sử `BT-000001` (`demo-personas-v1-booking-a-completed`) có payment `PAY-BT-000001`, đã thu tại khách sạn, check-in/out và review 5 sao. Booking `BT-000002` ở Hội An đã hoàn tất và có review. Booking tương lai `BT-000004` ở Huế có confirmation/QR; chat với Owner của hotel Đà Nẵng. Search history còn Hội An, Huế, Nha Trang.
2. Owner Trần Minh Quân thấy các hotel Trung Bộ thuộc mình, booking `BT-000001` và `BT-000004`, lịch giá, khóa phòng, khuyến mãi `MAYGIO10`, phản hồi review, chat; hồ sơ **Hiên Mộc Mỹ Khê** đang chờ Admin. Hai Owner phụ sở hữu các hotel Bắc và Nam; Owner chính không được xem/sửa tài nguyên của họ.
3. Admin Ngọc Anh xem cùng booking `BT-000001`, payment `PAY-BT-000001`, review và hotel pending; màn hoàn tiền có booking `BT-000067` của User B với ledger SIMULATOR 1.800.000đ đã hoàn đúng bằng số thu. Có một hotel report và một review report đang chờ xử lý. Không có fraud flag bịa: fixture này không tạo tín hiệu gian lận xác thực theo detector hiện hành.

User B có booking Huế hoàn tất `BT-000003`, Hội An tương lai `BT-000005`, một booking hủy trước khi thu `BT-000006`, một booking đã hoàn `BT-000067`, review/chat/thông báo. Review chỉ gắn booking `COMPLETED`. Booking và các tài nguyên liên quan giữ ID kỹ thuật namespace để seed lặp an toàn; màn trình bày dùng mã booking `BT-xxxxxx` và tên tự nhiên.

## Kết quả và giới hạn kiểm chứng

- Local 2026-12-16: seed v3 chạy lặp và đổi `-AsOfDate` sang ngày kế rồi quay lại, verify cùng số lượng và không overbook 185 ngày quá khứ đến 45 ngày tương lai. Smoke API xác nhận 4 login mới, ba email cũ 401, 12 hotel public/12 thành phố, tìm kiếm có ngày ở Hà Nội/Cần Thơ, quote tương lai 200, pending 403, USER B không đọc booking A, Owner không đọc hotel Owner khác, Admin bookings/refunds/dashboard/analytics/reports trả 200. Ảnh bìa qua media endpoint trả JPEG 200.
- `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build` đều PASS; Jest: 101 suite và 517 test PASS (5 suite/11 test skip sẵn có). `npm.cmd run build:web` PASS với `EXPO_PUBLIC_API_BASE_URL=https://api.example.com/api` và `EXPO_PUBLIC_SOCKET_URL=https://api.example.com` dùng làm placeholder chỉ để kiểm tra export. Chạy không có hai URL public HTTPS thì script từ chối đúng cấu hình. Hai lần smoke chạy sát nhau có HTTP 429 ở login theo giới hạn 10 lần/phút; chạy lại sau khi hết cửa sổ giới hạn thì PASS.
- UI Expo iOS/Android, AI/LLM, weather, OAuth, push, cổng thanh toán thực, fraud scan và toàn bộ AC của 90 Story chưa được xác nhận chỉ từ seed. Ma trận [DEMO_COVERAGE.md](DEMO_COVERAGE.md) phân biệt endpoint đã đo với fixture chưa qua UI. Không dùng số liệu này để khẳng định giao dịch hoặc review là thật.
- Ảnh/nội dung API public không dùng chữ “demo”; tên script, namespace, biến secret, database và ID kỹ thuật vẫn giữ dấu nhận diện. Các màn mock riêng của app vẫn ghi rõ mô phỏng để không đánh lừa người dùng; luồng API demo sử dụng dữ liệu seed.
