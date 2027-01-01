/* أجزا، المرحلة 3 (2026-12-07): شاشة «برنامج تعريف الأصناف» (Ctrl+I): نسخة من شاشة فارما فلاي على دفتر أجزا.
   القايمة: بحث بالاسم (عربي أو إنجليزي) أو الكود أو @باركود، والأعمدة: الكود، اسم الصنف، سعر البيع، الموجود؛ وأزرار جديد F3 وتعديل F4 وحذف F5.
   الكارت «بيانات صنف» بتابات فارما فلاي الخمسة (F2 إلى F6) وحفظ F10. «نوعية الصنف» و«فئة التصنيف» و«المورد / المصنع» بزرار «..» وشباك بحث،
   والتلاتة لازمين زي فارما فلاي. الباقي (الضريبة والتكلفة ونسب الخصم) مكتوب في التاب نفسه. الدفتر: PostgREST (/rest/v1) من agza.js. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  var MAX = 300;
  // نوع العملية بكلام فارما فلاي (الدفتر بيبعته جاهز في op؛ ده لو مجاش)
  var DOC = { opening: 'رصيد بداية الفترة', purchase: 'مشتريات', purchase_return: 'مرتجع مشتريات', sale: 'مبيعات', sale_return: 'مرتجع مبيعات',
              transfer: 'تحويل بضائع بين المخازن', count: 'جرد المخزون', adjust: 'تعديل المخزون', exchange: 'تبادل بضائع' };
  var TABS = ['مواصفات عامة', 'نواقص و باركود', 'خيارات', 'مكونات', 'أخرى'];
  var M = window.AgzaMedia;   // 🎤 وصور الأصناف (media.js)
  var ui = null;       // الـ ui اللي agza.js فتح بيه الشباك
  var st = null;       // حالة الشباك المفتوح (البحث والصفوف والكارت)

  function esc(s) { return ui.esc(s); }
  function digits(s) { return String(s == null ? '' : s).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }); }
  function clean(s) { return digits(s).replace(/[,()*"\\%_]/g, '').trim(); }       // اللي بيبوّظ فلتر PostgREST أو LIKE
  function parseNum(s) {
    var t = digits(s).replace('٫', '.').replace(/,/g, '.').trim();
    return t === '' ? null : Number(t);
  }
  function money(n) { return n == null ? '' : Number(n).toFixed(2); }
  // «سعر القطعة» زي فارما فلاي: سعر البيع ÷ الوحدات بالعبوة (ده اللي البيع بياخده في الجزء)
  function partPrice(price, parts) { var p = parseNum(price), n = parseNum(parts); return p > 0 && n >= 1 ? money(p / n) : ''; }
  function updPart() { var c = st && st.card, o = c && c.wrap.querySelector('#itPartPrice'); if (o) o.value = partPrice(c.wrap.querySelector('[data-f="public_price"]').value, c.wrap.querySelector('[data-f="pack_parts"]').value); }
  function qtyText(units, parts) {
    var u = Number(units || 0), p = Number(parts || 1);
    if (!u) return '0';
    if (u < 0) return ui.num(Math.round(u / p * 100) / 100);
    var packs = Math.floor(u / p), rem = Math.round((u - packs * p) * 100) / 100;
    return p <= 1 ? ui.num(packs) : ui.num(packs) + (rem ? ' و' + rem + ' وحدة' : '');
  }
  // «الموجود» في القايمة زي فارما فلاي: «علب : أجزاء» (5 : 3)
  function stockText(r) {
    var u = Number(r.onhand_units || 0), p = Number(r.pack_parts || 1);
    if (p <= 1) return ui.num(Math.round(u * 100) / 100);
    var a = Math.abs(u), k = Math.floor(a / p), rem = Math.round((a - k * p) * 100) / 100;
    return (u < 0 ? '-' : '') + ui.num(k) + ' : ' + ui.num(rem);
  }
  // رقم التحقق في الباركود الدولي (EAN-8 / UPC-12 / EAN-13 / GTIN-14): الكود البديل (حروف أو طول تاني) مابيتفحصش
  function gtinOk(b) {
    if (!/^(\d{8}|\d{12,14})$/.test(b)) return true;
    var s = 0;
    for (var i = b.length - 2, w = 3; i >= 0; i--, w = 4 - w) s += Number(b.charAt(i)) * w;
    return (10 - s % 10) % 10 === Number(b.charAt(b.length - 1));
  }
  function err(e) {
    var m = (e && e.message) || String(e);
    if (/duplicate|23505|unique/i.test(m)) return 'الباركود ده متسجل على صنف تاني';
    return m;
  }

  // ------------------------------------------------------------------ القايمة
  var COLS = 'id,name_en,name_ar,public_price,pack_parts,onhand_units,category,active';
  function listHtml() {
    return '<div class="it">' +
      '<div class="it-top">' +
        '<button type="button" class="it-btn" data-act="search">بحث <kbd>[F2]</kbd></button>' +
        '<input id="itQ" class="it-q" type="search" autocomplete="off" aria-label="بحث عن صنف" placeholder="اسم الصنف أو جزء منه، أو الكود، أو @الباركود">' + M.mic('#itQ', 'قول اسم الصنف') +
        '<label class="it-old"><input type="checkbox" id="itOld"> الملغى كمان</label>' +
        '<span class="it-count">عدد أصناف نتيجة البحث <output id="itCount">0</output></span>' +
        '<button type="button" class="it-btn it-soft" data-act="count">جرد الصنف <kbd>[F6]</kbd></button>' +
      '</div>' +
      '<p class="it-hint">اكتب حروف من اسم الصنف: الأصناف القريبة بتظهر وانت بتكتب (اللي بتبدأ بيها الأول). الأسهم تختار، وEnter ' + (st.pick ? 'يختار الصنف ويرجّعه ' + toFrom() : 'يفتح كارت الصنف') + '. للبحث بالباركود الدولي ادخل علامة @ ثم الباركود.</p>' +
      '<div class="it-gridwrap"><table class="it-grid"><thead><tr><th>الكود</th><th>اسم الصنف</th><th>سعر البيع</th><th>الموجود</th></tr></thead><tbody id="itRows"></tbody></table></div>' +
      // سطر الحالة تحت الجدول (فارما فلاي frmItemsResults lblStatus): الصنف المعلّم بسعره ورصيده وفئته
      '<p id="itStat" class="it-stat" aria-live="polite"></p>' +
      '<p id="itMsg" class="it-msg" role="status"></p><div id="itAsk"></div>' +
      '<div class="it-bottom">' +
        // «اختيار» (فارما فلاي Items cmdSelect): لما الشاشة تتفتح من شاشة تانية تختار منها صنف
        (st.pick ? '<button type="button" class="it-btn it-main" data-act="pick">اختيار <kbd>[Enter]</kbd></button>' : '') +
        '<button type="button" class="it-btn" data-act="new">جديد <kbd>[F3]</kbd></button>' +
        '<button type="button" class="it-btn" data-act="edit">تعديل <kbd>[F4]</kbd></button>' +
        '<button type="button" class="it-btn" data-act="del">حذف <kbd>[F5]</kbd></button>' +
        '<span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button>' +
      '</div></div>';
  }
  function $q(id) { var b = ui.body(); return b ? b.querySelector('#' + id) : null; }
  function msg(t, bad) { var m = $q('itMsg'); if (m) { m.textContent = t || ''; m.className = 'it-msg' + (bad ? ' ag-err' : ''); } }

  function terms(q) { return q.split(/[\s,()*"\\%_]+/).map(clean).filter(Boolean).slice(0, 6); }   // الأقواس وأخواتها بتفصل الكلام، مش بتلزقه
  function merge(lists) {
    var seen = {}, out = [];
    lists.forEach(function (l) { (l || []).forEach(function (r) { if (!seen[r.id]) { seen[r.id] = 1; out.push(r); } }); });
    return out;
  }
  function byBarcode(b) {
    if (!b) return Promise.resolve([]);
    return window.AgzaGs1.ids(ui.call, b).then(function (r) { return r.length ? ui.call('/v_item_list?select=' + COLS + '&id=in.(' + r.join(',') + ')') : []; });
  }
  function fetchRows(q) {
    if (q.charAt(0) === '@') return byBarcode(clean(q.slice(1)));
    var ts = terms(q);
    var list = function (first) {   // first: الكلمة الأولى في أول الاسم (زي فارما فلاي)، وإلا في أي حتة
      var and = ts.length ? '&and=' + encodeURIComponent('(' + ts.map(function (t, i) { var a = first && !i ? '' : '*'; return 'or(name_en.ilike.' + a + t + '*,name_ar.ilike.' + a + t + '*)'; }).join(',') + ')') : '';
      return ui.call('/v_item_list?select=' + COLS + (st.old ? '' : '&active=eq.true') + and + '&order=name_en.asc&limit=' + (MAX + 1));
    };
    // الأسماء اللي بتبدأ باللي اتكتب الأول، وبعدها اللي فيها الكلام في النص
    var byName = ts.length ? Promise.all([list(true), list(false)]).then(function (r) { return merge(r).slice(0, MAX + 1); }) : list(false);
    var num = digits(q).replace(/\s+/g, '');
    if (/^\d{1,14}$/.test(num)) {     // رقم: كود الصنف الأول، والباركود لو طويل (الاسكانر بيكتب رقم وEnter): باركود العلبة 13 رقم، وملصقها 10
      var code = num.length > 9 ? Promise.resolve([]) : ui.call('/v_item_list?select=' + COLS + '&id=eq.' + Number(num));
      var bar = num.length >= 6 ? byBarcode(num) : Promise.resolve([]);
      return Promise.all([code, bar, byName]).then(merge);
    }
    return byName.then(function (rows) { return M.soundItems(ui, q, COLS, rows, { all: st.old, limit: 100, mid: true }); });   // العربي (المتقال) بيلاقي الاسم الإنجليزي بنطقه
  }
  function search(q) {
    if (q == null && !$q('itQ')) return Promise.resolve();   // الشاشة اتقفلت قبل ما البحث يبدأ (كتب وقفل على طول)
    q = (q == null ? $q('itQ').value : q).trim();
    clearTimeout(st.timer);
    st.q = q; st.sel = -1; st.entered = false; st.after = false; st.busy = !!q;
    var token = ++st.seq;
    if (!q) { st.rows = []; renderRows(); msg('اكتب حروف من اسم الصنف: القريبين منها بيظهروا وانت بتكتب'); return Promise.resolve(); }
    msg('بدوّر…');
    return fetchRows(q).then(function (rows) {
      if (token !== st.seq) return;
      st.busy = false; st.rows = rows || []; st.sel = st.rows.length ? 0 : -1;
      renderRows();
      if (st.after && selected() && !st.card && !st.adv && $q('itQ').value.trim() === q) { st.after = false; msg(''); if (!pickNow()) openCard(selected().id); return; }   // Enter مرتين ورا بعض قبل ما النتيجة تيجي
      msg(!st.rows.length ? 'مفيش صنف بالاسم أو الكود ده' : st.rows.length > MAX ? 'النتيجة أكتر من ' + MAX + ' صنف: ضيّق البحث' : '');
    }).catch(function (e) { if (token === st.seq) st.busy = false; if (token === st.seq && e.message !== '401') msg(err(e), true); });
  }
  function renderRows() {
    var tb = $q('itRows'), rows = st.rows.slice(0, MAX);
    tb.innerHTML = rows.map(function (r, i) {
      var ar = r.name_ar && r.name_ar !== r.name_en ? '<small>' + esc(r.name_ar) + '</small>' : '';
      var neg = Number(r.onhand_units) < 0;
      return '<tr data-i="' + i + '" class="' + (i === st.sel ? 'sel ' : '') + (r.active ? '' : 'off') + '">' +
        '<td dir="ltr">' + esc(r.id) + '</td><td>' + M.pic(r.id) + '<span>' + esc(r.name_en) + '</span>' + ar + (r.active ? '' : '<em>ملغى</em>') + '</td>' +
        '<td dir="ltr">' + esc(money(r.public_price)) + '</td><td class="' + (neg ? 'ag-bad' : '') + '">' + (neg ? '<bdi dir="ltr">' + esc(stockText(r)) + '</bdi>' : esc(stockText(r))) + '</td></tr>';
    }).join('');
    $q('itCount').textContent = st.rows.length > MAX ? MAX + '+' : String(st.rows.length);
    drawStat();
  }
  // «ل» + «البيع» = «للبيع»
  function toFrom() { var f = (st.pick && st.pick.from) || 'الشاشة اللي قبلها'; return f.indexOf('ال') === 0 ? 'ل' + f.slice(1) : 'ل' + f; }
  function drawStat() {
    var s = $q('itStat'), r = selected(); if (!s) return;
    s.textContent = r ? 'الصنف: ' + r.name_en + ' · كود ' + r.id + ' · سعر البيع ' + money(r.public_price) + ' · الموجود ' + stockText(r) + (r.category ? ' · ' + r.category : '') + (r.active ? '' : ' · ملغى') : '';
  }
  // «اختيار»: الصنف المعلّم يرجع للشاشة اللي فتحت الأصناف (st.pick)، والأصناف بتتقفل
  function pickNow() {
    var r = selected(), p = st.pick;
    if (!p) return false;
    if (!r) { msg('اختار صنف من القايمة الأول', true); return true; }
    if (!r.active) { msg('الصنف ده ملغى: مايتختارش', true); return true; }
    st.pick = null; ui.closeWindow(); p.take(r);
    return true;
  }
  function moveSel(d) {
    if (!st.rows.length) return;
    st.entered = true;
    st.sel = Math.max(0, Math.min(Math.min(st.rows.length, MAX) - 1, (st.sel < 0 ? 0 : st.sel + d)));
    Array.prototype.forEach.call($q('itRows').children, function (tr, i) { tr.classList.toggle('sel', i === st.sel); });
    var tr = $q('itRows').children[st.sel];
    if (tr && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' });
    drawStat();
  }
  function selected() { return st.sel >= 0 ? st.rows[st.sel] : null; }

  function askList(text, yes) {
    var box = $q('itAsk');
    box.innerHTML = '<div class="it-ask"><span>' + esc(text) + '</span><button type="button" class="it-btn" data-ask="yes">نعم</button><button type="button" class="it-btn it-soft" data-ask="no">لا</button></div>';
    box.querySelector('[data-ask="yes"]').addEventListener('click', function () { box.innerHTML = ''; var q = $q('itQ'); if (q) q.focus(); yes(); });
    box.querySelector('[data-ask="no"]').addEventListener('click', function () { box.innerHTML = ''; var q = $q('itQ'); if (q) q.focus(); });
    box.querySelector('[data-ask="no"]').focus();
  }
  // زي فارما فلاي: الصنف اللي اتباع أو اتشرى أو ليه أي حركة مابيتلغيش من «حذف»
  // («هذاالصنف لا يمكن الغائه حيث تم استخدامه فى المبيعات / المشتريات / البرنامج»)؛ اللي مالوش حركة بيسأل «متأكد من الغاء هذا الصنف؟»
  function usedIn(id) {
    var one = function (types) {
      return ui.call('/v_item_card?item_id=eq.' + Number(id) + (types ? '&doc_type=in.(' + types + ')' : '') + '&select=doc_type&limit=1').then(function (r) { return !!(r && r.length); });
    };
    return one('sale,sale_return').then(function (s) {
      if (s) return 'المبيعات';
      return one('purchase,purchase_return').then(function (p) { return p ? 'المشتريات' : one('').then(function (a) { return a ? 'البرنامج' : ''; }); });
    });
  }
  function deleteItem() {
    var r = selected();
    if (!r) { msg('اختار صنف من القايمة الأول', true); return; }
    if (!r.active) { msg('الصنف ده ملغى فعلًا', true); return; }
    if (!canEdit()) { msg(NOEDIT, true); return; }
    usedIn(r.id).then(function (where) {
      if (where) { msg('هذاالصنف لا يمكن الغائه حيث تم استخدامه فى ' + where + '. لو مش هتستعمله تاني: علّم «أرشيفي» من «خيارات [F4]» في كارته', true); return; }
      confirmDelete(r);
    }).catch(function (e) { msg(err(e), true); });
  }
  function confirmDelete(r) {
    askList('متأكد من الغاء هذا الصنف؟ («' + r.name_en + '»: ما يظهرش في البحث ولا البيع)', function () {
      ui.call('/items?id=eq.' + Number(r.id), { method: 'PATCH', body: { active: false }, headers: { Prefer: 'return=representation' } })
        .then(function (rows) {
          if (!rows || !rows.length) throw new Error(NOEDIT);
          msg('الصنف اتلغى'); return search(st.q);
        }).catch(function (e) { msg(err(e), true); });
    });
  }

  // ------------------------------------------------------------------ الكارت
  function cats() {
    if (st.cats) return Promise.resolve(st.cats);
    return ui.call('/categories?select=id,no,name_ar&active=eq.true&order=name_ar.asc').then(function (r) { st.cats = r || []; return st.cats; });
  }
  // «نوعية الصنف» (التصنيف الأساسي)
  function mains() {
    if (st.mains) return Promise.resolve(st.mains);
    return ui.call('/main_categories?select=id,no,name,active&order=name.asc').then(function (r) { st.mains = r || []; return st.mains; }).catch(function () { return []; });
  }
  // الموردين لـ«المورد / المصنع» و«اظهار بنواقص مورد» (حقيبة المورد)
  function sups() {
    if (st.sups) return Promise.resolve(st.sups);
    return ui.call('/suppliers?select=id,name,active&order=name.asc').then(function (r) { st.sups = r || []; return st.sups; }).catch(function () { return []; });
  }
  // أنواع «ضريبة القيمة المضافة» لـ«تطبيق ضريبة القيمة المضافة» (vat.js)
  function vats() {
    if (st.vats) return Promise.resolve(st.vats);
    return ui.call('/vat_types?select=id,name,pct,active&order=name.asc').then(function (r) { st.vats = r || []; return st.vats; }).catch(function () { return []; });
  }
  function fromRow(r) {
    return { name_en: r.name_en || '', name_ar: r.name_ar || '', category_id: r.category_id == null ? '' : String(r.category_id),
      main_category_id: r.main_category_id == null ? '' : String(r.main_category_id), supplier_id: r.supplier_id == null ? '' : String(r.supplier_id),
      pack_parts: String(r.pack_parts == null ? 1 : r.pack_parts), public_price: r.public_price == null ? '' : money(r.public_price),
      is_fridge: !!r.is_fridge, track_stock: r.track_stock !== false, variable_price: !!r.variable_price, active: r.active !== false,
      // «نواقص و باركود [F3]» زي فارما فلاي: اليومية (كل الشركات) والعامة وحقيبة مورد، وحد الطلب بالعلب، وملاحظات التقرير
      reorder_visible: !!r.reorder_visible, reorder_general: !!r.reorder_general, bag_on: r.bag_id != null, bag_id: r.bag_id == null ? '' : String(r.bag_id),
      min_stock: r.min_stock ? String(Number(r.min_stock)) : '', reorder_note: r.reorder_note || '',
      // خانات فارما فلاي (2026-12-09): الرف والدرج، أقصى حد وحجم الطلب، التنبيه قبل الصلاحية، حظر البيع
      rack: r.rack == null ? '' : String(r.rack), drawer: r.drawer == null ? '' : String(r.drawer), weight: r.weight == null ? '' : String(Number(r.weight)),
      max_stock: r.max_stock ? String(Number(r.max_stock)) : '', order_size: r.order_size ? String(Number(r.order_size)) : '',
      // «كوتة المبيعات» و«اقل مبيعات من الصنف» بالعلب (فاضي = من غير)
      daily_quota: r.daily_quota ? String(Number(r.daily_quota)) : '', monthly_quota: r.monthly_quota ? String(Number(r.monthly_quota)) : '', min_sale: r.min_sale ? String(Number(r.min_sale)) : '',
      expiry_alert_months: r.expiry_alert_months == null ? '' : String(r.expiry_alert_months), sale_blocked: !!r.sale_blocked,
      // «تطبيق تاريخ للصلاحية» (فاضي في الدفتر = متعلّم، زي أغلب الأصناف)
      has_expiry: r.has_expiry !== false,
      // «اظهار بتقرير محتويات المخزون» (فارما فلاي ShowInStock): مقفول = الصنف مايطلعش في «طباعة محتويات المخزون»
      in_stock_report: r.in_stock_report !== false,
      // «تطبيق ضريبة القيمة المضافة» ونوعها (فاضي = من غير ضريبة)
      vat_on: r.vat_id != null, vat_id: r.vat_id == null ? '' : String(r.vat_id),
      // التكلفة زي فارما فلاي: «نسبة الخصم» و«إضافى» (%) و«الضريبة» (قيمة في العلبة)
      buy_discount: r.buy_discount ? String(Number(r.buy_discount)) : '', buy_extra_discount: r.buy_extra_discount ? String(Number(r.buy_extra_discount)) : '',
      buy_tax: r.buy_tax ? String(Number(r.buy_tax)) : '',
      // تاب «أخرى»: «ملاحظات» (xMemo)، و«حساب الارباح» (فاضي = آخر فاتورة شرا: قانون التكلفة)
      notes: r.notes || '', profit_method: r.profit_method || '', profit_value: r.profit_value == null ? '' : String(Number(r.profit_value)),
      // «صنف له رقم متسلسل» و«صنف له ضمان» ومعلوماته
      has_serial: !!r.has_serial, has_guaranty: !!r.has_guaranty, guaranty_info: r.guaranty_info || '',
      // تاب «مكونات»: «مادة خام تستخدم لصناعة صنف» (بتتحفظ مع الكارت)
      raw_material: !!r.raw_material,
      // «مبيعات الجملة» (فارما فلاي Discount1 / Discount2): خصم الجملة وخصم الموزع على سعر الجمهور
      wholesale_disc: r.wholesale_disc ? String(Number(r.wholesale_disc)) : '', dist_disc: r.dist_disc ? String(Number(r.dist_disc)) : '' };
  }
  // «سعر التكلفة» في الكارت زي فارما فلاي: (السعر − الضريبة) × (1 − الخصم%) × (1 − الإضافى%) + الضريبة
  function cardCost(price, d, e, t) {
    var p = parseNum(price); if (p == null || !isFinite(p) || p <= 0) return null;
    var dd = parseNum(d) || 0, ee = parseNum(e) || 0, tt = parseNum(t) || 0;
    return Math.round(((p - tt) * (1 - dd / 100) * (1 - ee / 100) + tt) * 100) / 100;
  }
  // مين يشوف التكاليف: نفس «حركة مشتريات هذا الصنف» [F9]
  function canCost() { var s = ui.session || {}; return s.role === 'owner' || (s.role !== 'cashier' && !(s.perms && s.perms.show_cost === false)); }
  // «مبيعات الجملة»: السعر بعد الخصم (للعرض بس؛ الفاتورة بتحسبه من الدفتر)
  function wsPrice(price, d) { var p = parseNum(price), x = parseNum(d) || 0; return p == null || !isFinite(p) || p <= 0 || !isFinite(x) ? '' : money(Math.round(p * (100 - x)) / 100); }
  function wsBox(f) {
    var row = function (k, label, out, plabel) {
      return '<div class="it-row">' + numBox(k, label, f[k]) + '<label class="it-f">' + plabel + '<input id="' + out + '" class="it-num" dir="ltr" readonly tabindex="-1" value="' + esc(wsPrice(f.public_price, f[k])) + '"></label></div>';
    };
    return '<div class="it-ws"><div class="it-ofhead"><b>مبيعات الجملة</b></div>' + row('wholesale_disc', 'خصم الجملة %', 'itWsPrice', 'سعر الجملة') + row('dist_disc', 'خصم الموزع %', 'itDistPrice', 'سعر الموزع') +
      '<p class="ag-muted it-note" title="بيتحسب في «مبيعات الجملة» لعميل نوع تسعيره «سعر الجملة» أو «سعر الموزع». الخصم الفاضي = «خصم السطر» اللي في كارت العميل.">بيتحسب في «مبيعات الجملة» لعميل نوع تسعيره «سعر الجملة» أو «سعر الموزع». الخصم الفاضي = «خصم السطر» اللي في كارت العميل.</p></div>';
  }
  function updWs() {
    var c = st && st.card; if (!c || !c.wrap) return;
    var q = function (k) { return c.wrap.querySelector('[data-f="' + k + '"]'); }, a = c.wrap.querySelector('#itWsPrice'), b = c.wrap.querySelector('#itDistPrice');
    if (a) a.value = wsPrice(q('public_price').value, q('wholesale_disc').value);
    if (b) b.value = wsPrice(q('public_price').value, q('dist_disc').value);
  }
  function numBox(k, label, v, whole) {   // whole: رقم صحيح (الرف والدرج والشهور)، وإلا علب بكسور
    return '<label class="it-f">' + label + '<input class="it-num" data-f="' + k + '" inputmode="' + (whole ? 'numeric' : 'decimal') + '" dir="ltr" value="' + esc(v) + '"' +
      (whole ? '' : ' placeholder="0"') + ' autocomplete="off"></label>';
  }
  // «..» جنب «نوعية الصنف» و«فئة التصنيف» و«المورد / المصنع» زي فارما فلاي (اختيار نوعية / CatSelectionList / اختيار مورد):
  // شباك فيه «اكتب جزء من الاسم المراد البحث عنه»، الأسهم تختار، Enter أو دوستين ينزّلوا الاختيار في الكارت (والحفظ بـ F10)
  var PICKS = {
    main: { f: 'main_category_id', title: 'اختيار نوعية الصنف', load: function () { return mains(); } },
    cat: { f: 'category_id', title: 'اختيار فئة الأصناف', load: function () { return cats(); } },
    sup: { f: 'supplier_id', title: 'اختيار مورد', load: function () { return sups(); } }
  };
  var pickName = function (x) { return x.name_ar != null ? x.name_ar : x.name; };
  function pickBox(kind, label, list, cur) {
    var P = PICKS[kind], x = (list || []).filter(function (y) { return String(y.id) === cur; })[0];
    return '<div class="it-f it-pickf"><span>' + label + '</span><div class="it-pickrow"><input type="hidden" data-f="' + P.f + '" value="' + esc(cur) + '">' +
      '<output data-name="' + P.f + '" dir="auto" data-c="pick-' + kind + '">' + esc(x ? pickName(x) : '') + '</output>' +
      '<button type="button" class="it-btn it-soft" data-c="pick-' + kind + '" aria-label="اختيار ' + label + '">..</button></div></div>';
  }
  // شباك «..» (الكارت و«بحث عن صنف»): «اكتب جزء من الاسم المراد البحث عنه»، الأسهم تختار، Enter أو دوستين ياخدوا.
  // allLabel: أول سطر «الكل» (في البحث = من غير الفلتر ده)؛ onTake بياخد null ساعتها
  function pickWin(host, title, load, cur, onTake, allLabel) {
    var all = [], shown = [], at = 0;
    var sub = subWin(title, true, host);
    sub.querySelector('.it-card > p').outerHTML = '<label class="it-f">بحث<input class="it-pickq" dir="auto" autocomplete="off" spellcheck="false" placeholder="اكتب جزء من الاسم المراد البحث عنه"></label>' +
      '<div class="it-gridwrap it-pick"><table class="it-grid"><thead><tr><th>الاسم</th><th>الكود</th></tr></thead><tbody></tbody></table></div>';
    var q = sub.querySelector('.it-pickq'), tb = sub.querySelector('.it-pick tbody');
    var code = function (x) { return x.all ? '' : x.no == null ? x.id : x.no; };
    var draw = function () {
      at = Math.max(0, Math.min(at, shown.length - 1));
      tb.innerHTML = shown.map(function (x, i) {
        return '<tr data-p="' + i + '"' + (i === at ? ' class="sel"' : '') + '><td dir="auto">' + esc(pickName(x)) + '</td><td dir="ltr">' + esc(code(x)) + '</td></tr>';
      }).join('') || '<tr><td colspan="2" class="ag-muted">مفيش اسم فيه «' + esc(q.value.trim()) + '»</td></tr>';
      var on = tb.querySelector('tr.sel'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    };
    // اللي بيبدأ باللي اتكتب الأول (زي فارما فلاي: T ← TABLETS)، وبعده اللي فيه الكلام في النص
    var filter = function () {
      var w = q.value.trim().toLowerCase(), at0 = function (x) { return String(pickName(x)).toLowerCase().indexOf(w); };
      shown = all.filter(function (x) { return x.all || !w || at0(x) >= 0 || String(code(x)) === w; });
      if (w) shown = shown.filter(function (x) { return x.all || at0(x) === 0; }).concat(shown.filter(function (x) { return !x.all && at0(x) !== 0; }));
      at = 0; draw();
    };
    var take = function (i) {
      var x = shown[i];
      if (!x) return;
      if (sub.parentNode) sub.parentNode.removeChild(sub);
      onTake(x.all ? null : x);
    };
    q.addEventListener('input', filter);
    // الدوسة بتعلّم السطر من غير ما ترسم الجدول تاني (عشان الدوستين يوصلوا لنفس السطر)
    tb.addEventListener('click', function (e) {
      var tr = e.target.closest('tr[data-p]'); if (!tr) return;
      at = Number(tr.getAttribute('data-p'));
      Array.prototype.forEach.call(tb.children, function (x) { x.classList.toggle('sel', x === tr); });
      q.focus();
    });
    tb.addEventListener('dblclick', function (e) { var tr = e.target.closest('tr[data-p]'); if (tr) take(Number(tr.getAttribute('data-p'))); });
    sub.addEventListener('keydown', function (e) {
      var step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key];
      if (step) { at += step; draw(); e.preventDefault(); } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); take(at); }
    });
    load().then(function (list) {
      if (!sub.parentNode) return;
      // الموقوف مايظهرش (إلا لو هو اللي متختار دلوقتي)
      all = (allLabel ? [{ id: '', name: allLabel, all: true }] : []).concat((list || []).filter(function (x) { return x.active !== false || String(x.id) === cur; }));
      shown = all.slice(); at = Math.max(0, shown.findIndex(function (x) { return String(x.id) === cur; }));
      draw(); q.focus();
    }).catch(function (e) { tb.innerHTML = '<tr><td colspan="2" class="ag-err">' + esc(err(e)) + '</td></tr>'; });
  }
  // then: بعد الاختيار (سلسلة Enter في الكارت بتكمّل على الخانة اللي بعدها زي فارما فلاي)
  function pick(kind, then) {
    var c = st.card, P = PICKS[kind];
    if (!c || !c.form || !P) return;
    pickWin(c.wrap, P.title, P.load, c.wrap.querySelector('[data-f="' + P.f + '"]').value, function (x) {
      setPick(kind, x);
      if (then) { then(); return; }
      var b = c.wrap.querySelector('button[data-c="pick-' + kind + '"]'); if (b) b.focus();
    });
  }
  function setPick(kind, x) {
    var c = st.card, P = PICKS[kind];
    c.wrap.querySelector('[data-f="' + P.f + '"]').value = String(x.id);
    c.wrap.querySelector('output[data-name="' + P.f + '"]').textContent = pickName(x);
    cmsg('');
  }
  // كارت الصنف بـ Enter زي فارما فلاي (طريقته 2026-11-08 في PHARMAFLY_PURCHASE_FLOW.md، وروبوت الكارت الجديد NEW_CARD.ps1):
  // الاسم ← التفصيلى ← «نوعية الصنف» (Enter = «غير مخصص» لو فاضية) ← «فئة التصنيف» (Enter يفتح «اختيار فئة الأصناف») ←
  // «المورد / المصنع» (Enter يفتح «اختيار مورد») ← الوحدات بالعبوة ← طباعة لواصق ← تطبيق الصلاحية ← الضريبة ← سعر البيع ← الخصم ← الإضافى ← «حفظ [F10]»
  var CHAIN = ['[data-f="name_en"]', '[data-f="name_ar"]', 'button[data-c="pick-main"]', 'button[data-c="pick-cat"]', 'button[data-c="pick-sup"]',
    '[data-f="pack_parts"]', '.it-firstopts [data-c="labels"]', '[data-f="has_expiry"]', '[data-f="vat_on"]', '[data-f="public_price"]',
    '[data-f="buy_discount"]', '[data-f="buy_extra_discount"]', '.it-bottom [data-c="save"]'];
  function chainNext(i) {
    var c = st.card;
    for (var k = i + 1; k < CHAIN.length; k++) {
      var x = c.wrap.querySelector(CHAIN[k]);
      if (!x || x.disabled || x.closest('.it-costs[hidden]')) continue;
      if (x.closest('.it-pane[hidden]')) showTab(0);
      x.focus(); if (x.select) x.select();
      return;
    }
  }
  function cardEnter(t) {
    var c = st.card;
    if (!c || !c.form || !t || !t.closest || t.closest('.it-sub') || !c.wrap.contains(t)) return false;
    var i = -1;
    CHAIN.some(function (s, k) { if (c.wrap.querySelector(s) === t) { i = k; return true; } return false; });
    if (i < 0 || i === CHAIN.length - 1) return false;   // «حفظ»: الدوسة العادية
    var m = /pick-(\w+)/.exec(CHAIN[i]), go = function () { if (st && st.card === c) chainNext(i); };
    if (m && m[1] === 'main') {
      if (c.wrap.querySelector('[data-f="main_category_id"]').value) { go(); return true; }
      mains().then(function (ms) {
        if (!st || st.card !== c) return;
        var live = (ms || []).filter(function (x) { return x.active !== false; });
        var x = live.filter(function (y) { return clean(y.name) === 'غير مخصص'; })[0] || (live.length === 1 ? live[0] : null);
        if (x) { setPick('main', x); go(); } else pick('main', go);
      });
      return true;
    }
    if (m) { pick(m[1], go); return true; }
    go();
    return true;
  }

  // «بحث [F2]» = شباك «بحث عن صنف» زي فارما فلاي (ItemSearcher): الاسم، المورد «..»، الفئة «..»، السعر من / الى، باركود،
  // «بحث فى الأصناف الأرشيفية» (الملغى) و«[F3] البحث فى وسط الاسم». النتيجة بتنزل في قايمة الأصناف، و«خروج» / Esc يقفله
  function advBox(k, label) {
    return '<div class="it-f it-pickf"><span>' + label + '</span><div class="it-pickrow"><output class="ag-muted" data-v="pick-' + k + '" dir="auto">الكل</output>' +
      '<button type="button" class="it-btn it-soft" data-v="pick-' + k + '" aria-label="اختيار ' + label + '">..</button></div></div>';
  }
  function advOpen() {
    if (!st || st.card) return;
    advClose();
    var w = document.createElement('div');
    w.className = 'it-cardwrap it-adv';
    w.innerHTML = '<div class="it-card"><div class="it-cardbar"><b>بحث عن صنف</b><button type="button" class="ag-close" data-v="exit" aria-label="خروج">×</button></div>' +
      '<label class="it-f">الاسم<input data-v="name" dir="auto" autocomplete="off" spellcheck="false"></label>' +
      '<div class="it-row it-picks">' + advBox('sup', 'المورد') + advBox('cat', 'الفئة') + '</div>' +
      '<div class="it-row"><label class="it-f">السعر من<input class="it-num" data-v="p1" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
        '<label class="it-f">السعر الى<input class="it-num" data-v="p2" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
        '<label class="it-f">باركود<input data-v="bar" dir="ltr" autocomplete="off"></label></div>' +
      '<div class="it-row it-advchk"><label class="it-chk"><input type="checkbox" data-v="old"' + (st.old ? ' checked' : '') + '> بحث فى الأصناف الأرشيفية</label>' +
        '<label class="it-chk"><input type="checkbox" data-v="mid" checked> البحث فى وسط الاسم <kbd>[F3]</kbd></label>' +
        '<label class="it-chk"><input type="checkbox" data-v="smart"' + (window.AgzaMedia.smartOn() ? ' checked' : '') + '> البحث الذكى <kbd>[F2]</kbd></label></div>' +
      '<p class="it-msg it-advmsg" role="status"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn it-main" data-v="find">بحث <kbd>[Enter]</kbd></button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-v="exit">خروج</button></div></div>';
    ui.win().appendChild(w);
    st.adv = { wrap: w, sup: null, cat: null };
    w.addEventListener('click', function (e) {
      var t = e.target.closest('[data-v]'); if (!t || t.closest('.it-sub')) return;
      var k = t.getAttribute('data-v');
      if (k === 'exit') advClose(); else if (k === 'find') advRun(); else if (k === 'pick-sup' || k === 'pick-cat') advPick(k.slice(5));
    });
    w.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.target.closest('.it-sub')) { e.preventDefault(); e.stopPropagation(); advRun(); }
    });
    var name = w.querySelector('[data-v="name"]');
    name.value = $q('itQ').value.trim().charAt(0) === '@' ? '' : $q('itQ').value.trim();
    name.focus(); name.select();
  }
  function advClose() {
    if (!st || !st.adv) return;
    if (st.adv.wrap.parentNode) st.adv.wrap.parentNode.removeChild(st.adv.wrap);
    st.adv = null;
    var q = $q('itQ'); if (q) q.focus();
  }
  function advPick(k) {
    var a = st.adv; if (!a) return;
    pickWin(a.wrap, k === 'sup' ? 'اختيار مورد' : 'اختيار فئة الأصناف', k === 'sup' ? sups : cats, a[k] ? String(a[k].id) : '', function (x) {
      a[k] = x;
      var o = a.wrap.querySelector('output[data-v="pick-' + k + '"]');
      o.textContent = x ? pickName(x) : 'الكل'; o.classList.toggle('ag-muted', !x);
      var bt = a.wrap.querySelector('button[data-v="pick-' + k + '"]'); if (bt) bt.focus();
    }, k === 'sup' ? 'كل الموردين' : 'كل الفئات');
  }
  function advRun() {
    var a = st.adv; if (!a || a.busy) return;
    var w = a.wrap, v = function (k) { return w.querySelector('[data-v="' + k + '"]'); };
    var amsg = function (t) { var m = w.querySelector('.it-advmsg'); m.textContent = t || ''; m.className = 'it-msg it-advmsg' + (t ? ' ag-err' : ''); };
    var name = v('name').value.trim(), p1 = parseNum(v('p1').value), p2 = parseNum(v('p2').value), bar = clean(v('bar').value), old = v('old').checked, mid = v('mid').checked;
    if (p1 != null && !(p1 >= 0)) { amsg('السعر رقم'); v('p1').focus(); return; }
    if (p2 != null && !(p2 >= 0)) { amsg('السعر رقم'); v('p2').focus(); return; }
    if (p1 != null && p2 != null && p1 > p2) { amsg('«السعر من» أكبر من «السعر الى»'); v('p1').focus(); return; }
    var ts = terms(name), smart = v('smart').checked;
    window.AgzaMedia.setSmart(smart);
    if (!ts.length && !a.sup && !a.cat && p1 == null && p2 == null && !bar) { amsg('اكتب جزء من الاسم، أو اختار مورد أو فئة، أو اكتب سعر أو باركود'); v('name').focus(); return; }
    var f = [];
    if (!old) f.push('active=eq.true');
    if (a.sup) f.push('supplier_id=eq.' + Number(a.sup.id));
    if (a.cat) f.push('category_id=eq.' + Number(a.cat.id));
    if (p1 != null) f.push('public_price=gte.' + p1);
    if (p2 != null) f.push('public_price=lte.' + p2);
    // من غير «وسط الاسم»: الكلمة الأولى في أول الاسم (Name like 'x%')، والباقي في أي حتة
    if (ts.length && smart) f.push('and=' + encodeURIComponent(window.AgzaMedia.smartAnd(name, mid)));
    else if (ts.length) f.push('and=' + encodeURIComponent('(' + ts.map(function (x, i) { var s = mid || i ? '*' : ''; return 'or(name_en.ilike.' + s + x + '*,name_ar.ilike.' + s + x + '*)'; }).join(',') + ')'));
    var only = bar ? window.AgzaGs1.ids(ui.call, bar) : Promise.resolve(null);
    a.busy = true; amsg('');
    var token = ++st.seq;
    only.then(function (ids) {
      if (ids && !ids.length) return { rows: [] };
      if (ids) f.push('id=in.(' + ids.join(',') + ')');
      return ui.call('/items?select=id&' + f.join('&') + '&order=name_en.asc&limit=' + (MAX + 1)).then(function (r) {
        if (!r || !r.length) return { rows: [] };
        return ui.call('/v_item_list?select=' + COLS + '&id=in.(' + r.map(function (x) { return Number(x.id); }).join(',') + ')&order=name_en.asc').then(function (rows) { return { rows: rows || [] }; });
      });
    }).then(function (res) {
      if (st.adv !== a) return;
      a.busy = false;
      if (token !== st.seq) return;
      if (!res.rows.length) { amsg('مفيش صنف بالشروط دي'); v('name').focus(); return; }
      clearTimeout(st.timer);
      st.old = old; $q('itOld').checked = old;
      st.q = name; $q('itQ').value = name;
      st.rows = res.rows; st.sel = 0; st.entered = true;
      renderRows();
      advClose();
      msg(res.rows.length > MAX ? 'النتيجة أكتر من ' + MAX + ' صنف: ضيّق البحث' : 'نتيجة البحث: ' + res.rows.length + ' صنف. الأسهم تختار، وEnter ' + (st.pick ? 'يختار الصنف' : 'يفتح كارت الصنف'));
    }).catch(function (e) { if (st.adv === a) { a.busy = false; if (e.message !== '401') amsg(err(e)); } });
  }
  function cardHtml(c, cs, ss, ms, vs) {
    var f = c.form;
    var live = (vs || []).filter(function (x) { return x.active !== false || String(x.id) === f.vat_id; });
    var vopts = (live.length === 1 ? '' : '<option value="">— اختار نوع الضريبة —</option>') + live.map(function (x) {
      return '<option value="' + x.id + '"' + (String(x.id) === f.vat_id ? ' selected' : '') + '>' + esc(x.name) + ' (' + Number(x.pct) + '%)</option>';
    }).join('');
    var sopts = '<option value="">— اختار المورد —</option>' + (ss || []).filter(function (x) { return x.active !== false || String(x.id) === f.bag_id; }).map(function (x) {
      return '<option value="' + x.id + '"' + (String(x.id) === f.bag_id ? ' selected' : '') + '>' + esc(x.name) + '</option>';
    }).join('');
    function chk(k, label, on) { return '<label class="it-chk"><input type="checkbox" data-f="' + k + '"' + (on ? ' checked' : '') + '> ' + label + '</label>'; }
    return '<div class="it-card it-tabbed">' +
      '<div class="it-cardbar"><b>بيانات صنف</b><button type="button" class="ag-close" data-c="exit" aria-label="خروج">×</button></div>' +
      '<div class="it-idrow">' + (c.id ? M.pic(c.id, 'big') : '') + '<label class="it-f it-code">كود الصنف<input id="itCode" dir="ltr"' + (c.id ? ' readonly value="' + esc(c.id) + '"' : ' inputmode="numeric" maxlength="9" autocomplete="off" value="" placeholder="تلقائي"') + '></label>' +
        '<label class="it-f it-grow">اسم الصنف<input data-f="name_en" maxlength="250" value="' + esc(f.name_en) + '" autocomplete="off"></label>' +
        '<button type="button" class="it-btn it-soft it-oldname" data-c="oldname"' + (c.nameOld ? '' : ' hidden') + '>الرجوع للاسم القديم</button></div>' +
      '<div class="it-tabs" role="tablist">' + TABS.map(function (t, i) {
        return '<button type="button" role="tab" class="it-tab' + (i === c.tab ? ' on' : '') + '" data-tab="' + i + '">' + t + ' <kbd>[F' + (i + 2) + ']</kbd></button>';
      }).join('') + '</div>' +
      '<div class="it-pane" data-pane="0"' + (c.tab === 0 ? '' : ' hidden') + '>' +
        '<label class="it-f">اسم الصنف التفصيلى<input data-f="name_ar" dir="auto" maxlength="250" value="' + esc(f.name_ar) + '" autocomplete="off"></label>' +
        '<div class="it-row it-picks">' + pickBox('main', 'نوعية الصنف', ms, f.main_category_id) + pickBox('cat', 'فئة التصنيف', cs, f.category_id) + '</div>' +
        pickBox('sup', 'المورد / المصنع', ss, f.supplier_id) +
        '<div class="it-row"><label class="it-f">سعر البيع<input class="it-num it-lcd" data-f="public_price" inputmode="decimal" dir="ltr" value="' + esc(f.public_price) + '" autocomplete="off"></label>' +
          '<label class="it-f">الوحدات بالعبوة<input class="it-num" data-f="pack_parts" inputmode="numeric" dir="ltr" value="' + esc(f.pack_parts) + '" autocomplete="off"></label>' +
          '<label class="it-f">سعر القطعة<input id="itPartPrice" dir="ltr" readonly tabindex="-1" value="' + partPrice(f.public_price, f.pack_parts) + '"></label>' +
          (c.id ? '<button type="button" class="it-btn it-soft it-oldprice" data-c="oldprice">الرجوع لسعر البيع القديم</button>' : '') + '</div>' +
        // زي فارما فلاي: «طباعة ملصقات» و«تطبيق الصلاحية» و«الضريبة» في المواصفات العامة، وEnter بيعدّي عليهم من الوحدات للسعر (2026-12-17)
        '<div class="it-row it-bagrow it-firstopts"><button type="button" class="it-btn it-soft" data-c="labels">طباعة لواصق <kbd>[F7]</kbd></button>' +
          chk('has_expiry', 'تطبيق تاريخ للصلاحية', f.has_expiry) + chk('vat_on', 'تطبيق ضريبة القيمة المضافة', f.vat_on) +
          '<label class="it-f">نوع الضريبة<select data-f="vat_id"' + (f.vat_on ? '' : ' disabled') + '>' + (vopts || '<option value="">— مفيش أنواع ضريبة —</option>') + '</select></label></div>' +
        '<div class="it-row">' + numBox('rack', 'الرف', f.rack, true) + numBox('drawer', 'الدرج', f.drawer, true) + numBox('weight', 'الوزن', f.weight) + '</div>' +
        '<div class="it-costs"' + (canCost() ? '' : ' hidden') + '>' +
          '<div class="it-row it-discby"><span class="it-f">الخصم</span><label class="it-chk"><input type="radio" name="itDiscBy" value="pct" checked> خصم بالنسبة</label>' +
            '<label class="it-chk"><input type="radio" name="itDiscBy" value="val"> خصم بالقيمة</label></div>' +
          '<div class="it-row">' + numBox('buy_discount', 'نسبة الخصم %', f.buy_discount) + numBox('buy_extra_discount', 'إضافى %', f.buy_extra_discount) + numBox('buy_tax', 'الضريبة', f.buy_tax) +
            '<label class="it-f">سعر التكلفة<input class="it-num" id="itCost" inputmode="decimal" dir="ltr" readonly tabindex="-1" value="' + money(cardCost(f.public_price, f.buy_discount, f.buy_extra_discount, f.buy_tax)) + '" autocomplete="off"></label></div>' +
          '<div class="it-row it-costinfo"><span>اخر سعر التكلفة <b id="itLastCost" dir="ltr">—</b></span><span>نسبة المكسب <b id="itLastPct" dir="ltr">—</b></span>' +
            '<span>متوسط سعر التكلفة <b id="itAvgCost" dir="ltr">—</b></span></div>' +
        '</div></div>' +
      '<div class="it-pane" data-pane="1"' + (c.tab === 1 ? '' : ' hidden') + '>' +
        '<div class="it-f">الباركود الدولي (أكتر من واحد)</div><ul class="it-bars" id="itBars"></ul>' +
        '<div class="it-addbar"><input id="itBarIn" dir="ltr" placeholder="الباركود أو الكود البديل" autocomplete="off"><button type="button" class="it-btn" data-c="addbar">إضافة</button></div>' +
        '<div class="it-f it-reorder-h">النواقص</div><div class="it-reorder">' +
          chk('reorder_visible', 'اظهار بتقرير النواقص اليومية', f.reorder_visible) + chk('reorder_general', 'اظهار بالنواقص العامة', f.reorder_general) +
          '<div class="it-row it-bagrow">' + chk('bag_on', 'اظهار بنواقص مورد', f.bag_on) +
            '<label class="it-f">المورد<select data-f="bag_id"' + (f.bag_on ? '' : ' disabled') + '>' + sopts + '</select></label></div>' +
          '<div class="it-row"><label class="it-f">حد الطلب (علب)<input class="it-num" data-f="min_stock" inputmode="decimal" dir="ltr" value="' + esc(f.min_stock) + '" placeholder="0" autocomplete="off"></label>' +
            '<label class="it-f it-grow">ملاحظات النواقص<input data-f="reorder_note" maxlength="200" dir="auto" value="' + esc(f.reorder_note) + '" autocomplete="off"></label></div>' +
          '<div class="it-row">' + numBox('max_stock', 'اقصى حد للمخزون (علب)', f.max_stock) + numBox('order_size', 'حجم كل طلب (علب)', f.order_size) + '</div>' +
          '<div class="it-row">' + numBox('expiry_alert_months', 'اظهار هذا الصنف بتقرير انتهاء الصلاحية قبل تاريخه بكام شهر؟', f.expiry_alert_months, true) + '</div></div></div>' +
      '<div class="it-pane" data-pane="2"' + (c.tab === 2 ? '' : ' hidden') + '>' +
        chk('track_stock_off', 'خدمة من غير مخزون', !f.track_stock) + chk('variable_price', 'سعر متغير (الكاشير يكتب السعر وقت البيع)', f.variable_price) +
        chk('is_fridge', 'صنف تلاجة', f.is_fridge) + chk('sale_blocked', 'حظر بيع هذا الصنف (البيع بيسأل قبل ما يبيعه)', f.sale_blocked) +
        chk('in_stock_report', 'اظهار بتقرير محتويات المخزون', f.in_stock_report) +
        chk('active_off', 'أرشيفي (ملغى: مايظهرش في البحث ولا البيع)', !f.active) +
        '<div class="it-row">' + numBox('daily_quota', 'كوتة المبيعات اليومية (علب)', f.daily_quota) + numBox('monthly_quota', 'كوتة المبيعات الشهرية (علب)', f.monthly_quota) +
          numBox('min_sale', 'اقل مبيعات من الصنف (علب)', f.min_sale) + '</div>' +
        '<div class="it-ops"><button type="button" class="it-btn" data-c="moves"' + (c.id ? '' : ' disabled') + '>حركة الصنف <kbd>[F8]</kbd></button>' +
          '<button type="button" class="it-btn" data-c="buys"' + (c.id ? '' : ' disabled') + '>حركة المشتريات <kbd>[F9]</kbd></button>' +
          '<button type="button" class="it-btn" data-c="actives"' + (c.id ? '' : ' disabled') + '>المواد الفعالة</button>' +
          '<button type="button" class="it-btn" data-c="zeroall"' + (c.id ? '' : ' disabled') + '>تصفير الكميات</button>' +
          '<button type="button" class="it-btn" data-c="copy"' + (c.id ? '' : ' disabled') + '>نسخ الصنف بكل بياناته</button>' +
          '<button type="button" class="it-btn" data-c="recode"' + (c.id && !c.pass ? '' : ' disabled') + '>تغيير كود هذا الصنف</button>' +
          '<button type="button" class="it-btn" data-c="labels4all"' + (c.id ? '' : ' disabled') + '>طباعة لواصق لكل كميات هذا الصنف</button>' +
          '<button type="button" class="it-btn" data-c="count"' + (c.id ? '' : ' disabled') + '>جرد هذا الصنف</button>' +
          '<button type="button" class="it-btn" data-c="stockcost"' + (c.id ? '' : ' disabled') + '>تكلفة مخزون الصنف</button>' +
          '<button type="button" class="it-btn" data-c="negfix"' + (c.id ? '' : ' disabled') + '>محاولة تعديل الأرصدة السالبة</button>' +
          '<button type="button" class="it-btn" data-c="avgfix"' + (c.id ? '' : ' disabled') + '>تعديل متوسط التكلفة بناءا على المشتريات</button></div>' +
        '</div>' +
      '<div class="it-pane" data-pane="3"' + (c.tab === 3 ? '' : ' hidden') + '><div id="itParts"></div>' + snChk('raw_material', 'مادة خام تستخدم لصناعة صنف', f.raw_material) + '</div>' +
      '<div class="it-pane" data-pane="4"' + (c.tab === 4 ? '' : ' hidden') + '>' +
        '<label class="it-f it-notes">ملاحظات<textarea data-f="notes" maxlength="4000" rows="3" dir="auto">' + esc(f.notes) + '</textarea></label>' +
        profitBox(f) + serialBox(f) +
        wsBox(f) + '<div id="itPics" class="it-pics"></div><input type="file" accept="image/*" multiple hidden data-pic-file><div id="itOffers"></div></div>' +
      '<p id="itCardMsg" class="it-msg" role="status"></p><div id="itCardAsk"></div>' +
      '<div class="it-bottom"><button type="button" class="it-btn it-main" data-c="save">حفظ <kbd>[F10]</kbd></button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-c="exit">خروج</button></div>' +
    '</div>';
  }
  // «حساب الارباح» زي فارما فلاي (تاب «أخرى»): طريقة كل صنف. التقارير و«ارباح الفاتورة» بيفتحوا على قانون التكلفة، والطريقة دي
  // بتتحسب لما يختار «حساب الارباح في كارت الصنف» (ph.sale_line_item_costs). لمين بيشوف التكاليف بس
  var PROFIT_WAYS = [['', 'حسب اخر سعر للشراء (قانون التكلفة)'], ['avg', 'حسب متوسط سعر التكلفة'], ['fixed', 'قيمة نقدية ثابتة مع كل بيع'], ['pct', 'نسبة مئوية من سعر البيع']];
  function profitUnit(m) { return m === 'fixed' ? 'الربح في العلبة' : m === 'pct' ? 'نسبة الربح %' : 'القيمة'; }
  function profitBox(f) {
    var on = f.profit_method === 'fixed' || f.profit_method === 'pct';
    return '<div class="it-profit"' + (canCost() ? '' : ' hidden') + '><div class="it-ofhead"><b>حساب الارباح</b></div><div class="it-row">' +
      '<label class="it-f">طريقة الحساب<select data-f="profit_method">' + PROFIT_WAYS.map(function (w) {
        return '<option value="' + w[0] + '"' + (w[0] === (f.profit_method || '') ? ' selected' : '') + '>' + w[1] + '</option>'; }).join('') + '</select></label>' +
      '<label class="it-f"><span id="itProfitUnit">' + profitUnit(f.profit_method) + '</span><input class="it-num" data-f="profit_value" inputmode="decimal" dir="ltr" placeholder="0" value="' +
        esc(on ? f.profit_value : '') + '"' + (on ? '' : ' disabled') + ' autocomplete="off"></label></div>' +
      '<p class="ag-muted it-note" title="التقارير و«ارباح الفاتورة» بيفتحوا على آخر فاتورة شرا (قانون التكلفة)، والطريقة دي بتتحسب لما تختار «حساب الارباح في كارت الصنف».">التقارير و«ارباح الفاتورة» بيفتحوا على آخر فاتورة شرا (قانون التكلفة)، والطريقة دي بتتحسب لما تختار «حساب الارباح في كارت الصنف».</p></div>';
  }
  // «صنف له رقم متسلسل» و«ارقام متسلسلة» و«صنف له ضمان» زي فارما فلاي: البيع بيسأل عن الرقم، والضمان بيطلع على الإيصال
  function snChk(k, label, on) { return '<label class="it-chk"><input type="checkbox" data-f="' + k + '"' + (on ? ' checked' : '') + '> ' + label + '</label>'; }
  function serialBox(f) {
    return '<div class="it-serials"><div class="it-ofhead"><b>ارقام متسلسلة والضمان</b></div><div class="it-row">' +
      snChk('has_serial', 'صنف له رقم متسلسل (البيع بيسأل عنه)', f.has_serial) + snChk('has_guaranty', 'صنف له ضمان', f.has_guaranty) + '</div>' +
      '<label class="it-f it-notes">معلومات الضمان (بتطلع على الإيصال)<textarea data-f="guaranty_info" maxlength="500" rows="2" dir="auto"' + (f.has_guaranty ? '' : ' disabled') + '>' +
        esc(f.guaranty_info) + '</textarea></label><div id="itSerials"></div></div>';
  }
  function loadSerials() {
    var c = st.card, box = c && c.wrap.querySelector('#itSerials');
    if (!box) return;
    if (!c.id) { box.innerHTML = '<p class="ag-muted">احفظ الصنف الأول (F10) وبعدين ضيف أرقامه</p>'; return; }
    var edit = canEdit();
    var head = '<div class="it-row it-snadd"><label class="it-f">الرقم المتسلسل الجديد<input data-sn-new maxlength="25" dir="ltr" autocomplete="off"' + (edit ? '' : ' disabled') + '></label>' +
      '<button type="button" class="it-btn it-soft" data-c="snadd"' + (edit ? '' : ' disabled') + '>إضافة رقم</button></div>';
    // الخانة بتترسم مرة واحدة والقايمة لوحدها: كانت بتترسم من جديد بعد كل رقم والمؤشر (واللي اتكتب) بيضيع، وقراية كذا علبة ورا بعض ماكانتش بتنفع
    if (!box.querySelector('[data-sn-list]')) box.innerHTML = head + '<div data-sn-list><p class="ag-muted">بيحمّل…</p></div>';
    var list = box.querySelector('[data-sn-list]');
    ui.call('/item_serials?item_id=eq.' + Number(c.id) + '&select=id,serial,sold,customers(name)&order=sold.asc,id.asc&limit=1000').then(function (rows) {
      if (st.card !== c) return;
      c.serials = rows || [];
      var sold = c.serials.filter(function (x) { return x.sold; }).length;
      list.innerHTML = (c.serials.length ? '<p class="ag-muted it-sncount">' + c.serials.length + ' رقم · ' + sold + ' مباع</p><div class="it-ofgrid"><table class="ag-table"><thead><tr><th>الرقم المتسلسل</th><th>الحالة</th><th>العميل</th><th></th></tr></thead><tbody>' +
        c.serials.map(function (x, i) {
          return '<tr><td dir="ltr">' + esc(x.serial) + '</td><td>' + (x.sold ? 'مباع' : 'موجود') + '</td><td dir="auto">' + esc((x.customers && x.customers.name) || '') + '</td>' +
            '<td>' + (!x.sold && edit ? '<button type="button" class="ag-close" data-sn-del="' + i + '" aria-label="حذف الرقم">×</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="ag-muted">مفيش أرقام للصنف ده. الرقم اللي يتكتب في البيع بيتسجل هنا لوحده.</p>');
    }).catch(function (e) { if (st.card === c) list.innerHTML = '<p class="ag-err">' + esc(err(e)) + '</p>'; });
  }
  // «ادخل الرقم المتسلسل الجديد»
  function snAdd() {
    var c = st.card, inp = c && c.wrap.querySelector('[data-sn-new]');
    if (!inp || !c.id) return;
    var v = inp.value.trim();
    if (!v) { cmsg('اكتب الرقم المتسلسل', true); inp.focus(); return; }
    inp.value = ''; inp.focus();   // الخانة فاضية للعلبة اللي بعدها على طول
    ui.call('/rpc/item_serial_add', { method: 'POST', body: { p_item: Number(c.id), p_serial: v } }).then(function () {
      if (st.card !== c) return;
      cmsg('الرقم ' + v + ' اتضاف'); loadSerials();
    }).catch(function (e) { if (st.card === c) { cmsg(v + ': ' + err(e), true); if (!inp.value) { inp.value = v; inp.focus(); inp.select(); } } });
  }
  function snDel(i) {
    var c = st.card, x = c && (c.serials || [])[i];
    if (!x) return;
    askCard('متأكد من حذف الرقم المتسلسل؟ (' + x.serial + ')', function () {
      ui.call('/rpc/item_serial_delete', { method: 'POST', body: { p_id: Number(x.id) } }).then(function () {
        if (st.card === c) { cmsg('الرقم ' + x.serial + ' اتحذف'); loadSerials(); }
      }).catch(function (e) { if (st.card === c) cmsg(err(e), true); });
    });
  }
  function readForm() {
    var w = st.card.wrap, f = {};
    Array.prototype.forEach.call(w.querySelectorAll('[data-f]'), function (el) {
      f[el.getAttribute('data-f')] = el.type === 'checkbox' ? el.checked : el.value;
    });
    f.track_stock = !f.track_stock_off; f.active = !f.active_off; delete f.track_stock_off; delete f.active_off;
    return f;
  }
  function validate(f) {
    if (clean(f.name_en).length < 2) return 'اكتب اسم الصنف (حرفين على الأقل)';
    var pp = parseNum(f.pack_parts);
    if (pp == null || !isFinite(pp) || pp < 1 || pp > 10000 || pp !== Math.floor(pp)) return 'الوحدات بالعبوة رقم صحيح من 1 لـ 10000';
    var pr = parseNum(f.public_price);
    if (pr != null && (!isFinite(pr) || pr <= 0)) return 'سعر البيع لازم يكون أكبر من صفر (أو سيبه فاضي)';
    if (pr != null && pr > 1000000) return 'سعر البيع أكبر من مليون: راجعه (يمكن باركود اتقرا في خانة السعر)';
    // رسايل فارما فلاي: النوعية والفئة والمورد لازمين
    if (!f.main_category_id) { showTab(0); return 'يجب اختيار نوعية لهذا الصنف'; }
    if (!f.category_id) { showTab(0); return 'يجب اختيار فئة لهذا الصنف'; }
    if (!f.supplier_id) { showTab(0); return 'يجب اختيار مورد لهذا الصنف'; }
    var ms = parseNum(f.min_stock);
    if (ms != null && (!isFinite(ms) || ms < 0 || ms > 100000)) { showTab(1); return 'حد الطلب رقم من صفر وطالع (بالعلب)'; }
    if (f.bag_on && !f.bag_id) { showTab(1); return 'اختار المورد لـ«اظهار بنواقص مورد»'; }
    if (f.vat_on && !f.vat_id) { showTab(0); return (st.vats || []).length ? 'اختار نوع الضريبة لـ«تطبيق ضريبة القيمة المضافة»' : 'مفيش أنواع ضريبة: اعملها الأول من «الأصناف ← عمليات أخرى ← ضريبة القيمة المضافة»'; }
    var whole = function (k, lo, hi) { var n = parseNum(f[k]); return n == null || (isFinite(n) && n === Math.floor(n) && n >= lo && n <= hi); };
    if (!whole('rack', 1, 100000) || !whole('drawer', 1, 100000)) { showTab(0); return 'الرف والدرج أرقام صحيحة من 1 (أو سيبهم فاضيين)'; }
    var wt = parseNum(f.weight);
    if (wt != null && !(isFinite(wt) && wt >= 0 && wt <= 100000)) { showTab(0); return 'الوزن رقم من صفر لـ 100000 (أو سيبه فاضي)'; }
    if ([f.daily_quota, f.monthly_quota, f.min_sale].some(function (v) { var n = parseNum(v); return n != null && (!isFinite(n) || n < 0 || n > 100000); })) { showTab(2); return 'كوتة المبيعات وأقل مبيعات أرقام من صفر وطالع (بالعلب)'; }
    var mx = parseNum(f.max_stock), os = parseNum(f.order_size);
    if ((mx != null && (!isFinite(mx) || mx < 0 || mx > 100000)) || (os != null && (!isFinite(os) || os < 0 || os > 100000))) { showTab(1); return 'اقصى حد للمخزون وحجم كل طلب أرقام من صفر وطالع (بالعلب)'; }
    if (mx != null && mx > 0 && ms != null && ms > mx && (f.min_stock !== st.card.orig.min_stock || f.max_stock !== st.card.orig.max_stock)) { showTab(1); return 'اقصى حد للمخزون (الأقصى ' + mx + ') أقل من حد الطلب (' + ms + ')'; }
    if (!whole('expiry_alert_months', 1, 60)) { showTab(1); return 'التنبيه قبل انتهاء الصلاحية: عدد شهور من 1 لـ 60 (أو سيبه فاضي)'; }
    // «خصم بالقيمة» ممكن يطلّع نسبة بالسالب (التكلفة أعلى من السعر)، والإضافى من صفر
    var bd = parseNum(f.buy_discount), be = parseNum(f.buy_extra_discount), bt = parseNum(f.buy_tax);
    if ((bd != null && (!isFinite(bd) || bd > 100 || bd < -9999)) || (be != null && (!isFinite(be) || be < 0 || be > 100))) { showTab(0); return 'نسبة الخصم والإضافى لحد 100%'; }
    if (bt != null && (!isFinite(bt) || bt < 0 || bt > 1e9)) { showTab(0); return 'الضريبة قيمة من صفر وطالع'; }
    var pm = f.profit_method, pv = parseNum(f.profit_value);
    if (pm === 'fixed' && (pv == null || !isFinite(pv) || pv < 0 || pv > 100000)) { showTab(4); return 'اكتب الربح في العلبة (قيمة من صفر وطالع)'; }
    if (pm === 'pct' && (pv == null || !isFinite(pv) || pv < 0 || pv > 100)) { showTab(4); return 'نسبة الربح من صفر لـ 100%'; }
    var wd = parseNum(f.wholesale_disc), dd = parseNum(f.dist_disc);
    if ((wd != null && (!isFinite(wd) || wd < 0 || wd > 100)) || (dd != null && (!isFinite(dd) || dd < 0 || dd > 100))) { showTab(4); return 'لا يمكن ادخال نسبة خصم اكبر من 100% (خصم الجملة والموزع)'; }
    return '';
  }
  function intOrNull(s) { var n = parseNum(s); return n == null || !isFinite(n) ? null : n; }
  function packs(s) { var n = parseNum(s); return n == null || !isFinite(n) ? 0 : Math.round(n * 100) / 100; }
  function body(f) {
    var pr = parseNum(f.public_price), ms = parseNum(f.min_stock);
    return { name_en: f.name_en.trim(), name_ar: f.name_ar.trim() || null, category_id: f.category_id === '' ? null : Number(f.category_id),
      main_category_id: f.main_category_id === '' ? null : Number(f.main_category_id), supplier_id: f.supplier_id === '' ? null : Number(f.supplier_id),
      pack_parts: parseNum(f.pack_parts), public_price: pr == null ? null : Math.round(pr * 100) / 100,
      is_fridge: !!f.is_fridge, track_stock: !!f.track_stock, variable_price: !!f.variable_price, active: !!f.active,
      // العامة مابتظهرش في غيرها (زي تقرير النواقص)
      reorder_general: !!f.reorder_general, reorder_visible: !!f.reorder_visible && !f.reorder_general,
      bag_id: f.bag_on && f.bag_id ? Number(f.bag_id) : null, min_stock: ms == null || !isFinite(ms) ? 0 : Math.round(ms * 100) / 100,
      reorder_note: String(f.reorder_note || '').trim() || null,
      rack: intOrNull(f.rack), drawer: intOrNull(f.drawer), weight: parseNum(f.weight) == null ? null : Math.round(parseNum(f.weight) * 1000) / 1000,
      max_stock: packs(f.max_stock), order_size: packs(f.order_size),
      daily_quota: packs(f.daily_quota), monthly_quota: packs(f.monthly_quota), min_sale: packs(f.min_sale),
      expiry_alert_months: intOrNull(f.expiry_alert_months), sale_blocked: !!f.sale_blocked, has_expiry: !!f.has_expiry, in_stock_report: !!f.in_stock_report,
      vat_id: f.vat_on && f.vat_id ? Number(f.vat_id) : null,
      buy_discount: packs(f.buy_discount), buy_extra_discount: packs(f.buy_extra_discount), buy_tax: packs(f.buy_tax),
      notes: String(f.notes || '').trim().slice(0, 4000) || null,
      profit_method: f.profit_method || null,
      profit_value: f.profit_method === 'fixed' || f.profit_method === 'pct' ? Math.round((parseNum(f.profit_value) || 0) * 100) / 100 : null,
      has_serial: !!f.has_serial, has_guaranty: !!f.has_guaranty, guaranty_info: String(f.guaranty_info || '').trim().slice(0, 500) || null,
      raw_material: !!f.raw_material, wholesale_disc: packs(f.wholesale_disc), dist_disc: packs(f.dist_disc) };
  }
  // «اخر سعر التكلفة» (قانون التكلفة) و«متوسط سعر التكلفة» من الدفتر، و«نسبة المكسب» على آخر شرا بالسعر اللي في الخانة
  function showCosts() {
    var c = st.card; if (!c || !c.wrap) return;
    var o = function (id) { return c.wrap.querySelector('#' + id); };
    if (!o('itLastCost')) return;
    var k = c.costs || {}, price = parseNum(c.wrap.querySelector('[data-f="public_price"]').value);
    o('itLastCost').textContent = k.last_cost == null ? '—' : money(k.last_cost);
    o('itAvgCost').textContent = k.avg_cost == null ? '—' : money(k.avg_cost);
    o('itLastPct').textContent = k.last_cost == null || !(price > 0) ? '—' : money((price - Number(k.last_cost)) / price * 100) + '%';
  }
  // بالنسبة: سعر التكلفة بيتحسب. بالقيمة: تكتب سعر التكلفة ونسبة الخصم هي اللي بتتحسب
  function byValue() { var c = st.card, r = c && c.wrap.querySelector('input[name="itDiscBy"]:checked'); return !!(r && r.value === 'val'); }
  function updCost(from) {
    var c = st.card; if (!c || !c.wrap) return;
    var q = function (k) { return c.wrap.querySelector('[data-f="' + k + '"]'); }, cost = c.wrap.querySelector('#itCost');
    if (!cost) return;
    if (byValue() && from === 'cost') {
      var p = parseNum(q('public_price').value), t = parseNum(q('buy_tax').value) || 0, e = parseNum(q('buy_extra_discount').value) || 0, v = parseNum(cost.value);
      var base = p == null ? 0 : (p - t) * (1 - e / 100);
      q('buy_discount').value = v == null || !isFinite(v) || !base ? '' : String(Math.round((1 - (v - t) / base) * 10000) / 100);
    } else if (!(byValue() && from === 'discount')) {
      cost.value = money(cardCost(q('public_price').value, q('buy_discount').value, q('buy_extra_discount').value, q('buy_tax').value));
    }
    showCosts();
  }
  function setDiscBy() {
    var c = st.card; if (!c || !c.wrap) return;
    var val = byValue(), cost = c.wrap.querySelector('#itCost'), d = c.wrap.querySelector('[data-f="buy_discount"]');
    cost.readOnly = !val; cost.tabIndex = val ? 0 : -1; d.readOnly = val; d.tabIndex = val ? -1 : 0;
    if (val) { cost.focus(); cost.select(); } else updCost();
  }
  function changed(f, o) {
    var n = body(f), a = body(o), d = {}, any = false;
    Object.keys(n).forEach(function (k) { if (n[k] !== a[k]) { d[k] = n[k]; any = true; } });
    return any ? d : null;
  }
  function barsChanged(c) { return c.bars.slice().sort().join('|') !== c.origBars.slice().sort().join('|'); }
  function dirty(c) { return !!changed(readForm(), c.orig) || barsChanged(c); }
  // c0 = الكارت اللي الرسالة بتاعته (نداء جاي من الدفتر بعد ما الكارت اتقفل أو اتغيّر مايكتبش في كارت تاني ولا يقع)
  function cmsg(t, bad, c0) { var cc = c0 || st && st.card, m = cc && cc.wrap && cc.wrap.querySelector('#itCardMsg'); if (!m) return; m.textContent = t || ''; m.className = 'it-msg' + (bad ? ' ag-err' : ''); }
  function askCard(text, yes, more) { askIn(st.card.wrap.querySelector('#itCardAsk'), text, yes, more); }
  // more = html جاهز تحت السؤال (زي الكمية في كل مخزن قبل «تصفير الكميات»)
  // المؤشر يرجع للخانة اللي كان عليها بعد السؤال أو الشباك الفرعي (كان بيضيع برة الكارت، والكتابة بعدها ماتوصلش، 2026-12-23)
  function refocus(el, c) {
    if (!st || st.card !== c || !c.wrap.isConnected) return;
    var a = document.activeElement;
    if (a && a !== document.body && a.isConnected && !a.closest('[hidden]')) return;   // المؤشر على حاجة شغالة خلاص
    if (!el || !el.isConnected || !c.wrap.contains(el) || el.disabled || el.closest('[hidden]')) el = c.wrap.querySelector('.it-pane:not([hidden]) input:not([type="checkbox"]):not([disabled]):not([readonly])') || c.wrap.querySelector('[data-f="name_en"]');
    if (el) el.focus();
  }
  function askIn(box, text, yes, more) {
    var c = st.card, was = document.activeElement;
    if (box.contains(was)) was = box.askFrom || null;
    box.askFrom = was;
    box.innerHTML = '<div class="it-ask"><span>' + esc(text) + '</span>' + (more || '') + '<button type="button" class="it-btn" data-ask="yes">نعم</button><button type="button" class="it-btn it-soft" data-ask="no">لا</button></div>';
    var shut = function () { var m = c && c.wrap.querySelector('#itCardMsg'); box.innerHTML = ''; if (m && m.textContent === 'جاوب على السؤال الأول') cmsg('', false, c); };
    box.querySelector('[data-ask="yes"]').addEventListener('click', function () { shut(); yes(); if (c) refocus(was, c); });
    box.querySelector('[data-ask="no"]').addEventListener('click', function () { shut(); if (c) refocus(was, c); });
    box.querySelector('[data-ask="no"]').focus();
  }
  function renderBars() {
    var c = st.card, ul = c.wrap.querySelector('#itBars');
    ul.innerHTML = c.bars.length ? c.bars.map(function (b) {
      return '<li dir="ltr"><span>' + esc(b) + '</span><button type="button" class="ag-close" data-rm="' + esc(b) + '" aria-label="مسح الباركود">×</button></li>';
    }).join('') : '<li class="ag-muted">مفيش باركود</li>';
  }
  function addBar(sure) {
    var c = st.card, inp = c.wrap.querySelector('#itBarIn'), b = clean(inp.value), st2 = window.AgzaGs1.sticker(b);
    if (st2 && c.bars.indexOf(st2.own) >= 0) b = st2.own;   // ملصق العلبة دي نفسها: رقمه متسجل من غير الصلاحية
    if (!b) return;
    if (!/^[0-9A-Za-z-]{4,40}$/.test(b)) { cmsg('الباركود أرقام وحروف من 4 لـ 40', true); return; }
    if (c.bars.indexOf(b) >= 0) { cmsg('الباركود ده مكتوب هنا فعلًا', true); return; }
    window.AgzaGs1.ids(ui.call, b).then(function (r) {
      var other = r.filter(function (x) { return x !== Number(c.id); })[0];
      if (st2 && !other) b = st2.own;   // ملصق الصنف ده: بيتسجل رقمه من غير الصلاحية، عشان كل علبة بصلاحيتها
      var put = function () {
        // زي فارما فلاي: رقم التحقق غلط = «غير متوافق»؛ بيسأل بدل ما يرفض (فيه علب عليها باركود محلي)
        if (!sure && !gtinOk(b)) { askCard('الباركود المدخل غير متوافق مع النظام (رقم التحقق غلط). تضيفه برضه؟', function () { addBar(true); }); return; }
        c.bars.push(b); inp.value = ''; cmsg(''); renderBars();
      };
      if (!other) return put();
      return ui.call('/v_item_list?select=name_en&id=eq.' + other).then(function (n) {
        if (st2 && !(n && n.length)) return put();   // شكله ملصق ومفيش صنف بالكود ده: باركود عادي
        cmsg('الباركود ده متسجل على الصنف «' + ((n && n[0] && n[0].name_en) || other) + '»', true);
      });
    }).catch(function (e) { cmsg(err(e), true); });
  }
  // ------------------------------------------------------------------ تاب «مكونات [F5]» زي فارما فلاي (ItemData + شباك «اضافة مكونات»)
  // «صنف (ليس له رصيد) وله مكونات تخصم مع كل عملية بيع»: «اضافة» (اسم الصنف، العبوات، الأجزاء)، «حذف» («متأكد من حذف هذا المكون؟»)،
  // و«تحميل المكونات من صنف آخر». كل تغيير بيتحفظ على طول (ph.item_contents_set) والبيع بيطلّع المكونات من أقرب صلاحية.
  // الصنف اللي عليه رصيد مايبقاش له مكونات (رصيده كان هيفضل واقف)
  var HAS_STOCK = 'الصنف ده عليه رصيد: الصنف اللي له مكونات مالوش رصيد (المكونات هي اللي بتتخصم مع كل عملية بيع)';
  function partQty(p) {
    var n = Math.max(1, Number(p.parts) || 1), q = Number(p.qty_units) || 0, packs = Math.floor(q / n + 1e-6);   // كمية بـ8 كسور أقل من العلبة بشعرة = علبة
    return { packs: packs, units: Math.round((q - packs * n) * 10000) / 10000 };
  }
  // «كارت «X بالقرص» بياخد جزء من الـ20»: بعد تغيير وحدات العبوة. نفس الكمية اللي في تاب «مكونات» بتاع الكارت (لوحدة منه)
  function cardsTake(rows, parts) {
    var n = Math.max(1, Number(parts) || 1);
    var t = (rows || []).slice(0, 3).map(function (r) {
      var q = partQty({ parts: n, qty_units: r.qty_units });
      var w = n === 1 ? Math.round(Number(r.qty_units) * 10000) / 10000 + ' عبوة' : [q.packs ? q.packs + ' عبوة' : '', q.units ? q.units + ' جزء من ' + n : ''].filter(Boolean).join(' و');
      return '«' + ((r.card || {}).name_en || '') + '» بياخد ' + w;
    });
    if (!t.length) return '';
    return ' · ' + t.join('، ') + ((rows || []).length > 3 ? ' وغيرهم' : '') + ': لو مش كده عدّله من «مكونات»';
  }
  function renderParts() {
    var c = st.card, box = c.wrap.querySelector('#itParts');
    if (!box) return;
    var on = c.parts.length > 0 || !!c.partsOn, edit = canEdit() && !!c.id, made = madeOn(c);
    c.psel = Math.min(Math.max(0, c.psel || 0), Math.max(0, c.parts.length - 1));
    box.innerHTML = '<label class="it-chk it-container"><input type="checkbox" id="itContainer"' + (on ? ' checked' : '') + (edit && !made ? '' : ' disabled') + '> صنف (ليس له رصيد) وله مكونات تخصم مع كل عملية بيع</label>' +
      (!c.id ? '<p class="ag-muted">احفظ الصنف الأول (F10) وبعدين حط مكوناته</p>' : !canEdit() ? '<p class="ag-muted">' + NOEDIT + '</p>' : '') +
      (on ? '<div class="it-gridwrap it-parts"><table class="it-grid"><thead><tr><th>الكود</th><th>اسم الصنف</th><th>العبوات</th><th>الأجزاء</th></tr></thead><tbody>' +
        (c.parts.length ? c.parts.map(function (p, i) {
          var q = partQty(p);
          return '<tr data-pi="' + i + '"' + (i === c.psel ? ' class="sel"' : '') + '><td>' + esc(p.item_id) + '</td><td><span dir="auto">' + esc(p.name || '') + '</span></td><td>' + esc(ui.num(q.packs)) + '</td><td>' + esc(ui.num(q.units)) + '</td></tr>';
        }).join('') : '<tr><td colspan="4" class="sc-empty">مفيش مكونات لسه: «اضافة»</td></tr>') + '</tbody></table></div>' +
        '<div class="it-ops"><button type="button" class="it-btn" data-c="partadd"' + (edit ? '' : ' disabled') + '>اضافة</button>' +
          '<button type="button" class="it-btn" data-c="partdel"' + (edit && c.parts.length ? '' : ' disabled') + '>حذف</button>' +
          '<button type="button" class="it-btn it-soft" data-c="partload"' + (edit ? '' : ' disabled') + '>تحميل المكونات من صنف آخر</button></div>' : '') +
      recipeHtml(c, edit, on);
  }
  // ------------------------------------------------------------------ «صنف (له رصيد) يصنع من المكونات التالية» (فارما فلاي chkContainerItemManufactured)
  // الوصفة لعبوة واحدة: المكوّن وعبواته وأجزاؤه، و«اجمالى تكلفة الاصناف» بقانون التكلفة (آخر فاتورة شرا للمكوّن). بتتحفظ على طول
  // (ph.item_recipe_set)، و«تنفيذ أمر تصنيع» بيطلّع المكونات ويدخّل الصنف بتكلفتها. ومايجتمعش مع «صنف (ليس له رصيد)» على صنف واحد
  function madeOn(c) { return !!(c.recipe && c.recipe.manufactured) || !!c.madeOn; }
  function recLines(c) { return (c.recipe && c.recipe.lines) || []; }
  function recipeHtml(c, edit, contOn) {
    var r = c.recipe || {}, lines = recLines(c), on = madeOn(c), cost = canCost() && r.total_cost != null, cols = cost ? 6 : 4;
    var noStock = !!(c.form && !c.form.track_stock);
    c.rsel = Math.min(Math.max(0, c.rsel || 0), Math.max(0, lines.length - 1));
    return '<label class="it-chk it-container it-made"><input type="checkbox" id="itMade"' + (on ? ' checked' : '') + (edit && !contOn && (on || !noStock) ? '' : ' disabled') + '> صنف (له رصيد) يصنع من المكونات التالية</label>' +
      (on ? '<div class="it-gridwrap it-parts it-recipe"><table class="it-grid"><thead><tr><th>الكود</th><th>اسم الصنف</th><th>العبوات</th><th>الأجزاء</th>' +
          (cost ? '<th>تكلفة الوحدة</th><th>التكلفة</th>' : '') + '</tr></thead><tbody>' +
        (lines.length ? lines.map(function (p, i) {
          var q = partQty(p);
          return '<tr data-qi="' + i + '"' + (i === c.rsel ? ' class="sel"' : '') + '><td>' + esc(p.item_id) + '</td><td><span dir="auto">' + esc(p.name || '') + '</span>' +
            (p.raw_material ? ' <small class="it-rawtag">خام</small>' : '') + '</td><td>' + esc(ui.num(q.packs)) + '</td><td>' + esc(ui.num(q.units)) + '</td>' +
            (cost ? '<td>' + (p.unit_cost == null ? '—' : money(p.unit_cost)) + '</td><td>' + (p.cost == null ? '—' : money(p.cost)) + '</td>' : '') + '</tr>';
        }).join('') : '<tr><td colspan="' + cols + '" class="sc-empty">مفيش مكونات لسه: «اضافة»</td></tr>') + '</tbody></table></div>' +
        (cost ? '<p class="it-rectotal">اجمالى تكلفة الاصناف <small class="ag-muted">(لعبوة واحدة، بآخر فاتورة شرا لكل مكوّن)</small>: <b>' + money(r.total_cost) + '</b>' +
          (r.no_cost ? ' <small class="ag-err">' + esc(r.no_cost) + ' مكوّن مالوش تكلفة معروفة</small>' : '') + '</p>' : '') +
        '<div class="it-ops"><button type="button" class="it-btn" data-c="recadd"' + (edit ? '' : ' disabled') + '>اضافة</button>' +
          '<button type="button" class="it-btn" data-c="recdel"' + (edit && lines.length ? '' : ' disabled') + '>حذف</button>' +
          '<button type="button" class="it-btn it-soft" data-c="recload"' + (edit ? '' : ' disabled') + '>تحميل المكونات من صنف آخر</button></div>' : '');
  }
  function setRecipe(made, lines, done, after) {
    var c = st.card;
    if (!c || !c.id || c.rbusy) return;
    c.rbusy = true; cmsg('بيحفظ الوصفة…');
    ui.call('/rpc/item_recipe_set', { method: 'POST', body: { p: { item_id: Number(c.id), manufactured: !!made,
      lines: lines.map(function (p) { return { item_id: Number(p.item_id), qty_units: Math.round(Number(p.qty_units) * 10000) / 10000 }; }) } } })
      .then(function (r) {
        c.rbusy = false;
        if (st.card !== c) return;
        c.recipe = r || { lines: [] }; c.madeOn = false;
        renderParts(); cmsg(done);
        if (after) after();
      }).catch(function (e) { c.rbusy = false; if (st.card === c) { renderParts(); cmsg(err(e), true); } });
  }
  function madeToggle(box) {
    var c = st.card;
    if (!c) return;
    if (box.checked) {
      if (c.parts.length || c.partsOn) { box.checked = false; cmsg('الصنف ده له مكونات بتتخصم مع كل عملية بيع (ليس له رصيد): شيلها الأول', true); return; }
      setRecipe(true, [], 'الصنف بقى «يصنع من المكونات»: حط وصفته لعبوة واحدة («اضافة»)، وبعدين «تنفيذ أمر تصنيع»');
      return;
    }
    box.checked = true;
    if (!recLines(c).length) { setRecipe(false, [], 'شلت العلامة: الصنف صنف عادي'); return; }
    askCard('متأكد من حذف وصفة الصنف؟ الصنف هيفضل برصيده بس مش هيتصنع', function () { setRecipe(false, [], 'الوصفة اتحذفت: الصنف صنف عادي'); });
  }
  // القايمة كلها للدفتر مرة واحدة. keepOn: المربع يفضل متعلّم بعد حذف آخر مكوّن
  function setParts(lines, done, keepOn, after) {
    var c = st.card;
    if (!c || !c.id || c.pbusy) return;
    if (c.partsOld) { cmsg('كميات المكونات اتغيّرت مع وحدات العبوة ولسه ماتقرتش: دوس «حفظ» الأول', true); return; }
    c.pbusy = true; cmsg('بيحفظ المكونات…');
    ui.call('/rpc/item_contents_set', { method: 'POST', body: { p: { item_id: Number(c.id), lines: lines.map(function (p) { return { item_id: Number(p.item_id), qty_units: Number(p.qty_units) }; }) } } })
      .then(function (r) {
        c.pbusy = false;
        if (st.card !== c) return;
        var had = c.parts.length > 0;
        c.parts = r || []; c.partsOn = !!keepOn;
        if (had || c.parts.length) noStockIs(c, c.parts.length > 0);
        renderParts(); cmsg(done);
        if (after) after();
      }).catch(function (e) { c.pbusy = false; if (st.card === c) cmsg(err(e), true); });
  }
  // الدفتر بيعلّم الصنف «ليس له رصيد» مع أول مكوّن وبيشيلها مع آخر واحد: الكارت المفتوح زيه، عشان الحفظ مايرجّعهاش
  function noStockIs(c, off) {
    var box = c.wrap.querySelector('[data-f="track_stock_off"]');
    if (c.form) c.form.track_stock = !off;
    if (c.orig) c.orig.track_stock = !off;
    if (box) box.checked = off;
  }
  function containerToggle(box) {
    var c = st.card;
    if (!c) return;
    if (box.checked) {
      if (c.onhand) { box.checked = false; cmsg(HAS_STOCK, true); return; }
      c.partsOn = true; renderParts(); cmsg('حط مكونات الصنف: «اضافة» أو «تحميل المكونات من صنف آخر»');
      return;
    }
    if (!c.parts.length) { c.partsOn = false; renderParts(); cmsg(''); return; }
    box.checked = true;
    askCard('متأكد من حذف كل المكونات؟ الصنف هيرجع صنف عادي ليه رصيد', function () { setParts([], 'المكونات اتحذفت: الصنف رجع صنف عادي', false); });
  }
  // البحث عن صنف جوه الشباك: الاسم أو الكود أو الباركود (نفس بحث القايمة)، الأسهم تختار وEnter أو الضغطة تاخده
  function itemPicker(sub, onPick) {
    var q = function (x) { return sub.querySelector(x); }, rows = [], sel = 0, seq = 0, timer = 0, fresh = true, want = false;
    var input = q('#ipName'), body = q('.it-ipres tbody');
    var draw = function () {
      body.innerHTML = rows.length ? rows.slice(0, 40).map(function (r, i) {
        return '<tr data-ri="' + i + '"' + (i === sel ? ' class="sel"' : '') + '><td>' + esc(r.id) + '</td><td>' + M.pic(r.id) + '<span dir="auto">' + esc(r.name_en) + '</span></td></tr>';
      }).join('') : '<tr><td colspan="2" class="sc-empty">' + (input.value.trim() ? 'مفيش صنف بالاسم ده' : 'اكتب حروف من اسم الصنف') + '</td></tr>';
      var on = body.querySelector('tr.sel'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    };
    var find = function () {
      var t = input.value.trim(), my = ++seq; fresh = false;
      if (!t) { rows = []; fresh = true; want = false; draw(); return; }
      fetchRows(t).then(function (r) { if (my !== seq || !sub.parentNode) return; rows = r || []; sel = 0; fresh = true; draw(); if (want) { want = false; if (rows.length === 1 && !rows.bySound) take(0); } }).catch(function () { /* البحث الجاي */ });
    };
    var take = function (i) { var r = rows[i]; if (r) onPick(r); };
    input.addEventListener('input', function () { fresh = false; want = false; clearTimeout(timer); timer = setTimeout(find, 220); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (rows.length) { sel = Math.min(Math.max(0, sel + (e.key === 'ArrowDown' ? 1 : -1)), Math.min(rows.length, 40) - 1); draw(); } }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (fresh && rows.length && input.value.trim()) take(sel); else { want = true; clearTimeout(timer); find(); } }
    });
    body.addEventListener('click', function (e) { var tr = e.target.closest('tr[data-ri]'); if (tr) take(Number(tr.getAttribute('data-ri'))); });
    q('[data-ip="find"]').addEventListener('click', function () { find(); input.focus(); });
    draw(); input.focus();
  }
  var PICK_HTML = '<label class="it-f">اسم الصنف<span class="it-row it-iprow"><input id="ipName" dir="auto" autocomplete="off" placeholder="الاسم أو الكود أو الباركود">' +
    '<button type="button" class="it-btn it-soft" data-ip="find" aria-label="بحث">..</button></span></label>' +
    '<div class="it-gridwrap it-ipres"><table class="it-grid"><tbody></tbody></table></div>';
  // شباك «اضافة مكونات» زي فارما فلاي: اسم الصنف، العبوات، الأجزاء، «اضافة» / «خروج». rec: وصفة الصنف اللي بيتصنع (لعبوة واحدة)
  function partAdd(rec) {
    var c = st.card;
    if (!c || !c.id) return;
    if (!canEdit()) { cmsg(NOEDIT, true); return; }
    if (!rec && !c.parts.length && c.onhand) { cmsg(HAS_STOCK, true); return; }
    var list = rec ? recLines(c) : c.parts;
    var sub = subWin(rec ? 'اضافة مكونات (لعبوة واحدة من الصنف)' : 'اضافة مكونات', true), pickd = null;
    var q = function (x) { return sub.querySelector(x); };
    sub.querySelector('.it-card > p.ag-muted').outerHTML = PICK_HTML +
      '<p class="it-ippicked ag-muted">اختار الصنف من القايمة</p>' +
      '<div class="it-row"><label class="it-f">العبوات<input id="ipPacks" class="it-num" inputmode="decimal" dir="ltr" value="0" autocomplete="off"></label>' +
      '<label class="it-f">الأجزاء<input id="ipUnits" class="it-num" inputmode="decimal" dir="ltr" value="0" autocomplete="off"></label></div>' +
      '<p id="ipMsg" class="it-msg" role="status"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn it-main" data-ip="add">اضافة</button><span class="it-sp"></span><button type="button" class="it-btn it-soft" data-ip="exit">خروج</button></div>';
    var say = function (t, bad) { q('#ipMsg').textContent = t || ''; q('#ipMsg').className = 'it-msg' + (bad ? ' ag-err' : ''); };
    var close = function () { if (sub.parentNode) sub.parentNode.removeChild(sub); };
    itemPicker(sub, function (r) {
      if (Number(r.id) === Number(c.id)) { say('الصنف مايبقاش مكوّن لنفسه', true); return; }
      pickd = r;
      q('.it-ippicked').innerHTML = 'المكوّن: <b dir="auto">' + esc(r.name_en) + '</b> <small class="ag-muted">(الكود ' + esc(r.id) + ' · ' + esc(Number(r.pack_parts) > 1 ? r.pack_parts + ' جزء في العبوة' : 'العبوة من غير أجزاء') + ')</small>';
      q('.it-ippicked').classList.remove('ag-muted');
      var had = list.filter(function (p) { return Number(p.item_id) === Number(r.id); })[0];
      if (had) { var hq = partQty(had); q('#ipPacks').value = hq.packs; q('#ipUnits').value = hq.units; say('الصنف ده مكوّن خلاص: الكمية الجديدة هتتكتب مكان القديمة'); } else say('');
      q('#ipUnits').disabled = !(Number(r.pack_parts) > 1);
      if (q('#ipUnits').disabled) q('#ipUnits').value = 0;
      q('#ipPacks').focus(); q('#ipPacks').select();
    });
    var add = function () {
      if (!pickd) { say('اختار الصنف الأول', true); q('#ipName').focus(); return; }
      var n = Math.max(1, Number(pickd.pack_parts) || 1), packs = parseNum(q('#ipPacks').value) || 0, units = parseNum(q('#ipUnits').value) || 0;
      if (packs < 0 || units < 0) { say('الكمية مش مظبوطة', true); return; }
      var total = Math.round((packs * n + units) * 10000) / 10000;
      if (!(total > 0)) { say('اكتب العبوات أو الأجزاء', true); q('#ipPacks').focus(); q('#ipPacks').select(); return; }
      var lines = list.filter(function (p) { return Number(p.item_id) !== Number(pickd.id); }).concat([{ item_id: pickd.id, qty_units: total }]);
      if (rec) setRecipe(true, lines, '«' + pickd.name_en + '» اتضاف للوصفة', close);
      else setParts(lines, '«' + pickd.name_en + '» اتضاف للمكونات', true, close);
    };
    sub.addEventListener('click', function (e) { var b = e.target.closest('[data-ip]'); if (!b) return; var k = b.getAttribute('data-ip'); if (k === 'add') add(); else if (k === 'exit') close(); });
    sub.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.target.id === 'ipPacks' || e.target.id === 'ipUnits')) { e.preventDefault(); add(); } });
  }
  function partDel(rec) {
    var c = st.card;
    if (!c) return;
    var list = rec ? recLines(c) : c.parts, p = list[(rec ? c.rsel : c.psel) || 0];
    if (!p) { cmsg('اختار المكوّن من الجدول الأول', true); return; }
    askCard('متأكد من حذف هذا المكون؟ (' + (p.name || p.item_id) + ')', function () {
      var rest = list.filter(function (x) { return x !== p; }), done = 'المكوّن «' + (p.name || p.item_id) + '» اتحذف';
      if (rec) setRecipe(true, rest, done); else setParts(rest, done, true);
    });
  }
  // «تحميل المكونات من صنف آخر»: مكونات الصنف التاني بكمياتها مكان اللي هنا (من وصفته أو من مكوناته اللي بتتخصم مع البيع، أيهم موجود)
  function partLoad(rec) {
    var c = st.card;
    if (!c || !c.id) return;
    if (!canEdit()) { cmsg(NOEDIT, true); return; }
    if (!rec && !c.parts.length && c.onhand) { cmsg(HAS_STOCK, true); return; }
    var have = rec ? recLines(c).length : c.parts.length;
    var from = function (tb, id) { return ui.call('/' + tb + '?master_item_id=eq.' + Number(id) + '&select=item_id,qty_units'); };
    var sub = subWin('تحميل المكونات من صنف آخر', true), busy = false;
    var q = function (x) { return sub.querySelector(x); };
    sub.querySelector('.it-card > p.ag-muted').outerHTML = PICK_HTML + '<p id="ipMsg" class="it-msg" role="status"></p>' +
      '<div class="it-bottom"><span class="it-sp"></span><button type="button" class="it-btn it-soft" data-ip="exit">خروج</button></div>';
    var say = function (t, bad) { q('#ipMsg').textContent = t || ''; q('#ipMsg').className = 'it-msg' + (bad ? ' ag-err' : ''); };
    var close = function () { if (sub.parentNode) sub.parentNode.removeChild(sub); };
    sub.addEventListener('click', function (e) { if (e.target.closest('[data-ip="exit"]')) close(); });
    itemPicker(sub, function (r) {
      if (busy) return;
      if (Number(r.id) === Number(c.id)) { say('اختار صنف تاني', true); return; }
      busy = true; say('بيجيب مكونات «' + r.name_en + '»…');
      from(rec ? 'item_recipes' : 'item_contents', r.id).then(function (lines) {
        return lines && lines.length ? lines : from(rec ? 'item_contents' : 'item_recipes', r.id);
      }).then(function (lines) {
        busy = false;
        if (!sub.parentNode || st.card !== c) return;
        if (!lines || !lines.length) { say('الصنف الذى قمت باختياره ليس له مكونات', true); return; }
        var done = 'اتحمّل ' + lines.length + ' مكوّن من «' + r.name_en + '»';
        var go = function () { if (rec) setRecipe(true, lines, done); else setParts(lines, done, true); };
        close();
        if (have) askCard('المكونات اللي هنا هتتبدل بمكونات «' + r.name_en + '» (' + lines.length + '). تكمل؟', go); else go();
      }).catch(function (e) { busy = false; if (sub.parentNode) say(err(e), true); });
    });
  }
  function showTab(i) {
    var c = st.card; c.tab = i;
    Array.prototype.forEach.call(c.wrap.querySelectorAll('.it-tab'), function (b, k) { b.classList.toggle('on', k === i); });
    Array.prototype.forEach.call(c.wrap.querySelectorAll('.it-pane'), function (p, k) { p.hidden = k !== i; });
    if (i === 4) { loadPics(); loadOffers(); loadSerials(); }
  }
  // ------------------------------------------------------------------ عروض الصنف (تاب «أخرى») زي فارما فلاي
  // القايمة: العروض اللي عليها الصنف (نسبة الخصم، من، الى، الحالة، «المستخدم:»)، و«عروض خصم سعر» (ItemsPriceDiscount) = عرض بصنف واحد بنسبة
  // من تاريخ لتاريخ، و× «متأكد من حذف هذا العرض؟» (عرض الصنف لوحده بيقف، وعرض فيه أصناف تانية الصنف بس بيخرج منه). للمالك والمدير
  var OF_STATE = { running: 'شغال', soon: 'لسه هيبدأ', ended: 'خلص', stopped: 'اتوقف' };
  function canOffer() { var r = (ui.session && ui.session.role) || ''; return r === 'owner' || r === 'manager'; }
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var h = ''; for (var i = 0; i < 32; i++) h += Math.floor(Math.random() * 16).toString(16);
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-4' + h.slice(13, 16) + '-a' + h.slice(17, 20) + '-' + h.slice(20);
  }
  function loadOffers() {
    var c = st.card, box = c && c.wrap.querySelector('#itOffers');
    if (!box) return;
    var head = '<div class="it-ofhead"><b>عروض الصنف</b><button type="button" class="it-btn it-soft" data-c="offernew"' + (c.id && canOffer() ? '' : ' disabled') + '>عروض خصم سعر</button></div>';
    if (!c.id) { box.innerHTML = head + '<p class="ag-muted">احفظ الصنف الأول (F10) وبعدين اعمل له عرض</p>'; return; }
    if (!canOffer()) { box.innerHTML = head + '<p class="ag-muted">يجب ان تكون مشرف لتتمكن من استخدام هذه الخاصية</p>'; return; }
    if (!box.querySelector('table')) box.innerHTML = head + '<p class="ag-muted">بيحمّل…</p>';
    ui.call('/rpc/item_offers', { method: 'POST', body: { p_item: Number(c.id) } }).then(function (rows) {
      if (st.card !== c) return;
      c.offers = rows || [];
      var when = function (t) { return esc(String(t || '').replace('T', ' ')); };
      box.innerHTML = head + (c.offers.length ? '<div class="it-ofgrid"><table class="ag-table"><thead><tr><th>بيان العرض</th><th>نسبة الخصم</th><th>من</th><th>الى</th><th>الحالة</th><th>المستخدم</th><th></th></tr></thead><tbody>' +
        c.offers.map(function (o, i) {
          var live = o.state === 'running' || o.state === 'soon';
          return '<tr><td dir="auto">' + esc(o.name) + (Number(o.items) > 1 ? ' <small class="ag-muted">· ' + esc(o.items) + ' صنف</small>' : '') + '</td><td dir="ltr">' + esc(Number(o.pct)) + '%</td><td dir="ltr">' + when(o.from) + '</td><td dir="ltr">' + when(o.to) + '</td>' +
            '<td><span class="of-st of-' + esc(o.state) + '">' + esc(OF_STATE[o.state] || o.state) + '</span></td><td dir="auto">' + esc(o.user || '') + '</td>' +
            '<td>' + (live ? '<button type="button" class="ag-close" data-ofdrop="' + i + '" aria-label="حذف العرض">×</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="ag-muted">مفيش عروض على الصنف ده</p>');
    }).catch(function (e) { if (st.card === c) box.innerHTML = head + '<p class="ag-err">' + esc(err(e)) + '</p>'; });
  }
  // ------------------------------------------------------------------ «صورة الصنف» (تاب «أخرى») زي فارما فلاي (ItemsPics)
  // فارما فلاي بيحفظ مسار الملف في فولدر لازم يتعمل له اعداد. أجزا بيصغّر الصورة (أطول ضلع 1000 نقطة، JPEG) ويحفظها جوه الدفتر:
  // بتظهر على كل الأجهزة وبتتنسخ مع النسخة الاحتياطية. لمستنا: لحد 10 صور، و«الأساسية» بتظهر في كل الشاشات بدل صورة السيستم،
  // والصورة تتلصق (Ctrl+V) أو تتسحب على الكارت
  var PIC_MAX = 10, NOT_PIC = 'الملف ده مش صورة: اختار صورة (JPG أو PNG أو BMP أو GIF)';
  function hasFiles(dt) { return !!(dt && dt.types && Array.prototype.indexOf.call(dt.types, 'Files') >= 0); }
  function imageFiles(dt) {
    var out = [];
    if (!dt) return out;
    Array.prototype.forEach.call(dt.files || [], function (f) { if (/^image\//.test(f.type || '')) out.push(f); });
    if (!out.length && dt.items) Array.prototype.forEach.call(dt.items, function (x) { if (x.kind === 'file' && /^image\//.test(x.type || '')) { var f = x.getAsFile(); if (f) out.push(f); } });
    return out;
  }
  function shrink(file) {
    return new Promise(function (ok, bad) {
      if (!file || !/^image\//.test(file.type || '')) { bad(new Error(NOT_PIC)); return; }
      var u = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, 1000 / Math.max(w, h, 1)), cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
        var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);   // الشفاف بيبقى أبيض
        URL.revokeObjectURL(u); ok(cv.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = function () { URL.revokeObjectURL(u); bad(new Error(NOT_PIC)); };
      img.src = u;
    });
  }
  function loadPics() {
    var c = st.card, box = c && c.wrap.querySelector('#itPics');
    if (!box) return;
    if (!c.id) { box.innerHTML = picHead(c) + '<p class="ag-muted">احفظ الصنف الأول (F10) وبعدين حط صوره</p>'; return; }
    if (!box.querySelector('.it-picgrid')) box.innerHTML = picHead(c) + '<p class="ag-muted">بيحمّل…</p>';
    ui.call('/item_pics?item_id=eq.' + Number(c.id) + '&select=id,is_main,data&order=is_main.desc,id.asc').then(function (rows) {
      if (st.card !== c) return;
      c.pics = rows || [];
      drawPics();
    }).catch(function (e) { if (st.card === c) box.innerHTML = picHead(c) + '<p class="ag-err">' + esc(err(e)) + '</p>'; });
  }
  function picHead(c) {
    var add = c.id && canEdit() && (c.pics || []).length < PIC_MAX;
    // خانة الملف بره #itPics (جنبها في الكارت): الصور بتترسم من جديد لما الدفتر يرد، وكانت بتشيل الخانة فالملف اللي اتختار بيضيع (وقعت على CI)
    return '<div class="it-ofhead"><b>صورة الصنف</b><button type="button" class="it-btn it-soft" data-c="picadd"' + (add ? '' : ' disabled') + '>إضافة صورة…</button>' +
      '<button type="button" class="it-btn it-soft" data-c="picshoot"' + (add ? '' : ' disabled') + '>صوّر بالكاميرا</button></div>';
  }
  // «صوّر بالكاميرا» (كلامه 2027-01-01: «و يبقا عنده القدرة يصور بنفسه كمان»): كاميرا الجهاز جوه الكارت. Enter أو مسافة = صوّر، Esc = خروج. الصورة بتدخل من نفس باب «إضافة صورة»
  function shoot() {
    var c = st.card; if (!c) return;
    if (!c.id) { cmsg('احفظ الصنف الأول (F10)', true); return; }
    if (!canEdit()) { cmsg(NOEDIT, true); return; }
    if (Date.now() - (c.shotAt || 0) < 700) { c.shotAt = Date.now(); return; }   // Enter لسه مضغوط من الصورة اللي فاتت
    if (c.picBusy) { cmsg('لحظة: الصورة اللي قبلها لسه بتتحفظ', true); return; }
    var md = navigator.mediaDevices, stream = null, cams = [], at = 0, turn = 0, sub = subWin('صوّر الصنف', true);
    sub.querySelector('.it-card > p.ag-muted').outerHTML = '<div class="it-cam"><video muted playsinline autoplay></video></div><p class="it-msg" role="status">بيفتح الكاميرا…</p>' +
      '<div class="it-bottom"><button type="button" class="it-btn it-main" data-cam="shot" disabled>صوّر</button><button type="button" class="it-btn it-soft" data-cam="next" hidden>الكاميرا التانية</button><span class="it-sp"></span><button type="button" class="it-btn it-soft" data-cam="exit">خروج</button></div>';
    var box = ui, seen = setInterval(function () { if (!sub.isConnected) clearInterval(seen); else if (!box.on() || document.hidden || (window.AgzaLock && window.AgzaLock.isOpen())) sub.parentNode.removeChild(sub); }, 400);   // شاشة تانية اتفتحت فوقها أو البرنامج اتصغّر: الكاميرا بتتقفل، من غير ما تاخد المؤشر من اللي فوق
    sub.addEventListener('keydown', function (e) { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); } }, true);   // Enter اللي فتح الشباك ولسه مضغوط مايصوّرش
    var v = sub.querySelector('video'), m = sub.querySelector('.it-msg'), go = sub.querySelector('[data-cam="shot"]'), next = sub.querySelector('[data-cam="next"]');
    var say = function (t, bad) { m.textContent = t || ''; m.className = 'it-msg' + (bad ? ' ag-err' : ''); };
    var stop = function () { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; };
    // الشباك بيتقفل من كذا حتة (×، Esc، قفل الكارت): الكاميرا بتتطفي معاه في كل الحالات
    var watch = new MutationObserver(function () { if (!sub.isConnected) { watch.disconnect(); turn++; stop(); } });
    watch.observe(document.body, { childList: true, subtree: true });
    var open = function () {
      var my = ++turn; stop(); go.disabled = true; say('بيفتح الكاميرا…');
      if (!md || !md.getUserMedia) { say('الكاميرا بتشتغل على الجهاز اللي عليه أجزا نفسه. من هنا: «إضافة صورة…» أو الصق الصورة (Ctrl+V)', true); return; }
      var want = { width: { ideal: 1920 }, height: { ideal: 1080 } }; if (cams[at]) want.deviceId = { exact: cams[at] }; else want.facingMode = { ideal: 'environment' };
      md.getUserMedia({ video: want, audio: false }).then(function (s) {
        if (my !== turn || !sub.isConnected || !box.on()) { s.getTracks().forEach(function (t) { t.stop(); }); return null; }
        stream = s; v.srcObject = s;
        return Promise.resolve(v.play()).catch(function () { /* autoplay */ }).then(function () {
          if (my !== turn) return null;
          go.disabled = false; go.focus(); say('قرّب العلبة لحد ما الاسم يبان، ودوس «صوّر» أو Enter');
          return md.enumerateDevices().then(function (d) {
            cams = d.filter(function (x) { return x.kind === 'videoinput' && x.deviceId; }).map(function (x) { return x.deviceId; });
            var id = s.getVideoTracks()[0].getSettings().deviceId; at = Math.max(0, cams.indexOf(id)); next.hidden = cams.length < 2;
          });
        });
      }).catch(function (e) {
        if (my !== turn) return;
        var n = e && e.name;
        say(n === 'NotFoundError' || n === 'OverconstrainedError' ? 'مفيش كاميرا على الجهاز ده: وصّل كاميرا، أو صوّر بالموبايل وحط الصورة من «إضافة صورة…»'
          : n === 'NotAllowedError' ? 'الكاميرا مقفولة على أجزا: دوس علامة الكاميرا اللي فوق واختار «سماح»، وافتح الشباك ده تاني'
            : n === 'NotReadableError' ? 'الكاميرا فاتحها برنامج تاني: اقفله وجرّب تاني' : 'الكاميرا مافتحتش: ' + err(e), true);
      });
    };
    var shot = function () {
      if (go.disabled || !stream || !v.videoWidth) return;
      var cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext('2d').drawImage(v, 0, 0);
      go.disabled = true;
      cv.toBlob(function (b) { if (!b || st.card !== c) return; c.shotAt = Date.now(); sub.shut(); addPics([b]); }, 'image/jpeg', 0.92);
    };
    sub.addEventListener('click', function (e) { var b = e.target.closest('[data-cam]'); if (!b) return; var k = b.getAttribute('data-cam'); if (k === 'shot') shot(); else if (k === 'next') { at = (at + 1) % cams.length; open(); } else sub.shut(); });
    open();
  }
  function drawPics() {
    var c = st.card, box = c && c.wrap.querySelector('#itPics');
    if (!box) return;
    var edit = canEdit(), pics = c.pics || [];
    var tip = '<p class="ag-muted it-note">' + (!edit ? NOEDIT : (pics.length < PIC_MAX ? 'أو الصق صورة (Ctrl+V) أو اسحبها على الكارت. ' : 'للصنف ' + PIC_MAX + ' صور: احذف صورة عشان تضيف. ') +
      'الصورة بتتصغّر وتتحفظ جوه الدفتر (بتظهر على كل الأجهزة وبتتنسخ مع النسخة الاحتياطية)، و«الأساسية» هي اللي بتظهر في كل الشاشات.') + '</p>';
    if (!pics.length) {
      box.innerHTML = picHead(c) + '<div class="it-picgrid"><figure class="it-pic it-picsys">' + M.pic(c.id, 'big') + '<figcaption>صورة السيستم (لو موجودة)، واللي هتضيفها هتظهر بدلها</figcaption></figure></div>' + tip;
      return;
    }
    box.innerHTML = picHead(c) + '<div class="it-picgrid">' + pics.map(function (p, i) {
      return '<figure class="it-pic' + (p.is_main ? ' main' : '') + '"><img alt="صورة ' + (i + 1) + '" src="' + esc(p.data) + '" data-pic-view="' + i + '"><figcaption>' +
        (p.is_main ? '<b>★ الأساسية</b>' : (edit ? '<button type="button" class="it-btn it-soft" data-pic-main="' + i + '">خليها الأساسية</button>' : '')) +
        (edit ? '<button type="button" class="ag-close" data-pic-del="' + i + '" aria-label="حذف الصورة">×</button>' : '') + '</figcaption></figure>';
    }).join('') + '</div>' + tip;
  }
  function picsChanged(c) { loadPics(); if (M.picsChanged) M.picsChanged(c.id); }
  function addPics(files) {
    var c = st.card;
    if (!c || !c.form) return;
    if (!c.id) { cmsg('احفظ الصنف الأول (F10)', true); return; }
    if (!canEdit()) { cmsg(NOEDIT, true); return; }
    if (!files.length) return;
    if (c.picBusy) { cmsg('لحظة: الصورة اللي قبلها لسه بتتحفظ، ضيف دي تاني بعدها', true); return; }
    var room = PIC_MAX - (c.pics || []).length;
    if (room <= 0) { cmsg('للصنف ' + PIC_MAX + ' صور: احذف صورة الأول', true); return; }
    var skip = Math.max(0, files.length - room), n = 0, p = Promise.resolve();
    files = files.slice(0, room);
    c.picBusy = true; cmsg('بيحفظ الصورة…');
    files.forEach(function (f) {
      p = p.then(function () { return shrink(f); })
        .then(function (d) { return ui.call('/rpc/item_pic_add', { method: 'POST', body: { p_item: Number(c.id), p_data: d } }); })
        .then(function () { n++; });
    });
    p.then(function () {
      c.picBusy = false;
      if (st.card !== c) return;
      cmsg((n === 1 ? 'الصورة اتحفظت' : 'اتحفظت ' + n + ' صور') + (skip ? ' (والباقي لأ: للصنف ' + PIC_MAX + ' صور بالكتير)' : ''));
      picsChanged(c);
    }).catch(function (e) {
      c.picBusy = false;
      if (st.card !== c) return;
      cmsg(err(e), true);
      if (n) picsChanged(c);
    });
  }
  function delPic(i) {
    var c = st.card, p = c && c.pics && c.pics[i];
    if (!p) return;
    if (!canEdit()) { cmsg(NOEDIT, true); return; }
    askCard('متأكد من حذف هذه الصورة؟', function () {
      ui.call('/rpc/item_pic_delete', { method: 'POST', body: { p_id: p.id } }).then(function () {
        if (st.card !== c) return;
        cmsg('الصورة اتحذفت'); picsChanged(c);
      }).catch(function (e) { if (st.card === c) cmsg(err(e), true); });
    });
  }
  function mainPic(i) {
    var c = st.card, p = c && c.pics && c.pics[i];
    if (!p) return;
    if (!canEdit()) { cmsg(NOEDIT, true); return; }
    ui.call('/rpc/item_pic_main', { method: 'POST', body: { p_id: p.id } }).then(function () {
      if (st.card !== c) return;
      cmsg('دي بقت الصورة الأساسية للصنف'); picsChanged(c);
    }).catch(function (e) { if (st.card === c) cmsg(err(e), true); });
  }  function dropOffer(i) {
    var c = st.card, o = c && c.offers && c.offers[i];
    if (!o) return;
    askCard('متأكد من حذف هذا العرض؟' + (Number(o.items) > 1 ? ' (العرض «' + o.name + '» فيه ' + o.items + ' صنف: الصنف ده بس هيخرج منه)' : ''), function () {
      ui.call('/rpc/item_offer_drop', { method: 'POST', body: { p: { offer_id: o.id, item_id: Number(c.id) } } }).then(function (r) {
        if (st.card !== c) return;
        cmsg(r && r.stopped ? 'العرض «' + o.name + '» اتوقف' : 'الصنف خرج من العرض «' + o.name + '»');
        loadOffers();
      }).catch(function (e) { if (st.card === c) cmsg(err(e), true); });
    });
  }
  // شباك «عروض خصم سعر» زي فارما فلاي: نسبة الخصم، من - تاريخ، الى - تاريخ (من أول اليوم لآخره). لمستنا: السعر بعد الخصم قدامك
  function newOffer() {
    var c = st.card; if (!c) return;
    if (!c.id) { cmsg('احفظ الصنف الأول (F10)', true); return; }
    if (!canOffer()) { cmsg('يجب ان تكون مشرف لتتمكن من استخدام هذه الخاصية', true); return; }
    var price = parseNum(c.wrap.querySelector('[data-f="public_price"]').value), name = (c.orig && c.orig.name_en) || String(c.id), key = uid(), busy = false;
    var day = function (n) { var d = new Date(Date.now() + n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    var sub = subWin('عروض خصم سعر', true);
    sub.querySelector('.it-card > p.ag-muted').outerHTML = '<p class="ag-muted">' + esc(name) + (price > 0 ? ' · سعر البيع <b dir="ltr">' + money(price) + '</b>' : '') + '</p>' +
      '<div class="it-row"><label class="it-f">نسبة الخصم %<input id="ioPct" class="it-num" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
      '<label class="it-f">من - تاريخ<input id="ioFrom" type="date" dir="ltr" value="' + day(0) + '"></label>' +
      '<label class="it-f">الى - تاريخ<input id="ioTo" type="date" dir="ltr" value="' + day(7) + '"></label></div>' +
      '<p class="it-ofafter">السعر بعد الخصم <b id="ioAfter" dir="ltr">—</b></p><p id="ioMsg" class="it-msg" role="status"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn it-main" data-io="save">حفظ</button><span class="it-sp"></span><button type="button" class="it-btn it-soft" data-io="exit">خروج</button></div>';
    var q = function (s) { return sub.querySelector(s); };
    var say = function (t, bad) { q('#ioMsg').textContent = t || ''; q('#ioMsg').className = 'it-msg' + (bad ? ' ag-err' : ''); };
    var upd = function () { var p = parseNum(q('#ioPct').value); q('#ioAfter').textContent = price > 0 && p > 0 && p < 100 ? money(Math.round(price * (100 - p)) / 100) : '—'; };
    var close = function () { if (sub.parentNode) sub.parentNode.removeChild(sub); };
    var save = function () {
      if (busy) return;
      var p = parseNum(q('#ioPct').value), f = q('#ioFrom').value, t = q('#ioTo').value;
      if (!(p > 0 && p < 100)) { say('نسبة الخصم من 0 لـ 100', true); q('#ioPct').focus(); return; }
      if (!f || !t) { say('اكتب من تاريخ والى تاريخ', true); return; }
      if (t < f) { say('الى تاريخ لازم يبقى بعد من تاريخ', true); return; }
      p = Math.round(p * 100) / 100; busy = true; say('بيحفظ…');
      ui.call('/rpc/save_offer', { method: 'POST', body: { p: { client_uuid: key, name: 'خصم سعر: ' + name, pct: p, from: f + 'T00:00', to: t + 'T23:59', items: [Number(c.id)] } } })
        .then(function () { close(); if (st.card !== c) return; cmsg('اتعمل عرض ' + p + '% على الصنف'); loadOffers(); })
        .catch(function (e) { busy = false; if (sub.parentNode) say(err(e), true); });
    };
    sub.addEventListener('input', upd);
    sub.addEventListener('click', function (e) { var b = e.target.closest('[data-io]'); if (b) { if (b.getAttribute('data-io') === 'save') save(); else close(); } });
    sub.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); save(); } });
    q('#ioPct').focus();
  }
  function openCard(id, preset, after) {
    var win = ui.win(), wrap = document.createElement('div');
    wrap.className = 'it-cardwrap'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', 'بيانات صنف');
    wrap.innerHTML = '<div class="it-card"><p class="ag-muted">بيحمّل الكارت…</p></div>';
    win.appendChild(wrap);
    var c = { id: id, wrap: wrap, tab: 0, bars: [], origBars: [], parts: [], saved: !!after, busy: false, after: after || null };
    st.card = c;
    var row = id ? ui.call('/items?id=eq.' + Number(id) + '&select=*') : Promise.resolve([preset || {}]);
    var bars = id ? ui.call('/item_barcodes?item_id=eq.' + Number(id) + '&select=barcode&order=barcode.asc') : Promise.resolve([]);
    var parts = id ? ui.call('/item_contents?master_item_id=eq.' + Number(id) + '&select=item_id,qty_units') : Promise.resolve([]);
    var have = id ? ui.call('/v_item_list?select=onhand_units&id=eq.' + Number(id)).catch(function () { return []; }) : Promise.resolve([]);
    var recipe = id ? ui.call('/rpc/item_recipe', { method: 'POST', body: { p_item: Number(id) } }).catch(function () { return null; }) : Promise.resolve(null);
    Promise.all([cats(), row, bars, parts, sups(), have, mains(), vats(), recipe]).then(function (a) {
      if (st.card !== c) return;
      var r = a[1] && a[1][0];
      // الصنف الجديد «سعر متغير» لو الإعداد متعلّم (فارما فلاي VariableSalesPriceByDefault): اتجاب مع فتح البرنامج، فالكارت مابيستناش
      if (!id && r && window.AgzaShop && window.AgzaShop.new_item_variable_price && r.variable_price === undefined) r = Object.assign({ variable_price: true }, r);
      if (!r) throw new Error('الصنف مش لاقيه في الدفتر');
      c.nameOld = id && r.name_old && r.name_old !== r.name_en ? r.name_old : '';
      c.pass = !!r.pass_through || Number(id) === 1;   // «أصناف متنوعة»: كودها مايتغيرش
      c.onhand = a[5] && a[5][0] ? Number(a[5][0].onhand_units) || 0 : 0;
      c.form = fromRow(r);
      c.orig = id ? fromRow(r) : fromRow({});   // الجديد: الأصل فاضي، فأي بيانات (حتى المنسوخة) بتتحسب تغيير
      c.bars = (a[2] || []).map(function (x) { return x.barcode; }); c.origBars = c.bars.slice();
      c.parts = a[3] || [];
      c.recipe = a[8] || { manufactured: !!r.manufactured, lines: [] };
      wrap.innerHTML = cardHtml(c, a[0], a[4], a[6], a[7]);
      renderBars(); renderParts();
      if (id && canCost()) {
        ui.call('/rpc/item_costs', { method: 'POST', body: { p_item: Number(id) } }).then(function (k) { if (st.card === c) { c.costs = k || {}; showCosts(); } }).catch(function () { /* الخانات بتفضل «—» */ });
      }
      var first = wrap.querySelector('[data-f="name_en"]'); if (first) { first.focus(); first.select(); }
      if (c.after) { showTab(c.after.tab); cmsg(c.after.text, false, c); c.after = null; }   // الكارت اتفتح من جديد بعد «تغيير كود هذا الصنف»
      // زي فارما فلاي (GetItemsNextCode): الصنف الجديد بيبيّن الكود اللي جاي، ويتعدّل قبل الحفظ
      if (!id) {
        ui.call('/rpc/item_next_code', { method: 'POST', body: {} }).then(function (n) {
          var ci = wrap.querySelector('#itCode');
          if (st.card !== c || c.id || !ci || ci.value !== '' || n == null) return;
          c.next = String(n); ci.value = c.next;
        }).catch(function () { /* بيفضل «تلقائي» */ });
      }
      if (c.parts.length) {
        ui.call('/items?select=id,name_en,pack_parts&id=in.(' + c.parts.map(function (p) { return Number(p.item_id); }).join(',') + ')').then(function (ns) {
          var m = {}; (ns || []).forEach(function (n) { m[n.id] = n; });
          c.parts.forEach(function (p) { var n = m[p.item_id]; if (n) { p.name = n.name_en; p.parts = n.pack_parts; } }); if (st.card === c) renderParts();
        }).catch(function () { /* الأسماء مش ضرورية */ });
      }
    }).catch(function (e) { closeCard(); msg(err(e), true); });
  }
  function closeCard() {
    var c = st.card;
    if (c && c.wrap.parentNode) c.wrap.parentNode.removeChild(c.wrap);
    st.card = null;
    var q = $q('itQ');
    if (c && c.saved && q) {
      if (!st.q) { st.q = String(c.id); q.value = st.q; }
      search(st.q);
    }
    if (q) q.focus();
  }
  function exitCard() {
    var c = st.card;
    if (!c || !c.form) { closeCard(); return; }
    if (c.busy) { cmsg('بيحفظ… استنى لحظة', false, c); return; }   // Esc بعد F10 على طول: الحفظ ماخلصش، مايسألش «الخروج بدون الحفظ؟»
    if (!dirty(c)) { closeCard(); return; }
    askCard('بعض بيانات هذا الصنف تم تغييرها. الخروج بدون الحفظ؟', closeCard);
  }
  // رسالة فارما فلاي لما المستخدم مالوش حق يعدّل في الأصناف (الكاشير، أو الدفتر رفض)
  var NOEDIT = 'صلاحياتك كمستخدم لا تمكنك من اجراء اى تعديلات على الاصناف';
  // صلاحية «يمكنه تعديل الاصناف» من «برنامج المستخدمين» (مفتاح ناقص = مسموح، والمالك مسموحله)
  function canEdit() {
    var s = ui.session || {};
    return s.role === 'owner' || (/^(manager|pharmacist)$/.test(s.role || '') && !(s.perms && s.perms.change_item === false));
  }
  // كود الصنف الجديد: null = تلقائي (فاضي أو زي اللي جاي)، false = مش صالح، رقم = الكود المكتوب
  function wantedCode(c) {
    var ci = c.wrap.querySelector('#itCode');
    if (c.id || !ci) return null;
    var v = digits(ci.value).trim();
    if (v === '' || v === c.next) return null;
    if (!/^\d{1,9}$/.test(v) || Number(v) < 1) return false;
    return Number(v);
  }
  // حفظ وفيه خانة غلط: المؤشر يروح للخانة نفسها بعد ما تابها يتفتح
  function badBox(c, t) {
    var k = [['الأقصى', 'max_stock'], ['اقصى حد', 'max_stock'], ['اسم الصنف', 'name_en'], ['الوحدات بالعبوة', 'pack_parts'], ['سعر البيع', 'public_price'], ['نوعية', 'pick-main'], ['فئة', 'pick-cat'], ['يجب اختيار مورد', 'pick-sup'],
      ['حد الطلب', 'min_stock'], ['الرف', 'rack'], ['الوزن', 'weight'], ['كوتة', 'daily_quota'], ['التنبيه قبل', 'expiry_alert_months'], ['نسبة الخصم', 'buy_discount'], ['الضريبة قيمة', 'buy_tax'],
      ['الربح', 'profit_value'], ['لا يمكن ادخال', 'wholesale_disc']].filter(function (x) { return t.indexOf(x[0]) >= 0; })[0];
    var el = k && c.wrap.querySelector(/^pick/.test(k[1]) ? 'button[data-c="' + k[1] + '"]' : '[data-f="' + k[1] + '"]');
    if (!el || el.disabled) return;
    var pane = el.closest('.it-pane');
    if (pane && pane.hidden) showTab(Array.prototype.indexOf.call(c.wrap.querySelectorAll('.it-pane'), pane));
    el.focus(); if (el.select) el.select();
  }
  function save() {
    var c = st.card, open = c && c.wrap.querySelector('#itCardAsk .it-ask');
    // سؤال مفتوح (× على باركود، نسخ الصنف…): يترد عليه الأول. كان بيقول «اتحفظ ✓» والباركود لسه ما اتمسحش
    if (open) { (open.querySelector('[data-ask="yes"], input') || open).focus(); cmsg('جاوب على السؤال الأول', true); return; }
    if (!c || !c.form || c.busy) return;
    if (!canEdit()) { cmsg(NOEDIT, true); return; }
    var code = wantedCode(c);
    if (code === false) { var cb = c.wrap.querySelector('#itCode'); cmsg('كود الصنف المدخل غير صالح', true); cb.focus(); cb.select(); return; }
    var f = readForm(), bad = validate(f);
    if (bad) { cmsg(bad, true); badBox(c, bad); return; }
    var d = c.id ? changed(f, c.orig) : body(f);
    // زي فارما فلاي: «لا يمكنك تغيير عدد الاجزاء بالعبوة بسبب وجود رصيد اجزاء للصنف» (الرصيد فيه علبة مفتوحة)
    var oldParts = Number(c.orig.pack_parts) || 1;
    if (c.id && d && 'pack_parts' in d && oldParts > 1 && Math.round(Math.abs(c.onhand) * 100) % Math.round(oldParts * 100) !== 0) {
      showTab(0); cmsg('لا يمكنك تغيير عدد الاجزاء بالعبوة بسبب وجود رصيد اجزاء للصنف', true); return;
    }
    var oldP = c.orig.public_price === '' ? null : Number(c.orig.public_price), newP = body(f).public_price;
    // «الرجوع لسعر البيع القديم» اتسأل عنه خلاص، فمابيتسألش تاني
    if (c.id && d && 'public_price' in d && oldP != null && !c.priceOk && newP !== c.revertPrice) {
      askCard('لقد قمت بتغيير سعر البيع للجمهور من ' + money(oldP) + ' إلى ' + money(newP) + '. حفظ السعر الجديد؟', function () { c.priceOk = true; save(); });
      return;
    }
    // صنف جديد بنفس الاسم والسعر: «هذا الصنف مسجل بالبرنامج من قبل بنفس الاسم والسعر»
    if (!c.id && !c.dupOk && newP != null && f.name_en.indexOf('*') < 0) {
      c.busy = true;
      var nm = f.name_en.trim();
      ui.call('/items?select=id,name_en&public_price=eq.' + newP + '&name_en=ilike.' + encodeURIComponent(nm) + '&limit=20').then(function (rows) {
        c.busy = false;
        rows = (rows || []).filter(function (x) { return String(x.name_en || '').trim().toLowerCase() === nm.toLowerCase(); });   // % و_ في الاسم مش علامات بحث
        if (rows.length) askCard('هذا الصنف مسجل بالبرنامج من قبل بنفس الاسم والسعر (كود ' + rows[0].id + '). تحفظه برضه؟', function () { c.dupOk = true; save(); });
        else { c.dupOk = true; save(); }
      }).catch(function () { c.busy = false; c.dupOk = true; save(); });
      return;
    }
    // زي فارما فلاي: «سعر التكلفة اعلى من سعر البيع متأكد من الاستمرار؟» (لما حاجة في التكلفة أو السعر اتغيرت)
    var cc = cardCost(f.public_price, f.buy_discount, f.buy_extra_discount, f.buy_tax);
    if (!c.costOk && cc != null && cc > newP && (!c.id || (d && ('public_price' in d || 'buy_discount' in d || 'buy_extra_discount' in d || 'buy_tax' in d)))) {
      showTab(0);
      askCard('سعر التكلفة اعلى من سعر البيع متأكد من الاستمرار؟', function () { c.costOk = true; save(); });
      return;
    }
    c.priceOk = false; c.dupOk = false; c.costOk = false; c.busy = true; cmsg('بيحفظ…');
    var renamed = !!(c.id && d && 'name_en' in d), prevName = c.orig.name_en;
    var itemReq, fresh = !c.id;
    if (!c.id && code) d.id = code;
    if (!c.id) itemReq = ui.call('/items', { method: 'POST', body: d, headers: { Prefer: 'return=representation' } });
    else if (d) itemReq = ui.call('/items?id=eq.' + Number(c.id), { method: 'PATCH', body: d, headers: { Prefer: 'return=representation' } });
    else itemReq = Promise.resolve([{ id: c.id }]);
    itemReq.then(function (rows) {
      var r = rows && rows[0];
      if (!r) throw new Error(NOEDIT);
      c.id = r.id;
      var gone = c.origBars.filter(function (b) { return c.bars.indexOf(b) < 0; }), add = c.bars.filter(function (b) { return c.origBars.indexOf(b) < 0; });
      var p = Promise.resolve();
      // وحدات العبوة اتغيّرت: الدفتر قسّم كميات المكونات عليها، فالكارت المفتوح ياخد الكميات الجديدة (كان أول إضافة أو حذف بيرجّع القديمة)
      if (d && 'pack_parts' in d && c.parts.length) c.partsOld = true;   // لحد ما القراية تنجح: لو وقفت، «حفظ» اللي بعده بيقراهم
      if (c.partsOld) p = p.then(function () {
        return ui.call('/item_contents?master_item_id=eq.' + Number(c.id) + '&select=item_id,qty_units').then(function (now) {
          c.partsOld = false;
          c.parts.forEach(function (x) { (now || []).forEach(function (n) { if (Number(n.item_id) === Number(x.item_id)) x.qty_units = n.qty_units; }); });
        });
      });
      // والرصيد في الكارت المفتوح على التقسيم الجديد: من غيره تصليح رقم اتكتب غلط كان بيترفض «رصيد اجزاء» لحد ما الكارت يتقفل ويتفتح
      // (والتقسيم نفسه اتحفظ خلاص: لو الباركود اللي بعده وقف، «حفظ» تاني مايتحسبش تغيير)
      if (d && 'pack_parts' in d && !fresh) { c.onhand = Math.round(c.onhand / oldParts * parseNum(f.pack_parts) * 100) / 100; c.orig.pack_parts = f.pack_parts; }
      // والصنف ده جوه كارت «بالقرص»: الكارت بيفضل ياخد نفس عدد الأجزاء زي فارما فلاي، والرسالة بتقول هياخد كام من العلبة الجديدة
      if (d && 'pack_parts' in d && !fresh) p = p.then(function () {
        return ui.call('/item_contents?item_id=eq.' + Number(c.id) + '&select=qty_units,card:items!item_contents_master_item_id_fkey(name_en)&order=master_item_id&limit=4')
          .then(function (rows2) { c.cardNote = cardsTake(rows2, parseNum(f.pack_parts)); }, function () { });   // الرسالة بس: الصنف اتحفظ
      });
      if (gone.length) p = p.then(function () {
        return ui.call('/item_barcodes?item_id=eq.' + Number(c.id) + '&barcode=in.(' + gone.map(function (b) { return encodeURIComponent(b); }).join(',') + ')', { method: 'DELETE', headers: { Prefer: 'return=representation' } })
          .then(function (del) {
            if (!del || del.length !== gone.length) throw new Error(NOEDIT);
            c.origBars = c.origBars.filter(function (b) { return gone.indexOf(b) < 0; });   // اتشالوا خلاص: لو الجديد وقف، المحاولة التانية ماتشيلهمش تاني
          });
      });
      if (add.length) p = p.then(function () {
        return ui.call('/item_barcodes', { method: 'POST', body: add.map(function (b) { return { barcode: b, item_id: Number(c.id) }; }) });
      });
      return p;
    }).then(function () {
      // السعر بعد الحفظ بقرشين (80.00 مش 80): في الخانة وفي الأصل اللي بيتقارن بيه
      var pn = parseNum(f.public_price), pbox = c.wrap.querySelector('[data-f="public_price"]');
      if (pn != null && !isNaN(pn)) { f.public_price = money(pn); if (pbox && parseNum(pbox.value) === pn) pbox.value = f.public_price; }
      c.orig = f; c.origBars = c.bars.slice(); c.saved = true; c.busy = false; c.revertPrice = undefined;
      if (renamed) { c.nameOld = prevName; var ob = c.wrap.querySelector('[data-c="oldname"]'); if (ob) ob.hidden = false; }   // الدفتر حفظ الاسم اللي قبله
      var cv = c.wrap.querySelector('#itCode'); cv.value = c.id; cv.readOnly = true;
      ['moves', 'copy', 'buys', 'actives', 'labels', 'labels4all', 'count', 'negfix', 'stockcost', 'avgfix', 'zeroall', 'recode'].forEach(function (k) { var bt = c.wrap.querySelector('[data-c="' + k + '"]'); if (bt) bt.disabled = false; });
      if (st && st.card === c && c.tab === 4) showTab(4);   // وتاب «أخرى» (الصور والعروض والأرقام) لو مفتوح
      if (st && st.card === c) renderParts();   // «مكونات» بعد أول حفظ لصنف جديد: التاب يتفتح (كان لسه بيقول «احفظ الصنف الأول»)
      cmsg('اتحفظ ✓' + (c.cardNote || ''), false, c); c.cardNote = '';
      // اتحفظ بـ Enter على «حفظ»: Enter كمان يقفل الكارت ويرجع للأصناف زي فارما فلاي
      var sb = c.wrap.querySelector('.it-bottom [data-c="save"]'), xb = c.wrap.querySelector('.it-bottom [data-c="exit"]');
      if (st && st.card === c && document.activeElement === sb && xb) xb.focus();
    }).catch(function (e) {
      c.busy = false;
      // الكود المكتوب متسجل على صنف تاني: رسالة فارما فلاي
      if (!c.id && code && /duplicate|23505|unique|409/i.test((e && e.message) || '')) { var cb2 = c.wrap.querySelector('#itCode'); cmsg('لا يمكن استخدام هذا الكود', true, c); if (st && st.card === c) { cb2.focus(); cb2.select(); } return; }
      cmsg(err(e), true, c);
    });
  }
  function copyItem() {
    var c = st.card; if (!c || !c.id) return;
    // كارت متغيّر ومش محفوظ: بيسأل زي الخروج، والنسخة بعد «نعم» بس
    if (c.busy) { cmsg('بيحفظ… استنى لحظة', false, c); return; }
    if (dirty(c)) { askCard('بعض بيانات هذا الصنف تم تغييرها، الخروج بدون الحفظ؟', function () { if (st && st.card === c) doCopy(c); }); return; }
    doCopy(c);
  }
  function doCopy(c) {
    var f = readForm();
    closeCardQuiet();
    var n = body(f);
    openCard(null, { name_en: f.name_en, name_ar: f.name_ar, category_id: n.category_id, main_category_id: n.main_category_id, supplier_id: n.supplier_id, pack_parts: parseNum(f.pack_parts),
      public_price: parseNum(f.public_price), is_fridge: f.is_fridge, track_stock: f.track_stock, variable_price: f.variable_price, active: true,
      reorder_visible: n.reorder_visible, reorder_general: n.reorder_general, bag_id: n.bag_id, min_stock: n.min_stock, reorder_note: n.reorder_note,
      rack: n.rack, drawer: n.drawer, weight: n.weight, max_stock: n.max_stock, order_size: n.order_size, daily_quota: n.daily_quota, monthly_quota: n.monthly_quota, min_sale: n.min_sale, expiry_alert_months: n.expiry_alert_months, sale_blocked: n.sale_blocked,
      buy_discount: n.buy_discount, buy_extra_discount: n.buy_extra_discount, buy_tax: n.buy_tax, has_expiry: n.has_expiry, in_stock_report: n.in_stock_report, vat_id: n.vat_id, notes: n.notes,
      profit_method: n.profit_method, profit_value: n.profit_value, has_serial: n.has_serial, has_guaranty: n.has_guaranty, guaranty_info: n.guaranty_info,
      wholesale_disc: n.wholesale_disc, dist_disc: n.dist_disc });
  }
  // «الرجوع للاسم القديم» (فارما فلاي cmdUndoName): الاسم القديم في الخانة، والحفظ بـ F10
  function oldName() {
    var c = st.card; if (!c || !c.form) return;
    if (!c.nameOld) { cmsg('لا يوجد اسم قديم مسجل للصنف', true); return; }
    askCard('تم تعديل اسم هذا الصنف من قبل، واسمه القديم «' + c.nameOld + '». هل تود الرجوع للاسم القديم؟', function () {
      var el = c.wrap.querySelector('[data-f="name_en"]'); el.value = c.nameOld; showTab(c.tab);
      cmsg('رجع الاسم القديم: احفظ بـ F10');
      el.focus();
    });
  }
  // «الرجوع لسعر البيع القديم»: السعر اللي قبل آخر تغيير (سجل تغييرات السعر في الدفتر)
  function oldPrice() {
    var c = st.card; if (!c || !c.id) return;
    ui.call('/price_changes?item_id=eq.' + Number(c.id) + '&select=old_price,new_price&order=changed_at.desc,id.desc&limit=1').then(function (r) {
      var x = r && r[0];
      if (!x || !(Number(x.old_price) > 0)) { cmsg('لا يوجد سعر قديم مسجل للصنف', true); return; }
      var p = Math.round(Number(x.old_price) * 100) / 100;
      askCard('متأكد من الرجوع لسعر البيع القديم؟ (' + money(p) + ')', function () {
        showTab(0);
        c.wrap.querySelector('[data-f="public_price"]').value = money(p); c.revertPrice = p; updPart();
        cmsg('رجع سعر البيع القديم ' + money(p) + ': احفظ بـ F10');
      });
    }).catch(function (e) { cmsg(err(e), true); });
  }
  // «جرد الصنف [F6]»: شاشة الجرد على الصنف ده لوحده (للمالك والمدير، زي شاشة الجرد)
  function countItem() {
    var r = st.card && st.card.id ? { id: st.card.id, name_en: (st.card.orig && st.card.orig.name_en) || '' } : selected();
    if (!r || !r.id) { msg('اختار صنف من القايمة الأول', true); return; }
    var role = (ui.session && ui.session.role) || '';
    if (!/^(owner|manager)$/.test(role)) { (st.card ? cmsg : msg)('ليس لديك حقوق لجرد هذا الصنف', true); return; }
    if (st.card && dirty(st.card)) { cmsg('احفظ الكارت الأول (F10) أو اخرج منه', true); return; }
    window.AgzaCountItem = { id: r.id, name: r.name_en };
    if (!ui.go('ctrl+u')) { window.AgzaCountItem = null; (st.card ? cmsg : msg)('ليس لديك حقوق لجرد هذا الصنف', true); }
  }
  // «محاولة تعديل الأرصدة السالبة» زي فارما فلاي: تاريخ الصلاحية اللي رصيده سالب بيبقى صفر، والنقص من آخر تاريخ للصنف في نفس المخزن
  //   (إجمالي الصنف مابيتغيرش)، وبعدها «عدد المدخلات ولها أرصدة سالبة» و«عدد المدخلات التى تم ضبطها»
  function negFix() {
    var c = st.card; if (!c || !c.id) return;
    cmsg('بيدوّر على الأرصدة السالبة…');
    ui.call('/rpc/fix_negative_batches', { method: 'POST', body: { p_item: Number(c.id) } }).then(function (r) {
      if (st.card !== c) return;
      var n = Number(r && r.negative) || 0, f = Number(r && r.fixed) || 0;
      if (!n) { cmsg('لا توجد أرصدة سالبة لهذا الصنف'); return; }
      cmsg('عدد المدخلات ولها أرصدة سالبة ' + n + ' — عدد المدخلات التى تم ضبطها ' + f, f < n);
    }).catch(function (e) { if (st.card === c) cmsg(err(e), true); });
  }
  // «تصفير الكميات» زي فارما فلاي (للمالك والمدير): «متأكد من تصفير الكمية الموجودة بالمخزن لهذا الصنف» وتحته الكمية في كل مخزن،
  //   و«نعم» = الصنف صفر في كل المخازن وكل تواريخ الصلاحية (السالبة كمان) في عملية واحدة، بمستند «تعديل المخزون» لكل مخزن
  function canZero() { var r = (ui.session && ui.session.role) || ''; return r === 'owner' || r === 'manager'; }
  function zeroAll() {
    var c = st.card; if (!c || !c.id) return;
    if (!canZero()) { cmsg(NOEDIT, true); return; }
    if (c.busy) { cmsg('بيحفظ… استنى لحظة', false, c); return; }
    if (dirty(c)) { cmsg('احفظ الكارت الأول (F10) أو اخرج منه', true); return; }
    var p = Number(c.orig && c.orig.pack_parts) || 1;
    ui.call('/rpc/item_store_qty', { method: 'POST', body: { p_item: Number(c.id) } }).then(function (rows) {
      if (st.card !== c) return;
      rows = rows || [];
      if (!rows.length) { cmsg('الرصيد المسجل للصنف صفر: مفيش حاجة تتصفّر'); return; }
      var q = function (u) { return (Number(u) < 0 ? '−' : '') + qtyText(Math.abs(Number(u)), p); };
      var list = '<ul class="it-zeroq">' + rows.map(function (x) {
        return '<li><span dir="auto">' + esc(x.store || '') + '</span><b>' + esc(q(x.units)) + '</b>' +
          (Number(x.minus) < 0 && Number(x.minus) !== Number(x.units) ? '<small>منها سالب ' + esc(q(x.minus)) + '</small>' : '') + '</li>';
      }).join('') + '</ul>';
      var key = uid();
      cmsg('');   // رسالة قديمة على الكارت مابتفضلش فوق السؤال
      askCard('متأكد من تصفير الكمية الموجودة بالمخزن لهذا الصنف', function () {
        c.busy = true; cmsg('بيصفّر…');
        ui.call('/rpc/item_zero_all', { method: 'POST', body: { p_item: Number(c.id), p_client_uuid: key } }).then(function (r) {
          c.busy = false;
          if (st.card !== c) return;
          c.onhand = 0; c.saved = true;   // القايمة بتتحدث لما الكارت يتقفل
          if (!Number(r && r.rows) && !(r && r.repeat)) { cmsg('الرصيد المسجل للصنف صفر: مفيش حاجة تتصفّر'); return; }
          var nos = ((r && r.stores) || []).map(function (s) { return s.no; }).filter(Boolean);
          cmsg('تم تصفير الكميات ✓' + (nos.length ? ' (تعديل المخزون ' + nos.join('، ') + ')' : ''), false, c);
        }).catch(function (e) { c.busy = false; if (st.card === c) cmsg(err(e), true, c); });
      }, list);
    }).catch(function (e) { if (st.card === c) cmsg(/مش مسموح/.test((e && e.message) || '') ? NOEDIT : err(e), true, c); });
  }
  // «تغيير كود هذا الصنف» زي فارما فلاي (للمالك والمدير): الكود الجديد، ولو متسجل «لا يمكن استخدام هذا الكود»، و«نعم» = الصنف وكل
  //   حركاته ومستنداته (حتى المرحّلة) بالكود الجديد في عملية واحدة في الدفتر. «أصناف متنوعة» (كود 1) مايتغيرش
  function recode() {
    var c = st.card; if (!c || !c.id) return;
    if (!canZero()) { cmsg(NOEDIT, true); return; }
    if (c.pass) { cmsg('«أصناف متنوعة» كودها مايتغيرش', true); return; }
    if (c.busy) { cmsg('بيحفظ… استنى لحظة', false, c); return; }
    if (dirty(c)) { cmsg('احفظ الكارت الأول (F10) أو اخرج منه', true); return; }
    var box = c.wrap.querySelector('#itCardAsk');
    box.innerHTML = '<div class="it-ask it-recode"><span>ادخل الكود الجديد المراد التغيير له على ان لا يكون مستخدم من قبل صنف اخر</span>' +
      '<input id="itNewCode" class="it-num" inputmode="numeric" dir="ltr" maxlength="9" autocomplete="off" aria-label="الكود الجديد">' +
      '<button type="button" class="it-btn" data-rc="ok">موافق</button><button type="button" class="it-btn it-soft" data-rc="no">الغاء</button></div>';
    var inp = box.querySelector('#itNewCode');
    var cancel = function () { box.innerHTML = ''; };
    var next = function () {
      var v = digits(inp.value).trim();
      if (!/^\d{1,9}$/.test(v) || Number(v) < 1) { cmsg('كود الصنف المدخل غير صالح', true, c); inp.focus(); inp.select(); return; }
      var n = Number(v);
      if (n === Number(c.id)) { cmsg('ده نفس كود الصنف', true, c); inp.focus(); inp.select(); return; }
      cmsg('');
      // متسجل على صنف تاني (أو باركود صنف تاني): من غير ما يسأل «متأكد؟»
      Promise.all([ui.call('/items?select=id,name_en&id=eq.' + n),ui.call('/item_barcodes?select=item_id&barcode=eq.' + n)]).then(function (a) {
        if (st.card !== c) return;
        if ((a[0] && a[0].length) || (a[1] || []).some(function (b) { return Number(b.item_id) !== Number(c.id); })) {
          cmsg('لا يمكن استخدام هذا الكود', true, c); inp.focus(); inp.select(); return;
        }
        askCard('هل انت متأكد من تغيير كود هذا الصنف؟', function () { doRecode(c, n); });
      }).catch(function (e) { if (st.card === c) cmsg(err(e), true, c); });
    };
    box.querySelector('[data-rc="ok"]').addEventListener('click', next);
    box.querySelector('[data-rc="no"]').addEventListener('click', cancel);
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); next(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
    });
    inp.focus();
  }
  function doRecode(c, n) {
    c.busy = true; cmsg('بيغيّر الكود…');
    ui.call('/rpc/change_item_code', { method: 'POST', body: { p_item: Number(c.id), p_new: n } }).then(function (r) {
      c.busy = false;
      if (st.card !== c) return;
      var old = Number(c.id), now = Number(r && r.new) || n, tab = c.tab;
      if (M && M.picsChanged) M.picsChanged();   // الصورة بتمشي ورا الكود الجديد
      closeCardQuiet();
      st.q = String(now); var qb = $q('itQ'); if (qb) qb.value = st.q;
      search(st.q);
      openCard(now, null, { tab: tab, text: 'تم تغيير كود الصنف من ' + old + ' إلى ' + now + ' ✓' });
    }).catch(function (e) {
      c.busy = false;
      if (st.card !== c) return;
      var m = (e && e.message) || '';
      cmsg(/مش مسموح/.test(m) ? NOEDIT : /لا يمكن استخدام هذا الكود/.test(m) ? 'لا يمكن استخدام هذا الكود' : err(e), true, c);
    });
  }
  // «تكلفة مخزون الصنف» زي فارما فلاي: الرصيد في كل مخزن وتاريخ صلاحية بقيمته بقانون التكلفة (اخر سعر تكلفة)، وتحته الإجمالي
  //   بالقانون الأول، وبعده بمتوسط سعر التكلفة وبسعر البيع والربح المتوقع. لمين بيشوف التكاليف بس
  function stockCost() {
    var c = st.card; if (!c || !c.id) return;
    if (!canCost()) { cmsg('غير مسموح لك الاطلاع على تكاليف الاصناف', true); return; }
    var sub = subWin('تكلفة مخزون الصنف: ' + ((c.orig && c.orig.name_en) || ''), true);
    ui.call('/rpc/item_stock_cost', { method: 'POST', body: { p_item: Number(c.id) } }).then(function (r) {
      if (r == null) throw new Error('غير مسموح لك الاطلاع على تكاليف الاصناف');
      var p = Number(r.pack_parts) || 1, rows = r.rows || [], box = sub.querySelector('.it-card > p');
      if (!Number(r.units)) { box.textContent = 'الرصيد المسجل للصنف صفر'; return; }
      var q = function (u) { return (Number(u) < 0 ? '−' : '') + qtyText(Math.abs(Number(u)), p); };
      var line = function (cls, label, v) { return '<div class="it-sc-row' + cls + '"><span>' + label + '</span><b dir="ltr">' + (v == null ? '—' : esc(money(v))) + '</b></div>'; };
      box.outerHTML = '<div class="it-gridwrap"><table class="it-grid it-stockcost"><thead><tr><th>المخزن</th><th>الصلاحية</th><th>الكمية</th><th>القيمة سعر تكلفة</th></tr></thead><tbody>' +
        rows.map(function (x) {
          return '<tr><td dir="auto">' + esc(x.store || '') + '</td><td>' + esc(x.expiry ? String(x.expiry).slice(0, 7) : '') + '</td><td>' + esc(q(x.units)) + '</td><td>' + esc(money(x.cost)) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="it-sc"><div class="it-sc-row"><span>الكمية</span><b>' + esc(q(r.units)) + '</b></div>' +
          line(' it-sc-main', r.law_missing ? 'القيمة سعر تكلفة (من الرصيد)' : 'القيمة سعر تكلفة (اخر سعر تكلفة ' + money(r.last_cost) + ')', r.cost) +
          line('', 'القيمة بمتوسط سعر التكلفة' + (r.avg_cost == null ? '' : ' (' + money(r.avg_cost) + ')'), r.average) +
          line('', 'القيمة سعر البيع', r.sale) +
          line('', 'الربح المتوقع', Math.round((Number(r.sale) - Number(r.cost)) * 100) / 100) + '</div>' +
        (r.law_missing ? '<p class="ag-muted">مفيش فواتير شرا للصنف ده، فالقيمة من تكلفة الرصيد المسجلة في الدفتر.</p>' : '');
    }).catch(function (e) { var b = sub.querySelector('.it-card > p'); if (b) b.textContent = err(e); });
  }
  // «تعديل متوسط التكلفة بناءا على المشتريات»: فارما فلاي بيخزن المتوسط في الصنف وبيبوظ فبيترجّع لاخر سعر شرا. في أجزا المتوسط
  //   مابيتخزنش: بيتحسب كل مرة من فواتير المشتريات المرحّلة، والحسابات ماشية على اخر سعر تكلفة (قانون التكلفة)، فالزرار بيعرضهم بس
  function avgFix() {
    var c = st.card; if (!c || !c.id) return;
    if (!canCost()) { cmsg('غير مسموح لك الاطلاع على تكاليف الاصناف', true); return; }
    ui.call('/rpc/item_costs', { method: 'POST', body: { p_item: Number(c.id) } }).then(function (k) {
      if (st.card !== c) return;
      if (k == null) { cmsg('غير مسموح لك الاطلاع على تكاليف الاصناف', true); return; }
      c.costs = k; showCosts();
      if (k.avg_cost == null) { cmsg('لا توجد فواتير مشتريات لهذا الصنف', true); return; }
      cmsg('متوسط سعر التكلفة ' + money(k.avg_cost) + ' بيتحسب لوحده من فواتير المشتريات، والحسابات ماشية على اخر سعر تكلفة ' +
        (k.last_cost == null ? '—' : money(k.last_cost)) + ': مفيش حاجة محتاجة تتعدل');
    }).catch(function (e) { if (st.card === c) cmsg(err(e), true); });
  }
  function closeCardQuiet() { var c = st.card; if (c && c.wrap.parentNode) c.wrap.parentNode.removeChild(c.wrap); st.card = null; }

  // شباك فرعي فوق الكارت (حركة الصنف / حركة المشتريات): Escape أو × يرجّع للكارت
  function subWin(title, narrow, host) {
    var wrap = host || st.card.wrap, old = wrap.querySelector('.it-sub');
    if (old) old.parentNode.removeChild(old);
    var cc = st.card && (!host || host === st.card.wrap) ? st.card : null, was = document.activeElement;
    var sub = document.createElement('div'); sub.className = 'it-cardwrap it-sub';
    sub.shut = function () { if (sub.parentNode) sub.parentNode.removeChild(sub); if (cc) refocus(was, cc); };
    sub.innerHTML = '<div class="it-card' + (narrow ? '' : ' it-wide') + '"><div class="it-cardbar"><b>' + esc(title) + '</b><button type="button" class="ag-close" aria-label="رجوع">×</button></div><p class="ag-muted">بيحمّل…</p></div>';
    // الكارت متسحب لتحت (زرار من تاب «خيارات»): الشباك يتفتح في الجزء الظاهر، مش فوق بره الشاشة
    if (wrap.scrollTop) { sub.style.top = wrap.scrollTop + 'px'; sub.style.bottom = -wrap.scrollTop + 'px'; }
    wrap.appendChild(sub);
    sub.querySelector('.ag-close').addEventListener('click', function () { sub.shut(); });
    return sub;
  }
  // [F7] «طباعة لواصق» و«طباعة لواصق لكل كميات هذا الصنف» زي فارما فلاي (labels.js): العدد والصلاحية ← الحقيبة أو الطابعة على طول،
  //   و«لكل الكميات» = كل تاريخ صلاحية عليه رصيد يروح الحقيبة بعدد علبه
  function labels(all) {
    var c = st.card, L = window.AgzaLabels;
    if (!c || !L) return;
    if (!c.id) { cmsg('احفظ الصنف الأول (F10)', true); return; }
    var back = function (m, bad) { if (st && st.card === c) cmsg(m || '', bad); };
    if (all) L.sendStock(ui, [{ item_id: c.id, location_id: null }], 'كارت الصنف', function (n, err) { if (n < 0) back(err, true); else if (!n) back('لا يمكن طباعة ملصقات لكل كميات هذا الصنف', true); else back(''); });
    else L.forItem(ui, c.id, back);
  }
  // «كارت الصنف لـــ…» [F8] زي فارما فلاي: كل حركة بوقتها ونوعها ومستندها، والرصيد الكلى والمخزن بعدها، والعميل / المورد والمستخدم
  function moves() {
    var c = st.card; if (!c || !c.id) return;
    var parts = parseNum(c.wrap.querySelector('[data-f="pack_parts"]').value) || 1;
    var sub = subWin('كارت الصنف لـــ ' + ((c.orig && c.orig.name_en) || ''));
    var q = function (u) { return qtyText(Math.abs(Number(u)), parts); };
    var sign = function (u) { return Number(u) < 0 ? '−' : ''; };
    ui.call('/rpc/item_moves', { method: 'POST', body: { p_item: Number(c.id), p_limit: 300 } }).then(function (rows) {
      rows = rows || [];
      sub.querySelector('p').outerHTML = rows.length ? '<p class="ag-muted">آخر ' + rows.length + ' حركة، الأحدث فوق (الكمية بالعلب)</p><div class="it-gridwrap"><table class="it-grid it-moves"><thead><tr>' +
        '<th>التاريخ والوقت</th><th>نوع العملية</th><th>رقم المستند</th><th>الكمية</th><th>الرصيد الكلى الجديد</th><th>الرصيد الجديد للمخزن</th><th>المخزن</th><th>العميل / المورد</th><th>المستخدم</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td>' + esc(r.at || r.day) + '</td><td>' + esc(r.op || DOC[r.type] || r.type) + '</td><td>' + esc(r.no || '') + '</td>' +
            '<td>' + (Number(r.qty) < 0 ? '−' : '+') + esc(q(r.qty)) + '</td><td>' + sign(r.balance) + esc(q(r.balance)) + '</td><td>' + sign(r.store_balance) + esc(q(r.store_balance)) + '</td>' +
            '<td dir="auto">' + esc(r.store || '') + '</td><td dir="auto">' + esc(r.party || '') + '</td><td dir="auto">' + esc(r.user || '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="ag-muted">مفيش حركات للصنف ده.</p>';
    }).catch(function (e) { sub.querySelector('p').textContent = err(e); });
  }
  // «المواد الفعالة» زي فارما فلاي (GenericPerItem): أسامي الصنف العلمية بتركيزها. اضافة: اسم من القايمة (بجزء منه) + التركيز (لازم)،
  // والغاء بسؤال. بتتحفظ على طول في «بدائل الأصناف» (ph.sci_item_set). التعديل للمالك والمدير والصيدلي، والكاشير بيشوف بس
  function actives() {
    var c = st.card; if (!c || !c.id) return;
    var edit = /^(owner|manager|pharmacist)$/.test((ui.session || {}).role || '');
    var sub = subWin('المواد الفعالة: ' + ((c.orig && c.orig.name_en) || ''), true);
    var mineRows = [], names = null, found = [], at = 0, sel = 0;
    sub.querySelector('.it-card > p').outerHTML = '<div class="it-gridwrap" tabindex="0"><table class="it-grid it-sci"><thead><tr><th>الاسم العلمى</th><th>التركيز</th></tr></thead><tbody></tbody></table></div>' +
      (edit ? '<div class="it-sciadd"><label class="it-f it-grow">اضافة اسم علمى<input class="it-scifind" dir="ltr" autocomplete="off" spellcheck="false" placeholder="اكتب جزء من الاسم المراد البحث عنه"></label>' +
        '<label class="it-f">التركيز<input class="it-num it-sciconc" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
        '<button type="button" class="it-btn" data-s="add">اضافة</button><button type="button" class="it-btn it-soft" data-s="del">الغاء <kbd>[Del]</kbd></button></div>' +
        '<div class="it-gridwrap it-scifound" hidden><table class="it-grid"><tbody></tbody></table></div>' : '') +
      '<p class="it-msg it-scimsg" role="status"></p><div class="it-subask"></div>';
    var find = sub.querySelector('.it-scifind'), conc = sub.querySelector('.it-sciconc'), fbox = sub.querySelector('.it-scifound');
    var smsg = function (t, bad) { var m = sub.querySelector('.it-scimsg'); m.textContent = t || ''; m.className = 'it-msg it-scimsg' + (bad ? ' ag-err' : ''); };
    var draw = function () {
      at = Math.max(0, Math.min(at, mineRows.length - 1));
      sub.querySelector('.it-sci tbody').innerHTML = mineRows.length ? mineRows.map(function (r, i) {
        return '<tr data-i="' + i + '"' + (i === at ? ' class="sel"' : '') + '><td>' + esc(r.name) + '</td><td>' + esc(r.concentration == null ? '' : Number(r.concentration)) + '</td></tr>';
      }).join('') : '<tr><td colspan="2" class="ag-muted">مفيش مواد فعالة مسجلة للصنف ده</td></tr>';
      var d = sub.querySelector('[data-s="del"]'); if (d) d.disabled = !mineRows.length;
    };
    var drawFound = function () {
      if (!fbox) return;
      fbox.hidden = !found.length;
      fbox.querySelector('tbody').innerHTML = found.map(function (n, i) { return '<tr data-f="' + i + '"' + (i === sel ? ' class="sel"' : '') + '><td>' + esc(n.name) + '</td><td>' + esc(n.id) + '</td></tr>'; }).join('');
      var on = fbox.querySelector('tr.sel'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    };
    var load = function () {
      return Promise.all([ui.call('/item_sci?item_id=eq.' + Number(c.id) + '&select=sci_id,concentration'), names ? Promise.resolve(names) : ui.call('/rpc/sci_list', { method: 'POST', body: {} })]).then(function (a) {
        names = a[1] || [];
        var m = {}; names.forEach(function (n) { m[n.id] = n.name; });
        mineRows = (a[0] || []).map(function (x) { return { id: x.sci_id, name: m[x.sci_id] || ('#' + x.sci_id), concentration: x.concentration }; })
          .sort(function (x, y) { return x.name.toLowerCase() < y.name.toLowerCase() ? -1 : x.name.toLowerCase() > y.name.toLowerCase() ? 1 : 0; });
        draw();
      });
    };
    var add = function () {
      var n = found[sel];
      if (!n) { smsg('اختار الاسم العلمى من القايمة', true); find.focus(); return; }
      if (mineRows.some(function (r) { return r.id === n.id; })) { smsg('الاسم العلمى المختار تمت اضافته من قبل لهذا الصنف', true); return; }
      var v = parseNum(conc.value);
      if (!(v > 0)) { smsg(conc.value.trim() ? 'التركيز رقم أكبر من صفر' : 'يجب ادخال قيمة للتركيز', true); conc.focus(); return; }
      ui.call('/rpc/sci_item_set', { method: 'POST', body: { p_sci: n.id, p_item: String(c.id), p_concentration: v } }).then(function () {
        find.value = ''; conc.value = ''; found = []; drawFound();
        return load().then(function () { at = Math.max(0, mineRows.findIndex(function (r) { return r.id === n.id; })); draw(); smsg('اتضاف «' + n.name + '»'); find.focus(); });
      }).catch(function (e) { smsg(err(e), true); });
    };
    var del = function () {
      var r = mineRows[at]; if (!r || !edit) return;
      askIn(sub.querySelector('.it-subask'), 'متأكد من الغاء «' + r.name + '» من المواد الفعالة لهذا الصنف؟', function () {
        ui.call('/rpc/sci_item_set', { method: 'POST', body: { p_sci: r.id, p_item: String(c.id), p_remove: true } })
          .then(function () { return load(); }).then(function () { smsg('اتلغى «' + r.name + '»'); if (find) find.focus(); })
          .catch(function (e) { smsg(err(e), true); });
      });
    };
    if (find) {
      find.addEventListener('input', function () {
        var w = find.value.trim().toLowerCase(); sel = 0;
        found = w && names ? names.filter(function (n) { return String(n.name).toLowerCase().indexOf(w) >= 0; }).slice(0, 30) : [];
        drawFound(); smsg(w && names && !found.length ? 'مفيش اسم علمى فيه «' + find.value.trim() + '»' : '');
      });
      fbox.addEventListener('click', function (e) { var tr = e.target.closest('tr[data-f]'); if (tr) { sel = Number(tr.getAttribute('data-f')); drawFound(); conc.focus(); } });
      sub.querySelector('[data-s="add"]').addEventListener('click', add);
      sub.querySelector('[data-s="del"]').addEventListener('click', del);
    }
    sub.querySelector('.it-sci').addEventListener('click', function (e) { var tr = e.target.closest('tr[data-i]'); if (tr) { at = Number(tr.getAttribute('data-i')); draw(); } });
    sub.addEventListener('keydown', function (e) {
      var k = e.key, step = k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0, box = e.target.tagName === 'INPUT';
      if (step && e.target === find && found.length) { sel = Math.max(0, Math.min(found.length - 1, sel + step)); drawFound(); e.preventDefault(); }
      else if (step && !box) { at += step; draw(); e.preventDefault(); }
      else if (k === 'Enter' && e.target === find) { e.preventDefault(); if (!found.length) smsg('اختار الاسم العلمى من القايمة', true); else if (parseNum(conc.value) > 0) add(); else conc.focus(); }
      else if (k === 'Enter' && e.target === conc) { e.preventDefault(); add(); }
      else if (k === 'Delete' && !box) { e.preventDefault(); del(); }
    });
    load().then(function () { (find || sub.querySelector('.it-gridwrap')).focus(); }).catch(function (e) { smsg(err(e), true); });
  }
  // «حركة مشتريات هذا الصنف» [F9]: لمين له «الاطلاع على تكاليف الاصناف» (برنامج المستخدمين؛ المالك دايمًا)
  function purchases() {
    var c = st.card; if (!c || !c.id) return;
    var s = ui.session || {};
    if (s.role !== 'owner' && (s.role === 'cashier' || (s.perms && s.perms.show_cost === false))) { cmsg('غير مسموح لك الاطلاع على تكاليف الاصناف', true); return; }
    var sub = subWin('حركة مشتريات هذا الصنف: ' + ((c.orig && c.orig.name_en) || ''));
    ui.call('/rpc/item_purchases', { method: 'POST', body: { p_item: Number(c.id) } }).then(function (rows) {
      if (rows == null) throw new Error('غير مسموح لك الاطلاع على تكاليف الاصناف');
      sub.querySelector('p').outerHTML = rows.length ? '<p class="ag-muted">آخر ' + rows.length + ' سطر شرا، الأحدث فوق</p><div class="it-gridwrap"><table class="it-grid it-buys"><thead><tr>' +
        '<th>رقم الفاتورة</th><th>التاريخ</th><th>المورد</th><th>العبوات</th><th>البونص</th><th>سعر البيع</th><th>سعر التكلفة</th><th>صافي التكلفة</th><th>صافي الخصم</th><th>الصلاحية</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td>' + esc(r.no || '') + (r.doc_no ? '<small>' + esc(r.doc_no) + '</small>' : '') + '</td><td>' + esc(r.date) + '</td><td dir="auto">' + esc(r.supplier || '') + '</td>' +
            '<td>' + esc(ui.num(r.packs)) + '</td><td>' + esc(Number(r.bonus) ? ui.num(r.bonus) : '') + '</td><td>' + esc(money(r.price)) + '</td><td>' + esc(money(r.cost)) + '</td>' +
            '<td>' + esc(money(r.net_cost)) + '</td><td>' + esc(r.discount == null ? '' : r.discount + '%') + '</td><td>' + esc(r.expiry ? String(r.expiry).slice(0, 7) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="ag-muted">مفيش مشتريات مسجلة للصنف ده.</p>';
    }).catch(function (e) { sub.querySelector('p').textContent = err(e); });
  }

  // ------------------------------------------------------------------ الفتح والأحداث
  function onClick(e) {
    var b = e.target.closest('[data-act]');
    if (b) {
      var a = b.getAttribute('data-act');
      if (a === 'search') advOpen();
      else if (a === 'new') openCard(null);
      else if (a === 'edit') { var r = selected(); if (r) openCard(r.id); else msg('اختار صنف من القايمة الأول', true); }
      else if (a === 'del') deleteItem();
      else if (a === 'count') countItem();
      else if (a === 'exit') ui.closeWindow();
      else if (a === 'pick') pickNow();
      return;
    }
    var tr = e.target.closest('#itRows tr');
    if (tr) { st.sel = Number(tr.getAttribute('data-i')); moveSel(0); }
  }
  function onDblClick(e) {
    var tr = e.target.closest('#itRows tr');
    if (tr) { st.sel = Number(tr.getAttribute('data-i')); if (st.pick) pickNow(); else openCard(st.rows[st.sel].id); }
  }
  function onCardClick(e) {
    if (!st.card || !st.card.form) return;
    var t = e.target.closest('[data-tab]'); if (t) { showTab(Number(t.getAttribute('data-tab'))); return; }
    var od = e.target.closest('[data-ofdrop]'); if (od) { dropOffer(Number(od.getAttribute('data-ofdrop'))); return; }
    var sd = e.target.closest('[data-sn-del]'); if (sd) { snDel(Number(sd.getAttribute('data-sn-del'))); return; }
    var pd = e.target.closest('[data-pic-del]'); if (pd) { delPic(Number(pd.getAttribute('data-pic-del'))); return; }
    var pm = e.target.closest('[data-pic-main]'); if (pm) { mainPic(Number(pm.getAttribute('data-pic-main'))); return; }
    var pv = e.target.closest('[data-pic-view]'); if (pv) { if (M.view) M.view(pv.getAttribute('src')); return; }
    var rm = e.target.closest('[data-rm]');
    if (rm) {
      var c = st.card, b = rm.getAttribute('data-rm');
      askCard('متأكد من حذف هذا الباركود؟ (' + b + ')', function () { c.bars = c.bars.filter(function (x) { return x !== b; }); renderBars(); });
      return;
    }
    var a = e.target.closest('[data-c]');
    if (!a) return;
    var k = a.getAttribute('data-c');
    if (k === 'save') save(); else if (k === 'exit') exitCard(); else if (k === 'addbar') addBar();
    else if (k === 'moves') moves(); else if (k === 'copy') askCard('متأكد من عمل نسخة اخرى من هذا الصنف؟', copyItem);
    else if (k === 'oldname') oldName(); else if (k === 'oldprice') oldPrice(); else if (k === 'buys') purchases(); else if (k === 'actives') actives();
    else if (k === 'labels') labels(false); else if (k === 'labels4all') labels(true);
    else if (k === 'count') countItem(); else if (k === 'negfix') negFix(); else if (k === 'zeroall') zeroAll(); else if (k === 'recode') recode();
    else if (k === 'stockcost') stockCost(); else if (k === 'avgfix') avgFix(); else if (k === 'offernew') newOffer();
    else if (k === 'picshoot') shoot();
    else if (k === 'picadd') { var fi = st.card.wrap.querySelector('[data-pic-file]'); if (fi) fi.click(); }
    else if (k === 'snadd') snAdd();
    else if (k === 'partadd') partAdd(); else if (k === 'partdel') partDel(); else if (k === 'partload') partLoad();
    else if (k === 'recadd') partAdd(true); else if (k === 'recdel') partDel(true); else if (k === 'recload') partLoad(true);
    else if (k.indexOf('pick-') === 0) pick(k.slice(5));
  }
  // اليومية والعامة مابيجتمعوش (العامة مابتظهرش في غيرها)، و«نواقص مورد» بيفتح اختيار المورد
  function onCardChange(e) {
    var c = st.card, t = e.target, k = t && t.getAttribute && t.getAttribute('data-f');
    if (!c || !c.form || !k) return;
    if (k === 'bag_on' || k === 'bag_id') cmsg('');
    if (k === 'reorder_general' && t.checked) c.wrap.querySelector('[data-f="reorder_visible"]').checked = false;
    if (k === 'reorder_visible' && t.checked) c.wrap.querySelector('[data-f="reorder_general"]').checked = false;
    if (k === 'bag_on') { var s = c.wrap.querySelector('[data-f="bag_id"]'); s.disabled = !t.checked; if (t.checked) s.focus(); }
    if (k === 'vat_on' || k === 'vat_id') cmsg('');
    if (k === 'vat_on') { var vs = c.wrap.querySelector('[data-f="vat_id"]'); vs.disabled = !t.checked; if (t.checked) vs.focus(); }
    if (k === 'profit_method') {   // القيمة للثابتة والنسبة بس
      var pv = c.wrap.querySelector('[data-f="profit_value"]'), use = t.value === 'fixed' || t.value === 'pct';
      c.wrap.querySelector('#itProfitUnit').textContent = profitUnit(t.value); pv.disabled = !use; cmsg('');
      if (!use) pv.value = ''; else { pv.focus(); pv.select(); }
    }
    if (k === 'has_guaranty') { var gt = c.wrap.querySelector('[data-f="guaranty_info"]'); gt.disabled = !t.checked; if (t.checked) gt.focus(); }
    // «تطبيق تاريخ للصلاحية» زي فارما فلاي: الشيل بسؤال، والتعليم على صنف له رصيد بيقول يتجرد بتواريخه
    if (k === 'has_expiry') {
      if (!t.checked) { t.checked = true; askCard('متأكد من عدم استخدام تاريخ الصلاحية لهذا الصنف', function () { t.checked = false; cmsg(''); }); }
      else if (c.id && c.onhand > 0) cmsg('هذا الصنف له رصيد، يجب جرده لادخال الكميات بتواريخها');
    }
  }

  window.AgzaScreens.items = function (u, arg) {   // arg.q = بحث جاهز (خانة «الرئيسية» في «عصري»)
    ui = u;
    var pick = window.AgzaItemsPick; window.AgzaItemsPick = null;
    st = { q: '', rows: [], sel: -1, seq: 0, old: false, cats: null, sups: null, mains: null, vats: null, adv: null, card: null, timer: 0, entered: false, pick: pick && typeof pick.take === 'function' ? pick : null };
    u.openWindow(st.pick ? 'الأصناف: اختيار صنف ' + toFrom() : 'الأصناف', listHtml(), 'items');
    // قبل ما agza.js يهدّ الشباك ده (× أو فتح الشاشة تاني من Ctrl+I أو من فاتورة الشرا): كارت متغيّر ومش محفوظ يسأل الأول، و«نعم» تكمّل
    if (u.onLeave) {
      var mine = st;
      u.onLeave(function (go) {
        var c = mine && st === mine ? mine.card : null;
        if (!c || !c.form) return false;
        if (c.busy) { cmsg('بيحفظ… استنى لحظة', false, c); return true; }
        if (!dirty(c)) return false;
        askCard('بعض بيانات هذا الصنف تم تغييرها، الخروج بدون الحفظ؟', function () { if (typeof go === 'function') go(); });
        return true;
      });
    }
    var b = u.body();
    b.addEventListener('click', onClick);
    b.addEventListener('dblclick', onDblClick);
    b.querySelector('#itOld').addEventListener('change', function (e) { st.old = e.target.checked; if (st.q) search(st.q); });
    u.win().addEventListener('click', function (e) { if (e.target.closest('.it-cardwrap')) onCardClick(e); });
    u.win().addEventListener('click', function (e) {
      var tr = e.target.closest('#itParts tr[data-pi], #itParts tr[data-qi]');
      if (!tr || !st.card) return;
      if (tr.hasAttribute('data-qi')) st.card.rsel = Number(tr.getAttribute('data-qi')); else st.card.psel = Number(tr.getAttribute('data-pi'));
      Array.prototype.forEach.call(tr.parentNode.children, function (x) { x.classList.toggle('sel', x === tr); });
    });
    u.win().addEventListener('change', function (e) { if (e.target.id === 'itContainer') containerToggle(e.target); else if (e.target.id === 'itMade') madeToggle(e.target); });
    u.win().addEventListener('change', function (e) { if (e.target.closest('.it-cardwrap')) onCardChange(e); });
    u.win().addEventListener('input', function (e) {
      var k = e.target.getAttribute && e.target.getAttribute('data-f');
      if (k === 'public_price' || k === 'pack_parts') updPart();
      if (k === 'public_price' || k === 'wholesale_disc' || k === 'dist_disc') updWs();
      if (k === 'public_price' || k === 'buy_extra_discount' || k === 'buy_tax') updCost();
      else if (k === 'buy_discount') updCost('discount');
      else if (e.target.id === 'itCost') updCost('cost');
    });
    u.win().addEventListener('change', function (e) { if (e.target.name === 'itDiscBy') setDiscBy(); });
    u.win().addEventListener('change', function (e) { if (e.target.hasAttribute && e.target.hasAttribute('data-pic-file')) { var fs = e.target.files; addPics(fs ? Array.prototype.slice.call(fs) : []); e.target.value = ''; } });
    // صورة من الحافظة (Ctrl+V) أو اتسحبت على الكارت: «صورة الصنف» على طول
    u.win().addEventListener('paste', function (e) {
      if (!st.card || !st.card.form || !e.target.closest || !e.target.closest('.it-cardwrap')) return;
      var fs = imageFiles(e.clipboardData); if (!fs.length) return;
      e.preventDefault(); showTab(4); addPics(fs);
    });
    u.win().addEventListener('dragover', function (e) { if (st.card && st.card.form && e.target.closest && e.target.closest('.it-cardwrap') && hasFiles(e.dataTransfer)) e.preventDefault(); });
    u.win().addEventListener('drop', function (e) {
      if (!st.card || !st.card.form || !e.target.closest || !e.target.closest('.it-cardwrap')) return;
      var fs = imageFiles(e.dataTransfer); if (!hasFiles(e.dataTransfer)) return;
      e.preventDefault(); showTab(4); if (fs.length) addPics(fs); else cmsg('الملف ده مش صورة: اختار صورة (JPG أو PNG أو BMP أو GIF)', true);
    });
    u.win().addEventListener('focusin', function (e) { if (e.target.classList && e.target.classList.contains('it-num')) e.target.select(); });   // الرقم يتعلّم كله والكتابة تبدّله
    u.win().addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.id === 'itBarIn') { e.preventDefault(); e.stopPropagation(); addBar(); }
      else if (e.key === 'Enter' && e.target.hasAttribute && e.target.hasAttribute('data-sn-new')) { e.preventDefault(); e.stopPropagation(); snAdd(); }
    });
    var q = b.querySelector('#itQ'); q.focus();
    q.addEventListener('change', function (e) { if (!e.isTrusted) search(); });   // خلص كلامه في المايك: البحث يبدأ لوحده
    // زي فارما فلاي (طلبه 2026-12-08: «لما بكتب اسم الصنف ما بيظهرليش الأصناف اللي قريبة من الحروف»): القايمة بتتحدّث وهو بيكتب
    q.addEventListener('input', function () {
      clearTimeout(st.timer);
      st.entered = false; st.after = false;   // كمّل كتابة بعد Enter مرتين: الكارت بتاع الكلام القديم مايفتحش
      st.timer = setTimeout(function () { if (q.value.trim() !== st.q) search(); }, 220);
    });
    msg(st.pick ? 'دوّر على الصنف (أو [F2] بحث بالمورد والفئة والسعر)، وEnter أو «اختيار» يرجّعه ' + toFrom() : 'اكتب حروف من اسم الصنف: القريبين منها بيظهروا وانت بتكتب');
    if (st.pick && st.pick.q) { q.value = st.pick.q; search(); }
    else if (arg && arg.q) { q.value = String(arg.q); search(); }
    // «بيانات الصنف ( I )» من فاتورة الشرا: كارت الصنف على طول
    var pre = window.AgzaItemOpen; window.AgzaItemOpen = null;
    if (pre && pre.id) openCard(pre.id);
  };

  // الكيبورد (نفس اختصارات فارما فلاي): قبل معالج agza.js العام، ولأن الشباك المفتوح بس
  document.addEventListener('keydown', function (e) {
    if (!st || !ui) return;
    var w = ui.win();
    if (!w || !ui.on() || w.getAttribute('data-kind') !== 'items') return;   // ورا شاشة تانية: المفتاح مش ليها
    var k = e.key, stop = function () { e.preventDefault(); e.stopImmediatePropagation(); };
    if (st.card) {
      // سؤال الكارت والمؤشر على زراره: Y = نعم وN = لا (زي باقي الشاشات). خانة «الكود الجديد»: Esc = الغاء والكارت بيفضل مفتوح
      var ask = !st.card.wrap.querySelector('.it-sub') && st.card.wrap.querySelector('#itCardAsk .it-ask');
      if (ask && !e.ctrlKey && !e.altKey && (e.code === 'KeyY' || e.code === 'KeyN') && e.target && e.target.tagName === 'BUTTON' && ask.contains(e.target)) {
        var yn = ask.querySelector(e.code === 'KeyY' ? '[data-ask="yes"]' : '[data-ask="no"]'); if (yn) { yn.click(); stop(); return; }
      }
      if (ask && k === 'Escape') { var nb = ask.querySelector('[data-rc="no"], [data-ask="no"]'); if (nb) { nb.click(); stop(); return; } }   // Esc على سؤال = «لا»، والكارت بيفضل مفتوح
      if (k === 'Escape') { if (st.card.wrap.querySelector('.it-sub')) { var s = st.card.wrap.querySelector('.it-sub'); if (s.shut) s.shut(); else s.parentNode.removeChild(s); refocus(null, st.card); } else exitCard(); stop(); }
      else if (k === 'F10') { save(); stop(); }
      else if (/^F[2-6]$/.test(k) && st.card.form) { showTab(Number(k.slice(1)) - 2); stop(); }
      // زي فارما فلاي: F7 «طباعة لواصق» وF8 «حركة الصنف» وF9 «حركة المشتريات»
      else if ((k === 'F8' || k === 'F9') && st.card.form) { if (!st.card.id) cmsg('احفظ الصنف الأول (F10)', true); else if (k === 'F8') moves(); else purchases(); stop(); }
      else if (k === 'F7' && st.card.form) { labels(false); stop(); }
      else if (k === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey && cardEnter(e.target)) stop();
      return;
    }
    // شباك «بحث عن صنف»: Esc يقفل (الـ«..» اللي فوقه الأول)، وF3 «البحث فى وسط الاسم»
    if (st.adv) {
      var as = st.adv.wrap.querySelector('.it-sub');
      if (k === 'Escape') { if (as) { as.parentNode.removeChild(as); st.adv.wrap.querySelector('[data-v="name"]').focus(); } else advClose(); stop(); }
      else if (k === 'F3' && !as) { var mb = st.adv.wrap.querySelector('[data-v="mid"]'); mb.checked = !mb.checked; stop(); }
      else if (k === 'F2' && !as) { var sb = st.adv.wrap.querySelector('[data-v="smart"]'); sb.checked = !sb.checked; window.AgzaMedia.setSmart(sb.checked); stop(); }
      return;
    }
    if (k === 'F2') { advOpen(); stop(); }
    else if (k === 'F3') { openCard(null); stop(); }
    else if (k === 'F4') { var r = selected(); if (r) openCard(r.id); else msg('اختار صنف من القايمة الأول', true); stop(); }
    else if (k === 'F5') { deleteItem(); stop(); }
    else if (k === 'F6') { countItem(); stop(); }
    else if (k === 'ArrowDown') { moveSel(1); stop(); }
    else if (k === 'ArrowUp') { moveSel(-1); stop(); }
    else if (k === 'Enter' && e.target && e.target.id === 'itQ') {
      // Enter: بحث لو الكلام اتغيّر (أو البحث لسه مابدأش)؛ ولو القايمة ظاهرة: صنف واحد أو اختار بالأسهم = كارته، وإلا أول Enter بيدخل القايمة
      if (st.busy && st.q && st.entQ === st.q && e.target.value.trim() === st.q) st.after = true;   // تاني Enter والبحث لسه شغال: يفتح الكارت أول ما النتيجة تيجي
      else if (e.target.value.trim() !== st.q || !selected()) { st.entQ = e.target.value.trim(); var sq = search(), at = st.seq; sq.then(function () { if (at === st.seq) { st.entered = true; st.entQ = ''; } }); }   // بحث بـEnter: Enter اللي بعده بتفتح الكارت زي الأول
      else if (st.entered || st.rows.length === 1) { if (!pickNow()) openCard(selected().id); }
      else { st.entered = true; msg(st.pick ? 'Enter تاني يختار الصنف المعلّم، أو الأسهم تختار' : 'Enter تاني يفتح كارت الصنف المعلّم، أو الأسهم تختار'); }
      stop();
    }
  }, true);
})();
