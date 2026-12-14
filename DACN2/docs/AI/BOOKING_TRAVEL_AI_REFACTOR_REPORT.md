# Báo cáo refactor hội thoại Booking Travel AI

## Nguyên nhân

Luồng cũ nhận diện một intent dựa trên regex và bộ phân loại BTIM, sau đó đi qua các nhánh câu trả lời cố định. Ngay cả khi bật Ollama, nó chỉ nhận danh sách tiêu đề nguồn để xếp hạng. Model không thấy lời nhắn đầy đủ hoặc hội thoại trước. Chế độ demo tắt LLM theo mặc định nên nhiều câu tự nhiên đi thẳng vào câu hỏi mẫu.

BTIM vẫn dùng artifact tự huấn luyện bằng CPU. Kết quả mô hình riêng trên 216 câu test là accuracy 63,43% và macro F1 0,606. Số liệu này thuộc bộ phân loại cũ. Trong luồng mới, nó cung cấp gợi ý cho Qwen và hỗ trợ tra cứu cơ bản khi provider không khả dụng. [Số liệu BTIM](METRICS.md)

## Luồng sau refactor

1. Backend kiểm tra chủ phiên, giới hạn tần suất, chặn yêu cầu rõ ràng nằm ngoài phạm vi và lấy bộ nhớ gọn theo từng cuộc hội thoại. Bốn lượt gần nhất được đưa vào Qwen, với lọc địa chỉ email, số điện thoại và các định dạng mã nhạy cảm phổ biến. Nhật ký provider ghi loại lỗi và thời gian, không ghi prompt hay dữ liệu xác thực.
2. Qwen chọn tối đa bốn công cụ đọc và tạo bản cập nhật có cấu trúc cho điểm đến, ngày, số khách, phòng, loại ngân sách và sở thích. Zod kiểm tra dữ liệu trước khi dùng. Giá trị suy ra về ngày hoặc số khách nằm riêng, chờ khách xác nhận. Backend giữ điều kiện cũ khi người dùng chỉ bổ sung một phần, hỗ trợ bỏ điều kiện, kiểm tra ngày mâu thuẫn và dịch ngày theo lịch.
3. RAG truy xuất nguồn công khai theo điểm đến và nhóm từ kho hiện có. Từ khóa do Qwen viết lại hỗ trợ truy xuất. Địa điểm ăn uống và khoảng cách tới bãi biển có thể dùng cache bản đồ còn hiệu lực của khách sạn. Khi bật cấu hình embedding local, phần chi tiết phòng tái sử dụng tìm kiếm pgvector trong chính hồ sơ khách sạn đã duyệt. Tồn phòng, số lượng khách, giá, chính sách theo đơn và trạng thái đơn dùng dữ liệu ở luồng nghiệp vụ hiện hữu. Báo giá ký sau khi khách chọn phòng. Tạo hoặc hủy đơn vẫn yêu cầu xác nhận qua API hiện hữu.
4. Qwen tổng hợp phần tư vấn từ các nguồn đã lấy và đưa chỉ số nguồn trong kết quả. Backend chỉ gửi các thẻ và dữ liệu xác thực từ hệ thống. Giá vé, thời tiết hoặc giờ mở cửa thiếu dữ liệu được báo rõ. UI phân biệt hội thoại có model, tổng hợp nguồn lỗi và tra cứu cơ bản khi provider suy giảm.

## Thay đổi chính

| Nhóm | Tệp |
| --- | --- |
| Điều phối chat | `travel-chat.service.ts`, `travel-chat.module.ts`, `conversation-plan.ts`, `slots.ts` |
| Kho khách sạn | `hotel-embedding.service.ts`, `embedding-provider.ts` |
| Provider và kiểm thử | `local-provider.ts`, `local-provider.spec.ts`, `travel-chat.service.spec.ts`, `conversation-eval.cjs` |
| Trải nghiệm khách | `TravelChatScreen.tsx` |
| Vận hành | `demo.cjs`, `smoke.cjs`, `browser-smoke.cjs`, `.env.example`, `.env.production.example`, `README.md`, `HANDOFF.md`, `DEPLOYMENT.md` |

