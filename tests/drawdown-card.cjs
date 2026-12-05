// «⬇ تنزيل من الحساب» (owner 2026-12-05, ar/drawdown.js) in a real page document: the card is on the Pharma Mall statement only and for the owner only;
// nothing is sent before «أيوه، نفّذ»; one press sends one request; the same amount twice a day is asked again; an open request shows its three steps and
// a stopped one only goes on by «كمّل»; every text on it has its English.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { JSDOM } = require('jsdom');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'ar', 'drawdown.js'), 'utf8');
const L = require('../ar/drawdown.js');
assert.equal(L.VENDOR, 2274);
for (const [t, n] of [['1000', 1000], ['١٠٠٠', 1000], ['۵۰۰', 500], ['1,000', 1000], [' 25 ', 25]]) assert.equal(L.readAmount(t), n, t);
for (const bad of ['', '0', '-5', '10.5', '١٠٫٥', 'abc', '500001', '12345678', null, undefined]) assert.equal(L.readAmount(bad), null, 'not an amount: ' + bad);
assert.equal(L.canCancel({ status: 'requested' }), true);
assert.equal(L.canCancel({ status: 'running', steps: {} }), true);
assert.equal(L.canCancel({ status: 'running', steps: { purchase: { state: 'typing' } } }), false);
assert.equal(L.canCancel({ status: 'stopped', steps: { purchase: { state: 'done' } } }), true);
assert.equal(L.canCancel({ status: 'done' }), false);
assert.equal(L.whenText('2026-12-05T10:25:00Z'), '5/12 12:25 م');

