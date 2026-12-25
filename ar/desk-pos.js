/* «الكاشير» on the computer, PharmaFly's way (owner 2026-12-05: «طريقة البيع نفسها مش عجباني. انا عايز طريقة البيع تبقى قريبة من فارما فلاي … ما يحسش بالفرق … شاشات
   بتتحرك، نفس اداء، نفس طريقة تقسيم الاصناف، نفس طريقة عرض البيانات», then «ايوه تمام، هتبنيها على الشكل دوت وتغير الاختصارات بتاعت البيع كلها … تبقى نفس اختصارات
   فارما فلو»; mockup mockups/cashier_pharmafly_way_2026-12-05). PharmaFly's «تسجيل المبيعات» drawn over the SAME «البيع المؤقت» (ar/tempsale.js: the same bills,
   the table ar_temp_sales and the robot that types them, all through AskerTempSale.desk): nothing is kept or counted apart from the phone's.
   - the grid with PharmaFly's columns, the typing straight in the «الكود» cell (a code or the sticker + Enter drops the item; a name + Enter opens «بحث عن صنف»);
   - the windows open over the sale and are dragged by their titles (the place is remembered): search, quantity - unit, remove, quick sale, uncoded, discount,
     cash, credit, memo, the expiry chooser, the changing price;
   - PharmaFly's keys, read by their place on the keyboard (an Arabic layout works too): + − * / F2 C R S M Shift+X Ctrl+S Ctrl+R Ctrl+I …
   The phone is not touched: nothing here runs unless the wide face is on (ar/desk.js). */
