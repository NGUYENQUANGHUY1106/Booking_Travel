const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require(process.env.BOOKING_AI_PLAYWRIGHT_MODULE || 'playwright-core');
const port = 'http://127.0.0.1:8182';
const stamp = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' }).format(new Date());
const date = (n) => new Date(Date.parse(stamp) + n * 86_400_000).toISOString().slice(0, 10);
const email = 'traveler@bookingtravel.vn';
const output = path.join(__dirname, '../../docs/AI/evidence');
const results = [];
const shot = path.join(os.tmpdir(), 'booking-ai-demo-browser');
fs.mkdirSync(shot, { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: true,
    ...(process.env.BOOKING_AI_CHROME ? { executablePath: process.env.BOOKING_AI_CHROME } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(105_000);
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    const button = (name) => page.getByRole('button', { name, exact: true });
    await page.goto(port + '/auth/login');
    await page.locator('input').nth(0).fill(email);
    await page.locator('input').nth(1).fill('traveler123');
    await button('Đăng nhập').click();
    await page.waitForURL(/\/user/);
    results.push('Đăng nhập trên Web bằng tài khoản DB demo');
    await page.goto(port + '/user');
    await button('Mở Booking Travel AI').click();
    await page.getByText('Demo · Chỉ dùng dữ liệu thử nghiệm').waitFor();
    await page.getByPlaceholder('Nhập câu hỏi hoặc ngày nhận và trả phòng').fill('ĐN có gì chơi z bạn?');
    const chatResponse = page.waitForResponse((response) =>
      response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/ai/travel-chat/messages');
    await button('Gửi').click();
    const chat = await (await chatResponse).json();
    assert.equal(chat.mode, 'local_llm');
    assert.equal(chat.slots.destination, 'Đà Nẵng');
    assert.equal(chat.generated, true);
    await page.getByText(chat.text, { exact: true }).waitFor();
    await page.getByRole('button', { name: /^Nguồn · / }).first().waitFor();
    results.push('Qwen hiểu ĐN và tạo câu trả lời có các thẻ nguồn trên giao diện');
    await button('Nhập ngày và số khách').click();
    assert.equal(await page.getByLabel('Điểm đến', { exact: true }).inputValue(), 'Đà Nẵng');
    async function selectDate(isoDate) {
      const [wantedYear, wantedMonth, day] = isoDate.split('-').map(Number);
      const label = await page.getByText(/^Tháng \d+ \/ \d+$/).innerText();
      const [, month, year] = label.match(/^Tháng (\d+) \/ (\d+)$/).map(Number);
      const offset = (wantedYear - year) * 12 + wantedMonth - month;
      for (let i = 0; i < Math.abs(offset); i++) {
        await button(offset > 0 ? 'Tháng sau' : 'Tháng trước').click();
      }
      await button(`Ngày ${day}/${wantedMonth}/${wantedYear}`).click();
    }
    await selectDate(date(20));
    await page.getByText('Chọn ngày trả phòng', { exact: true }).waitFor();
    await selectDate(date(22));
    const stayResponse = page.waitForResponse((response) =>
      response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/ai/travel-chat/messages');
    await button('Kiểm tra phòng còn trống').press('Enter');
    const stay = await (await stayResponse).json();
    assert.equal(stay.mode, 'direct_search');
    assert.equal(stay.slots.checkIn, date(20));
    assert.equal(stay.slots.checkOut, date(22));
    await page.getByText('Phòng đôi demo · Demo AI · Một Phòng').waitFor();
    const choose = page.getByText('Phòng đôi demo · Demo AI · Một Phòng', { exact: true })
      .locator('..').getByRole('button', { name: 'Chọn phòng', exact: true });
    await choose.click();
    await page.getByText('Kiểm tra báo giá', { exact: true }).waitFor();
    await page.screenshot({ path: path.join(shot, 'quote-mobile.png'), fullPage: true });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({ width: 320, height: 740 });
    await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth);
    await page.setViewportSize({ width: 390, height: 844 });
    results.push('Lịch chọn ngày, tra phòng trực tiếp, báo giá và bố cục 320/390 px');
    const created = page.waitForResponse((response) =>
      response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/bookings');
    await button('Xác nhận đặt phòng').click();
    const response = await created;
    assert.equal(response.status(), 201);
    const booking = await response.json();
    await page.getByText('Mã đặt phòng ' + booking.code, { exact: true }).waitFor();
    await page.goto(port + '/user/bookings');
    await page.getByText(new RegExp(booking.code)).first().waitFor();
    results.push('Xác nhận booking trong chat và thấy đơn trong Đặt phòng của tôi');
    await page.goto(port + '/user/screen/cancel-booking?bookingId=' + encodeURIComponent(booking.id));
    await page.getByLabel('Lý do hủy đặt phòng', { exact: true }).fill('Kết thúc bài kiểm tra giao diện demo');
    const cancelled = page.waitForResponse((response) =>
      response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/bookings/' + booking.id + '/cancel');
    await button('Xác nhận hủy đặt phòng').click();
    assert((await cancelled).ok());
    const reply = await page.request.get('http://127.0.0.1:3311/api/health/database');
    assert(reply.ok());
    assert.deepEqual(pageErrors, []);
    results.push('Xem điều kiện, xác nhận hủy trên UI và không có lỗi JavaScript');
    fs.writeFileSync(path.join(output, 'browser-smoke.json'), JSON.stringify({
      status: 'PASS', viewport: [390, 844], results, code: booking.code, screenshot: "%TEMP%/booking-ai-demo-browser",
    }, null, 2));
    console.log(JSON.stringify({ status: 'PASS', scenarios: results.length, evidence: shot }));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
