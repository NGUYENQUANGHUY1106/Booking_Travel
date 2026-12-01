# SCRUM-109 · Nội dung đính kèm trong chat

## Chuẩn bị

Từ thư mục `DACN2`, chạy `npm.cmd run prisma:generate` và `npm.cmd run prisma:migrate` trên PostgreSQL thử. Nếu đã dùng Docker theo hướng dẫn trước đó, đặt `DATABASE_URL` trỏ đúng cổng PostgreSQL Docker ở terminal chạy lệnh. Chạy backend bằng `npm.cmd run dev:api` và Expo bằng `npm.cmd run dev:mobile` ở hai terminal.

Để thử ảnh và PDF, cấu hình `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` và `R2_CHAT_BUCKET` trong `.env` backend. Dùng bucket chat riêng với public access tắt, token có quyền đọc/ghi bucket, và CORS cho origin Expo Web với phương thức GET, PUT và header `Content-Type`. Có thể đặt lifecycle để xóa object dưới `chat-pending/` sau một ngày. Vị trí và thẻ đặt phòng dùng được khi chưa cấu hình R2.

- [Cloudflare R2 · URL ký sẵn](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- [Cloudflare R2 · CORS](https://developers.cloudflare.com/r2/buckets/cors/)

## Kiểm thử trực tiếp

Mở hai phiên app riêng, ví dụ Chrome thường và cửa sổ ẩn danh. Đăng nhập khách demo `traveler@bookingtravel.vn` / `traveler123` ở một phiên, chủ khách sạn `owner@bookingtravel.vn` / `owner123` ở phiên còn lại. Với dữ liệu seed, vào **Tin nhắn** và mở hội thoại **Blue Horizon My Khe Hotel** ở cả hai phiên.

| Thao tác | Kết quả mong đợi |
| --- | --- |
| Bấm **Ảnh**, chọn JPG, PNG hoặc WebP dưới 10 MB. | Người nhận thấy tên ảnh ngay. Bấm **Xem ảnh** để tải ảnh. |
| Bấm **Tệp PDF** và chọn một PDF. | Người nhận thấy tên tệp. Bấm **Mở tệp PDF** để tải tệp. Tệp quá 10 MB hoặc nội dung không đúng định dạng bị từ chối. |
| Bấm **Vị trí**, cấp quyền, xem tọa độ rồi bấm **Gửi vị trí**. | Tin nhắn chỉ xuất hiện sau khi xác nhận. **Mở bản đồ** mở đúng tọa độ. Web cần localhost hoặc HTTPS để cấp quyền vị trí. |
| Bấm **Thẻ đặt phòng**, chọn một mã trong danh sách và bấm **Gửi thẻ**. | Hai bên thấy mã, khách sạn, hạng phòng, ngày và trạng thái tại lúc gửi. Danh sách chỉ hiện booking của khách trong hội thoại ở đúng khách sạn. |
| Tải lại app và mở tin nhắn. | Nội dung vẫn còn, tin nhắn chữ và trạng thái đã đọc vẫn hoạt động. Hệ thống tạo URL mới khi mở lại ảnh hoặc tệp. |

Ảnh và PDF có giới hạn 10 MB mỗi tệp. URL đọc có hiệu lực hai phút. Booking Card hiển thị snapshot tại thời điểm gửi.

## Kiểm thử tự động

```powershell
node --env-file=.env scripts/tk08-db-gates.cjs
```

Bộ E2E dùng PostgreSQL và WebSocket thật, cùng kho HTTP S3 mô phỏng. Test kiểm tra quyền hai phía, tải lên và đọc tệp, giới hạn dung lượng, nội dung không hợp lệ và quyền chia sẻ booking.