(function () {
  'use strict';
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TS = () => window.AskerTempSale;
  const D = () => (TS() && TS().desk) || null;
  const L = () => window.AskerTempSaleLib;
  // the item's small photo (ar/item-media.js: a tap opens the item's sheet) and «🎤» (ar/voice.js), as the phone's sale has them
  // (owner 2026-12-06: «انت شيلت صور الاصناف و البحث الصوتى ليه»)
  const thumb = (id, en, title) => (window.AskerItemMedia && id != null ? window.AskerItemMedia.thumb(id, en, title) : '');
  const mic = (box, label, how) => (window.AskerVoice ? window.AskerVoice.button(box, label, how) : '');
  // any click or key of his own drops the listening: a word that arrives late never rewrites a box, changes the customer or moves the cursor
  const hush = () => { if (window.AskerVoice && window.AskerVoice.cancel) window.AskerVoice.cancel(); };
  const ascii =(s) => String(s || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace('٫', '.').trim();
  const num = (s) => { const n = Number(ascii(s).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const r2 = (x) => Math.round((Number(x) || 0) * 100) / 100;
  const n2 = (x) => r2(x).toFixed(2);
  const n3 = (x) => (Number(x) || 0).toFixed(3);
  const mmyy = (x) => (x ? `${x.slice(5, 7)}/${x.slice(0, 4)}` : '');

  // the keys, for ar/desk-keys.js (the F1 guide and the printed sheet read them from here)
  const STRIP = [['Enter', 'الصنف'], ['+', 'الوحدات'], ['−', 'حذف'], ['*', 'سريعة'], ['C R', 'نقدي / آجل'], ['S', 'حفظ'], ['Shift+X', 'إلغاء']];
  const GUIDE = [
    [['Enter'], 'الكود أو الباركود ينزّل الصنف؛ الاسم أو الخانة الفاضية تفتح «بحث عن صنف»'],
    [['+'], 'الكمية والوحدات للسطر المختار'],
    [['−'], 'حذف صنف برقم صفه'],
    [['*'], 'أصناف سريعة البيع'],
    [['/'], 'مبيعات غير مكودة'],
    [['F2'], 'خصم'],
    [['C'], 'مبيعات نقدية'],
    [['R'], 'مبيعات آجلة'],
    [['S'], 'حفظ للإسترجاع (من غير قبض)'],
    [['M'], 'مذكرة'],
    [['Shift+X'], 'إلغاء العملية'],
    [['↑', '↓'], 'اختار سطر في الفاتورة'],
    [['PgDn', 'PgUp'], 'الفاتورة المفتوحة التانية'],
    [['Alt+B'], 'بدايل السطر المختار'],
    [['Ctrl+S'], 'تسجيل مبيعات'],
    [['Ctrl+R'], 'تسجيل مرتجعات'],
    [['Ctrl+I'], 'الأصناف'],
    [['Ctrl+F3'], 'تقرير النواقص'],
    [['Ctrl+F'], 'متابعة الخزنة'],
    [['Ctrl+M'], 'متابعة المبيعات'],
    [['Ctrl+O'], 'الموردين'],
    [['Ctrl+D'], 'تسليم الدرج'],
    [['Ctrl+P'], 'المشتريات'],
    [['Ctrl+Q'], 'خروج من الكاشير'],
  ];
  const MENU = [['home', 'ملفات'], ['items', 'الأصناف'], ['list', 'مبيعات'], ['docs', 'مشتريات'], ['cash', 'معاملات النقدية'], ['settings', 'أدوات'], ['reports', 'تقارير']];
  const MAIN = [['sale', 'تسجيل مبيعات', 'Ctrl+S'], ['return', 'تسجيل مرتجعات', 'Ctrl+R'], ['items', 'الأصناف', 'Ctrl+I'], ['short', 'تقرير النواقص', 'Ctrl+F3'],
    ['cash', 'متابعة الخزنة', 'Ctrl+F'], ['list', 'متابعة المبيعات', 'Ctrl+M'], ['vendors', 'الموردين', 'Ctrl+O'], ['home', 'خروج من الكاشير', 'Ctrl+Q']];
  const GO_KEYS = { 'Ctrl+KeyI': 'items', 'Ctrl+F3': 'short', 'Ctrl+KeyF': 'cash', 'Ctrl+KeyM': 'list', 'Ctrl+KeyO': 'vendors', 'Ctrl+KeyD': 'dayclose', 'Ctrl+KeyP': 'docs', 'Ctrl+KeyQ': 'home' };

  // ---------- when it is on ----------
  // the cashier is on: the wide face, the sale screen open on a new bill, not the saved bills
  function active() {
    if (!root.classList.contains('desk-in')) return false;
    const p = $('tempSalePanel'), n = $('tsNew');
    return !!p && !p.classList.contains('hidden') && !!n && !n.classList.contains('hidden');
  }
  const listOn = () => root.classList.contains('desk-in') && !!$('tempSalePanel') && !$('tempSalePanel').classList.contains('hidden') && !!$('tsList') && !$('tsList').classList.contains('hidden');
  let el = null;
  const up = () => !!el && !el.classList.contains('hidden');
  const expOpen = () => { const x = $('tsExp'); return !!x && !x.classList.contains('hidden'); };
  // another window of the system over the page (an item's photo sheet, the guide, a question): its own keys
  // (on the screen by its boxes: these windows are position: fixed, which has no offsetParent)
  const otherWindow = () => [...document.querySelectorAll('[aria-modal="true"], [role="dialog"], .bg-sheet, .mus-pop, .pw-big')]
    .some((w) => w.id !== 'tsExp' && !(el && el.contains(w)) && !w.classList.contains('hidden') && w.getClientRects().length > 0 && getComputedStyle(w).visibility !== 'hidden');

  // ---------- the screen ----------
  function build() {
    el = document.createElement('div');
    el.id = 'pf';
    el.className = 'pf hidden';
    el.innerHTML =
      `<header class="pf-top"><b>أجزا</b>${MENU.map(([go, t]) => `<button type="button" data-pf-go="${go}">${t}</button>`).join('')}</header>` +
      '<div class="pf-body">' +
        '<aside class="pf-side"><div class="pf-clock" dir="ltr"></div><div class="pf-date notr"></div><h3>مفاتيح البرنامج المهمة</h3>' +
          `<ul class="pf-mainkeys">${MAIN.map(([go, t, k]) => `<li><button type="button" data-pf-go="${go}"><span>${t}</span><code dir="ltr">${k}</code></button></li>`).join('')}</ul>` +
          '<div class="pf-subs hidden"></div><div class="pf-foot"></div></aside>' +
        '<section class="pf-sale" aria-label="تسجيل المبيعات">' +
          '<div class="pf-head"><h1>مبيعات</h1><span class="pf-live">شغّالة دلوقتي</span><div class="pf-title">تسجيل المبيعات</div><div class="pf-billno"></div></div>' +
          '<div class="pf-grid"><table>' +
            '<colgroup><col class="c-n"><col class="c-code"><col><col class="c-q"><col class="c-w"><col class="c-p"><col class="c-d"><col class="c-x"><col class="c-v"><col class="c-t"></colgroup>' +
            '<thead><tr><th>م</th><th>الكود</th><th>اسم الصنف</th><th>الكمية</th><th>أجزاء</th><th>سعر البيع</th><th>خصم</th><th>الصلاحية</th><th>Vat</th><th>المجموع</th></tr></thead>' +
            '<tbody class="pf-rows"></tbody>' +
            '<tbody class="pf-entry"><tr><td class="pf-n"></td><td class="pf-cell"><input id="pfCode" type="text" dir="ltr" autocomplete="off" spellcheck="false" aria-label="الكود" /></td><td class="pf-saycell"><button type="button" class="pf-say" data-pf-say>🎤 <span>قول اسم الصنف</span></button></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr></tbody>' +
          '</table></div>' +
          '<p class="pf-msg" role="status"></p>' +
          '<div class="pf-hints"><span>بيع بالوحدات ( + )</span><span>حذف صنف ( − )</span><span>أصناف سريعة البيع ( * )</span><span>مبيعات غير مكودة ( / )</span></div>' +
          '<div class="pf-under"><div class="pf-lead"><div class="pf-info"></div>' +
            '<div class="pf-btns"><button type="button" data-pf-end>انهاء</button><button type="button" data-pf-opts>خيارات</button></div></div>' +
            '<div class="pf-total"><div><small>الإجمالي</small><span class="pf-sub"></span></div><strong dir="ltr">0.00</strong></div></div>' +
          '<div class="pf-keys"><span><kbd>C</kbd>مبيعات نقدية</span><span><kbd>R</kbd>مبيعات آجلة</span><span><kbd>S</kbd>حفظ</span><span><kbd>M</kbd>مذكرة</span><span><kbd>F2</kbd>خصم</span><span><kbd>Shift+X</kbd>إلغاء العملية</span></div>' +
        '</section>' +
        '<div class="pf-ghosts"></div>' +
      '</div>';
    document.body.appendChild(el);
    el.addEventListener('click', onClick);
    el.addEventListener('dblclick', onDouble);
    el.addEventListener('pointerdown', (e) => { if (!e.target.closest('[data-voice]')) hush(); }, true);
    moveMain();
    wireGhosts();
  }
  // the sale screen is a window too (owner 2026-12-06: «أقدر أحركها أدوس عليها من فوق بالماوس أحركها يمين وشمال»): dragged by its title anywhere, but a good part of its title always
  // stays in view (it is the handle), where he leaves it is where it opens next time, and a double click on the title brings it back.
  // With two or three bills open, each bill is a window of its own (owner 2026-12-06: «لمّا أعمل فاتورة 1 و2 و3 يبقوا منفصلين، أحرّك دي في اتجاه ودي في اتجاه، والمرتجع نفس القصة»):
  // the live bill is the real screen, each of the others is a look-only window beside it, and a press on one makes it the live bill. Each bill's window keeps its own place (by the
  // bill's number); a bill alone keeps the place it always had (MKEY)
  const MKEY = 'asker-pf-sale', WKEY = 'asker-pf-wins';
  const offs = { main: [0, 0], wins: {} };
  let placeMain = () => {}, placeGhosts = () => {}, mode = { multi: false, slot: -1 }, layoutKey = '';
  const slotOff = (s) => (s < 0 ? offs.main : offs.wins[s] || (offs.wins[s] = [0, 0]));
  const keepOffs = () => { try { localStorage.setItem(MKEY, JSON.stringify(offs.main)); localStorage.setItem(WKEY, JSON.stringify(offs.wins)); } catch (e) { /* private window */ } };
  // a frame goes where its offset says, but its title (what he holds it by) always stays a good part on the screen
  function seat(f, t, o, x, y) {
    f.style.transform = 'none';   // where it would sit unmoved
    const r = t.getBoundingClientRect();
    o[0] = Math.round(clamp(x, 60 - r.right, window.innerWidth - 60 - r.left));
    o[1] = Math.round(clamp(y, -r.top, window.innerHeight - 40 - r.top));
    f.style.transform = o[0] || o[1] ? `translate(${o[0]}px, ${o[1]}px)` : '';
  }
  // a press on a title: the frame follows the pointer; done(far) says whether it really moved (a press that did not move is a click)
  function grab(e, f, t, o, done) {
    e.preventDefault();
    hush();
    const x0 = e.clientX, y0 = e.clientY, sx = o[0], sy = o[1];
    let far = false;
    const move = (ev) => {
      if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) > 3) far = true;
      seat(f, t, o, sx + ev.clientX - x0, sy + ev.clientY - y0);
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      keepOffs();
      done(far);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }
  function moveMain() {
    const f = el.querySelector('.pf-sale'), t = el.querySelector('.pf-title');
    try { const s = JSON.parse(localStorage.getItem(MKEY) || 'null'); if (Array.isArray(s)) offs.main = [Number(s[0]) || 0, Number(s[1]) || 0]; } catch (e) { /* none saved */ }
    try {
      const w = JSON.parse(localStorage.getItem(WKEY) || 'null');
      if (w && typeof w === 'object') [0, 1, 2].forEach((i) => { if (Array.isArray(w[i])) offs.wins[i] = [Number(w[i][0]) || 0, Number(w[i][1]) || 0]; });
    } catch (e) { /* none saved */ }
    placeMain = () => { const o = slotOff(mode.slot); seat(f, t, o, o[0], o[1]); };
    placeGhosts = () => el.querySelectorAll('.pf-g').forEach((g) => { const o = slotOff(Number(g.dataset.slot)); seat(g, g.querySelector('.pf-g-title'), o, o[0], o[1]); });
    t.addEventListener('pointerdown', (e) => { if (!e.button) grab(e, f, t, slotOff(mode.slot), () => setTimeout(home, 0)); });
    t.addEventListener('dblclick', () => { seat(f, t, slotOff(mode.slot), 0, 0); keepOffs(); });
    window.addEventListener('resize', () => { if (up()) { placeMain(); placeGhosts(); } });
  }
  // the other open bills: a look-only window each (their lines and their total); a press on one makes it the live bill, its title drags it
  function wireGhosts() {
    const box = el.querySelector('.pf-ghosts');
    let swallow = false;   // a drag that ends over the window is not a press on it
    box.addEventListener('pointerdown', (e) => {
      swallow = false;
      const t = e.target.closest('.pf-g-title');
      if (!t || e.button) return;
      const g = t.closest('.pf-g');
      grab(e, g, t, slotOff(Number(g.dataset.slot)), (far) => { swallow = far; });
    });
    box.addEventListener('click', (e) => {
      const g = e.target.closest('.pf-g');
      if (!g) return;
      if (swallow) { swallow = false; return; }
      press(Number(g.dataset.slot));
    });
  }
  function press(slot) {
    const d = D();
    if (!d || pops.length || expOpen() || waiting()) return;   // a window of the screen is open (its money is of THIS bill): the other bills wait
    if (d.goBill(slot)) { sel = null; setTimeout(home, 0); }
  }
  // a bill with something in it has its window; an empty one has none (its slot waits for the next Ctrl+S)
  const hasBill = (o) => o.lines.length > 0 || o.extra > 0 || o.adj !== 0;
  const othersOf = (d) => (typeof d.others === 'function' ? d.others().filter(hasBill) : []);
  let ghostSig = '', recent = [];
  function ghostHtml(g, count) {
    const ret = g.kind === 'return';
    const rows = g.lines.map((l, i) => `<tr><td>${i + 1}</td><td dir="ltr">${esc(l.c)}</td><td class="pf-name"><span class="notr" dir="auto">${esc(l.name || l.ar)}</span></td><td>${esc(l.q)}</td><td>${esc(l.k > 1 ? l.w : 0)}</td><td>${n3(l.p)}</td><td>${n3(l.total)}</td></tr>`);
    if (g.extra > 0) rows.push(`<tr><td>${g.lines.length + 1}</td><td dir="ltr">1</td><td class="pf-name"><span>أصناف متنوعة</span></td><td>1</td><td>0</td><td>${n3(g.extra)}</td><td>${n3(g.extra)}</td></tr>`);
    const bill = [`<span>فاتورة ${g.i + 1} من ${count}</span>`];
    if (g.cust) bill.push(`<span><span>آجل</span>: <b class="notr">${esc(g.cust)}</b></span>`);
    if (g.note) bill.push('<span>فيها مذكرة</span>');
    return `<section class="pf-g${ret ? ' pf-g-ret' : ''}" data-slot="${g.i}" style="--pf-i:${g.i}">` +
      `<div class="pf-g-head"><h1>${ret ? 'مرتجعات' : 'مبيعات'}</h1><div class="pf-g-title">${ret ? 'تسجيل المرتجعات' : 'تسجيل المبيعات'}</div><div class="pf-g-no">${bill.join('<i>·</i>')}</div></div>` +
      '<div class="pf-g-grid"><table><colgroup><col class="c-n"><col class="c-code"><col><col class="c-q"><col class="c-w"><col class="c-p"><col class="c-t"></colgroup>' +
        '<thead><tr><th>م</th><th>الكود</th><th>اسم الصنف</th><th>الكمية</th><th>أجزاء</th><th>سعر البيع</th><th>المجموع</th></tr></thead>' +
        `<tbody>${rows.join('')}</tbody></table></div>` +
      `<div class="pf-g-foot"><span>دوس على الشباك عشان تشتغل فيه</span><div class="pf-g-total"><small>${ret ? 'إجمالي المرتجع' : 'الإجمالي'}</small><strong dir="ltr">${n2(g.due)}</strong></div></div>` +
    '</section>';
  }
  function drawGhosts(oth, count, flip) {
    const box = el.querySelector('.pf-ghosts');
    const order = oth.slice().sort((a, b) => recent.indexOf(a.i) - recent.indexOf(b.i) || a.i - b.i);   // the one he left last is on top
    const html = order.map((g) => ghostHtml(g, count)).join('');
    if (html === ghostSig && !flip) return;
    if (html !== ghostSig) {
      box.innerHTML = html;
      ghostSig = html;
    }
    placeGhosts();
    box.querySelectorAll('.pf-g-grid').forEach((g) => { g.scrollTop = g.scrollHeight; });
  }
  // one window or several: the live frame goes beside its brothers by its bill's number, the others are drawn
  function layout(d, v) {
    const oth = othersOf(d), multi = oth.length > 0, slot = multi ? v.cur : -1, key = multi + '|' + slot, flip = key !== layoutKey;
    layoutKey = key;
    mode = { multi, slot };
    if (recent[recent.length - 1] !== v.cur) recent = recent.filter((i) => i !== v.cur).concat(v.cur);
    el.querySelector('.pf-body').classList.toggle('pf-multi', multi);
    el.querySelector('.pf-sale').style.setProperty('--pf-i', String(Math.max(slot, 0)));
    if (flip) placeMain();
    drawGhosts(oth, v.bills.length, flip);
  }
  // a bill saved or cancelled while others are open: its window closes (the slot stays, empty and not drawn) and the next open window takes over
  function closeLive() {
    const d = D();
    if (!d || !up() || typeof d.others !== 'function' || d.busy()) return;   // an item still going into this bill: it is not empty any more
    const v = d.view();
    if (v.lines.length || v.extra > 0 || v.adj) return;   // something was typed into this slot since
    const open = othersOf(d);
    if (open.length) d.goBill((open.find((o) => o.i > v.cur) || open[0]).i);
  }

  // ---------- drawing ----------
  let sel = null, seen = { cur: -1, n: 0 }, wantAdd = false;
  const rowsOf = (v) => v.lines.length + (v.extra > 0 ? 1 : 0);   // «/» money added = a line of its own, «أصناف متنوعة», code 1
  const chosen = (v) => { const n = rowsOf(v); return !n ? -1 : sel == null || sel >= n || sel < 0 ? n - 1 : sel; };
  function render() {
    const d = D();
    if (!up() || !d) return;
    const v = d.view();
    layout(d, v);
    if (v.cur !== seen.cur || v.lines.length !== seen.n) sel = null;
    const grew = wantAdd && v.cur === seen.cur && v.lines.length === seen.n + 1;
    seen = { cur: v.cur, n: v.lines.length };
    const ci = chosen(v), ret = v.kind === 'return';
    el.classList.toggle('pf-return', ret);
    el.querySelector('.pf-head h1').textContent = ret ? 'مرتجعات' : 'مبيعات';
    el.querySelector('.pf-title').textContent = ret ? 'تسجيل المرتجعات' : 'تسجيل المبيعات';
    const rows = v.lines.map((l, i) => {
      const x = l.x ? mmyy(l.x) : l.xmiss ? '؟' : l.pickable && !ret && l.dated ? '<button type="button" class="pf-link" data-pf-x>اختار</button>' : '';
      const soon = l.x && expiring(l.x);
      return `<tr data-i="${i}" class="${i === ci ? 'on' : ''}${l.over ? ' over' : ''}"><td>${i + 1}</td><td dir="ltr">${esc(l.c)}</td><td class="pf-name">${thumb(l.c, l.name, l.name)}<span class="notr" dir="auto">${esc(l.name || l.ar)}</span></td>` +
        `<td class="pf-q" data-c="q">${esc(l.q)}</td><td data-c="w">${esc(l.k > 1 ? l.w : 0)}</td><td data-c="p"${l.vp ? ' class="pf-vp"' : ''}>${n3(l.p)}</td><td>0</td>` +
        `<td data-c="x" dir="ltr"${soon ? ' class="pf-soon"' : ''}>${x}</td><td>0</td><td>${n3(l.total)}</td></tr>`;
    });
    if (v.extra > 0) {
      const i = v.lines.length;
      rows.push(`<tr data-i="${i}" class="${i === ci ? 'on' : ''}"><td>${i + 1}</td><td dir="ltr">1</td><td class="pf-name"><span>أصناف متنوعة</span></td><td class="pf-q">1</td><td>0</td><td>${n3(v.extra)}</td><td>0</td><td></td><td>0</td><td>${n3(v.extra)}</td></tr>`);
    }
    el.querySelector('.pf-rows').innerHTML = rows.join('');
    el.querySelector('.pf-n').textContent = String(rowsOf(v) + 1);
    // «فاتورة 1 من 2 · آجل: … · مذكرة»
    const bill = [`<span>فاتورة ${v.cur + 1} من ${v.bills.length}</span>`];
    if (v.cust) bill.push(`<span><span>آجل</span>: <b class="notr">${esc(v.cust.name)}</b></span>`);
    if (v.note) bill.push('<span>فيها مذكرة</span>');
    el.querySelector('.pf-billno').innerHTML = bill.join('<i>·</i>');
    drawInfo(v, ci);
    drawSubs(v, ci);
    el.querySelector('.pf-total strong').textContent = n2(v.due);
    el.querySelector('.pf-total small').textContent = ret ? 'إجمالي المرتجع' : 'الإجمالي';
    el.querySelector('.pf-sub').innerHTML = v.adj ? `<span>${v.adj < 0 ? 'خصم' : 'زيادة'}</span> <b dir="ltr">${n2(Math.abs(v.adj))}</b> <span>من</span> <b dir="ltr">${n2(v.gross)}</b>` : '';
    drawSide(v);
    if (grew) {
      wantAdd = false;
      const g = el.querySelector('.pf-grid');
      g.scrollTop = g.scrollHeight;
      const l = v.lines[v.lines.length - 1];
      if (l && l.vp && !pops.length) openPrice(v.lines.length - 1);   // «أدخل سعر البيع للصنف», as PharmaFly asks for a changing price
    } else {
      const on = el.querySelector('.pf-rows tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    }
  }
  const expiring = (x) => { const now = new Date(); return (Number(x.slice(0, 4)) - now.getFullYear()) * 12 + Number(x.slice(5, 7)) - 1 - now.getMonth() <= 3; };
  // the dashed box: the chosen line's name, what is in stock, whether it has a date, its parts (PharmaFly's «الكمية / له تاريخ / الأجزاء»)
  function drawInfo(v, ci) {
    const box = el.querySelector('.pf-info');
    const l = v.lines[ci];
    if (!l) { box.innerHTML = ci >= 0 ? '<div class="pf-nm">أصناف متنوعة</div>' : ''; return; }
    const warn = l.sold0 ? '<span class="pf-note">مفيش رصيد: هتتباع من غير رصيد</span>' : l.over ? '<span class="pf-warn">الكمية أكتر من الرصيد</span>' : '';
    box.innerHTML = thumb(l.c, l.name, l.name) + `<div class="pf-more"><div class="pf-nm"><span class="notr" dir="auto">${esc(l.name)}</span>${l.ar ? `<small class="notr">${esc(l.ar)}</small>` : ''}</div>` +
      `<div class="pf-facts"><span><span>الكمية</span> <b dir="ltr">${esc(l.stock)}</b></span><span><span>له تاريخ</span> <b>${l.dated ? 'نعم' : 'لا'}</b></span><span><span>الأجزاء</span> <b>${esc(l.k)}</b></span>` +
      (l.after !== '' && v.kind !== 'return' ? `<span><span>الباقي بعد البيعة</span> <b dir="ltr">${esc(l.after)}</b></span>` : '') +
      (l.held ? `<span><span>مستنية الروبوت</span> <b dir="ltr">${esc(l.held)}</b></span>` : '') + `${warn}</div></div>`;
  }
  // «بدايل الصنف المختار»: in the side column by themselves (owner 2026-12-06); a tap puts one in the line's place, with its quantity (the phone's «🔁 بدائل»)
  function drawSubs(v, ci) {
    const box = el.querySelector('.pf-subs'), d = D(), l = v.lines[ci];
    const list = l ? d.subs(ci) : [];
    box.classList.toggle('hidden', !list.length);
    if (!list.length) { box.innerHTML = ''; box.dataset.i = ''; return; }
    const why = d.why(ci);
    box.dataset.i = String(ci);
    box.innerHTML = `<h4>بدايل الصنف المختار</h4><div class="pf-why"><span class="notr" dir="ltr">${esc(why.ing)}</span>${why.form ? ` · <span>${esc(why.form)}</span>` : ''}</div>` +
      list.map((x) => `<div class="pf-sub1">${thumb(x.id, x.name, x.name)}<button type="button" data-pf-swap="${esc(x.id)}"><b class="notr" dir="ltr">${esc(x.name)}</b>` +
        `<small><span dir="ltr">${n2(x.price)}</span> · <span>الموجود</span> <span>${esc(x.qty)}</span></small>` +
        `<small>${x.diff ? `<span>${esc(x.diff)}</span>` : ''}${x.diff && !x.sure ? ' · ' : ''}${x.sure ? '' : '<span class="pf-unsure">اتأكد</span>'}</small></button></div>`).join('') +
      '<p>دوسة تنزّله مكان الصنف · القرار للصيدلي</p>';
  }
  function drawSide(v) {
    const d = D();
    if (!up() || !d) return;
    v = v || d.view();
    const now = new Date();
    el.querySelector('.pf-clock').textContent = `${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')}`;
    el.querySelector('.pf-date').textContent = now.toLocaleDateString(root.lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
    const S = window.AskerStaff, who = S && S.isStaff() ? S.myName() : '';
    const asks = window.AskerRobot ? window.AskerRobot.reports().length : 0;
    el.querySelector('.pf-foot').innerHTML = `<div><span>البياع</span>: ${who ? `<b class="notr">${esc(who)}</b>` : '<b>صاحب الصيدلية</b>'}</div>` +
      `<div><span>فواتير مستنية الروبوت</span>: <b>${esc(v.waiting)}</b></div>` +
      (asks ? `<button type="button" class="pf-ask" data-pf-go="list"><span>الروبوت محتاج رأيك</span> <b>${esc(asks)}</b></button>` : '');
  }
  // what the sale itself says (a card cancelled in PharmaFly, a bill kept for later …) is said on this screen too
  let msgT = null;
  function flash(text, bad) {
    const m = el && el.querySelector('.pf-msg');
    if (!m) return;
    const under = top();
    const box = under && under.w.querySelector('.pf-err');
    if (box && bad) { box.textContent = text; return; }
    m.textContent = text || '';
    m.classList.toggle('bad', !!bad);
    clearTimeout(msgT);
    msgT = setTimeout(() => { m.textContent = ''; }, 6000);
  }

  // ---------- the windows ----------
  const pops = [];
  const top = () => pops[pops.length - 1] || null;
  const PKEY = 'asker-pf-pos';
  const places = () => { try { return JSON.parse(localStorage.getItem(PKEY) || '{}') || {}; } catch (e) { return {}; } };
  const clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
  function place(w, name) {
    const saved = places()[name], r = w.getBoundingClientRect();
    const x = saved ? saved[0] : (window.innerWidth - r.width) / 2, y = saved ? saved[1] : Math.max(60, (window.innerHeight - r.height) / 2 - 10);
    w.style.left = Math.round(clamp(x, 4, window.innerWidth - r.width - 4)) + 'px';
    w.style.top = Math.round(clamp(y, 4, window.innerHeight - r.height - 4)) + 'px';
  }
  // dragged by its title; where he leaves it is where it opens next time
  function drag(w, name) {
    const t = w.querySelector('.pf-tab');
    if (!t) return;
    t.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const r = w.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      const move = (ev) => {
        w.style.left = Math.round(clamp(ev.clientX - dx, 4, window.innerWidth - r.width - 4)) + 'px';
        w.style.top = Math.round(clamp(ev.clientY - dy, 4, window.innerHeight - 60)) + 'px';
      };
      const end = () => {
        window.removeEventListener('pointermove', move);
        const all = places();
        all[name] = [parseInt(w.style.left, 10), parseInt(w.style.top, 10)];
        try { localStorage.setItem(PKEY, JSON.stringify(all)); } catch (er) { /* private window */ }
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end, { once: true });
    });
  }
  function popup(name, title, body) {
    const w = document.createElement('div');
    w.className = `pf-pop pf-w-${name}`;
    w.setAttribute('role', 'dialog');
    w.setAttribute('aria-modal', 'true');
    w.setAttribute('aria-label', title);
    w.innerHTML = `<div class="pf-tab">${title}</div><button type="button" class="pf-close" data-pf-close aria-label="اقفل">×</button><div class="pf-in">${body}</div>`;
    const shade = document.createElement('div');
    shade.className = 'pf-shade';
    el.append(shade, w);
    place(w, name);
    drag(w, name);
    const p = { name, w, shade, key: null, q: (s) => w.querySelector(s), err: (t) => { const x = w.querySelector('.pf-err'); if (x) x.textContent = t || ''; } };
    w.addEventListener('click', (e) => { if (e.target.closest('[data-pf-close]')) close(p); else setTimeout(refocus, 0); });
    shade.addEventListener('click', () => setTimeout(refocus, 0));
    pops.push(p);
    return p;
  }
  function close(p) {
    const i = pops.indexOf(p);
    if (i < 0) return;
    pops.splice(i, 1);
    if (p.w.querySelector('[data-voice]')) hush();   // a window that closes stops listening for its box
    p.w.remove();
    p.shade.remove();
    setTimeout(home, 0);
  }
  const closeAll = () => { while (pops.length) close(top()); };
  // a money box holds a number of pounds, nothing else: letters typed by mistake or a sticker's digits never save a bill
  const isMoney = (s) => /^\d{0,5}(\.\d{0,3})?$/.test(ascii(s).replace(',', '.'));
  const notMoney = (s) => (/^\d{6,}$/.test(ascii(s)) ? 'ده رقم ملصق مش مبلغ' : 'اكتب المدفوع أرقام بس');
  // an item still on its way into the bill: nothing saves, leaves or cancels the bill under it
  const waiting = () => { const d = D(); if (!d || !d.busy()) return false; flash('لحظة: الصنف لسه بينزل، جرّب تاني', true); return true; };
  const focusSel = (x) => { if (x) { x.focus(); if (x.select) x.select(); } };
  // where the cursor goes back to in a window: its own box, else its first box on the screen, else its ready button («لا» on a question). Never just the first
  // button: a «تقريب» one there would turn his Enter into a discount (2026-12-06)
  const boxOf = (p) => (p.home && p.home()) || [...p.w.querySelectorAll('.pf-in input, .pf-in textarea')].find((x) => x.getClientRects().length > 0) || p.q('.pf-ok') || p.q('.pf-in button');
  function refocus() {
    const p = top();
    if (p && !p.w.contains(document.activeElement)) focusSel(boxOf(p));
  }
  const field = (label, attr, value, cls) => `<label class="pf-f${cls ? ' ' + cls : ''}"><span>${label}</span><input ${attr} type="text" autocomplete="off" value="${esc(value ?? '')}" /></label>`;
  const numField = (label, attr, value, cls) => field(label, `${attr} inputmode="decimal" dir="ltr"`, value, cls);
  const shown = (label, attr, cls) => `<div class="pf-f${cls ? ' ' + cls : ''}"><span>${label}</span><output ${attr} dir="ltr"></output></div>`;
  const acts = (ok, other) => `<p class="pf-err" role="alert"></p><div class="pf-acts"><button type="button" class="pf-ok" data-pf-ok>${ok}</button>${other || '<button type="button" data-pf-close>خروج</button>'}</div>`;

  // «تأكيد»: «لا» has the focus, as PharmaFly's own questions; Y / N, the arrows and Enter
  // no = what «لا» does; ready = «نعم» has the focus (Enter = yes)
  function ask(text, yes, no, ready) {
    const p = popup('ask', 'تأكيد', `<p class="pf-qtext">${esc(text)}</p><div class="pf-acts"><button type="button" data-yes>نعم</button><button type="button" class="pf-ok" data-no>لا</button></div>`);
    const y = p.q('[data-yes]'), n = p.q('[data-no]');
    y.onclick = () => { close(p); yes(); };
    n.onclick = () => { close(p); if (no) no(); };
    (ready ? y : n).focus();
    p.key = (c) => {
      if (c === 'ArrowLeft' || c === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (c === 'KeyY') { y.click(); return true; }
      if (c === 'KeyN') { n.click(); return true; }
      if (c === 'Enter') { (document.activeElement === y ? y : n).click(); return true; }
      return false;
    };
  }

  // «بحث عن صنف»
  function openSearch(text, listen) {
    const d = D();
    if (!d) return;
    let mid = false, list = [], at = 0, moved = !!text;
    const p = popup('search', 'بحث عن صنف',
      `<div class="pf-line"><label for="pfQ">الاسم</label><input id="pfQ" type="text" dir="auto" autocomplete="off" spellcheck="false" />${mic('#pfQ', 'قول اسم الصنف', 'replace')}<button type="button" class="pf-mid" aria-pressed="false">البحث في وسط الاسم [F3]</button></div>` +
      '<p class="pf-count"></p>' +
      '<div class="pf-list"><table><colgroup><col class="c-code"><col><col class="c-p"><col class="c-q2"></colgroup><thead><tr><th>الكود</th><th>اسم الصنف</th><th>سعر البيع</th><th>الموجود</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="pf-searchfoot"><span>الأسهم تختار · Enter ينزّل الصنف في السطر · Esc يقفل</span><button type="button" data-pf-close>خروج</button></div>');
    const input = p.q('#pfQ'), body = p.q('tbody'), count = p.q('.pf-count'), midB = p.q('.pf-mid');
    const mark = () => {
      [...body.children].forEach((tr, i) => tr.classList.toggle('on', i === at));
      const on = body.children[at];
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const draw = () => {
      const q = input.value.trim();
      count.innerHTML = !d.view().loaded ? '<span>بيحمّل الأصناف…</span>' : !q ? '' : `<span>عدد أصناف نتيجة البحث</span>: <b>${list.length}</b>`;
      body.innerHTML = list.map((it, i) => `<tr data-k="${i}" class="${it.none ? 'none' : ''}"><td dir="ltr">${esc(it.id)}</td><td class="pf-name">${thumb(it.id, it.name, it.name)}<span class="notr" dir="auto">${esc(it.name)}</span>${it.ar ? `<small class="notr">${esc(it.ar)}</small>` : ''}</td><td>${n2(it.price)}</td><td dir="ltr">${esc(it.stock)}</td></tr>`).join('');
      mark();
    };
    const run = () => { const q = input.value.trim(); list = q ? d.search(q, mid) : []; at = 0; draw(); };
    const take = (i) => { const it = list[i]; if (!it) return; close(p); addCode(it.id); };
    input.addEventListener('input', () => { moved = false; run(); });
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.dataset.k); moved = true; mark(); input.focus(); } });
    body.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.dataset.k)); });
    const toggle = () => { mid = !mid; midB.setAttribute('aria-pressed', String(mid)); moved = false; run(); input.focus(); };
    midB.onclick = toggle;
    p.key = (c) => {
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[c];
      if (step) { at = clamp(at + step, 0, list.length - 1); moved = true; mark(); return true; }
      if (c === 'F3') { toggle(); return true; }
      if (c !== 'Enter') return false;
      const q = ascii(input.value);
      if (/^\d+$/.test(q)) { close(p); addRaw(q); }                          // a code or a sticker scanned into the search
      else if (list.length === 1 || (moved && list.length)) take(at);
      else if (list.length) { moved = true; mark(); }                        // the first Enter goes into the list, the next one takes
      return true;
    };
    input.value = text || '';
    run();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length); // typing goes on after what he wrote
    const m = listen && p.q('[data-voice]');
    if (m) m.click();   // «🎤 قول اسم الصنف» on the sale: the search opens already listening
  }

  // «تغيير الكمية ـ الوحدة» (+): parts first (1 ready), then boxes, and what that is worth
  function openParts() {
    const d = D(), v = d.view(), i = chosen(v), l = v.lines[i];
    if (!l) return flash(i >= 0 ? '«أصناف متنوعة»: شيلها بـ − واكتبها تاني' : 'ضيف صنف الأول', true);
    if (!(l.k > 1)) return flash(L().partsError(l.k, 0, 1), true);
    const p = popup('parts', 'تغيير الكمية ـ الوحدة',
      `<div class="pf-f"><span>اسم الصنف</span><output class="notr" dir="auto">${esc(l.name)}</output></div>` +
      `<div class="pf-two">${numField('أجزاء', 'data-w', 1, 'big')}${numField('العبوات', 'data-q', 0, 'big')}</div>` +
      shown('بالقيمة', 'data-v', 'big') + acts('موافق (Enter)'));
    const w = p.q('[data-w]'), q = p.q('[data-q]'), out = p.q('[data-v]');
    const worth = () => { out.textContent = n2(num(q.value) * l.p + num(w.value) * l.p / l.k); p.err(''); };
    w.addEventListener('input', worth);
    q.addEventListener('input', worth);
    const ok = () => {
      const boxes = num(q.value), parts = num(w.value), bad = L().partsError(l.k, boxes, parts);
      if (bad) { p.err(bad); return; }
      close(p);
      d.setQty(i, boxes, parts);
    };
    p.q('[data-pf-ok]').onclick = ok;
    p.key = (c) => {
      if (c === 'ArrowDown') { focusSel(q); return true; }
      if (c === 'ArrowUp') { focusSel(w); return true; }
      if (c === 'Enter') { ok(); return true; }
      return false;
    };
    p.redraw = worth;
    worth();
    focusSel(w);
  }

  // «حذف صنف» (−): the row's number, 1 ready, as PharmaFly asks it
  function openRemove() {
    const d = D(), v = d.view(), n = rowsOf(v);
    if (!n) return;
    const p = popup('remove', 'حذف صنف', numField('ادخل رقم صف الصنف المراد ازالته', 'data-n', 1, 'big') + acts('OK', '<button type="button" data-pf-close>Cancel</button>'));
    const box = p.q('[data-n]');
    const ok = () => {
      const k = num(box.value);
      if (!Number.isInteger(k) || k < 1 || k > n) { p.err(`رقم الصف من 1 لـ ${n}`); focusSel(box); return; }
      close(p);
      if (k - 1 < v.lines.length) d.remove(k - 1); else d.setExtra(0);
    };
    p.q('[data-pf-ok]').onclick = ok;
    p.key = (c) => (c === 'Enter' ? (ok(), true) : false);
    focusSel(box);
  }

  // «أصناف سريعة البيع» (*): PharmaFly's grid, as «⚡ سريع» keeps it
  function openQuick(page) {
    const d = D(), q = d.quick();
    if (!q.rows.length) return flash('مفيش أصناف سريعة البيع لسه', true);
    const p = popup('quick', 'أصناف سريعة البيع', `<div class="pf-qgrid" style="grid-template-columns:repeat(${q.cols},minmax(0,1fr))"></div><div class="pf-pages">${q.pages.map((n, k) => `<button type="button" data-page="${n}">${k + 1}</button>`).join('')}</div>`);
    const grid = p.q('.pf-qgrid');
    let now = q.pages.includes(page) ? page : q.pages[0];
    const draw = () => {
      p.w.querySelectorAll('[data-page]').forEach((b) => b.classList.toggle('on', Number(b.dataset.page) === now));
      grid.innerHTML = q.rows.map((r, k) => (r.d === now ? `<button type="button" data-k="${k}" data-r="${r.r}" data-col="${r.c}" class="notr${r.off ? ' off' : ''}" style="grid-row:${r.r + 1};grid-column:${r.c + 1}" dir="auto">${esc(r.t)}</button>` : '')).join('');
      const first = grid.querySelector('button');
      if (first) first.focus();
    };
    p.w.addEventListener('click', (e) => {
      const pg = e.target.closest('[data-page]');
      if (pg) { now = Number(pg.dataset.page); draw(); return; }
      const b = e.target.closest('[data-k]');
      if (b) { close(p); wantAdd = true; d.quickTap(Number(b.dataset.k)); }
    });
    p.key = (c) => {
      const turn = (step) => { now = q.pages[clamp(q.pages.indexOf(now) + step, 0, q.pages.length - 1)]; draw(); };
      if (c === 'PageDown' || c === 'PageUp') { turn(c === 'PageDown' ? 1 : -1); return true; }
      const dig = /^(?:Digit|Numpad)([1-9])$/.exec(c);
      if (dig) { if (q.pages[Number(dig[1]) - 1] != null) { now = q.pages[Number(dig[1]) - 1]; draw(); } return true; }
      const move = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[c];   // like PharmaFly: the first column is on the left
      if (!move) return false;
      const all = [...grid.querySelectorAll('button')], a = document.activeElement;
      if (!all.includes(a)) { if (all[0]) all[0].focus(); return true; }
      const r = Number(a.dataset.r), col = Number(a.dataset.col);
      const next = all.filter((b) => (move[0] ? Math.sign(Number(b.dataset.r) - r) === move[0] : Number(b.dataset.r) === r && Math.sign(Number(b.dataset.col) - col) === move[1]))
        .sort((x, y) => Math.abs(x.dataset.r - r) * 100 + Math.abs(x.dataset.col - col) - (Math.abs(y.dataset.r - r) * 100 + Math.abs(y.dataset.col - col)))[0];
      if (next) next.focus();
      return true;
    };
    draw();
  }

  // «مبيعات غير مكودة» (/): how many and the price of one; goes in as a line «أصناف متنوعة»
  function openUncoded() {
    const d = D(), v = d.view();
    const p = popup('uncoded', 'مبيعات غير مكودة', `<div class="pf-two">${numField('الكمية', 'data-q', 1, 'big')}${numField('سعر الوحدة', 'data-p', 0, 'big')}</div>` + acts('موافق'));
    const q = p.q('[data-q]'), price = p.q('[data-p]');
    const ok = () => {
      const amount = r2(num(q.value) * num(price.value));
      if (!(amount > 0)) { p.err('اكتب السعر'); focusSel(price); return; }
      const had = v.adj < 0;
      close(p);
      d.setExtra(v.extra + amount);
      if (had) flash('الخصم اتشال: دوس F2 تاني لو عاوزه', true);
      else if (!v.lines.length) flash('ضيف صنف كمان: الروبوت لسه ما بيعرفش يكتب غير المكودة لوحدها', true);
    };
    p.q('[data-pf-ok]').onclick = ok;
    p.key = (c) => {
      if (c !== 'Enter') return false;
      if (document.activeElement === q) focusSel(price); else ok();
      return true;
    };
    focusSel(price);
  }

  // the discount boxes (F2 on the sale screen, and inside the cash and credit windows): a percentage, or an amount; what is typed in one empties the other
  const discFields = (v) => `<div class="pf-two">${numField('نسبة الخصم', 'data-pc', '')}${numField('الخصم بالقيمة', 'data-am', v.adj < 0 ? n2(-v.adj) : '')}</div>`;
  function discBind(p, v, changed) {
    const pc = p.q('[data-pc]'), am = p.q('[data-am]'), first = am.value;
    let touched = false;
    pc.addEventListener('input', () => {
      if (/[%٪]\s*$/.test(pc.value)) pc.value = pc.value.replace(/[%٪]\s*$/, '');   // «10%» typed as it is said: it was read as no discount at all
      touched = true; am.value = ''; changed();
    });
    am.addEventListener('input', () => { touched = true; pc.value = ''; changed(); });
    // the bill's new signed «فكة»: what is on the bill when nothing was typed here
    return {
      pc, am, adj: () => (touched ? L().discounted(v.lines, v.extra, num(pc.value), num(am.value)) : v.adj), touched: () => touched,
      // the boxes as they were when the window opened (a button's choice taken back)
      reset: () => { touched = false; pc.value = ''; am.value = first; },
    };
  }

  // the quick buttons (owner 2026-12-06: «ادوس وينزل في الخصم على طول»; the figures are the commonest in his sales, 1, 2, 3 and half a pound): «خصم» ½ 1 2 3 and «زوّد» ½ 1 2 3,
  // and the two «تقريب لـ5». Each has a key written under it; the keys are the places of the letters (so they work on the Arabic layout too) and never a digit, because the
  // digits are what he types into the boxes: the top letter row = discount, the home row = add, Z and X = the roundings
  const QUICK = [['KeyQ', 'Q', -0.5], ['KeyW', 'W', -1], ['KeyE', 'E', -2], ['KeyR', 'R', -3], ['KeyA', 'A', 0.5], ['KeyS', 'S', 1], ['KeyD', 'D', 2], ['KeyF', 'F', 3]];
  const frac = (x) => (x === 0.5 ? '½' : String(x));
  const quickHtml = () => '<div class="pf-quick">' + [-1, 1].map((sg) => '<div>' + QUICK.filter((q) => Math.sign(q[2]) === sg).map(([, k, x]) =>
    `<button type="button" data-quick="${x}"><span>${sg < 0 ? 'خصم' : 'زوّد'}</span> <b dir="ltr">${frac(Math.abs(x))}</b><kbd dir="ltr">${k}</kbd></button>`).join('') + '</div>').join('') + '</div><div class="pf-round"></div>';
  // what a button chose is ONE signed figure for the whole bill (a discount is minus, an add is plus), and replaces what was typed; typing replaces it back. A second press of the
  // same button takes it back, except where `instant` is given (the F2 window): there a button's choice goes onto the bill at once and the window closes.
  function adjustBar(p, v, disc, changed, instant) {
    const bar = p.q('.pf-quick'), rounds = p.q('.pf-round');
    let quick = null, round = null;   // round = { adj: the bill's signed figure, rel: what the button shows }
    // a discount never goes below nothing to pay (the same clamp as a typed one)
    const adj = () => (quick != null ? (quick < 0 ? L().discounted(v.lines, v.extra, 0, -quick) : quick) : round != null ? round.adj : disc.adj());
    const marks = () => bar.querySelectorAll('[data-quick]').forEach((b) => b.classList.toggle('on', quick != null && Number(b.dataset.quick) === quick));
    const drawRounds = () => {
      const was = quick != null ? adj() : disc.adj(), base = r2(v.gross + was);
      const opts = round == null ? L().roundOptions(base) : [{ to: r2(v.gross + round.adj), adj: round.rel }];
      rounds.innerHTML = opts.map((o, i) => `<button type="button" class="${round == null ? '' : 'on'}" data-round="${o.adj}"><span>تقريب لـ</span> <b dir="ltr">${n2(o.to)}</b> <small><span>${o.adj < 0 ? 'خصم' : 'زيادة'}</span> <b dir="ltr">${n2(Math.abs(o.adj))}</b></small><kbd dir="ltr">${i ? 'X' : 'Z'}</kbd></button>`).join('');
    };
    const clear = () => { quick = null; round = null; drawRounds(); marks(); };
    const done = () => { drawRounds(); marks(); changed(); if (instant) instant(); };
    const pickQuick = (x) => {
      quick = !instant && quick === x ? null : x;
      round = null;
      disc.reset();
      if (quick != null) disc.am.value = quick < 0 ? n2(-quick) : '';
      done();
    };
    const pickRound = (b) => {
      if (round != null) round = null;
      else {
        const rel = Number(b.dataset.round);
        round = { adj: r2((quick != null ? adj() : disc.adj()) + rel), rel };
        if (quick != null) { quick = null; disc.reset(); }
      }
      done();
    };
    const tap = (e, run) => {
      e.stopPropagation();   // the round button is drawn again below
      if (e.detail > 1) return;   // a double tap is one tap
      if (instant) deafen();   // the window is gone after the first: the second click must not land on the bill under it
      run();
    };
    bar.addEventListener('click', (e) => { const b = e.target.closest('[data-quick]'); if (b) tap(e, () => pickQuick(Number(b.dataset.quick))); });
    rounds.addEventListener('click', (e) => { const b = e.target.closest('[data-round]'); if (b) tap(e, () => pickRound(b)); });
    drawRounds();
    return {
      adj, clear, picked: () => quick != null || round != null,
      // a key of a button: true when it was one
      key(c, e) {
        const q = QUICK.find((x) => x[0] === c), z = c === 'KeyZ' || c === 'KeyX';
        if (!q && !z) return false;
        // a held key, or the letter that has only just opened this window, is not a press of its button
        if ((e && e.repeat) || (c === opened.c && Date.now() - opened.at < 700)) return true;
        if (q) pickQuick(q[2]);
        else { const b = rounds.querySelectorAll('[data-round]')[c === 'KeyZ' ? 0 : 1]; if (b) pickRound(b); }
        return true;
      },
    };
  }
  function openDiscount() {
    const d = D(), v = d.view();
    if (!v.lines.length) return flash('ضيف صنف الأول', true);
    const p = popup('discount', 'خصم', discFields(v) + quickHtml() + shown('بعد الخصم', 'data-v', 'big') + acts('موافق (Enter)'));
    const out = p.q('[data-v]');
    let disc = null, bar = null;
    const worth = () => { out.textContent = n2(v.gross + bar.adj()); };
    const ok = () => { const a = bar.adj(), had = bar.picked() || disc.touched(); close(p); if (had) d.setAdj(a); };
    disc = discBind(p, v, () => { bar.clear(); worth(); });
    bar = adjustBar(p, v, disc, worth, ok);   // a button goes onto the bill at once
    p.redraw = worth;
    p.q('[data-pf-ok]').onclick = ok;
    p.key = (c, e) => {
      if (bar.key(c, e)) return true;
      const a = document.activeElement;
      // as PharmaFly: ↓ from the percentage to the amount, ↑ back
      if (c === 'ArrowDown' && a === disc.pc) { focusSel(disc.am); return true; }
      if (c === 'ArrowUp' && a === disc.am) { focusSel(disc.pc); return true; }
      if (c !== 'Enter') return false;
      if (a && a.matches('[data-quick], [data-round]')) { a.click(); return true; }
      if (a === disc.pc && !disc.pc.value.trim()) focusSel(disc.am); else ok();   // «F2, Enter» goes on to the amount
      return true;
    };
    worth();
    focusSel(disc.pc);
  }

  // saving: what the sale itself refuses is shown; «متجاوز» and «موقوف» are the owner's yes or no on the screen
  async function save(yes) {
    if (waiting()) return;
    const d = D();
    const r = await Promise.race([d.save(yes), new Promise((ok) => setTimeout(() => ok({ ok: true }), 0))]);   // refusals answer at once; sending goes on behind
    if (!r || r.ok) { sel = null; closeLive(); setTimeout(home, 0); return; }   // «اتحفظت» is said by the sale itself (mirrored below)
    if (r.why === 'over' || r.why === 'stopped') {
      const o = d.over(), money = TS().money;
      const text = r.why === 'stopped' ? 'العميل ده موقوف والبيع ليه كاش بس. تبيعه آجل برضه؟' : `العميل متجاوز الحد: هيبقى عليه ${money(o.after)} والحد ${money(o.lim)}. توافق على البيع؟`;
      ask(text, () => save({ ...yes, [r.why]: true }));
      return;
    }
    flash(r.msg, true);
  }

  // «مبيعات نقدية» (C): the value, what he paid (ready and selected), the rest; Enter saves, F2 opens the discount
  function openCash() {
    if (waiting()) return;
    const d = D(), v = d.view();
    if (!v.lines.length) return flash('ضيف صنف الأول', true);
    const ret = v.kind === 'return';
    const p = popup('cash', ret ? 'مرتجع نقدي' : 'مبيعات نقدية',
      shown(ret ? 'قيمة المرتجع' : 'قيمة المبيعات', 'data-v', 'huge') +
      quickHtml() +
      `<div class="pf-extra hidden">${discFields(v)}</div>` +
      (ret ? '' : numField('المدفوع', 'data-paid', '', 'huge') + shown('الباقى', 'data-rest', 'huge')) +
      acts('Ok (Enter)', '<button type="button" data-extra>[F2] Extra</button>'));
    const out = p.q('[data-v]'), paid = p.q('[data-paid]'), rest = p.q('[data-rest]'), extra = p.q('.pf-extra');
    let typed = false, disc = null, bar = null;
    // the quick buttons and «تقريب لـ5» (owner 2026-12-06, as the phone's «فكة»): what a button chose is the bill's signed adjustment; a second press takes it back,
    // and a discount typed afterwards replaces it
    const worth = () => {
      const due = r2(v.gross + bar.adj());
      out.textContent = n2(due);
      if (!paid) return;
      if (!typed) paid.value = n2(due);
      rest.textContent = n2(num(paid.value) - due);
      rest.classList.toggle('short', num(paid.value) < due);
    };
    disc = discBind(p, v, () => { bar.clear(); worth(); });
    const back = () => focusSel(paid || p.q('[data-pf-ok]'));
    bar = adjustBar(p, v, disc, () => { worth(); back(); });
    if (paid) paid.addEventListener('input', () => { typed = true; p.err(''); worth(); });
    const more = () => { extra.classList.remove('hidden'); focusSel(disc.pc); };
    const ok = () => {
      if (paid && !isMoney(paid.value)) { const why = notMoney(paid.value); typed = false; worth(); p.err(why); focusSel(paid); return; }
      const a = bar.adj(), had = bar.picked() || disc.touched();
      close(p);
      if (d.view().cust) d.setCust(null);   // a cash sale: the credit customer leaves the bill only now, not when the window was opened
      if (had) d.setAdj(a);
      save();
    };
    p.q('[data-pf-ok]').onclick = ok;
    p.q('[data-extra]').onclick = more;
    p.key = (c, e) => {
      if (bar.key(c, e)) return true;
      if (c === 'F2') { more(); return true; }
      const a = document.activeElement;
      if ((c === 'ArrowDown' && a === disc.pc) || (c === 'ArrowUp' && a === disc.am)) { focusSel(c === 'ArrowDown' ? disc.am : disc.pc); return true; }   // as PharmaFly's discount window
      if (c === 'Enter') {
        if (a && a.hasAttribute('data-extra')) more(); else if (a && a.matches('[data-quick], [data-round]')) a.click(); else ok();
        return true;
      }
      return false;
    };
    p.redraw = worth;
    p.home = () => paid || p.q('[data-pf-ok]');
    worth();
    focusSel(paid || p.q('[data-pf-ok]'));
  }

  // «مبيعات آجلة» (R): the customer by his code or name, his account before and after, what he pays now, the discount, a note
  function openCredit() {
    if (waiting()) return;
    const d = D(), v = d.view();
    if (!d.can('credit')) return flash('البيع الآجل مش مفتوح ليك', true);
    if (!v.lines.length) return flash('ضيف صنف الأول', true);
    const ret = v.kind === 'return';
    let cust = v.cust, hits = [], at = 0;
    const p = popup('credit', ret ? 'مرتجعات آجلة' : 'مبيعات آجلة',
      `<div class="pf-two pf-who">${field('كود العميل', 'data-code inputmode="numeric" dir="ltr"', cust ? cust.id : '')}<div class="pf-mic">${field('اسم العميل', 'id="pfCustName" data-name class="notr"', cust ? cust.name : '')}${mic('#pfCustName', 'قول اسم العميل', 'replace')}</div></div>` +
      '<div class="pf-chits hidden"></div>' +
      `<div class="pf-mic">${field('ملاحظات', 'id="pfNote" data-note maxlength="300"', v.note)}${mic('#pfNote', 'قول الملاحظة')}</div>` +
      discFields(v) +
      `<div class="pf-two">${shown(ret ? 'قيمة المرتجع' : 'القيمة بعد الخصم', 'data-v', 'big')}${ret ? '' : numField('المدفوع بواسطة العميل', 'data-paid', v.paid || '', 'big')}</div>` +
      `<table class="pf-acct"><tbody><tr><td>المديونية السابقة</td><td data-before></td></tr><tr><td>${ret ? 'قيمة المرتجع' : 'المتبقى من الفاتورة'}</td><td data-rest></td></tr><tr><td>المديونية الجديدة</td><td data-after></td></tr><tr><td>حد المبيعات الآجلة</td><td data-limit></td></tr></tbody></table>` +
      acts('حفظ'));
    const code = p.q('[data-code]'), name = p.q('[data-name]'), note = p.q('[data-note]'), paid = p.q('[data-paid]'), list = p.q('.pf-chits'), okB = p.q('[data-pf-ok]');
    let disc = null;
    const money = TS().money, bal = (x) => L().balText(x);
    const worth = () => {
      const due = r2(v.gross + disc.adj()), given = paid ? num(paid.value) : 0;
      p.q('[data-v]').textContent = n2(due);
      const a = cust ? L().account(cust, v.kind, due, given) : null;
      p.q('[data-before]').textContent = a ? bal(a.before) : '—';
      p.q('[data-rest]').textContent = money(r2(due - given));
      p.q('[data-after]').textContent = a ? bal(a.after) : '—';
      p.q('[data-limit]').textContent = cust && cust.limit ? money(cust.limit) : '—';
      const over = cust && !ret && cust.limit && a.after > cust.limit;
      p.err(cust && cust.stopped && !ret ? 'العميل ده موقوف: البيع ليه كاش بس' : over ? 'هيعدّي الحد بالفاتورة دي' : '');
    };
    disc = discBind(p, v, worth);
    const hide = () => { hits = []; list.classList.add('hidden'); list.innerHTML = ''; };
    const choose = (c) => {
      cust = c;
      d.setCust(c.id);
      code.value = c.id;
      name.value = c.name;
      hide();
      worth();
      focusSel(paid || okB);
    };
    const showHits = () => {
      list.classList.toggle('hidden', !hits.length);
      list.innerHTML = hits.map((c, i) => `<button type="button" class="${i === at ? 'on' : ''}" data-h="${i}"><span class="notr">${esc(c.name)}</span><small><span>كود</span> ${esc(c.id)}${c.stopped ? ' ⛔' : ''}</small></button>`).join('');
    };
    // a name typed in the code box goes on in the name box, and the search works on it
    code.addEventListener('input', () => {
      const s = code.value;
      if (/\p{L}/u.test(s)) { code.value = ''; name.focus(); name.value = s; name.setSelectionRange(s.length, s.length); name.dispatchEvent(new Event('input', { bubbles: true })); return; }
      cust = null; hide(); worth();
    });
    name.addEventListener('input', () => { cust = null; at = 0; hits = name.value.trim().length >= 2 ? d.customers(name.value) : []; showHits(); worth(); });
    if (paid) paid.addEventListener('input', worth);
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-h]'); if (b) choose(hits[Number(b.dataset.h)]); });
    const ok = () => {
      if (!cust) { p.err('اختار العميل بكوده أو اسمه'); focusSel(code); return; }
      if (paid && !isMoney(paid.value)) { p.err(notMoney(paid.value)); focusSel(paid); return; }
      const a = disc.adj(), had = disc.touched(), given = paid ? num(paid.value) : 0;
      d.setNote(note.value);
      d.setPaid(given);
      close(p);
      if (had) d.setAdj(a);
      save();
    };
    okB.onclick = ok;
    p.key = (c) => {
      if (hits.length && (c === 'ArrowDown' || c === 'ArrowUp')) { at = clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, hits.length - 1); showHits(); return true; }
      const a = document.activeElement;
      // as PharmaFly's discount window: ↓ from the percentage to the amount, ↑ back
      if ((c === 'ArrowDown' && a === disc.pc) || (c === 'ArrowUp' && a === disc.am)) { focusSel(c === 'ArrowDown' ? disc.am : disc.pc); return true; }
      if (c !== 'Enter') return false;
      if (a === code) {
        const f = d.customers(ascii(code.value))[0];
        if (!code.value.trim()) focusSel(name); else if (f && /^\d+$/.test(ascii(code.value))) choose(f); else p.err('مفيش عميل بالكود ده');
      } else if (a === name) {
        if (hits[at]) choose(hits[at]); else if (cust) focusSel(paid || okB); else p.err('مفيش عميل بالاسم ده');
      } else if (a === note || a === disc.pc || a === disc.am) focusSel(paid || okB);
      else if (a === paid) okB.focus();
      else if (a && a.hasAttribute('data-pf-close')) close(p);
      else ok();
      return true;
    };
    p.redraw = worth;
    p.home = () => (cust ? paid || okB : code);
    worth();
    focusSel(cust ? paid || okB : code);
  }

  // «مذكرة» (M): kept with the bill (the robot does not type it into PharmaFly yet)
  function openMemo() {
    const d = D(), v = d.view();
    const p = popup('memo', 'مذكرة', `<div class="pf-mic"><label class="pf-f"><span>اكتب المذكرة (بتتحفظ مع الفاتورة على السيستم)</span><textarea id="pfMemo" data-t rows="4" maxlength="300">${esc(v.note)}</textarea></label>${mic('#pfMemo', 'قول المذكرة')}</div>` + acts('موافق (Enter)'));
    const t = p.q('[data-t]');
    const ok = () => { d.setNote(t.value); close(p); render(); };
    p.q('[data-pf-ok]').onclick = ok;
    p.key = (c) => (c === 'Enter' ? (ok(), true) : false);
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
  }

  // «حفظ للإسترجاع» (S; PharmaFly «ادخل اسم لتعريف تذكرة البيع»): the bill is put aside under a name, with no sale and no money, and comes back from «خيارات ← تذاكر مبيعات محفوظة».
  // Until 2026-12-24 S opened the cash window exactly like C (found by the owner)
  function openHold() {
    if (waiting()) return;
    const d = D(), v = d.view();
    if (!rowsOf(v)) return flash('ضيف صنف الأول', true);
    const p = popup('hold', 'حفظ للإسترجاع', `<label class="pf-f"><span>ادخل اسم لتعريف تذكرة البيع</span><input data-n type="text" maxlength="60" dir="auto" autocomplete="off" value="${esc(d.heldName() || (v.cust ? v.cust.name : ''))}"></label><p class="pf-err" role="alert"></p><div class="pf-acts"><button type="button" class="pf-ok" data-pf-ok>حفظ (Enter)</button><button type="button" data-pf-close>خروج</button></div>`);
    const box = p.q('[data-n]');
    let first = 0, sure = false;
    box.addEventListener('input', () => { p.err(''); if (!first) first = Date.now(); });
    const ok = () => {
      const name = box.value.trim(), ch = opened.p === p && opened.run ? opened.run : '', item = (ch + name).toLowerCase();
      if (!name) { p.err('ادخل اسم لتعريف تذكرة البيع'); focusSel(box); return; }
      // a slow typist writing an item's name that starts with S: the window opened on its first letter and the rest came into the name box. When there is such an item, it asks first
      if (!sure && ch && first && first - opened.at < 1500 && item.length >= 2 && d.search(item, false).some((x) => [x.name, x.ar].some((n) => String(n || '').toLowerCase().startsWith(item)))) {
        ask(`فيه أصناف اسمها بيبدأ بـ«${item}»: عاوز تدوّر على الصنف؟`, () => { close(p); openSearch(item); }, () => { sure = true; ok(); }, true);
        return;
      }
      const why = d.hold(name);
      if (why) { p.err(why === 'full' ? 'فيه 50 تذكرة محفوظة: رجّع أو الغي واحدة الأول' : 'التذكرة مااتحفظتش: جرّب تاني'); return; }
      close(p); sel = null; closeLive(); render(); setTimeout(home, 0);
      flash(`اتحفظت للإسترجاع باسم «${name}»: ترجع من «خيارات ← تذاكر مبيعات محفوظة»`);
    };
    p.q('[data-pf-ok]').onclick = ok;
    p.key = (c, e) => {
      if (e && e.repeat && c === opened.c && opened.p === p && !first) return true;   // S still held down: not typing
      if (c !== 'Enter') return false;
      const a = document.activeElement;
      if (a && a.matches && a.matches('[data-pf-close]')) a.click(); else ok();
      return true;
    };
    p.home = () => box;
    focusSel(box);
  }
  // «تذاكر مبيعات محفوظة» (PharmaFly «استرجاع فاتورة مبيعات»): Enter takes the bill back, Del cancels it
  function openHeld() {
    if (waiting()) return;
    const d = D(), rows = d.held();
    if (!rows.length) return flash('مفيش تذاكر محفوظة');
    let at = 0;
    const when = (s) => { const t = new Date(s); return Number.isNaN(t.getTime()) ? '' : t.toLocaleString('en-GB', { timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ''); };
    const p = popup('held', 'استرجاع فاتورة مبيعات', '<div class="pf-list"><table><colgroup><col><col class="c-code"><col class="c-p"><col class="c-code"></colgroup><thead><tr><th>الاسم</th><th>الأصناف</th><th>المجموع</th><th>اتحفظت</th></tr></thead><tbody>' +
      rows.map((r, i) => `<tr data-k="${i}"><td class="pf-name"><span class="notr" dir="auto">${esc(r.name)}</span>${r.kind === 'return' ? '<small>مرتجع</small>' : ''}</td><td dir="ltr">${r.n}</td><td dir="ltr">${n2(r.due)}</td><td dir="ltr">${esc(when(r.at))}</td></tr>`).join('') +
      '</tbody></table></div><p class="pf-err" role="alert"></p><div class="pf-acts"><button type="button" class="pf-ok" data-pf-ok>تحميل (Enter)</button><button type="button" data-drop>الغاء (Del)</button><button type="button" data-pf-close>خروج</button></div>');
    const trs = [...p.w.querySelectorAll('tbody tr')];
    const mark = () => { trs.forEach((tr, i) => tr.classList.toggle('on', i === at)); if (trs[at].scrollIntoView) trs[at].scrollIntoView({ block: 'nearest' }); };
    const load = () => {
      const r = d.takeHeld(rows[at].id);
      if (!r.ok) { p.err(r.why === 'full' ? 'فيه 3 فواتير مفتوحة: احفظ واحدة أو الغيها الأول' : r.why === 'kind' ? 'المرتجع مش مفتوح ليك' : 'التذكرة دي اتحمّلت أو اتلغت قبل كده'); return; }
      close(p); sel = null; render(); setTimeout(home, 0);
      flash(r.moved ? `اترجعت التذكرة «${r.name}»، وأسعار فيها اتحدّثت` : `اترجعت التذكرة «${r.name}»`, !!r.moved);
    };
    const drop = () => { const r = rows[at]; ask(`تلغي التذكرة «${r.name}»؟`, () => { d.dropHeld(r.id); close(p); flash(`اتلغت التذكرة «${r.name}»`); if (d.held().length) openHeld(); }); };
    p.w.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.dataset.k); mark(); } });
    p.w.addEventListener('dblclick', (e) => { if (e.target.closest('tr[data-k]')) load(); });
    p.q('[data-pf-ok]').onclick = load;
    p.q('[data-drop]').onclick = drop;
    p.key = (c) => {
      if (c === 'ArrowDown' || c === 'ArrowUp') { at = clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, rows.length - 1); mark(); return true; }
      if (c === 'Delete') { drop(); return true; }
      if (c !== 'Enter') return false;
      const a = document.activeElement;
      if (a && a.matches && a.matches('[data-pf-close], [data-drop]')) a.click(); else load();
      return true;
    };
    p.home = () => p.q('[data-pf-ok]');
    mark();
    p.q('[data-pf-ok]').focus();
  }

  // «أدخل سعر البيع للصنف» (a changing price), the card's price ready
  function openPrice(i) {
    const d = D(), l = d.view().lines[i];
    if (!l || !l.vp) return;
    const p = popup('price', 'أدخل سعر البيع للصنف', `<div class="pf-f"><span>اسم الصنف</span><output class="notr" dir="auto">${esc(l.name)}</output></div>` + numField(l.k > 1 ? 'سعر العلبة' : 'السعر', 'data-p', n2(l.p), 'big') + acts('موافق (Enter)'));
    const box = p.q('[data-p]');
    const ok = () => {
      if (!(num(box.value) > 0) || !isMoney(box.value)) { p.err('اكتب السعر'); focusSel(box); return; }
      close(p);
      if (d.setPrice(i, num(box.value)) > 1) flash('السعر ده اتطبق على كل سطور الصنف في الفاتورة');
    };
    p.q('[data-pf-ok]').onclick = ok;
    p.key = (c) => (c === 'Enter' ? (ok(), true) : false);
    focusSel(box);
  }

  // a list to choose from (the options, the alternatives): the arrows and Enter
  function menu(name, title, rows) {
    const p = popup(name, title, `<div class="pf-menu">${rows.map((r, i) => `<button type="button" data-m="${i}">${r.html}</button>`).join('')}</div>`);
    const all = [...p.w.querySelectorAll('[data-m]')];
    p.w.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) { close(p); rows[Number(b.dataset.m)].run(); } });
    p.key = (c) => {
      if (c === 'ArrowDown' || c === 'ArrowUp') { const at = all.indexOf(document.activeElement); all[clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, all.length - 1)].focus(); return true; }
      if (c === 'Enter') { const a = document.activeElement; if (all.includes(a)) a.click(); return true; }
      return false;
    };
    if (all[0]) all[0].focus();
  }
  function openOptions() {
    const d = D(), v = d.view();
    const item = (t, k, run) => ({ html: `<span>${t}</span><code dir="ltr">${k}</code>`, run });
    const rows = [
      item('خصم', 'F2', openDiscount), item('مذكرة', 'M', openMemo), item('مبيعات غير مكودة', '/', openUncoded), item('أصناف سريعة البيع', '*', openQuick),
      item('بدايل السطر المختار', 'Alt+B', openSubs), item('متابعة المبيعات', 'Ctrl+M', () => go('list')),
      item('الفاتورة اللي بعدها (أو جديدة)', 'Ctrl+S', () => openSale('sale')),
    ];
    if (d.can('return')) rows.push(item('تسجيل مرتجعات', 'Ctrl+R', () => openSale('return')));
    if (v.bills.length > 1) rows.push(item('الفاتورة المفتوحة التانية', 'PgDn', () => step(1)));
    rows.push(item('حفظ للإسترجاع', 'S', openHold), item('تذاكر مبيعات محفوظة', String(d.held().length), openHeld));
    rows.push(item('إلغاء العملية', 'Shift+X', cancel));
    menu('options', 'خيارات', rows);
  }
  function openSubs() {
    const d = D(), v = d.view(), i = chosen(v);
    if (!v.lines[i]) return;
    const list = d.subs(i);
    if (!list.length) return flash('مفيش بدايل للصنف ده عليها رصيد', true);
    menu('subs', 'بدايل الصنف', list.map((x) => ({
      html: `<span class="notr" dir="ltr">${esc(x.name)}</span><small>${n2(x.price)}</small>${x.sure ? '' : '<small>اتأكد</small>'}`,
      run: () => swapLine(i, x.id),
    })));
  }
  function cancel() {
    const d = D(), v = d.view();
    if (waiting() || (!v.lines.length && !v.adj && !v.extra && !v.cust && !v.note)) return;
    ask('تلغي العملية دي؟', () => { d.cancel(); sel = null; closeLive(); });
  }

  const step = (n) => { if (!waiting()) D().step(n); };

  // a substitute in a line's place (the phone's own swap, its date asked there), from the side column or Alt+B. What PharmaFly would ask of that item is asked
  // here too (a changing price), and what the swap took off the bill is said
  let priceFor = null;
  // the second click of a double tap would swap again, or land on the date chooser's back and close it: it is not heard (a key's click is never touched)
  function deafen() {
    const at = Date.now();
    // (the browser sends a «dblclick» after the second click, to whatever is under the finger by then: it is not heard either)
    const eat = (e) => { if (e.type === 'dblclick' || e.detail > 1 || (e.detail === 1 && Date.now() - at < 250)) { e.preventDefault(); e.stopImmediatePropagation(); } };
    window.addEventListener('click', eat, true);
    window.addEventListener('dblclick', eat, true);
    setTimeout(() => { window.removeEventListener('click', eat, true); window.removeEventListener('dblclick', eat, true); }, 700);
  }
  function swapLine(i, id) {
    const d = D(), was = d.view(), old = was.lines[i];
    if (!old || pops.length || expOpen() || waiting()) return;
    deafen();
    d.swap(i, id);
    const now = d.view(), l = now.lines[i];
    if (was.adj < 0 && !now.adj) flash('الخصم اتشال: دوس F2 تاني لو عاوزه', true);
    else if (l && old.w > 0 && l.k !== old.k) flash('عدد الأجزاء في البديل مختلف: راجع الكمية', true);
    if (!l || !l.vp) return;
    if (expOpen()) priceFor = i; else openPrice(i);
  }

  // ---------- adding ----------
  async function addCode(code, sr) {
    const d = D();
    wantAdd = true;
    const r = await d.addCode(code, sr);
    if (!r.ok) { wantAdd = false; flash(`مفيش صنف بالكود ${code}`, true); }
    setTimeout(home, 0);
  }
  // what was typed or scanned as digits: the sticker (its batch's expiry comes with it) or a code
  function addRaw(raw) {
    const d = D(), digits = ascii(raw).replace(/\s/g, '');
    const sr = d.sticker(digits), code = sr ? sr.code : d.code(digits);
    if (!code) return flash('اكتب كود الصنف أو امسح الملصق', true);
    if (code === 1) return flash('«أصناف متنوعة» بتتكتب بالمفتاح /', true);
    addCode(code, sr || undefined);
  }

  // ---------- the rest of the program (PharmaFly's keys and menu) ----------
  const tabB = (t) => document.querySelector(`.subbar [data-tab="${t}"]`);
  const gone = (o) => !o || getComputedStyle(o).display === 'none';
  const click = (sel2) => { const b = document.querySelector(sel2); if (b) b.click(); return !!b; };
  function tab(t) {
    closeAll();
    const b = tabB(t);
    if (b && !gone(b)) b.click(); else if (window.AskerApp) window.AskerApp.showTab(t);
    window.scrollTo({ top: 0 });
  }
  function go(where) {
    const d = D();
    if (where === 'sale' || where === 'return') return openSale(where);
    if (where === 'list') return d && d.list();
    if (where === 'items') {
      tab('home');
      setTimeout(() => { const q = $('hsQ'); if (q) { q.focus(); q.select(); } }, 80);
    } else if (where === 'settings') {
      tab('home');
      setTimeout(() => { const b = $('settingsBtn'); if (b) b.click(); }, 60);
    } else if (where === 'reports') { closeAll(); click('.dk-side .dk-rep'); }
    else tab(where);
  }
  // «تسجيل مبيعات» (Ctrl+S) / «تسجيل مرتجعات» (Ctrl+R): from anywhere. Coming back to the sale finds the open bill as it was; on the sale itself, a new one
  function openSale(kind) {
    const d = D(), o = tabB('tempsale');
    if (!d || gone(o)) return false;
    if (waiting()) return true;
    if (kind === 'return' && !d.can('return')) { flash('المرتجع مش مفتوح ليك', true); return true; }
    const was = active();
    closeAll();
    if (!was) {
      o.click();
      window.scrollTo({ top: 0 });
      if (d.view().onList) d.show();
    }
    const v = d.view();
    // on the sale itself, Ctrl+S goes to the open bill after this one (1 → 2 → 3 → 1); on the last one, with something in it, to a new one (owner 2026-12-06)
    if (was && kind === 'sale') d.nextBill();
    else if (!(!was && v.kind === kind && v.lines.length) && !d.open(kind)) flash('فيه 3 فواتير مفتوحة: احفظ واحدة أو الغيها الأول', true);
    update();
    setTimeout(home, 30);
    return true;
  }

  // ---------- the mouse ----------
  function onClick(e) {
    const d = D();
    if (!d || e.target.closest('.pf-pop, .pf-shade')) return;
    const go2 = e.target.closest('[data-pf-go]');
    if (go2) { go(go2.dataset.pfGo); return; }
    if (e.target.closest('[data-pf-end]')) { tab('home'); return; }
    if (e.target.closest('[data-pf-opts]')) { openOptions(); return; }
    if (e.target.closest('[data-pf-say]')) { if (!pops.length) openSearch('', true); return; }
    const sw = e.target.closest('[data-pf-swap]');
    if (sw) {
      const at = el.querySelector('.pf-subs').dataset.i;
      if (e.detail <= 1 && at !== '') swapLine(Number(at), Number(sw.dataset.pfSwap));
      setTimeout(home, 0);
      return;
    }
    const tr = e.target.closest('.pf-rows tr');
    if (tr) {
      sel = Number(tr.dataset.i);
      const x = e.target.closest('[data-pf-x]') || (e.target.closest('td[data-c="x"]') && d.view().lines[sel] && d.view().lines[sel].pickable);
      render();
      if (x) { d.changeExp(Number(tr.dataset.i)); return; }
    }
    setTimeout(home, 0);
  }
  function onDouble(e) {
    const td = e.target.closest('.pf-rows td[data-c]');
    if (!td || pops.length) return;
    sel = Number(td.closest('tr').dataset.i);
    render();
    if (td.dataset.c === 'q' || td.dataset.c === 'w') openParts();
    else if (td.dataset.c === 'p') openPrice(sel);
  }

  // ---------- the keys ----------
  const typing = (t) => !!t && t.matches && t.matches('input, textarea, select, [contenteditable="true"]');
  const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  function combo(e) {
    const k = e.code === 'NumpadEnter' ? 'Enter' : e.code;
    return (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey && !/^(NumpadAdd|NumpadSubtract|NumpadMultiply|NumpadDivide)$/.test(k) ? 'Shift+' : '') + k;
  }
  const fkey = (c) => /^F\d+$/.test(c) && !/^F(1|5|11|12)$/.test(c);
  // the barcode reader types its digits much faster than a hand: its Enter must not press a button of a window
  const burst = { n: 0, at: 0, boxes: [] };   // boxes = the open window's boxes as they were before the reader started typing
  let opened = { c: '', at: 0 };   // the last key pressed on the sale screen itself, and when
  // A command letter, or the start of an item's name? (owner 2026-12-23, first found in agza/app/sales.js.) C R S M open windows once the bill has an item, so a name that
  // starts with one of them opened the cash window, the rest of its letters pressed the discount buttons there, and its Enter saved the bill. The letter now waits a quarter
  // of a second: another letter after it = a name for the «الكود» cell; any other key (Enter, an amount, F2) runs the command at once.
  const NAME_MS = 250;
  let held = null;
  const charKey = (e) => !e.ctrlKey && !e.altKey && !e.metaKey && (e.key.length === 1 || /^\p{L}{2}$/u.test(e.key));   // «لا» is one key of two letters
  function dropHeld() { const h = held; if (h) clearTimeout(h.t); held = null; return h; }
  function holdKey(c, e, act, v) {
    dropHeld();
    held = { c, ch: e.key, act, cur: v.cur, kind: v.kind, at: Date.now(), t: setTimeout(fireHeld, NAME_MS) };
  }
  function fireHeld() {
    const d = D();
    if (held && d && d.busy()) { clearTimeout(held.t); held.t = setTimeout(fireHeld, 60); return; }   // an item still on its way: the window opens after it, with its total
    const h = dropHeld(), cell = $('pfCode'), v = d && d.view();
    if (!h || !v || !up() || top() || expOpen() || listOn() || otherWindow() || !cell || cell.value.trim()) return;
    if (v.cur !== h.cur || v.kind !== h.kind || !(v.lines.length || v.extra > 0)) return;   // another bill came up in that quarter of a second
    opened = { c: h.c, at: Date.now(), run: h.ch, n: 1, last: h.at, gap: 0, lc: h.c };
    h.act();
    opened.p = top();
  }
  // the name's start goes back to the code cell; the key being pressed now types itself after it
  function nameStart(s) {
    const cell = $('pfCode');
    if (!cell) return;
    cell.focus();
    cell.value = s;
    cell.setSelectionRange(s.length, s.length);
  }
  // a slow typist: the cash window opened on the first letter and the rest of the name comes into it. A letter with no button here, or a third letter in a row, = a name:
  // the window closes, nothing of it goes onto the bill
  function nameInCash(p, c, e) {
    const o = opened;
    if (p.name !== 'cash' || o.p !== p || !o.run || /^(Shift|CapsLock)$/.test(e.key)) return false;
    const a = document.activeElement, box = typing(a) && !a.hasAttribute('data-paid');   // a discount box: he is typing in it
    if (box || !charKey(e) || !/\p{L}/u.test(e.key)) { o.run = ''; return false; }
    const now = Date.now(), gap = now - o.last, quick = o.gap < 700 && gap < 700;
    const btn = c === 'KeyZ' || c === 'KeyX' || QUICK.some((x) => x[0] === c);
    if (e.repeat || (c === o.c && o.n === 1 && (!btn || now - o.at < 700))) { stop(e); return true; }   // the letter that opened the window, again or held
    if (gap >= 1500) { o.run = ''; return false; }   // too late to be the rest of the name: it is a key of this window
    if ((btn ? o.n >= 2 && quick && c !== o.lc && c !== 'KeyZ' && c !== 'KeyX' : true)) {
      const s = o.run;
      o.run = '';
      close(p);
      nameStart(s);
      e.stopImmediatePropagation();   // not prevented: this letter types itself into the code cell
      return true;
    }
    o.run += e.key; o.n += 1; o.last = now; o.gap = gap; o.lc = c;
    return false;
  }
  function onKey(e) {
    if (e.isComposing || e.metaKey || !root.classList.contains('desk-in') || !D()) return;
    const c = combo(e), t = e.target;
    if ($('dkGuide')) return;
    if ((c === 'Ctrl+KeyS' || c === 'Ctrl+KeyR') && !otherWindow() && !expOpen()) { if (openSale(c === 'Ctrl+KeyS' ? 'sale' : 'return')) stop(e); return; }
    if (listOn()) { if (c === 'Escape' && !otherWindow()) { stop(e); D().show(); } return; }
    if (!up()) return;
    if (e.repeat && c === 'Enter') { stop(e); return; }   // a held Enter must not answer the window it has just opened
    const now = Date.now();
    if (e.repeat || /^(Period|Comma|NumpadDecimal)$/.test(e.code)) { burst.n = 0; burst.at = 0; }   // a price with piasters, or a held key: not the reader
    else if (/^(Digit|Numpad)\d$/.test(e.code)) {
      if (now - burst.at >= 60) { burst.n = 0; burst.boxes = top() ? [...top().w.querySelectorAll('input, textarea')].map((x) => [x, x.value]) : []; }
      burst.n += 1;
      burst.at = now;
    }
    const scanned = c === 'Enter' && burst.n >= 6 && now - burst.at < 120;
    if (c === 'Enter') burst.n = 0;   // the Enter spends the digits: a person's quick Enter after it is not the reader again
    if (held) {
      if (/^(Shift|Control|Alt|AltGraph|Meta|CapsLock)$/.test(e.key)) return;
      if (c === 'Escape') { stop(e); dropHeld(); return; }
      if (c === held.c) { stop(e); fireHeld(); return; }   // pressed twice, or held down
      // a digit after the letter is the amount he paid (C then 50), unless it comes at the reader's speed: a code with letters in it
      if (charKey(e) && (!/\d/.test(ascii(e.key)) || now - held.at < 50)) { nameStart(dropHeld().ch); return; }
      if (D().busy()) { stop(e); return; }   // the window waits for the item: this key must not land elsewhere
      fireHeld();   // Enter, F2 …: the command first, and the key goes on into its window
    }
    if (c === 'F1') return;   // the guide (ar/desk-keys.js)
    // the expiry chooser: ↑↓ walk the dates, Enter takes the one walked to, Esc closes it (the typed date's box takes its own Enter)
    if (expOpen()) {
      const rows = [...document.querySelectorAll('#tsExp .ts-exp-row')];
      if ((c === 'ArrowDown' || c === 'ArrowUp') && rows.length) {
        stop(e);
        const at = rows.indexOf(document.activeElement);
        rows[clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, rows.length - 1)].focus();
      } else if (c === 'Escape') { stop(e); click('#tsExp .ts-exp-card [data-ts-xclose]'); setTimeout(home, 0); }
      else if (scanned && !typing(t)) stop(e);   // a second box scanned while the date is asked must not choose a date by itself
      else if (fkey(c) || c === 'Ctrl+KeyS' || c === 'Ctrl+KeyR') stop(e);   // no other bill while this one's date is asked
      return;
    }
    if (otherWindow()) return;
    const p = top();
    if (p) {
      if (c === 'Escape') { stop(e); close(p); return; }
      if (scanned && p.name !== 'search') {
        stop(e);
        burst.boxes.forEach(([x, was]) => { x.value = was; });   // what the reader typed into a box is taken back
        if (p.redraw) p.redraw();
        flash('ده رقم ملصق: اقفل الشباك الأول', true);
        return;
      }
      // Enter on «خروج» or on a «🎤» presses that button, never the window's own Enter (which may save)
      if (c === 'Enter' && t.closest && t.closest('.pf-pop button[data-pf-close], .pf-pop button[data-voice]')) { e.stopImmediatePropagation(); return; }
      if (!(c === 'Space' && t.closest && t.closest('button[data-voice]'))) hush();
      if (nameInCash(p, c, e)) return;
      if (p.key && p.key(c, e)) { stop(e); return; }
      if (fkey(c) || (e.altKey && /^(Digit|Numpad)\d$/.test(e.code))) e.preventDefault();
      e.stopImmediatePropagation();   // the typing goes into the window's box; nothing else of the page hears it
      return;
    }
    opened = { c, at: now };   // the key that opens a window (S = save, F2): its letter must not also press a button of that window
    saleKey(e, c, t);
  }
  function saleKey(e, c, t) {
    const d = D(), cell = $('pfCode');
    if (GO_KEYS[c]) { stop(e); go(GO_KEYS[c]); return; }
    if (c === 'Alt+KeyB') { stop(e); openSubs(); return; }
    if (e.altKey || e.ctrlKey) return;   // Alt+1…6 the sections, copy and paste: as everywhere
    if (c === 'Enter' && t.closest && t.closest('#pf button')) { e.stopImmediatePropagation(); return; }
    const text = cell.value.trim(), empty = !text, v = d.view(), busy = v.lines.length > 0 || v.extra > 0 || d.busy();
    if (c === 'Enter') {
      stop(e);
      cell.value = '';
      if (empty) openSearch('');
      else if (/^[\d\s]+$/.test(ascii(text))) addRaw(text);
      else {
        const hits = d.search(text, false);
        if (hits.length === 1) addCode(hits[0].id); else openSearch(text);
      }
      return;
    }
    if (c === 'Escape') { stop(e); cell.value = ''; return; }
    if (c === 'ArrowDown' || c === 'ArrowUp') {
      stop(e);
      const n = rowsOf(v);
      if (n) { sel = clamp(chosen(v) + (c === 'ArrowDown' ? 1 : -1), 0, n - 1); render(); }
      return;
    }
    if (c === 'PageDown' || c === 'PageUp') { stop(e); step(c === 'PageDown' ? 1 : -1); return; }
    if (c === 'F2') { stop(e); openDiscount(); return; }
    if (fkey(c)) { stop(e); return; }
    if (empty) {
      const act = {
        NumpadAdd: openParts, Equal: openParts, 'Shift+Equal': openParts,
        NumpadSubtract: openRemove, Minus: openRemove,
        NumpadMultiply: openQuick, 'Shift+Digit8': openQuick,
        NumpadDivide: openUncoded, Slash: openUncoded,
        'Shift+KeyX': cancel,
      }[c], word = (busy && { KeyC: openCash, KeyR: openCredit, KeyS: openHold, KeyM: openMemo }[c]);
      if (act && c === 'Shift+KeyX' && busy) { stop(e); holdKey(c, e, act, v); return; }   // a name typed with a capital X (XARELTO) is a name, not «cancel the bill»
      if (act) { stop(e); act(); return; }
      if (word) { stop(e); holdKey(c, e, word, v); return; }
    }
    if (c === 'Tab' || c === 'Shift+Tab') return;
    // everything else is typing: into the code cell, wherever the focus was left
    if (t !== cell && e.key.length === 1) cell.focus();
    e.stopImmediatePropagation();
  }

  // ---------- focus: the code cell, so the barcode reader always types into it ----------
  function home() {
    if (!up() || pops.length || expOpen() || otherWindow() || $('dkGuide')) return;
    const cell = $('pfCode');
    if (cell && document.activeElement !== cell) cell.focus({ preventScroll: true });
  }

  // ---------- on / off ----------
  function update() {
    const on = active() && !!D();
    if (on && !el) build();
    if (!el) return;
    const was = !el.classList.contains('hidden');
    el.classList.toggle('hidden', !on);
    root.classList.toggle('pf-on', on);
    if (on) { if (!was) layoutKey = ''; render(); if (!was) setTimeout(home, 40); } else if (was) closeAll();
  }
  // the expiry chooser is a window of this screen too: dragged by its title, and the focus comes back to the cell when it closes
  function watchExp() {
    const x = $('tsExp');
    if (!x || x.dataset.pfWatch) return;
    x.dataset.pfWatch = '1';
    let had = null;
    const look = () => {
      if (!expOpen()) {
        had = null;
        setTimeout(() => { const i = priceFor; priceFor = null; if (i != null && up() && !pops.length && !expOpen()) openPrice(i); else home(); }, 0);
        return;
      }
      const card = x.querySelector('.ts-exp-card');
      if (!card || card === had || !root.classList.contains('desk-in') || !card.querySelector('.pf-tab')) return;
      had = card;
      card.style.position = 'fixed';
      place(card, 'expiry');
      drag(card, 'expiry');
    };
    new MutationObserver(look).observe(x, { attributes: true, attributeFilter: ['class'], childList: true });
    look();
  }
  // the item's sheet (a tap on a photo) closed: the barcode reader types into the code cell again
  function watchSheet() {
    const s = $('imSheet');
    if (!s || s.dataset.pfWatch) return;
    s.dataset.pfWatch = '1';
    new MutationObserver(() => {
      if (!s.hidden) return;
      setTimeout(() => {
        const p = top(), box = p && boxOf(p);
        if (box) box.focus(); else home();
      }, 0);
    }).observe(s, { attributes: true, attributeFilter: ['hidden'] });
  }

  // ---------- wiring ----------
  let started = false;
  function start() {
    if (started) return;
    started = true;
    window.addEventListener('asker-ts-change', () => { if (up()) render(); });
    const watch = new MutationObserver(update);
    watch.observe(root, { attributes: true, attributeFilter: ['class'] });
    ['tempSalePanel', 'tsNew', 'tsList'].forEach((id) => { if ($(id)) watch.observe($(id), { attributes: true, attributeFilter: ['class'] }); });
    ['tsStatus', 'tsFind'].forEach((id) => {
      const s = $(id);
      if (!s) return;
      new MutationObserver(() => {
        const text = s.textContent.trim();
        if (up() && text && (id === 'tsStatus' || s.classList.contains('bad'))) flash(text, s.classList.contains('bad'));
      }).observe(s, { childList: true, characterData: true, subtree: true });
    });
    new MutationObserver(() => { watchExp(); watchSheet(); }).observe(document.body, { childList: true });
    watchExp();
    watchSheet();
    window.addEventListener('focus', () => setTimeout(home, 50));
    setInterval(() => { if (up()) drawSide(); }, 15000);
    update();
  }
  // first on the way down (this file loads before ar/desk-keys.js, and ar/desk.js listens later, on the document): the till's keys go no further
  window.addEventListener('keydown', onKey, true);
  window.AskerDeskPos = { active, STRIP, GUIDE, open: openSale };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
