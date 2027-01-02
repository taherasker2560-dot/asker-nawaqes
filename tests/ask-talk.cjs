// «🗣️ كلّمني» inside «اسأل السيستم» (owner 2027-01-02): the pure part of ar/ask-talk.js: what counts as his «أيوه», what is read aloud, which of two names he means, the English.
// Made-up names and amounts only.
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
global.window = global;
const K = require('../ar/ask-talk.js'), O = require('../ar/ask-ops.js');
require('../ar/i18n-en.js'); require('../ar/i18n.js'); const I = global.AskerI18n; I._use(global.AskerEN);

// ---------- his answer to a card that was read to him ----------
for (const t of ['أيوه', 'ايوة', 'أيوا', 'أيوه.', 'أيوه نفّذ', 'أيوه أيوه', 'نعم', 'موافق', 'أيوه يا عم', 'أيوه تمام', 'موافق نفذها']) assert.equal(K.answerOf(t), 'yes', t);
// people talk around him: these are not enough to move money
for (const t of ['تمام', 'كده تمام', 'اه', 'آه', 'ماشي', 'طيب', 'نفّذ', 'حاضر', 'اوكي', 'تمام نفّذ', 'اه تمام']) assert.equal(K.answerOf(t), 'soft', t);
for (const t of ['لا', 'لأ', 'لا لا', 'لا خلاص', 'سيبها', 'بلاش', 'لا مش عاوز', 'الغيها', 'مش دلوقتي', 'لا شكرا']) assert.equal(K.answerOf(t), 'no', t);
for (const t of ['اقفل الصوت', 'خلاص', 'شكرا', 'سلام', 'كفاية كده']) assert.equal(K.answerOf(t), 'end', t);
// a sentence that only begins with a yes or a no is a sentence
for (const t of ['أيوه بس خليها 400', 'أيوه بس من فودافون', 'لا خليها 400', 'لا من فودافون', 'حساب عميل تجربة كام', 'نعم ايه', 'أيوه مين ده', '', 'خلاص هات حساب تاني', 'موافق بس استنى', 'قول أيوه']) assert.equal(K.answerOf(t), null, t);

// ---------- which of the names ----------
const names = [{ id: 1, name: 'سامي تجربة الكبير' }, { id: 2, name: 'سامي تجربة صغير' }, { id: 3, name: 'منى مثال' }];
assert.equal(K.pickOf('الأول', names).id, 1); assert.equal(K.pickOf('التاني', names).id, 2); assert.equal(K.pickOf('التالتة', names).id, 3);
assert.equal(K.pickOf('سامي الصغير', names).id, 2); assert.equal(K.pickOf('منى', names).id, 3); assert.equal(K.pickOf('أقصد الكبير', names).id, 1);
for (const t of ['الاتنين', 'التلاتة', 'واحد منهم', 'سامي', 'سامي تجربة', 'حد تاني خالص', 'الرابع', '', 'أيوه', 'ادفع لمنى 300']) assert.equal(K.pickOf(t, names), null, t);

