# Ma trận kiểm thử hồi quy

Dùng môi trường kiểm thử tách biệt, dữ liệu seed đi qua API và DB thật. Case âm kiểm tra phản hồi UI lẫn side effect ở server. Đối chiếu Screen ID và case riêng trong [kiểm kê](SCREEN_INVENTORY.md).

| Case | Batches | Tiền điều kiện và thao tác | Kỳ vọng | Baseline |
| --- | --- | --- | --- | --- |
| R01 · Build/lint/types | Mọi batch | Chạy build API, Expo export Web, lint và typecheck | Các lệnh exit 0 | Đạt |
| R02 · Route trực tiếp | B1–B12 | Mở mọi route tĩnh, mọi ID, deep link đúng/sai ID, bỏ tham số bắt buộc và quay lại | Render/redirect theo guard, rõ cách phục hồi | Hai guard guest đạt, các ID còn lại theo inventory |
| R03 · Auth và phân quyền | B1, B7, B10 | Guest và ba role, Admin giới hạn, Owner khác tài sản, session hết hạn, đổi role và logout | API từ chối/tạo phiên đúng, role route không rò dữ liệu | Seed xác minh và bộ HTTP đạt, chưa duyệt UI toàn bộ |
| R04 · Auth forms | B1 | Đăng nhập sai/đúng, register, OTP sai/hết hạn, resend, reset session, submit lặp, phím Enter | Giữ validation, lỗi và dữ liệu nhập, chỉ tiếp tục khi API cho phép | Login render, chưa chạy mọi thao tác UI |
| R05 · Tìm kiếm | B2 | Guest và USER, chọn ngày/khách, filter/sort, phân trang; location deny; bản đồ pan/empty | Bộ tiêu chí giữ đúng, bản đồ và danh sách nhất quán | Home và Search render |
| R06 · Hotel/room và gallery | B3 | Có/thiếu ảnh, 1/n ảnh, có/hết phòng, ngày không hợp lệ, đi về theo deep link | Cuộn/thoát và safe area đúng, giá và ID không đổi | Gián tiếp qua Home và booking; chưa chạy gallery |
| R07 · Quote/voucher/checkout | B4 | Coupon hợp lệ/hết quota, giá đổi, quote hết hạn, mạng chập chờn và nhấn hai lần | Tổng gốc, hạn và idempotency giữ nguyên, retry có thể phục hồi | Bộ HTTP đạt, chưa duyệt UI checkout toàn bộ |
| R08 · Thanh toán và lưu trú | B4, B9, B10 | Cả pay-at-hotel và mô phỏng, thiếu quyền/QR sai, check-in/out, hủy/hoàn tiền, tải PDF | Trạng thái và số tiền đúng DB, bảo vệ tài nguyên | Booking detail render, bộ HTTP đạt |
| R09 · Tài khoản | B5 | Hai account và guest; đổi VI/EN, VND/USD, tỷ giá lỗi/hết hạn, sửa hồ sơ, ảnh | Isolation, lưu lựa chọn, checkout giữ currency, trạng thái lưu rõ | Logic và HTTP đạt trong suite, chưa xem từng locale |
| R10 · Chat và media | B5, B9 | Hai người dùng đúng/sai hội thoại, gửi text và attachment, offline, reconnect, unread | ID, ownership, retry, tiến độ và unread đúng | Bộ HTTP kiểm tra với cấu hình test, native chưa chạy |
| R11 · Review, report và notification | B5, B10 | Hoàn tất/chưa hoàn tất booking, đã report, hữu ích, đọc, tuỳ chọn và deep link | Đúng quyền, ghi một lần và giữ trạng thái sau refresh | Bộ HTTP đạt; push native chưa chạy |
| R12 · AI và nguồn | B6, B9, B11 | Câu hỏi phù hợp và ngoài phạm vi, fallback, thiếu thời tiết, planner sai booking, consent và history | Giữ nguồn, scope phiên và điều kiện fallback | Backend unit/HTTP và pgvector đạt, AI provider thật chưa gọi |
| R13 · Owner xác minh và chỗ ở | B7, B10 | Hồ sơ nháp, gửi/duyệt/từ chối, upload, form bị lỗi, chuyển role | Không mất draft, ownership và trạng thái, guard hoạt động | Dashboard/hotels render, guest guard đạt |
| R14 · Inventory, giá và ưu đãi | B8 | Ngày chồng lấn, kho đổi, giá gợi ý và giá áp dụng, nhiều phòng, promo | Form validate, xác nhận đúng target, đổi kho/giá đúng | Backend regression đạt, UI thao tác chưa phủ đủ |
| R15 · Hàng đợi Admin | B10 | Record đúng/sai, lọc, xác nhận có lý do, thiếu quyền, network error | Dữ liệu đúng đối tượng, audit, action có feedback | Users mobile render, guard guest đạt |
| R16 · Dashboard và fraud | B9, B11 | Kỳ có/rỗng dữ liệu, filter thời gian, evidence, table dài | Giá trị và format nhất quán, layout không cắt | Dashboard Partner/Admin render, chart Admin ở trạng thái rỗng |

### Phase 10 · AI và ST-AI-13

| Kịch bản | Kết quả cần giữ |
| --- | --- |
| Trợ lý và trợ lý khách sạn | Loading, timeout/lỗi quyền, retry, nguồn, chuyển tiếp và consent theo dữ liệu hiện hành. |
| Gợi ý, tóm tắt và dự báo | Độ phù hợp, cỡ mẫu, trạng thái thiếu dữ liệu, phiên bản phương pháp, quyền đọc và luồng xác nhận giá. |
| Cảnh báo | Lọc từng mức LOW/MEDIUM/HIGH, trạng thái rỗng, điểm ưu tiên, bản ghi nguồn khả dụng/không còn, cập nhật lịch sử và thông báo. |
| Quyền và cập nhật | Khách nhận 401, Owner/Admin thiếu quyền nhận 403, Admin đủ quyền nhận realtime và có thể tải lại. Mỗi thao tác dùng đúng revision và điều kiện nghiệp vụ. |

Kết quả và giới hạn theo [báo cáo Phase 10](phase-10-ai/README.md).
| R17 · Responsive và locale | Mọi batch | 320/390/768/1024/1440 px, zoom 200%, font scale native, VI/EN/tiền tệ | Không tràn, CTA tiếp cận được, nhãn rõ và dropdown đúng vị trí | 390/1440 px đại diện, đã thấy tab desktop ellipsis |
| R18 · Accessibility | Mọi batch | Tab/Shift+Tab, Enter/Esc, focus modal và return focus, VoiceOver/TalkBack, giảm chuyển động | Điều khiển có role/label, thứ tự đọc rõ, focus thấy được | Source có một phần role/label. Chưa test AT/KBD đầy đủ |
| R19 · Trạng thái, form và thiết bị | Mọi batch | Tạo empty/loading/error/success, bật bàn phím, quyền camera/location deny, offline/retry | Hành động hồi phục hữu ích, không mất dữ liệu, loading có trạng thái | State source đã lập danh mục. Nhiều nhánh cần test người dùng |
| R20 · So sánh hình ảnh | Mọi batch | Chụp trước/sau đúng fixture, role, viewport | Hiển thị đủ dữ liệu và hành động, không cắt nội dung | 13 ảnh baseline |

Các tổ hợp được đánh dấu theo source cần được chuyển thành thao tác kiểm chứng khi giao batch. Các ca R03/R08/R10/R12 có một phần đã kiểm bằng suite backend, nên giữ riêng việc chạy thật trên UI và thiết bị.