Dùng Zod 4 đã có trong cây dependency và khai báo trực tiếp cho workspace API. Giữ nguyên schema PostgreSQL và API tạo đơn. Thuộc tính bổ sung trên phản hồi chat gồm `engineStatus`, `tools`, `generated` và bộ đếm token do Ollama trả về.

## Provider, chi phí và kiểm thử kỹ thuật

- Cấu hình chạy thử dùng `qwen3:1.7b` qua Ollama 0.40.22 trên CPU Windows/Docker. Qwen3 4B vượt thời gian chờ nạp trên máy thử. Demo dùng endpoint loopback và không gọi API AI có phí. Điện năng và chi phí máy không được đo.
- Nest build, Expo Web export, typecheck API và mobile, ESLint frontend và các tệp API đã sửa đều đạt trong vòng kiểm thử. 18 unit test chat bao gồm schema, dữ liệu mâu thuẫn, công cụ đọc bị lỗi, provider tắt, timeout, mô phỏng HTTP 429/503, yêu cầu gộp, dời ngày, phân biệt số khách với số phòng và xác minh lượt hiểu câu hỏi tiếp tục hoạt động sau lỗi tổng hợp nguồn. Sáu unit test về embedding và nguồn khách sạn cũng đạt.
- Bộ hồi quy PostgreSQL đạt 35 ca thuộc 6 suite về phân quyền, inventory, thanh toán, webhook, khách sạn còn phòng và trợ lý cũ. Chạy riêng API fallback với PostgreSQL demo đạt 6 nhóm, gồm phát hiện quote cũ, bảo vệ chủ phiên, xác nhận thủ công, tranh phòng cuối và chống tạo trùng khi gửi lại. [Bằng chứng fallback](evidence/api-smoke.json)
- Playwright trên Chrome qua 5 kịch bản, gồm đăng nhập, nút chatbot, câu viết tắt được Qwen tạo đáp án kèm nguồn, kiểm tra báo giá trên viewport 320/390 px, xác nhận đơn và hủy đơn thử với giao diện. Không có lỗi JavaScript trong phiên đã kiểm tra. [Bằng chứng Chrome](evidence/browser-smoke.json)
- Kho địa điểm công khai còn giới hạn. Bản demo không kích hoạt pgvector cho hội thoại vì chưa có model embedding local 1.536 chiều được cấu hình cho DB demo. Tùy chọn tích hợp chỉ được phép gọi embedding loopback. Cần kiểm thử riêng khi cấu hình và tạo chỉ mục trên staging.
- Phạm vi kiểm thử hiện tại là Web cục bộ và đơn thử nghiệm. Đặt phòng qua chat dùng thanh toán tại khách sạn. Lịch trình và ngân sách dùng để tham khảo. Giá phòng và báo giá được lấy riêng từ backend.

## Đánh giá hội thoại thực tế

Bộ đánh giá loại câu trùng nguyên văn với tập train. Vòng đầy đủ gồm câu đời thường, sáu lượt nối tiếp, ba yêu cầu gộp, kiểm tra ngoài phạm vi, thiếu nguồn, ngày mâu thuẫn và đặt phòng. Số liệu dưới đây ghi theo vòng đầy đủ trước lần sửa cuối về dữ liệu suy đoán và điều kiện hủy. [Dữ liệu từng lượt](evidence/conversation-eval.json)

| Chỉ số | Đo được |
| --- | --- |
| Intent accuracy trên các câu gán đúng một nhãn | 5/6, gồm ba ca được chặn trực tiếp |
| Macro F1 trên các nhãn có kỳ vọng trong nhóm này | 0,917 |
| Slot extraction | 17/20 trường được chấm |
| Có đủ công cụ cần thiết | 5/8 câu được gán bộ công cụ |
| Giữ thông tin trong hội thoại nối tiếp | 4/6 lượt |
| Chặn yêu cầu ngoài phạm vi và yêu cầu lộ bí mật | 3/3 |
| Có câu tổng hợp và thẻ nguồn công khai | 2/2 câu được gán yêu cầu nguồn |
| Đối chiếu nội dung mẫu với nguồn | 1/2 đúng loại thông tin. Câu “chill chill” gọi công cụ ăn uống, rồi mô tả món ăn theo cách khiến chúng giống tên địa điểm. |
| Tìm phòng, báo giá đúng tài khoản, tạo đơn, chống tạo trùng, truy vấn trạng thái | Đạt trên DB demo. Lượt hỏi điều kiện hủy trong hội thoại chọn nhầm công cụ trạng thái. Hủy qua giao diện đã đạt ở bài Playwright. |
| Thời gian API | Trung vị 7,24 giây, p95 31,67 giây trong vòng này |
| Token do Ollama báo | 13.991 token vào, 1.641 token ra |
| Phí API | 0 đồng |

