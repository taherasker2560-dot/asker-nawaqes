/* «🕰️ قبل السيستم» (owner 2026-12-03, «ا» on mockups/before_system_2026-12-03.png; AGZA_PLAN phase 1 «أرقام صيدليتك قبل السيستم»): the 12 months before the system (11/2025 - 10/2026), the baseline the
   later monthly report is compared with. A report of «📊 التقارير» (group «الفلوس والربح»), owner only: the purchase discount, the expiry (returned to the companies / recorded as lost), what the account
   customers took and paid, and the goods that had not sold for six months when the period ended (that list opens, with a search), then month by month, then how every number was worked out.
   Data (owner only): day/before.json in the private bucket «asker-private», written once by the laptop (Hub\day\BUILD_BEFORE.ps1, read only). The past does not move: nothing here refreshes by itself.
   Nothing is written from here; no table. */
(function (root) {
  'use strict';
  const D = root.AskerDayLib || (typeof require !== 'undefined' ? require('./day.js') : null);
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  const arr = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);   // PowerShell writes a list of one as a bare object
  const str = (x) => (x == null || typeof x === 'object' ? '' : String(x));
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const PAGE = 100;   // the stopped items come a hundred at a time
  const EMPTY = 'الصفحة محتاجة ملف «قبل السيستم» من اللاب: لسه ما وصلش.';
  const RULES = [
    'خصم الشرا: من سطور فواتير المشتريات في الشهر اللي اتدخلت فيه: واحد ناقص (التكلفة على الجمهور)، من غير البونص ومن غير «أصناف متنوعة» ومن غير السطر اللي رجع كله.',
    'الإكسباير اللي رجع: سطور مرتجع المشتريات اللي خرجت من مخازن الانتظار، أو صلاحيتها فاضل عليها 3 شهور أو أقل، بالقيمة اللي رجعت بيها. البضاعة اللي رجعت للمندوب خلال أسبوع من شراها مش محسوبة.',
    'الهالك: اللي اتنقل لمخزن «هالك ومنتهى الصلاحية» ناقص اللي رجع منه، بتكلفة آخر شرا. ده المسجّل بس: اللي اترمى من غير ما يتنقل مش محسوب.',
    'العملا: «آجل اتباع» = اللي فضل على الحساب من التذاكر، و«اتحصّل» = الفلوس اللي اتدفعت زيادة عن تذكرة اليوم. الفرق بينهم = الدين زاد أو قل قد إيه. «تسوية» = مبلغ اتقيد تحصيل وخرج بنفسه خلال ربع ساعة (مقاصة مع مورد أو مسحوبات)، وهو محسوب جوه «اتحصّل» زي ما فارما فلاي مسجله.',
    'الراكد: رصيد المخزن الرئيسي آخر الفترة (محسوب من حركة الأصناف)، لأصناف موجودة من أكتر من 6 شهور وما اتباعتش خالص فيهم، بتكلفة آخر شرا. اللي اتباع بالشرطة «/» ما بيبانش إنه اتباع.',
  ];
  const WORDS = ['🕰️ قبل السيستم', 'قبل السيستم', '12 شهر للمقارنة', EMPTY, 'من بيانات فارما فلاي، قبل ما السيستم يشتغل', 'من', 'لحد', 'خصم المشتريات', 'متوسط خصم الشرا في الفترة', 'الإكسباير', 'رجع للشركات', 'هالك متسجّل:', 'ديون اتحصّلت',
    'من العملا الآجل، قصاد', 'آجل اتباع', 'أصناف راكدة', 'صنف ما اتباعش من 6 شهور (بسعر آخر شرا)', 'اللي على العملا (صافي)', 'أول الفترة', 'آخر الفترة', 'الدين زاد', 'الدين قل', 'شهر بشهر', 'الشهر', 'خصم الشرا', 'إكسباير', 'اتحصّل', 'هالك', 'الإجمالي',
    'منها تسوية:', 'تسوية', 'إزاي اتحسبت', ...RULES, 'الأصناف الراكدة', 'دوّر باسم الصنف', 'الكمية', 'آخر بيعة', 'ما اتباعش قبل كده', 'كمان', 'مفيش صنف بالاسم ده.', 'بسعر الجمهور', 'من رصيد قيمته', 'صنف من غير شرا قبل كده: اتسعّر بتكلفة الكارت', '‹ إخفاء الأصناف', 'شوف الأصناف ›', ...MONTHS, 'ج'];

  // ---------- pure helpers (also used by tests/before.cjs) ----------
  const monthName = (ym) => { const m = /^(\d{4})-(\d\d)$/.exec(String(ym || '')); return m && MONTHS[Number(m[2]) - 1] ? { name: MONTHS[Number(m[2]) - 1], year: m[1] } : null; };
  const dmy = (ymd) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(ymd || '')); return m ? `${Number(m[3])}/${Number(m[2])}/${m[1]}` : ''; };
  const pct = (x) => (x == null || !Number.isFinite(Number(x)) ? '—' : (Math.round(Number(x) * 10) / 10).toFixed(1) + '%');
  const month = (x) => (x && typeof x === 'object' && monthName(x.m) ? { m: String(x.m), disc: x.disc == null ? null : num(x.disc), ret: num(x.ret), waste: num(x.waste), credit: num(x.credit), collected: num(x.collected), offset: num(x.offset) } : null);
  const item = (x) => (x && typeof x === 'object' && str(x.n) ? { n: str(x.n), q: num(x.q), v: num(x.v), last: /^\d{4}-\d\d-\d\d$/.test(str(x.last)) ? str(x.last) : '' } : null);
  // the laptop's file: anything that is not it is «no data», never zeros
  function parse(o) {
    if (!o || typeof o !== 'object' || !o.discount || !o.expiry || !o.debts || !o.stale || o.months == null) return null;
    const months = arr(o.months).map(month).filter(Boolean);
    if (!months.length) return null;
    const side = (s) => ({ owe: num(s && s.owe), prepaid: num(s && s.prepaid) });
    const st = o.stale, d = o.debts;
    return {
      from: months[0].m, to: months[months.length - 1].m, asOf: str(o.as_of), months,
      disc: o.discount.pct == null ? null : num(o.discount.pct),
      ret: num(o.expiry.returned), waste: num(o.expiry.waste),
      credit: num(d.credit), collected: num(d.collected), offset: num(d.offset), start: side(d.start), end: side(d.end),
      stale: { n: num(st.n), value: num(st.value), sale: num(st.public), stockValue: num(st.stock_value), noBuy: num(st.no_buy), since: str(st.since), items: arr(st.items).map(item).filter(Boolean) },
    };
  }
  // what the customers owed, net (what they owe minus what they had paid ahead), at each end and how it moved
  const debtMove = (d) => { const a = d.start.owe - d.start.prepaid, b = d.end.owe - d.end.prepaid; return { start: a, end: b, move: b - a }; };
  // the stopped items that match what is typed (every word of it, in any order)
  function find(items, q) {
    const words = D.norm(q).split(' ').filter(Boolean);
    return words.length ? items.filter((it) => { const n = D.norm(it.n); return words.every((w) => n.includes(w)); }) : items;
  }

  // ---------- the HTML (pure) ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const bdi = (x) => `<bdi dir="ltr">${esc(x)}</bdi>`;
  const money = (n) => bdi(D.money(n));
  const sp = (t) => `<span>${t}</span>`;
  const pounds = (n) => `<bdi dir="ltr">${esc(D.money(n))}</bdi> <span class="bf-u">ج</span>`;   // the big numbers of the cards carry their unit, as on the mockup
  const monthHtml = (ym) => { const m = monthName(ym); return m ? `${sp(m.name)} ${bdi(m.year)}` : ''; };
  const card = (icon, title, value, small) => `<div class="dy-card bf-card"><span class="bf-ic" aria-hidden="true">${icon}</span><h3>${sp(title)}</h3><div class="bf-v">${value}</div>${small}</div>`;
  function cardsHtml(d, open) {
    const s = d.stale;
    return '<div class="bf-grid">' +
      card('🏷️', 'خصم المشتريات', bdi(pct(d.disc)), `<small>${sp('متوسط خصم الشرا في الفترة')}</small>`) +
      card('⏳', 'الإكسباير', pounds(d.ret), `<small>${sp('رجع للشركات')}</small><small>${sp('هالك متسجّل:')} ${money(d.waste)}</small>`) +
      card('🤝', 'ديون اتحصّلت', pounds(d.collected), `<small>${sp('من العملا الآجل، قصاد')} ${money(d.credit)} ${sp('آجل اتباع')}</small>${d.offset >= 0.5 ? `<small>${sp('منها تسوية:')} ${money(d.offset)}</small>` : ''}`) +
      card('📦', 'أصناف راكدة', pounds(s.value), `<small>${bdi(D.money(s.n))} ${sp('صنف ما اتباعش من 6 شهور (بسعر آخر شرا)')}</small>` +
        `<button type="button" class="bf-open" data-bf-open aria-expanded="${!!open}">${sp(open ? '‹ إخفاء الأصناف' : 'شوف الأصناف ›')}</button>`) +
      '</div>';
  }
  function debtHtml(d) {
    const m = debtMove(d);
    return `<div class="dy-card bf-debt"><h3>${sp('اللي على العملا (صافي)')}</h3>` +
      `<div class="bf-ln">${sp('أول الفترة')}${money(m.start)}</div><div class="bf-ln">${sp('آخر الفترة')}${money(m.end)}</div>` +
      `<div class="bf-ln bf-b">${sp(m.move >= 0 ? 'الدين زاد' : 'الدين قل')}${money(Math.abs(m.move))}</div></div>`;
  }
  function tableHtml(d) {
    const expiry = (ret, waste) => `${money(ret)}${waste >= 0.5 || waste <= -0.5 ? `<small>${sp('هالك')} ${money(waste)}</small>` : ''}`;
    const taken = (c, off) => `${money(c)}${off >= 0.5 ? `<small>${sp('تسوية')} ${money(off)}</small>` : ''}`;
    const rows = d.months.map((m) => `<tr><td class="bf-m">${monthHtml(m.m)}</td><td>${bdi(pct(m.disc))}</td><td>${expiry(m.ret, m.waste)}</td><td>${taken(m.collected, m.offset)}</td><td>${money(m.credit)}</td></tr>`).join('');
    const total = `<tr class="bf-total"><td>${sp('الإجمالي')}</td><td>${bdi(pct(d.disc))}</td><td>${expiry(d.ret, d.waste)}</td><td>${taken(d.collected, d.offset)}</td><td>${money(d.credit)}</td></tr>`;
    return `<h3 class="dy-h">${sp('شهر بشهر')}</h3><div class="dy-card"><table class="bf-tbl"><thead><tr><th>الشهر</th><th>خصم الشرا</th><th>إكسباير</th><th>اتحصّل</th><th>آجل اتباع</th></tr></thead><tbody>${rows}${total}</tbody></table></div>`;
  }
  const itemHtml = (it) => `<div class="dy-tk dy-static bf-item"><div class="dy-a"><span class="dy-v" dir="ltr">${esc(D.money(it.v))}</span><b class="notr" dir="auto">${esc(it.n)}</b></div>` +
    `<div class="dy-bb"><span>${sp('الكمية')} ${bdi(D.qtyText(it.q))}</span><span>${it.last ? `${sp('آخر بيعة')} ${bdi(dmy(it.last))}` : sp('ما اتباعش قبل كده')}</span></div></div>`;
  function rowsHtml(d, q, shown) {
    const found = find(d.stale.items, q), rest = found.length - shown;
    if (!found.length) return `<p class="hint">مفيش صنف بالاسم ده.</p>`;
    return found.slice(0, shown).map(itemHtml).join('') + (rest > 0 ? `<button type="button" class="secondary bf-more" data-bf-more>${sp('كمان')} ${bdi(Math.min(rest, PAGE))}</button>` : '');
  }
  function listHtml(d, q, shown) {
    const s = d.stale;
    return `<h3 class="dy-h">${sp('الأصناف الراكدة')}</h3>` +
      `<p class="hint">${sp('بسعر الجمهور')} ${money(s.sale)} · ${sp('من رصيد قيمته')} ${money(s.stockValue)}${s.noBuy ? ` · ${bdi(s.noBuy)} ${sp('صنف من غير شرا قبل كده: اتسعّر بتكلفة الكارت')}` : ''}</p>` +
      `<label class="dy-search"><span aria-hidden="true">🔍</span><input type="search" id="bfQ" value="${esc(q)}" placeholder="دوّر باسم الصنف" autocomplete="off"></label>` +
      `<div id="bfRows">${rowsHtml(d, q, shown)}</div>`;
  }
  function mainHtml(d, state) {
    const open = !!(state && state.open), q = (state && state.q) || '', shown = (state && state.shown) || PAGE;
    return `<div class="dy-card"><div class="dy-stamp">${sp('من')} ${monthHtml(d.from)} ${sp('لحد')} ${monthHtml(d.to)}<br>${sp('من بيانات فارما فلاي، قبل ما السيستم يشتغل')}</div></div>` +
      cardsHtml(d, open) + (open ? listHtml(d, q, shown) : '') + debtHtml(d) + tableHtml(d) +
      `<details class="bf-how"${state && state.how ? ' open' : ''}><summary>${sp('إزاي اتحسبت')}</summary>${RULES.map((r) => `<p class="hint">${r}</p>`).join('')}</details>`;
  }

  const api = { WORDS, RULES, EMPTY, PAGE, parse, monthName, dmy, pct, debtMove, find, mainHtml, rowsHtml };
  root.AskerBeforeLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const db = () => root.AskerApp && root.AskerApp.client;
  let data = null, seq = 0, loading = false;
  const state = { open: false, q: '', shown: PAGE, how: false };
  async function download(path) {
    if (!db()) return null;
    try {
      const { data: blob, error } = await db().storage.from('asker-private').download(path);
      return error || !blob ? null : JSON.parse(await blob.text());
    } catch (e) { return null; }
  }
  function draw() {
    const main = $('bfMain');
    if (!main) return;
    main.innerHTML = data ? mainHtml(data, state) : loading ? '' : `<p class="hint">${EMPTY}</p>`;
  }
  const drawRows = () => { const box = $('bfRows'); if (box && data) box.innerHTML = rowsHtml(data, state.q, state.shown); };
  async function open() {
    bind();
    const mine = ++seq;
    loading = !data; draw();
    const o = await download('day/before.json');
    if (mine !== seq) return;
    loading = false; data = parse(o); draw();
  }
  function bind() {
    const p = $('beforePanel');
    if (!p || p.dataset.bound) return;
    p.dataset.bound = '1';
    p.addEventListener('click', (e) => {
      const t = (s) => (e.target.closest ? e.target.closest(s) : null);
      if (t('[data-bf-open]')) { state.open = !state.open; state.shown = PAGE; draw(); return; }
      if (t('[data-bf-more]')) { state.shown += PAGE; drawRows(); }
    });
    // typing redraws the rows only: the box keeps the cursor
    p.addEventListener('input', (e) => { if (e.target.id === 'bfQ') { state.q = e.target.value; state.shown = PAGE; drawRows(); } });
    p.addEventListener('toggle', (e) => { if (e.target.classList?.contains('bf-how')) state.how = e.target.open; }, true);
    $('bfRefresh')?.addEventListener('click', () => { open(); });
  }
  root.AskerBefore = { open };
})(typeof window === 'undefined' ? globalThis : window);
