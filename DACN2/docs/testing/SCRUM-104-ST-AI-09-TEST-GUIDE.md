# SCRUM-104 · Phân tích giá cho người đặt phòng

## Test trực tiếp trong app

Chạy NestJS và Expo từ thư mục `DACN2` theo [README](../../README.md). Nhấn `w` hoặc quét QR bằng Expo Go. Dùng tài khoản khách demo `traveler@bookingtravel.vn` / `traveler123` nếu đã nạp seed.

1. Mở một khách sạn công khai, chọn ngày tương lai và một hạng phòng còn trống.
2. Bấm **Tiếp tục đặt phòng**, hoàn tất thông tin khách rồi vào **Chi tiết thanh toán**.
3. Dưới phần **Chi tiết giá**, bấm **Xem phân tích giá**. Với phòng ít dữ liệu, kiểm tra thông báo **Chưa đủ lịch sử giá**. Với phòng đủ dữ liệu, kiểm tra nhãn **Thấp hơn mức thường thấy**, **Trong khoảng thường thấy** hoặc **Cao hơn mức thường thấy**, khoảng tham chiếu và độ tin cậy.
4. Đối chiếu **Giá hiện tại mỗi phòng mỗi đêm** với **giá phòng trước ưu đãi ÷ số phòng ÷ số đêm** trên cùng báo giá. Nếu có voucher hợp lệ, áp dụng voucher và kiểm tra giá thanh toán thay đổi theo báo giá, còn phân tích vẫn dùng giá trước ưu đãi.
5. Thay ngày hoặc hạng phòng để lấy báo giá mới. Mở phân tích lần nữa và kiểm tra kết quả tương ứng. Bạn có thể bấm **Tiếp tục xác nhận** ngay cả khi chưa mở phân tích hoặc khi phân tích không khả dụng.

## Thử kết quả có lịch sử bằng dữ liệu mẫu

Trong PostgreSQL phát triển đã seed, có thể dùng đoạn SQL dưới đây để thêm lịch sử mẫu cho phòng Deluxe của Blue Horizon. Chỉ chạy trên database thử riêng. Không cần đoạn SQL nếu phòng bạn muốn test đã có lịch sử.

```sql
INSERT INTO "Booking" (
  "id", "code", "userId", "hotelId", "roomId", "hotelNameSnapshot",
  "hotelAddressSnapshot", "roomNameSnapshot", "roomTypeSnapshot",
  "checkIn", "checkOut", "adults", "nights", "pricePerNight", "totalAmount",
  "currency", "status", "guestName", "guestEmail", "nightlyRatesSnapshot", "updatedAt"
)
SELECT 'scrum104-manual-' || d, 'SCRUM104-DEMO-' || d, u.id, r."hotelId", r.id,
  h.name, 'Dữ liệu thử', r.name, r.type, d, d + 1, 1, 1, 2000000, 2000000,
  r.currency, 'COMPLETED', 'Dữ liệu thử', 'demo@example.invalid',
  jsonb_build_array(jsonb_build_object('date', to_char(d, 'YYYY-MM-DD'), 'price', '2000000')),
  CURRENT_TIMESTAMP
FROM generate_series(CURRENT_DATE - 22, CURRENT_DATE - 2, INTERVAL '1 day') AS nights(day)
CROSS JOIN LATERAL (SELECT nights.day::date AS d) AS dates
JOIN "Room" r ON r.id = 'seed-room-deluxe-sea-view'
JOIN "Hotel" h ON h.id = r."hotelId"
JOIN "User" u ON u.email = 'traveler@bookingtravel.vn'
WHERE EXTRACT(ISODOW FROM d) BETWEEN 1 AND 5
ON CONFLICT ("id") DO NOTHING;
```

Chọn một đêm từ thứ Hai đến thứ Sáu trong hai tuần tới ở hạng phòng Deluxe. Nếu báo giá phòng dưới 1.980.000 ₫/đêm, ví dụ mức giá chuẩn seed 1.450.000 ₫, app hiển thị **Thấp hơn mức thường thấy**. Khoảng tham chiếu là 2.000.000 ₫/đêm. Sau demo, có thể dọn các booking mẫu khỏi database thử bằng `DELETE FROM "Booking" WHERE id LIKE 'scrum104-manual-%'`.

## Cách so sánh

- API `POST /api/ai/price-insight` dùng mã báo giá còn hiệu lực và phiên đăng nhập đã tạo báo giá.
- Lịch sử lấy từ tối đa 250 booking đã hoàn thành gần nhất trong 730 ngày, cùng hạng phòng, khách sạn và tiền tệ. Mỗi ngày lịch sử có một giá trung vị để các ngày có nhiều booking không lấn át mẫu.
- Chọn nhóm ngày thường hoặc cuối tuần, ưu tiên cùng tháng hoặc tháng liền kề. Mỗi nhóm cần ít nhất 8 đêm lịch sử từ 5 booking. Nếu nhóm theo mùa thiếu mẫu, dùng nhóm ngày tương đương trong cả cửa sổ lịch sử. Nếu một đêm trong kỳ lưu trú vẫn thiếu mẫu, toàn bộ báo giá trả trạng thái thiếu lịch sử.
- Khoảng tham chiếu lấy từ phân vị 25–75, bình quân theo các đêm đặt. Biên dung sai 1% quanh khoảng tham chiếu tránh đổi nhãn vì chênh lệch nhỏ. Mức tin cậy cao cần mẫu theo mùa có ít nhất 24 đêm từ 10 booking ở mỗi nhóm.
- Mô hình trợ lý đã cấu hình có thể chọn một trong các câu giải thích hợp lệ. Giá, nhãn và độ tin cậy được tính trên máy chủ từ dữ liệu lịch sử. Giá có thể thay đổi sau khi báo giá hết hạn.

## Kiểm thử tự động

```powershell
npm.cmd run test --workspace @booking-travel/api -- --runInBand price-insight.service.spec.ts
node --env-file=.env scripts/tk08-db-gates.cjs
```

Script thứ hai cần PostgreSQL có PostGIS và pgvector, tài khoản được phép tạo database thử. Script dùng database tạm và chạy cả kiểm thử API thiếu lịch sử và đủ lịch sử.
