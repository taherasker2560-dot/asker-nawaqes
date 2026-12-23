/* أجزا، المرحلة 3 (2026-12-07): «كروت الموردين» (Ctrl+O) و«كروت العملاء» آجلون (Ctrl+Z) وتوصيل طلبات (Ctrl+H): نسخة من شاشات فارما فلاي.
   القايمة: اكتب جزء من الاسم (أو التليفون أو الكود) والقايمة بتضيق، بتبويبين «العمليات الحالية / المحذوفة».
   المورد: «بيانات مورد» و«خيارات مورد» (تقرير المدفوعات، الأصناف المسجلة، الخصومات الممنوحة، والمديونية = غير المسدد − رصيد بالحساب).
   العميل: «بيانات عميل أجل» (حد الأجل، أقصى حد لكل عملية بيع، شروط التعاقد، العنوان، التليفونات)، و«المديونية» (كشف الحساب)،
   و«تقرير كل المدينين». «حذف» مابيمسحش: الكارت بيروح للمحذوفة ويرجع من هناك.
   «المديونية» مفيش صورة لشاشتها في فارما فلاي: شكلها من باقي الكروت. كارت التوصيل زي «حساب جديد» (frmCustomersHDCollectData)،
   والبحث فوق قايمته بخانتين زي «بحث عن حساب» (جزء من الأسم + رقم التليفون).
   «سداد مشتريات» بيفتح شاشة النقدية والمورد مختار (cash.js). الدفتر: ph.save_supplier / ph.save_customer / ph.card_set_active وأخواتهم. */
