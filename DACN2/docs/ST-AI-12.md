# ST-AI-12 — Trợ lý hỗ trợ khách sạn trong chat

## Luồng hiện tại

- Chủ khách sạn mở **Thiết lập hỗ trợ AI cho khách sạn** ở dashboard Owner, chọn khách sạn, xem phiên bản hồ sơ đã duyệt và bật trợ lý. Chỉ Chủ sở hữu khách sạn đó được đổi cấu hình. Mặc định trợ lý **tắt**. Khi bật, thông tin chắc chắn trong hồ sơ đã duyệt được trả lời tự động.
- Khách gửi tin trong conversation hiện có. Backend lấy `hotelId` và người tham gia từ database. Câu hỏi khớp đúng một dữ kiện công khai sẽ nhận câu trả lời xác định từ snapshot đã duyệt. Tin nhắn được đánh dấu `isAiGenerated` và hiện nhãn **Trợ lý AI · tên khách sạn** cho cả khách lẫn Owner; không giả làm câu trả lời thủ công của Owner. LLM có thể tạo bản xem trước, nhưng tin tự gửi dùng nội dung xác định để tránh thêm dữ kiện không có trong hồ sơ.
- Câu hỏi về booking, thanh toán, hoàn tiền, giá, phòng trống, hủy/đổi booking, yêu cầu người thật, câu hỏi ngoài thông tin khách sạn, câu hỏi không xác định, thiếu nguồn hoặc nguồn rủi ro được chuyển cho Owner. Nếu provider lỗi nhưng một dữ kiện công khai đã được xác định, câu trả lời xác định vẫn được gửi. Không có thao tác tự động lên booking, giá hay thanh toán. Owner trả lời bằng tay sẽ kết thúc handoff.

## Nguồn và đồng bộ

Nguồn là snapshot `HotelSubmission` **mới nhất đã được duyệt** với phiên bản không vượt `Hotel.profileVersion`, khi Hotel đang `APPROVED`, hiển thị và chưa bị xóa. Owner có thể sửa hồ sơ làm tăng `profileVersion`; trợ lý vẫn chỉ dùng bản đã duyệt trước đó và không đọc nội dung mới chưa được duyệt. Chỉ trích xuất tên, mô tả, giờ nhận/trả phòng, tiện nghi, hạng phòng, địa chỉ, liên hệ công khai, nội quy lưu trú và chính sách hủy từ snapshot. Mỗi draft lưu `hotelId`, `recordId` của submission, `sourceType` và **phiên bản được duyệt**. Khi gửi draft, backend kiểm tra lại bản được duyệt mới nhất; khách sạn bị đình chỉ hoặc ẩn không được dùng. Đây là truy vấn có cấu trúc trên nguồn chính thức; không dùng kết quả embedding có thể đã cũ. Chưa có kho FAQ được Owner tạo và Admin duyệt, nên FAQ tự do không được lấy làm chính sách.

Provider dùng cấu hình server hiện có `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` (xem `.env.example`). Chỉ intent và một fact công khai đi tới provider, không gửi lịch sử chat, mã booking, token hoặc PII của khách. Provider không cấu hình thì trạng thái setup `UNAVAILABLE`; câu hỏi ngoài nguồn công khai luôn handoff.

### Dùng khóa Gemini đã có trong `.env`

Nếu server đã có `GEMINI_API_KEY` và `GEMINI_REVIEW_MODEL`, thêm `AI_PROVIDER=gemini-openai` vào `.env` rồi khởi động lại `dev:api`. ST-AI-12 tự dùng endpoint tương thích OpenAI của Gemini và hai biến trên khi `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` chưa đặt. Các biến `AI_*` nếu có giá trị sẽ được ưu tiên. Khóa chỉ nằm ở backend, không đưa vào `EXPO_PUBLIC_*`. Màn thiết lập kiểm tra model Gemini qua API trước khi cho bật; nếu khóa hoặc model sai, trạng thái vẫn là `UNAVAILABLE`. Gemini mặc định chờ tối đa 30 giây; có thể thay bằng `AI_TIMEOUT_MS`. Xem trước một câu hỏi công khai để kiểm tra kết nối và dữ liệu đã duyệt.

### AI local không cần khóa trả phí

