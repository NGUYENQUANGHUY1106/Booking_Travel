# Tiến độ UI/UX overhaul

| Mốc | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Audit static | Hoàn tất | 26 route file, 8 layout, 175 đích, 26 shared components theo quy ước đếm, chỉ mục source/state |
| Audit runtime đại diện | Hoàn tất | 13 ảnh Chrome với dữ liệu seed qua API và kiểm tra redirect guest |
| Build/test baseline | Hoàn tất | Bảng bên dưới |
| B0 · Design System | Đã triển khai nền tảng | Token, font, shared UI, showcase và kiểm tra độ tương phản |
| Phase 03 · Shared Component Redesign | Đã triển khai | Component inventory và kiểm tra tương tác Chrome |
| Phase 04 · Global Layout & Navigation | Đã triển khai | Shell và điều hướng ba vai trò |
| Phase 07 · Booking & Payment | Đã cập nhật UI | Luồng local từ ngày/phòng đến hủy, hoàn tiền và kiểm thử sandbox |
| Batch 08A–08D · Customer | Đã cập nhật UI | 66 đích và ảnh trước/sau, xem kết quả kiểm thử bên dưới |
| Batch 10A–10E · Partner | Đã triển khai 10A, 10C–10E · 10B đã audit | Kiểm thử Partner sandbox, 53 đích Partner và onboarding |
| Redesign các màn hình | Chờ giao từng batch | Phase 02 tập trung vào nền tảng và các component dùng chung |

## Build và test baseline

Ngày 10/12/2026, commit `845ce3d`. Nest API và Expo/Web chạy với cấu hình audit riêng. Chạy bộ DB gate trên Compose project `booking-ui-audit` (PostgreSQL 15439, Redis 16389). Fixture được seed để tái hiện hành vi mà không dùng dữ liệu tài khoản thật.

| Lệnh / hạng mục | Kết quả |
| --- | --- |
| `npm.cmd run build` | Nest build thành công |
| `npm.cmd run lint` | Backend ESLint và Expo lint đạt |
| `npm.cmd run typecheck` | Backend và mobile TypeScript đạt |
| Expo export `--platform web` | Thành công, phục vụ tại localhost để chụp ảnh |
| `npm.cmd run test` | 93 suites đạt, 442 test đạt, 11 test skip theo cấu hình |
| `npm.cmd run test:traveler --workspace @booking-travel/mobile` | 37 đạt, 0 lỗi |
| `npm.cmd run test:owner-dashboard --workspace @booking-travel/mobile` | 6 đạt, 0 lỗi |
| `npm.cmd run test:admin --workspace @booking-travel/mobile` | 6 đạt, 0 lỗi |
| `node --env-file=.env.example scripts/tk08-db-gates.cjs` | 90 migration và seed đạt, 33 suites/111 ca HTTP PostgreSQL đạt, 3 ca pgvector đạt |
| Chrome guest, Customer, Partner, Admin | 13/13 capture đúng dấu hiệu màn hình đã định. Hai URL bảo vệ chuyển về login khi guest |

Trong DB gate, log có cảnh báo/failure thử nghiệm từ fraud scheduler, payment expiry và fixture embedding rate limit. Gate trả exit 0 và không có ca fail. Nguyên nhân chi tiết của log scheduler chưa được triage trong scope UI audit.

## Khi lấy ảnh để so sánh

- Ảnh baseline ở `baseline/` và có danh sách theo vai trò trong [UI_UX_AUDIT.md](UI_UX_AUDIT.md).
- Chụp cùng kích thước 390×844 và 1440×960, vai trò, locale và fixture khi tái kiểm. `BT-DEMO-001` là booking được chọn để chụp chi tiết.
- Ưu tiên bổ sung ảnh cho 320px, tablet và zoom 200%, trạng thái overlay mở, lỗi/rỗng/tải, native iOS/Android, bàn phím, camera, vị trí, push notification và VoiceOver/TalkBack. Hai kích cỡ web hiện tại không thay thế native QA.
- Trước khi triển khai từng batch, ghi trạng thái test chưa có bằng chứng. Không suy ra ảnh màn hình đạt đồng nghĩa mọi chức năng trong màn đã được thao tác.

## Hồ sơ bàn giao

