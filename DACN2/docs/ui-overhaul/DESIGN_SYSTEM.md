# Luxury Travel Design System

Phase 02 dùng Expo Router, React Native và StyleSheet. [Theme dùng chung](../../apps/booking-travel-app/src/theme/index.ts) là nguồn giá trị. Các theme Customer, Partner và Admin nhập token qua tên đang dùng để những phần giao diện đã dùng theme nhận diện mạo mới. Source không có global CSS, CSS variables, Tailwind, UI kit hoặc dark mode. Cấu hình Expo đang dùng `userInterfaceStyle: light`. Các literal còn lại trong màn riêng được kiểm kê ở audit để xử lý theo batch.

## Màu sắc

| Token | Giá trị | Cách dùng |
| --- | --- | --- |
| `brand.primary`, `color.primary` | #14213D | Hành động chính, thương hiệu và sidebar |
| `brand.secondary`, `color.secondary` | #344E6C | Điều hướng đang hoạt động trên nền navy, bề mặt tối phụ |
| `brand.accent`, `color.accent` | #C6A15B | Điểm mốc hành trình, chi tiết thương hiệu và bề mặt nhấn |
| `color.primaryHover / primaryPressed` | #243757 / #0C1529 | Nền hover và nền pressed cho primary solid |
| `color.primaryForeground / secondaryForeground` | #FFFFFF | Nhãn trên primary và secondary |
| `color.accentForeground / accentText` | #14213D / #76571F | Chữ trên gold và chữ sắc gold trên nền sáng |
| `color.background / foreground` | #FAF8F3 / #1F2937 | Nền ứng dụng và nội dung chính |
| `color.surface / surfaceElevated / surfaceSubtle` | #FFFFFF / #FFFFFF / #F3EFE7 | Thẻ, modal và lớp nền phụ |
| `brand.muted / color.muted` | #64748B / #5D6B80 | Palette gốc và chữ phụ trên nền sáng |
| `color.border / borderControl` | #E5E0D6 / #817A6E | Đường phân cách và viền điều khiển |
| `color.primarySoft` | #EDF0F6 | Nền chọn và hành động phụ |
| `color.scrim` | rgba(20, 33, 61, 0.56) | Nền sau modal |
| `neutral` 0/50/100/200/300/400/500/600/700/800/900 | #FFFFFF / #FAF8F3 / #F3EFE7 / #E5E0D6 / #D4CEC2 / #A49F95 / #817A6E / #665F54 / #504A42 / #36322D / #26221E | Thang nền và nét trung tính |

| Token semantic | Text và solid | Surface | Cách dùng |
| --- | --- | --- | --- |
| `success` | #176044 | #EBF4EE | Thành công, đã xác nhận |
| `warning` | #7C470F | #FAEFD7 | Sắp hết hạn hoặc cần chú ý |
| `danger` | #A1252C | #FAECEB | Lỗi và thao tác có hậu quả |
| `info` | #235575 | #EAF2F7 | Thông tin hệ thống |
| `critical` | #781C2B | #F6E5E9 | Cảnh báo cần ưu tiên |
| `ai` | #514371 | #F1EDF5 | Nội dung do AI tạo hoặc gợi ý |

Mỗi tone có `foreground: #FFFFFF` cho nền solid và `text` cho nền tint. Risk `low`, `medium`, `high`, `critical` lần lượt dùng `info`, `warning`, `danger`, `critical`. Màn chi tiết fraud hiện nhận ba mức từ API. Màu biểu đồ `chart.series` theo thứ tự **#14213D, #276750, #8C5E17, #7F4369, #315E87, #935033**. `chart.comparison` là **#697C98**, `chart.grid` là `color.border`, `chart.label` là `color.muted`. Gắn nhãn và giá trị để phân biệt các chuỗi ngay cả khi không nhận ra màu.

## Typography, khoảng cách và chuyển động

| Token | Giá trị | Cách dùng |
| --- | --- | --- |
| `typography.family.regular / medium / semibold / bold` | Be Vietnam Pro 400 / 500 / 600 / 700 | Nội dung, form, nút, navigation, bảng và dashboard |
| `typography.family.display` | Playfair Display 600 | Thương hiệu, heading editorial và hero Customer |
| `typography.caption / label / body` | 12/18 · 14/20 · 16/24 | Cỡ chữ và line height cho caption, điều khiển và nội dung |
| `typography.heading / title / editorial` | 20/28 · 24/32 · 28/36 | Tiêu đề khu vực, trang và editorial |
| `typography.hero / heroWide` | 32/40 · 48/56 | Hero theo diện tích nội dung |
| `space.none/xs/sm/md/lg/xl/xxl/xxxl/section/page` | 0 / 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 | Khoảng cách theo lưới 4 |
| `radius.sm/md/lg/xl/overlay/round` | 4 / 8 / 12 / 16 / 24 / 999 | Dùng round cho chấm, avatar và nút tròn |
| `shadow.raised / overlay` | 0 2 8 navy 8% / 0 8 24 navy 16% | Chiều sâu nhẹ cho lớp nổi và modal |
| `breakpoint.compact / tablet / desktop / wide` | 360 / 768 / 1024 / 1440 | Dùng cùng `useWindowDimensions()` khi khối nội dung cần thay bố cục |
| `touchTarget.standard / compact` | 44 / 40 | Điều khiển thường và vùng nhiều thao tác |
| `motion.instant / fast / standard / overlay` | 0 / 120 / 180 / 240 ms | Chuyển động mới theo mức độ cần thiết |
| `motion.easing` | cubic-bezier(0.2, 0, 0, 1) | Chuyển động ngắn |

