import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { createIntentClassifier } from '../../booking-travel-be/src/modules/ai/travel-chat/intent-inference.ts';
import { searchDeviceHotels } from '../src/features/traveler/device-hotel-search.ts';
import { hotelSnapshotKey, makeSnapshot, readSnapshot } from '../src/features/traveler/hotel-snapshot.ts';

const weights = createRequire(import.meta.url)('../../booking-travel-be/src/modules/ai/travel-chat/intent-model.json');
const classifier = createIntentClassifier(weights);
const hotel = { id: 'a', city: 'Thành phố Đà Nẵng', province: null, name: 'Biển', starRating: 4,
  reviewScore: 10, minPricePerNight: '1500000.00', currency: 'VND', description: 'discard' };
const { hotels } = makeSnapshot([hotel,
  { ...hotel, id: 'b', starRating: 5, minPricePerNight: '800000' },
  { ...hotel, id: 'c', city: 'Huế' },
  { ...hotel, id: 'd', currency: 'USD' },
  { ...hotel, id: 'e', minPricePerNight: null },
]);
const run = (text) => searchDeviceHotels(text, hotels, classifier);
const ids = (text) => run(text).matches.map((item) => item.id);

test('classifies a Vietnamese hotel search with the shipped model', () => {
  assert.equal(classifier.predictIntent('Tìm khách sạn ở Đà Nẵng').label, 'SEARCH_HOTEL');
  assert.deepEqual(ids('Tìm khách sạn 4 sao ở Đà Nẵng dưới 2 triệu'), ['a']);
  assert.deepEqual(ids('tim ks o da nang tu 800k den 1,5tr/dem'), ['b', 'a']);
  assert.deepEqual(ids('Tìm khách sạn tại Huế tối đa 1.500.000 đ'), ['c']);
  assert.deepEqual(ids('Tìm khách sạn ở Hà Nội'), []);
});

test('model recognizes search without hotel keywords and preserves city names', () => {
  assert.deepEqual(ids('Tìm cho mình ở Đà Nẵng'), ['b', 'a', 'd', 'e']);
  assert.deepEqual(ids('Tìm khách sạn ở Huế dưới 1600000'), ['c']);
  const cities = ['Hải Phòng', 'Hải Dương', 'Hồ Chí Minh', 'Cần Thơ', 'Đồng Nai'];
  const data = cities.map((city) => ({ ...hotels[0], city, id: city }));
  for (const city of cities) {
    const result = searchDeviceHotels('Tìm phòng ở ' + city, data, classifier);
    assert.deepEqual(result.matches.map((item) => item.id), [city]);
  }
});

test('uses star category, strict price boundaries and known VND rates only', () => {
  assert.deepEqual(ids('Đà Nẵng 5 sao'), ['b']);
  assert.deepEqual(ids('Đà Nẵng dưới 1,5 triệu'), ['b']);
  assert.deepEqual(ids('tìm phòng trên 800k ở Đà Nẵng'), ['a']);
  assert.equal(run('Tìm khách sạn 6 sao').kind, 'invalid');
});

test('never treats payment or cancellation as offline hotel searches', () => {
  for (const query of ['Hủy đặt phòng của tôi', 'Thanh toán phòng 500k', 'Xin chào', '']) {
    assert.equal(run(query).kind, 'unsupported');
  }
});

test('snapshots are scoped, minimal, bounded and invalidated after seven days', () => {
  assert.notEqual(hotelSnapshotKey('local'), hotelSnapshotKey('production'));
  assert.equal(makeSnapshot(Array(320).fill(hotel)).hotels.length, 250);
  const snapshot = makeSnapshot([hotel]);
  assert.deepEqual(Object.keys(snapshot.hotels[0]).sort(), ['city', 'id', 'name', 'priceVnd', 'province', 'starRating']);
  assert.deepEqual(readSnapshot(JSON.stringify(snapshot)), snapshot);
  for (const raw of [null, 'bad', '{}', JSON.stringify({ savedAt: Date.now(), hotels: [null] }),
    JSON.stringify({ ...snapshot, savedAt: Date.now() - 8 * 86400000 })]) {
    assert.equal(readSnapshot(raw), null);
  }
});
