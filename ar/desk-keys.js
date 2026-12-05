/* «أجزا على الكمبيوتر» step 3 (owner 2026-12-05 «ابدأ», the mockup's step 3: «كيبورد البرنامج القديم في كل حتة: F1 دليل الشاشة وورقته
   المطبوعة، F4 حرف على كل زرار، والأسهم وEnter في أي قايمة»). The keys of the old program (pharmacy-system app/assets/kbd.js and its
   docs/shortcuts.md), on the system's own screens:
   - F1 (or ?) the guide of the screen you are in, built from the screen itself (what it lists is what works), with «اطبع الدليل كله»
     (one A4 sheet to hang by the counter);
   - F4 a letter on every button you can see: type it and it is pressed, so nothing needs the mouse, a screen made later included;
   - ↑ ↓ choose a row in any list or table (Home End PgUp PgDn too; ↓ from a search box goes down to its results), Enter = a tap on
     the chosen row, X = «⬇ Excel» of its table;
   - ] [ the next / previous small tab of the section; Esc one step back (out of a box, the chosen row, an open statement, a report);
   - the home: 1…9 its first nine buttons (their number is written on them); anywhere: Alt+N «ملاحظاتي», Alt+T the night look
     (Alt+0 the settings, Alt+1…6 the sections, F2 and F3 are in ar/desk.js);
   - «🧾 مراجعة الفواتير»: ↑ ↓ the next / previous invoice, Z its paper's photo; Enter stays «وافق ودخّلها» (ar/invoice-review.js).
   A thin line under every screen shows its keys (the mockup's). Keys are read by their PLACE on the keyboard (e.code), so they work with
   the Arabic or the English layout without switching. Only on the desk face (html.desk-in): the phone is untouched. */
