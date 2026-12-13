# ST-AI-13 — Cảnh báo bất thường cho Admin

Phase 10 cập nhật hàng đợi, chi tiết, thông báo và lịch sử điều tra trong app. Xem [giao diện, mapping mức rủi ro và kết quả kiểm thử](ui-overhaul/phase-10-ai/README.md#st-ai-13--trước-và-sau).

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

Mọi lần tạo, đánh giá lại, tự hết tín hiệu, nhận điều tra và kết luận đều lưu `FraudFlagEvent`; thao tác bật/tắt detector lưu `FraudDetectorConfigEvent`. Đọc một case chỉ gọi GET, không đổi trạng thái. Admin bấm **Đánh dấu đã xem** mới tạo `FraudFlagView` riêng cho Admin đó. `REVIEWED` là **đang điều tra**, lưu người nhận case; từ đó có thể kết luận `CONFIRMED` hoặc `FALSE_POSITIVE`. Hai Admin ghi cùng revision sẽ nhận 409 thay vì ghi đè. Cờ `CONFIRMED` cũng **không** tự kích hoạt sanction; Admin phải dùng workflow quản trị riêng có quyền và audit tương ứng. Dữ liệu nguồn bị xóa/không truy cập được hiển thị rõ trên trang chi tiết.

Sau khi workflow quản trị khách sạn hoặc review thực sự ghi audit, Admin có thể đối chiếu audit phát sinh sau cảnh báo và liên kết với case. `ACTIONED` chỉ được ghi sau khi audit gốc được tìm thấy và Admin xác nhận; thao tác liên kết không thực hiện lại biện pháp hoặc gửi trùng thông báo. Case `ACTIONED` hoặc `FALSE_POSITIVE` có thể được đóng với lý do. Audit khóa tài khoản chưa được liên kết tự động vì tài khoản bị khóa không thể đọc thông báo in-app; cần kênh liên hệ độc lập nếu muốn cam kết đã thông báo kết quả đến người dùng.

## Chính sách thông báo và dữ liệu cá nhân

| Mốc | Người nhận | Nội dung và kênh | Điều kiện |
| --- | --- | --- | --- |
| Cảnh báo mới hoặc đổi severity | Admin còn quyền `BOOKING_SUPPORT` | Mã case chỉ trong payload Admin, lý do ngắn, in-app | Tự động, khóa chống trùng theo case/sự kiện/Admin/phiên bản |
| Yêu cầu xác minh | Khách của booking hoặc tài khoản được xét | Nội dung trung tính, in-app; không có score, rule, IP, payment ID hay case ID | Admin chọn đúng người, nhập lý do nội bộ, xem trước, xác nhận; server kiểm tra lại khi phát |
| Biện pháp quản trị | Người chịu tác động theo workflow gốc | Dùng thông báo của workflow khách sạn/review | Chỉ sau khi hành động gốc thành công; không gửi lại từ case |
| Cảnh báo sai sau đã liên hệ | Người đã nhận yêu cầu xác minh | Cập nhật trung tính, in-app | Tạo một bản ghi cho mỗi người nhận đã gửi thành công |

`FraudNotice` là outbox có trạng thái `QUEUED/SENT/FAILED/CANCELLED`, số lần thử và lần thử tiếp theo. Worker xử lý 30 giây/lần, tối đa 5 lần với backoff. `UserNotification.fraudNoticeId` unique chống tạo trùng ngay cả khi có nhiều worker. In-app là nguồn trạng thái giao hàng; hiện không sử dụng push/email cho cảnh báo này. Admin không còn quyền hoặc người nhận không còn hợp lệ sẽ bị hủy trước khi gửi. Admin đã mất quyền `BOOKING_SUPPORT` không còn đọc được thông báo nội bộ cũ qua API notification. Không có thông báo gửi User/Owner chỉ vì score cao.

Các rule hiện có đều nhắm vào hành vi tài khoản hoặc thanh toán riêng của khách; **chưa có rule đủ điều kiện để liên hệ Owner**. Một trường `hotelId` trên flag không chứng minh Owner cần xem điều tra thanh toán hoặc các booking ở nhiều khách sạn. Vì vậy API trả danh sách Owner rỗng cho những detector hiện tại. Nếu sau này có detector vận hành riêng của khách sạn, phải thêm policy, template và kiểm thử ownership trước khi mở gửi Owner.

Mỗi lần quét định kỳ/thủ công ghi `FraudScanRun` với số tín hiệu và mã lỗi kỹ thuật (không ghi PII). Admin thấy lần quét gần nhất, số lần quét lỗi trong 24 giờ, số cờ theo trạng thái/detector, tỷ lệ kết luận và thời gian xử lý trung bình.

## API và giao diện

Tất cả API dưới `/admin/fraud-flags` yêu cầu JWT, role `ADMIN` và permission `BOOKING_SUPPORT`. Có danh sách phân trang và lọc `status`, `severity`, `targetType`, `detectorId`, thời gian, mã entity; chi tiết + bằng chứng + lịch sử; metrics; danh sách detector; bật/tắt; quét thủ công; kết luận có lý do 10–500 ký tự và optimistic revision. Thêm `POST /:id/view`, `GET /:id/recipients`, `POST /:id/verification-preview`, `POST /:id/verification-request`, `GET /:id/notices`, `GET /:id/actions`, `POST /:id/actions`, `POST /:id/close`. Admin Console `/admin/fraud` hiển thị hàng chờ, bộ lọc, chỉ số thật, detector và nút quét. Dashboard hiển thị số cờ cần xử lý thật; `/admin/detail/fraud?id=...` cho xem bằng chứng, mở màn nguồn, ghi kết luận, chọn người nhận, xem trước nội dung gửi, theo dõi trạng thái gửi và liên kết audit biện pháp. Review nguồn có thể mở trực tiếp bằng `reviews?id=...`. Tỷ lệ xác nhận/cảnh báo sai tính trên những cờ đã có kết luận cuối; nếu chưa có kết luận, UI hiển thị chưa có dữ liệu thay vì 0% giả.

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

### Chưa có trong hệ thống

- Chưa có event/outbox bất biến chung từ Booking/Payment/Review; detector hiện quét dữ liệu đã commit mỗi 5 phút, nên độ trễ tối đa theo lịch quét và `EXPIRED` vẫn dùng `updatedAt`. Event muộn có thể đánh giá lại trong cửa sổ hiện tại nhưng không thể khôi phục dữ liệu nguồn đã bị thay đổi/xóa.
- Chưa có adapter email/SMS để thông báo người dùng bị khóa vì AccessTokenGuard chặn đăng nhập của họ. Vì vậy không đánh dấu luồng khóa tài khoản → thông báo kết quả là đã nghiệm thu.
- Chưa có xác suất AI, IP geolocation, device fingerprint, payment attempts hay chargeback có bằng chứng; không hiển thị các số đó. Cấu hình model lỗi không ảnh hưởng detector rule.
- Chưa kiểm chứng trực quan ADM-UI-21/22/23 theo Figma do Figma không mở được qua kết nối hiện tại. Các tệp DOCX khác được nêu trong prompt chưa có trong worktree này, ngoại trừ `PROJECT OVERVIEW.docx`; đối chiếu thực hiện theo code/schema hiện hành và `AGENT.md`.

## Checkpoint 02/12/2026

- Worktree `D:\App\Booking_Travel_ST_AI_13`, nhánh `feat/st-ai-13-fraud-anomaly-detection`, PR [#90](https://github.com/NGUYENQUANGHUY1106/Booking_Travel/pull/90) vào `develop`; chưa merge. Worktree gốc giữ nguyên các thay đổi sẵn có.
- Local PostgreSQL `booking_travel`: migration `20261202020000_fraud_case_notifications` áp dụng thành công; `prisma validate` thành công.
- `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build`: PASS. API Jest: 401 passed, 11 skipped; PostgreSQL `RUN_FRAUD_DB_TEST=1` riêng: PASS. Test DB chạy trong transaction rollback, kiểm tra người nhận sai bị hủy, đúng người chỉ nhận một thông báo, false-positive có follow-up và booking/payment không đổi.
- Chưa kiểm thử Expo trên thiết bị thật hoặc Figma trực quan. GitHub PR được xác nhận mở, không phải draft và mergeable clean; chưa có kết quả CI khi kiểm tra lần đầu.

## Bổ sung trung tâm cảnh báo 03/12/2026

### Dòng dữ liệu và ý nghĩa

`Booking/Payment/Review đã commit → quét quy tắc → FraudFlag + FraudEvidence + FraudFlagEvent trong cùng transaction → relay sự kiện đã commit qua /fraud → Admin refetch summary/list/detail → điều tra và quyết định → thông báo/audit hiện có`.

`FraudFlagEvent` là log bền trong PostgreSQL; relay đọc theo `(createdAt, id)` mỗi 2 giây. Socket chỉ gửi mã case, mã event, revision, loại thay đổi, severity, status và thời điểm. Server kiểm tra JWT, session và quyền `BOOKING_SUPPORT` khi kết nối; kiểm tra lại khi stream hoạt động. Client tự refetch khi reconnect và polling 15 giây khi socket gián đoạn. Badge là số case chưa kết luận mà Admin hiện tại chưa đánh dấu xem; đọc một case không tự kết luận. Chưa đo p95 độ trễ commit → UI trên thiết bị thật, nên chưa xác nhận mục tiêu 5 giây. Bước phát hiện vẫn quét 5 phút/lần, cộng thao tác quét thủ công; đây là độ trễ riêng trước khi flag được ghi.

| Quy tắc | Nguồn có thật | Điều kiện và loại trừ |
| --- | --- | --- |
| `BOOKING_EXIT_BURST` | `Booking` CANCELLED/EXPIRED | Ít nhất 4 booking khác ID của cùng User trong 24 giờ; một lần hủy không bị gắn cờ. Không suy khách sạn/Owner đơn nhất khi booking thuộc nhiều hotel. |
| `PAYMENT_AMOUNT_MISMATCH` | `Payment` PAID/SUCCESS + `Booking.totalAmount` | Số tiền hoặc đơn vị tiền đã thu khác số phải thu. PENDING của thu tại khách sạn không đủ điều kiện. Màn chi tiết hiển thị hai số từ bản ghi nguồn và thời điểm đọc. |
| `PAYMENT_RECONCILIATION` | `PaymentReconciliationCase` OPEN | Có case đối soát còn mở, dẫn tới payment và booking thật. |
| `REVIEW_COPY_BURST` | `Review` chưa ẩn/xóa + `Booking` COMPLETED | Ít nhất 3 review trùng nội dung chuẩn hóa bởi cùng User tại ít nhất 2 hotel trong 7 ngày. Review tiêu cực riêng lẻ không bị gắn cờ. |

Không có bản ghi PaymentAttempt độc lập, IP/thiết bị, chargeback, auth security event hoặc lịch sử Owner tại thời điểm phát hiện đủ tin cậy trong nguồn hiện hành. Các tín hiệu đó không được suy diễn. `FraudEvidence` lưu tham chiếu nguồn theo từng revision; nếu nguồn mất hoặc không còn khớp, màn chi tiết ghi rõ và chặn xác nhận dựa trên chênh lệch payment. Việc `CONFIRMED` chỉ là kết luận điều tra, không tự khóa tài khoản, sửa payment hay ẩn review.

### API và sắp xếp

Các route hiện hành dưới `/api/admin/fraud-flags`: `GET /summary`, `GET /` với `status`, `severity`, `targetType`, `detectorId`, `hotelId`, `assigneeId`, `unread`, `hasNotice`, `search`, `from`, `to`, `sort`, `limit`, `cursor`; `GET /:id`, `GET /:id/evidence/:evidenceId`; các route đọc, nhận case, quyết định, xem trước/gửi yêu cầu xác minh, thông báo và audit giữ nguyên. API chỉ dành cho Admin có quyền. Bản ghi nguồn được đọc lại tại thời điểm mở panel, không hứa đó là snapshot lịch sử của toàn bộ booking.

`severityRank`: LOW=1, MEDIUM=2, HIGH=3; chưa có mức CRITICAL trong chính sách. Mặc định `severityRank DESC, workflowRank DESC, lastChangedAt DESC, id DESC`; tăng/giảm dần mức độ dùng `severityRank ASC/DESC, lastChangedAt DESC, id DESC`; mới/cũ/đợi lâu dùng `generatedAt` cùng ID làm tie-breaker. Cursor chứa các khóa này, hash bộ lọc và watermark theo đồng hồ PostgreSQL. Case đổi trạng thái sau watermark không chen vào trang đang đọc; Admin bấm **Tải danh sách mới** để lấy snapshot mới. `total` là số case khớp bộ lọc tại thời điểm query, có thể thay đổi khi case được cập nhật giữa các trang.

Migration `20261203000000_fraud_evidence` thêm bảng `FraudEvidence`, rank và chỉ mục, backfill bằng chứng từ JSON cũ. `20261203010000_fraud_insufficient_evidence` thêm kết luận `INSUFFICIENT_EVIDENCE`. Trước khi chạy API trên checkout mới: `npm.cmd run prisma:migrate` rồi `npm.cmd run prisma:generate` tại `DACN2`.

### Walkthrough cho Admin mới

1. Đăng nhập Admin, mở **Cảnh báo AI** ở sidebar. Xem badge chưa đọc, bộ lọc, thời điểm đồng bộ và dòng cảnh báo. Nếu danh sách trống, bấm **Kiểm tra dữ liệu mới**; dữ liệu thật không có tín hiệu sẽ không sinh case mẫu.
2. Chọn một case. Đọc bên khách, hotel/Owner nếu có, booking/payment và số đối soát; mã không có quan hệ được ghi “Không áp dụng”. Chọn từng bằng chứng để mở bản ghi nguồn thật hoặc trạng thái nguồn bị thiếu.
3. Đánh dấu đã xem riêng, nhận case và nhập lý do quyết định. Nếu nguồn mất hoặc không đủ căn cứ, chọn **Không đủ bằng chứng**. Khi dữ liệu case đổi lúc đang soạn, banner yêu cầu tải lại; form chưa lưu được giữ nguyên.
4. Trước khi liên hệ User/Owner, chọn đúng người nhận, xem trước nội dung trung tính rồi xác nhận gửi. Mở lịch sử thông báo và timeline để kiểm tra kết quả. Biện pháp quản trị thật phải đi qua màn ADM tương ứng; case chỉ liên kết audit sau khi biện pháp đó tồn tại.

### Bằng chứng kiểm thử và giới hạn

- Local: migration và Prisma generate thành công; lint, typecheck, build thành công; API Jest 85 suites pass, 404 tests pass, 11 skipped; PostgreSQL `RUN_FRAUD_DB_TEST=1` pass với 6 fixture rollback và kiểm tra cursor qua 3 trang. API Admin đã trả summary/list thật; anonymous bị 401; socket từ chối token sai và nhận kết nối Admin hợp lệ. Chạy lại các gate sau mỗi sửa đổi cuối cùng.
- API E2E hồi quy: `admin-bookings.e2e-spec.ts` 2 test pass; `payments-db.e2e-spec.ts` và `review-db.e2e-spec.ts` với `RUN_DB_PAYMENT_E2E=1`, `RUN_DB_REV01_E2E=1` đạt 5/5 test trên PostgreSQL local.
- Gate audit production ban đầu thất bại bởi dependency chung có 1 critical và 5 high. Lockfile được cập nhật các bản vá trong cùng major; root ghim `ws@8.23.1` và override phiên bản `ws` mà `engine.io-client` sử dụng. Sau `npm ci`, `npm audit --omit=dev --audit-level=high` PASS: 0 critical/high, còn 3 moderate trong nhánh Expo/minimatch cần kế hoạch nâng cấp riêng. Lint, typecheck, build, API Jest và mobile Admin logic test PASS sau khi cài lại từ lockfile.
- Chưa kiểm thử ảnh màn list/detail trên Expo thiết bị thật, keyboard/screen reader hoặc so khớp Figma; Figma không mở qua kết nối hiện tại. Không có bản ghi cảnh báo production trong DB local lúc kiểm chứng, nên chưa đo độ trễ end-to-end với một case thật hoặc kiểm tra quy trình liên hệ bằng tay trên mobile.
- `FraudFlagEvent` được dùng làm log phát lại cho relay, không có worker outbox riêng từ business event. Detector quét định kỳ; trong tình huống API/DB lỗi, retry là lần quét tiếp theo. Không có bằng chứng về Redis/queue failover, replay bất biến mọi event nghiệp vụ hoặc notification cho tài khoản đã bị khóa. Các gate này chưa được đánh dấu PASS.
