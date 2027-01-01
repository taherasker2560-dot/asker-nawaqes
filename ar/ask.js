/* «🔎 اسأل السيستم» (owner 2026-12-21: «لما افتحه الاقى فيه مكان اسال فيه عن اى حاجه محتاحه اعرفها من السيستم … اسال بطريقتى زى ما بكلمك انت هنا و يفهمنى»; «ا» on the mockup):
   a question box inside the system, on the phone and in «أجزا على الكمبيوتر» (one code, two faces). He types (or dictates with the 🎤) the way he talks; the function asker-adam
   (its web branch, supabase/functions/asker-adam/index.ts: his own sign-in, owner only). ONE brain (owner 12-22: the answers were not good enough): with the laptop awake every
   question goes to Claude there, which keeps the whole chat (one id per chat, «محادثة جديدة» starts another) and reads the data itself. The answer: text, a small table when
   it is a list, the source under it, and a button to open the page it comes from.
   An operation he asks for (owner 2026-12-30: «انا عاوز كل العمليات») comes back as a proposal and shows as a CARD under the answer (ar/ask-ops.js): nothing is recorded, sent or
   changed until he presses «نفّذ» on it. With the laptop off the function answers the simple questions itself (Gemini picks a ready report) and says so for the rest, operations
   included. Nothing here is ever spoken aloud.
   A photo goes with the question (owner 2027-01-01: «ابنى زرار الصور جواه عشان لما احتاجه يعملى حاجه بصورة»): the 📷 beside the 🎤, one or several pages, any photo. It is made
   smaller here, kept where the purchase photos are kept, and the brain on the laptop looks at it. Sending a photo enters nothing: an invoice goes on the invoices' road only from its card.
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
    placeholder: 'اكتب سؤالك…',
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
    photo: 'صورة', dropPhoto: 'شيل الصورة', onePhoto: 'صورة واحدة. اكتب أو قول عاوز فيها إيه.', twoPhotos: 'صفحتين. اكتب أو قول عاوز فيها إيه.', nPhotos: '{0} صور. اكتب أو قول عاوز فيها إيه.',
    lookOne: 'شوف الصورة دي', lookMany: 'شوف الصور دي', sending: 'برفع الصورة…', photoFail: 'الصورة ما اترفعتش: {0}. لسه عندك تحت، دوس «ابعت» تاني.', photoBig: 'الصورة أكبر من 8 ميجا.', photoMax: 'لحد 6 صور في المرة.',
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
  // ---------- his photos ----------
  const MAX_PICS = 6, SIDE = 2200;
  // the longest side at most SIDE: enough to read a paper's small print, and a fifth of the phone's own file on the line
  function shrinkTo(w, h, max) { const k = Math.min(1, (max || SIDE) / Math.max(w, h, 1)); return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }; }
  const picsHint = (n) => (n === 1 ? T.onePhoto : n === 2 ? T.twoPhotos : tpl(T.nPhotos, n));
  const thumb = (p) => (p.kind === 'pdf' ? '<span class="ak-pdf">PDF</span>' : `<img src="${esc(p.url)}" alt="">`);
  function picsHtml(list) {
    if (!list.length) return '';
    return list.map((p, i) => `<span class="ak-pic">${thumb(p)}<button type="button" class="ak-pic-x" data-ak-drop="${i}" aria-label="${esc(T.dropPhoto)}">×</button></span>`).join('') + `<span class="ak-pic-t">${esc(picsHint(list.length))}</span>`;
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
    if (m.pending) return `<div class="ak-msg ak-sys ak-wait"><span class="ak-dots" aria-hidden="true"></span>${esc(m.sending ? T.sending : m.waiting ? T.waitLaptop : T.thinking)}</div>`;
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
  const mineHtml = (m) => `<div class="ak-msg ak-me">${(m.pics || []).length ? `<div class="ak-pics-in">${m.pics.map(thumb).join('')}</div>` : ''}${esc(m.text)}</div>`;

  const api = { T, CHIPS, PAGE, WORDS, tpl, clean, newCid, asofText, historyOf, ctxOf, tableHtml, cardHtml, mineHtml, shrinkTo, picsHtml, MAX_PICS };
  root.AskerAskLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const db = () => root.AskerApp && root.AskerApp.client;
  const FN = 'asker-adam';
  const WAIT_MS = 360000;   // the laptop gets six minutes: on a slow line a hard answer has taken two and a half
  let msgs = [], busy = false, gen = 0, cid = newCid(), pics = [];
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
    const cam = $('akPhoto');
    if (cam) { cam.disabled = busy; cam.closest('label')?.classList.toggle('off', busy); }
  }
  function drawPics(note) {
    const box = $('akPics');
    if (!box) return;
    box.innerHTML = picsHtml(pics) + (note ? `<span class="ak-pic-t ak-bad">${esc(note)}</span>` : '');
    box.hidden = !box.innerHTML;
    fit();
  }
  // a phone's photo is 3-6 MB: made smaller (and turned upright) before it goes up. What cannot be drawn here goes as it is
  async function small(file) {
    if (root.AskerDocsLib.fileKind(file.type, file.name) === 'pdf' || (/jpe?g/i.test(file.type) && file.size < 500 * 1024)) return file;
    let bmp = null;
    try {
      bmp = await root.createImageBitmap(file, { imageOrientation: 'from-image' });
      const s = shrinkTo(bmp.width, bmp.height), c = document.createElement('canvas');
      c.width = s.w; c.height = s.h;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, s.w, s.h); g.drawImage(bmp, 0, 0, s.w, s.h);   // a see-through picture gets white behind it, not black
      const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
      return b && (b.size < file.size || !/jpe?g|png/i.test(file.type)) ? b : file;
    } catch (e) { return file; } finally { bmp?.close?.(); }
  }
  async function addPics(files) {
    let note = '';
    for (const f of files) {
      if (pics.length >= MAX_PICS) { note = T.photoMax; break; }
      const b = await small(f);
      if (b.size > root.AskerDocsLib.MAX_BYTES) { note = T.photoBig; continue; }
      pics.push({ blob: b, type: b.type || f.type || 'image/jpeg', name: f.name, kind: root.AskerDocsLib.fileKind(b.type || f.type, f.name), url: root.URL.createObjectURL(b), path: '' });
    }
    drawPics(note);
    if (!root.matchMedia || !root.matchMedia('(pointer: coarse)').matches) $('akInput')?.focus();
  }
  // where the invoices' photos are kept, by the photo's own hash: the same photo is kept once, and one that went up before the line broke does not go up again
  async function upload(p) {
    if (p.path) return p.path;
    const hash = [...new Uint8Array(await root.crypto.subtle.digest('SHA-256', await p.blob.arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
    const path = root.AskerDocsLib.docPath(hash, p.type, p.name, today());
    const { error } = await db().storage.from('ar-inbox').upload(path, p.blob, { contentType: p.type, upsert: false });
    if (error && !/exist|duplicate/i.test(error.message || '')) throw new Error(error.message || String(error));
    p.path = path;
    return path;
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
    const mypics = pics, text = clean(raw) || (mypics.length ? (mypics.length > 1 ? T.lookMany : T.lookOne) : '');
    if (!text || busy) return;
    if (!db()) return;
    busy = true;
    const mine = gen;
    const hist = historyOf(msgs), ctx = ctxOf(msgs);
    const me = { who: 'me', text, ...(mypics.length ? { pics: mypics } : {}) };
    msgs.push(me);
    const pend = { who: 'sys', pending: true };
    msgs.push(pend);
    pics = []; drawPics();
    const input = $('akInput');
    if (input) input.value = '';
    draw();
    let photos = [];
    if (mypics.length) {
      pend.sending = true; draw();
      try { photos = await Promise.all(mypics.map(upload)); } catch (e) {
        if (mine !== gen) return;
        // nothing was asked: his words and his photos come back to the row
        msgs = msgs.filter((m) => m !== me && m !== pend); pics = mypics; busy = false;
        if (input) input.value = clean(raw);
        draw(); drawPics(tpl(T.photoFail, e && e.message ? e.message : '')); return;
      }
      if (mine !== gen) return;
      pend.sending = false; draw();
    }
    try {
      const cards = root.AskerAskOps ? root.AskerAskOps.note() : '';   // what became of the cards shown so far
      const a = await call({ text, history: hist, ctx, cid, ...(photos.length ? { photos } : {}), ...(cards ? { cards } : {}) });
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
  function clear() { gen++; for (const p of [...pics, ...msgs.flatMap((m) => m.pics || [])]) root.URL.revokeObjectURL(p.url); pics = []; drawPics(); msgs = []; root.AskerAskOps?.clear(); busy = false; cid = newCid(); draw(); $('akInput')?.focus(); }
  function bind() {
    const p = $('askPanel');
    if (!p || p.dataset.bound) return;
    p.dataset.bound = '1';
    if ($('akChips')) $('akChips').innerHTML = chipsHtml();
    const mic = $('akMic');
    if (mic && root.AskerVoice) mic.innerHTML = root.AskerVoice.button('#akInput', T.mic);
    $('akForm')?.addEventListener('submit', (e) => { e.preventDefault(); send($('akInput')?.value); });
    $('akPhoto')?.addEventListener('change', (e) => { const f = [...(e.target.files || [])]; e.target.value = ''; if (f.length && !busy) addPics(f); });
    root.AskerAskOps?.bind(p);
    // the phone: while he types in a card the question's row gives it its room (the keyboard takes half the screen); it comes back a moment after, never under his tap
    let away = null;
    p.addEventListener('focusin', () => { clearTimeout(away); if (inCard()) { p.classList.add('ak-typing'); root.requestAnimationFrame?.(fit); } });
    p.addEventListener('focusout', () => { clearTimeout(away); away = setTimeout(() => { if (!inCard()) { p.classList.remove('ak-typing'); } }, 400); });
    p.addEventListener('click', (e) => {
      const q = e.target.closest('[data-ak-q]');
      if (q) { send(q.dataset.akQ); return; }
      if (e.target.closest('[data-ak="back"]')) { root.AskerApp?.showTab?.('home'); return; }
      const drop = e.target.closest('[data-ak-drop]');
      if (drop) { if (!busy) { for (const x of pics.splice(Number(drop.dataset.akDrop), 1)) root.URL.revokeObjectURL(x.url); drawPics(); } return; }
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
