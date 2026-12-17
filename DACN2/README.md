# Booking Travel

[Mở hướng dẫn chạy và kiểm thử Booking Travel AI](docs/AI/HANDOFF.md) hoặc xem [báo cáo refactor hội thoại AI](docs/AI/BOOKING_TRAVEL_AI_REFACTOR_REPORT.md).

Monorepo gồm NestJS API, ứng dụng React Native/Expo và PostgreSQL. Dự án hiện có module địa chỉ Việt Nam hỗ trợ cả danh mục hành chính hiện hành hai cấp và danh mục lịch sử ba cấp.

## Thành phần chính

- `apps/booking-travel-be`: NestJS, Prisma, PostgreSQL, Swagger.
- `apps/booking-travel-app`: Expo SDK 58, Expo Router, TanStack Query.
- `apps/booking-travel-be/prisma`: schema và migration cơ sở dữ liệu.
- `apps/booking-travel-be/data/vietnam-address`: snapshot dữ liệu chính thức và bảng chuyển đổi cũ–mới.
- `apps/booking-travel-be/scripts`: tải, kiểm tra và import dữ liệu địa chỉ.
- `docs/VIETNAM_ADDRESS_DATA.md`: nguồn, phiên bản và giới hạn dữ liệu.
- `infra/postgres`: PostgreSQL 16 với PostGIS và pgvector.

## Chạy lần đầu

Yêu cầu Node.js 22+, npm 10+ và PostgreSQL 16. Nếu dùng Docker, cần mở Docker Desktop trước.

```powershell
Copy-Item .env.example .env
npm.cmd ci
npm.cmd run infra:up
npm.cmd run db:setup
npm.cmd run data:validate:vn
npm.cmd run data:import:vn
```

Nếu máy không có Docker, tạo trước database `booking_travel` trong pgAdmin 4, sau đó sửa `DATABASE_URL` trong `.env` theo tài khoản PostgreSQL của bạn. Lệnh `db:setup` sẽ tự tạo bảng và dữ liệu mẫu; bạn không cần tạo bảng thủ công.

Sau khi pull code có thay đổi Prisma, dừng terminal backend bằng `Ctrl+C` rồi chạy các lệnh sau từ thư mục `DACN2`. Trên Windows, backend đang chạy có thể khóa file Prisma khiến bước tạo client báo `EPERM`.

```powershell
npm.cmd run prisma:generate
npm.cmd run prisma:migrate
npm.cmd run dev:api
```

`prisma:migrate` áp dụng các migration còn thiếu và giữ dữ liệu hiện có. Chỉ chạy `npm.cmd run db:setup` khi cài lần đầu hoặc chủ động muốn chạy lại seed. Seed dùng `upsert` và có thể đặt lại thông tin các tài khoản mẫu. Chi tiết model và endpoint xem tại [`docs/CORE_BOOKING_API.md`](./docs/CORE_BOOKING_API.md).

Giám sát thanh toán, hoàn tiền và tra soát của Admin: [`docs/ST-ADM-07.md`](./docs/ST-ADM-07.md).

Hồ sơ kiểm thử ứng viên MVP đặt phòng, lệnh chạy lại và quyết định phát hành: [`docs/TK-08/README.md`](./docs/TK-08/README.md).

## Nạp dữ liệu mẫu để kiểm tra phân quyền

Sau khi pull nhánh có seed ST-AUTH-08, mỗi thành viên cấu hình `DATABASE_URL` trong `DACN2/.env` cho PostgreSQL trên máy mình, rồi chạy từ thư mục gốc của repository:

```powershell
cd DACN2
npm.cmd run db:setup
```

Lệnh này áp dụng migration và nạp 2 admin (một tài khoản bị giới hạn quyền), 2 chủ khách sạn (Owner B có thêm khách sạn/phòng nháp để kiểm tra quyền đọc), 2 khách du lịch (mỗi người có một booking). Seed dùng `upsert`, nên chạy lại không tạo thêm bản ghi trùng. Nếu đã có database trong pgAdmin 4, không cần tạo lại database trước khi chạy lệnh.

Để chứng minh seed có thể chạy lặp lại, chạy `npm.cmd run prisma:seed:test`. Lệnh sẽ seed hai lần rồi kiểm tra ba role, mật khẩu, ownership, khách sạn, phòng, booking, inventory và hội thoại. Xem mục đích task, câu SQL pgAdmin và luồng test app tại [`docs/TK-07.md`](./docs/TK-07.md).

## Chạy ứng dụng

Terminal 1 – API:

```powershell
npm.cmd run dev:api
```

