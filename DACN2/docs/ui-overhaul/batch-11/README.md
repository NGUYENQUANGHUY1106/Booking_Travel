# Batch 11A–11F · Admin Workspace

Ngày 11/12/2026. Nhánh `refactor/luxury-travel-admin` từ `2fb313e`, kế thừa giao diện Customer, Booking và Partner.

- Admin Booking Travel giám sát hàng đợi, giao dịch và quyết định quản trị.
- Hướng thiết kế điềm tĩnh, chính xác, dễ đối chiếu.
- Bố cục lấy cảm hứng từ bàn điều hành lưu trú với các mốc xác minh và nhật ký.
- Biểu đồ tiền đã thu và hồ sơ cần xử lý là điểm nhấn.
- Mỗi trạng thái có nhãn riêng. Champagne gold dùng ở chỉ báo mục điều hướng đang mở.

## Audit từng màn hình

Đường dẫn nguồn tương đối với `apps/booking-travel-app/src/features/admin/`. API dùng chung tiền tố `/api`.

| Batch và tuyến | Nguồn | Chức năng và API hiện có | Trước | Sau |
| --- | --- | --- | --- | --- |
| 11A · `/admin` | `dashboard/AdminDashboardScreen.tsx`, `dashboard/components.tsx` | KPI, thu online tháng, booking mới, chờ duyệt, cảnh báo, hoạt động. `/admin/dashboard/summary`, `/admin/analytics` và API hàng đợi | Header lặp, biểu đồ thiếu thang đo, chú thích tràn khung | Header dùng chung, 4 KPI, trục và đơn vị VND, chú thích trong panel, hàng đợi liên kết và thử lại khi biểu đồ lỗi |
| 11B · `/admin/users` | `users/screens.tsx`, `users/demo-screens.tsx` | Tìm, lọc vai trò/trạng thái, sắp xếp và phân trang. `/admin/users` | Danh sách thiếu nhãn cột và bộ lọc dùng màu riêng | Nhãn cột desktop, hàng xếp lại ở mobile, trạng thái có nhãn và bộ lọc có focus |
| 11B · `/admin/detail/users?id=…` | `users/screens.tsx`, `users/AccountActionDialog.tsx` | Hồ sơ, hoạt động, khóa/mở khóa, đình chỉ/khôi phục và audit. `/admin/users/:id` và tác vụ PATCH | Nhiều panel lồng trong xác nhận | Hộp thoại một bề mặt, lý do và lỗi gần thao tác, hậu quả thu hồi phiên dễ thấy |
| 11C · `/admin/owner-verification` | `owner-verification/screens.tsx` | Hàng chờ, tổng hợp, tìm, lọc, sắp xếp, phân trang. `/admin/owner-applications` | Chữ cột viết hoa nhỏ và màu cũ | Bảng nền trung tính, focus cho ô tìm và bộ lọc, trạng thái theo token |
| 11C · `/admin/detail/owner-verification?id=…` | `owner-verification/screens.tsx`, `owner-verification/DecisionDialog.tsx` | Hồ sơ, tài liệu riêng tư, đối chiếu, quyết định, audit. `/admin/owner-applications/:id`, `/documents/:purpose/access`, `/decision` | Trạng thái tài liệu khó quét | Nhãn tài liệu theo token, hiển thị yêu cầu kiểm tra và xác nhận |
| 11C · `/admin/hotel-moderation` | `hotel-moderation/queue-screen.tsx` | Tìm, lọc nhiều loại, thứ tự, phân trang. `/hotels/review/submissions` | Bảng rộng cố định, mobile cuộn ngang | Bảng co giãn, danh sách mobile đủ ảnh, loại, chủ, ngày và trạng thái |
| 11C · `/admin/detail/hotel-moderation?id=…` | `hotel-moderation/detail-screen.tsx` | Snapshot, ảnh, điều kiện duyệt, từ chối có lý do, quay lại với bộ lọc. `/hotels/review/submissions/:id` và `/decision` | Modal và ô lý do lệch theme | Modal đồng nhất, focus và lỗi tại lý do, giữ phiên bản hồ sơ |
| 11C · `/admin/hotels` | `hotel-management/screens.tsx` | Tìm, lọc loại/trạng thái/hiển thị, phân trang. `/admin/hotels` | Các trạng thái có kiểu hiển thị gần giống nhau | Phân biệt công khai, đang ẩn, chờ duyệt và đình chỉ bằng nhãn và màu |
| 11C · `/admin/detail/hotels?id=…` | `hotel-management/screens.tsx` | Hồ sơ, ảnh, phòng, booking, ẩn/đình chỉ/khôi phục, audit. `/admin/hotels/:id` và `/decision` | Modal hạn chế dùng màu và bán kính riêng | Hộp thoại dùng token, có lý do, bằng chứng, booking liên quan và xung đột |
| 11C · `/admin/reviews` | `reports/screens.tsx` | Danh sách, tải thêm, đánh giá nguồn, ảnh, tóm tắt, ẩn/khôi phục/xóa. `/admin/reviews` và `/:id/moderation` | Khó quét trạng thái hiển thị | Nhãn công khai/đã ẩn rõ. Hành động nguy hiểm có xác nhận và lý do |
| 11D · `/admin/bookings` | `bookings/screens.tsx` | Tìm, lọc, sắp xếp, phân trang và mở chi tiết. `/admin/bookings` | Giá lẫn với metadata | Giá căn phải, lọc có trạng thái chọn, hàng xuống dòng theo khung |
| 11D · `/admin/detail/bookings?id=…` | `bookings/screens.tsx` | Snapshot giá/chính sách, giao dịch, hoàn tiền và timeline. `/admin/bookings/:id` | Giá và dòng tiền dồn trong đoạn văn | Căn cột giá và các khoản đã thu/hoàn. Giữ từng khoản và mốc |
| 11D · `/admin/payments` | `payments/monitoring-screens.tsx` | Giao dịch, hoàn tiền, tra soát, lọc, sắp xếp và phân trang. `/admin/payments`, `/summary`, `/admin/refunds` | Tổng hợp bằng dòng chữ, lựa chọn nằm trong thẻ riêng | Cột số tiền và nhóm chuyển chế độ gọn, có trạng thái giao dịch |
| 11D · `/admin/detail/payments?id=…` | `payments/monitoring-screens.tsx` | Lần thanh toán, webhook, hoàn tiền, ngoại lệ và audit. `/admin/payments/:id` | Danh sách lồng khó quét | Nhãn khu vực rõ, dữ liệu và điều hướng chi tiết xếp lại trên mobile |
| 11D · `/admin/detail/refunds?id=…` | `payments/monitoring-screens.tsx` | Bằng chứng, số dư, duyệt/từ chối, gửi hoàn qua cổng mô phỏng, mở lại và audit. `/admin/refunds/:id`, `/decision`, `/dispatch`, `/reopen` | Bằng chứng và tác vụ dùng nhiều kiểu trình bày | Khung, nút và trạng thái nhất quán. Giữ các bước xác nhận |
| 11E · `/admin/analytics` | `analytics/screen.tsx` | Lọc ngày/kỳ/múi giờ, KPI, dòng tiền và định nghĩa. `/admin/analytics` | Biểu đồ ép phần âm về 0 | Thanh theo hai hướng quanh mốc 0, nhãn giá trị và định nghĩa |
| 11E · `/admin/audit` | `audit/screen.tsx` | Lọc người thao tác, hành động, đối tượng, yêu cầu, ngày, phân trang và mở hồ sơ. `/admin/audit-log` | Form dài và mỗi sự kiện một thẻ | Bộ lọc xếp lưới, danh sách thống nhất, có thể chọn nội dung trước/sau và mã truy vết |
| 11E · `/admin/reports` | `reports/screens.tsx` | Tìm, lọc trạng thái/đối tượng và phân trang. `/admin/hotel-reports/queue` | Trạng thái kết quả khó phân biệt | Nhãn semantic, bộ lọc biểu thị lựa chọn |
| 11E · `/admin/detail/reports?id=…` | `reports/screens.tsx` | Bằng chứng, nhận báo cáo, quyết định, phục hồi và lịch sử. `/admin/hotel-reports/queue/:kind/:id` và `/restore` | Nhiều khối thông tin và nút trên mobile | Khung và cỡ chữ theo hệ thống, chi tiết và thao tác đọc theo thứ tự |
| 11F · `/admin/promotions` | `promotions/screens.tsx` | Lọc, sắp xếp, phân trang ưu đãi. `/admin/campaigns`, `/admin/owner-promotions` | Nút tạo nằm trong thẻ thông tin riêng | Nút tạo chuyển lên header, trạng thái voucher rõ |
| 11F · `/admin/voucher[?id=…]` | `promotions/screens.tsx` | Tạo/sửa, ngày hiệu lực, xem trước giá, đổi trạng thái, lượt dùng và audit. `/admin/campaigns/*`. Biến thể `id=owner:…` chỉ đọc từ `/admin/owner-promotions/:id` | Form dọc dài, điều khiển ngày dùng kiểu riêng | Nhóm trường co theo thiết bị, lỗi trực tiếp, về danh sách từ header và giữ bước xác nhận |

