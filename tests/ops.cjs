// «العمليات» (ar/ops.js): one list from the two tables, newest first, the status in words, only a waiting one can be cancelled.
const assert = require('node:assert/strict');
global.window = global;
const { merge, statusText, money } = require('../ar/ops.js') && global.AskerOpsLib;
const ops = [
  { id: 3, kind: 'customer_payment', party_id: 7, party_name: 'عميل تجربة', amount: '500.00', status: 'pending', created_at: '2026-11-15T10:00:00Z' },
  { id: 4, kind: 'vendor_payment', party_id: 9, party_name: null, amount: 12000, status: 'done', created_at: '2026-11-15T12:00:00Z' },
];
const sales = [
  { no: 21, kind: 'sale', customer_name: null, items: [{}, {}, {}], total: '301.00', status: 'pending', created_at: '2026-11-15T11:00:00Z' },
  { no: 22, kind: 'return', customer_name: 'عميل تاني', items: [{}], total: 30.5, status: 'cancelled', created_at: '2026-11-15T09:00:00Z' },
];
const m = merge(ops, sales);
assert.deepEqual(m.map((x) => x.key), ['op4', 'sale21', 'op3', 'sale22'], 'newest first');
assert.equal(m[0].text, 'دفعة لمورد: #9 · 12,000 ج');
assert.equal(m[1].text, 'بيعة رقم 21: نقدي · 3 صنف · 301 ج');
assert.equal(m[2].text, 'دفعة من عميل: عميل تجربة · 500 ج');
assert.equal(m[3].text, 'مرتجع رقم 22: عميل تاني · 1 صنف · 30.50 ج');
assert.deepEqual(m.map((x) => x.table), ['ar_ops', 'ar_temp_sales', 'ar_ops', 'ar_temp_sales']);
assert.deepEqual(['pending', 'running', 'done', 'failed', 'cancelled', 'entered', 'x'].map(statusText), ['مستنية', 'بتتنفذ', 'اتنفذت', 'فشلت', 'اتلغت', 'اتنفذت', 'x']);
assert.equal(money(0.001), '0'); assert.equal(money(1234.5), '1,234.50');
assert.deepEqual(merge(null, undefined), []);
// a purchase order chosen item by item
const b = merge([{ id: 10, kind: 'purchase_order', party_id: 2540, party_name: 'مخزن الفتح للادوية', items: [{ i: 1, q: 3 }, { i: 2, q: 1 }], status: 'pending', created_at: '2026-11-15T14:00:00Z' }], []);
assert.equal(b[0].text, 'أمر شرا لـ مخزن الفتح للادوية: 2 صنف');
// an operation chosen on an item from the search card (owner 2026-11-20): a barcode print waits in the same list, and only a waiting one is cancelled (as the other kinds)
const io = merge([], [], [{ id: 1, kind: 'barcode', item_id: 101, item_name: 'بروفين ٤٠٠ مجم', qty: 25, status: 'pending', created_at: '2026-11-20T10:00:00Z' }, { id: 2, kind: 'barcode', item_id: 7, item_name: null, qty: 1, status: 'done', created_at: '2026-11-20T11:00:00Z' }]);
assert.deepEqual(io.map((r) => [r.key, r.table, r.status, r.text]), [['item2', 'ar_item_ops', 'done', 'طباعة 1 ملصق باركود: #7'], ['item1', 'ar_item_ops', 'pending', 'طباعة 25 ملصق باركود: بروفين ٤٠٠ مجم']]);
assert.equal(merge(ops, [], null).length, 2, 'no item operations: as before');
// ---------- a customer's limit: the card, what the robot typed and is not on the list yet, what changed by hand ----------
{
  const O = global.AskerOpsLib;
  const at = (h) => new Date(Date.UTC(2027, 0, 1, h)).toISOString(), D = (id, from, to, h, o) => ({ id, status: 'done', args: { from, to }, done_at: at(h), ...o }), L = (r, c, h) => { const x = O.limitState(r, c, h == null ? null : at(h)); return [x.now, !!x.done]; };
  assert.deepEqual(L([], 1000, 5), [1000, false]); assert.deepEqual(L([D(1, 1000, 2000, 10)], 1000, 9), [2000, true], 'no copy since');
  assert.deepEqual(L([D(1, 1000, 2000, 10)], 1000, 11), [1000, false], 'a sync an hour after it is believed'); assert.deepEqual(L([D(1, 1000, 2000, 10)], 1000, null), [2000, true]);
  assert.deepEqual(L([D(1, 1000, 2000, 10)], 3000, 10), [3000, false], 'changed by hand since'); assert.deepEqual(L([D(1, 1000, 2000, 10, { result: { by: 'hand' } })], 1500, 10), [1500, false]);
  assert.deepEqual(L([D(2, 2000, 0, 11), D(1, 1000, 2000, 10)], 1000, 9), [0, true], 'the last of two'); assert.equal(O.limitState([{ id: 3, status: 'failed', args: { to: 5 } }, D(1, 1, 2, 3)], 2, at(4)).open.id, 3);
}
console.log('PASS: ops list: both tables in one list, newest first, statuses in words');
