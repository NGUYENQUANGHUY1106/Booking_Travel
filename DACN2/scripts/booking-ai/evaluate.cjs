const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
const dir = path.join(root, 'apps/booking-travel-be/src/modules/ai/travel-chat');
function loadTs(file, imports) {
  const compiled = ts.transpileModule(fs.readFileSync(path.join(dir, file), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', '__dirname', compiled.outputText)(
    (id) => Object.hasOwn(imports, id) ? imports[id] : require(id), module, module.exports, dir);
  return module.exports;
}
const inference = loadTs('intent-inference.ts', {});
const intent = loadTs('intent.ts', { './intent-inference': inference });
const metrics = require(path.join(root, 'docs/AI/evidence/intent-metrics.json'));
const cases = require(path.join(root, 'docs/AI/evidence/intent-parity.json'));
let maxError = 0;
const durations = [];
for (const item of cases) {
  const start = performance.now();
  const actual = intent.intentProbabilities(item.text);
  durations.push(performance.now() - start);
  assert.equal(actual.length, item.probabilities.length);
  assert.equal(actual.indexOf(Math.max(...actual)), item.probabilities.indexOf(Math.max(...item.probabilities)));
  for (let index = 0; index < actual.length; index++) maxError = Math.max(maxError, Math.abs(actual[index] - item.probabilities[index]));
}
assert(maxError < 1e-5);
assert.equal(intent.predictIntent('').label, 'AMBIGUOUS');
for (const readFileSync of [() => '{invalid', () => { throw Error('missing'); }]) {
  const fallback = loadTs('intent.ts', { './intent-inference': inference, 'node:fs': { readFileSync } });
  assert.deepEqual(fallback.predictIntent('xin chao'), { label: 'AMBIGUOUS', confidence: 0 });
}
const { extractStay, validStay } = loadTs('slots.ts', { './intent': intent, '../../rooms/inventory': { todayInVietnam: () => '2026-12-13' } });
assert.deepEqual(extractStay('ĐN 25/12 đến 27/12, 2 người, dưới 700k/đêm'), {
  destination: 'Đà Nẵng', checkIn: '2026-12-25', checkOut: '2026-12-27', adults: 2, maxNight: 700000,
});
assert.equal(extractStay('ngày mai 2 đêm', {}, '2026-12-31').checkOut, '2027-01-03');
assert(!validStay(extractStay('Ngày 25 còn phòng không?')));
assert.equal(extractStay('đổi sang hôm sau', { checkIn: '2026-12-25', checkOut: '2026-12-27' }).checkOut, '2026-12-28');
const knowledge = loadTs('knowledge.ts', { './intent': intent, './knowledge-seed.json': require(path.join(dir, 'knowledge-seed.json')) });
const questions = require('./rag-questions.json');
const ragCases = knowledge.knowledge.map((item) => ({ query: questions[item.id], destination: item.destination, category: item.category, id: item.id }));
assert(ragCases.every(row=>row.query));
ragCases.push(
  { query: 'rừng amazonia', destination: 'Huế', category: 'food', id: null },
  { query: 'món ăn ở Stockholm', destination: 'Stockholm', category: 'food', id: null },
  { query: 'giá vé tham quan Atlantis', destination: 'Atlantis', category: 'sight', id: null },
  { query: 'thông tin nhà hàng tư nhân chưa công bố', destination: 'Hà Nội', category: 'food', id: null },
  { query: 'múi giờ ở Sao Hỏa', destination: 'Sao Hỏa', category: 'transport', id: null },
);
let hits = 0, reciprocal = 0;
for (const row of ragCases) {
  const results = knowledge.retrieve(row.query, row.destination, row.category);
  if (!row.id) { assert.equal(results.length, 0); continue; }
  const pos = results.findIndex((doc) => doc.id === row.id);
  assert(results.every((doc) => knowledge.knowledge.some((known) => known.id === doc.id)));
  if (pos >= 0) { hits++; reciprocal += 1 / (pos + 1); }
}
assert.equal(knowledge.retrieve('Bí mật', '', 'faq', [{ id: 'private', title: 'Bí mật', body: '', destination: '', category: 'faq', visibility: 'private' }]).length, 0);
durations.sort((a,b)=>a-b);
const challengeCases = [
 ['Anh ơi đặt khách sạn ven biển cho bốn khách','SEARCH_HOTEL'],['cho mình bàn về phương trình bậc ba','OUT_OF_SCOPE'],
 ['đi phương tiện công cộng từ ga về đâu','TRANSPORT_ADVICE'],['xem nơi có đồ ăn ngon ở phố cổ','FOOD_ADVICE'],
 ['lên phương án ăn ở ba ngày trong 2 triệu','BUDGET_PLANNER'],['khi lay phong can CCCD khong','FAQ_POLICY'],
 ['có thể nhận lại tiền cọc nếu lỡ chuyến bay không','FAQ_POLICY'],['phòng còn lại phù hợp với 2 gia đình không','CHECK_AVAILABILITY'],
 ['xem giúp đơn B của mình đang xử lý hay xong','BOOKING_STATUS'],['hi bạn ơi tôi hỏi gì được','GREETING_HELP'],
 ['phong co ban cong va view ho boi khong','ROOM_DETAILS'],['giúp gộp lịch đi tham quan hai ngày','TRIP_PLANNER'],
];
const challenge = challengeCases.map(([question, expected]) => ({question, expected, actual:intent.predictIntent(question).label}));
const result = { parityCases: cases.length, maxError, classifierP95Ms: durations[Math.floor(durations.length*.95)],
  accuracy: metrics.test.accuracy, macroF1: metrics.test['macro avg']['f1-score'],
  outOfScope: metrics.test.OUT_OF_SCOPE, challengePass: challenge.filter(row=>row.expected===row.actual).length,
  challengeTotal: challenge.length, challenge, rag: { cases:ragCases.length, recall5: hits/ragCases.filter(row=>row.id).length, mrr5: reciprocal/ragCases.filter(row=>row.id).length } };
fs.writeFileSync(path.join(root, 'docs/AI/evidence/intent-runtime.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
