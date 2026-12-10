# Kế hoạch triển khai theo batch

Checkpoint đang ở **audit có tài liệu**. Những mục dưới đây là kế hoạch để giao theo batch. Số đích và ID lấy từ [kiểm kê](SCREEN_INVENTORY.md). Hai loại phạm vi bổ sung là primitives dùng chung và kiểm thử tích hợp.

| Batch | Số đích | Phạm vi và đầu ra | Phụ thuộc và điều kiện nghiệm thu |
| --- | ---: | --- | --- |
| B0 · Nền tảng | 0 | Token màu, spacing, type, font Việt, icon, button, field, card, status, focus, dialog và các pattern trạng thái | Kiểm tra tương phản/vi-en, tương thích shared UI giữa các role, thử hai khổ web và native. |
| B1 · Auth và địa chỉ | 15 | Root, intro, role entry, login, register, OTP/reset và address demo | B0. Test role redirect, nhập lỗi, OTP resend, back, nhập bằng bàn phím và quyền vị trí. |
| B2 · Khám phá và tìm kiếm | 24 | Home Customer, lịch sử/theo dõi, search, dates/guests, filters, map và offline | B0. Giữ điều kiện và bộ lọc khi đi/về, search deep links, map và retry. |
| B3 · Chỗ ở và phòng | 9 | Hotel detail, room, gallery, amenities, policies, places và report | B2. Giữ hotelId/roomId/ngày, quyền report, ảnh thiếu và bố cục sticky CTA. |
| B4 · Booking | 19 | Quote, guest, voucher, checkout, QR/hủy/hoàn tiền/hóa đơn, booking detail | B3. Xác minh price, idempotency, state và permission trước khi merge. |
| B5 · Hồ sơ và tương tác | 22 | Account, locale/tỷ giá, favorites, compare, chat, notifications, reviews | B0. Bảo toàn account isolation, upload/realtime, review ownership và unread. |
| B6 · AI và hành trình | 11 | Entry, chat/search, compare, review summary, planner, budget/packing, price insight và history | B2–B5 theo điểm tích hợp. Phân biệt nguồn, trạng thái fallback, lưu dữ liệu theo consent. |
| B7 · Hồ sơ và tài sản Partner | 25 | Đăng ký, chuyển vai trò, dashboard shell, hotel, phòng, wizard và media | B0–B1. Giữ verification, sở hữu, draft, ảnh, wizard, moderation và alias. |
| B8 · Kho, giá, khuyến mãi Partner | 11 | Lịch phòng, khóa, giá theo ngày/mùa, AI gợi ý giá, promotion | B7. Test chọn lại phòng/ngày, xác nhận và ràng buộc quy tắc. |
| B9 · Vận hành Partner | 16 | Bookings, khách, QR, check-in/out, chat, review, forecast, analytics, AI support và thông báo | B4, B5, B7. Test phân vai, số liệu và truy cập tài nguyên. |
| B10 · Hàng đợi và quản trị Admin | 18 | Users, xác minh, moderation, hotel, booking, payment/refund, reports, promotions | B0, B7 theo luồng liên vai. Test permission, record detail, confirmation, lý do và audit. |
| B11 · Giám sát Admin | 5 | Dashboard, analytics, audit, fraud list/detail | B10. Test số liệu, trạng thái empty, lọc ngày, phân trang và bằng chứng. |
| B12 · Kiểm thử tích hợp | 0 | Route crawl, snapshots, cross-role, keyboard, native, localization, tải/rỗng/lỗi | B1–B11. Đối chiếu baseline và chốt các rủi ro còn lại trước khi phát hành. |

## Trình tự thực hiện khi được giao batch

1. Chốt các Screen ID và nhánh tích hợp, lấy lại ảnh trước ở màn có thay đổi và chuẩn bị dữ liệu cho trạng thái khó kích hoạt.
2. Chạy lần lượt các pass Unslop với palette đã duyệt. Xác định component nào được chỉnh một lần tại nơi sở hữu, component nào có variant riêng theo vai trò.
3. Rà soát contract của mỗi hành động so với [baseline](FUNCTIONAL_BASELINE.md), kiểm thử theo [ma trận](REGRESSION_TEST_MATRIX.md).
4. Ghi bằng chứng và lỗi tồn tại vào [tracker](PROGRESS_TRACKER.md). Rà soát trước khi chuyển tiếp.
