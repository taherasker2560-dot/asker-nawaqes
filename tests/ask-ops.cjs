// The confirmation card of «اسأل السيستم» (owner 2026-12-30: «انا عاوز كل العمليات»): the pure part of ar/ask-ops.js. What the brain proposes is never trusted:
// only known kinds, ids and numbers pass; where an operation got to; what the brain is told about the last cards; the English. Made-up data only.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
global.window = global;
const E = require('../ar/card-edit.js'), O = require('../ar/ask-ops.js');
require('../ar/i18n-en.js'); require('../ar/i18n.js'); const I = global.AskerI18n; I._use(global.AskerEN);
const P = O.parse;

// ---------- what does not become a card ----------
for (const junk of [null, undefined, '', 'payment', 5, [], [{ kind: 'payment', customers: [1] }], {}, { kind: 'delete' }, { kind: 'toString' }, { kind: 'payment' }, { kind: 'payment', customers: [], amount: 5 }, { kind: 'payment', customers: ['x', -1, 0, 1.5] },
  { kind: 'sale', customers: [1], lines: [] }, { kind: 'sale', lines: [{ q: 2 }] }, { kind: 'pay', to: 'someone', party: [1], amount: 5 }, { kind: 'pay', to: 'vendor', amount: 5 }, { kind: 'stock', lines: [] }, { kind: 'po' }, { kind: 'credit', customers: [1] }, { kind: 'credit', customers: [1], on: 'no' },
  { kind: 'note', text: '  ' }, { kind: 'whatsapp', text: 'x' }, { kind: 'bag', to: '3' }, { kind: 'waitlist', phone: '01000000000' }, { kind: 'cancel', what: 'temp', id: 5 }, { kind: 'cancel', what: 'shortage', id: 5 }, { kind: 'cancel', what: 'transfer', id: 'x' }]) {
  assert.equal(P(junk), null, JSON.stringify(junk));
}
// ---------- what does: normalised, and nothing else of what was sent ----------
assert.deepEqual(P({ kind: 'payment', customers: [7, 7, '8'], amount: '250.456', note: ' من  ابنه ', name: 'اسم', balance: 9 }), { kind: 'payment', customers: [7, 8], amount: 250.46, note: 'من ابنه' });
for (const bad of [0, -5, 'x', null, undefined, NaN, Infinity, true, 5000001]) assert.equal(P({ kind: 'payment', customers: [7], amount: bad }).amount, null, 'an odd amount is an empty box: ' + bad);
assert.deepEqual(P({ kind: 'payment', customers: 7, amount: 5 }).customers, [7], 'one id is a list of one');
assert.equal(P({ kind: 'payment', customers: [1, 2, 3, 4, 5, 6, 7, 8], amount: 5 }).customers.length, 6);
assert.deepEqual(P({ kind: 'sale', lines: [{ i: 5, q: 2, u: 'unit', x: '2027-03', p: 12, n: 'اسم' }, { i: 6, q: 0, x: '2027-13' }, { i: 'z' }], paid: 20 }),
  { kind: 'sale', customers: [], lines: [{ i: 5, q: 2, u: 'unit', p: 12, x: '2027-03' }, { i: 6, q: 1, u: 'pack', p: null, x: null }], paid: 20, note: '' });
