"""Extract and assert Jira IDs; report only evidence actually exercised by demo seed."""
from collections import Counter
from pathlib import Path
import html
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'BOOKING_TRAVEL_JIRA_NHOM_2_NGUOI.docx'
TARGET = ROOT / 'DEMO_COVERAGE.md'
GROUPS = {'AUTH': 8, 'USR': 5, 'HTL': 14, 'BKG': 12, 'COM': 4, 'NTF': 2,
          'REV': 5, 'OWN': 14, 'ADM': 10, 'AI': 14, 'TRV': 2}
API_PASS = {
    'ST-AUTH-03': ('User/Owner/Admin', '/auth/login', 'POST /api/auth/login: 4/4; email cũ 401'),
    'ST-AUTH-08': ('User A/B', '/user/bookings', 'GET booking khác chủ: 403'),
    'ST-HTL-06': ('User A', '/user/search', 'GET hotel APPROVED: 200, PENDING: 403'),
    'ST-BKG-07': ('User A', '/user/bookings', 'GET booking cùng chủ: 200'),
    'ST-OWN-11': ('Owner A', '/hotel-owner/bookings', 'GET /api/owner/bookings: 200'),
    'ST-ADM-01': ('Admin hỗ trợ', '/admin', 'GET /api/admin/dashboard/summary: 200'),
    'ST-ADM-06': ('Admin hỗ trợ', '/admin/bookings', 'GET /api/admin/bookings: 200'),
    'ST-ADM-07': ('Admin hỗ trợ', '/admin/payments', 'GET /api/admin/refunds: 200'),
}
FIXTURES = {
    'ST-USR-01': ('User A/B', 'User'), 'ST-USR-02': ('User A/B', 'UserPreference'),
    'ST-USR-04': ('User A/B', 'HotelSearchHistory,HotelViewHistory'),
    'ST-HTL-01': ('User A/B', 'Hotel'), 'ST-HTL-02': ('User A/B', 'Hotel'),
    'ST-HTL-03': ('User A/B', 'Hotel'), 'ST-HTL-04': ('User A/B', 'Hotel'),
    'ST-HTL-05': ('User A/B', 'Hotel'), 'ST-HTL-08': ('User A/B', 'Room'),
    'ST-HTL-09': ('User A/B', 'Booking,RoomInventoryBlock'),
    'ST-HTL-10': ('User A/B', 'Wishlist,Favorite'),
    'ST-BKG-02': ('User A/B', 'Booking'), 'ST-BKG-04': ('User A/B', 'Payment'),
    'ST-BKG-08': ('User B', 'Booking'), 'ST-BKG-09': ('User B/Admin', 'RefundRequest'),
    'ST-BKG-10': ('User A', 'Booking,Payment'), 'ST-COM-01': ('User A/B,Owner', 'Conversation'),
    'ST-COM-02': ('User A/B,Owner', 'Message'), 'ST-COM-04': ('User A/B,Owner', 'Message'),
    'ST-NTF-01': ('User A/B,Owner', 'UserNotification'),
    'ST-REV-01': ('User A', 'Review'), 'ST-REV-03': ('Owner A', 'ReviewReply'),
    'ST-OWN-01': ('Owner A', 'HotelOwnerApplication'),
    'ST-OWN-02': ('Owner A', 'HotelOwnerApplication'),
    'ST-OWN-03': ('Owner A', 'Hotel,Booking,Payment'),
    'ST-OWN-04': ('Owner A', 'Hotel'), 'ST-OWN-05': ('Owner A', 'HotelMedia'),
    'ST-OWN-06': ('Owner A', 'HotelSubmission'),
    'ST-OWN-07': ('Owner A', 'Room'), 'ST-OWN-08': ('Owner A', 'RoomInventoryBlock'),
    'ST-OWN-09': ('Owner A', 'RoomPricingRule'),
    'ST-OWN-10': ('Owner A', 'OwnerPromotion'),
    'ST-OWN-12': ('Owner A', 'BookingStayTransition'),
    'ST-OWN-13': ('Owner A', 'Conversation,ReviewReply'),
    'ST-OWN-14': ('Owner A', 'Booking,Payment'),
    'ST-ADM-03': ('Admin hỗ trợ', 'HotelOwnerApplication,OwnerApplicationAudit'),
    'ST-ADM-04': ('Admin hỗ trợ', 'HotelSubmission,HotelSubmissionAudit'),
    'ST-ADM-09': ('Admin hỗ trợ', 'OwnerPromotion'),
    'ST-ADM-08': ('User B/Admin', 'HotelReport,ReviewReport'),
    'ST-ADM-10': ('Admin hỗ trợ', 'Booking,Payment,Review,HotelReport'),
    'ST-AI-14': ('User A/B', 'Hotel,Room,Review'),
}
FIXTURE_IDS = {
    'User': 'demo-personas-v1-user-mai-chi-phuoc/nguyen-quang-huy',
    'UserPreference': 'demo-personas-v1-preference-a/b',
    'HotelSearchHistory': 'demo-personas-v1-search-a/b',
    'Hotel': 'demo-personas-v1-hotel-danang/hoian/hue',
    'Room': 'demo-personas-v1-room-danang-1',
    'RoomInventoryBlock': 'demo-personas-v1-block-danang',
    'Wishlist': 'demo-personas-v1-wishlist-a/b',
    'Booking': 'demo-personas-v1-booking-a-completed/b-future',
    'Payment': 'demo-personas-v1-payment-a-completed',
    'RefundRequest': 'demo-personas-v1-refund-b-refunded',
    'Conversation': 'demo-personas-v1-conversation-a/b',
    'Message': 'demo-personas-v1-message-a-question',
    'UserNotification': 'demo-personas-v1-notification-a/b',
    'Review': 'demo-personas-v1-review-a-completed',
    'ReviewReply': 'demo-personas-v1-reply-a-completed',
    'HotelOwnerApplication': 'demo-personas-v1-application-owner',
    'HotelMedia': 'demopersonadanangcover',
    'HotelSubmission': 'demo-personas-v1-submission-pending',
    'RoomPricingRule': 'demo-personas-v1-price-danang-1',
    'OwnerPromotion': 'demo-personas-v1-promotion-danang',
    'HotelReport': 'demo-personas-v1-report-hotel-open',
    'ReviewReport': 'demo-personas-v1-report-review-open',
}
CODE_FILES = {
    'ST-AUTH-03': 'src/modules/auth/auth.controller.ts',
    'ST-AUTH-08': 'src/modules/bookings/bookings.controller.ts',
    'ST-HTL-06': 'src/modules/hotels/hotels.controller.ts',
    'ST-BKG-07': 'src/modules/bookings/bookings.controller.ts',
    'ST-OWN-11': 'src/modules/bookings/owner-bookings.controller.ts',
    'ST-ADM-01': 'src/modules/admin/admin-dashboard.controller.ts',
    'ST-ADM-06': 'src/modules/bookings/admin-bookings.controller.ts',
    'ST-ADM-07': 'src/modules/bookings/refunds.controller.ts',
}

