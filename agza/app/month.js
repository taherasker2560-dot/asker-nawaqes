/* أجزا، المرحلة 3 (2026-12-07): «نتيجة المبيعات الشهرية» (Ctrl+G): نتيجة حيطة زي فارما فلاي: مربع لكل يوم (الأسبوع من السبت)
   فيه مبيعاته، وتحت مجموع الشهر ومتوسط اليوم، و«طباعة». «مبلغ المبيعات» = الفواتير ناقص المرتجعات بيوم الصيدلية (طابقت أيام شاشة
   فارما فلاي). المتوسط = المجموع ÷ الأيام اللي فيها حركة. اختيارات «نوع العرض» و«نوع البيع» التانية في فارما فلاي ماتشافتش: اللي هنا
   «عدد المبيعات» و«المبيعات النقدية / الآجــلة» و«ساعات البيع» (12-09). و«مبيعات التوصيـل» (#674: فواتير التوصيل). للمالك والمدير، قراية بس. الدفتر: ph.month_sales. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const WEEK = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
  let ui = null;
  let st = null;      // { res, seq }

  const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const count = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 1 });
  const mine = () => { const w = ui && ui.win(); return !!w && w.getAttribute('data-kind') === 'month'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const options = (list, sel) => list.map((o) => '<option value="' + o[0] + '"' + (String(o[0]) === String(sel) ? ' selected' : '') + '>' + o[1] + '</option>').join('');

  function html() {
    return '<div class="ms">' +
      '<div class="ms-filter">' +
        '<label>شهر<select id="msMonth">' + options(MONTHS.map((m, i) => [i + 1, m])) + '</select></label>' +
        '<label>سنة<select id="msYear"></select></label>' +
        '<label>نوع العرض<select id="msShow">' + options([['amount', 'مبلغ المبيعات'], ['n', 'عدد المبيعات'], ['hours', 'ساعات البيع']]) + '</select></label>' +
        '<label>نوع البيع<select id="msKind">' + options([['all', 'كل انواع المبيعات'], ['cash', 'المبيعات النقدية'], ['delivery', 'مبيعات التوصيـل'], ['credit', 'المبيعات الآجــلة']]) + '</select></label>' +
      '</div>' +
      '<p class="ms-title" id="msTitle"></p>' +
      '<div class="ms-grid" id="msWeek">' + WEEK.map((d) => '<div class="ms-week">' + d + '</div>').join('') + '</div>' +
      '<div class="ms-grid ms-days" id="msDays"></div>' +
      '<div class="ms-hours" id="msHours" hidden></div>' +
      '<div class="ms-sum">' +
        '<p class="ms-total"><span>المجموع</span><b id="msTotal" dir="ltr"></b></p>' +
        '<p><span id="msAvgLabel">متوسط المبيعات اليومية</span><b id="msAvg" dir="ltr"></b></p>' +
      '</div>' +
      '<p id="msMsg" class="it-msg" role="status"></p>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-act="print">طباعة</button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div></div>';
  }

  // «ساعات البيع» (زي فارما فلاي): مبيعات الشهر بساعة البيع، مربع لكل ساعة فيه المبلغ وعدد الفواتير، والساعة الأكتر متعلّمة
  const hourName = (h) => (h % 12 || 12) + (h < 12 ? ' ص' : ' م');
  function renderHours() {
    const r = st.res, by = {};
    (r.hours || []).forEach((x) => { by[x.h] = x; });
    const best = (r.hours || []).reduce((a, x) => (a && Number(a.amount) >= Number(x.amount) ? a : x), null);
    let cells = '';
    for (let h = 0; h < 24; h++) {
      const x = by[h];
      cells += '<div class="ms-hour' + (x ? '' : ' empty') + (best && x === best ? ' best' : '') + '" data-h="' + h + '"><span>' + hourName(h) + '</span>' +
        '<b dir="ltr">' + (x ? money(x.amount).replace(/\.\d+$/, (c) => '<i>' + c + '</i>') : '') + '</b><small>' + (x ? count(x.n) + ' فاتورة' : '') + '</small></div>';
    }
    $q('#msHours').innerHTML = cells;
    $q('#msTotal').textContent = money(r.total);
    $q('#msAvgLabel').textContent = 'أكتر ساعة بيع' + (best ? ' (' + hourName(best.h) + ')' : '');
    $q('#msAvg').textContent = best ? money(best.amount) : '';
  }

  function render() {
    const r = st.res, show = $q('#msShow').value, byN = show === 'n', hours = show === 'hours';
    $q('#msWeek').hidden = hours; $q('#msDays').hidden = hours; $q('#msHours').hidden = !hours;
    $q('#msTitle').textContent = MONTHS[r.month - 1] + ' ' + r.year + ' · ' + $q('#msShow').selectedOptions[0].textContent + ' · ' + $q('#msKind').selectedOptions[0].textContent;
    if (hours) { renderHours(); return; }
    const fmt = byN ? count : money;
    const days = {};
    (r.days || []).forEach((d) => { days[d.d] = d; });
    // خانة أول الشهر: السبت أول عمود (getUTCDay: الأحد 0 … السبت 6)
    const lead = (new Date(Date.UTC(r.year, r.month - 1, 1)).getUTCDay() + 1) % 7;
    const last = new Date(Date.UTC(r.year, r.month, 0)).getUTCDate();
    const today = String(r.today || '');
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<div class="ms-blank"></div>';
    for (let d = 1; d <= last; d++) {
      const x = days[d];
      const iso = r.year + '-' + String(r.month).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      // القروش في <i>: الموبايل بيخبيها عشان الرقم يفضل جوه خانته (المجموع تحت كامل)
      cells += '<div class="ms-day' + (iso === today ? ' today' : '') + '" data-d="' + d + '"><span>' + d + '</span>' +
        '<b dir="ltr">' + (x ? fmt(x[show]).replace(/\.\d+$/, (c) => '<i>' + c + '</i>') : '') + '</b></div>';
    }
    $q('#msDays').innerHTML = cells;
    const total = byN ? r.n : r.total;
    $q('#msTotal').textContent = fmt(total);
    $q('#msAvgLabel').textContent = byN ? 'متوسط عدد الفواتير في اليوم' : 'متوسط المبيعات اليومية';
    $q('#msAvg').textContent = fmt(r.active_days ? total / r.active_days : 0);
  }

  function load(first) {
    const token = ++st.seq;
    const body = { p_kind: $q('#msKind').value };
    if (!first) { body.p_year = Number($q('#msYear').value); body.p_month = Number($q('#msMonth').value); }
    $q('#msMsg').textContent = 'بحسب…';
    $q('#msMsg').className = 'it-msg';
    ui.call('/rpc/month_sales', { method: 'POST', body: body }).then((r) => {
      if (!mine() || token !== st.seq) return;
      st.res = r;
      const now = Number(String(r.today).slice(0, 4)), years = [];
      for (let y = now; y >= Math.min(r.first_year, r.year); y--) years.push([y, y]);
      $q('#msYear').innerHTML = options(years, r.year);
      $q('#msMonth').value = String(r.month);
      render();
      $q('#msMsg').textContent = (r.days || []).length ? '' : 'مفيش مبيعات في الشهر ده';
    }).catch((e) => {
      if (e.message === '401' || !mine() || token !== st.seq) return;
      $q('#msMsg').textContent = e.message;
      $q('#msMsg').className = 'it-msg ag-err';
    });
  }

  function print() {
    // لسه بيحسب: الورقة كانت بتطلع فاضية أو بأرقام الفترة اللي قبلها
    const msg = $q('#msMsg');
    if (/بحسب…/.test(msg.textContent)) { msg.textContent = 'لسه بحسب… استنى ثانية وبعدين اطبع'; return; }
    const el = $q('.ms');
    document.body.classList.add('cd-printing');
    el.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); el.classList.remove('cd-print'); }
  }

  function open(u) {
    ui = u;
    st = { res: null, seq: 0 };
    const role = (u.session && u.session.role) || '';
    if (!/^(owner|manager)$/.test(role)) {
      u.openWindow('نتيجة المبيعات الشهرية', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير</p><p>دورك (' + u.esc(u.roleName(role)) + ') مايفتحهاش.</p></div>', 'month-denied');
      return;
    }
    u.openWindow('نتيجة المبيعات الشهرية', html(), 'month');
    const body = u.body();
    body.addEventListener('change', (e) => {
      if (!mine() || !st.res) return;
      if (e.target.id === 'msShow') render(); else load(false);
    });
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || !mine()) return;
      if (b.getAttribute('data-act') === 'print') print(); else ui.closeWindow();
    });
    load(true);
  }
  window.AgzaScreens.month = open;
})();