assert.equal(P({ kind: 'return', customers: [1], lines: [{ i: 5 }], paid: 20 }).paid, null, 'a return has no «دفع كام»');
assert.deepEqual(P({ kind: 'transfer', from: 1, to: 4, amount: 100 }), { kind: 'transfer', from: 1, to: 4, amount: 100 });
assert.deepEqual(P({ kind: 'transfer' }), { kind: 'transfer', from: null, to: null, amount: null }, 'he fills it on the card');
assert.deepEqual(P({ kind: 'pay', to: 'owner', party: [3], box: 1, amount: 100 }), { kind: 'pay', to: 'owner', party: [], box: 1, amount: 100, note: '' });
assert.deepEqual(P({ kind: 'stock', lines: [{ i: 5, to: 0 }, { i: 6, d: -2, u: 'unit', x: '2028-01' }] }).lines, [{ i: 5, to: 0, d: null, u: 'pack', x: null }, { i: 6, to: null, d: -2, u: 'unit', x: '2028-01' }], 'zero is a stock');
assert.equal(P({ kind: 'stock', lines: Array.from({ length: 30 }, (_, i) => ({ i: i + 1, d: 1 })) }).lines.length, 10);
assert.deepEqual(P({ kind: 'po', lines: [{ i: 5 }, { i: 6, q: 3 }] }).lines, [{ i: 5, q: 1 }, { i: 6, q: 3 }]);
assert.equal(P({ kind: 'credit', customers: [1], on: false }).on, false);
assert.equal(P({ kind: 'limit', customers: [1], amount: 0 }).amount, 0, 'no limit');
assert.equal(P({ kind: 'limit', customers: [1] }).amount, null);
assert.equal(P({ kind: 'note', text: 'اتصل بالمحاسب', place: 'moon' }).place, 'any');
assert.deepEqual(P({ kind: 'whatsapp', customers: [4], vendors: [9], text: 'سطر\nسطر' }), { kind: 'whatsapp', customers: [4], vendors: [], text: 'سطر\nسطر' }, 'one side only');
assert.equal(P({ kind: 'bag', items: [5], to: 'x;y' }).to, '');
const U = '0f8fad5b-d9cb-469f-a165-70867728950e';
assert.deepEqual(P({ kind: 'cancel', what: 'temp', id: U.toUpperCase() }), { kind: 'cancel', what: 'temp', id: U });
assert.deepEqual(P({ kind: 'cancel', what: 'pay', id: '12' }), { kind: 'cancel', what: 'pay', id: 12 });
assert.equal(O.titleOf(P({ kind: 'credit', customers: [1], on: false })), O.T.creditOff);
// the card says who enters it in PharmaFly
assert.equal(O.wayOf({ kind: 'payment' }), O.T.byRobot);
assert.equal(O.wayOf({ kind: 'pay' }), O.T.byRobot); assert.equal(O.wayOf({ kind: 'limit' }), O.T.byRobot);
assert.equal(P({ kind: 'cancel', what: 'limit', id: '12' }), null, 'a limit is cancelled as the robot\'s other operations');
assert.equal(O.wayOf({ kind: 'po' }), O.T.inSystem);

// ---------- what he types ----------
assert.equal(O.amountOf('١٬٢٥٠٫٥'), 1250.5);
assert.equal(O.amountOf('1,250.50'), 1250.5);
assert.equal(O.amountOf('0'), 0);
assert.equal(O.amountOf('1 250'), 1250); assert.equal(O.amountOf('١،٢٥٠'), 1250); assert.equal(O.amountOf('1,250,000'), 1250000);
// a comma that is not between thousands is not dropped: «12,50» is not 1250
for (const bad of ['', ' ', '12x', '1.234', '-5', '12,50', '12،5', '1,25', '1,2500', '12 5', ',250', null, undefined]) assert.equal(O.amountOf(bad), null, String(bad));
assert.equal(O.countOf('٣'), 3); assert.equal(O.countOf(' 12 '), 12); assert.equal(O.countOf(''), 0);
for (const bad of ['1.5', '-3', '1,5', 'x', '1/2']) assert.ok(Number.isNaN(O.countOf(bad)), 'never another number: ' + bad);
assert.equal(O.balanceText(1250), 'عليه 1,250 ج');
assert.equal(O.balanceText(-30.5), 'ليه 30.50 ج');
assert.equal(O.balanceText(0.3), 'خالص');
assert.equal(O.vendorText(900), 'ليه عندنا 900 ج');

