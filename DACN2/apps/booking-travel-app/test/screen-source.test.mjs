import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { screenSource } from '../src/dev/screen-source.ts';

const source = new URL('../src/', import.meta.url);
const read = (file) => readFileSync(new URL(file, source), 'utf8');

test('every registered Expo page points to existing route and screen files', (t) => {
  const pages = new Set();
  for (const file of readdirSync(new URL('app/', source), {recursive:true})) {
    if (!file.endsWith('.tsx') || /_layout|\[/.test(file)) continue;
    const path = '/' + file.replaceAll('\\', '/').replace('(tabs)/', '').replace(/index\.tsx$|\.tsx$/, '');
    pages.add(path.replace(/\/$/, '') || '/');
  }
  const collect = (prefix, ids) => {
    assert.ok(ids.length, prefix);
    for (const id of ids) pages.add(prefix + '/' + id);
  };
  const strings = (text) => Array.from(text.matchAll(/['"]([a-z-]+)['"]/g), m => m[1]);
  collect('/auth', strings(read('features/traveler/AuthScreens.tsx').split('type AuthScreenId =')[1].split(';')[0]));
  collect('/hotel-owner/screen', strings(read('features/hotel-owner/types/index.ts').split('type OwnerScreenId =')[1].split(';')[0]));
  const traveler = read('features/traveler/TravelerScreenRouter.tsx');
  collect('/user/screen', Array.from(traveler.matchAll(/\[(['"][^\]]+)\]/g), m => strings(m[1])).flat());
  for (const [prefix, path] of [['/admin','admin/[section]'],['/admin/detail','admin/detail/[kind]']]) {
    collect(prefix, Array.from(read('app/' + path + '.tsx').matchAll(/case ['"]([^'"]+)/g), m => m[1]));
  }
  for (const path of pages) {
    for (const api of [true, false]) {
      const line = screenSource(path, api);
      assert.ok(line, path);
      const files = line.match(/apps\/booking-travel-app\/src\/[^\n]+\.tsx/g);
      assert.ok(files?.length, line);
      for (const file of files) assert.ok(existsSync(new URL('../../../' + file, source)), file);
    }
  }
  t.diagnostic(pages.size + ' pages checked');
});

test('shows the correct implementation for shared routes and live bookings', () => {
  assert.match(screenSource('/user/screen/travel-chat', true), /TravelChatScreen\.tsx/);
  assert.match(screenSource('/user/screen/payment-processing', true), /LivePaymentScreens\.tsx/);
  assert.match(screenSource('/user/screen/booking-detail', false), /BookingScreens\.tsx/);
  assert.match(screenSource('/user/screen/booking-detail', true), /LiveBookingFlow\.tsx/);
  assert.match(screenSource('/hotel-owner/screen/booking-detail', true), /OwnerBookingScreens\.tsx/);
  assert.match(screenSource('/admin/detail/bookings', true), /admin\/bookings\/screens\.tsx/);
});

test('never prints raw parameters or arbitrary path segments', () => {
  const otp = screenSource('/auth/otp', false);
  assert.equal(screenSource('/auth/otp?email=user@example.org&otp=123456#private', false), otp);
  assert.equal(screenSource('/auth/private-id', false), undefined);
});
