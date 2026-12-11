# Batch 10A–10E · Partner Workspace

## Phạm vi và hướng thiết kế

Sản phẩm là bàn làm việc cho chủ khách sạn quản lý kỳ lưu trú, phòng và doanh thu. Giao diện điềm tĩnh, dễ đọc và ưu tiên tác vụ theo ca. Bố cục lấy nhịp từ bảng phòng, sổ giao ca và báo cáo thu chi. Biểu đồ dùng số liệu thật để làm điểm nhấn. Gold đánh dấu nhóm việc trong ngày, bước hiện hành và các chỉ số cần chú ý. Be Vietnam Pro, navy, ivory và nền trắng dùng token Luxury Travel đã duyệt.

Batch **10B** đã audit route, sản phẩm Partner, controller và Prisma. Chức năng tour, dịch vụ tour, lịch khởi hành và tồn kho tour chưa hiện diện trong dự án. Các màn **khách sạn, hạng phòng và lịch phòng** hiện có nằm trong **10E**. Travel Planner trong booking là công cụ lập lịch trình cho khách.

| Batch | Nhóm màn và API hiện hành | Nghiệp vụ được đối chiếu |
| --- | --- | --- |
| 10A · Dashboard | `GET /owner/dashboard`, `GET /owner/dashboard/hotels`, `GET /owner/analytics`, `/owner/forecast` | Phạm vi hotel/date, dashboard kỳ trước, check-in/out hôm nay, danh sách khách sạn phân trang, lọc hạng phòng và lịch sử/số thực tế của bản dự báo. |
| 10C · Booking và khách | `/owner/bookings`, `/owner/guests`, `/conversations` | Search debounce, cursor và tab trạng thái, phạm vi khách, note nội bộ, QR/mã, đối chiếu nhận/trả phòng, ghi nhận thu tại chỗ và bàn giao. Các mutation giữ guard và idempotency của API. |
| 10D · Tài chính và vận hành giá | `GET /owner/analytics`, lịch giá và ưu đãi có sẵn dưới `/owner/hotels/*` | Đã thu, hoàn và thu ròng theo kỳ giao dịch, giá trị đặt theo nguồn hiện có. Giữ preview trước ghi, quy tắc độ ưu tiên, version, override nhiều ngày, loại mã, ngày ở, kích hoạt/tạm dừng/kết thúc và phân trang. Bảng giao dịch/đối soát từng khoản nằm ở Admin. |
| 10E · Hồ sơ và phần còn lại | `/owner-applications`, `/owner/hotels`, `/rooms`, `/notifications`, `/reviews/owner`, `/conversations` và endpoint AI hỗ trợ | Tạo/sửa/xóa nháp trong quyền, ảnh bìa và sắp ảnh, hồ sơ và quy tắc hoàn, trạng thái phòng, kho/khóa, notification toggle/đã đọc, quyền phản hồi review và realtime chat. |

Mã trong bảng dưới đây trỏ tới [Screen Inventory](../SCREEN_INVENTORY.md), nơi ghi route, tệp nguồn, điều kiện quyền và rủi ro theo từng màn. Mục UI-176 bổ sung route thông báo Partner đã có. Các nhánh Customer và Admin trong component dùng chung tiếp tục dùng view tương ứng của vai trò.

## Audit và Before/After theo màn

