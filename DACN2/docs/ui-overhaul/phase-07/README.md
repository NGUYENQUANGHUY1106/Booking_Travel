# Phase 07 · Đặt phòng và thanh toán

## Kiểm kê luồng thực tế

Booking Travel dùng kỳ lưu trú của khách sạn và kho phòng theo ngày. Route chọn ngày cũng phục vụ tìm kiếm, nên Phase 07 chỉ đổi phần tóm tắt khi có `hotelId`. Danh mục chưa có route đặt tour hoặc đổi lịch sau khi tạo đơn. Trước khi đặt, khách có thể đổi ngày, phòng, số khách và lấy lại báo giá.

API trong bảng có tiền tố `/api`. Các route con ở cột thứ hai nằm dưới `/user/screen/` trừ khi ghi đầy đủ.

| Bước và trạng thái | Route | Source chính | Dữ liệu và hành động hiện có |
| --- | --- | --- | --- |
| Chọn phòng và ngày | `room-detail`, `rooms`, `dates`, `guests`, `sold-out` | `rooms/RoomDetailScreen.tsx`, `rooms/RoomListScreen.tsx`, `SearchScreens.tsx` | `GET /hotels/:id/rooms`, `GET /rooms/:id`, `GET /rooms/:id/availability`. Store giữ ngày, phòng và số khách hiện tại. Backend trả giá từng đêm, sức chứa và khả dụng cho toàn kỳ. |
| Xem lại kỳ lưu trú và báo giá | `booking-review` | `LiveBookingFlow.tsx`, `booking-quote-api.ts` | `POST /bookings/quote`. Hiển thị hạn báo giá, lỗi và yêu cầu xác nhận lại khi giá đổi. |
| Xác nhận khách và yêu cầu đặc biệt | `guest-info`, `special-requests` | `LiveBookingFlow.tsx` | Kiểm tra tên và email, điện thoại tùy chọn, lưu ghi chú. Xác nhận khách gắn với kỳ lưu trú hiện hành. Dữ liệu gửi kèm `POST /bookings`. |
| Kiểm tra chi phí và ưu đãi | `price-breakdown`, `voucher` | `LiveBookingFlow.tsx`, `PriceInsightCard.tsx` | Báo giá trả tiền phòng từng đêm, tổng tiền phòng, thuế, phí, giảm giá, tiền tệ và quy tắc cộng dồn ưu đãi. Áp hoặc bỏ mã đều qua báo giá hiện có. |
| Chọn phương thức và tạo đơn | `payment-method`, `payment-confirm` | `LiveBookingFlow.tsx`, `payment-api.ts` | `GET /payments/methods`, `POST /bookings`. Thanh toán tại chỗ dùng `POST /payments/initialize` cùng khóa idempotency. Cổng mô phỏng dùng `POST /payments/bookings/:id/init` khi được cấu hình. |
| Chờ xác nhận, lỗi, thử lại và kết quả | `payment-processing`, `payment-failed`, `payment-success`, `booking-confirmation` | `LivePaymentScreens.tsx`, `payment-state.ts`, `LiveBookingFlow.tsx` | `GET /payments/:id` và `GET /payments/bookings/:id/latest`. Cổng mô phỏng gửi webhook ký số và máy chủ xác nhận tình trạng đơn. Giữ thời hạn giữ phòng, polling, thử lại và đối soát hiện có. Màn tại chỗ đọc `GET /bookings/:id` trước khi xác nhận. |
| Lịch sử, chi tiết, QR và chứng từ | `/user/bookings`, `my-bookings`, `bookings-empty`, `booking-detail`, `qr-ticket`, `invoice` | `BookingScreens.tsx`, `LiveBookingFlow.tsx`, `LiveBookingConfirmationScreen.tsx`, `BookingInvoiceScreen.tsx` | `GET /bookings`, `GET /bookings/:id`, các endpoint `confirmation`, `invoice`, `invoice/pdf`, `invoice/document` bên dưới booking. Chi tiết tiếp tục dùng quyền hiện có cho nhắc lịch, thời tiết, lập kế hoạch, đánh giá và báo cáo. |
| Hủy và theo dõi hoàn tiền | `cancel-booking`, `refund-request` | `LiveRefundScreens.tsx`, `BookingScreens.tsx` | `GET /bookings/:id/cancellation-preview`, `POST /bookings/:id/cancel`, `GET /refunds`. Hiển thị chính sách lúc đặt, phí hủy, dự kiến hoàn hoặc chờ đối soát. Quyết định, gửi hoàn và callback vẫn do luồng backend hiện có xử lý. |

## So sánh giao diện

| Trước | Sau |
| --- | --- |
| Ba nhãn trạng thái chỉ hiện ở trang xem lại và thiếu bước nhập khách, chi phí. | Bốn bước theo luồng thực tế. Trang chi phí mở từ màn xem lại hoạt động như bản xem trước trước khi xác nhận thông tin khách. |
| Thông tin giá nằm trong vùng cuộn, đơn vị tiền ở tab Đặt phòng dựa trên hàm định dạng mặc định. | Tổng tiền theo báo giá cạnh nút tiếp tục. Các dòng tiền và khoản phí dễ so sánh. Thẻ lịch sử dùng đúng đơn vị tiền của đơn từ API. |
| Lỗi tên và email dùng một thông báo chung cuối form. | Mỗi lỗi ngay dưới trường cần sửa. Nút tiếp tục ở cuối màn, có khoảng đệm an toàn khi thiết bị yêu cầu. |
| Bấm đặt phòng trên tab có thể mở chi tiết theo lựa chọn trước đó. | Các hành động chi tiết, QR và viết đánh giá nhận đúng ID của thẻ đang chọn. Các bộ lọc ở cả hai lối vào lịch sử được giữ lại. |
| Màn xác nhận tại chỗ đọc bản ghi gần nhất trong store, màn thất bại đôi khi đặt tiêu đề trước khi đọc trạng thái. | API xác nhận đơn tại chỗ trước khi hiển thị thành công. Trạng thái chưa xác minh, đang chờ, hết hạn, từ chối và đối soát có thông báo riêng. |
| Các dòng chính sách, phí hủy và khoản hoàn nằm chung trong đoạn chữ. | Số đã thanh toán, phí, số hoàn dự kiến và trạng thái yêu cầu nằm ở vị trí dễ đối chiếu. |

