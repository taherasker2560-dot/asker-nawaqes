// «🔑 أكواد أجزا» (owner 2026-12-30, ar/agza-codes.js): the pure part. What the card says for each kind of request, whom a password's code goes to, the cautions, the days on the pharmacy's clock,
// the message sent, and the English line of every text. Made-up pharmacies only.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
global.window = global;
const L = require('../ar/agza-codes.js');
require('../ar/i18n-en.js');
require('../ar/i18n.js');
const now = new Date('2026-12-30T12:00:00Z');
const req = (o) => ({ code: '7K3QM2XR9TBW4HNC8VDJ5ZPA6EFG1S0YK4M7Q2XT', device: 'K4M7Q', kind: 'open', reasons: ['maint'], pharmacy: 'صيدلية التجربة', before: [], ...o });
const text = (h) => h.replace(/<\/(dt|dd|div|h3|b|small|button|p)>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

assert.equal(L.digits('4820751936'), '48207 51936');
for (const x of ['', null, '482075193', '48207519366', 'abcdefghij']) assert.equal(L.digits(x), '');
assert.equal(L.dayOf('2026-12-30T22:30:00Z', now), '31/12', 'the pharmacy\'s day, not the server\'s');
assert.equal(L.dayOf('2025-12-14T10:00:00Z', now), '14/12/2025');
assert.equal(L.dayOf('', now), ''); assert.equal(L.dayOf('x', now), '');
assert.equal(L.askedOf('2026-12-27 16:10'), '27/12 16:10'); assert.equal(L.askedOf('امبارح'), 'امبارح');
for (const [a, b] of [['01000000123', '01000000123'], ['+20 100 000 0123', '01000000123'], ['0020 1000000123', '01000000123'], ['٠١٠٠٠٠٠٠١٢٣', '01000000123'], ['0100', ''], ['', ''], [null, '']]) assert.equal(L.phoneOf(a), b, String(a));

// maintenance: who, when and what; the two versions, the cloud one not out yet
const m = text(L.askHtml({ req: req({ who: 'مندوب 1', asked: '2026-12-27 16:10', what: 'استرجاع نسخة احتياطية' }) }, now));
assert.equal(m, 'طلب جديد الصيدلية صيدلية التجربة السبب صيانة مين عملها مندوب 1 إمتى 27/12 16:10 اتعمل إيه استرجاع نسخة احتياطية الجهاز K4M7Q نسخة الصيدلية مستقلة يفتح على طول سحابية لسه ما نزلتش طلّع كود الرد');
assert.match(L.askHtml({ req: req({}) }, now), /<button[^>]*aria-pressed="false" disabled><b>سحابية/);
assert.match(text(L.askHtml({ req: req({ reasons: ['trial', 'clock', 'reinstall'], pharmacy: '' }) }, now)), /الصيدلية من غير اسم السبب نسخة تجربة، الساعة اتغيّرت بالإيد، اتمسح واتنزّل تاني/);
assert.match(text(L.askHtml({ req: req({ before: [{ at: '2026-12-20T10:00:00Z', kind: 'open', reasons: ['trial'] }] }) }, now)), /آخر كود ليه 20\/12 نسخة تجربة/);
assert.deepEqual(L.cautions(req({ pharmacy_known: 'صيدلية تانية' })), ['الجهاز ده كان باسم «صيدلية تانية».']);
assert.deepEqual(L.cautions(req({ pharmacy_known: 'صيدلية التجربة' })), []);
// answered: the digits and the two ways to send them, no version to pick again
const d = L.askHtml({ req: req({ reply: '4820751936', edition: 'standalone', replied_at: '2026-12-30T10:00:00Z' }) }, now);
assert.match(text(d), /^اتردّ عليه قبل كده .* 48207 51936 ابعته على الواتساب انسخ الكود$/); assert.doesNotMatch(d, /data-ac="make"/);
// a password: to the owner's own phone, and a changed or missing phone is said
const own = (o) => req({ kind: 'owner', reasons: [], phone: '01000000123', ...o });
assert.equal(L.sendTo(own({})), '01000000123'); assert.equal(L.sendTo(own({ phone_known: '01100000456' })), '01100000456', 'the number kept from before, not the one in the message'); assert.equal(L.sendTo(req({ phone: '01000000123' })), '', 'an opening code: he picks the chat');
assert.deepEqual(L.cautions(own({})), [L.T.toOwner, L.T.firstPhone]); assert.deepEqual(L.cautions(own({ phone_known: '+201000000123' })), [L.T.toOwner]);
assert.deepEqual(L.cautions(own({ phone_known: '01100000456' })), [L.tpl(L.T.otherPhone, '01100000456')]);
assert.deepEqual(L.cautions(own({ phone: '' })), [L.T.noPhone]); assert.deepEqual(L.cautions(req({ kind: 'maint', reasons: [] })), [L.T.toMaint]);
assert.doesNotMatch(L.askHtml({ req: own({}) }, now), /ac-ed/, 'a password has no version'); assert.match(text(L.askHtml({ req: own({}) }, now)), /السبب كلمة سر المالك/);
assert.equal(L.messageOf('4820751936'), 'كود أجزا: 48207 51936\nاكتبه في خانة «كود الرد» في أجزا.');

// what was given before
const rows = [{ id: 3, kind: 'open', reasons: ['maint'], pharmacy: 'صيدلية <b>', who: 'مندوب 2', what: 'نقل داتا', edition: 'standalone', reply: '1234567890', at: '2026-12-20T10:00:00Z' },
  { id: 2, kind: 'owner', reasons: [], pharmacy: '', who: '', reply: '1111122222', at: '2026-12-18T10:00:00Z' }, { id: 1, kind: 'open', reasons: ['trial'], pharmacy: 'أ', edition: 'cloud', reply: '1111122223', at: '2026-12-14T10:00:00Z' }];
assert.equal(text(L.listHtml(rows, '', now)), 'اللي فات صيدلية &lt;b&gt; صيانة، مندوب 2، 20/12 مستقلة، على طول من غير اسم كلمة سر المالك، 18/12 كلمة سر أ نسخة تجربة، 14/12 سحابية، شهر');
assert.match(text(L.listHtml(rows, 3, now)), /مستقلة، على طول نقل داتا 12345 67890 ابعته على الواتساب انسخ الكود/); assert.equal(L.listHtml(rows, '', now).includes('12345 67890'), false, 'the digits show only on the row he opens');
assert.equal(text(L.listHtml([], '', now)), 'اللي فات لسه ما طلّعتش أكواد.'); assert.equal(L.listHtml(null), '');

// every text has its English line
const I = global.AskerI18n; I._use(global.AskerEN);
const ph = (s) => (String(s).match(/\{\d+\}/g) || []).sort().join(',');
for (const w of L.WORDS) { const en = global.AskerEN.exact[w]; assert.ok(typeof en === 'string', 'no English line for: ' + w); assert.equal(ph(en), ph(w), w); assert.doesNotMatch(I.translate(L.tpl(w, 7)), /[؀-ۿ]/, 'Arabic left: ' + w); }
// the page's own first texts are the same as the ones checked here; the server's key and the arithmetic are nowhere in the page
const html = fs.readFileSync(path.join(__dirname, '..', 'asker-nawaqes-arabic.html'), 'utf8'), src = fs.readFileSync(path.join(__dirname, '..', 'ar', 'agza-codes.js'), 'utf8');
for (const w of [L.T.title, L.T.intro, L.T.paste, L.T.clear, L.T.ph]) assert.ok(html.includes(w), w);
assert.equal(src.includes('بوت'), false); assert.doesNotMatch(src, /ar_agza_key|priv/);
console.log('PASS: agza codes: the request, whom a code goes to, the cautions, the list, the English');
