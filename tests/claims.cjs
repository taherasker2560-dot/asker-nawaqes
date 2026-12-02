// «🧾 مطالبات وكشوف الشركات» (owner 2026-12-01): the pure part of ar/claims.js: reading the laptop's claims file defensively, the status chips, which pages are missing and what it says about them,
// the sentences with figures in them, the HTML of a row, and that every Arabic piece of it has its English. Made-up companies and numbers only: the repository is public.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
global.window = global;
const C = require('../ar/claims.js');
require('../ar/i18n-en.js'); require('../ar/i18n.js'); const I = global.AskerI18n; I._use(global.AskerEN);
const sample = JSON.parse(fs.readFileSync(path.join(__dirname, 'e2e', 'fixtures', 'claims_sample.json'), 'utf8'));

// ---- the sample file ----
const data = C.parse(sample);
assert.equal(data.items.length, 4);
assert.deepEqual(data.items.map((x) => [x.id, x.kind, x.status]), [['ph-2271-20261117', 'center', 'diff'], ['ib-waiting', 'center', 'waiting'], ['ph-incomplete-example', 'center', 'incomplete'], ['wh-AMG-20261130', 'warehouse', 'diff']]);
assert.equal(data.dataAt, '2026-12-01T23:10:00');
const [ph, ib, inc, wh] = data.items;
assert.equal(ph.net, 50123.456); assert.deepEqual(ph.pages, { have: [1, 2, 3, 4], total: 4 }); assert.deepEqual(ph.inv, { n: 47, of: 47 });
assert.equal(ph.notices.n, 17); assert.equal(ph.notices.expiry, 15); assert.deepEqual(ph.notices.other.map((e) => [e.no, e.value]), [['8800000001', 510.1], ['8800000002', 304.6]]);
assert.deepEqual(ph.notices.diff, [{ no: '8800000001', date: '', theirs: 510.1, ours: 510.14 }]);
assert.deepEqual(ph.expiry, { state: 'entered', lines: 16, packs: 28, total: 1234.567, no: '11/26/8600000001', problems: [] });
assert.equal(ph.gap, 0.04); assert.equal(ph.disc.by, '2026-12-03'); assert.equal(ph.disc.saved, 900.936);
assert.deepEqual(ph.notes, [{ t: 'warn', c: 'cut_code', a: { no: '10/26/770017', date: '2026-10-21', value: 483.5 } }]);
assert.equal(ib.net, null, 'a waiting row holds nothing else'); assert.equal(ib.pages, null); assert.equal(ib.inv, null);
assert.deepEqual(wh.files, { statement: true, returns: true }); assert.deepEqual(wh.bal, { theirs: 125000.5, ours: 124800 });
assert.deepEqual(wh.inv_theirs, [{ no: '223012', date: '2026-11-10', value: 1149.15 }]); assert.deepEqual(wh.inv_diff, [{ no: '223500', date: '2026-11-11', theirs: 420, ours: 402 }]);
assert.deepEqual(wh.inv, { n: 11, of: 12, typos: 2, later: 1 }); assert.deepEqual(wh.inv_fixed.map((e) => e.no), ['11/26/224100'], 'a list of one written as a bare object');
assert.deepEqual(wh.notCredited.map((e) => [e.name, e.recent, e.value]), [['EXAMPLE NEW 20TAB', true, 95], ['EXAMPLE OLD SYRUP', false, 40]]); assert.equal(wh.theyOnly.length, 1); assert.equal(wh.pairs[0].theirQty, 3);
assert.deepEqual(wh.pay, { theirs: 5000, ours: 5000 });
assert.deepEqual(wh.bridge.map((e) => e.k), ['open', 'missing', 'extra', 'notCredited', 'theyOnly', 'retValue'], 'zero, piasters and an unknown code are left out; the order is the page\'s');
assert.deepEqual(wh.notes, [{ t: 'plain', c: 'text', a: { text: 'مثال: ملاحظة بنص حر من اللاب' } }]);