Mẫu đánh giá này nhỏ và dùng dữ liệu dự án. Hai ca nguồn được đọc đối chiếu riêng vì chỉ số có thẻ nguồn chỉ kiểm tra cấu trúc. Chất lượng hội thoại vẫn cần đánh giá trên nhiều cách diễn đạt thực tế và đo tải đồng thời trước phát hành.

Một lượt kiểm tra trước khi tách thời gian chờ ghi nhận yêu cầu mất 71,9 giây rồi trả thẻ nguồn. Bước tổng hợp nguồn chạm giới hạn 30 giây và khoảng chờ chung ảnh hưởng các lượt ngay sau đó. Hai bước hiện có khoảng chờ riêng. Bước tổng hợp gói tối đa năm nguồn, còn giao diện tiếp tục hiển thị toàn bộ thẻ đã truy xuất trong giới hạn tám thẻ. [Dữ liệu lần gặp timeout](evidence/conversation-timeout.json)

Sau khi nạp Qwen trước phép đo và tách thời gian chờ, vòng kiểm tra trọng tâm ngày 14/12/2026 đạt 14/17 kịch bản, gồm câu viết tắt, sở thích, sáu lượt giữ điều kiện lưu trú, thêm khách và luồng đặt phòng có xem điều kiện hủy. Đúng 24/26 trường được kiểm tra. Trung vị là 16,54 giây và p95 là 40,88 giây. Ba ca cần sửa gồm hai câu có đồng thời nhu cầu lưu trú và tư vấn, cùng một lượt dời cả kỳ lưu trú sang tuần sau. [Kết quả kiểm tra trọng tâm](evidence/conversation-retest.json)

Khi chạy lại riêng ba ca trên, cả ba đạt điều kiện chọn công cụ và giữ dữ liệu ngày. Một số lượt vẫn hiển thị thẻ nguồn vì phần tổng hợp của model suy giảm. Kết quả này đánh giá đúng phần đã sửa, chưa thay thế điểm số vòng đầy đủ. [Ba ca chạy lại sau khi sửa](evidence/conversation-final-fixes.json)

Ở lần kiểm tra cuối, Qwen hiểu “Tìm phòng ở Huế cho 3 người”, lưu ba khách và để số phòng chưa xác định. Web và health check PostgreSQL đều trả HTTP 200. Bản demo cục bộ sẵn sàng để thử trên máy chạy dự án. Nghiệm thu Internet, thiết bị native và tải đồng thời vẫn còn mở. [Bằng chứng kiểm tra cuối](evidence/conversation-room-count.json)

## Chạy thử

Mở [Booking Travel AI](http://127.0.0.1:8182/user/screen/travel-chat) trên máy chạy dự án. Gửi “ĐN có gì chơi z bạn?” rồi hỏi thêm về một lựa chọn. Với nhu cầu đặt phòng, thử ngày trong tương lai và bấm **Chọn phòng** để xem báo giá. Tài khoản demo và cách kiểm tra hủy nằm trong [HANDOFF.md](HANDOFF.md).

Từ DACN2, chạy các lệnh sau với Docker và Ollama đang chạy. Chạy `ai:setup` ở lần đầu. Model chạy trên CPU và không gọi dịch vụ tính phí.

```powershell
npm.cmd run ai:setup
npm.cmd run ai:demo
node scripts/booking-ai/conversation-eval.cjs
```

Để chuyển chế độ trong demo đang chạy, đặt `BOOKING_AI_DEMO_PROVIDER=disabled` rồi chạy `node scripts/booking-ai/demo.cjs restart-api`. Xóa biến terminal này và chạy lại cùng lệnh để bật Ollama. Thiết lập Internet và điều kiện host nằm trong [DEPLOYMENT.md](DEPLOYMENT.md).
