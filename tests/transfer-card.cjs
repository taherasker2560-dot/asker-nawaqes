// «🔁 تحويل بين الخزن» (owner 2026-12-13, ar/transfer.js) in a real page document: the card is for the owner only; nothing is sent before «أيوه، نفّذ»;
// one press sends one request; two different boxes, an amount in whole pounds, and the box it leaves must hold that much; a transfer on the cashier
// drawer is asked about twice; the same one within the hour is asked again; an open request shows its state, a stopped one only goes on by «كمّل»;
// every text on it has its English. Made-up boxes only.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { JSDOM } = require('jsdom');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'ar', 'transfer.js'), 'utf8');
const L = require('../ar/transfer.js');
for (const [t, n] of [['1000', 1000], ['١٠٠٠', 1000], ['۵۰۰', 500], ['1,000', 1000], [' 25 ', 25]]) assert.equal(L.readAmount(t), n, t);
for (const bad of ['', '0', '-5', '10.5', '١٠٫٥', 'abc', '500001', '12345678', null, undefined]) assert.equal(L.readAmount(bad), null, 'not an amount: ' + bad);
assert.equal(L.canCancel({ status: 'requested' }), true);
assert.equal(L.canCancel({ status: 'running', typed: false }), true);
assert.equal(L.canCancel({ status: 'running', typed: true }), false, 'not while the robot types it');
assert.equal(L.canCancel({ status: 'stopped', typed: true }), true);
assert.equal(L.canCancel({ status: 'done' }), false);
assert.equal(L.whenText('2026-12-13T10:25:00Z'), '13/12 12:25 م');
// a customer's payment to a box has its own transfer (owner 2026-12-30): followed in his account, it never holds this card, and shows among the last when it is over
assert.deepEqual([L.isOpen({ status: 'stopped' }), L.isOpen({ status: 'stopped', sale_id: 's' }), L.isOpen({ status: 'waiting', sale_id: 's' })], [true, false, false]);
assert.deepEqual([L.isPast({ status: 'done', sale_id: 's' }), L.isPast({ status: 'running', sale_id: 's' }), L.isPast(null)], [true, false, false]);

