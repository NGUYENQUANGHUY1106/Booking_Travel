# Báo cáo kiểm thử

**Kết luận DEMO_WITH_LIMITATIONS.** Các tác vụ chat, báo giá, xác nhận và hủy đã chạy trên PostgreSQL demo. Trạng thái này phản ánh chất lượng classifier còn dưới mục tiêu.

| Nhóm | Kết quả đã chạy |
| --- | --- |
| Baseline | Lint, typecheck và build đạt. Jest API 442 đạt, 11 skip theo cấu hình. |
| ML-01/02/04 | Train/offline export, split theo group, checksum và parity TypeScript trên 216 câu đạt. Đã kiểm tra thiếu hoặc hỏng artifact, model trả trạng thái hỏi rõ. |
| ML-03 | FAIL mục tiêu. Macro F1 0,606, OUT_OF_SCOPE precision 0,667, recall 1,000. [Báo cáo đầy đủ](evidence/intent-metrics.json) |
| NLU, RAG và lịch trình | Ngày ISO/ngày tương đối, kỳ nhận/trả, diễn giải thiếu ngày, tư vấn có nguồn và lịch trình 3 ngày có tổng hạn mức đúng đã kiểm tra. Recall@5 1,0 trên tập demo. [Evidence](evidence/intent-runtime.json) |
| Booking và bảo vệ | Kiểm tra DB thật: xem quote chưa tạo đơn, quote mất hiệu lực khi đổi ngày, tranh phòng cuối chỉ một đơn, retry trả cùng đơn, từ chối token/ID sai, owner khác không đọc hoặc hủy, hoàn nguyên phòng sau hủy. [API smoke](evidence/api-smoke.json) |
| Payment lifecycle | Pay-at-hotel và hủy trên DB demo. Bộ hồi quy payment hiện có kiểm tra webhook và hold expiry trong môi trường test. Không gửi giao dịch bên ngoài. |
| Browser desktop engine · viewport 390 px | 5 kịch bản với Chrome headless từ đăng nhập, chat có nguồn, quote, đặt phòng, xác nhận danh sách đến hủy. [Browser smoke](evidence/browser-smoke.json) |
| Regression unit | Lint, typecheck và Nest build đạt. Jest API 446 test đạt, 11 skip theo cấu hình, gồm 4 ca mới cho provider. Frontend 55/55 logic test đạt. |
| REG-01 · API/PostgreSQL | 6 suite và 35 test đạt ngày 13/12/2026. Bao gồm quyền, inventory, payment, webhook, hotel availability và trợ lý cũ. Tái hiện lỗi dependency ở vòng trước và xác minh lại sau khi tách module. |
| LLM thực | Qwen3 CPU, 2 yêu cầu trả mode local, giữ source ID hợp lệ. Ngoài phạm vi bị chặn. [LLM smoke](evidence/local-llm.json) |
| DEP-01 và START-01 | Cấu hình production từ chối khởi động demo. Chạy setup lần hai không còn migration chờ, giữ volume khi stop và xác minh app sau khi bật lại. |
| Chưa xác minh | Hybrid RAG cho kho mới, cloud quota/hosting, thiết bị native, bộ accessibility với screen reader, đổi ngày đơn đã đặt, giá vé hoặc thời tiết realtime, fine-tuning LLM. |

Lệnh chính: `npm.cmd run ai:train`, `npm.cmd run ai:evaluate`, `npm.cmd run ai:setup`, `npm.cmd run ai:demo`, `npm.cmd run ai:smoke`, `node scripts/booking-ai/demo.cjs regression`, `node scripts/booking-ai/demo.cjs local-smoke`, `npm.cmd run lint`, `npm.cmd run typecheck`. Browser smoke dùng `scripts/booking-ai/browser-smoke.cjs` với Playwright Core và Chrome hiện có. Ảnh kiểm thử nằm trong thư mục tạm.