| ID | Màn hình | Batch | Trước | Sau |
| --- | --- | --- | --- | --- |
| UI-101 | Giới thiệu đối tác | 10E | Intro quyền nộp hồ sơ và nút bắt đầu có sẵn | Khung hồ sơ gọn, CTA vào đúng hồ sơ |
| UI-102 | Form xác minh đối tác | 10E | Form, tệp giấy tờ và validation sẵn có | Khung form thống nhất, giữ draft và upload |
| UI-103 | Chuyển vai trò Customer/Partner | 10E | Chọn vai trò theo quyền và trạng thái hồ sơ | Nhóm thao tác theo kết quả xác minh |
| UI-104 | Trạng thái hồ sơ đối tác | 10E | Theo dõi trạng thái và lý do xử lý | Đọc trạng thái theo khung Partner |
| UI-105 | Tổng quan đối tác | 10A | CTA dàn dọc trước báo cáo, giá trị chưa hỗ trợ chiếm một KPI | Bộ lọc phạm vi/kỳ, KPI và việc trong ngày đứng trước phím tắt |
| UI-106 | Lịch phòng | 10E | Lịch tháng, kho, filter khách sạn/phòng | Lịch bảy cột, token trạng thái và modal cùng nhịp |
| UI-107 | Booking của khách sạn | 10C | Toàn bộ kết quả xếp thẻ và lọc rời | Bộ lọc chung, bảng desktop và thẻ mobile |
| UI-108 | Chỗ ở của tôi | 10E | Mỗi chỗ ở có nhiều panel ngang hàng | Thông tin, trạng thái, ảnh thật và nút mở booking trên cùng mục chỗ ở |
| UI-109 | Hộp thư đối tác | 10E | Danh sách chat dùng khung Customer | Khung Partner, dấu chưa đọc và điều hướng đã có |
| UI-110 | Thông báo Partner | 10E | Tùy chọn thông báo dùng layout Customer | Khung Partner cho các công tắc đang dùng |
| UI-111 | Giá phòng | 10D | Lịch giá dễ rớt cột ở màn hẹp | Lịch đủ bảy cột, phân biệt giá chuẩn, giá theo quy tắc, khóa bán |
| UI-112 | Tài khoản đối tác | 10E | Trạng thái xác minh trình bày như liên kết | Thông tin tài khoản, đích xem xác minh và thao tác phiên tách rõ |
| UI-113 | Hỗ trợ khách bằng AI | 10E | Các giá trị nguồn và cấu hình AI khó đối chiếu | Dòng nhãn–giá trị, trường câu hỏi và hành động thử lại |
| UI-114 | Phân tích Partner | 10A | KPI theo cột dài, bảng giá trị chưa nhất quán | KPI co giãn, lọc theo kỳ, thanh có nhãn và giá trị gốc |
| UI-115 | Lịch phòng | 10E | Alias lịch phòng | Đồng bộ UI-106, giữ deep link |
| UI-116 | Lịch phòng bị khóa | 10E | Trạng thái và lý do khóa trên cùng nền xanh | Màu warning theo nghĩa, giữ sửa/xóa và điều kiện hiện có |
| UI-117 | Lịch phòng đã đặt | 10E | Thẻ booking trên lịch dùng màu tách riêng | Màu thông tin và nhóm chi tiết ngày, giữ link đặt phòng |
| UI-118 | Trở thành chủ khách sạn | 10E | Nhánh intro legacy | Khung Partner và CTA nguyên luồng |
| UI-119 | Khóa phòng | 10E | Sheet chọn phạm vi và lý do bị trải ngang desktop | Giới hạn bề rộng, giữ xem trước/hủy/lưu và lỗi |
| UI-120 | Chi tiết booking Partner | 10C | Liên hệ trước mã, tổng và trạng thái | Trạng thái, mã và tổng trước chi tiết; liên hệ gắn với người đặt |
| UI-121 | Chat với khách | 10E | Khung chat dùng chung với Customer | Khung Partner và đích quay lại hộp thư, giữ socket, attachment và AI |
| UI-122 | Nhận phòng | 10C | Các dòng đối chiếu gộp trong chữ | Tách mốc nhận/trả, mã và tổng, giữ xác minh |
| UI-123 | Trả phòng | 10C | Số tiền và checklist cùng cấp | Trạng thái, khoản thu và điều kiện trả phòng theo từng mục |
| UI-124 | Dự báo doanh thu và công suất | 10A | Điều khiển kỳ và biểu đồ chưa thống nhất token | Bộ lọc rõ, thanh ước lượng và số VND có nhãn, giữ lịch sử dự báo |
| UI-125 | Chi tiết khách | 10C | Thông tin khách và các booking trên chuỗi panel dài | Khung Partner rõ khách đang xem và những lượt lưu trú |
| UI-126 | Danh sách khách | 10C | Lọc và tìm kiếm đứng rời phía trên từng thẻ | Gom bộ lọc, kết quả và nút theo khách |
| UI-127 | Tiện nghi chỗ ở | 10E | Bước chọn tiện nghi có tiêu đề cạnh data | Cùng chỉ báo bước, giữ danh mục/chọn/lưu |
| UI-128 | Chỗ ở – đã duyệt | 10E | Biến thể hồ sơ đã duyệt | Trạng thái cạnh thông tin chỗ ở, giữ điều kiện sửa |
| UI-129 | Thông tin cơ bản | 10E | Nhiều trường hồ sơ cùng cấp | Khung form và chỉ báo bước, giữ tạo/sửa nháp |
| UI-130 | Chi tiết chỗ ở | 10E | Chi tiết hồ sơ và trạng thái trải nhiều vùng | Bố cục Partner, thành phần ảnh, checklist và link nghiệp vụ |
| UI-131 | Chỗ ở – bản nháp | 10E | Alias bản nháp | Cùng khung chi tiết, giữ khả năng sửa/gửi/xóa nháp |
| UI-132 | Vị trí chỗ ở | 10E | Địa chỉ và vị trí nằm trong wizard | Nền form và bước hiện hành, giữ catalog và map |
| UI-133 | Media chỗ ở | 10E | Sắp ảnh, ảnh bìa và upload trong nhiều card | Giữ gallery thực tế, áp khung wizard theo bước |
| UI-134 | Chỗ ở – chờ duyệt | 10E | Alias đang chờ duyệt | Giữ trạng thái và ràng buộc thao tác |
| UI-135 | Chỗ ở – bị từ chối | 10E | Alias bị từ chối | Lý do ở gần hồ sơ, giữ sửa lại và gửi lại |
| UI-136 | Xem lại hồ sơ | 10E | Checklist gửi duyệt là màn riêng | Khung và tiến trình đồng nhất, giữ thiếu điều kiện và lỗi |
| UI-137 | Chỗ ở – đình chỉ | 10E | Alias đình chỉ | Giữ cách trình bày lý do và quyền hiện có |
| UI-138 | Chưa có khách sạn | 10E | Màn rỗng chỗ ở legacy | Khung thông tin và CTA tạo chỗ ở |
| UI-139 | Giá phòng | 10D | Alias lịch giá | Cùng lịch bảy cột, giữ URL và trạng thái |
| UI-140 | AI gợi ý giá | 10D | Màu lỗi/cảnh báo rải trong màn sinh gợi ý | Màu theo nghiệp vụ và font số, giữ nguồn và nút |
| UI-141 | AI xác nhận giá | 10D | Alias xác nhận chỉnh giá AI | Cùng kiểu xác nhận, giữ ngày và version |
| UI-142 | Chỉnh khuyến mãi | 10D | Form ngày/phòng dày trên mobile | Trường ngày co giãn, xem trước và thông báo theo validation hiện có |
| UI-143 | Khuyến mãi | 10D | Lọc và hành động ưu đãi sử dụng style riêng | Viền chọn rõ, modal xác nhận gọn, giữ trang/trạng thái |
| UI-144 | Quét QR | 10C | Tóm tắt booking và xác minh QR thiên về đoạn chữ | Dòng đối chiếu, checkbox và điều kiện xử lý rõ |
| UI-145 | Doanh thu | 10D | Giá trị thu/hoàn/ròng chen trong dòng chú thích | Ba số liệu riêng cùng kỳ và biểu đồ theo ngày giao dịch |
| UI-146 | Phân tích đánh giá AI | 10E | Deep link phân tích review chỉ có tiêu đề | Điểm vào phần tóm tắt thật trong Đánh giá và phản hồi |
| UI-147 | Đánh giá chỗ ở | 10E | Chip lọc thiếu trạng thái chọn, điểm đánh giá khó quét | Lọc có trạng thái, điểm thành dòng dữ liệu, giữ phân trang và reply |
| UI-148 | Chuyển vai trò | 10E | Alias chuyển vai trò legacy | Cùng khung Partner, nhánh minh họa có nhãn |
| UI-149 | Chỉnh sửa hạng phòng | 10E | Form hạng phòng dài nhiều nhóm | Khung wizard thống nhất, giữ validation và media |
| UI-150 | Hạng phòng Partner | 10E | Hạng phòng và CTA dàn dọc | Lưới thẻ desktop, giá và thông tin vận hành cạnh hành động |
| UI-151 | Form xác minh | 10E | Form xác minh legacy dùng dữ liệu minh họa | Nhãn minh họa và hướng dẫn đúng phạm vi |
| UI-152 | Trạng thái xác minh | 10E | Trạng thái xác minh legacy | Giữ kịch bản minh họa và đường về tổng quan |
| UI-176 | Trung tâm thông báo Partner | 10E | Feed đối tác trước đây dùng layout Customer | Tách cập nhật hoạt động và xác minh trong khung Partner |