- API: `http://localhost:3000/api`
- Swagger: `http://localhost:3000/docs`
- Kiểm tra database: `http://localhost:3000/api/health/database`

Terminal 2 – Expo:

```powershell
npm.cmd run dev:mobile
```

Nếu dùng API Render, chỉ cần chạy Expo. Đặt hai biến sau trong `DACN2/.env` rồi khởi động lại Expo sau khi đổi cấu hình.

```dotenv
EXPO_PUBLIC_API_BASE_URL=https://booking-travel-api.onrender.com/api
EXPO_PUBLIC_SOCKET_URL=https://booking-travel-api.onrender.com
```

Nhấn `w` và mở địa chỉ `http://localhost:8081` (hoặc cổng Metro hiển thị). Khi phát triển trên web, Metro chuyển tiếp yêu cầu API và Socket.IO từ trình duyệt trên cùng máy đến Render. Expo Go trên điện thoại gọi thẳng Render. Cả hai dùng dữ liệu thật, kể cả khi đặt phòng và thanh toán. Để kiểm tra kết nối, mở `/api/health` trên địa chỉ web của Metro và kiểm tra phản hồi JSON `{"status":"ok"}`.

Mở route `/address-demo` để thử component địa chỉ. Khi chạy Expo ở chế độ LAN trên điện thoại thật, app tự thay `localhost` bằng host của Expo; điện thoại và máy tính cần cùng mạng. Nếu dùng tunnel hoặc mạng đặc biệt, đặt `EXPO_PUBLIC_API_BASE_URL` thành IP/URL mà điện thoại truy cập được.

## Tìm khách sạn trên thiết bị

Mở trang chủ khi có mạng để tải danh sách khách sạn công khai. Chọn biểu tượng robot **Booking Travel AI** rồi chọn **Tìm trên thiết bị · Không cần mạng**. Thử nhập “Tìm khách sạn 4 sao ở Đà Nẵng dưới 2 triệu”. Nếu chưa có khách sạn phù hợp, thử tên một thành phố đang có trên trang chủ.

Expo chạy mô hình phân loại ý định `btim-1` trên thiết bị. Bộ lọc đọc điểm đến, hạng sao và mức giá mỗi đêm bằng VND. Tối đa 5 gợi ý được xếp theo giá tăng dần. Chế độ này không gửi câu tìm kiếm tới API. Chế độ trò chuyện trực tuyến và thao tác xem chi tiết vẫn cần mạng.

Ứng dụng lưu tối đa 250 khách sạn từ danh sách công khai không lọc, tách theo địa chỉ API và chỉ sử dụng dữ liệu trong 7 ngày. Giá lưu trên máy chỉ để tham khảo. Máy chủ kiểm tra lại giá và phòng trống trước khi đặt. Khi thử bằng Expo Go, hãy mở ứng dụng trước khi ngắt mạng để thiết bị tải xong mã ứng dụng từ Metro.

## Cập nhật dữ liệu hành chính

Snapshot đã được lưu trong repository nên cài đặt bình thường chỉ cần validate và import:

```powershell
npm.cmd run data:validate:vn
npm.cmd run data:import:vn
```

Khi muốn lấy snapshot mới từ dịch vụ chính thức của Cục Thống kê:

```powershell
npm.cmd run data:fetch:vn
npm.cmd run data:validate:vn
npm.cmd run data:import:vn
```

Importer dùng `upsert`, chạy lại an toàn và có nhật ký trong bảng `ImportRun`. Không sửa trực tiếp file JSON đã tải; hãy chạy lại pipeline và kiểm tra thay đổi/version trước khi phát hành.

## API địa chỉ

- `GET /api/addresses/catalog/provinces?mode=CURRENT|LEGACY`
- `GET /api/addresses/catalog/provinces/:provinceId/communes`
- `GET /api/addresses/catalog/legacy/provinces/:provinceId/districts`
- `GET /api/addresses/catalog/legacy/districts/:districtId/communes`
- `GET /api/addresses/catalog/search?q=...`
- `GET /api/addresses/catalog/streets?communeId=...&q=...`
- `GET /api/addresses/catalog/transitions/:unitId`
- `POST /api/addresses/catalog/validate`
- CRUD `/api/addresses` yêu cầu Bearer access token; `ownerId` luôn lấy từ JWT, không nhận từ request body.

## ST-AUTH-01 - Đăng ký tài khoản

Endpoint công khai: `POST /api/auth/register`.

```json
{
  "fullName": "Nguyễn Văn An",
  "email": "an@example.com",
  "phone": "0901234567",
  "password": "Demo1234",
  "confirmPassword": "Demo1234",
  "acceptedTerms": true
}
```

