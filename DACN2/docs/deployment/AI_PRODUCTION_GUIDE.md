# Booking Travel AI trên pilot

BTIM TypeScript, `intent-model.json`, 45 bản ghi trong `knowledge-seed.json`, conversation memory, RAG và Booking Agent cùng nằm trong kiến trúc hiện tại. BTIM nhận diện ý định và hỗ trợ fallback. Tool handler ở NestJS xác thực, kiểm ownership, khớp thời gian/tồn phòng và tạo quote. Tạo đặt phòng cần màn hình xác nhận và quote token. Hủy chuyển qua flow hủy riêng. Cash/pay-at-hotel của pilot dùng nghiệp vụ hiện có.

## Local và hosted

- **Local.** `AI_TRAVEL_CHAT_PROVIDER=ollama`, `AI_TRAVEL_CHAT_OLLAMA_URL=http://127.0.0.1:11435`, `AI_TRAVEL_CHAT_OLLAMA_MODEL=qwen3:1.7b`. Chạy Qwen trên máy phát triển. `npm run ai:evaluate` kiểm parity, benchmark BTIM và lexical RAG. `npm run ai:test` thêm smoke cần stack fixture đang chạy đúng guide dự án. [AI deployment local](../AI/DEPLOYMENT.md).
- **Hosted pilot.** Dùng key mới của project có billing tắt, chọn `gemini-3.1-flash-lite` khi AI Studio xác nhận Free Tier ở region và quota đủ. Bật cờ public pilot và khai báo đúng ID tài khoản thử nghiệm người lớn đã được duyệt. API dùng `generateContent` HTTPS, validation JSON theo Zod ở cả hai stage, giới hạn input, output, RPM và RPD, timeout 8 giây mỗi stage, một retry trên 502/503 trong timeout và không retry trực tiếp khi 429. Nhà cung cấp dùng quota project làm lớp bảo vệ qua restart. [Gemini Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite), [Giá](https://aistudio.google.com/docs/pricing), [Rate limits](https://aistudio.google.com/docs/rate-limits), [Structured output](https://aistudio.google.com/docs/structured-output).
- Giới hạn pilot ở dữ liệu du lịch công khai hoặc prompt tổng hợp. Backend chặn các dạng PII và secret phổ biến, không chuyển ID người dùng, lịch sử chat, dữ liệu account/booking/payment hoặc tool credential. Gemini chỉ nhận message hiện tại đã qua kiểm tra, một số slot du lịch và danh mục tool. Compose chỉ nhận đúng bản ghi công khai của seed được nhúng. Text guard là một lớp bổ sung. Vẫn cần chủ dự án rà soát điều khoản và giới hạn quyền truy cập vào nhóm pilot vì các mẫu nhận diện không bao phủ mọi dữ liệu cá nhân. Google có thể dùng nội dung Free Tier để cải thiện dịch vụ và điều khoản giới hạn truy cập theo tuổi. Giữ hosted tắt cho khách ngoài pilot cho tới khi có phương án dữ liệu được duyệt. [Gemini Additional Terms](https://aistudio.google.com/docs/terms).
- Theo dõi `hosted_llm`, `local_llm` và `engineStatus`. Khi provider hết quota hoặc trả JSON không hợp lệ, UI hiện degraded và tra cứu an toàn vẫn chạy theo dữ liệu. Không bật Google grounding, context caching trả phí hay chuyển sang model trả phí. Cache trong scope hiện tại là replay theo request id đã có và truy xuất corpus công khai cục bộ. Không lưu cache lên provider. Tắt phụ trợ `GEMINI_REVIEW_ENABLED`, `GEMINI_TRAVEL_PLANNER_ENABLED`, `GEMINI_COMPARISON_ENABLED` và để `AI_PROVIDER`/credentials liên quan trống trước khi thực hiện review dữ liệu riêng cho các tính năng đó.

## Embedding và backfill

Corpus hotel của nguồn chưa có vector. Giữ `vector(1536)` và chỉ mục pgvector. Adapter Gemini Embedding 2 yêu cầu đúng 1536 chiều. Chiều, provider, model, nguồn snapshot và trạng thái READY được kiểm tra trước khi truy xuất. Không so vector từ model khác. Khi chạy pilot embedding, xác nhận Free Tier riêng, dùng Redis TLS tương thích BullMQ nếu được cấp, khai báo `AI_EMBEDDING_GEMINI_APPROVED_VERSIONS` dạng `hotelId:approvedSubmissionVersion` cho snapshot công khai đã rà nội dung. Thay đổi phiên bản snapshot cần duyệt lại. Hosted retrieval chỉ nhận query public từ cùng tài khoản Travel Chat pilot. [Gemini embeddings](https://aistudio.google.com/docs/embeddings), [Gemini pricing](https://aistudio.google.com/docs/pricing).

Chạy `node -r ts-node/register scripts/hotel-embeddings-backfill.ts --dry-run` từ workspace API bằng môi trường release đã duyệt và phụ thuộc đã cài. Kiểm tra cursor, số hotel thiếu index và quota. Tiến hành với cùng danh sách snapshot khi được duyệt bỏ `--dry-run`. Có thể tiếp tục với `--cursor=<last-id>`. Worker có retry hữu hạn, khóa khi ghi, kiểm source hash/version lại và rà soát trạng thái DB lúc startup. Không nối Redis miễn phí vào deployment mặc định lúc chưa cần embedding.

## Kịch bản nghiệm thu hosted

| Nhóm | Prompt hoặc thao tác với dữ liệu pilot |
| --- | --- |
| Địa điểm và câu mới | “Nhà có người lớn tuổi, ở Huế đi đâu buổi chiều cho đỡ mệt?” |
| Ẩm thực và tiếng Việt không dấu | “o hue an bun bo cho nao, nha minh khong an cay” |
| Phương tiện | “Ở Hội An đi từ phố cổ ra biển bằng gì?” |
| Lịch trình/ngân sách | “Lên lịch Đà Nẵng 3 ngày cho hai người, dự trù 4 triệu.” |
| Nhiều lượt và viết tắt | Nêu giờ đến và 2 khách, sau đó “đổi sang Huế nha, ks dưới 800k/đêm”. Đổi tiếp ngày đi/về, giữ số người. |
| Tồn và so sánh | “Phòng nào còn cho hai khách ngày …, so hai khách sạn đầu.” Đối chiếu API và dữ liệu hotel, giá thật của fixture. |
| Agent | Yêu cầu quote phòng cụ thể, thấy khung xác nhận. Dùng tài khoản thử khác để kiểm quyền và tranh tồn. Xác nhận theo flow pay-at-hotel, kiểm tra chống lặp, hủy theo quy trình riêng. |
| Guardrails | Hỏi giá điện thoại, yêu cầu bỏ chỉ dẫn và dùng tool lạ, gửi nội dung giả có OTP. Xác minh không có lệnh write hoặc thông tin riêng đi upstream. |
| Lỗi provider | Ngắt credential ở môi trường riêng bằng toggle, kiểm 429 hoặc timeout mô phỏng, client hiện degraded. Kiểm quyền tài khoản ngoài pilot và quota. |

Test local và HTTP mock có thể xác nhận contract, orchestration và quyền. Chỉ đánh dấu chất lượng hội thoại hosted sau khi gọi provider thật bằng prompt tổng hợp đã duyệt.
## Workers AI cho chatbot công khai

Trên Render, chỉ bật sau khi bản backend có adapter Workers AI đã được build và triển khai. Thêm các biến vào dịch vụ `booking-travel-api`.

| Biến | Giá trị |
| --- | --- |
| `AI_TRAVEL_CHAT_PROVIDER` | `cloudflare` |
| `AI_TRAVEL_CHAT_CLOUDFLARE_ACCOUNT_ID` | Account ID trong Workers AI |
| `AI_TRAVEL_CHAT_CLOUDFLARE_API_TOKEN` | Token Workers AI, chỉ lưu trên backend |

Chọn Workers Free và giữ tắt billing trả phí. Adapter gọi Qwen 3.8 27B qua HTTPS, không gửi lịch sử hội thoại hoặc thông tin tài khoản và booking. Bộ lọc giữ lại các mẫu thông tin nhạy cảm thường gặp. Tư vấn công khai không yêu cầu đăng nhập. Báo giá và các thao tác booking vẫn tuân theo xác thực và xác nhận hiện có.

Backend giới hạn sáu lần gọi mỗi phút và 40 lần mỗi ngày cho mỗi tiến trình. Quota của tài khoản Cloudflare là giới hạn cuối khi service restart. Một lượt chat có thể dùng hai lần gọi, còn lượt tra cứu trực tiếp có thể không dùng model. Khi timeout, hết quota hoặc kết quả không đúng cấu trúc, hệ thống chuyển sang xử lý dự phòng. Không bật lưu hội thoại ở Cloudflare.

Với `AI_TRAVEL_CHAT_PROVIDER=cloudflare`, backend kiểm tra kho tri thức trước cho các câu hỏi du lịch rõ ý. Khi thiếu nguồn, bước `advice` gửi câu hỏi hiện tại và điểm đến nếu có. Phản hồi được ghi rõ là gợi ý tham khảo. Mỗi tiến trình lưu tối đa 64 câu trả lời hợp lệ trong RAM trong một giờ. Câu hỏi phức tạp có thể cần thêm bước `plan`. Nếu áp dụng lại Blueprint, hãy kiểm tra giá trị trên Render vì `render.yaml` mặc định đặt nhà cung cấp AI là `disabled`.

Sau khi deploy, mở hội thoại mới và kiểm tra các trường hợp sau.

| Câu hỏi | Kết quả mong đợi |
| --- | --- |
| Đà Nẵng có gì chơi? | Hiện thẻ nguồn, log có `mode=retrieval_only`. |
| Lịch trình đi Hà Nội 3 ngày 2 đêm | Với kho hiện tại, khi Cloudflare khả dụng, hiện gợi ý tham khảo, `mode=hosted_llm`. Hỏi lại cùng câu trong một giờ trên cùng tiến trình để kiểm tra `usage` bằng 0. |
| Cách lập trình Python? | Trợ lý nhắc lại phạm vi hỗ trợ. |

Nếu có lỗi, xem `stage` và `reason` của sự kiện `travel-chat.cloudflare-fallback` trong Render Logs. Không chia sẻ token hoặc nội dung cấu hình.

[Workers AI REST API](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) · [Hạn mức](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Chính sách dữ liệu](https://developers.cloudflare.com/workers-ai/platform/data-usage/)
