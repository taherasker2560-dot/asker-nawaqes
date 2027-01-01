// «✏️ تعديل الكارت» (2027-01-01): the pure part of ar/card-edit.js. What he types is kept the way the server keeps it (ar_card_value of migration 202701012300: the same cases are asked of both in
// tests/card-edit-migration.cjs), only what changed is sent, and every text has its English. Made-up data only.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
global.window = global;
const E = require('../ar/card-edit.js');
require('../ar/i18n-en.js'); require('../ar/i18n.js'); const I = global.AskerI18n; I._use(global.AskerEN);
const n = E.norm;

// ---------- what a field holds ----------
// (a phone with its dashes and a barcode in small letters are tidied here, before the server sees them)
for (const [who, f, v, want] of require('./card-edit-cases.cjs')) if (!(f === 'tel' && v.includes('-') || f === 'refs' && v !== v.toUpperCase())) assert.equal(n(who, f, v), want, [who, f, v].join(' | '));
assert.equal(n('cust', 'limit', '5,000'), '5000'); assert.equal(n('cust', 'limit', '٥٠٠٫٥'), '500.5'); assert.equal(n('cust', 'limit', ''), ''); assert.equal(n('cust', 'limit', '-5'), null);
assert.equal(n('cust', 'tel', '+20 100 000 0001\n01000000002'), '01000000001\n01000000002', 'a number as it is typed on the phone');
assert.equal(n('cust', 'disc', '٥٪'), '5'); assert.equal(n('cust', 'nothing', 'x'), null);

// ---------- only what changed ----------
const now = { name: 'عميل  تجربة', disc: '5', tel: '01000000001' };
assert.deepEqual(E.diff('cust', now, { name: 'عميل تجربة', disc: '5.0', max: '0', tel: '01000000001\n' }), { set: {}, bad: [] }, 'the same, written another way');
assert.deepEqual(E.diff('cust', now, { name: 'عميل جديد', disc: '', max: 'x' }), { set: { name: ['عميل  تجربة', 'عميل جديد'], disc: ['5', ''] }, bad: ['max'] });
assert.deepEqual(E.diff('item', { price: '50' }, { price: '0', units: '0' }).bad, ['price', 'units'], 'no item without a price or units');

// ---------- a discount of an item whose cost is typed is a cost ----------
assert.deepEqual(E.costWay({ price: '100', cost: '80' }, { disc: '25' }), { cost: '75' });
assert.deepEqual(E.costWay({ price: '100', cost: '80' }, { disc: '25', price: '200' }), { cost: '150', price: '200' }, 'of the new price');
assert.deepEqual(E.costWay({ price: '80', disc: '20' }, { cost: '60' }), { disc: '25' });
assert.deepEqual(E.costWay({ price: '80', disc: '20', extra: '5' }, { cost: '60' }), { cost: '60' }, 'two discounts: he is asked for the discount');
assert.deepEqual(E.costWay({ price: '100', disc: '20' }, { disc: '25' }), { disc: '25' });

// ---------- a list that the robot added to while he was changing it ----------
assert.equal(E.rebase('tel', '01\n02', '02\n04', '01\n02\n03'), '02\n03\n04'); assert.equal(E.rebase('tel', '', '04', ''), '04'); assert.equal(E.rebase('tel', '01', '', '01\n02'), '02');
assert.equal(E.rebase('gen', '4 500', '4 250', '4 500\n11 2'), '11 2\n4 250', 'his strength, and the name that came'); assert.equal(E.rebase('gen', '', '4 250', '4 500'), '4 250', 'one name, one line: his');

// ---------- in words ----------
const names = { cat: { 3: 'TABLETS' }, ven: {}, gen: { 4: 'DEMOCIN' }, item: { 9: 'DEMO PAD' } };
assert.equal(E.show('item', 'cat', '3', names), 'TABLETS'); assert.equal(E.show('item', 'ven', '8', names), '#8'); assert.equal(E.show('item', 'gen', '4 2.5\n11', names), 'DEMOCIN 2.5 + #11'); assert.equal(E.show('item', 'comp', '9 2 1', names), 'DEMO PAD × 2 + 1');
assert.equal(E.show('cust', 'sub', '1'), 'أيوه'); assert.equal(E.show('cust', 'max', ''), '0'); assert.equal(E.show('cust', 'address', ''), 'فاضي'); assert.equal(E.show('cust', 'max', '12000'), '12,000');
assert.equal(E.errText('item', { error: 'changed', field: 'price' }), E.ERR.changed.replace('{0}', 'سعر البيع')); assert.equal(E.errText('item', { error: 'no such' }), E.ERR.args);

// ---------- the fields are the server's, and every answer of the server has its words ----------
const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '202701012300_ar_card_edit.sql'), 'utf8'), fn = sql.slice(sql.indexOf('function public.ar_card_value'), sql.indexOf('revoke all on function public.ar_card_value'));
for (const [who, l] of Object.entries(E.FIELDS)) for (const f of Object.keys(l)) if (f !== 'limit') assert.ok(fn.includes("'" + f + "'"), who + '.' + f + ' is not on the server');
const req = sql.slice(sql.indexOf('function public.ar_card_request'), sql.indexOf('revoke all on function public.ar_card_request'));
for (const m of req.matchAll(/'error', '([a-z_]+)'/g)) assert.ok(E.ERR[m[1]], 'no words for the answer ' + m[1]);

// ---------- the English ----------
const src = fs.readFileSync(path.join(__dirname, '..', 'ar', 'card-edit.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/ .*$/gm, '').replace(/\/\[\^A-Za-z0-9[^\n]*?\]\//, '');
const said = new Set(); for (const p of src.replace(/\{0\}/g, '5').split(/['"`<>]|\$\{|\}/)) { const x = p.trim(); if (/[\u0621-\u064A]{2}/.test(x)) said.add(x); }   // what stands between two marks is one piece of text
assert.ok(said.size > 80, 'the texts were not found: ' + said.size);
for (const s of said) { assert.doesNotMatch(I.translate(s), /[\u0600-\u06FF]/, 'Arabic left in English: ' + s); assert.doesNotMatch(s, /(^|[^\u0600-\u06ff])(ال)?بوت(?![\u0600-\u06ff])/); }
console.log('PASS: «تعديل الكارت»: what a field holds, only what changed, the cost, the words, the English');
