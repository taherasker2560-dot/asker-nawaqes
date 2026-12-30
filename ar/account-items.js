/* «الأصناف» in a customer's account (owner 2026-12-30: «تعملى تاب فى حساب كل عميل انا او العميل ندوس عليه يظهرلنا بيان بالاصناف اللى مرت عالحساب بالصور متقسمه
   حسب كل قسم فى الاصناف»; picture mockups/account_items_2026-12-30, «أيوه، ابنيه»). ONE code for two pages: his statement screen (ar/customers.js, own = true: the
   money shows on every item and section) and the customer's own page (store/account.js, own = false: the money only inside an opened item, and «اطلبه تاني»).
   The sections are PharmaFly's own (the stock count's). The rows come from ar_customer_items (migration 202612300900), read only: a customer's link gets his
   own rows only. The pictures are the store's (ar/item-photos.js), loaded as they come into view; an item without one shows its name. */
(function (root) {
  'use strict';

  // ---------- pure helpers (also used by tests/account-items.cjs) ----------
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  const REST = -1;
  // PharmaFly's sections in the owner's words: the same names as the stock count (ar/count.js SEC_AR; the test keeps the two the same)
  const SECS = {
    2: 'فيالات', 3: 'أقراص وكبسول', 8: 'شراب ومعلق', 13: 'أكياس وفوار', 15: 'لبوس', 19: 'غسول فم', 33: 'كريمات', 74: 'عناية بالشعر',
    84: 'نقط', 96: 'صابون طبي', 97: 'دش مهبلي', 98: 'عناية بالبشرة', 100: 'أغذية أطفال', 101: 'مشروبات أعشاب', 107: 'ورقيات',
    109: 'اكسسوارات', 122: 'التلاجة', 123: 'درج المستورد', 125: 'مطهرات', 126: 'المعمل', 128: 'محاليل', 129: 'امبولات',
    130: 'سكر دايت', 131: 'بروتين', 133: 'الفرط',
  };
  // the customer does not know the pharmacy's shelves: the loose strips are tablets to him, and the places get a word he understands
  const SAME = { 133: 3 };
  const HIS = { 107: 'مناديل وحفاضات', 109: 'مستلزمات', 122: 'أدوية التلاجة', 123: 'أدوية مستوردة', 126: 'مستحضرات' };
  const TEXTS = {
    m3: 'آخر 3 شهور', m12: 'آخر سنة', m0: 'من الأول', find: 'دوّر على صنف…', all: 'الكل', rest: 'أصناف تانية', old: 'صنف قديم',
    once: 'مرة', twice: 'مرتين', times: '{0} مرات', times11: '{0} مرة', last: 'آخر مرة {0}', back: 'رجع', allBack: 'رجع كله',
    one: 'صنف واحد', two: 'صنفين', few: '{0} أصناف', many: '{0} صنف', money: '{0} ج', more: 'اعرض كمان (باقي {0})', allTimes: 'كل المرات ({0})',
    again: '🛒 اطلبه تاني', ret: 'مرتجع', none: 'مفيش أصناف في المدة دي.', noneFind: 'مفيش صنف بالاسم ده في المدة دي.',
    busy: 'بيجيب الأصناف…', bad: 'الأصناف ما جتش. اتأكد من النت وجرّب تاني.', retry: 'جرّب تاني', period: 'المدة', section: 'القسم',
  };
  const fill = (t, x) => t.replace('{0}', x);
  function secOf(sec, own) {
    const s = !own && SAME[sec] ? SAME[sec] : num(sec);
    return SECS[s] ? s : REST;
  }
  const secName = (sec, own) => (sec === REST ? TEXTS.rest : (!own && HIS[sec]) || SECS[sec] || TEXTS.rest);
  // a stopped card carries «ملغى» / «لاغى» in its name: a mark for the pharmacy, not a part of the item's name
  function cleanName(n) {
    return String(n || '').replace(/\s*(ملغ[ىي]ة?|لاغ[ىي]ة?|موقوف حاليا|قديم)\s*/g, ' ').replace(/\s+/g, ' ').trim() || TEXTS.old;
  }
  /* the old card of an item (a new price: «… قديم», a stopped one: «… ملغى») and its new card are ONE item to whoever reads the account: their counts, money and
     times come together under the live card; names = the PharmaFly names it was sold under */
  const newest = (a, b) => (String(a.at) < String(b.at) ? 1 : String(a.at) > String(b.at) ? -1 : 0);
  function merge(items) {
    const by = new Map();
    for (const it of items || []) {
      const clean = cleanName(it.n), key = clean === TEXTS.old ? it.n : clean, was = by.get(key);
      if (!was) { by.set(key, { ...it, names: [it.n] }); continue; }
      const bare = (x) => String(x.n).replace(/\s+/g, ' ').trim() === clean, live = !bare(was) && bare(it) ? it : was;   // the card with no mark on its name gives the picture, the Arabic name and the section
      by.set(key, { ...live, k: Math.max(num(was.k), num(it.k), 1), q: num(was.q) + num(it.q), r: num(was.r) + num(it.r), v: num(was.v) + num(it.v), c: num(was.c) + num(it.c), at: String(it.at) > String(was.at) ? it.at : was.at, names: [...was.names, it.n] });
    }
    return [...by.values()].sort((a, b) => num(b.c) - num(a.c) || newest(a, b));
  }
  const norm = (s) => String(s || '').toLowerCase().replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[\u064b-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  const matches = (it, q) => { const h = norm((it.ar || '') + ' ' + it.n), ws = norm(q).split(' ').filter(Boolean); return ws.every((w) => h.includes(w)); };
  // packs as a number (2.3333 of a box of 3) → «2 علبة و1 وحدة»
  function qtyText(q, k) {
    const parts = num(k) > 1 ? num(k) : 1, v = Math.abs(num(q));
    let packs = v, units = 0;
    if (parts > 1) { const all = Math.round(v * parts); packs = Math.floor(all / parts); units = all % parts; } else packs = Math.round(v * 100) / 100;
    const out = [];
    if (packs || !units) out.push(`${packs} ${packs >= 3 && packs <= 10 ? 'علب' : 'علبة'}`);
    if (units) out.push(`${units} وحدة`);
    return out.join(' و');
  }
  function timesText(c) {
    const n = num(c);
    return n === 1 ? TEXTS.once : n === 2 ? TEXTS.twice : n >= 3 && n <= 10 ? fill(TEXTS.times, n) : n > 10 ? fill(TEXTS.times11, n) : '';
  }
  // all he bought in this period came back; anything else under zero is a part of an older purchase that came back in it
  const allBack = (it) => num(it.c) > 0 && Math.abs(num(it.q)) < 0.001;
  const countText = (n) => (n === 1 ? TEXTS.one : n === 2 ? TEXTS.two : fill(n >= 3 && n <= 10 ? TEXTS.few : TEXTS.many, n));
  const money = (n) => { const v = Math.abs(num(n)) < 0.005 ? 0 : num(n), f = Math.abs(v % 1) > 0.005; return v.toLocaleString('en-US', { minimumFractionDigits: f ? 2 : 0, maximumFractionDigits: 2 }); };
  // a minus stays on the left of its number in an Arabic line
  const cash = (n) => (num(n) < 0 ? '\u200e' : '') + fill(TEXTS.money, money(n));
  // PharmaFly's time as written: '2026-12-22T18:05:00' → 22/12, with the year when it is not this one
  function dayText(at, year) {
    const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(at || ''));
    return m ? `${+m[3]}/${+m[2]}` + (year === undefined || +m[1] !== year ? `/${m[1]}` : '') : '';
  }
  // the sections, the fullest first, what has no section last; the items keep the order they came in (the most bought first)
  function group(items, { own, q, sec } = {}) {
    const by = new Map();
    for (const it of items || []) {
      if (q && !matches(it, q)) continue;
      const s = secOf(it.s, own);
      if (!by.has(s)) by.set(s, { sec: s, name: secName(s, own), items: [], v: 0 });
      const g = by.get(s); g.items.push(it); g.v += num(it.v);
    }
    const all = [...by.values()].sort((a, b) => (a.sec === REST) - (b.sec === REST) || b.items.length - a.items.length || a.sec - b.sec);
    return { all, shown: sec == null ? all : all.filter((g) => g.sec === sec), n: all.reduce((s, g) => s + g.items.length, 0), v: all.reduce((s, g) => s + g.v, 0) };
  }
  const api = { SECS, HIS, TEXTS, REST, secOf, secName, cleanName, merge, matches, qtyText, timesText, allBack, countText, dayText, group, money, cash };
  root.AskerAcctItemsLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const PERIODS = [[3, TEXTS.m3], [12, TEXTS.m12], [0, TEXTS.m0]], STEP = 60, FIRST_ROWS = 10;
  const BOX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  const english = () => !!root.AskerI18n && typeof root.AskerI18n.lang === 'function' && root.AskerI18n.lang() === 'en';

  /* one account's items: call(args) → the server's answer {ok, items | rows}; imgBase = where the owner's own pictures are.
     The node is the caller's to place (place(slot)) after each time it draws its page: what is open, written and scrolled in it stays. */
  function create({ own, call, imgBase }) {
    const node = document.createElement('div');
    node.className = 'ai' + (own ? ' ai-own' : '');
    const st = { months: 12, q: '', sec: null, open: null, all: false, more: new Map(), data: new Map(), rows: new Map(), busy: false, bad: false };
    const dead = new Set();   // pictures that did not load: not asked for again
    let index = null, gen = 0, stale = false;
    const now = () => st.data.get(st.months);
    // two rows of a section before «اعرض كمان», by the room the tab has (on the computer it sits beside the customers' list); the widths are the css's
    const firstShown = () => { const w = node.clientWidth || 360, min = w >= 900 ? 162 : w >= 560 ? 120 : 0; return min ? 2 * Math.floor((w + 12) / min) : 6; };
    const title = (it) => (!english() && it.ar ? cleanName(it.ar) : cleanName(it.n));

    // quiet = the account was read again: what is on the screen stays until the new rows are here
    async function load(quiet) {
      const months = st.months, g = ++gen;
      if (!quiet && st.data.has(months)) { st.busy = st.bad = false; draw(); return; }
      if (!quiet) { st.busy = true; st.bad = false; draw(); }
      try {
        const [ans, idx] = await Promise.all([call({ p_months: months || null }), index || (root.AskerItemPhotos && root.AskerItemPhotos.index ? root.AskerItemPhotos.index() : {})]);
        if (!ans || !ans.ok || !Array.isArray(ans.items)) throw new Error('bad');
        index = idx || {};
        for (const k of [...st.rows.keys()]) if (k.startsWith(months + '|')) st.rows.delete(k);
        st.data.set(months, merge(ans.items));
        if (g === gen) st.bad = false;
      } catch (e) { if (g === gen && !now()) st.bad = true; }
      if (g !== gen) return;   // he chose another period meanwhile
      st.busy = false; draw();
      if (quiet && st.open) loadRows(st.open);
    }
    async function loadRows(n) {
      const key = st.months + '|' + n;
      if (st.rows.get(key) && st.rows.get(key) !== 'bad') return;
      st.rows.set(key, 'busy'); draw();
      let got = 'bad';
      try {
        const it = (now() || []).find((x) => x.n === n), months = st.months || null;
        const all = await Promise.all((it ? it.names : [n]).map((name) => call({ p_months: months, p_item: name })));
        if (all.every((a) => a && a.ok && Array.isArray(a.rows))) got = all.flatMap((a) => a.rows).sort(newest);
      } catch (e) { /* «جرّب تاني» */ }
      st.rows.set(key, got); draw();
    }

    function picture(it) {
      const L = root.AskerItemPhotosLib, idx = index || {};
      const src = !L || !it.i ? '' : [L.picUrl(it.i, idx, { img: it.img, img_off: !!it.off }, imgBase || ''), it.off ? '' : L.picUrl(it.i, idx)].find((x) => x && !dead.has(x)) || '';   // the owner's own picture, else the catalog's
      return `<span class="ai-ph">${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : BOX}</span>`;
    }
    function cardHtml(it, id, year) {
      const open = st.open === it.n, back = num(it.r);
      const line = num(it.q) > 0 ? `<span class="ai-q"><b>${esc(qtyText(it.q, it.k))}</b> <i>${esc(timesText(it.c))}</i></span>` : `<span class="ai-q ai-back">${allBack(it) ? esc(TEXTS.allBack) : `<span>${esc(TEXTS.back)}</span> <span>${esc(qtyText(it.r, it.k))}</span>`}</span>`;
      return `<button type="button" class="ai-it${open ? ' on' : ''}" data-ai-item="${id}" aria-expanded="${open}">${picture(it)}<span class="ai-n notr">${esc(title(it))}</span>${line}` +
        `<small>${esc(num(it.c) > 0 ? fill(TEXTS.last, dayText(it.at, year)) : dayText(it.at, year))}</small>` + (back && num(it.q) > 0 ? `<small class="ai-back"><span>${esc(TEXTS.back)}</span> <span>${esc(qtyText(back, it.k))}</span></small>` : '') +
        (own ? `<span class="ai-v">${esc(cash(it.v))}</span>` : '') + '</button>' + (open ? detailHtml(it) : '');
    }
    function detailHtml(it) {
      const rows = st.rows.get(st.months + '|' + it.n);
      let body;
      if (rows === 'bad') body = `<p class="ai-note bad">${esc(TEXTS.bad)} <button type="button" class="linklike" data-ai-rows>${esc(TEXTS.retry)}</button></p>`;
      else if (!Array.isArray(rows)) body = `<p class="ai-note">${esc(TEXTS.busy)}</p>`;
      else {
        const list = st.all ? rows : rows.slice(0, FIRST_ROWS);
        body = list.map((r) => `<div class="ai-r${r.kind === 'return' ? ' ai-back' : ''}"><span>${esc(dayText(r.at))}</span><span>${r.kind === 'return' ? `<i>${esc(TEXTS.ret)}</i> ` : ''}<b>${esc(qtyText(num(r.p) + num(r.u) / Math.max(num(r.k), 1), r.k))}</b></span>` +
          `<span>${esc(cash(Math.abs(num(r.v))))}</span></div>`).join('') +
          (rows.length > list.length ? `<button type="button" class="ai-more" data-ai-all>${esc(fill(TEXTS.allTimes, rows.length))}</button>` : '');
      }
      const second = title(it) === it.n ? '' : `<small class="notr" dir="ltr">${esc(own ? it.n : cleanName(it.n))}</small>`;
      return `<div class="ai-det"><div class="ai-det-h"><b class="notr">${esc(title(it))}</b>${second}</div>${body}` +
        (!own && it.l && it.i ? `<a class="ai-again" href="#item=${esc(it.i)}">${esc(TEXTS.again)}</a>` : '') + '</div>';
    }
    function resultHtml() {
      const items = now(), year = new Date().getFullYear();
      if (st.bad) return `<p class="ai-note bad">${esc(TEXTS.bad)} <button type="button" class="linklike" data-ai-retry>${esc(TEXTS.retry)}</button></p>`;
      if (!items) return `<p class="ai-note">${esc(TEXTS.busy)}</p>`;
      if (!items.length) return `<p class="ai-note">${esc(TEXTS.none)}</p>`;
      const g = group(items, { own, q: st.q, sec: st.sec }), at = new Map(items.map((it, i) => [it, i]));
      if (!g.n) return `<p class="ai-note">${esc(TEXTS.noneFind)}</p>`;
      if (st.sec != null && !g.shown.length) g.shown = g.all;   // the section he chose has nothing that matches: every match shows
      const chip = (sec, label, n) => `<button type="button" class="ai-chip${st.sec === sec ? ' on' : ''}" data-ai-sec="${sec == null ? '' : sec}" aria-pressed="${st.sec === sec}"><span>${esc(label)}</span> <b>${n}</b></button>`;
      const first = st.sec != null || st.q ? STEP : firstShown();
      return `<div class="ai-chips" role="group" aria-label="${esc(TEXTS.section)}">${chip(null, TEXTS.all, g.n)}${g.all.map((x) => chip(x.sec, x.name, x.items.length)).join('')}</div>` +
        g.shown.map((x) => {
          const lim = Math.max(first, st.more.get(x.sec) || 0), list = x.items.slice(0, lim), rest = x.items.length - list.length;
          return `<section class="ai-sec"><h3><span>${esc(x.name)}</span><small><span>${esc(countText(x.items.length))}</span>${own ? ` · <span>${esc(cash(x.v))}</span>` : ''}</small></h3>` +
            `<div class="ai-grid">${list.map((it) => cardHtml(it, at.get(it), year)).join('')}</div>` +
            (rest > 0 ? `<button type="button" class="ai-more" data-ai-more="${x.sec}">${esc(fill(TEXTS.more, rest))}</button>` : '') + '</section>';
        }).join('');
    }
    // the period and the search box are made once, so writing in the box is never cut; what is under them is drawn again
    node.innerHTML = `<div class="ai-top"><div class="ai-per" role="group" aria-label="${esc(TEXTS.period)}">${PERIODS.map(([m, t]) => `<button type="button" data-ai-months="${m}">${esc(t)}</button>`).join('')}</div>` +
      `<input type="search" class="ai-find" data-ai-find placeholder="${esc(TEXTS.find)}" aria-label="${esc(TEXTS.find)}" autocomplete="off" enterkeyhint="search"></div><div class="ai-out" aria-live="polite"></div>`;
    const out = node.querySelector('.ai-out');
    function draw() {
      node.querySelectorAll('[data-ai-months]').forEach((b) => { const on = Number(b.dataset.aiMonths) === st.months; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      const chips = out.querySelector('.ai-chips'), x = chips ? chips.scrollLeft : 0;
      const a = document.activeElement, key = a && out.contains(a) ? ['aiItem', 'aiSec', 'aiMore'].filter((k) => a.dataset[k] !== undefined).map((k) => `[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${a.dataset[k]}"]`)[0] : '';
      out.innerHTML = resultHtml();
      const c2 = out.querySelector('.ai-chips'); if (c2) c2.scrollLeft = x;
      if (key) out.querySelector(key)?.focus({ preventScroll: true });
    }
    // a picture that does not load: the owner's own → the catalog's → the box
    node.addEventListener('error', (e) => {
      const img = e.target;
      if (!img || img.tagName !== 'IMG') return;
      const it = (now() || [])[Number(img.closest('[data-ai-item]')?.dataset.aiItem)];
      dead.add(img.getAttribute('src'));
      if (it) img.closest('.ai-ph').outerHTML = picture(it);
    }, true);
    node.addEventListener('input', (e) => { if (e.target.matches('[data-ai-find]')) { st.q = e.target.value.trim(); st.open = null; st.more.clear(); draw(); } });
    node.addEventListener('click', (e) => {
      const hit = (s) => e.target.closest(s);
      let b = hit('[data-ai-months]');
      if (b) { st.months = Number(b.dataset.aiMonths); st.open = null; st.sec = null; st.more.clear(); load(); return; }
      if ((b = hit('[data-ai-sec]'))) { st.sec = b.dataset.aiSec === '' ? null : Number(b.dataset.aiSec); st.open = null; draw(); return; }
      if ((b = hit('[data-ai-more]'))) { const s = Number(b.dataset.aiMore); st.more.set(s, (b.previousElementSibling.querySelectorAll('.ai-it').length || 0) + STEP); draw(); return; }
      if ((b = hit('[data-ai-item]'))) {
        const it = (now() || [])[Number(b.dataset.aiItem)];
        if (!it) return;
        st.open = st.open === it.n ? null : it.n; st.all = false; draw();
        if (st.open) { loadRows(it.n); out.querySelector('.ai-det')?.scrollIntoView({ block: 'nearest' }); }
        return;
      }
      if (hit('[data-ai-all]')) { st.all = true; draw(); return; }
      if (hit('[data-ai-rows]')) { loadRows(st.open); return; }
      if (hit('[data-ai-retry]')) load();
    });
    return {
      node,
      // the page around it is drawn again: was he writing in the box? (asked BEFORE drawing, handed to place after it)
      typing: () => { const a = document.activeElement; return !!a && node.contains(a) && a.matches('[data-ai-find]'); },
      place(slot, typing) {
        if (!slot) return;
        if (node.parentNode !== slot) slot.replaceChildren(node);
        if (typing) node.querySelector('[data-ai-find]').focus({ preventScroll: true });
        if (st.busy || st.bad) return;
        if (!now()) load(); else if (stale) { stale = false; load(true); }
      },
      // the account was read again: the other periods are asked again when he opens them, this one behind what he sees
      fresh() {
        if (!st.data.size && !st.bad) return;
        for (const m of [...st.data.keys()]) if (m !== st.months) st.data.delete(m);
        for (const k of [...st.rows.keys()]) if (!k.startsWith(st.months + '|')) st.rows.delete(k);
        if (st.bad) { st.bad = false; if (node.isConnected) load(); } else if (node.isConnected) load(true); else stale = true;
      },
      redraw: draw,
    };
  }
  root.AskerAcctItems = { create };
})(typeof window === 'undefined' ? globalThis : window);