// ---------- what he hears ----------
assert.equal(K.sayOf({ a: { text: 'التفاصيل: 5400 ج', say: 'الأرباح على الشاشة.' } }), 'الأرباح على الشاشة.');
assert.equal(K.sayOf({ a: { text: 'تمام يا باشمهندس، اتسجلت.' } }), 'تمام يا باشمهندس، اتسجلت.');
// without a sentence of its own, nothing with a figure, a list or a long text is read: customers may be standing there
for (const a of [{ text: 'عليه 895 جنيه' }, { text: 'عليه ألف ونص' }, { text: 'عليه ٨٩٥' }, { text: 'عليه خمسمية' }, { text: 'المبيعات ألفين' }, { text: 'دافع تلتميت جنيه' }, { text: 'عليه خمسين' }, { text: 'دي القايمة', table: { head: ['x'], rows: [['1']] } }, { text: 'كلام '.repeat(60) }, { text: '' }]) assert.equal(K.sayOf({ a }), K.S.onScreen, a.text.slice(0, 30));
assert.equal(K.sayOf({ err: 'x' }), K.S.failed); assert.equal(K.sayOf(null), K.S.failed); assert.equal(K.sayOf({ noCard: true, a: { say: 'اتسجلت' } }), K.S.noCard);
const read = 'دفعة 300 جنيه من منى مثال، نقدي في الدرج';
assert.equal(K.lineOf({ s: 'go', read }), read + '. أنفّذ؟'); assert.equal(K.lineOf({ s: 'go', read }, true), K.S.agreed);
assert.equal(K.lineOf({ s: 'ask', read, say: 'الآجل بتاعه موقوف' }), read + '. بس الآجل بتاعه موقوف. ماشي كده؟');
assert.equal(K.lineOf({ s: 'ask', read, say: 'هيعدّي الحد' }, true), 'وكمان هيعدّي الحد. ماشي كده؟');
assert.equal(K.lineOf({ s: 'pick', say: 'تقصد مين؟', names: names.slice(0, 2) }), 'تقصد مين؟ سامي تجربة الكبير، ولا سامي تجربة صغير؟');
assert.match(K.lineOf({ s: 'pick', say: 'تقصد مين؟', names: [...names, ...names] }), /على الشاشة/);
assert.equal(K.lineOf({ s: 'hand' }), K.S.hand);
// the microphone opens right after: none of our own sentences may end with the word that does it
for (const [k, s] of Object.entries(K.S)) assert.doesNotMatch(K.norm(s), /(^| )(ايوه|ايوا|نعم|موافق)$/, k);
for (const s of [K.S.go, K.S.okay]) assert.equal(K.answerOf(s), 'soft', 'heard from ourselves it is never a yes');
// a long sentence is said in pieces, and nothing of it is lost
const long = 'بيعة على حساب منى مثال: ' + Array.from({ length: 12 }, (_, i) => `علبتين صنف تجربة رقم ${i + 1}`).join('، و') + '. أنفّذ؟', parts = K.partsOf(long);
assert.ok(parts.length > 1 && parts.every((p) => p.length <= 171)); assert.equal(parts.join(' ').replace(/\s+/g, ' '), long);
assert.deepEqual(K.partsOf('دفعة 250.5 جنيه. أنفّذ؟'), ['دفعة 250.5 جنيه.', 'أنفّذ؟']);
assert.equal(K.aloud('1,250 جنيه و12,500,000 و1,25'), '1250 جنيه و12500000 و1,25');

// ---------- a card's own sentences lose their money before they are said ----------
assert.equal(O.hush('اتسجّلت له دفعة بنفس المبلغ (300 ج) من يوم أو أقل.'), 'اتسجّلت له دفعة بنفس المبلغ من يوم أو أقل.');
assert.doesNotMatch(O.hush('هيعدّي الحد بـ 1,225 ج'), /\d/); assert.match(O.hush('💵 دخلت فارمافلاي ✓'), /^دخلت فارمافلاي$/);
assert.ok(O.moneyIn('عليك 300 جنيه')); assert.ok(O.moneyIn('حسابك 300')); assert.ok(!O.moneyIn('الدوا وصل يوم 3')); assert.ok(!O.moneyIn('حسابك عندنا'));
for (const t of ['عليك خمسمية', 'المطلوب 300', 'المتبقي ألفين', 'فاضل ميتين', 'المبلغ ٣٠٠', 'ابعت كام جنيه', '225 ج، وشكرا']) assert.ok(O.moneyIn(t), t);
for (const t of ['الدواء جاهز', 'تعالى الساعة 5', 'الألفاظ دي']) assert.ok(!O.moneyIn(t), t);
assert.doesNotMatch(O.hush('هيعدّي الحد بـ 1,225 ج، وكده'), /\d|ج،/);

// ---------- the English, and «السيستم» ----------
for (const [k, s] of Object.entries(K.T)) { assert.doesNotMatch(I.translate(s), /[؀-ۿ]/, 'Arabic left in English: ' + s + ' → ' + I.translate(s)); }
for (const s of [...Object.values(K.T), ...Object.values(K.S)]) assert.doesNotMatch(s, /(^|[^؀-ۿ])(ال)?بوت(?![؀-ۿ])/);
const src = fs.readFileSync(path.join(__dirname, '..', 'ar', 'ask-talk.js'), 'utf8');
for (const k of Object.keys(K.T)) assert.ok(new RegExp('T\\.' + k + '\\b').test(src) || ['talk', 'talkHint', 'off', 'mic'].includes(k), 'an unused text: ' + k);
for (const k of Object.keys(K.S)) assert.ok(new RegExp('S\\.' + k + '\\b').test(src), 'an unused sentence: ' + k);
const html = fs.readFileSync(path.join(__dirname, '..', 'asker-nawaqes-arabic.html'), 'utf8');
for (const k of ['talk', 'talkHint', 'off', 'mic']) assert.ok(html.includes(K.T[k]), 'the page says it the same: ' + k);
console.log('PASS: «كلّمني»: his «أيوه», what is read aloud, the names, the English');