// ---- junk: nothing breaks, nothing is made up ----
for (const junk of [null, undefined, 0, 'x', true, [], {}, { v: 1 }, { items: [] }, { items: null }, { items: [null, 5, 'a', {}, { id: 'a' }, { id: 'a', kind: 'center' }, { id: 'a', kind: 'shop', company: 'x' }] }]) assert.equal(C.parse(junk), null, JSON.stringify(junk));
// a list of one written as a bare object (PowerShell does that); an unknown status is «being read», a number written as text is a number, an unreadable one is nothing
const one = C.parse({ items: { id: 'x1', kind: 'center', company: 'شركة مثال', status: 'whatever', net: '1234.5', gap: 'abc', pages: { have: [3, '1', 1, 0, -2, 'x', 2.5], total: '4' }, inv: { n: -3, of: '5' } } });
assert.equal(one.items.length, 1); assert.equal(one.items[0].status, 'unread'); assert.equal(one.items[0].net, 1234.5); assert.equal(one.items[0].gap, null);
assert.deepEqual(one.items[0].pages, { have: [1, 3], total: 4 }); assert.deepEqual(one.items[0].inv, { n: 0, of: 5 });
// a bad entry in a list is dropped, a good one stays; numbers coerced; the same id twice is one row
const mix = C.parse({ items: [
  { id: 'a', kind: 'warehouse', company: 'مخزن مثال', status: 'diff', their: '10', ours: null, inv: { missing: [{ no: '1', date: 'junk', value: '5' }, { date: '2026-01-01', value: 1 }, null, 'x', { no: 22, value: 'n/a' }],
    value: { no: '9', theirs: 1, ours: '2' } }, notCredited: [{ name: '', value: 1 }, { name: 'x' }, null], pay: { theirs: 'x', ours: 1 }, bridge: { open: 'abc' },
    notes: [{ t: 'zzz', c: 'text', a: { text: ' hello ' } }, { t: 'good', c: 'brand_new_code', a: {} }, { c: 'text', a: {} }, { c: 'cut_code', a: {} }, 7, null] },
  { id: 'a', kind: 'center', company: 'مكرر' }] });
assert.equal(mix.items.length, 1, 'the same id twice: the first');
const w = mix.items[0];
assert.deepEqual(w.bal, { theirs: 10, ours: null }); assert.deepEqual(w.inv_theirs, [{ no: '1', date: '', value: 5 }, { no: '22', date: '', value: null }]);
assert.deepEqual(w.inv_diff, [{ no: '9', date: '', theirs: 1, ours: 2 }], 'a bare object is a list of one');
assert.deepEqual(w.notes, [{ t: 'plain', c: 'text', a: { text: 'hello' } }], 'an unknown code, an empty text and a note with nothing to say are ignored; an unknown type is plain');
assert.equal(w.files, null, 'no files information: nothing said about files');
assert.deepEqual(w.notCredited, []); assert.equal(w.pay, null); assert.deepEqual(w.bridge, []); assert.equal(w.ret, null);
assert.equal(C.parse({ items: [{ id: 'z', kind: 'warehouse', company: 'x', their: null, ours: 'abc' }] }).items[0].bal, null);
// the expiry of a center: an unknown state is «none»; the problems may be words or objects
const ex = C.parse({ items: [{ id: 'e', kind: 'center', company: 'x', status: 'diff', expiry: { state: 'nonsense', lines: '3', packs: 'x', problems: ['مشكلة 1', { text: 'مشكلة 2' }, { t: 'مشكلة 3' }, {}, 5] }, disc: { by: 'soon', online: 5 } }] }).items[0];
assert.equal(ex.expiry.state, 'none'); assert.equal(ex.expiry.lines, 3); assert.equal(ex.expiry.packs, 0); assert.deepEqual(ex.expiry.problems, ['مشكلة 1', 'مشكلة 2', 'مشكلة 3', '5']); assert.equal(ex.disc, null, 'a discount without a real date is not shown');

