# Booking Travel · Kiểm toán UI/UX và hồi quy cuối

Ngày 13/12/2026. Candidate `77fb420` trên `refactor/luxury-travel-responsive-a11y`. Mốc `origin/develop` được lấy lại từ GitHub và xác nhận tại `307863f`. Căn cứ [quy tắc dự án](MASTER_RULES.md), [kiểm kê màn hình](SCREEN_INVENTORY.md), [baseline nghiệp vụ](FUNCTIONAL_BASELINE.md) và [ma trận hồi quy](REGRESSION_TEST_MATRIX.md).

## 1. Tóm tắt điều hành

Giao diện web của Customer, Partner và Admin đã qua kiểm tra định tuyến, responsive, bàn phím và các luồng đại diện. Đặt phòng tại khách sạn đã chạy từ chọn kỳ lưu trú đến tạo đơn, xác nhận và mở QR. Kiểm tra quyền dùng Guest, USER, HOTEL_OWNER, ADMIN và trường hợp bị giới hạn trong các suite HTTP. Bản audit dùng PostgreSQL và Redis local tách biệt. Thanh toán, email và mô hình bên ngoài được kiểm thử bằng cơ chế nội bộ hoặc fixture theo suite.

**Kết luận · Chưa đề xuất merge.** Bộ test cục bộ đã đạt trên fixture mới. Luồng tích hợp quan trọng trên thiết bị thật còn mở, cùng log nền Fraud cần xác minh ở staging.

