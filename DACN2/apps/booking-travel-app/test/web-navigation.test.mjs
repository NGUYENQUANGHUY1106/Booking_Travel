import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeWebNavSection } from '../src/features/traveler/web-nav-model.ts';

test('web navigation keeps a section selected on direct links and browser history routes', () => {
  assert.equal(activeWebNavSection('/user'), 'home');
  assert.equal(activeWebNavSection('/user/screen/hotel-detail'), 'home');
  assert.equal(activeWebNavSection('/user/screen/gallery'), 'home');
  assert.equal(activeWebNavSection('/user/search'), 'search');
  assert.equal(activeWebNavSection('/user/screen/results'), 'search');
  assert.equal(activeWebNavSection('/user/screen/booking-review'), 'bookings');
  assert.equal(activeWebNavSection('/user/screen/booking-detail'), 'bookings');
  assert.equal(activeWebNavSection('/user/screen/chat-detail'), 'messages');
  assert.equal(activeWebNavSection('/user/screen/notification-preferences'), 'profile');
});
