# Audit UI/UX toàn hệ thống

Baseline ngày 10/12/2026 trên commit `845ce3d`. Đọc cây route, dispatcher, imports, UI state, hợp đồng API và quyền. **Quan sát** dưới đây đến từ ảnh Chrome/Web hoặc source. **Rủi ro** là các điểm cần kiểm thử trước khi đổi giao diện. Chưa có giao diện sau redesign.

## Phạm vi

| Không gian | Đích đã kiểm kê | Trọng tâm |
| --- | ---: | --- |
| Auth, khởi động và demo địa chỉ | 15 | Intro, đăng nhập, OTP/reset, setup, điều hướng phiên, legacy/demo |
| Customer | 95 | Khám phá/lịch sử 10, tìm kiếm 14, khách sạn/phòng 9, booking 19, tương tác 14, AI 11, tài khoản 8 |
| Hồ sơ và chuyển Partner | 4 | Điểm vào, form, tình trạng và chuyển vai trò |
| Partner | 48 | Tab, khách sạn, phòng, giá, tồn kho, booking, khách, báo cáo và AI |
| Admin | 23 | Tổng quan, 13 section, 9 detail |
| **Tổng** | **175** | Trên **26 route file** với **5 route động**, cộng **8 layout** |

[Kiểm kê 14 trường theo màn hình](SCREEN_INVENTORY.md) có registry 26 shared components và chỉ mục 102 file TSX chứa state hoặc overlay. [Hợp đồng nghiệp vụ](FUNCTIONAL_BASELINE.md) có quyền và dữ liệu cần giữ.

## Phát hiện theo mức ưu tiên

| ID | Mức | Điểm quan sát và vị trí | Tác động và đề xuất |
| --- | --- | --- | --- |
| A01 | P0 | Booking chi tiết dàn thành chuỗi card gần như đồng cấp. Tổng tiền, tình trạng, quy định hủy, nhắc lịch và thời tiết nằm rải theo chiều dọc. Ảnh 09 và `LiveBookingFlow.tsx`. | Tạo nhịp ưu tiên cho booking status, số tiền phải trả và hành động đang hợp lệ. Rà soát QR, hủy, refund, invoice và planner để giữ điều kiện hiện hành. |
| A02 | P0 | Quyết định nhạy cảm nằm trong nhiều form/modal khác nhau như `AdminConfirmModal`, detail Admin và Owner Stay. Source cho thấy các mẫu đang gửi, nút nguy hiểm, lỗi và lý do chưa đồng nhất giữa feature. | Chuẩn hóa nội dung xác nhận theo hành động và record ID. Test màn thiếu quyền, lỗi server, double click và audit. Chưa quan sát lỗi mất quyền hay sai giao dịch trên baseline. |
| A03 | P0 | Gold trên kem chỉ đạt 2,29:1, muted trên kem đạt 4,48:1 với palette đã duyệt. `MASTER_RULES.md` có các cặp màu. | Chốt token chữ, focus và border theo ngữ cảnh trước khi dùng rộng. Thông tin trạng thái phải có chữ, icon hoặc hình dạng hỗ trợ. |
| A04 | P1 | Web desktop Customer/Partner vẫn hiển thị cột khoảng 520 px, tab dài bị ellipsis. Ảnh 06 và 10, `traveler/ui.tsx`, `owner-ui.tsx`, hai Tabs layout. | Giữ luồng mobile và mở bề rộng web theo workspace. Kiểm tra tab label ở VI/EN và ở mức zoom 200%. |
| A05 | P1 | Customer Home dùng CTA tím sáng, nền lavender, sparkle, overline xanh và nhiều chip ngang. Ảnh 05–06, `HomeScreen.tsx` và `traveler/theme.ts`. | Dùng ảnh chỗ ở thật làm điểm nhấn, ưu tiên ô tìm theo điểm đến. Giữ điểm vào Smart Search và câu gợi ý ở cấp phù hợp. Thẻ “khách sạn trong CSDL” là cách diễn đạt kỹ thuật có thể chuyển sang “chỗ ở”. |
| A06 | P1 | Các primitive phân tán qua `traveler/ui.tsx`, `owner-ui.tsx`, `admin/shared/ui.tsx`, `admin/dashboard/components.tsx`. Quét thấy **86 file TSX feature** có literal hex hoặc dạng `style={{…}}`. | Hợp nhất token trước, rồi đồng bộ các mẫu form/nút/state. Inline animation and geometry được đánh giá riêng. Audit đếm dấu hiệu source, số này không tương đương số lỗi. |
| A07 | P1 | Partner dashboard xếp nhiều CTA full-width trước nội dung báo cáo và tác vụ. Các mục có cùng trọng lượng. Ảnh 10, `OwnerDashboardScreen.tsx`. | Sắp nhóm việc cần làm, phím tắt và phân tích theo tần suất sử dụng, giữ filter khách sạn/ngày và mọi tác vụ đang hoạt động. |
| A08 | P1 | Auth desktop dùng cùng khung hẹp, ô đăng nhập đã được điền giá trị mặc định từ profile local. `AuthScreens.tsx`, `store.ts` và ảnh 02 đã che trường input. | Phân biệt ví dụ minh họa và dữ liệu phiên, rà lại autofill, lỗi tại field và vị trí CTA. Việc thay đổi giá trị mặc định cần được xử lý như hành vi UX trong batch Auth. |
| A09 | P1 | Admin desktop đã sử dụng tốt sidebar và cột dữ liệu. Ảnh 12 cho thấy KPI trống, chữ viết tắt và bộ đếm “00” dùng cách trình bày riêng. Mobile có drawer và card list, ảnh 13 có hai tiêu đề liên tiếp. | Giữ cấu trúc desktop. Chuẩn số, label, status và bảng/card responsive. Kiểm tra focus drawer, data nhiều cột và màn trống. |
| A10 | P1 | `DisplayPreferencesScreen.tsx` và `english-labels.ts` áp dụng bản dịch cho một số nhãn, còn nội dung nghiệp vụ và label ghép chuỗi rải ở nhiều nơi. | Audit vi/en theo từng màn, định dạng số và độ dài chữ, giữ tỷ giá tham khảo và currency gốc. |
| A11 | P1 | Thẻ Travel Planner thật nằm trong booking, các route AI cục bộ cùng tên và Owner review insights kiểu SparseDesignScreen còn tồn tại. `AiScreens.tsx`, `LiveBookingFlow.tsx`, `OwnerScreenRouter.tsx`. | Giữ deep link và phân biệt rõ xuất xứ kế hoạch, mức chắc chắn, fallback, dữ liệu hiện có. Đối chiếu UI hiện tại của từng AI trước redesign. |
| A12 | P2 | Dấu glyph, emoji, icon SVG và các kiểu nút/chip cùng xuất hiện. Typography Inter tải theo nhiều layout. Mẫu card có radius và mật độ khác nhau. | Giữ asset có nghĩa, đồng bộ icon size, stroke, khoảng đệm, focus và typography. Đặt Playfair đúng điểm nhấn đã duyệt, Be Vietnam Pro cho nội dung và số liệu. |
| A13 | P2 | Hàng ngang trên mobile cắt mép danh mục ở trang chủ và các màn phụ có nhiều nhánh điều khiển. Native camera, location, bàn phím và gesture chưa có bằng chứng trực tiếp trong đợt này. | Giữ tín hiệu cuộn, kiểm tra thứ tự đọc và vùng chạm. Test tại 320/390 px và thiết bị thật. |

