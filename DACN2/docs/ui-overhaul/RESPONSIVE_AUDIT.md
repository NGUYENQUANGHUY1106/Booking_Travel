# Phase 11 · Audit responsive và tương tác

Audit ngày 11/12/2026, xác minh lại ngày 13/12/2026 · Nhánh `refactor/luxury-travel-responsive-a11y`.

## Phương pháp

- Kiểm kê theo từng mã trong [SCREEN_INVENTORY.md](SCREEN_INVENTORY.md), gồm tuyến trực tiếp, alias, tuyến dẫn hướng và biến thể có tham số. Chrome qua Playwright mở bản Expo Web và đổi viewport ở 320, 375, 390, 768, 1024, 1280, 1440 và 1920 CSS px. Chiều cao ma trận là 844 CSS px. Kiểm tra tương tác dùng thêm chiều cao 700 và 900 CSS px.
- Dùng API NestJS và PostgreSQL thử nghiệm với dữ liệu seed, đăng nhập qua giao diện bằng tài khoản Khách hàng, Chủ khách sạn và Admin. Các màn công khai dùng phiên sạch. Tuyến chi tiết dùng mã khách sạn, phòng, booking, hội thoại, cảnh báo, voucher và hồ sơ đã có trong môi trường kiểm thử.
- Đo chiều rộng tài liệu, nội dung chữ bị cắt và tọa độ điều khiển. Dải điểm đến, lịch hoặc nhóm thẻ cuộn ngang trong vùng giới hạn được đọc theo hành vi của vùng cuộn. Kiểm tra thủ công các trạng thái và thành phần được nêu dưới đây. Lượt đo trên web ở kích thước mobile vẫn dùng Chrome, vì vậy trải nghiệm native cần kiểm tra riêng.
- Ảnh và log JSON nằm trong thư mục tạm của máy. Tên hồ sơ `booking-ui-phase11-shots` và `booking-ui-phase11-{before,final}.json`.

**Ma trận** · 1408 phép đo trên 176 mục. Trước sửa có 12 tổ hợp bị tràn hoặc cắt, sau sửa còn 0. Kiểm thử tương tác đạt 16/16 kịch bản.

## Before/After

| Màn hình | Trước | Sau |
| --- | --- | --- |
| Chi tiết khách sạn và các tuyến dùng chung thẻ phòng · UI-040/041/042/044 | Cột giá và số phòng chiếm hết chiều ngang, nút **Chọn ngày** nằm ngoài mép thẻ. Ở 320 px, giá bị cắt trong khi tài liệu vẫn rộng đúng viewport. | Cột giá tự xuống dòng, nút có chiều cao từ design token và hiển thị trong thẻ. Các thao tác chọn ngày và sửa khách ở phần lưu trú cũng có vùng bấm riêng. |
| Danh sách phòng · UI-047 | Link sửa ngày và sửa số khách có chiều cao 16 px trong lần kiểm tra ở 390 px. | Hai thao tác có vùng bấm theo chuẩn compact của dự án, giữ footer chọn ngày/đặt phòng. |
| Cột tên và giá trị | Nội dung dài trong hàng dùng chung có thể chèn vào nhãn bên cạnh. | Cột nhãn và giá trị có giới hạn riêng và xuống dòng theo chiều ngang có sẵn. |
| Điều hướng Admin và menu dùng chung | Tiêu đề dài ở header Admin bị cắt một dòng, menu dùng chung không có vùng cuộn riêng cho danh sách dài. | Tiêu đề được xuống dòng, danh sách menu cuộn độc lập. Kiểm tra đổi cỡ màn hình khi đang ở Admin và quay lại bằng Escape. |
| Chủ khách sạn · lịch phòng và bảng giá | Ô đệm lịch giá là nút vô hiệu hóa rỗng, ô ngày không diễn đạt được thông tin hiển thị và không thông báo trạng thái đã chọn. | Ô đệm là phần trình bày. Ô ngày có ngày, số phòng hoặc giá thực tế, ô được chọn có trạng thái rõ ràng. |

## Kiểm tra theo nhóm tương tác

