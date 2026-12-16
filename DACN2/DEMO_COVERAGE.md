# Ma trận dữ liệu demo liên kết

Nguồn ID/tên: `BOOKING_TRAVEL_JIRA_NHOM_2_NGUOI.docx` (assert 90 Story + 12 Task).
As-of và số bản ghi thực tế: `.local-media/demo-personas-manifest.json` sau khi seed.
Chỉ `IMPLEMENTED_DEMO` là endpoint đã trả HTTP thành công trong kiểm thử local. `PARTIAL` có fixture thật nhưng chưa kiểm tra trọn UI/AC. `NOT_DEMOABLE` nghĩa là seed này chưa cung cấp bằng chứng, **không kết luận code chưa triển khai**.
Các route mô tả điểm vào; màn con dùng dynamic route của Expo. Không có dữ liệu thời tiết, AI, push, OAuth hoặc cổng thanh toán thật được ngụy tạo.

| ID | Chức năng | Đánh giá | Entity / fixture | Tài khoản | Màn / bằng chứng | Điều kiện & hạn chế |
|---|---|---|---|---|---|---|
| ST-ADM-01 | Admin Dashboard | IMPLEMENTED_DEMO | Demo namespace: User/Hotel/Booking | Admin hỗ trợ | /admin; GET /api/admin/dashboard/summary: 200 | API local PASS; UI chưa kiểm thử trên thiết bị. |
| ST-ADM-02 | Quản lý người dùng và trạng thái tài khoản | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-ADM-03 | Xét duyệt hồ sơ Chủ khách sạn | PARTIAL | HotelOwnerApplication,OwnerApplicationAudit | Admin hỗ trợ | /admin | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-ADM-04 | Kiểm duyệt khách sạn | PARTIAL | HotelSubmission,HotelSubmissionAudit | Admin hỗ trợ | /admin | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-ADM-05 | Ẩn, đình chỉ và khôi phục khách sạn | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-ADM-06 | Giám sát booking | IMPLEMENTED_DEMO | Demo namespace: User/Hotel/Booking | Admin hỗ trợ | /admin/bookings; GET /api/admin/bookings: 200 | API local PASS; UI chưa kiểm thử trên thiết bị. |
| ST-ADM-07 | Giám sát thanh toán và hoàn tiền | IMPLEMENTED_DEMO | Demo namespace: User/Hotel/Booking | Admin hỗ trợ | /admin/payments; GET /api/admin/refunds: 200 | API local PASS; UI chưa kiểm thử trên thiết bị. |
| ST-ADM-08 | Quản lý Report và kiểm duyệt Review | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-ADM-09 | Khuyến mãi/Voucher toàn nền tảng | PARTIAL | OwnerPromotion | Admin hỗ trợ | /admin | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-ADM-10 | System Analytics, Audit Log và AI Fraud Flags | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-01 | AI Travel Assistant | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-02 | AI Smart Search | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-03 | Gợi ý khách sạn cá nhân hóa | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-04 | AI Hotel Match Score và giải thích | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-05 | AI so sánh khách sạn | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-06 | Tóm tắt và phân tích cảm xúc Review | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-07 | AI Travel Planner sau booking | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-08 | AI Budget Planner và Smart Packing | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-09 | AI Price Insight cho người đặt phòng | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-10 | AI Dynamic Pricing Assistant cho Owner | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-11 | Dự báo Occupancy và Revenue cho Owner | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-12 | AI Customer Support Assistant cho khách sạn | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-13 | Phát hiện bất thường/gian lận | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AI-14 | RAG/Embedding pipeline cho dữ liệu khách sạn | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AUTH-01 | Đăng ký tài khoản người dùng | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AUTH-02 | Xác minh OTP / email | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AUTH-03 | Đăng nhập | IMPLEMENTED_DEMO | Demo namespace: User/Hotel/Booking | User/Owner/Admin | /auth/login; POST /api/auth/login: 4/4 | API local PASS; UI chưa kiểm thử trên thiết bị. |
| ST-AUTH-04 | Làm mới access token | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AUTH-05 | Quên mật khẩu / đặt lại mật khẩu | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AUTH-06 | Đăng xuất và quản lý phiên | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AUTH-07 | Đăng nhập Google | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-AUTH-08 | Phân quyền RBAC và kiểm tra sở hữu tài nguyên | IMPLEMENTED_DEMO | Demo namespace: User/Hotel/Booking | User A/B | /user/bookings; GET booking khác chủ: 403 | API local PASS; UI chưa kiểm thử trên thiết bị. |
| ST-BKG-01 | Tạo báo giá booking (Booking Quote) | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-BKG-02 | Tạo booking và thông tin khách lưu trú | PARTIAL | Booking | User A/B | /user/bookings | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-BKG-03 | Áp dụng voucher/khuyến mãi | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-BKG-04 | Khởi tạo thanh toán | PARTIAL | Payment | User A/B | /user/bookings | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-BKG-05 | Xác thực callback/webhook thanh toán | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-BKG-06 | Xác nhận booking và tạo QR | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-BKG-07 | Xem danh sách và chi tiết booking | IMPLEMENTED_DEMO | Demo namespace: User/Hotel/Booking | User A | /user/bookings; GET booking cùng chủ: 200 | API local PASS; UI chưa kiểm thử trên thiết bị. |
| ST-BKG-08 | Hủy booking | PARTIAL | Booking | User B | /user/bookings | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-BKG-09 | Yêu cầu và xử lý hoàn tiền | PARTIAL | RefundRequest | User B/Admin | /user/bookings | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-BKG-10 | Hóa đơn / biên nhận booking | PARTIAL | Booking,Payment | User A | /user/bookings | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-BKG-11 | Nhắc check-in / check-out | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-BKG-12 | Inventory hold và tự giải phóng khi hết hạn thanh toán | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-COM-01 | Tạo cuộc trò chuyện User ↔ Hotel Owner | PARTIAL | Conversation | User A/B,Owner | /user/messages | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-COM-02 | Nhắn tin realtime | PARTIAL | Message | User A/B,Owner | /user/messages | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-COM-03 | Gửi ảnh, file, vị trí và Booking Card | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-COM-04 | Trạng thái đã đọc và danh sách hội thoại | PARTIAL | Message | User A/B,Owner | /user/messages | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-HTL-01 | Trang chủ khám phá khách sạn | PARTIAL | Hotel | User A/B | /user/search | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-HTL-02 | Tìm kiếm khách sạn theo điều kiện lưu trú | PARTIAL | Hotel | User A/B | /user/search | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-HTL-03 | Bộ lọc nâng cao và sắp xếp | PARTIAL | Hotel | User A/B | /user/search | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-HTL-04 | Tìm kiếm trên bản đồ / Search this area | PARTIAL | Hotel | User A/B | /user/search | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-HTL-05 | Tìm khách sạn gần tôi / gần điểm mốc | PARTIAL | Hotel | User A/B | /user/search | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-HTL-06 | Xem chi tiết khách sạn | IMPLEMENTED_DEMO | Demo namespace: User/Hotel/Booking | User A | /user/search; GET hotel APPROVED: 200, PENDING: 403 | API local PASS; UI chưa kiểm thử trên thiết bị. |
| ST-HTL-07 | Địa điểm lân cận của khách sạn | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-HTL-08 | Xem danh sách loại phòng và chi tiết phòng | PARTIAL | Room | User A/B | /user/search | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-HTL-09 | Kiểm tra phòng trống theo ngày | PARTIAL | Booking,RoomInventoryBlock | User A/B | /user/search | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-HTL-10 | Yêu thích và Wishlist | PARTIAL | Wishlist,Favorite | User A/B | /user/search | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-HTL-11 | So sánh khách sạn | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-HTL-12 | Theo dõi giảm giá phòng | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-HTL-13 | Thông báo khi phòng có lại | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-HTL-14 | Báo cáo khách sạn | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-NTF-01 | Thông báo in-app và push notification | PARTIAL | UserNotification | User A/B,Owner | /hotel-owner/notifications | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-NTF-02 | Cài đặt thông báo | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-OWN-01 | Đăng ký trở thành Chủ khách sạn | PARTIAL | HotelOwnerApplication | Owner A | /hotel-owner | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-OWN-02 | Theo dõi kết quả xác minh Owner | PARTIAL | HotelOwnerApplication | Owner A | /hotel-owner | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-OWN-03 | Dashboard Chủ khách sạn | PARTIAL | Hotel,Booking,Payment | Owner A | /hotel-owner | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-OWN-04 | Tạo và cập nhật hồ sơ khách sạn | PARTIAL | Hotel | Owner A | /hotel-owner | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-OWN-05 | Quản lý vị trí, tiện nghi và media khách sạn | PARTIAL | HotelMedia | Owner A | /hotel-owner | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-OWN-06 | Gửi khách sạn để Admin kiểm duyệt | PARTIAL | HotelSubmission | Owner A | /hotel-owner | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-OWN-07 | Quản lý loại phòng và hình ảnh phòng | PARTIAL | Room | Owner A | /hotel-owner | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-OWN-08 | Lịch phòng trống và khóa phòng | PARTIAL | RoomInventoryBlock | Owner A | /hotel-owner | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-OWN-09 | Quản lý giá phòng theo ngày/mùa | PARTIAL | RoomPricingRule | Owner A | /hotel-owner | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-OWN-10 | Tạo khuyến mãi của khách sạn | PARTIAL | OwnerPromotion | Owner A | /hotel-owner | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-OWN-11 | Quản lý booking của khách sạn | IMPLEMENTED_DEMO | Demo namespace: User/Hotel/Booking | Owner A | /hotel-owner/bookings; GET /api/owner/bookings: 200 | API local PASS; UI chưa kiểm thử trên thiết bị. |
| ST-OWN-12 | Check-in và Check-out khách | PARTIAL | BookingStayTransition | Owner A | /hotel-owner | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-OWN-13 | Quản lý khách, chat và phản hồi review | PARTIAL | Conversation,ReviewReply | Owner A | /hotel-owner | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-OWN-14 | Doanh thu và phân tích khách sạn | PARTIAL | Booking,Payment | Owner A | /hotel-owner | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-REV-01 | Tạo đánh giá sau lưu trú | PARTIAL | Review | User A | /user/bookings | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-REV-02 | Sửa hoặc xóa đánh giá của chính mình | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-REV-03 | Chủ khách sạn phản hồi review | PARTIAL | ReviewReply | Owner A | /user/bookings | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-REV-04 | Đánh dấu review hữu ích | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-REV-05 | Báo cáo review hoặc nội dung chat công khai | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-TRV-01 | Thông tin thời tiết theo chuyến đi | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-TRV-02 | Travel Checklist | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-USR-01 | Xem và cập nhật hồ sơ cá nhân | PARTIAL | User | User A/B | /user/profile | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-USR-02 | Thiết lập Travel Preference Profile | PARTIAL | UserPreference | User A/B | /user/profile | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-USR-03 | Ngôn ngữ và đơn vị tiền tệ | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| ST-USR-04 | Lịch sử tìm kiếm và khách sạn đã xem | PARTIAL | HotelSearchHistory,HotelViewHistory | User A/B | /user/profile | Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end. |
| ST-USR-05 | Loyalty và Referral | NOT_DEMOABLE | N/A | N/A | N/A | Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done. |
| TK-01 | Đối chiếu SRS và kiểm tra UI đã merge | NOT_DEMOABLE | N/A | N/A | N/A | Task kỹ thuật: đối chiếu CI/build/backup/provider riêng; dữ liệu seed không chứng minh hoàn thành. |
| TK-02 | Môi trường NestJS PostgreSQL và migration | NOT_DEMOABLE | N/A | N/A | N/A | Task kỹ thuật: đối chiếu CI/build/backup/provider riêng; dữ liệu seed không chứng minh hoàn thành. |
| TK-03 | Navigation và thành phần UI dùng chung | NOT_DEMOABLE | N/A | N/A | N/A | Task kỹ thuật: đối chiếu CI/build/backup/provider riêng; dữ liệu seed không chứng minh hoàn thành. |
| TK-04 | CI lint typecheck và kiểm thử nền tảng | NOT_DEMOABLE | N/A | N/A | N/A | Task kỹ thuật: đối chiếu CI/build/backup/provider riêng; dữ liệu seed không chứng minh hoàn thành. |
| TK-05 | Media R2 presigned URL và finalize | NOT_DEMOABLE | N/A | N/A | N/A | Task kỹ thuật: đối chiếu CI/build/backup/provider riêng; dữ liệu seed không chứng minh hoàn thành. |
| TK-06 | Redis BullMQ và event idempotency | NOT_DEMOABLE | N/A | N/A | N/A | Task kỹ thuật: đối chiếu CI/build/backup/provider riêng; dữ liệu seed không chứng minh hoàn thành. |
| TK-07 | Seed ba role và dữ liệu demo có thể tái lập | NOT_DEMOABLE | N/A | N/A | N/A | Task kỹ thuật: đối chiếu CI/build/backup/provider riêng; dữ liệu seed không chứng minh hoàn thành. |
| TK-08 | Kiểm thử và phát hành MVP đặt phòng | NOT_DEMOABLE | N/A | N/A | N/A | Task kỹ thuật: đối chiếu CI/build/backup/provider riêng; dữ liệu seed không chứng minh hoàn thành. |
| TK-09 | Kiểm thử và phát hành core cộng AI cơ bản | NOT_DEMOABLE | N/A | N/A | N/A | Task kỹ thuật: đối chiếu CI/build/backup/provider riêng; dữ liệu seed không chứng minh hoàn thành. |
| TK-10 | Bảo mật tải hiệu năng backup và khôi phục | NOT_DEMOABLE | N/A | N/A | N/A | Task kỹ thuật: đối chiếu CI/build/backup/provider riêng; dữ liệu seed không chứng minh hoàn thành. |
| TK-11 | Bàn giao full scope và build mobile | NOT_DEMOABLE | N/A | N/A | N/A | Task kỹ thuật: đối chiếu CI/build/backup/provider riêng; dữ liệu seed không chứng minh hoàn thành. |
| TK-12 | Spike payment push Google và LLM provider | NOT_DEMOABLE | N/A | N/A | N/A | Task kỹ thuật: đối chiếu CI/build/backup/provider riêng; dữ liệu seed không chứng minh hoàn thành. |

**Tổng:** 90 Story + 12 Task; {'IMPLEMENTED_DEMO': 8, 'NOT_DEMOABLE': 56, 'PARTIAL': 38}.
Các trạng thái là đánh giá phạm vi **demo đã kiểm tra**, không thay thế trạng thái Jira hoặc nghiệm thu sản phẩm.