Chỉ cần gửi ít nhất một trong hai trường `email` hoặc `phone`. Backend gán role `USER`. Mặc định tài khoản ở trạng thái `PENDING_VERIFICATION` và có mã OTP trong bảng `VerificationCode`. Client không được gửi trường `role`.

Khi chưa kết nối nhà cung cấp email/SMS, có thể đặt `AUTH_EXPOSE_DEVELOPMENT_OTP=true` trong file `.env` để API trả thêm `developmentOtp` và in OTP trên terminal backend khi chạy local. Không bật tùy chọn này trên production.

Để cho phép đăng ký tài khoản khách trực tiếp trên Render, triển khai backend và frontend có hỗ trợ trước, sau đó đặt `AUTH_ALLOW_UNVERIFIED_REGISTRATION=true` ở Environment của backend. API trả `verification: null` và tạo tài khoản `ACTIVE` mà không đánh dấu email hay số điện thoại đã xác minh. Tài khoản này có thể đăng nhập bằng mật khẩu. Khôi phục mật khẩu qua email và hồ sơ chủ khách sạn vẫn yêu cầu thông tin liên hệ đã xác minh.

## ST-AUTH-02 - Xác minh và gửi lại OTP

Xác minh OTP bằng phiên nhận được từ API đăng ký:

```json
POST /api/auth/verify

{
  "verificationSessionId": "UUID nhận từ API đăng ký",
  "otp": "123456"
}
```

OTP đúng sẽ được đánh dấu đã sử dụng, cập nhật thời điểm xác minh email hoặc số điện thoại, đồng thời chuyển tài khoản đăng ký sang `ACTIVE`. OTP sai làm tăng `attemptCount`; phiên bị khóa sau số lần thử cấu hình bởi `OTP_MAX_ATTEMPTS`.

Gửi lại OTP sau thời gian cooldown:

```json
POST /api/auth/resend-verification

{
  "verificationSessionId": "UUID của phiên xác minh hiện tại"
}
```

API gửi lại sẽ vô hiệu hóa OTP cũ và trả một `verificationSessionId` mới. Tổng số lần gửi bị giới hạn bởi `OTP_MAX_SENDS`.

## ST-AUTH-03 - Đăng nhập

Endpoint công khai: `POST /api/auth/login`.

```json
{
  "identifier": "traveler@bookingtravel.vn",
  "password": "traveler123"
}
```

Backend so khớp bcrypt hash, kiểm tra trạng thái tài khoản, lấy role từ database và trả access token ngắn hạn cùng refresh token dài hạn. Bảng `AuthSession` lưu bản băm SHA-256 của refresh token. Quyền của tài khoản do backend xác định. Tài khoản chưa xác minh, bị khóa hoặc vô hiệu hóa không thể đăng nhập.

Các tài khoản dưới đây dùng với database local sau khi chạy seed. Trên website production, đăng nhập bằng tài khoản đã được cấp cho môi trường đó.

| Vai trò | Email mẫu | Mật khẩu mẫu |
| --- | --- | --- |
| Khách du lịch | `traveler@bookingtravel.vn` | `traveler123` |
| Chủ khách sạn | `owner@bookingtravel.vn` | `owner123` |
| Quản trị viên | `admin@bookingtravel.vn` | `admin123` |

## ST-AUTH-04 - Làm mới access token

Endpoint công khai: `POST /api/auth/refresh`.

```json
{
  "refreshToken": "refresh token nhận từ lần đăng nhập hoặc refresh gần nhất"
}
```

Backend xác minh JWT và hash của token trong `AuthSession`, kiểm tra phiên cùng trạng thái tài khoản, rồi trả cặp access/refresh token mới. Refresh token được rotate ở mỗi lần dùng; token cũ, token hết hạn hoặc phiên đã thu hồi đều trả `401` và yêu cầu đăng nhập lại. Role trong token mới luôn lấy lại từ database. Client phải lưu đè cả access token và refresh token sau response thành công.

## ST-AUTH-05 - Quên mật khẩu và đặt lại mật khẩu

Yêu cầu OTP bằng `POST /api/auth/forgot-password`:

```json
{
  "identifier": "traveler@bookingtravel.vn"
}
```

API trả thông báo trung tính dù tài khoản có tồn tại hay không. Dùng `resetSessionId` nhận được cùng OTP để đặt mật khẩu mới qua `POST /api/auth/reset-password`:

```json
{
  "resetSessionId": "UUID của phiên đặt lại mật khẩu",
  "otp": "123456",
  "newPassword": "NewPassword123",
  "confirmPassword": "NewPassword123"
}
```

OTP chỉ dùng một lần. Mật khẩu mới phải khác mật khẩu hiện tại; reset thành công sẽ thu hồi toàn bộ phiên đăng nhập cũ và yêu cầu đăng nhập lại. Chạy `npm.cmd run db:setup` sau khi pull để áp dụng enum `PASSWORD_RESET` mới.

## ST-AUTH-06 - Đăng xuất và quản lý phiên

Endpoint được bảo vệ: `POST /api/auth/logout` với Bearer access token.

Đăng xuất phiên hiện tại:

```json
{}
```

Đăng xuất khỏi toàn bộ thiết bị:

```json
{
  "allSessions": true
}
```

Backend lấy `userId` và `sessionId` từ access token, đánh dấu `revokedAt` cho phiên tương ứng và xử lý idempotent nếu phiên đã bị thu hồi. Refresh token của phiên đã logout không thể dùng lại. Sau response thành công, client phải xóa cả access token và refresh token đang lưu.

Sau khi pull phiên bản có chức năng này, chạy:

```powershell
npm.cmd ci
npm.cmd run db:setup
npm.cmd run dev:api
```

## Kiểm tra chất lượng

Xem [hướng dẫn kiểm thử core và AI cơ bản](docs/testing/SCRUM-102-TK-09-TEST-GUIDE.md) để chạy E2E trên PostgreSQL riêng và kiểm tra các luồng trước khi phát hành.

```powershell
npm.cmd run build
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test
npm.cmd run test:e2e
cd apps/booking-travel-app
npx.cmd expo-doctor
```

Không chạy `npm audit fix --force`, vì có thể hạ phiên bản/bẻ gãy dependency tương thích với Expo.

## Thiết lập dự án trên máy mới bằng Docker

Các bước dưới đây dành cho máy đã cài Git, Node.js, npm và Docker Desktop. Trước khi chạy lệnh Docker, mở Docker Desktop và chờ trạng thái `Engine running`.

### 1. Lấy code mới nhất từ `develop`

Mở CMD hoặc PowerShell tại thư mục chứa dự án. Thay đường dẫn ví dụ bằng đường dẫn thực tế trên máy:

```cmd
cd /d "D:\App\Booking_Travel\DACN2"
git switch develop
git pull origin develop
```

### 2. Tạo file cấu hình môi trường

Chỉ chạy lệnh sao chép khi máy chưa có file `.env`:

```cmd
copy .env.example .env
```

Không ghi đè `.env` nếu file này đã được cấu hình riêng cho máy.

### 3. Cài dependency

```cmd
npm.cmd install
```

### 4. Khởi động PostgreSQL và Redis

```cmd
docker compose config --services
docker compose up -d --build --wait postgres redis
docker compose ps
```

Kết quả đúng là hai container `postgres` và `redis` đều có trạng thái `healthy`. Nếu CMD chưa nhận lệnh `docker`, đóng terminal, mở lại và kiểm tra Docker Desktop đang chạy.

### 5. Tạo database và nạp dữ liệu mẫu

Không chạy backend trước bước này để tránh Prisma Engine bị Windows khóa file:

```cmd
npm.cmd run db:setup
```

Lệnh này tạo Prisma Client, chạy toàn bộ migration và nạp dữ liệu demo có thể tái lập.

### 6. Chạy backend

Mở terminal mới tại thư mục gốc dự án:

```cmd
npm.cmd run dev:api
```

### 7. Chạy ứng dụng Expo

Mở thêm một terminal mới:

```cmd
npm.cmd run dev:mobile
```

Nhấn `w` để mở bản web hoặc quét QR bằng Expo Go. Khi chạy trên điện thoại thật, điện thoại và máy tính phải cùng mạng Wi-Fi. Nếu ứng dụng không gọi được API, thay `localhost` trong `EXPO_PUBLIC_API_BASE_URL` bằng địa chỉ IPv4 của máy tính lấy từ lệnh `ipconfig`.

### Các lần chạy tiếp theo

Không cần chạy lại `npm install` và `db:setup` mỗi lần. Khởi động hạ tầng và hai tiến trình phát triển bằng:

```cmd
docker compose up -d
```

```cmd
npm.cmd run dev:api
```

```cmd
npm.cmd run dev:mobile
```

Tắt các container khi không sử dụng:

```cmd
docker compose down
```

Không chạy đồng thời API trong Docker và `npm.cmd run dev:api`, vì hai tiến trình có thể tranh chấp cùng cổng API.