## File triển khai

- **10A và báo cáo 10D** · `dashboard/DashboardFilters.tsx`, `DashboardPanels.tsx`, `styles.ts`, `screens/OwnerDashboardScreen.tsx`, `OwnerAnalyticsScreens.tsx` và `OwnerForecastScreen.tsx`.
- **10C** · `screens/OwnerBookingScreens.tsx`, `OwnerGuestScreens.tsx` và `OwnerStayScreens.tsx`.
- **10D giá và ưu đãi** · `screens/OwnerPricingScreen.tsx`, `OwnerPricingAiScreen.tsx`, `OwnerPromotionsScreen.tsx` và cấu hình tab trong `app/hotel-owner/(tabs)/_layout.tsx`.
- **10E** · `components/owner-ui.tsx`, `hotels/OwnerHotelProfileScreens.tsx`, `OwnerHotelRoomsScreen.tsx`, `wizard-ui.tsx`, `screens/OwnerInventoryScreen.tsx`, `OwnerInsightsScreens.tsx`, `OwnerOnboardingScreens.tsx`, `OwnerAiSupportScreen.tsx`, `OwnerScreenRouter.tsx`. Khung theo vai trò được áp dụng ở `features/chat/ConversationListScreen.tsx`, `ConversationScreen.tsx`, `features/notifications/NotificationPreferencesScreen.tsx`, `features/traveler/SocialScreens.tsx` và `app/hotel-owner/notifications.tsx`. Các tệp không ghi rõ đường dẫn thuộc `features/hotel-owner/`.

