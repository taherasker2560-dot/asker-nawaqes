/* 2026-12-09 زي فارما فلاي (frmPOSMonitor): الفواتير من الأقدم للأحدث، وأعمدة خصم الفاتورة ونسبته وخصم الأصناف والنسبة الكلية والبائع
   والمذكرة، والسطور «علب : وحدات» وخصم الصنف % والسعر بعد الخصم، وأزرار «طباعة فاتورة» و«طباعة ايصال» و«طباعة تقرير مبيعات فترة».
   أجزا، المرحلة 3 (2026-12-07): شاشة «متابعة المبيعات» (Ctrl+M): فواتير البيع والمرتجعات في فترة، بفلتر النوع (نقدي / آجل / مرتجع) والعميل
   والصنف ورقم الفاتورة، وإجمالي اللي طابق الفلتر، وسطور الفاتورة المعلّمة تحتها. قراية بس: مفيش حاجة بتتكتب في الدفتر.
   من وصف فارما فلاي في PHARMAFLY_MAP.md («الفواتير وسطورها، مع فلتر بالصنف أو العميل أو النوع»): صورة الشاشة الحقيقية لسه ماتشافتش،
   فشكل الخانات تقريبي لحد ما تتقارن. للمالك والمدير والصيدلي بس (الدفتر بيرفض غيرهم). الدفتر: ph.sales_follow و ph.sale_follow_detail. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  var M = window.AgzaMedia;   // 🎤 وصور الأصناف (media.js)
  var MAX = 2000;      // زي فارما فلاي: من الأقدم للأحدث ومن غير حد تقريبًا (الدفتر لحد 5000)
  var KINDS = [['all', 'الكل'], ['cash', 'نقدي'], ['credit', 'آجل'], ['open', 'نقدية غير مسددة'], ['delivery', 'توصيل الطلبات'], ['wholesale', 'مبيعات الجملة'], ['return', 'مرتجع']];
  var ui = null;       // الـ ui اللي agza.js فتح بيه الشباك
  var st = null;       // حالة الشباك المفتوح

  function esc(s) { return ui.esc(s); }
  function digits(s) { return String(s == null ? '' : s).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }); }
  function clean(s) { return digits(s).replace(/[,()*"\\%_]/g, '').trim(); }       // اللي بيبوّظ فلتر PostgREST أو LIKE
  function money(n) { return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  // الكمية زي فارما فلاي: «علب : وحدات» للصنف اللي ليه أجزاء، والعلب بس للي جزء واحد
  function qtyText(units, parts) {
    var u = Number(units || 0), p = Number(parts || 1), neg = u < 0;
    u = Math.abs(u);
    if (p <= 1) return (neg ? '-' : '') + String(Math.round(u * 100) / 100);
    var packs = Math.floor(u / p + 1e-9), rem = Math.round((u - packs * p) * 100) / 100;
    return (neg ? '-' : '') + packs + ' : ' + rem;
  }
  function pct(part, base) { return Number(base) ? (Number(part || 0) / Number(base) * 100).toFixed(2) + '%' : '0.00%'; }
  function expiryText(d) { var m = /^(\d{4})-(\d{2})/.exec(d || ''); return m ? m[2] + '/' + m[1] : '—'; }
  function $q(id) { var b = ui.body(); return b ? b.querySelector('#' + id) : null; }
  function msg(t, bad) { var m = $q('sfMsg'); if (m) { m.textContent = t || ''; m.className = 'it-msg' + (bad ? ' ag-err' : ''); } }
  function fail(e) { if (e && e.message !== '401') msg((e && e.message) || String(e), true); }
  // التوصيل (فارما فلاي «توصيل الطلبات»): واللي لسه مع المندوب لحد «اتمام التوصيل»
  function kindLabel(r) {
    return r.kind === 'return' ? 'مرتجع' : Number(r.on_credit) > 0 ? 'آجل' : r.delivery ? (Number(r.deliv_left) > 0 ? 'توصيل (مع المندوب)' : 'توصيل') : Number(r.open_left) > 0 ? 'غير مسددة' : 'نقدي';
  }

  function html() {
    return '<div class="sf">' +
      '<div class="sf-filter">' +
        '<label>من<input type="date" id="sfFrom"></label>' +
        '<label>إلى<input type="date" id="sfTo"></label>' +
        '<label>النوع<select id="sfKind">' + KINDS.map(function (k) { return '<option value="' + k[0] + '">' + k[1] + '</option>'; }).join('') + '</select></label>' +
        '<div class="mic-row sf-wide"><label>العميل<input id="sfCust" type="search" autocomplete="off" placeholder="كود أو اسم أو تليفون"></label>' + M.mic('#sfCust', 'قول اسم العميل') + '</div>' +
        '<div class="mic-row sf-wide"><label>الصنف<input id="sfItem" type="search" autocomplete="off" placeholder="كود أو اسم أو باركود"></label>' + M.mic('#sfItem', 'قول اسم الصنف') + '</div>' +
        '<label>رقم الفاتورة<input id="sfNo" type="search" autocomplete="off" dir="ltr"></label>' +
        '<button type="button" class="it-btn" data-act="go">بحث <kbd>[F2]</kbd></button>' +
      '</div>' +
      '<div id="sfPick" class="sf-pick hidden" role="listbox"></div>' +
      '<p id="sfSum" class="sf-sum" role="status"></p>' +
      '<div class="sf-main">' +
        '<div class="sf-listwrap"><table class="sf-grid"><thead><tr><th>النوع</th><th>الرقم</th><th>الوقت</th><th>العميل</th><th>الإجمالي</th><th>المدفوع</th><th>الآجل</th>' +
          '<th>خصم الفاتورة</th><th>نسبة الخصم</th><th>خصم الأصناف</th><th>النسبة الكلية</th><th>البائع</th><th>المذكرة</th></tr></thead>' +
          '<tbody id="sfRows"></tbody></table></div>' +
        '<div id="sfDetail" class="sf-detail"><p class="ag-muted">اختار فاتورة من القايمة تشوف سطورها.</p></div>' +
      '</div>' +
      '<p id="sfMsg" class="it-msg" role="status"></p>' +
      '<div class="it-bottom">' +
        '<button type="button" class="it-btn" data-act="today">النهارده</button>' +
        '<button type="button" class="it-btn it-soft" data-act="pinv">طباعة فاتورة</button>' +
        '<button type="button" class="it-btn it-soft" data-act="prc">طباعة ايصال</button>' +
        '<button type="button" class="it-btn it-soft" data-act="prep">طباعة تقرير مبيعات فترة</button>' +
        '<button type="button" class="it-btn it-soft" data-act="pitems">تقرير الفترة بالأصناف</button>' +
        '<span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button>' +
      '</div></div>';
  }

  // ------------------------------------------------------------------ البحث
  function runSearch() {
    var f = st.f, token = ++st.seq;
    f.from = $q('sfFrom').value || null; f.to = $q('sfTo').value || null; f.kind = $q('sfKind').value; f.no = clean($q('sfNo').value);
    msg('بدوّر…');
    var p = { from: f.from, to: f.to, kind: f.kind, customer_id: f.cust ? f.cust.id : null, item_id: f.item ? f.item.id : null, boy_id: f.boy ? f.boy.id : null, employee_id: f.emp ? f.emp.id : null, q: f.no || null, limit: MAX };
    return ui.call('/rpc/sales_follow', { method: 'POST', body: { p: p } }).then(function (r) {
      if (token !== st.seq) return;
      st.last = p;   // فلتر اللي باين على الشاشة (التقرير بالأصناف بيطلع بيه)
      // الصفوف من الأقدم للأحدث (زي فارما فلاي)، والمعلّم آخر واحد: أحدث فاتورة
      st.res = r; st.rows = r.rows || []; st.sel = st.rows.length - 1;
      // تاريخ اتغيّر بإيده والبحث شغال: بيفضل (كان بيرجع للقديم أول ما النتيجة توصل)
      // (نص تاريخ مكتوب قيمته فاضية زي الخانة الفاضية: badInput هي اللي بتفرّق)
      [['sfFrom', p.from, r.from], ['sfTo', p.to, r.to]].forEach(function (x) { var d = $q(x[0]); if ((d.value || null) === x[1] && !d.validity.badInput) d.value = x[2]; });
      renderSummary(); renderRows(); showSel();
      msg(st.rows.length ? '' : 'مفيش فواتير بالفلتر ده في الفترة دي');
      loadDetail(true);
    }).catch(function (e) { if (token === st.seq) fail(e); });
  }
  function renderSummary() {
    var r = st.res, parts = ['عدد الفواتير ' + r.sales_n, 'المبيعات ' + money(r.sales_total)];
    if (st.f.boy) parts.unshift('المندوب ' + st.f.boy.name);   // من «كروت مندوبين توصيل الطلبات ← متابعة المبيعات»
    if (st.f.emp) parts.unshift('الموظف ' + st.f.emp.name);   // من «كروت الموظفين ← متابعة المبيعات» (رقم التعريف)
    if (Number(r.on_credit)) parts.push('منها آجل ' + money(r.on_credit));
    if (Number(r.open_left)) parts.push('نقدية لسه ماتسددتش ' + money(r.open_left));
    if (Number(r.deliv_left)) parts.push('توصيل لسه مع المندوبين ' + money(r.deliv_left));
    if (Number(r.returns_n)) parts.push('المرتجعات ' + r.returns_n + ' بقيمة ' + money(r.returns_total));
    parts.push('الصافي ' + money(Number(r.sales_total) - Number(r.returns_total)));
    if (Number(r.n) > st.rows.length) parts.push('معروض أحدث ' + st.rows.length + ' من ' + r.n + ': ضيّق الفلتر');
    $q('sfSum').textContent = parts.join(' · ');
  }
  // عمود الوقت على قد الفترة عشان «الآجل» يفضل باين: يوم واحد = الساعة بس (التاريخ فوق في «من/إلى»)، فترة = شهر-يوم والساعة، من سنة لسنة = كامل
  function rowWhen(t) {
    var s = ui.when(t), r = st.res || {};
    if (r.from === r.to) return s.slice(11);
    return String(r.from).slice(0, 4) === String(r.to).slice(0, 4) ? s.slice(5) : s;
  }
  function renderRows() {
    $q('sfRows').innerHTML = st.rows.map(function (r, i) {
      var ret = r.kind === 'return';
      // زي فارما فلاي: خصم الفاتورة ونسبته من قبل الخصم، وخصم الأصناف (العروض)، والنسبة الكلية = (الخصمين) ÷ (قبل الخصم + خصم الأصناف)
      var sub = Number(r.subtotal != null ? r.subtotal : r.total), disc = Number(r.discount || 0), items = Number(r.items_discount || 0);
      var extra = ret ? '<td>—</td><td>—</td><td>—</td><td>—</td>' :
        '<td dir="ltr">' + money(disc) + '</td><td dir="ltr">' + pct(disc, sub) + '</td><td dir="ltr">' + money(items) + '</td><td dir="ltr">' + pct(disc + items, sub + items) + '</td>';
      return '<tr data-i="' + i + '" class="' + (i === st.sel ? 'sel' : '') + (ret ? ' ret' : '') + '">' +
        '<td>' + esc(kindLabel(r)) + '</td><td dir="ltr">' + esc(r.no) + '</td><td dir="ltr">' + esc(rowWhen(r.at)) + '</td><td>' + esc(r.customer || r.open_name || '—') +
          (r.boy ? ' <small class="sf-boy">' + esc(r.boy) + '</small>' : '') + '</td>' +
        '<td dir="ltr">' + (ret ? '−' : '') + money(r.total) + '</td><td dir="ltr">' + (ret ? '—' : money(r.paid)) + '</td><td dir="ltr">' + (ret ? '—' : Number(r.on_credit) ? money(r.on_credit) :
          Number(r.open_left) > 0 ? '<span class="sf-open" title="باقي على العملية">' + money(r.open_left) + '</span>' :
          Number(r.deliv_left) > 0 ? '<span class="sf-open" title="مع المندوب لحد «اتمام التوصيل»">' + money(r.deliv_left) + '</span>' : '—') + '</td>' +
        extra + '<td>' + (r.emp ? esc(r.emp) + ' <small class="sf-boy" title="المستخدم">' + esc(r.by_name || '') + '</small>' : esc(r.by_name || '')) + '</td><td class="sf-memo" title="' + esc(r.note || '') + '">' + esc(r.note || '') + '</td></tr>';
    }).join('');
  }
  function showSel() {
    var tr = st.sel >= 0 ? $q('sfRows').children[st.sel] : null;
    if (tr && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' });
  }
  function moveSel(d) {
    if (!st.rows.length) return;
    var was = st.sel;
    st.sel = Math.max(0, Math.min(st.rows.length - 1, (st.sel < 0 ? 0 : st.sel + d)));
    if (st.sel === was) return;                                          // أول / آخر صف: مفيش حاجة تتحمّل تاني
    Array.prototype.forEach.call($q('sfRows').children, function (tr, i) { tr.classList.toggle('sel', i === st.sel); });
    showSel();
    loadDetail(false);
  }

  // ------------------------------------------------------------------ سطور الفاتورة
  function loadDetail(now) {
    var row = st.sel >= 0 ? st.rows[st.sel] : null, token = ++st.dseq;
    clearTimeout(st.dtimer);
    if (!row) { st.detail = null; $q('sfDetail').innerHTML = '<p class="ag-muted">اختار فاتورة من القايمة تشوف سطورها.</p>'; return; }
    var go = function () {
      ui.call('/rpc/sale_follow_detail', { method: 'POST', body: { p_kind: row.kind, p_id: row.id } }).then(function (d) {
        if (token === st.dseq) renderDetail(d);
      }).catch(function (e) { if (token === st.dseq) fail(e); });
    };
    if (now) go(); else st.dtimer = setTimeout(go, 120);       // الأسهم السريعة: آخر صف بس هو اللي بيتحمّل
  }
  function renderDetail(d) {
    var box = $q('sfDetail');
    st.detail = d || null;
    if (!d) { box.innerHTML = '<p class="ag-muted">الفاتورة دي مش موجودة.</p>'; return; }
    var ret = d.kind === 'return';
    var meta = ['الوقت <bdi dir="ltr">' + esc(ui.when(d.at)) + '</bdi>', 'يوم الصيدلية <bdi dir="ltr">' + esc(d.day) + '</bdi>',
      'العميل ' + esc(d.customer || '—'), 'الكاشير ' + esc(d.by || '—')];
    if (ret) { meta.push(d.refund === 'credit' ? 'رجّعت على حساب العميل' : 'رجّعت كاش'); if (d.sale_no) meta.push('فاتورة البيع <bdi dir="ltr">' + esc(d.sale_no) + '</bdi>'); }
    else if (d.rx_patient) meta.push('روشتة: ' + esc(d.rx_patient) + (d.rx_doctor ? ' / د. ' + esc(d.rx_doctor) : ''));
    if (!ret && d.open_kind && d.open_kind !== 'delivery') meta.push(d.open_kind === 'cashier' ? 'بيعة للكاشير' : 'محفوظة باسم «' + esc(d.open_name || '') + '»');
    // التوصيل: المندوب والعنوان، واتسلم إمتى
    if (!ret && d.delivery) {
      meta.push('توصيل' + (d.boy ? ': المندوب ' + esc(d.boy) : ''));
      if (d.address) meta.push(esc(d.address) + (d.phone ? ' · <bdi dir="ltr">' + esc(d.phone) + '</bdi>' : ''));
      if (d.open_kind === 'delivery') meta.push(d.delivered_at ? 'اتسلم <bdi dir="ltr">' + esc(ui.when(d.delivered_at)) + '</bdi>' : 'لسه مع المندوب');
    }
    // زي فارما فلاي: سعر العلبة قبل الخصم، خصم الصنف %، والسعر بعد الخصم (السعر المتخزن على السطر بعد العرض)
    var lines = (d.lines || []).map(function (l, i) {
      var after = l.unit_price == null ? null : l.pack_price != null ? Number(l.pack_price) : Number(l.unit_price) * Number(l.pack_parts || 1), off = Number(l.offer_pct || 0);
      var list = after == null ? null : (off > 0 && off < 100 ? after / (1 - off / 100) : after);
      var ar = l.name_ar && l.name_ar !== l.name_en ? '<small>' + esc(l.name_ar) + '</small>' : '';
      return '<tr class="' + (l.content_of ? 'sub' : '') + '"><td>' + (i + 1) + '</td><td dir="ltr">' + esc(l.item_id) + '</td><td>' + M.pic(l.item_id) + '<span>' + esc(l.name_en) + '</span>' + ar +
        (l.content_of ? '<em>محتوى كارت</em>' : '') + '</td><td dir="ltr">' + esc(qtyText(l.qty_units, l.pack_parts)) + '</td>' +
        '<td dir="ltr">' + (list == null ? '—' : money(list)) + '</td><td dir="ltr">' + (after == null ? '—' : off.toFixed(2) + '%') + '</td>' +
        '<td dir="ltr">' + (after == null ? '—' : money(after)) + '</td><td dir="ltr">' + esc(expiryText(l.expiry)) + '</td><td dir="ltr">' + money(l.line_total) + '</td></tr>';
    }).join('');
    var tot = '';
    var vat = Number(d.vat) || 0;   // «ضريبة مضافة» زي فارما فلاي (ph.sales.vat / ph.sale_returns.vat)
    if (ret) tot = (vat ? '<p><span>ضريبة مضافة</span><b dir="ltr">' + money(vat) + '</b></p>' : '') + '<p><span>إجمالي المرتجع</span><b dir="ltr">' + money(d.total) + '</b></p>';
    else {
      if (Number(d.discount)) tot += '<p><span>قبل الخصم</span><b dir="ltr">' + money(d.subtotal) + '</b></p><p><span>خصم</span><b dir="ltr">' + money(d.discount) + '</b></p>';
      else if (vat) tot += '<p><span>قبل الضريبة</span><b dir="ltr">' + money(d.subtotal) + '</b></p>';
      if (vat) tot += '<p><span>ضريبة مضافة</span><b dir="ltr">' + money(vat) + '</b></p>';
      // الدمغة، و«اضافة» وضريبة المبيعات في الجملة: من غيرها الإجمالي مابيساويش اللي فوقه
      if (Number(d.fee)) tot += '<p><span>اضافات</span><b dir="ltr">' + money(d.fee) + '</b></p>';
      tot += '<p class="big"><span>الإجمالي</span><b dir="ltr">' + money(d.total) + '</b></p>';
      (d.payments || []).forEach(function (p) { tot += '<p><span>مدفوع ' + esc(p.method) + (p.ref ? ' <small dir="ltr">#' + esc(p.ref) + '</small>' : '') + '</span><b dir="ltr">' + money(p.amount) + '</b></p>'; });
      if (Number(d.on_credit)) tot += '<p><span>آجل على العميل</span><b dir="ltr">' + money(d.on_credit) + '</b></p>';
      // «جزء من الثمن» / «الكاشير»: كل استلام نقدية بعد البيع والباقي لسه
      (d.collections || []).forEach(function (x) { tot += '<p><span>استلام نقدية <small dir="ltr">' + esc(ui.when(x.at)) + '</small>' + (x.by ? ' <small>' + esc(x.by) + '</small>' : '') + '</span><b dir="ltr">' + money(x.amount) + '</b></p>'; });
      if (d.expected != null) tot += '<p><span>المبلغ المتوقع دفعه</span><b dir="ltr">' + money(d.expected) + '</b></p><p><span>النقد المنصرف كباقى</span><b dir="ltr">' + money(d.change_out) + '</b></p>';
      if (Number(d.open_left) > 0) tot += '<p class="sf-open"><span>' + (d.open_kind === 'delivery' ? 'مع المندوب لحد «اتمام التوصيل»' : 'الباقى على العملية') + '</span><b dir="ltr">' + money(d.open_left) + '</b></p>';
      if (d.note) tot += '<p class="note">مذكرة: ' + esc(d.note) + '</p>';
    }
    box.innerHTML = '<h4>' + (ret ? 'مرتجع' : 'فاتورة بيع') + ' <bdi dir="ltr">' + esc(d.no) + '</bdi>' +
      (d.legacy_no ? ' <small>رقمها في فارما فلاي <bdi dir="ltr">' + esc(d.legacy_no) + '</bdi></small>' : '') + '</h4>' +
      '<p class="sf-meta">' + meta.join(' · ') + '</p>' +
      '<div class="sf-linewrap"><table class="sf-lines"><thead><tr><th>م</th><th>الكود</th><th>اسم الصنف</th><th>علب : وحدات</th><th>سعر العلبة</th><th>خصم الصنف</th>' +
        '<th>السعر بعد الخصم</th><th>الصلاحية</th><th>المجموع</th></tr></thead><tbody>' +
        (lines || '<tr><td colspan="9" class="ag-muted">مفيش سطور</td></tr>') + '</tbody></table></div>' +
      '<div class="sf-tot">' + tot + '</div>';
  }

  // ------------------------------------------------------------------ العميل والصنف: بالكود أو بجزء من الاسم
  function termsOf(q, n) { return digits(q).split(/[\s,()*"\\%_]+/).map(clean).filter(Boolean).slice(0, n || 5); }   // الأقواس وأخواتها بتفصل الكلام، مش بتلزقه
  function findCustomers(text) {
    var t = digits(text).trim();
    // رقم = كود العميل (كود فارما فلاي الأول، وبعده كوده في أجزا)
    var byId = /^\d{1,9}$/.test(t) ? ui.call('/v_customer_pick?select=id,name,phone,legacy_id&or=' + encodeURIComponent('(legacy_id.eq.' + Number(t) + ',id.eq.' + Number(t) + ')') + '&limit=3')
      .then(function (r) { var own = (r || []).filter(function (x) { return String(x.legacy_id) === String(Number(t)); }); return own.length ? own : r; }) : Promise.resolve([]);
    return byId.then(function (r) {
      if (r && r.length) return r;
      var ts = termsOf(t);
      if (!ts.length) return [];
      var and = encodeURIComponent('(' + ts.map(function (x) { return 'or(name.ilike.*' + x + '*,phone.ilike.*' + x + '*)'; }).join(',') + ')');
      return ui.call('/v_customer_pick?select=id,name,phone,legacy_id&and=' + and + '&order=name.asc&limit=100').then(function (found) {
        if (found && found.length) return M.nameFirst(t, found, null, 12);
        return ui.call('/v_customer_pick?select=id,name,phone,legacy_id').then(function (all) { return M.soundNames(t, all, function (x) { return x.name; }, 12); });
      });
    });
  }
  function findItems(text) {
    var t = digits(text).trim(), COLS = 'id,name_en,name_ar,onhand_units';
    var out = Promise.resolve([]);
    if (/^\d{1,9}$/.test(t)) {
      out = ui.call('/v_item_list?select=' + COLS + '&id=eq.' + Number(t)).then(function (r) {
        if (r && r.length) return r;
        if (t.length < 6) return [];
        return ui.call('/item_barcodes?barcode=eq.' + encodeURIComponent(t) + '&select=item_id').then(function (b) {
          return b && b.length ? ui.call('/v_item_list?select=' + COLS + '&id=in.(' + b.map(function (x) { return Number(x.item_id); }).join(',') + ')') : [];
        });
      });
    }
    return out.then(function (r) {
      if (r && r.length) return r;
      var ts = termsOf(t);
      if (!ts.length) return [];
      var and = encodeURIComponent('(' + ts.map(function (x) { return 'or(name_en.ilike.*' + x + '*,name_ar.ilike.*' + x + '*)'; }).join(',') + ')');
      return ui.call('/v_item_list?select=' + COLS + '&and=' + and + '&order=name_en.asc&limit=12')
        .then(function (found) { return M.soundItems(ui, t, COLS, found, { all: true, limit: 12 }); })
        .then(function (found) { return (found || []).slice(0, 12); });
    });
  }
  function labelOf(which, r) { return which === 'cust' ? r.name : r.id + ' · ' + r.name_en; }
  function setFilter(which, r) {
    st.f[which] = { id: r.id, label: labelOf(which, r) };
    $q(which === 'cust' ? 'sfCust' : 'sfItem').value = st.f[which].label;
  }
  // الخانة اتكتبت ولسه ماتحوّلتش لفلتر: ندوّر. صح = الخانة بقت متسوّية (فاضية أو متحدّدة)، غلط = استنى اختيار أو مفيش نتيجة
  function commit(which) {
    var box = $q(which === 'cust' ? 'sfCust' : 'sfItem'), text = box.value.trim(), cur = st.f[which];
    if (!text) { st.f[which] = null; return Promise.resolve(true); }
    if (cur && cur.label === text) return Promise.resolve(true);
    st.f[which] = null;
    msg('بدوّر…');
    return (which === 'cust' ? findCustomers(text) : findItems(text)).then(function (rows) {
      rows = rows || [];
      if (!rows.length) { msg(which === 'cust' ? 'مفيش عميل بالاسم أو الكود ده' : 'مفيش صنف بالاسم أو الكود ده', true); box.focus(); box.select(); return false; }
      if (rows.length === 1) { setFilter(which, rows[0]); return true; }
      openPick(which, rows);
      return false;
    }).catch(function (e) { fail(e); return false; });
  }
  function go() {
    return commit('cust').then(function (ok) { return ok && commit('item'); }).then(function (ok) { if (ok) return runSearch(); });
  }
  function openPick(which, rows) {
    st.pick = { which: which, rows: rows, sel: 0 };
    var el = $q('sfPick');
    el.innerHTML = '<p class="sf-pick-h">' + (which === 'cust' ? 'اختار العميل' : 'اختار الصنف') + ' <kbd>↑ ↓ Enter</kbd></p><ul>' + rows.map(function (r, i) {
      var sub = which === 'cust' ? (r.phone ? '<small dir="ltr">' + esc(r.phone) + '</small>' : '') : (r.name_ar && r.name_ar !== r.name_en ? '<small>' + esc(r.name_ar) + '</small>' : '');
      return '<li role="option" data-p="' + i + '" class="' + (i === 0 ? 'sel' : '') + '"><span dir="auto">' + esc(which === 'cust' ? r.name : r.name_en) + '</span>' + sub +
        '<i dir="ltr">' + esc(which === 'cust' ? r.legacy_id || r.id : r.id) + '</i></li>';
    }).join('') + '</ul>';
    el.classList.remove('hidden');
    msg('');
  }
  function closePick() { st.pick = null; var el = $q('sfPick'); if (el) { el.classList.add('hidden'); el.innerHTML = ''; } }
  function movePick(d) {
    var p = st.pick; if (!p) return;
    p.sel = Math.max(0, Math.min(p.rows.length - 1, p.sel + d));
    Array.prototype.forEach.call($q('sfPick').querySelectorAll('li'), function (li, i) { li.classList.toggle('sel', i === p.sel); });
  }
  function choosePick(i) {
    var p = st.pick; if (!p) return;
    var r = p.rows[i == null ? p.sel : i]; if (!r) return;
    var which = p.which;
    closePick(); setFilter(which, r);
    go();
  }
  function today() {
    st.f = { cust: null, item: null, boy: null, emp: null };
    ['sfFrom', 'sfTo', 'sfCust', 'sfItem', 'sfNo'].forEach(function (id) { $q(id).value = ''; });
    $q('sfKind').value = 'all';
    closePick();
    return runSearch();
  }

  // ------------------------------------------------------------------ الطباعة: «طباعة فاتورة» و«طباعة ايصال» و«طباعة تقرير مبيعات فترة» (frmPOSMonitor)
  function printEl(el) {
    document.body.classList.add('cd-printing');
    el.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); el.classList.remove('cd-print'); }
  }
  // الفاتورة المعروضة تحت لازم تبقى هي المعلّمة (الأسهم السريعة بتحمّل السطور بعد لحظة)
  function shown() {
    var row = st.sel >= 0 ? st.rows[st.sel] : null, d = st.detail;
    if (!row) { msg('اختار فاتورة الأول', true); return null; }
    if (!d || d.kind !== row.kind || Number(d.id) !== Number(row.id)) { msg('استنى لحد ما سطور الفاتورة تظهر', true); return null; }
    return d;
  }
  // «طباعة فاتورة» = فاتورة فارما فلاي الكبيرة (نص A4) برأس المنشأة واللوجو
  function printInvoice() { printDoc(true); }
  function cents(n) { return Math.round(Number(n || 0) * 100); }
  // نفس إيصال شاشة البيع (receipt.js) للفاتورة المعلّمة؛ سطور «محتوى كارت» (بصفر) مابتطلعش، الكارت نفسه هو اللي اتباع
  function printReceipt() { printDoc(false); }
  function printDoc(sheet) {
    var d = shown();
    if (!d) return;
    if (!window.AgzaReceipt) { msg('الإيصال محتاج تحديث البرنامج', true); return; }
    var ret = d.kind === 'return';
    var lines = (d.lines || []).filter(function (l) { return !l.content_of; }).map(function (l) {
      var p = Number(l.pack_parts || 1), u = Number(l.qty_units || 0);
      var packs = p > 1 ? Math.floor(u / p + 1e-9) : u, units = p > 1 ? Math.round((u - packs * p) * 100) / 100 : 0;
      var price = l.pack_price != null ? Number(l.pack_price) : l.unit_price != null ? Number(l.unit_price) * p : (u ? Number(l.line_total) / (u / p) : 0);
      return { id: l.item_id, name: l.name_en, price: cents(price), packs: packs, units: units, parts: p, unit: l.unit_name, total: cents(l.line_total), x: l.expiry ? expiryText(l.expiry) : '' };
    });
    var credit = ret ? d.refund === 'credit' : Number(d.on_credit) > 0, deliv = !ret && d.open_kind === 'delivery', part = !ret && !deliv && Number(d.open_left) > 0;
    var gross = lines.reduce(function (s, l) { return s + l.total; }, 0);
    // المرتجع اللي عليه خصم: الإجمالي بالصافي والسطور قبل الخصم (الخصم = الفرق، وبالسالب = فرق التقريب، بيتطبع «زيادة» زي إيصال الحفظ)
    var got = (d.collections || []).reduce(function (s, x) { return s + cents(x.amount); }, 0);
    var rc = { kind: ret ? 'return' : 'sale', how: credit ? 'credit' : deliv ? 'delivery' : part ? 'partial' : 'cash', no: d.no, at: d.at, seller: d.by || '', lines: lines, open_name: d.open_name || '',
      // الضريبة فوق السعر: من غيرها الورقة بتطبع المجموع والصافى ومابينهم فرق من غير سطر يفسّره
      gross: gross, disc: ret ? gross + cents(d.vat) - cents(d.total) : cents(d.discount), vat: cents(d.vat), total: cents(d.total),
      paid: ret ? 0 : deliv ? cents(d.expected) : cents(d.paid) + got, change: deliv ? cents(d.change_out) : 0, cust: d.customer ? { name: d.customer, sub: [d.sub_name, d.sub_no].filter(Boolean).join(' · ') } : null,
      hd: deliv ? { where: d.address || '', phones: d.phone ? [d.phone] : [], boy: d.boy || '' } : null };   // إيصال التوصيل: العنوان والمندوب
    var rpcCall = function (n) { return ui.call('/rpc/' + n, { method: 'POST', body: {} }); };
    var send = function () { Promise.all([rpcCall('receipt_info'), sheet ? rpcCall('firm_head') : null]).then(function (r) {
      if (!r[0]) { msg('بيانات الإيصال مش موجودة', true); return; }
      if (sheet) window.AgzaReceipt.printSheet(rc, r[0], r[1]); else window.AgzaReceipt.print(rc, r[0]);
    }).catch(fail); };
    // فارما فلاي «لطباعة اسم على الفاتورة؟»: الفاتورة الكبيرة اللي مالهاش عميل بتسأل عن اسم يتطبع عليها (فاضي = من غير اسم)
    if (sheet && !rc.cust && !rc.open_name) askName(function (name) { if (name) rc.cust = { name: name }; send(); }); else send();
  }
  function askName(done) {
    closeAsk();
    var w = document.createElement('div');
    w.className = 'it-cardwrap sf-ask';
    w.innerHTML = '<div class="it-card"><div class="it-cardbar"><b>لطباعة اسم على الفاتورة؟</b><button type="button" class="ag-close" data-no aria-label="خروج">×</button></div>' +
      '<label class="it-f">اكتب هذا الأسم<input data-name dir="auto" maxlength="80" autocomplete="off"></label>' +
      '<div class="it-bottom"><button type="button" class="it-btn it-main" data-yes>طباعة <kbd>[Enter]</kbd></button><span class="it-sp"></span>' +
      '<button type="button" class="it-btn it-soft" data-no>خروج</button></div></div>';
    ui.win().appendChild(w);
    var input = w.querySelector('[data-name]');
    st.ask = { wrap: w, ok: function () { var v = input.value.trim(); closeAsk(); done(v); } };
    w.addEventListener('click', function (e) { if (e.target.closest('[data-yes]')) st.ask.ok(); else if (e.target.closest('[data-no]')) closeAsk(); });
    input.focus();
  }
  function closeAsk() {
    if (!st || !st.ask) return;
    if (st.ask.wrap.parentNode) st.ask.wrap.parentNode.removeChild(st.ask.wrap);
    st.ask = null;
  }
  function printReport() {
    var r = st.res;
    if (!r || !st.rows.length) { msg('مفيش فواتير تتطبع في الفترة دي', true); return; }
    var name = (document.getElementById('pharmacyName') || {}).textContent || '';
    var table = $q('sfRows').closest('table').cloneNode(true);
    table.querySelector('tbody').removeAttribute('id');
    var sheet = document.createElement('div');
    sheet.className = 'sf-sheet';
    sheet.innerHTML = (name ? '<h3>' + esc(name) + '</h3>' : '') + '<p class="sf-sheet-h">تقرير مبيعات فترة من <bdi dir="ltr">' + esc(r.from) + '</bdi> الى <bdi dir="ltr">' + esc(r.to) + '</bdi></p>' +
      '<p>' + esc($q('sfSum').textContent) + '</p>';
    sheet.appendChild(table);
    ui.body().appendChild(sheet);
    try { printEl(sheet); } finally { sheet.remove(); }
  }

  // «تقرير مبيعات فترة بالأصناف» (قالب SalesMonitorDetails): سطر لكل صنف، بنفس فلاتر البحث اللي على الشاشة
  function printItems() {
    var r = st.res;
    if (!r || !st.rows.length || !st.last) { msg('مفيش فواتير تتطبع في الفترة دي', true); return; }
    ui.call('/rpc/sales_follow_items', { method: 'POST', body: { p: st.last } }).then(function (d) {
      var rows = (d && d.rows) || [];
      if (!rows.length) { msg('مفيش أصناف في الفترة دي', true); return; }
      var qty = function (x) { return x.parts > 1 && x.units ? (x.packs ? x.packs + ' و' : '') + x.units + ' من ' + x.parts : String(x.packs); };
      var pct = function (v) { return Number(v) ? Number(v) + '%' : ''; };
      var name = (document.getElementById('pharmacyName') || {}).textContent || '';
      var prev = '';
      var body = rows.map(function (x) {
        var doc = x.kind + x.no, first = doc !== prev;
        prev = doc;
        return '<tr' + (first ? ' class="sf-first"' : '') + '><td dir="ltr">' + (first ? esc(x.no) : '') + '</td><td dir="ltr">' + (first ? esc(x.day.split('-').reverse().join('/')) : '') + '</td><td dir="ltr">' + (first ? esc(x.time) : '') +
          '</td><td dir="ltr">' + esc(x.name) + '</td><td class="num">' + money(x.price) + '</td><td>' + esc(qty(x)) + '</td><td class="num">' + pct(x.offer) + '</td><td class="num">' + money(x.after) +
          '</td><td class="num">' + (first ? pct(x.doc_pct) : '') + '</td><td class="num">' + (first ? money(x.total) : '') + '</td></tr>';
      }).join('');
      var sheet = document.createElement('div');
      sheet.className = 'sf-sheet';
      sheet.innerHTML = (name ? '<h3>' + esc(name) + '</h3>' : '') + '<p class="sf-sheet-h">تقرير مبيعات فترة بالأصناف من <bdi dir="ltr">' + esc(d.from) + '</bdi> الى <bdi dir="ltr">' + esc(d.to) + '</bdi></p>' +
        '<p>' + esc($q('sfSum').textContent) + (Number(d.n) > rows.length ? ' · معروض ' + rows.length + ' سطر من ' + d.n : '') + '</p>' +
        '<table class="sf-items"><thead><tr><th>كود</th><th>التاريخ</th><th>الوقت</th><th>الأصناف</th><th>سعر البيع</th><th>الكمية</th><th>خصم الصنف</th><th>السعر بعد الخصم</th><th>خصم الإجمالي</th><th>الإجمالي</th></tr></thead><tbody>' + body + '</tbody></table>';
      ui.body().appendChild(sheet);
      try { printEl(sheet); } finally { sheet.remove(); }
    }).catch(fail);
  }

  // ------------------------------------------------------------------ الفتح والكيبورد
  function onClick(e) {
    var li = e.target.closest('[data-p]');
    if (li) { choosePick(Number(li.getAttribute('data-p'))); return; }
    var tr = e.target.closest('tr[data-i]');
    if (tr && tr.parentNode.id === 'sfRows') {
      st.sel = Number(tr.getAttribute('data-i'));
      Array.prototype.forEach.call($q('sfRows').children, function (x, i) { x.classList.toggle('sel', i === st.sel); });
      loadDetail(true);
      return;
    }
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var a = b.getAttribute('data-act');
    if (a === 'go') go(); else if (a === 'today') today(); else if (a === 'exit') ui.closeWindow();
    else if (a === 'pinv') printInvoice(); else if (a === 'prc') printReceipt(); else if (a === 'prep') printReport(); else if (a === 'pitems') printItems();
  }

  // opts.customer = { id, name }: من «تصفية مبيعات أجلة» ← «متابعة المبيعات»، الشاشة بتفتح على العميل ده وبتعرض لوحدها.
  // opts.boy = { id, name }: من «كروت مندوبين توصيل الطلبات ← متابعة المبيعات» (فارما فلاي)، فواتير التوصيل اللي مع المندوب ده («النهارده» بيشيل الفلتر)
  // opts.emp = { id, name }: من «كروت الموظفين ← متابعة المبيعات»، الفواتير والمرتجعات اللي اتحفظت برقم التعريف بتاعه
  window.AgzaScreens.salesfollow = function (u, opts) {
    ui = u;
    st = { f: { cust: null, item: null, boy: opts && opts.boy && opts.boy.id ? { id: opts.boy.id, name: opts.boy.name } : null,
      emp: opts && opts.emp && opts.emp.id ? { id: opts.emp.id, name: opts.emp.name } : null }, res: null, rows: [], sel: -1, seq: 0, dseq: 0, dtimer: 0, pick: null, detail: null };
    var role = u.session && u.session.role;
    if (role && ['owner', 'manager', 'pharmacist'].indexOf(role) < 0) {
      u.openWindow('متابعة المبيعات', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير والصيدلي</p><p>دورك (' + u.esc(u.roleName(role)) + ') مايفتحهاش.</p></div>', 'salesfollow-denied');
      return;
    }
    u.openWindow('متابعة المبيعات', html(), 'salesfollow');
    u.body().addEventListener('click', onClick);
    ['sfCust', 'sfItem'].forEach(function (id) {
      $q(id).addEventListener('input', function () { var w = id === 'sfCust' ? 'cust' : 'item'; if (st.f[w] && st.f[w].label !== $q(id).value.trim()) st.f[w] = null; });
    });
    ['sfCust', 'sfItem'].forEach(function (id) { $q(id).addEventListener('change', function (e) { if (!e.isTrusted) go(); }); });   // خلص كلامه: العرض لوحده
    $q('sfCust').focus();
    if (opts && opts.customer && opts.customer.id) setFilter('cust', opts.customer);
    if (st.f.boy) $q('sfKind').value = 'delivery';
    // الموظف: الشهر ده من أوله لحد النهارده
    if (st.f.emp) { var d0 = new Date(), ym = d0.getFullYear() + '-' + String(d0.getMonth() + 1).padStart(2, '0'); $q('sfFrom').value = ym + '-01'; $q('sfTo').value = ym + '-' + String(d0.getDate()).padStart(2, '0'); }
    // opts.no + opts.day: «فتح الفاتورة» من «تصفية مبيعات أجلة». يوم البيع ويوم قبله (البيع بعد نص الليل بيتحسب على اليوم اللي قبله)
    if (opts && opts.no) {
      var d = new Date(String(opts.day) + 'T12:00:00Z');
      $q('sfNo').value = opts.no;
      if (!isNaN(d)) { $q('sfTo').value = d.toISOString().slice(0, 10); d.setUTCDate(d.getUTCDate() - 1); $q('sfFrom').value = d.toISOString().slice(0, 10); }
    }
    runSearch();
  };

  // الكيبورد: قبل معالج agza.js العام، ولأن الشباك المفتوح بس
  document.addEventListener('keydown', function (e) {
    if (!st || !ui) return;
    var w = ui.win();
    if (!w || !ui.on() || w.getAttribute('data-kind') !== 'salesfollow') return;
    var k = e.key, t = e.target, stop = function () { e.preventDefault(); e.stopImmediatePropagation(); };
    if (st.ask && st.ask.wrap.isConnected) {
      if (k === 'Escape') { closeAsk(); stop(); }
      // Enter على «خروج» أو × = خروج، مش طباعة
      else if (k === 'Enter') { if (t && t.closest && t.closest('[data-no]')) closeAsk(); else st.ask.ok(); stop(); }
      return;
    }
    if (st.pick) {
      if (k === 'Escape') { closePick(); stop(); }
      else if (k === 'ArrowDown') { movePick(1); stop(); }
      else if (k === 'ArrowUp') { movePick(-1); stop(); }
      else if (k === 'Enter') { choosePick(); stop(); }
      return;
    }
    if (k === 'F2') { go(); stop(); }
    else if (k === 'ArrowDown' || k === 'ArrowUp') {
      if (t && (t.tagName === 'SELECT' || t.type === 'date')) return;       // الأسهم هناك بتغيّر القيمة
      moveSel(k === 'ArrowDown' ? 1 : -1); stop();
    } else if (k === 'Enter') {
      if (t && t.tagName === 'BUTTON') return;                               // Enter على زرار = دوسته
      go(); stop();
    }
  }, true);
})();