// ---------- where it got to ----------
const now = Date.UTC(2026, 11, 30, 10), at = (min) => new Date(now - min * 60000).toISOString();
assert.equal(O.tempState(null, true, now).text, O.T.qPhone);
// the box of a payment (owner 2026-12-30): only the two that are known pass, anything else opens on cash; then where its transfer got to
assert.equal(P({ kind: 'payment', customers: [1], amount: 5, box: 'insta' }).box, 'insta');
assert.equal(P({ kind: 'payment', customers: [1], amount: 5, box: 'vodafone' }).box, 'vodafone');
for (const b of ['cash', 'x', 11, null, { a: 1 }, 'toString']) assert.equal(P({ kind: 'payment', customers: [1], amount: 5, box: b }).box, undefined);
const INSTA = require('../ar/paybox.js').boxOf('insta'), bs = (x) => O.boxState(x, INSTA);
assert.ok(bs(null).final, 'no transfer = the payment was the end');
assert.deepEqual([bs({ status: 'done' }).final, bs({ status: 'done' }).text], [true, 'دخلت فارمافلاي، واتحوّلت لانستا ✓']);
assert.ok(!bs({ status: 'running' }).final);assert.deepEqual([bs({ status: 'requested' }).acts, bs({ status: 'running' }).acts, bs({ status: 'running', typed: true }).acts], [['stay'], ['stay'], []], 'it can be left in the drawer until it is typed');
assert.deepEqual(bs({ status: 'stopped', why: 'سبب' }).acts, ['resume', 'stay']);assert.match(bs({ status: 'stopped', why: 'سبب' }).text, /سبب/);
assert.deepEqual(bs({ status: 'waiting' }).acts, ['resume', 'stay']);assert.ok(bs({ status: 'cancelled' }).final);
assert.deepEqual(O.tempState({ status: 'pending' }, false, now).acts, ['robot', 'undo']);
assert.equal(O.tempState({ status: 'pending', robot_ask_at: at(1) }, false, now).text, O.T.asked);
assert.deepEqual(O.tempState({ status: 'pending', robot_state: 'typing', robot_state_at: at(1) }, false, now), { text: O.T.typing, acts: [] }, 'nothing to press while it is typed');
assert.equal(O.tempState({ status: 'pending', robot_state: 'typing', robot_state_at: at(30) }, false, now).text, O.T.sent, 'a typing that went quiet is waiting again');
assert.equal(O.tempState({ status: 'pending', robot_state: 'stopped' }, false, now).cls, 'bad');
assert.equal(O.tempState({ status: 'entered' }, false, now).final, true);
assert.equal(O.tempState({ status: 'cancelled' }, false, now).text, O.T.undone);
assert.equal(O.tempState(null, false, now).text, O.T.wiped);
assert.deepEqual(O.lapState([{ status: 'requested' }]).acts, ['undo']);
assert.equal(O.lapState([{ status: 'done' }, { status: 'running' }]).text, O.T.lapRun);
assert.equal(O.lapState([{ status: 'done' }, { status: 'stopped', why: 'الشاشة مقفولة' }]).text, 'الروبوت وقف: الشاشة مقفولة');
assert.equal(O.lapState([{ status: 'done' }, { status: 'done' }]).final, true);
assert.equal(O.lapState([{ status: 'cancelled' }]).text, O.T.undone);
assert.equal(O.lapState([{ status: 'cancelled', steps: {}, typed: false }]).text, O.T.undone);
assert.equal(O.lapState([{ status: 'cancelled', typed: true }]).note, O.T.typedStays, 'what is already in PharmaFly stays, and it is said');
assert.equal(O.lapState([{ status: 'cancelled', steps: { a: { state: 'done' } } }]).note, O.T.typedStays);
assert.equal(O.lapState([{ status: 'cancelled', steps: {} }]).note, undefined);
assert.equal(O.lapState([]).final, false);

// ---------- the five of 2026-12-31 ----------
for (const junk of [{ kind: 'short' }, { kind: 'short', items: ['x'], to: 'pv' }, { kind: 'unshort' }, { kind: 'unshort', items: ['x'] }, { kind: 'barcode' }, { kind: 'barcode', lines: [{ q: 2 }] }, { kind: 'fixinv', move: 5, item: 6 }, { kind: 'fixinv', do: 'delete', move: 5, item: 6 }, { kind: 'fixinv', do: 'qty', item: 6 }, { kind: 'fixinv', do: 'qty', move: 5 }, { kind: 'message', text: 'x' }])
  assert.equal(P(junk), null, JSON.stringify(junk));
