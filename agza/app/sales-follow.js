/* أجزا، المرحلة 3 (2026-12-07): شاشة «متابعة المبيعات» (Ctrl+M): فواتير البيع والمرتجعات في فترة، بفلتر النوع (نقدي / آجل / مرتجع) والعميل
   والصنف ورقم الفاتورة، وإجمالي اللي طابق الفلتر، وسطور الفاتورة المعلّمة تحتها. قراية بس: مفيش حاجة بتتكتب في الدفتر.
   من وصف فارما فلاي في PHARMAFLY_MAP.md («الفواتير وسطورها، مع فلتر بالصنف أو العميل أو النوع»): صورة الشاشة الحقيقية لسه ماتشافتش،
   فشكل الخانات تقريبي لحد ما تتقارن. للمالك والمدير والصيدلي بس (الدفتر بيرفض غيرهم). الدفتر: ph.sales_follow و ph.sale_follow_detail. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  var M = window.AgzaMedia;   // 🎤 وصور الأصناف (media.js)
  var MAX = 200;
  var KINDS = [['all', 'الكل'], ['cash', 'نقدي'], ['credit', 'آجل'], ['return', 'مرتجع']];
  var ui = null;       // الـ ui اللي agza.js فتح بيه الشباك
  var st = null;       // حالة الشباك المفتوح

  function esc(s) { return ui.esc(s); }
  function digits(s) { return String(s == null ? '' : s).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }); }
  function clean(s) { return digits(s).replace(/[,()*"\\%_]/g, '').trim(); }       // اللي بيبوّظ فلتر PostgREST أو LIKE
  function money(n) { return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function qtyText(units, parts, unit) {
    var u = Number(units || 0), p = Number(parts || 1);
    if (!u) return '0';
    if (u < 0 || p <= 1) return String(Math.round(u / p * 100) / 100);
    var packs = Math.floor(u / p), rem = Math.round((u - packs * p) * 100) / 100;
    if (!packs) return rem + ' ' + (unit || 'وحدة');           // من غير علبة كاملة: «1 شريط» مش «0 و1 شريط»
    return packs + (rem ? ' و' + rem + ' ' + (unit || 'وحدة') : '');
  }
  function expiryText(d) { var m = /^(\d{4})-(\d{2})/.exec(d || ''); return m ? m[2] + '/' + m[1] : '—'; }
  function $q(id) { var b = ui.body(); return b ? b.querySelector('#' + id) : null; }
  function msg(t, bad) { var m = $q('sfMsg'); if (m) { m.textContent = t || ''; m.className = 'it-msg' + (bad ? ' ag-err' : ''); } }
  function fail(e) { if (e && e.message !== '401') msg((e && e.message) || String(e), true); }
  function kindLabel(r) { return r.kind === 'return' ? 'مرتجع' : Number(r.on_credit) > 0 ? 'آجل' : 'نقدي'; }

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
        '<div class="sf-listwrap"><table class="sf-grid"><thead><tr><th>النوع</th><th>الرقم</th><th>الوقت</th><th>العميل</th><th>الإجمالي</th><th>المدفوع</th><th>الآجل</th></tr></thead>' +
          '<tbody id="sfRows"></tbody></table></div>' +
        '<div id="sfDetail" class="sf-detail"><p class="ag-muted">اختار فاتورة من القايمة تشوف سطورها.</p></div>' +
      '</div>' +
      '<p id="sfMsg" class="it-msg" role="status"></p>' +
      '<div class="it-bottom">' +
        '<button type="button" class="it-btn" data-act="today">النهارده</button>' +
        '<span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button>' +
      '</div></div>';
  }

  // ------------------------------------------------------------------ البحث
  function runSearch() {
    var f = st.f, token = ++st.seq;
    f.from = $q('sfFrom').value || null; f.to = $q('sfTo').value || null; f.kind = $q('sfKind').value; f.no = clean($q('sfNo').value);
    msg('بدوّر…');
    var p = { from: f.from, to: f.to, kind: f.kind, customer_id: f.cust ? f.cust.id : null, item_id: f.item ? f.item.id : null, q: f.no || null, limit: MAX };
    return ui.call('/rpc/sales_follow', { method: 'POST', body: { p: p } }).then(function (r) {
      if (token !== st.seq) return;
      st.res = r; st.rows = r.rows || []; st.sel = st.rows.length ? 0 : -1;
      $q('sfFrom').value = r.from; $q('sfTo').value = r.to;
      renderSummary(); renderRows();
      msg(st.rows.length ? '' : 'مفيش فواتير بالفلتر ده في الفترة دي');
      loadDetail(true);
    }).catch(function (e) { if (token === st.seq) fail(e); });
  }
  function renderSummary() {
    var r = st.res, parts = ['عدد الفواتير ' + r.sales_n, 'المبيعات ' + money(r.sales_total)];
    if (Number(r.on_credit)) parts.push('منها آجل ' + money(r.on_credit));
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
      return '<tr data-i="' + i + '" class="' + (i === st.sel ? 'sel' : '') + (ret ? ' ret' : '') + '">' +
        '<td>' + esc(kindLabel(r)) + '</td><td dir="ltr">' + esc(r.no) + '</td><td dir="ltr">' + esc(rowWhen(r.at)) + '</td><td>' + esc(r.customer || '—') + '</td>' +
        '<td dir="ltr">' + (ret ? '−' : '') + money(r.total) + '</td><td dir="ltr">' + (ret ? '—' : money(r.paid)) + '</td><td dir="ltr">' + (ret || !Number(r.on_credit) ? '—' : money(r.on_credit)) + '</td></tr>';
    }).join('');
  }
  function moveSel(d) {
    if (!st.rows.length) return;
    st.sel = Math.max(0, Math.min(st.rows.length - 1, (st.sel < 0 ? 0 : st.sel + d)));
    Array.prototype.forEach.call($q('sfRows').children, function (tr, i) { tr.classList.toggle('sel', i === st.sel); });
    var tr = $q('sfRows').children[st.sel];
    if (tr && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' });
    loadDetail(false);
  }

  // ------------------------------------------------------------------ سطور الفاتورة
  function loadDetail(now) {
    var row = st.sel >= 0 ? st.rows[st.sel] : null, token = ++st.dseq;
    clearTimeout(st.dtimer);
    if (!row) { $q('sfDetail').innerHTML = '<p class="ag-muted">اختار فاتورة من القايمة تشوف سطورها.</p>'; return; }
    var go = function () {
      ui.call('/rpc/sale_follow_detail', { method: 'POST', body: { p_kind: row.kind, p_id: row.id } }).then(function (d) {
        if (token === st.dseq) renderDetail(d);
      }).catch(function (e) { if (token === st.dseq) fail(e); });
    };
    if (now) go(); else st.dtimer = setTimeout(go, 120);       // الأسهم السريعة: آخر صف بس هو اللي بيتحمّل
  }
  function renderDetail(d) {
    var box = $q('sfDetail');
    if (!d) { box.innerHTML = '<p class="ag-muted">الفاتورة دي مش موجودة.</p>'; return; }
    var ret = d.kind === 'return';
    var meta = ['الوقت <bdi dir="ltr">' + esc(ui.when(d.at)) + '</bdi>', 'يوم الصيدلية <bdi dir="ltr">' + esc(d.day) + '</bdi>',
      'العميل ' + esc(d.customer || '—'), 'الكاشير ' + esc(d.by || '—')];
    if (ret) { meta.push(d.refund === 'credit' ? 'رجّعت على حساب العميل' : 'رجّعت كاش'); if (d.sale_no) meta.push('فاتورة البيع <bdi dir="ltr">' + esc(d.sale_no) + '</bdi>'); }
    else if (d.rx_patient) meta.push('روشتة: ' + esc(d.rx_patient) + (d.rx_doctor ? ' / د. ' + esc(d.rx_doctor) : ''));
    var lines = (d.lines || []).map(function (l, i) {
      var price = l.unit_price == null ? '—' : money(Math.round(Number(l.unit_price) * Number(l.pack_parts || 1) * 100) / 100);
      var ar = l.name_ar && l.name_ar !== l.name_en ? '<small>' + esc(l.name_ar) + '</small>' : '';
      return '<tr class="' + (l.content_of ? 'sub' : '') + '"><td>' + (i + 1) + '</td><td dir="ltr">' + esc(l.item_id) + '</td><td>' + M.pic(l.item_id) + '<span>' + esc(l.name_en) + '</span>' + ar +
        (l.content_of ? '<em>محتوى كارت</em>' : '') + '</td><td>' + esc(qtyText(l.qty_units, l.pack_parts, l.unit_name)) + '</td>' +
        '<td dir="ltr">' + price + '</td><td dir="ltr">' + esc(expiryText(l.expiry)) + '</td><td dir="ltr">' + money(l.line_total) + '</td></tr>';
    }).join('');
    var tot = '';
    if (ret) tot = '<p><span>إجمالي المرتجع</span><b dir="ltr">' + money(d.total) + '</b></p>';
    else {
      if (Number(d.discount)) tot += '<p><span>قبل الخصم</span><b dir="ltr">' + money(d.subtotal) + '</b></p><p><span>خصم</span><b dir="ltr">' + money(d.discount) + '</b></p>';
      tot += '<p class="big"><span>الإجمالي</span><b dir="ltr">' + money(d.total) + '</b></p>';
      (d.payments || []).forEach(function (p) { tot += '<p><span>مدفوع ' + esc(p.method) + '</span><b dir="ltr">' + money(p.amount) + '</b></p>'; });
      if (Number(d.on_credit)) tot += '<p><span>آجل على العميل</span><b dir="ltr">' + money(d.on_credit) + '</b></p>';
      if (d.note) tot += '<p class="note">مذكرة: ' + esc(d.note) + '</p>';
    }
    box.innerHTML = '<h4>' + (ret ? 'مرتجع' : 'فاتورة بيع') + ' <bdi dir="ltr">' + esc(d.no) + '</bdi>' +
      (d.legacy_no ? ' <small>رقمها في فارما فلاي <bdi dir="ltr">' + esc(d.legacy_no) + '</bdi></small>' : '') + '</h4>' +
      '<p class="sf-meta">' + meta.join(' · ') + '</p>' +
      '<div class="sf-linewrap"><table class="sf-lines"><thead><tr><th>م</th><th>الكود</th><th>اسم الصنف</th><th>الكمية</th><th>سعر العلبة</th><th>الصلاحية</th><th>المجموع</th></tr></thead><tbody>' +
        (lines || '<tr><td colspan="7" class="ag-muted">مفيش سطور</td></tr>') + '</tbody></table></div>' +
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
      return ui.call('/v_customer_pick?select=id,name,phone,legacy_id&and=' + and + '&order=name.asc&limit=12').then(function (found) {
        if (found && found.length) return found;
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
      if (!rows.length) { msg(which === 'cust' ? 'مفيش عميل بالاسم أو الكود ده' : 'مفيش صنف بالاسم أو الكود ده', true); box.focus(); return false; }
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
    st.f = { cust: null, item: null };
    ['sfFrom', 'sfTo', 'sfCust', 'sfItem', 'sfNo'].forEach(function (id) { $q(id).value = ''; });
    $q('sfKind').value = 'all';
    closePick();
    return runSearch();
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
  }

  // opts.customer = { id, name }: من «تصفية مبيعات أجلة» ← «متابعة المبيعات»، الشاشة بتفتح على العميل ده وبتعرض لوحدها
  window.AgzaScreens.salesfollow = function (u, opts) {
    ui = u;
    st = { f: { cust: null, item: null }, res: null, rows: [], sel: -1, seq: 0, dseq: 0, dtimer: 0, pick: null };
    var role = u.session && u.session.role;
    if (role && ['owner', 'manager', 'pharmacist'].indexOf(role) < 0) {
      u.openWindow('متابعة المبيعات', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير والصيدلي</p><p>دورك (' + u.esc(role) + ') مايفتحهاش.</p></div>', 'salesfollow-denied');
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
    runSearch();
  };

  // الكيبورد: قبل معالج agza.js العام، ولأن الشباك المفتوح بس
  document.addEventListener('keydown', function (e) {
    if (!st || !ui) return;
    var w = ui.win();
    if (!w || w.getAttribute('data-kind') !== 'salesfollow') return;
    var k = e.key, t = e.target, stop = function () { e.preventDefault(); e.stopImmediatePropagation(); };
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
