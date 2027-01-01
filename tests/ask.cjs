// «🔎 اسأل السيستم» (owner 2026-12-21): the pure part of ar/ask.js: the time under an answer, the thread sent to the function, the cards, the English.
const assert = require('node:assert/strict');
global.window = global;
const A = require('../ar/ask.js');
require('../ar/i18n-en.js'); require('../ar/i18n.js'); const I = global.AskerI18n; I._use(global.AskerEN);

// the time of the data under an answer: today = the clock only, another day = the day and the clock, junk = nothing
assert.equal(A.asofText('2026-12-21 11:50:00', '2026-12-21'), 'اتحدثت 11:50');
assert.equal(A.asofText('2026-12-20 09:05:33', '2026-12-21'), 'اتحدثت 20/12 09:05');
assert.equal(A.asofText('2026-12-21T11:50:00', '2026-12-21'), 'اتحدثت 11:50');
for (const junk of [null, undefined, '', 'x', '2026-12', 5]) assert.equal(A.asofText(junk, '2026-12-21'), '');

// the sentence: spaces squeezed, at most 1200 letters
assert.equal(A.clean('  مبيعات    النهارده \n'), 'مبيعات النهارده');
assert.equal(A.clean('ا'.repeat(1500)).length, 1200);
assert.match(A.newCid(), /^[a-z0-9]{6,32}$/, 'the function accepts it as a chat id');
assert.notEqual(A.newCid(), A.newCid());
assert.equal(A.clean(null), '');

// the thread sent to the function: only the last 8 real turns; a waiting card is not a turn; the function's «adam» is the screen's «sys»
const thread = [];
for (let i = 0; i < 6; i++) { thread.push({ who: 'me', text: 'سؤال ' + i }); thread.push({ who: 'sys', text: 'جواب ' + i, ctx: { n: i } }); }
thread.push({ who: 'me', text: 'الأخير' }, { who: 'sys', pending: true });
const h = A.historyOf(thread);
assert.equal(h.length, 8);
assert.deepEqual(h[h.length - 1], { who: 'me', text: 'الأخير' });
assert.deepEqual(h[0], { who: 'adam', text: 'جواب 2' }, 'the oldest kept turn: an answer, as «adam»');
assert.deepEqual(A.ctxOf(thread), { n: 5 }, 'the last finished answer\'s context («تقصد X؟», the item talked about)');
assert.equal(A.ctxOf([{ who: 'me', text: 'x' }]), null);

// the cards
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
let c = A.cardHtml({ who: 'sys', text: 'x', a: { text: 'مبيعات النهارده: 1 000 جنيه.', source: 'من فواتير البيع', asof: '2026-12-21 11:50:00', open_tab: 'sales',
  table: { head: ['اليوم', 'المبيعات'], rows: [['20/12', '5 000'], ['21/12', '<b>x</b>']] } } }, '2026-12-21');
