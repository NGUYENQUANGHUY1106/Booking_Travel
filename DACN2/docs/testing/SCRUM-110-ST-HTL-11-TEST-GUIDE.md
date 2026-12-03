# Kiểm thử SCRUM-110 · So sánh khách sạn

1. Chạy API và Expo từ thư mục `DACN2` bằng `npm.cmd run dev:api` và `npm.cmd run dev:mobile` ở hai terminal. Dùng PostgreSQL đã có tối thiểu hai khách sạn công khai. Có thể nạp dữ liệu mẫu bằng `npm.cmd run db:setup` nếu đang dùng database phát triển mới.
2. Mở **Trang chủ**, bấm **+ So sánh** trên hai khách sạn rồi bấm **So sánh khách sạn (2/4)**. Có thể thực hiện cả khi chưa đăng nhập. Kiểm tra thứ tự cột, giá tham khảo theo đêm, hạng sao, điểm đánh giá, địa chỉ, tiện nghi và chính sách hủy. Vuốt ngang để xem các cột trên điện thoại.
3. Vào **Tìm kiếm**, chọn ngày nhận và trả phòng, số khách và số phòng. Mở lại bảng từ **Kết quả tìm kiếm**. Kiểm tra cùng kỳ lưu trú được áp dụng cho mọi cột, giá là tổng cho cả kỳ và số phòng đã chọn, và khách sạn hết phòng vẫn có cột riêng với trạng thái **Không còn phòng phù hợp**.
4. Nếu có đủ dữ liệu, thêm bốn khách sạn và xác nhận thẻ thứ năm hiển thị **Đã đủ 4 khách sạn**. Bấm **Bỏ chọn** ở một cột, quay lại và kiểm tra có thể thêm khách sạn khác.
5. Trên môi trường thử nghiệm, ẩn một khách sạn đang được chọn rồi mở lại bảng. Xác nhận bảng không hiện thông tin khách sạn đó, có thông báo và nút bỏ khách sạn khỏi danh sách đã chọn.

Test hồi quy PostgreSQL dùng dữ liệu riêng của bộ test. Chạy với `DATABASE_URL` trỏ đến database thử nghiệm đã migrate.

```powershell
$env:RUN_DB_HTL09_E2E = '1'
npm.cmd run test:e2e --workspace @booking-travel/api -- --runInBand hotel-availability-db
```
