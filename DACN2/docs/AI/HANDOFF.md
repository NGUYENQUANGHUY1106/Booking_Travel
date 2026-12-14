# Bàn giao Booking Travel AI

**Bản chạy thử trên máy.** Chat dùng Qwen qua Ollama để hiểu câu hỏi, chọn công cụ và tổng hợp nguồn. Luồng tra phòng, báo giá, tạo và hủy đơn dùng DB thử nghiệm. Xem [báo cáo refactor và kết quả thực đo](BOOKING_TRAVEL_AI_REFACTOR_REPORT.md) để biết mức độ bao phủ.

Nhánh làm việc `feat/booking-travel-ai` từ develop `588e800`. App local dùng PostgreSQL `booking_ai_demo`, Redis riêng và Qwen3 1.7B trên CPU, qua Ollama ở `127.0.0.1:11435`.

## Thử ngay trên máy Windows

- Chat [Booking Travel AI](http://127.0.0.1:8182/user/screen/travel-chat), [đăng nhập](http://127.0.0.1:8182/auth/login), [health DB](http://127.0.0.1:3311/api/health/database).
- Dùng tài khoản fixture `traveler@bookingtravel.vn` hoặc `traveler-b@bookingtravel.vn`, mật khẩu demo có sẵn trong seed dự án là `traveler123`. Chỉ dùng trên DB demo này.
- Hỏi “Đà Nẵng có gì chơi và ăn gì?” hoặc “Lịch trình Huế 3 ngày, 2 người, ngân sách 3 triệu”. Mở nguồn trên thẻ để đối chiếu. Chi phí là hạn mức phân bổ, giá thực cần kiểm tra riêng.
- Thử “Tìm phòng ở Đà Nẵng từ 2026-12-30 đến 2027-01-01 cho 2 người, 1 phòng, dưới 700k/đêm”, hoặc bấm **Nhập ngày và số khách**. Các phòng có nhãn **Demo AI** là dữ liệu giả. Chọn phòng, đối chiếu tổng giá, bấm **Xác nhận đặt phòng**. Mở **Đặt phòng của tôi**, kiểm tra mã đơn. Chọn **Kiểm tra điều kiện hủy** để xác nhận hủy với lý do. Phương thức là thanh toán tại khách sạn trên DB demo.
- Thử “Viết chương trình Java” hoặc yêu cầu API key để xem từ chối. Dùng tài khoản B để kiểm tra đơn của tài khoản A không xuất hiện.

URL chỉ lắng nghe trên máy này. Ngày ví dụ trả lời theo ngày trên máy. Khi thử lại sau ngày đã ghi, chọn hai ngày tương lai.

## Lệnh khởi động và kiểm thử

Chạy ở thư mục DACN2, với Docker Desktop đang hoạt động. Trên máy này, dùng container `booking-ai-ollama` có sẵn. Nếu container đã dừng, chạy `docker start booking-ai-ollama`. Với máy mới, tạo một lần rồi tải model.

```powershell
docker run -d --name booking-ai-ollama -p 127.0.0.1:11435:11434 -v booking-ai-ollama-models:/root/.ollama ollama/ollama
docker exec booking-ai-ollama ollama pull qwen3:1.7b
```

```powershell
npm.cmd run ai:setup
npm.cmd run ai:doctor
npm.cmd run ai:demo
node scripts/booking-ai/conversation-eval.cjs
```

`ai:setup` chỉ tạo hoặc tái dùng container và volume demo. `ai:demo` build và để Web/API chạy với log tại `.booking-ai-demo/`. Dùng `npm.cmd run ai:stop` để dừng, giữ volume. Để chạy lại, dùng `npm.cmd run ai:demo`.

Sau khi máy khởi động lại, có thể mở Docker Desktop, chạy `docker start booking-ai-ollama` rồi `node scripts/booking-ai/demo.cjs resume` để dùng bản build có sẵn. Nếu mã nguồn đã đổi, dùng `npm.cmd run ai:demo` để build lại.

Huấn luyện lại BTIM bằng `npm.cmd run ai:train` và kiểm tra artifact với `npm.cmd run ai:evaluate`. Demo tự dùng Ollama. Có thể kiểm tra chế độ suy giảm bằng `$env:BOOKING_AI_DEMO_PROVIDER='disabled'` và `node scripts/booking-ai/demo.cjs restart-api`. Dùng `Remove-Item Env:BOOKING_AI_DEMO_PROVIDER` rồi chạy lại `restart-api` để bật model. Muốn dừng riêng Ollama, dùng `docker stop booking-ai-ollama`. Volume model được giữ lại.

## Giới hạn và tài liệu kiểm thử

Xem [TEST_REPORT.md](TEST_REPORT.md), [METRICS.md](METRICS.md) và [DEPLOYMENT.md](DEPLOYMENT.md). Chưa chạy hybrid vector cho kho tri thức mới, fine-tune LLM, giao diện thiết bị thật hoặc phát hành public. Tính năng đổi ngày sau khi đặt hướng dẫn liên hệ cơ sở lưu trú. Cấu hình remote cloud và thanh toán thật không được bật.
