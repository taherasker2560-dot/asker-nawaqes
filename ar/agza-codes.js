/* «🔑 أكواد أجزا» (owner 2026-12-30; mockup v2_mobile): the page that opens a pharmacy's copy of Agza. The pharmacy sends the request on WhatsApp (agza/app/lock.js writes it), he pastes it here,
   and the server (ar_agza_code, owner only: the secret key never leaves it) answers with 10 digits for that device alone. Everything given is kept: who did the maintenance, when, and what.
   «مستقلة» opens it for good. «سحابية» (a month) waits for the cloud version, so its button is off. A screen of its own, opened from «📊 التقارير» ← «السيستم والموظفين» or as a home button. */
(function (root) {
  'use strict';
  // ---------- every fixed text (the English lines are in ar/i18n-en.js, checked in tests/agza-codes.cjs) ----------
  const T = {
    title: '🔑 أكواد أجزا', name: 'أكواد أجزا', desc: 'كود فتح كل صيدلية',
    intro: 'الصق الرسالة اللي جاتلك من الصيدلية على الواتساب، وابعتلهم كود الرد.',
    ph: 'رسالة الصيدلية', paste: 'الصق الرسالة', clear: 'طلب تاني',
    noClip: 'مالقيتش رسالة منسوخة. انسخها من الواتساب، أو الصقها في الخانة بإيدك.',
    reading: 'بقرا الرسالة…', request: 'طلب جديد', done: 'اتردّ عليه قبل كده',
    pharmacy: 'الصيدلية', why: 'السبب', who: 'مين عملها', asked: 'إمتى', what: 'اتعمل إيه', phone: 'موبايل المالك', device: 'الجهاز', last: 'آخر كود ليه',
    noName: 'من غير اسم',
    edition: 'نسخة الصيدلية', alone: 'مستقلة', aloneSub: 'يفتح على طول', cloud: 'سحابية', cloudSub: 'لسه ما نزلتش',
    make: 'طلّع كود الرد', making: 'بطلّع الكود…', wa: 'ابعته على الواتساب', copy: 'انسخ الكود', copied: 'اتنسخ',
    toOwner: 'الكود ده بيغيّر كلمة سر المالك: ابعته على موبايل المالك نفسه، مش للي بعتلك.',
    toMaint: 'الكود ده بيعمل كلمة سر ليوزر الصيانة: ابعته لموظف الصيانة بس.',
    noPhone: 'موبايل المالك مش مكتوب في الطلب: كلّمه واتأكد إنه هو اللي طالب.',
    otherPhone: 'الموبايل اللي في الرسالة غير المتسجل للجهاز ({0}). الواتساب هيفتح على المتسجل. لو المالك غيّر رقمه، كلّمه واتأكد وابعتله الكود بنفسك.',
    firstPhone: 'أول مرة موبايل المالك ده يوصلنا: كلّمه واتأكد إنه هو اللي طالب.',
    otherName: 'الجهاز ده كان باسم «{0}».',
    before: 'اللي فات', empty: 'لسه ما طلّعتش أكواد.', forGood: 'مستقلة، على طول', month: 'سحابية، شهر', pass: 'كلمة سر',
    fail: 'السيرفر ما ردش: {0}', setup: 'السيرفر لسه ما اتجهزش للأكواد.',
    message: 'كود أجزا: {0}', messageHow: 'اكتبه في خانة «كود الرد» في أجزا.',
  };
  const WHY = { trial: 'نسخة تجربة', maint: 'صيانة', reinstall: 'اتمسح واتنزّل تاني', clock: 'الساعة اتغيّرت بالإيد' };
  const PASS = { owner: 'كلمة سر المالك', maint: 'كلمة سر الصيانة' };
  const WORDS = [...Object.values(T), ...Object.values(WHY), ...Object.values(PASS)];

  // ---------- pure helpers (tests/agza-codes.cjs) ----------
  const tpl = (s, ...a) => String(s).replace(/\{(\d+)\}/g, (_, i) => (a[+i] == null ? '' : a[+i]));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const digits = (r) => (/^\d{10}$/.test(String(r || '')) ? String(r).slice(0, 5) + ' ' + String(r).slice(5) : '');
  const reasons = (r) => (PASS[r.kind] ? [PASS[r.kind]] : (r.reasons || []).map((k) => WHY[k]).filter(Boolean));
  const state = (r) => (r.kind !== 'open' ? T.pass : r.edition === 'cloud' ? T.month : T.forGood);
  // the day of a moment on the pharmacy's clock: «30/12», with the year when it is not this one
  function dayOf(at, now) {
    const d = new Date(at);
    if (!at || Number.isNaN(d.getTime())) return '';
    const parts = (x) => { const p = {}; for (const y of new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(x)) p[y.type] = y.value; return p; };
    const a = parts(d), b = parts(now || new Date());
    return a.day + '/' + a.month + (a.year === b.year ? '' : '/' + a.year);
  }
  // «2026-12-27 16:10» (the device's own clock, as the message says it) → «27/12 16:10»; anything else stays as it came
  function askedOf(s) { const m = /^\d{4}-(\d\d)-(\d\d) (\d\d:\d\d)$/.exec(String(s || '').trim()); return m ? Number(m[2]) + '/' + Number(m[1]) + ' ' + m[3] : String(s || ''); }
  const phoneOf = (s) => { const d = String(s || '').replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '').replace(/^(00)?20(?=1\d{9}$)/, '0'); return /^01\d{9}$/.test(d) ? d : ''; };
  // a password's code goes to the owner himself: what to be careful about before it is sent
  function cautions(r) {
    const o = [];
    if (r.kind === 'owner') {
      const now = phoneOf(r.phone), old = phoneOf(r.phone_known);
      if (now && old && now !== old) o.push(tpl(T.otherPhone, old));
      else if (now || old) { o.push(T.toOwner); if (!old) o.push(T.firstPhone); } else o.push(T.noPhone);
    }
    if (r.kind === 'maint') o.push(T.toMaint);
    if (r.pharmacy_known && r.pharmacy && r.pharmacy_known !== r.pharmacy) o.push(tpl(T.otherName, r.pharmacy_known));
    return o;
  }
  const messageOf = (reply) => tpl(T.message, digits(reply)) + '\n' + T.messageHow;
  // whose WhatsApp opens: the owner's own number for his password (the one kept from before: the message can be edited on its way); else he picks the chat the request came from
  const sendTo = (r) => (r.kind === 'owner' ? phoneOf(r.phone_known) || phoneOf(r.phone) : '');
  const row = (k, v, raw) => (v ? `<div><dt>${k}</dt><dd${raw ? '' : ' translate="no"'}>${raw ? v : `<bdi>${esc(v)}</bdi>`}</dd></div>` : '');
  function cardHtml(r, now) {
    const b = (r.before || [])[0];
    return `<h3>${r.reply && r.replied_at ? T.done : T.request}</h3><dl class="ac-card">` +
      row(T.pharmacy, r.pharmacy || r.pharmacy_known || '') + (r.pharmacy || r.pharmacy_known ? '' : row(T.pharmacy, T.noName, true)) +
      row(T.why, reasons(r).map((x) => `<span>${x}</span>`).join('، '), true) + row(T.who, r.who) + row(T.asked, askedOf(r.asked)) + row(T.what, r.what) + row(T.phone, r.phone) + row(T.device, r.device) +
      row(T.last, b ? `<bdi>${esc(dayOf(b.at, now))}</bdi> <span>${reasons(b)[0] || ''}</span>` : '', true) + '</dl>' +
      cautions(r).map((x) => `<p class="ac-warn" role="note">${esc(x)}</p>`).join('');
  }
  function replyHtml(r) {
    return `<div class="ac-digits" dir="ltr" translate="no">${digits(r.reply)}</div><div class="ac-two"><button type="button" class="ac-soft" data-ac="wa">${T.wa}</button><button type="button" class="ac-soft" data-ac="copy">${T.copy}</button></div>`;
  }
  function askHtml(S, now) {
    const r = S.req;
    if (!r) return '';
    const pick = r.kind !== 'open' ? '' : `<h3>${T.edition}</h3><div class="ac-two" role="group" aria-label="${T.edition}"><button type="button" class="ac-ed on" aria-pressed="true"><b>${T.alone}</b><small>${T.aloneSub}</small></button>` +
      `<button type="button" class="ac-ed" aria-pressed="false" disabled><b>${T.cloud}</b><small>${T.cloudSub}</small></button></div>`;
    return cardHtml(r, now) + (r.reply ? replyHtml(r) : pick + `<button type="button" class="ac-main" data-ac="make"${S.busy ? ' disabled' : ''}>${S.busy ? T.making : T.make}</button>`);
  }
  function listHtml(rows, open, now) {
    if (!rows) return '';
    if (!rows.length) return `<h3>${T.before}</h3><p class="hint">${T.empty}</p>`;
    return `<h3>${T.before}</h3><div class="ac-list">` + rows.map((r) => {
      const on = String(r.id) === String(open), sub = [`<span>${reasons(r)[0] || ''}</span>`, r.who ? `<bdi translate="no">${esc(r.who)}</bdi>` : '', `<bdi>${esc(dayOf(r.at, now))}</bdi>`].filter(Boolean).join('، ');
      return `<div class="ac-row" data-id="${esc(r.id)}"><button type="button" class="ac-line" data-ac="row" aria-expanded="${on}"><span class="ac-nm"><b>${r.pharmacy ? `<bdi translate="no">${esc(r.pharmacy)}</bdi>` : T.noName}</b><small>${sub}</small></span>` +
        `<span class="ac-st ${r.kind === 'open' ? 'good' : ''}">${state(r)}</span></button>` + (on ? `<div class="ac-more">${r.what ? `<p class="hint" translate="no"><bdi>${esc(r.what)}</bdi></p>` : ''}${replyHtml(r)}</div>` : '') + '</div>';
    }).join('') + '</div>';
  }

  const api = { T, WHY, PASS, WORDS, tpl, digits, reasons, state, dayOf, askedOf, phoneOf, cautions, messageOf, sendTo, cardHtml, askHtml, listHtml };
  root.AskerAgzaCodesLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const db = () => root.AskerApp && root.AskerApp.client;
  const isOwner = () => !(root.AskerStaff && root.AskerStaff.isStaff && root.AskerStaff.isStaff());
  let S = { req: null, text: '', busy: false }, rows = null, openRow = '', seq = 0;
  function say(t, kind) { const p = $('acMsg'); if (p) { p.className = 'status' + (kind ? ' ' + kind : ''); p.textContent = t || ''; } }
  async function call(p) {
    const { data, error } = await db().rpc('ar_agza_code', { p });
    if (error) throw new Error(/could not find the function/i.test(error.message || '') ? T.setup : tpl(T.fail, error.message || ''));
    if (data && data.error) throw new Error(data.error);
    if (!data) throw new Error(T.setup);
    return data;
  }
  function draw() { const a = $('acAsk'), l = $('acList'); if (a) a.innerHTML = askHtml(S); if (l) l.innerHTML = listHtml(rows, openRow); }
  async function list() { try { const d = await call({ do: 'list' }); rows = Array.isArray(d) ? d : []; draw(); } catch (e) { if (!rows) say(e.message, 'bad'); } }
  async function look() {
    const text = $('acText').value.trim(), mine = ++seq;
    S = { req: null, text, busy: false }; draw();
    if (!text) return say('');
    say(T.reading);
    try { const r = await call({ do: 'look', text }); if (mine !== seq) return; S.req = r; say(''); }
    catch (e) { if (mine !== seq) return; say(e.message, 'bad'); }
    draw();
    if (S.req) $('acAsk').scrollIntoView({ block: 'nearest' });
  }
  async function make() {
    if (!S.req || S.busy) return;
    const mine = seq, one = S; one.busy = true; draw();
    try { const r = await call({ do: 'reply', text: one.text, edition: one.req.kind === 'open' ? 'standalone' : null }); if (mine === seq) { one.req = Object.assign({}, r, { replied_at: null }); say(''); } list(); }
    catch (e) { if (mine === seq) say(e.message, 'bad'); }
    one.busy = false;
    if (mine === seq) draw();
  }
  async function pasteIt() {
    let t = '';
    try { t = await navigator.clipboard.readText(); } catch (e) { /* the phone did not allow it: he pastes by hand */ }
    if (!t.trim()) { say(T.noClip, 'bad'); $('acText').focus(); return; }
    $('acText').value = t; look();
  }
  async function copy(r, b) {
    try { await navigator.clipboard.writeText(messageOf(r.reply)); b.textContent = T.copied; setTimeout(() => { b.textContent = T.copy; }, 2000); }
    catch (e) { const s = root.getSelection && root.getSelection(), d = b.closest('.ac-more, #acAsk').querySelector('.ac-digits'); if (s && d) s.selectAllChildren(d); }
  }
  function send(r) {
    const A = root.AskerApp;
    if (A && A.openWhatsApp) A.openWhatsApp(messageOf(r.reply), sendTo(r));
    else root.open('https://wa.me/' + (sendTo(r) ? '2' + sendTo(r) : '') + '?text=' + encodeURIComponent(messageOf(r.reply)), '_blank');
  }
  function onClick(e) {
    const b = e.target.closest ? e.target.closest('button[data-ac]') : null;
    if (!b || b.disabled) return;
    const w = b.dataset.ac, line = b.closest('.ac-row'), r = line ? (rows || []).find((x) => String(x.id) === line.dataset.id) : S.req;
    if (w === 'paste') return void pasteIt();
    if (w === 'clear') { $('acText').value = ''; look(); $('acText').focus(); return; }
    if (w === 'make') return void make();
    if (w === 'row') { openRow = openRow === line.dataset.id ? '' : line.dataset.id; return draw(); }
    if (w === 'wa' && r) return send(r);
    if (w === 'copy' && r) return void copy(r, b);
  }
  let wait = 0;
  function bind() {
    const p = $('agzaCodesPanel');
    if (!p || p.dataset.bound) return;
    p.dataset.bound = '1';
    p.addEventListener('click', onClick);
    // a paste reads at once; a code typed by hand after he stops
    $('acText').addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(look, 500); });
  }
  function open() { if (!isOwner()) return; bind(); draw(); list(); }
  root.AskerAgzaCodes = { open };
})(typeof window === 'undefined' ? globalThis : window);
