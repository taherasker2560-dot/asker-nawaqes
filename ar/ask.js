/* «🔎 اسأل السيستم» (owner 2026-12-21: «لما افتحه الاقى فيه مكان اسال فيه عن اى حاجه محتاحه اعرفها من السيستم … اسال بطريقتى زى ما بكلمك انت هنا و يفهمنى»; «ا» on the mockup):
   a question box inside the system, on the phone and in «أجزا على الكمبيوتر» (one code, two faces). He types (or dictates with the 🎤) the way he talks; the function asker-adam
   (its web branch, supabase/functions/asker-adam/index.ts: his own sign-in, owner only). ONE brain (owner 12-22: the answers were not good enough): with the laptop awake every
   question goes to Claude there, which keeps the whole chat (one id per chat, «محادثة جديدة» starts another) and reads the data itself. The answer: text, a small table when
   it is a list, the source under it, and a button to open the page it comes from.
   An operation he asks for (owner 2026-12-30: «انا عاوز كل العمليات») comes back as a proposal and shows as a CARD under the answer (ar/ask-ops.js): nothing is recorded, sent or
   changed until he presses «نفّذ» on it. With the laptop off the function answers the simple questions itself (Gemini picks a ready report) and says so for the rest, operations
   included. Nothing here is ever spoken aloud.
   The conversation stays in memory while the page is open (never saved on the phone). Owner only: a staff member's tab is turned into «home» (ar/staff.js). */
