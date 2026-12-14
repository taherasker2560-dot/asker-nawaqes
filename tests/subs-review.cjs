// «🔁 مراجعة البدائل» (owner only, 2026-12-15, ar/subs-review.js): the pure part. The groups, the rule «needs his look» (a suggested member + one in stock + one with no stock),
// the order (the sales of the members with no stock in the last 12 months, biggest first), the gkey builder against the table's own SQL expression, the form words, his decisions on the lines held,
// and the English lines of every text the page shows. Made-up items only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
global.window = global;
const L = require('../ar/subs-review.js');
require('../ar/i18n-en.js');
require('../ar/i18n.js');

const line = (item_id, ing, form, confident) => ({ item_id, gkey: L.gkeyOf(form, ing), confident, ingredients: ing, form });
const rows = [
  line(1, 'alphadol 10mg', 'tab', true), line(2, 'alphadol 10mg', 'tab', true), line(3, 'alphadol 10mg', 'tab', false),      // A: suggested 3, in stock 2 and 3, no stock 1
  line(4, 'betacol 5mg', 'tab', false), line(5, 'betacol 5mg', 'tab', true),                                                   // B: nothing in stock
  line(6, 'gammax 1%', 'cream', true), line(7, 'gammax 1%', 'cream', true),                                                    // C: nothing suggested
  line(8, 'deltazine 20mg', 'cap', false), line(9, 'deltazine 20mg', 'cap', true),                                             // D: everything in stock
  line(10, 'epsilon 5mg/5ml', 'syrup', false), line(11, 'epsilon 5mg/5ml', 'syrup', true),                                     // E
  line(12, 'zetapam 2mg', 'tab', false), line(13, 'zetapam 2mg', 'tab', true), line(14, 'zetapam 2mg', 'tab', true),           // F
  line(15, 'gluco 5mg', 'tab', false), line(16, 'gluco 5mg', 'tab', true),                                                     // G: no sales numbers
  line(17, 'hemo 5mg', 'tab', false), line(18, 'hemo 5mg', 'tab', true),                                                       // H: no sales numbers
];
const stock = [
  { item_id: 2, packs: 5, units: 0 }, { item_id: 3, packs: 0, units: 2 }, { item_id: 6, packs: '3', units: '0' }, { item_id: 8, packs: 4, units: 0 }, { item_id: 9, packs: 1, units: 0 },
  { item_id: 11, packs: 2, units: 0 }, { item_id: 13, packs: 1, units: 0 }, { item_id: 14, packs: 0, units: 0 }, { item_id: 16, packs: 1, units: 0 }, { item_id: 18, packs: 7, units: 0 },
  { item_id: 5, packs: -2, units: 0 }, { item_id: 1, packs: 0, units: 0 },
];
const inStock = L.hasStock(L.stockMap(stock));

// the stock: packs + units; a count of nothing or less is not stock; an item with no row is not in stock; numbers as text are read
assert.equal(inStock(2), true); assert.equal(inStock('3'), true, 'two loose units are stock');
assert.equal(inStock(1), false); assert.equal(inStock(5), false, 'a negative count is not stock'); assert.equal(inStock(999), false); assert.equal(inStock(6), true);

// the groups: one per gkey, in the order of the first line
const groups = L.groupsOf(rows);
assert.deepEqual(groups.map((g) => g.gkey), ['tab|alphadol 10mg', 'tab|betacol 5mg', 'cream|gammax 1%', 'cap|deltazine 20mg', 'syrup|epsilon 5mg/5ml', 'tab|zetapam 2mg', 'tab|gluco 5mg', 'tab|hemo 5mg']);
assert.deepEqual(groups[0].members, [{ id: 1, key: '1', sure: true }, { id: 2, key: '2', sure: true }, { id: 3, key: '3', sure: false }]);
assert.equal(groups[0].ing, 'alphadol 10mg'); assert.equal(groups[0].form, 'tab');
// a line with no gkey is keyed from its form and ingredients; a line with nothing to key by, or no item, is left out; a null «confident» is not sure
const odd = L.groupsOf([{ item_id: 30, form: 'TAB', ingredients: ' Omega   20MG ', confident: null }, { item_id: 31, gkey: null, form: null, ingredients: 'x' }, { gkey: 'k', item_id: null }, null]);
assert.deepEqual(odd.map((g) => g.gkey), ['tab|omega 20mg']); assert.equal(odd[0].members[0].sure, false);
assert.deepEqual(L.groupsOf(null), []);

