# Kết quả kiểm thử SePay

Trạng thái **LOCAL READY cho luồng thử nghiệm**. SePay Test mode chính thức, Render và Supabase cloud chưa được nghiệm thu với bản mới. Các webhook cục bộ được ký vào dữ liệu giả, không tạo giao dịch ngân hàng.

| Kiểm tra | Kết quả |
| --- | --- |
| Build NestJS, Expo Web với URL công khai, lint và TypeScript hai workspace | Đạt. |
| Migration trên PostgreSQL 18 trong Docker, bind loopback | Áp dụng chuỗi 91 migration từ DB rỗng, gồm `20261214180000_sepay_payments`. Prisma xác nhận schema cập nhật đầy đủ. |
| Bộ kiểm thử backend và tích hợp trên DB cô lập | 519 đạt, 6 bỏ qua. |
| Hai bộ HTTP E2E về Payment trên DB cô lập | 15 đạt. Bao gồm thanh toán tại khách sạn, simulator và webhook SePay ký HMAC gửi đồng thời. |
| Bảo mật và đối soát | Kiểm tra chữ ký sai, timestamp cũ, tài khoản nhận sai, khách xem payment tài khoản khác, giao dịch trùng, không khớp mã, thiếu/thừa tiền, webhook đến sau deadline, từ chối khởi tạo trả tại khách sạn cho booking đã chọn SePay. |
| Expo | Các suite traveler, owner dashboard và admin đạt. Chrome kiểm tra luồng đăng nhập thật trên backend thử, QR ở 1440 px và 390 px, sao chép clipboard, polling/kiểm tra trạng thái và chuyển đến trang thành công. |
| Luồng nghiệp vụ | Tạo booking và payment qua API thật trong môi trường thử. Hai khách tranh phòng cuối có một booking thành công và một HTTP 409. Hủy đơn chưa trả tiền chuyển CANCELLED, hủy đơn đã trả tạo hồ sơ hoàn REFUND_PENDING. Kiểm tra tạo hóa đơn và thông báo. |
| Booking qua AI | Gửi câu hỏi kèm ngày vào AI, lấy báo giá qua Booking Agent, xác nhận booking SePay và mở QR trong Chrome. Luồng này kiểm tra tìm phòng và báo giá cục bộ. Nhà cung cấp LLM trực tuyến cần kiểm tra riêng. |
| Read-only production | Web, database readiness và API phương thức thanh toán trả HTTP 200. API hiện công khai `payAtHotel=true`, `simulator=false`. Không kiểm tra được commit đang chạy từ dashboard riêng. |
| Secrets và dependency | Kiểm tra diff và file mới bằng mẫu nhận dạng secret thông dụng không thấy khóa thực. Lockfile chỉ thêm `expo-clipboard`. `npm audit --omit=dev` báo 7 mục mức trung bình trong hệ Expo/SVG, không có mức cao hoặc nghiêm trọng. |
| Rehearsal nâng cấp kiểu Supabase | Dùng ảnh Supabase PostgreSQL 17.12 cô lập. Chạy 90 migration nền với `public,extensions`, thêm biên nhận cũ thử, tạo backup custom và đọc TOC, áp dụng riêng `20261214180000_sepay_payments`. Prisma xác nhận 91 migration. Biên nhận cũ và bốn bảng nghiệp vụ vẫn tồn tại. Restore archive vào database cô lập khác xác minh đủ 90 migration và biên nhận thử trước nâng cấp. |

Lần đầu bộ tích hợp hoàn tiền chạy trên DB local cũ gặp thiếu cột mới. Lần chạy trên DB cô lập đã áp dụng migration đạt. Bộ HTTP thanh toán cũ cần fixture từ seed; sau khi nạp seed vào **DB cô lập**, cả hai suite đạt.

Các lệnh kiểm tra gồm `npm.cmd run build`, `npm.cmd run build:web` với hai URL HTTPS công khai, `npm.cmd run lint`, `npm.cmd run typecheck` và `npm.cmd run test`. Bộ HTTP E2E dùng `RUN_DB_PAYMENT_E2E=1` cùng `DATABASE_URL` trỏ DB test. Hai file kiểm tra là `payments-db.e2e-spec.ts` và `payment-webhook-db.e2e-spec.ts`.

Chưa kiểm thử trên app native, webhook do SePay Test mode gửi đến Render, cold start với retry của SePay, đối soát tự động qua API, hoặc giao dịch/hoàn tiền thật. Trước khi mở nhận tiền thật, cần nghiệm thu tài khoản nhận, số liệu đối soát khi gián đoạn và xác minh chứng từ hoàn tiền.