(function (root) {
  'use strict';
  // ---------- every fixed text (the English lines are in ar/i18n-en.js, checked in tests/ask.cjs) ----------
  const T = {
    noCard: 'العملية دي ما طلعتش على كارت، ومفيش حاجة اتنفذت. قولها تاني.',
    title: '🔎 اسأل السيستم',
    back: '‹ رجوع',
    hello: 'اسألني عن أي حاجة في الصيدلية، أو اطلب مني عملية، واكتب زي ما بتكلمني.',
    hint: 'الأرقام بتتحسب من داتا السيستم، وممكن تتأخر عن فارمافلاي لحد 10 دقايق. أي عملية تطلبها بتظهر على كارت، ومبتتنفذش غير لما تدوس «نفّذ».',
    placeholder: 'اكتب سؤالك زي ما بتكلمني…',
    mic: 'إملاء بالصوت',
    send: 'ابعت',
    thinking: 'بفكر…',
    waitLaptop: 'بدوّر في الداتا… السؤال التقيل ممكن ياخد دقيقة أو اتنين.',
    slow: 'اللاب اتأخر. جرّب تسأل تاني.',
    fail: 'السؤال ما وصلش: {0}',
    failShort: 'السؤال ما وصلش. جرّب تاني.',
    noAnswer: 'مفيش جواب.',
    asof: 'اتحدثت {0}',
    openPage: 'افتح {0}',
    openAccount: 'افتح حسابه',
    clear: 'محادثة جديدة',
  };
  const CHIPS = ['أكتر الأصناف مبيعًا الشهر ده', 'العملاء اللي عليهم فلوس', 'صلاحيات قربت', 'مبيعات النهارده'];
  // the pages an answer can point to (the same tabs the system opens; ar/app.js showTab)
  const PAGE = {
    short: 'النواقص', read: 'الوارد', drafts: 'الطلبيات', docs: 'الفواتير', suppliers: 'قوايم المخازن', stock: 'المخزون', count: 'الجرد', expiry: 'الصلاحيات',
    customers: 'العملاء', vendors: 'الموردين', ops: 'العمليات', storeorders: 'طلبات الموقع', sales: 'حركة البيع', tempsale: 'البيع المؤقت', care: 'رسايل العملاء', bags: 'الحقائب', home: 'الرئيسية',
    reports: 'التقارير', day: 'اليوم', profit: 'الربح والهامش', dayclose: 'تقفيل اليوم', cash: 'الخزن', pay: 'المدفوعات', stockval: 'قيمة المخزون', overstock: 'الأوفر ستوك',
    itemmove: 'حركة صنف', retlist: 'كشف المرتجعات', season: 'قبل الموسم',
  };
  const WORDS = [...Object.values(T), ...CHIPS, ...Object.values(PAGE).map((p) => T.openPage.replace('{0}', p))];

  // ---------- pure helpers (tests/ask.cjs) ----------
  const tpl = (s, ...a) => String(s).replace(/\{(\d+)\}/g, (_, i) => (a[+i] == null ? '' : a[+i]));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, 1200);
  const newCid = () => (Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6));   // the chat's id on the laptop
  // «2026-12-21 11:50:00» (the pharmacy's clock, Cairo) → «11:50» today, «20/12 11:50» another day; '' when unreadable
  function asofText(asof, today) {
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(asof || ''));
    if (!m) return '';
    const hm = m[4] + ':' + m[5];
    return tpl(T.asof, m[1] + '-' + m[2] + '-' + m[3] === today ? hm : Number(m[3]) + '/' + Number(m[2]) + ' ' + hm);
  }
  // the last turns, for the function (it keeps the thread: «هو / ده» = what we talked about last)
  function historyOf(msgs) {
    return msgs.filter((m) => m && m.text && !m.pending).slice(-8).map((m) => ({ who: m.who === 'me' ? 'me' : 'adam', text: clean(m.text) }));
  }
  const ctxOf = (msgs) => { for (let i = msgs.length - 1; i >= 0; i--) { const m = msgs[i]; if (m.who === 'sys' && !m.pending) return m.ctx || null; } return null; };
  const cell = (s) => `<td><bdi>${esc(s)}</bdi></td>`;
  function tableHtml(t) {
    if (!t || !Array.isArray(t.head) || !Array.isArray(t.rows) || !t.rows.length) return '';
    return `<div class="ak-scroll"><table class="ak-tbl"><thead><tr>${t.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r) => `<tr>${(Array.isArray(r) ? r : []).map(cell).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  // an answer of the function (or an error / a waiting note) → the card's html
  // while he waits: what the brain says it is doing (owner 2026-12-31: «يتفاعل معايا زيك انت»); the line of this moment turns, the ones before it stay above it
  const notesOf = (v) => (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && x.trim()).slice(-4);
  function workHtml(notes) {
    const last = notes.length - 1;
    return `<div class="ak-msg ak-sys ak-work" aria-live="polite">${notes.map((n, i) => `<p class="ak-step${i === last ? ' ak-now' : ''}">${i === last ? '<span class="ak-dots" aria-hidden="true"></span>' : ''}<span class="notr">${esc(n)}</span></p>`).join('')}</div>`;
  }
  function cardHtml(m, today) {
    if (m.pending && notesOf(m.notes).length) return workHtml(notesOf(m.notes));
    if (m.pending) return `<div class="ak-msg ak-sys ak-wait"><span class="ak-dots" aria-hidden="true"></span>${esc(m.waiting ? T.waitLaptop : T.thinking)}</div>`;
    if (m.err) return `<div class="ak-msg ak-sys ak-bad">${esc(m.err)}</div>`;
    const a = m.a || {};
    const text = esc(a.text || m.text || T.noAnswer);
    const op = m.op && root.AskerAskOps ? root.AskerAskOps.html(m.op) : m.noCard ? `<p class="ak-bad">${esc(T.noCard)}</p>` : '';   // the operation's card (ar/ask-ops.js)
    const lines = Array.isArray(a.lines) && a.lines.length ? `<ul class="ak-lines">${a.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '';
    const foot = [];
    const stamp = [a.source, asofText(a.asof, today)].filter(Boolean).join(' · ');
    if (stamp) foot.push(`<span class="ak-src">${esc(stamp)}</span>`);
    if (a.open && a.open.customer) foot.push(`<button type="button" class="ak-go" data-ak-cust="${esc(a.open.customer)}">${esc(T.openAccount)}</button>`);
    else if (a.open && a.open.vendor) foot.push(`<button type="button" class="ak-go" data-ak-vend="${esc(a.open.vendor)}">${esc(T.openAccount)}</button>`);
    else if (a.open_tab && PAGE[a.open_tab]) foot.push(`<button type="button" class="ak-go" data-ak-tab="${esc(a.open_tab)}">${esc(tpl(T.openPage, PAGE[a.open_tab]))}</button>`);
    return `<div class="ak-msg ak-sys"><div class="ak-text">${text}</div>${lines}${tableHtml(a.table)}${op}${foot.length ? `<div class="ak-foot">${foot.join('')}</div>` : ''}</div>`;
  }
  const mineHtml = (m) => `<div class="ak-msg ak-me">${esc(m.text)}</div>`;

  const api = { T, CHIPS, PAGE, WORDS, tpl, clean, newCid, asofText, historyOf, ctxOf, tableHtml, cardHtml, mineHtml };
  root.AskerAskLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const db = () => root.AskerApp && root.AskerApp.client;
  const FN = 'asker-adam';
  const WAIT_MS = 360000;   // the laptop gets six minutes: on a slow line a hard answer has taken two and a half
  let msgs = [], busy = false, gen = 0, cid = newCid();
  const today = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  // the function's own message when it refuses
  async function call(body) {
    const { data, error } = await db().functions.invoke(FN, { body });
    if (!error) return data;
    let msg = error.message || String(error);
    try { const j = await error.context.json(); if (j && j.message) msg = j.message; } catch (e) { /* the plain message */ }
    throw new Error(msg);
  }
  // the phone only (owner 2026-12-21: «المشكله على الموبايل بس»; the computer's face was fine and stays as it was):
  // the conversation takes exactly the room between its top and the bottom bars, so the typing row and the 🎤 are in reach without scrolling (the bars' room is
  // the page's own bottom padding; the computer's face has almost none)
  const inCard = () => { const e = document.activeElement; return e && e.closest && e.closest('.ak-op') && /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) ? e : null; };
  function fit() {
    const p = $('askPanel'), box = $('akChat'), dock = $('akDock');
    if (!p || !box || !dock || !box.getClientRects().length) return;
    if (document.documentElement.classList.contains('desk-in')) { box.style.height = box.style.minHeight = box.style.maxHeight = ''; p.style.removeProperty('--ak-under'); return; }
    const under = parseFloat(root.getComputedStyle(document.body).paddingBottom) || 0;
    p.style.setProperty('--ak-under', under + 'px');
    const top = box.getBoundingClientRect().top + (root.scrollY || 0);
    box.style.minHeight = '0';
    box.style.maxHeight = 'none';
    box.style.height = Math.max(140, Math.floor(root.innerHeight - top - dock.offsetHeight - under - 8)) + 'px';
    const at = inCard();   // he is typing in a card: it stays in view
    if (at) at.scrollIntoView({ block: 'nearest' }); else toLast(box);
  }
  // the end of the conversation; an answer taller than the box is shown from its first line, not its last
  function toLast(box) {
    box.scrollTop = box.scrollHeight;
    const last = box.lastElementChild;
    if (last && !last.classList.contains('ak-me') && last.offsetHeight > box.clientHeight) box.scrollTop += last.getBoundingClientRect().top - box.getBoundingClientRect().top - 4;
  }
  function draw() {
    const box = $('akChat');
    if (!box) return;
    const t = today();
    box.innerHTML = (msgs.length ? '' : `<div class="ak-msg ak-sys ak-hello"><div class="ak-text">${esc(T.hello)}</div></div>`) +
      msgs.map((m) => (m.who === 'me' ? mineHtml(m) : cardHtml(m, t))).join('');
    fit();
    toLast(box);
    const send = $('akSend'), input = $('akInput');
    if (send) send.disabled = busy;
    if (input) input.disabled = busy;
    const clr = $('akClear');
    if (clr) clr.hidden = !msgs.length;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function waitLaptop(id, mine, saw) {
    const chat = cid, from = Date.now();
    while (Date.now() - from < WAIT_MS) {
      await sleep(Date.now() - from < 30000 ? 1500 : 3000);   // most answers come in half a minute
      if (mine !== gen) return null;
      let r;
      try { r = await call({ action: 'poll', id, cid: chat }); } catch (e) { continue; }
      if (r && (r.status === 'done' || r.status === 'error')) return r;
      if (r && mine === gen && saw) saw(notesOf(r.notes));
    }
    return { status: 'error', text: T.slow };
  }
  async function send(raw) {
    const text = clean(raw);
    if (!text || busy) return;
    if (!db()) return;
    busy = true;
    const mine = gen;
    const hist = historyOf(msgs), ctx = ctxOf(msgs);
    msgs.push({ who: 'me', text });
    const pend = { who: 'sys', pending: true };
    msgs.push(pend);
    const input = $('akInput');
    if (input) input.value = '';
    draw();
    try {
      const cards = root.AskerAskOps ? root.AskerAskOps.note() : '';   // what became of the cards shown so far
      const a = await call({ text, history: hist, ctx, cid, ...(cards ? { cards } : {}) });
      if (mine !== gen) return;
      pend.pending = false; pend.a = a; pend.text = a && a.text; pend.ctx = a && a.ctx;
      if (a && a.handoff && a.id) {
        pend.pending = true; pend.waiting = true; draw();
        const r = await waitLaptop(a.id, mine, (notes) => { if (notes.length && notes.join('|') !== (pend.notes || []).join('|')) { pend.notes = notes; draw(); } });
        if (mine !== gen || !r) return;
        pend.pending = false; pend.waiting = false;
        pend.a = { text: r.text || T.noAnswer, table: r.table, source: r.source, open_tab: r.open_tab, op: r.op }; pend.text = r.text || T.noAnswer;
        if (r.status === 'error' && !r.text) { pend.err = T.failShort; }
      }
    } catch (e) {
      if (mine !== gen) return;
      pend.pending = false; pend.waiting = false;
      pend.err = e && e.message ? tpl(T.fail, e.message) : T.failShort;
    }
    if (!pend.err && pend.a && pend.a.op && root.AskerAskOps) pend.op = root.AskerAskOps.start(pend.a.op, () => { const box = $('akChat'); if (box && msgs[msgs.length - 1] === pend) toLast(box); });
    if (!pend.err && pend.a && pend.a.op && !pend.op) pend.noCard = true;   // proposed, but not a card this page can show: said, never silent
    busy = false;
    draw();
  }
  function chipsHtml() { return CHIPS.map((c) => `<button type="button" class="ak-chip" data-ak-q="${esc(c)}">${esc(c)}</button>`).join(''); }
  function clear() { gen++; msgs = []; root.AskerAskOps?.clear(); busy = false; cid = newCid(); draw(); $('akInput')?.focus(); }
  function bind() {
    const p = $('askPanel');
    if (!p || p.dataset.bound) return;
    p.dataset.bound = '1';
    if ($('akChips')) $('akChips').innerHTML = chipsHtml();
    const mic = $('akMic');
    if (mic && root.AskerVoice) mic.innerHTML = root.AskerVoice.button('#akInput', T.mic);
    $('akForm')?.addEventListener('submit', (e) => { e.preventDefault(); send($('akInput')?.value); });
    root.AskerAskOps?.bind(p);
    // the phone: while he types in a card the question's row gives it its room (the keyboard takes half the screen); it comes back a moment after, never under his tap
    let away = null;
    p.addEventListener('focusin', () => { clearTimeout(away); if (inCard()) { p.classList.add('ak-typing'); root.requestAnimationFrame?.(fit); } });
    p.addEventListener('focusout', () => { clearTimeout(away); away = setTimeout(() => { if (!inCard()) { p.classList.remove('ak-typing'); } }, 400); });
    p.addEventListener('click', (e) => {
      const q = e.target.closest('[data-ak-q]');
      if (q) { send(q.dataset.akQ); return; }
      if (e.target.closest('[data-ak="back"]')) { root.AskerApp?.showTab?.('home'); return; }
      if (e.target.closest('#akClear')) { clear(); return; }
      const tab = e.target.closest('[data-ak-tab]');
      if (tab) { root.AskerApp?.showTab?.(tab.dataset.akTab); return; }
      const c = e.target.closest('[data-ak-cust]'), v = e.target.closest('[data-ak-vend]');
      if (c) root.AskerAdamLib?.run?.({ verb: 'cust', arg: c.dataset.akCust });
      else if (v) root.AskerAdamLib?.run?.({ verb: 'vend', arg: v.dataset.akVend });
    });
  }
  function open() { bind(); draw(); root.AskerAskOps?.tick(); root.requestAnimationFrame?.(fit); if (!root.matchMedia || !root.matchMedia('(pointer: coarse)').matches) $('akInput')?.focus(); }
  function close() { root.AskerVoice?.cancel?.(); }
  root.addEventListener?.('resize', () => root.requestAnimationFrame?.(fit));
  root.AskerAsk = { open, close };
})(typeof window === 'undefined' ? globalThis : window);
