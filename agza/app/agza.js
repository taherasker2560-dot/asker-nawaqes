/* أجزا (2026-12-06): البرنامج المجاني على الجهاز. قوايم فارما فلاي الـ8 (الأسماء والاختصارات من PHARMAFLY_MAP.md)، وكل بند
   بيفتح شباك باسمه: نسخة من شاشة فارما فلاي على دفتر أجزا. الشاشات بتتبني مرحلة مرحلة؛ اللي لسه بيقول هتيجي في أنهي مرحلة.
   شغل السيستم (المدفوع) مش هنا: مستقل، ومفتوح من «شغلنا (السيستم)». الكلام مع الدفتر: PostgREST على نفس الجهاز (/rest/v1). */
(function () {
  'use strict';
  var API = '/rest/v1';
  var KEY = 'agza.session';
  var ED = window.AGZA_EDITION || {};     // نسخة التسطيب (agza/edition.js)
  var SYSTEM_URL = 'https://taherasker2560-dot.github.io/asker-nawaqes/asker-nawaqes-arabic.html?desk=1';
  var PHASE = {
    3: 'المرحلة 3: الأصناف والمبيعات والمشتريات',
    4: 'المرحلة 4: معاملات النقدية',
    5: 'المرحلة 5: التقارير والأدوات والملفات'
  };

  // [الاسم، الاختصار، المرحلة] أو {sub: [...]} للقايمة الفرعية، أو '-' فاصل. المرحلة 0 = شغال دلوقتي (act).
  var MENUS = [
    { name: 'ملفات', items: [
      ['اعدادات فلاى', '', 5, 'settings'], ['برنامج المستخدمين', '', 5, 'users'],
      { name: 'الموظفين', sub: [['كروت الموظفين', '', 5, 'employees'], ['أنواع الوظائف', '', 5, 'jobtypes'], ['كروت مندوبين توصيل الطلبات', '', 5, 'delivery']] },
      ['تصميم لواصق', '', 5, 'labeldesign'], ['تصميم شيكات', '', 5, 'chequedesign'], ['عمل نسخة احتياطية', 'Shift+F9', 5, 'backup'],
      // «تسجيلات الشاشة» بتاعتنا (مش في فارما فلاي)، للمالك بس. آخر المجموعة عشان ترتيب بنود فارما فلاي مايتزحزحش
      ['تسجيلات الشاشة', '', 5, 'screenrec'], '-',
      ['تغيير كلمة السر', '', 0, 'passwd'], ['الدخول كمستخدم آخر', '', 0, 'switch'], ['الخروج', 'Ctrl+Q', 0, 'logout']] },
    { name: 'الأصناف', items: [
      ['برنامج تعريف الأصناف', 'Ctrl+I', 3, 'items'],
      { name: 'مجموعات التصنيف', sub: [['الأساسي', '', 3, 'cat-main'], ['الفرعي', '', 3, 'cat-sub'], ['بدائل الأصناف', '', 3, 'sci']] },
      ['جرد المخزون', 'Ctrl+U', 3, 'stockcount'], ['تعديل المخزون', 'Ctrl+B', 3, 'adjust'], ['حساب معدل استهلاك صنف', 'Ctrl+J', 3, 'consume'],
      ['عمليات تبادل البضائع', 'Ctrl+K', 3, 'exchange'],
      { name: 'المخازن', sub: [['بيانات المخازن', 'Shift+F11', 3, 'stores'], ['تحويل بضائع بين المخازن', 'Shift+F12', 3, 'stocktransfer']] },
      { name: 'عمليات أخرى', sub: [['أعدادات الأصناف سريعة البيع', '', 3, 'quick'],['عروض وتخفيضات', 'Shift+Ctrl+F4', 3, 'offers'], ['تنفيذ أمر تصنيـــــع', '', 3, 'manufacture'], ['ضريبة القيمة المضافة', '', 3, 'vat'], ['تقرير ضريبة القيمة المضافة', 'Shift+Ctrl+F9', 3, 'rep-vat']] }] },
    { name: 'مبيعات', items: [
      ['تسجيل مبيعات', 'Ctrl+S', 3, 'sales'], ['تسجيل مرتجعات', 'Ctrl+R', 3, 'returns'], ['مبيعات الجملة', '', 3, 'wholesale'], ['عرض أسعار جملة', '', 3, 'wsquote'],
      { name: 'كروت العملاء', sub: [['آجلون', 'Ctrl+Z', 3, 'creditcards'], ['نقدا', '', 3, 'cashcards'], ['توصيل طلبات', 'Ctrl+H', 3, 'hdcards'], ['عملاء المستشفى', '', 3, 'patientcards'], ['عملاء الجملة', '', 3, 'wholesalecards']] },
      ['مبيعات نقدية لم تسدد', 'Ctrl+F8', 3, 'unpaid'], ['مبيعات توصيل لم تسلم', 'Ctrl+E', 3, 'undelivered'], ['نتيجة المبيعات الشهرية', 'Ctrl+G', 3, 'month'],['متابعة المبيعات', 'Ctrl+M', 3, 'salesfollow'],
      ['حجز بضائع من عميل', '', 3, 'reserve'], ['عرض أسعار', '', 3, 'quotes'], ['كوبونات الهدايا', '', 3, 'coupons'],
      // بتاعتنا (مش في فارما فلاي): طلبه 2026-12-08 «لو في بيعة سقطت»
      '-', ['فجوات الترقيم', '', 3, 'gaps']] },
    { name: 'مشتريات', items: [
      ['فواتير مشتريات', 'Ctrl+P', 3, 'purchases'], ['مرتجع مشتريات', '', 3, 'preturns'], ['كروت الموردين', 'Ctrl+O', 3, 'suppliers']] },
    // زي قايمة فارما فلاي بالظبط: بنود من غير قوايم فرعية (اتشافت على الجهاز 2026-12-08)
    { name: 'معاملات النقدية', items: [
      ['تسليم خزينة النقدية', 'Ctrl+D', 4, 'handover'], ['متابعة خزينة النقدية', 'Ctrl+F', 4, 'cashfollow'],
      ['مدفوعات نقدية - سداد مشتريات', '', 4, 'paysupplier'], ['مدفوعات نقدية - متنوعة', '', 4, 'miscpay'],
      ['استلام نقدية - مبيعات أجلة', '', 4, 'collect'], ['استلام نقدية - متنوعة', '', 4, 'miscreceive'],
      ['تعريف مجالات المصروفات و المقبوضات', '', 4, 'cashcats'], ['تحويل نقدية بين الحسابات', '', 4, 'transfer'], ['نتيجة الشيكات', '', 4, 'checks'],
      ['الحسابات النقدية و البنوك', '', 4, 'accounts']] },
    { name: 'أدوات', items: [
      // Ctrl+T و Ctrl+N بتوع المتصفح نفسه (تبويب/شباك جديد) ومابيوصلوش للبرنامج
      ['الآلة الحاسبة', 'Ctrl+Y', 5, 'calc'], ['مفكرة الأحوال', '', 5, 'notes'], ['قائمة المهام', '', 5, 'tasks'], ['دليل التليفونات', 'Shift+Ctrl+F7', 5, 'phones'],
      ['اضافة ملاحظات لتقرير النواقص', '', 5, 'reorder-notes'], ['انهاء الفترة المالية', '', 5, 'endperiod'], ['ادوات ادارية للصيانة', 'Shift+Ctrl+F1', 5, 'admintools'],
      ['تعديل سعر بيع الاصناف حسب القرار', '', 5, 'pricedecree']] },
    { name: 'تقارير', items: [
      ['تقارير المبيعات', 'Ctrl+F2', 5, 'rep-sales'], ['تقارير المشتريات', 'Shift+Ctrl+F3', 5, 'rep-purchases'], ['تقرير النواقص', 'Ctrl+F3', 5, 'rep-shortages'],
      ['تقرير انتهاء الصلاحية', 'Ctrl+F7', 5, 'rep-expiry'], ['تقرير المخزون', 'F7', 5, 'rep-stock'], ['المشتريات بالنسبة للمبيعات', 'Shift+F8', 5, 'rep-ratio'],
      ['حساب المكسب والخسارة', 'Shift+Ctrl+F8', 5, 'pnl'], ['أصناف لم تباع منذ…؟', 'Ctrl+F9', 5, 'rep-unsold'], ['تقرير الأصناف', 'Shift+Ctrl+F12', 5, 'rep-items'],
      ['طباعة محتويات المخزون', '', 5, 'rep-stockprint'], ['تقرير أرباح المبيعات', 'Shift+F3', 5, 'rep-profit'], ['تقرير حركة الأصناف', 'Shift+F4', 5, 'rep-moves'], ['تقرير المخزون في وقت قديم', '', 5, 'rep-oldstock'],
      ['تقرير حركة المخزون فى فترة', '', 5, 'rep-stockperiod'], ['تقرير المصروفات والإيرادات', 'Shift+Ctrl+F6', 5, 'rep-money'],
      ['تقرير اصناف احتمال إنتهاء صلاحيتها', '', 5, 'rep-expiryrisk'], '-',
      // زي قايمة فارما فلاي (mnuGraphs): أربع بنود لنفس الشاشة، كل واحد بنوعه (البند الخامس it[4])
      { name: 'رسومات بيانية توضيحية', sub: [['متوسطات المبيعات الشهرية لمدة 24 شهر', '', 5, 'rep-charts', '24'], '-', ['بيان المبيعات لآخر 12 شهر', '', 5, 'rep-charts', '12'],
        ['المبيعات الشهرية لسنة ........؟', '', 5, 'rep-charts', 'year'], ['المبيعات اليومية لشهر ........؟', '', 5, 'rep-charts', 'month']] }] },
    { name: 'مساعدة', items: [['مفاتيح البرنامج الهامة', '', 0, 'keys'], ['تحديث البرنامج', '', 0, 'update'], ['عن البرنامج', '', 0, 'about']] }
  ];

  var $ = function (id) { return document.getElementById(id); };
  var session = null;
  var about = null;
  var openMenu = -1;
  var keys = {};          // 'ctrl+s' → البند
  var blocked = {};       // اختصار بند مش من قوايم المستخدم → البند (بيطلّع رسالة فارما فلاي في شريط الرسايل)
  var pollTimer = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function when(t) {
    if (!t) return '—';
    var d = new Date(t);
    if (isNaN(d)) return String(t);
    var p = function (x) { return (x < 10 ? '0' : '') + x; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  // يوم/شهر/سنة ساعة:دقيقة زي باقي البرنامج (للسطور اللي في الشاشة الرئيسية وتحت)
  function whenDmy(t) {
    if (!t) return '—';
    var d = new Date(t);
    if (isNaN(d)) return String(t);
    var p = function (x) { return (x < 10 ? '0' : '') + x; };
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  // نسخة التسطيب (AGZA_EDITION.product): كود التفعيل (lock.js) ويوزر الصيانة (maint.js). في النسخة دي مفيش منهم حاجة
  var L = window.AgzaLock || null, M = window.AgzaMaint || null;
  function isMaint() { return !!M && !!session && session.role === 'maint'; }
  // أدوات المالك اللي الصيانة بتشتغل بيها بتعدّي من باب واحد في الدفتر (ph.maint_tool)
  var MAINT_TOOLS = ['settings_get', 'restore_info', 'request_refresh', 'request_restore', 'admin_refresh_stats', 'admin_mobiles', 'fix_negative_batches', 'import_items'];
  // ------------------------------------------------------------------ الدفتر (PostgREST)
  // ملصق العلبة (كود الصنف + الصلاحية، gs1.js) في خانة أي شاشة بتسأل الدفتر عن صنف: الرقم كامل الأول (ممكن باركود متسجل)، وبعده رقم الملصق، وبعده كود الصنف.
  // by_sticker = الصنف جه من الملصق، يعني الصلاحية اللي فيه صلاحية العلبة دي
  var ASK_ITEM = { '/rpc/pos_item': 'q', '/rpc/adjust_item': 'q', '/rpc/transfer_item': 'q', '/rpc/purchase_item': 'q', '/rpc/wholesale_line': 'p_q' };
  function call(path, opts) {
    var k = opts && opts.body ? ASK_ITEM[path] : '', st = k && window.AgzaGs1 ? window.AgzaGs1.sticker(opts.body[k]) : null;
    if (!st) return callBook(path, opts);
    var by = function (q) { var b = Object.assign({}, opts.body); b[k] = q; return callBook(path, Object.assign({}, opts, { body: b })); };
    return callBook(path, opts).then(function (it) { return it || by(st.own).then(function (o) { return o && Number(o.id) !== Number(st.own) ? o : by(st.alt); }).then(function (o) { if (o) o.by_sticker = true; return o; }); });
  }
  function callBook(path, opts) {
    opts = opts || {};
    if (isMaint() && MAINT_TOOLS.indexOf(path.replace('/rpc/', '')) >= 0) { opts = { method: 'POST', body: { p_name: path.replace('/rpc/', ''), p_args: opts.body || {} } }; path = '/rpc/maint_tool'; }
    var h = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (session && session.token) h.Authorization = 'Bearer ' + session.token;
    if (opts.headers) Object.keys(opts.headers).forEach(function (k) { h[k] = opts.headers[k]; });   // مثلًا Prefer: return=representation
    var send = function (left) { return fetch(API + path, { method: opts.method || 'GET', headers: h, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (r) {
        return r.text().then(function (t) {
          var j = null;
          try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
          // opts.quiet: نداء بيحصل لوحده من غير ما حد يدوس (الفحص الذاتي كل ساعة): مايقفلش الشاشات المفتوحة على حد سايب البرنامج
          if (r.status === 401 && path !== '/rpc/login') { if (!opts.quiet) logout('الدخول خلص: ادخل تاني'); throw new Error('401'); }
          if (r.status === 423 && L) { L.refused(); throw new Error('أجزا محتاج كود تفعيل'); }
          // جهازين حفظوا نفس الأصناف في نفس اللحظة وكل واحد مستني التاني: الدفتر بيلغي واحد منهم كله، فبيتبعت تاني لوحده
          if (!r.ok && j && j.code === '40P01' && left) return new Promise(function (ok) { setTimeout(ok, 40 + Math.random() * 160); }).then(function () { return send(left - 1); });
          if (!r.ok) throw new Error((j && (j.error || j.message)) || ('الدفتر رد بـ ' + r.status));
          return j;
        });
      }, function () { throw new Error('الدفتر مش بيرد: البرنامج شغال على الجهاز ده؟'); }); };
    return send(5);
  }

  // صور الأصناف اللي جوه الدفتر (media.js): نفس الطلب بمفتاح الدخول، وبعد الدخول بس
  window.AgzaBooks = { call: call, signedIn: function () { return !!(session && session.token); } };

  // ------------------------------------------------------------------ الدخول
  function showLogin(msg) {
    $('app').classList.add('hidden');
    $('login').classList.remove('hidden');
    $('loginErr').textContent = msg || '';
    setTimeout(function () { ($('loginUser').value ? $('loginPass') : $('loginUser')).focus(); }, 0);
  }
  function logout(msg) {
    if (window.AgzaRec) window.AgzaRec.stop();   // «تسجيلات الشاشة»: آخر حتة بتتبعت بمفتاح اللي خارج
    // «تقرير الدخول والخروج»: وقت الخروج على سطر الدخول ده (لو الدخول لسه شغال)
    if (session && session.token && session.log_id) {
      fetch(API + '/rpc/log_out', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.token },
        body: JSON.stringify({ p_log: session.log_id }) }).catch(function () { /* مش ضروري */ });
    }
    var maint = session && session.by ? session.back || '' : '';
    session = null;
    try { localStorage.removeItem(KEY); } catch (e) { /* مفيش تخزين */ }
    if (L) L.stop();
    if (M) M.stop();
    clearInterval(pollTimer);
    clearInterval(clockTimer);
    closeMenus();
    closeAll();   // كل الشاشات المفتوحة بتتشال: اللي داخل بعده مايشوفهاش
    // الصيانة كانت داخلة بيوزر عادي: الرجوع لشاشتها بكلمة سرها، مش لأي حد واقف قدام الجهاز
    if (maint) { $('loginUser').value = maint; $('loginPass').value = ''; msg = msg || 'اكتب كلمة سر الصيانة عشان ترجع لشاشتها'; }
    showLogin(msg);
  }
  function keepSession() { try { localStorage.setItem(KEY, JSON.stringify(session)); } catch (er) { /* مفيش تخزين */ } }
  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var u = $('loginUser').value.trim(), p = $('loginPass').value;
    $('loginErr').textContent = '';
    call('/rpc/login', { method: 'POST', body: { username: u, password: p } }).then(function (r) {
      if (!r || !r.token) throw new Error((r && r.error) || 'اسم المستخدم أو كلمة السر غلط');
      session = { token: r.token, name: r.name, role: r.role, username: u, menus: r.menus || null, perms: r.perms || {}, log_id: r.log_id || null, at: Date.now() };
      $('loginPass').value = '';
      // أول دخول للمالك بكلمة السر اللي الصيانة كتبتها: بيختار كلمة سر بتاعته الأول، والدخول مابيتحفظش قبلها
      if (r.must_change && L) return L.firstPassword(p, function (n) { return call('/rpc/change_password', { method: 'POST', body: { p_old: p, p_new: n } }); }).then(function (x) { if (!session) return; session.token = x.token; keepSession(); start(); });
      keepSession();
      start();
    }).catch(function (er) {
      // نص فارما فلاي («كلمة السر المدخلة خطأ، حاول مرة اخرى»)، وعندنا الاسم بيتكتب فبيتقال الاتنين
      $('loginErr').textContent = er.message === 'اسم المستخدم أو كلمة السر غلط' ? 'اسم المستخدم أو كلمة السر المدخلة خطأ، حاول مرة اخرى' : er.message;
      $('loginPass').select();
    });
  });

  // ------------------------------------------------------------------ القوايم
  function flat(items, out) {
    items.forEach(function (it) {
      if (it === '-') return;
      if (it.sub) flat(it.sub, out); else out.push(it);
    });
    return out;
  }
  function keyName(e) {
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
    if (e.code && /^Key[A-Z]$/.test(e.code)) k = e.code.slice(3).toLowerCase();   // الحروف بالكيبورد العربي كمان
    return (e.ctrlKey ? 'ctrl+' : '') + (e.shiftKey ? 'shift+' : '') + (e.altKey ? 'alt+' : '') + k;
  }
  // «تحديد القوائم» (برنامج المستخدمين): المستخدم اللي اتحددتله قوايم مايشوفش غير بنودها. المالك بيشوف كله.
  // الدفتر نفسه بيرفض الشاشة اللي مش من قوايمه (ph.menu_gate)، فده شكل بس
  var ALWAYS = ['passwd', 'switch', 'logout', 'about', 'update', 'keys'];
  function allowed(it) {
    if (isMaint()) return it[3] === 'backup' || it[3] === 'admintools' || it[3] === 'logout';
    if (it[3] === 'screenrec') return !!session && session.role === 'owner';
    var m = session && session.role !== 'owner' && session.menus;
    if (!m) return true;
    return !!it[3] && (ALWAYS.indexOf(it[3]) >= 0 || m.indexOf(it[3]) >= 0 ||
      (it[3] === 'unpaid' && m.indexOf('sales') >= 0));   // «المبيعات المحفوظة» من شاشة البيع: اللي بيبيع بيستلم باقيها
  }
  function anyAllowed(items) { return flat(items, []).some(allowed); }
  function itemHtml(it, mi, path) {
    if (it === '-') return '<div class="ag-sep" role="separator"></div>';
    if (it.sub) {
      return '<div class="ag-sub' + (anyAllowed(it.sub) ? '' : ' ag-hide') + '" role="none"><button type="button" role="menuitem" aria-haspopup="true" class="ag-item ag-has-sub">' +
        '<span>' + esc(it.name) + '</span><i>‹</i></button><div class="ag-drop ag-drop-sub" role="menu">' +
        it.sub.map(function (s, si) { return itemHtml(s, mi, path + '.' + si); }).join('') + '</div></div>';
    }
    // data-kind: نوع الشاشة (الاختبارات بتدوّر بيه)
    return '<button type="button" role="menuitem" class="ag-item' + (allowed(it) ? '' : ' ag-hide') + '" data-path="' + path + '" data-kind="' + esc(it[3] || '') + '"><span>' + esc(it[0]) + '</span>' +
      (it[1] ? '<kbd dir="ltr">' + esc(it[1]) + '</kbd>' : '') + '</button>';
  }
  function findPath(path) {
    var parts = path.split('.').map(Number);
    var it = MENUS[parts[0]].items[parts[1]];
    if (parts.length > 2) it = it.sub[parts[2]];
    return it;
  }
  // أيقونات «عصري» (الرسومات نفسها في agza.html)؛ «كلاسيك» بيخبيها (looks.css)
  var MENU_ICON = ['file', 'pill', 'cart', 'truck', 'wallet', 'tool', 'chart', 'help'];
  function icon(n) { return '<svg class="md-ic" aria-hidden="true"><use href="#md-' + n + '"/></svg>'; }
  function buildMenus() {
    $('menubar').innerHTML = MENUS.map(function (m, mi) {
      return '<div class="ag-menu' + (anyAllowed(m.items) ? '' : ' ag-hide') + '" data-menu="' + mi + '"><button type="button" class="ag-menu-btn" role="menuitem" aria-haspopup="true" aria-expanded="false">' +
        icon(MENU_ICON[mi]) + esc(m.name) + '</button><div class="ag-drop" role="menu">' +
        m.items.map(function (it, ii) { return itemHtml(it, mi, mi + '.' + ii); }).join('') + '</div></div>';
    }).join('');
    keys = {}; blocked = {};
    // «Shift+Ctrl+F8» زي ما فارما فلاي بيكتبه، والمفتاح بيتقري ctrl+shift+f8
    var norm = function (s) {
      var p = s.toLowerCase().split('+'), k = p.pop();
      return (p.indexOf('ctrl') >= 0 ? 'ctrl+' : '') + (p.indexOf('shift') >= 0 ? 'shift+' : '') + (p.indexOf('alt') >= 0 ? 'alt+' : '') + k;
    };
    MENUS.forEach(function (m) { flat(m.items, []).forEach(function (it) { if (it[1]) { if (allowed(it)) keys[norm(it[1])] = it; else blocked[norm(it[1])] = it; } }); });
    drawSide();
  }
  // ------------------------------------------------------------------ الشاشة الرئيسية زي فارما فلاي: الساعة والتاريخ، المفاتيح الهامة، المستخدم
  // نفس كلام فارما فلاي في «مفاتيح البرنامج الهامة»، واللي مش من قوايم المستخدم مابيظهرش. دوسة على السطر = نفس المفتاح
  var SIDE_KEYS = [['Ctrl+S', 'تسجيل مبيعات'], ['Ctrl+R', 'تسجيل مرتجعات'], ['Ctrl+P', 'تسجيل مشتريات'], ['Ctrl+I', 'برنامج الأصناف'], ['Ctrl+F3', 'تقرير النواقص'],
    ['Ctrl+D', 'تسليم خزينة النقدية'], ['Ctrl+F', 'متابعة خزينة النقدية'], ['Ctrl+M', 'متابعة المبيعات'], ['Ctrl+O', 'الموردين']];
  var clockTimer = 0;
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function drawClock() {
    var d = new Date(), h = d.getHours();
    $('clockHM').textContent = pad2(h % 12 || 12) + ':' + pad2(d.getMinutes());
    $('clockAP').textContent = h < 12 ? 'AM' : 'PM';
    var ds; try { ds = d.toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { ds = d.toLocaleDateString('ar', { weekday: 'long', day: 'numeric', month: 'long' }); }
    $('clockDate').textContent = ds;   // عربي بأرقام غربية
    drawUser();
  }
  function drawSide() {
    $('sideKeys').innerHTML = SIDE_KEYS.map(function (k) {
      var id = k[0].toLowerCase();
      return keys[id] ? '<li><button type="button" data-side="' + id + '"><span dir="ltr" data-k="' + esc(k[0]) + '">[Control + ' + esc(k[0].slice(5)) + ']</span>' + esc(k[1]) + '</button></li>' : '';
    }).join('');
    drawClock();
    clearInterval(clockTimer);
    clockTimer = setInterval(drawClock, 15000);
  }
  // «المستخدم: …» و«اخر وقت للدخول منذ: …» تحت على الشمال
  function drawUser() {
    var box = $('userBox');
    if (!session) { box.innerHTML = ''; return; }
    var at = Number(session.at) || 0, mins = at ? Math.max(0, Math.floor((Date.now() - at) / 60000)) : 0;
    box.innerHTML = '<p>المستخدم: <b dir="auto">' + esc(session.username || session.name || '') + '</b></p>' +
      (at ? '<p>' + (mins < 1 ? 'اخر وقت للدخول: دلوقتى' : 'اخر وقت للدخول منذ: ' + (mins < 60 ? mins + ' دقيقة' : Math.floor(mins / 60) + ' ساعة')) + '</p>' : '');
  }
  function closeMenus() {
    openMenu = -1;
    Array.prototype.forEach.call(document.querySelectorAll('.ag-menu'), function (el) {
      el.classList.remove('open');
      el.querySelector('.ag-menu-btn').setAttribute('aria-expanded', 'false');
    });
  }
  // «عصري»: القايمة بتفتح جنب اسمها، وبتطلع لفوق لو هتعدي آخر الشاشة، والطويلة على عمودين (التقارير)
  function fitMenu(el) {
    var d = el.querySelector('.ag-drop'), b = el.querySelector('.ag-menu-btn');
    d.style.top = ''; d.classList.remove('md-two');
    if (!fixed()) return;
    if (d.offsetHeight > window.innerHeight - 16) d.classList.add('md-two');
    d.style.top = Math.max(8, Math.min(b.getBoundingClientRect().top - 6, window.innerHeight - d.offsetHeight - 8)) + 'px';
  }
  function showMenu(mi, focusFirst) {
    closeMenus();
    var el = document.querySelector('.ag-menu[data-menu="' + mi + '"]');
    if (!el) return;
    openMenu = mi;
    el.classList.add('open');
    el.querySelector('.ag-menu-btn').setAttribute('aria-expanded', 'true');
    fitMenu(el);
    if (focusFirst) { var f = el.querySelector('.ag-drop .ag-item'); if (f) f.focus(); }
  }
  $('menubar').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('ag-menu-btn')) {
      var mi = +b.parentNode.getAttribute('data-menu');
      if (openMenu === mi) closeMenus(); else showMenu(mi, false);
      return;
    }
    if (b.classList.contains('ag-has-sub')) { b.parentNode.classList.toggle('open'); fitSub(b.parentNode); return; }
    if (b.dataset.path) { closeMenus(); run(findPath(b.dataset.path)); }
  });
  // القايمة اللي جنب («رسومات بيانية» آخر سطر في التقارير): لو هتعدي آخر الشاشة بتطلع لفوق، فكل بنودها باينة
  function fitSub(sub) {
    var d = sub.querySelector('.ag-drop-sub');
    if (!d) return;
    d.style.top = '';
    var r = d.getBoundingClientRect(), over = r.bottom - window.innerHeight + 8;
    if (r.height && over > 0) d.style.top = Math.round((parseFloat(getComputedStyle(d).top) || 0) - Math.min(over, r.top - 8)) + 'px';
  }
  $('menubar').addEventListener('mouseover', function (e) {
    var m = e.target.closest('.ag-menu'), sub = e.target.closest('.ag-sub');
    if (sub && !sub.contains(e.relatedTarget)) fitSub(sub);
    if (m && openMenu >= 0 && +m.getAttribute('data-menu') !== openMenu) showMenu(+m.getAttribute('data-menu'), false);
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.ag-menubar')) closeMenus(); });

  // ------------------------------------------------------------------ الشبابيك
  // الشاشات اللي اتبنت: كل شاشة ملف لوحده (agza/app/<اسمها>.js) بتسجّل نفسها في window.AgzaScreens باسمها اللي في البند (الخانة الرابعة)
  // win()/body(): شباك الشاشة دي هي، قدام أو ورا (null لو اتقفل)، فالشغل اللي بيرجع متأخر بيروح على شباكه.
  // on(): الشباك ده هو اللي قدام؟ كيبورد كل شاشة بيسأل عليه الأول، عشان المفاتيح تروح لشباك واحد بس
  function byKind(k) {
    var hit = null;
    MENUS.forEach(function (m) { flat(m.items, []).forEach(function (it) { if (!hit && it[3] === k) hit = it; }); });
    return hit;
  }
  // key = بند القايمة: كل بند ليه شباك واحد (keyOf)
  function uiFor(key) {
    var u = { key: key, call: call, esc: esc, num: num, when: when, session: session,
      openWindow: function (t, h, k) { openWindow(u, t, h, k); },
      closeWindow: function () { closeSlot(u.slot); },
      win: function () { return u.slot && slots.indexOf(u.slot) >= 0 ? winOf(u.slot) : null; },
      body: function () { var w = u.win(); return w ? w.querySelector('.ag-win-body') : null; },
      on: function () { return !!u.slot && front() === u.slot; },
      drag: draggable, place: place,
      // حارس الخروج: fn(go) بتتندهي قبل ما agza.js يقفل الشباك (× العنوان، Esc، فتح نفس الشاشة من الأول، الخروج من البرنامج).
      // لو رجّعت true يبقى هي هتسأل وتنده go() لو المستخدم وافق؛ false أو مفيش = كمّل
      onLeave: function (fn) { var w = u.win(); if (w) w.agLeave = typeof fn === 'function' ? fn : null; },
      // شاشة تانية باختصارها (زي «خيارات المبيعات ← تسليم خزينة النقدية») أو باسمها (شاشة من غير اختصار)، بنفس صلاحيات القايمة.
      // go = تتفتح من الأول (بتستلم صنف أو فاتورة من الشاشة دي)، وshow = لو مفتوحة تيجي قدام بحالتها
      roleName: function (r) { return { owner: 'المالك', manager: 'مشرف', pharmacist: 'صيدلى', cashier: 'كاشير' }[r] || r; },   // رسايل «دورك (…)»
      go: function (k, as) { return jump(k, true, as); },   // as = شكل تاني لنفس الشاشة، بشباكه («المبيعات المحفوظة» من «مبيعات نقدية لم تسدد»)
      show: function (k) { return jump(k, false); },
      // شاشة تانية على حاجة معينة (متابعة مبيعات العميل ده، سداد المورد ده): بتتفتح في شباكها، والشاشة دي بتفضل مفتوحة وراها زي فارما فلاي
      open: function (kind, arg) { closeMenus(); run(byKind(kind), true, null, arg || {}); } };
    return u;
  }
  function jump(k, fresh, as) {
    var it = keys[String(k).toLowerCase()] || byKind(k);
    if (!it || !allowed(it)) return false;
    if (as) { it = it.slice(); it[4] = as; }
    closeMenus(); run(it, fresh);
    return true;
  }

  // الشبابيك بتتحرك زي فارما فلاي (طلبه 2026-12-08: «شاشات متحركة زي فارما فلاي»): الشباك بيتسحب من شريط العنوان بالماوس،
  // ومكانه بيتحفظ لكل شاشة (data-pos، ولو مفيش: نوع الشاشة)، ودبل كليك على العنوان بيرجّعه مكانه. العنوان بيفضل جزء كبير منه
  // جوه الشاشة (هو اللي بيتمسك منه). الشاشة الضيقة (الموبايل) واللمس: الشباك ثابت زي ما كان.
  var POS_KEY = 'agza.winpos';
  function positions() { try { return JSON.parse(localStorage.getItem(POS_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function savePos(k, o) {
    var all = positions();
    if (o) all[k] = o; else delete all[k];
    try { localStorage.setItem(POS_KEY, JSON.stringify(all)); } catch (e) { /* مفيش تخزين: بيتحرك من غير ما يتفتكر */ }
  }
  // «عصري» (طلبه 2026-12-22): على الكمبيوتر الشاشات ثابتة ومالية المكان، واحدة بس ظاهرة، والتنقل من القايمة اللي على اليمين (fixed)؛
  // «كلاسيك»: شبابيك بتتسحب فوق بعض زي ما هي (movable). الموبايل: شاشة واحدة في الاتنين
  function desk() { return window.matchMedia('(min-width: 900px)').matches; }
  function fixed() { return desk() && document.documentElement.classList.contains('ag-d-modern'); }
  function movable() { return desk() && !fixed(); }
  function posKey(w) { return w.getAttribute('data-pos') || w.getAttribute('data-kind') || ''; }
  function lim(v, a, b) { return Math.max(a, Math.min(Math.max(a, b), v)); }
  // المساحة اللي الشبابيك بتتحرك فيها: تحت الهيدر لو هو شريط فوق، وجنبه لو هو شريط جانبي (تصميم «شريط جانبي»).
  // 2026-12-14: الشريط الجانبي طوله الشاشة كلها، فـ«تحت الهيدر» كان بيرمي أي شباك اتحرك تحت آخر الشاشة (المبيعات «مابتفتحش» والشباك «بيختفي»)
  function freeArea() {
    var a = { top: 4, left: 0, right: window.innerWidth, bottom: window.innerHeight };
    var head = document.querySelector('.ag-top'), h = head ? head.getBoundingClientRect() : null;
    if (!h || !h.width || !h.height) return a;
    if (h.height < window.innerHeight / 2) a.top = Math.max(4, h.bottom - 14);   // هيدر فوق: مايستخباش تحته
    else if (h.left > window.innerWidth / 2) a.right = h.left;                    // شريط جانبي يمين
    else if (h.right < window.innerWidth / 2) a.left = h.right;                   // شريط جانبي شمال
    // سطر الحالة تحت والشاشات المتصغّرة: الشباك اللي بيتفتح بمكانه مايقعدش فوقهم
    [document.querySelector('footer.ag-status'), document.getElementById('agTabs')].forEach(function (b) {
      var r = b && !b.classList.contains('hidden') ? b.getBoundingClientRect() : null;
      if (r && r.height && r.top > window.innerHeight / 2) a.bottom = Math.min(a.bottom, r.top);
    });
    return a;
  }
  // يحط الشباك على بعد (x, y) من مكانه الأصلي، والعنوان جوه الشاشة.
  // fit (لما الشاشة تتفتح بمكانها المحفوظ): الشباك كله جوه المساحة لو يساعها، فمكان قديم بعيد مايفتحهوش مستخبي تحت أو برّه
  function seat(w, bar, x, y, fit) {
    w.style.setProperty('--dx', '0px'); w.style.setProperty('--dy', '0px');
    var r = bar.getBoundingClientRect(), a = freeArea(), wr = fit ? w.getBoundingClientRect() : null;
    var x1 = a.left + 120 - r.right, x2 = a.right - 120 - r.left, y1 = a.top - r.top, y2 = a.bottom - 44 - r.top;
    // الشباك وهو بيتفتح: تحته مايعديش سطر الحالة، ومايدخلش تحت الشريط الجانبي (من ناحية الشاشة مكانه زي ما سابه)
    if (wr) {
      if (a.left > 0) x1 = Math.max(x1, Math.min(a.left - wr.left, 0));
      if (a.right < window.innerWidth) x2 = Math.min(x2, Math.max(a.right - wr.right, 0));
      y2 = Math.min(y2, Math.max(a.bottom - wr.bottom, y1));
    }
    var o = [Math.round(lim(x, x1, x2)), Math.round(lim(y, y1, y2))];
    w.style.setProperty('--dx', o[0] + 'px'); w.style.setProperty('--dy', o[1] + 'px');
    return o;
  }
  function place(w) {
    var bar = w && w.querySelector('.ag-win-bar');
    if (!bar) return;
    var o = positions()[posKey(w)];
    if (w.agOff && (!o || !w.hasAttribute('data-pos'))) o = w.agOff;   // نفس مكان شباك تاني مفتوح: متزحزح عنه (spread)؛ الفواتير مكان كل فاتورة المحفوظ أولى
    if (o && movable()) seat(w, bar, Number(o[0]) || 0, Number(o[1]) || 0, true);
    else { w.style.removeProperty('--dx'); w.style.removeProperty('--dy'); }
  }
  // done(far): الدوسة اتحركت فعلًا؟ (دوسة من غير حركة = كليك)
  function draggable(w, done) {
    var bar = w && w.querySelector('.ag-win-bar');
    if (!bar) return;
    w.classList.add('ag-movable');
    // كارت الصنف واخد الشباك كله، فشريط عنوانه هو اللي بيتمسك منه
    function onBar(e) { var b = e.target.closest('.ag-win-bar, .it-tabbed > .it-cardbar'); return !!b && w.contains(b); }
    w.addEventListener('pointerdown', function (e) {
      if (!onBar(e) || e.button || e.pointerType === 'touch' || !movable() || e.target.closest('button, input, select, a')) return;
      e.preventDefault();
      // من المكان المعروض فعلًا (اللي place() رجّعه جوه الشاشة)، مش من المحفوظ الخام: وإلا الشباك يقف ثم يقفز
      var k = posKey(w), x0 = e.clientX, y0 = e.clientY, far = false;
      var start = [parseFloat(w.style.getPropertyValue('--dx')) || 0, parseFloat(w.style.getPropertyValue('--dy')) || 0], at = start.slice();
      w.classList.add('ag-dragging');
      function mv(ev) {
        if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) > 3) far = true;
        if (far) at = seat(w, bar, start[0] + ev.clientX - x0, start[1] + ev.clientY - y0);
      }
      function end() {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        w.classList.remove('ag-dragging');
        if (far) { w.agOff = null; w.agHand = true; savePos(k, at); }
        if (done) done(far);
      }
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    });
    w.addEventListener('dblclick', function (e) {
      if (!onBar(e) || e.target.closest('button') || !movable()) return;
      seat(w, bar, 0, 0);
      w.agOff = null; w.agHand = false; savePos(posKey(w), null);
    });
    place(w);
    // الشباك طول بعد ما اتفتح (كارت صنف فوق القايمة، أو البيانات وصلت): بيطلع لفوق قد ما يلزم عشان آخره يفضل باين. اللي المستخدم حطه بإيده بيفضل مكانه
    if (window.ResizeObserver) new ResizeObserver(function () { if (w.isConnected && !w.agHand && !w.classList.contains('ag-dragging')) place(w); }).observe(w);
  }
  // الفواتير طولها على قد الشاشة (agza.css): مكان أول الشبابيك تحت الراس، بيتقاس لما شباك يتفتح ولما الشاشة تتغير
  function winTop() { var w = $('windows'); if (w) document.documentElement.style.setProperty('--win-top', Math.round(w.getBoundingClientRect().top + window.scrollY) + 'px'); }
  function relayout() { if (!fixed()) atHome = false; closeMenus(); winTop(); layers(); drawTabs(); Array.prototype.forEach.call($('windows').querySelectorAll('.ag-movable'), place); }
  window.addEventListener('resize', relayout);
  $('mdHome').addEventListener('click', goHome);
  window.addEventListener('agza-look', relayout);   // تصميم تاني = الهيدر اتغير طوله: الشبابيك بتتحسب تاني
  // «تأكيد» بـ«نعم» و«لا» (طلبه 2026-12-14: «يجي متحفز اوتوماتيك على نعم … والحاجات اللي زي كده أنا بحبها كلها كده»):
  // أي رسالة من دول في أي شاشة بتفتح والمؤشر على «نعم»، فـEnter = نعم. Esc = لا والسهمين بيبدّلوا زي ما هم.
  // بيمسك أول تركيز جوه الرسالة بس: لو راح على «لا» يتنقل لـ«نعم»، وبعد كده المستخدم يتنقل براحته
  var YES_B = 'button[data-yes], button[data-ask="yes"], button[data-b="yes"]', NO_B = 'button[data-no], button[data-ask="no"], button[data-b="no"]';
  document.addEventListener('focusin', function (e) {
    var t = e.target, box = t && t.closest ? t.closest('.sa-acts, .it-ask, .ag-exit-acts') : null;
    // data-keep = تنبيه مش سؤال نعم/لا وليه اختيار آمن مقصود (زي «رجوع للاختيار» في الصلاحية الأقرب): المؤشر بيفضل مكانه
    if (!box || box.agAsked || box.hasAttribute('data-keep') || !box.querySelector(YES_B) || !box.querySelector(NO_B)) return;
    box.agAsked = true;
    if (!t.matches(NO_B)) return;
    var y = box.querySelector(YES_B);
    if (y.disabled || y.offsetParent === null) return;
    // أول ما كود الرسالة يخلص (من غير مؤقّت): المؤشر على «نعم» قبل ما أي زرار يتداس
    Promise.resolve().then(function () { if (document.activeElement === t) y.focus(); });
  }, true);
  // الاسكانر بيكتب أرقام الباركود أسرع من أي إيد (أقل من 60 جزء من الألف بين الرقم والتاني) وبعدها Enter: علبة اتمررت وفيه سؤال مفتوح كانت بتجاوب
  // «نعم»، أو بتدوس الزرار اللي عليه المؤشر، أو بتتكتب مبلغ أو كمية (2026-12-25). لأي شاشة: مابيحصلش حاجة، والخانة بترجع زي ما كانت، وبيتقاله ليه.
  // خانة الكود بتاخد الباركود، وخانة الصلاحية بتتساب: 122030 تاريخ مش باركود. و[data-scan] = خانات السعر في «بحث عن صنف»: الباركود بينزل الصنف (find.js)
  var NUM_CELL = 'input[inputmode="decimal"], input.aj-in[inputmode="numeric"]', CODE_CELL = '[data-step="code"], [data-s="x"], [data-step="exp"], [data-step="expiry"], [data-scan], .cn-mnew';
  var reader = { n: 0, all: 0, at: 0, gap: 0, el: null, was: '' };   // gap = أطول وقفة بين رقمين. all = كل الأرقام من آخر وقفة طويلة (إيد سابت الكيبورد ومسكت الاسكانر)
  window.addEventListener('pointerdown', function () { reader.n = 0; reader.at = 0; }, true);   // دوسة ماوس بين الأرقام وEnter: إيد مش اسكانر
  window.addEventListener('keydown', function (e) {
    if (e.agLate) return;   // حروف شاشة البيع اللي كانت مستنية (sales.js)
    var now = e.timeStamp, t = e.target;   // وقت الدوسة نفسها: صفحة وقفت لحظة ماتقصّش الباركود
    if (e.repeat || /^(Period|Comma|NumpadDecimal)$/.test(e.code)) { reader.n = 0; reader.at = 0; return; }   // رقم بكسور، أو زرار مضغوط (100000): مش باركود
    if (/^(Digit|Numpad)\d$/.test(e.code) && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (now - reader.at >= 60) reader.n = reader.gap = 0; else reader.gap = Math.max(reader.gap, now - reader.at);
      if (!reader.n || reader.el !== t) { reader.el = t; reader.was = t && 'value' in t ? t.value : ''; }
      reader.all = now - reader.at < 300 ? reader.all + 1 : 1;
      reader.n += 1; reader.at = now;
      return;
    }
    if (e.key !== 'Enter') return;
    var got = now - reader.at < 120 ? reader.n : 0;
    reader.n = 0;
    e.agAll = reader.all; reader.all = 0;
    e.agFast = got >= 6 || reader.gap < 30 ? got : 0;   // كام رقم نزلوا بسرعة الاسكانر قبل Enter ده (find.js). كود قصير: أسرع كمان، عشان سعر اتكتب بسرعة
    if (got < 3 || !t || !t.matches) return;   // على زرار أو سؤال: 3 أرقام ورا بعض بالسرعة دي مش من إيد
    var all = document.querySelectorAll('.ag-slot.on .sa-pop, .ag-shade .sa-pop'), w = all[all.length - 1];
    var asks = !!(w && w.querySelector(YES_B) && w.querySelector(NO_B) && !t.matches('input, textarea'));
    var money = got >= 6 && t.matches(NUM_CELL) && !t.matches(CODE_CELL);
    if (!asks && !money && !t.matches('button')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (money && reader.el === t && t.value !== reader.was) { t.value = reader.was; t.dispatchEvent(new Event('input', { bubbles: true })); try { t.select(); } catch (er) { /* خانة مابتتعلّمش */ } }
    var why = 'ده باركود: خلّص اللي مفتوح ده أو اقفله الأول، وبعدها مرّر الباركود';
    var box = w || t.closest('.it-ask, .sa-acts, .ag-win'), line = box && box.querySelector('.sa-err, .sa-msg, .it-msg');
    if (line) { line.textContent = why; return; }
    if (!box) return;
    var p = document.createElement('p');
    p.className = 'ag-err'; p.setAttribute('role', 'alert'); p.textContent = why;
    var old = box.agScan; if (old) old.remove();
    box.agScan = p; (box.querySelector('.sa-in') || box).appendChild(p);
    setTimeout(function () { p.remove(); }, 6000);
  }, true);
  // شباك صغير من غير خانة عليها المؤشر (الصلاحية، المخزن، الحركة): المؤشر كان بيفضل في الخانة اللي وراه، واللي يتكتب ينزل فيها
  // من غير ما يبان (2026-12-23). لأي شاشة: الشباك نفسه بياخد المؤشر، ولما يتقفل بيرجع مكانه لو الشاشة مارجعتهوش
  if (window.MutationObserver) new MutationObserver(function (list) {
    list.forEach(function (m) {
      Array.prototype.forEach.call(m.addedNodes, function (n) {
        var w = n.nodeType === 1 && n.classList.contains('sa-shade') && n.querySelector('.sa-pop');
        if (!w) return;
        setTimeout(function () {
          var a = document.activeElement, slot = w.closest('.ag-slot');
          if (!w.isConnected || w.contains(a) || (slot && !slot.classList.contains('on'))) return;
          var all = (slot || document).querySelectorAll('.sa-pop');
          if (all[all.length - 1] !== w) return;
          n.agBack = a;
          w.tabIndex = -1;
          w.focus({ preventScroll: true });
        }, 0);
      });
      Array.prototype.forEach.call(m.removedNodes, function (n) {
        var b = n.agBack;
        if (b) setTimeout(function () { if (document.activeElement === document.body && b.isConnected && b.offsetParent && !document.querySelector('.ag-slot.on .sa-pop')) b.focus({ preventScroll: true }); }, 0);
      });
    });
  }).observe($('windows'), { childList: true, subtree: true });
  // Tab جوه الشباك الصغير بيلف على خاناته وزرايره: كان بيخرج للشاشة اللي وراه في شوية شاشات (2026-12-23)
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab' || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
    var all = document.querySelectorAll('.ag-slot.on .sa-pop'), w = all[all.length - 1];
    if (!w) return;
    var f = Array.prototype.filter.call(w.querySelectorAll('input, select, textarea, button, a[href], [tabindex]'), function (x) { return !x.disabled && x.tabIndex >= 0 && x.offsetParent !== null; });
    if (!f.length) return;
    var i = f.indexOf(document.activeElement);
    if (e.shiftKey ? i <= 0 : (i < 0 || i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  });
  // كل خانة رقم في أي شاشة: أول ما المؤشر ينزل فيها الرقم بيتعلّم كله والكتابة تبدّله (طلبه 2026-11-22: «ما اقعدش امسح»). زي ar/qty-input.js،
  // بس في نفس اللحظة، عشان الشاشة اللي بتحط المؤشر آخر الرقم بنفسها تفضل زي ما هي. التليفون لأ، وdata-no-select بيستثني
  var NUM_BOX = 'input[type="number"], input[inputmode="decimal"], input[inputmode="numeric"]', numFresh = null;
  document.addEventListener('focusin', function (e) {
    var t = e.target;
    if (!t || !t.matches || !t.matches(NUM_BOX) || t.readOnly || t.disabled || t.hasAttribute('data-no-select')) return;
    try { t.select(); } catch (er) { /* خانة مابتتعلّمش */ }
    numFresh = t;
    setTimeout(function () { if (numFresh === t) numFresh = null; }, 400);
  });
  document.addEventListener('mouseup', function (e) { if (numFresh && e.target === numFresh) e.preventDefault(); });   // رفع الصباع مايشيلش التعليم
  // أي قايمة بتمشي فيها بالأسهم (أو PageUp/PageDown/Home/End): السطر المختار بيفضل باين جوه قايمته، في كل الشاشات والشبابيك الصغيرة.
  // 2026-12-14: البدايل 14 صنف والسهم مابينزّلش القايمة، و«اكيد فيه حاجات زيه». بيحرّك القايمة نفسها بس، مش الصفحة ولا الشباك
  var NAV_KEY = /^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End)$/;
  function scroller(el) {
    for (var p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      var oy = getComputedStyle(p).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 1) return p;
    }
    return null;
  }
  function keepSeen(row) {
    var box = scroller(row);
    if (!box) return;
    var r = row.getBoundingClientRect(), b = box.getBoundingClientRect(), top = b.top + box.clientTop, bottom = top + box.clientHeight;
    var tb = row.closest('table'), head = tb && tb.querySelector('thead'), th = head && head.querySelector('th');
    if (th && box.contains(head) && getComputedStyle(th).position === 'sticky') top += head.getBoundingClientRect().height;   // راس الجدول الثابت مايغطيش السطر
    if (r.top < top) box.scrollTop -= top - r.top;
    else if (r.bottom > bottom) box.scrollTop += Math.min(r.bottom - bottom, r.top - top);
  }
  window.addEventListener('keydown', function (e) {
    if (!NAV_KEY.test(e.key) || e.altKey || e.ctrlKey) return;
    var t = e.target;
    requestAnimationFrame(function () {   // بعد ما الشاشة نفسها تحرّك اختيارها
      var a = document.activeElement, pick = function (x) { return x && x.closest ? x.closest('.sa-pop, .ag-win, .ag-shade') : null; };
      var scope = pick(a) || pick(t);
      if (!scope) return;
      Array.prototype.forEach.call(scope.querySelectorAll('tr.on, tr.sel, li.on, li.sel'), function (row) { if (row.offsetParent !== null) keepSeen(row); });
    });
  }, true);
  // قايمة أزرار تحت بعض («خيارات مورد»، «خيارات العميل»، أزرار الجنب، شبابيك الاختيار …): السهم لتحت = الزرار اللي بعده، ولفوق = اللي قبله، زي فارما فلاي.
  // طلبه 2026-12-15: «المفروض اتحرك بين الخيارات بسهم لفوق و سهم لتحت … طبق الكلام ده على كل مايشبه القايمه دى». قاعدة واحدة لكل الشاشات:
  // الزرار اللي عليه المؤشر وإخواته الظاهرين في نفس الحاوية مترصّصين كل واحد تحت اللي قبله (صف أزرار جنب بعض مالوش دعوة)، وأول وآخر زرار بيقفوا.
  // بتشتغل في الآخر (مش capture): لو الشاشة نفسها عملت حاجة بالسهم (جدول بيتحرك) يبقى هي الأولى ومانلمسوش
  function btnColumn(b) {
    var box = b.parentElement;
    if (!box) return null;
    var list = Array.prototype.filter.call(box.children, function (x) { return x.tagName === 'BUTTON' && !x.disabled && x.offsetParent !== null; });
    if (list.length < 2 || list.indexOf(b) < 0) return null;
    for (var i = 1; i < list.length; i++) {
      var a = list[i - 1].getBoundingClientRect(), c = list[i].getBoundingClientRect();
      if (c.top < a.bottom - 2 || c.right <= a.left || c.left >= a.right) return null;   // مش تحت اللي قبله
    }
    return list;
  }
  window.addEventListener('keydown', function (e) {
    if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var b = e.target;
    if (!b || b.tagName !== 'BUTTON') return;
    var list = btnColumn(b);
    if (!list) return;
    e.preventDefault();
    var i = list.indexOf(b) + (e.key === 'ArrowDown' ? 1 : -1);
    if (i >= 0 && i < list.length) list[i].focus();
  });
  // fresh: شاشة فتحت شاشة تانية على حاجة معيّنة (ui.go: كارت صنف بعينه …): بتتفتح من جديد مش من المستخبية
  // شاشات بتفتح والكيبورد برّه شباكها (المفاتيح ميتة لحد دوسة ماوس): بعد رسم الشاشة (ومرة تانية بعد شوية للي بتحمّل من الدفتر)
  // لو التركيز مش جوه الشباك: أول خانة ظاهرة، وإلا أول جدول/قايمة بتتركّز، وإلا أول زرار (مش ×). اللي الشاشة ركّزته جوه شباكها مايتلمسش
  // 2026-12-15: دوسة ماوس جوه الشباك بعد ما اتفتح = المستخدم اختار مكانه (زي سطر في الجدول والتركيز على الصفحة عشان Del)،
  // فالتصليح ده مايشدّش المؤشر لأول خانة بعدها (كان بيحصل لو الدوسة جت قبل الـ360ms، وDel يروح للخانة: وقعت على CI)
  var downAt = 0, downWin = null;   // الشباك اللي اتداس جوه ساعتها (السطر نفسه ممكن يترسم من جديد بعد الدوسة)
  document.addEventListener('pointerdown', function (e) { downAt = Date.now(); downWin = e.target && e.target.closest ? e.target.closest('.ag-win') : null; }, true);
  function firstField(box) {
    var pick = function (sel) { return Array.prototype.filter.call(box.querySelectorAll(sel), function (e) { return e.offsetParent !== null; })[0]; };
    return pick('input:not([type=hidden]):not([disabled]):not([readonly]), select:not([disabled]), textarea:not([disabled]):not([readonly])') ||
      pick('[tabindex]:not([tabindex="-1"]):not(.ag-close)') || pick('button:not([disabled]):not(.ag-close):not(.sa-x1)');
  }
  function rescueFocus(s) {
    var w = winOf(s), since = Date.now();
    var check = function () {
      if (front() !== s || winOf(s) !== w || openMenu >= 0 || document.querySelector('body > .sa-shade') || w.querySelector('.sa-shade')) return;
      if (downAt >= since && downWin === w) return;
      var a = document.activeElement;
      if (a && a !== document.body && w.contains(a)) return;
      var t = firstField(w);
      if (t) try { t.focus(); } catch (e) { /* مش مهم */ }
    };
    setTimeout(check, 60);
    setTimeout(check, 360);
  }

  // ------------------------------------------------------------------ كذا شاشة مفتوحة مع بعض زي فارما فلاي
  // طلبه 2026-12-21: «ممكن افتح فاتورة مرتجعات وفاتورة مرتجع مشتريات وفاتورة مشتريات وفاتورة مبيعات وحساب عميل، وكل ده ممكن افتحه عادي
  // في فارما فلاي … عايزك تطبق لي نفس طريقة فارما فلاي» (كانت شاشة واحدة قدام وخمس شاشات بس بيستخبوا تحت، والباقي بيتلغي).
  // كل شاشة شباك مستقل فوق الشاشة الرئيسية، بتفضل بحالتها لحد ما تتقفل: فتح غيرها مابيلغيهاش، ودوسة على أي حتة باينة منها (أو اسمها
  // فوق، أو اختصارها تاني، أو Ctrl+F6) بتجيبها قدام. اللي قدام بس هو اللي بياخد الكيبورد والمؤشر، واللي ورا كله inert غير عنوانه: مابياخدش
  // تركيز، فشغله اللي بيرجع متأخر مايسحبش المؤشر من تحت إيد اللي بيكتب. كل شباك جوه «مكان» (.ag-slot) هو وفواتيره التانية (.sa-g).
  // الموبايل: شاشة واحدة ظاهرة زي الأول، وKEEP بس هما اللي بيفضلوا مفتوحين وراها.
  var KEEP = ['sales', 'returns', 'purchases', 'preturns', 'items'];
  var FULL = '[data-kind="sales"], [data-kind="returns"], [data-kind="purchases"], [data-kind="preturns"]';   // طول المكان كله
  var slots = [], slotNo = 0;   // من ورا لقدام: { key, no, u, el, focus (آخر خانة كان عليها) }
  var atHome = false;   // «عصري»: «الرئيسية» قدامه والشاشات المفتوحة مستنية بحالتها (مفيش شباك قدام، فمفيش شاشة بتاخد الكيبورد)
  function front() { return atHome && fixed() ? null : slots[slots.length - 1] || null; }
  function goHome() {
    if (!fixed()) return;
    closeMenus();
    atHome = true;
    layers(); drawTabs();
    window.dispatchEvent(new Event('agza-home'));
  }
  function winOf(s) { return s ? s.el.querySelector('.ag-win') : null; }
  function keyOf(it) { return (it[3] || 'soon:' + it[0]) + (it[4] ? '|' + it[4] : ''); }
  function slotBy(key) { return slots.filter(function (s) { return s.key === key; })[0] || null; }
  function current() { var w = winOf(front()); return w ? w.getAttribute('data-kind') : ''; }
  // جسم الشباك وأي كارت مفتوح فوقه (العنوان لأ: بيتسحب منه ويتقفل وهو ورا)
  function inside(s) { var w = winOf(s); return w ? Array.prototype.filter.call(w.children, function (x) { return !x.classList.contains('ag-win-bar'); }) : []; }
  function hold(s) {
    var on = s === front(), x1 = s.el.querySelector('.ag-close');
    inside(s).forEach(function (x) { x.inert = !on; });
    if (x1) x1.tabIndex = on ? 0 : -1;   // × اللي ورا بالماوس بس: Tab مايوصلوش
  }
  function layers() {
    var top = front();
    slots.forEach(function (s, i) {
      s.el.classList.toggle('on', s === top);
      s.el.style.zIndex = i + 1;
      hold(s);
    });
    var a = document.activeElement;
    if (a && a.closest && a.closest('.ag-slot:not(.on)')) a.blur();
    $('welcome').classList.toggle('hidden', !!top && !movable());   // الكمبيوتر: الشاشة الرئيسية بتفضل باينة من تحت الشبابيك
  }
  // المؤشر يرجع للخانة اللي كان عليها في الشباك ده، وإلا أول خانة فيه (أو في الشباك الصغير المفتوح جواه)
  function giveFocus(s) {
    var t = s.focus, pops = s.el.querySelectorAll('.sa-shade'), w = winOf(s), all = inside(s);
    var up = pops[pops.length - 1] || (all.length > 1 && all[all.length - 1].getClientRects().length ? all[all.length - 1] : null);   // شباك صغير أو كارت فوق الشاشة
    if (!t || !(up || s.el).contains(t) || t.offsetParent === null || t.disabled) t = up && Array.prototype.filter.call(up.querySelectorAll(YES_B), function (y) { return !y.disabled && !y.closest('[data-keep]'); })[0] || w && firstField(up || w);   // سؤال اتفتح والشباك ورا: على «نعم»
    if (t) try { t.focus({ preventScroll: true }); } catch (e) { /* مش مهم */ }
  }
  function activate(s, quiet) {   // quiet = قدام لحد ما حارسه يرد بس (askLeave): الشاشة ماتقراش الدفتر تاني وهي بتتقفل
    atHome = false;
    if (front() !== s) { slots.splice(slots.indexOf(s), 1); slots.push(s); }
    layers();
    giveFocus(s);
    drawTabs();
    if (!quiet && s.u.onFront) s.u.onFront();
  }
  function openWindow(u, title, html, kind) {
    var s = u.slot && slots.indexOf(u.slot) >= 0 ? u.slot : null;
    if (!s) {
      s = u.slot = { key: u.key, no: slotNo += 1, u: u, el: document.createElement('div'), focus: null };
      s.el.addEventListener('focusin', function (e) { s.focus = e.target; });
      $('windows').appendChild(s.el);
      slots.push(s);
      atHome = false;
    }   // نفس الشباك بمحتوى تاني (نتيجة تقرير): بيفضل في مكانه، ولو المستخدم سابه وراح لغيره مايطلعش قدامه
    s.el.className = 'ag-slot';
    s.el.innerHTML = '<section class="ag-win" role="dialog" aria-label="' + esc(title) + '" data-kind="' + kind + '">' +
      '<div class="ag-win-bar"><b>' + esc(title) + '</b><button type="button" class="ag-close" aria-label="قفل">×</button></div>' +
      '<div class="ag-win-body">' + html + '</div></section>';
    var w = winOf(s), body = w.querySelector('.ag-win-body'), btn = body.querySelector('[data-refresh]');
    body.agHtml = html;
    // كارت بيتفتح والشباك ورا (كان بيحمّل): بيتقفل قبل ما يدخل، وإلا أول خانة فيه كانت هتاخد المؤشر من اللي قدام
    w.appendChild = function (el) { el.inert = s !== front(); return Element.prototype.appendChild.call(w, el); };
    layers();
    winTop();
    w.querySelector('.ag-close').addEventListener('click', function () { closeGuarded(s); });
    draggable(w);
    spread(s);
    drawTabs();
    if (front() === s) rescueFocus(s);
    if (btn) btn.addEventListener('click', function () { askRefresh(btn.getAttribute('data-refresh'), btn); });
    maintLog(body);
  }
  // «سجل الصيانة» للمالك من «عن البرنامج» (نسخة التسطيب)
  function maintLog(body) { var b = body.querySelector('[data-mlog]'); if (b) b.addEventListener('click', function () { if (M) M.log(call); }); }
  // شباك هيتفتح فوق شباك تاني بالظبط: بيتزحزح شوية عنه عشان الاتنين يبانوا. الفواتير طولها المكان كله، فبتتزحزح بالعرض بس ناحية
  // الساعة والمفاتيح لو فيه مكان (طولها وعرضها زي ما هما: «نفس الحجم»، طلبه 2026-12-15)، والباقي لتحت وبالعرض
  function spread(s) {
    var w = winOf(s), full = w.matches(FULL), saved = positions()[posKey(w)], base = saved || [0, 0], area = freeArea(), room = $('windows').getBoundingClientRect().right;
    if (!movable() || (saved && w.hasAttribute('data-pos'))) return;
    var tops = slots.filter(function (x) { return x !== s; }).map(function (x) { return winOf(x).getBoundingClientRect(); });
    for (var n = 1; n <= 6; n++) {
      var r = w.getBoundingClientRect();
      if (!tops.some(function (o) { return Math.abs(o.top - r.top) < 12 && Math.abs(o.right - r.right) < 12; })) return;
      var old = w.agOff, dx = full ? 40 : -26, dy = full ? 0 : 26;
      w.agOff = [Number(base[0]) + dx * n, Number(base[1]) + dy * n]; place(w);
      var q = w.getBoundingClientRect();
      // مفيش مكان للزحزحة (شباك بعرض الشاشة أو بطولها): يفضل فوق التاني بالظبط، واسمه في الهيدر
      if (q.left < area.left || q.right > room || Math.abs(q.left - r.left - dx) > 2 || Math.abs(q.top - r.top - dy) > 2) { w.agOff = old || null; place(w); return; }
    }
  }
  function closeSlot(s, quiet) {
    var i = slots.indexOf(s);
    if (i < 0) return;
    slots.splice(i, 1);
    s.el.remove();
    if (s.key === 'settings' && window.AgzaDevice && window.AgzaDevice.restore) window.AgzaDevice.restore();   // الإعدادات اتقفلت من غير حفظ: الشكل المحفوظ
    if (quiet) return;
    if (!slots.length && isMaint()) M.home();
    else if (!slots.length && fixed()) goHome();
    else if (i === slots.length && i && front()) activate(front()); else { layers(); drawTabs(); }   // اللي كان وراها بيبقى قدام
  }
  function closeAll() { slots.slice().forEach(function (s) { closeSlot(s, true); }); layers(); drawTabs(); }
  // حارس الخروج (ui.onLeave): true = الشاشة بتسأل المستخدم وهتنده go لو وافق، فمانكمّلش دلوقتي. السؤال جوه شباكها، فلازم يبقى قدام
  function askLeave(s, go) {
    var fn = winOf(s).agLeave, was = front(), r = false;
    if (typeof fn !== 'function') return false;
    if (was !== s) activate(s, true);
    try { r = fn(go); } catch (e) { r = false; }
    if (was !== s) { if (r === true) { if (s.u.onFront) s.u.onFront(); } else if (was) activate(was, true); else goHome(); }
    return r === true;
  }
  // × العنوان و Esc
  function closeGuarded(s) { if (!askLeave(s, function () { closeSlot(s); })) closeSlot(s); }
  // fresh = تتفتح من الأول حتى لو مفتوحة. asked = الشبابيك اللي حارسها اتسأل ووافق
  // arg = الحاجة اللي الشاشة هتتفتح عليها (ui.open)، وصلاحيتها الشاشة نفسها بتسأل عليها
  function run(it, fresh, asked, arg) {
    if (!arg && !allowed(it)) return;
    var kind = it[3], out = kind === 'logout' || kind === 'switch', s = slotBy(keyOf(it)), f = front(), gone = [];
    asked = asked || [];
    if (s === f && s && !fresh) { closeMenus(); activate(s); return; }
    if (out) gone = slots.slice().reverse();                        // الخروج بيقفل كله
    else if (s && fresh) gone.push(s);
    if (!out && !desk() && f && f !== s && kind !== 'calc' && KEEP.indexOf(f.key) < 0) gone.push(f);   // الموبايل: اللي قدام بتتقفل
    for (var i = 0; i < gone.length; i++) {
      if (asked.indexOf(gone[i]) < 0 && askLeave(gone[i], run.bind(null, it, fresh, asked.concat(gone[i]), arg))) return;
    }
    closeMenus();
    if (kind === 'switch') { logout('ادخل باسم المستخدم التاني'); return; }
    if (kind === 'logout') { if (isMaint() || (session && session.by)) logout(''); else openExit(); return; }
    gone.forEach(function (x) { closeSlot(x, true); });
    if (s && !fresh) { activate(s); return; }   // مفتوحة: بتيجي قدام بحالتها
    var u = uiFor(keyOf(it)), screen = kind && window.AgzaScreens && window.AgzaScreens[kind];
    if (screen) { screen(u, arg || it[4]); return; }   // it[4]: نفس الشاشة بشكل تاني (الرسومات الأربعة)
    if (kind === 'passwd') { openPasswd(u); return; }
    if (kind === 'about') { u.openWindow('عن البرنامج', aboutHtml(), 'about'); return; }
    if (kind === 'update') { u.openWindow('تحديث البرنامج', updateHtml(), 'update'); return; }
    if (kind === 'keys') { openKeys(u); return; }
    u.openWindow(it[0], '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي لسه</p>' +
      '<p>هتبقى نسخة من شاشة فارما فلاي «' + esc(it[0]) + '»' + (it[1] ? ' (<kbd dir="ltr">' + esc(it[1]) + '</kbd>)' : '') +
      ': نفس الشكل والخانات والاختصارات، على دفتر أجزا.</p><p class="ag-muted">' + esc(PHASE[it[2]] || '') + '</p></div>', 'soon');
  }
  // دوسة على شباك ورا: بييجي قدام، والدوسة نفسها بتوصل للزرار أو الخانة اللي تحت الماوس زي فارما فلاي. جسم اللي ورا inert، فالدوسة
  // بتقع على الشباك نفسه (.ag-win) ومش على اللي جواه: بتتبعت له بعد ما يبقى قدام
  var woke = null;
  $('windows').addEventListener('pointerdown', function (e) {
    var el = e.target.closest('.ag-slot'), s = slots.filter(function (x) { return x.el === el; })[0];
    woke = null;
    if (!s || s === front() || e.button) return;
    woke = { at: Date.now(), body: e.target.classList.contains('ag-win') };
    activate(s);
    if (woke.body) woke.t = document.elementFromPoint(e.clientX, e.clientY);   // اللي اتداس عليه، قبل ما الشاشة تترسم من جديد
  }, true);
  $('windows').addEventListener('mousedown', function (e) { if (woke && Date.now() - woke.at < 500) e.preventDefault(); }, true);   // المؤشر يفضل في الخانة اللي رجعلها
  $('windows').addEventListener('click', function (e) {
    var w = woke;
    woke = null;
    if (!w || !w.body || !e.target.classList.contains('ag-win')) return;
    var t = w.t;
    if (!t || !t.isConnected || t === e.target || !t.closest('.ag-slot.on > .ag-win') || t.closest('.ag-win-bar')) return;
    var f = t.closest('input, select, textarea, button, a, [tabindex]');
    e.stopPropagation();
    if (f) f.focus();
    t.click();
  }, true);
  // Ctrl+F6 زي شبابيك فارما فلاي: اللي ورا خالص ييجي قدام، فبيلف عليهم كلهم. قبل الشاشات (الأصناف عندها F6 = جرد الصنف)
  window.addEventListener('keydown', function (e) {
    if (!e.ctrlKey || e.altKey || e.shiftKey || e.key !== 'F6' || !session || slots.length < (front() ? 2 : 1) || document.querySelector('body > .sa-shade')) return;
    e.preventDefault(); e.stopImmediatePropagation(); closeMenus(); activate(front() ? slots[0] : slots[slots.length - 1]);
  }, true);
  // أسماء الشاشات المفتوحة: على الكمبيوتر في الهيدر (كلهم، واللي قدام متعلّمة)، وعلى الموبايل تحت (اللي ورا بس)
  function tabName(t) { return t.replace(/^(تقرير|تسجيل) (?=.)/, ''); }   // المكان ضيق: «تقرير أرباح…» و«تسجيل مبيعات» من غير أول كلمة
  function drawTabs() {
    // «عصري»: «الشاشات المفتوحة» في القايمة اللي على اليمين، حتى لو شاشة واحدة، وكل واحدة بـ× بتاعتها
    var el = $('agTabs'), fix = fixed(), wide = desk(), list = fix ? slots.slice() : wide ? (slots.length > 1 ? slots.slice() : []) : slots.slice(0, -1),
      box = fix ? $('mdOpen') : document.querySelector(wide ? '.ag-top' : '.ag-deskmain');
    if (el.parentNode !== box) box.insertBefore(el, wide ? null : $('userBox'));
    $('mdOpen').classList.toggle('hidden', !fix || !list.length);
    $('mdHome').classList.toggle('on', fix && !front());
    list.sort(function (a, b) { return a.no - b.no; });
    el.innerHTML = list.map(function (s) {
      var on = s === front();
      return '<button type="button" class="ag-tab' + (on ? ' on' : '') + '" data-win="' + s.no + '"' + (on ? ' aria-current="true"' : ' title="' + esc(winOf(s).getAttribute('aria-label')) + ' (Ctrl+F6)"') + '><i aria-hidden="true">▭</i>' +
        '<span>' + esc(tabName(winOf(s).getAttribute('aria-label'))) + '</span>' + (fix ? '<b class="md-x" data-shut="' + s.no + '" title="قفل" aria-hidden="true">×</b>' : '') + '</button>';
    }).join('');
    var now = fix && el.querySelector('.ag-tab.on');
    if (now) now.scrollIntoView({ block: 'nearest' });   // القايمة اتسحبت (شاشات كتير): اللي قدام دايمًا باينة
    el.classList.toggle('hidden', !list.length);
  }
  $('agTabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-win]'), s = b && slots.filter(function (x) { return x.no === Number(b.getAttribute('data-win')); })[0], f = front();
    if (!s || document.querySelector('body > .sa-shade')) return;
    closeMenus();
    if (e.target.closest('[data-shut]')) { closeGuarded(s); return; }
    if (desk() || s === f || KEEP.indexOf(f.key) >= 0) { activate(s); return; }
    // الموبايل: اللي قدام مش من اللي بيفضلوا، فهتتقفل وحارسها يسأل
    var go = function () { closeSlot(f, true); activate(s); };
    if (!askLeave(f, go)) go();
  });

  // «مفاتيح البرنامج الهامة» (مساعدة): كل اختصار في القوايم اللي المستخدم بيدخلها، ودوسة على السطر = نفس المفتاح
  function openKeys(u) {
    var rows = [];
    MENUS.forEach(function (m) {
      flat(m.items, []).forEach(function (it) { if (it[1] && allowed(it)) rows.push('<tr data-run="' + esc(it[1]) + '"><td dir="ltr"><kbd>' + esc(it[1]) + '</kbd></td><td>' + esc(it[0]) + '</td><td class="ag-muted">' + esc(m.name) + '</td></tr>'); });
    });
    if (keys['ctrl+y'] && allowed(keys['ctrl+y'])) rows.push('<tr data-run="Ctrl+Y"><td dir="ltr"><kbd>F2</kbd></td><td>الآلة الحاسبة (برّه الكاشير)</td><td class="ag-muted">أدوات</td></tr>');
    u.openWindow('مفاتيح البرنامج الهامة', '<div class="ag-about"><table class="ag-table ag-keys"><thead><tr><th>المفتاح</th><th>الشاشة</th><th>القايمة</th></tr></thead><tbody>' +
      (rows.join('') || '<tr><td colspan="3" class="ag-muted">مفيش اختصارات</td></tr>') + '</tbody></table></div>', 'keys');
    u.body().querySelector('.ag-keys').addEventListener('click', function (e) {
      var tr = e.target.closest('tr[data-run]');
      if (!tr) return;
      var p = tr.getAttribute('data-run').toLowerCase().split('+'), k = p.pop();
      var it = keys[(p.indexOf('ctrl') >= 0 ? 'ctrl+' : '') + (p.indexOf('shift') >= 0 ? 'shift+' : '') + (p.indexOf('alt') >= 0 ? 'alt+' : '') + k];
      if (it) run(it);
    });
  }
  // «الخروج» (Ctrl+Q) زي شباك فارما فلاي «الخروج من فلاى»: رجــوع / خروج / نسخة احتياطية كاملة قبل الخروج (للي مسموحله بالنسخ).
  // «نسخة + اغلاق الويندوز» مش هنا: البرنامج في المتصفح مايقفلش الجهاز. Esc = رجوع، والأسهم بين الأزرار.
  // «محاولة تعديل الأرصدة السالبة آليا» عند الخروج زي فارما فلاي (NegativeItemsAdjustmentOnExit): تواريخ الصلاحية اللي رصيدها سالب
  // بتبقى صفر والنقص من آخر تاريخ للصنف في نفس المخزن. أي غلط أو تأخير (أكتر من 4 ثواني) مايوقفش الخروج
  function negFixOnExit() {
    return Promise.race([
      call('/rpc/fix_negative_batches', { method: 'POST', body: {} }).catch(function () {}),
      new Promise(function (ok) { setTimeout(ok, 4000); })
    ]);
  }
  // فواتير بيع مفتوحة فيها أصناف (محفوظة على الجهاز) للمستخدم ده
  function openSales() {
    try {
      var b = JSON.parse(localStorage.getItem('agza.bills.' + ((session && session.username) || '')) || 'null');
      return !!(b && b.sale && (b.sale.bills || []).some(function (x) { return (x.lines || []).length; }));
    } catch (e) { return false; }
  }
  function openExit() {
    if (document.querySelector('.ag-exit')) return;
    closeMenus();
    var open = openSales();
    var bk = flat([].concat.apply([], MENUS.map(function (m) { return m.items; })), []).filter(function (it) { return it[3] === 'backup'; })[0];
    var back = document.activeElement;
    var sh = document.createElement('div');
    sh.className = 'sa-shade ag-exit';
    sh.innerHTML = '<div class="sa-pop" role="dialog" aria-label="الخروج من أجزا"><div class="sa-popbar"><b>الخروج من أجزا</b></div><div class="sa-in">' +
      // فارما فلاي: «لا يمكنك الخروج قبل اتمام المبيعات الظاهرة امامك»
      (open ? '<p class="ag-exit-open">لا يمكنك الخروج قبل اتمام المبيعات الظاهرة امامك</p>' : '') +
      '<div class="sa-acts ag-exit-acts">' + (open ? '<button type="button" class="it-btn" data-x="sales">رجوع للمبيعات</button>' : '<button type="button" class="it-btn" data-x="out">خروج</button>') +
      (!open && bk && allowed(bk) ? '<button type="button" class="it-btn" data-x="backup">عمل نسخة احتياطية كاملة قبل الخروج</button>' : '') +
      '<button type="button" class="it-btn it-soft" data-x="back">رجــوع</button></div><p class="ag-exit-msg" role="status"></p></div></div>';
    document.body.appendChild(sh);
    var btns = Array.prototype.slice.call(sh.querySelectorAll('button')), msg = sh.querySelector('.ag-exit-msg');
    function done() { sh.remove(); if (back && back.focus && document.contains(back)) back.focus(); }
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('[data-x]');
      if (!b || b.disabled) return;
      var x = b.getAttribute('data-x');
      if (x === 'back') { done(); return; }
      if (x === 'sales') { sh.remove(); run(byKind('sales')); return; }
      btns.forEach(function (o) { o.disabled = true; });
      msg.className = 'ag-exit-msg ag-wait'; msg.textContent = 'بيظبط الأرصدة السالبة…';
      // «نسخة احتياطية عند الخروج» (BackupOnExit) لو متعلّمة في «اعدادات فلاى»: «خروج» بيطلب نسخة لوحده (أي غلط أو تأخير مايوقفش الخروج)
      if (x === 'out') {
        negFixOnExit().then(function () {
          return Promise.race([call('/rpc/exit_backup', { method: 'POST', body: {} }).catch(function () { return null; }),
            new Promise(function (ok) { setTimeout(function () { ok(null); }, 4000); })]);
        }).then(function (r) { sh.remove(); logout(r && r.asked ? 'اتطلبت نسخة احتياطية كاملة: الجهاز بيعملها في خلال دقيقتين' : ''); });
        return;
      }
      negFixOnExit().then(function () {
        msg.textContent = 'بيطلب النسخة الاحتياطية…';
        return call('/rpc/request_refresh', { method: 'POST', body: { p_kind: 'backup' } });
      }).then(function () {
        sh.remove(); logout('اتطلبت نسخة احتياطية كاملة: الجهاز بيعملها في خلال دقيقتين');
      }).catch(function (er) {
        btns.forEach(function (o) { o.disabled = false; });
        msg.className = 'ag-exit-msg ag-err'; msg.textContent = er.message === '401' ? '' : er.message;
      });
    });
    sh.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); done(); return; }
      if (/^Arrow(Left|Right|Up|Down)$/.test(e.key)) {
        e.preventDefault();
        var on = btns.filter(function (o) { return !o.disabled; }), i = on.indexOf(document.activeElement);
        var fwd = e.key === 'ArrowLeft' || e.key === 'ArrowDown';   // RTL: الشمال = اللي بعده
        if (on.length) on[i < 0 ? 0 : (i + (fwd ? 1 : on.length - 1)) % on.length].focus();
        return;
      }
      if (e.key === 'Tab') return;
      if (e.key !== 'Enter' && e.key !== ' ') e.preventDefault();   // مفيش اختصار تاني يشتغل والشباك مفتوح
    });
    btns[0].focus();
  }
  // «تغيير كلمة السر» زي شاشة فارما فلاي: القديمة، الجديدة، «ادخل كلمة السر مرة اخرى». Enter = الخانة اللي بعدها، والأخيرة = حفظ.
  // الدفتر بيقفل الدخول على الأجهزة التانية ويدّي الجهاز ده مفتاح جديد (ph.change_password)
  // نسخة التسطيب: كود «نسيت كلمة السر؟» بيتبعت على الموبايل ده (lock.js)
  function ownerPhone(form) {
    if (!form) return;
    var msg = form.querySelector('.ag-pw-msg'), box = $('pwPhone'), typed = false;
    box.addEventListener('input', function () { typed = true; });
    call('/rpc/owner_phone', { method: 'POST', body: {} }).then(function (r) { if (!typed) box.value = r || ''; }).catch(function () { /* الشاشة بتقفل لوحدها */ });
    form.addEventListener('submit', function (e) {
      e.preventDefault(); e.stopPropagation(); msg.textContent = '';
      call('/rpc/owner_phone', { method: 'POST', body: { p_phone: box.value.trim() } }).then(function (r) { box.value = r; msg.className = 'ag-pw-msg ag-ok'; msg.textContent = 'اتحفظ'; })
        .catch(function (er) { if (er.message !== '401') { msg.className = 'ag-pw-msg ag-err'; msg.textContent = er.message; box.select(); } });
    });
  }
  function openPasswd(u) {
    var f = function (id, label, ac) { return '<label class="sa-f"><span>' + label + '</span><input id="' + id + '" type="password" dir="ltr" autocomplete="' + ac + '" maxlength="72"></label>'; };
    u.openWindow('تغيير كلمة السر', '<form class="ag-pw" novalidate>' + f('pwOld', 'كلمة السر القديمة', 'current-password') + f('pwNew', 'كلمة السر الجديدة', 'new-password') +
      f('pwNew2', 'ادخل كلمة السر مرة اخرى', 'new-password') + '<p class="ag-pw-msg" role="status"></p>' +
      '<div class="sa-acts"><button type="submit" class="it-btn">حفظ</button><button type="button" class="it-btn it-soft" data-pw-exit>خروج</button></div></form>' + (window.AgzaLock && session && session.role === 'owner' ? '<form class="ag-pw" id="pwMob" novalidate><label class="sa-f"><span>موبايلك (كود كلمة السر لو نسيتها)</span><input id="pwPhone" dir="ltr" inputmode="tel" maxlength="16" autocomplete="off"></label><p class="ag-pw-msg" role="status"></p><div class="sa-acts"><button type="submit" class="it-btn it-soft">حفظ الموبايل</button></div></form>' : ''), 'passwd');
    ownerPhone(u.body().querySelector('#pwMob'));
    var form = u.body().querySelector('.ag-pw'), msg = form.querySelector('.ag-pw-msg'), busy = false;
    var ids = ['pwOld', 'pwNew', 'pwNew2'];
    function say(t, bad) { msg.className = 'ag-pw-msg ' + (bad ? 'ag-err' : 'ag-ok'); msg.textContent = t; }
    form.addEventListener('keydown', function (e) {
      var i = ids.indexOf(e.target.id);
      if (e.key === 'Enter' && i >= 0 && i < 2) { e.preventDefault(); $(ids[i + 1]).focus(); }
    });
    form.querySelector('[data-pw-exit]').addEventListener('click', u.closeWindow);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      var o = $('pwOld').value, n = $('pwNew').value, n2 = $('pwNew2').value;
      if (!o) { say('اكتب كلمة السر القديمة', true); $('pwOld').focus(); return; }
      // أقل عدد حروف من «اعدادات فلاى» (4 لـ 32): الدفتر بيقول الرقم لو أقل
      if (n.length < 4) { say('كلمة السر لازم 4 حروف على الأقل', true); $('pwNew').focus(); return; }
      if (n !== n2) { say('كلمة السر الجديدة والمرة التانية مش زي بعض', true); $('pwNew2').select(); return; }
      busy = true; say('');
      call('/rpc/change_password', { method: 'POST', body: { p_old: o, p_new: n } }).then(function (r) {
        busy = false;
        if (!r || !r.token || !session) return;
        session.token = r.token;
        try { localStorage.setItem(KEY, JSON.stringify(session)); } catch (er) { /* مفيش تخزين */ }
        ids.forEach(function (id) { $(id).value = ''; $(id).disabled = true; });
        form.querySelector('[type=submit]').disabled = true;
        say('اتغيرت كلمة السر. الدخول على أي جهاز تاني اتقفل');
        form.querySelector('[data-pw-exit]').focus();
      }).catch(function (er) {
        busy = false;
        if (er.message === '401') return;
        say(er.message, true);
        if (/القديمة غير صحيحة/.test(er.message)) $('pwOld').select();
        else if (/حروف على الأقل|حرف على الأقل/.test(er.message)) $('pwNew').select();
      });
    });
    $('pwOld').focus();
  }
  // «رقم الإصدار» في «عن البرنامج»: أحدث علامة نسخة في ملفات الشاشة (بتتغيّر مع كل تحديث للبرنامج)
  function rawVersion() {
    var v = '';
    Array.prototype.forEach.call(document.querySelectorAll('script[src*="agza/app/"], link[href*="agza/app/"]'), function (e) {
      var m = /[?&]v=(\w+)/.exec(e.getAttribute('src') || e.getAttribute('href') || '');
      if (m && m[1] > v) v = m[1];
    });
    return v;
  }
  function verText(v) {
    var d = /^(\d{4})(\d{2})(\d{2})(\w*)$/.exec(v || '');
    return d ? d[1] + '.' + d[2] + '.' + d[3] + (d[4] ? '.' + d[4] : '') : v || '—';
  }
  function version() { return verText(rawVersion()); }

  // ------------------------------------------------------------------ عن البرنامج / التحديث
  function pending(kind) { return ((about && about.pending) || []).filter(function (p) { return p.kind === kind; })[0]; }
  function lastDoneHtml(kind) {
    var d = about && about.last_done;
    if (!d || d.kind !== kind) return '';
    var bad = /^فشل/.test(d.result || '');
    return '<p class="' + (bad ? 'ag-err' : 'ag-ok') + '">آخر مرة (' + esc(whenDmy(d.done_at)) + '): ' + esc(d.result) + '</p>';
  }
  function refreshButton(kind, label) {
    var p = pending(kind);
    if (p) {
      return '<p class="ag-wait">' + (p.state === 'شغال' ? 'شغال دلوقتي… (دقايق، والبرنامج بيفضل شغال عادي)' : 'اتطلب ' + esc(whenDmy(p.asked_at)) + ': هيبدأ في خلال دقيقتين') + '</p>';
    }
    return '<button type="button" class="ag-main" data-refresh="' + kind + '">' + esc(label) + '</button>';
  }
  function cell(n) { return '<td class="' + (Number(n) ? 'ag-bad' : 'ag-good') + '">' + num(n) + '</td>'; }
  function aboutHtml() {
    var a = about || {};
    var imp = a.last_import || {}, cmp = a.last_compare || {}, s = cmp.summary || {};
    var st = s.stock || {}, cu = s.customers || {}, su = s.suppliers || {};
    var ca = (s.cash && typeof s.cash === 'object') ? s.cash : null;
    var data = cmp.data_at || (imp.source || '').replace(/^pharmafly\s*/, '');
    if (ED.product) {
      return '<div class="ag-about"><p><b>أجزا</b>: برنامج إدارة الصيدلية. البرنامج والدفتر على الجهاز ده، والبيع شغال من غير إنترنت.</p><div class="ag-facts">' +
        '<div><span>رقم الإصدار</span><b dir="ltr" class="ag-ver">' + esc(ED.version || '') + '</b></div>' +
        '<div><span>آخر بيعة في الدفتر</span><b dir="ltr">' + esc(whenDmy(a.last_sale_at)) + '</b></div>' +
        (imp.started_at ? '<div><span>الداتا القديمة اتنقلت</span><b dir="ltr">' + esc(whenDmy(imp.finished_at || imp.started_at)) + '</b></div>' : '') + '</div>' +
        (session && session.role === 'owner' ? '<h3>الصيانة</h3><p class="ag-muted">نقل الداتا والتحديث والاسترجاع شغلانة موظف أجزا بيوزر الصيانة، وكل دخول ليه بيتسجل.</p>' +
          '<button type="button" class="ag-main" data-mlog="1">سجل الصيانة</button>' : '') + '</div>';
    }
    return '<div class="ag-about">' +
      '<p><b>أجزا</b>: البرنامج بقوايم فارما فلاي على دفتره هو. نسخة تجربة على اللاب جنب فارما فلاي.</p>' +
      '<div class="ag-facts">' +
        '<div><span>رقم الإصدار</span><b dir="ltr" class="ag-ver">' + esc(version()) + '</b></div>' +
        '<div><span>الداتا لحد</span><b dir="ltr">' + esc(whenDmy(data)) + '</b></div>' +
        '<div><span>اتنقلت من فارما فلاي</span><b dir="ltr">' + esc(whenDmy(imp.finished_at || imp.started_at)) + '</b></div>' +
        '<div><span>آخر بيعة في الدفتر</span><b dir="ltr">' + esc(whenDmy(a.last_sale_at)) + '</b></div>' +
      '</div>' +
      // الرصيد والعملاء والخزن بيتسوّوا على فارما فلاي في آخر النقل: الفرق الحقيقي هو «التاريخ لوحده ماوصلش»،
      // و«بعد التسوية» فحص إن التسوية اشتغلت. الموردين مابيتسوّوش: الفرق ظاهر زي ما هو.
      (cmp.summary ? '<h3>المقارنة بفارما فلاي</h3><table class="ag-table"><thead><tr><th></th><th>اتقارن</th>' +
        '<th>التاريخ لوحده ماوصلش</th><th>بعد التسوية</th></tr></thead><tbody>' +
        '<tr><td>رصيد الأصناف</td><td>' + num(st.items) + '</td>' + cell(st.fixed_from_history) + cell(st.differ) + '</tr>' +
        '<tr><td>حسابات العملاء</td><td>' + num(cu.customers) + '</td>' + cell(cu.fixed_from_history) + cell(cu.differ) + '</tr>' +
        '<tr><td>حسابات الموردين</td><td>' + num(su.suppliers) + '</td>' + cell(su.differ) + '<td class="ag-muted">مابتتسوّاش</td></tr>' +
        (ca ? '<tr><td>الخزن</td><td>' + num(ca.boxes) + '</td>' + cell(ca.fixed_from_history) + cell(ca.differ) + '</tr>'
            : '<tr><td>الخزن</td><td colspan="3" class="ag-muted">' + esc(s.cash || '') + '</td></tr>') +
        '</tbody></table><p class="ag-muted">«التاريخ لوحده ماوصلش» = كام صنف أو حساب، لما الدفتر عاد كل الحركات، ماوصلش لرقم فارما فلاي، فالنقل خد رقم فارما فلاي. و«بعد التسوية» 0 = مابقاش فيه فرق، ومفيش حاجة مطلوبة منك.</p>' +
        '<p class="ag-muted">التفاصيل في تقرير المقارنة على اللاب: <bdi dir="ltr">D:\\pharmayaqez\\Reports\\AgzaCompare_' + esc(when(cmp.at).slice(0, 10)) + '.md</bdi></p>' : '<p class="ag-muted">لسه مفيش مقارنة.</p>') +
      '<h3>تحديث الداتا من فارما فلاي</h3><p class="ag-muted">التحديث بيبني الدفتر من جديد: كل اللي اتسجل أو اتغيّر في أجزا بيتمسح (المستخدمين و«استخدام الأدوية» بيفضلوا).</p>' +
      refreshButton('data', 'حدّث الداتا من فارما فلاي دلوقتي') + lastDoneHtml('data') + '</div>';
  }
  function updateHtml() {
    if (ED.product) return '<div class="ag-about"><p>رقم الإصدار: <b dir="ltr">' + esc(ED.version || '') + '</b></p><p>النسخة الجديدة بينزّلها موظف أجزا بيوزر الصيانة. الدفتر والإعدادات بيفضلوا زي ما هم.</p></div>';
    return '<div class="ag-about"><p>بيجيب آخر نسخة من البرنامج (الشاشات اللي اتبنت جديد)، والدفتر زي ما هو.</p>' +
      refreshButton('program', 'حدّث البرنامج') + lastDoneHtml('program') + '</div>';
  }
  // تحديث الداتا بيمسح اللي اتسجل في أجزا، فبيسأل الأول («نعم» متحفّزة زي كل الأسئلة، Esc أو N = لا)
  function confirmWipe(yes) {
    if (document.querySelector('.ag-wipe')) return;
    var back = document.activeElement, sh = document.createElement('div');
    sh.className = 'sa-shade ag-wipe';
    sh.innerHTML = '<div class="sa-pop" role="dialog" aria-label="تحديث الداتا من فارما فلاي"><div class="sa-popbar"><b>تحديث الداتا من فارما فلاي</b></div><div class="sa-in">' +
      '<p><b>كل اللي اتسجل أو اتغيّر في أجزا هيتمسح.</b><br>نحدّث الداتا دلوقتي؟</p>' +
      '<div class="sa-acts ag-exit-acts"><button type="button" class="it-btn" data-b="yes">نعم</button>' +
      '<button type="button" class="it-btn it-soft" data-b="no">لا</button></div></div></div>';
    document.body.appendChild(sh);
    var btns = Array.prototype.slice.call(sh.querySelectorAll('button'));
    function done(ok) { sh.remove(); if (back && back.focus && document.contains(back)) back.focus(); if (ok) yes(); }
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('[data-b]');
      if (b) done(b.getAttribute('data-b') === 'yes');
    });
    sh.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape' || e.code === 'KeyN') { e.preventDefault(); done(false); return; }
      if (/^Arrow(Left|Right|Up|Down)$/.test(e.key)) { e.preventDefault(); btns[(btns.indexOf(document.activeElement) + 1) % 2].focus(); return; }
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Tab') e.preventDefault();
    });
    btns[0].focus();
  }
  function askRefresh(kind, btn, sure) {
    if (kind === 'data' && !sure) { confirmWipe(function () { askRefresh(kind, btn, true); }); return; }
    btn.disabled = true;
    if (btn.nextElementSibling && btn.nextElementSibling.classList.contains('ag-err')) btn.nextElementSibling.remove();   // رسالة المحاولة اللي قبلها
    call('/rpc/request_refresh', { method: 'POST', body: { p_kind: kind } })
      .then(loadAbout)
      .catch(function (e) { btn.disabled = false; btn.insertAdjacentHTML('afterend', '<p class="ag-err">' + esc(e.message) + '</p>'); });
  }
  function rerender() {
    [['about', aboutHtml], ['update', updateHtml]].forEach(function (x) {
      var s = slotBy(x[0]), body = s && winOf(s).querySelector('.ag-win-body'), html = body && x[1]();
      // نفس المحتوى (الطلب لسه مستني): مانعيدش الرسم كل 15 ثانية، عشان الزرار مايتغيرش تحت إيد اللي بيدوس
      if (!body || body.agHtml === html) return;
      body.innerHTML = html; body.agHtml = html;
      var btn = body.querySelector('[data-refresh]');
      if (btn) btn.addEventListener('click', function () { askRefresh(btn.getAttribute('data-refresh'), btn); });
      maintLog(body);
    });
  }
  function loadAbout() {
    return call('/v_about?select=*').then(function (rows) {
      about = (rows && rows[0]) || {};
      var cmp = about.last_compare || {}, imp = about.last_import || {};
      var data = cmp.data_at || (imp.source || '').replace(/^pharmafly\s*/, '');
      $('stData').innerHTML = 'الداتا لحد: <bdi dir="ltr">' + esc(whenDmy(data)) + '</bdi>';
      if (ED.product) $('stData').textContent = '';
      $('welcomeData').innerHTML = ED.product ? (about.last_sale_at ? '<div><span>آخر بيعة في الدفتر</span><b dir="ltr">' + esc(whenDmy(about.last_sale_at)) + '</b></div>' : '') : '<div><span>الداتا من فارما فلاي لحد</span><b dir="ltr">' + esc(whenDmy(data)) + '</b></div>' +
        '<div><span>آخر بيعة في الدفتر</span><b dir="ltr">' + esc(whenDmy(about.last_sale_at)) + '</b></div>';
      rerender();
      clearInterval(pollTimer);
      if ((about.pending || []).length) pollTimer = setInterval(loadAbout, 15000);
    }).catch(function (e) { if (e.message !== '401') $('stData').textContent = e.message; });
  }

  // «فجوات الترقيم» على الشاشة الرئيسية (للمالك والمدير): رقم ناقص في ترقيم أجزا، أو تذكرة فارما فلاي ضاعت آخر 7 أيام
  function loadGapWarn() {
    var el = $('welcomeWarn');
    if (!el) return;
    call('/rpc/gap_alert', { method: 'POST', body: {} }).then(function (g) {
      var a = g ? Number(g.agza || 0) : 0, p = g ? Number(g.pf_week || 0) : 0, parts = [];
      var ar = function (n, one, two, few, many) { return n === 1 ? one : n === 2 ? two : n <= 10 ? n + ' ' + few : n + ' ' + many; };
      if (a) parts.push(ar(a, 'رقم واحد ناقص', 'رقمين ناقصين', 'أرقام ناقصة', 'رقم ناقص') + ' في ترقيم البيع والمرتجع');
      if (p) parts.push(ar(p, 'تذكرة فارما فلاي ضاعت', 'تذكرتين فارما فلاي ضاعوا', 'تذاكر فارما فلاي ضاعت', 'تذكرة فارما فلاي ضاعت') + ' قبل الحفظ آخر 7 أيام');
      var item = flat([].concat.apply([], MENUS.map(function (m) { return m.items; })), []).filter(function (it) { return it[3] === 'gaps'; })[0];
      if (!parts.length || !item || !allowed(item)) { el.innerHTML = ''; return; }
      el.innerHTML = '<button type="button" class="ag-gapwarn">⚠ ' + esc(parts.join(' · ')) + '<small>دوس عشان تفتح «فجوات الترقيم»</small></button>';
      el.firstChild.addEventListener('click', function () { run(item); });
    }).catch(function () { el.innerHTML = ''; /* دفتر قديم من غير الدالة */ });
  }

  // الفحص الذاتي اليومي (ph.health_state، للمالك والمدير): الدفتر بيراجع حساباته كل يوم لوحده. لقى غلط = تنبيه على الشاشة الرئيسية
  var healthTimer = null;
  function loadHealth() {
    var el = $('welcomeHealth');
    if (!el) return;
    clearTimeout(healthTimer);
    if (!session || !/^(owner|manager)$/.test(session.role || '')) { el.innerHTML = ''; return; }
    healthTimer = setTimeout(loadHealth, 3600000);   // البرنامج اللي مفتوح أيام: فحص النهارده يظهر من غير قفل وفتح
    call('/rpc/health_state', { method: 'POST', body: {}, quiet: true }).then(function (h) {
      var bad = (h && h.bad) || [];
      if (!h) return;
      // آخر مراجعة قديمة (اللاب كان مقفول، أو المهمة واقفة): مابيتقالش «سليم» على نتيجة عدّى عليها أيام
      var days = Math.floor((Date.now() - new Date(h.at).getTime()) / 86400000);
      if (!bad.length && days >= 2) {
        el.innerHTML = days >= 7
          ? '<div class="ag-gapwarn ag-health" role="alert">⚠ الدفتر ماراجعش حساباته من ' + days + (days > 10 ? ' يوم' : ' أيام') + '<small>المراجعة بتشتغل لوحدها كل يوم واللاب مفتوح: لو التنبيه ده فضل لبكره، بلّغنا</small></div>'
          : '<p class="ag-healthok">آخر مراجعة لحسابات الدفتر: <bdi dir="ltr">' + esc(whenDmy(h.at)) + '</bdi></p>';
        return;
      }
      el.innerHTML = bad.length
        ? '<div class="ag-gapwarn ag-health" role="alert">⚠ الفحص الذاتي لقى فرق في الحسابات<small>' + bad.map(function (x) { return esc(x.name + ' — ' + x.detail); }).join('<br>') + '</small></div>'
        : '<p class="ag-healthok">الدفتر راجع حساباته: سليم <bdi dir="ltr">' + esc(whenDmy(h.at)) + '</bdi></p>';
    }).catch(function () { /* دفتر قديم من غير الدالة */ });
  }

  // وقت الفتح زي فارما فلاي: الشيكات اللي ميعادها جه بتتصرف وتتكتب في «قائمة المهام»، و«يوجد شيك لصالح: … قيمة الشيك: … بتاريخ: …».
  // ومعاها (لمستنا) اللي ميعادها بعد يوم لـ 3 أيام. للمالك والمدير بس (الدفتر بيرجّع فاضي للباقي)
  function loadChequeAlert() {
    var el = $('welcomeChecks');
    if (!el || !session || !/^(owner|manager)$/.test(session.role || '')) { if (el) el.innerHTML = ''; return; }
    call('/rpc/cheques_due', { method: 'POST', body: {} }).then(function (r) {
      var due = (r && r.due) || [], soon = (r && r.soon) || [];
      if (!due.length && !soon.length) { el.innerHTML = ''; return; }
      var money = function (n) { return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
      var dmy = function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
      var item = flat([].concat.apply([], MENUS.map(function (m) { return m.items; })), []).filter(function (it) { return it[3] === 'checks'; })[0];
      el.innerHTML = '<div class="ag-chqwarn" role="alert"><button type="button" class="ag-chqx" aria-label="قفل">×</button>' +
        (due.length ? '<b>🧾 شيكات ميعادها جه (اتصرفت واتكتبت في «قائمة المهام»):</b><ul>' + due.map(function (x) { return '<li dir="auto">' + esc(x.text) + '</li>'; }).join('') + '</ul>' : '') +
        (soon.length ? '<b>⏰ قرب ميعادها:</b><ul>' + soon.map(function (x) {
          return '<li dir="auto">' + (x.direction === 'out' ? 'شيك لصالح: ' : 'شيك من: ') + esc(x.party || '') + ' قيمة الشيك: ' + money(x.amount) + ' بتاريخ: ' + dmy(x.due) + '</li>';
        }).join('') + '</ul>' : '') +
        (item && allowed(item) ? '<button type="button" class="it-btn it-soft ag-chqgo">نتيجة الشيكات</button>' : '') + '</div>';
      el.querySelector('.ag-chqx').addEventListener('click', function () { el.innerHTML = ''; });
      var go = el.querySelector('.ag-chqgo');
      if (go) go.addEventListener('click', function () { run(item); });
    }).catch(function () { el.innerHTML = ''; /* دفتر قديم من غير الدالة */ });
  }

  // ------------------------------------------------------------------ الكيبورد: نفس اختصارات فارما فلاي
  document.addEventListener('keydown', function (e) {
    if ($('app').classList.contains('hidden')) return;
    var k = keyName(e);
    if (keys[k]) { e.preventDefault(); closeMenus(); run(keys[k]); return; }
    if (blocked[k] && !keys[k] && !e.defaultPrevented) { e.preventDefault(); stMsg(DENY[blocked[k][3]] || ('غير مسموح لك بفتح «' + blocked[k][0] + '»'), true); return; }
    if (k === 'escape') {
      var f = front();
      if (openMenu >= 0) { closeMenus(); e.preventDefault(); } else if (f) { if (!(f.u.back && f.u.back())) closeGuarded(f); e.preventDefault(); }   // back = خطوة لورا جوه الشاشة (نتيجة التقرير ← اختياراته)
      return;
    }
    if (openMenu >= 0 && (k === 'arrowleft' || k === 'arrowright')) {     // RTL: الشمال = القايمة اللي بعدها (والمستخبية بتتنط)
      e.preventDefault();
      var n = openMenu;
      for (var s = 0; s < MENUS.length; s++) {
        n = (n + (k === 'arrowleft' ? 1 : MENUS.length - 1)) % MENUS.length;
        if (!document.querySelector('.ag-menu[data-menu="' + n + '"]').classList.contains('ag-hide')) break;
      }
      showMenu(n, true);
      return;
    }
    if (openMenu >= 0 && (k === 'arrowdown' || k === 'arrowup')) {
      e.preventDefault();
      var list = Array.prototype.slice.call(document.querySelectorAll('.ag-menu.open > .ag-drop > .ag-item:not(.ag-hide), .ag-menu.open > .ag-drop > .ag-sub:not(.ag-hide) > .ag-item'));
      var i = list.indexOf(document.activeElement);
      i = i < 0 ? 0 : (i + (k === 'arrowdown' ? 1 : list.length - 1)) % list.length;
      if (list[i]) list[i].focus();
    }
  });

  // F2 = «الآلة الحاسبة» زي «مفاتيح البرنامج الهامة» في فارما فلاي: برّه أي شاشة بتستعمل F2 (الكاشير = الخصم، الأصناف = البحث …).
  // على window عشان يشتغل بعد مفاتيح الشاشة المفتوحة: لو الشاشة خدت F2 (preventDefault) مايتفتحش
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'F2' || e.ctrlKey || e.shiftKey || e.altKey || e.defaultPrevented || $('app').classList.contains('hidden') || document.querySelector('.ag-exit')) return;
    var it = keys['ctrl+y'];
    if (!it || !allowed(it)) return;
    e.preventDefault(); closeMenus(); run(it);
  });

  // Insert = «اضافة» / «جديد» في أي شاشة فيها الزرار ده (كان شغال في كام شاشة بس، وكروت العملاء والمجموعات والمخازن لأ): الدوسة على الزرار نفسه،
  // فأسئلته وصلاحياته زي ما هي. شباك صغير أو كارت مفتوح فوق الشاشة = لأ، واللي الشاشة بتعمله بالمفتاح بنفسها بيسبق
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Insert' || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || e.repeat || e.defaultPrevented) return;
    var f = front(), w = f && winOf(f), vis = function (x) { return x.offsetParent !== null || x.getClientRects().length > 0; };
    if (!w || openMenu >= 0 || document.querySelector('body > .sa-shade') || Array.prototype.some.call(w.querySelectorAll('.sa-shade, .it-cardwrap, [data-layer], .it-ask'), vis)) return;
    var b = Array.prototype.filter.call(w.querySelectorAll('button[data-act="new"], button[data-act="add"]'), function (x) { return !x.disabled && vis(x); })[0];
    if (!b) return;
    e.preventDefault();
    b.click();
  });

  // ------------------------------------------------------------------ البداية
  // ------------------------------------------------------------------ شريط الرسايل تحت زي فارما فلاي، وحالة النسخ الاحتياطي
  // رسايل فارما فلاي بحروفها لاختصار مش من قوايم المستخدم (غيرها: «غير مسموح لك بفتح «اسم الشاشة»»)
  var DENY = { handover: 'غير مسموح لك بجرد الخزينة', exchange: 'غير مسموح لك اجراء تبادل' };
  var msgTimer = 0;
  function stMsg(t, bad) {
    var el = $('agMsg');
    if (!el) return;
    el.textContent = t || '';
    el.className = 'ag-stmsg' + (t ? ' on' : '') + (bad ? ' bad' : '');
    clearTimeout(msgTimer);
    if (t) msgTimer = setTimeout(function () { el.textContent = ''; el.className = 'ag-stmsg'; }, 6000);
  }
  // للمالك والمدير: «جاري عمل نسخة احتياطية…» وقت ما النسخة شغالة، وبعدها «آخر نسخة احتياطية: …». كل دقيقة والبرنامج قدامه
  var backupTimer = 0;
  function backupLine() {
    var el = $('agBackup');
    clearTimeout(backupTimer);
    if (!el || !session || !/^(owner|manager)$/.test(session.role || '')) { if (el) el.textContent = ''; return; }
    backupTimer = setTimeout(backupLine, 60000);
    if (document.hidden) return;
    call('/rpc/backup_state', { method: 'POST', body: {} }).then(function (b) {
      if (!b) { el.textContent = ''; return; }
      if (b.running) { el.className = 'ag-stbk run'; el.textContent = 'جاري عمل نسخة احتياطية…'; return; }
      if (!b.last_at) { el.className = 'ag-stbk'; el.textContent = 'لسه مفيش نسخة احتياطية'; return; }
      el.className = 'ag-stbk' + (b.ok ? '' : ' bad');
      el.innerHTML = (b.ok ? 'آخر نسخة احتياطية: ' : 'آخر نسخة احتياطية فشلت: ') + '<bdi dir="ltr">' + esc(whenDmy(b.last_at)) + '</bdi>';   // التاريخ والساعة بالترتيب
    }).catch(function () { el.textContent = ''; /* دفتر قديم */ });
  }
  window.AgzaStatus = { msg: stMsg, backup: backupLine };

  // ------------------------------------------------------------------ «تم العثور على تحديث»
  // زي شباك فارما فلاي (UpgradeFound: «تحميل» / «خروج»). الجهاز بيجيب النسخة الجديدة من البرنامج (بالليل، أو من «تحديث البرنامج»)،
  // والبرنامج المفتوح بيقارن علامة ملفاته (?v=) بصفحته على الجهاز كل 5 دقايق. لو فيه أحدث: الشباك برقمها، بس وهو على الشاشة الرئيسية
  // (مايقطعش بيعة ولا شاشة مفتوحة). «تحميل» = يفتح النسخة الجديدة، «خروج» = بعدين (بيسأل تاني بعد نص ساعة)
  var updTimer = 0, updWait = 0, updLater = 0, updFound = '';
  function topVersion(html) {
    var v = '', re = /agza\/app\/[\w.\/-]+\.(?:js|css)\?v=(\w+)/g, m;
    while ((m = re.exec(String(html || '')))) if (m[1] > v) v = m[1];
    return v;
  }
  // علامة كل ملف لوحده (agza/app و ar): ملف اتغيّر وعلامته أقل من أكبر علامة كان بيفوت لو قارنّا الأكبر بس
  var FILE_TOKEN = /((?:agza\/app|ar)\/[\w.\/-]+\.(?:js|css))\?v=([\w.-]+)/g;
  function tokenMap(text) {
    var map = {}, m;
    FILE_TOKEN.lastIndex = 0;
    while ((m = FILE_TOKEN.exec(String(text || '')))) map[m[1]] = m[2];
    return map;
  }
  function loadedTokens() {
    var txt = '';
    Array.prototype.forEach.call(document.querySelectorAll('script[src], link[href]'), function (e) { txt += (e.getAttribute('src') || e.getAttribute('href') || '') + '\n'; });
    return tokenMap(txt);
  }
  function filesChanged(html) {
    var now = loadedTokens(), next = tokenMap(html), hit = false;
    Object.keys(next).forEach(function (p) { if (now[p] !== next[p]) hit = true; });
    Object.keys(now).forEach(function (p) { if (next[p] === undefined) hit = true; });
    return hit;
  }
  function checkUpdate() {
    clearTimeout(updTimer);
    updTimer = setTimeout(checkUpdate, 5 * 60000);
    if (!session || document.hidden || !window.fetch) return Promise.resolve(false);
    return fetch(location.pathname, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (h) {
      var v = topVersion(h);
      if (!v || !filesChanged(h)) return false;   // أي ملف علامته اختلفت = تحديث (مش الأكبر بس)
      updFound = v;
      askUpdate();
      return true;
    }).catch(function () { return false; /* الجهاز مش راد: المرة الجاية */ });
  }
  function askUpdate() {
    clearTimeout(updWait);
    if (!updFound || !session || document.querySelector('.ag-upd')) return;
    if (Date.now() < updLater || slots.length || document.querySelector('.sa-shade') || $('app').classList.contains('hidden')) {
      updWait = setTimeout(askUpdate, 30000);
      return;
    }
    closeMenus();
    var back = document.activeElement;
    var sh = document.createElement('div');
    sh.className = 'sa-shade ag-upd';
    sh.innerHTML = '<div class="sa-pop" role="dialog" aria-label="تم العثور على تحديث"><div class="sa-popbar"><b>تم العثور على تحديث</b></div><div class="sa-in">' +
      '<p class="ag-upd-new">فيه نسخة جديدة من البرنامج ورقمها <b dir="ltr">' + esc(verText(updFound)) + '</b></p>' +
      '<p class="ag-muted">النسخة اللي شغالة دلوقتي: <bdi dir="ltr">' + esc(version()) + '</bdi></p>' +
      '<div class="sa-acts ag-exit-acts"><button type="button" class="it-btn" data-u="get">تحميل</button>' +
      '<button type="button" class="it-btn it-soft" data-u="later">خروج</button></div><p class="ag-exit-msg" role="status"></p></div></div>';
    document.body.appendChild(sh);
    var btns = Array.prototype.slice.call(sh.querySelectorAll('button')), msg = sh.querySelector('.ag-exit-msg');
    function later() { sh.remove(); updLater = Date.now() + 30 * 60000; updWait = setTimeout(askUpdate, 30 * 60000 + 1000); if (back && back.focus && document.contains(back)) back.focus(); }
    sh.addEventListener('click', function (e) {
      var b = e.target.closest('[data-u]');
      if (!b || b.disabled) return;
      if (b.getAttribute('data-u') === 'later') { later(); return; }
      btns.forEach(function (o) { o.disabled = true; });
      msg.className = 'ag-exit-msg ag-wait'; msg.textContent = 'جاري تحميل التحديث…';
      setTimeout(function () { location.reload(); }, 300);
    });
    sh.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); later(); return; }
      if (/^Arrow(Left|Right|Up|Down)$/.test(e.key)) {
        e.preventDefault();
        var on = btns.filter(function (o) { return !o.disabled; }), i = on.indexOf(document.activeElement);
        if (on.length) on[i < 0 ? 0 : (i + 1) % on.length].focus();
        return;
      }
      if (e.key === 'Tab') return;
      if (e.key !== 'Enter' && e.key !== ' ') e.preventDefault();
    });
    btns[0].focus();
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && session) checkUpdate(); });

  // «بعض تعديلات البرنامج الجديدة تحتاج لعمل نسخة احتياطية / هل تود عمل نسخة احتياطية الان؟» زي فارما فلاي بعد التحديث:
  // التحديث اللي غيّر في الدفتر (ph.update_backup_due) بيسأل المالك أو المدير أول ما البرنامج يتفتح على الشاشة الرئيسية.
  // «نعم» = نسخة احتياطية كاملة في الخلفية، «لا» = مايسألش تاني على التحديث ده، Esc = يسأل المرة الجاية اللي البرنامج يتفتح فيها
  var bkAskWait = 0, bkAskDone = false;
  function askUpdateBackup() {
    clearTimeout(bkAskWait);
    if (bkAskDone || !session || !/^(owner|manager)$/.test(session.role || '') || document.querySelector('.ag-updbk')) return;
    if (slots.length || document.querySelector('.sa-shade') || $('app').classList.contains('hidden')) {
      bkAskWait = setTimeout(askUpdateBackup, 30000);
      return;
    }
    call('/rpc/update_backup_due', { method: 'POST', body: {} }).then(function (u) {
      if (!u || !u.id || bkAskDone || document.querySelector('.ag-updbk')) return;
      if (slots.length || document.querySelector('.sa-shade')) { bkAskWait = setTimeout(askUpdateBackup, 30000); return; }
      bkAskDone = true;
      closeMenus();
      var back = document.activeElement;
      var sh = document.createElement('div');
      sh.className = 'sa-shade ag-updbk';
      sh.innerHTML = '<div class="sa-pop" role="dialog" aria-label="نسخة احتياطية بعد التحديث"><div class="sa-popbar"><b>نسخة احتياطية بعد التحديث</b></div><div class="sa-in">' +
        '<p class="ag-updbk-q"><b>بعض تعديلات البرنامج الجديدة تحتاج لعمل نسخة احتياطية</b><br>هل تود عمل نسخة احتياطية الان؟</p>' +
        '<p class="ag-muted">التحديث: <bdi dir="ltr">' + esc(whenDmy(u.at)) + '</bdi> · النسخة بتتعمل في الخلفية (دقيقة أو اتنين) والبرنامج شغال عادي</p>' +
        '<div class="sa-acts ag-exit-acts"><button type="button" class="it-btn" data-b="yes">نعم</button>' +
        '<button type="button" class="it-btn it-soft" data-b="no">لا</button></div><p class="ag-exit-msg" role="status"></p></div></div>';
      document.body.appendChild(sh);
      var btns = Array.prototype.slice.call(sh.querySelectorAll('button')), msg = sh.querySelector('.ag-exit-msg');
      function done(t) { sh.remove(); if (t) stMsg(t); if (back && back.focus && document.contains(back)) back.focus(); }
      sh.addEventListener('click', function (e) {
        var b = e.target.closest('[data-b]');
        if (!b || b.disabled) return;
        var yes = b.getAttribute('data-b') === 'yes';
        btns.forEach(function (o) { o.disabled = true; });
        msg.className = 'ag-exit-msg ag-wait'; msg.textContent = yes ? 'بيطلب النسخة الاحتياطية…' : '';
        call('/rpc/update_backup_answer', { method: 'POST', body: { p_id: u.id, p_yes: yes } }).then(function () {
          done(yes ? 'اتطلبت نسخة احتياطية كاملة: الجهاز بيعملها في خلال دقيقتين' : '');
          if (yes) backupLine();
        }).catch(function (er) {
          btns.forEach(function (o) { o.disabled = false; });
          msg.className = 'ag-exit-msg ag-err'; msg.textContent = er.message === '401' ? '' : er.message;
        });
      });
      sh.addEventListener('keydown', function (e) {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); done(''); return; }
        if (/^Arrow(Left|Right|Up|Down)$/.test(e.key)) {
          e.preventDefault();
          var on = btns.filter(function (o) { return !o.disabled; }), i = on.indexOf(document.activeElement);
          if (on.length) on[i < 0 ? 0 : (i + 1) % on.length].focus();
          return;
        }
        if (e.key === 'Tab') return;
        if (e.key !== 'Enter' && e.key !== ' ') e.preventDefault();
      });
      btns[0].focus();
    }).catch(function () { /* دفتر قديم من غير الدالة */ });
  }
  // «تقريب اجمالى الفاتورة» لشاشات التبادل وعرض الأسعار والحجز والفاتورة الغير مرصدة (بالقرش)، زي شاشة البيع والدفتر (ph.round_total):
  // قيم سطور الأجزاء بتتجمع بكسورها قبل ما كل سطر يترفع، ونص القرش بيقع، والمجموع بيترفع لفوق مرة واحدة. value(l) = قيمة السطر لوحده
  window.AgzaTotal = function (lines, value) {
    var o = window.AgzaShop || {}, step = Math.round(Number(o.total_round == null ? 0.05 : o.total_round) * 100), gross = 0, over = 0;
    lines.forEach(function (l) {
      var v = value(l), u = Number(l.units) || 0, n = Number(l.parts) || 1;
      gross += v;
      if (n > 1 && u % n) over += v - ((Number(l.packs) || 0) + u / n) * Math.round(Number(l.price || 0) * 100);
    });
    return step <= 1 || gross <= 0 ? gross : Math.max(0, Math.ceil((gross - over - 0.5) / step - 1e-7) * step);
  };
  // «قايمة المهام تفتح مع البرنامج» (فارما فلاي ShowTaskListAtStartUp): لو متعلّمة وفيه مهمة لسه ماخلصتش، ومفيش شاشة مفتوحة
  function tasksAtStart() {
    var who = session;
    call('/rpc/shop_options', { method: 'POST', body: {} }).then(function (o) {
      window.AgzaShop = o || {};   // اختيارات الشاشات (كارت الصنف الجديد)
      if (!o || !o.tasks_at_start || session !== who) return;
      return call('/rpc/task_list', { method: 'POST', body: {} }).then(function (list) {
        var it = byKind('tasks');
        if (session === who && !current() && it && allowed(it) && (list || []).some(function (t) { return !t.done; })) run(it);
      });
    }).catch(function () { /* دفتر قديم من غير الدالة */ });
  }

  // يوزر الصيانة: شاشته لوحدها، من غير القوايم والرئيسية، ومن غير أي سؤال للدفتر عن الشغل
  function startMaint() {
    $('login').classList.add('hidden');
    $('app').classList.remove('hidden');
    buildMenus();
    M.start({ call: call, token: function () { return session ? session.token : ''; }, open: function (kind) { run(byKind(kind)); }, out: function () { logout(''); },
      enter: function (s) {
        session = { token: s.token, name: s.name, role: s.role, username: s.username, menus: s.menus || null, perms: s.perms || {}, log_id: s.log_id || null, at: Date.now(), by: s.by, back: session.username };
        keepSession(); M.stop(); start();
      } });
  }
  function start() {
    if (session.role === 'maint') { if (M) startMaint(); else { session = null; showLogin('يوزر الصيانة لنسخة التسطيب بس'); } return; }
    $('login').classList.add('hidden');
    $('app').classList.remove('hidden');
    $('stUser').textContent = session.name || session.username || '';
    $('welcomeHi').textContent = 'أهلًا ' + (session.name || '');
    if (!session.at) { session.at = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(session)); } catch (er) { /* مفيش تخزين */ } }   // دخول من قبل الساعة دي
    buildMenus();
    if (fixed()) goHome();
    if (window.AgzaRec) window.AgzaRec.start(function () { return session && session.token; });
    tasksAtStart();
    // القوايم والدور زي ما هما في الدفتر دلوقتي (يمكن المشرف غيّرهم من «برنامج المستخدمين» من آخر دخول)
    call('/rpc/my_access', { method: 'POST', body: {} }).then(function (a) {
      if (!a || !session) return;
      var before = JSON.stringify([session.menus || null, session.role]);
      session.menus = a.menus || null; session.perms = a.perms || {}; session.role = a.role || session.role; session.name = a.name || session.name;
      try { localStorage.setItem(KEY, JSON.stringify(session)); } catch (er) { /* مفيش تخزين */ }
      $('stUser').textContent = session.name || session.username || '';
      // اتغيروا بس: من غير كده القايمة المفتوحة دلوقتي تفضل مفتوحة
      if (JSON.stringify([session.menus, session.role]) !== before) { closeMenus(); buildMenus(); if (atHome && fixed()) window.dispatchEvent(new Event('agza-home')); }
    }).catch(function () { /* دفتر قديم من غير الدالة: القوايم كلها */ });
    loadAbout();
    loadGapWarn();
    loadHealth();
    loadChequeAlert();
    backupLine();
    bkAskDone = false; bkAskWait = setTimeout(askUpdateBackup, 1500);
    updTimer = setTimeout(checkUpdate, 60000);
    if (L) L.started();
    call('/settings?select=pharmacy_name').then(function (r) { if (r && r[0]) $('pharmacyName').textContent = r[0].pharmacy_name; }).catch(function () { /* اسم الصيدلية مش ضروري */ });
    // «خيارات اللغة»: العملة (الشيكات و«شاشة عد النقدية»). سؤال لوحده: دفتر قديم من غير العمود = جنيه
    call('/settings?select=currency').then(function (r) { window.AgzaCurrency = (r && r[0] && r[0].currency) || 'EGP'; }).catch(function () { window.AgzaCurrency = 'EGP'; });
  }
  $('systemLink').addEventListener('click', function (e) { e.preventDefault(); window.open(SYSTEM_URL, 'agza-system'); });
  $('sideKeys').addEventListener('click', function (e) { var b = e.target.closest('[data-side]'), it = b && keys[b.getAttribute('data-side')]; if (it) { closeMenus(); run(it); } });

  if (L) {
    L.use({ session: function () { return session; }, busy: function () { return !!session && (openSales() || !!front()); }, leave: function () { logout(''); },
      back: function () { if (!session) ($('loginUser').value ? $('loginPass') : $('loginUser')).focus(); else if (front()) giveFocus(front()); },
      opened: function () { if (!session) showLogin(''); }, user: function (u) { $('loginUser').value = u; $('loginPass').value = ''; $('loginPass').focus(); } });
    $('loginForgot').classList.remove('hidden');
    $('loginForgot').addEventListener('click', L.forgot);
    L.look();
  }
  buildMenus();
  try { session = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { session = null; }
  if (session && session.token) start(); else showLogin('');

  window.AgzaApp = { MENUS: MENUS, keys: function () { return keys; }, checkUpdate: checkUpdate, home: goHome, fixed: fixed, session: function () { return session; }, can: function (kind) { var it = byKind(kind); return !!it && allowed(it); },
    open: function (kind, arg) { var it = byKind(kind); if (!it || !allowed(it)) return false; closeMenus(); run(it, !!arg, null, arg); return true; } };
  if (window.AgzaModern) window.AgzaModern(call);
  // «عدم اظهار هذه الرسالة مرة اخرى» (فارما فلاي MessageBox ChkConfirm): الإجابة بتتحفظ على الجهاز ده للمستخدم ده،
  // والرسالة بعد كده بتمشي عليها من غير ما تظهر. «اعدادات فلاى ← خيارات التشغيل ← الجهاز ده» بترجّعها
  window.AgzaNoAsk = {
    pre: function () { return 'agza.noask.' + ((session && session.username) || '-') + '.'; },
    get: function (k) { try { return localStorage.getItem(this.pre() + k) || ''; } catch (e) { return ''; } },
    set: function (k, v) { try { localStorage.setItem(this.pre() + k, v); } catch (e) { /* مفيش تخزين: الرسالة بتفضل تظهر */ } },
    list: function () {
      var p = this.pre(), out = [];
      try { for (var i = 0; i < localStorage.length; i++) { var x = localStorage.key(i); if (x && x.indexOf(p) === 0) out.push(x); } } catch (e) { /* مفيش تخزين */ }
      return out;
    },
    clear: function () { this.list().forEach(function (x) { try { localStorage.removeItem(x); } catch (e) { /* مفيش تخزين */ } }); }
  };
})();