// the rule: a suggested member AND a member in stock AND a member with no stock
const need = (k) => L.needsReview(groups.find((g) => g.gkey === k), inStock);
assert.equal(need('tab|alphadol 10mg'), true);
assert.equal(need('tab|betacol 5mg'), false, 'nothing in stock: the cashier would offer nothing');
assert.equal(need('cream|gammax 1%'), false, 'nothing suggested');
assert.equal(need('cap|deltazine 20mg'), false, 'all in stock: no zero-stock member to stand in for');
assert.equal(need('syrup|epsilon 5mg/5ml'), true);
assert.equal(need('tab|zetapam 2mg'), true);
assert.equal(L.needsReview(null, inStock), false);
assert.deepEqual(L.queueOf(rows, inStock).map((g) => g.gkey), ['tab|alphadol 10mg', 'syrup|epsilon 5mg/5ml', 'tab|zetapam 2mg', 'tab|gluco 5mg', 'tab|hemo 5mg']);

// the 12 months: this month and the 11 before it; sold minus returned; only packs (the money and the invoices are never read)
const now = new Date(2026, 11, 15);
assert.equal(L.monthKey(now, 0), '2026-12'); assert.equal(L.monthKey(now, -11), '2026-01'); assert.equal(L.monthKey(new Date(2026, 0, 31), -11), '2025-02');
assert.equal(L.salesNet12({ '2025-12': [100, 0, 999, 9], '2026-01': [10, 2, 5, 3], '2026-12': [5, 0, 5, 1], '2027-03': [50, 0, 1, 1] }, now), 13, 'a month before the window or after the current one is out');
assert.equal(L.salesNet12({}, now), 0); assert.equal(L.salesNet12(null, now), null); assert.equal(L.salesNet12('x', now), null);
assert.equal(L.salesNet12({ '2026-05': [3, 8, 0, 1] }, now), -5, 'more returned than sold is a negative month');
// a group's number: the members with no stock only; none known = null; never below zero
const net = new Map([['1', 13], ['2', 900], ['10', 35], ['12', 8], ['14', 6]]);
const netOf = (k) => (net.has(k) ? net.get(k) : null);
const grp = (k) => groups.find((g) => g.gkey === k);
assert.equal(L.groupScore(grp('tab|alphadol 10mg'), inStock, netOf), 13, 'item 2 is in stock: its 900 does not count');
assert.equal(L.groupScore(grp('tab|zetapam 2mg'), inStock, netOf), 14, 'items 12 and 14 have no stock here: 8 + 6');
assert.equal(L.groupScore(grp('tab|gluco 5mg'), inStock, netOf), null, 'no numbers');
assert.equal(L.groupScore(grp('tab|alphadol 10mg'), inStock, () => -4), 0, 'never below zero');
// the order: the biggest sales first, the ones with none after them by name
const q = L.queueOf(rows, inStock);
assert.deepEqual(L.orderQueue(q, inStock, netOf).map((g) => g.gkey), ['syrup|epsilon 5mg/5ml', 'tab|zetapam 2mg', 'tab|alphadol 10mg', 'tab|gluco 5mg', 'tab|hemo 5mg']);
assert.deepEqual(L.orderQueue(q, inStock, () => null).map((g) => g.gkey), ['tab|alphadol 10mg', 'syrup|epsilon 5mg/5ml', 'tab|gluco 5mg', 'tab|hemo 5mg', 'tab|zetapam 2mg'], 'no numbers at all (unreadable): by name');
assert.deepEqual(L.orderQueue([], inStock, netOf), []);

// the members on the card: the suggested first, then no stock before in stock, then by name
const names = { 1: 'ب', 2: 'أ', 3: 'ج' };
assert.deepEqual(L.memberOrder(grp('tab|alphadol 10mg'), inStock, (k) => names[k]).map((m) => m.key), ['3', '1', '2']);
assert.deepEqual(L.memberOrder(grp('tab|zetapam 2mg'), inStock, (k) => k).map((m) => m.key), ['12', '14', '13']);

// his decisions on the lines held: a new list, the old one untouched
const before = JSON.stringify(rows);
const ok = L.applyDecision(rows, 'confirm', [3]);
assert.equal(ok.find((r) => r.item_id === 3).confident, true); assert.equal(ok.length, rows.length);
assert.equal(JSON.stringify(rows), before, 'the lines held are not changed in place');
assert.equal(L.queueOf(ok, inStock).some((g) => g.gkey === 'tab|alphadol 10mg'), false, 'nothing suggested left: the group leaves the queue');
const gone = L.applyDecision(rows, 'remove', ['3']);
assert.equal(gone.length, rows.length - 1); assert.equal(gone.some((r) => r.item_id === 3), false);
assert.equal(L.queueOf(gone, inStock).some((g) => g.gkey === 'tab|alphadol 10mg'), false);
const gone2 = L.applyDecision(rows, 'remove', [1]);   // the only member of A with no stock is not that ingredient: no zero-stock member is left
assert.equal(L.queueOf(gone2, inStock).some((g) => g.gkey === 'tab|alphadol 10mg'), false, 'a group that lost its zero-stock member leaves too');
assert.equal(L.applyDecision(rows, 'other', [1]), rows);
assert.equal(L.applyDecision(rows, 'confirm', []).length, rows.length);