| Nhóm | Kịch bản cần đọc cùng ma trận |
| --- | --- |
| Xác thực | Tab qua đăng nhập 320 px. Nhập chuỗi tiếng Việt dài vào email rồi chuyển focus. Bao phủ render các tuyến onboarding, OTP, khôi phục và thiết lập hồ sơ. |
| Khách hàng | Điều hướng mobile/desktop, chi tiết phòng/khách sạn, lọc giá bằng trường nhập, sắp xếp, panel lọc phòng, footer chọn ngày và lỗi/trạng thái tải. |
| Chủ khách sạn | Bộ chọn kỳ, lịch phòng, lịch giá, các trạng thái của dự báo, thao tác đóng hộp thoại bằng bàn phím. |
| Admin | Drawer ở 320 px và sidebar ở desktop, danh sách người dùng, trạng thái lỗi và tải lại, bố cục cảnh báo AI và dữ liệu cập nhật trực tiếp. |
| Hình ảnh và đồ thị | Đối chiếu khung ảnh khách sạn/điểm đến và biểu đồ Admin/Partner ở mobile và desktop khi seed có dữ liệu. Các URL ảnh lỗi bên ngoài và bản đồ native cần điều kiện riêng. |
| Dữ liệu dài | Email tiếng Việt dài trong form và chuỗi giá rất dài trong DOM thẻ phòng thử nghiệm. Chuỗi giá dùng để kiểm tra reflow trong Chrome, không được ghi vào dữ liệu nghiệp vụ. |

## Phạm vi chưa xác minh trọn luồng

- Mỗi dòng đo màn hình ở trạng thái truy cập được với dữ liệu thử nghiệm. Alias, màn chuyển hướng và trạng thái chờ điều kiện chỉ bao phủ nội dung đã render. Booking đang diễn ra, đặt phòng thành công, chuyển khoản chờ xử lý, đối soát và hoàn tiền có các tổ hợp nghiệp vụ riêng.
- Chưa chạy cử chỉ, bàn phím ảo, safe area, điều hướng bản đồ, camera QR và push trên thiết bị iOS/Android thật. Chưa test trình đọc màn hình NVDA, VoiceOver hoặc TalkBack bằng tai nghe.
- Môi trường thử nghiệm sử dụng giới hạn provider sẵn có, nên các trạng thái có kết quả AI trực tiếp, ảnh từ lưu trữ ngoài, email OTP mới và giao dịch qua cổng thanh toán cần cấu hình của từng tích hợp.

## Ma trận viewport theo mã màn hình

- `✓` nghĩa là Chromium render được và phép đo không phát hiện tràn tài liệu hoặc điều khiển bị cắt. Đây là kết quả reflow tại điểm đo.
- `!` ghi nhận tràn/cắt trong phép đo. `—` cho biết chưa có phép đo ở kích thước đó. Chú thích nêu tuyến chuyển hướng hoặc biến thể trạng thái nếu ứng dụng tự chọn.