## Kiểm tra trực tiếp

1. Chạy API và Expo Web với PostgreSQL thử nghiệm. Dùng Admin seed đủ quyền để mở tổng quan, làm mới, đi từ KPI đến hàng chờ và mở nhật ký.
2. Trong Người dùng, mở bộ lọc, đổi vai trò, sắp xếp và mở một tài khoản. Mở xác nhận khóa hoặc đình chỉ. Thử lý do trống và hủy hộp thoại. Dùng Admin giới hạn để kiểm tra thông báo thiếu quyền.
3. Mở hồ sơ xác minh và hồ sơ chỗ ở từ hàng chờ. Kiểm tra trạng thái tài liệu, phiên bản, bộ lọc và nút về danh sách. Mở xác nhận từ chối chỗ ở, kiểm tra lý do và hủy.
4. Đổi giữa Giao dịch, Hoàn tiền và Cần tra soát. So số tiền và mở đúng hồ sơ. Kiểm tra việc xử lý hoàn qua cổng mô phỏng.
5. Đổi kỳ và múi giờ trong Phân tích, kiểm tra mốc 0 của dòng tiền âm và nhập ngày sai. Đổi bộ lọc trong Nhật ký và Báo cáo, mở hồ sơ liên kết để đối chiếu.
6. Trong Ưu đãi, mở form tạo và lưu với trường trống. Mở mã đã tạo để xem ngày, ngân sách, lượt dùng và xác nhận thay đổi trạng thái. Thu hẹp cửa sổ để thử nhóm nút và menu Admin.

## Phạm vi bàn giao

Các màn dùng lại `shared/ui.tsx` cho header, panel, hàng dữ liệu và nút. Màn cảnh báo AI kế thừa giao diện của các component dùng chung, còn việc thiết kế lại hàng đợi và màn điều tra thuộc đợt AI. API, quyền, định tuyến, dữ liệu và phép tính giữ theo các luồng hiện có. Ảnh Chrome trước/sau lưu trên máy trong `%TEMP%/booking-admin-11-captures`.

Dự án có quản trị chỗ ở và phòng. Kiểm kê chưa thấy tuyến tour, cấu hình hệ thống tổng quát, danh mục hay trung tâm thông báo Admin riêng. Thiết bị iOS/Android thật và cổng thanh toán thật chưa được kiểm thử.
