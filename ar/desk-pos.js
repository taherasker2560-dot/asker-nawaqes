/* «الكاشير» on the computer (owner 2026-12-05: «انت المفروض … تعمل بيع حقيقي كاشير وهو مربوط باللي على الموبايل», then «ا، ابدأ» on the mockup
   https://claude.ai/artifact/1r7cW8c1ui29A3nsoDsfre). It is the SAME «البيع المؤقت» (ar/tempsale.js: the same bills, the same table ar_temp_sales,
   the same robot that types each bill into PharmaFly by itself), with a cashier's face on the wide screen (html.desk-in only, ar/desk.css):
   - the bill on one side, the money on the other: «المطلوب» big, what the customer handed over and his change (a cash sale; never saved);
   - the keys of a till, read by their place on the keyboard (an Arabic layout works too), caught before the page's other keys:
     F2 a new bill (the open one waits), PgDn / PgUp the next / previous open bill, F3 the item box, ↑↓ the search results or the bill's lines, + − * Del Enter on
     the chosen line, F8 cash, F9 / Alt+C a credit customer, Alt+X «الفكة», Alt+R what he paid, Ctrl+Enter save, Ctrl+R sale ↔ return,
     Alt+B the line's alternatives, Alt+L the saved bills, Esc clears the item box;
   - the item box keeps the focus, so the barcode reader always types into it.
   The phone face is not touched: nothing here runs unless the wide face is on (ar/desk.js). */