const tick = () => new Promise((r) => setTimeout(r, 15));
(async () => {
  const dom = new JSDOM('<!doctype html><div id="vendorsPanel"><div id="veDraw" class="dd-card hidden"></div></div>', { url: 'https://example.test/', runScripts: 'outside-only' });
  const w = dom.window, doc = w.document;
  const calls = [];
  const sent = () => JSON.parse(JSON.stringify(calls));   // (the page's own objects: compared as plain data)
  let rows = [], next = null, missing = false, staff = false;
  const boxes = [{ id: 4, name: 'احتياطى' }, { id: 7, name: 'احمد ربيع' }];
  const query = (data) => { const q = { select: () => q, order: () => q, neq: () => q, limit: () => Promise.resolve(data()), then: (a, b) => Promise.resolve(data()).then(a, b) }; return q; };
  w.AskerStaff = { isStaff: () => staff };
  w.AskerApp = { client: {
    from: (t) => query(() => (t === 'ar_cash_accounts' ? { data: boxes } : missing ? { error: { message: 'Could not find the table in the schema cache' } } : { data: rows.slice() })),
    rpc: async (name, args) => { calls.push([name, args]); return { data: next ? next(name, args) : { ok: true, id: 1 } }; }
  } };
  w.eval(src);
  const el = doc.getElementById('veDraw');
  const click = (sel) => { const b = el.querySelector(sel); assert.ok(b, 'button ' + sel); b.click(); };
  const type = (v) => { const i = el.querySelector('#ddAmount'); i.value = v; i.dispatchEvent(new w.Event('input', { bubbles: true })); };

  // another supplier, or a staff member: no card
  w.AskerDrawdown.show({ id: 2495 }); await tick(); assert.equal(el.innerHTML, ''); assert.ok(el.classList.contains('hidden'));
  staff = true; w.AskerDrawdown.show({ id: 2274 }); await tick(); assert.equal(el.innerHTML, ''); staff = false;
  // the server part not switched on: no card
  missing = true; w.AskerDrawdown.show({ id: 2274 }); await tick(); assert.equal(el.innerHTML, ''); assert.ok(el.classList.contains('hidden')); missing = false;

  w.AskerDrawdown.show({ id: 2274 }); await tick();
  assert.ok(!el.classList.contains('hidden'));
  assert.equal(el.querySelector('[data-dd-box].on').textContent, 'احتياطى', 'the reserve box by default');
  click('[data-dd-start]'); assert.match(el.textContent, /اكتب المبلغ/); assert.equal(calls.length, 0);
  type('1000'); click('[data-dd-box="7"]');
  assert.equal(el.querySelector('#ddAmount').value, '1000', 'choosing a box keeps the amount');
  click('[data-dd-start]');
  assert.equal(calls.length, 0, 'nothing is sent before «أيوه»');
  assert.match(el.querySelector('.dd-confirm').textContent, /1,000.*احمد ربيع/);
  click('[data-dd-no]'); assert.equal(el.querySelector('.dd-confirm'), null); assert.equal(calls.length, 0);
  click('[data-dd-start]');
  next = () => { rows = [{ id: 5, amount: 1000, account_id: 7, account_name: 'احمد ربيع', status: 'requested', steps: {}, why: null, created_at: '2026-12-05T10:25:00Z' }]; return { ok: true, id: 5 }; };
  click('[data-dd-yes]'); el.querySelector('[data-dd-yes]')?.click();   // a second finger on the same button
  await tick();
  assert.deepEqual(sent(), [['ar_drawdown_request', { p_amount: 1000, p_account: 7, p_again: false }]], 'one press, one request');
  assert.match(el.textContent, /مستني اللاب/); assert.equal(el.querySelector('[data-dd-start]'), null, 'one open request at a time');
  assert.ok(el.querySelector('[data-dd-cancel]'));

  // stopped: the steps, the reason, «كمّل»
  rows = [{ id: 5, amount: 1000, account_id: 7, account_name: 'احمد ربيع', status: 'stopped', steps: { purchase: { state: 'done', doc: '12/26/11' }, sale: { state: 'stopped' } }, why: 'فيه شباك فوق فارمافلاي', created_at: '2026-12-05T10:25:00Z' }];
  w.AskerDrawdown.show({ id: 2274 }); await tick();
  const li = [...el.querySelectorAll('.dd-steps li')].map((x) => x.querySelector('.dd-mark').textContent);
  assert.deepEqual(li, ['✓', '✗', '•']);
  assert.match(el.textContent, /12\/26\/11/); assert.match(el.textContent, /فيه شباك فوق فارمافلاي/);
  calls.length = 0; next = null;
  click('[data-dd-resume="5"]'); await tick();
  assert.deepEqual(sent(), [['ar_drawdown_act', { p_id: 5, p_action: 'resume' }]]);
  calls.length = 0;
  click('[data-dd-cancel="5"]'); assert.equal(calls.length, 0, 'cancel is asked once more'); assert.match(el.textContent, /بيفضل زي ما هو/);
  click('[data-dd-cancel="5"]'); await tick();
  assert.deepEqual(sent(), [['ar_drawdown_act', { p_id: 5, p_action: 'cancel' }]]);

  // the same amount again today: asked, then sent with «again»
  rows = [{ id: 5, amount: 1000, account_id: 7, account_name: 'احمد ربيع', status: 'done', steps: {}, why: null, created_at: '2026-12-05T10:25:00Z' }];
  w.AskerDrawdown.show({ id: 2274 }); await tick();
  assert.match(el.querySelector('.dd-past').textContent, /خلص/);
  calls.length = 0; next = (n, a) => (a.p_again ? { ok: true, id: 6 } : { ok: false, error: 'same_today' });
  type('1000'); click('[data-dd-start]'); click('[data-dd-yes]'); await tick();
  assert.match(el.textContent, /تعمل واحد تاني/);
  click('[data-dd-yes]'); await tick();
  assert.deepEqual(sent().map((c) => c[1].p_again), [false, true]);
  w.AskerDrawdown.hide(); assert.equal(el.innerHTML, '');

  // every Arabic text of the card has its English
  const en = new Function('window', fs.readFileSync(path.join(root, 'ar', 'i18n-en.js'), 'utf8') + ';return window.AskerEN')({});
  const texts = [...src.replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '$1').matchAll(/'([^'\n<>]*[؀-ۿ][^'\n<>]*)'|>([^<>`$\n]*[؀-ۿ][^<>`$\n]*)</g)]
    .map((m) => (m[1] || m[2]).trim()).filter((t) => t && !/^[٠-٩۰-۹]+$/.test(t) && !['ص', 'م'].includes(t));
  assert.ok(texts.length > 25, 'the texts were found: ' + texts.length);
  const without = [...new Set(texts)].filter((t) => !en.exact[t]);
  assert.deepEqual(without, [], 'texts with no English line');
  console.log('PASS: drawdown card: Pharma Mall and the owner only, asked before it goes, one press one request, steps and «كمّل», same amount asked again, English');
})().catch((e) => { console.error(e); process.exit(1); });