Các sửa đổi và kết quả xác minh sau candidate này được ghi trong [review độc lập](PROGRESS_TRACKER.md#review-độc-lập--admin-ai-và-accessibility).

Các trạng thái dùng trong báo cáo. **PASS** có bằng chứng đạt ở lớp đã nêu. **FAIL** đã quan sát sai lệch và còn tồn tại. **NOT TESTED** chưa kích hoạt hoặc xác minh hành vi. **BLOCKED** thiếu môi trường, thiết bị hoặc tích hợp để xác minh. **NOT APPLICABLE** nằm ngoài phạm vi có thể chạy của bản release.

## 2. Tổng màn hình phát hiện

| Đối chiếu | Kết quả |
| --- | --- |
| Cây `src/app` | 28 file route, 5 dispatcher động và 8 layout |
| Kiểm kê nghiệp vụ | 176 mục `UI-*`, gồm entry, alias và trạng thái có route |
| Route bổ sung khi so source | `/design-system` có trong cây app và được mô tả ở Design System. `/hotel-owner/notifications` đã là UI-176, bảng file route ở đầu inventory vẫn thiếu cả hai |
| Tổng đích kiểm tra | 177 URL định danh, gồm 176 đích sản phẩm và 1 showcase dev. Nhóm fallback, thiếu ID và overlay được theo dõi bên dưới |

Mục 175 trong phần đếm của inventory là baseline lịch sử. Số đích của candidate dùng các hàng hiện có và cây source thực tế.

## 3. Màn hình hoàn thành

**176/176** đích sản phẩm đạt tiêu chí mở trực tiếp trong phiên thích hợp và hiển thị nội dung hoặc redirect dự kiến. Cột hành vi của phụ lục ghi riêng các trạng thái chưa chứng minh. Trên bản export release, `/design-system` được chuyển về luồng splash theo quy tắc dev-only. Cờ Admin demo được bật để mở UI-002 trong vòng quét, sau đó tắt ở bản export thứ hai để xác minh bảo vệ production.

## 4. Màn hình và trạng thái còn chờ

Trong 176 đích sản phẩm, 47 mục có thêm kịch bản hành vi PASS, 40 mục có biến thể cụ thể NOT TESTED, 83 mục mới có bằng chứng mở tuyến và 6 mục có biến thể BLOCKED. PASS của một hành vi đại diện chỉ áp dụng cho hành vi được ghi trong hàng đó.

Các hạng mục cần fixture hoặc thao tác riêng gồm trạng thái chuyển khoản thành công/thất bại ở UI, nhánh theo hồ sơ Partner, ảnh gallery nhiều mục, nhánh moderation theo quyết định và dữ liệu thực của AI. Xem từng mục trong phụ lục và các điều kiện bên dưới. Title hoặc giao diện hướng dẫn của một màn có điều kiện chỉ chứng minh phần đã render.

## 5. Màn hình và trạng thái đã chạy

| Phạm vi | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Auth và role | PASS | Guest vào Admin/Partner được chuyển về login. Sai mật khẩu trả 401. Login ba vai trò qua UI. Tắt cờ demo và kiểm tra route showcase trên Expo export |
| Hidden, nested và detail | PASS | AUTH-F có lối `Tìm thủ công`; TRV-F, OWN-F, ADM-F, thiếu ID ADM-D, booking ID không có thật và APP-404 được mở trực tiếp. Guest detail dùng `userId` của seed |
| Drawer, menu và dialog | PASS | Admin drawer, menu tài khoản Customer, date sheet Partner, bộ lọc phòng, Tab/Shift+Tab, Escape và khôi phục focus trong 16 kịch bản tương tác |
| Form và trạng thái | PASS | Booking với tên/email lỗi, liên kết validation; ô nhập giá và radio sort; loading và prefers-reduced-motion; mất kết nối danh sách User rồi thử lại; hết phòng/không kết quả; AI lỗi có phản hồi |
| Các dialog riêng nghiệp vụ khác | NOT TESTED | Index có 102 tệp chứa state/overlay. Cây source và route đã đối chiếu. Gallery nhiều ảnh, ma trận mọi dialog duyệt/từ chối, bàn phím ảo và mọi tổ hợp trạng thái cần lượt thao tác riêng |

## 6. Màn hình và hành vi chưa test

- **NOT TESTED** · Hành động phụ trong từng màn, các trạng thái người dùng lâu ngày, biến thể chưa có fixture và các luồng được đánh dấu ở phụ lục.
- **BLOCKED** · QR camera, quyền vị trí và map native, push iOS/Android, VoiceOver/TalkBack/NVDA, OTP nhận qua email thật và các tích hợp provider cần tài khoản kiểm thử.
- **NOT APPLICABLE** · Showcase chỉ dành cho dev, payment production thật, export CSV/Excel trong Admin/Partner vì không tìm thấy tính năng tương ứng trong source. PDF chứng từ có triển khai và được kiểm tra riêng.

## 7. Phạm vi component và Final Unslop

Đọc [kiểm kê export và nơi gọi](COMPONENT_INVENTORY.md) gồm 73 export UI theo Phase 03. Kiểm tra hiện tại theo nhóm và bằng chứng cụ thể, gồm các primitive mới `feedback.tsx` và `useReducedMotion`. 163 lần dùng JSX `ControlPressable` và 71 lần dùng `Pressable` trực tiếp trong source là số lần xuất hiện qua tĩnh. Chúng gồm cả variant nghiệp vụ và không tương đương số component riêng.

| Lớp | Trạng thái | Quan sát |
| --- | --- | --- |
| Màu và accent | FAIL · mức polish | Navy/ivory chi phối Customer, Partner, Admin; semantic trên badge/AI dễ phân biệt. Scanner đếm 69 literal hex trong 17/266 file JS/TS ngoài thư mục theme, gồm literal ở `OwnerCalendarScreens.tsx`, hồ sơ xác minh Partner và một số màn legacy. Icon tìm kiếm/tab vẫn có sắc xanh dương từ SVG |
| Typography và icon | PASS ở mẫu chính | Playfair trên hero/tên thương hiệu Customer, Be Vietnam Pro cho form và dashboard. Cột số và giá chính có font tabular. Icon stroke chiếm phần lớn, glyph trạng thái, sao đánh giá và chevron vẫn xuất hiện song song |
| Spacing và phân cấp | PASS ở mẫu chính | CTA phòng bám mép dưới, dashboard Admin có nhóm việc và đồ thị chính, số doanh thu Partner có không gian riêng. Tác vụ phụ và KPI dùng độ đậm khác nhau |
| Card, border và shadow | FAIL · mức polish | Bề mặt trắng và viền mờ đồng nhất ở màn đã chỉnh. Một số `Card`, `InfoCard`, `AdminCard` và input inline vẫn lặp padding/radius ở các nhóm có chức năng tương đương, đặc biệt wizard Partner và demo Admin |
| Motion và feedback | PASS ở bố cục đã kiểm | Kiểm tra spinner tĩnh với reduced motion và dialog/route bằng bàn phím. Không thấy glow/gradient trang trí trong các màn đã xem. Empty/error nêu rõ hành động thử lại |
| Legacy | FAIL · mức polish | Booking demo và UI-069 đính kèm demo còn copy/kiểu riêng. Đính kèm thật nằm trong hội thoại. Planner/lịch trình mẫu và Budget Planner được gắn nhãn mẫu hoặc giả định |

Các mục FAIL ở bảng này là sai lệch chất lượng thị giác, tách khỏi lỗi chức năng blocking. Một literal dùng cho map, legacy hoặc nội dung chữ có thể hợp lệ. Sau khi đối chiếu ngữ cảnh mới nên đổi sang token.

## 8. Before/After

| Khu vực | Baseline và thay đổi | Xác minh |
| --- | --- | --- |
| Customer ở 320–390 px | Phase 11 phát hiện cột giá đẩy nút chọn ngày ra ngoài thẻ phòng ở 12 tổ hợp. Candidate xuống dòng giá và giữ vùng chạm CTA | Cuộn đến thẻ, thử giá rất dài, kiểm tra focus/Enter và footer. [Audit responsive](RESPONSIVE_AUDIT.md) |
| Dashboard Partner | Bản Batch 10 cũ dùng các thẻ KPI đồng cỡ và dồn CTA. Candidate đặt phạm vi/kỳ ở trên, phân ưu tiên doanh thu và danh sách xử lý | So ảnh lưu cục bộ và khi render `UI-105`. Số liệu từng ảnh đến từ ngày/fixture khác nhau. [Batch 10](batch-10/README.md) |
| Admin | Bảng điều hướng và các thẻ cùng tông được tái cấu trúc thành sidebar theo nghiệp vụ, phân khối KPI, hàng đợi và biểu đồ | Render `UI-153` ở desktop và drawer ở 320 px. [Batch 11](batch-11/README.md) |
| AI/Fraud | Thêm nhãn nguồn/kỳ/độ ưu tiên và các phản hồi khi nguồn AI gián đoạn | Danh sách, chi tiết, mức cao, visual check và trạng thái tải lại. [Phase 10](phase-10-ai/README.md) |

## 9. Kết quả hồi quy nghiệp vụ

| Baseline | Trạng thái | Bằng chứng và phạm vi |
| --- | --- | --- |
| R01–R02 · Build, direct route, deep link | PASS | Lệnh kỹ thuật ở mục 10. Kiểm tra 177 đích và các fallback riêng |
| R03 · Auth, quyền tài nguyên | PASS | Ba role trên app, Guest guard và sai đăng nhập. Suite `authorization-db`, `admin-users-db`, `owner-verification-db` và Fraud DB kiểm tra permission và ownership |
| R04 · Auth form | NOT TESTED | Login đúng/sai bằng app; refresh/logout có coverage HTTP hiện hành. OTP, resend và reset đã render, giao nhận email thật `BLOCKED` |
| R05–R06 · Search, filter/sort, phòng | NOT TESTED | Chọn ngày/khách đến kết quả API có khách sạn, giá và sort bằng bàn phím, phòng hết/không kết quả. Phân trang với nhiều bản ghi và gallery nhiều ảnh/native map `NOT TESTED` |
| R07–R08 · Quote, booking, payment, lưu trú và PDF | PASS | Booking thật trên DB thử nghiệm qua pay-at-hotel, form lỗi, chi phí, tạo đơn và QR. PDF trả `application/pdf`. Các suite DB kiểm tra tồn kho, giá, webhook, idempotency, hủy/hoàn tiền và check-in/out. Cổng thanh toán ngoài và camera `BLOCKED` |
| R09 · Tài khoản/locale | NOT TESTED | App unit giữ giá VND khi đổi tiền hiển thị, đọc phiên thật. Đi hết chỉnh profile, avatar và đổi locale trên điện thoại `NOT TESTED` |
| R10 · Chat và media | PASS | `chat-attachments` thực hiện ảnh, PDF, vị trí, Booking Card và quyền qua API/storage fixture. Render hộp thư hai vai trò. Native reconnect/ảnh nguồn ngoài `NOT TESTED` |
| R11 · Review/report/notification | PASS | Review create/edit/delete và ownership qua HTTP. Đã bật/tắt cài đặt thông báo trong app, reload và khôi phục giá trị; push native `BLOCKED` |
| R12 · AI, lịch sử, forecast, price | PASS | Suite AI HTTP, pgvector/Redis, đọc/ghi consent. Browser 8 màn Customer, 3 Partner khi chặn có chủ đích endpoint AI; gợi ý giá tới xác nhận xem trước. Mô hình thật `BLOCKED` |
| R13–R14 · Partner, CRUD, giá và kho | PASS | Wizard/verification/inventory/pricing qua HTTP. UI chọn scope, ngày, phòng và gợi ý giá. Ảnh thật và từng trạng thái Partner cần tiếp tục QA |
| R15–R16 · Admin, báo cáo, Fraud | PASS | Bộ lọc, timeout/retry của Users, bằng chứng Fraud, nhận realtime, analytics/audit, refund và voucher. Có kiểm tra audit và xử lý cảnh báo trên DB |
| R17–R20 · Responsive, a11y, trạng thái và hình ảnh | NOT TESTED | Toàn bộ direct route qua tám viewport, axe và các test tương tác đại diện. Cảm ứng, font scale, zoom trình duyệt và trình đọc màn hình `NOT TESTED` |

## 10. Build, lint, typecheck và test

| Hạng mục | Trạng thái | Kết quả |
| --- | --- | --- |
| Nest build | PASS | `npm.cmd run build` |
| Expo Web/iOS/Android | PASS | `expo export --platform web --platform ios --platform android`. Export Web riêng khi tắt demo cũng đạt |
| Lint và TypeScript | PASS | `npm.cmd run lint`, `npm.cmd run typecheck` trên cả hai workspace |
| App unit | PASS | 55/55 với `node --experimental-strip-types --test` |
| API unit và integration | PASS | 98 suite, 453/453. Gồm Postgres fraud/refunds/analytics, embedding pgvector và queue Redis |
| HTTP E2E có PostgreSQL và Redis | PASS | 33 suite, 111/111 trên database mới có seed và catalog địa chỉ |
| Browser | PASS | 29/29 phép thử Playwright bổ sung ngoài ma trận. Tám màn AI Customer và ba màn Partner chạy probe nguồn gián đoạn, không có runtime error |

Ba lượt trước cho thấy fixture thiếu tài khoản khi chỉ chạy `prisma db seed`, thiếu catalog nhập địa chỉ và trùng review/ảnh khi chạy lại trên cùng seed DB đã bị thay đổi. Lượt hợp lệ dùng DB mới, chạy script seed của repo, chép catalog đã nạp từ snapshot local và chạy lại đủ 33 suite. Lượt cuối chạy đủ 33 suite và có 0 test skip.

Fixture HTTP gồm dữ liệu seed của repo và catalog địa chỉ hiện hành/legacy từ snapshot đã có. Redis riêng chạy trên loopback. Gia hạn phiên, bảo vệ role và callback trong test dùng dữ liệu local. Log kỹ thuật ở thư mục `%TEMP%` theo mẫu `booking-ui-final-*.log`. Ma trận browser và kết quả thao tác nằm trong `booking-ui-final-*.json`, ảnh ở `booking-ui-final-shots`.

## 11. Accessibility

- **PASS tự động** · axe-core ở 390 px cho toàn bộ đích đã render. Có 0 violation trong nhóm quy tắc WCAG 2.0/2.1/2.2 mức A/AA được chọn.
- **PASS tương tác đại diện** · Tab/Shift+Tab, Escape, focus quay lại nút mở, Space cho checkbox, mũi tên cho radio, label form và QR, reduced motion có kiểm tra.
- **NOT TESTED** · 13 màn được axe trả về `incomplete` cho tương phản. Chưa hoàn tất xác minh thủ công toàn bộ 13 màn, zoom 200%, font scale lớn hoặc công cụ trợ năng thực tế. [Kết quả Phase 11 và token tương phản](ACCESSIBILITY_AUDIT.md).

## 12. Responsive, console, network và link

- **PASS** · 177 đích × 8 viewport, tổng 1.416 phép đo ở 320, 375, 390, 768, 1024, 1280, 1440 và 1920 CSS px. Scanner không thấy tràn tài liệu hoặc cắt điều khiển trong các snapshot.
- **PASS** · 0 `pageerror`, 0 console error và 0 failed request/response HTTP lỗi trong lượt mở tuyến sạch. Chrome ghi warning `expo-notifications` một lần trên mỗi lượt mở. Phản hồi 401/404 chủ đích và các endpoint được chặn để kiểm tra hồi phục được đánh giá trong các kịch bản riêng.
- **PASS có phạm vi** · 10 đích link nội bộ sinh dưới dạng anchor đều khớp URL đã mở. Link tương đối giữa các tài liệu audit phân giải được sau giải mã URL. Điều hướng từ các nút được xác minh theo luồng đại diện và fallback. URL nhà cung cấp, map và link tài liệu có chữ ký cần điều kiện tương ứng.

## 13. Tệp thay đổi so với develop

`git diff --name-status origin/develop...77fb420` ghi 158 tệp trong ba commit `9fe65a0`, `2fb313e` và `77fb420`.

| Nhóm | Tệp | Nội dung |
| --- | ---: | --- |
| `DACN2/apps/booking-travel-app` | 107 | Router/layout, auth, shared controls, Customer, Partner, Admin, AI và test UI |
| `DACN2/docs/ui-overhaul` và `DACN2/docs/ST-AI-13.md` | 37 | Tài liệu, ma trận, ảnh baseline đã track trước đó |
| `.agents/skills/unslop` và `skills-lock.json` | 13 | Công cụ và tài liệu audit, ngoài runtime |
| `DACN2/apps/booking-travel-be/src/modules/bookings/bookings.service.spec.ts` | 1 | Cố định ngày trong test để kiểm tra quote. Tệp test ngoài phạm vi UI |

Các diff cần xem cùng phạm vi giao diện gồm focus/ARIA, ràng buộc ô nhập, normalize tìm địa chỉ, scope query/điều hướng vai trò, luồng hủy/xác nhận trên client và tính khả dụng nút. Backend runtime, Prisma schema/migration, API contract và package lock không có thay đổi trong diff candidate. Ảnh trong quá trình audit giữ cục bộ. Commit candidate không chứa báo cáo này.

## 14. Vấn đề còn lại

- **Đang mở · Fraud worker.** Lượt đạt 111/111 HTTP E2E vẫn ghi `Fraud scan failed: PrismaClientUnknownRequestError` và `Could not persist fraud scan failure` từ worker chạy nền. Test Fraud DB đạt. API dùng để kiểm thử browser ghi 4 lần quét SUCCESS kể từ lúc khởi động, gồm các lần chạy tự động và lần quét thủ công từ Admin trả 2xx. Log lỗi chỉ xuất hiện trong lượt E2E và chưa xác định được nguyên nhân.
- **Hạ tầng test.** Catalog và seed đúng là tiền điều kiện của full E2E. Cần giữ DB mới cho mỗi lần chạy, vì suite review có dữ liệu ảnh/đánh giá từ lần trước gây 409 khi dùng lại.

- Sai lệch thị giác mức polish theo mục 7. Registry file route và số baseline trong Screen Inventory chưa phản ánh đủ hai file bổ sung.
- Cần xác minh lại 13 mục tương phản flagged `incomplete` và toàn bộ dialog/overlay ngoại lệ. Console warning về push là giới hạn Web của Expo trong bản đang dùng.

## 15. Rủi ro

| Rủi ro | Mức | Điều kiện đóng |
| --- | --- | --- |
| Cổng thanh toán bên ngoài, OTP và push chưa được xác minh tích hợp | Cao | Chạy staging với cấu hình sandbox thích hợp, xác nhận callback và thông báo từ thiết bị |
| QR, bản đồ, ảnh ngoài, font scale và trình đọc màn hình native | Cao | QA trên iOS/Android thật, chạy trường hợp cho phép/từ chối quyền và kiểm tra thứ tự focus/đọc |
| Hồi quy các nhánh phụ thuộc trạng thái ít gặp | Vừa | Dùng fixture riêng cho từng trạng thái booking, review, hồ sơ Partner và bằng chứng |
| Bảo trì style legacy và token | Thấp | Rà literal theo ngữ cảnh và giảm trùng lặp đúng component đang dùng |

## 16. Sẵn sàng phát hành

**Chưa đề xuất merge vào develop.** Điều kiện để xem xét lại gồm một lượt QA staging cho sandbox thanh toán, QR/check-in và push trên thiết bị thật, kiểm tra 13 màn tương phản, và xác nhận Fraud worker chạy ổn định qua chu kỳ theo lịch. Lượt hiện tại đạt ở các lớp kiểm thử cục bộ đã ghi.

## 17. Rollback

- Nếu cần quay lại bản đang chạy ngay, triển khai lại artifact Web/API đã phát hành trước candidate và bundle native trước đó qua quy trình phát hành của dự án. Xác minh lại login, tìm phòng, danh sách booking và Admin trước khi mở lại lưu lượng.
- Với Git, tạo nhánh rollback từ đích tích hợp. Nếu ba commit được đưa vào dưới một merge commit, dùng `git revert -m 1 <merge_sha>`. Nếu squash, revert commit squash. Nếu tích hợp nguyên ba commit, dùng `git revert --no-commit 77fb420 2fb313e 9fe65a0` theo thứ tự mới về cũ rồi xem diff trước khi tạo commit. Lấy SHA thực tế theo lịch sử tích hợp.
- Chạy lại build, lint, typecheck và luồng booking/payment trên nhánh rollback. Candidate không có migration riêng. Dữ liệu đặt phòng và thanh toán cần được giữ, rà soát và đối soát theo quy trình vận hành nếu có sự cố.

## Phụ lục · Kết quả từng đích màn hình

Cột **Mở tuyến** ghi kết quả render hoặc redirect dự kiến. Cột **Biến thể** ghi mức đã chứng minh của nội dung hoặc hành động có điều kiện. Các hàng chỉ có snapshot được ghi NOT TESTED ở cột biến thể. Kịch bản nghiệp vụ đi qua nhiều màn được ghi ở mục 9.

| ID | Route | Mở tuyến | Biến thể đã nêu | Bằng chứng hoặc phần còn chờ |
| --- | --- | --- | --- | --- |
| UI-001 | `/` | PASS | PASS | Redirect đến /auth/splash |
| UI-002 | `/auth/admin-demo` | PASS | PASS | Render với cờ demo, bản tắt cờ chuyển về login |
| UI-003 | `/auth/forgot` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-004 | `/auth/location-permission` | PASS | BLOCKED | Cho phép/từ chối vị trí thật trên thiết bị |
| UI-005 | `/auth/login` | PASS | PASS | Đăng nhập đúng/sai và chuyển vai trò theo phiên |
| UI-006 | `/auth/onboarding` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-007 | `/auth/otp` | PASS | NOT TESTED | Form render, luồng OTP và resend hoàn chỉnh |
| UI-008 | `/auth/preferences-setup` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-009 | `/auth/profile-setup` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-010 | `/auth/register` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-011 | `/auth/reset` | PASS | NOT TESTED | Form render, đổi mật khẩu bằng mã nhận bên ngoài |
| UI-012 | `/auth/role-entry` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-013 | `/auth/splash` | PASS | PASS | Splash render |
| UI-014 | `/auth/welcome` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-015 | `/address-demo` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-016 | `/user` | PASS | PASS | Điều hướng mobile/desktop và menu tài khoản |
| UI-017 | `/user/screen/global-loading` | PASS | PASS | Spinner có tên truy cập, cũng kiểm tra UI-018 |
| UI-018 | `/user/screen/home-loading` | PASS | PASS | Reduced motion tắt chuyển động spinner |
| UI-019 | `/user/screen/home-no-location` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-020 | `/user/screen/home-offline` | PASS | PASS | UI ngoại tuyến render |
| UI-021 | `/user/screen/network-offline` | PASS | PASS | UI ngoại tuyến render |
| UI-022 | `/user/screen/popular-destinations` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-023 | `/user/screen/price-alerts` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-024 | `/user/screen/recent` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-025 | `/user/screen/travel-history` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-026 | `/user/screen/accommodation` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-027 | `/user/screen/amenities` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-028 | `/user/screen/dates` | PASS | PASS | Chọn khoảng ngày qua UI |
| UI-029 | `/user/screen/destination` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-030 | `/user/screen/filters` | PASS | PASS | Hai ô giá có thể thao tác bằng phím |
| UI-031 | `/user/screen/guests` | PASS | PASS | Xác nhận qua luồng tìm khách sạn |
| UI-032 | `/user/screen/map` | PASS | BLOCKED | Cử chỉ bản đồ native |
| UI-033 | `/user/screen/map-preview` | PASS | BLOCKED | Bản đồ native |
| UI-034 | `/user/screen/nearby` | PASS | NOT TESTED | Hiển thị nhánh cần ngày, GPS thiết bị chưa có |
| UI-035 | `/user/screen/no-results` | PASS | PASS | Nhánh không kết quả render |
| UI-036 | `/user/screen/results` | PASS | PASS | Tìm khách sạn thật trên fixture |
| UI-037 | `/user/screen/search-entry` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-038 | `/user/screen/sort` | PASS | PASS | Radio đổi bằng Space và mũi tên |
| UI-039 | `/user/search` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-040 | `/user/screen/gallery` | PASS | NOT TESTED | Fixture render thiếu ảnh, gallery nhiều ảnh chưa chạy |
| UI-041 | `/user/screen/hotel-amenities` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-042 | `/user/screen/hotel-detail` | PASS | PASS | Giá dài và CTA tại 320 px |
| UI-043 | `/user/screen/nearby-places` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-044 | `/user/screen/policies` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-045 | `/user/screen/report-hotel` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-046 | `/user/screen/room-detail` | PASS | PASS | Xem giá/phòng theo ngày trong luồng tạo đơn |
| UI-047 | `/user/screen/rooms` | PASS | PASS | Kiểm tra hộp lọc phòng và trật tự focus |
| UI-048 | `/user/screen/sold-out` | PASS | PASS | CTA phục hồi khi hết phòng |
| UI-049 | `/user/bookings` | PASS | PASS | Đi tới từ tab mobile |
| UI-050 | `/user/screen/booking-confirmation` | PASS | PASS | Xác nhận đặt và mở QR |
| UI-051 | `/user/screen/booking-detail` | PASS | PASS | Mở đơn có thật và negative case ID sai |
| UI-052 | `/user/screen/booking-review` | PASS | PASS | Quote trong luồng app |
| UI-053 | `/user/screen/bookings-empty` | PASS | PASS | Hiển thị empty được định danh |
| UI-054 | `/user/screen/cancel-booking` | PASS | NOT TESTED | Nhánh quyền/ngày trên UI, case hủy sau ngày kiểm qua API |
| UI-055 | `/user/screen/guest-info` | PASS | PASS | Validation tên/email rồi tiếp tục sau khi sửa |
| UI-056 | `/user/screen/invoice` | PASS | PASS | Download PDF API 200 và MIME đúng |
| UI-057 | `/user/screen/my-bookings` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-058 | `/user/screen/payment-confirm` | PASS | PASS | Xác nhận luồng trả tại khách sạn |
| UI-059 | `/user/screen/payment-failed` | PASS | NOT TESTED | Deep link bảo vệ render, chưa thử thất bại cổng trên UI |
| UI-060 | `/user/screen/payment-method` | PASS | PASS | Chọn phương thức tại khách sạn |
| UI-061 | `/user/screen/payment-processing` | PASS | NOT TESTED | Nhánh chờ render, chưa đi đủ callback từ cổng trên UI |
| UI-062 | `/user/screen/payment-success` | PASS | NOT TESTED | Render chờ xác minh, chưa đi từ cổng đến thanh toán thành công trên UI |
| UI-063 | `/user/screen/price-breakdown` | PASS | PASS | Đọc giá theo từng đêm và tổng |
| UI-064 | `/user/screen/qr-ticket` | PASS | PASS | Mở QR sau khi tạo booking, có nhãn trên cây truy cập |
| UI-065 | `/user/screen/refund-request` | PASS | NOT TESTED | Nhánh rỗng render, hoàn tất qua cổng chưa chạy trên UI |
| UI-066 | `/user/screen/special-requests` | PASS | NOT TESTED | Form render, chưa xác minh mọi tình huống sửa yêu cầu |
| UI-067 | `/user/screen/voucher` | PASS | NOT TESTED | Form render, mọi tổ hợp voucher chưa chạy trên UI |
| UI-068 | `/user/messages` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-069 | `/user/screen/chat-attachments` | PASS | NOT TESTED | Tuyến demo render, đính kèm thật kiểm tra qua API/hội thoại |
| UI-070 | `/user/screen/chat-detail` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-071 | `/user/screen/chat-list` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-072 | `/user/screen/compare` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-073 | `/user/screen/edit-review` | PASS | NOT TESTED | Form sửa hiện dữ liệu, chưa submit ở app |
| UI-074 | `/user/screen/favorites` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-075 | `/user/screen/my-reviews` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-076 | `/user/screen/notification-preferences` | PASS | PASS | Lưu cấu hình, reload, xác nhận giá trị rồi khôi phục |
| UI-077 | `/user/screen/notifications` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-078 | `/user/screen/report-review` | PASS | NOT TESTED | Chỉ dẫn mở từ review render, chưa gửi từ đúng thẻ review |
| UI-079 | `/user/screen/review-submitted` | PASS | NOT TESTED | Màn xác nhận render, chưa đi từ form tạo review trên app |
| UI-080 | `/user/screen/wishlist` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-081 | `/user/screen/write-review` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-082 | `/user/screen/ai-compare` | PASS | NOT TESTED | Alias render, kịch bản provider thật chưa chạy |
| UI-083 | `/user/screen/ai-history` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-084 | `/user/screen/ai-home` | PASS | PASS | Trang trợ lý và trạng thái lỗi có chủ đích |
| UI-085 | `/user/screen/ai-review-summary` | PASS | NOT TESTED | Fallback lỗi được kiểm, mẫu phân tích từ provider thật chưa chạy |
| UI-086 | `/user/screen/ai-search` | PASS | PASS | Gửi cho trợ lý, xử lý lỗi mạng qua kịch bản AI |
| UI-087 | `/user/screen/ai-unavailable` | PASS | BLOCKED | Provider bên ngoài và điều kiện lỗi thật chưa cấu hình |
| UI-088 | `/user/screen/budget-planner` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-089 | `/user/screen/price-insight` | PASS | NOT TESTED | Cần quote thật cho toàn bộ nhánh Price Insight UI |
| UI-090 | `/user/screen/smart-packing` | PASS | PASS | Checkbox hành lý đổi trạng thái bằng Space |
| UI-091 | `/user/screen/travel-plan-result` | PASS | NOT TESTED | Mẫu render, planner có dữ liệu AI thật chưa chạy |
| UI-092 | `/user/screen/travel-planner` | PASS | NOT TESTED | Mẫu render, lưu/tạo itinerary theo booking chưa chạy trên app |
| UI-093 | `/user/profile` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-094 | `/user/screen/edit-profile` | PASS | NOT TESTED | Chưa submit avatar mới qua app |
| UI-095 | `/user/screen/language-currency` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-096 | `/user/screen/logout-confirm` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-097 | `/user/screen/loyalty` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-098 | `/user/screen/profile` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-099 | `/user/screen/settings` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-100 | `/user/screen/travel-preferences` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-101 | `/owner-application` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-102 | `/owner-application/form` | PASS | NOT TESTED | Fixture mở đúng nhánh chưa có hồ sơ, wizard có dữ liệu đã test HTTP |
| UI-103 | `/owner-application/role-switcher` | PASS | NOT TESTED | Chưa đi hết đổi role từ nút trên app |
| UI-104 | `/owner-application/status` | PASS | NOT TESTED | Chưa xác minh mọi biến thể trạng thái trong đợt này |
| UI-105 | `/hotel-owner` | PASS | PASS | Mở/đóng date sheet bằng phím |
| UI-106 | `/hotel-owner/availability` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-107 | `/hotel-owner/bookings` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-108 | `/hotel-owner/hotels` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-109 | `/hotel-owner/messages` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-110 | `/hotel-owner/notification-preferences` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-111 | `/hotel-owner/pricing` | PASS | PASS | Bảng giá render với dữ liệu |
| UI-112 | `/hotel-owner/profile` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-113 | `/hotel-owner/screen/ai-support` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-114 | `/hotel-owner/screen/analytics` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-115 | `/hotel-owner/screen/availability` | PASS | PASS | Chọn ô lịch bằng bàn phím |
| UI-116 | `/hotel-owner/screen/availability-blocked` | PASS | NOT TESTED | Mở cùng lịch, chưa thao tác hủy khóa trên app |
| UI-117 | `/hotel-owner/screen/availability-booked` | PASS | NOT TESTED | Mở cùng lịch, chưa test mọi filter và ngày |
| UI-118 | `/hotel-owner/screen/become-owner` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-119 | `/hotel-owner/screen/block-room` | PASS | NOT TESTED | Sheet render, chưa gửi thao tác khóa ở app |
| UI-120 | `/hotel-owner/screen/booking-detail` | PASS | PASS | Chi tiết booking Owner đọc dữ liệu |
| UI-121 | `/hotel-owner/screen/chat-detail` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-122 | `/hotel-owner/screen/checkin` | PASS | BLOCKED | Camera để nhận QR native |
| UI-123 | `/hotel-owner/screen/checkout` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-124 | `/hotel-owner/screen/forecast` | PASS | PASS | Forecast hiện trạng thái có dữ liệu trong kịch bản AI |
| UI-125 | `/hotel-owner/screen/guest-detail` | PASS | PASS | Đọc đúng khách từ booking thuộc khách sạn |
| UI-126 | `/hotel-owner/screen/guests` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-127 | `/hotel-owner/screen/hotel-amenities` | PASS | NOT TESTED | Mở tiện nghi, chưa chỉnh sửa đủ trường qua app |
| UI-128 | `/hotel-owner/screen/hotel-approved` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-129 | `/hotel-owner/screen/hotel-basic` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-130 | `/hotel-owner/screen/hotel-detail` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-131 | `/hotel-owner/screen/hotel-draft` | PASS | NOT TESTED | Alias dùng record đã duyệt, trạng thái nháp chưa render |
| UI-132 | `/hotel-owner/screen/hotel-location` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-133 | `/hotel-owner/screen/hotel-media` | PASS | NOT TESTED | Thiếu ảnh thật trong fixture, chưa upload trong app |
| UI-134 | `/hotel-owner/screen/hotel-pending` | PASS | NOT TESTED | Alias dùng record đã duyệt, trạng thái chờ chưa render |
| UI-135 | `/hotel-owner/screen/hotel-rejected` | PASS | NOT TESTED | Alias dùng record đã duyệt, trạng thái từ chối chưa render |
| UI-136 | `/hotel-owner/screen/hotel-review` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-137 | `/hotel-owner/screen/hotel-suspended` | PASS | NOT TESTED | Alias dùng record đã duyệt, trạng thái đình chỉ chưa render |
| UI-138 | `/hotel-owner/screen/owner-empty` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-139 | `/hotel-owner/screen/pricing` | PASS | PASS | Bảng giá và vùng bấm ngày |
| UI-140 | `/hotel-owner/screen/pricing-ai` | PASS | PASS | Tạo đề xuất giá thử nghiệm, tới preview |
| UI-141 | `/hotel-owner/screen/pricing-ai-confirm` | PASS | PASS | Đi từ preview đến nút xác nhận, chưa áp giá qua UI |
| UI-142 | `/hotel-owner/screen/promotion-edit` | PASS | NOT TESTED | Render form ưu đãi, chưa ghi qua app |
| UI-143 | `/hotel-owner/screen/promotions` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-144 | `/hotel-owner/screen/qr-checkin` | PASS | BLOCKED | Quyền camera và QR trên điện thoại |
| UI-145 | `/hotel-owner/screen/revenue` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-146 | `/hotel-owner/screen/review-insights` | PASS | NOT TESTED | Render hướng dẫn, chưa tải phân tích theo khách sạn qua UI |
| UI-147 | `/hotel-owner/screen/reviews` | PASS | NOT TESTED | Chưa xác minh gửi phản hồi trên app |
| UI-148 | `/hotel-owner/screen/role-switcher` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-149 | `/hotel-owner/screen/room-edit` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-150 | `/hotel-owner/screen/rooms` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-151 | `/hotel-owner/screen/verification-form` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-152 | `/hotel-owner/screen/verification-status` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-153 | `/admin` | PASS | PASS | Drawer 320 px, chuyển sidebar desktop |
| UI-154 | `/admin/analytics` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-155 | `/admin/audit` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-156 | `/admin/bookings` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-157 | `/admin/detail/bookings?id=<id>` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-158 | `/admin/detail/fraud?id=<id>` | PASS | PASS | Bằng chứng cảnh báo và độ tương phản của màn đại diện |
| UI-159 | `/admin/detail/hotel-moderation?id=<id>` | PASS | NOT TESTED | Render thiếu ảnh, chưa mở media thật hoặc xác nhận duyệt |
| UI-160 | `/admin/detail/hotels?id=<id>` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-161 | `/admin/detail/owner-verification?id=<id>` | PASS | NOT TESTED | Mở hồ sơ, nhánh tài liệu ký URL chưa thực hiện |
| UI-162 | `/admin/detail/payments?id=<id>` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-163 | `/admin/detail/refunds?id=<id>` | PASS | NOT TESTED | Mở hoàn tiền, chưa gửi quyết định trên app |
| UI-164 | `/admin/detail/reports?id=<id>` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-165 | `/admin/detail/users?id=<id>` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-166 | `/admin/fraud` | PASS | PASS | Bộ lọc mức Cao và kết nối realtime |
| UI-167 | `/admin/hotel-moderation` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-168 | `/admin/hotels` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-169 | `/admin/owner-verification` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-170 | `/admin/payments` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-171 | `/admin/promotions` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-172 | `/admin/reports` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-173 | `/admin/reviews` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| UI-174 | `/admin/users` | PASS | PASS | Gián đoạn API, Thử lại và đổi viewport |
| UI-175 | `/admin/voucher[?id=<id>]` | PASS | NOT TESTED | Mở voucher thật, chưa thao tác tạo/sửa trong lần chạy này |
| UI-176 | `/hotel-owner/notifications` | PASS | NOT TESTED | Snapshot trình duyệt, chưa xác nhận mọi thao tác |
| DEV-001 | `/design-system` | PASS | NOT APPLICABLE | Chỉ dành cho dev, redirect đúng trong bản export |
