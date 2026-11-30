# ST-AI-10 — Gợi ý giá phòng cho Chủ khách sạn

## Luồng và dữ liệu

Tại **Chủ khách sạn → Lịch phòng trống**, chọn hạng phòng và một hoặc nhiều ngày. Trong thẻ **Đêm đã chọn**, bấm **Xem gợi ý giá AI cho ngày đã chọn**. Cũng có thể mở **Lịch giá phòng của hạng phòng này**; khoảng ngày đã chọn được chuyển sang lịch giá và nút **Xem gợi ý giá AI** nằm trong thẻ giá của ngày đã chọn. Khoảng gửi lên server dùng `startDate` bao gồm và `endDateExclusive` không bao gồm. API chỉ trả dữ liệu phòng của Owner đang đăng nhập. Màn xem trước liệt kê từng ngày, giá hiệu lực trước/sau và tổng giá cho **một phòng**; Owner phải bấm xác nhận lần cuối mới ghi giá.

Giá gốc của từng đêm do `PricingService.loadRates` tính theo thứ tự ST-OWN-09. Số phòng có thể bán lấy từ inventory: `effectiveCapacity - blocked`. Tử số lấp đầy chỉ gồm booking `CONFIRMED` và `CHECKED_IN`, loại booking chờ thanh toán/hold ra khỏi doanh số đã bán. Hold vẫn có thể làm giảm số phòng còn trống. Thuật toán v1 tăng 5% khi lấp đầy đã xác nhận ≥80%, giảm 5% khi ≤25%, còn lại giữ giá. Giá được chặn trong 50.000–100.000.000 VND, thay đổi tối đa 20% và làm tròn 10.000 VND. Tối đa 14 đêm/lần, gợi ý hết hạn sau 15 phút.

Đây là quy tắc có giải thích, không phải dự báo ML. Chưa có so sánh booking pace, backtest hoặc ADR tách riêng tiền phòng; độ tin cậy luôn **Thấp**, không hiển thị tỷ lệ tăng doanh thu giả. Booking hoàn tất 180 ngày gần nhất chỉ dùng để cảnh báo số mẫu dưới 10, không thay thế ADR. Không dùng dữ liệu đối thủ/khách sạn khác. Với ngày không bán được, mẫu số bằng 0, giá không hợp lệ hoặc tiền tệ không phải VND, API trả cảnh báo và không cho Apply.

## API và tính nhất quán

- `POST /api/owner/hotels/:hotelId/rooms/:roomId/pricing/suggestions` tạo gợi ý, chỉ ghi `PricingSuggestion`, không ghi `RoomPricingRule`.
- `GET .../suggestions/:id` xem lại và cờ `stale` theo hạn sử dụng hoặc `pricingVersion`.
- Khi xem lại, gợi ý quá hạn hoặc lệch `pricingVersion` được chuyển sang `EXPIRED` trong transaction cùng khóa phòng; Apply và Bỏ qua dùng cùng khóa để tránh tranh chấp trạng thái.
- `POST .../suggestions/:id/apply` nhận `nights: [{date, price}]` và `requestId`. Server so khớp toàn bộ ngày/giá với gợi ý đã lưu, kiểm tra lại ownership, room status, version, giá hiệu lực, booking/inventory và guardrail trong transaction có khóa phòng. Một ngày lỗi làm rollback toàn bộ.
- `POST .../suggestions/:id/dismiss` lưu việc bỏ qua, không đổi giá.

Apply tạo/cập nhật rule `DATE` một đêm qua cùng transaction và kiểm tra ưu tiên giá của ST-OWN-09; rule DATE nhiều đêm có sẵn bị từ chối để không sửa nhầm ngày ngoài lựa chọn. Ghi `RoomPricingAudit` với action `AI_SUGGESTION_APPLY`, actor là Owner. `pricingVersion` tăng một lần, request lặp cùng `requestId` trả kết quả cũ. Giá mới được `PricingService.loadRates` dùng cho lịch giá và quote mới; booking đã chốt giữ snapshot. App invalidates các query giá, phòng, chi tiết và quote sau Apply.

## Kiểm tra thủ công

1. Từ `DACN2`, chạy `npm.cmd run prisma:generate`, `npm.cmd run prisma:migrate`, `npm.cmd run dev:api`; terminal khác chạy `npm.cmd run dev:mobile`.
2. Đăng nhập Owner có khách sạn và hạng phòng ACTIVE/APPROVED. Vào **Lịch phòng trống**, chọn ngày tương lai còn bán, cuộn tới thẻ **Đêm đã chọn** và bấm **Xem gợi ý giá AI cho ngày đã chọn**. Hoặc bấm **Lịch giá phòng của hạng phòng này**, rồi **Xem gợi ý giá AI**. So giá hiện tại với lịch và `GET /api/rooms/:roomId/pricing?checkIn=...&checkOut=...`.
3. Rời màn hoặc bấm Hủy ở bước xác nhận: giá hiệu lực không đổi. Tạo lại, xác nhận và xem lịch giá, quote mới; booking cũ không đổi.
4. Thử Owner khác, ngày khóa bán, đổi giá thủ công giữa lúc tạo và Apply, hoặc chờ quá 15 phút: Apply phải bị từ chối. Thử gửi lại cùng `requestId`: không thêm rule/audit lần hai.

Chưa kiểm tra trực tiếp trên thiết bị Android/iOS trong phiên này. Figma không truy cập được qua công cụ của phiên; màn dùng các component Owner sẵn có trong repo.
