# ST-ADM-10 — Phân tích hệ thống, nhật ký Admin và cảnh báo bất thường

## Phạm vi và dữ liệu

Admin → **Phân tích** đọc `GET /api/admin/analytics`; Admin → **Nhật ký** đọc `GET /api/admin/audit-log`. Cả hai API yêu cầu JWT có vai trò `ADMIN` và quyền `BOOKING_SUPPORT`. Màn **Cảnh báo AI** giữ luồng ST-AI-13 tại `/api/admin/fraud-flags` (danh sách, chi tiết, evidence và quyết định); điểm rủi ro chỉ giúp xếp thứ tự điều tra, không tự xử phạt.

Analytics nhận `dateFrom`, `dateTo` dạng `YYYY-MM-DD`, `granularity=DAY|WEEK|MONTH`, `timezone=Asia/Ho_Chi_Minh|UTC`. Khoảng là **[dateFrom, dateTo)** và tối đa 366 ngày. Báo cáo có `generatedAt`, `dataAsOf`, đơn vị VND, tổng và chuỗi thời gian. Kỳ có thời điểm hiện tại được đánh dấu `inProgress`. Dữ liệu được truy vấn trực tiếp; không có cache cần vô hiệu hóa. Đã thêm index cho ngày tạo User, thời gian thu Payment và hoàn Refund.

| Số liệu | Nguồn và quy tắc |
| --- | --- |
| Tài khoản mới | `User.createdAt` trong kỳ; mỗi tài khoản một lần, gồm tài khoản khóa hoặc thử vì schema chưa có cờ test/xóa. |
| Khách sạn hoạt động | Snapshot hiện tại `Hotel.status=APPROVED`, `isVisible=true`, `deletedAt=null`. Chờ duyệt, ẩn và đình chỉ được tách riêng; không suy diễn lịch sử. |
| Booking, hủy, hết hạn | Cohort `Booking.createdAt`. Booking đếm một lần; hủy gồm `CANCELLED`, `REFUND_PENDING`, `REFUNDED` theo trạng thái hiện tại; `EXPIRED` tách riêng. Tỷ lệ hủy = số hủy / tổng booking cùng cohort. |
| Giá trị booking | Tổng `Booking.totalAmount` VND của booking còn `CONFIRMED`, `CHECKED_IN`, `COMPLETED` trong cohort tạo kỳ; đây không phải tiền đã thu. |
| Thu tại khách sạn | Payment VND `PAY_AT_HOTEL` có `collectedById`, `paidAt` trong kỳ, trạng thái `PAID`, `PARTIALLY_REFUNDED` hoặc `REFUNDED`. |
| Thu online | Payment VND có `providerTxnId`, `method=null`, `succeededAt` trong kỳ, trạng thái `SUCCESS`, `PARTIALLY_REFUNDED` hoặc `REFUNDED`. |
| Hoàn tiền | Chỉ `RefundRequest.status=COMPLETED` và `completedAt` trong kỳ; yêu cầu chờ xử lý không bị trừ. Thu ròng = thu tại khách sạn + thu online − đã hoàn. |

Tất cả tổng tiền được cộng từ các bảng độc lập, không JOIN Booking–Payment–Refund nên không nhân đôi khi một booking có nhiều quan hệ. Dashboard tháng dùng cùng bộ lọc payment/refund; KPI đầu trang chỉ hiển thị **tiền online đã thu**, còn biểu đồ 7 ngày hiển thị **tiền phòng thực thu gộp** và có nhãn tách nguồn. Khoản do khách sạn xác nhận đã thu không phải doanh thu nền tảng. `activeUsers`, `searchEvents` và `platformRevenue` trả `null` vì chưa có event hoạt động/tìm kiếm từng lượt hay ledger hoa hồng đáng tin cậy. `HotelSearchHistory` chỉ giữ lịch sử gần nhất theo fingerprint, không thể dùng làm số lượt tìm kiếm.

## Nhật ký quản trị

Migration `20261204190000_admin_audit_event` thêm `AdminAuditEvent` append-only. Quyết định trạng thái tài khoản, xác minh Owner, duyệt khách sạn, hạn chế khách sạn, duyệt/từ chối refund và kết luận FraudFlag ghi sự kiện chuẩn **trong cùng transaction** với mutation và audit nghiệp vụ. `sourceEventId` unique nối với audit cũ, chống ghi trùng khi retry; API đọc hợp nhất và bỏ bản sao. Những workflow report/review và voucher hiện có vẫn ghi audit nghiệp vụ trong transaction và được API hợp nhất trả về. Không có endpoint sửa/xóa audit.

`GET /api/admin/audit-log` hỗ trợ `actorId`, `action`, `entityType`, `entityId`, `requestId`, `dateFrom`, `dateTo`, `page`, `limit` (tối đa 20 trang × 50 sự kiện). Nhật ký cũ thiếu `requestId`, lý do hoặc before/after thì các trường đó để trống. API không tái tạo sự kiện đã không được ghi; nhật ký chuẩn bắt đầu từ lúc áp migration và chạy code này. Các sự kiện cũ chỉ hiện khi đã có bản ghi audit nghiệp vụ. Các tác vụ hoàn tiền tự động hoặc lỗi callback không được gán giả thành quyết định của Admin.

## Chạy và kiểm chứng

Từ `DACN2` với `.env` trỏ đúng PostgreSQL:

```powershell
npm.cmd run prisma:generate
npm.cmd run prisma:migrate
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd run test --workspace @booking-travel/api -- --runInBand
$env:RUN_DB_ADMIN_ANALYTICS_E2E = '1'
node --env-file=.env .\node_modules\jest\bin\jest.js --config apps/booking-travel-be/test/jest-e2e.json --runInBand admin-analytics-db.e2e-spec
node --env-file=.env .\node_modules\jest\bin\jest.js --config apps/booking-travel-be/test/jest-e2e.json --runInBand admin-analytics-audit-api.e2e-spec
```

Kiểm thử DB tạo fixture tạm ở hai khách sạn, đối chiếu chênh lệch với báo cáo trước đó rồi dọn sạch: khoản thu tại khách sạn 2.900.000 ₫ chỉ tăng một lần dù booking tạo tháng 10; booking `CHECKED_IN` có payment `PENDING` không tăng đã thu; hoàn chờ xử lý không bị trừ, hoàn hoàn tất mới làm giảm thu ròng. Kiểm thử API xác nhận User, Owner và Admin thiếu quyền đều nhận 403, còn Admin có quyền nhận 200. Trên Expo/web, đăng nhập Admin và mở **Tổng quan → Phân tích → Cảnh báo AI → Nhật ký** để xem dữ liệu local thực tế. Chưa có bằng chứng kiểm thử giao diện trên thiết bị thật hoặc tải lớn ở staging.
