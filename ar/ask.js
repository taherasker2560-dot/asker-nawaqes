/* «🔎 اسأل السيستم» (owner 2026-12-21: «لما افتحه الاقى فيه مكان اسال فيه عن اى حاجه محتاحه اعرفها من السيستم … اسال بطريقتى زى ما بكلمك انت هنا و يفهمنى»; «ا» on the mockup):
   a question box inside the system, on the phone and in «أجزا على الكمبيوتر» (one code, two faces). He types (or dictates with the 🎤) the way he talks; the function asker-adam
   (its web branch, supabase/functions/asker-adam/index.ts: his own sign-in, owner only). ONE brain (owner 12-22: the answers were not good enough): with the laptop awake every
   question goes to Claude there, which keeps the whole chat (one id per chat, «محادثة جديدة» starts another) and reads the data itself. The answer: text, a small table when
   it is a list, the source under it, and a button to open the page it comes from.
   An operation he asks for (owner 2026-12-30: «انا عاوز كل العمليات») comes back as a proposal and shows as a CARD under the answer (ar/ask-ops.js): nothing is recorded, sent or
   changed until he presses «نفّذ» on it. With the laptop off the function answers the simple questions itself (Gemini picks a ready report) and says so for the rest, operations
   included. Nothing typed here is ever spoken aloud; only «🗣️ كلّمني» is (ar/ask-talk.js, owner 2027-01-02): he talks, and the same conversation answers him with its voice.
   A photo goes with the question (owner 2027-01-01: «ابنى زرار الصور جواه عشان لما احتاجه يعملى حاجه بصورة»): the 📷 beside the 🎤, one or several pages, any photo. It is made
   smaller here, kept where the purchase photos are kept, and the brain on the laptop looks at it. Sending a photo enters nothing: an invoice goes on the invoices' road only from its card.
   Since 2027-01-02 (his words: «زرار رفع الصور يفتح على قايمه فيها ملفات لوحدها و صور لوحدها … ملف اكسيل او ملف بى دى اف») the button is a 📎 with a small list: the camera (on a
   phone), photos, files (PDF, Excel, CSV). The box he writes in grows with his words and is small again once they are sent.
   A paper of the purchases group he asks to SEE («عايز صوره الفاتوره نفسها») comes under the answer as its own photo: the laptop puts a copy in his private store for a week
   (asker-private/papers/, read by his own sign-in only), a tap opens it over the whole screen (ar/paper-view.js).
   The conversation stays in memory while the page is open (never saved on the phone). Owner only: a staff member's tab is turned into «home» (ar/staff.js). */
