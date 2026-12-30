// «دفعة لخزنة» (owner 2026-12-30, ar/paybox.js): the three boxes, where a payment and its transfer got to in words, who gets which buttons, and the English of every text.
// Made-up data only.
const assert = require('node:assert/strict');
global.window = global; require('../ar/i18n-en.js'); require('../ar/i18n.js'); const I = global.AskerI18n; I._use(global.AskerEN);
const L = require('../ar/paybox.js');
const now = Date.parse('2026-12-30T10:00:00Z'), at = (m) => new Date(now - m * 60000).toISOString();
assert.deepEqual(['cash', null, '', undefined, 'vodafone', 3, '3', 'insta', 11, 'x', 4, 1].map((v) => (L.boxOf(v) || {}).k), ['cash', 'cash', 'cash', 'cash', 'vodafone', 'vodafone', 'vodafone', 'insta', 'insta', undefined, undefined, undefined], 'an unknown box is never the drawer');
assert.equal((L.chips('insta', 'data-x').match(/aria-pressed="true"/g) || []).length, 1);
assert.match(L.chips('insta', 'data-x'), /class="pb-chip on" data-x="insta"/);
assert.equal(L.clock('2026-12-30T08:44:00Z'), '10:44 ص');assert.equal(L.clock(null), '');