assert.deepEqual(P({ kind: 'invoice' }), { kind: 'invoice', ids: [] }, 'none said = all that wait');
assert.deepEqual(P({ kind: 'invoice', ids: [3, 'x', 3] }), { kind: 'invoice', ids: [3] });
assert.deepEqual([P({ kind: 'short', items: [7, '7'], to: 'gs' }), P({ kind: 'short', items: [7] }).to, P({ kind: 'short', items: [7], to: 'x1' }).to, P({ kind: 'short', items: [7], to: 12 }).to], [{ kind: 'short', items: [7], to: 'gs' }, '', '', '12'], 'a list it does not know is his to choose');
assert.equal(O.wayOf({ kind: 'short' }), O.T.byRobot);
assert.deepEqual(P({ kind: 'unshort', items: [7, '8', 7], reason: 'x' }), { kind: 'unshort', items: [7, 8] });
assert.deepEqual(P({ kind: 'barcode', lines: [{ i: 5, q: 12, x: '2028-05' }, { i: 6, q: 501 }, { i: 7, q: 1.5, x: '05/2028' }] }).lines.map((l) => [l.i, l.q || 0, l.x || '']), [[5, 12, '2028-05'], [6, 0, ''], [7, 0, '']], 'an odd count is an empty box');
assert.deepEqual([P({ kind: 'fixinv', do: 'qty', move: 5, item: 6, q: 10 }).q, P({ kind: 'fixinv', do: 'qty', move: 5, item: 6, q: -1 }).q || 0, P({ kind: 'fixinv', do: 'return', move: 5, item: 6 }).q || 0], [10, 0, 0]);
// the discount and the expiry of a line (2027-01-01)
assert.deepEqual([21.3457, 0, 100, '25%', '٢٥', '26,5', 101, -1, '', null, true, 1.23456].map((q) => P({ kind: 'fixinv', do: 'disc', move: 5, item: 6, q }).q), [21.3457, 0, 100, 25, 25, 26.5, null, null, null, null, null, null], 'a discount is 0 to 100, else an empty box');
assert.deepEqual(P({ kind: 'fixinv', do: 'exp', move: 5, item: 6, x: '2028-05', to: '2029-05', q: 3 }).to, '2029-05');
assert.equal(P({ kind: 'fixinv', do: 'exp', move: 5, item: 6, to: '05/2029' }).to, null);
assert.ok(!('to' in P({ kind: 'fixinv', do: 'qty', move: 5, item: 6, q: 3, to: '2029-05' })));
assert.equal(P({ kind: 'message', customers: [1], text: ' أهلا ' }).text, 'أهلا');
assert.equal(P({ kind: 'cancel', what: 'op', id: 5 }).what, 'op');
assert.deepEqual([O.opState([{ status: 'pending' }]).acts, O.opState([{ status: 'running' }]).acts, O.opState([{ status: 'done' }]).final, O.opState([{ status: 'cancelled' }]).text], [['undo'], [], true, O.T.undone]);
assert.deepEqual([O.opState([{ status: 'done' }, { status: 'failed', why: 'سبب' }]).acts, O.opState([{ status: 'failed', why: 'سبب' }]).text], [['again', 'undo'], 'الروبوت وقف: سبب']);
assert.deepEqual([O.revState([{ status: 'approved' }]).text, O.revState([{ status: 'entering' }]).text, O.revState([{ status: 'entered' }]).final, O.revState([{ status: 'ready' }]).text, O.revState([{ status: 'failed' }]).acts], [O.T.invWait, O.T.lapRun, true, O.T.invBack, ['screen']]);
assert.deepEqual([O.markState({ status: 'marked' }).acts, O.markState({ status: 'marked', robot_state: 'typing' }).acts, O.markState({ status: 'returned', robot_state: 'saved' }).final, O.markState({ status: 'cancelled' }).text, O.markState(null).final], [['undo'], [], true, O.T.undone, true]);
assert.match(O.markState({ status: 'marked', robot_state: 'stopped', robot_note: 'سبب' }).text, /سبب/);

