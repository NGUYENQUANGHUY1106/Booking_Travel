# Phase 10 · Giao diện các tính năng AI

Ngày 11/12/2026 · Nhánh `refactor/luxury-travel-ai` tiếp tục từ Batch 11 Admin. Mục tiêu của Customer là tìm và đánh giá chỗ ở, của Partner là vận hành khách sạn, và của Admin là xác minh cảnh báo. Dùng Be Vietnam Pro, nền ivory, bề mặt trắng và màu semantic cho dữ liệu cần chú ý. Điểm nhấn của Admin là mức rủi ro kèm chữ, nguồn và lịch sử điều tra.

## Kiểm kê theo mã nghiệp vụ

API trong bảng dùng tiền tố `/api`. Cột cuối ghi cách hiển thị tương ứng với khả năng hiện tại.

| Mã | Điểm vào và file chính | Nguồn và xử lý | Thay đổi giao diện |
| --- | --- | --- | --- |
| ST-AI-01 · Trợ lý du lịch | Customer `ai-home`, `ai-search`, `ai-history`, `ai-unavailable` · `traveler/AiScreens.tsx` | `POST /ai/assistant/messages`, context, phiên khách/tài khoản, consent và nguồn provider | Gọn gợi ý, nhãn nguồn trả lời, trạng thái đang gửi và lỗi, giữ kết quả là chỗ ở công khai |
| ST-AI-02 · Smart Search | Customer `ai-search` · `AiScreens.tsx`, `public-hotels.ts` | UI gọi assistant, backend dùng parser Smart Search và truy vấn khách sạn. `POST /ai/smart-search` cũng tồn tại, hiện không có màn gọi trực tiếp hook đó | Điều kiện đã nhận diện, hỏi lại hoặc chọn ngày, thẻ kết quả và truy cập bộ lọc thường |
| ST-AI-03 · Gợi ý cá nhân hóa | Customer Home · `traveler/HomeScreen.tsx`, `hotel-recommendations.ts` | `GET /ai/hotel-recommendations`, sở thích đã khai báo, điểm đánh giá và điều kiện lưu trú | Giữ mục gợi ý theo nguồn hiện có, áp dụng trình bày mới ở phần giải thích từng khách sạn |
| ST-AI-04 · Điểm phù hợp | Customer Home · `traveler/HotelMatchExplanation.tsx` | Cùng API recommendations, từng yếu tố có điểm và tổng điểm riêng | Điểm và phần mở/thu gọn lý do đọc được bằng bàn phím, giữ fallback khi thiếu điểm |
| ST-AI-05 · So sánh | Customer danh sách so sánh và điểm vào `ai-compare` · `traveler/HotelComparisonInsight.tsx` | `POST /ai/hotel-comparison`, nguồn Gemini hoặc dữ liệu cơ sở | Phân nhóm tiêu chí, nhãn nguồn rõ. Điểm vào một khách sạn ghi thông tin đang chọn, dẫn sang bảng so sánh thực |
| ST-AI-06 · Tóm tắt đánh giá | Chi tiết khách sạn, màn AI Customer, phân tích Partner, kiểm duyệt Admin · `ai-review-summary/ReviewSummaryCard.tsx` | `GET /ai/hotels/:id/review-summary`, mẫu nhận xét công khai, cache và trạng thái provider | Tiêu đề, nhãn cỡ mẫu, tỷ lệ cảm xúc, thao tác mở/đóng báo cáo và trạng thái tải |
| ST-AI-07 · Lịch trình sau booking | Customer chi tiết booking đủ điều kiện · `traveler/TravelPlannerCard.tsx` | `POST /ai/travel-planner/:bookingId`, Gemini hoặc lịch trình cơ bản từ dữ liệu | Nhãn nguồn và lỗi rõ. Điểm vào lịch trình mẫu hiện hành được ghi là mẫu |
| ST-AI-08 · Dự toán và hành lý | Customer `budget-planner`, `smart-packing` · `traveler/AiScreens.tsx` | Store cục bộ, tham chiếu giá phòng đang có và phần chi phí giả định | Hiển thị rõ khoản giả định. Checklist thao tác bàn phím được, có nhãn đã/chưa chuẩn bị. Chưa có API sinh ngân sách hoặc hành lý |
| ST-AI-09 · Phân tích giá | Customer `price-insight`, phần giá trong luồng đặt phòng · `traveler/PriceInsightCard.tsx` | `POST /ai/price-insight`, báo giá và lịch sử giá theo nhóm so sánh | Nổi bật giá hiện tại cùng khoảng tham chiếu, giữ điều kiện độ tin cậy và dữ liệu thiếu |
| ST-AI-10 · Gợi ý giá cho Owner | Partner `pricing-ai`, `pricing-ai-confirm` · `hotel-owner/screens/OwnerPricingAiScreen.tsx` | `/owner/hotels/:hotelId/rooms/:roomId/pricing/suggestions`, quy tắc lấp đầy, xem trước, áp dụng hoặc bỏ qua | Giá hiện tại và giá gợi ý có nhãn riêng theo đêm, giữ xác nhận và hạn gợi ý |
| ST-AI-11 · Dự báo Owner | Partner `forecast` · `hotel-owner/screens/OwnerForecastScreen.tsx` | `/owner/forecast/*`, công suất, giá trị lưu trú, tiền có thể thu và kết quả đã lưu | Nhãn ước lượng/thiếu dữ liệu, phiên bản phương pháp và ghi chú về khoảng dự báo |
| ST-AI-12 · Trợ lý khách sạn | Partner `ai-support` và hội thoại Partner/Customer · `OwnerAiSupportScreen.tsx`, `chat/ConversationScreen.tsx` | `/owner/hotels/:hotelId/ai-support` và `/preview`. Hội thoại dùng draft, câu trả lời từ hồ sơ duyệt và chuyển tiếp cho Owner | Trạng thái trợ lý, xem trước có nguồn, đề xuất/handoff và thao tác tải lại khi lỗi |
| ST-AI-13 · Cảnh báo bất thường | Admin `/admin/fraud`, `/admin/detail/fraud?id=…` · `admin/fraud/screens.tsx`, điểm vào trong `AdminShell.tsx` | `/admin/fraud-flags/*`, bằng chứng theo revision, nhật ký, thông báo và Socket.IO | Bố cục ưu tiên hàng đợi và điều tra, trình bày bên dưới |
| ST-AI-14 · Embedding/RAG | Backend `modules/ai/hotel-embedding*` và `assistant-retrieval.service.ts` | Lập chỉ mục, truy xuất hồ sơ công khai theo quyền và cấu hình | Chưa có màn vận hành embedding trực tiếp trong app. Trợ lý hiển thị nguồn theo response hiện có |