with zipfile.ZipFile(SOURCE) as archive:
    xml = archive.read('word/document.xml').decode('utf-8')
text = html.unescape(re.sub(r'<[^>]+>', '', xml.replace('</w:p>', '\n').replace('<w:tab/>', ' ')))
titles = {}
for line in text.splitlines():
    line = ' '.join(line.split())
    match = re.match(r'^((?:ST-[A-Z]+|TK)-\d{2})\s+(.+)$', line)
    if match:
        titles.setdefault(match.group(1), match.group(2).split(' | ')[0].strip())

expected = {f'ST-{group}-{number:02d}' for group, count in GROUPS.items()
            for number in range(1, count + 1)} | {f'TK-{number:02d}' for number in range(1, 13)}
assert set(titles) == expected, f'Missing: {expected - set(titles)}; extra: {set(titles) - expected}'

lines = [
    '# Ma trận dữ liệu demo liên kết', '',
    'Nguồn ID/tên: `BOOKING_TRAVEL_JIRA_NHOM_2_NGUOI.docx` (assert 90 Story + 12 Task).',
    'Seed v3: 18 account, 13 hotel (12 public/1 pending), 26 room, 67 booking, 33 review, 14 conversation, 2 report. As-of và số bản ghi thực tế: `.local-media/demo-personas-manifest.json` sau khi seed.',
    'Chỉ `IMPLEMENTED_DEMO` là endpoint đã trả HTTP thành công trong kiểm thử local. `PARTIAL` có fixture thật nhưng chưa kiểm tra trọn UI/AC. `NOT_DEMOABLE` nghĩa là seed này chưa cung cấp bằng chứng, **không kết luận code chưa triển khai**.',
    'Các route mô tả điểm vào; màn con dùng dynamic route của Expo. Không có dữ liệu thời tiết, AI, push, OAuth hoặc cổng thanh toán thật được ngụy tạo.',
    '', '| ID | Chức năng | Đánh giá | Entity | Fixture ID | Tài khoản | Màn / bằng chứng | Mã nguồn đã đối chiếu | Điều kiện & hạn chế |',
    '|---|---|---|---|---|---|---|---|---|',
]
statuses = Counter()
for key in sorted(titles, key=lambda k: (k.startswith('TK-'), k.split('-')[1], int(k.split('-')[-1]))):
    if key in API_PASS:
        account, route, evidence = API_PASS[key]
        status, entity, condition = 'IMPLEMENTED_DEMO', 'Demo namespace: User/Hotel/Booking', 'API local PASS; UI chưa kiểm thử trên thiết bị.'
        display = f'{route}; {evidence}'
        fixture = 'demo-personas-v1-*'
        code = f'apps/booking-travel-be/{CODE_FILES[key]}'
    elif key in FIXTURES:
        account, entity = FIXTURES[key]
        status, condition = 'PARTIAL', 'Fixture có trong DB; luồng UI/AC chưa được xác nhận end-to-end.'
        if key == 'ST-ADM-08':
            condition = 'GET /api/admin/hotel-reports và /api/admin/content-reports: 200; chưa thử quyết định kiểm duyệt.'
        if key == 'ST-ADM-10':
            condition = 'GET /api/admin/analytics: 200; chưa đối chiếu toàn bộ chart/audit UI.'
        if key == 'ST-AI-14':
            condition = 'Có nguồn Hotel/Room/Review; worker embedding tắt vì chưa cấu hình provider. Chưa kiểm tra RAG.'
        display = {'OWN': '/hotel-owner', 'ADM': '/admin', 'USR': '/user/profile', 'HTL': '/user/search', 'BKG': '/user/bookings', 'COM': '/user/messages', 'REV': '/user/bookings', 'NTF': '/hotel-owner/notifications'}.get(key.split('-')[1], 'N/A')
        fixture = FIXTURE_IDS.get(entity.split(',')[0], 'demo-personas-v1-*')
        code = 'apps/booking-travel-be/prisma/demo-personas.cjs (fixture)'
    else:
        account, entity, display = 'N/A', 'N/A', 'N/A'
        fixture, code = 'N/A', 'Chưa đối chiếu theo Story'
        status = 'NOT_DEMOABLE'
        condition = 'Chưa có fixture/kiểm chứng riêng; cần kiểm tra code, provider hoặc môi trường theo AC. Không tự đánh dấu Done.'
        if key.startswith('TK-'):
            condition = 'Task kỹ thuật: đối chiếu CI/build/backup/provider riêng; dữ liệu seed không chứng minh hoàn thành.'
    statuses[status] += 1
    name = titles[key].replace('|', '/').replace('`', '')
    lines.append(f'| {key} | {name} | {status} | {entity} | {fixture} | {account} | {display} | {code} | {condition} |')

assert len(lines) - 9 == 102, 'Coverage row count mismatch'
lines += ['', f'**Tổng:** 90 Story + 12 Task; {dict(statuses)}.',
          'Các trạng thái là đánh giá phạm vi **demo đã kiểm tra**, không thay thế trạng thái Jira hoặc nghiệm thu sản phẩm.', '']
TARGET.write_text('\n'.join(lines), encoding='utf-8')
print(f'Coverage generated: {len(titles)} IDs; {dict(statuses)}')
