// «تصحيح حركة الخزنة» (owner 2026-12-30): the words and the sums of ar/cashfix.js, and what the profit and the day pages count after a correction. Made-up numbers.
const assert = require('node:assert/strict');
const F = require('../ar/cashfix.js'), P = require('../ar/profit.js'), D = require('../ar/day.js'), S = require('../ar/stockvalue.js');
const out = { id: 1, at: '2026-12-10T23:08:40', kind: 'owner', amount: -1000, net: 1000, memo: 'سحب' };
const at = (t) => ({ id: 2, at: '2026-12-10T' + t, amount: 50 });
assert.equal(F.when(out.at), '10/12 · 11:08 م');assert.equal(F.clock('2026-12-08T00:05:00'), '12:05 ص');assert.equal(F.clock('2026-12-08T12:05:00'), '12:05 م');assert.equal(F.when(null), '');
assert.equal(F.gap(out, [at('23:08:59')]), 'في نفس الدقيقة');assert.equal(F.gap(out, [at('23:09:05')]), 'بعدها بدقيقة');assert.equal(F.gap(out, [at('23:10:05')]), 'بعدها بدقيقتين');assert.equal(F.gap(out, [at('23:16:05')]), 'بعدها بـ 8 دقايق');
assert.equal(F.gap(out, [{ at: '2026-12-11T00:01:00' }]), 'بعدها بـ 53 دقيقة', 'over midnight');assert.equal(F.gap(out, [at('22:00:00')]), '');assert.equal(F.gap(out, []), '');
assert.deepEqual([1, 2, 3].map((n) => F.times(Array(n).fill(at('23:20:00')))), ['', 'على مرتين', 'على 3 مرات']);
assert.equal(F.after({ out, back: 900 }), 100);assert.equal(F.after({ out: { ...out, net: 400 }, back: 90.25 }), 309.75, 'part of it was corrected before');assert.equal(F.after({ out: { amount: -612 }, back: 309.6 }), 302.4);
assert.equal(F.errText('x'), 'مقدرتش أسجّلها. جرّب تاني.');
// the profit page: the net of each move, and how much came back
const r = { from: '2026-12-01', to: '2026-12-30' };
const s = P.spending([{ ...out, back: 900 }, { id: 3, at: '2026-12-16T10:00:00', kind: 'owner', amount: -70, back: 0 }, { id: 4, at: '2026-12-16T11:00:00', kind: 'expense', who: 'نور', amount: -300, back: 120.5 }, { id: 5, at: '2026-12-17T11:00:00', kind: 'expense', who: 'نور', amount: -20 }], r);
assert.deepEqual([s.own.total, s.own.back, s.own.moves.map((m) => [m.v, m.back])], [170, 900, [[70, undefined], [100, 900]]]);
assert.deepEqual([s.total, s.n, s.heads.map((h) => [h.name, h.total, h.back])], [199.5, 2, [['نور', 199.5, 120.5]]]);
// the day file: the laptop writes the net and says what came back; an older file has no such line
const day = (o) => D.parse({ today: '2026-12-08', days: { '2026-12-08': { date: '2026-12-08', profit: 500, expenses: [{ name: 'نور', amount: 179.5 }], owner_out: 100, ...o } } });
const d = day({ fixed: { owner: 900, expenses: 120.5 } });
assert.deepEqual([d.days[0].ownerOut, d.days[0].fixed], [100, { expenses: 120.5, owner: 900 }]);assert.deepEqual(day({}).days[0].fixed, { expenses: 0, owner: 0 });
assert.match(D.backNote(900), /بعد خصم 900 رجعت للخزنة/);assert.equal(D.backNote(0), '');
assert.deepEqual(S.dayFacts(d)['2026-12-08'], { profit: 320.5, owner: 100 }, '«فلوسك يوم بيوم» counts the net too');
// every word has its English
global.window = global; require('../ar/i18n-en.js'); require('../ar/i18n.js'); const I = global.AskerI18n; I._use(global.AskerEN);
for (const w of F.WORDS) assert.doesNotMatch(I.translate(w), /[؀-ۿ]/, 'Arabic left in English: ' + w + ' → ' + I.translate(w));
console.log('cashfix: ok');