P0 là công việc phải kiểm chứng trước khi triển khai batch có tác động, gồm việc bảo toàn nghiệp vụ nhạy cảm và độ tương phản. P1 cải thiện luồng chính và khả năng đọc. P2 là polish và mở rộng kiểm thử. Việc quét source chưa cho thấy đủ bằng chứng để khẳng định mọi màn có gradient, glow hay animation dư. Ghi từng trường hợp cụ thể khi render batch có liên quan.

## Ảnh nền từ bản đang chạy

Chrome headless, kích thước CSS 390×844 và 1440×960. Expo Web export được phục vụ tại localhost cùng Nest API, PostgreSQL/PostGIS/pgvector và Redis riêng cho audit. Các vai trò đăng nhập qua API thật với tài khoản seed. Ảnh form đăng nhập che nội dung input.

| Nhóm | Ảnh |
| --- | --- |
| Public | [Splash mobile](baseline/01-splash-mobile.png), [Login desktop](baseline/02-login-desktop.png) |
| Guest bị chặn | [Partner → Login mobile](baseline/03-owner-guard-guest.png), [Admin → Login desktop](baseline/04-admin-guard-guest.png) |
| Customer | [Home mobile](baseline/05-customer-home-mobile.png), [Home desktop](baseline/06-customer-home-desktop.png), [Search mobile](baseline/07-customer-search-mobile.png), [Booking list mobile](baseline/08-customer-bookings-mobile.png), [Booking detail mobile](baseline/09-customer-booking-detail.png) |
| Partner | [Dashboard desktop](baseline/10-partner-dashboard-desktop.png), [Khách sạn mobile](baseline/11-partner-hotels-mobile.png) |
| Admin | [Dashboard desktop](baseline/12-admin-dashboard-desktop.png), [Người dùng mobile](baseline/13-admin-users-mobile.png) |

## Giới hạn

Baseline ảnh bao phủ 13 tình huống đại diện. Các đích còn lại được lập từ source. Tương tác modal sâu, đọc màn hình, tab/focus từng điều khiển, zoom 200%, layout tablet, native iOS/Android, camera, vị trí, push và hành vi bàn phím chưa được xác minh toàn bộ. Provider AI trả phí, e-mail thật và thanh toán thật nằm ngoài phép thử local. Ma trận hồi quy xác định điều kiện cần để kiểm tra các nhánh này.
