# Hành vi và hợp đồng trước redesign

## Kiến trúc

| Lớp | Hiện trạng | Hợp đồng |
| --- | --- | --- |
| Frontend | Expo 58, React Native 0.88, React 19, Expo Router và React Native Web | `apps/booking-travel-app/src/app` là cây định tuyến. Giữ tabs, stack, tham số, deep links và hành vi back. |
| Styling | `StyleSheet.create`, inline React Native, SVG và Inter. Có token Traveler, Owner và Admin | Phủ token dần, bảo toàn Platform.select, safe-area và keyboard behavior. |
| Trạng thái | Zustand persisted cho session và luồng Traveler, React Query cho server/cache | Giữ scope query theo user, invalidation, trạng thái request, hydration, token refresh, đổi tài khoản. |
| Giao tiếp | Axios client chung, Socket.IO cho chat và sự kiện realtime hiện có | Endpoint, payload, retry và trạng thái kết nối giữ nguyên. |
| Server | NestJS, Prisma, PostgreSQL/PostGIS/pgvector, Redis/BullMQ | Server giữ quyền quyết định giá, kho, ngày, quyền và trạng thái đặt phòng. |

## Vai trò và quyền

| Nhóm | Route/UI | Điểm phải giữ |
| --- | --- | --- |
| Guest | `/auth/*`, tìm kiếm, khách sạn công khai, một số thao tác guest | `/` phân luồng sau hydrate. Customer shell cho phép guest; hành động bảo vệ phải yêu cầu phiên như hiện có. |
| USER | `/user/*`, một phần `/owner-application/*` | Quyền trả lời theo tài khoản, ownership booking/review/chat, sync cài đặt theo user. |
| HOTEL_OWNER | `/hotel-owner/*`, trạng thái xác minh và chuyển lại không gian Customer | Layout kiểm tra phiên và verification, chuyển về login/trạng thái khi phù hợp. API kiểm tra ownership khách sạn, phòng, khách và booking. Trường hợp dùng Customer mode giữ quyền thực tế hiện hành. |
| ADMIN | `/admin/*` | Layout chặn theo role/phiên. Mỗi API kiểm tra permission và phạm vi tác vụ. `/auth/admin-demo` phụ thuộc cờ môi trường; kiểm tra cả khi tắt. |

Các permission được tìm thấy trong decorators gồm `USER_MANAGEMENT` cho người dùng, `HOTEL_REVIEW` cho nhóm duyệt khách sạn/chủ khách sạn và kiểm duyệt, `BOOKING_SUPPORT` cho booking/payment/refund, analytics/audit/fraud ở các controller liên quan, và `PROMOTION_MANAGEMENT` cho voucher và ưu đãi. Đối chiếu decorator của từng API ở batch triển khai. Việc hiện/ẩn mục trong menu chỉ là hành vi trình bày; server kiểm tra role, permission và ownership. Hai ảnh guard guest cho thấy web chuyển về đăng nhập trước khi render Partner/Admin.

## Luồng nghiệp vụ cần bảo toàn

| Phân hệ | Hành vi bắt buộc | Điểm đối chiếu |
| --- | --- | --- |
| Xác thực và onboarding | Đăng nhập qua email/điện thoại, đăng ký, OTP, gửi lại, quên/reset, refresh/logout và đích theo role | AuthScreens, AuthController, root route, Owner và Admin layout. |
| Khám phá, hotel và tìm kiếm | Điểm đến, khách/ngày, lọc/sắp xếp/phân trang, map, nearby, gallery, giá/phòng khả dụng và review công khai | `/hotels`, rooms, address catalog. Giữ ID gần đây và bộ lọc khi quay lại. |
| Đặt phòng | Quote, hạn, voucher, khách, trạng thái giữ, QR, check-in/out, nhắc lịch, hủy, hoàn tiền và biên nhận | `/bookings`, payments/refunds. Giá gốc được server tính và lưu. Giữ idempotency và hiệu lực quote. |
| Tiền hiển thị và locale | Hỗ trợ VI/EN theo phạm vi code, VND/USD tham khảo, fallback giá gốc, tài khoản tách biệt | `/users/me/display-preferences`, `/users/display-rate`. Không đổi currency hoặc tổng checkout. |
| Tương tác | Wishlist/favorite/compare, chat/realtime/asset, thông báo, review/ảnh/hữu ích/báo cáo | `/wishlists`, `/conversations`, `/notifications`, `/reviews`, `/content-reports`. Chỉ thành viên xem hội thoại và attachment. |
| AI cho Customer | Assistant, Smart Search, Match Score, cá nhân hóa, so sánh, tóm tắt review, price insight, lịch sử/consent, thời tiết và planner theo booking | `/ai/*`, `/bookings/:id/weather`. Giữ nhãn phân biệt AI, nguồn và fallback cơ bản. |
| Partner onboarding và lưu trú | Nháp hồ sơ, xem xét/duyệt, tạo và quản lý chỗ ở/phòng, vị trí/ảnh/tiện nghi, gửi duyệt | `/owner-applications`, `/owner/hotels`, media, địa chỉ. Giữ luồng sửa lại và ID đích. |
| Partner vận hành | Lịch và khóa, giá theo ngày/mùa, gợi ý giá, ưu đãi, khách, QR/check-in/out, chat/review, analytics, forecast, AI support | `/owner/hotels/*`, `/owner/bookings`, `/owner/analytics`, `/owner/forecast`. Giữ đối tượng, ngày, trạng thái, override có chủ đích. |
| Admin | Dashboard, user management, xác minh, duyệt và quản lý khách sạn, booking, payment/refund, review/report, voucher, analytics, audit, fraud | `/admin/*`, `/hotels/*` cho tác vụ moderation hiện có. Giữ lý do, bằng chứng, quyết định và audit. |
| Ngoài sidebar và legacy | Address demo, Admin demo có cờ, fallback ID, alias trạng thái, công cụ itinerary cục bộ và Owner review insights dạng SparseDesignScreen | Duy trì reachability theo điều kiện hiện tại. Route cũ `travel-planner` riêng biệt với thẻ AI Travel Planner thật trong booking. |

## Nhánh UI cần tái hiện

- Tải lần đầu, refresh có dữ liệu cũ, rỗng bình thường, không tìm thấy, hết quyền và lỗi mạng có thao tác phù hợp.
- Form sạch, touched/invalid, đang gửi, thành công, thành công một phần và lỗi server. Lưu draft hoặc giữ input theo hiện trạng.
- Khi đổi role hoặc hồ sơ đang thẩm định, giữ vị trí hợp lệ, quyền và dữ liệu đúng tài khoản.
- Đặt phòng xem lại quote hết hạn, thanh toán chờ/xác nhận/thất bại, đặt lại, đã hủy và hoàn tiền. Tổng tiền và đơn vị gốc phải đối chiếu được tại bước xác nhận.
- Overlay mở/đóng qua nút, back hoặc bàn phím theo nền tảng, lỗi ảnh, camera/vị trí bị từ chối và kết nối chat gián đoạn.