const tick = () => new Promise((r) => setTimeout(r, 15));
(async () => {
  const dom = new JSDOM('<!doctype html><section id="cashPanel"><div id="csXfer" class="dd-card hidden"></div></section>', { url: 'https://example.test/', runScripts: 'outside-only' });
  const w = dom.window, doc = w.document;
  const calls = [];
  const sent = () => JSON.parse(JSON.stringify(calls));   // (the page's own objects: compared as plain data)
  let rows = [], next = null, missing = false, staff = false, loads = 0;
  const boxes = [{ id: 1, name: 'درج تجربة', balance: 900 }, { id: 4, name: 'احتياطى تجربة', balance: 50000 }, { id: 7, name: 'خزنة تجربة', balance: 0 }, { id: 11, name: 'محفظة تجربة', balance: 300 }];
  const query = (data) => { const q = { select: () => q, order: () => q, neq: () => q, limit: () => Promise.resolve(data()), then: (a, b) => Promise.resolve(data()).then(a, b) }; return q; };
  w.AskerStaff = { isStaff: () => staff };
  w.AskerApp = { client: {
    from: (t) => query(() => { if (t === 'ar_transfers') loads++; return t === 'ar_cash_accounts' ? { data: boxes } : missing ? { error: { message: 'Could not find the table in the schema cache' } } : { data: rows.slice() }; }),
    rpc: async (name, args) => { calls.push([name, args]); return { data: next ? next(name, args) : { ok: true, id: 1 } }; }
  } };
  w.eval(src);
  const el = doc.getElementById('csXfer');
  const click = (sel) => { const b = el.querySelector(sel); assert.ok(b, 'button ' + sel); b.click(); };
  const type = (v) => { const i = el.querySelector('#txAmount'); i.value = v; i.dispatchEvent(new w.Event('input', { bubbles: true })); };
  const on = (g) => [...el.querySelectorAll(`[data-tx-${g}].on`)].map((b) => b.textContent.replace(/\s+/g, ' ').trim());

  // a staff member: no card; the server part not switched on: no card
  staff = true; w.AskerTransfer.show(); await tick(); assert.equal(el.innerHTML, ''); assert.ok(el.classList.contains('hidden')); staff = false;
  missing = true; w.AskerTransfer.show(); await tick(); assert.equal(el.innerHTML, ''); assert.ok(el.classList.contains('hidden')); missing = false;

  w.AskerTransfer.show(); await tick();
  assert.ok(!el.classList.contains('hidden'));
  assert.match(el.querySelector('h3').textContent, /تحويل بين الخزن/);
  assert.equal(el.querySelectorAll('[data-tx-from]').length, 4, 'every box can be the one it leaves');
  assert.match(el.querySelector('[data-tx-from="4"]').textContent, /احتياطى تجربة\s*50,000/, 'the balance is beside the box it leaves');
  type('1000'); w.AskerTransfer.show(); await tick();
  assert.equal(el.querySelector('#txAmount').value, '1000', 'show again while it is on changes nothing');
  assert.equal(loads, 2, 'and does not read again (one for the missing table, one for this)');
  // nothing is chosen yet
  click('[data-tx-start]'); assert.match(el.textContent, /اختار الخزنة اللي بتحوّل منها/); assert.equal(calls.length, 0);
  click('[data-tx-from="4"]'); click('[data-tx-to="4"]');
  assert.ok(el.querySelector('[data-tx-to="4"]').disabled, 'never to the same box');
  click('[data-tx-to="7"]');
  assert.deepEqual(on('from'), ['احتياطى تجربة 50,000']); assert.deepEqual(on('to'), ['خزنة تجربة']);
  assert.equal(el.querySelector('#txAmount').value, '1000', 'choosing a box keeps the amount');
  // choosing the box it leaves like the one it goes to clears the other side
  click('[data-tx-from="7"]'); assert.deepEqual(on('to'), []); click('[data-tx-from="4"]'); click('[data-tx-to="7"]');
  // an amount the box does not hold: no
  type('60000'); click('[data-tx-start]'); assert.match(el.textContent, /أقل من المبلغ/); assert.equal(el.querySelector('.dd-confirm'), null);
  type('abc'); click('[data-tx-start]'); assert.match(el.textContent, /اكتب المبلغ/);
  type('1000'); click('[data-tx-start]');
  assert.equal(calls.length, 0, 'nothing is sent before «أيوه»');
  assert.match(el.querySelector('.dd-confirm').textContent, /1,000.*احتياطى تجربة.*خزنة تجربة/);
  click('[data-tx-no]'); assert.equal(el.querySelector('.dd-confirm'), null); assert.equal(calls.length, 0);
  click('[data-tx-start]');
  next = () => { rows = [{ id: 5, amount: 1000, from_id: 4, from_name: 'احتياطى تجربة', to_id: 7, to_name: 'خزنة تجربة', status: 'requested', typed: false, why: null, created_at: '2026-12-13T10:25:00Z' }]; return { ok: true, id: 5 }; };
  click('[data-tx-yes]'); el.querySelector('[data-tx-yes]')?.click();   // a second finger on the same button
  await tick();
  assert.deepEqual(sent(), [['ar_transfer_request', { p_amount: 1000, p_from: 4, p_to: 7, p_again: false }]], 'one press, one request');
  assert.match(el.textContent, /مستني اللاب/); assert.equal(el.querySelector('[data-tx-start]'), null, 'one open request at a time');
  assert.ok(el.querySelector('[data-tx-cancel]'));

  // the robot is typing it: no cancel; stopped: the reason and «كمّل»
  rows = [{ id: 5, amount: 1000, from_id: 4, from_name: 'احتياطى تجربة', to_id: 7, to_name: 'خزنة تجربة', status: 'running', typed: true, why: null, created_at: '2026-12-13T10:25:00Z' }];
  w.AskerTransfer.hide(); w.AskerTransfer.show(); await tick();
  assert.match(el.textContent, /الروبوت شغال عليه/); assert.equal(el.querySelector('[data-tx-cancel]'), null);
  rows = [{ id: 5, amount: 1000, from_id: 4, from_name: 'احتياطى تجربة', to_id: 7, to_name: 'خزنة تجربة', status: 'stopped', typed: true, why: 'فيه شباك فوق فارمافلاي', created_at: '2026-12-13T10:25:00Z' }];
  w.AskerTransfer.hide(); w.AskerTransfer.show(); await tick();
  assert.match(el.textContent, /فيه شباك فوق فارمافلاي/);
  calls.length = 0; next = null;
  click('[data-tx-resume="5"]'); await tick();
  assert.deepEqual(sent(), [['ar_transfer_act', { p_id: 5, p_action: 'resume' }]]);
  calls.length = 0;
  click('[data-tx-cancel="5"]'); assert.equal(calls.length, 0, 'cancel is asked once more'); assert.match(el.textContent, /بيفضل زي ما هو/);
  click('[data-tx-cancel="5"]'); await tick();
  assert.deepEqual(sent(), [['ar_transfer_act', { p_id: 5, p_action: 'cancel' }]]);

  // the same one again within the hour: asked, then sent with «again»; the drawer: asked twice
  rows = [{ id: 5, amount: 1000, from_id: 4, from_name: 'احتياطى تجربة', to_id: 7, to_name: 'خزنة تجربة', status: 'done', typed: true, why: null, created_at: '2026-12-13T10:25:00Z' }];
  w.AskerTransfer.hide(); w.AskerTransfer.show(); await tick();
  assert.match(el.querySelector('.dd-past').textContent, /خلص/);
  calls.length = 0; next = (n, a) => (a.p_again ? { ok: true, id: 6 } : { ok: false, error: 'same_recent' });
  click('[data-tx-from="4"]'); click('[data-tx-to="7"]'); type('1000'); click('[data-tx-start]'); click('[data-tx-yes]'); await tick();
  assert.match(el.textContent, /تعمل واحد تاني/);
  click('[data-tx-yes]'); await tick();
  assert.deepEqual(sent().map((c) => c[1].p_again), [false, true]);
  next = null; calls.length = 0;
  click('[data-tx-from="1"]'); click('[data-tx-to="11"]'); type('500'); click('[data-tx-start]');
  assert.match(el.textContent, /درج الكاشير/); assert.equal(el.querySelector('[data-tx-yes]'), null, 'the drawer wants one more «فاهم»');
  assert.equal(calls.length, 0);
  click('[data-tx-drawer]'); assert.ok(el.querySelector('[data-tx-yes]')); assert.equal(calls.length, 0);
  w.AskerTransfer.hide(); assert.equal(el.innerHTML, '');

  // every Arabic text of the card has its English
  const en = new Function('window', fs.readFileSync(path.join(root, 'ar', 'i18n-en.js'), 'utf8') + ';return window.AskerEN')({});
  const texts = [...src.replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '$1').matchAll(/'([^'\n<>]*[؀-ۿ][^'\n<>]*)'|>([^<>`$\n]*[؀-ۿ][^<>`$\n]*)</g)]
    .map((m) => (m[1] || m[2]).trim()).filter((t) => t && !/^[٠-٩۰-۹]+$/.test(t) && !['ص', 'م'].includes(t));
  assert.ok(texts.length > 25, 'the texts were found: ' + texts.length);
  const without = [...new Set(texts)].filter((t) => !en.exact[t]);
  assert.deepEqual(without, [], 'texts with no English line');
  console.log('PASS: transfer card: the owner only, two different boxes, the balance holds it, asked before it goes, one press one request, the drawer twice, same one asked, «كمّل», English');
})().catch((e) => { console.error(e); process.exit(1); });