## Kiểm thử tự động

| Hạng mục | Kết quả |
| --- | --- |
| Nest build, Expo Web export, ESLint và TypeScript | Đạt cho bản thực hiện |
| Owner Dashboard, Design System và Traveler | 49 test đạt |
| API trên PostgreSQL/Redis riêng | 447 test đạt, 6 test skip theo cấu hình |
| HTTP E2E Partner trên PostgreSQL | 56 test đạt trong 11 suite, gồm quyền, xác minh, hồ sơ khách sạn, kiểm soát kho, giá, nhận/trả phòng và AI support |
| Dữ liệu test hồ sơ | Dùng danh mục tỉnh/phường mẫu trong DB riêng. Áp dụng timeout 30 giây của gate hiện có cho kịch bản upload và duyệt nhiều bước. |

### Cách test trên app

1. Đăng nhập bằng tài khoản chủ khách sạn đã xác minh. Trong **Tổng quan**, chọn một khách sạn và một kỳ hợp lệ. Nhập ngày không tồn tại để thấy lỗi. Trở về kỳ hôm nay, kiểm tra KPI, việc nhận/trả hôm nay và biểu đồ dòng tiền.
2. Mở **Đặt phòng**, thử lọc theo khách sạn, trạng thái và ngày nhận. Tìm một mã có thật rồi so mã trong chi tiết. Chọn booking đủ điều kiện để thử ghi chú, nhận/trả phòng và xác nhận thu tại chỗ trên cơ sở dữ liệu test.
3. Từ **Cập nhật giá**, mở lịch, chọn phòng và khoảng ngày. Mở phần xem trước giá, kiểm tra các ngày chịu thay đổi rồi đóng. Vào **Ưu đãi**, xem trang danh sách, lọc trạng thái và thử form tạo/chỉnh sửa.
4. Mở **Khách sạn**, xem thông tin trạng thái, phòng và lịch phòng. Mở **Tài khoản**, kiểm tra trạng thái xác minh, thông báo, cài đặt, chat và review. Trường hợp review insight mở đúng màn có tóm tắt khi dữ liệu sẵn sàng.

