// «🧮 استهلاك كلود» (owner 2026-12-19): the pure part of ar/usage.js: reading the laptop's file, the dollars as he reads them, what is not recorded, the HTML, the English.
// The sample (tests/e2e/fixtures/usage_sample.json) is made up.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
global.window = global;
const U = require('../ar/usage.js');
require('../ar/i18n-en.js'); require('../ar/i18n.js'); const I = global.AskerI18n; I._use(global.AskerEN);
const sample = JSON.parse(fs.readFileSync(path.join(__dirname, 'e2e', 'fixtures', 'usage_sample.json'), 'utf8'));

// junk is «no data», never zeros
for (const junk of [null, 5, 'x', {}, { v: 1 }, { v: 1, months: [] }, { v: 2, months: sample.months }, { v: 1, months: [{ m: '2026-13', lines: {} }] }]) assert.equal(U.parse(junk), null);

const d = U.parse(sample);
assert.deepEqual([d.day, d.time, d.sub, d.months.map((m) => m.m)], ['2026-05-14', '10:30', 1000, ['2026-04', '2026-05']]);
// the page shows the last two months, whatever order they come in
assert.deepEqual(U.parse({ ...sample, months: [sample.months[1], { ...sample.months[0], m: '2026-03' }, sample.months[0]] }).months.map((m) => m.m), ['2026-04', '2026-05']);
assert.equal(d.months[0].lines.prep.usd, null, 'not recorded stays not recorded');
assert.deepEqual([d.months[1].lines.prep.usd, d.months[1].lines.prep.missingRuns, d.months[1].lines.prep.missingReads, d.months[1].lines.prep.since], [6.3, 2, 11, '6/5']);
assert.equal(d.months[0].invoices.from, '12/4');

assert.deepEqual([U.dollars(1234.6), U.dollars(120.4), U.dollars(9.96), U.dollars(3.01), U.dollars(3), U.dollars(0.4), U.dollars(0)], ['1,235', '120', '10', '3', '3', '1', '0']);
assert.deepEqual([U.clock('10:30'), U.clock('00:05'), U.clock('13:00'), U.clock('x')], ['10:30 ص', '12:05 ص', '1:00 م', '']);

const strip = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const html = U.mainHtml(d, { today: '2026-05-14' });
const text = strip(html);
assert.match(text, /أبريل مايو لحد النهارده/);
assert.match(strip(U.mainHtml(d, { today: '2026-05-15' })), /أبريل مايو لحد 14\/5/, 'the laptop has not counted today: the day of the count');
assert.match(text, /تجهيز الفواتير وقراءة ورقها مش متسجل 7 تجهيز · 90 ورقة \$6\.3 ≈ 32 ج متسجل من 6\/5 ومش متسجل: 2 تجهيز · 11 ورقة/);
assert.match(text, /أقل من \$1 ≈ 1 ج/, 'something was used: never «0»');
assert.match(text, /إجمالي الصيدلية \$135 ≈ 337 ج \$91 ≈ 453 ج/);
assert.match(text, /تكلفة الفاتورة الواحدة أبريل \$3 ≈ 7\.5 ج على 40 فاتورة من 12\/4/);
assert.doesNotMatch(text, /NaN|undefined|null/);
assert.match(text, /«اسأل السيستم» وآدم مش متسجل \$6\.2 ≈ 31 ج 31 سؤال/);
assert.match(text, /تكلفة السؤال الواحد لـ «اسأل السيستم» وآدم Opus \$0\.21 على 20 سؤال من 2\/5 Sonnet \$0\.06 على 11 سؤال من 1\/5/, 'in cents, and only the models we know');
assert.doesNotMatch(strip(U.mainHtml(U.parse({ ...sample, ask_models: undefined }), {})), /تكلفة السؤال/, 'an older file: no empty card');
// no subscription figure in the file: no pounds line under the table
assert.doesNotMatch(strip(U.mainHtml(U.parse({ ...sample, subscription_egp: 0 }), {})), /ج في الشهر/);

// the English
for (const s of U.WORDS) assert.doesNotMatch(I.translate(s), /[؀-ۿ]/, 'Arabic left in English: ' + s + ' → ' + I.translate(s));
console.log('PASS: usage page: the file, the dollars, what is not recorded, the English');