const S = (o) => ({ id: 's1', sold_at: at(5), paid: 300, status: 'pending', pay_box: 3, robot_ask_at: at(4), robot_state: null, robot_state_at: null, entered_at: null, ...o });
const V = (sale, o = {}) => L.view({ sale: S(sale), owner: true, asks: [], ...o }, now);
const words = (v) => v.lines.map((l) => `${l.s} ${l.t}`), acts = (v) => v.acts.map((a) => a.a + (a.key ? ':' + a.key : ''));
const IN = { status: 'entered', entered_at: at(2) };
let v = V({}, { queued: true });assert.deepEqual(words(v), ['wait متسجّلة على الموبايل']);assert.ok(v.moving);
v = V({});assert.deepEqual(words(v), ['ok اتسجّلت ووافقت عليها', 'wait الروبوت هياخدها في أقل من دقيقة']);assert.ok(v.moving);assert.deepEqual(acts(v), ['undo']);assert.equal(v.acts[0].t, 'الغيها');
assert.equal(V({}, { sure: true }).acts[0].t, 'متأكد؟ الغيها');assert.deepEqual(acts(V({}, { owner: false })), [], 'only the owner takes it back');
v = V({ robot_state: 'typing', robot_state_at: at(1) });assert.equal(v.lines[1].t, 'الروبوت بيكتبها في فارمافلاي');assert.deepEqual(acts(v), [], 'while it is typed nothing can be taken back');
v = V({ robot_state: 'typing', robot_state_at: at(30) });assert.equal(v.lines[1].t, 'الروبوت هياخدها في أقل من دقيقة', 'an old «typing» is not believed');
// the robot's own question is answered from the account
v = V({ robot_state: 'stopped', robot_state_at: at(1) }, { asks: [{ id: 9, job: 'sales', title: 'دفعة 5: فيه شباك مفتوح', details: 'x', options: [{ key: 'retry', label: 'جرّب تاني' }, { key: 'by_hand', label: 'اتدخلت بالإيد' }, { bad: 1 }] }] });
assert.equal(v.lines[0].t, 'الروبوت وقف');assert.match(v.lines[0].sub, /فيه شباك مفتوح/);assert.deepEqual(acts(v), ['answer:retry', 'answer:by_hand', 'open']);assert.ok(!v.moving);
v = V({ robot_state: 'stopped' }, { owner: false });assert.deepEqual(acts(v), [], 'a staff member has no button');
// entered; the drawer = the end
v = V({ ...IN, pay_box: null });assert.deepEqual(words(v), ['ok دخلت فارمافلاي']);assert.ok(v.final);assert.equal(v.at, IN.entered_at);
// then the transfer, by itself
v = V(IN, { xfer: { id: 4, status: 'requested' } });assert.deepEqual(words(v), ['ok اتسجّلت ووافقت عليها', 'ok دخلت فارمافلاي', 'wait هيحوّلها لمحفظة فودافون']);assert.deepEqual(acts(v), ['leave'], 'it can still be left in the drawer');assert.ok(v.moving && !v.final);
v = V({ ...IN, pay_box: 11 }, { xfer: { id: 4, status: 'running' } });assert.equal(v.lines[2].t, 'بيحوّلها لمحفظة انستا');assert.deepEqual(acts(v), ['leave']);
v = V(IN, { xfer: { id: 4, status: 'running', typed: true } });assert.equal(v.lines[2].t, 'بيحوّلها لمحفظة فودافون');assert.deepEqual(acts(v), [], 'while it is saved nothing is pressed');
v = V({ ...IN, entered_at: at(9) }, { xfer: { id: 4, status: 'running', typed: true } });assert.equal(v.lines[2].t, 'داس «حفظ» ومستني تحديث الداتا عشان يتأكد');assert.ok(v.moving);
v = V(IN, { xfer: { id: 4, status: 'done', closed_at: at(1) } });assert.deepEqual(words(v), ['ok دخلت فارمافلاي، واتحوّلت لفودافون']);assert.ok(v.final);assert.equal(v.at, at(1));
v = V(IN, { xfer: { id: 4, status: 'stopped', why: 'السبب' } });assert.deepEqual(words(v), ['ok دخلت فارمافلاي', 'bad التحويل وقف']);assert.equal(v.lines[0].sub, 'الدفعة نفسها تمام، مش هتتكرر');assert.equal(v.lines[1].sub, 'السبب');assert.deepEqual(acts(v), ['resume', 'leave']);
v = V({ ...IN, robot_ask_at: null }, { xfer: { id: 4, status: 'waiting' }, by: 'موظف تجربة' });assert.deepEqual(words(v), ['ok دخلت فارمافلاي', 'wait التحويل مستني موافقتك']);assert.equal(v.lines[1].by, 'موظف تجربة');assert.deepEqual(acts(v), ['resume', 'leave']);
v = V(IN, { xfer: { id: 4, status: 'cancelled', closed_at: at(1) } });assert.deepEqual(words(v), ['ok دخلت فارمافلاي', 'ok الفلوس فضلت في الدرج']);assert.ok(v.final);
// the pharmacy's copy came and the transfer is not in it: said, nothing repeated
v = V(IN, { xfer: { id: 4, status: 'done', closed_at: at(30) }, asks: [{ id: 3, job: 'transfer_check', title: 'x', options: [{ key: 'seen', label: 'تمام، هشوفها' }] }] });
assert.equal(v.lines[1].t, 'التحويل محتاج مراجعة');assert.deepEqual(acts(v), ['answer:seen']);assert.ok(!v.final && !v.moving);
v = V(IN, { xfer: { id: 4, status: 'cancelled', closed_at: at(30) }, asks: [{ id: 3, job: 'transfer_check', title: 'x', options: [{ key: 'seen', label: 'تمام، هشوفها' }] }] });
assert.deepEqual(words(v), ['ok دخلت فارمافلاي', 'bad التحويل محتاج مراجعة'], 'left in the drawer, but the copy shows it moved');
// a staff member's one, before and after the owner's word; and seen by the staff member
v = V({ robot_ask_at: null }, { by: 'موظف تجربة' });assert.deepEqual(acts(v), ['ask', 'undo']);assert.equal(v.lines[0].by, 'موظف تجربة');
v = V({ robot_ask_at: null }, { owner: false });assert.deepEqual(words(v), ['ok اتسجّلت', 'wait مستنية تدخل فارمافلاي']);assert.deepEqual(acts(v), []);
v = V({ status: 'cancelled' });assert.ok(v.gone);assert.equal(L.cardHtml({ sale: S({ status: 'cancelled' }), owner: true }, now), '');
// the card: names are not translated, nothing of the data is markup
const h = L.cardHtml({ sale: S(IN), xfer: { id: 4, status: 'stopped', why: '<b>x</b>' }, owner: true }, now);
assert.match(h, /&lt;b&gt;x&lt;\/b&gt;/);assert.match(h, /data-pb-act="resume" data-pb-id="4"/);assert.match(h, /data-pb-act="leave" data-pb-id="4"/);assert.match(h, /<span dir="ltr">300<\/span>/);
assert.equal((L.cardHtml({ sale: S(IN), xfer: { id: 4, status: 'stopped' }, owner: true }, now, true).match(/ disabled/g) || []).length, 2, 'while one is on its way the buttons wait');

// every fixed text has its English
const all = [...Object.values(L.T), ...Object.values(L.ERR), ...L.BOXES.flatMap((b) => [b.name, b.then, b.will, b.now, b.did])].filter(Boolean);
for (const t of all) { const e = I.translate(t); assert.ok(e && !/[؀-ۿ]/.test(e), 'no English: ' + t + ' → ' + e); }
console.log('PASS: paybox: the boxes, where a payment and its transfer got to, whose buttons, the English');
