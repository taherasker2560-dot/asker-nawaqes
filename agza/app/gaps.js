/* أجزا (2026-12-08): «فجوات الترقيم» (مبيعات): الأرقام الناقصة في ترقيم البيع والمرتجع، وتذاكر فارما فلاي اللي ضاعت قبل الحفظ.
   طلبه: «عايز حوار فجوات الترقيم ده تطبقه لي على المرتجع وعلى البيع، علشان خاطر لو في بيعة سقطت ولا حاجة».
   مالهاش شاشة في فارما فلاي: شاشة بتاعتنا بنفس الشكل. الرقم الناقص بالأحمر، وجنبه الرقم اللي قبله واللي بعده ووقتهم.
   ترقيم أجزا: الرقم بيتاخد وقت الحفظ بس، وأجزا مابيمسحش فاتورة، فرقم ناقص = مستند اتشال من الدفتر (المفروض مايحصلش أبدًا).
   تذاكر فارما فلاي: رقم واحد للبيع والمرتجع والتحصيل، فالتذكرة اللي ضاعت مش معروف كانت إيه («ضاعت»، مش «اتمسحت»).
   للمالك والمدير، قراية بس. الدفتر: ph.number_gaps. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const KINDS = { sale: ['S', 'البيع'], return: ['SR', 'المرتجع'] };
  let ui = null;
  let st = null;      // { res, rows, seq }
  let xlLib = null;

  const esc = (s) => ui.esc(s);
  const when = (t) => (t ? ui.when(t) : '—');
  const mine = () => { const w = ui && ui.win(); return !!w && w.getAttribute('data-kind') === 'gaps'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const pad = (n) => String(n).padStart(6, '0');
  const today = () => { const d = new Date(), p = (x) => (x < 10 ? '0' : '') + x; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  const yearOf = (t) => (t ? Number(String(ui.when(t)).slice(0, 4)) : 0);
  // العدد بالعربي: 1 «رقم واحد ناقص»، 2 «رقمين ناقصين»، 3-10 «3 أرقام ناقصة»، 11+ «11 رقم ناقص»
  const ar = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? n + ' ' + few : n + ' ' + many);
  const nums = (n) => ar(n, 'رقم واحد ناقص', 'رقمين ناقصين', 'أرقام ناقصة', 'رقم ناقص');

  // كل فجوة صف واحد بشكل واحد للنوعين
  function rows(r) {
    const out = [];
    (r.agza || []).forEach((g) => {
      const k = KINDS[g.kind] || ['?', g.kind], n = g.to - g.from + 1, base = k[0] + '-' + g.year + '-';
      out.push({
        kind: g.kind, label: k[1], year: g.year, n: n,
        missing: base + pad(g.from) + (n > 1 ? ' → ' + pad(g.to) : ''),
        before: g.before_no || (g.from === 1 ? 'أول السنة' : '—'), before_at: g.before_at,
        after: g.after_no || 'مفيش بعده', after_at: g.after_at,
        why: 'اتاخد رقم ومستنده مش في الدفتر'
      });
    });
    (r.pf || []).forEach((g) => {
      const n = g.to - g.from + 1;
      out.push({
        kind: 'pf', label: 'تذاكر فارما فلاي', year: yearOf(g.after_at || g.before_at), n: n,
        missing: String(g.from) + (n > 1 ? ' → ' + g.to : ''),
        before: String(g.from - 1), before_at: g.before_at, after: String(g.to + 1), after_at: g.after_at,
        why: 'ضاعت قبل الحفظ (غالبًا الكهربا قطعت)'
      });
    });
    return out;
  }

  function html() {
    return '<div class="gp">' +
      '<div class="ag-facts gp-facts" id="gpFacts"></div>' +
      '<div class="ms-filter gp-filter cd-noprint">' +
        '<label>النوع<select id="gpKind"><option value="all">الكل</option><option value="sale">البيع</option><option value="return">المرتجع</option>' +
          '<option value="pf">تذاكر فارما فلاي</option></select></label>' +
        '<label>السنة<select id="gpYear"><option value="all">كل السنين</option></select></label>' +
      '</div>' +
      '<p class="gp-ok" id="gpOk" hidden></p>' +
      '<div class="gp-grid sa-list"><table><thead><tr><th>النوع</th><th>الرقم الناقص</th><th>اللي قبله</th><th>وقته</th>' +
        '<th>اللي بعده</th><th>وقته</th><th>السبب</th></tr></thead><tbody></tbody></table></div>' +
      '<p class="gp-note ag-muted">أجزا بياخد رقم الفاتورة وقت الحفظ بس، فالبيعة اللي ماتحفظتش مابتسيبش رقم ناقص، وأجزا مابيمسحش فاتورة. ' +
        'فارما فلاي بيدّي رقم واحد للبيع والمرتجع والتحصيل، فالتذكرة اللي ضاعت مش معروف كانت بيع ولا مرتجع.</p>' +
      '<p id="gpMsg" class="it-msg" role="status"></p>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-act="print">طباعة</button>' +
        '<button type="button" class="it-btn" data-act="excel">اكسل</button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div></div>';
  }

  function facts(r) {
    const c = r.counts || {}, thisYear = Number(String(r.today || today()).slice(0, 4));
    const pfYear = (r.pf || []).filter((g) => yearOf(g.after_at || g.before_at) === thisYear).reduce((s, g) => s + g.to - g.from + 1, 0);
    const box = (title, n, okText, badText, sub) => '<div class="' + (n ? 'gp-bad' : 'gp-good') + '"><span>' + title + '</span><b>' +
      (n ? esc(badText) : '✓ ' + esc(okText)) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
    $q('#gpFacts').innerHTML =
      box('ترقيم البيع', Number(c.sale || 0), 'مفيش رقم ناقص', nums(Number(c.sale))) +
      box('ترقيم المرتجع', Number(c.return || 0), 'مفيش رقم ناقص', nums(Number(c.return))) +
      box('تذاكر فارما فلاي', Number(r.pf_missing || 0), 'مفيش تذكرة ضاعت',
        ar(Number(r.pf_missing), 'تذكرة واحدة ضاعت قبل الحفظ', 'تذكرتين ضاعوا قبل الحفظ', 'تذاكر ضاعت قبل الحفظ', 'تذكرة ضاعت قبل الحفظ'),
        r.pf_missing ? 'السنة دي ' + pfYear : '');
  }

  function view() {
    const k = $q('#gpKind').value, y = $q('#gpYear').value;
    return st.rows.filter((r) => (k === 'all' || r.kind === k) && (y === 'all' || String(r.year) === y));
  }

  function draw() {
    const list = view(), c = st.res.counts || {};
    $q('.gp-grid tbody').innerHTML = list.map((r) => '<tr data-kind="' + r.kind + '"><td>' + esc(r.label) + '</td>' +
      '<td class="gp-miss" dir="ltr">' + esc(r.missing) + (r.n > 1 ? ' <small dir="rtl">(' + ar(r.n, '', 'رقمين', 'أرقام', 'رقم') + ')</small>' : '') + '</td>' +
      '<td dir="ltr">' + esc(r.before) + '</td><td dir="ltr">' + esc(when(r.before_at)) + '</td>' +
      '<td dir="ltr">' + esc(r.after) + '</td><td dir="ltr">' + esc(when(r.after_at)) + '</td>' +
      '<td class="gp-why">' + esc(r.why) + '</td></tr>').join('') ||
      '<tr class="gp-empty"><td colspan="7">مفيش فجوات هنا</td></tr>';
    const clean = !Number(c.sale || 0) && !Number(c.return || 0);
    const ok = $q('#gpOk');
    ok.hidden = !clean;
    ok.textContent = clean ? '✓ ترقيم البيع والمرتجع في أجزا سليم: مفيش ولا رقم ناقص' : '';
  }

  function load() {
    const token = ++st.seq;
    $q('#gpMsg').textContent = 'بحسب…';
    $q('#gpMsg').className = 'it-msg';
    ui.call('/rpc/number_gaps', { method: 'POST', body: { p: {} } }).then((r) => {
      if (!mine() || token !== st.seq) return;
      st.res = r || {};
      st.rows = rows(st.res);
      const years = Array.from(new Set(st.rows.map((x) => x.year).filter(Boolean))).sort((a, b) => b - a);
      $q('#gpYear').innerHTML = '<option value="all">كل السنين</option>' + years.map((y) => '<option value="' + y + '">' + y + '</option>').join('');
      facts(st.res);
      draw();
      $q('#gpMsg').textContent = '';
    }).catch((e) => {
      if (e.message === '401' || !mine() || token !== st.seq) return;
      $q('#gpMsg').textContent = e.message;
      $q('#gpMsg').className = 'it-msg ag-err';
    });
  }

  function print() {
    const el = $q('.gp');
    document.body.classList.add('cd-printing');
    el.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); el.classList.remove('cd-print'); }
  }
  function loadXl() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!xlLib) {
      xlLib = new Promise((ok, no) => {
        const s = document.createElement('script');
        s.src = 'vendor/xlsx-0.20.3.full.min.js';
        s.onload = () => (window.XLSX ? ok(window.XLSX) : no(new Error('xlsx')));
        s.onerror = () => { xlLib = null; no(new Error('xlsx')); };
        document.head.appendChild(s);
      });
    }
    return xlLib;
  }
  function excel() {
    const aoa = [['النوع', 'الرقم الناقص', 'كام رقم', 'اللي قبله', 'وقته', 'اللي بعده', 'وقته', 'السبب']]
      .concat(view().map((r) => [r.label, r.missing, r.n, r.before, when(r.before_at), r.after, when(r.after_at), r.why]));
    const msg = $q('#gpMsg');
    msg.textContent = 'بجهز ملف اكسل…'; msg.className = 'it-msg';
    loadXl().then((X) => {
      const wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'فجوات الترقيم');
      X.writeFile(wb, 'فجوات الترقيم ' + today() + '.xlsx');
      msg.textContent = 'الملف نزل فى التنزيلات'; msg.className = 'it-msg ag-ok';
    }).catch(() => { msg.textContent = 'ملف اكسل مااتعملش'; msg.className = 'it-msg ag-err'; });
  }

  function open(u) {
    ui = u;
    st = { res: null, rows: [], seq: 0 };
    const role = (u.session && u.session.role) || '';
    if (!/^(owner|manager)$/.test(role)) {
      u.openWindow('فجوات الترقيم', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير</p><p>دورك (' + u.esc(role) + ') مايفتحهاش.</p></div>', 'gaps-denied');
      return;
    }
    u.openWindow('فجوات الترقيم', html(), 'gaps');
    const body = u.body();
    body.addEventListener('change', () => { if (mine() && st.res) draw(); });
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || !mine()) return;
      const a = b.getAttribute('data-act');
      if (a === 'print') print(); else if (a === 'excel') excel(); else ui.closeWindow();
    });
    load();
  }
  window.AgzaScreens.gaps = open;
})();