Máy phát triển có thể chạy Ollama qua `docker compose --profile ai up -d ollama` tại `DACN2`, rồi tải model bằng `docker compose exec ollama ollama pull qwen2.5:1.5b`. Backend chạy trên Windows dùng `AI_PROVIDER=ollama`, `AI_BASE_URL=http://127.0.0.1:11434/v1`, `AI_API_KEY=ollama`, `AI_MODEL=qwen2.5:1.5b`, `AI_TIMEOUT_MS=60000` trong `.env`. `AI_API_KEY=ollama` là chuỗi giả theo giao thức tương thích OpenAI; Ollama local bỏ qua giá trị này. Không đặt khóa thật vào Git hoặc `EXPO_PUBLIC_*`. Sau khi sửa `.env`, **khởi động lại `dev:api`** để backend đọc cấu hình mới. Màn Owner chỉ cho bật khi Ollama đang chạy và model đã tải.

Nếu Docker Desktop không chạy được, có thể dùng dịch vụ AI tương thích OpenAI: thay các giá trị `AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` trong `.env` bằng thông số của dịch vụ đó; không thêm dòng trùng khóa ở cuối file. Khóa phải do chủ tài khoản dịch vụ cấp, không thể sinh từ mã nguồn. Backend gọi `/chat/completions` từ server; ứng dụng Expo không nhận khóa. Với provider không phải Ollama, nút Bật kiểm tra đủ cấu hình; hãy dùng **Xem trước** để xác nhận kết nối và model trước khi bật.

## API và dữ liệu

- `GET/PATCH /owner/hotels/:hotelId/ai-support`: đọc hoặc bật/tắt cấu hình.
- `POST /owner/hotels/:hotelId/ai-support/preview`: xem thử, không gửi tin.
- `GET /owner/conversations/:conversationId/ai-drafts`: Owner lấy draft/handoff của mình.
- `POST /owner/ai-drafts/:draftId/retry`: Owner thử tạo lại đề xuất cho câu hỏi cũ đang handoff; chỉ dùng nguồn công khai của khách sạn thuộc quyền và không tự gửi cho khách. Câu hỏi ngoài phạm vi vẫn phải Owner trả lời trực tiếp.
- `POST /owner/ai-drafts/:draftId/send|dismiss`: gửi nội dung đã sửa hoặc bỏ đề xuất.
- WebSocket chat vẫn dùng `message:send`/`message:new`; sự kiện `conversation:ai-status` cập nhật trạng thái. `requestId` ổn định khi gửi lại tin, và `sourceMessageId` duy nhất cho mỗi draft ngăn tạo trùng.
- Migration `20261201000000_hotel_ai_support` thêm cấu hình theo hotel, audit bật/tắt/draft/gửi, draft, trạng thái handoff và request ID, không xóa dữ liệu chat cũ.
- Migration `20261201160000_hotel_ai_auto_reply` thêm cờ `Message.isAiGenerated` với mặc định `false`, giữ nguyên tin nhắn cũ.

## Chạy thử

Tại `DACN2`: chạy `npm.cmd install`, `npm.cmd run prisma:generate`, `npm.cmd run prisma:migrate`, `npm.cmd run dev:api`, rồi ở terminal khác `npm.cmd run dev:mobile`. Cấu hình provider trong `.env` phía server. Đăng nhập Owner có khách sạn đã duyệt, bật trợ lý; đăng nhập User khác và hỏi giờ nhận phòng trong chat khách sạn. User phải thấy tin nhắn nhãn **Trợ lý AI** có giờ đúng hồ sơ đã duyệt mà không cần Owner gửi. Hỏi về thời tiết hoặc refund để xác nhận handoff tới Owner. Thử tắt trợ lý và hỏi tiếp để xác nhận không có phản hồi tự động. Không dùng `.env.example` để lưu khóa thật.

Kiểm chứng tự động: `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build`, `npm.cmd run test --workspace @booking-travel/api -- --runInBand`; `node --env-file=<đường dẫn .env local> scripts/tk08-db-gates.cjs` tạo PostgreSQL tạm để áp migration, seed và chạy E2E, sau đó xóa DB tạm. Chưa kiểm thử trực quan trên iPhone/Android hoặc đối chiếu pixel Figma vì chưa có thiết bị và kết nối Figma trong phiên này.
