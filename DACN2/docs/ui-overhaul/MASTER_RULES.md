# Booking Travel · Quy tắc nâng cấp UI/UX

Audit ngày 10/12/2026, dựa trên commit `845ce3d`, nhánh `refactor/luxury-travel-ui`. Giai đoạn này cấp phạm vi cho audit, ảnh baseline và tài liệu trong thư mục này. Mỗi batch triển khai cần được mở riêng sau khi chủ dự án giao việc.

## Hướng đã duyệt

| Vai trò token | Mã |
| --- | --- |
| Primary | `#14213D` |
| Secondary | `#344E6C` |
| Accent | `#C6A15B` |
| Background | `#FAF8F3` |
| Text | `#1F2937` |
| Surface | `#FFFFFF` |
| Border | `#E5E0D6` |
| Muted Text | `#64748B` |

- **Sản phẩm.** Khách khám phá và đặt chỗ ở, Partner vận hành tài sản, Admin giám sát nền tảng.
- **Tính cách.** Điềm tĩnh, tinh tế, đáng tin cậy.
- **Bối cảnh.** Ảnh chỗ ở ánh sáng tự nhiên, tạp chí du lịch và bản đồ.
- **Điểm nhấn.** Customer ưu tiên ảnh khách sạn hoặc tuyến hành trình, Partner ưu tiên việc cần xử lý và số liệu, Admin ưu tiên hàng đợi và trạng thái.
- **Chi tiết đặc trưng đề xuất.** Dấu chặng cho mốc nhận/trả phòng và hành trình. Champagne gold dùng cho mốc có ý nghĩa.

Playfair Display dành cho tiêu đề thương hiệu và Customer Hero. Be Vietnam Pro dành cho nội dung, form, nút, bảng và dashboard. Xác minh dấu tiếng Việt ở web và native, chữ số tiền tệ và fallback khi font chưa tải. Phân cấp bằng kích thước, khoảng trắng và độ tương phản. Dùng semantic tokens theo nền và trạng thái, spacing bội số 4 và cùng một bộ icon hiện hành.

Độ tương phản palette đã tính. Gold trên trắng đạt **2,43:1**, gold trên nền kem **2,29:1**, gold trên navy **6,58:1**, muted trên nền kem **4,48:1**. Dùng navy hoặc text chính cho nhãn trên nền kem. Gold có thể dùng cho điểm nhấn không truyền thông tin đơn độc hoặc trên navy. Border trên trắng đạt **1,32:1**, nên cần viền hoặc ring semantic riêng cho control và focus khi viền là tín hiệu nhận biết. Mục tiêu nội bộ cho chữ thường là 4,5:1 và biên/ring thực sự cần nhận biết là 3:1.

## Hợp đồng triển khai

1. Giữ đầy đủ chức năng, nội dung nghiệp vụ, dữ liệu thật, validation, lỗi, tải và bước thành công.
2. Giữ REST, realtime, schema, authentication, authorization, role, permission, ownership và route guards. Giữ mã lỗi và side effect hiện có.
3. Giữ chức năng AI, nguồn dữ liệu, điều kiện truy cập, consent, cô lập phiên, trạng thái provider và fallback. Các nhánh demo/legacy được ghi rõ để kiểm tra hành vi.
4. Tận dụng React Native, Expo Router, React Query, Zustand và primitives đang dùng. Biến màu theo token. Kiểm tra shared component ở cả các vai trò sử dụng. Giữ endpoint và binding của hành động thật.
5. Mỗi batch chạy trên nhánh riêng từ cơ sở đã xác minh, tích hợp đầy đủ các PR trước, giữ thay đổi đang làm. Commit, push và dịch vụ trả phí cần yêu cầu của chủ dự án.
6. Ghi kết quả lệnh, ảnh trước/sau, lỗi tồn tại và giới hạn kiểm tra. Kết thúc audit tại checkpoint hiện tại.

Áp dụng Unslop theo thứ tự spacing → color → icons → copy → type → layout → details → visuals → motion. Ưu tiên điểm đã quan sát. Các màn hoạt động ổn được polish tại chỗ. Ảnh xác nhận, review và thông tin mà người dùng cần quyết định đặt phòng được giữ trong bố cục.
