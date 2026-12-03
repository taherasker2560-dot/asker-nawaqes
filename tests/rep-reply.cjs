// «ردّ على طلبيتك» (ar/rep-reply.js, owner 2026-12-03): the pure part. Which lines a rep's paper answered, where each missing one went, what the
// supplier buttons count, his own tap on a line the system was not sure of, and (ar/order-drafts.js) what is kept when an order is sent and how
// a line a supplier did not bring is no longer hidden by that supplier's mark. Made-up items only.
const assert = require('node:assert/strict');
const R = require('../ar/rep-reply.js');
const D = require('../ar/order-drafts.js');
const now = new Date('2026-12-03T02:00:00Z');
const SAT = '2026-12-03T01:00:00.000Z', AT = '2026-12-03T01:20:00.000Z';
const row = (id, name, r, extra = {}, status = 'open') => ({ id, item_id: 100 + id, item_name: name, status,
  item: { sent: { s: 'REDA', q: 5, at: SAT }, reply: { s: 'REDA', r, got: r === 'ok' ? 5 : r === 'short' ? 2 : 0, q: 5, at: AT, sat: SAT, ...extra } } });
const rows = [row(1, 'ALPHA', 'ok'), row(2, 'BETA', 'missing'), row(3, 'GAMMA', 'short'), row(4, 'DELTA', 'unsure', { line: 'دلتا' }), row(5, 'EPSILON', 'missing'), row(6, 'ZETA', 'missing')];
const base = { suppliers: [{ id: 'AMG', label: 'AMG', items: [{ item_id: 102, name_pf: 'BETA', discount: 24, bounced: ['REDA'] }] },
  { id: 'ELFATH', label: 'الفتح', items: [{ item_id: 103, name_pf: 'GAMMA', discount: 23, bounced: ['REDA'] }, { item_id: 999, name_pf: 'OWN', discount: 20 }] }],
  noOffer: [{ item_id: 105, name_pf: 'EPSILON', bounced: ['REDA'] }] };

// only lines answered in this pharmacy day
assert.equal(R.answered(rows, now).length, 6);
assert.equal(R.answered(rows, new Date('2026-12-04T09:00:00Z')).length, 0);
assert.equal(R.answered(rows, new Date('2026-12-03T07:00:00Z')).length, 0, 'after 6:00 the next morning the card is gone');
assert.equal(R.answered([{ id: 9, item: { sent: { s: 'REDA', at: SAT } } }], now).length, 0);

const [g] = R.groups(rows, base, now);
assert.equal(g.label, 'رضا عطية');
assert.deepEqual([g.ok.length, g.gone.length, g.unsure.length], [1, 4, 1]);
assert.deepEqual(g.gone.map((x) => x.where), [{ to: 'AMG', label: 'AMG', discount: 24 }, { to: 'ELFATH', label: 'الفتح', discount: 23 }, { none: true }, { wait: true }]);
assert.ok(R.open(g));

// sent again after the answer, or arrived: nothing left to do for it
const again = row(2, 'BETA', 'missing'); again.item.sent = { s: 'AMG', q: 5, at: '2026-12-03T01:40:00.000Z' };
assert.deepEqual(R.whereNow(again, base), { sent: 'AMG' });
assert.deepEqual(R.whereNow(row(3, 'GAMMA', 'short', {}, 'received'), base), { done: true });
assert.ok(!R.open(R.groups([row(1, 'ALPHA', 'ok'), again], base, now)[0]));

// the buttons: one per supplier that has moved lines, with the whole of what its order shows, and whether one was sent to it today
assert.deepEqual(R.targets([g], base, [{ supplier: 'AMG' }]), [{ id: 'AMG', label: 'AMG', count: 1, sentBefore: true }, { id: 'ELFATH', label: 'الفتح', count: 2, sentBefore: false }]);

// why it asks, and the one line of a finished group: «sent elsewhere» only when every missing line really was
assert.match(R.whyText({ why: 'line', line: 'دلتا' }), /سطر «دلتا»/);
assert.match(R.whyText({ why: 'few' }), /أقل من نص طلبيتك/);
assert.match(R.whyText({ why: 'unread' }), /ما اتعرفتش/);
assert.match(R.whyText({ why: 'pages' }), /أكتر من صفحة/);
assert.equal(R.doneText({ label: 'AMG', gone: [] }), 'AMG ردّ: الأصناف كلها موجودة ✓');
assert.equal(R.doneText({ label: 'AMG', gone: [{ where: { sent: 'الفتح' } }] }), 'AMG ردّ: الناقص اتبعت لغيره ✓');
assert.equal(R.doneText({ label: 'AMG', gone: [{ where: { sent: 'الفتح' } }, { where: { done: true } }] }), 'AMG ردّ: مفيش حاجة تانية تتبعت');

// his tap on the unsure line
const yes = R.decided({ ...rows[3].item, tried: ['AMG'] }, true);
assert.deepEqual([yes.reply.r, yes.reply.by, yes.tried, yes.left, yes.reply.line], ['ok', 'owner', ['AMG'], undefined, undefined]);
const no = R.decided({ ...rows[3].item, tried: ['AMG'] }, false);
assert.deepEqual([no.reply.r, no.tried, no.left], ['missing', ['AMG', 'REDA'], 5]);

// what is kept on the line when he marks it sent: that supplier's own name for it, the quantity, the public price
assert.deepEqual(D.sentMark({ name_pf: 'BETA', public_price: 30, name_supplier: 'بيتا', offers: { AMG: { discount: 24, name_supplier: 'بيتا ايه ام' } } }, 3, 'AMG', 'REDA', SAT),
  { s: 'AMG', q: 3, at: SAT, n: 'بيتا ايه ام', p: 30 });
assert.equal(D.sentMark({ name_pf: 'BETA', public_price: 30 }, 3, 'REDA', 'REDA', SAT).n, 'BETA');

// a supplier's mark does not hide the line it did not bring; the next one's mark does
const drafts = { suppliers: [{ id: 'AMG', label: 'AMG', items: [{ item_id: 102, name_pf: 'BETA', bounced: ['REDA'] }, { item_id: 7, name_pf: 'PLAIN' }] }], noOffer: [] };
const names = (h) => h.drafts.suppliers[0].items.map((i) => i.name_pf);
assert.deepEqual(names(D.hideOrdered(drafts, [{ name_key: D.nk('BETA'), supplier: 'رضا عطية' }, { name_key: D.nk('PLAIN'), supplier: 'رضا عطية' }])), ['BETA']);
assert.deepEqual(names(D.hideOrdered(drafts, [{ name_key: D.nk('BETA'), supplier: 'رضا عطية' }, { name_key: D.nk('BETA'), supplier: 'AMG' }])), ['PLAIN']);
assert.equal(D.sourceNote({ source: 'none', discount: 0 }), 'مالوش خصم معروف عندهم');
console.log('rep-reply ok');
