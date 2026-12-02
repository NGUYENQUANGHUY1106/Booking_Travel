# ST-AI-13 — Cảnh báo bất thường cho Admin

## Phạm vi và dữ liệu nguồn

Đây là bộ **quy tắc hỗ trợ điều tra**, không phải xác suất gian lận hay quyết định xử phạt. Không có hành động tự khóa tài khoản, ẩn khách sạn/review, hủy booking, sửa payment/refund hoặc thay đổi doanh thu. Admin cần mở bản ghi nguồn và tự xác minh trước khi dùng các workflow quản trị hiện có. Mô hình AI chưa được cấu hình hoặc kiểm định; API trả `engine: RULES_ONLY`, `modelAvailable: false`.

| Detector v1 | Dữ liệu đã commit | Điều kiện | Điểm ưu tiên |
| --- | --- | --- | --- |
| `BOOKING_EXIT_BURST` | `Booking` có trạng thái `CANCELLED`/`EXPIRED`; thời điểm hủy hoặc cập nhật hết hạn | Ít nhất 4 booking khác ID của cùng User trong 24 giờ | `min(100, 55 + 8 × (số booking - 4))` |
| `PAYMENT_AMOUNT_MISMATCH` | `Payment` đã `PAID`/`SUCCESS` và `Booking.totalAmount` | Số tiền hoặc tiền tệ không khớp | 80 |
| `PAYMENT_RECONCILIATION` | `PaymentReconciliationCase` còn `OPEN` | Có ít nhất một case của cùng payment | 65 |
| `REVIEW_COPY_BURST` | `Review` chưa xóa | Ít nhất 3 review cùng User, cùng nội dung sau chuẩn hóa, ở ít nhất 2 khách sạn trong 7 ngày | `min(100, 60 + 5 × (số review - 3))` |

Severity: `<50 LOW`, `50–74 MEDIUM`, `≥75 HIGH`. Điểm chỉ sắp thứ tự điều tra. Review tiêu cực đơn lẻ, booking hủy đơn lẻ và payment `PENDING` thu tại khách sạn không tạo cờ. Không có dữ liệu đáng tin để phát hiện IP/thiết bị, đăng nhập thất bại, chargeback hoặc các lần payment attempt online; những tín hiệu này chưa được triển khai. Nguồn review chỉ lưu mã bản ghi và SHA-256 của nội dung chuẩn hóa trong feature summary, không lưu nguyên văn nội dung vào FraudFlag.

## Luồng xử lý

`FraudScanService` quét lúc API khởi động, mỗi 5 phút và khi Admin gọi `POST /admin/fraud-flags/scan`. Quá trình quét đọc dữ liệu đã commit đến thời điểm `dataAsOf`. Mỗi cờ có reason code, bằng chứng tham chiếu (`eventId`, loại/mã bản ghi, `occurredAt`, nguồn), score, severity và phiên bản quy tắc. Khóa SHA-256 trên `targetType + targetId + detectorId + ruleVersion + UTC day của sự kiện vượt ngưỡng` chống tạo lại cờ cùng tín hiệu; unique index trong PostgreSQL bảo vệ khi hai tiến trình cùng quét. Các cảnh báo cùng target/rule/ngày được gom để hạn chế quá tải. Khi tín hiệu không còn, cờ `OPEN` được đánh dấu `CLEARED`; khi xuất hiện lại, trạng thái và bằng chứng được ghi `REOPENED`. Cờ đã được Admin kết luận không bị quét ghi đè.

Mọi lần tạo, đánh giá lại, tự hết tín hiệu, xem và kết luận đều lưu `FraudFlagEvent`; thao tác bật/tắt detector lưu `FraudDetectorConfigEvent`. Trạng thái `REVIEWED` có thể được Admin kết luận tiếp thành `CONFIRMED` hoặc `FALSE_POSITIVE`. Hai Admin ghi cùng revision sẽ nhận 409 thay vì ghi đè. Cờ `CONFIRMED` cũng **không** tự kích hoạt sanction; Admin phải dùng workflow quản trị riêng có quyền và audit tương ứng. Dữ liệu nguồn bị xóa/không truy cập được hiển thị rõ trên trang chi tiết.

