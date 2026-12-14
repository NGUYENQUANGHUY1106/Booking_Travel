# Tiến độ Booking Travel AI

Nhánh cục bộ `feat/booking-travel-ai`, mốc `588e800`. Ngày 13/12/2026. Dùng tệp master plan ở `D:/BOOKING_TRAVEL_AI_MASTER_PLAN.md`, ngoài repo. Giữ nguyên dữ liệu ứng dụng hiện có.

| Phase | Trạng thái | Bằng chứng |
| --- | --- | --- |
| AI.00 · Baseline | PASS | [Hiện trạng](CURRENT_STATE.md), [khoảng trống](GAP_ANALYSIS.md), [baseline](BASELINE.md). Baseline lint, typecheck, build và 442 test API đạt. |
| AI.01 · Kiến trúc | PASS | [Kiến trúc](ARCHITECTURE.md), [chi phí](COST_PLAN.md). Dùng chung NestJS, Expo, inventory và quote. |
| AI.02 · BTIM | FAIL tiêu chí chất lượng | Train, export và parity đạt. Macro F1 test 0,606 chưa đạt 0,80. [Metrics](METRICS.md) |
| AI.03 · Provider | PASS trong phạm vi local | Qwen3 1.7B chạy CPU, API thật cho xếp hạng nguồn. Fallback mặc định không cần key. [Bằng chứng](evidence/local-llm.json) |
| AI.04 · RAG | PASS lexical | 45 câu có nguồn và 5 câu thiếu nguồn. Hybrid vector chưa chạy cho KB mới. [RAG evaluation](RAG_EVALUATION.md) |
| AI.05 · Hội thoại | PASS trong phạm vi demo | Slot, đối thoại có revision, chống truy cập phiên người khác, từ chối ngoài phạm vi và đọc công cụ thật. [Hợp đồng](API_CONTRACT.md) |
| AI.06 · Booking agent | PASS trong phạm vi demo | Tranh một phòng, chỉ một đơn; retry cùng quote, quote cũ, kiểm tra quyền, xem trước và hủy. [Bằng chứng](evidence/api-smoke.json) |
| AI.07 · UI | PASS Web | Chrome headless đăng nhập, hỏi, xem nguồn, chọn phòng, xem quote, xác nhận, mở danh sách và hủy. [Bằng chứng](evidence/browser-smoke.json) |
| AI.08 · Bảo mật và chi phí | PASS cho local, chưa nghiệm thu public | Scope, server checks, giới hạn request và local provider. Chưa triển khai giới hạn token cloud vì không bật cloud. [Bảo mật](SECURITY.md) |
| AI.09 · Demo | PASS | DB demo riêng, seed 6 khách sạn AI giả, setup, stop, restart, health và browser. [Bàn giao](HANDOFF.md) |
| AI.10 · Nghiệm thu | DEMO_WITH_LIMITATIONS | API, UI, PostgreSQL và model runtime đã chạy. Đích chất lượng classifier chưa đạt. [Test report](TEST_REPORT.md) |
| AI.11 · Chuẩn bị Internet | PASS tài liệu và cấu hình | [Deploy](DEPLOYMENT.md). Staging và public chưa triển khai. |
| AI.12 · Fine-tune LLM | NOT_RUN | Phase tùy chọn. Model tự huấn luyện là classifier BTIM. |

Các lỗi tìm thấy gồm kết nối Ollama khởi động chưa xong, giới hạn IP khi nhiều vai trò chạy chung máy và vòng dependency Nest khi nhúng chat vào module AI cũ. Đã giới hạn theo tài khoản đã xác thực, tách TravelChatModule và chạy lại regression.