// ---------- a photo's paper, and a paper bought for a customer (2027-01-01) ----------
const PIC = 'docs/2031-01-05/0123456789abcdef.jpg';
assert.deepEqual(P({ kind: 'paper', photos: [PIC, PIC, 'docs/../x.jpg', 'https://x/y.jpg', 5], supplier: ' مورد  تجربة ', no: '777001', total: '1000.5' }), { kind: 'paper', doc: 'purchase', supplier: 'مورد تجربة', no: '777001', total: 1000.5, photos: [PIC] });
assert.equal(P({ kind: 'paper', doc: 'credit', photos: [PIC] }).doc, 'credit');
assert.equal(P({ kind: 'paper', photos: ['docs/x.jpg'] }), null, 'no photo we know = no card');
assert.deepEqual(P({ kind: 'buyfor', review: 900, customers: [101], paid: 950, box: 'insta', photos: [PIC] }), { kind: 'buyfor', review: 900, customers: [101], paid: 950, photos: [PIC], box: 'insta' });
assert.ok(!('box' in P({ kind: 'buyfor', review: 900, customers: [101], box: 'x' })));
assert.equal(P({ kind: 'buyfor', customers: [101] }), null); assert.equal(P({ kind: 'buyfor', review: 900 }), null);
// where the round got to: each step after the one before it, and the last word only when all of it is in
{
  const now = Date.now(), at = new Date(now).toISOString(), box = { id: 11, name: 'انستا' }, w = { status: 'pending' }, e = { status: 'entered' }, t = { status: 'pending', robot_state: 'typing', robot_state_at: at };
  const R = (x) => O.roundState({ box, ...x }, now), st = (x) => R(x).steps.map((y) => y.s).join(' ');
  assert.equal(st({ rev: 'approved', sale: w, pay: w }), 'wait wait wait wait'); assert.deepEqual(R({ rev: 'approved', sale: w, pay: w }).acts, ['undo']);
  assert.equal(st({ rev: 'entering', sale: w, pay: w }), 'now wait wait wait'); assert.deepEqual(R({ rev: 'entering', sale: w, pay: w }).acts, [], 'being typed: no way back from here');
  assert.equal(st({ rev: 'entering', sale: t, pay: w }), 'ok now wait wait', 'the sale is typed only once the purchase is saved');
  assert.equal(st({ rev: 'entered', sale: e, pay: t }), 'ok ok now wait');
  assert.equal(st({ rev: 'entered', sale: e, pay: e }), 'ok ok ok wait'); assert.ok(!R({ rev: 'entered', sale: e, pay: e }).final, 'the money is still in the drawer');
  assert.equal(st({ rev: 'entered', sale: e, pay: e, xfer: { status: 'running' } }), 'ok ok ok now');
  assert.deepEqual([R({ rev: 'entered', sale: e, pay: e, xfer: { status: 'done' } }).text, R({ rev: 'entered', sale: e, pay: e, xfer: { status: 'done' } }).final], [O.T.roundDone, true]);
  assert.deepEqual(R({ rev: 'entered', sale: e, pay: e, xfer: { status: 'stopped' } }).acts, ['openCash']);
  assert.deepEqual(R({ rev: 'entered', sale: { status: 'pending', robot_state: 'stopped' }, pay: w }).acts, ['openTemp']);
  assert.deepEqual([R({ rev: 'failed', sale: w, pay: w }).text, R({ rev: 'failed', sale: w, pay: w }).acts], [O.T.roundFail, ['screen', 'undo']], 'the purchase did not go in: the two bills can be taken back');
  const off = { status: 'cancelled' };
  assert.deepEqual([R({ rev: 'failed', sale: off, pay: off }).text, R({ rev: 'failed', sale: off, pay: off }).final], [O.T.undone, true]);
  // one of them cancelled elsewhere: never «done», never «working» for ever, never a transfer of a payment that is off
  assert.deepEqual([R({ rev: 'entered', sale: e, pay: off }).text, st({ rev: 'entered', sale: e, pay: off }), R({ rev: 'entered', sale: e, pay: off }).final], [O.T.roundPart, 'ok ok off', true]);
  assert.deepEqual([R({ rev: 'entered', sale: off, pay: off }).text, R({ rev: 'entered', sale: off, pay: off }).final], [O.T.roundPart, true]);
  assert.deepEqual([R({ rev: 'entered', sale: off, pay: w }).text, R({ rev: 'entered', sale: off, pay: w }).acts], [O.T.roundSaleOff, ['openTemp']]);
  assert.deepEqual([R({ rev: 'entered', sale: e, pay: e, xfer: { status: 'waiting' } }).text, R({ rev: 'entered', sale: e, pay: e, xfer: { status: 'waiting' } }).acts], [O.T.boxWait, ['openCash']]);
  assert.equal(R({ rev: 'entered', sale: e, pay: e, xfer: { status: 'cancelled' } }).text, O.T.roundPart);
  assert.equal(R({ rev: 'ready', sale: w, pay: w }).text, O.T.roundBack, 'the approval was taken back elsewhere: said');
  assert.deepEqual([R({ rev: 'ready', sale: { status: 'cancelled' }, pay: { status: 'cancelled' } }).text, R({ rev: 'ready', sale: { status: 'cancelled' }, pay: { status: 'cancelled' } }).final], [O.T.undone, true]);
  const only = O.roundState({ rev: 'entered', sale: e, pay: undefined, box: null }, now); assert.deepEqual([only.steps.length, only.final], [2, true], 'nothing paid: two steps');
  const cash = O.roundState({ rev: 'entered', sale: e, pay: e, box: { id: null, name: 'نقدي' } }, now); assert.deepEqual([cash.steps.length, cash.final], [3, true], 'cash stays in the drawer: no transfer');
}