// the form words: every code of the ingredient file; an unknown code shows as it is
const CODES = ['tab', 'tab_mr', 'cap', 'eff', 'sach', 'syrup', 'susp', 'oral_drops', 'eye', 'ear', 'nasal', 'cream', 'oint', 'gel', 'lotion', 'spray_skin', 'inhaler', 'inj', 'supp', 'vaginal', 'patch', 'mouth', 'other'];
assert.deepEqual(Object.keys(L.FORM_AR).sort(), CODES.slice().sort());
assert.equal(L.formLabel('tab'), 'قرص'); assert.equal(L.formLabel('cap'), 'كبسولة'); assert.equal(L.formLabel('syrup'), 'شراب'); assert.equal(L.formLabel('susp'), 'معلق');
assert.equal(L.formLabel('oral_drops'), 'نقط فم'); assert.equal(L.formLabel('eye'), 'نقط أو مرهم عين', 'the code covers drops and ointment: said so'); assert.equal(L.formLabel('oint'), 'مرهم');
assert.equal(L.formLabel('cream'), 'كريم'); assert.equal(L.formLabel('gel'), 'جل'); assert.equal(L.formLabel('supp'), 'لبوس'); assert.equal(L.formLabel('inj'), 'حقن');
assert.equal(L.formLabel('other'), ''); assert.equal(L.formLabel('zzz'), 'zzz'); assert.equal(L.formLabel(null), '');

// the English lines: every text the page draws (and every form word) has its English with the same {n}; nothing Arabic is left in it
const I = global.AskerI18n; I._use(global.AskerEN);
const ph = (s) => (String(s).match(/\{\d+\}/g) || []).sort().join(',');
for (const w of L.WORDS) {
  const en = global.AskerEN.exact[w];
  assert.ok(typeof en === 'string', 'no English line for: ' + w);
  assert.equal(ph(en), ph(w), 'placeholders of: ' + w);
  assert.doesNotMatch(en, /[؀-ۿ]/, 'Arabic left in: ' + en);
  assert.doesNotMatch(I.translate(L.tpl(w, 7, 12)), /[؀-ۿ]/, 'Arabic left after the translator: ' + w);
}
assert.equal(I.translate(L.tpl(L.T.pos, 3, 41)), 'Group 3 of 41');
assert.equal(I.translate(L.tpl(L.T.note, 5)), '🔁 Substitute groups to review: 5 · Review them');
assert.equal(I.translate('ملوش رصيد'), 'Out of stock');
// the source: no «بوت» in anything he reads, no money on the page (the sales are read as packs only)
const src = fs.readFileSync(path.join(__dirname, '..', 'ar', 'subs-review.js'), 'utf8');
assert.equal(src.includes('بوت'), false);
assert.equal(/\bvalue\b|\bprice\b|\bprofit\b/i.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')), false, 'no money field is read');

// the gkey builder = the table's own SQL expression (the same expression, run on an in-memory Postgres)
(async () => {
  delete global.window; // PGlite takes a global «window» for a browser; everything above is done with it
  const { PGlite } = require(process.env.PGLITE_MODULE || '@electric-sql/pglite'); // PGLITE_MODULE may point to an installed package
  const db = new PGlite();
  const samples = [['TAB', '  Pantoprazole   40MG '], ['syrup', 'a 5mg/5ml\t+  b 2mg/5ml'], ['inj', 'ceftriaxone 1g ; route iv ;\n per pack 1g'], ['cream', 'X 1%'], ['', 'abc'], ['Oint', ' ']];
  for (const [f, i] of samples) {
    const r = (await db.query(`select lower($1::text) || '|' || lower(btrim(regexp_replace($2::text, '\\s+', ' ', 'g'))) as k`, [f, i])).rows[0].k;
    assert.equal(L.gkeyOf(f, i), r, 'the same key as the SQL: ' + JSON.stringify([f, i]));
  }
  assert.equal(L.gkeyOf(null, 'x'), null); assert.equal(L.gkeyOf('tab', undefined), null, 'a missing part gives no key, as in SQL');
  console.log('subs-review ok');
})().catch((e) => { console.error(e); process.exit(1); });