// ---- the chips and the missing pages ----
const chip = (it) => C.statusChip(it);
assert.deepEqual(chip(ph), { cls: 'warn', text: '⚠ فيها فروق' });
assert.deepEqual(chip({ ...ph, status: 'ok' }), { cls: 'good', text: '✓ مطابقة' });
assert.deepEqual(chip(ib), { cls: '', text: '⏳ مستنية الصور في الجروب' });
assert.deepEqual(chip({ ...wh, status: 'waiting' }), { cls: '', text: '⏳ مستنية الكشف في الجروب' });
assert.deepEqual(chip({ ...ib, status: 'unread' }), { cls: '', text: '⏳ بتتقرا' });
assert.deepEqual(chip({ ...ib, status: 'unread', reason: 'sum' }), { cls: '', text: '⏳ الأرقام ما قفلتش، بتتراجع' });
assert.deepEqual(chip({ ...wh, status: 'unread', reason: 'review_soon' }), { cls: '', text: '⏳ وصل الكشف · المراجعة بتتجهز' });
assert.deepEqual(chip({ ...ib, status: 'unread', reason: 'something else' }), { cls: '', text: '⏳ بتتقرا' }, 'any other reason: being read; the code itself is never shown');
assert.deepEqual(chip({ ...ib, status: 'unread', reason: 'constructor' }), { cls: '', text: '⏳ بتتقرا' });
assert.deepEqual(chip(inc), { cls: 'warn', text: '⚠ صفحات 2, 4 ناقصة' }, 'pages 1 and 3 of 4: pages 2 and 4 are missing');
assert.deepEqual(C.missingPages(inc.pages), [2, 4]);
assert.deepEqual(C.missingPages({ have: [1, 3, 4], total: 4 }), [2]); assert.deepEqual(C.missingPages({ have: [], total: 3 }), [1, 2, 3]); assert.deepEqual(C.missingPages({ have: [1, 2], total: 2 }), []);
assert.deepEqual(C.missingPages(null), []); assert.deepEqual(C.missingPages({ have: [1], total: 0 }), []);
assert.equal(C.missingPages({ have: [], total: 1e9 }).length, 200, 'a silly total cannot hang the page');
const incOf = (have, total) => ({ ...inc, pages: { have, total } });
assert.equal(chip(incOf([1, 3, 4], 4)).text, '⚠ صفحة 2 ناقصة');
assert.equal(chip(incOf([1, 3], 4)).text, '⚠ صفحات 2, 4 ناقصة');
assert.equal(chip(incOf([], 6)).text, '⚠ 6 صفحات ناقصة', 'many: counted, not listed');
assert.equal(chip(incOf([], 0)).text, '⚠ المطالبة ناقصة'); assert.equal(chip({ ...wh, status: 'incomplete' }).text, '⚠ الكشف ناقص');
assert.equal(C.incompleteNote(incOf([1, 3, 4], 4)), 'ما اتحسبتش لسه. ابعت صفحة 2 في الجروب وهكمّل لوحدي.');
assert.equal(C.incompleteNote(incOf([1, 3], 4)), 'ما اتحسبتش لسه. ابعت صفحات 2, 4 في الجروب وهكمّل لوحدي.');
assert.equal(C.incompleteNote(incOf([], 6)), 'ما اتحسبتش لسه. ابعت الصفحات الناقصة في الجروب وهكمّل لوحدي.');
assert.deepEqual(C.pagesChip(ph.pages), { cls: 'good', text: '4 من 4 صفحات' }); assert.deepEqual(C.pagesChip(inc.pages), { cls: 'warn', text: '2 من 4 صفحات' });
assert.equal(C.pagesChip({ have: [1], total: 1 }).text, '1 من 1 صفحة'); assert.equal(C.pagesChip({ have: [1], total: 12 }).text, '1 من 12 صفحة'); assert.equal(C.pagesChip(null), null);
assert.equal(C.pagesComplete(ph.pages), true); assert.equal(C.pagesComplete(inc.pages), false);

