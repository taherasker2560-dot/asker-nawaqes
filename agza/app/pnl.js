/* أجزا (2026-12-08): «حساب المكسب والخسارة» (Shift+Ctrl+F8) من قايمة «تقارير» زي فارما فلاي: من تاريخ وساعة لتاريخ وساعة، والنتيجة
   بكلام تقرير فارما فلاي «تقرير الأرباح والخسائر من … - …» (اتراجع على فارما فلاي نفسه):
   المبيعات بالنوع (نقدية، توصيل طلبات، أجلة: القيمة والخصم والصافي ونسبهم)، المشتريات (غير المسددة والمسددة بوقت إدخال الفاتورة)،
   المخزون أول الفترة وآخرها والفرق، المصروفات والإيرادات بالبند، و«صافي الدخل» = صافي المبيعات − المشتريات + فرق المخزون
   − المصروفات + الإيرادات. السحب والتمويل من صاحب المنشأة بره الدخل، بيبانوا في اللينك.
   المخزون على قانون التكلفة (آخر فاتورة شرا)، والاختيار التاني «متوسط تكلفة التشغيلات» لما صاحب الصيدلية يختاره: الشاشة بتقول
   الأساس اللي شغال، وبتفتح على القانون تاني. للمالك والمدير، قراية بس. الدفتر: ph.report_pnl. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const BASIS = { law: 'آخر فاتورة شرا (قانون التكلفة)', batch: 'متوسط تكلفة التشغيلات' };
  let ui = null;
  let seq = 0;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const monthStart = () => today().slice(0, 8) + '01';
  const dmy = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (s || ''); };
  const mine = () => { const w = ui && ui.win(); return !!w && w.getAttribute('data-kind') === 'pnl'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const num = (n, cls) => '<td class="num' + (cls ? ' ' + cls : '') + '" dir="ltr">' + money(n) + '</td>';
  const line = (label, n, cls) => '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + label + '</td>' + num(n) + '</tr>';

  function html() {
    return '<div class="pl">' +
      '<div class="rp-box rp-dates timed cd-noprint">' +
        '<label>التاريخ من<input type="date" id="plFrom" value="' + monthStart() + '"></label><label>الوقت من<input type="time" id="plFromT" value="00:00"></label>' +
        '<label>التاريخ الى<input type="date" id="plTo" value="' + today() + '"></label><label>الوقت الى<input type="time" id="plToT" value="23:59"></label></div>' +
      '<div class="pl-basis cd-noprint" role="radiogroup" aria-label="تكلفة المخزون"><span>تكلفة المخزون على</span>' +
        Object.keys(BASIS).map((k, i) => '<label><input type="radio" name="plBasis" value="' + k + '"' + (i ? '' : ' checked') + '>' + BASIS[k] + '</label>').join('') + '</div>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-act="run">احسب <kbd>Enter</kbd></button><span id="plPeriod" class="ag-muted"></span></div>' +
      '<div id="plOut"></div>' +
      '<p id="plMsg" class="it-msg" role="status"></p>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-act="print">طباعة</button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div></div>';
  }

  function render(r) {
    const s = r.sales || {}, t = s.total || {}, pu = r.purchases || {}, sk = r.stock || {}, ex = r.expenses || {}, rv = r.revenues || {}, ow = r.owner || {};
    const inc = Number(r.income || 0);
    // الكلام زي تقرير فارما فلاي «تقرير الأرباح والخسائر من … - …» حرف بحرف
    const box = (title, rows, head) => '<section class="pl-box"><h3>' + title + '</h3><table class="pl-t">' + (head || '') + '<tbody>' + rows + '</tbody></table></section>';
    const list = (x, empty) => (x.rows || []).length ? x.rows.map((g) => line(esc(g.name), g.total)).join('') : '<tr><td class="ag-muted" colspan="2">' + empty + '</td></tr>';
    const grid = '<thead><tr><th>البيان</th><th class="num">القيمة</th></tr></thead>';
    $q('#plOut').innerHTML =
      '<p class="pl-title">تقرير الأرباح والخسائر من <b dir="ltr">' + esc(dmy(r.from)) + ' ' + esc(r.from_time) + '</b> - <b dir="ltr">' + esc(dmy(r.to)) + ' ' + esc(r.to_time) + '</b>' +
        ' · المخزون على: <b>' + esc(BASIS[r.basis] || r.basis) + '</b></p>' +
      '<section class="pl-box pl-sales"><h3>المبيعات</h3><div class="pl-scroll"><table class="pl-t"><thead><tr><th>نوع البيع</th><th class="num">القيمة</th><th class="num">الخصم</th>' +
        '<th class="num">الصافى</th><th class="num">الخصم %</th><th class="num">نوع البيع %</th></tr></thead><tbody>' +
        (s.rows || []).map((x) => '<tr><td>' + esc(x.label) + '</td>' + num(x.value) + num(x.discount) + num(x.net) +
          '<td class="num" dir="ltr">' + pct(x.disc_pct) + '</td><td class="num" dir="ltr">' + pct(x.share) + '</td></tr>').join('') +
        '<tr class="pl-sum"><td>المجموع</td>' + num(t.value) + num(t.discount) + num(t.net) + '<td class="num" dir="ltr">' + pct(t.disc_pct) + '</td><td class="num" dir="ltr">' + pct(100) + '</td></tr>' +
      '</tbody></table></div></section>' +
      '<div class="pl-grid">' +
        box('المشتريات', line('مشتريات غير مسددة', pu.unpaid) + line('مشتريات مسددة نقدى او بشيك', pu.paid) + line('خصم اضافى', pu.extra_discount) + line('المجموع', pu.total, 'pl-sum')) +
        box('المخزون', line('قيمة المخزون عند بداية الفترة', sk.begin) + line('قيمة المخزون عند نهاية الفترة', sk.end) + line('فرق المخزون', sk.diff, 'pl-sum')) +
        box('المصروفات', list(ex, 'مفيش مصروفات') + line('مجموع المصروفات', ex.total, 'pl-sum'), grid) +
        box('الايرادات', list(rv, 'مفيش ايرادات') + line('مجموع الايرادات', rv.total, 'pl-sum'), grid) +
      '</div>' +
      (Number(r.off_pnl) > 0 ? '<p class="ag-muted pl-off">بنود مش داخلة في الحساب (موقوفة أو من غير «حساب ربح وخسارة» في «تعريف المجالات»): ' + Number(r.off_pnl) + '</p>' : '') +
      '<div class="pl-result ' + (inc < 0 ? 'loss' : 'gain') + '"><span>الدخل (' + (inc < 0 ? 'خسارة' : 'مكسب') + ')</span><strong dir="ltr">' + money(inc) + '</strong>' +
        '<small>صافى المبيعات − المشتريات + فرق المخزون − المصروفات + الايرادات</small></div>' +
      '<p class="pl-owner"><button type="button" class="sa-link" data-act="owner">سحب او تمويل من صاحب المنشأة</button>: سحب <b dir="ltr">' + money(ow.out) + '</b> · تمويل <b dir="ltr">' +
        money(ow.in) + '</b> <span class="ag-muted">(بره الدخل)</span></p>' +
      '<div class="pl-ownrows" hidden><table class="cd-rtable"><thead><tr><th>اليوم</th><th>الوقت</th><th>العملية</th><th class="num">المبلغ</th><th>الحساب</th><th>ملاحظات</th></tr></thead><tbody>' +
        ((ow.rows || []).length ? ow.rows.map((x) => '<tr><td dir="ltr">' + esc(dmy(x.day)) + '</td><td dir="ltr">' + esc(x.time) + '</td><td>' + esc(x.kind) + '</td>' + num(x.amount) +
          '<td dir="auto">' + esc(x.account) + '</td><td dir="auto">' + esc(x.note || '') + '</td></tr>').join('') : '<tr><td colspan="6" class="ag-muted">مفيش سحب ولا تمويل في الفترة دي</td></tr>') +
      '</tbody></table></div>';
  }

  function run() {
    const my = ++seq;
    const basis = (ui.body().querySelector('input[name="plBasis"]:checked') || {}).value || 'law';
    const msg = $q('#plMsg');
    msg.textContent = 'بحسب… (قيمة المخزون أول الفترة وآخرها بتاخد ثواني)';
    msg.className = 'it-msg';
    ui.call('/rpc/report_pnl', { method: 'POST', body: { p: { from: $q('#plFrom').value, to: $q('#plTo').value, from_time: $q('#plFromT').value, to_time: $q('#plToT').value, basis } } })
      .then((r) => {
        if (!mine() || my !== seq) return;
        render(r || {});
        msg.textContent = '';
      }).catch((e) => {
        if (e.message === '401' || !mine() || my !== seq) return;
        msg.textContent = e.message;
        msg.className = 'it-msg ag-err';
      });
  }

  function print() {
    // لسه بيحسب: الورقة كانت بتطلع فاضية أو بأرقام الفترة اللي قبلها
    const msg = $q('#plMsg');
    if (/بحسب…/.test(msg.textContent)) { msg.textContent = 'لسه بحسب… استنى ثانية وبعدين اطبع'; return; }
    const el = $q('.pl');
    document.body.classList.add('cd-printing');
    el.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); el.classList.remove('cd-print'); }
  }

  function open(u) {
    ui = u;
    const role = (u.session && u.session.role) || '';
    if (!/^(owner|manager)$/.test(role)) {
      u.openWindow('حساب المكسب والخسارة', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير</p><p>دورك (' + u.esc(({ owner: 'المالك', manager: 'مشرف', pharmacist: 'صيدلى', cashier: 'كاشير' })[role] || role) + ') مايفتحهاش.</p></div>', 'pnl-denied');
      return;
    }
    u.openWindow('حساب المكسب والخسارة', html(), 'pnl');
    const body = u.body();
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || !mine()) return;
      const a = b.getAttribute('data-act');
      if (a === 'run') run();
      else if (a === 'print') print();
      else if (a === 'owner') { const x = $q('.pl-ownrows'); if (x) x.hidden = !x.hidden; }
      else ui.closeWindow();
    });
    body.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches && e.target.matches('input')) { e.preventDefault(); run(); }
    });
    $q('#plFrom').focus();
    // زي فارما فلاي: من أول الفترة المالية لحد دلوقتي، والحساب على طول. مفيش فترات = أول الشهر
    const dates = () => ['#plFrom', '#plFromT', '#plTo', '#plToT'].map((x) => { const e = $q(x) || {}; return e.value + (e.validity && e.validity.badInput ? '?' : ''); }).join('|'), first = dates();
    ui.call('/rpc/fiscal_period_now', { method: 'POST', body: {} }).then((f) => {
      if (!mine() || !f || !f.day || dates() !== first) return;   // تاريخ اتكتب قبل ما الفترة المالية توصل: بيفضل
      $q('#plFrom').value = f.day; $q('#plFromT').value = f.time || '00:00';
      $q('#plTo').value = today(); $q('#plToT').value = '23:59';
      $q('#plPeriod').innerHTML = 'من أول الفترة المالية <b dir="ltr">' + esc(dmy(f.day)) + '</b>';
      run();
    }).catch(() => { /* دفتر قديم من غير الفترات: أول الشهر */ });
  }
  window.AgzaScreens.pnl = open;
})();
