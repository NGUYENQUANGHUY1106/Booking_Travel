# Rollback SePay

1. Dừng tạo đơn SePay mới. Với Sandbox, đặt `PAYMENT_SEPAY_ENABLED=false`, giữ luồng trả tại khách sạn, kiểm tra trạng thái dịch vụ. Ghi danh sách giao dịch chờ từ dashboard trước khi thay cấu hình.
2. Nếu từng mở Live, ngừng tạo đơn theo quy trình đã duyệt, chờ các lệnh chuyển khoản đang thực hiện và đối soát trước khi tắt webhook hoặc xoay khóa. Không loại bỏ biên nhận đang chờ. Trong thời gian tắt, ghi nhận các lần gửi lại thất bại tại SePay và replay sau khi khôi phục.
3. Chọn bản backend ổn định đã hiểu enum `SEPAY`; rollback frontend sau khi xác nhận tương thích. Dữ liệu đã ghi có thể không đọc được bằng client Prisma từ trước migration, do đó cần forward fix thay vì deploy lại client cũ có enum thiếu.
4. Kiểm tra API readiness, tạo booking tại khách sạn trên môi trường thử và rà các case đối soát. Giữ cột và khóa hiện có. Khôi phục backup chỉ dùng khi có quyết định phục hồi riêng và đã đối chiếu các đơn/giao dịch phát sinh sau thời điểm backup.
