// «🕰️ قبل السيستم» (owner 2026-12-03): the pure part of ar/before.js: reading the laptop's file, the percentage, how the debt moved, the search in the stopped items, the HTML, the English.
// The sample (tests/e2e/fixtures/before_sample.json) is made up.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
global.window = global;
const B = require('../ar/before.js');
require('../ar/i18n-en.js'); require('../ar/i18n.js'); const I = global.AskerI18n; I._use(global.AskerEN);
const sample = JSON.parse(fs.readFileSync(path.join(__dirname, 'e2e', 'fixtures', 'before_sample.json'), 'utf8'));

// junk is «no data», never zeros
for (const junk of [null, 5, 'x', {}, { months: [] }, { discount: {}, expiry: {}, debts: {}, stale: {}, months: [] }, { discount: {}, expiry: {}, debts: {}, stale: {}, months: [{ m: '2025-13' }] }]) assert.equal(B.parse(junk), null);

const d = B.parse(sample);
assert.deepEqual([d.from, d.to, d.months.length], ['2025-11', '2026-10', 3]);
assert.deepEqual([d.disc, d.ret, d.waste, d.credit, d.collected], [21.46, 12345.4, 2100, 500000, 440000]);
assert.equal(d.months[2].disc, null, 'a month with no purchases has no percentage, not 0%');
// PowerShell writes a list of one as a bare object
assert.equal(B.parse({ ...sample, months: sample.months[0], stale: { ...sample.stale, items: sample.stale.items[0] } }).stale.items.length, 1);

assert.deepEqual([B.pct(21.46), B.pct(20), B.pct(null)], ['21.5%', '20.0%', '—']);
assert.deepEqual([B.dmy('2026-01-14'), B.dmy('')], ['14/1/2026', '']);
// net at each end: what they owe minus what they had paid ahead; the move is credit minus collected
assert.deepEqual(B.debtMove(d), { start: 100000, end: 160000, move: 60000 });
assert.equal(B.debtMove(d).move, d.credit - d.collected);

// the search: every word, any order, Arabic folded
assert.deepEqual(B.find(d.stale.items, '20tab old').map((x) => x.n), ['EXAMPLE OLD 20TAB']);
assert.deepEqual(B.find(d.stale.items, 'صنف  مثال').map((x) => x.n), ['صنف مثال شراب']);
assert.equal(B.find(d.stale.items, '  ').length, 3);
assert.equal(B.find(d.stale.items, 'zzz').length, 0);

const closed = B.mainHtml(d, {});
for (const s of ['21.5%', '12,345', '2,100', '440,000', '500,000', '4,322', '100,000', '160,000', '60,000', 'الدين زاد']) assert.ok(closed.includes(s), 'on the page: ' + s);
assert.equal(closed.includes('EXAMPLE OLD 20TAB'), false, 'the stopped items open only when asked');
assert.ok(closed.includes('منها تسوية:') && closed.includes('9,000'), 'money that left again at once is said apart');
assert.equal(B.mainHtml({ ...d, offset: 0, months: d.months.map((m) => ({ ...m, offset: 0 })) }, {}).includes('<span>تسوية</span>'), false, 'nothing to say when there is none');
assert.equal((closed.match(/<tr/g) || []).length, 1 + 3 + 1, 'a head, the months, the total');
const open = B.mainHtml(d, { open: true });
assert.ok(open.includes('EXAMPLE OLD 20TAB') && open.includes('14/1/2026') && open.includes('ما اتباعش قبل كده'));
assert.ok(B.mainHtml({ ...d, end: { owe: 50000, prepaid: 0 } }, {}).includes('الدين قل'));
// a hundred at a time
const many = { ...d, stale: { ...d.stale, items: Array.from({ length: 130 }, (_, i) => ({ n: 'EXAMPLE ' + i, q: 1, v: 130 - i, last: '' })) } };
assert.equal((B.rowsHtml(many, '', B.PAGE).match(/bf-item/g) || []).length, 100);
assert.ok(B.rowsHtml(many, '', B.PAGE).includes('data-bf-more'));
assert.equal(B.rowsHtml(many, '', 200).includes('data-bf-more'), false);
// an item name is text, never markup
assert.ok(B.rowsHtml({ ...d, stale: { ...d.stale, items: [{ n: '<img src=x>', q: 1, v: 1, last: '' }] } }, '', 10).includes('&lt;img'));

for (const s of B.WORDS) assert.doesNotMatch(I.translate(s), /[؀-ۿ]/, 'Arabic left in English: ' + s + ' → ' + I.translate(s));
assert.equal(fs.readFileSync(path.join(__dirname, '..', 'ar', 'before.js'), 'utf8').includes('بوت'), false);
console.log('PASS: before: the file read defensively, the numbers, the search, the page, the English');
