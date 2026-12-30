// «💸 ادفعله» (ar/vendorpay.js, owner 2026-12-30): the words of one supplier payment at every step, its buttons, the numbers before and after, and what «المدفوعات» and
// «اسأل السيستم» say about the same order. Made-up suppliers and boxes only.
const assert = require('node:assert/strict');
const V = require('../ar/vendorpay.js'), P = require('../ar/pay.js'), O = require('../ar/ask-ops.js'), R = require('../ar/robot.js');
const now = Date.parse('2026-12-30T10:00:00Z'), ago = (min) => new Date(now - min * 6e4).toISOString();
const o = (x) => ({ id: 1, kind: 'vendor', vendor_id: 5, account_id: 4, account_name: 'احتياطي تجربة', amount: 500, status: 'approved', created_at: ago(3), approved_at: ago(3), robot: null, robot_at: null, robot_typed: false, updated_at: ago(1), move: null, ...x });
const see = (x, k) => { const v = V.view(o(x), now, k); return [v.lines.map((l) => l.s + ':' + l.t), v.acts.map((a) => a.a), !!v.moving]; };
assert.deepEqual(see({ status: 'waiting' }), [['ok:اتسجّلت', 'wait:مستنية موافقتك'], ['robot', 'cancel'], false]);
assert.equal(see({ status: 'waiting' }, { dup: '28/12 2:05 م' })[0][1], 'bad:فيه دفعة زيها يوم', 'an earlier day is said');
assert.deepEqual(see({ status: 'waiting' }, { dup: '2:05 م' }), [['ok:اتسجّلت', 'bad:فيه دفعة زيها النهارده'], ['robot_again', 'cancel'], false], 'the same today: asked');
assert.deepEqual(see({}), [['ok:اتسجّلت ووافقت عليها', 'wait:دخّلها في فارمافلاي'], ['cancel'], false], 'by his own hand: the robot is not offered after him');
assert.deepEqual(see({ approved_at: ago(130) })[0][1], 'bad:لسه ما ظهرتش في فارمافلاي');
assert.deepEqual(see({ robot: 'asked', robot_at: ago(1) }), [['ok:اتسجّلت ووافقت عليها', 'wait:الروبوت هياخدها في أقل من دقيقة'], ['cancel'], true]);
assert.equal(see({ robot: 'asked', robot_at: ago(20) })[0][1], 'wait:الروبوت لسه ما خدهاش', 'no promise of a minute when the laptop is off');
assert.deepEqual(see({ robot: 'running', robot_at: ago(1) }), [['ok:اتسجّلت ووافقت عليها', 'wait:الروبوت بيكتبها في فارمافلاي'], ['cancel'], true]);
assert.deepEqual(see({ robot: 'running', robot_code: 'busy', robot_at: ago(90) }), [['ok:اتسجّلت ووافقت عليها', 'wait:الروبوت مستني فارمافلاي يفضى على اللاب'], ['cancel'], true], 'never «is typing» while it only waits');
assert.deepEqual(see({ robot: 'running', robot_typed: true, robot_at: ago(1) }), [['ok:اتسجّلت ووافقت عليها', 'wait:الروبوت بيكتبها في فارمافلاي'], [], true], '«حفظ» is being pressed: no taking back');
assert.deepEqual(see({ robot: 'running', robot_typed: true, updated_at: ago(9) })[0][1], 'wait:داس «حفظ» ومستني تحديث الداتا عشان يتأكد');
assert.deepEqual(see({ robot: 'saved', robot_typed: true, robot_saved_at: ago(2) }), [['ok:اتسجّلت ووافقت عليها', 'ok:دخلت فارمافلاي', 'wait:هيتأكد منها بعد التحديث'], [], false]);
assert.deepEqual(see({ robot: 'stopped', robot_code: 'screen', robot_why: 'x' }), [['ok:اتسجّلت ووافقت عليها', 'bad:وقف قبل الحفظ'], ['robot', 'cancel'], false]);
assert.equal(V.view(o({ robot: 'stopped', robot_code: 'screen' }), now).acts[0].t, 'جرّب تاني');
assert.equal(V.view(o({ robot: 'stopped', robot_code: 'missing', robot_typed: true }), now).acts[0].t, 'شوف تاني في الداتا', 'once «حفظ» was pressed it only looks');
assert.deepEqual(see({ robot: 'stopped', robot_code: 'same', robot_why: 'x' })[1], ['robot_again', 'cancel']);
assert.deepEqual(see({ robot: 'stopped', robot_code: 'ready', robot_why: 'x' }), [['ok:اتسجّلت ووافقت عليها', 'wait:مستنية «حفظ» منك على اللاب'], ['cancel'], false]);
const move = { id: 9, at: '2026-12-30T14:05:00', account_id: 4, amount: -500 };
assert.deepEqual(see({ status: 'matched', move }), [['ok:دخلت فارمافلاي', 'ok:اتأكد منها في الداتا'], [], false]);
assert.deepEqual(see({ status: 'matched', move: { ...move, account_id: 3 } })[0][1], 'ok:قفلتها بالدفعة اللي ظهرت', 'another box: never «the box is right»');
assert.deepEqual(see({ status: 'mismatch', robot: 'stopped', move: { ...move, amount: -400 } })[1], ['accept', 'skip', 'cancel'], 'he says first whether that one is it');
assert.ok(V.view(o({ status: 'cancelled' }), now).gone);
assert.equal(V.sameAt('2026-12-30T14:05:00', now), '2:05 م'); assert.equal(V.sameAt('2026-12-28T14:05:00', now), '28/12 2:05 م'); assert.equal(V.sameAt('2026-12-31T00:20:00', Date.parse('2026-12-30T22:30:00Z')), '12:20 ص', 'the pharmacy\'s own day'); assert.equal(V.sameAt(null, now), '');
assert.equal(V.pfClock('2026-12-30T14:05:00'), '2:05 م'); assert.equal(V.pfClock('2026-12-30 00:07:00'), '12:07 ص'); assert.equal(V.pfClock(null), '');
// the boxes: the usual ones first, a short name only while PharmaFly still calls it so
const boxes = [{ id: 9, name: 'خزنة تجربة' }, { id: 3, name: 'محفظة فودافون' }, { id: 1, name: 'درج الكاشير' }, { id: 4, name: 'احتياطي' }];
assert.deepEqual(V.splitBoxes(boxes).main.map((b) => b.id), [1, 4, 3]); assert.deepEqual(V.splitBoxes(boxes).rest.map((b) => b.id), [9]);
assert.equal(V.boxName(boxes[1]), '📱 فودافون'); assert.equal(V.boxName({ id: 3, name: 'حاجة تانية' }), 'حاجة تانية'); assert.equal(V.boxPlain(boxes[1]), 'فودافون');
const strip = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
assert.equal(strip(V.afterHtml(2000, { id: 4, name: 'احتياطي', balance: 900 }, 500)), 'علينا له 2,000 ← بعد الدفعة 1,500 احتياطي 900 ← 400');
assert.match(strip(V.afterHtml(300, { id: 4, name: 'احتياطي', balance: 400 }, 500)), /المبلغ أكبر من رصيد الخزنة.*المبلغ أكبر من اللي علينا له/);
assert.equal(V.afterHtml(300, null, NaN), '');
assert.match(V.cardHtml(o({ memo: '<b>x', robot: 'stopped', robot_why: '<i>y' }), now), /&lt;b&gt;x|&lt;b>x/); assert.doesNotMatch(V.cardHtml(o({ memo: '<b>x', robot: 'stopped', robot_why: '<i>y' }), now), /<i>y/);
// «المدفوعات» says the same words, a stopped one comes first and is not counted twice (its question has a number of its own)
assert.equal(P.statusText(o({ robot: 'asked', robot_at: ago(1) }), now), 'الروبوت هياخدها في أقل من دقيقة');
assert.equal(P.statusText(o({}), now), 'اتوافق عليه: دخّله في فارمافلاي');
assert.deepEqual(P.needs([o({ robot: 'stopped', approved_at: ago(200) }), o({ approved_at: ago(200) }), o({ status: 'waiting' })], now), { look: 1, wait: 1 });
assert.deepEqual(P.openOrders([o({ id: 1 }), o({ id: 2, robot: 'stopped' })], now).map((x) => x.id), [2, 1]);
// «اسأل السيستم»: every payment out of a box is the robot's
assert.equal(O.wayOf({ kind: 'pay', to: 'vendor' }), O.T.byRobot); for (const to of ['expense', 'owner']) assert.equal(O.wayOf({ kind: 'pay', to }), O.T.byRobot);
const st = (x) => { const r = O.payState(x && o(x), now, V); return [r.text, !!r.final, r.acts.join()]; };
assert.deepEqual(st({ robot: 'asked', robot_at: ago(1) }), ['الروبوت هياخدها في أقل من دقيقة', false, 'undo']);
assert.deepEqual(st({ robot: 'running', robot_typed: true }), ['الروبوت بيكتبها في فارمافلاي', false, '']);
assert.deepEqual(st({ robot: 'stopped', robot_why: 'x' }), ['وقف قبل الحفظ', false, 'screen']);
assert.deepEqual(st({ status: 'matched', move }), ['اتأكد منها في الداتا', true, '']);
assert.deepEqual(st({ status: 'cancelled' }), [O.T.undone, true, '']); assert.ok(O.payState(null, now, V).final);
assert.ok(R.onlyButtons({ job: 'vendor_pay' })); assert.equal(R.isBuy({ job: 'vendor_pay' }), false, 'its question rings with the robot\'s others');
// an expense and his own withdrawal (12-30): the same steps in their own words, never a supplier's
for (const [kind, dup, sure] of [['expense', 'نفس نوع المصروف ونفس المبلغ', 'النوع والخزنة والمبلغ مظبوطين'], ['owner', 'مسحوب بنفس المبلغ', 'الخزنة والمبلغ مظبوطين']]) {
  const say = (x, d) => { const v = V.view(o({ kind, ...x }), now, d == null ? {} : { dup: d }); return [...v.lines.map((l) => l.t + ' ' + l.sub), ...v.acts.map((a) => a.t)].join(' | '); };
  assert.match(say({ status: 'waiting' }), /🤖 سجّل ونفّذ دلوقتي/); assert.match(say({ robot: 'running' }), /من «صرف نقدية متنوعة»/);
  assert.ok(say({ status: 'waiting' }, '2:05 م').includes('فيه عملية زيها النهارده ' + dup + ' | دي عملية تانية، نفّذها')); assert.equal(V.dupWord('28/12 2:05 م', kind), 'فيه عملية زيها يوم');
  assert.match(say({ robot: 'stopped', robot_typed: true, robot_why: 'x' }), /العملية محتاجة مراجعة/); assert.ok(say({ status: 'matched', move }).includes(sure));
  for (const x of [{ status: 'waiting' }, { robot: 'asked' }, { robot: 'running' }, { robot: 'running', robot_typed: true }, { robot: 'saved' }, { robot: 'stopped', robot_why: 'x' }, { robot: 'stopped', robot_code: 'same', robot_why: 'x' }, { status: 'matched', move }]) assert.doesNotMatch(say(x), /مورد|سداد مشتريات|دفعة/);
}
// every fixed text has its English
global.window = global; require('../ar/i18n-en.js'); require('../ar/i18n.js'); const I = global.AskerI18n; I._use(global.AskerEN);
for (const s of [...Object.values(V.T), ...Object.values(V.words('expense')), ...Object.values(V.words('owner')), O.T.dupExp, O.T.dupOwn, ...Object.values(V.ERR), ...['same_today', 'mismatch', 'entered', 'running', 'closed', 'button'].map(R.errText), ...['running', 'entered', 'mismatch', 'by_hand'].map(P.errText), 'أوافق، وهدخّلها بإيدي', 'هدخّلها بإيدي', 'الروبوت بيدخّلها في فارمافلاي لو اللاب شغال، والسيستم بيقفل الأمر لوحده لما تظهر في الخزنة.', 'اتدفع له نفس المبلغ النهارده الساعة 2:05 م']) assert.doesNotMatch(I.translate(s).replace(/\d+:\d+ [صم]/, ''), /[؀-ۿ]/, 'Arabic left in English: ' + s + ' → ' + I.translate(s));
console.log('PASS: vendorpay: every step in words, the buttons, before and after, «المدفوعات» and «اسأل السيستم», the English');
