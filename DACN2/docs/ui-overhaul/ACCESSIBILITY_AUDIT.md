# Phase 11 · Audit accessibility

Audit ngày 11/12/2026, xác minh lại ngày 13/12/2026. Kết quả web đo bằng Playwright, Chrome và axe-core. Chạy các quy tắc gắn nhãn WCAG 2.0, 2.1 và 2.2 mức A/AA ở viewport 390 px cho các tuyến trong [ma trận responsive](RESPONSIVE_AUDIT.md). Xác minh bàn phím và reduced motion bằng tương tác thật ở nhóm màn đại diện. Chuẩn tham chiếu [WCAG 2.2 của W3C](https://www.w3.org/TR/WCAG22/).

## Các sửa đổi

| Hạng mục | Quan sát và xử lý |
| --- | --- |
| Tên có thể truy cập · 2.5.3, 4.1.2 | Nhãn nút tài khoản, lịch, thông báo và KPI cần chứa chữ đang hiển thị để điều khiển bằng giọng nói. Giữ dữ liệu mô tả bổ sung khi cần, dùng tên suy ra từ nội dung khi cả thẻ đã có chữ. Chart và QR có vai trò ảnh và tên riêng. |
| Bàn phím · 2.1.1, 2.4.3, 2.4.7, 2.4.11 | Dùng focus ring theo theme. Nút checkbox/radio hoạt động bằng Space trên web. Nhóm sắp xếp dùng một điểm Tab và phím mũi tên. Khoảng giá có hai ô nhập số với cùng chức năng điều chỉnh, bên cạnh điều khiển kéo. Kiểm tra vòng focus và trở lại nút mở sau Escape ở drawer Admin và các bộ lọc. |
| Trạng thái và phản hồi · 3.3.1, 4.1.2, 4.1.3 | Checkbox/radio cập nhật `aria-checked`. Thông báo validation liên kết với trường nhập của các form dùng chung Customer, Partner và Admin. Spinner có tên mặc định khi ngữ cảnh gọi chưa truyền tên cụ thể. |
| Vùng bấm · 2.5.8 | Sửa hai tác vụ dưới 24×24 CSS px ở danh sách phòng và tăng vùng bấm các thao tác ngày/khách ở chi tiết. Kiểm tra bằng kích thước phần tử và thao tác kích hoạt. |
| Ngôn ngữ · 3.1.1 | Trang tiếng Việt khai báo `lang=vi` sau khi app được tải. Phân hệ Khách hàng đồng bộ theo cài đặt hiển thị. Kiểm tra khi dùng cùng dữ liệu seed; một số nội dung cục bộ hoặc nội dung người dùng có thể chứa nhiều ngôn ngữ. |
| Reduced motion | Bản web đọc `prefers-reduced-motion`. Native đọc thiết lập giảm chuyển động qua `AccessibilityInfo`. Hiệu ứng chuyển stack và modal tùy chọn được giảm, trạng thái tải giữ biểu đạt tĩnh và vẫn công bố vai trò progressbar. |

## Kiểm tra màu

Ngưỡng tham chiếu là 4,5:1 cho chữ thường, 3:1 cho chữ lớn hoặc biên điều khiển thiết yếu. Đối chiếu token runtime và axe ở 390 px.
[Dùng màu và độ tương phản trong WCAG](https://www.w3.org/TR/WCAG22/#contrast-minimum).

| Token | Màu · Nền | Tỷ lệ |
| --- | --- | --- |
| Primary / surface | `#14213D` · `#FFFFFF` | 15,97:1 |
| Foreground / background | `#1F2937` · `#FAF8F3` | 13,83:1 |
| Muted runtime / background | `#5D6B80` · `#FAF8F3` | 5,10:1 |
| Accent text / surface | `#76571F` · `#FFFFFF` | 6,66:1 |
| Focus ring / background | `#235575` · `#FAF8F3` | 7,53:1 |
| Stroke control / surface | `#817A6E` · `#FFFFFF` | 4,25:1 |
| Accent décor / surface | `#C6A15B` · `#FFFFFF` | 2,43:1 |
| Low text / Low surface | `#235575` · `#EAF2F7` | 7,06:1 |
| Medium text / Medium surface | `#7C470F` · `#FAEFD7` | 6,65:1 |
| High text / High surface | `#A1252C` · `#FAECEB` | 6,48:1 |
| Critical text / Critical surface | `#781C2B` · `#F6E5E9` | 8,65:1 |

Gold champagne giữ vai trò điểm nhấn và trang trí. Nhãn nhỏ dùng foreground, muted runtime hoặc token semantic tùy nền.

## Kết quả axe và giới hạn

Axe ghi nhận **282** phát hiện trước sửa và **0** sau sửa. Một thành phần dùng chung có thể lặp lại ở nhiều tuyến.

| Quy tắc | Trước | Sau | Mục còn ghi nhận |
| --- | ---: | ---: | --- |
| `aria-progressbar-name` | 2 | 0 | — |
| `aria-prohibited-attr` | 9 | 0 | — |
| `aria-required-attr` | 40 | 0 | — |
| `button-name` | 2 | 0 | — |
| `label` | 1 | 0 | — |
| `label-content-name-mismatch` | 225 | 0 | — |
| `scrollable-region-focusable` | 1 | 0 | — |
| `target-size` | 2 | 0 | — |

Axe đánh dấu tương phản cần đối chiếu thêm trên **13** mục. Các cặp token phía trên là phép đo bổ sung.

Quy tắc tự động chỉ phân tích cây rendered hiện tại. Các mục axe ghi `incomplete` cần đối chiếu bằng tay, đặc biệt khi chữ chồng trên ảnh, thành phần đổi nền khi focus và màu của bản đồ. Kết quả Chrome cũng chưa thay cho kiểm thử NVDA/VoiceOver/TalkBack, high-contrast hệ điều hành, phóng to/thay cỡ chữ native và các hộp thoại điều kiện chưa mở trong luồng.
