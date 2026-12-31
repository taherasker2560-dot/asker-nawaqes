/* «🧮 استهلاك كلود» (owner 2026-12-19, «ابدا» on the mockup): what the pharmacy's daily work with Claude used, apart from building the system, in dollars at the API list price, month beside month:
   a line for each kind of work with its share of the monthly subscription, the cost of one entered purchase invoice, and the other conversations in a muted line. A report of «📊 التقارير»
   (group «الفلوس والربح»), owner only. Data: usage/usage.json in the private bucket «asker-private», written once a day by the laptop (it reads only its own logs). Nothing is written from
   here; no table. Nothing here is ever spoken. A cost that was not written down is shown as «مش متسجل», never estimated. */
(function (root) {
  'use strict';
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  const known = (x) => x != null && x !== '' && Number.isFinite(Number(x));
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const EMPTY = 'الصفحة محتاجة ملف «استهلاك كلود» من اللاب: لسه ما وصلش.';
  const LINES = [
    ['helper', 'مساعد إدخال الفواتير والتنبيه'],
    ['prep', 'تجهيز الفواتير وقراءة ورقها'],
    ['inbox', 'قراءة الوارد'],
    ['store', 'المتجر (صور وأسامي)'],
    ['ask', '«اسأل السيستم» وآدم'],
    ['extra', 'قراءات تانية (علب الأصناف، المطالبات)'],
  ];
  const RULES = [
    'بالدولار بسعر العداد: سعر الاستخدام المعلن لكل كلمة بتتقري وتتكتب. إنت بتدفع اشتراك شهري ثابت، فالدولار ده مقياس للاستهلاك، مش فاتورة.',
    'نصيب كل بند من الاشتراك على حسب نسبته من كل استهلاك اللابتوب في نفس الشهر. الشهر اللي لسه شغال: لحد آخر حساب.',
    'مساعد إدخال الفواتير والتنبيه: كل محادثة اسمها فيه «فواتير» (الإدخال، ومعاه تعليم الروبوت اللي بيتعمل جواها)، ومحادثة تنبيه وصول الفواتير.',
    'تجهيز الفواتير وقراءة ورقها بيشتغلوا من غير محادثة: تكلفتهم بتتسجل من يوم ما الصفحة دي اتعملت، واللي قبل كده مش متسجل.',
    'تكلفة الفاتورة الواحدة: مساعد الإدخال والتجهيز وقراءة الورق، على كل فواتير الشرا اللي دخلت فارمافلاي (أي حد دخّلها) من أول يوم اشتغل فيه المساعد في الشهر.',
    'اللي بتستخدمه من الموبايل أو من جهاز تاني مش محسوب هنا.',
  ];
  const WORDS = ['🧮 استهلاك كلود', 'استهلاك كلود', 'تكلفة شغل الصيدلية', EMPTY, 'بالدولار بسعر العداد', 'آخر حساب:', 'البند', 'إجمالي الصيدلية', 'مش متسجل', 'ومش متسجل:', 'تجهيز', 'ورقة', 'لحد النهارده', 'لحد', 'متسجل من',
    'تحت كل رقم نصيبه من الاشتراك', 'ج في الشهر', 'ج', 'تكلفة الفاتورة الواحدة', 'تكلفة السؤال الواحد لـ «اسأل السيستم» وآدم', 'سؤال', 'على', 'فاتورة', 'من', 'أقل من', 'من غير التجهيز وقراءة الورق اللي مش متسجلين.', 'للمقارنة، باقي المحادثات (تطوير السيستم وغيره):', 'ردود بموديل ملوش سعر في الإعدادات، مش محسوبة:', 'إزاي اتحسبت', ...LINES.map((l) => l[1]), ...RULES, ...MONTHS];

  // ---------- pure helpers (also used by tests/usage.cjs) ----------
  const monthName = (ym) => { const m = /^(\d{4})-(\d\d)$/.exec(String(ym || '')); return m && MONTHS[Number(m[2]) - 1] ? MONTHS[Number(m[2]) - 1] : ''; };
  const dm = (ymd) => { const m = /^\d{4}-(\d\d)-(\d\d)/.exec(String(ymd || '')); return m ? `${Number(m[2])}/${Number(m[1])}` : ''; };
  const whole = (n) => Math.round(n).toLocaleString('en-US');
  // a dollar amount the way he reads it: whole above ten, one decimal below (never «0» for something that was used)
  const dollars = (n) => (n >= 9.95 ? whole(n) : n >= 0.95 ? String(Math.round(n * 10) / 10) : n > 0 ? '1' : '0');
  const tiny = (n) => n > 0 && n < 0.95;
  const cell = (x) => (x && typeof x === 'object' ? { usd: known(x.usd) ? num(x.usd) : null, egp: known(x.egp) ? num(x.egp) : null } : { usd: null, egp: null });
  const MODELS = { opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku', fable: 'Fable' };
  function month(x) {
    if (!x || typeof x !== 'object' || !monthName(x.m) || !x.lines || typeof x.lines !== 'object') return null;
    const lines = {};
    for (const [k] of LINES) lines[k] = cell(x.lines[k]);
    const p = x.lines.prep || {};
    Object.assign(lines.prep, { missingRuns: num(p.runs_missing), missingReads: num(p.reads_missing), since: dm(p.since) });
    lines.ask.n = num((x.lines.ask || {}).n);
    const i = x.invoices;
    return { m: String(x.m), lines, pharmacy: cell(x.pharmacy), dev: cell(x.dev),
      invoices: i && num(i.n) > 0 && known(i.usd) ? { n: num(i.n), from: dm(i.from), usd: num(i.usd), egp: known(i.egp) ? num(i.egp) : null, partial: !!i.partial } : null };
  }
  // the laptop's file: anything that is not it is «no data», never zeros. The page shows the last two months.
  function parse(o) {
    if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.months)) return null;
    const months = o.months.map(month).filter(Boolean).sort((a, b) => (a.m < b.m ? -1 : 1)).slice(-2);
    if (!months.length) return null;
    const unpriced = o.unpriced && typeof o.unpriced === 'object' ? Object.values(o.unpriced).reduce((s, n) => s + num(n), 0) : 0;
    // the questions by model since the model is written (the Opus trial, owner 2026-12-31 «نحسب تكلفته»)
    const models = (Array.isArray(o.ask_models) ? o.ask_models : []).filter((r) => r && MODELS[r.model] && num(r.n) > 0 && known(r.usd)).map((r) => ({ name: MODELS[r.model], n: num(r.n), usd: num(r.usd), since: dm(r.since) }));
    return { models, day: /^\d{4}-\d\d-\d\d$/.test(String(o.day)) ? String(o.day) : '', time: /^\d\d:\d\d$/.test(String(o.time)) ? String(o.time) : '', sub: num(o.subscription_egp), unpriced, months };
  }
  const clock = (hm) => { const m = /^(\d\d):(\d\d)$/.exec(hm || ''); return m ? `${(Number(m[1]) % 12) || 12}:${m[2]} ${Number(m[1]) < 12 ? 'ص' : 'م'}` : ''; };

  // ---------- the HTML (pure) ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const bdi = (x) => `<bdi dir="ltr">${esc(x)}</bdi>`;
  const sp = (t) => `<span>${t}</span>`;
  const usd = (n) => `${tiny(n) ? sp('أقل من') + ' ' : ''}${bdi('$' + dollars(n))}`;
  const egp = (n) => (n == null ? '' : `<small>≈ ${bdi(whole(n))} <span>ج</span></small>`);
  function money(c) { return c.usd == null ? `<span class="ug-no">مش متسجل</span>` : `<b>${usd(c.usd)}</b>${egp(c.egp)}`; }
  function lineCell(k, c) {
    if (k === 'ask') return money(c) + (c.usd != null && c.n ? `<small>${bdi(whole(c.n))} ${sp('سؤال')}</small>` : '');
    if (k !== 'prep') return money(c);
    // what ran with no cost written is said as counts, beside whatever was recorded
    const parts = [];
    if (c.missingRuns) parts.push(`${bdi(whole(c.missingRuns))} ${sp('تجهيز')}`);
    if (c.missingReads) parts.push(`${bdi(whole(c.missingReads))} ${sp('ورقة')}`);
    const since = c.usd != null && c.since ? `<small>${sp('متسجل من')} ${bdi(c.since)}</small>` : '';
    return money(c) + since + (parts.length ? `<small class="ug-miss">${c.usd != null ? sp('ومش متسجل:') + ' ' : ''}${parts.join(' · ')}</small>` : '');
  }
  // the newest month is still running: «لحد النهارده», or the day of the last count when the laptop has not counted today
  function headHtml(m, d, today) {
    const running = d.day.startsWith(m.m);
    const sub = !running ? '' : `<small>${d.day === today ? sp('لحد النهارده') : `${sp('لحد')} ${bdi(dm(d.day))}`}</small>`;
    return `<th>${sp(monthName(m.m))}${sub}</th>`;
  }
  function tableHtml(d, today) {
    const rows = LINES.map(([k, name]) => `<tr data-ug="${k}"><td class="ug-n">${sp(name)}</td>${d.months.map((m) => `<td>${lineCell(k, m.lines[k])}</td>`).join('')}</tr>`).join('');
    const total = `<tr class="ug-total" data-ug="pharmacy"><td class="ug-n">${sp('إجمالي الصيدلية')}</td>${d.months.map((m) => `<td>${money(m.pharmacy)}</td>`).join('')}</tr>`;
    return `<div class="dy-card"><table class="ug-tbl"><thead><tr><th>${sp('البند')}</th>${d.months.map((m) => headHtml(m, d, today)).join('')}</tr></thead><tbody>${rows}${total}</tbody></table>` +
      (d.sub ? `<p class="hint ug-sub">${sp('تحت كل رقم نصيبه من الاشتراك')} (${bdi(whole(d.sub))} ${sp('ج في الشهر')})</p>` : '') + '</div>';
  }
  function invoicesHtml(d) {
    if (!d.months.some((m) => m.invoices)) return '';
    const one = (m) => {
      const i = m.invoices;
      if (!i) return `<div>${sp(monthName(m.m))}<span class="ug-no">مش متسجل</span></div>`;
      return `<div>${sp(monthName(m.m))}<b>${usd(i.usd)}</b>${i.egp == null ? '' : `<small>≈ ${bdi(i.egp)} <span>ج</span></small>`}<small>${sp('على')} ${bdi(whole(i.n))} ${sp('فاتورة')} ${sp('من')} ${bdi(i.from)}</small></div>`;
    };
    return `<div class="dy-card ug-inv"><h3>${sp('تكلفة الفاتورة الواحدة')}</h3><div class="ug-two">${d.months.map(one).join('')}</div>` +
      (d.months.some((m) => m.invoices && m.invoices.partial) ? `<p class="hint">${sp('من غير التجهيز وقراءة الورق اللي مش متسجلين.')}</p>` : '') + '</div>';
  }
  // what one question costs on each model: under a dollar, so in cents
  function modelsHtml(d) {
    if (!d.models.length) return '';
    return `<div class="dy-card ug-inv ug-ask"><h3>${sp('تكلفة السؤال الواحد لـ «اسأل السيستم» وآدم')}</h3><div class="ug-two">${d.models.map((r) => `<div>${bdi(r.name)}<b>${bdi('$' + (r.usd / r.n).toFixed(2))}</b><small>${sp('على')} ${bdi(whole(r.n))} ${sp('سؤال')} ${sp('من')} ${bdi(r.since)}</small></div>`).join('')}</div></div>`;
  }
  function mainHtml(d, state) {
    const today = (state && state.today) || '';
    const stamp = `<div class="dy-card"><div class="dy-stamp">${sp('بالدولار بسعر العداد')}${d.day ? `<br>${sp('آخر حساب:')} ${bdi(dm(d.day))} ${bdi(clock(d.time))}` : ''}</div></div>`;
    const dev = `<p class="hint ug-dev">${sp('للمقارنة، باقي المحادثات (تطوير السيستم وغيره):')} ${d.months.map((m) => `${sp(monthName(m.m))} ${m.dev.usd == null ? '—' : usd(m.dev.usd)}`).join(' · ')}</p>`;
    const unpriced = d.unpriced ? `<p class="hint">${sp('ردود بموديل ملوش سعر في الإعدادات، مش محسوبة:')} ${bdi(whole(d.unpriced))}</p>` : '';
    return stamp + tableHtml(d, today) + invoicesHtml(d) + modelsHtml(d) + dev + unpriced +
      `<details class="ug-how"${state && state.how ? ' open' : ''}><summary>${sp('إزاي اتحسبت')}</summary>${RULES.map((r) => `<p class="hint">${r}</p>`).join('')}</details>`;
  }

  const api = { WORDS, RULES, LINES, EMPTY, parse, monthName, dm, dollars, clock, mainHtml };
  root.AskerUsageLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const db = () => root.AskerApp && root.AskerApp.client;
  let data = null, seq = 0, loading = false;
  const state = { how: false };
  const today = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  async function download(path) {
    if (!db()) return null;
    try {
      const { data: blob, error } = await db().storage.from('asker-private').download(path);
      if (error && /not.?found/i.test(error.message || '')) return {};   // no file on the server: said so; null = the net, and the page keeps what it has
      return error || !blob ? null : JSON.parse(await blob.text());
    } catch (e) { return null; }
  }
  function draw() {
    const main = $('ugMain');
    if (!main) return;
    main.innerHTML = data ? mainHtml(data, { ...state, today: today() }) : loading ? '' : `<p class="hint">${EMPTY}</p>`;
  }
  async function open() {
    bind();
    const mine = ++seq;
    loading = !data; draw();
    const o = await download('usage/usage.json');
    if (mine !== seq) return;
    loading = false; data = o ? parse(o) : data; draw();   // a refresh the net cut keeps what is on the screen
  }
  function bind() {
    const p = $('usagePanel');
    if (!p || p.dataset.bound) return;
    p.dataset.bound = '1';
    p.addEventListener('toggle', (e) => { if (e.target.classList?.contains('ug-how')) state.how = e.target.open; }, true);
    $('ugRefresh')?.addEventListener('click', () => { open(); });
  }
  root.AskerUsage = { open };
})(typeof window === 'undefined' ? globalThis : window);