Mỗi lần quét định kỳ/thủ công ghi `FraudScanRun` với số tín hiệu và mã lỗi kỹ thuật (không ghi PII). Admin thấy lần quét gần nhất, số lần quét lỗi trong 24 giờ, số cờ theo trạng thái/detector, tỷ lệ kết luận và thời gian xử lý trung bình.

## API và giao diện

Tất cả API dưới `/admin/fraud-flags` yêu cầu JWT, role `ADMIN` và permission `BOOKING_SUPPORT`. Có danh sách phân trang và lọc `status`, `severity`, `targetType`, `detectorId`, thời gian, mã entity; chi tiết + bằng chứng + lịch sử; metrics; danh sách detector; bật/tắt; quét thủ công; kết luận có lý do 10–500 ký tự và optimistic revision. Admin Console `/admin/fraud` hiển thị hàng chờ, bộ lọc, chỉ số thật, detector và nút quét. Dashboard hiển thị số cờ `OPEN` thật; `/admin/detail/fraud?id=...` cho xem bằng chứng, mở màn nguồn và ghi kết luận. Review nguồn có thể mở trực tiếp bằng `reviews?id=...`. Tỷ lệ xác nhận/cảnh báo sai tính trên những cờ đã có kết luận cuối; nếu chưa có kết luận, UI hiển thị chưa có dữ liệu thay vì 0% giả.

## Chạy và kiểm chứng local

Tại `DACN2`:

```powershell
npm.cmd install
npm.cmd run prisma:generate
npm.cmd run prisma:migrate
npm.cmd run dev:api
npm.cmd run dev:mobile
```

Admin thật mở **Cảnh báo AI** rồi chọn **Kiểm tra dữ liệu mới**. Nếu chưa có tín hiệu theo quy tắc, màn hình sẽ báo trống đúng theo dữ liệu; không có cảnh báo mẫu. Với một payment đã thu có amount sai, cờ sẽ có mã `PAYMENT_AMOUNT_MISMATCH`; mở nguồn, đánh dấu `FALSE_POSITIVE` có lý do rồi xác nhận payment/booking không đổi.

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd run test --workspace @booking-travel/api -- --runInBand
$env:RUN_FRAUD_DB_TEST='1'
node --env-file=../../.env ../../node_modules/jest/bin/jest.js --runInBand fraud.db.spec.ts
```

Lệnh cuối chạy trong `DACN2/apps/booking-travel-be`, cần PostgreSQL local đã migrate và có ít nhất một booking (`db:setup` nếu cơ sở dữ liệu trống). Test tạo một payment bất nhất bên trong transaction, quét, Admin xem/đánh dấu false-positive, kiểm tra event và trạng thái booking/payment, rồi rollback toàn bộ dữ liệu thử. Không chạy test này trên production.

## Giới hạn

Backfill bằng trạng thái hiện tại chỉ khôi phục được những sự kiện còn dấu thời gian trong schema. `EXPIRED` chưa có cột `expiredAt` riêng nên dùng `updatedAt`; các lần cập nhật khác sau khi hết hạn có thể khiến mốc này không chính xác. Cần event/outbox bất biến để tái phát chính xác lịch sử và xử lý event đến muộn tốt hơn. Chưa có rule về refund lặp vì cần chính sách/ngưỡng được hiệu chỉnh trên dữ liệu thực; có thể bổ sung detector mới sau khi đo false-positive. Cấu hình hiện hỗ trợ bật/tắt từng quy tắc; việc đổi ngưỡng cần đổi version bằng code và chạy test. Chưa có model học máy; chỉ dùng nhãn Admin đã xác minh và backtest trước khi cân nhắc mở rộng.

Figma ADM-UI-21/22 không truy cập được qua kết nối hiện tại. Màn mới dùng các component Admin Console sẵn có và bỏ những số giả trên mẫu như IP, thiết bị và độ tin cậy 94%.