assert.match(text(c), /مبيعات النهارده: 1 000 جنيه\./);
assert.match(text(c), /من فواتير البيع · اتحدثت 11:50/);
assert.match(c, /data-ak-tab="sales"[^>]*>افتح حركة البيع</);
assert.equal((c.match(/<tr>/g) || []).length, 3, 'a head row and two rows');
assert.doesNotMatch(c, /<b>x<\/b>/, 'what the function sends is text, never html');
assert.match(c, /&lt;b&gt;x&lt;\/b&gt;/);
c = A.cardHtml({ who: 'sys', a: { text: 'الفتح: علينا له 100 جنيه.', open: { vendor: 9 } }, text: 'x' }, '2026-12-21');
assert.match(c, /data-ak-vend="9"[^>]*>افتح حسابه</);
c = A.cardHtml({ who: 'sys', a: { text: 'عميل', open: { customer: 4 }, open_tab: 'customers' }, text: 'x' }, '2026-12-21');
assert.match(c, /data-ak-cust="4"/);
assert.doesNotMatch(c, /data-ak-tab/, 'the account button wins over the section button');
c = A.cardHtml({ who: 'sys', a: { text: 'ده', lines: ['أ — 3', 'ب — 2'], open_tab: 'nowhere' }, text: 'ده' }, '2026-12-21');
assert.equal((c.match(/<li>/g) || []).length, 2);
assert.doesNotMatch(c, /ak-go/, 'a page the screen does not know has no button');
assert.match(A.cardHtml({ who: 'sys', pending: true }, ''), /بفكر…/);
assert.match(A.cardHtml({ who: 'sys', pending: true, waiting: true }, ''), /بدوّر في الداتا/);
// what it is doing while he waits: the last lines, his words escaped, only the newest one turns
c = A.cardHtml({ who: 'sys', pending: true, waiting: true, notes: ['بدوّر في كلام امبارح', '<b>بحسب</b>'] }, '');
assert.match(c, /بدوّر في كلام امبارح/); assert.match(c, /&lt;b&gt;بحسب/); assert.equal((c.match(/ak-dots/g) || []).length, 1); assert.ok(c.indexOf('ak-dots') > c.indexOf('امبارح'));
assert.match(A.cardHtml({ who: 'sys', pending: true, waiting: true, notes: [] }, ''), /بدوّر في الداتا/);
assert.equal((A.cardHtml({ who: 'sys', pending: true, notes: ['1', '2', '3', '4', '5', '6'] }, '').match(/ak-step/g) || []).length, 4);
assert.match(A.cardHtml({ who: 'sys', err: 'ده لصاحب الصيدلية بس.' }, ''), /ak-bad[^>]*>ده لصاحب الصيدلية بس\./);
assert.match(A.cardHtml({ who: 'sys', a: {} }, ''), /مفيش جواب\./);
assert.equal(A.tableHtml({ head: ['أ'], rows: [] }), '');
assert.equal(A.tableHtml(null), '');
assert.equal(A.mineHtml({ text: '<i>' }), '<div class="ak-msg ak-me">&lt;i&gt;</div>');
for (const t of Object.keys(A.PAGE)) assert.ok(A.PAGE[t], t);

// the English: nothing of the page's own stays Arabic
// his photos (2027-01-01): a phone's photo is brought to 2200 on its long side, never made bigger; an × on each page, and the words say how many
assert.deepEqual([A.shrinkTo(4000, 3000), A.shrinkTo(3000, 4000), A.shrinkTo(900, 1200), A.shrinkTo(0, 0)], [{ w: 2200, h: 1650 }, { w: 1650, h: 2200 }, { w: 900, h: 1200 }, { w: 1, h: 1 }]);
assert.equal(A.picsHtml([]), '');
const two = A.picsHtml([{ url: 'blob:a"b', kind: 'image' }, { url: 'blob:c', kind: 'pdf' }]);
assert.equal((two.match(/data-ak-drop/g) || []).length, 2); assert.match(two, /صفحتين/); assert.match(two, /PDF/); assert.match(two, /blob:a&quot;b/);
assert.match(A.picsHtml([{ url: 'x' }]), /صورة واحدة/); assert.match(A.picsHtml([{ url: 'x' }, { url: 'x' }, { url: 'x' }]), /3 صور/);
assert.match(A.mineHtml({ text: 'دخّلها', pics: [{ url: 'blob:a', kind: 'image' }] }), /<img src="blob:a" alt=""><\/div>دخّلها/);
assert.match(A.cardHtml({ who: 'sys', pending: true, sending: true }, ''), /برفع الصورة…/);
for (const s of A.WORDS) assert.doesNotMatch(I.translate(s), /[؀-ۿ]/, 'Arabic left in English: ' + s + ' → ' + I.translate(s));
assert.equal(I.translate('اتحدثت 20/12 09:05'), 'Updated 20/12 09:05');
console.log('PASS: ask the system: the time of the data, the thread, the cards, the English');
