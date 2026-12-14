# Luồng đặt và hủy

Tìm ngày và số khách → kiểm tra tồn theo từng đêm → chọn kết quả của phiên → quote có hạn → nhập thông tin khách → xác nhận → mở đơn trong Đặt phòng của tôi. Hồ sơ thanh toán tại chỗ hiển thị đúng trạng thái do API trả về.

Báo giá của chat gắn chủ phiên, phiên xác thực, phòng và revision. API tạo đơn khóa khách sạn và phòng theo thứ tự ổn định, kiểm tra lại giá và inventory rồi ghi giao dịch. Cùng revision và phòng có khóa quote ổn định để retry. Hủy gọi đúng preview và xác nhận của nhánh đã có. Đổi ngày đơn đã đặt được hướng dẫn liên hệ cơ sở lưu trú. Không có thanh toán thực trong demo.