- [MASTER_RULES.md](MASTER_RULES.md) · hướng và ràng buộc.
- [UI_UX_AUDIT.md](UI_UX_AUDIT.md) · bằng chứng và phát hiện.
- [SCREEN_INVENTORY.md](SCREEN_INVENTORY.md) · tuyến, màn hình, component và state.
- [FUNCTIONAL_BASELINE.md](FUNCTIONAL_BASELINE.md) · hợp đồng nghiệp vụ, role và quyền.
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) · batch và điều kiện nghiệm thu.
- [REGRESSION_TEST_MATRIX.md](REGRESSION_TEST_MATRIX.md) · ca kiểm tra và giới hạn baseline.

## Phase 02 · Luxury Travel Global Design System

Ngày 10/12/2026, nhánh `refactor/luxury-travel-ui` trên baseline `845ce3d`. B0 đã tích hợp token toàn cục, theme cho ba vai trò, hai họ font, trạng thái điều khiển, focus, chart và risk. Chi tiết nằm ở [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). Route dành cho môi trường phát triển là `/design-system`. Số route/screen trong kiểm kê Phase 01 vẫn là số đo baseline của sản phẩm.

| Kiểm tra Phase 02 | Kết quả |
| --- | --- |
| Nest build, lint và TypeScript | Đạt |
| Backend tests | 93 suites đạt, 442 test đạt, 11 skip theo cấu hình |
| Frontend tests | Customer 37, Partner 6, Admin 6, Design System 4. Tổng 53 đạt |
| Expo export | Web, Android và iOS đạt. Bản web production chuyển đường dẫn showcase về màn hình khởi động |
| Chrome Dev | Font hiển thị đúng, focus qua Tab, lỗi trường, chip đổi trạng thái, thay viewport, Home Customer, đăng nhập và guest guard Partner/Admin |
| Ảnh showcase | [390 × 844](phase-02/showcase-390.png), [1440 × 960](phase-02/showcase-1440.png) |

Ảnh ở `baseline/` vẫn là ảnh trước Phase 02. Kiểm tra trực tiếp 320, 390 và 1440 px chỉ áp dụng cho showcase. QA trên điện thoại thật, VoiceOver/TalkBack, zoom 200% và các luồng nghiệp vụ đăng nhập theo từng vai trò thuộc những vòng kiểm tra tiếp theo. Các màn legacy có style literal hoặc dùng font hệ thống vẫn cần được chuẩn hoá theo batch. Phase 02 dùng theme sáng theo cấu hình hiện tại.

## Phase 03 · Shared Component Redesign

Ngày 10/12/2026, nhánh `refactor/luxury-travel-shared-components` từ baseline `845ce3d` cùng working tree Phase 02. [COMPONENT_INVENTORY.md](COMPONENT_INVENTORY.md) ghi 73 export component trong các module kiểm tra, 37 có từ hai tệp gọi JSX trực tiếp trở lên và danh sách nơi gọi phân giải được. Các nhóm dùng chung đã được nâng cấp theo phạm vi component.

| Batch | Kiểm tra |
| --- | --- |
| Actions và form | Mobile TypeScript đạt. Chrome kiểm tra focus ô nhập, thông báo lỗi, chip, tìm địa phương không dấu và nhận callback chọn |
| Data display, feedback và UI states | Customer 37 test đạt, Admin 6 test đạt, Design System 4 test đạt. Chrome kiểm tra layout showcase ở 320, 390, 1440 px |
| Overlay và filter | Partner 6 test đạt. Chrome kiểm tra lý do bắt buộc, Escape, focus trở về nút mở và callback xác nhận |
| Kiểm tra tích hợp | Nest build, lint, TypeScript và Expo export Web/Android/iOS đạt. Backend 442 test đạt, 11 skip theo cấu hình. Tổng frontend 53 test đạt |

### Before/After

- Trước Phase 03 · [390 px](phase-02/showcase-390.png), [1440 px](phase-02/showcase-1440.png).
- Sau Phase 03 · [390 px](phase-03/showcase-390.png), [1440 px](phase-03/showcase-1440.png), [modal xác nhận với lỗi validation](phase-03/confirm-validation-1440.png).

File thay đổi tập trung ở `src/components/control.tsx`, `src/app/design-system.tsx` và các module định nghĩa ghi trong kiểm kê. Phiên bản component giữ các export, props, callbacks và nguồn dữ liệu. Điểm thay đổi có thể nhìn thấy gồm focus, semantic colors, hiển thị lỗi và tìm kiếm địa danh không dấu. Kiểm tra runtime hiện bao phủ showcase đại diện, chưa chạy từng consumer đăng nhập thật, màn có overlay hệ điều hành, VoiceOver/TalkBack và thiết bị iOS/Android. Global Layout vẫn nằm ngoài phase này.