(function (root) {
  'use strict';
  // ---------- every fixed text (the English lines are in ar/i18n-en.js, checked in tests/ask.cjs) ----------
  const T = {
    noCard: 'العملية دي ما طلعتش على كارت، ومفيش حاجة اتنفذت. قولها تاني.',
    title: '🔎 اسأل السيستم',
    back: '‹ رجوع',
    hello: 'اسألني عن أي حاجة في الصيدلية، أو اطلب مني عملية، واكتب زي ما بتكلمني.',
    hint: 'الأرقام بتتحسب من داتا السيستم، وممكن تتأخر عن فارمافلاي لحد 10 دقايق. أي عملية تطلبها بتظهر على كارت، ومبتتنفذش غير لما تدوس «نفّذ»، أو تقول «أيوه» لما تتقري عليك.',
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
    add: 'ارفع صورة أو ملف', addCam: 'كاميرا', addPics: 'صور', addFiles: 'ملفات', addFilesSub: 'PDF أو إكسيل', dropPhoto: 'شيل الصورة', dropFile: 'شيل الملف', onePhoto: 'صورة واحدة. اكتب أو قول عاوز فيها إيه.', twoPhotos: 'صفحتين. اكتب أو قول عاوز فيها إيه.', nPhotos: '{0} صور. اكتب أو قول عاوز فيها إيه.',
    lookOne: 'شوف الصورة دي', lookMany: 'شوف الصور دي', sending: 'برفع الصورة…', photoFail: 'الصورة ما اترفعتش: {0}. لسه عندك تحت، دوس «ابعت» تاني.', photoBig: 'الصورة أكبر من 8 ميجا.', photoMax: 'لحد 6 صور في المرة.',
    oneFile: 'ملف واحد. اكتب أو قول عاوز فيه إيه.', twoFiles: 'ملفين. اكتب أو قول عاوز فيهم إيه.', nFiles: '{0} ملفات. اكتب أو قول عاوز فيهم إيه.', mixed: 'صور وملفات ({0}). اكتب أو قول عاوز فيهم إيه.',
    lookFile: 'شوف الملف ده', lookFiles: 'شوف الملفات دي', sendingFile: 'برفع الملف…', fileFail: 'الملف ما اترفعش: {0}. لسه عندك تحت، دوس «ابعت» تاني.', fileBig: 'الملف أكبر من 8 ميجا.', fileKind: 'الملف ده مش PDF ولا إكسيل.', filesMax: 'لحد 6 في المرة.',
    paperFrom: 'من أرشيف ورق الجروب', paperBig: 'دوس تكبّرها', paperOpen: 'دوس تفتحه', paperWait: 'بجيب صورة الورقة…', paperFail: 'صورة الورقة ما وصلتش. دوس تاني.', paperPage: 'صورة {0}',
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
  const picsHint = (list) => {
    const n = list.length, f = list.filter((p) => p.kind === 'pdf' || p.kind === 'sheet').length;
    if (f && f < n) return tpl(T.mixed, n);
    return f ? (n === 1 ? T.oneFile : n === 2 ? T.twoFiles : tpl(T.nFiles, n)) : n === 1 ? T.onePhoto : n === 2 ? T.twoPhotos : tpl(T.nPhotos, n);
  };
  // what he may send: a photo, a PDF, a sheet (Excel, CSV); anything else is refused by name
  const extOf = (name) => (/\.([a-z0-9]{2,5})$/i.exec(String(name || '')) || ['', ''])[1].toLowerCase();
  function kindOf(type, name) {
    const x = extOf(name), t = String(type || '');
    if (/pdf/i.test(t) || x === 'pdf') return 'pdf';
    if (/^(xlsx|xlsm|xls|csv)$/.test(x) || /spreadsheetml|ms-excel|(^|\/)(csv|comma-separated-values)$/i.test(t)) return 'sheet';
    return /^image\//i.test(t) || /^(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/.test(x) ? 'image' : '';
  }
  // the sheet's place keeps what it is: the laptop opens it by its ending
  const sheetExt = (type, name) => { const x = extOf(name); return /^(xlsx|xlsm|xls|csv)$/.test(x) ? x : /spreadsheetml/i.test(type || '') ? 'xlsx' : /csv|comma/i.test(type || '') ? 'csv' : 'xls'; };
  // the file's own name goes with the question (the brackets and bars are the queue's own marks)
  const nameOf = (name) => String(name || '').replace(/[\[\]|\u0000-\u001f\u200e\u200f\u202a-\u202e]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  const isFile = (p) => p.kind === 'pdf' || p.kind === 'sheet';
  const thumb = (p) => (isFile(p) ? `<span class="ak-pdf"><b>${p.kind === 'pdf' ? 'PDF' : 'Excel'}</b><bdi class="notr">${esc(p.name)}</bdi></span>` : `<img src="${esc(p.url)}" alt="">`);
  function picsHtml(list) {
    if (!list.length) return '';
    return list.map((p, i) => `<span class="ak-pic${isFile(p) ? ' ak-doc' : ''}">${thumb(p)}<button type="button" class="ak-pic-x" data-ak-drop="${i}" aria-label="${esc(isFile(p) ? T.dropFile : T.dropPhoto)}">×</button></span>`).join('') + `<span class="ak-pic-t">${esc(picsHint(list))}</span>`;
  }
  const ctxOf = (msgs) => { for (let i = msgs.length - 1; i >= 0; i--) { const m = msgs[i]; if (m.who === 'sys' && !m.pending) return m.ctx || null; } return null; };
  const cell = (s) => `<td><bdi>${esc(s)}</bdi></td>`;
  function tableHtml(t) {
    if (!t || !Array.isArray(t.head) || !Array.isArray(t.rows) || !t.rows.length) return '';
    return `<div class="ak-scroll"><table class="ak-tbl"><thead><tr>${t.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r) => `<tr>${(Array.isArray(r) ? r : []).map(cell).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  // ---------- the papers he asked to see ----------
  const PAPER_RE = /^papers\/[a-z0-9]{32,64}\.json$/;
  // the reply's papers → what the card shows; anything that is not a paper's own place is left out
  const papersOf = (a) => (a && Array.isArray(a.papers) ? a.papers : []).filter((p) => p && PAPER_RE.test(String(p.p || ''))).slice(0, 6).map((p) => ({ path: p.p, title: String(p.t || ''), at: String(p.at || ''), state: 'wait', url: '', pdf: false }));
  // «2026-12-03 15:03» → «3/12 · 3:03 م»
  function paperWhen(at) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(at || ''));
    if (!m) return '';
    const h = Number(m[4]);
    return Number(m[3]) + '/' + Number(m[2]) + (m[4] ? ' · ' + (h % 12 || 12) + ':' + m[5] + (h < 12 ? ' ص' : ' م') : '');
  }
  const paperTile = (p, k, many) => `<button type="button" class="ak-paper ak-p-${p.state}" data-ak-paper="${esc(k)}" aria-label="${esc([p.title, p.state === 'ok' ? (p.pdf ? T.paperOpen : T.paperBig) : p.state === 'bad' ? T.paperFail : T.paperWait].filter(Boolean).join('. '))}">${
    p.state === 'ok' ? (p.pdf ? '<span class="ak-pdf"><b>PDF</b></span>' : `<img src="${esc(p.url)}" alt="">`) + `<span class="ak-p-b"><i aria-hidden="true">${p.pdf ? '📄' : '🔍'}</i> <span>${esc(p.pdf ? T.paperOpen : many ? tpl(T.paperPage, many) : T.paperBig)}</span></span>`
      : p.state === 'bad' ? `<span class="ak-bad">${esc(T.paperFail)}</span>` : `<span class="ak-dots" aria-hidden="true"></span><span>${esc(T.paperWait)}</span>`}</button>`;
  function papersHtml(m) {
    const l = m.papers || [];
    if (!l.length) return '';
    const whens = [...new Set(l.map((p) => paperWhen(p.at)).filter(Boolean))];
    return `<div class="ak-papers${l.length > 1 ? ' ak-many' : ''}">${l.map((p, i) => paperTile(p, m.key + ':' + i, l.length > 1 ? i + 1 : 0)).join('')}</div><span class="ak-src"><span>${esc(T.paperFrom)}</span>${whens.length === 1 ? ` · <bdi>${esc(whens[0])}</bdi>` : ''}</span>`;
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
    if (m.pending) return `<div class="ak-msg ak-sys ak-wait"><span class="ak-dots" aria-hidden="true"></span>${esc(m.sending ? m.sending : m.waiting ? T.waitLaptop : T.thinking)}</div>`;
    if (m.err) return `<div class="ak-msg ak-sys ak-bad">${esc(m.err)}</div>`;
    const a = m.a || {};
    const text = esc(a.text || m.text || T.noAnswer);
    const op = m.op && root.AskerAskOps ? `<p class="ak-loud notr" data-ak-loud${m.loud ? '' : ' hidden'}>${m.loud ? '🔊 ' + esc(m.loud) : ''}</p>` + root.AskerAskOps.html(m.op) : m.noCard ? `<p class="ak-bad">${esc(T.noCard)}</p>` : '';   // the operation's card (ar/ask-ops.js)
    const lines = Array.isArray(a.lines) && a.lines.length ? `<ul class="ak-lines">${a.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '';
    const foot = [];
    const stamp = [a.source, asofText(a.asof, today)].filter(Boolean).join(' · ');
    if (stamp) foot.push(`<span class="ak-src">${esc(stamp)}</span>`);
    if (a.open && a.open.customer) foot.push(`<button type="button" class="ak-go" data-ak-cust="${esc(a.open.customer)}">${esc(T.openAccount)}</button>`);
    else if (a.open && a.open.vendor) foot.push(`<button type="button" class="ak-go" data-ak-vend="${esc(a.open.vendor)}">${esc(T.openAccount)}</button>`);
    else if (a.open_tab && PAGE[a.open_tab]) foot.push(`<button type="button" class="ak-go" data-ak-tab="${esc(a.open_tab)}">${esc(tpl(T.openPage, PAGE[a.open_tab]))}</button>`);
    return `<div class="ak-msg ak-sys"><div class="ak-text">${text}</div>${lines}${papersHtml(m)}${tableHtml(a.table)}${op}${foot.length ? `<div class="ak-foot">${foot.join('')}</div>` : ''}</div>`;
  }
  const mineHtml = (m) => `<div class="ak-msg ak-me">${(m.pics || []).length ? `<div class="ak-pics-in">${m.pics.map(thumb).join('')}</div>` : ''}${esc(m.text)}</div>`;

  const api = { T, CHIPS, PAGE, WORDS, tpl, clean, newCid, asofText, historyOf, ctxOf, tableHtml, cardHtml, mineHtml, shrinkTo, picsHtml, MAX_PICS, kindOf, sheetExt, nameOf, papersOf, paperWhen, papersHtml };
  root.AskerAskLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const db = () => root.AskerApp && root.AskerApp.client;
  const talk = () => root.AskerAskTalk;   // «كلّمني»: told what happens here
  const FN = 'asker-adam';
  const host = () => root.AdamHost;   // Adam's app (ar/ask-talk.js): this page is the brain's conversation inside it, and its pages open in the system's own app
  const WAIT_MS = 360000;   // the laptop gets six minutes: on a slow line a hard answer has taken two and a half
  let msgs = [], busy = false, gen = 0, cid = newCid(), pics = [], keys = 0, quick = [];
  // Adam closes this page when he has been quiet for a while: called again within the half hour, it is the same conversation for the brain
  const KEEP = 'asker-adam-chat', HALF = 30 * 60e3;
  const keep = () => { if (host()) try { localStorage.setItem(KEEP, JSON.stringify({ cid, at: Date.now() })); } catch (e) { /* a new one then */ } };
  if (host()) try { const k = JSON.parse(localStorage.getItem(KEEP) || 'null'); if (k && /^[a-z0-9]{6,32}$/.test(k.cid) && Date.now() - k.at < HALF) cid = k.cid; } catch (e) { /* a new one */ }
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
    const add = $('akAdd');
    if (add) { add.disabled = busy; if (busy) menu(false); }
  }
  function drawPics(note) {
    const box = $('akPics');
    if (!box) return;
    box.innerHTML = picsHtml(pics) + (note ? `<span class="ak-pic-t ak-bad">${esc(note)}</span>` : '');
    box.hidden = !box.innerHTML;
    fit();
  }
  // the 📎's small list
  function menu(on) {
    const m = $('akMenu'), b = $('akAdd');
    if (!m || !b) return;
    m.hidden = !on; b.setAttribute('aria-expanded', on ? 'true' : 'false');
  }
  // the box he writes in: as tall as his words (up to two fifths of what the screen shows, then it scrolls inside), one line again when it is empty. On the phone a second line also
  // gives the box the whole width, with the buttons under it
  const seen = () => Math.round((root.visualViewport && root.visualViewport.height) || root.innerHeight || 600);
  let tallAt = 0;
  function grow(toEnd) {
    const t = $('akInput'), f = $('akForm'), p = $('askPanel');
    if (!t || !f || !t.getClientRects().length) return;
    const was = f.offsetHeight;
    t.style.height = 'auto';
    if (!t.value || (tallAt && t.value.length < tallAt - 6)) { f.classList.remove('ak-tall'); tallAt = 0; }
    const line = t.clientHeight;   // rows="1": one line
    if (t.value && !tallAt && t.scrollHeight > line + 4) { tallAt = t.value.length; f.classList.add('ak-tall'); }
    const max = Math.max(96, Math.round(seen() * 0.4)), need = t.scrollHeight + (t.offsetHeight - t.clientHeight);
    t.style.height = t.value ? Math.min(need, max) + 'px' : '';
    t.style.overflowY = need > max ? 'auto' : 'hidden';
    p?.style.setProperty('--ak-grow', Math.max(0, t.offsetHeight - line - 4) + 'px');
    if (toEnd) t.scrollTop = t.scrollHeight;
    if (f.offsetHeight !== was) fit();
  }
  // a phone's photo is 3-6 MB: made smaller (and turned upright) before it goes up. What cannot be drawn here goes as it is
  async function small(file) {
    if (kindOf(file.type, file.name) !== 'image' || (/jpe?g/i.test(file.type) && file.size < 500 * 1024)) return file;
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
      const kind = kindOf(f.type, f.name);
      if (!kind) { note = T.fileKind; continue; }
      if (pics.length >= MAX_PICS) { note = kind === 'image' ? T.photoMax : T.filesMax; break; }
      const b = await small(f);
      if (b.size > root.AskerDocsLib.MAX_BYTES) { note = kind === 'image' ? T.photoBig : T.fileBig; continue; }
      pics.push({ blob: b, type: b.type || f.type || (kind === 'image' ? 'image/jpeg' : 'application/octet-stream'), name: f.name, kind, url: root.URL.createObjectURL(b), path: '' });
    }
    drawPics(note);
    if (!root.matchMedia || !root.matchMedia('(pointer: coarse)').matches) $('akInput')?.focus();
  }
  // where the invoices' photos are kept, by the photo's own hash: the same photo is kept once, and one that went up before the line broke does not go up again
  async function upload(p) {
    if (p.path) return p.path;
    const hash = [...new Uint8Array(await root.crypto.subtle.digest('SHA-256', await p.blob.arrayBuffer()))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
    const path = p.kind === 'sheet' ? `docs/${today()}/${hash}.${sheetExt(p.type, p.name)}` : root.AskerDocsLib.docPath(hash, p.type, p.name, today());
    const { error } = await db().storage.from('ar-inbox').upload(path, p.blob, { contentType: p.type, upsert: false });
    if (error && !/exist|duplicate/i.test(error.message || '')) throw new Error(error.message || String(error));
    p.path = path;
    return path;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // one paper's photo, from his private store: {type, data} with the picture inside (the store keeps json only). The tile alone is drawn again, never the whole chat
  async function bring(m, i) {
    const p = m.papers[i], mine = gen, tile = () => document.querySelector(`#akChat [data-ak-paper="${m.key}:${i}"]`);
    const put = (state) => { p.state = state; const el = tile(); if (el) el.outerHTML = paperTile(p, m.key + ':' + i, m.papers.length > 1 ? i + 1 : 0); };
    put('wait');
    for (let n = 0; n < 4; n++) {
      if (n) await sleep(1500 * n);
      if (mine !== gen) return;
      try {
        const { data, error } = await db().storage.from('asker-private').download(p.path);
        if (error || !data) throw new Error(error ? error.message : 'empty');
        const j = JSON.parse(await data.text()), s = atob(j.data), b = new Uint8Array(s.length);
        for (let k = 0; k < s.length; k++) b[k] = s.charCodeAt(k);
        if (mine !== gen) return;
        p.pdf = /pdf/.test(j.type); p.url = root.URL.createObjectURL(new Blob([b], { type: p.pdf ? 'application/pdf' : /^image\/(jpeg|png|webp)$/.test(j.type) ? j.type : 'image/jpeg' }));
        put('ok'); return;
      } catch (e) { /* once more */ }
    }
    if (mine === gen) put('bad');
  }
  function pressPaper(key) {
    const [k, i] = key.split(':'), m = msgs.find((x) => String(x.key) === k), p = m && m.papers && m.papers[+i];
    if (!p) return;
    if (p.state === 'bad') { bring(m, +i); return; }
    if (p.state !== 'ok') return;
    if (p.pdf) { root.open(p.url, '_blank', 'noopener'); return; }
    const l = m.papers.filter((x) => x.state === 'ok' && !x.pdf);
    root.AskerPaper?.open(l.map((x) => ({ src: x.url, title: [x.title, paperWhen(x.at)].filter(Boolean).join(' · ') })), l.indexOf(p));
  }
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
    const mypics = pics, files = mypics.filter(isFile).length, text = clean(raw) || (!mypics.length ? '' : files ? (mypics.length > 1 ? T.lookFiles : T.lookFile) : mypics.length > 1 ? T.lookMany : T.lookOne);
    if (!text || busy) return;
    if (!db()) return;
    busy = true;
    const mine = gen;
    const hist = historyOf(msgs), ctx = ctxOf(msgs);
    const me = { who: 'me', text, ...(mypics.length ? { pics: mypics } : {}) };
    msgs.push(me);
    const pend = { who: 'sys', pending: true };
    msgs.push(pend);
    pics = []; menu(false); drawPics();
    const input = $('akInput');
    if (input) { input.value = ''; grow(); }
    draw();
    const aloud = !!talk()?.on();
    const before = quick.splice(0).slice(-2).map((x) => x.replace(/ \/ /g, '، ')).join(' / ');
    keep();
    if (aloud) talk().sent();
    let photos = [];
    if (mypics.length) {
      pend.sending = files ? T.sendingFile : T.sending; draw();
      try { photos = await Promise.all(mypics.map(upload)); } catch (e) {
        if (mine !== gen) return;
        // nothing was asked: his words and his photos come back to the row
        msgs = msgs.filter((m) => m !== me && m !== pend); pics = mypics; busy = false;
        if (input) input.value = clean(raw);
        draw(); drawPics(tpl(files ? T.fileFail : T.photoFail, e && e.message ? e.message : '')); grow(true); talk()?.answered(null); return;
      }
      if (mine !== gen) return;
      pend.sending = false; draw();
    }
    try {
      const cards = root.AskerAskOps ? root.AskerAskOps.note() : '';   // what became of the cards shown so far
      const a = await call({ text, history: hist, ctx, cid, ...(photos.length ? { photos } : {}), ...(files ? { names: mypics.map((p) => (isFile(p) ? nameOf(p.name) : '')) } : {}), ...(cards ? { cards } : {}), ...(aloud ? { voice: true } : {}), ...(before ? { before } : {}) });
      if (mine !== gen) return;
      pend.pending = false; pend.a = a; pend.text = a && a.text; pend.ctx = a && a.ctx;
      if (a && a.handoff && a.id) {
        pend.pending = true; pend.waiting = true; draw();
        const r = await waitLaptop(a.id, mine, (notes) => { if (notes.length && notes.join('|') !== (pend.notes || []).join('|')) { pend.notes = notes; draw(); } });
        if (mine !== gen || !r) return;
        pend.pending = false; pend.waiting = false;
        pend.a = { text: r.text || T.noAnswer, table: r.table, source: r.source, open_tab: r.open_tab, op: r.op, papers: r.papers, say: r.say }; pend.text = r.text || T.noAnswer;
        if (r.status === 'error' && !r.text) { pend.err = T.failShort; }
      }
    } catch (e) {
      if (mine !== gen) return;
      pend.pending = false; pend.waiting = false;
      pend.err = e && e.message ? tpl(T.fail, e.message) : T.failShort;
    }
    if (!pend.err && pend.a && pend.a.op && root.AskerAskOps) pend.op = root.AskerAskOps.start(pend.a.op, () => { const box = $('akChat'); if (box && msgs[msgs.length - 1] === pend) toLast(box); });
    if (!pend.err && pend.a && pend.a.op && !pend.op) pend.noCard = true;   // proposed, but not a card this page can show: said, never silent
    const papers = pend.err ? [] : papersOf(pend.a);
    if (papers.length) { pend.papers = papers; pend.key = ++keys; }
    busy = false;
    draw();
    papers.forEach((_, i) => bring(pend, i));
    talk()?.answered(pend);
  }
  // what Adam answered by himself at once (a price, the stock): it is part of the conversation, here and for the brain's next answer
  function aside(q, a) {
    if (!q || !a) return;
    msgs.push({ who: 'me', text: q }, { who: 'sys', text: a, a: { text: a } });
    quick.push(`${q.slice(0, 90)} ← ${a.slice(0, 160)}`);
    draw();
  }
  // what «كلّمني» reads of a card, written above that card while it is the one he is asked about (o = null: none)
  function loud(text, o) {
    for (const m of msgs) {
      if (!m.op) continue;
      const t = m.op === o ? text : '', p = root.AskerAskOps?.at?.(m.op)?.previousElementSibling;
      if (t === (m.loud || '')) continue;
      m.loud = t;
      if (p && p.matches('[data-ak-loud]')) { p.hidden = !t; p.textContent = t ? '🔊 ' + t : ''; }
    }
    if (o && msgs[msgs.length - 1]?.op === o) toLast($('akChat'));
  }
  // the newest answer's card, when it still waits for him
  const pending = () => { const o = msgs[msgs.length - 1]?.op; return o && root.AskerAskOps && !['done', 'off', 'bad'].includes(root.AskerAskOps.spoken(o).s) ? o : null; };
  function chipsHtml() { return CHIPS.map((c) => `<button type="button" class="ak-chip" data-ak-q="${esc(c)}">${esc(c)}</button>`).join(''); }
  function clear() { gen++; for (const p of [...pics, ...msgs.flatMap((m) => [...(m.pics || []), ...(m.papers || [])])]) if (p.url) root.URL.revokeObjectURL(p.url); pics = []; drawPics(); msgs = []; root.AskerAskOps?.clear(); busy = false; quick = []; cid = newCid(); keep(); draw(); grow(); if (talk()?.on()) talk().cleared(); else $('akInput')?.focus(); }
  function bind() {
    const p = $('askPanel');
    if (!p || p.dataset.bound) return;
    p.dataset.bound = '1';
    if ($('akChips')) $('akChips').innerHTML = chipsHtml();
    const mic = $('akMic');
    if (mic && root.AskerVoice) mic.innerHTML = root.AskerVoice.button('#akInput', T.mic);
    $('akForm')?.addEventListener('submit', (e) => { e.preventDefault(); send($('akInput')?.value); });
    // «Enter» sends, as it always did here (the phone's own key says «send»); Shift+Enter on a computer is a new line
    let shift = false;
    const t = $('akInput');
    t?.addEventListener('keydown', (e) => { shift = e.shiftKey; });
    t?.addEventListener('beforeinput', (e) => { if (e.inputType !== 'insertLineBreak' && e.inputType !== 'insertParagraph') return; if (shift) return; e.preventDefault(); send(t.value); });
    t?.addEventListener('input', () => grow());
    t?.addEventListener('voice-text', () => grow(true));   // while he dictates (ar/voice.js)
    if ($('akCamRow')) $('akCamRow').hidden = !(root.matchMedia && root.matchMedia('(pointer: coarse)').matches);
    $('akAdd')?.addEventListener('click', () => menu($('akMenu')?.hidden !== false));
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest?.('#akMenu, #akAdd')) menu(false); });
    p.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('akMenu') && !$('akMenu').hidden) { e.stopPropagation(); menu(false); $('akAdd').focus(); } });
    for (const id of ['akCam', 'akPhoto', 'akFile']) $(id)?.addEventListener('change', (e) => { const f = [...(e.target.files || [])]; e.target.value = ''; menu(false); if (f.length && !busy) addPics(f); });
    root.AskerAskOps?.bind(p);
    talk()?.bind();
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
      const pap = e.target.closest('[data-ak-paper]');
      if (pap) { pressPaper(pap.dataset.akPaper); return; }
      const tab = e.target.closest('[data-ak-tab]');
      if (tab && host()) { host().open('go:' + tab.dataset.akTab); return; }
      if (tab) { root.AskerApp?.showTab?.(tab.dataset.akTab); return; }
      const c = e.target.closest('[data-ak-cust]'), v = e.target.closest('[data-ak-vend]');
      if (host() && (c || v)) { host().open(c ? 'cust:' + c.dataset.akCust : 'vend:' + v.dataset.akVend); return; }
      if (c) root.AskerAdamLib?.run?.({ verb: 'cust', arg: c.dataset.akCust });
      else if (v) root.AskerAdamLib?.run?.({ verb: 'vend', arg: v.dataset.akVend });
    });
  }
  function open() { bind(); draw(); grow(); root.AskerAskOps?.tick(); root.requestAnimationFrame?.(fit); if (!root.matchMedia || !root.matchMedia('(pointer: coarse)').matches) $('akInput')?.focus(); }
  function close() { talk()?.stop(); root.AskerVoice?.cancel?.(); menu(false); root.AskerPaper?.close?.(true); }
  root.addEventListener?.('resize', () => root.requestAnimationFrame?.(() => { fit(); grow(); }));
  root.AskerAsk = { open, close, send, loud, fit, pending, aside, busy: () => busy };
})(typeof window === 'undefined' ? globalThis : window);