Expo tải năm tệp font ở root qua expo-font. Hai font hỗ trợ tiếng Việt. Nếu tải lỗi, UI có thể render với fallback hệ thống. Dùng giá trị fontFamily tương ứng với weight đã tải. Motion token dành cho các batch triển khai UI tiếp theo. Kiểm tra hiệu ứng với tuỳ chọn giảm chuyển động của hệ điều hành. [Be Vietnam Pro](https://fonts.google.com/specimen/Be+Vietnam+Pro) · [Playfair Display](https://fonts.google.com/specimen/Playfair+Display).

## Tương tác và accessibility

- `focus.ring` màu **#235575**. `focus.inverse` màu **#FFFFFF** trên nền tối. Ring rộng 2 và cách 2. Giữ ring nhìn thấy khi di chuyển bằng bàn phím.
- `interaction.hover` là **#F3EFE7**. `interaction.selected` dùng nền **#EDF0F6** với chữ và viền **#14213D**. `interaction.disabled` dùng nền **#E5E0D6** và chữ **#504A42**. Các primitive dùng opacity **0,84** cho trạng thái pressed.
- Chữ thường cần tối thiểu 4,5:1. Chữ lớn đủ điều kiện và biên điều khiển cần nhận biết dùng ngưỡng 3:1. Gold trên trắng chỉ đạt 2,43:1. Dùng chữ navy trên gold hoặc `accentText` trên nền sáng.
- Giữ label, thông báo lỗi cụ thể, thứ tự bàn phím, focus không bị che và dấu hiệu nhận biết trạng thái bổ sung cho màu. Đối chiếu zoom 200%, vùng chạm thực tế và cỡ chữ lớn native theo batch. [WCAG 2.2](https://www.w3.org/TR/WCAG22/).

## Component variants

| Component đã có | Variants |
| --- | --- |
| Customer `Button`, `Chip`, `Field`, `Card` | Primary, secondary, AI qua prop `violet` hiện có, compact, disabled. Chip chọn có viền và trạng thái. Field có label, lỗi và multiline |
| Partner `OwnerButton`, `FieldCard`, `StatusPanel` | Chính, phụ, danger, disabled. FieldCard hiển thị text hoặc input. StatusPanel theo semantic tint |
| Admin `AdminButton`, `AdminInput`, `AdminCard`, `AdminDecisionDialog` | Primary, outline, danger và disabled. Input có label và lỗi. Card theo semantic hoặc mức rủi ro. Modal có scrim |
| Chart và risk | Màu chuỗi và màu mức ưu tiên kèm nhãn |

**Nên dùng** lưới khoảng cách, một điểm nhấn theo ngữ cảnh, nhãn luôn đọc được và nội dung nghiệp vụ hiện có. Customer cần khoảng thở editorial, Partner ưu tiên thao tác vận hành, Admin ưu tiên mật độ dữ liệu.

**Tránh** chữ nhỏ màu gold trên trắng, màu literal mới, dùng pill cho mọi điều khiển, card lồng nhiều tầng, gradient/glow trang trí và dùng riêng màu để truyền thông tin.

## Xem trên Expo Web

Chạy `npm.cmd run dev:mobile`, nhấn `w`, rồi mở `http://localhost:8081/design-system` theo port Metro đang báo. Bản xem sử dụng component hiện có và trạng thái form cục bộ. Bản production chuyển URL này về điểm vào ứng dụng. Kiểm tra token bằng `npm.cmd run test:design-system --workspace @booking-travel/mobile`.

## Phase 03 · Các mẫu triển khai dùng chung

- `ControlPressable` chuyển tiếp props của React Native Pressable, callback, style dạng hàm, focus và blur. Dùng `inverseFocus` cho điều khiển trên nền tối. Các wrapper theo role vẫn giữ label, variant, loading và disabled của luồng hiện có.
- `controlStyles` cung cấp input, label và error với khoảng cách/font chung. `ValidationMessage` có thông báo live-region. `Field` Customer, `AdminInput` và wizard Partner tái sử dụng phần trình bày mà vẫn giữ binding và validation của từng luồng.
- `SearchableSelect` giữ dạng generic, props load/retry và option trả về. Tìm kiếm theo tên hoặc mã, có trạng thái mở/chọn. `RoomFilter` dùng checkbox hiển thị trạng thái và giữ sort, reset và close.
- Modal giữ React Native Modal và callback `onRequestClose`. Dùng token scrim, surface và radius. Hộp thoại xác nhận giữ lý do, lỗi và trạng thái bận. Với overlay custom, kiểm tra Escape, focus khi đóng, scroll và vùng chạm trên thiết bị.
- Empty state có heading, mô tả và hành động hồi phục khi được cung cấp. Skeleton giữ nhãn tải và trạng thái busy. Hiển thị loading/empty/success theo dữ liệu và callback hiện có.
- [Kiểm kê component, hợp đồng và nơi gọi](COMPONENT_INVENTORY.md).

## Phase 10 · Nguồn AI và mức độ cảnh báo

- Dùng nền semantic AI cho giải thích, nguồn và nội dung do trợ lý đề xuất. Giữ nhãn nguồn và trạng thái dạng chữ ngay cả khi thiếu dữ liệu hoặc đang dùng fallback.
- ST-AI-13 hiển thị nhãn và điểm ưu tiên riêng. Ba giá trị API `LOW`, `MEDIUM`, `HIGH` lần lượt dùng `risk.low`, `risk.medium`, `risk.high`. Token `risk.critical` còn dành cho use case có giá trị Critical trong hợp đồng.
- Dùng bề mặt trung tính cho phần lớn danh sách. Màu chỉ hỗ trợ nhãn, sai số hoặc trạng thái nghiệp vụ. [Audit và kết quả kiểm thử](phase-10-ai/README.md).