## Phase 04 · Global Layout & Navigation Redesign

Ngày 10/12/2026, nhánh `refactor/luxury-travel-navigation` từ `845ce3d` với thay đổi Phase 02–03 trong working tree.

| Vai trò | Trước | Sau |
| --- | --- | --- |
| Customer | Thanh tab đáy và container 520 px cả trên web rộng. Thông báo và tài khoản nằm trên Home | Header ngang desktop dùng lại navigator 5 tab và thêm điểm vào thông báo, menu tài khoản. Mobile giữ 5 tab đáy. Container đọc tối đa 760 px, khám phá tối đa 1120 px và lưới khách sạn theo viewport. Breadcrumb và footer dùng dữ liệu, action và callback hiện có |
| Partner | Năm tab đáy, dashboard và scaffold 520 px. Cài đặt thông báo là một thao tác trên dashboard | Sidebar desktop giữ 5 mục, chia sẻ registry với các tab mobile. Topbar dẫn tới trung tâm thông báo dùng lại và menu cài đặt/tài khoản. Active workspace theo route con. Dashboard, header, breadcrumb và container cùng thích ứng workspace |
| Admin | Sidebar desktop và drawer mobile dựng danh mục riêng, mục chủ động dựa theo pathname | Hai kích thước dùng chung 12 mục theo nhóm. Vạch gold dành cho mục đang chọn. Email, đăng xuất, badge và điểm vào Cảnh báo AI giữ dữ liệu hiện có. Topbar và breadcrumb chỉ dùng tiêu đề/đích đã tồn tại. Global search chưa có sẵn; tìm kiếm bản ghi vẫn ở các phân hệ |

### Route và quyền

- Customer giữ `/user`, `/user/search`, `/user/bookings`, `/user/messages`, `/user/profile` và các route động dưới `/user/screen`. Quick search dùng callback hiện có. Menu hồ sơ trỏ về hồ sơ và cài đặt thông báo có sẵn.
- Partner giữ `/hotel-owner`, `/hotel-owner/hotels`, `/hotel-owner/bookings`, `/hotel-owner/messages`, `/hotel-owner/profile` và các route deep link. Route mới `/hotel-owner/notifications` nằm dưới guard Partner và render trung tâm thông báo đang dùng. Route ẩn `pricing` giữ cấu hình `href: null` trên tab.
- Admin giữ 12 đích trong registry và hàm liên kết route chi tiết về mục quản lý. Drawer đóng bằng nút, nền ngoài, Escape hoặc Back từ Modal. Session, kiểm tra quyền backend, logout và hành động đánh dấu đã đọc tiếp tục dùng logic hiện hành.

### Before/After

| Vai trò | Trước · Desktop | Sau · Desktop | Sau · Mobile |
| --- | --- | --- | --- |
| Customer | [1440 px](phase-04/before-traveler.png) | [1440 px](phase-04/after-traveler.png) | [390 px](phase-04/mobile-traveler.png) |
| Partner | [1440 px](phase-04/before-owner.png) | [1440 px](phase-04/after-owner.png) | [390 px](phase-04/mobile-owner.png) |
| Admin | [1440 px](phase-04/before-admin.png) | [1440 px](phase-04/after-admin.png) | [390 px, drawer](phase-04/mobile-admin-menu.png) |

Ảnh được chụp trên Expo Web bằng tài khoản seed và PostgreSQL/Redis kiểm thử riêng. Khác biệt về dữ liệu trong ảnh có thể đến từ thời điểm tải. Kiểm thử runtime dùng Chrome với viewport desktop và mobile. Cần thiết bị thật để xác minh gesture, safe area, notification push và VoiceOver/TalkBack.

### Kết quả kiểm thử

| Hạng mục | Kết quả |
| --- | --- |
| Chrome với tài khoản seed | Mở đủ 22 đích điều hướng ở 1440 px và 390 px. Kiểm tra menu tài khoản Customer/Partner, active route chi tiết, Escape trong drawer Admin, đăng xuất Partner/Admin và chuyển về đăng nhập khi khách mở route bảo vệ |
| Thông báo Customer và Partner | Mở thông báo từ giao diện, chuyển tới danh sách đặt phòng theo deep link, xác nhận API trả `readAt` cho cả hai tài khoản |
| Responsive | Chrome kiểm tra thêm Home Customer ở 320 px, không tràn ngang |
| Frontend tests | 55 đạt, gồm 37 Customer, 6 Partner, 6 Admin và 6 Design System/Navigation |
| Backend tests | 442 đạt, 11 skip theo cấu hình, 0 fail |
| Build và kiểm tra tĩnh | Nest build, Expo export Web/Android/iOS, lint và TypeScript đạt |