// ---- the sentences with figures ----
assert.equal(C.cutCode({ no: '', date: '2026-10-21', value: 483.5 }), 'فاتورة 21/10 (483.50): كودها مقصوص أو مختلف عندنا في فارمافلاي، القيمة صح.');
assert.equal(C.cutCode({ no: '10/26/770017', date: '', value: null }), 'فاتورة 10/26/770017: كودها مقصوص أو مختلف عندنا في فارمافلاي، القيمة صح.');
assert.equal(C.noticeDiff({ no: '8800000001', theirs: 510.1, ours: 510.14 }), 'إشعار 8800000001: 510.10 عندهم و510.14 عندنا');
assert.equal(C.noticeDiff({ no: '9600000001', theirs: 510.1, ours: null }), 'إشعار 9600000001: 510.10 عندهم ومش عندنا في فارمافلاي', 'PharmaFly has no return for it');
assert.equal(C.noticeDiff({ no: '7', theirs: null, ours: 5 }), 'إشعار 7: 5.00 عندنا ومش عندهم'); assert.equal(C.noticeDiff({ no: '7', theirs: null, ours: null }), 'إشعار 7 فيه فرق');
assert.equal(C.noticeDiff({ no: '9600000001', theirs: 510.1, ours: 510.137 }), 'إشعار 9600000001: 510.10 عندهم و510.137 عندنا');
assert.equal(C.gapText(0.04), 'فرق 0.04 جنيه عن فارمافلاي.'); assert.equal(C.gapText(-1250.5), 'فرق 1,250.50 جنيه عن فارمافلاي.');
assert.equal(C.showGap(0.04), true); assert.equal(C.showGap(-0.04), true); assert.equal(C.showGap(0.004), false); assert.equal(C.showGap(0), false); assert.equal(C.showGap(null), false);
assert.equal(C.discText(ph.disc), 'لو اتدفع قبل 3/12: 49,000.907 أونلاين (خصم 900.936)');
assert.equal(C.discText({ by: '2026-12-03', online: 100, saved: 0 }), 'لو اتدفع قبل 3/12: 100.00 أونلاين');
assert.equal(C.fmt(50123.456), '50,123.456'); assert.equal(C.fmt(510.1), '510.10'); assert.equal(C.fmt(1234.567), '1,234.567'); assert.equal(C.fmt(null), '');
assert.equal(C.balDiff(wh.bal), 200.5); assert.equal(C.balDiff({ theirs: 5, ours: null }), null); assert.equal(C.balDiff({ theirs: 0.1 + 0.2, ours: 0.3 }), 0); assert.equal(C.balDiff(null), null);
assert.deepEqual(C.stampOf('2026-12-01T23:10:00'), { d: '1/12', t: '11:10 م' }); assert.equal(C.stampOf('x'), null); assert.equal(C.stampOf(''), null);
assert.deepEqual(C.counted(1, 'علبة', 'علب'), 'علبة'); assert.equal(C.counted(5, 'علبة', 'علب'), 'علب'); assert.equal(C.counted(28, 'علبة', 'علب'), 'علبة');