## ST-AI-13 · Trước và sau

| Khu vực | Trước | Sau |
| --- | --- | --- |
| Danh sách | Thống kê vận hành nằm trên bảng cảnh báo. Mã và toàn bộ chi tiết xếp trong một hàng văn bản dài | Hàng đợi lên đầu, sau đó là bộ lọc và bản ghi. Mỗi hàng có lý do, đối tượng, mốc phát hiện, số nguồn, mức, điểm, trạng thái và người phụ trách |
| Chi tiết | Mức, điểm, trạng thái và nguồn trộn trong thẻ màu | Điểm và mức ở đầu, sau đó là đối tượng, quy tắc, phiên bản, thời gian phát hiện, dữ liệu và đánh giá gần nhất. Mỗi nguồn có đường mở phù hợp |
| Bằng chứng và kết luận | Thuộc tính nguồn và kết quả khó quét, lịch sử điều tra chỉ có loại sự kiện và thời gian | Danh sách bằng chứng giữ thông tin bản ghi, lý do và số liệu. Lịch sử hiển thị lý do khi response có trường tương ứng |
| Thông báo | Số cảnh báo và tên đi chung chuỗi, trạng thái gửi còn mã kỹ thuật | Badge và nhãn đọc riêng, có trạng thái kết nối, cập nhật cần tải lại và lịch sử gửi có nhãn, ngày gửi/lỗi khi có dữ liệu |
| Lỗi/rỗng | Chỉ báo tải và mô tả thiếu ngữ cảnh | Skeleton, cảnh báo lỗi có thử lại, phân biệt chưa có cảnh báo và bộ lọc không có kết quả |

| Backend | Hiển thị | Token |
| --- | --- | --- |
| `LOW` | Mức Thấp | `risk.low` |
| `MEDIUM` | Mức Trung bình | `risk.medium` |
| `HIGH` | Mức Cao | `risk.high` |
| Critical | Chưa có trong enum hoặc response ST-AI-13 | `risk.critical` có trong Design System và chưa được gán cho cảnh báo |

Giao diện đọc trực tiếp `severity` và `score`. Điểm 0–100 biểu thị ưu tiên điều tra. Backend hiện trả `RULES_ONLY`. Nguồn chi tiết dùng detector, phiên bản và bản ghi gốc. Badge Admin tiếp tục đọc summary theo từng phiên. Admin có thể nhận điều tra, đánh dấu đã xem, kết luận, mở nguồn, xem trước/gửi yêu cầu xác minh, liên kết biện pháp và đóng hồ sơ theo các điều kiện hiện hành.

## Kiểm tra

1. Dùng Admin đủ quyền mở Cảnh báo AI. Kiểm tra badge, kết nối trực tiếp, tìm kiếm và từng mức được API hỗ trợ. Đổi bộ lọc và xác minh trạng thái rỗng.
2. Mở cảnh báo có booking hoặc giao dịch liên kết. Đối chiếu các mốc, mở bằng chứng, đánh dấu đã xem, nhận điều tra và kiểm tra lý do bắt buộc. Kiểm tra lại lịch sử và trạng thái.
3. Thực hiện cập nhật từ phiên Admin khác trên dữ liệu thử. Kiểm tra banner realtime, tải lại và bộ đếm. Tắt API để thử lỗi, sau đó kết nối lại.
4. Dùng khách, Owner và Admin giới hạn để kiểm tra guard quyền. Với Partner, kiểm tra forecast, preview trả lời, gợi ý giá và trạng thái thiếu dữ liệu. Với Customer, thử trợ lý, nguồn so sánh, giải thích, tóm tắt đánh giá và lịch trình sau booking.

Nest build, Expo export Web/iOS/Android, lint, typecheck và 55 test frontend đạt. Nhóm API có 106 test đạt và 4 skip theo cấu hình. Sáu suite HTTP E2E AI có 9 test đạt trên PostgreSQL thử nghiệm. Chrome kiểm tra các luồng Admin trên cùng backend, mở 8 màn Customer, 3 màn Partner và thử lỗi API trên trợ lý, tóm tắt và cấu hình trợ lý.

Ảnh trước/sau của luồng Admin lưu tại `%TEMP%/booking-ai-phase10-captures`. Kiểm thử provider AI thật, push trên thiết bị và tương tác iOS/Android thật còn ngoài lượt xác minh. Thay đổi của Batch 11 vẫn nằm trên working tree hiện tại.