## Phase 05 · Authentication UI/UX Redesign

Ngày 10/12/2026, nhánh `refactor/luxury-travel-auth` từ `307863f`.

- Đăng nhập, đăng ký, xác minh email bằng OTP, quên và đặt lại mật khẩu dùng chung `AuthFrame`. Desktop có ảnh du lịch từ assets của dự án. Mobile dùng form một cột có safe area và vùng cuộn.
- Form đặt lỗi kiểm tra dữ liệu cạnh trường tương ứng, giữ thông báo từ API gần nút gửi và hiển thị trạng thái chờ trong lúc xử lý. Điều khiển hiện mật khẩu và focus bàn phím dùng token hiện có.
- Onboarding, chọn vai trò, chào mừng, thiết lập hồ sơ, sở thích, quyền vị trí và đăng nhập Admin demo cũng dùng bố cục mới.
- Điều hướng theo role, guards, xử lý phiên, refresh, API và điều kiện validation tiếp tục dùng luồng hiện tại. Xác minh email bằng OTP đảm nhiệm kích hoạt tài khoản. Kho mã hiện chưa có nhà cung cấp đăng nhập xã hội hoặc trang hết phiên riêng.

| Kiểm tra | Kết quả |
| --- | --- |
| Expo Web + NestJS + PostgreSQL/Redis kiểm thử | Đăng ký, kiểm tra điều khoản, OTP sai định dạng, gửi lại và xác minh OTP, sai mật khẩu, đặt lại mật khẩu và đăng nhập lại. Xác minh cả luồng đăng ký Chủ khách sạn tới hồ sơ đăng ký |
| Vai trò và quản lý phiên | User, Chủ khách sạn và Admin chuyển đúng trang. Đã đăng nhập bằng email và số điện thoại. Khách chưa xác thực được đưa về đăng nhập. Phiên test có access token không còn hợp lệ được làm mới. Khi refresh cũng không hợp lệ, app xóa phiên và quay về đăng nhập |
| Admin demo | Kiểm tra cả khi bật và tắt cờ. Khi bật, thông tin sai hiện lỗi và thông tin mẫu hợp lệ mở Admin |
| Responsive và bàn phím | Chrome ở 1440, 390 và 320 px. Đã kiểm tra Tab, focus ring, hiện/ẩn mật khẩu, không tràn ngang trang đăng nhập ở 320 px |
| Kiểm tra tự động | 55 bài kiểm thử frontend và 62 bài kiểm thử backend nhóm auth đạt. Lint, TypeScript và Expo export Web/Android/iOS đạt |
| Phạm vi xác minh | OTP lấy từ terminal của backend kiểm thử. Chưa kiểm thử email thật, VoiceOver/TalkBack và thao tác trên iOS/Android thật |

Ảnh kiểm thử trên Chrome ghi lại giao diện đăng nhập trước và sau ở desktop và mobile, cùng trạng thái lỗi đặt lại mật khẩu. Các tệp ảnh tạm đã được dọn khỏi workspace.

## Batch 08A–08D · Giao diện Customer

