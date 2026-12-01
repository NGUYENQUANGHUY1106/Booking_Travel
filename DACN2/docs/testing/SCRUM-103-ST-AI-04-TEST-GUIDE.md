# SCRUM-103 · Điểm phù hợp khách sạn

ST-AI-04 triển khai FR-AI-04 trên danh sách gợi ý của ST-AI-03. API `GET /api/ai/hotel-recommendations` trả thêm `matchScore` và `matchBreakdown` trên từng khách sạn. Phần giải thích dùng mã tiêu chí và dữ liệu công khai đã kiểm chứng, nên chạy được khi chưa cấu hình Gemini.

## Test trực tiếp trong app

Chạy backend và Expo từ thư mục `DACN2` theo [README](../../README.md). Mở web bằng phím `w` hoặc quét QR bằng Expo Go. Các ví dụ dưới đây dùng khách sạn seed trong database thử, không chọn ngày lưu trú.

1. Đăng nhập tài khoản khách demo `traveler@bookingtravel.vn` với mật khẩu `traveler123`.
2. Vào **Tài khoản → Sở thích du lịch**. Dùng **Đặt lại sở thích** trên tài khoản demo, sau đó nhập ngân sách đến `1500000`, chọn **Hồ bơi** và bấm **Lưu sở thích**.
3. Về **Trang chủ**, để ô tìm kiếm trống và chọn **Tất cả**. Cuộn đến **Gợi ý theo sở thích**. Với bộ seed chuẩn, **Blue Horizon My Khe Hotel** hiển thị **100%**, còn **Riverside Homestay Hoi An** hiển thị **71%**.
4. Bấm **Xem lý do** dưới mỗi thẻ. Blue Horizon có **5/5 điểm** ngân sách và **2/2 điểm** hồ bơi. Riverside có **5/5 điểm** ngân sách và **0/2 điểm** hồ bơi. Bấm **Thu gọn**, sau đó bấm ảnh hoặc tên khách sạn để kiểm tra mở đúng trang chi tiết.
5. Đổi ngân sách tối đa thành `1000000` rồi lưu và quay lại Trang chủ. Blue Horizon còn **29%** và Riverside vẫn **71%** với bộ seed chuẩn. Nếu dùng dữ liệu khác, đối chiếu với giá và tiện nghi trên từng thẻ.
6. Đặt lại sở thích hoặc đăng xuất. Mục **Khách sạn gợi ý** vẫn hiển thị các khách sạn công khai và ẩn phần trăm cá nhân hóa.

## Đọc điểm và lý do

| Tiêu chí đã chọn | Điểm khi khớp |
| --- | ---: |
| Ngân sách theo đêm, cùng đơn vị tiền tệ | 5 |
| Loại chỗ ở | 4 |
| Mỗi tiện nghi đã chọn | 2 |
| Mỗi đặc điểm khu vực có trong dữ liệu | 2 |
| Tiện nghi phù hợp loại chuyến công tác, gia đình hoặc nghỉ dưỡng sức khỏe | 1, tối đa một lần và tránh cộng lại tiện nghi đã chọn |

Điểm hiển thị bằng tổng điểm khớp chia tổng điểm của các tiêu chí đã chọn, làm tròn về số nguyên từ 0 đến 100. Giá dùng để so là giá phòng từ, hoặc giá trung bình mỗi phòng mỗi đêm khi có ngày lưu trú. Giá, tiện nghi hoặc đặc điểm khu vực chưa xác nhận không đóng góp điểm. Hồ sơ trống trả `matchScore: null`. Thứ tự danh sách tiếp tục dùng cách xếp hạng ST-AI-03, có giới hạn cho nhóm tiện nghi/khu vực và xét điểm đánh giá của khách.

## Chạy bài kiểm thử

```powershell
npm.cmd run test --workspace @booking-travel/api -- --runInBand hotel-recommendations.service.spec.ts
```

Với PostgreSQL thử đã chạy migration, dùng script E2E sau khi cấu hình `DATABASE_URL` của môi trường thử.

```powershell
$env:RUN_DB_RECOMMENDATIONS_E2E = '1'
npm.cmd run test:e2e --workspace @booking-travel/api -- --runInBand hotel-recommendations.e2e-spec.ts
Remove-Item Env:RUN_DB_RECOMMENDATIONS_E2E
```
