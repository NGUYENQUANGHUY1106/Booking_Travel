# SCRUM-102 · TK-09 Kiểm thử core và AI cơ bản

Chạy các lệnh trong PowerShell tại thư mục `DACN2` có `package.json`. Cần Node.js 24 để khớp với CI, npm và Docker Desktop đang chạy.

## Kiểm thử tự động

```powershell
npm.cmd ci
npm.cmd run prisma:generate
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test --workspace @booking-travel/api -- --runInBand
npm.cmd run test:traveler --workspace @booking-travel/mobile
npm.cmd run test:owner-dashboard --workspace @booking-travel/mobile
npm.cmd run test:admin --workspace @booking-travel/mobile
npm.cmd run build
```

Chạy kiểm thử HTTP với PostgreSQL riêng, có PostGIS và pgvector. Compose dùng project `booking-travel-tk09` trên cổng 55432. Script tạo database tạm, chạy toàn bộ migration, nạp và kiểm tra seed, chạy E2E rồi dọn database tạm. Các thông số kết nối bên dưới dùng cho container kiểm thử.

```powershell
$env:POSTGRES_PORT = '55432'
docker compose --env-file .env.example -p booking-travel-tk09 up -d --build --wait postgres
$env:DATABASE_URL = 'postgresql://booking_travel:booking_travel_dev@127.0.0.1:55432/booking_travel?schema=public'
node --env-file=.env.example scripts/tk08-db-gates.cjs
docker compose --env-file .env.example -p booking-travel-tk09 down
Remove-Item Env:DATABASE_URL, Env:POSTGRES_PORT
```

Kết quả mong đợi là Jest báo các suite đã bật đều đạt và script in `[TK-08] Database gates passed.`. GitHub Actions chạy cùng script trong workflow **TK-08 booking gates**, đồng thời build ảnh Docker API, kiểm tra health, export Expo Web và chạy audit dependency.

## Kiểm tra trên ứng dụng

Chạy backend và Expo theo [hướng dẫn dự án](../../README.md). Dùng tài khoản demo đã seed trong môi trường thử nghiệm. Chuẩn bị ngày lưu trú còn phòng.

| Luồng | Thao tác và kết quả mong đợi |
| --- | --- |
| Khách đặt phòng | Tìm khách sạn, chọn hạng phòng và ngày còn trống, kiểm tra báo giá, điền thông tin khách, chọn thanh toán tại khách sạn. Đơn xuất hiện trong danh sách và mở được chi tiết. |
| Thanh toán và vòng đời booking | Với cổng mô phỏng đã bật, kiểm tra một lượt thành công và một lượt thất bại. Với đơn thanh toán tại khách sạn, kiểm tra chủ khách sạn thấy đơn và có thể xác nhận khách đã đến theo điều kiện ngày nhận phòng. |
| Travel Assistant | Trên web dùng dữ liệu seed, mở `/user/screen/ai-search?hotelId=seed-hotel-blue-horizon`. Hỏi “Khách sạn này có những tiện nghi gì?” rồi “Giờ nhận phòng là mấy giờ?”. Kiểm tra câu sau vẫn dẫn đúng khách sạn. |
| Smart Search | Mở Tìm kiếm thông minh từ trang chủ, nhập “Tìm homestay ở Hội An có Wi-Fi”. Chọn ngày nếu app yêu cầu, rồi kiểm tra kết quả và mở chi tiết. Nhập “asdf qwer” với điểm đến đã chọn để kiểm tra thông báo yêu cầu làm rõ. |
| Lịch sử và gợi ý | Đăng nhập vai trò khách, bật lịch sử, tìm kiếm và mở chi tiết khách sạn. Kiểm tra các mục tương ứng trong lịch sử, sau đó lưu sở thích để kiểm tra gợi ý. Khi tắt lưu và xóa lịch sử, kiểm tra các mục đã xóa biến mất. |
| Tóm tắt đánh giá | Dùng khách sạn đã có ít nhất ba đánh giá công khai chứa nhận xét. Khi Gemini hoạt động, mục tóm tắt có phân bố cảm xúc. Nếu provider gặp lỗi, danh sách đánh giá gốc vẫn mở được. |

E2E của Travel Assistant kiểm tra chế độ trả lời từ dữ liệu khách sạn. E2E tóm tắt đánh giá dùng phản hồi cố định để kiểm tra nội dung đầu vào, dữ liệu lưu, cache và quyền hiển thị. Bộ test embedding chạy lập chỉ mục và truy vấn trên pgvector bằng các vector mẫu. Kiểm tra Gemini thật bằng bộ test riêng trên một database thử đã chạy migration, với `GEMINI_REVIEW_ENABLED=true`, `GEMINI_API_KEY` và `GEMINI_REVIEW_MODEL` trong `.env` cục bộ.

```powershell
$env:RUN_GEMINI_REVIEW_E2E = '1'
npm.cmd run test:e2e --workspace @booking-travel/api -- --runInBand review-summary.e2e-spec.ts
Remove-Item Env:RUN_GEMINI_REVIEW_E2E
```

## Điều kiện phát hành

Trước khi phát hành, lưu kết quả CI của commit sẽ phát hành, kiểm tra API và các luồng trên staging, chạy thử backup/restore, và kiểm tra bản build trên Android/iOS nếu phát hành bản native. Dùng [TK-08 Runbook](../TK-08/RUNBOOK.md) cho các bước vận hành, bao gồm kiểm tra môi trường, thanh toán và rollback. Đánh dấu riêng kết quả Gemini thật, embedding thật và thiết bị thật theo cấu hình của môi trường phát hành.
