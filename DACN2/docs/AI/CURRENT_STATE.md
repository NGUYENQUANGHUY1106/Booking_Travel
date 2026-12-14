# Hiện trạng

Baseline `588e800` trên develop. Nhánh triển khai `feat/booking-travel-ai`.

- API NestJS có trợ lý tìm phòng tại `src/modules/ai/assistant.service.ts`, embedding khách sạn, tóm tắt, so sánh và lịch trình sau booking.
- Expo đã có nhóm màn `features/traveler/AiScreens.tsx`; có thể thêm tác vụ từ màn trợ lý hiện có.
- `HotelsService.search` kiểm tra theo kỳ lưu trú. `BookingsService` phát hành quote có chữ ký và tạo đặt phòng có giao dịch, kiểm tra giá, khóa inventory và xử lý retry. `RefundsService` thực hiện xem trước và xác nhận hủy.
- Node 22.13, npm 10.9.2, Python 3.13, Docker 29.9.3 và ảnh PostGIS/pgvector local. GTX 1650 4 GB, driver 516.40.