// ---- the HTML ----
// the text nodes of a piece of HTML the way the English translator sees them: what sits in a .notr element is never touched
const textNodes = (html) => html.replace(/<(span|bdi|b|small)\b[^>]*class="[^"]*\bnotr\b[^"]*"[^>]*>[^<]*<\/\1>/g, ' ').replace(/<[^>]*>/g, '\u0001').split('\u0001')
  .map((s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim()).filter(Boolean);
const AR = /[؀-ۿ]/;
const flat = (html) => textNodes(html).join(' ');
// ---- a row that matches, as the real producer writes it (made-up numbers): small differences are notes, not problems ----
const real = C.parse({ v: 1, data_at: '2026-12-02T00:02:11', items: [
  { id: 'ph-x', kind: 'center', company: 'شركة مثال', card: 'مثال 1', from: '2026-10-18', to: '2026-11-17', status: 'ok', pages: { have: [1, 2, 3, 4], total: 4 }, net: 1000.5, inv: { n: 9, of: 9 }, inv_theirs: [], inv_ours: [], inv_diff: [],
    notices: { n: 3, expiry: 1, other: [{ no: '111', value: 10.1 }], diff: [{ no: '111', theirs: 10.1, ours: 10.137 }, { no: '222', theirs: 50, ours: null }] }, expiry: { state: 'none', lines: 0, packs: 0, total: null, no: '' }, gap: 0.037, disc: null, notes: [], at: '2026-12-02T00:02:11' },
  { id: 'ib-x', kind: 'center', company: 'شركة تانية', card: '', status: 'waiting' }] }).items;
const okHtml = C.rowHtml(real[0], true), okf = flat(okHtml);
assert.deepEqual(chip(real[0]), { cls: 'good', text: '✓ مطابقة' });
assert.match(okHtml, /<p class="rep-note"><span>إشعار 111: 10\.10 عندهم و10\.137 عندنا<\/span><\/p>/, 'plain, not warn');
assert.match(okHtml, /<p class="rep-note"><span>إشعار 222: 50\.00 عندهم ومش عندنا في فارمافلاي<\/span><\/p>/);
assert.match(okHtml, /<p class="rep-note"><span>فرق 0\.037 جنيه عن فارمافلاي\.<\/span><\/p>/);
assert.equal(okHtml.includes('rep-note warn'), false); assert.match(okf, /الإشعارات 3 ✓/, 'the tick stays on a row that matches');
assert.equal(okf.includes('الإكسباير'), false, 'expiry state «none»: no line at all');
assert.equal(flat(C.rowHtml(real[1], false)), 'المطالبة الجاية ⏳ مستنية الصور في الجروب —'); assert.match(C.rowHtml(real[1], false), /<b class="notr" dir="auto">شركة تانية<\/b>/, 'an empty card is not shown');
assert.equal(C.rowHtml(real[1], false).includes(' · '), false);
assert.equal(C.rowHtml({ ...real[1], card: 'شركة تانية' }, false).includes(' · '), false, 'a card the same as the company is not shown twice');
// a row that is not worked out shows no figures even when the laptop sent some
const unreadNum = { ...real[0], status: 'unread', reason: 'sum', net: 999, read_sum: 998 };
assert.equal(flat(C.leftHtml(unreadNum)), '—'); assert.equal(C.rowHtml(unreadNum, false).includes('<details'), false, 'nothing to open');
assert.match(flat(C.rowHtml(unreadNum, false)), /مطالبة 18\/10 ← 17\/11 ⏳ الأرقام ما قفلتش، بتتراجع —$/);
assert.equal(/sum/.test(flat(C.rowHtml(unreadNum, false))), false, 'the reason code is never shown');
// the warehouse that came and waits for its review: files said, no figures
const soon = flat(C.rowHtml({ ...wh, status: 'unread', reason: 'review_soon', bal: { theirs: 1, ours: 2 } }, false));
assert.match(soon, /كشف 1\/11 ← 30\/11 كشف حساب \+ بيان مرتجعات ⏳ وصل الكشف · المراجعة بتتجهز —$/);
// the expiry line by state
const exLine = (state, extra) => flat(C.rowHtml({ ...ph, status: 'ok', notices: { n: 1, expiry: 1, other: [], diff: [] }, disc: null, gap: null, notes: [], expiry: { state, lines: 2, packs: 5, total: 12.5, no: '', problems: [], ...extra } }, true));
assert.match(exLine('ready'), /الإكسباير : جاهز يتدخل \(المخزن مطابق للمطالبة\) 2 تشغيلة · 5 علب · نفس الأصناف والعدد/);
assert.match(exLine('waiting_store'), /الإكسباير : مستني المخزن في المطالبة: 2 تشغيلة · 5 علب · 12\.50/);
assert.match(exLine('mismatch', { problems: ['صنف مثال: 3 عندهم و2 عندنا', 'صنف تاني ناقص'] }), /الإكسباير مش زي مخزن الانتظار ⚠ في المطالبة: 2 تشغيلة · 5 علب · 12\.50$/, 'the laptop\'s words are .notr: the English side never touches them');
assert.match(C.rowHtml({ ...ph, status: 'diff', expiry: { state: 'mismatch', lines: 2, packs: 5, total: 12.5, no: '', problems: ['صنف مثال: 3 عندهم و2 عندنا', 'صنف تاني ناقص'] } }, true), /<small class="notr cl-prob">صنف مثال: 3 عندهم و2 عندنا<\/small><small class="notr cl-prob">صنف تاني ناقص<\/small>/);
assert.match(C.rowHtml({ ...ph, status: 'diff', expiry: { state: 'mismatch', lines: 1, packs: 1, total: null, no: '', problems: ['<i>x</i>'] } }, true), /<small class="notr cl-prob">&lt;i&gt;x&lt;\/i&gt;<\/small>/, 'the laptop\'s words are shown raw and escaped');
assert.equal(exLine('none').includes('الإكسباير'), false); assert.equal(exLine('entered').includes('↩️'), true);
assert.equal(exLine('ready').includes('↩️'), false, 'only an entered return has its number');
assert.equal(/problems|مشكلة/.test(exLine('ready', { problems: ['مشكلة'] })), false, 'problems are for «mismatch» only');

const phHtml = C.rowHtml(ph, true);
assert.match(phHtml, /^<details class="rep-inv cl-row" data-cl="ph-2271-20261117" open>/); assert.equal(C.rowHtml(ph, false).includes(' open>'), false);
const f = flat(phHtml);
assert.match(f, /50,123\.456/); assert.match(f, /4 من 4 صفحات/); assert.match(f, /مطالبة 18\/10 ← 17\/11/); assert.match(f, /⚠ فيها فروق/);
assert.match(f, /الفواتير 47 من 47 ✓ كل فاتورة مطابقة بالرقم والقيمة لفارمافلاي/);
assert.match(f, /الإشعارات 17 15 إكسباير \( 1,234\.567 \) \+ 2 مرتجع سليم \( 510\.10 · 304\.60 \)/);
assert.match(f, /الإكسباير = مخزن الانتظار بالظبط ✓ 16 تشغيلة · 28 علبة · نفس الأصناف والعدد/);
assert.match(f, /إشعار 8800000001: 510\.10 عندهم و510\.14 عندنا/); assert.match(f, /↩️ مرتجع الإكسباير اتدخل: 11\/26\/8600000001 · −1,234\.567/);
assert.match(f, /فرق 0\.04 جنيه عن فارمافلاي\./); assert.match(f, /فاتورة 21\/10 \(483\.50\): كودها مقصوص/); assert.match(f, /💰 لو اتدفع قبل 3\/12: 49,000\.907 أونلاين \(خصم 900\.936\)/);
// the order of the notes: the notice differences, the expiry, the gap, the laptop's notes, the discount
const at = (re) => f.search(re);
assert.ok(at(/إشعار 8800000001/) < at(/مرتجع الإكسباير اتدخل/) && at(/مرتجع الإكسباير اتدخل/) < at(/فرق 0\.04/) && at(/فرق 0\.04/) < at(/فاتورة 21\/10/) && at(/فاتورة 21\/10/) < at(/لو اتدفع/));
// a waiting row has nothing to open: a plain row, no details
const ibHtml = C.rowHtml(ib, false);
assert.match(ibHtml, /^<div class="rep-inv cl-row cl-flat"/); assert.equal(ibHtml.includes('<details'), false);
assert.match(flat(ibHtml), /^المطالبة الجاية ⏳ مستنية الصور في الجروب —$/); assert.match(ibHtml, /<b class="notr" dir="auto">ابن سينا · IBN SINA<\/b>/, 'the company and its card, never translated');
// the incomplete one tells what to send
assert.match(flat(C.rowHtml(inc, false)), /⚠ صفحات 2, 4 ناقصة.*ما اتحسبتش لسه\. ابعت صفحات 2, 4 في الجروب وهكمّل لوحدي\./);
// the warehouse: the three groups, the entries, the balances, the review-only line; never a word about the expiry
const whHtml = C.rowHtml(wh, true), wf = flat(whHtml);
assert.match(wf, /كشف 1\/11 ← 30\/11 كشف حساب \+ بيان مرتجعات ⚠ فيها فروق/); assert.match(wf, /فرق 200\.50 رصيدهم 125,000\.50 رصيدنا 124,800\.00/);
assert.match(wf, /الفواتير 11 من 12 عندهم مش عندنا 1 223012 · 10\/11 · 1,149\.15 عندنا مش عندهم 1 224001 · 12\/11 · 310\.00 القيمة مختلفة 1 223500 · 11\/11 · 420\.00 عندهم · 402\.00 عندنا/);
assert.match(wf, /رقمها مكتوب غلط عندنا والقيمة مطابقة: 2 اتدخلت بعد تاريخ الكشف: 1 مكررة اتشالت من رصيدك 1 11\/26\/224100 · 13\/11 · 75\.00/);
// the returns: the old ones to ask for first, then the ones still in the pharmacy, then theirs alone, then the pairs; each folded with how many and how much
assert.match(wf, /المرتجعات اطلبها من المندوب 1 · 40\.00 · 2\/10 · × 1 · 40\.00 لسه عندك، جهّزها للمندوب 1 · 95\.00 · 25\/11 · × 2 · 95\.00 خصموها ومش مسجلة عندنا 1 · 33\.50 · 18\/11 · × 1 · 33\.50 العدد أو السعر مختلف 1 · عندهم × 3 90\.00 · عندنا × 1 30\.00/);
assert.equal((whHtml.match(/<details class="cl-more">/g) || []).length, 4);
// item names stay as written (.notr): the English side never touches them
for (const n of ['EXAMPLE OLD SYRUP', 'EXAMPLE NEW 20TAB', 'صنف مثال', 'EXAMPLE PAIR CREAM']) assert.ok(whHtml.includes(`<span class="notr" dir="auto">${n}</span>`), n);
assert.match(wf, /المدفوعات ✓ مفيش فروق · 5,000\.00/);
assert.match(wf, /الفرق جاي من من قبل أول الكشف · \+15\.25 فواتير عندهم مش عندنا · \+1,149\.15 فواتير عندنا مش في كشفهم · −310\.00 مرتجعات ما خصموهاش · \+135\.00 خصموها ومش مسجلة عندنا · −33\.50 فرق العدد أو السعر في المرتجعات · −60\.00/);
assert.match(wf, /القرار في أي فرق بتاعك: ما بعدّلش حاجة في فارمافلاي\.$/); assert.ok(whHtml.indexOf('<span class="notr">مثال: ملاحظة بنص حر من اللاب</span>') > 0 && whHtml.indexOf('مثال: ملاحظة') < whHtml.indexOf('القرار في أي فرق'), "the laptop's own note, as it is, then the review-only line");
assert.equal(whHtml.includes('إكسباير'), false, 'a warehouse row never speaks of expiry returns');
// a file that has not come is said, not shown as «no differences»
const late = flat(C.rowHtml({ ...wh, files: { statement: true, returns: false }, ret: { has: false, theirs: 900, ours: 1100 }, notCredited: [], theyOnly: [], pairs: [] }, true));
assert.match(late, /المرتجعات بيان المرتجعات لسه ما وصلش عندهم 900\.00 · عندنا 1,100\.00/); assert.match(late, /كشف حساب /); assert.equal(/المرتجعات ✓/.test(late), false);
assert.match(flat(C.rowHtml({ ...wh, pay: { theirs: 100, ours: 40 } }, true)), /المدفوعات ⚠ عندهم 100\.00 · عندنا 40\.00/);
// balances equal; no balance
assert.match(flat(C.leftHtml({ ...wh, bal: { theirs: 100, ours: 100 } })), /^✓ متطابق رصيدهم 100\.00 رصيدنا 100\.00$/); assert.equal(flat(C.leftHtml({ ...wh, bal: null })), '—');
assert.equal(flat(C.leftHtml({ ...ib })), '—');

// every state of a center row, so the English is checked on all of them
const base = { id: 's', kind: 'center', company: 'شركة مثال', card: 'مثال 1', from: '2026-11-01', to: '2026-11-30', status: 'diff', at: '', reason: '', notes: [], pages: { have: [1, 2], total: 2 }, net: 1000, inv: { n: 3, of: 5 },
  inv_theirs: [{ no: 'A1', date: '2026-11-02', value: 10 }], inv_ours: [{ no: 'B1', date: '', value: null }], inv_diff: [{ no: 'C1', date: '2026-11-04', theirs: 5, ours: null }],
  notices: { n: 4, expiry: 4, other: [], diff: [{ no: 'N1', date: '', theirs: null, ours: null }] }, gap: null, disc: { by: '2026-12-03', online: 90, cash: 95, cheque: 96, saved: null } };
const variants = [];
for (const state of C.EXPIRY_STATES) variants.push({ ...base, id: 'v-' + state, expiry: { state, lines: 1, packs: 1, total: 5, no: state === 'entered' ? 'R/1' : '', problems: state === 'mismatch' ? ['صنف مثال: 3 عندهم و2 عندنا'] : [] } });
variants.push({ ...base, id: 'v-unread', status: 'unread', reason: 'sum', net: 5 }, { ...base, id: 'v-unread2', status: 'unread', reason: '' }, { ...base, id: 'v-unread3', status: 'ok', expiry: null, notices: null, inv: null },
  { ...base, id: 'v-bignum', status: 'incomplete', pages: { have: [], total: 12 }, net: null }, { ...base, id: 'v-gapneg', status: 'ok', gap: -3.5, notices: { n: 0, expiry: 0, other: [], diff: [] }, expiry: { state: 'ready', lines: 3, packs: 5, total: null, no: '', problems: [] } },
  { ...wh, id: 'w-a', status: 'ok', inv_theirs: [], inv_ours: [], inv_diff: [], inv_fixed: [], notCredited: [], theyOnly: [], pairs: [], bridge: [], files: null },{ ...wh, id: 'w-b', status: 'waiting', bal: null, notes: [] }, { ...wh, id: 'w-c', status: 'incomplete', files: { statement: false, returns: false } },
  { ...wh, id: 'w-d', status: 'unread', reason: 'review_soon', from: '', to: '' }, { ...wh, id: 'w-e', files: { statement: true, returns: false } }, { ...wh, id: 'w-f', files: { statement: false, returns: true }, bal: { theirs: 1, ours: null } });
const everything = { dataAt: '2026-12-01T23:10:00', items: [...data.items, ...variants] };
const html = C.mainHtml(everything, 'all', new Set(['ph-2271-20261117']));
for (const t of textNodes(html)) if (AR.test(t)) assert.doesNotMatch(I.translate(t), AR, 'Arabic left in English: ' + t + ' → ' + I.translate(t));
for (const t of C.WORDS) assert.doesNotMatch(I.translate(t), AR, 'Arabic left in English: ' + t + ' → ' + I.translate(t));
assert.equal(/undefined|NaN|\bnull\b|\[object/.test(html), false, 'no leftovers of a missing value');
assert.equal(html.includes('بوت'), false, 'say «السيستم», never «بوت»');
for (const t of C.WORDS) assert.equal(t.includes('بوت'), false, t);
assert.equal(fs.readFileSync(path.join(__dirname, '..', 'ar', 'claims.js'), 'utf8').includes('بوت'), false);
assert.equal(C.mainHtml(everything, 'all', new Set()).includes(' open>'), false);

// ---- the whole page: the filter, the two captions, the stamp ----
const rows = (h) => (h.match(/class="rep-inv cl-row/g) || []).length, caps = (h) => [...h.matchAll(/<h3 class="cl-cap">([^<]*)<\/h3>/g)].map((m) => m[1]);
const all = C.mainHtml(data, 'all', new Set()), cen = C.mainHtml(data, 'center', new Set()), war = C.mainHtml(data, 'warehouse', new Set());
assert.equal(rows(all), 4); assert.equal(rows(cen), 3); assert.equal(rows(war), 1);
assert.deepEqual(caps(all), ['مراكز التوزيع · بتتبعت صور في الجروب', 'المخازن · كشف حساب وبيان مرتجعات · مراجعة بس (مفيش مرتجع إكسباير)']);
assert.deepEqual(caps(cen), [C.CAPTIONS.center]); assert.deepEqual(caps(war), [C.CAPTIONS.warehouse]);
assert.deepEqual([...all.matchAll(/data-cl-f="(\w+)"[^>]*>/g)].map((m) => m[1]), ['all', 'center', 'warehouse']); assert.match(cen, /class="dy-chip on" data-cl-f="center" aria-pressed="true"/);
assert.match(flat(all), /آخر مراجعة 1\/12 11:10 م$/);
assert.match(flat(C.mainHtml({ dataAt: '', items: data.items.map((x) => ({ ...x, at: '2026-12-01T20:05:00' })) }, 'all', new Set())), /آخر مراجعة 1\/12 8:05 م$/, 'without a time of its own the file falls back to the rows');
assert.match(flat(C.mainHtml({ dataAt: '', items: [ib] }, 'warehouse', new Set())), /مفيش حاجة في القسم ده\./, 'a filter with nothing in it says so');
assert.equal(C.mainHtml({ dataAt: '', items: [ib] }, 'all', new Set()).includes('cl-stamp'), false, 'no time known: no stamp');
// an Arabic name from the laptop never breaks the page: it is escaped
assert.equal(C.rowHtml({ ...ib, company: '<b>x</b> & "y"', card: "'z'" }, false).includes('<b>x</b>'), false);
console.log('PASS: claims: the file read defensively, the chips and the missing pages, the sentences, the rows, the filter, the English');