// a card of PharmaFly's: known fields only, each as one line of text; a list as its lines
assert.deepEqual(P({ kind: 'card', who: 'cust', ids: [7], set: { name: ' اسم   جديد ', disc: 5, sub: true, varp: false, nothing: 1, toString: 'x' } }), { kind: 'card', who: 'cust', ids: [7], set: { name: 'اسم جديد', disc: '5', sub: '1', varp: '' }, add: {}, del: {}, way: '' });
assert.deepEqual(P({ kind: 'card', who: 'item', id: 9, set: { price: 60 }, add: { gen: ['4 500'], name: 'x' }, del: { refs: '622000\n622001' }, way: 'copy' }), { kind: 'card', who: 'item', ids: [9], set: { price: '60' }, add: { gen: '4 500' }, del: { refs: '622000\n622001' }, way: 'copy' });
for (const junk of [{ who: 'staff', ids: [1], set: { name: 'x' } }, { who: 'cust', ids: [1] }, { who: 'cust', ids: [1], set: { nothing: 1 } }, { who: 'item', set: { name: 'x' } }, { who: 'toString', ids: [1], set: { name: 'x' } }]) assert.equal(P({ kind: 'card', ...junk }), null, JSON.stringify(junk));
assert.equal(O.titleOf({ kind: 'card', who: 'vendor' }), E.TITLE.vendor); assert.equal(O.wayOf({ kind: 'card', who: 'cust' }), O.T.byRobot);

// ---------- what the brain is told of the cards: no name, no amount ----------
const c = (kind, x) => ({ spec: { kind, amount: 999, customers: [77] }, st: 'ready', ...x });
assert.equal(O.cardsNote([]), '');
assert.equal(O.cardsNote([c('po', { st: 'off' }), c('payment', { res: {}, ref: U }), c('transfer', { res: {}, ref: '12' }), c('sale', {})]), `sale=waiting; transfer=done 12; payment=done ${U}`, 'the newest first');
assert.equal(O.cardsNote([c('po', { st: 'off' })]), 'po=left');
assert.equal(O.cardsNote([c('pay', { st: 'lost' })]), 'pay=unknown');
// a stock card of many items does not push the newest one out, and an id is never cut in half
const many = Array.from({ length: 10 }, () => U).join(',');
assert.equal(O.cardsNote([c('stock', { res: {}, ref: many }), c('payment', { res: {}, ref: U })]), `payment=done ${U}`);
assert.equal(O.cardsNote([c('stock', { res: {}, ref: many })]), 'stock=done ' + many);
assert.deepEqual(P({ kind: 'cancel', what: 'stock', ids: [U, 'x', U.replace('0f', '1f')] }), { kind: 'cancel', what: 'stock', id: U, ids: [U, U.replace('0f', '1f')] });
assert.equal(P({ kind: 'cancel', what: 'stock', ids: ['x'] }), null);

// ---------- the English, and no text left unused; the function knows the same kinds; the phone keeps «السيستم», never «بوت» ----------
const src = fs.readFileSync(path.join(__dirname, '..', 'ar', 'ask-ops.js'), 'utf8'), code = src.slice(src.indexOf('const ERR'));
for (const [k, s] of [...Object.entries(O.T), ...Object.entries(O.ERR)]) {
  assert.doesNotMatch(I.translate(s), /[؀-ۿ]/, 'Arabic left in English: ' + s + ' → ' + I.translate(s));
  assert.doesNotMatch(s, /(^|[^\u0600-\u06ff])(ال)?بوت(?![\u0600-\u06ff])/, k);
}
for (const k of Object.keys(O.T)) assert.ok(O.KINDS.includes(k) || new RegExp('T\\.' + k + '\\b').test(code), 'an unused text: ' + k);
const fn = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'asker-adam', 'index.ts'), 'utf8');
assert.deepEqual(JSON.parse(/OP_KINDS = (\[[^\]]+\])/.exec(fn)[1].replace(/'/g, '"')), O.KINDS, 'the function passes the same kinds');
console.log('PASS: the cards of «اسأل السيستم»: what passes, where it got to, the English');
