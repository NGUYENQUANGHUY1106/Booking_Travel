# Tiến độ UI/UX overhaul

| Mốc | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Audit static | Hoàn tất | 26 route file, 8 layout, 175 đích, 26 shared components theo quy ước đếm, chỉ mục source/state |
| Audit runtime đại diện | Hoàn tất | 13 ảnh Chrome với dữ liệu seed qua API và kiểm tra redirect guest |
| Build/test baseline | Hoàn tất | Bảng bên dưới |
| B0 · Design System | Đã triển khai nền tảng | Token, font, shared UI, showcase và kiểm tra độ tương phản |
| Phase 03 · Shared Component Redesign | Đã triển khai | Component inventory và kiểm tra tương tác Chrome |
| Phase 04 · Global Layout & Navigation | Đã triển khai | Shell và điều hướng ba vai trò |
| B1–B12 | Chưa triển khai | Các batch được lập trong kế hoạch và gắn với Screen ID |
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
