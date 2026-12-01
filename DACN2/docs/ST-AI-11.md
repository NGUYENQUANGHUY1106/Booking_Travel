# ST-AI-11 — Dự báo công suất và giá trị lưu trú cho Owner

## Phạm vi và công thức

- Múi giờ báo cáo: `Asia/Ho_Chi_Minh`; tiền tệ: VND. Owner chỉ truy cập khách sạn hiện thuộc tài khoản, kể cả khi mở bản dự báo cũ.
- **Công suất thực tế** dùng đúng `OwnerAnalyticsService`: tổng room nights của booking `CONFIRMED`, `CHECKED_IN`, `COMPLETED` chia cho sellable room nights theo inventory hiện tại. `PENDING_PAYMENT`, hold, hủy, hết hạn và hoàn tiền không nằm trong tử số. Mẫu số trừ block và override theo từng ngày; ngày mẫu số 0 trả `null`.
- **Tiền đã thu thực tế** dùng đúng `OwnerAnalyticsService`: payment online `SUCCESS` hoặc thanh toán tại khách sạn đã có `collectedById` và `PAID`, theo `succeededAt`/`paidAt` ở giờ Việt Nam. Refund `COMPLETED` được trừ khỏi chỉ tiêu thu ròng. Booking `CHECKED_IN`/`COMPLETED` còn payment `PENDING` không phải đã thu.
- **Công suất dự báo**: baseline tỷ lệ bán cùng thứ trong 56 ngày đã qua, tối thiểu 28 ngày có sức chứa và 10 room nights đã bán; mỗi thứ cần ít nhất 4 mẫu. Nếu có tối thiểu 20 booking tạo mới trong mẫu, số đêm đã đặt được điều chỉnh bằng tỷ lệ hủy quan sát; nếu không, giữ nguyên tín hiệu booking và gắn cảnh báo thiếu dữ liệu hủy. Điểm dự báo cho từng ngày = `min(sellable, max(adjustedBookedRoomNights, round(baselineRate × sellable)))`. Tổng kỳ = tổng đêm dự báo / tổng đêm có thể bán, không lấy trung bình phần trăm.
- **Giá trị lưu trú dự kiến** tính theo *ngày ở*: phần booking đã chốt dùng `totalAmount/nights` của booking, nhân tỷ lệ không hủy khi đủ mẫu; phần đêm dự kiến tăng thêm dùng giá hiệu lực theo rule ngày/mùa từ ST-OWN-09, cân theo sức chứa bán được từng phòng. Đây không phải tiền đã thu và không so trực tiếp với thẻ doanh thu đã thu.
- **Dự báo tiền có thể thu** tính riêng từ booking `PAY_AT_HOTEL` chưa có payment hợp lệ, dự kiến vào ngày check-in, nhân với tỷ lệ đã thu trong tối thiểu 20 lượt lưu trú đã đến ngày nhận phòng trong 90 ngày qua và tỷ lệ không hủy khi đủ mẫu. Payment đã thu trước đó bị loại để tránh cộng hai lần. Không ước tính tiền từ booking tương lai chưa được tạo, hay payment online không có thời điểm thu đủ chắc chắn. Thiếu 20 mẫu thanh toán trả `null`, không trả 0.

## API và màn hình

- `GET /api/owner/forecast?dateFrom=YYYY-MM-DD&dateTo=YYYY-MM-DD&timeZone=Asia/Ho_Chi_Minh[&hotelId=...&roomId=...]`: kỳ tương lai từ ngày mai, tối đa 90 ngày. Không truyền `hotelId` để gộp các khách sạn đang sở hữu. Bản tính được lưu 15 phút; `dataAsOf`, `generatedAt`, `expiresAt`, `version`, `status`, `warnings` luôn có trong kết quả.
- `POST /api/owner/forecast/refresh` với cùng query để tạo ảnh chụp mới. Bản cũ bất biến và vẫn xem được.
- `GET /api/owner/forecast/history`, `GET /api/owner/forecast/:id`, `GET /api/owner/forecast/:id/actual`. Số thực tế chỉ xuất hiện sau khi kỳ kết thúc; quyền Owner được kiểm tra lại. So sánh trả MAE room nights và WAPE nếu mẫu số thực tế khác 0, có nhãn `PROVISIONAL_NOT_BACKTEST_VALIDATED`. Tiền thu theo ngày giao dịch khác nghĩa với giá trị lưu trú theo ngày ở, nên API không tính sai số giữa hai chỉ tiêu đó.
- Expo: Owner Dashboard → **Dự báo công suất và doanh thu**, hoặc Analytics → **Xem dự báo công suất và doanh thu**. Chọn khách sạn, kỳ 7/14/30 ngày, hạng phòng nếu có; xem biểu đồ, giới hạn dữ liệu và ảnh chụp cũ. Refresh thủ công khi booking, inventory, payment hoặc refund thay đổi.

## Chất lượng và giới hạn

- `PRELIMINARY` vẫn có `confidence: NOT_VALIDATED`. `INSUFFICIENT_DATA` trả `null` cho điểm dự báo; số đêm đã đặt hiện tại vẫn được hiển thị riêng. Nếu khách sạn/hạng phòng tạo trong 56 ngày gần đây, bỏ mẫu lịch sử trước khi tạo và báo thiếu dữ liệu. Không có khoảng thấp–cao vì chưa có rolling-origin backtest không rò rỉ dữ liệu. Figma OWN-UI-30 không truy cập được trong phiên triển khai; màn hình dùng thành phần Owner Expo sẵn có.
- Analytics lịch sử của ST-OWN-14 dùng inventory ở trạng thái hiện tại cho ngày cũ, chưa có snapshot số phòng có thể bán theo từng mốc as-of. Lịch sử trạng thái booking và price cũng không đầy đủ để tái tạo từng mốc quá khứ. Vì vậy không thể báo MAE/WAPE hoặc độ phủ khoảng tin cậy một cách trung thực. Cần bổ sung snapshot/event time series trước khi chấm chất lượng và công bố confidence cao.
- Phân bổ `totalAmount/nights` là proxy giá trị booking, có thể gồm thuế/phí/ưu đãi ngoài tiền phòng. Giá cho phần đêm phát sinh thêm dùng rule hiện tại; thay đổi giá sau khi tạo snapshot không sửa snapshot cũ.
- Kết quả cache tối đa 15 phút; sau giao dịch mới có thể bấm **Làm mới dự báo**. API không dùng dữ liệu kinh doanh của khách sạn khác.

## Kiểm chứng local

- `npm.cmd run prisma:generate`, `npm.cmd run prisma:migrate`, `npm.cmd run build`, typecheck API/mobile và Jest cho baseline.
- Kiểm chứng PostgreSQL thật: tạo forecast một khách sạn cho `2026-12-01`, đọc lại theo ID, API actual trả `PERIOD_NOT_FINISHED`, truy cập cùng ID bằng Owner khác bị `NotFoundException`. Dữ liệu thử local có 2 phòng có thể bán nhưng không có booking/collection trong mẫu; kiểm chứng trả `INSUFFICIENT_DATA`, công suất và tiền dự báo `null`. Không thể so với actual vì ngày chưa kết thúc.
- Chưa xác minh trực quan trên Expo Go hoặc đối chiếu Figma. Đây là gate thủ công cần kiểm tra trên thiết bị sau khi API chạy.
