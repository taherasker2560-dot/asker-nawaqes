/* «📦 الأوفر ستوك» (owner 2026-12-29: «عايز شاشة جديدة في السيستم اسمها «الأوفر ستوك»، للعرض بس»): what is on the shelf above what sells, at cost.
   On top: the value of what is over, how many items, the whole stock's value and the data's time; one month / two / three of stock (two to begin with);
   whether it rises or falls (one record a day, kept by the server); then the items, the most expensive first, with a search.
   The figures are the server's (rpc ar_overstock, migration 202612292200, the owner only): the rule is written there. This page only adds up, sorts
   and searches. Nothing is written from here and no stock moves. */
(function (root) {
  'use strict';
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  const CHOICES = [[1, 'رصيد شهر'], [2, 'شهرين'], [3, '3 شهور']];
  const PAGE = 60;
  const RULES = [
    'الرصيد من المخزن الرئيسي، وكسور العلبة محسوبة. «المخزون كله» فيه مخازن الانتظار كمان.',
    'البيع الشهري هو الأعلى من: متوسط آخر 12 شهر، ومتوسط آخر 3 شهور (والشهر الحالي منهم). الصنف اللي دخل خلال السنة متوسطه على شهوره بس.',
    'الزيادة هي الرصيد ناقص البيع الشهري في عدد الشهور اللي اخترته، ومابنحسبش أقل من علبة.',
    'مش داخل: رصيد علبة أو أقل، وصنف أول شرا له من شهرين أو أقل، وصنف سعره صفر.',
    'التكلفة من آخر شرا. لو مفيش، أو أعلى من سعر البيع بأكتر من 10%، بتتحسب 77% من السعر.',
  ];
  const WORDS = ['📦 الأوفر ستوك', 'تحديث', 'قيمة الزيادة بالتكلفة', 'عدد الأصناف', 'المخزون كله', 'البيانات لحد', ...CHOICES.map((c) => c[1]),
    'بتزيد ولا بتقل؟', 'النهارده', 'التسجيل بدأ النهارده، والخط يبان من بكرة.', 'من يوم', 'زادت', 'قلّت', 'زي ما هي', 'دوّر باسم الصنف',
    'الصنف', 'الرصيد', 'مبيعات السنة', 'الزيادة', 'تكلفة العلبة', 'قيمة الزيادة', 'أقرب صلاحية', 'مفيش صنف بالاسم ده.', 'مفيش زيادة على الرصيد ده.', 'كمان',
    'إزاي اتحسبت', ...RULES, 'بيحسب…', 'مقدرتش أجيب الأرقام: جرّب «تحديث».', 'لسه مفيش أرقام مخزون على السيرفر.', 'ج'];

  // ---------- pure helpers (also used by tests/overstock.cjs) ----------
  function parse(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.rows)) return null;
    const rows = o.rows.filter((r) => Array.isArray(r) && r.length >= 10).map((r) => ({
      id: num(r[0]), name: String(r[1] || '').trim(), ar: String(r[2] || '').trim(), bal: num(r[3]), year: num(r[4]), cost: num(r[5]),
      exp: /^\d{4}-\d\d-\d\d/.test(String(r[6] || '')) ? String(r[6]).slice(0, 10) : '', over: [num(r[7]), num(r[8]), num(r[9])],
    }));
    const days = (Array.isArray(o.days) ? o.days : []).filter((d) => Array.isArray(d) && /^\d{4}-\d\d-\d\d$/.test(String(d[0])) && d.length >= 8)
      .map((d) => ({ day: String(d[0]), total: num(d[1]), value: [num(d[2]), num(d[4]), num(d[6])] }));
    return { day: String(o.day || ''), dataAt: String(o.data_at || ''), total: num(o.total), rows, days };
  }
  // the list for one choice, the most expensive first
  function view(d, months) {
    const k = months - 1;
    const list = d.rows.filter((r) => r.over[k] > 0).map((r) => ({ ...r, ex: r.over[k], value: r.over[k] * r.cost }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
    return { list, value: list.reduce((a, r) => a + r.value, 0), count: list.length };
  }
  const fold = (s) => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  function find(list, q) {
    const words = fold(q).split(/\s+/).filter(Boolean);
    return words.length ? list.filter((r) => { const t = fold(r.name + ' ' + r.ar); return words.every((w) => t.includes(w)); }) : list;
  }
  // the recorded days before today, then today's own figure of this moment
  function series(d, months, value) {
    const k = months - 1;
    const past = d.days.filter((x) => x.day < d.day).map((x) => ({ day: x.day, value: x.value[k] }));
    return d.day ? [...past, { day: d.day, value }] : past;
  }
  const shortDay = (ymd) => ymd.slice(8, 10) + '/' + ymd.slice(5, 7);
  const expText = (ymd) => (ymd ? ymd.slice(5, 7) + '/' + ymd.slice(0, 4) : '—');
  // the line: the oldest day on the right (as the page reads), today on the left
  function points(list, w, h, pad) {
    const lo = Math.min(...list.map((x) => x.value)), hi = Math.max(...list.map((x) => x.value)), span = hi - lo;
    return list.map((x, i) => {
      const px = list.length > 1 ? w - pad - (i * (w - 2 * pad)) / (list.length - 1) : w / 2;
      const py = span > 0 ? h - pad - ((x.value - lo) / span) * (h - 2 * pad) : h / 2;
      return [Math.round(px * 10) / 10, Math.round(py * 10) / 10];
    });
  }

  const api = { WORDS, RULES, CHOICES, PAGE, parse, view, find, series, points, expText, shortDay };
  root.AskerOverstockLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const D = () => root.AskerDayLib;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const db = () => root.AskerApp && root.AskerApp.client;
  const sp = (t) => `<span>${t}</span>`;
  const bdi = (t) => `<bdi dir="ltr">${esc(t)}</bdi>`;
  let data = null, months = 2, q = '', shown = PAGE, seq = 0, loading = false, failed = false, how = false;

  function chartHtml(v) {
    const list = series(data, months, v.value);
    const title = `<p class="os-q">${sp('بتزيد ولا بتقل؟')}</p>`;
    if (list.length < 2) return `<div class="dy-card os-chart">${title}<p class="hint">التسجيل بدأ النهارده، والخط يبان من بكرة.</p></div>`;
    const pts = points(list, 320, 90, 7), first = list[0], last = list[list.length - 1], diff = Math.round(last.value - first.value);
    const move = diff === 0 ? sp('زي ما هي') : `<b class="${diff < 0 ? 'os-down' : 'os-up'}">${sp(diff < 0 ? 'قلّت' : 'زادت')} ${bdi(D().money(Math.abs(diff)))}</b>`;
    return `<div class="dy-card os-chart">${title}<p class="os-move">${move} <span>${sp('من يوم')} ${bdi(shortDay(first.day))}</span></p>` +
      `<svg viewBox="0 0 320 90" preserveAspectRatio="none" role="img"><polyline points="${pts.map((p) => p.join(',')).join(' ')}"/>` +
      `<path d="M ${pts[pts.length - 1].join(' ')} l 0.01 0"/></svg>` +
      `<div class="os-ax">${bdi(shortDay(first.day))}${sp('النهارده')}</div></div>`;
  }
  const rowHtml = (r) => `<tr><td class="os-n notr" dir="auto">${esc(r.name || r.ar)}</td><td class="os-bal"><i>الرصيد</i>${bdi(D().qtyText(r.bal))}</td>` +
    `<td class="os-year"><i>مبيعات السنة</i>${bdi(D().qtyText(r.year))}</td><td class="os-ex"><i>الزيادة</i>${bdi(r.ex)}</td>` +
    `<td class="os-cost"><i>تكلفة العلبة</i>${bdi(D().money2(r.cost))}</td><td class="os-v">${bdi(D().money(r.value))}</td>` +
    `<td class="os-exp"><i>أقرب صلاحية</i>${bdi(expText(r.exp))}</td></tr>`;
  function rowsHtml() {
    const v = view(data, months), found = find(v.list, q), rest = found.length - shown;
    if (!found.length) return `<p class="hint">${v.count ? 'مفيش صنف بالاسم ده.' : 'مفيش زيادة على الرصيد ده.'}</p>`;
    return '<table class="os-tbl"><thead><tr><th>الصنف</th><th>الرصيد</th><th>مبيعات السنة</th><th>الزيادة</th><th>تكلفة العلبة</th><th>قيمة الزيادة</th><th>أقرب صلاحية</th></tr></thead>' +
      `<tbody>${found.slice(0, shown).map(rowHtml).join('')}</tbody></table>` +
      (rest > 0 ? `<button type="button" class="secondary os-more" data-os-more>${sp('كمان')} ${bdi(Math.min(rest, PAGE))}</button>` : '');
  }
  function draw() {
    const main = $('osMain');
    if (!main) return;
    const bad = failed ? '<p class="status bad">مقدرتش أجيب الأرقام: جرّب «تحديث».</p>' : '';
    if (!data) { main.innerHTML = bad || (loading ? '<p class="hint">بيحسب…</p>' : ''); return; }
    if (!data.rows.length && !data.total) { main.innerHTML = bad + '<p class="hint">لسه مفيش أرقام مخزون على السيرفر.</p>'; return; }
    const v = view(data, months), at = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d)/.exec(data.dataAt);
    main.innerHTML = bad +
      `<div class="dy-card os-top">${sp('قيمة الزيادة بالتكلفة')}<b class="os-big">${bdi(D().money(v.value))} <small>ج</small></b></div>` +
      `<div class="os-two"><div class="dy-card">${sp('عدد الأصناف')}<b>${bdi(v.count)}</b></div><div class="dy-card">${sp('المخزون كله')}<b>${bdi(D().money(data.total))}</b></div></div>` +
      (at ? `<p class="os-at">${sp('البيانات لحد')} ${sp(esc(D().dateText(at[1])))} · <bdi>${esc(D().hm(at[2]))}</bdi></p>` : '') +
      `<div class="os-seg">${CHOICES.map(([n, label]) => `<button type="button" data-os-months="${n}" class="${n === months ? 'on' : ''}" aria-pressed="${n === months}">${label}</button>`).join('')}</div>` +
      chartHtml(v) +
      `<label class="dy-search"><span aria-hidden="true">🔍</span><input type="search" id="osQ" value="${esc(q)}" placeholder="دوّر باسم الصنف" autocomplete="off"></label>` +
      `<div id="osRows">${rowsHtml()}</div>` +
      `<details class="os-how"${how ? ' open' : ''}><summary>${sp('إزاي اتحسبت')}</summary>${RULES.map((r) => `<p class="hint">${r}</p>`).join('')}</details>`;
  }
  const drawRows = () => { const box = $('osRows'); if (box && data) box.innerHTML = rowsHtml(); };
  async function load() {
    if (!db()) return;
    const mine = ++seq;
    loading = true; failed = false; draw();
    let got = null;
    try {
      const { data: x, error } = await db().rpc('ar_overstock');
      got = error ? null : parse(x);
    } catch (e) { got = null; }
    if (mine !== seq) return;
    loading = false;
    if (got) data = got; else failed = true;   // a refresh the net cut keeps what is on the screen
    draw();
  }
  function open() {
    bind();
    months = 2; q = ''; shown = PAGE;   // it always opens on two months
    load();
  }
  function bind() {
    const p = $('overstockPanel');
    if (!p || p.dataset.bound) return;
    p.dataset.bound = '1';
    p.addEventListener('click', (e) => {
      const t = (s) => (e.target.closest ? e.target.closest(s) : null);
      const m = t('[data-os-months]');
      if (m) { months = Number(m.dataset.osMonths); shown = PAGE; draw(); return; }
      if (t('[data-os-more]')) { shown += PAGE; drawRows(); }
    });
    // typing redraws the list only: the box keeps the cursor
    p.addEventListener('input', (e) => { if (e.target.id === 'osQ') { q = e.target.value; shown = PAGE; drawRows(); } });
    p.addEventListener('toggle', (e) => { if (e.target.classList?.contains('os-how')) how = e.target.open; }, true);
    $('osRefresh')?.addEventListener('click', () => { load(); });
  }
  root.AskerOverstock = { open };
})(typeof window === 'undefined' ? globalThis : window);