(function () {
  'use strict';
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const shown = (el) => !!el && el.offsetParent !== null;
  const TS = () => window.AskerTempSale;

  // the keys, for the line under the screen and the F1 guide (ar/desk-keys.js reads them from here)
  const STRIP = [['F2', 'بيعة جديدة'], ['F3', 'الصنف'], ['+ −', 'الكمية'], ['Del', 'شيل'], ['F8 F9', 'نقدي / آجل'], ['Alt+X', 'الفكة'], ['Ctrl+Enter', 'احفظ']];
  const GUIDE = [
    [['F2'], 'بيعة جديدة (اللي مفتوحة بتفضل مستنياك)'],
    [['PgDn', 'PgUp'], 'البيعة المفتوحة اللي بعدها / قبلها'],
    [['F3'], 'خانة الصنف: باركود أو كود أو اسم'],
    [['↓', '↑'], 'اختار من نتايج البحث، أو سطر في البيعة لما الخانة فاضية'],
    [['+', '−'], 'كمية السطر المختار (أو آخر صنف)'],
    [['*'], 'الزيادة والنقصان على العلب ولا الوحدات'],
    [['Enter'], 'اكتب كمية السطر المختار بإيدك'],
    [['Del'], 'شيل السطر المختار'],
    [['Alt+B'], 'بدايل السطر المختار'],
    [['F8'], 'نقدي'],
    [['F9', 'Alt+C'], 'عميل آجل'],
    [['Alt+X'], 'الفكة'],
    [['Alt+R'], 'المدفوع'],
    [['Ctrl+Enter'], 'احفظ البيعة'],
    [['Ctrl+R'], 'بيع ولا مرتجع'],
    [['Alt+L'], 'البيعات اللي اتحفظت'],
    [['Esc'], 'امسح خانة الصنف'],
  ];

  // the cashier is on: the wide face, the sale screen open on a new bill, not the saved bills
  function active() {
    if (!root.classList.contains('desk-in')) return false;
    const p = $('tempSalePanel'), n = $('tsNew');
    return !!p && !p.classList.contains('hidden') && !!n && !n.classList.contains('hidden');
  }
  const listOn = () => root.classList.contains('desk-in') && shown($('tempSalePanel')) && !!$('tsList') && !$('tsList').classList.contains('hidden');
  const expOpen = () => { const x = $('tsExp'); return !!x && !x.classList.contains('hidden'); };
  // another window over the page (the item's photo sheet, the guide, a question): its own keys
  // (on the screen by its boxes: these windows are position: fixed, which has no offsetParent)
  const otherWindow = () => [...document.querySelectorAll('[aria-modal="true"], [role="dialog"], .bg-sheet, .mus-pop, .pw-big')]
    .some((w) => w.id !== 'tsExp' && !w.classList.contains('hidden') && w.getClientRects().length > 0 && getComputedStyle(w).visibility !== 'hidden');

  // ---------- the money side ----------
  let given = '';
  function drawPay() {
    const box = $('tsPay'), ts = TS();
    if (!box || !ts || !ts.state) return;
    let el = $('dkPay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'dkPay';
      el.className = 'dk-pay';
      box.insertBefore(el, box.firstChild);
      el.addEventListener('input', (e) => { if (e.target.id === 'dkGiven') { given = e.target.value; change(); } });
    }
    const s = ts.state(), m = ts.money, ret = s.kind === 'return', cash = !ret && !s.cust && !s.custOpen;
    // three parts; the box he types what he was handed in is made once and never drawn again under his fingers
    let sum = el.querySelector('.dk-pay-sum'), giv = el.querySelector('.dk-given'), sync = el.querySelector('.dk-sync');
    if (!sum) {
      sum = document.createElement('div'); sum.className = 'dk-pay-sum';
      sync = document.createElement('p'); sync.className = 'dk-sync';
      el.append(sum, sync);
    }
    sum.innerHTML =
      `<div class="dk-pay-row mu"><span>الأصناف</span><b>${esc(s.lines)}</b><span>القطع</span><b>${esc(s.pieces)}</b></div>` +
      `<div class="dk-pay-row"><span>الإجمالي</span><b>${esc(m(s.total))}</b></div>` +
      (s.adj ? `<div class="dk-pay-row"><span>الفكة</span><b dir="ltr">${s.adj < 0 ? '−' : '+'}${esc(m(Math.abs(s.adj)))}</b></div>` : '') +
      `<div class="dk-pay-due"><span>${ret ? 'هيرجع للعميل' : 'المطلوب'}</span><b>${esc(m(s.due))}</b></div>`;
    if (cash && !giv) {
      giv = document.createElement('div'); giv.className = 'dk-given';
      giv.innerHTML = `<label><span>المدفوع</span> <kbd dir="ltr">Alt+R</kbd><input id="dkGiven" type="number" inputmode="decimal" min="0" step="0.5" placeholder="0" aria-label="المدفوع" /></label>` +
        '<div class="dk-change"><span>الباقي للعميل</span><b id="dkChange">—</b></div>';
      giv.querySelector('input').value = given;
      el.insertBefore(giv, sync);
    } else if (!cash && giv) { giv.remove(); giv = null; }
    sync.innerHTML = `<span>أول ما تحفظ: بتتسجل على السيستم وتظهر على الموبايل، والروبوت يدخّلها فارمافلاي لوحده.</span>${s.waiting ? ` <b>${esc(s.waiting)}</b> <span>مستنية الروبوت</span>` : ''}`;
    if (giv) {
      const g = $('dkGiven');
      if (g && g.value !== given && document.activeElement !== g) g.value = given;   // cleared after a save
      change();
    }
  }
  function change() {
    const ts = TS(), out = $('dkChange');
    if (!ts || !out) return;
    const s = ts.state(), g = Number(given) || 0;
    out.textContent = g > 0 ? ts.money(Math.round((g - s.due) * 100) / 100) : '—';
    out.classList.toggle('short', g > 0 && g < s.due);
  }

  // ---------- the bill's lines: the chosen one (kept by its place in the bill, through every redraw) ----------
  let selI = null, target = 'q', hitI = -1;
  const lines = () => [...document.querySelectorAll('#tsCart .ts-line')];
  const lineEl = (i) => document.querySelector(`#tsCart .ts-line[data-i="${i}"]`);
  function mark() {
    lines().forEach((l) => {
      const on = selI != null && l.dataset.i === String(selI);
      l.classList.toggle('dk-sel', on);
      l.querySelectorAll('.ts-qbox').forEach((b, k) => b.classList.toggle('dk-tg', on && (k === 0 ? 'q' : 'w') === target));
    });
    if (selI != null && !lineEl(selI)) selI = null;
  }
  function choose(el) {
    selI = el ? el.dataset.i : null;
    target = 'q';
    mark();
    if (el) el.scrollIntoView({ block: 'nearest' });
  }
  // the chosen line, else the newest (drawn first)
  const current = () => (selI != null && lineEl(selI)) || lines()[0] || null;
  function step(d) {
    const all = lines();
    if (!all.length) return false;
    const at = all.findIndex((l) => l.dataset.i === String(selI));
    choose(all[Math.max(0, Math.min(all.length - 1, at < 0 ? (d > 0 ? 0 : all.length - 1) : at + d))]);
    return true;
  }
  // the search results: ↓↑ walk them, Enter adds the one walked to
  const hits = () => [...document.querySelectorAll('#tsHits [data-ts-add]')];
  function markHit() { hits().forEach((h, i) => h.classList.toggle('dk-hit', i === hitI)); const h = hits()[hitI]; if (h) h.scrollIntoView({ block: 'nearest' }); }

  // ---------- focus: the item box, so the barcode reader always types into it ----------
  function home() {
    const q = $('tsQ');
    if (!active() || expOpen() || otherWindow() || !q) return;
    const a = document.activeElement;
    if (a && a !== document.body && a.matches('input, textarea, select, [contenteditable="true"]')) return;
    q.focus();
  }
  const soon = () => setTimeout(home, 0);
  const click = (sel, scope) => { const b = (scope || document).querySelector(sel); if (b && !b.disabled && !b.classList.contains('hidden')) { b.click(); return true; } return false; };
  const typing = (t) => !!t && t.matches && t.matches('input, textarea, select, [contenteditable="true"]');
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
  function combo(e) {
    const k = e.code === 'NumpadEnter' ? 'Enter' : e.code;
    return (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey && !/^(NumpadAdd|NumpadSubtract|NumpadMultiply)$/.test(k) ? 'Shift+' : '') + k;
  }

  function onKey(e) {
    if (e.isComposing) return;
    // the saved bills: Esc back to the bill
    if (listOn()) { if (combo(e) === 'Escape') { stop(e); click('#tsList [data-ts-view="new"]'); soon(); } return; }
    if (!active() || otherWindow()) return;
    const c = combo(e), t = e.target, q = $('tsQ'), inQ = t === q, empty = !q || !q.value.trim();
    // the expiry chooser over the bill: ↓↑ walk the dates (Enter takes one by itself), Esc closes it
    if (expOpen()) {
      const rows = [...document.querySelectorAll('#tsExp .ts-exp-row')];
      if ((c === 'ArrowDown' || c === 'ArrowUp') && rows.length) {
        stop(e);
        const at = rows.indexOf(document.activeElement);
        rows[Math.max(0, Math.min(rows.length - 1, at + (c === 'ArrowDown' ? 1 : -1)))].focus();
      } else if (c === 'Escape') { stop(e); click('#tsExp .ts-exp-card [data-ts-xclose]'); soon(); }
      return;
    }
    switch (c) {
      case 'F2': stop(e); if (!click('#tsBills [data-ts-billadd]')) flash('فيه 3 بيعات مفتوحة: احفظ واحدة الأول'); soon(); return;
      case 'PageDown': case 'PageUp': {
        // F6 is the browser's own (it jumps to its bars), so the open bills go round on PgDn / PgUp
        stop(e);
        const b = [...document.querySelectorAll('#tsBills [data-ts-bill]')], on = b.findIndex((x) => x.classList.contains('on'));
        if (b.length > 1) b[(on + (c === 'PageDown' ? 1 : b.length - 1)) % b.length].click();
        soon(); return;
      }
      case 'F3': stop(e); if (q) { q.focus(); q.select(); } return;
      case 'F8': stop(e); click('[data-ts-cash]'); choose(null); soon(); return;
      case 'F9': case 'Alt+KeyC': stop(e); click('[data-ts-credit]'); return;
      case 'Alt+KeyX': stop(e); if (!$('tsAdj')) click('[data-ts-adjx]'); else $('tsAdj').focus(); return;
      case 'Alt+KeyR': { stop(e); const p = shown($('tsPaid')) ? $('tsPaid') : $('dkGiven'); if (p) { p.focus(); p.select(); } return; }
      case 'Ctrl+Enter':
        // a box typed in is left first, so its number counts
        stop(e); if (typing(t) && t !== q) t.blur(); click('#tsSave'); given = ''; choose(null); soon(); return;
      case 'Ctrl+KeyR': {
        stop(e); // never the browser's reload
        const ret = document.querySelector('[data-ts-type="return"]');
        if (ret && !ret.classList.contains('hidden')) click(`[data-ts-type="${ret.classList.contains('on') ? 'sale' : 'return'}"]`);
        soon(); return;
      }
      case 'Alt+KeyL': stop(e); click('[data-ts-view="list"]'); return;
      case 'Alt+KeyB': { const l = current(); if (l && click('[data-ts-subs]', l)) stop(e); return; }
      default: break;
    }
    // the item box: ↓↑ through the results, Enter adds the one walked to, Esc empties it
    if (inQ) {
      // digits + Enter = the barcode reader (a PharmaFly sticker: its batch's expiry comes with it) or a code typed by hand
      const raw = q.value.trim().replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
      if (c === 'Enter' && /^\d+$/.test(raw)) {
        stop(e);
        const L = window.AskerTempSaleLib;
        if (L && L.stickerRead(raw) && TS().scanned) { q.value = ''; q.dispatchEvent(new Event('input')); TS().scanned(raw, true, 'reader'); return; }
        byCode(L ? L.stickerCode(raw) : Number(raw), raw);
        return;
      }
      const h = hits();
      if ((c === 'ArrowDown' || c === 'ArrowUp') && h.length) { stop(e); hitI = Math.max(0, Math.min(h.length - 1, hitI + (c === 'ArrowDown' ? 1 : -1))); markHit(); return; }
      if (c === 'Enter' && h.length && hitI >= 0 && h[hitI]) { stop(e); h[hitI].click(); hitI = -1; soon(); return; }
      if (c === 'Escape') { stop(e); if (!empty) click('#tsClear'); hitI = -1; choose(null); q.focus(); return; }
      if (!empty) return;   // typing a name or a code: + − * stay letters
    } else if (typing(t)) {
      // the customer box, «الفكة», what he paid, a quantity typed: Esc / Enter back to the item box
      if (c === 'Escape' || (c === 'Enter' && t.closest('.ts-qbox'))) {
        if (c === 'Escape') stop(e);
        setTimeout(() => { t.blur(); if (q) q.focus(); }, 0);
      }
      return;
    }
    // the bill's lines (the item box is empty, or no box has the focus)
    if (c === 'ArrowDown' || c === 'ArrowUp') { if (step(c === 'ArrowDown' ? 1 : -1)) stop(e); return; }
    const l = current();
    if (!l) return;
    if (c === 'NumpadAdd' || c === 'Shift+Equal' || c === 'Equal' || c === 'NumpadSubtract' || c === 'Minus') {
      stop(e);
      const plus = c === 'NumpadAdd' || c === 'Shift+Equal' || c === 'Equal';
      const w = target === 'w' && l.querySelector('[data-ts-plus="w"]') ? 'w' : 'q';
      if (selI == null) selI = l.dataset.i;
      click(`[data-ts-${plus ? 'plus' : 'minus'}="${w}"]`, l);
      return;
    }
    if (c === 'NumpadMultiply' || c === 'Shift+Digit8') {
      stop(e);
      if (selI == null) selI = l.dataset.i;
      target = target === 'q' && l.querySelector('[data-ts-plus="w"]') ? 'w' : 'q';
      mark(); return;
    }
    if (c === 'Delete') { stop(e); click('[data-ts-del]', l); choose(null); soon(); return; }
    if (c === 'Enter' && selI != null) {
      stop(e);
      const box = l.querySelector(`.ts-qn[data-ts-n="${target === 'w' && l.querySelector('.ts-qn[data-ts-n="w"]') ? 'w' : 'q'}"]`);
      if (box) { box.focus(); box.select(); }
    }
  }
  // a code typed by hand: its card in the results (the lookup may still be on its way), then it goes in like a tap on it
  async function byCode(code, raw) {
    if (!code) { flash('اكتب كود الصنف أو امسح الملصق'); return; }
    for (let i = 0; i < 25; i++) {
      const q = $('tsQ');
      if (!q || q.value.trim().replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))) !== raw) return;   // he typed on meanwhile
      const b = document.querySelector(`#tsHits [data-ts-add="${code}"]`);
      if (b) { b.click(); soon(); return; }
      await new Promise((r) => setTimeout(r, 80));
    }
  }
  // a short word over the bill (uses the screen's own status line)
  function flash(text) { const s = $('tsFind'); if (s) { s.textContent = text; s.className = 'status bad'; } }

  // ---------- wiring ----------
  let started = false;
  function start() {
    if (started) return;
    started = true;
    window.addEventListener('asker-ts-change', () => { if (root.classList.contains('desk-in')) drawPay(); });
    const cart = $('tsCart'), hitsBox = $('tsHits'), panel = $('tempSalePanel');
    if (cart) new MutationObserver(() => mark()).observe(cart, { childList: true });
    if (hitsBox) new MutationObserver(() => { hitI = hits().length ? 0 : -1; markHit(); }).observe(hitsBox, { childList: true });
    // a click on a button of the screen (a quick button, a result, a chip): the focus goes back to the item box
    if (panel) panel.addEventListener('click', (e) => { if (root.classList.contains('desk-in') && e.target.closest('button') && !e.target.closest('[data-ts-credit], [data-ts-change], [data-ts-adjx], [data-ts-sign], [data-ts-view]')) setTimeout(home, 30); });
    // the expiry chooser closed, or the screen / the face changed: back to the item box, the money side drawn again
    const watch = () => { if (active()) { drawPay(); soon(); } };
    const exp = () => { const x = $('tsExp'); if (x && !x.dataset.dkWatch) { x.dataset.dkWatch = '1'; new MutationObserver(() => { if (!expOpen()) soon(); }).observe(x, { attributes: true, attributeFilter: ['class'] }); } };
    new MutationObserver(() => { exp(); watch(); }).observe(root, { attributes: true, attributeFilter: ['class'] });
    if (panel) new MutationObserver(watch).observe(panel, { attributes: true, attributeFilter: ['class'] });
    if ($('tsNew')) new MutationObserver(watch).observe($('tsNew'), { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('focusin', exp);
    watch();
  }
  // first on the way down (this file loads before ar/desk-keys.js, and ar/desk.js listens later, on the document): the till's keys go no further
  window.addEventListener('keydown', onKey, true);
  window.AskerDeskPos = { active, STRIP, GUIDE };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