Ngày 11/12/2026, nhánh `refactor/luxury-travel-customer` trên `307863f`, trùng `origin/develop` khi bắt đầu. Giữ các thay đổi Phase 05 đang làm trong working tree. Phạm vi và API theo [kiểm kê route](SCREEN_INVENTORY.md#phạm-vi-triển-khai-batch-08a08d).

| Batch | Audit trước | Thay đổi giao diện |
| --- | --- | --- |
| 08A · Discovery · 22 đích | Banner AI tím bão hòa chiếm nhiều diện tích, chip xanh rời theme, thẻ và ảnh chưa theo cùng nhịp. Nhãn bộ lọc điểm đến mô tả các điều kiện cố định. | Hero Playfair với ảnh bờ biển từ assets của dự án, điều khiển tìm kiếm có viền focus, nhóm AI dùng token semantic, lưới kết quả trên desktop và nhãn bộ lọc dựa vào trạng thái đang dùng. Trang kết quả giữ API phân trang hiện tại. |
| 08B · Trải nghiệm lưu trú · 8 đích | Gallery dùng chiều rộng cửa sổ cho preview, các khối nội dung và CTA giãn toàn màn hình. Ngày, giá và ảnh thiếu phân cấp. | Preview đo theo khung ảnh, mở ảnh toàn màn hình tiếp tục dùng chiều rộng cửa sổ. Nội dung có bề rộng đọc phù hợp, giá và ngày lưu trú dễ quét, lịch trình thật sau booking có đường mốc theo ngày. |
| 08C · Customer Account · 13 đích | Hồ sơ và các nhóm điều hướng có cùng cấp thị giác. Danh sách wishlist có thể hiển thị trạng thái rỗng khi tải khách sạn thất bại. | Tiêu đề nhóm, thẻ nhận diện tài khoản, hộp đăng xuất giới hạn bề rộng. Wishlist hiển thị lỗi và thử lại khi API khách sạn lỗi. Lịch sử, thông tin cá nhân và tùy chọn giữ các điều khiển hiện có. |
| 08D · Support & Engagement · 23 đích | Thông báo đã đọc và chưa đọc gần giống nhau. Khung AI, ô chat và hộp review dùng spacing/màu rời theme. | Bổ sung dấu và nhãn chưa đọc. Tiêu đề, focus ô chat, semantic color và hộp review nhất quán hơn. Giữ luồng hội thoại, cài đặt, review, báo cáo và fallback AI. |

Dùng lưới 4 px và các primitive `TravelerScaffold`, `ControlPressable`, `Card`, `Chip`, `Field`, `ValidationMessage` và `EmptyState`. Dùng cùng icon có sẵn, giữ bố cục tĩnh và chuyển động gallery/modal hiện hành. Nhãn trạng thái đi kèm màu. Các thay đổi hiển thị trong component chia sẻ với Partner chỉ áp dụng cho tuyến Customer.

Ảnh kiểm thử tạm của Home, Search, chi tiết khách sạn, hồ sơ, thông báo và trợ lý AI đã được dọn khỏi workspace. Các thay đổi trước và sau được mô tả trong bảng audit phía trên.

### Kiểm thử

| Kiểm tra | Kết quả |
| --- | --- |
| Route trên Chrome | 66/66 đích render ở 390 px với fixture trên NestJS và PostgreSQL kiểm thử. Các route tương thích có thể dùng chung màn hình. |
| Luồng đại diện | Chọn ngày và khách, áp dụng/xóa bộ lọc, chuyển sắp xếp, phân trang 1 → 2 → 1 với phản hồi PostgreSQL và giới hạn 1 kết quả ở trình kiểm thử, mở/đóng ảnh, mở hồ sơ, xem lịch sử, tạo/xóa wishlist, mở thông báo và tuyến AI. Kiểm tra tràn ngang trang kết quả và chi tiết khách sạn ở 320 px. Viền focus 2 px trên ô tìm nhanh được xác nhận trên Chrome desktop. Chặn riêng request khách sạn để kiểm tra tải, lỗi và thử lại. Xác minh thêm kết quả rỗng, điều hướng tới khách sạn không tồn tại và AI chưa khả dụng. |
| Build, lint và typecheck | Nest build, ESLint, TypeScript, Expo export cho Web/iOS/Android đạt. |
| Frontend tests | 55 đạt, 0 lỗi. |
| E2E PostgreSQL | 11 ca đạt trên 7 suite, gồm lịch sử, review/tóm tắt, chat đính kèm và AI, khả dụng và gợi ý khách sạn. |
| Backend unit suite | 437 đạt, 11 skip, 5 lỗi. Cùng 5 lỗi tái hiện khi chạy riêng `bookings.service.spec.ts`. Fixture dùng ngày nhận phòng `2026-12-10`, đã qua tại thời điểm chạy 11/12/2026. Không thay tệp backend trong batch giao diện. |

### Giới hạn

Kho mã không có danh sách hoặc chi tiết tour, nên 08B bám theo chi tiết lưu trú và lịch trình gắn booking. Figma tham chiếu không mở được, đối chiếu qua Design System và giao diện đang chạy. Ảnh từ seed có giới hạn độ phân giải. Chưa kiểm chứng trên thiết bị thật, trình đọc màn hình, quyền gốc thiết bị, gửi push thực, hay nhà cung cấp AI live. Bộ test backend đầy đủ còn 5 lỗi fixture ở trên.

### File chỉnh sửa trong bốn batch

Đường dẫn nguồn dưới `apps/booking-travel-app/src/features/`.

- 08A · `traveler/{HomeScreen,TravelerScreenRouter,SearchScreens,PublicHotelCard,HotelComparisonScreen,ui}.tsx`.
- 08B · `traveler/HotelScreens.tsx`, `traveler/hotel-detail/{HotelDetailScreen,HotelImageGallery,BookingBottomBar,NearbyPlacesScreen}.tsx`, `traveler/rooms/{RoomListScreen,RoomDetailScreen,RoomCard}.tsx`, `traveler/TravelPlannerCard.tsx`.
- 08C · `traveler/{AccountScreens,DisplayPreferencesScreen,WishlistScreens,TravelHistoryScreen,RoomWatchesScreen}.tsx`.
- 08D · `traveler/{SocialScreens,AiScreens,LiveReviewScreens,LiveBookingFlow}.tsx`, `chat/{ConversationListScreen,ConversationScreen}.tsx`, `notifications/NotificationPreferencesScreen.tsx`, `reports/HotelReportScreen.tsx`. Trong `LiveBookingFlow.tsx` chỉ có màn phân tích giá dùng tiêu đề mới.
- Bàn giao · `SCREEN_INVENTORY.md`, `PROGRESS_TRACKER.md` và ảnh trong `batch-08a/` đến `batch-08d/`.

## Phase 07 · Booking & Payment UI/UX

Ngày 11/12/2026, nhánh `refactor/luxury-travel-booking` từ `307863f`, tiếp tục trên working tree Phase 05 và Batch 08A–08D. [Kiểm kê luồng, API, ảnh và cách test](phase-07/README.md). Các route được đánh dấu trong [Screen Inventory](SCREEN_INVENTORY.md#phạm-vi-triển-khai-phase-07).

| Hạng mục | Kết quả |
| --- | --- |
| Checkout | Chọn ngày/phòng, báo giá, thông tin khách, mã ưu đãi, chi phí, hai phương thức và xác nhận. Tổng tiền theo báo giá cạnh CTA, lỗi tên và email tại trường. |
| Thanh toán | Trạng thái chờ, từ chối, thử lại cùng booking, webhook thành công và biên nhận được kiểm tra qua cổng mô phỏng local. Mở thẳng URL kết quả khi còn chờ vẫn hiển thị trạng thái chưa xác nhận. |
| Quản lý đặt phòng | Lịch sử, đúng ID khi mở chi tiết, QR và PDF, hủy trước khi thu tiền, hủy đã thanh toán và theo dõi hoàn tiền. Backend kiểm thử thêm các bước duyệt, gửi và callback hoàn tiền. |
| Kiểm thử | Nest build, Expo Web export, lint, TypeScript và `git diff --check` đạt. 37 test Traveler, 6 test Design System, 447 test API và 41 test HTTP E2E đạt. Bộ API có 6 test skip theo cấu hình. |
| Thiết bị | Chrome ở 320, 390, 1440 px. Thiết bị iOS/Android thật và trình đọc màn hình native chưa kiểm tra. |

## Batch 10A–10E · Partner Workspace

Ngày 11/12/2026, nhánh `refactor/luxury-travel-partner` kế thừa working tree từ Phase 07 và các batch trước. [Audit từng màn, file, hướng dẫn test và ảnh trước/sau](batch-10/README.md).

| Batch | Trạng thái | Ghi nhận |
| --- | --- | --- |
| 10A · Dashboard | Đã triển khai | Tổng quan theo khách sạn/kỳ, KPI, công việc hôm nay, báo cáo và dự báo. |
| 10B · Tour Management | Audit hoàn tất | Dự án chưa có module tour Partner. Nhánh quản lý chỗ ở, phòng và tồn phòng nằm trong 10E. |
| 10C · Booking & Customers | Đã triển khai | Bảng desktop và thẻ mobile, filter, tìm kiếm, trang sau, chi tiết, ghi chú và các màn xác minh. |
| 10D · Finance & Operations | Đã triển khai | Doanh thu theo dòng tiền, lịch giá, gợi ý giá và ưu đãi. Nút cập nhật giá mở đúng lịch giá. |
| 10E · Settings & Remaining | Đã triển khai | Hồ sơ, wizard chỗ ở/phòng, lịch phòng, thông báo, chat, AI support và review. |
| Kiểm thử | Đạt trên Web và môi trường riêng | Nest build, Expo Web export, lint và typecheck. 49 test app, 447 test API, 56 test HTTP E2E. 6 test API skip theo cấu hình. QA native còn chờ thiết bị thật. |

## Batch 11A–11F · Admin Workspace

Ngày 11/12/2026, nhánh `refactor/luxury-travel-admin` từ `2fb313e`. [Audit từng tuyến, API, Before/After và cách kiểm tra](batch-11/README.md).

| Batch | Trạng thái | Ghi nhận |
| --- | --- | --- |
| 11A · Dashboard | Đã triển khai | Tổng quan, KPI, biểu đồ VND, hàng đợi và nhật ký gần đây |
| 11B · Users & Permissions | Đã triển khai | Tìm/lọc/sắp xếp, hồ sơ, lịch sử và hộp thoại quyết định |
| 11C · Partners & Tours | Đã triển khai cho tuyến hiện hữu | Xác minh chủ, hàng chờ, quản lý chỗ ở và kiểm duyệt đánh giá. Dự án chưa có màn quản lý tour |
| 11D · Booking & Transactions | Đã triển khai | Giám sát booking, giao dịch, tra soát và hoàn tiền |
| 11E · Reports & Operations | Đã triển khai | Báo cáo, nhật ký và biểu đồ dòng tiền quanh mốc 0 |
| 11F · System & Remaining | Đã triển khai cho tuyến hiện hữu | Ưu đãi nền tảng và khách sạn, tạo/sửa voucher. Kiểm kê chưa có màn cấu hình, danh mục hoặc thông báo Admin riêng |
| Kiểm thử tự động | Đạt | Nest build, Expo export Web/iOS/Android, lint và typecheck. 55 test app, 447 test API (6 skip theo cấu hình), 57 test HTTP E2E trên PostgreSQL thử nghiệm |
| Chrome | Đạt | 23 tuyến và biến thể ở 1440 px và 320 px, gồm tạo/sửa voucher và chi tiết ưu đãi khách sạn. Kiểm tra Admin đủ quyền, Admin giới hạn, chủ khách sạn, khách hàng, khách chưa đăng nhập và ba URL dự phòng. Kiểm tra menu 390 px, Escape và focus bàn phím |
| Trạng thái và xác nhận | Đạt | Chrome kiểm tra tải, lỗi, thử lại, trả kết quả và bộ lọc rỗng của Người dùng. Kiểm tra lý do khóa tài khoản, lý do từ chối chỗ ở, lỗi khoảng ngày phân tích, lỗi form voucher, các tab thanh toán và điều hướng từ KPI |

## Phase 10 · Giao diện tính năng AI

Ngày 11/12/2026 · Nhánh `refactor/luxury-travel-ai`. [Audit ST-AI-01 đến ST-AI-14, nguồn dữ liệu, Before/After và kiểm thử](phase-10-ai/README.md).

| Hạng mục | Kết quả |
| --- | --- |
| Customer | Trợ lý, Smart Search, gợi ý và điểm phù hợp, so sánh, tóm tắt, lịch trình và Price Insight biểu thị rõ nguồn, tiến trình và lỗi. Lịch trình mẫu, dự toán cục bộ và danh sách hành lý có nhãn tương ứng. |
| Partner | Gợi ý giá cho từng đêm, trạng thái dự báo và phiên bản phương pháp. Xem trước trợ lý và draft hội thoại thể hiện nguồn, trạng thái chuyển tiếp và lỗi tải. |
| Admin | Hàng đợi, danh sách và chi tiết ST-AI-13 có mức, điểm ưu tiên, nguồn, mốc thời gian, đối tượng, bằng chứng, trạng thái, thông báo và lịch sử. Enum hiện tại có ba mức, chưa có Critical. |
| Backend | 106 test nhóm AI/Fraud/Forecast đạt, gồm suite Fraud PostgreSQL. 4 skip theo cấu hình. 9 test HTTP E2E AI trên PostgreSQL đạt. |
| Browser Admin | Chrome kiểm tra responsive, ba mức rủi ro, bộ lọc rỗng, bằng chứng, đã xem, nhận điều tra, lý do, thông báo, cập nhật WebSocket, thử lại và quyền 401/403. |
| Build và frontend | Nest build, Expo export Web/iOS/Android, lint, typecheck và 55 test app đạt. Chrome mở 8 màn Customer, 3 màn Partner và kiểm tra lỗi khi các API trợ lý, tóm tắt và cấu hình trợ lý bị gián đoạn. |

## Phase 11 · Responsive, Accessibility and Interaction Audit

Audit ngày 11/12/2026, xác minh lại ngày 13/12/2026 · Nhánh `refactor/luxury-travel-responsive-a11y`.

- 1408 tổ hợp viewport trên 176 mục trong Chromium. 0 tổ hợp còn ghi nhận tràn hoặc cắt. [Ma trận và Before/After](RESPONSIVE_AUDIT.md).
- 16/16 kịch bản Chrome đạt. Số phát hiện axe từ 282 xuống 0. [Kết quả accessibility và giới hạn](ACCESSIBILITY_AUDIT.md).
- Nest build, Expo Web export, bundle iOS/Android, lint và typecheck đạt. 55 test app và 442 test API đạt. 11 test API bỏ qua theo cấu hình. QA trên điện thoại thật và trình đọc màn hình còn mở.

## Review độc lập · Admin, AI và Accessibility

Ngày 13/12/2026. Phạm vi batch `2fb313e..77fb420` gồm 82 file frontend và 9 file tài liệu. Đối chiếu diff với [Functional Baseline](FUNCTIONAL_BASELINE.md), [Screen Inventory](SCREEN_INVENTORY.md) và [Design System](DESIGN_SYSTEM.md). Kiểm tra thứ tự thao tác, trạng thái, các lần gọi API và luồng điều hướng trong diff. Bản sửa review nằm trên nhánh `refactor/luxury-travel-responsive-a11y`.

| Hạng mục | Kết quả | Bằng chứng |
| --- | --- | --- |
| Hộp thoại và bàn phím | PASS trên các ca đã thử | Tái hiện lỗi `aria-dialog-name` ở Đăng xuất, Khóa người dùng và Thiết lập giá. Bổ sung nhãn cho các hộp thoại dùng chung và bỏ vai trò dialog lồng. Cả ba ca ở 320–390 px đều có một dialog được đặt tên, giữ tiêu điểm khi mở, đóng bằng Escape và đưa tiêu điểm về nút mở. |
| Ngôn ngữ trang Web | PASS | Cài English cho khách thử nghiệm bằng API, kiểm tra `html[lang]` là `en` ở Customer và `vi` ở trang đăng nhập, xác minh lại khi quay về Customer rồi khôi phục Tiếng Việt. |
| Giao diện và responsive | PASS trong phạm vi đo | Chrome hiển thị 27 màn hình Customer, Partner và Admin ở 8 viewport từ 320 đến 1920 px, tổng 216 lượt đo. Không thấy tràn ngang hoặc cắt nội dung theo bộ đo. Kiểm tra ảnh ở Dashboard Admin, chi tiết Fraud và Dashboard Partner cho phân cấp nội dung, palette, typography, bảng số liệu và nhãn trạng thái. Axe không báo vi phạm trong các màn đo và còn 13 mục cần kiểm tra thủ công. |
| Chức năng trên trình duyệt | PASS trong phạm vi chạy | 16 ca tương tác, 9 ca booking/guard/xuất hóa đơn/route dự phòng và 4 ca review tập trung đạt. Đã thử tải, rỗng, lỗi, thử lại, disabled, thành công, modal, điều hướng bàn phím, reduced motion, quyền theo vai trò và cập nhật cảnh báo realtime. Smoke test 8 màn AI Customer và 3 màn Owner, gồm lỗi trợ lý và tóm tắt. Booking thanh toán tại khách sạn dùng cơ sở dữ liệu thử nghiệm. |
| API và nghiệp vụ | PASS trong phạm vi chạy | Diff bản sửa chỉ chạm phần hiển thị và accessibility. Đã đối chiếu đường dẫn, query, mutation và handlers với baseline. 98 suite API và PostgreSQL integration, 453/453 test đạt. |
| Build, lint, typecheck và test app | PASS | Nest build, Expo export Web và bundle iOS/Android, lint, typecheck và 55/55 test app đạt. `git diff --check` đạt. |
| HTTP E2E | PASS khi chạy lại | Lượt đầu 109/111, timeout ở review và owner hotel wizard. Lượt chạy lại với PostgreSQL và Redis thử nghiệm riêng, timeout Jest 30 giây, 33/33 suite và 111/111 test đạt. Có log khởi động `PrismaClientUnknownRequestError` của FraudScan và PaymentExpiry. Đây là điểm theo dõi backend đã xuất hiện trong audit trước, nằm ngoài diff UI. |
| Kiểm thử còn mở | NOT TESTED | Điện thoại iOS/Android, trình đọc màn hình thực, Safari, gọi provider AI/SePay thật, và các biến thể hộp thoại hoặc ghi dữ liệu ngoài các ca nêu trên. Giữ trạng thái chưa xác minh cho các mục này. |

**Kết luận review batch · APPROVED.** Phạm vi phê duyệt là diff UI sau khi sửa và các luồng có bằng chứng ở trên. Checklist phát hành vẫn theo dõi lỗi nền E2E và QA trên thiết bị thật.