## Ảnh trước và sau

| Màn | Trước | Sau |
| --- | --- | --- |
| Tổng quan desktop | [Ảnh](before-a-dashboard.png) | [Ảnh](after-a-dashboard.png) |
| Tổng quan mobile · 390 px | [Ảnh](before-a-mobile.png) | [Ảnh](after-a-mobile.png) |
| Phân tích khách sạn | [Ảnh](before-a-analytics.png) | [Ảnh](after-a-analytics.png) |
| Dự báo | [Ảnh](before-a-forecast.png) | [Ảnh](after-a-forecast.png) |
| Danh sách booking | [Ảnh](before-c-bookings.png) | [Ảnh](after-c-bookings.png) |
| Danh sách khách | [Ảnh](before-c-guests.png) | [Ảnh](after-c-guests.png) |
| Chi tiết booking · 390 px | | [Ảnh](after-c-booking-detail-mobile.png) |
| Doanh thu | [Ảnh](before-d-revenue.png) | [Ảnh](after-d-revenue.png) |
| Lịch giá · 320 px | | [Ảnh](after-d-pricing-mobile.png) |
| Chỗ ở | [Ảnh](before-e-hotels.png) | [Ảnh](after-e-hotels.png) |
| Lịch phòng | [Ảnh](before-e-inventory.png) | [Ảnh](after-e-inventory.png) |
| Hồ sơ Partner | [Ảnh](before-e-profile.png) | [Ảnh](after-e-profile.png) |
| Đánh giá | [Ảnh](before-e-reviews.png) | [Ảnh](after-e-reviews.png) |
| Cài đặt thông báo | | [Ảnh](after-e-prefs.png) |
| Hộp thư Partner | | [Ảnh](after-e-messages.png) |

## Kết quả trên Chrome

- **10A** · lọc khách sạn, nhập sai ngày, trở về hôm nay, đổi kỳ phân tích, thử kỳ dự báo ngắn và tải lại sau lỗi mạng.
- **10C** · tìm mã không có kết quả và mã có thật, mở đúng ID, lưu ghi chú vào DB riêng, xem danh sách khách và vào màn xác minh QR/mã.
- **10D** · xem doanh thu và đổi kỳ, mở lịch giá từ nút **Cập nhật giá**, mở/đóng hộp thoại chỉnh giá và vào form tạo ưu đãi. Đã sửa cấu hình tab ẩn để URL lịch giá hoạt động trong khi thanh tab vẫn hiển thị năm mục.
- **10E** · xem khách sạn, lịch phòng, hồ sơ, tùy chọn thông báo, hộp thư, review và lối vào phần tóm tắt review thật. Kiểm tra chuyển tới đăng nhập khi vào route Partner bằng phiên guest.

Màn mobile đã xem ở 320 và 390 px, desktop ở 1440 px. QA trình đọc màn hình, camera và thư viện ảnh trên thiết bị thật còn lại. Browser smoke tập trung vào lối vào, màn hình và thao tác an toàn trên DB test. Các bài HTTP E2E bao phủ quyền, xác minh, quản lý tồn kho và những thay đổi dữ liệu nghiệp vụ có ràng buộc.