Giao diện dùng token navy, ivory, gold và màu trạng thái hiện có. Playfair Display dành cho tiêu đề và tên khách sạn. Ảnh được dùng nếu API trả ảnh bìa. Fixture của báo giá trong ảnh kiểm tra thiếu ảnh bìa nên thẻ hiển thị thông tin lưu trú trực tiếp. Xem [trước và sau trên mobile](#ảnh-chụp-beforeafter).

## Kiểm thử

Chạy trên Chrome và API local, PostgreSQL và Redis riêng. Giao dịch online dùng `SIMULATOR`. Dữ liệu, URL và khóa callback chỉ phục vụ môi trường kiểm thử. Các màn production căn cứ kết quả API.

- `npm.cmd run build`, lint hai workspace, TypeScript hai workspace và Expo Web export.
- 37 test Traveler và 6 test Design System đạt.
- 447 test API đạt và 6 skip theo cấu hình, gồm 5 test tích hợp hoàn tiền trên PostgreSQL. Suite tạo booking dùng thời gian tham chiếu của fixture, để kịch bản về giá, tồn kho và thay đổi báo giá vẫn kiểm thử đúng khi ngày chạy thay đổi.
- 41 test thuộc 11 suite HTTP E2E đạt. Bao gồm tồn kho, giá theo ngày, ưu đãi, thanh toán, idempotency và webhook, check-in, phân quyền và Price Insight.

### Kiểm tra lại trên app local

1. Mở khách sạn, chọn một hạng phòng, chọn hai ngày tương lai còn phòng. Đối chiếu ngày và số khách ở bước xem lại. Chọn mã không hợp lệ và bỏ mã. Kiểm tra từng đêm, tổng tiền và tiền tệ.
2. Nhập tên một ký tự và email sai, sau đó sửa theo thông báo từng trường. Tới xác nhận thanh toán, kiểm tra tên, email, yêu cầu đặc biệt và giá cuối. Kiểm tra thao tác ở 320, 390 và 1440 px.
3. Với thanh toán tại khách sạn, xem đơn xác nhận, QR, bản tóm tắt và PDF. Mở chi tiết từ Đặt phòng của tôi. Hủy một đặt phòng chưa thu tiền và kiểm tra màn hoàn tiền đang rỗng.
4. Với cổng mô phỏng, kiểm tra trạng thái chờ trước callback. Thử kịch bản từ chối và thanh toán lại giữ cùng booking ID. Sau callback thành công, kiểm tra biên nhận. Hủy đơn đã thanh toán để thấy yêu cầu hoàn và cách lọc lịch sử. Kiểm tra trường hợp webhook lặp, đến muộn hoặc bị từ chối qua test E2E hiện có.
5. Với hoàn tiền, test PostgreSQL hiện có chạy từ hủy, phê duyệt, gửi yêu cầu đến xác nhận hoặc từ chối của cổng. Trên app, mở màn theo dõi để xem dữ liệu API tương ứng.

## Ảnh chụp Before/After

| Màn hình | Trước | Sau |
| --- | --- | --- |
| Xem lại đặt phòng · 390 px | `before-review-mobile.png` | `after-review-mobile.png` |
| Phương thức thanh toán · 1440 px | `before-payment-desktop.png` | `after-payment-desktop.png` |
| Lỗi nhập thông tin khách · 320 px | | `after-guest-validation-320.png` |
| Chi tiết phí · 320 px | | `after-breakdown-320.png` |
| Xác nhận thanh toán tại khách sạn · 390 px | | `after-booking-confirmed-mobile.png` |
| Trạng thái chờ thanh toán · 390 px | | `after-payment-pending-mobile.png` |
| Thanh toán được API xác nhận · 390 px | | `after-payment-success-mobile.png` |
| Lịch sử đặt phòng · 390 px | `before-history-mobile.png` | `after-history-mobile.png` |
| Theo dõi hoàn tiền · 390 px | | `after-refund-mobile.png` |

### Kết quả trên Chrome

Kịch bản tại khách sạn đi từ chọn kỳ lưu trú, kiểm thử mã sai và lỗi form đến tạo đơn, xác nhận QR, chứng từ PDF và hủy chưa thanh toán. Kịch bản cổng mô phỏng xác minh trạng thái chờ, mở thẳng hai URL kết quả, nhận callback từ chối, thử lại đúng booking, nhận callback thành công, xem biên nhận và hủy đã thanh toán. Đã kiểm tra bộ lọc lịch sử ở hai lối vào và mở đúng đơn từ thẻ trên tab Đặt phòng. Khi API lịch sử mất kết nối, nút Thử lại tải được dữ liệu sau khi kết nối phục hồi. Khách chưa đăng nhập thấy yêu cầu đăng nhập khi mở luồng báo giá. Radio phương thức có thể lấy focus và đổi giá trị với sự kiện phím Space trên Web. Chưa kiểm tra trình đọc màn hình hoặc thiết bị iOS/Android thật.