window.AgzaFile(function () {   // كل شباك بنسخته (screens.js)
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia;   // 🎤 (media.js)
  let rqNo = 0;                 // كل تقرير مفتوح له خانة بحثه (عشان المايك يكتب فيها هي)
  const SCREENS = {
    suppliers: { title: 'الموردين', party: 'supplier' },
    creditcards: { title: 'كروت العملاء الآجلون', party: 'customer' },
    hdcards: { title: 'كروت عملاء التوصيل', party: 'customer' },
    // «كروت العملاء - نقدا» (فارما فلاي «قائمة العملاء النقدى» و«بيانات عميل نقدى»): العميل بيتختار في «مبيعات نقدية» وخصمه بيتحط من كارته
    cashcards: { title: 'كروت العملاء النقدي', party: 'customer' },
    // «بيانات عميل مستشفى» (فارما فلاي PatientData، Cards.IsPatient): اللقب، الاسم، سنة الميلاد، الجنسية، العنوان، المدينة. لمستنا: السن جنب الاسم
    patientcards: { title: 'كروت عملاء المستشفى', party: 'customer' },
    // «بيانات عميل» الجملة (فارما فلاي CustomersWholeSalesData، Cards.IsCustomer): نوع التسعير وطريقة الدفع والمندوبين والخصومات والضريبة
    wholesalecards: { title: 'كروت عملاء الجملة', party: 'customer' }
  };
  const PRICING = { 1: 'سعر الجمهور', 2: 'سعر الجملة', 3: 'سعر الموزع' };
  let ui = null;
  let st = null;      // { k, rows, view, sel, tab, layers, seq }

  // ------------------------------------------------------------------ أدوات
  const esc = (s) => ui.esc(s);
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const plain = (s) => ascii(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');   // البحث: الهمزة والتاء المربوطة مش فارقين
  const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const showPhone = (p) => String(p == null ? '' : p).replace(/^20(1[0125]\d{8})$/, '0$1');
  const day = (t) => String(t || '').slice(0, 10).split('-').reverse().join('/');
  const numOf = (s) => { const t = ascii(s).replace('٫', '.').replace(/,/g, '').trim(); return t === '' ? 0 : Number(t); };
  const role = () => (ui && ui.session && ui.session.role) || '';
  const manager = () => /^(owner|manager)$/.test(role());
  const supplierScreen = () => SCREENS[st.k].party === 'supplier';
  const canEdit = () => (supplierScreen() ? manager() : /^(owner|manager|pharmacist)$/.test(role()));
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === st.k; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, bad) => { const m = $q('#cdMsg'); if (m) { m.textContent = t || ''; m.className = 'it-msg' + (bad ? ' ag-err' : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say((e && e.message) || String(e), true); };
  // «من» و«إلى» ورا بعض: الرد القديم لو وصل بعد الجديد مابيغطيش عليه (التاريخ يقول نوفمبر والجدول ديسمبر)
  const latest = () => { let n = 0; return (job, done) => { const my = ++n; return job.then((x) => { if (my === n) done(x); }).catch((e) => { if (my === n) fail(e); }); }; };
  // عنوان عميل التوصيل في سطر: «12 ش النصر · الدور 3 · شقة 5 · المعادي»
  const hdAddress = (c) => [[c.building, c.street].filter(Boolean).join(' '), c.floor ? 'الدور ' + c.floor : '', c.flat ? 'شقة ' + c.flat : '', c.area].filter(Boolean).join(' · ');
  // سطر عميل المستشفى: «أستاذ · السن 41 · الجنسية · المدينة»
  const ageOf = (y) => { const n = Number(y); return n >= 1900 ? new Date().getFullYear() - n : null; };
  const patLine = (c) => [c.title, ageOf(c.birth_year) != null ? 'السن ' + ageOf(c.birth_year) : '', c.nationality, c.city].filter(Boolean).join(' · ');

  // ------------------------------------------------------------------ القايمة
  function html() {
    const sup = supplierScreen();
    const b = (act, label, soft) => '<button type="button" class="it-btn' + (soft ? ' it-soft' : '') + '" data-act="' + act + '">' + label + '</button>';
    return '<div class="cd">' +
      // كروت التوصيل: «بحث عن حساب» زي فارما فلاي بخانتين (جزء من الأسم + رقم التليفون)، والقايمة نفسها هي «نتيجة البحث»
      (st.k === 'hdcards'
        ? '<div class="cd-find cd-hdfind"><div class="mic-row"><label class="cd-search">جزء من الأسم <small class="ag-muted">(من أي حتة في الاسم)</small><input id="cdQ" type="search" autocomplete="off" spellcheck="false" dir="auto"></label>' + M.mic('#cdQ', 'قول اسم العميل') + '</div>' +
          '<label class="cd-search cd-telq">رقم التليفون<input id="cdTel" type="search" inputmode="tel" autocomplete="off" dir="ltr"></label></div>'
        : '<div class="mic-row cd-find"><label class="cd-search">اكتب جزء من الاسم المراد البحث عنه<input id="cdQ" type="search" autocomplete="off" spellcheck="false" dir="auto"></label>' + M.mic('#cdQ', sup ? 'قول اسم المورد' : 'قول اسم العميل') + '</div>') +
      '<div class="cd-main">' +
        '<div class="cd-gridwrap"><table class="cd-grid' + (sup ? ' sup' : '') + '"><thead><tr>' +
          (sup ? '<th class="cd-short">Short</th><th>اسم المورد</th>' : '<th>اسم العميل</th>') + '<th class="cd-id">ID</th></tr></thead><tbody id="cdRows"></tbody></table></div>' +
        '<div class="cd-side">' + b('new', 'اضافة <kbd>[Ins]</kbd>') + b('edit', 'تعديل') + b('del', 'حذف') +
          (sup ? b('options', 'بيانات المورد<br>المديونية والخيارات <kbd dir="ltr">Enter</kbd>') : st.k === 'creditcards' ? b('debt', 'المديونية') + b('stprint', 'طباعة كشف حساب') + b('claim', 'مطالبة العميل') + b('copts', 'خيارات العميل <kbd dir="ltr">Enter</kbd>') + b('debtors', 'تقرير كل المدينين') + b('instdue', 'الاقساط المستحقة على كل العملاء') + b('csubs', 'عملاء تابعون')
            : st.k === 'cashcards' ? b('cprint', 'طباعة كارت للعميل') + b('cprintall', 'طباعة كروت كل العملاء') + b('creport', 'تقرير العملاء النقدي') + b('csales', 'متابعة المبيعات')
            : st.k === 'patientcards' ? b('cprint', 'طباعة كارت للعميل') + b('csales', 'متابعة المبيعات')
            : st.k === 'wholesalecards' ? b('debt', 'المديونية') + b('stprint', 'طباعة كشف حساب') + b('claim', 'مطالبة العميل') + b('copts', 'خيارات العميل <kbd dir="ltr">Enter</kbd>') + b('repdebt', 'مديونيات المندوب') + b('csales', 'متابعة المبيعات')
            : st.k === 'hdcards' ? b('hdreport', 'تقرير عملاء التوصيل') : '') +
          '<span class="it-sp"></span>' + b('exit', 'خروج', true) + '</div>' +
      '</div>' +
      '<div class="cd-tabs" role="tablist"><button type="button" role="tab" data-tab="on" class="on">العمليات الحالية</button>' +
        '<button type="button" role="tab" data-tab="off">العمليات المحذوفة</button><output id="cdCount"></output></div>' +
      '<p id="cdMsg" class="it-msg" role="status"></p><div id="cdAsk"></div></div>';
  }
  function fromRow(r) {
    const phones = supplierScreen() ? (r.phones && r.phones.length ? r.phones : r.phone ? [showPhone(r.phone)] : [])
      : [r.phone].concat(r.other_phones || []).filter(Boolean).map(showPhone);
    const code = String(r.legacy_id || r.id);
    return { id: r.id, code, name: r.name, short: r.short || '', phones, active: r.active !== false, hay: plain([r.name, r.short, code].concat(phones).join(' ')),
      where: st.k === 'hdcards' ? hdAddress(r) : st.k === 'patientcards' ? patLine(r) : st.k === 'wholesalecards' ? [PRICING[r.pricing_type] || '', r.area, r.city].filter(Boolean).join(' · ') : '', title: r.title || '', nationality: r.nationality || '', city: r.city || '', digits: phones.map((p) => ascii(p).replace(/\D/g, '')).join(' ') };
  }
  function load(keepId) {
    const token = ++st.seq;
    const url = supplierScreen() ? '/suppliers?select=id,legacy_id,short,name,phone,phones,active&order=name.asc'
      : st.k === 'hdcards' ? '/customers?select=id,legacy_id,name,phone,other_phones,active,title,building,street,floor,flat,area&order=name.asc&is_delivery=eq.true'
      : st.k === 'patientcards' ? '/customers?select=id,legacy_id,name,phone,other_phones,active,title,birth_year,nationality,city&order=name.asc&is_patient=eq.true'
      : st.k === 'wholesalecards' ? '/customers?select=id,legacy_id,name,phone,other_phones,active,city,area,pricing_type&order=name.asc&is_wholesale=eq.true'
      : '/customers?select=id,legacy_id,name,phone,other_phones,active&order=name.asc&' + (st.k === 'cashcards' ? 'is_cash=eq.true' : 'is_credit=eq.true');
    say('بحمّل…');
    return ui.call(url).then((rows) => {
      if (token !== st.seq || !mine()) return;
      st.rows = (rows || []).map(fromRow);
      say('');
      filter(keepId);
    }).catch((e) => { if (token === st.seq) fail(e); });
  }
  function filter(keepId) {
    const words = plain($q('#cdQ').value).split(/\s+/).filter(Boolean);
    const on = st.tab === 'on';
    const tel = $q('#cdTel') ? ascii($q('#cdTel').value).replace(/\D/g, '').replace(/^20(?=1)/, '0') : '';
    st.view = st.rows.filter((r) => r.active === on && words.every((w) => r.hay.indexOf(w) >= 0) && (!tel || r.digits.indexOf(tel) >= 0));
    // مفيش بالحروف زي ما هي: بالنطق (اسم مورد إنجليزي اتقال بالعربي)
    if (words.length && !tel && !st.view.length) st.view = M.soundNames($q('#cdQ').value, st.rows.filter((r) => r.active === on), (r) => r.name, 40);
    const at = keepId == null ? -1 : st.view.findIndex((r) => r.id === keepId);
    st.sel = at >= 0 ? at : st.view.length ? 0 : -1;
    renderRows();
  }
  function renderRows() {
    const sup = supplierScreen();
    $q('#cdRows').innerHTML = st.view.map((r, i) => '<tr data-i="' + i + '"' + (i === st.sel ? ' class="sel"' : '') + '>' +
      (sup ? '<td class="cd-short" dir="ltr">' + esc(r.short) + '</td>' : '') +
      '<td><span dir="auto">' + esc(r.name) + '</span>' + (!sup && r.phones[0] ? '<small dir="ltr">' + esc(r.phones[0]) + '</small>' : '') +
        (r.where ? '<small class="cd-where" dir="auto">' + esc(r.where) + '</small>' : '') + '</td>' +
      '<td class="cd-id" dir="ltr">' + esc(r.code) + '</td></tr>').join('');
    $q('#cdCount').textContent = st.view.length + (supplierScreen() ? ' مورد' : ' عميل');
    $q('[data-act="del"]').textContent = st.tab === 'on' ? 'حذف' : 'استرجاع';
    scrollSel();
  }
  function scrollSel() { const tr = $q('#cdRows') && $q('#cdRows').children[st.sel]; if (tr && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' }); }
  function move(d) {
    if (!st.view.length) return;
    st.sel = Math.max(0, Math.min(st.view.length - 1, st.sel + d));
    Array.prototype.forEach.call($q('#cdRows').children, (tr, i) => tr.classList.toggle('sel', i === st.sel));
    scrollSel();
  }
  const selected = () => (st.sel >= 0 ? st.view[st.sel] : null);
  function need() { const r = selected(); if (!r) say('اختار ' + (supplierScreen() ? 'مورد' : 'عميل') + ' من القايمة الأول', true); return r; }

  function askList(text, yes) {
    const box = $q('#cdAsk');
    box.innerHTML = '<div class="it-ask"><span>' + esc(text) + '</span><button type="button" class="it-btn" data-ask="yes">نعم</button><button type="button" class="it-btn it-soft" data-ask="no">لا</button></div>';
    box.querySelector('[data-ask="yes"]').addEventListener('click', () => { box.innerHTML = ''; $q('#cdQ').focus(); yes(); });   // المؤشر يرجع للبحث بعد «نعم» كمان (كان بيضيع بعد «حذف»)
    box.querySelector('[data-ask="no"]').addEventListener('click', () => { box.innerHTML = ''; $q('#cdQ').focus(); });
    box.querySelector('[data-ask="no"]').focus();
  }
  function setActive(r, on) {
    return rpc('card_set_active', { p_kind: SCREENS[st.k].party, p_id: r.id, p_active: on })
      .then(() => load()).then(() => say('«' + r.name + '» ' + (on ? 'رجع للعمليات الحالية' : 'راح للمحذوفة')));
  }
  function remove() {
    const r = need();
    if (!r) return;
    if (!manager()) { say('الحذف والاسترجاع للمالك أو المدير', true); return; }
    if (st.tab === 'off') { setActive(r, true).catch(fail); return; }
    // عليه حساب؟ السؤال بيقوله قبل الحذف
    const info = supplierScreen() ? rpc('supplier_card', { p_id: r.id }).then((c) => (c && c.money ? Number(c.money.balance) : 0))
      : rpc('customer_card', { p_id: r.id }).then((c) => (c ? Number(c.balance) : 0));
    info.then((bal) => {
      askList('تحذف «' + r.name + '»؟ ' + (bal ? 'المديونية على حسابه ' + money(bal) + '. ' : '') + 'هيروح للمحذوفة وتقدر ترجّعه.', () => setActive(r, false).catch(fail));
    }).catch(fail);
  }

  // ------------------------------------------------------------------ الطبقات (الكارت والتقارير فوق القايمة)
  function layer(name, inner, wide) {
    const el = document.createElement('div');
    el.className = 'cd-layer';
    el.setAttribute('data-layer', name);
    el.innerHTML = '<div class="cd-card' + (wide ? ' wide' : '') + '" role="dialog">' + inner + '</div>';
    ui.win().appendChild(el);
    const L = { el, name, q: (s) => el.querySelector(s), key: null, esc: null };
    L.esc = () => close(L);
    st.layers.push(L);
    return L;
  }
  function close(L) {
    const i = st.layers.indexOf(L);
    if (i < 0) return;
    st.layers.splice(i, 1);
    L.el.remove();
    if (!st.layers.length) { const q = $q('#cdQ'); if (q) q.focus(); }
  }
  const head = (title) => '<div class="it-cardbar"><b>' + title + '</b><button type="button" class="ag-close" data-x aria-label="خروج">×</button></div>';

  // ------------------------------------------------------------------ الكارت (مورد أو عميل)
  const field = (label, key, value, attr, cls) => '<label class="it-f' + (cls ? ' ' + cls : '') + '">' + label + '<input data-f="' + key + '" autocomplete="off" spellcheck="false" ' + (attr || 'dir="auto"') + ' value="' + esc(value == null ? '' : value) + '"></label>';
  const area = (label, key, value) => '<div class="mic-row"><label class="it-f">' + label + '<textarea data-f="' + key + '" rows="2" dir="auto" maxlength="300">' + esc(value || '') + '</textarea></label>' + M.dictate('textarea[data-f="' + key + '"]', 'قول ' + label) + '</div>';
  const phonesBox = (label) => '<div class="it-f">' + label + ' <small>[F2] إضافة · [Del] حذف رقم</small></div><ul class="it-bars cd-phones"></ul>' +
    '<div class="it-addbar"><input class="cd-phonein" dir="ltr" inputmode="tel" autocomplete="off" aria-label="رقم تليفون"><button type="button" class="it-btn" data-addphone>اضافة</button></div>';

  function supplierForm(c) {
    return head('بيانات مورد') +
      '<div class="it-row">' + field('الرمز', 'short', c.short, 'dir="ltr" maxlength="20"', 'cd-code') + field('الإسم', 'name', c.name, 'dir="auto" maxlength="80"', 'it-grow') + '</div>' +
      '<div class="it-row">' + field('رقم المبنى', 'building', c.building, 'dir="auto" maxlength="40"', 'cd-code') + field('إسم الشارع', 'street', c.street, 'dir="auto" maxlength="120"', 'it-grow') + '</div>' +
      '<div class="it-row">' + field('المنطقة', 'district', c.district, 'dir="auto" maxlength="80"', 'it-grow') + field('رقم الشقة', 'flat', c.flat, 'dir="auto" maxlength="20"', 'cd-code') + '</div>' +
      phonesBox('أرقام التليفون') +
      field('إسم المورد كما يكتب على الشيكات', 'check_name', c.check_name, 'dir="auto" maxlength="120"');
  }
  function customerForm(c) {
    const money4mgr = 'inputmode="decimal" dir="ltr"' + (manager() ? '' : ' disabled title="للمالك والمدير"');
    const left = area('شروط التعاقد', 'terms', c.terms) + area('العنوان', 'address', c.address) + field('المنطقة', 'area', c.area, 'dir="auto" maxlength="80"') + phonesBox('التليفونات');
    const right = field('قيمة حد الأجل <small>(0 = من غير حد)</small>', 'credit_limit', money(c.credit_limit).replace(/,/g, ''), 'inputmode="decimal" dir="ltr"') +
      field('أقصى حد لكل عملية بيع <small>(0 = من غير حد)</small>', 'max_ticket', money(c.max_ticket).replace(/,/g, ''), 'inputmode="decimal" dir="ltr"') +
      // «اضافة قيمة ثابتة لكل المبيعات المسجلة لهذا العميل» (الدمغة) و«نسبة التحمل» قبل وبعد الخصم (فارما فلاي CreditAddOnFees /
      // CreditPercentToPay…): شباك «مبيعات آجلة» بيحسب منهم «أقل مبلغ واجب دفعه». كلهم فلوس: تغييرهم للمالك والمدير
      field('اضافة قيمة ثابتة لكل المبيعات المسجلة لهذا العميل <small>(دمغة بالجنيه)</small>', 'fixed_fee', Number(c.fixed_fee || 0).toFixed(2), money4mgr) +
      field('نسبة التحمل للعميل قبل الخصم <small>(% من قيمة المبيعات)</small>', 'pay_before', String(Number(c.pay_before) || 0), money4mgr) +
      // «نسبة الخصم الممنوحة للعميل» (فارما فلاي DiscountRule): البيع الآجل ليه بيتعمل بيها لوحده. تغييرها للمالك والمدير (فلوس)
      field('نسبة الخصم الممنوحة للعميل <small>(% على المبيعات الآجلة)</small>', 'discount_pct', String(Number(c.discount_pct) || 0), money4mgr) +
      field('نسبة التحمل للعميل بعد الخصم <small>(% من القيمة بعد الخصم)</small>', 'pay_after', String(Number(c.pay_after) || 0), money4mgr) +
      '<label class="fl-check cd-pvar"><input type="checkbox" data-pvar' + (c.pay_variable ? ' checked' : '') + (manager() ? '' : ' disabled title="للمالك والمدير"') +
        '> نسبة التحمل متغيرة <small class="ag-muted">(البياع بيكتب نسبة بعد الخصم مع كل بيعة)</small></label>' +
      // «تطبيق أعضاء تابعون» (فارما فلاي MayHaveSub): قايمة موظفين العميل بتتستعمل في «مبيعات آجلة» (رقم الموظف بيجيب اسمه، والجديد بيتسجل لوحده)
      '<div class="cd-subs"><label class="fl-check"><input type="checkbox" data-subs' + (c.has_subs ? ' checked' : '') + '> تطبيق أعضاء تابعون</label>' +
        (c.id ? '<button type="button" class="it-btn it-soft" data-subsopen>عملاء تابعون' + (c.subs_n ? ' (' + Number(c.subs_n) + ')' : '') + '</button>' : '') + '</div>';
    return head('بيانات عميل أجل') + field('اسم العميل', 'name', c.name, 'dir="auto" maxlength="80"') +
      '<div class="cd-two"><div>' + left + '</div><div>' + right + '</div></div>';
  }
  // كارت عميل التوصيل زي فارما فلاي «حساب جديد» (frmCustomersHDCollectData): اللقب، الإسم، رقم المبنى، إسم الشارع، المنطقة، رقم الدور، رقم الشقة،
  // معلومات اخرى، أرقام التليفون، خصم، «تمكين العميل من الشراء نقدا» (= العميل بيبان كمان في «كروت العملاء - نقدا» وفي «مبيعات نقدية»)
  function hdForm(c) {
    const mgr = manager();
    return head(c.id ? 'بيانات عميل توصيل' : 'حساب جديد') +
      '<div class="it-row">' + field('اللقب', 'title', c.title, 'dir="auto" maxlength="30"', 'cd-code') + field('الإســـم', 'name', c.name, 'dir="auto" maxlength="80"', 'it-grow') + '</div>' +
      '<div class="it-row">' + field('رقم المبنى', 'building', c.building, 'dir="auto" maxlength="20"', 'cd-code') + field('إسم الشارع', 'street', c.street, 'dir="auto" maxlength="120"', 'it-grow') + '</div>' +
      '<div class="it-row">' + field('المنطقة', 'area', c.area, 'dir="auto" maxlength="80"', 'it-grow') + field('رقم الدور', 'floor', c.floor, 'dir="auto" maxlength="20"', 'cd-code') +
        field('رقم الشقة', 'flat', c.flat, 'dir="auto" maxlength="20"', 'cd-code') + '</div>' +
      area('معلومات اخرى', 'address', c.address) +
      phonesBox('أرقام التليفون') +
      '<div class="it-row cd-hdmore">' + field('خصم <small>(%)</small>', 'discount_pct', String(Number(c.discount_pct) || 0), 'inputmode="decimal" dir="ltr"' + (mgr ? '' : ' disabled title="للمالك والمدير"'), 'cd-code') +
        '<label class="fl-check cd-cashok"><input type="checkbox" data-cashok' + (c.id ? (c.is_cash ? ' checked' : '') : ' checked') + '> تمكين العميل من الشراء نقدا</label></div>';
  }
  // «بيانات عميل نقدى» زي فارما فلاي (اسم العميل، العنوان، المدينة، البريد الالكترونى، نسبة خصم على المبيعات) + التليفونات (لمستنا: البحث في البيع
  // بالرقم). الخصم بيتحط لوحده في «مبيعات نقدية» لما العميل يتختار، وتغييره للمالك والمدير (فلوس)
  function cashForm(c) {
    return head('بيانات عميل نقدى') + field('اسم العميل', 'name', c.name, 'dir="auto" maxlength="80"') +
      area('العنوان', 'address', c.address) +
      '<div class="it-row">' + field('المدينة', 'city', c.city, 'dir="auto" maxlength="80"', 'it-grow') +
        field('البريد الالكترونى', 'email', c.email, 'dir="ltr" maxlength="120" inputmode="email"', 'it-grow') + '</div>' +
      field('نسبة خصم على المبيعات <small>(بتتحط لوحدها في «مبيعات نقدية»)</small>', 'discount_pct', String(Number(c.discount_pct) || 0),
        'inputmode="decimal" dir="ltr"' + (manager() ? '' : ' disabled title="للمالك والمدير"')) +
      phonesBox('التليفونات') +
      (c.id ? '<p class="ag-muted it-note">كود الكارت للاسكانر: <bdi dir="ltr">' + esc(cardCode(c.id)) + '</bdi> (مطبوع باركود على «طباعة كارت للعميل»)</p>' : '');
  }
  // «بيانات عميل مستشفى» زي فارما فلاي (PatientData): اللقب، الإسم، سنة الميلاد، الجنسية، العنوان، المدينة. اللقب والجنسية والمدينة بيكمّلوا
  // من اللي اتكتب قبل كده (زي ZAutoComplete فيه). لمستنا: السن بيتحسب جنب سنة الميلاد، والتليفونات، و«تمكين العميل من الشراء نقدا» زي كارت التوصيل
  function patientForm(c) {
    const opts = (k) => Array.from(new Set((st.rows || []).map((r) => r[k]).filter(Boolean))).sort().slice(0, 60).map((v) => '<option value="' + esc(v) + '">').join('');
    const age = ageOf(c.birth_year);
    return head('بيانات عميل مستشفى') +
      '<div class="it-row">' + field('اللقب', 'title', c.title, 'dir="auto" maxlength="30" list="cdPatTitle"', 'cd-code') + field('الإسم', 'name', c.name, 'dir="auto" maxlength="80"', 'it-grow') + '</div>' +
      '<div class="it-row">' + field('سنة الميلاد <small class="cd-age" data-age>' + (age != null ? '(السن ' + age + ')' : '') + '</small>', 'birth_year', c.birth_year || '', 'inputmode="numeric" dir="ltr" maxlength="4" placeholder="1980"', 'cd-code') +
        field('الجنسية', 'nationality', c.nationality, 'dir="auto" maxlength="25" list="cdPatNat"', 'it-grow') + '</div>' +
      area('العنوان', 'address', c.address) +
      field('المدينة', 'city', c.city, 'dir="auto" maxlength="80" list="cdPatCity"') +
      phonesBox('التليفونات') +
      '<label class="fl-check cd-cashok"><input type="checkbox" data-cashok' + (c.id ? (c.is_cash ? ' checked' : '') : ' checked') + '> تمكين العميل من الشراء نقدا <small class="ag-muted">(يبان في «مبيعات نقدية» وفاتورته تطلع باسمه)</small></label>' +
      '<datalist id="cdPatTitle">' + opts('title') + '</datalist><datalist id="cdPatNat">' + opts('nationality') + '</datalist><datalist id="cdPatCity">' + opts('city') + '</datalist>' +
      (c.id ? '<p class="ag-muted it-note">كود الكارت للاسكانر: <bdi dir="ltr">' + esc(cardCode(c.id)) + '</bdi> (مطبوع باركود على «طباعة كارت للعميل»)</p>' : '');
  }
  // «بيانات عميل» الجملة زي فارما فلاي (CustomersWholeSalesData): الإسم، ونوع التسعير وطريقة الدفع (لازم)، ومندوب البيع والتوزيع (لمستنا: من كروت الموظفين)،
  // حد الائتمان، خصم السطر، خصم اضافى، اضافة، قيمة مضافة (الدمغة)، «تطبيق ضريبة مبيعات على هذا العميل»، «تفضيل اخر سعر بيع لهذا العميل ان وجد»،
  // والعنوان والمدينة والمنطقة والتليفونات. نوع التسعير والخصومات والضريبة فلوس: للمالك والمدير
  function wholesaleForm(c) {
    const lists = c._lists || { pay_methods: [], reps: [] };
    const lock = manager() ? '' : ' disabled title="للمالك والمدير"';
    const sel = (label, key, value, opts, attr) => '<label class="it-f">' + label + '<select data-f="' + key + '"' + (attr || '') + '>' +
      opts.map((o) => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(value == null ? '' : value) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>';
    const reps = [['', '—']].concat(lists.reps.map((e) => [e.id, e.name + ' (' + e.no + ')']));
    const pct = (label, key) => field(label + ' <small>%</small>', key, String(Number(c[key]) || 0), 'inputmode="decimal" dir="ltr"' + lock, 'it-grow');
    const left = area('العنوان', 'address', c.address) +
      '<div class="it-row">' + field('المدينة', 'city', c.city, 'dir="auto" maxlength="80"', 'it-grow') + field('المنطقة', 'area', c.area, 'dir="auto" maxlength="80"', 'it-grow') + '</div>' +
      phonesBox('التليفونات');
    const right = '<div class="it-row">' + sel('نوع التسعير', 'pricing_type', c.pricing_type || 1, [[1, PRICING[1]], [2, PRICING[2]], [3, PRICING[3]]], lock) +
        sel('طريقة الدفع', 'pay_method', c.pay_method || '', [['', '— اختار —']].concat(lists.pay_methods.map((m) => [m.code, m.name]))) + '</div>' +
      '<div class="it-row">' + sel('مندوب البيع', 'sales_rep_id', c.sales_rep_id || '', reps) + sel('مندوب التوزيع', 'dist_rep_id', c.dist_rep_id || '', reps) + '</div>' +
      field('حد الائتمان <small>(0 = من غير حد)</small>', 'credit_limit', money(c.credit_limit).replace(/,/g, ''), 'inputmode="decimal" dir="ltr"') +
      '<div class="it-row">' + pct('خصم السطر', 'line_discount') + pct('خصم اضافى', 'extra_discount') + '</div>' +
      '<div class="it-row">' + pct('اضافة', 'extra_charge') + field('قيمة مضافة <small>(ج على كل فاتورة)</small>', 'fixed_fee', Number(c.fixed_fee || 0).toFixed(2), 'inputmode="decimal" dir="ltr"' + lock, 'it-grow') + '</div>' +
      '<label class="fl-check"><input type="checkbox" data-tax' + (c.tax_enabled ? ' checked' : '') + lock + '> تطبيق ضريبة مبيعات على هذا العميل</label>' +
      '<label class="fl-check"><input type="checkbox" data-plast' + (c.prefer_last_price ? ' checked' : '') + lock + '> تفضيل اخر سعر بيع لهذا العميل ان وجد</label>';
    return head('بيانات عميل جملة') + field('الإسم', 'name', c.name, 'dir="auto" maxlength="80"') +
      '<div class="cd-two"><div>' + left + '</div><div>' + right + '</div></div>';
  }
  // باركود كارت العميل النقدي: 99 + رقم العميل في أجزا 10 أرقام (أرقام بس عشان الاسكانر يكتبه صح والكيبورد عربي)
  const cardCode = (id) => (window.AgzaReceipt && window.AgzaReceipt.cardCode ? window.AgzaReceipt.cardCode(id) : '99' + String(id).padStart(10, '0'));
  function openCard(id) {
    const sup = supplierScreen(), hd = st.k === 'hdcards', pat = st.k === 'patientcards', ws = st.k === 'wholesalecards';
    if (id == null && !canEdit()) { say(sup ? 'إضافة المورد للمالك أو المدير' : 'مفيش صلاحية تضيف', true); return; }
    const got = id == null ? Promise.resolve({ phones: [], credit_limit: 0, max_ticket: 0, discount_pct: 0, pay_before: 0, pay_after: 0, fixed_fee: 0, pay_variable: false, is_cash: hd })
      : rpc(sup ? 'supplier_card' : 'customer_card', { p_id: id });
    // كارت الجملة: طرق الدفع والمندوبين للاختيار
    Promise.all([got, ws ? rpc('wholesale_lists') : null]).then(([c, lists]) => {
      if (!mine() || st.layers.some((x) => x.name === 'card')) return;
      if (!c) { say('الكارت مش موجود', true); return; }
      if (ws) { c._lists = lists || { pay_methods: [], reps: [] }; if (id == null) Object.assign(c, { pricing_type: 1, pay_method: (c._lists.pay_methods[0] || {}).code || '' }); }
      showCard(c, id, sup, hd, pat, ws);
    }).catch(fail);
  }
  function showCard(c, id, sup, hd, pat, ws) {
    const ok = canEdit();
    const cash = st.k === 'cashcards';
    const L = layer('card', (sup ? supplierForm(c) : cash ? cashForm(c) : hd ? hdForm(c) : pat ? patientForm(c) : ws ? wholesaleForm(c) : customerForm(c)) +
      '<p class="it-msg cd-cardmsg" role="status"></p><div class="cd-cardask"></div>' +
      '<div class="it-bottom"><button type="button" class="it-btn" data-save' + (ok ? '' : ' disabled') + '>حفظ <kbd>[F10]</kbd></button><span class="it-sp"></span>' +
      '<button type="button" class="it-btn it-soft" data-x>خروج</button></div>', !sup && !hd && !cash && !pat);
    let phones = (c.phones || []).slice();
    const tell = (t, bad) => { const m = L.q('.cd-cardmsg'); m.textContent = t || ''; m.className = 'it-msg cd-cardmsg' + (bad ? ' ag-err' : ''); };
    const pin = L.q('.cd-phonein');
    const drawPhones = () => {
      L.q('.cd-phones').innerHTML = phones.map((p, i) => '<li tabindex="0" data-ph="' + i + '"><bdi dir="ltr">' + esc(p) + '</bdi><button type="button" data-delphone="' + i + '" aria-label="حذف رقم ' + esc(p) + '">×</button></li>').join('');
    };
    const addPhone = () => {
      const v = ascii(pin.value).replace(/[\s()\-]/g, '');
      if (!v) { pin.focus(); return true; }
      if (!/^\+?\d{5,15}$/.test(v)) { tell('رقم التليفون مش مظبوط', true); pin.focus(); return false; }
      if (phones.indexOf(v) < 0) phones.push(v);
      pin.value = ''; tell(''); drawPhones(); pin.focus();
      return true;
    };
    const delPhone = (i) => { phones.splice(i, 1); drawPhones(); pin.focus(); };
    const read = () => {
      const f = Object.assign({}, c, { phones: phones.slice() });
      L.el.querySelectorAll('[data-f]').forEach((x) => { f[x.getAttribute('data-f')] = x.value.trim(); });
      const sb = L.q('[data-subs]');
      if (sb) f.has_subs = sb.checked;
      const pv = L.q('[data-pvar]');
      if (pv) f.pay_variable = pv.checked;
      const co = L.q('[data-cashok]');
      if (co) f.cash_ok = co.checked;
      const tx = L.q('[data-tax]');
      if (tx) f.tax_enabled = tx.checked;
      const pl = L.q('[data-plast]');
      if (pl) f.prefer_last_price = pl.checked;
      return f;
    };
    drawPhones();
    const by = L.q('[data-f="birth_year"]');
    if (pat && by) by.addEventListener('input', () => { const a = /^\d{4}$/.test(ascii(by.value).trim()) ? ageOf(ascii(by.value).trim()) : null; L.q('[data-age]').textContent = a != null && a >= 0 && a < 130 ? '(السن ' + a + ')' : ''; });
    const first = JSON.stringify(read());
    const dirty = () => JSON.stringify(read()) !== first || !!pin.value.trim();
    const exit = () => {
      if (!dirty() || !ok) { close(L); return; }
      const box = L.q('.cd-cardask');
      box.innerHTML = '<div class="it-ask"><span>تقفل من غير ما تحفظ اللي غيّرته؟</span><button type="button" class="it-btn" data-yes>نعم</button><button type="button" class="it-btn it-soft" data-no>لا</button></div>';
      box.querySelector('[data-yes]').onclick = () => close(L);
      const back = document.activeElement;
      box.querySelector('[data-no]').onclick = () => { box.innerHTML = ''; if (back && back.focus && L.el.contains(back)) back.focus(); else L.q('[data-f="name"]').focus(); };
      box.querySelector('[data-no]').focus();
    };
    let saving = false, hdOk = false, dupOk = false;
    // كارت التوصيل ناقص عنوانه: سؤال قبل الحفظ (فارما فلاي «لم تدخل اسم الشارع»…)
    const askCard = (text, yes) => {
      let box = L.q('.cd-cask');
      if (!box) { box = document.createElement('div'); box.className = 'cd-cask'; L.q('.cd-card').appendChild(box); }
      box.innerHTML = '<div class="it-ask"><span>' + esc(text) + '</span><button type="button" class="it-btn" data-yes>نعم</button><button type="button" class="it-btn it-soft" data-no>لا</button></div>';
      box.querySelector('[data-yes]').onclick = () => { box.innerHTML = ''; yes(); };
      box.querySelector('[data-no]').onclick = () => { box.innerHTML = ''; L.q('[data-f="name"]').focus(); };
      box.querySelector('[data-yes]').focus();
    };
    const save = () => {
      if (saving || !ok) return;
      if (pin.value.trim() && !addPhone()) return;     // رقم مكتوب ولسه ماتضافش: يدخل مع الحفظ
      const f = read();
      if (!f.name) { tell(sup ? 'اكتب اسم المورد' : 'اكتب اسم العميل', true); L.q('[data-f="name"]').focus(); return; }
      let p;
      if (sup) {
        // زي فارما فلاي: الاسم أو الرمز متسجل لمورد تاني = «تمت اضافة اسم او اختصار هذا المورد من قبل»
        const low = (s) => String(s || '').trim().toLowerCase();
        const twin = (st.rows || []).find((r) => r.id !== id && ((f.short && low(r.short) === low(f.short)) || low(r.name) === low(f.name)));
        if (twin) { tell('تمت اضافة اسم او اختصار هذا المورد من قبل («' + twin.name + '»' + (twin.short ? ' ' + twin.short : '') + ')', true); L.q('[data-f="name"]').focus(); return; }
        p = { id, name: f.name, short: f.short, phones: f.phones, building: f.building, street: f.street, district: f.district, flat: f.flat, check_name: f.check_name };
      } else if (cash) {
        const disc = numOf(f.discount_pct);
        if (!(disc >= 0)) { tell('نسبة الخصم أرقام بس', true); return; }
        if (disc > 100) { tell('لا يمكن ادخال نسبة خصم اكبر من 100%', true); return; }
        if (f.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) { tell('البريد الالكترونى مش مظبوط', true); L.q('[data-f="email"]').focus(); return; }
        p = { id, cash: true, name: f.name, phones: f.phones, address: f.address, city: f.city, email: f.email };
        if (manager()) p.discount_pct = disc;   // غير كده الدفتر بيسيبها زي ما هي
      } else if (ws) {
        // فارما فلاي: «تم تسجيل اسم هذا العميل من قبل»، «لم يتم اختيار نوع التسعير»، «لم يتم اختيار طريقة الدفع» (والدفتر بيتأكد تاني)
        const low = (s) => plain(String(s || '').trim());
        if ((st.rows || []).some((r) => r.id !== id && low(r.name) === low(f.name))) { tell('تم تسجيل اسم هذا العميل من قبل', true); L.q('[data-f="name"]').focus(); return; }
        if (!f.pricing_type) { tell('لم يتم اختيار نوع التسعير', true); return; }
        if (!f.pay_method) { tell('لم يتم اختيار طريقة الدفع', true); L.q('[data-f="pay_method"]').focus(); return; }
        const lim = numOf(f.credit_limit), fee = numOf(f.fixed_fee);
        if (!(lim >= 0)) { tell('حد الائتمان أرقام بس', true); L.q('[data-f="credit_limit"]').focus(); return; }
        const pcts = ['line_discount', 'extra_discount', 'extra_charge'].map((k) => [k, numOf(f[k])]);
        const badP = pcts.find((x) => !(x[1] >= 0 && x[1] <= 100));
        if (badP) { tell('لا يمكن ادخال نسبة اكبر من 100% (ولا بالسالب)', true); L.q('[data-f="' + badP[0] + '"]').focus(); return; }
        if (!(fee >= 0 && fee <= 10000)) { tell('القيمة المضافة من 0 لـ 10000', true); L.q('[data-f="fixed_fee"]').focus(); return; }
        p = { id, wholesale: true, name: f.name, phones: f.phones, address: f.address, city: f.city, area: f.area, credit_limit: lim,
          pay_method: f.pay_method, sales_rep_id: f.sales_rep_id ? Number(f.sales_rep_id) : null, dist_rep_id: f.dist_rep_id ? Number(f.dist_rep_id) : null };
        // نوع التسعير والخصومات والضريبة بتتبعت دايمًا: عند الصيدلي مقفولة على قيمتها، والدفتر بيرفض أي تغيير فيها من غير المالك والمدير
        Object.assign(p, { pricing_type: Number(f.pricing_type), line_discount: pcts[0][1], extra_discount: pcts[1][1], extra_charge: pcts[2][1], fixed_fee: fee,
          tax_enabled: !!f.tax_enabled, prefer_last_price: !!f.prefer_last_price });
      } else if (pat) {
        // فارما فلاي: «يوجد عميل مسجل بنفس الأسم من قبل يجب ادخال اسم اخر» (والدفتر بيتأكد تاني)
        const low = (s) => plain(String(s || '').trim());
        if ((st.rows || []).some((r) => r.id !== id && low(r.name) === low(f.name))) { tell('يوجد عميل مسجل بنفس الأسم من قبل يجب ادخال اسم اخر', true); L.q('[data-f="name"]').focus(); return; }
        const by = ascii(f.birth_year).trim();
        if (by && (!/^\d{4}$/.test(by) || Number(by) < 1900 || Number(by) > new Date().getFullYear())) { tell('سنة الميلاد مش مظبوطة (4 أرقام زي 1980)', true); L.q('[data-f="birth_year"]').focus(); return; }
        p = { id, patient: true, name: f.name, phones: f.phones, title: f.title, birth_year: by, nationality: f.nationality, address: f.address, city: f.city, cash_ok: !!f.cash_ok };
      } else if (hd) {
        const disc = numOf(f.discount_pct);
        if (!(disc >= 0)) { tell('الخصم أرقام بس', true); L.q('[data-f="discount_pct"]').focus(); return; }
        if (disc > 100) { tell('لا يمكن ادخال نسبة خصم اكبر من 100%', true); L.q('[data-f="discount_pct"]').focus(); return; }
        // فارما فلاي: «يجب ادخال رقم تليفون لهذا الحساب»، وأجزاء العنوان الناقصة بيتسأل عنها (لو مفيش «العنوان» المكتوب)
        if (!f.phones.length) { tell('يجب ادخال رقم تليفون لهذا الحساب', true); pin.focus(); return; }
        const miss = [['building', 'رقم المبنى'], ['street', 'اسم الشارع'], ['area', 'اسم الحى (المنطقة)'], ['floor', 'رقم الطابق'], ['flat', 'رقم الشقة']].filter((x) => !f[x[0]]);
        if (!hdOk && !f.address && miss.length) { askCard('لم تدخل ' + miss.map((x) => x[1]).join(' و') + '، هل تود الحفظ؟', () => { hdOk = true; save(); }); return; }
        // حد الأجل وشروط التعاقد مش في كارت التوصيل: الدفتر بيسيبهم زي ما هما
        p = { id, delivery: true, name: f.name, phones: f.phones, title: f.title, building: f.building, street: f.street, area: f.area,
          floor: f.floor, flat: f.flat, address: f.address, cash_ok: !!f.cash_ok };
        if (manager()) p.discount_pct = disc;
      } else {
        const lim = numOf(f.credit_limit), max = numOf(f.max_ticket), disc = numOf(f.discount_pct);
        if (!(lim >= 0) || !(max >= 0)) { tell('الحدود أرقام بس', true); return; }
        if (!(disc >= 0)) { tell('نسبة الخصم أرقام بس', true); return; }
        if (disc > 100) { tell('لا يمكن ادخال نسبة خصم اكبر من 100%', true); return; }
        // عميل آجل تاني بنفس الاسم: بيتسأل (باقي الكروت بترفض)، عشان الحساب مايتقسمش على كارتين من غير ما ياخد باله
        const same = (s) => plain(String(s || '').trim()), dup = !dupOk && (st.rows || []).find((r) => r.id !== id && same(r.name) === same(f.name));
        if (dup) { askCard('فيه عميل بنفس الاسم: «' + dup.name + '» كود ' + (dup.code || dup.id) + (dup.active === false ? ' (محذوف)' : '') + '. تحفظ ده كمان؟', () => { dupOk = true; save(); }); return; }
        p = { id, name: f.name, phones: f.phones, area: f.area, address: f.address, terms: f.terms, credit_limit: lim, max_ticket: max, subs: !!f.has_subs };
        if (manager()) {
          // نسبة التحمل والدمغة: أرقام في حدودها، وللمالك والمدير بس (غير كده الدفتر بيسيبهم زي ما هما)
          const pb = numOf(f.pay_before), pa = numOf(f.pay_after), fee = numOf(f.fixed_fee);
          if (!(pb >= 0 && pb <= 100) || !(pa >= 0 && pa <= 100)) { tell('نسبة التحمل من 0 لـ 100%', true); L.q(!(pb >= 0 && pb <= 100) ? '[data-f="pay_before"]' : '[data-f="pay_after"]').focus(); return; }
          if (!(fee >= 0 && fee <= 10000)) { tell('القيمة الثابتة لكل مبيعة من 0 لـ 10000', true); L.q('[data-f="fixed_fee"]').focus(); return; }
          Object.assign(p, { discount_pct: disc, pay_before: pb, pay_after: pa, fixed_fee: fee, pay_variable: !!f.pay_variable });
        }
      }
      saving = true; tell('بيتحفظ…');
      rpc(sup ? 'save_supplier' : 'save_customer', { p }).then((r) => {
        close(L);
        if (id == null) { st.tab = 'on'; markTab(); $q('#cdQ').value = ''; }
        return load(r.id).then(() => say('«' + r.name + '» اتحفظ' + (r.warn ? '. تنبيه: ' + r.warn : '')));
      }).catch((e) => { saving = false; if (e.message !== '401') tell(e.message, true); });
    };
    L.el.addEventListener('click', (e) => {
      const d = e.target.closest('[data-delphone]');
      if (d) { delPhone(Number(d.getAttribute('data-delphone'))); return; }
      if (e.target.closest('[data-addphone]')) addPhone();
      else if (e.target.closest('[data-save]')) save();
      else if (e.target.closest('[data-subsopen]')) openSubs({ id, name: c.name });
      else if (e.target.closest('[data-x]')) exit();
    });
    L.el.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches('input[inputmode="decimal"]')) e.target.select(); });
    L.esc = exit;
    L.key = (e) => {
      const a = document.activeElement;
      if (e.key === 'F10') { save(); return true; }
      if (e.key === 'F2') { addPhone(); return true; }
      if (e.key === 'Delete' && a && a.hasAttribute && a.hasAttribute('data-ph')) { delPhone(Number(a.getAttribute('data-ph'))); return true; }
      if (e.key === 'Enter') {
        if (a === pin) { addPhone(); return true; }
        if (a && (a.tagName === 'BUTTON' || a.tagName === 'TEXTAREA')) return false;
        const boxes = Array.prototype.filter.call(L.el.querySelectorAll('input[data-f], textarea[data-f], .cd-phonein'), (x) => !x.disabled);
        const i = boxes.indexOf(a);
        if (i >= 0 && boxes[i + 1]) { boxes[i + 1].focus(); if (boxes[i + 1].select) boxes[i + 1].select(); } else L.q('[data-save]').focus();
        return true;
      }
      return false;
    };
    const name = L.q('[data-f="name"]');
    name.focus(); name.select();
  }

  // ------------------------------------------------------------------ «عملاء تابعون» (فارما فلاي CreditCustomerSubs: رقم واسم العامل)
  // القايمة + مبيعات كل موظف (عدد، قيمة، آخر شرا)، ولمستنا: الموظفين المكتوبين على فواتير العميل ومش في القايمة بيبانوا ويتضافوا بدوسة
  function openSubs(c) {
    if (st.layers.some((x) => x.name === 'subs')) return;
    const ok = canEdit();
    const L = layer('subs', head('عملاء تابعون') + '<p class="cd-who" dir="auto">' + esc(c.name) + '</p>' +
      '<div class="cd-gridwrap cd-subgrid"><table class="cd-grid"><thead><tr><th>رقم الموظف</th><th>اسم الموظف</th><th class="num">عدد الفواتير</th><th class="num">المبيعات</th><th>آخر شرا</th><th></th></tr></thead>' +
        '<tbody class="cd-subrows"></tbody></table></div>' +
      '<div class="it-row cd-subadd">' + field('رقم الموظف', 'sub_no', '', 'dir="ltr" maxlength="30"', 'cd-code') +
        '<div class="mic-row it-grow">' + field('اسم الموظف', 'sub_name', '', 'dir="auto" maxlength="60"', 'it-grow') + M.mic('.cd-layer[data-layer="subs"] input[data-f="sub_name"]', 'قول اسم الموظف') + '</div>' +
        '<button type="button" class="it-btn" data-subsave' + (ok ? '' : ' disabled') + '>اضافة</button></div>' +
      '<p class="it-msg cd-submsg" role="status"></p>' +
      '<div class="it-bottom"><span class="it-sp"></span><button type="button" class="it-btn it-soft" data-x>خروج</button></div>', true);
    const no = L.q('[data-f="sub_no"]'), nm = L.q('[data-f="sub_name"]'), btn = L.q('[data-subsave]');
    let rows = [], edit = null;
    const tell = (t, bad) => { const m = L.q('.cd-submsg'); m.textContent = t || ''; m.className = 'it-msg cd-submsg' + (bad ? ' ag-err' : ''); };
    const draw = () => {
      L.q('.cd-subrows').innerHTML = rows.length ? rows.map((x, i) => '<tr data-r="' + i + '" class="' + (x.active === false ? 'cd-off' : '') + (edit === x ? ' sel' : '') + '">' +
        '<td dir="ltr">' + esc(x.no || '') + '</td><td><span dir="auto">' + esc(x.name) + '</span>' + (x.id ? (x.active === false ? ' <small>(محذوف)</small>' : '') : ' <small>(مكتوب على الفواتير)</small>') + '</td>' +
        '<td class="num">' + Number(x.sales_n || 0) + '</td><td class="num">' + (x.total == null ? '—' : money(x.total)) + '</td>' +
        '<td dir="ltr">' + (x.last_at ? esc(day(isoDay(new Date(x.last_at)))) : '') + '</td><td class="cd-subact">' +
        (!ok ? '' : x.id ? (x.active === false ? '<button type="button" class="it-btn it-soft" data-on="' + i + '">رجوع</button>'
          : '<button type="button" class="it-btn it-soft" data-ed="' + i + '">تعديل</button><button type="button" class="it-btn it-soft" data-off="' + i + '">حذف</button>')
          : '<button type="button" class="it-btn it-soft" data-add="' + i + '">اضافة للقايمة</button>') + '</td></tr>').join('')
        : '<tr><td colspan="6" class="ag-muted">مفيش موظفين للعميل ده لسه: اكتب الرقم والاسم واضغط «اضافة»</td></tr>';
    };
    const load = () => rpc('customer_subs_list', { p_customer: c.id }).then((r) => { rows = (r && r.rows) || []; draw(); });
    const reset = () => { edit = null; no.value = ''; nm.value = ''; btn.textContent = 'اضافة'; draw(); no.focus(); };
    const put = (body, done) => rpc('save_customer_sub', { p: body }).then((r) => load().then(() => { tell(done(r)); reset(); })).catch((e) => { if (e.message !== '401') tell(e.message, true); });
    const save = () => {
      if (!ok) return;
      const n = nm.value.trim(), x = ascii(no.value).trim();
      if (!n) { tell('اكتب اسم الموظف', true); nm.focus(); return; }
      put(edit ? { id: edit.id, no: x, name: n } : { customer_id: c.id, no: x, name: n }, (r) => '«' + r.name + '» اتحفظ');
    };
    L.el.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-x]')) { close(L); return; }
      if (t.closest('[data-subsave]')) { save(); return; }
      const ed = t.closest('[data-ed]'), of = t.closest('[data-off]'), on = t.closest('[data-on]'), ad = t.closest('[data-add]');
      if (ed) { edit = rows[Number(ed.getAttribute('data-ed'))]; no.value = edit.no || ''; nm.value = edit.name; btn.textContent = 'حفظ التعديل'; draw(); nm.focus(); nm.select(); }
      else if (of) { const x = rows[Number(of.getAttribute('data-off'))]; put({ id: x.id, active: false }, () => '«' + x.name + '» اتحذف (تقدر ترجّعه)'); }
      else if (on) { const x = rows[Number(on.getAttribute('data-on'))]; put({ id: x.id, active: true }, () => '«' + x.name + '» رجع'); }
      else if (ad) { const x = rows[Number(ad.getAttribute('data-add'))]; put({ customer_id: c.id, no: x.no || '', name: x.name }, () => '«' + x.name + '» اتضاف للقايمة'); }
    });
    L.esc = () => { if (edit) reset(); else close(L); };
    L.key = (e) => {
      if (e.key !== 'Enter') return false;
      const a = document.activeElement;
      if (a === no) { nm.focus(); nm.select(); return true; }
      if (a === nm) { save(); return true; }
      return false;
    };
    load().then(() => no.focus()).catch(fail);
  }

  // ------------------------------------------------------------------ «جدولة المديونية» (فارما فلاي CreditCustomerInstallments + «بيانات قسط»)
  // الجدول بتاريخ الاستحقاق والقيمة والحالة، ولوحة المديونية و«مجموع الاقساط». لمستنا: «من غير جدولة»، المتأخر بالأيام، «اتحصل» بدوسة، و«تقسيط تلقائي»
  const isoOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const addMonths = (iso, n) => { const p = String(iso).split('-').map(Number), d = new Date(p[0], p[1] - 1 + n, 1), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(p[2], last)); return isoOf(d); };
  function openSchedule(c) {
    if (st.layers.some((x) => x.name === 'sched')) return;
    const L = layer('sched', head('جدولة المديونية') + '<p class="cd-who" dir="auto"></p>' +
      '<div class="cd-two cd-sched"><div><div class="cd-gridwrap cd-schgrid"><table class="cd-grid"><thead><tr><th>م</th><th>تاريخ الاستحقاق</th><th class="num">القيمة</th><th>الحالة</th></tr></thead>' +
        '<tbody class="cd-schrows"></tbody></table></div></div>' +
        '<div><dl class="cd-money cd-schmoney"></dl></div></div>' +
      '<p class="it-msg cd-schmsg" role="status"></p><div class="cd-schask"></div>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-s="add">اضافة <kbd>Ins</kbd></button><button type="button" class="it-btn" data-s="edit">تعديل</button>' +
        '<button type="button" class="it-btn" data-s="del">حذف <kbd>Del</kbd></button><button type="button" class="it-btn" data-s="paid">اتحصل</button>' +
        '<button type="button" class="it-btn" data-s="split">تقسيط تلقائي</button><button type="button" class="it-btn" data-s="print">طباعة</button>' +
        '<span class="it-sp"></span><button type="button" class="it-btn it-soft" data-x>خروج</button></div>', true);
    let d = null, sel = -1;
    const tell = (t, bad) => { const m = L.q('.cd-schmsg'); m.textContent = t || ''; m.className = 'it-msg cd-schmsg' + (bad ? ' ag-err' : ''); };
    const state = (x) => (x.collected ? 'اتحصل' + (x.paid_on ? ' يوم ' + day(x.paid_on) : '')
      : x.late_days ? 'متأخر ' + x.late_days + ' يوم' : x.due_on === d.today ? 'النهارده' : 'لسه');
    const cur = () => (d && sel >= 0 ? d.rows[sel] : null);
    const draw = () => {
      L.q('.cd-who').textContent = d.name + ' · كود ' + d.code;
      L.q('.cd-schrows').innerHTML = d.rows.length ? d.rows.map((x, i) => '<tr data-i="' + i + '" class="' + (i === sel ? 'sel' : '') + (x.collected ? ' cd-off' : x.late_days ? ' cd-late' : '') + '">' +
        '<td>' + (i + 1) + '</td><td dir="ltr">' + esc(day(x.due_on)) + '</td><td class="num">' + money(x.amount) + '</td><td>' + esc(state(x)) + '</td></tr>').join('')
        : '<tr><td colspan="4" class="ag-muted">مفيش أقساط للعميل ده: «اضافة» قسط قسط، أو «تقسيط تلقائي»</td></tr>';
      const late = d.rows.filter((x) => !x.collected && x.late_days).reduce((a, x) => a + Number(x.amount), 0);
      L.q('.cd-schmoney').innerHTML = '<dt>مبيعات غير مسددة</dt><dd dir="ltr">' + money(d.unsettled) + '</dd><dt>رصيد بالحساب</dt><dd dir="ltr">' + money(d.account) + '</dd>' +
        '<dt class="debt">صافى المديونية</dt><dd class="debt" data-m="balance" dir="ltr">' + money(d.balance) + '</dd>' +
        '<dt>مجموع الاقساط</dt><dd data-m="total" dir="ltr">' + money(d.total) + '</dd>' +
        (Number(d.collected_total) ? '<dt>اتحصل منها</dt><dd dir="ltr">' + money(d.collected_total) + '</dd>' : '') +
        '<dt>متأخر</dt><dd data-m="late" dir="ltr" class="' + (late ? 'cd-latev' : '') + '">' + money(late) + '</dd>' +
        '<dt>من غير جدولة</dt><dd data-m="unscheduled" dir="ltr">' + money(d.unscheduled) + '</dd>';
      ['add', 'edit', 'del', 'paid', 'split'].forEach((k) => { L.q('[data-s="' + k + '"]').disabled = !d.can_edit || ((k === 'edit' || k === 'del' || k === 'paid') && !cur()); });
      const x = cur();
      L.q('[data-s="paid"]').textContent = x && x.collected ? 'رجّعه لسه' : 'اتحصل';
      const tr = L.q('.cd-schrows tr.sel'); if (tr && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' });
    };
    const load = (keep) => rpc('customer_schedule', { p_customer: c.id }).then((r) => {
      d = r;
      const at = keep == null ? -1 : d.rows.findIndex((x) => x.id === keep);
      sel = at >= 0 ? at : d.rows.length ? Math.max(0, d.rows.findIndex((x) => !x.collected)) : -1;
      draw();
    });
    const ask = (text, yes) => {
      const box = L.q('.cd-schask');
      box.innerHTML = '<div class="it-ask"><span>' + esc(text) + '</span><button type="button" class="it-btn" data-yes>نعم</button><button type="button" class="it-btn it-soft" data-no>لا</button></div>';
      box.querySelector('[data-yes]').onclick = () => { box.innerHTML = ''; yes(); };
      box.querySelector('[data-no]').onclick = () => { box.innerHTML = ''; };
      box.querySelector('[data-no]').focus();
    };
    const fail2 = (e) => { if (e.message !== '401') tell(e.message, true); };
    const del = () => { const x = cur(); if (!x || !d.can_edit) return; ask('متأكد من حذف هذا القسط؟ (' + day(x.due_on) + ' · ' + money(x.amount) + ')', () => rpc('delete_installment', { p_id: x.id }).then(() => load()).then(() => tell('القسط اتحذف')).catch(fail2)); };
    const paid = () => { const x = cur(); if (!x || !d.can_edit) return; rpc('save_installment', { p: { id: x.id, collected: !x.collected } }).then((r) => load(r.id).then(() => tell(r.collected ? 'القسط اتعلّم «اتحصل»' : 'القسط رجع «لسه»'))).catch(fail2); };
    // «بيانات قسط»: التاريخ والقيمة (ولمستنا: اتحصل ويوم إيه)
    const one = (x) => {
      if (!d.can_edit || st.layers.some((y) => y.name === 'inst')) return;
      const next = d.rows.length ? addMonths(d.rows[d.rows.length - 1].due_on, 1) : addMonths(d.today, 1);
      const I = layer('inst', head('بيانات قسط') + '<p class="cd-who" dir="auto">' + esc(d.name) + '</p>' +
        '<div class="it-row"><label class="it-f it-grow">تاريخ الاستحقاق<input type="date" data-f="due_on" value="' + esc(x ? x.due_on : next) + '"></label>' +
        field('القيمة', 'amount', x ? Number(x.amount).toFixed(2) : (Number(d.unscheduled) ? Number(d.unscheduled).toFixed(2) : ''), 'inputmode="decimal" dir="ltr"', 'it-grow') + '</div>' +
        (x ? '<div class="it-row"><label class="fl-check"><input type="checkbox" data-col' + (x.collected ? ' checked' : '') + '> اتحصل</label>' +
          '<label class="it-f">يوم التحصيل<input type="date" data-f="paid_on" value="' + esc(x.paid_on || d.today) + '"></label></div>' : '') +
        '<p class="it-msg cd-instmsg" role="status"></p>' +
        '<div class="it-bottom"><button type="button" class="it-btn" data-save>حفظ <kbd>[F10]</kbd></button><span class="it-sp"></span><button type="button" class="it-btn it-soft" data-x>خروج</button></div>', false);
      const say2 = (t) => { const m = I.q('.cd-instmsg'); m.textContent = t; m.className = 'it-msg cd-instmsg ag-err'; };
      let saving = false;   // دوستين F10 ورا بعض كانوا بيحفظوا قسطين
      const save = () => {
        if (saving) return;
        const due = I.q('[data-f="due_on"]').value, amt = numOf(I.q('[data-f="amount"]').value);
        if (!due) { say2('اكتب تاريخ الاستحقاق'); I.q('[data-f="due_on"]').focus(); return; }
        if (!(amt > 0)) { say2('قيمة القسط لازم أكبر من صفر'); I.q('[data-f="amount"]').focus(); return; }
        const body = { due_on: due, amount: Math.round(amt * 100) / 100 };
        if (x) { body.id = x.id; const cb = I.q('[data-col]'); body.collected = cb.checked; if (cb.checked) body.paid_on = I.q('[data-f="paid_on"]').value || ''; } else body.customer_id = c.id;
        saving = true;
        rpc('save_installment', { p: body }).then((r) => { close(I); return load(r.id).then(() => tell('القسط اتحفظ: ' + day(r.due_on) + ' · ' + money(r.amount))); })
          .catch((e) => { saving = false; if (e.message !== '401') say2(e.message); });
      };
      I.el.addEventListener('click', (e) => { if (e.target.closest('[data-save]')) save(); else if (e.target.closest('[data-x]')) close(I); });
      I.key = (e) => {
        if (e.key === 'F10') { save(); return true; }
        if (e.key !== 'Enter') return false;
        const a = document.activeElement;
        if (a && a.matches && a.matches('[data-f="due_on"]')) { I.q('[data-f="amount"]').focus(); I.q('[data-f="amount"]').select(); return true; }
        if (a && a.matches && a.matches('[data-f="amount"]')) { save(); return true; }
        return false;
      };
      I.q('[data-f="due_on"]').focus();
    };
    // «تقسيط تلقائي»: القيمة (اللي من غير جدولة) على عدد أقساط، كل شهر / أسبوعين / أسبوع، وبيبان قبل الحفظ
    const split = () => {
      if (!d.can_edit || st.layers.some((y) => y.name === 'split')) return;
      const S = layer('split', head('تقسيط تلقائي') + '<p class="cd-who" dir="auto">' + esc(d.name) + '</p>' +
        '<div class="it-row">' + field('القيمة', 'total', Number(d.unscheduled) ? Number(d.unscheduled).toFixed(2) : '', 'inputmode="decimal" dir="ltr"', 'it-grow') +
          field('عدد الأقساط', 'count', '3', 'inputmode="numeric" dir="ltr"', 'it-grow') + '</div>' +
        '<div class="it-row"><label class="it-f it-grow">أول قسط<input type="date" data-f="first_due" value="' + esc(addMonths(d.today, 1)) + '"></label>' +
          '<label class="it-f it-grow">كل<select data-f="every"><option value="month">شهر</option><option value="2weeks">أسبوعين</option><option value="week">أسبوع</option></select></label></div>' +
        '<div class="cd-gridwrap cd-splitgrid"><table class="cd-grid"><thead><tr><th>م</th><th>تاريخ الاستحقاق</th><th class="num">القيمة</th></tr></thead><tbody class="cd-splitrows"></tbody></table></div>' +
        '<p class="it-msg cd-splitmsg" role="status"></p>' +
        '<div class="it-bottom"><button type="button" class="it-btn" data-save>حفظ الأقساط <kbd>[F10]</kbd></button><span class="it-sp"></span><button type="button" class="it-btn it-soft" data-x>خروج</button></div>', false);
      const v = (k) => S.q('[data-f="' + k + '"]').value;
      const say3 = (t, bad) => { const m = S.q('.cd-splitmsg'); m.textContent = t || ''; m.className = 'it-msg cd-splitmsg' + (bad ? ' ag-err' : ''); };
      const body = () => ({ customer_id: c.id, total: numOf(v('total')) || '', count: Number(ascii(v('count'))) || 0, first_due: v('first_due'), every: v('every') });
      let seq = 0, timer = 0, ready = false, saving = false;
      const preview = () => {
        const t = ++seq; ready = false;
        rpc('split_installments', { p: Object.assign(body(), { preview: true }) }).then((r) => {
          if (t !== seq) return;
          S.q('.cd-splitrows').innerHTML = r.rows.map((x, i) => '<tr><td>' + (i + 1) + '</td><td dir="ltr">' + esc(day(x.due_on)) + '</td><td class="num">' + money(x.amount) + '</td></tr>').join('');
          say3(r.n + ' قسط · المجموع ' + money(r.total)); ready = true;
        }).catch((e) => { if (t === seq) { S.q('.cd-splitrows').innerHTML = ''; say3(e.message, true); } });
      };
      const later = () => { clearTimeout(timer); timer = setTimeout(preview, 250); };
      S.el.addEventListener('input', later); S.el.addEventListener('change', later);
      const save = () => {
        if (saving) return;
        if (!ready) { preview(); return; }
        saving = true;   // لحد ما الدفتر يرد: دوسة تانية ماتحفظش الأقساط مرتين
        rpc('split_installments', { p: body() }).then((r) => { close(S); return load().then(() => tell(r.n + ' قسط اتحفظوا · المجموع ' + money(r.total))); })
          .catch((e) => { saving = false; if (e.message !== '401') say3(e.message, true); });
      };
      S.el.addEventListener('click', (e) => { if (e.target.closest('[data-save]')) save(); else if (e.target.closest('[data-x]')) close(S); });
      S.key = (e) => { if (e.key === 'F10') { save(); return true; } return false; };
      S.el.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches('input[inputmode]')) e.target.select(); });
      preview();
      S.q('[data-f="total"]').focus();
    };
    const print = () => {
      document.body.classList.add('cd-printing'); L.el.classList.add('cd-print');
      try { window.print(); } finally { document.body.classList.remove('cd-printing'); L.el.classList.remove('cd-print'); }
    };
    L.el.addEventListener('click', (e) => {
      if (e.target.closest('[data-x]')) { close(L); return; }
      const tr = e.target.closest('.cd-schrows tr[data-i]');
      if (tr) { sel = Number(tr.getAttribute('data-i')); draw(); return; }
      const b = e.target.closest('[data-s]');
      if (!b || b.disabled || !d) return;
      const k = b.getAttribute('data-s');
      if (k === 'add') one(null); else if (k === 'edit') { if (cur()) one(cur()); } else if (k === 'del') del(); else if (k === 'paid') paid(); else if (k === 'split') split(); else print();
    });
    L.el.addEventListener('dblclick', (e) => { const tr = e.target.closest('.cd-schrows tr[data-i]'); if (tr && d && d.can_edit) one(d.rows[Number(tr.getAttribute('data-i'))]); });
    L.key = (e) => {
      if (!d) return false;
      const a = document.activeElement;
      if (a && a.closest && a.closest('.cd-schask')) return false;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (d.rows.length) { sel = Math.max(0, Math.min(d.rows.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1))); draw(); } return true; }
      if (e.key === 'Insert') { one(null); return true; }
      if (e.key === 'Delete') { del(); return true; }
      if (e.key === 'Enter' && !(a && a.tagName === 'BUTTON')) { if (cur() && d.can_edit) one(cur()); return true; }
      return false;
    };
    load().then(() => { tell(d.can_edit ? '' : 'الجدولة للعرض: التعديل للمالك والمدير'); L.q('[data-x]').focus(); }).catch((e) => { close(L); fail(e); });
  }
  // «اقساط مستحقة على العملاء حتى تاريخ» (كل العملاء من القايمة، أو عميل واحد من «خيارات عميل»): بالتليفون وأيام التأخير (لمستنا)
  function openDue(c) {
    const to = isoOf(new Date());
    const title = (t) => (c ? 'اقساط مستحقة على العميل ' + c.name : 'اقساط مستحقة على العملاء') + ' حتى تاريخ ' + day(t);
    const get = (t) => rpc('installments_due', { p: c ? { to: t, customer_id: c.id } : { to: t } });
    say('بحمّل التقرير…');
    get(to).then((r) => {
      if (!mine()) return;
      say('');
      const L = report({ name: 'instdue', title: title(r.to), file: 'اقساط مستحقة ' + r.to, rows: r.rows, n: r.n,
        top: '<div class="cd-st"><div class="cd-dates"><label>حتى تاريخ<input type="date" class="cd-to" value="' + esc(r.to) + '"></label></div></div>',
        cols: [{ h: 'كود العميل', v: (x) => x.code, ltr: true }, { h: 'اسم العميل', v: (x) => x.name + (x.phone ? ' ' + x.phone : '') },
          { h: 'تاريخ الاستحقاق', v: (x) => day(x.due_on), ltr: true }, { h: 'القيمة', v: (x) => x.amount, money: true },
          { h: 'متأخر (يوم)', v: (x) => (x.late_days ? x.late_days : ''), ltr: true }] });
      const box = L.q('.cd-to');
      box.addEventListener('change', () => {
        if (!box.value) return;
        get(box.value).then((x) => { L.q('.it-cardbar b').textContent = title(x.to); L.set(x.rows, x.n); }).catch(fail);
      });
      box.focus();
    }).catch(fail);
  }

  // ------------------------------------------------------------------ «خيارات مورد»
  function openOptions() {
    const r = need();
    if (!r) return;
    rpc('supplier_card', { p_id: r.id }).then((c) => {
      if (!mine() || st.layers.length || !c) return;
      const m = c.money;
      const L = layer('options', head('خيارات مورد') + '<p class="cd-who" dir="auto">' + esc(c.name) + '</p>' +
        '<div class="cd-two cd-opts"><div class="cd-optbtns">' +
          '<button type="button" class="it-btn" data-opt="pay"' + (manager() && window.AgzaScreens.paysupplier ? '' : ' disabled') + '>سداد مشتريات</button>' +
          '<button type="button" class="it-btn" data-opt="payments"' + (manager() ? '' : ' disabled') + '>تقرير المدفوعات لهذا المورد</button>' +
          '<button type="button" class="it-btn" data-opt="items">الأصناف المسجلة لهذا المورد</button>' +
          '<button type="button" class="it-btn" data-opt="discounts">تقرير بالخصومات الممنوحة</button>' +
          '<button type="button" class="it-btn it-soft" data-x>خروج</button></div>' +
        '<div><div class="cd-label">ارقام التليفونات</div><ul class="cd-tels">' + (c.phones || []).map((p) => '<li dir="ltr">' + esc(p) + '</li>').join('') + '</ul>' +
          '<div class="cd-label">المديونية</div>' + (m
            ? '<dl class="cd-money"><dt>مشتريات غير مسددة</dt><dd data-m="unsettled" dir="ltr">' + money(m.unsettled) + '</dd>' +
              '<dt>رصيد بالحساب</dt><dd data-m="account" dir="ltr">' + money(m.account) + '</dd>' +
              '<dt class="debt">المديونية</dt><dd class="debt" data-m="balance" dir="ltr">' + money(m.balance) + '</dd></dl>'
            : '<p class="ag-muted">المديونية للمالك أو المدير.</p>') + '</div></div>', false);
      L.el.addEventListener('click', (e) => {
        if (e.target.closest('[data-x]')) { close(L); return; }
        const o = e.target.closest('[data-opt]');
        if (!o) return;
        const what = o.getAttribute('data-opt');
        if (what === 'pay') { ui.open('paysupplier', { supplier: { id: r.id, name: c.name } }); return; }   // شاشة «سداد مشتريات» والمورد مختار
        if (what === 'payments') payments(c); else if (what === 'items') items(c); else discounts(c);
      });
      L.q('[data-opt="items"]').focus();
    }).catch(fail);
  }

  // ------------------------------------------------------------------ التقارير: جدول بعمود إجمالي، اكسل وطباعة
  // cols: [{ h, v: (row) => قيمة، money: صح للمبالغ (بتتجمع في «الاجمالى») }]
  function report(o) {
    const cell = (c, r) => { const v = c.v(r); return c.money ? (v === '' || v == null ? '' : money(v)) : String(v == null ? '' : v); };
    const rq = 'rq' + (rqNo += 1);
    const L = layer(o.name, head(esc(o.title)) +
      (o.top || '') +
      '<div class="cd-rbar"><input class="cd-rq" data-rq="' + rq + '" type="search" placeholder="ابحث في التقرير" dir="auto" autocomplete="off">' + M.mic('.cd-rq[data-rq="' + rq + '"]', 'قول اللي بتدوّر عليه') + '<output class="cd-rn"></output></div>' +
      '<div class="cd-rwrap"><table class="cd-rtable"><thead><tr>' + o.cols.map((c) => '<th' + (c.money ? ' class="num"' : '') + '>' + c.h + '</th>').join('') + '</tr></thead><tbody></tbody></table></div>' +
      '<p class="cd-rtotal" role="status"></p>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-r="total">الاجمالى</button><button type="button" class="it-btn" data-r="csv">تحويل الى اكسل</button>' +
      '<button type="button" class="it-btn" data-r="print">طباعة</button><span class="it-sp"></span><button type="button" class="it-btn it-soft" data-x>خروج</button></div>', true);
    let rows = o.rows, shown = rows;
    const draw = () => {
      const words = plain(L.q('.cd-rq').value).split(/\s+/).filter(Boolean);
      shown = words.length ? rows.filter((r) => { const hay = plain(o.cols.map((c) => cell(c, r)).join(' ')); return words.every((w) => hay.indexOf(w) >= 0); }) : rows;
      L.q('tbody').innerHTML = shown.map((r) => '<tr>' + o.cols.map((c) => '<td' + (c.money || c.ltr ? ' dir="ltr"' : ' dir="auto"') + (c.money ? ' class="num"' : '') + '>' + esc(cell(c, r)) + '</td>').join('') + '</tr>').join('') ||
        '<tr><td colspan="' + o.cols.length + '" class="ag-muted">مفيش بيانات</td></tr>';
      L.q('.cd-rn').textContent = 'Showing ' + shown.length + ' out of ' + (o.n == null ? rows.length : o.n);
      L.q('.cd-rtotal').textContent = '';
    };
    const total = () => {
      const t = o.cols.filter((c) => c.money && !c.noTotal).map((c) => c.h + ': ' + money(shown.reduce((s, r) => s + (Number(c.v(r)) || 0), 0)));
      L.q('.cd-rtotal').textContent = t.length ? t.join(' · ') : 'عدد السطور: ' + shown.length;
    };
    const csv = () => {
      const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
      const text = '\uFEFF' + [o.cols.map((c) => q(c.h)).join(',')].concat(shown.map((r) => o.cols.map((c) => q(c.money ? (c.v(r) === '' || c.v(r) == null ? '' : Number(c.v(r)).toFixed(2)) : cell(c, r))).join(','))).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
      a.download = o.file + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    };
    const print = () => {
      document.body.classList.add('cd-printing');
      L.el.classList.add('cd-print');
      try { window.print(); } finally { document.body.classList.remove('cd-printing'); L.el.classList.remove('cd-print'); }
    };
    L.q('.cd-rq').addEventListener('input', draw);
    L.el.addEventListener('click', (e) => {
      if (e.target.closest('[data-x]')) { close(L); return; }
      const b = e.target.closest('[data-r]');
      if (!b) return;
      const w = b.getAttribute('data-r');
      if (w === 'total') total(); else if (w === 'csv') csv(); else print();
    });
    L.set = (r, n) => { rows = r; o.n = n; draw(); };
    L.print = print;
    draw();
    if (!o.top) L.q('.cd-rq').focus();
    return L;
  }
  const today = () => { const d = new Date(), p = (n) => (n < 10 ? '0' : '') + n; return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear(); };
  function payments(c) {
    rpc('supplier_payments', { p_id: c.id }).then((r) => {
      if (!mine()) return;
      report({ name: 'payments', title: 'تقرير المدفوعات: ' + c.name, file: 'مدفوعات ' + c.code, rows: r.rows, n: r.n, cols: [
        { h: 'التاريخ', v: (x) => day(x.at), ltr: true }, { h: 'المبلغ', v: (x) => x.amount, money: true }, { h: 'من حساب', v: (x) => x.account || '' },
        { h: 'رقم الإيصال', v: (x) => x.receipt_no || '', ltr: true }, { h: 'ملاحظة', v: (x) => x.note || '' }] });
    }).catch(fail);
  }
  function items(c) {
    rpc('supplier_items', { p_id: c.id }).then((r) => {
      if (!mine()) return;
      const L = report({ name: 'items', title: 'الأصناف المسجلة: ' + c.name, file: 'أصناف ' + c.code, rows: r.rows, n: r.n, cols: [
        { h: 'الكود', v: (x) => x.id, ltr: true }, { h: 'اسم الصنف', v: (x) => x.name_en }, { h: 'سعر البيع', v: (x) => x.public_price, money: true, noTotal: true },
        { h: 'الموجود (علبة)', v: (x) => Math.round(Number(x.units) / Number(x.pack_parts || 1) * 100) / 100, ltr: true }] });
      // أكتر من 500 صنف: البحث بيروح للدفتر
      if (r.n > r.rows.length) {
        let t = 0, seq = 0;
        const box = L.q('.cd-rq');
        box.placeholder = 'أول 500: اكتب جزء من الاسم';
        box.addEventListener('input', () => {
          clearTimeout(t);
          const my = ++seq;
          t = setTimeout(() => rpc('supplier_items', { p_id: c.id, q: box.value.trim() }).then((x) => { if (my === seq) L.set(x.rows, x.n); }).catch(fail), 250);
        });
      }
    }).catch(fail);
  }
  function discounts(c) {
    rpc('supplier_discounts', { p_id: c.id }).then((r) => {
      if (!mine()) return;
      report({ name: 'discounts', title: 'الخصومات الممنوحة (آخر سنة): ' + c.name, file: 'خصومات ' + c.code, rows: r.rows, cols: [
        { h: 'الكود', v: (x) => x.item_id, ltr: true }, { h: 'اسم الصنف', v: (x) => x.name_en }, { h: 'آخر شرا', v: (x) => day(x.day), ltr: true },
        { h: 'سعر البيع', v: (x) => x.price, money: true, noTotal: true }, { h: 'الكمية', v: (x) => Number(x.packs), ltr: true },
        { h: 'البونص', v: (x) => Number(x.bonus) || '', ltr: true }, { h: 'الخصم %', v: (x) => x.disc, ltr: true }] });
    }).catch(fail);
  }

  // ------------------------------------------------------------------ العميل: «المديونية» و«تقرير كل المدينين»
  const TYPES = { opening: 'رصيد أول', sale: 'فاتورة بيع', sale_return: 'مرتجع', payment: 'تحصيل', adjust: 'تعديل' };
  // «مطالبة المبيعات الغير مسددة» (فارما فلاي CustomerMotalba): الفواتير اللي لسه، ورصيد الحساب، وإجمالي المطالبة بالحروف
  function printClaimFor() {
    const r = need();
    if (!r) return;
    const R = window.AgzaReceipt;
    if (!R || !R.printClaim) { say('الطباعة محتاجة تحديث البرنامج', true); return; }
    const L = layer('claim', head('مطالبة العميل: ' + esc(r.name)) + '<div class="cd-st"><div class="cd-dates"><label>للمبيعات الغير مسددة حتى تاريخ<input type="date" class="cd-upto" value="' + isoDay(new Date()) + '"></label></div></div>' +
      '<div class="it-bottom"><button type="button" class="it-btn" data-go>طباعة <kbd dir="ltr">Enter</kbd></button></div>');
    const go = () => { const upto = L.q('.cd-upto').value || isoDay(new Date()); close(L); claimUpTo(r, upto); };
    L.q('[data-x]').addEventListener('click', L.esc);
    L.q('[data-go]').addEventListener('click', go);
    L.key = (e) => { if (e.key !== 'Enter') return false; go(); return true; };
    L.q('.cd-upto').focus();
  }
  // «مديونيات عملاء هذا المندوب» (فارما فلاي): أرصدة عملاء الجملة، لمندوب واحد أو الكل، وبتتطبع
  function repDebts() {
    Promise.all([rpc('wholesale_lists'), rpc('rep_debts', {})]).then(([lists, all]) => {
      if (!mine() || st.layers.length) return;
      const reps = (lists && lists.reps) || [];
      const cols = [{ h: 'المندوب', v: (x) => x.rep || 'من غير مندوب' }, { h: 'العميل', v: (x) => x.name }, { h: 'المنطقة', v: (x) => x.area || '' },
        { h: 'التليفون', v: (x) => x.phone || '', ltr: true }, { h: 'الرصيد', v: (x) => x.balance, money: true }];
      const L = report({ name: 'repdebt', title: 'مديونيات عملاء المندوب', file: 'مديونيات المندوبين', rows: all || [], cols,
        top: '<div class="cd-st"><label>المندوب <select class="cd-rep"><option value="">كل المندوبين</option>' +
          reps.map((e) => '<option value="' + e.id + '">' + esc(e.name) + '</option>').join('') + '</select></label></div>' });
      const last = latest();
      L.q('.cd-rep').addEventListener('change', (e) => last(rpc('rep_debts', e.target.value ? { p_rep: Number(e.target.value) } : {}), (x) => L.set(x || [])));
      L.q('.cd-rq').focus();
    }).catch(fail);
  }
  // الفواتير اللي لسه لحد التاريخ ده، ورصيد الحساب في اليوم ده (من كشف الحساب)
  function claimUpTo(r, upto) {
    const R = window.AgzaReceipt;
    say('بحضّر المطالبة…');
    Promise.all([rpc('customer_unsettled', { p_customer: r.id }), rpc('customer_card', { p_id: r.id }), rpc('firm_head'),
      st.k === 'wholesalecards' ? rpc('wholesale_lists') : null, rpc('customer_statement', { p_id: r.id, p_to: upto })]).then(([u, c, head, lists, s]) => {
      if (!mine()) return;
      say('');
      const card = c || {}, rep = lists && card.sales_rep_id ? (lists.reps || []).find((e) => e.id === card.sales_rep_id) : null;
      const method = lists && card.pay_method ? (lists.pay_methods || []).find((x) => x.code === card.pay_method) : null;
      R.printClaim({ name: r.name, address: card.address || '', area: card.area || '', rep: rep ? rep.name : '', method: method ? method.name : '',
        date: day(upto), balance: s && s.rows ? (s.rows.length ? s.rows[s.rows.length - 1].after : s.opening) : (u && u.balance) || 0,
        rows: ((u && u.rows) || []).filter((x) => String(x.day) <= upto).map((x) => ({ no: x.no, day: x.day, value: x.rest, kind: x.doc_type === 'sale_return' ? 'مرتجع' : 'مبيعات آجلة', memo: x.sub || '' }))
          .filter((x) => Number(x.value) !== 0) }, head);
    }).catch(fail);
  }
  // printNow: «طباعة كشف حساب» من القايمة = كشف الفترة بيتفتح ويطبع على طول (زي فارما فلاي، زرار واحد)
  function openStatement(printNow, stack) {
    const r = need();
    if (!r) return;
    const rows = (s) => [{ day: '', label: 'رصيد قبل الفترة', no: '', amount: null, after: s.opening }].concat(s.rows.map((x) => ({
      day: day(x.day), label: (TYPES[x.type] || x.type) + (x.note ? ' · ' + x.note : ''), no: x.no || '', amount: Number(x.amount), after: x.after })));
    const cols = [
      { h: 'التاريخ', v: (x) => x.day, ltr: true }, { h: 'البيان', v: (x) => x.label }, { h: 'الرقم', v: (x) => x.no, ltr: true },
      { h: 'عليه', v: (x) => (x.amount > 0 ? x.amount : ''), money: true }, { h: 'له', v: (x) => (x.amount < 0 ? -x.amount : ''), money: true },
      { h: 'الرصيد', v: (x) => x.after, money: true, noTotal: true }];
    rpc('customer_statement', { p_id: r.id }).then((s) => {
      if (!mine() || (!stack && st.layers.length)) return;
      const L = report({ name: 'statement', title: 'المديونية: ' + r.name, file: 'كشف حساب ' + r.code, rows: rows(s), cols,
        top: '<div class="cd-st"><span>المديونية دلوقتي</span><b dir="ltr">' + money(s.balance) + '</b>' +
          '<div class="cd-dates"><label>من<input type="date" class="cd-from" value="' + esc(s.from) + '"></label><label>إلى<input type="date" class="cd-to" value="' + esc(s.to) + '"></label></div></div>' });
      const last = latest(), again = () => last(rpc('customer_statement', { p_id: r.id, p_from: L.q('.cd-from').value || null, p_to: L.q('.cd-to').value || null }), (x) => L.set(rows(x)));
      L.q('.cd-from').addEventListener('change', again);
      L.q('.cd-to').addEventListener('change', again);
      L.q('.cd-rq').focus();
      if (printNow) L.print();
    }).catch(fail);
  }
  // ------------------------------------------------------------------ «خيارات عميل آجل» (فارما فلاي CreditCustomerOption)
  // الأزرار بكلام فارما فلاي، و«المديونية» على الجنب زي «خيارات مورد». جدولة المديونية والأقساط والعملاء التابعين: لسه (جداولهم فاضية عندك)
  const isoDay = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const qtyCols = [{ h: 'عبوات', v: (x) => x.packs, ltr: true }, { h: 'وحدات', v: (x) => x.units, ltr: true }];
  function groupByItem(rows) {
    const m = new Map();
    rows.forEach((x) => {
      const g = m.get(x.item_id) || { code: x.code, name: x.name, parts: Number(x.parts) || 1, qty: 0, total: 0 };
      g.qty += Number(x.qty) || 0; g.total += Number(x.total) || 0;
      m.set(x.item_id, g);
    });
    return Array.from(m.values()).map((g) => {
      const packs = Math.trunc(g.qty / g.parts);
      return { code: g.code, name: g.name, parts: g.parts, price: g.qty ? Math.round(g.total / g.qty * g.parts * 100) / 100 : 0, packs, units: Math.round((g.qty - packs * g.parts) * 1000) / 1000, total: Math.round(g.total * 100) / 100 };
    }).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }
  function openCustOptions() {
    const r = need();
    if (!r) return;
    Promise.all([rpc('customer_card', { p_id: r.id }), rpc('customer_money', { p_id: r.id })]).then(([c, m]) => {
      if (!mine() || st.layers.length || !c) return;
      const btn = (k, label, off) => '<button type="button" class="it-btn" data-copt="' + k + '"' + (off ? ' disabled' : '') + '>' + label + '</button>';
      const L = layer('copts', head(st.k === 'wholesalecards' ? 'خيارات عميل جملة' : 'خيارات عميل آجل') + '<p class="cd-who" dir="auto">' + esc(c.name) + '</p>' +
        '<div class="cd-two cd-opts"><div class="cd-optbtns">' +
          btn('sales', 'متابعة المبيعات لهذا العميل', !window.AgzaScreens.salesfollow) + btn('pays', 'متابعة مدفوعات هذا العميل') +
          btn('stmt', 'كشف حساب للعميل') + btn('groupprint', 'طباعة كشف حساب مجمع بالأصناف للمبيعات الغير مسددة') +
          btn('group', 'تقرير مبيعات مجمع بالأصناف للمبيعات الغير مسددة') + btn('lines', 'طباعة الحركة بالأصناف للمبيعات الغير مسددة') +
          btn('profit', 'تقرير الارباح للمبيعات', !manager()) +
          btn('sched', 'جدولة المديونية') + btn('due', 'اقساط مستحقة على العملاء') + btn('subs', 'عملاء تابعون') + btn('xdebt', 'مديونية التبادل', !manager()) +
          '<button type="button" class="it-btn it-soft" data-x>خروج</button></div>' +
        '<div><div class="cd-label">ارقام التليفونات</div><ul class="cd-tels">' + (c.phones || []).map((p) => '<li dir="ltr">' + esc(p) + '</li>').join('') + '</ul>' +
          '<div class="cd-label">المديونية</div>' + (m
            ? '<dl class="cd-money"><dt>مبيعات غير مسددة</dt><dd data-m="unsettled" dir="ltr">' + money(m.unsettled) + '</dd>' +
              '<dt>رصيد بالحساب</dt><dd data-m="account" dir="ltr">' + money(m.account) + '</dd>' +
              '<dt class="debt">المديونية</dt><dd class="debt" data-m="balance" dir="ltr">' + money(m.balance) + '</dd></dl>'
            : '<p class="ag-muted">المديونية للمالك أو المدير.</p>') + '</div></div>', false);
      const who = { id: r.id, name: c.name, code: c.code };
      L.el.addEventListener('click', (e) => {
        if (e.target.closest('[data-x]')) { close(L); return; }
        const o = e.target.closest('[data-copt]');
        if (!o || o.disabled) return;
        const k = o.getAttribute('data-copt');
        if (k === 'sales') ui.open('salesfollow', { customer: { id: who.id, name: who.name } });
        else if (k === 'pays') custPayments(who);
        else if (k === 'stmt') openStatement(false, true);
        else if (k === 'profit') custProfit(who);
        else if (k === 'subs') openSubs(who);
        else if (k === 'sched') openSchedule(who);
        else if (k === 'due') openDue(who);
        else if (k === 'xdebt') custExchangeDebt(who);
        else custUnsettled(who, k);
      });
      L.q('[data-copt="pays"]').focus();
    }).catch(fail);
  }
  // «مديونية التبادل» (فارما فلاي «مديونية عميل تبادل»): عمليات «مبيعات آجلة مع الاستبدال» بتاعة العميل (K في شاشة البيع)، بالمنصرف
  // والمستلم؛ المديونية = المنصرف − المستلم في العملية المفتوحة بس (اللي اتقفلت اتسوّت في «انهاء عملية التبادل»). لوحدها بعيد عن مديونية الآجل
  function custExchangeDebt(c) {
    rpc('customer_exchange_debt', { p_id: c.id }).then((d) => {
      if (!mine() || !d) return;
      report({ name: 'cxdebt', title: 'مديونية عميل تبادل: ' + c.name, file: 'مديونية التبادل ' + c.code, rows: d.ops || [],
        top: '<p class="cd-who">مديونية التبادل: <b dir="ltr">' + money(d.debt) + '</b>' + ((d.ops || []).length ? '' : ' · مفيش عمليات تبادل للعميل ده (K في شاشة البيع ← عميل آجل)') + '</p>',
        cols: [{ h: 'العملية', v: (x) => x.name }, { h: 'الحالة', v: (x) => (x.settled ? 'اتقفلت ' + day(String(x.settled_at || '').slice(0, 10)) : 'مفتوحة') },
          { h: 'المنصرف', v: (x) => x.out_total, money: true, noTotal: true }, { h: 'المستلم', v: (x) => x.in_total, money: true, noTotal: true },
          { h: 'المديونية', v: (x) => (x.settled ? 0 : Math.round((Number(x.out_total) - Number(x.in_total)) * 100) / 100), money: true }] });
    }).catch(fail);
  }
  // «متابعة مدفوعات هذا العميل»: التحصيلات والتعديلات من كشف حسابه، بفترة (افتراضي آخر 90 يوم)
  function custPayments(c) {
    const rows = (s) => (s.rows || []).filter((x) => x.type === 'payment' || x.type === 'adjust')
      .map((x) => ({ day: day(x.day), no: x.no || '', label: (TYPES[x.type] || x.type) + (x.note ? ' · ' + x.note : ''), amount: -Number(x.amount), after: x.after }));
    rpc('customer_statement', { p_id: c.id }).then((s) => {
      if (!mine()) return;
      const L = report({ name: 'cpays', title: 'متابعة مدفوعات: ' + c.name, file: 'مدفوعات ' + c.code, rows: rows(s),
        cols: [{ h: 'التاريخ', v: (x) => x.day, ltr: true }, { h: 'الرقم', v: (x) => x.no, ltr: true }, { h: 'البيان', v: (x) => x.label },
          { h: 'القيمة', v: (x) => x.amount, money: true }, { h: 'الرصيد بعدها', v: (x) => x.after, money: true, noTotal: true }],
        top: '<div class="cd-st"><div class="cd-dates"><label>من<input type="date" class="cd-from" value="' + esc(s.from) + '"></label><label>إلى<input type="date" class="cd-to" value="' + esc(s.to) + '"></label></div></div>' });
      const last = latest(), again = () => last(rpc('customer_statement', { p_id: c.id, p_from: L.q('.cd-from').value || null, p_to: L.q('.cd-to').value || null }), (x) => L.set(rows(x)));
      L.q('.cd-from').addEventListener('change', again);
      L.q('.cd-to').addEventListener('change', again);
      L.q('.cd-rq').focus();
    }).catch(fail);
  }
  // المبيعات الآجلة الغير مسددة بالأصناف: «مجمع بالأصناف» (تقرير، أو كشف بيطبع على طول) و«الحركة بالأصناف» (بتطبع على طول)
  function custUnsettled(c, k) {
    rpc('customer_lines', { p: { customer_id: c.id, unsettled: true } }).then((res) => {
      if (!mine()) return;
      const lines = res.rows || [];
      const more = res.n > lines.length ? ' (آخر ' + lines.length + ' سطر من ' + res.n + ')' : '';
      let L;
      if (k === 'lines') {
        L = report({ name: 'clines', title: 'الحركة بالأصناف للمبيعات الغير مسددة: ' + c.name + more, file: 'حركة الأصناف الغير مسددة ' + c.code, rows: lines,
          cols: [{ h: 'كود البيع', v: (x) => x.no, ltr: true }, { h: 'مبيعات/مرتجعات', v: (x) => x.kind }, { h: 'التاريخ', v: (x) => day(x.day), ltr: true },
            { h: 'كود الصنف', v: (x) => x.code, ltr: true }, { h: 'اسم الصنف', v: (x) => x.name }].concat(qtyCols,
            [{ h: 'السعر', v: (x) => x.price, money: true, noTotal: true }, { h: 'الاجمالى', v: (x) => x.total, money: true }]) });
      } else {
        L = report({ name: 'cgroup', title: (k === 'groupprint' ? 'كشف حساب مجمع بالأصناف للمبيعات الغير مسددة: ' : 'مبيعات مجمع بالأصناف للمبيعات الغير مسددة: ') + c.name + more,
          file: 'مجمع بالأصناف ' + c.code, rows: groupByItem(lines),
          cols: [{ h: 'كود الصنف', v: (x) => x.code, ltr: true }, { h: 'اسم الصنف', v: (x) => x.name }].concat(qtyCols, [{ h: 'الاجمالى', v: (x) => x.total, money: true }]) });
      }
      if (k === 'group') return;
      const R = window.AgzaReceipt;
      if (!R || !R.printStatement) { L.print(); return; }
      // الورقة المطبوعة بشكل قوالب فارما فلاي: المجمع = «كشف حساب»، والحركة = «كشف لحركة المبيعات الغير مسددة و المدفوعات»
      Promise.all([rpc('customer_unsettled', { p_customer: c.id }), rpc('firm_head')]).then(([u, head]) => {
        if (!mine()) return;
        const docs = (u && u.rows) || [], qty = (x) => (x.parts > 1 && x.units ? (x.packs ? x.packs + ' و' : '') + x.units + ' من ' + x.parts : String(x.packs != null ? x.packs : ''));
        if (k === 'lines') {
          const kindOf = (d) => (d.doc_type === 'sale_return' ? 'مرتجعات' : 'مبيعات');
          R.printMoves({ name: c.name, date: today(), balance: (u && u.balance) || 0,
            ops: docs.map((d) => ({ day: d.day, label: (d.doc_type === 'sale_return' ? 'مرتجع رقم ' : 'فاتورة بيع رقم ') + d.no + (d.sub ? ' · ' + d.sub : ''), value: d.net, paid: d.paid, rest: d.rest,
              items: lines.filter((x) => x.no === d.no && x.kind === kindOf(d)).map((x) => ({ name: x.name, qty: qty(x), price: x.price, total: x.total })) })) }, head);
        } else {
          R.printStatement({ name: c.name, date: today(), balance: (u && u.balance) || 0, discount: docs.reduce((s, d) => s + Number(d.discount || 0), 0),
            items: groupByItem(lines).map((x) => ({ name: x.name, qty: qty(x), price: x.price, total: x.total })) }, head);
        }
      }).catch(fail);
    }).catch(fail);
  }
  // «تقرير الارباح للمبيعات»: مبيعات العميل في فترة (افتراضي من أول الشهر) بقانون التكلفة (آخر فاتورة شرا). للمالك والمدير
  function custProfit(c) {
    const now = new Date();
    const load = (from, to) => rpc('customer_lines', { p: { customer_id: c.id, from, to } });
    load(isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), isoDay(now)).then((res) => {
      if (!mine()) return;
      const L = report({ name: 'cprofit', title: 'تقرير الارباح للمبيعات: ' + c.name, file: 'ارباح ' + c.code, rows: res.rows || [],
        cols: [{ h: 'كود البيع', v: (x) => x.no, ltr: true }, { h: 'مبيعات/مرتجعات', v: (x) => x.kind }, { h: 'التاريخ', v: (x) => day(x.day), ltr: true },
          { h: 'اسم الصنف', v: (x) => x.name }].concat(qtyCols, [{ h: 'قيمة البيع', v: (x) => x.total, money: true }, { h: 'خصم الفاتورة', v: (x) => x.discount || 0, money: true },
          { h: 'التكلفة', v: (x) => x.cost, money: true }, { h: 'الربح', v: (x) => x.profit, money: true }]),
        top: '<div class="cd-st"><span>التكلفة: آخر فاتورة شرا قبل البيع</span><div class="cd-dates"><label>من<input type="date" class="cd-from" value="' + esc(res.from) + '"></label>' +
          '<label>إلى<input type="date" class="cd-to" value="' + esc(res.to) + '"></label></div></div>' });
      const last = latest(), again = () => last(load(L.q('.cd-from').value || null, L.q('.cd-to').value || null), (x) => L.set(x.rows || [], x.n));
      L.q('.cd-from').addEventListener('change', again);
      L.q('.cd-to').addEventListener('change', again);
      L.q('.cd-rq').focus();
    }).catch(fail);
  }
  function openDebtors() {
    say('بحمّل التقرير…');
    rpc('debtors_report').then((r) => {
      if (!mine() || st.layers.length) return;
      say('');
      report({ name: 'debtors', title: 'تقرير كل المدينين حتى يوم ' + today(), file: 'المدينين ' + today().split('/').reverse().join('-'), rows: r.rows, cols: [
        { h: 'كود العميل', v: (x) => x.code, ltr: true }, { h: 'اسم العميل', v: (x) => x.name + (x.phone ? ' ' + x.phone : '') + (x.off ? ' (محذوف)' : '') }, { h: 'قيمة الدين', v: (x) => x.balance, money: true }] });
    }).catch(fail);
  }

  // ------------------------------------------------------------------ العملاء النقدي: الكارت المطبوع والتقرير
  // «طباعة كارت للعميل» (فارما فلاي CashCustomersCardDesign): كارت قد كارت البنك باسم الصيدلية والعميل وخصمه وباركود كوده (receipt.js)
  function printCards(list) {
    if (!window.AgzaReceipt || !window.AgzaReceipt.printCards) { say('الطباعة محتاجة تحديث البرنامج', true); return; }
    rpc('receipt_info').then((info) => {
      if (!mine()) return;
      window.AgzaReceipt.printCards(list, info || {}, () => { const q = $q('#cdQ'); if (q && !st.layers.length) q.focus(); });
      say(list.length === 1 ? 'كارت «' + list[0].name + '» راح للطباعة' : list.length + ' كارت راحوا للطباعة');
    }).catch(fail);
  }
  function printCard() {
    const r = need();
    if (!r) return;
    rpc('customer_card', { p_id: r.id }).then((c) => {
      if (!c) { say('الكارت مش موجود', true); return; }
      printCards([{ id: c.id, code: c.code, name: c.name, disc: Number(c.discount_pct) || 0, phone: (c.phones || [])[0] || '' }]);
    }).catch(fail);
  }
  // «كل العملاء»: كروت العملاء النقديين الشغالين، كل كارت في صفحة
  function printAllCards() {
    rpc('cash_customers_report', { p: {} }).then((rows) => {
      const list = (rows || []).filter((x) => x.active !== false)
        .map((x) => ({ id: x.id, code: x.code, name: x.name, disc: Number(x.discount_pct) || 0, phone: x.phone || '' }));
      if (!list.length) { say('مفيش عملاء نقديين شغالين', true); return; }
      askList('تطبع ' + list.length + ' كارت (كل العملاء النقديين)؟', () => printCards(list));
    }).catch(fail);
  }
  // «تقرير العملاء النقدي»: كل عميل ومبيعاته (الصافي بعد المرتجع)، وعدد فواتيره وآخر شرا. بفترة (فاضي = من الأول)
  function openCashReport() {
    const rows = (r) => (r || []).map((x) => ({ code: x.code, name: x.name, phone: x.phone || '', address: x.address || '', city: x.city || '',
      disc: Number(x.discount_pct) ? Number(x.discount_pct) + '%' : '', n: Number(x.sales_n) || 0, total: Number(x.total) || 0,
      last: x.last_at ? day(isoDay(new Date(x.last_at))) : '', off: x.active === false }));
    say('بحمّل التقرير…');
    rpc('cash_customers_report', { p: {} }).then((r) => {
      if (!mine() || st.layers.length) return;
      say('');
      const L = report({ name: 'cashrep', title: 'تقرير العملاء النقدي', file: 'العملاء النقدي ' + today().split('/').reverse().join('-'), rows: rows(r),
        cols: [{ h: 'كود العميل', v: (x) => x.code, ltr: true }, { h: 'اسم العميل', v: (x) => x.name + (x.off ? ' (محذوف)' : '') },
          { h: 'التليفون', v: (x) => x.phone, ltr: true }, { h: 'العنوان', v: (x) => x.address }, { h: 'المدينة', v: (x) => x.city },
          { h: 'الخصم', v: (x) => x.disc, ltr: true }, { h: 'عدد الفواتير', v: (x) => x.n, ltr: true }, { h: 'المبيعات', v: (x) => x.total, money: true },
          { h: 'آخر شرا', v: (x) => x.last, ltr: true }],
        top: '<div class="cd-st"><span>المبيعات = الفواتير بعد الخصم ناقص المرتجع</span><div class="cd-dates"><label>من<input type="date" class="cd-from"></label>' +
          '<label>إلى<input type="date" class="cd-to"></label></div></div>' });
      const last = latest(), again = () => last(rpc('cash_customers_report', { p: { from: L.q('.cd-from').value || null, to: L.q('.cd-to').value || null } }), (x) => L.set(rows(x)));
      L.q('.cd-from').addEventListener('change', again);
      L.q('.cd-to').addEventListener('change', again);
      L.q('.cd-rq').focus();
    }).catch(fail);
  }
  // «تقرير عملاء توصيل الطلبات» (فارما فلاي): الاسم والشارع والمنطقة ومجموع المبيعات والعنوان والتليفونات
  function openHdReport() {
    say('بحمّل التقرير…');
    rpc('hd_customers_report', {}).then((r) => {
      if (!mine() || st.layers.length) return;
      say('');
      const L = report({ name: 'hdrep', title: 'تقرير عملاء توصيل الطلبات', file: 'عملاء التوصيل ' + today().split('/').reverse().join('-'),
        rows: (r || []).map((x) => Object.assign({}, x, { total: Number(x.total) || 0, n: Number(x.sales_n) || 0 })),
        cols: [{ h: 'اسم العميل', v: (x) => x.name + (x.active === false ? ' (محذوف)' : '') }, { h: 'الشارع', v: (x) => x.street || '' }, { h: 'المنطقة', v: (x) => x.area || '' },
          { h: 'عدد الفواتير', v: (x) => x.n, ltr: true }, { h: 'مجموع المبيعات', v: (x) => x.total, money: true }, { h: 'العنوان', v: (x) => x.address || '' },
          { h: 'التليفونات', v: (x) => (x.phones || []).join(' - '), ltr: true }],
        top: '<div class="cd-st"><span>المبيعات = الفواتير بعد الخصم ناقص المرتجع</span></div>' });
      L.q('.cd-rq').focus();
    }).catch(fail);
  }
  function cashSales() {
    const r = need();
    if (!r) return;
    if (!window.AgzaScreens.salesfollow) { say('«متابعة المبيعات» محتاجة تحديث البرنامج', true); return; }
    ui.open('salesfollow', { customer: { id: r.id, name: r.name } });
  }

  // ------------------------------------------------------------------ الفتح والدوس والكيبورد
  function markTab() { ui.win().querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.getAttribute('data-tab') === st.tab)); }
  const enterAct = () => (supplierScreen() ? 'options' : st.k === 'creditcards' || st.k === 'wholesalecards' ? 'copts' : 'edit');
  function act(a) {
    if (a === 'new') openCard(null);
    else if (a === 'edit') { const r = need(); if (r) openCard(r.id); }
    else if (a === 'del') remove();
    else if (a === 'options') openOptions();
    else if (a === 'debt') openStatement();
    else if (a === 'stprint') openStatement(true);
    else if (a === 'repdebt') repDebts();
    else if (a === 'claim') printClaimFor();
    else if (a === 'copts') openCustOptions();
    else if (a === 'debtors') openDebtors();
    else if (a === 'cprint') printCard();
    else if (a === 'cprintall') printAllCards();
    else if (a === 'creport') openCashReport();
    else if (a === 'hdreport') openHdReport();
    else if (a === 'csales') cashSales();
    else if (a === 'csubs') { const r = need(); if (r) openSubs(r); }
    else if (a === 'instdue') openDue(null);
    else if (a === 'exit') ui.closeWindow();
  }
  function open(u, k) {
    ui = u;
    st = { k, rows: [], view: [], sel: -1, tab: 'on', layers: [], seq: 0 };
    const title = SCREENS[k].title;
    if (!/^(owner|manager|pharmacist)$/.test(role())) {
      u.openWindow(title, '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير والصيدلي</p><p>دورك (' + u.esc(u.roleName(role())) + ') مايفتحهاش.</p></div>', k + '-denied');
      return;
    }
    u.openWindow(title, html(), k);
    const body = u.body();       // الطبقات ليها مستمعينها: ده للقايمة بس
    body.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-tab]');
      if (tab) { st.tab = tab.getAttribute('data-tab'); markTab(); filter(); $q('#cdQ').focus(); return; }
      const tr = e.target.closest('tr[data-i]');
      if (tr) { st.sel = Number(tr.getAttribute('data-i')); Array.prototype.forEach.call($q('#cdRows').children, (x, i) => x.classList.toggle('sel', i === st.sel)); return; }
      const b = e.target.closest('[data-act]');
      if (b) act(b.getAttribute('data-act'));
    });
    body.addEventListener('dblclick', (e) => { if (e.target.closest('tr[data-i]')) act('edit'); });
    $q('#cdQ').addEventListener('input', () => filter());
    if ($q('#cdTel')) $q('#cdTel').addEventListener('input', () => filter());
    $q('#cdQ').focus();
    load();
  }
  window.AgzaScreens.suppliers = (u) => open(u, 'suppliers');
  window.AgzaScreens.creditcards = (u) => open(u, 'creditcards');
  window.AgzaScreens.hdcards = (u) => open(u, 'hdcards');
  window.AgzaScreens.cashcards = (u) => open(u, 'cashcards');
  window.AgzaScreens.patientcards = (u) => open(u, 'patientcards');
  window.AgzaScreens.wholesalecards = (u) => open(u, 'wholesalecards');

  // الكيبورد: قبل معالج agza.js العام، ولأن الشباك المفتوح بس
  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.ctrlKey || e.altKey || e.metaKey) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.layers[st.layers.length - 1];
    // سؤال جوه الكارت أو القايمة: Y / N وEsc («لا») والأسهم زي كل أسئلة البرنامج
    const q = (top ? top.el : $q('#cdAsk')).querySelector('.it-ask'), typing = e.target && e.target.matches && e.target.matches('input, textarea, select');
    if (q) {
      const y = q.querySelector('[data-yes], [data-ask="yes"]'), n = q.querySelector('[data-no], [data-ask="no"]');
      if (e.key === 'Escape' || (!typing && e.code === 'KeyN')) { n.click(); stop(); return; }
      if (!typing && e.code === 'KeyY') { y.click(); stop(); return; }
      if (!typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { (document.activeElement === y ? n : y).focus(); stop(); return; }
    }
    if (top) {
      if (e.key === 'Escape') { top.esc(); stop(); } else if (top.key && top.key(e)) stop();
      return;
    }
    const t = e.target;
    if (e.key === 'Escape' && $q('#cdAsk').innerHTML) { $q('#cdAsk').innerHTML = ''; $q('#cdQ').focus(); stop(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { move(e.key === 'ArrowDown' ? 1 : -1); stop(); }
    else if (e.key === 'PageDown' || e.key === 'PageUp') { move(e.key === 'PageDown' ? 10 : -10); stop(); }
    // Enter = الخيارات في كل قوايم الحسابات زي فارما فلاي (طلبه 2026-12-15: «انتر بتختار خيارات العميل على طول»، وبعدها «عممه على كل الحسابات، الموردين والجملة»):
    // الموردين «خيارات مورد»، والآجل والجملة «خيارات العميل»؛ النقدي والمستشفى والتوصيل مالهمش حساب ولا خيارات فـ Enter = تعديل. التعديل في الكل بزراره أو بالدبل كليك
    else if (e.key === 'Enter' && !(t && t.tagName === 'BUTTON')) { act(enterAct()); stop(); }
  }, true);
});