| Mã | Route | 320 | 375 | 390 | 768 | 1024 | 1280 | 1440 | 1920 | Ghi nhận |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UI-001 | `/` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Dẫn hướng qua /auth/splash |
| UI-002 | `/auth/admin-demo` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Admin demo có cờ kiểm thử |
| UI-003 | `/auth/forgot` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-004 | `/auth/location-permission` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-005 | `/auth/login` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-006 | `/auth/onboarding` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-007 | `/auth/otp` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Bước xác thực, gửi email ngoài ma trận |
| UI-008 | `/auth/preferences-setup` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-009 | `/auth/profile-setup` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-010 | `/auth/register` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-011 | `/auth/reset` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Bước xác thực, gửi email ngoài ma trận |
| UI-012 | `/auth/role-entry` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-013 | `/auth/splash` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Dẫn hướng qua /auth/splash |
| UI-014 | `/auth/welcome` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-015 | `/address-demo` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-016 | `/user` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-017 | `/user/screen/global-loading` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Trạng thái tải |
| UI-018 | `/user/screen/home-loading` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Trạng thái tải |
| UI-019 | `/user/screen/home-no-location` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-020 | `/user/screen/home-offline` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Trạng thái ngoại tuyến |
| UI-021 | `/user/screen/network-offline` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Trạng thái ngoại tuyến |
| UI-022 | `/user/screen/popular-destinations` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-023 | `/user/screen/price-alerts` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-024 | `/user/screen/recent` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-025 | `/user/screen/travel-history` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-026 | `/user/screen/accommodation` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-027 | `/user/screen/amenities` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-028 | `/user/screen/dates` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-029 | `/user/screen/destination` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-030 | `/user/screen/filters` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-031 | `/user/screen/guests` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-032 | `/user/screen/map` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-033 | `/user/screen/map-preview` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-034 | `/user/screen/nearby` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-035 | `/user/screen/no-results` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-036 | `/user/screen/results` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-037 | `/user/screen/search-entry` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-038 | `/user/screen/sort` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-039 | `/user/search` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-040 | `/user/screen/gallery` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-041 | `/user/screen/hotel-amenities` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-042 | `/user/screen/hotel-detail` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-043 | `/user/screen/nearby-places` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-044 | `/user/screen/policies` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-045 | `/user/screen/report-hotel` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-046 | `/user/screen/room-detail` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-047 | `/user/screen/rooms` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-048 | `/user/screen/sold-out` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-049 | `/user/bookings` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-050 | `/user/screen/booking-confirmation` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Mẫu booking hoặc điều kiện theo phiên thử nghiệm |
| UI-051 | `/user/screen/booking-detail` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-052 | `/user/screen/booking-review` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Mẫu booking hoặc điều kiện theo phiên thử nghiệm |
| UI-053 | `/user/screen/bookings-empty` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-054 | `/user/screen/cancel-booking` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-055 | `/user/screen/guest-info` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Mẫu booking hoặc điều kiện theo phiên thử nghiệm |
| UI-056 | `/user/screen/invoice` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-057 | `/user/screen/my-bookings` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-058 | `/user/screen/payment-confirm` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Mẫu booking hoặc điều kiện theo phiên thử nghiệm |
| UI-059 | `/user/screen/payment-failed` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Mẫu booking hoặc điều kiện theo phiên thử nghiệm |
| UI-060 | `/user/screen/payment-method` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Mẫu booking hoặc điều kiện theo phiên thử nghiệm |
| UI-061 | `/user/screen/payment-processing` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Mẫu booking hoặc điều kiện theo phiên thử nghiệm |
| UI-062 | `/user/screen/payment-success` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Mẫu booking hoặc điều kiện theo phiên thử nghiệm |
| UI-063 | `/user/screen/price-breakdown` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Mẫu booking hoặc điều kiện theo phiên thử nghiệm |
| UI-064 | `/user/screen/qr-ticket` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-065 | `/user/screen/refund-request` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Mẫu booking hoặc điều kiện theo phiên thử nghiệm |
| UI-066 | `/user/screen/special-requests` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Mẫu booking hoặc điều kiện theo phiên thử nghiệm |
| UI-067 | `/user/screen/voucher` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Mẫu booking hoặc điều kiện theo phiên thử nghiệm |
| UI-068 | `/user/messages` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-069 | `/user/screen/chat-attachments` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-070 | `/user/screen/chat-detail` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-071 | `/user/screen/chat-list` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-072 | `/user/screen/compare` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-073 | `/user/screen/edit-review` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-074 | `/user/screen/favorites` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-075 | `/user/screen/my-reviews` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-076 | `/user/screen/notification-preferences` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-077 | `/user/screen/notifications` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-078 | `/user/screen/report-review` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-079 | `/user/screen/review-submitted` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-080 | `/user/screen/wishlist` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-081 | `/user/screen/write-review` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-082 | `/user/screen/ai-compare` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-083 | `/user/screen/ai-history` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-084 | `/user/screen/ai-home` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-085 | `/user/screen/ai-review-summary` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-086 | `/user/screen/ai-search` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-087 | `/user/screen/ai-unavailable` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-088 | `/user/screen/budget-planner` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-089 | `/user/screen/price-insight` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-090 | `/user/screen/smart-packing` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-091 | `/user/screen/travel-plan-result` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-092 | `/user/screen/travel-planner` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-093 | `/user/profile` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-094 | `/user/screen/edit-profile` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-095 | `/user/screen/language-currency` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-096 | `/user/screen/logout-confirm` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-097 | `/user/screen/loyalty` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-098 | `/user/screen/profile` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-099 | `/user/screen/settings` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-100 | `/user/screen/travel-preferences` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-101 | `/owner-application` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-102 | `/owner-application/form` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-103 | `/owner-application/role-switcher` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-104 | `/owner-application/status` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-105 | `/hotel-owner` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-106 | `/hotel-owner/availability` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-107 | `/hotel-owner/bookings` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-108 | `/hotel-owner/hotels` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-109 | `/hotel-owner/messages` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-110 | `/hotel-owner/notification-preferences` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-111 | `/hotel-owner/pricing` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-112 | `/hotel-owner/profile` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-113 | `/hotel-owner/screen/ai-support` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-114 | `/hotel-owner/screen/analytics` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-115 | `/hotel-owner/screen/availability` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-116 | `/hotel-owner/screen/availability-blocked` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-117 | `/hotel-owner/screen/availability-booked` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-118 | `/hotel-owner/screen/become-owner` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-119 | `/hotel-owner/screen/block-room` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-120 | `/hotel-owner/screen/booking-detail` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-121 | `/hotel-owner/screen/chat-detail` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-122 | `/hotel-owner/screen/checkin` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-123 | `/hotel-owner/screen/checkout` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-124 | `/hotel-owner/screen/forecast` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-125 | `/hotel-owner/screen/guest-detail` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-126 | `/hotel-owner/screen/guests` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-127 | `/hotel-owner/screen/hotel-amenities` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-128 | `/hotel-owner/screen/hotel-approved` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-129 | `/hotel-owner/screen/hotel-basic` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-130 | `/hotel-owner/screen/hotel-detail` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-131 | `/hotel-owner/screen/hotel-draft` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-132 | `/hotel-owner/screen/hotel-location` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-133 | `/hotel-owner/screen/hotel-media` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-134 | `/hotel-owner/screen/hotel-pending` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-135 | `/hotel-owner/screen/hotel-rejected` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-136 | `/hotel-owner/screen/hotel-review` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-137 | `/hotel-owner/screen/hotel-suspended` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-138 | `/hotel-owner/screen/owner-empty` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-139 | `/hotel-owner/screen/pricing` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-140 | `/hotel-owner/screen/pricing-ai` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-141 | `/hotel-owner/screen/pricing-ai-confirm` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-142 | `/hotel-owner/screen/promotion-edit` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-143 | `/hotel-owner/screen/promotions` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-144 | `/hotel-owner/screen/qr-checkin` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-145 | `/hotel-owner/screen/revenue` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-146 | `/hotel-owner/screen/review-insights` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-147 | `/hotel-owner/screen/reviews` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-148 | `/hotel-owner/screen/role-switcher` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Alias hoặc màn dùng chung |
| UI-149 | `/hotel-owner/screen/room-edit` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-150 | `/hotel-owner/screen/rooms` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-151 | `/hotel-owner/screen/verification-form` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-152 | `/hotel-owner/screen/verification-status` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-153 | `/admin` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-154 | `/admin/analytics` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-155 | `/admin/audit` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-156 | `/admin/bookings` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-157 | `/admin/detail/bookings?id=<id>` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-158 | `/admin/detail/fraud?id=<id>` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-159 | `/admin/detail/hotel-moderation?id=<id>` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-160 | `/admin/detail/hotels?id=<id>` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-161 | `/admin/detail/owner-verification?id=<id>` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-162 | `/admin/detail/payments?id=<id>` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-163 | `/admin/detail/refunds?id=<id>` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-164 | `/admin/detail/reports?id=<id>` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-165 | `/admin/detail/users?id=<id>` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-166 | `/admin/fraud` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-167 | `/admin/hotel-moderation` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-168 | `/admin/hotels` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-169 | `/admin/owner-verification` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-170 | `/admin/payments` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-171 | `/admin/promotions` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-172 | `/admin/reports` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-173 | `/admin/reviews` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-174 | `/admin/users` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-175 | `/admin/voucher[?id=<id>]` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| UI-176 | `/hotel-owner/notifications` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