(function () {
  'use strict';
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const on = () => root.classList.contains('desk-in');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const shown = (el) => {
    if (!el || !el.isConnected || el.hidden) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  };
  const typing = (el) => !!el && (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' ||
    (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|color|range|file|image)$/.test(el.type)));
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  // the key by its place: 'F1', 'Alt+KeyN', 'Shift+Slash', 'ArrowDown', 'Digit3'… (the Enter of the number pad = Enter)
  function combo(e) {
    const p = [];
    if (e.ctrlKey || e.metaKey) p.push('Ctrl');
    if (e.altKey) p.push('Alt');
    if (e.shiftKey && !/^Shift/.test(e.code)) p.push('Shift');
    p.push(e.code === 'NumpadEnter' ? 'Enter' : e.code);
    return p.join('+');
  }
  const panelOn = (id) => { const p = $(id); return !!p && !p.classList.contains('hidden') && shown(p); };

  // a window over the page (the item's sheet, «عمليات وتقارير», the settings, a bag's move, the home's buttons sheet, a big photo, a
  // customer's QR, the guide): it keeps its own keys and its own Esc, and F4 letters only its buttons
  const WINDOWS = '[aria-modal="true"], [role="dialog"], .bg-sheet, .ts-expsheet, .mus-pop, .pw-big, .rv-shot';
  function openWindow() {
    const all = [...document.querySelectorAll(WINDOWS)].filter((w) => !w.classList.contains('hidden') && shown(w));
    return all.length ? all[all.length - 1] : null;
  }

  // 1) the rows of any list or table on the screen (the invoice review has its own keys, below)
  const ROWS = '.srow, .hs-item, .st-item, .cu-row, #veRows [data-ve-open], [data-ve-move], .cu-mv, [data-sa-inv], .od-row, .bg-it, ' +
    '.rp-card, [data-ia-row], [data-row], tbody > tr';
  const NO_ROWS = '#reviewPanel, #photoWantPanel, .dk-xl-bar';
  const SCOPES = 'main section.card:not(.hidden), main .topsearch';
  function candidates() {
    const list = [];
    document.querySelectorAll(SCOPES).forEach((p) => p.querySelectorAll(ROWS).forEach((el) => list.push(el)));
    return [...new Set(list)];
  }
  // a row inside another row (an invoice's lines inside a supplier's move) is not a row of its own
  function rowOk(el, set) {
    if (el.closest(NO_ROWS) || (el.tagName === 'TR' && !el.querySelector('td')) || !shown(el)) return false;
    for (let a = el.parentElement; a; a = a.parentElement) if (set.has(a)) return false;
    return true;
  }
  function rows() { const all = candidates(), set = new Set(all); return all.filter((el) => rowOk(el, set)); }
  function anyRow() { const all = candidates(), set = new Set(all); return all.some((el) => rowOk(el, set)); }
  let sel = null;
  function pick(el) {
    if (sel) sel.classList.remove('dk-sel');
    sel = el || null;
    if (sel) { sel.classList.add('dk-sel'); sel.scrollIntoView({ block: 'nearest' }); }
  }
  // the first press takes the first row he can see, not the top of a long list he has scrolled past
  function move(d) {
    const list = rows();
    if (!list.length) return false;
    let i = sel ? list.indexOf(sel) : -1;
    if (d === 'first') i = 0;
    else if (d === 'last') i = list.length - 1;
    else if (i < 0) {
      const top = parseFloat(getComputedStyle(root).getPropertyValue('--desk-top')) || 72;
      const seen = list.findIndex((r) => { const b = r.getBoundingClientRect(); return b.top >= top - 1 && b.top < innerHeight - 40; });
      i = seen >= 0 ? seen : d > 0 ? 0 : list.length - 1;
    } else i = Math.max(0, Math.min(list.length - 1, i + d));
    pick(list[i]);
    return true;
  }

  // 2) «🧾 مراجعة الفواتير»: one invoice open at a time, ↑ ↓ moves to the next one (Enter = «وافق ودخّلها» on the open one, its own key)
  const reviewOn = () => panelOn('reviewPanel') && !!document.querySelector('#rvMain .rv-card[data-rv]');
  function stepInvoice(d) {
    const cards = [...document.querySelectorAll('#rvMain .rv-card[data-rv]')].filter(shown);
    if (!cards.length) return false;
    const open = cards.filter((c) => c.classList.contains('open'));
    const i = open.length ? cards.indexOf(open[0]) : -1;
    const to = cards[i < 0 ? (d > 0 ? 0 : cards.length - 1) : Math.max(0, Math.min(cards.length - 1, i + d))];
    open.forEach((c) => { if (c !== to) c.querySelector('[data-rv-toggle]')?.click(); });
    if (!to.classList.contains('open')) to.querySelector('[data-rv-toggle]')?.click();
    to.scrollIntoView({ block: 'start' });
    return true;
  }

  // 3) the home: its first nine buttons carry their number
  const homeBtns = () => (panelOn('homePanel') ? [...document.querySelectorAll('#homePanel .qa > button')].filter(shown) : []);
  function numberHome() {
    document.querySelectorAll('#homePanel .qa > button').forEach((b, i) => {
      let k = b.querySelector(':scope > kbd.dk-n');
      if (i < 9) {
        if (!k) { k = document.createElement('kbd'); k.className = 'dk-n'; k.setAttribute('aria-hidden', 'true'); b.appendChild(k); }
        if (k.textContent !== String(i + 1)) k.textContent = String(i + 1);
      } else if (k) k.remove();
    });
  }

  // 4) ] [ the section's small tabs (the side list's own buttons, which press the phone's), Esc one step back
  function cycleTab(d) {
    const side = $('deskSide');
    const tabs = side ? [...side.querySelectorAll('.dk-subs:not([hidden]) [data-dtab]')].filter((t) => !t.closest('[hidden]')) : [];
    if (tabs.length < 2) return false;
    const i = tabs.findIndex((t) => t.classList.contains('on'));
    tabs[(i + d + tabs.length) % tabs.length].click();
    return true;
  }
  const BACKS = '#cuSt [data-cu-back], #veSt [data-ve-back], #veItem [data-ve-back], main [data-back], #rpBack button';
  function back() {
    if (sel) { pick(null); return true; }
    const b = [...document.querySelectorAll(BACKS)].find(shown);
    if (b) { b.click(); return true; }
    return false;
  }
  // «ملاحظاتي» is on the home and shows once its notes arrive: the cursor goes in its box as soon as it is there
  function notes() {
    const x = $('ntText');
    if (!x || !shown(x)) document.querySelector('#deskSide [data-dgroup="home"]')?.click();
    let n = 0;
    const tryIt = () => {
      const t = $('ntText');
      if (t && shown(t)) { t.focus(); t.scrollIntoView({ block: 'center' }); } else if (++n < 30) setTimeout(tryIt, 100);
    };
    setTimeout(tryIt, 60);
  }

  // 5) F4: a letter on every button he can see; typing it presses the button (two letters when there are more than 26)
  const LETTERS = 'ASDFGHJKLQWERTYUIOPZXCVBNM'.split('');
  const CLICKABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [tabindex]:not([tabindex="-1"]), ' + ROWS;
  let hint = null;
  function targets(scope) {
    const seen = new Set(), out = [];
    scope.querySelectorAll(CLICKABLE).forEach((el) => {
      if (el.disabled || el.closest('.dk-hints') || !shown(el)) return;
      const r = el.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return;
      const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
      const hit = document.elementFromPoint(x, y);
      // covered (under the header, under a window): no letter
      if (!hit || !(el === hit || el.contains(hit) || (hit.tagName === 'LABEL' && hit.contains(el)))) return;
      const key = Math.round(r.left) + ':' + Math.round(r.top);
      if (seen.has(key)) return;
      seen.add(key);
      out.push(el);
    });
    return out;
  }
  function hintMode(win) {
    if (hint) { endHints(); return; }
    pick(null);
    const els = targets(win || document.body);
    if (!els.length) return;
    const two = els.length > LETTERS.length, n = LETTERS.length;
    const codes = els.map((_, i) => (two ? LETTERS[Math.floor(i / n) % n] + LETTERS[i % n] : LETTERS[i]));
    const layer = document.createElement('div');
    layer.className = 'dk-hints';
    layer.setAttribute('aria-hidden', 'true');
    const placed = [];
    els.forEach((el, i) => {
      const r = el.getBoundingClientRect(), s = document.createElement('span');
      s.textContent = codes[i];
      s.dataset.code = codes[i];
      // on the button's left edge: the Arabic words start on the right, so the letter does not cover them; two buttons that
      // start at the same place (a box and the mic in it) get their letters one under the other
      const x = Math.max(2, r.left + 2);
      let y = Math.max(2, r.top + 2);
      while (placed.some((p) => Math.abs(p[0] - x) < 30 && Math.abs(p[1] - y) < 18)) y += 19;
      placed.push([x, y]);
      s.style.top = y + 'px';
      s.style.left = x + 'px';
      layer.appendChild(s);
      el.dataset.dkh = codes[i];
    });
    const tip = document.createElement('p');
    tip.className = 'dk-hint-tip';
    tip.textContent = 'اكتب الحرف اللي على الزرار · Esc يلغي';
    layer.appendChild(tip);
    document.body.appendChild(layer);
    hint = { els, codes, typed: '', layer };
  }
  function endHints() {
    if (!hint) return;
    hint.els.forEach((el) => { delete el.dataset.dkh; });
    hint.layer.remove();
    hint = null;
  }
  function dim() { hint.layer.querySelectorAll('span').forEach((s) => s.classList.toggle('dim', !s.dataset.code.startsWith(hint.typed))); }
  function press(el) {
    if (typing(el)) { el.focus(); try { if (el.select) el.select(); } catch (er) { /* a select box */ } return; }
    try { el.focus({ preventScroll: true }); } catch (er) { /* not focusable */ }
    el.click();
  }
  function hintKey(e) {
    stop(e);
    if (e.code === 'Escape' || e.code === 'F4') { endHints(); return; }
    if (e.code === 'Backspace') { hint.typed = hint.typed.slice(0, -1); dim(); return; }
    const m = /^Key([A-Z])$/.exec(e.code);
    if (!m) { if (!/^(Shift|Control|Alt|Meta|CapsLock)/.test(e.code)) endHints(); return; }
    hint.typed += m[1];
    const hits = hint.codes.map((c, i) => [c, i]).filter(([c]) => c.startsWith(hint.typed));
    if (!hits.length) { endHints(); return; }
    if (hits.length === 1 && hits[0][0] === hint.typed) {
      const el = hint.els[hits[0][1]];
      endHints();
      press(el);
      return;
    }
    dim();
  }

  // 6) F1: the guide of the screen he is in, built from the screen (the sections from the side list, the home's own buttons)
  const K = (k) => `<kbd dir="ltr">${esc(k)}</kbd>`;
  const GLOBAL = [
    [['F1'], 'الدليل ده (للشاشة اللي إنت فيها)'],
    [['Ctrl+S'], 'الكاشير (البيع)'],
    [['Ctrl+R'], 'مرتجع (تسجيل مرتجعات)'],
    [['F3'], 'دوّر على صنف'],
    [['F4'], 'حرف على كل زرار: تكتبه والزرار يتداس'],
    [['Alt+N'], 'ملاحظاتي'],
    [['Alt+T'], 'الوضع الليلي'],
    [['Esc'], 'رجوع خطوة'],
  ];
  const LISTS = [
    [['↓', '↑'], 'اختار الصف اللي بعده / قبله'],
    [['Home', 'End'], 'أول صف / آخر صف'],
    [['PgDn', 'PgUp'], 'انزل / اطلع عشر صفوف'],
    [['Enter'], 'افتح الصف المختار (زي الدوسة عليه)'],
    [['X'], 'نزّل جدول الصف المختار Excel'],
    [[']', '['], 'التاب اللي بعده / قبله في القسم'],
  ];
  const REVIEW = [
    [['↓', '↑'], 'الفاتورة اللي بعدها / قبلها'],
    [['Enter'], 'وافق ودخّلها'],
    [['Tab'], 'خانات السطور'],
    [['Z'], 'صورة الورقة كبيرة'],
  ];
  const lines = (list) => list.map(([k, t]) => `<div class="dk-g-row"><span class="dk-g-keys">${k.map(K).join(' ')}</span><span>${esc(t)}</span></div>`).join('');
  function sections() {
    const side = $('deskSide');
    return side ? [...side.querySelectorAll('.dk-sec:not([hidden])')].map((b) => [[(b.querySelector('kbd') || {}).textContent || ''], ((b.querySelector('span') || {}).textContent || '').trim()]) : [];
  }
  // «الكاشير» (ar/desk-pos.js): its keys, when it is the screen he is in
  const POS = () => window.AskerDeskPos || null;
  const posOn = () => !!(POS() && POS().active());
  const homeKeys = () => homeBtns().slice(0, 9).map((b, i) => [[String(i + 1)], ((b.querySelector('span') || {}).textContent || '').trim()]);
  function closeGuide() { const g = $('dkGuide'); if (!g) return false; g.remove(); return true; }
  function guide() {
    if (closeGuide()) return;
    endHints();
    pick(null);
    const where = ((document.querySelector('.appbar .brand p') || {}).textContent || '').trim();
    const rev = reviewOn(), pos = !rev && posOn(), home = rev || pos ? [] : homeKeys();
    const el = document.createElement('div');
    el.id = 'dkGuide';
    el.className = 'dk-guide';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'dkGuideT');
    el.innerHTML = '<div class="dk-g-box">' +
      `<div class="dk-g-head"><h2 id="dkGuideT">دليل الاختصارات</h2>${where ? `<p>${esc(where)}</p>` : ''}</div>` +
      `<p class="dk-g-lead">كل حاجة في السيستم بتتعمل من الكيبورد، والكيبورد عربي أو إنجليزي مش فارقة. مش لاقي اختصار لزرار؟ ${K('F4')} بيحط حرف على كل زرار.</p>` +
      '<div class="dk-g-cols"><div>' +
      `<h3>في كل الشاشات</h3>${lines(GLOBAL)}<h3>الأقسام</h3>${lines(sections())}` +
      '</div><div>' +
      (rev ? `<h3>في مراجعة الفواتير</h3>${lines(REVIEW)}` : pos ? `<h3>في الكاشير</h3>${lines(POS().GUIDE)}` : home.length ? `<h3>زراير الرئيسية</h3>${lines(home)}` : '') +
      `<h3>أي قايمة أو جدول</h3>${lines(LISTS)}` +
      '</div></div>' +
      '<div class="dk-g-foot"><button type="button" class="dk-g-print" data-dk-print>اطبع الدليل كله</button><button type="button" class="dk-g-ok" data-dk-close>تمام</button></div>' +
      '</div>';
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-dk-close]')) closeGuide();
      else if (e.target.closest('[data-dk-print]')) printSheet();
    });
    document.body.appendChild(el);
    el.querySelector('[data-dk-close]').focus();
  }
  // «اطبع الدليل كله»: every key on one sheet (to hang by the counter); only the sheet is printed
  function printSheet() {
    $('dkPrint')?.remove();
    const table = (list) => `<table>${list.map(([k, t]) => `<tr><td>${k.map(K).join(' ')}</td><td>${esc(t)}</td></tr>`).join('')}</table>`;
    const s = document.createElement('div');
    s.id = 'dkPrint';
    s.className = 'dk-print';
    const name = ((document.querySelector('.appbar .brand h1') || {}).textContent || '').trim();
    s.innerHTML = `<h1>دليل الاختصارات</h1>${name ? `<p>${esc(name)}</p>` : ''}` +
      `<h2>في كل الشاشات</h2>${table(GLOBAL)}<h2>الأقسام</h2>${table(sections())}` +
      `<h2>أي قايمة أو جدول</h2>${table(LISTS)}<h2>في مراجعة الفواتير</h2>${table(REVIEW)}` +
      (POS() ? `<h2>في الكاشير</h2>${table(POS().GUIDE)}` : '') +
      `<h2>زراير الرئيسية</h2>${table([[['1', '…', '9'], 'أول تسع زراير في «ادخل على طول»']])}` +
      `<p>مش لاقي اختصار لزرار؟ ${K('F4')} بيحط حرف على كل زرار.</p>`;
    document.body.appendChild(s);
    root.classList.add('dk-printing');
    setTimeout(() => {
      try { window.print(); } finally { root.classList.remove('dk-printing'); s.remove(); }
    }, 50);
  }

  // 7) the thin line under every screen with its keys
  let lastStrip = '';
  function strip() {
    let s = $('dkKeys');
    if (!s) {
      s = document.createElement('div');
      s.id = 'dkKeys';
      s.className = 'dk-ks';
      document.body.appendChild(s);
    }
    const S = (k, t) => `<span>${K(k)}${esc(t)}</span>`;
    let h;
    if (reviewOn()) h = S('F1', 'الدليل') + S('↑ ↓', 'الفاتورة') + S('Enter', 'وافق ودخّلها') + S('Tab', 'السطور') + S('Z', 'الصورة');
    else if (posOn()) h = S('F1', 'الدليل') + POS().STRIP.map(([k, x]) => S(k, x)).join('');
    else {
      h = S('F1', 'الدليل') + S('Ctrl+S', 'البيع') + S('F3', 'دوّر') + S('F4', 'حرف على كل زرار') + S('Alt+1…6', 'الأقسام');
      if (homeBtns().length) h += S('1…9', 'الزراير');
      else if (anyRow()) h += S('↑ ↓', 'اختار') + S('Enter', 'افتح');
    }
    if (reviewOn()) h += S('F4', 'حرف على كل زرار');
    h += posOn() ? S('Esc', 'امسح الصنف') : S('Esc', 'رجوع');
    if (h !== lastStrip) { lastStrip = h; s.innerHTML = h; }
  }
  let queued = false;
  function refresh() {
    queued = false;
    if (!on()) { endHints(); closeGuide(); pick(null); return; }
    if (sel && !shown(sel)) pick(null);
    numberHome();
    strip();
  }
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(refresh); } };

  // 8) the keys (caught on the way down, before the screens' own keys; a key used here goes no further)
  const MOVES = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10, Home: 'first', End: 'last' };
  function onKey(e) {
    if (!on() || e.isComposing) return;
    if (hint) { hintKey(e); return; }
    const c = combo(e), t = e.target, inField = typing(t);
    if (c === 'F1' || (c === 'Shift+Slash' && !inField)) { stop(e); guide(); return; }
    if ($('dkGuide')) {
      if (c === 'Escape') { stop(e); closeGuide(); } else if (!/^(Tab|Shift\+Tab|Enter|Space)$/.test(c)) stop(e);
      return;
    }
    const win = openWindow();
    if (c === 'F4') { stop(e); hintMode(win); return; }
    if (win) {
      // the paper's photo of the invoice review closes with Esc too (the other windows close with Esc by themselves)
      if (c === 'Escape' && win.matches('.rv-shot')) { const x = win.querySelector('[data-rv-close]'); if (x) { stop(e); x.click(); } }
      return;
    }
    if (c === 'Alt+KeyN') { stop(e); notes(); return; }
    if (c === 'Alt+KeyT') { const n = $('nightMode'); if (n) { stop(e); n.click(); } return; }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (c === 'Escape') {
      // out of a box (the screen's own Esc on it runs first), then the chosen row, then back from a statement or a report
      if (inField) { setTimeout(() => { if (document.activeElement === t) t.blur(); }, 0); return; }
      if (back()) stop(e);
      return;
    }
    if (inField) {
      if (c === 'ArrowDown' && t.type === 'search' && anyRow()) { stop(e); t.blur(); pick(null); move(1); }
      return;
    }
    if (reviewOn()) {
      if (c === 'ArrowDown' || c === 'ArrowUp') { if (stepInvoice(c === 'ArrowDown' ? 1 : -1)) stop(e); return; }
      if (c === 'KeyZ') { const b = document.querySelector('#rvMain .rv-card.open [data-rv-shot]'); if (b) { stop(e); b.click(); } return; }
    }
    const d = /^(?:Digit|Numpad)([1-9])$/.exec(c);
    if (d) { const b = homeBtns()[Number(d[1]) - 1]; if (b) { stop(e); b.click(); } return; }
    if (c in MOVES) { if (move(MOVES[c])) stop(e); return; }
    if (c === 'Enter') { if (sel && shown(sel)) { stop(e); sel.click(); } return; }
    if (c === 'KeyX') {
      const tb = sel && sel.closest('table'), bar = tb && tb.previousElementSibling;
      const b = bar && bar.classList.contains('dk-xl-bar') ? bar.querySelector('.dk-xl') : null;
      if (b) { stop(e); b.click(); }
      return;
    }
    if (c === 'BracketRight' || c === 'BracketLeft') { if (cycleTab(c === 'BracketRight' ? 1 : -1)) { stop(e); pick(null); } }
  }

  function start() {
    window.addEventListener('keydown', onKey, true);
    // the mouse took over: the letters go, the chosen row too (unless he clicked inside it)
    document.addEventListener('mousedown', (e) => {
      if (hint && !e.target.closest('.dk-hints')) endHints();
      if (sel && !sel.contains(e.target)) pick(null);
    }, true);
    window.addEventListener('scroll', () => { if (hint) endHints(); }, true);
    window.addEventListener('resize', () => { if (hint) endHints(); later(); });
    const main = document.querySelector('main');
    const mo = new MutationObserver(later);
    if (main) mo.observe(main, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    if ($('app')) mo.observe($('app'), { attributes: true, attributeFilter: ['class'] });
    later();
  }
  window.AskerDeskKeys = { guide, hints: () => hintMode(openWindow()), selected: () => sel };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
