/* أجزا (2026-12-07): قايمة «تقارير» زي فارما فلاي: شباك اختيارات لكل تقرير، وكل النتايج في شاشة جدول واحدة بزراير فارما فلاي
   (الحالة الاساسية، فلتر متقدم، احتواء الخلية / عدم احتوائها، حذف العمود، الاجمالى، تحويل الى اكسل، طباعة، تجميع المكرر، خروج).
   الجدول من الشمال لليمين زي فارما فلاي والزراير على اليمين. كله قراية: دوال ph.report_*. الأرقام الكبيرة 500 سطر في الصفحة.
   الربح والتكلفة على قانون التكلفة (آخر شرا) من الدفتر نفسه. */
window.AgzaFile(function (FORM) {   // كل شباك بنسخته (screens.js)
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const PAGE = 500;
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const MANAGERS = /^(owner|manager)$/, STAFF = /^(owner|manager|pharmacist)$/;
  let ui = null;
  let st = null;   // { key, seq, opts (قيم الاختيارات), grid }

  const ROLE_AR = { owner: 'المالك', manager: 'مشرف', pharmacist: 'صيدلى', cashier: 'كاشير' };   // اسم الدور بالعربي في رسايل «مايفتحوش»
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const qty = (n) => { const s = Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); return s === '-0' ? '0' : s; };   // كسر سالب صغير مايطلعش «-0»
  const dmy = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (iso || ''); };
  const kind = () => { const w = ui && ui.win(); return w ? w.getAttribute('data-kind') : ''; };
  const mine = () => kind() === 'report' || kind() === 'repgrid';
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const val = (id) => { const e = $q('#' + id); return e ? e.value.trim() : ''; };
  const on = (id) => { const e = $q('#' + id); return !!(e && e.checked); };
  const ascii = (s) => String(s || '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));

  // ------------------------------------------------------------------ أعمدة النتيجة. t: m فلوس، q كمية، d تاريخ، s = بيتجمع في «الاجمالى»
  const C = (k, h, t, s) => ({ k: k, h: h, t: t || '', s: !!s });
  const SALES_COLS = [C('no', 'كود البيع'), C('kind', 'مبيعات؟'), C('type', 'نوعية البيع'), C('customer_code', 'كود العميل'), C('customer', 'اسم العميل'),
    C('day', 'التاريخ', 'd'), C('time', 'الوقت'), C('total', 'المجموع', 'm', 1), C('discount', 'الخصم', 'm', 1), C('vat', 'الضريبة', 'm', 1), C('fee', 'اضافات', 'm', 1), C('paid', 'المدفوع', 'm', 1), C('remaining', 'الباقى', 'm', 1), C('by', 'بواسطة'),
    C('store', 'المخزن'), C('boy', 'مندوب التوصيل')];
  // «بالأصناف» زي فارما فلاي: العبوات والوحدات، سعر الوحدة، الصلاحية، التصنيفين، نوع البيع، العميل، المستخدم، المخزن
  const SALES_ITEM_COLS = [C('no', 'كود البيع'), C('kind', 'مبيعات؟'), C('day', 'التاريخ', 'd'), C('time', 'الوقت'), C('code', 'ID'), C('name', 'اسم الصنف'),
    C('packs', 'العبوات', 'q', 1), C('units', 'الوحدات', 'q', 1), C('price', 'سعر الوحدة', 'm'), C('total', 'المجموع', 'm', 1), C('expiry', 'الصلاحية', 'e'),
    C('category', 'التصنيف'), C('main_category', 'التصنيف الرئيسى'), C('type', 'نوعية البيع'), C('customer', 'اسم العميل'), C('by', 'المستخدم'), C('store', 'المخزن')];
  // «بالأصناف» + «مجمعة»: سطر لكل صنف في كل مخزن
  const SALES_ITEM_SUM_COLS = [C('code', 'ID'), C('name', 'اسم الصنف'), C('packs', 'العبوات', 'q', 1), C('units', 'الوحدات', 'q', 1), C('price', 'سعر البيع', 'm'),
    C('total', 'الاجمالى', 'm', 1), C('balance', 'الرصيد الحالى'), C('supplier', 'المورد'), C('category', 'التصنيف'), C('main_category', 'التصنيف الرئيسى'), C('store', 'المخزن')];
  // «مجمع للعملاء»
  const SALES_CUST_COLS = [C('type', 'النوع'), C('customer_code', 'كود العميل'), C('customer', 'العميل'), C('tickets', 'عدد الفواتير', 'q', 1), C('total', 'المجموع', 'm', 1),
    C('discount', 'الخصم', 'm', 1), C('vat', 'الضريبة', 'm', 1), C('fee', 'اضافات', 'm', 1), C('paid', 'المدفوع', 'm', 1), C('remaining', 'الباقى', 'm', 1), C('area', 'الحي')];
  const SALES_CAT_COLS = [C('category', 'فئة التصنيف'), C('store', 'المخزن'), C('tickets', 'عدد الفواتير', 'q', 1), C('packs', 'العبوات', 'q', 1), C('total', 'المجموع', 'm', 1)];
  // «تقرير ضريبة القيمة المضافة» زي فارما فلاي (ReportVAT): الكمية، سعر البيع، المجموع، النسبة، ضريبة المشتريات والمبيعات والفرق (اللي بيتجمع تحت)
  const VAT_COLS = [C('no', 'كود البيع'), C('day', 'التاريخ', 'd'), C('time', 'الوقت'), C('code', 'كود الصنف'), C('name', 'الصنف'), C('packs', 'الكمية', 'q', 1),
    C('units', 'الوحدات', 'q', 1), C('price', 'سعر البيع', 'm'), C('total', 'المجموع', 'm', 1), C('pct', 'VAT%', 'q'), C('purchase_vat', 'ضريبة المشتريات', 'm', 1),
    C('sales_vat', 'ضريبة المبيعات', 'm', 1), C('diff', 'فرق الضريبة', 'm', 1)];
  // زي فارما فلاي: «المجموع بدون ضريبة» و«الضريبة» (ضريبة القيمة المضافة على الشرا)، و«اول ادخال» و«اخر تعديل» كل واحد لوحده
  const PUR_COLS = [C('no', 'رقم الفاتورة'), C('day', 'تاريخ الفاتورة', 'd'), C('kind', 'العملية'), C('supplier', 'اسم المورد'), C('total', 'المجموع المطبوع', 'm', 1),
    C('taxless', 'المجموع بدون ضريبة', 'm', 1), C('vat', 'الضريبة', 'm', 1), C('settled', 'السداد'), C('by', 'اول ادخال'), C('edited_by', 'اخر تعديل')];
  const PUR_SUP_COLS = [C('supplier', 'اسم المورد'), C('invoices', 'فواتير', 'q', 1), C('returns', 'مرتجعات', 'q', 1), C('total', 'المجموع', 'm', 1),
    C('taxless', 'المجموع بدون ضريبة', 'm', 1), C('vat', 'الضريبة', 'm', 1)];
  // «بالأصناف» زي فارما فلاي: العبوات والوحدات، تكلفة القطعة، التكلفة، القيمة البيعية، الربحية، الرصيد الحالى
  const PUR_ITEM_COLS = [C('no', 'رقم الفاتورة'), C('day', 'تاريخ الفاتورة', 'd'), C('kind', 'العملية'), C('supplier', 'اسم المورد'), C('code', 'ID'), C('name', 'اسم الصنف'),
    C('packs', 'العبوات', 'q', 1), C('units', 'الوحدات', 'q', 1), C('bonus', 'بونص', 'q', 1), C('price', 'سعر البيع', 'm'), C('tax', 'ضريبة', 'm'), C('unit_cost', 'تكلفة القطعة', 'm'),
    C('total', 'التكلفة', 'm', 1), C('sale_value', 'القيمة البيعية', 'm', 1), C('profit', 'الربحية %', 'm'), C('balance', 'الرصيد الحالى'), C('expiry', 'الصلاحية', 'e')];
  // «مجمعة للأصناف» بأسماء فارما فلاي: اجمالى التكلفة، اجمالى القيمة البيعية، ربحية البيع
  const PUR_ITEM_SUM_COLS = [C('code', 'ID'), C('name', 'اسم الصنف'), C('packs', 'العبوات', 'q', 1), C('units', 'الوحدات', 'q', 1), C('bonus', 'بونص', 'q', 1),
    C('total', 'اجمالى التكلفة', 'm', 1), C('sale_value', 'اجمالى القيمة البيعية', 'm', 1), C('profit', 'ربحية البيع %', 'm'), C('balance', 'الرصيد الحالى'), C('invoices', 'عدد الفواتير', 'q', 1)];
  const balance = (x) => (Number(x.balance_units) ? qty(x.balance_packs) + ' : ' + qty(x.balance_units) : qty(x.balance_packs));
  // زي فارما فلاي: سطر لكل صلاحية في كل مخزن، و«الصلاحية الافتراضية» = الصلاحية − شهور «اظهار هذا الصنف بتقرير انتهاء الصلاحية قبل تاريخه» من الكارت
  const EXP_COLS = [C('code', 'ID'), C('name', 'اسم الصنف'), C('name_ar', 'اسم الصنف التفصيلى'), C('price', 'سعر البيع', 'm'), C('expiry', 'الصلاحية الفعلية', 'e'),
    C('packs', 'العبوات', 'q', 1), C('units', 'الوحدات', 'q', 1), C('value', 'القيمة', 'm', 1), C('supplier', 'المورد الأساسى'), C('category', 'التصنيف'), C('store', 'المخزن'),
    C('alert_expiry', 'الصلاحية الافتراضية', 'e')];
  // «تقرير اصناف احتمال إنتهاء صلاحيتها» بأعمدة فارما فلاي (الكود، الاسم، السعر، الرصيد، اقرب تاريخ صلاحية، المتوقع بيعه، المطلوب تصريفه)
  // ولمستنا: رصيد أقرب صلاحية نفسها، وقيمة المطلوب تصريفه بسعر البيع
  const RISK_COLS = [C('code', 'ID'), C('name', 'اسم الصنف'), C('price', 'سعر البيع', 'm'), C('balance', 'الرصيد', 'q', 1), C('expiry', 'اقرب تاريخ صلاحية', 'e'),
    C('near', 'رصيد اقرب صلاحية', 'q', 1), C('expected', 'المتوقع بيعه', 'q', 1), C('to_sell', 'المطلوب تصريفه', 'q', 1), C('value', 'قيمة المطلوب تصريفه', 'm', 1)];
  // «تقرير حركة المخزون فى فترة» زي فارما فلاي (ReportStockFromTo): بالعبوة، والأجزاء كسر من العبوة
  const PERIOD_COLS = [C('code', 'ID'), C('name', 'اسم الصنف'), C('price', 'سعر البيع', 'm'), C('open', 'المخزون اول المدة', 'q', 1), C('purchases', 'مشتريات', 'q', 1),
    C('sales', 'مبيعات', 'q', 1), C('other', 'عمليات اخرى', 'q', 1), C('close', 'المخزون اخر المدة', 'q', 1)];
  const STOCK_COLS = [C('code', 'ID'), C('name', 'اسم الصنف'), C('price', 'سعر البيع', 'm'), C('packs', 'الكمية', 'q', 1), C('value', 'القيمة سعر البيع', 'm', 1),
    C('cost', 'القيمة سعر تكلفة', 'm', 1), C('supplier', 'المورد'), C('category', 'التصنيف')];
  // «تقرير المخزون» (F7) زي فارما فلاي: سطر لكل صنف في كل مخزن، العبوات والأجزاء، الربح المتوقع ونسبة المكسب، اخر مورد
  const STOCK_F7_COLS = [C('code', 'ID'), C('name', 'اسم الصنف'), C('price', 'سعر البيع', 'm'), C('packs', 'العبوات', 'q', 1), C('units', 'الأجزاء', 'q', 1),
    C('supplier', 'المورد الأساسى'), C('category', 'التصنيف'), C('value', 'القيمة سعر البيع', 'm', 1), C('cost', 'القيمة سعر تكلفة', 'm', 1),
    C('profit', 'الربح المتوقع', 'm', 1), C('margin', 'نسبة المكسب %', 'm'), C('last_supplier', 'اخر مورد'), C('store', 'المخزن')];
  // «أصناف لم تباع منذ…؟» زي فارما فلاي: العبوات والوحدات، متوسط التكلفة، «اخر شراء من»، التصنيفين
  const UNSOLD_COLS = [C('code', 'ID'), C('name', 'اسم الصنف'), C('price', 'سعر البيع', 'm'), C('packs', 'العبوات', 'q', 1), C('units', 'الوحدات', 'q', 1),
    C('value', 'القيمة سعر البيع', 'm', 1), C('cost', 'القيمة سعر تكلفة', 'm', 1), C('avg_cost', 'متوسط التكلفة', 'm'), C('last_supplier', 'اخر شراء من'),
    C('supplier', 'المورد الأساسى'), C('category', 'التصنيف'), C('main_category', 'التصنيف الرئيسى')];
  // «تقرير الأصناف» زي فارما فلاي: كل الأصناف (حتى رصيدها صفر)؛ «نسبة المكسب» بقانون التكلفة (تكلفة آخر شرا) مش متوسط التكلفة
  const ITEM_COLS = [C('code', 'كود'), C('name', 'اسم الصنف'), C('name_ar', 'الاسم التفصيلى'), C('price', 'سعر البيع', 'm'), C('supplier', 'اسم المورد'),
    C('disc', 'الخصم', 'm'), C('disc2', 'الخصم الإضافى', 'm'), C('vat', 'القيمة المضافة'), C('main_category', 'التصنيف الرئيسى'), C('category', 'التصنيف'),
    C('parts', 'عدد الاجزاء', 'q'), Object.assign(C('balance', 'الرصيد'), { sk: 'balance_n' }), C('avg_cost', 'متوسط التكلفة', 'm'), C('last_cost', 'تكلفة آخر شرا', 'm'), C('margin', 'نسبة المكسب %', 'm'),
    C('has_expiry', 'له تاريخ صلاحية'), C('barcode', 'الباركود')];
  const MOVE_COLS = [C('code', 'ID'), C('name', 'اسم الصنف'), C('day', 'التاريخ', 'd'), C('time', 'الوقت'), C('packs', 'العبوات', 'q', 1), C('units', 'الأجزاء', 'q', 1),
    C('price', 'سعر البيع', 'm'), C('total', 'الأجمالى', 'm', 1), C('expiry', 'الصلاحية', 'e'), C('op', 'العملية'), C('balance', 'الرصيد الكلى الجديد'),
    C('party', 'العميل او المورد'), C('store_balance', 'الرصيد الجديد للمخزن'), C('seller', 'اسم البائع'), C('store', 'المخزن')];
  const PROFIT_COLS = [C('no', 'كود البيع'), C('kind', 'مبيعات؟'), C('day', 'التاريخ', 'd'), C('time', 'الوقت'), C('total', 'المبيعات', 'm', 1),
    C('cost', 'التكلفة', 'm', 1), C('profit', 'الربح', 'm', 1)];
  // «بالأصناف» زي «تقرير ارباح المبيعات بالاصناف» في فارما فلاي: بند الفاتورة في السطر، الأحدث فوق؛ «مجمعة للاصناف» = سطر لكل صنف
  const PROFIT_ITEM_COLS = [C('no', 'كود البيع'), C('kind', 'مبيعات؟'), C('type', 'نوع البيع'), C('customer', 'العميل'), C('day', 'التاريخ', 'd'), C('code', 'ID'),
    C('name', 'اسم الصنف'), C('price', 'السعر بعد الخصم', 'm'), C('unit_cost', 'التكلفة', 'm'), C('packs', 'العبوات', 'q', 1), C('units', 'الوحدات', 'q', 1),
    C('total', 'البيع', 'm', 1), C('cost', 'اجمالي التكلفة', 'm', 1), C('profit', 'الربح', 'm', 1), C('main_category', 'التصنيف الاساسي'), C('category', 'التصنيف الفرعي'),
    C('supplier', 'المصنع / المورد')];
  const PROFIT_SUM_COLS = [C('code', 'ID'), C('name', 'اسم الصنف'), C('packs', 'العبوات', 'q', 1), C('total', 'المبيعات', 'm', 1), C('cost', 'التكلفة', 'm', 1), C('profit', 'الربح', 'm', 1)];
  // زي فارما فلاي: «طرف العملية» عمود لوحده، و«حساب النقدية او البنك»
  const MONEY_COLS = [C('day', 'التاريخ', 'd'), C('time', 'الوقت'), C('head', 'البند'), C('party', 'طرف العملية'), C('note', 'البيان'), C('in', 'وارد', 'm', 1), C('out', 'منصرف', 'm', 1),
    C('account', 'حساب النقدية او البنك'), C('by', 'بواسطة')];

  // ------------------------------------------------------------------ شبابيك الاختيارات
  const check = (id, label, checked) => '<label class="rp-check"><input type="checkbox" id="' + id + '"' + (checked ? ' checked' : '') + '><span>' + label + '</span></label>';
  const radio = (name, v, label, checked, more) => '<label class="rp-check"><input type="radio" form="' + FORM + '" name="' + name + '" value="' + v + '"' + (checked ? ' checked' : '') + '><span>' + label +
    (more ? '<small>' + more + '</small>' : '') + '</span></label>';
  const dates = (from, times) => '<div class="rp-box rp-dates' + (times ? ' timed' : '') + '">' +
    '<label>التاريخ من<input type="date" id="rpFrom" value="' + (from || today()) + '"></label>' +
    (times ? '<label>الوقت من<input type="time" id="rpFromT" value="00:00"></label>' : '') +
    '<label>التاريخ الى<input type="date" id="rpTo" value="' + today() + '"></label>' +
    (times ? '<label>الوقت الى<input type="time" id="rpToT" value="23:59"></label>' : '') + '</div>';
  const range = () => { const p = { from: val('rpFrom'), to: val('rpTo') }; if ($q('#rpFromT')) { p.from_time = val('rpFromT'); p.to_time = val('rpToT'); } return p; };

  const REPORTS = {
    'rep-sales': {
      title: 'تقرير المبيعات', who: STAFF,
      form: () => dates('', true) +
        '<div class="rp-cols"><fieldset class="rp-box"><legend>اختيار انواع المبيعات</legend>' + check('rpCash', 'المبيعات النقدية', 1) + check('rpDeliv', 'مبيعات توصيل الطلبات', 1) +
        check('rpCredit', 'المبيعات الأجلة', 1) + check('rpOpen', 'المبيعات النقدية الغير مسددة', 1) + '</fieldset><fieldset class="rp-box"><legend>مبيعات او مرتجعات</legend>' + check('rpSales', 'اظهار المبيعات', 1) +
        check('rpReturns', 'اظهار المرتجعات', 1) + check('rpPaid', 'المسدد', 1) + check('rpUnpaid', 'غير المسدد', 1) + '</fieldset></div>' +
        // زي فارما فلاي: العميل من «عميل آجل» أو «عميل توصيل طلبات» (القايمة بتدوّر في النوع ده بس)
        '<div class="rp-box rp-pick"><label class="rp-ckind">نوع العميل<select id="rpCustKind"><option value="">كل العملاء</option><option value="credit">عميل آجل</option>' +
          '<option value="delivery">عميل توصيل طلبات</option></select></label>' +
          '<div class="mic-row"><label>اختيار عميل<input type="text" id="rpCust" autocomplete="off" placeholder="اسم العميل (فاضى = الكل)"></label>' + window.AgzaMedia.mic('#rpCust', 'قول اسم العميل') + '</div><div id="rpCustList" class="rp-list"></div></div>' +
        '<div class="rp-box rp-row">' + check('rpByItem', 'بالأصناف') + check('rpAccum', 'مجمعة') + check('rpByCat', 'بفئة التصنيف') + check('rpByCust', 'مجمع للعملاء') + '</div>',
      load: () => {
        const by = on('rpByCat') ? 'category' : on('rpByItem') ? (on('rpAccum') ? 'item_sum' : 'item') : on('rpByCust') ? 'customer' : 'ticket';
        const p = Object.assign(range(), { cash: on('rpCash'), delivery: on('rpDeliv'), credit: on('rpCredit'), open: on('rpOpen'), sales: on('rpSales'), returns: on('rpReturns'),
          paid: on('rpPaid'), unpaid: on('rpUnpaid'), by: by });
        // نصوص فارما فلاي لما مفيش اختيار
        if (!p.sales && !p.returns) return Promise.reject(new Error('لم يتم اختيار نوع التقرير اذا كان مبيعات او مرتجعات'));
        if (!p.cash && !p.delivery && !p.credit && !p.open) return Promise.reject(new Error('لم يتم اختيار نوع المبيعات'));
        if (st.customer && val('rpCust') === st.customer.name) p.customer_id = st.customer.id;
        else if (val('rpCust')) return Promise.reject(new Error('اختار العميل من القايمة (أو امسح الخانة لكل العملاء)'));
        return ui.call('/rpc/report_sales', { method: 'POST', body: { p: p } }).then((r) => ({
          sub: 'تقرير مبيعات من ' + dmy(r.from) + ' الى ' + dmy(r.to) +
            ({ item: ' - بالأصناف', item_sum: ' - بالأصناف - مجمعة', customer: ' - مجمع للعملاء', category: ' - بفئة التصنيف' }[p.by] || ''),
          rows: p.by === 'item_sum' ? r.rows.map((x) => Object.assign(x, { balance: balance(x) })) : r.rows,
          // «اضافات» = الدمغة، و«اضافة» وضريبة المبيعات في فواتير الجملة: العمود بيظهر لما يكون فيه منها بس
          cols: ({ category: SALES_CAT_COLS, item: SALES_ITEM_COLS, item_sum: SALES_ITEM_SUM_COLS, customer: SALES_CUST_COLS }[p.by] || SALES_COLS)
            .filter((c) => c.k !== 'fee' || r.rows.some((x) => Number(x.fee))) }));
      }
    },
    'rep-purchases': {
      title: 'تقرير المشتريات', who: MANAGERS,
      form: () => '<div class="rp-box">' + radio('rpWho', 'all', 'لكل الشركات الموردة', true) + radio('rpWho', 'one', 'لشركة معينة') +
        '<select id="rpSup" aria-label="المورد"><option value="">…</option></select></div>' + dates() +
        '<div class="rp-box rp-row">' + check('rpUnpaid', 'الغير مسددة', 1) + check('rpPaid', 'المسددة') + check('rpBySup', 'مجمعة للشركات') + check('rpByItem', 'بالأصناف') +
        check('rpItemSum', 'مجمعة للاصناف') + '</div>',
      ready: () => ui.call('/suppliers?select=id,name&active=eq.true&order=name&limit=2000').then((rows) => {
        const s = $q('#rpSup');
        if (!s) return;
        s.innerHTML = '<option value="">اختار المورد</option>' + rows.map((x) => '<option value="' + x.id + '">' + ui.esc(x.name) + '</option>').join('');
      }),
      load: () => {
        const one = $q('input[name="rpWho"][value="one"]').checked;
        if (one && !val('rpSup')) return Promise.reject(new Error('اختار المورد'));
        const p = Object.assign(range(), { unpaid: on('rpUnpaid'), paid: on('rpPaid'),
          by: on('rpItemSum') ? 'item_sum' : on('rpByItem') ? 'item' : on('rpBySup') ? 'supplier' : 'invoice' });
        if (one) p.supplier_id = Number(val('rpSup'));
        // العنوان بيقول الاختيار زي فارما فلاي («كل المشتريات» / المسددة / الغير مسددة، «المورد:» أو «لكل الموردين»)
        const which = p.paid && p.unpaid ? 'كل المشتريات' : p.paid ? 'المسددة' : p.unpaid ? 'الغير مسددة' : '';
        const supName = one ? (($q('#rpSup').selectedOptions[0] || {}).textContent || '') : '';
        return ui.call('/rpc/report_purchases', { method: 'POST', body: { p: p } }).then((r) => ({
          sub: 'تقرير مشتريات من ' + dmy(r.from) + ' الى ' + dmy(r.to) + (which ? ' - ' + which : '') + ' - ' + (one ? 'المورد: ' + supName : 'لكل الموردين') +
            ({ item_sum: ' - مجمعة للأصناف', supplier: ' - مجمعة للمورد' }[p.by] || ''),
          rows: /^item/.test(p.by) ? r.rows.map((x) => Object.assign(x, { balance: balance(x) })) : r.rows,
          cols: p.by === 'item_sum' ? PUR_ITEM_SUM_COLS : p.by === 'item' ? PUR_ITEM_COLS : p.by === 'supplier' ? PUR_SUP_COLS : PUR_COLS }));
      }
    },
    'rep-expiry': {
      title: 'تقرير انتهاء الصلاحية', who: STAFF,
      form: () => {
        const d = new Date(), years = [];
        for (let y = d.getFullYear(); y <= d.getFullYear() + 5; y++) years.push('<option>' + y + '</option>');
        return '<p class="rp-lead">اظهار الاصناف التى ستنتهى صلاحيتها قبل</p><div class="rp-box rp-dates">' +
          '<label>السنة<select id="rpYear">' + years.join('') + '</select></label>' +
          '<label>الشهر<select id="rpMonth">' + MONTHS.map((m, i) => '<option value="' + (i + 1) + '"' + (i === d.getMonth() ? ' selected' : '') + '>' + m + '</option>').join('') + '</select></label></div>';
      },
      load: () => {
        // زي فارما فلاي: «قبل نهاية» الشهر المختار (الشهر نفسه داخل): الدفتر بياخد أول يوم بعده
        const y = Number(val('rpYear')), m = Number(val('rpMonth'));
        const before = (m === 12 ? y + 1 : y) + '-' + pad(m === 12 ? 1 : m + 1) + '-01';
        return ui.call('/rpc/report_expiry', { method: 'POST', body: { p_before: before } }).then((r) => ({
          sub: 'تقرير انتهاء الصلاحية قبل نهاية ' + MONTHS[m - 1] + ' ' + y, rows: r.rows, cols: EXP_COLS }));
      }
    },
    'rep-stock': {
      title: 'تقرير المخزون', who: MANAGERS,
      // ترتيب فارما فلاي: «اخر فواتير» الأول. المخزن الافتراضى بس زي فارما فلاي (طلبه 2026-12-12)، والمخزن التاني من «بيانات المخازن»
      form: () => '<p class="rp-lead">المخزن: <b dir="auto" id="rpStore">' + ui.esc((st.arg && st.arg.store && st.arg.store.name) || 'المخزن الافتراضى') + '</b></p><div class="rp-box">' +
        radio('rpHow', 'invoices', 'المخزون حسب اخر فواتير للمشتريات', true, 'على اخر فواتير للمشتريات اللى تغطى الكمية الموجودة') +
        radio('rpHow', 'card', 'المخزون بالخصم الأساسى', false, 'تكلفة كل صلاحية زى ما هى مسجلة') +
        radio('rpHow', 'average', 'المخزون حسب متوسط سعر التكلفة', false, 'متوسط سعر التكلفة من فواتير المشتريات') + '</div>',
      // سؤال فارما فلاي قبل النتيجة لو فيه صنف تكلفته أعلى من سعر بيعه، وزرار «اعرضهم» بيفتح الأصناف دي بس (أجزا)
      warn: (res) => (stockLoss(res).length ? 'بعض الأصناف سعر تكلفتها أعلى من سعر بيعها هل تود فى الأستمرار؟' : ''),
      warnRows: stockLoss, warnSub: ' - الأصناف اللي سعر تكلفتها أعلى من سعر بيعها',
      load: () => {
        const m = $q('input[name="rpHow"]:checked').value;
        // عنوان فارما فلاي: «تقرير المخزون بالمنشأة <الطريقة> - <التاريخ>»
        const how = { card: 'بالخصم الاساسى', average: 'حسب متوسط سعر التكلفة', invoices: 'حسب اخر فواتير للمشتريات' }[m];
        const store = st.arg && st.arg.store;
        return ui.call('/rpc/report_stock', { method: 'POST', body: { p_method: m, p_store: store ? store.id : null } }).then((r) => ({
          sub: 'تقرير المخزون بالمنشأة ' + how + ' - ' + dmy(today()) + (r.store ? ' - المخزن: ' + r.store : ''), rows: r.rows, cols: STOCK_F7_COLS }));
      }
    },
    'rep-unsold': {
      title: 'أصناف لم تباع منذ…؟', who: MANAGERS,
      form: () => '<div class="rp-box rp-dates"><label>لم تباع منذ كام يوم<input type="number" id="rpDays" value="90" min="1" max="3650" inputmode="numeric"></label></div>',
      load: () => {
        const n = Number(val('rpDays'));
        if (!Number.isInteger(n) || n < 1 || n > 3650) return Promise.reject(new Error('عدد الأيام من 1 لـ 3650'));
        return ui.call('/rpc/report_unsold', { method: 'POST', body: { p_days: n } }).then((r) => ({
          sub: 'تقرير اصناف لم تباع منذ ' + r.days + ' يوم', rows: r.rows, cols: UNSOLD_COLS }));
      }
    },
    'rep-items': {
      title: 'تقرير الأصناف', who: STAFF, direct: true,
      form: () => '',
      load: () => ui.call('/rpc/report_items', { method: 'POST', body: {} }).then((r) => ({
        sub: 'تقرير الأصناف', cols: ITEM_COLS,
        rows: r.rows.map((x) => { const p = Number(x[10]) || 1, u = Number(x[11]) || 0, packs = Math.trunc(u / p) || 0, yes = (b) => (b == null ? '' : b ? 'نعم' : 'لا');
          return { code: x[0], name: x[1], name_ar: x[2], price: x[3], supplier: x[4], disc: x[5], disc2: x[6], vat: yes(x[7]), main_category: x[8], category: x[9],
            parts: x[10], balance: balance({ balance_packs: packs, balance_units: Math.round((u - packs * p) * 100) / 100 }), balance_n: u, avg_cost: x[12], last_cost: x[13], margin: x[14],
            has_expiry: yes(x[15]), barcode: x[16] }; }) }))
    },
    'rep-moves': {
      title: 'تقرير حركة الأصناف', who: STAFF,
      form: () => dates('', true) + '<div class="rp-box rp-two">' +
        check('rpK_sales', 'حركة المبيعات') + check('rpK_purchases', 'حركة المشتريات') + check('rpK_counts', 'حركة جرد الأصناف', 1) + check('rpK_adjust', 'حركة تعديل المخزون', 1) +
        check('rpK_waste', 'حركة الهادر', 1) + check('rpK_transfers', 'تحويلات ما بين المخازن', 1) + check('rpK_exchange', 'حركة التبادل') + check('rpK_other', 'متنوعات') +
        check('rpK_negative', 'تعديلات الأرصدة السالبة') + check('rpK_manufacture', 'حركة التصنيع') + '</div>',
      load: () => {
        const kinds = ['sales', 'purchases', 'counts', 'adjust', 'waste', 'transfers', 'exchange', 'other', 'negative', 'manufacture'].filter((k) => on('rpK_' + k));
        if (!kinds.length) return Promise.reject(new Error('علّم على نوع حركة واحد على الأقل'));
        return ui.call('/rpc/report_moves', { method: 'POST', body: { p: Object.assign(range(), { kinds: kinds }) } }).then((r) => ({
          sub: 'حركة الأصناف من ' + dmy(r.from) + ' الى ' + dmy(r.to), cols: MOVE_COLS,
          rows: r.rows.map((x) => Object.assign(x, { balance: balance(x), store_balance: x.store_packs == null ? '' : balance({ balance_packs: x.store_packs, balance_units: x.store_units }) })) }));
      }
    },
    'rep-profit': {
      title: 'تقرير أرباح المبيعات', who: MANAGERS,
      // التكلفة على قانون التكلفة، و«حساب الارباح في كارت الصنف» (طريقة كل صنف وقت البيع) لما يعلّم عليه بس؛ العنوان بيقول الأساس
      form: () => dates('', true) + '<div class="rp-box">' + check('rpByItem', 'بالأصناف') + check('rpProfitSum', 'مجمعة للاصناف') +
        check('rpProfitWay', 'التكلفة حسب «حساب الارباح» في كارت الصنف') + '</div>' +
        '<p class="ag-muted rp-note">التكلفة = اخر فاتورة شرا للصنف (قانون التكلفة). بالعلامة: الصنف اللي ليه «حساب الارباح» بيتحسب بطريقته، والباقي على اخر فاتورة شرا.</p>',
      load: () => {
        const p = Object.assign(range(), { by: on('rpProfitSum') ? 'item_sum' : on('rpByItem') ? 'item' : 'ticket', basis: on('rpProfitWay') ? 'item' : 'law' });
        return ui.call('/rpc/report_profit', { method: 'POST', body: { p: p } }).then((r) => ({
          sub: (p.by === 'item' ? 'تقرير ارباح المبيعات بالاصناف' : 'ارباح المبيعات') + ' من ' + dmy(r.from) + ' الى ' + dmy(r.to) + (p.by !== 'ticket' && Number(r.discount) ? ' · قبل خصم الفواتير ' + money(r.discount) : '') +
            (r.basis === 'item' ? ' · التكلفة: حساب الارباح في كارت الصنف' : ''),
          rows: r.rows, cols: p.by === 'item' ? PROFIT_ITEM_COLS : p.by === 'item_sum' ? PROFIT_SUM_COLS : PROFIT_COLS }));
      }
    },
    'rep-money': {
      title: 'تقرير الإيرادات والمصروفات', who: MANAGERS, perm: 'show_account_moves',
      form: () => dates(today().slice(0, 8) + '01', true),
      load: () => ui.call('/rpc/report_money', { method: 'POST', body: { p: range() } }).then((r) => ({
        sub: 'الإيرادات والمصروفات من ' + dmy(r.from) + ' الى ' + dmy(r.to), rows: r.rows, cols: MONEY_COLS }))
    },
    'rep-oldstock': {
      title: 'تقرير المخزون فى وقت سابق', who: MANAGERS,
      form: () => '<p class="rp-lead">المخزون زى ما كان فى</p><div class="rp-box rp-dates"><label>التاريخ<input type="date" id="rpDay" value="' + today() + '"></label>' +
        '<label>الساعة<input type="time" id="rpDayT" value="23:59"></label></div>' +
        '<p class="ag-muted rp-note">القيمة بسعر البيع الحالى، والتكلفة = اخر فاتورة شرا قبل التاريخ ده.</p>',
      load: () => ui.call('/rpc/report_stock_at', { method: 'POST', body: { p: { day: val('rpDay'), time: val('rpDayT') } } }).then((r) => ({
        // عنوان فارما فلاي «تقرير المخزون في …» وعمود «القيمة سعر جمهور»
        sub: 'تقرير المخزون في ' + dmy(r.day) + ' الساعة ' + r.time, rows: r.rows,
        cols: STOCK_COLS.map((c) => (c.k === 'value' ? C('value', 'القيمة سعر جمهور', 'm', 1) : c)) }))
    },
    // «طباعة محتويات المخزون» زي فارما فلاي (ReportStockPrintW): قايمة الأصناف بسعر البيع، صنفين في السطر، على الطابعة على طول
    'rep-stockprint': {
      title: 'طباعة محتويات المخزون', who: STAFF, printer: true,
      form: () => '<div class="rp-box">' + check('rpOnlyStock', 'طباعة الأصناف التى لها أرصدة بالمخزون فقط') + '</div>' +
        '<div class="rp-cols"><fieldset class="rp-box"><legend>اختيار فئات الأصناف</legend>' + check('rpForCats', 'طباعة محتويات المخزون لفئة معينة من الأصناف') +
        '<div id="rpCats" class="rp-picks" role="group" aria-label="فئات الأصناف"></div></fieldset>' +
        '<fieldset class="rp-box"><legend>اختيار الموردون</legend>' + check('rpForSups', 'طباعة محتويات المخزون لمورد معين') +
        '<div id="rpSups" class="rp-picks" role="group" aria-label="الموردون"></div></fieldset></div>',
      ready: () => Promise.all([ui.call('/rpc/cat_list', { method: 'POST', body: { p_kind: 'sub' } }),
        ui.call('/suppliers?select=id,name&active=eq.true&order=name&limit=2000')]).then((res) => {
        const pick = (id, name, rows, box) => { const e = $q('#' + id); if (!e) return;
          e.innerHTML = rows.map((x) => '<label class="rp-check"><input type="checkbox" name="' + name + '" value="' + x.id + '"><span dir="auto">' + ui.esc(x.name || '') + '</span></label>').join('');
          // علامة على فئة / مورد = اختيار «لفئة معينة» / «لمورد معين» لوحده
          e.addEventListener('change', () => { $q('#' + box).checked = !!e.querySelector('input:checked'); }); };
        pick('rpCats', 'rpCat', (res[0] || []).filter((c) => c.active || c.items), 'rpForCats');
        pick('rpSups', 'rpSup', res[1] || [], 'rpForSups');
      }),
      load: () => {
        const ids = (name) => [...ui.body().querySelectorAll('input[name="' + name + '"]:checked')].map((e) => Number(e.value));
        const names = (name) => [...ui.body().querySelectorAll('input[name="' + name + '"]:checked')].map((e) => e.nextElementSibling.textContent);
        const p = { only_stock: on('rpOnlyStock') };
        if (on('rpForCats')) { p.cats = ids('rpCat'); if (!p.cats.length) return Promise.reject(new Error('اختار فئة واحدة على الأقل')); }
        if (on('rpForSups')) { p.suppliers = ids('rpSup'); if (!p.suppliers.length) return Promise.reject(new Error('اختار مورد واحد على الأقل')); }
        // عنوان الورقة زي فارما فلاي: «محتويات المخزون - كل الأصناف» أو باسم الفئة / المورد
        const which = (p.cats ? names('rpCat') : []).concat(p.suppliers ? names('rpSup') : []);
        return ui.call('/rpc/report_stock_print', { method: 'POST', body: { p: p } }).then((r) => ({
          rows: r.rows, head: 'محتويات المخزون - ' + (which.length ? which.join('، ') : 'كل الأصناف') }));
      }
    },
    'rep-stockperiod': {
      title: 'تقرير حركة المخزون فى فترة', who: STAFF,
      form: () => dates(today().slice(0, 8) + '01', true) +
        '<p class="ag-muted rp-note">لكل صنف: المخزون اول المدة، والمشتريات والمبيعات (ناقص المرتجع)، والعمليات الاخرى (جرد، تحويل، هالك، تبادل)، والمخزون اخر المدة. بالعبوة، والأجزاء كسر من العبوة.</p>',
      load: () => ui.call('/rpc/report_stock_period', { method: 'POST', body: { p: range() } }).then((r) => ({
        sub: 'تقرير حركة المخزون فى فترة من ' + dmy(r.from) + ' الى ' + dmy(r.to), rows: r.rows, cols: PERIOD_COLS }))
    },
    // «تقرير ضريبة القيمة المضافة» (الأصناف ← عمليات أخرى): سطر لكل صنف في كل فاتورة بيع ومرتجع. ضريبة المشتريات على تكلفة الكمية بقانون
    // التكلفة. من الأول السطور اللي عليها ضريبة بس، و«كل الأصناف» زي فارما فلاي
    'rep-vat': {
      title: 'تقرير ضريبة القيمة المضافة', who: MANAGERS,
      form: () => dates('', true) + '<div class="rp-box rp-row">' + check('rpVatAll', 'كل الأصناف (حتى اللي مالهاش ضريبة)') + '</div>',
      load: () => ui.call('/rpc/report_vat', { method: 'POST', body: { p: Object.assign(range(), { all: on('rpVatAll') }) } }).then((r) => ({
        sub: 'تقرير ضريبة القيمة المضافة من ' + dmy(r.from) + ' الى ' + dmy(r.to) + (r.all ? ' - كل الأصناف' : ''), rows: r.rows, cols: VAT_COLS }))
    },
    // «تقرير اصناف احتمال إنتهاء صلاحيتها» (فارما فلاي بيسأل «ادخل السنة؟»): الحساب في 202612110900
    'rep-expiryrisk': {
      title: 'تقرير اصناف احتمال إنتهاء صلاحيتها', who: STAFF,
      form: () => {
        const y = new Date().getFullYear(), years = [];
        for (let i = y; i <= y + 3; i++) years.push('<option>' + i + '</option>');
        return '<p class="rp-lead">ادخل السنة؟</p><div class="rp-box rp-dates"><label>السنة<select id="rpYear">' + years.join('') + '</select></label></div>' +
          '<div class="rp-box">' + check('rpRiskAll', 'كل الأصناف (حتى اللي هيتباع قبل صلاحيته)') + '</div>' +
          '<p class="ag-muted rp-note">الأصناف اللي أقرب صلاحية عليها رصيد قبل نهاية السنة. المتوقع بيعه = متوسط بيع اليوم في آخر 90 يوم × الأيام لحد أقرب صلاحية، ' +
          'والمطلوب تصريفه = رصيد أقرب صلاحية ناقص المتوقع بيعه (اللي هيفضل لما الصلاحية تخلص).</p>';
      },
      load: () => ui.call('/rpc/report_expiry_risk', { method: 'POST', body: { p: { year: Number(val('rpYear')), all: on('rpRiskAll') } } }).then((r) => ({
        sub: 'تقرير اصناف احتمال إنتهاء صلاحيتها لحد نهاية ' + r.year + (r.all ? ' - كل الأصناف' : ''), rows: r.rows, cols: RISK_COLS }))
    },
    'rep-charts': { title: 'رسومات بيانية', who: MANAGERS, charts: true },
    'rep-ratio': { title: 'تقرير مقارنة المشتريات بالنسبة للمبيعات', who: MANAGERS, ratio: true }
  };
  function formShell(r) {
    return '<div class="rp">' + r.form() +
      '<p id="rpMsg" class="it-msg" role="status"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn" data-act="show">' + (r.printer ? 'طباعة' : 'عرض التقرير') + ' <kbd dir="ltr">Enter</kbd></button><span class="it-sp"></span>' +
      '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div></div>';
  }
  function say(text, bad) {
    const m = $q('#rpMsg');
    if (!m) return;
    m.textContent = text || '';
    m.className = 'it-msg' + (bad ? ' ag-err' : '');
  }
  // قيم الاختيارات بتفضل: «خروج» من النتيجة بيرجّع نفس الاختيارات
  function keep() {
    const o = {};
    ui.body().querySelectorAll('input, select').forEach((e) => {
      const id = e.id || (e.name + ':' + e.value);
      o[id] = (e.type === 'checkbox' || e.type === 'radio') ? e.checked : e.value;
    });
    st.opts = o;
  }
  const now = (e) => (e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value + (e.validity.badInput ? '?' : ''));   // نص تاريخ مكتوب قيمته فاضية
  // was: القيم وقت ما الشاشة اتفتحت. اللي اتغيّر بعدها وهو مستني القايمة مابيرجعش للقديم لما القايمة توصل
  function restore(was) {
    if (!st.opts) return;
    ui.body().querySelectorAll('input, select').forEach((e) => {
      const id = e.id || (e.name + ':' + e.value);
      if (!(id in st.opts) || (was && was.has(e) && was.get(e) !== now(e))) return;
      if (e.type === 'checkbox' || e.type === 'radio') e.checked = st.opts[id]; else e.value = st.opts[id];
    });
  }

  function openForm() {
    const r = REPORTS[st.key];
    ui.openWindow(r.title, formShell(r), 'report');
    restore();
    const was = new Map();
    ui.body().querySelectorAll('input, select').forEach((e) => was.set(e, now(e)));
    st.wait = null; st.go = false;
    if (r.ready) {
      const w = r.ready().then(() => { if (st.wait === w && mine()) restore(was); }).catch((e) => { if (st.wait === w && e.message !== '401' && mine()) say(e.message, true); }).then(() => {
        if (st.wait !== w) return;
        st.wait = null;
        if (st.go && mine()) { st.go = false; show(); }
      });
      st.wait = w;
    }
    const first = $q('input:not([type=checkbox]):not([type=radio]), select, input');
    if (first) first.focus();
    wire();
  }

  function show() {
    if (st.wait) { st.go = true; say('بحسب…'); return; }   // قايمة الموردين أو التصنيفات لسه بتوصل: التقرير بيطلع أول ما توصل
    const r = REPORTS[st.key], token = ++st.seq;
    let job;
    try { job = r.load(); } catch (e) { say(e.message, true); return; }
    if (!r.direct) keep();
    say('بحسب…');
    const btn = $q('[data-act="show"]');
    if (btn) btn.disabled = true;
    job.then((res) => {
      if (token !== st.seq || !mine()) return;
      // زي فارما فلاي: مفيش نتيجة = رسالة والشاشة تفضل زي ما هي (التقارير اللي ليها شاشة اختيار)
      if (!r.direct && !(res.rows || []).length) { if (btn) btn.disabled = false; say('لا توجد نتائج بهذا التقرير', true); return; }
      if (r.printer) { if (btn) btn.disabled = false; printList(res); return; }
      const warn = r.warn && r.warn(res);
      if (warn) {
        say('');
        const bad = r.warnRows ? r.warnRows(res) : [];
        askForm(warn, () => openGrid(res), () => { if (btn) btn.disabled = false; },
          bad.length ? ['اعرضهم (' + bad.length + ')', () => openGrid(Object.assign({}, res, { sub: res.sub + r.warnSub, rows: bad }))] : null);
        return;
      }
      openGrid(res);
    }).catch((e) => {
      if (e.message === '401' || token !== st.seq || !mine()) return;
      if (btn) btn.disabled = false;
      say(e.message, true);
    });
  }

  // «طباعة محتويات المخزون»: ورقة زي قالب فارما فلاي (InventoryPrintW): اسم الصنف (أول 24 حرف) وسعر البيع، صنفين في السطر
  function printList(res) {
    const rows = res.rows || [], half = Math.ceil(rows.length / 2), cell = (x) => (x ? '<td>' + ui.esc(String(x[0] || '').slice(0, 24)) + '</td><td class="rp-sp">' + money(x[1]) + '</td>' : '<td></td><td></td>');
    const lines = [];
    for (let i = 0; i < half; i++) lines.push('<tr>' + cell(rows[2 * i]) + cell(rows[2 * i + 1]) + '</tr>');
    const name = (document.getElementById('pharmacyName') || {}).textContent || '';
    const paper = document.createElement('div');
    paper.className = 'rp-sheet';
    paper.innerHTML = (name ? '<h2>' + ui.esc(name) + '</h2>' : '') + '<h3>' + ui.esc(res.head) + '</h3>' +
      '<p class="rp-at">تاريخ الطباعة: <bdi dir="ltr">' + ui.esc(new Date().toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })) + '</bdi></p>' +
      '<table class="rp-stab"><thead><tr><th>اسم الصنف</th><th>سعر البيع</th><th>اسم الصنف</th><th>سعر البيع</th></tr></thead><tbody>' + lines.join('') + '</tbody></table>';
    ui.body().appendChild(paper);
    document.body.classList.add('cd-printing');
    paper.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); paper.remove(); }
    say('اتبعت للطباعة: ' + rows.length + ' صنف');
  }

  // الأصناف اللي تكلفتها أعلى من قيمة بيعها في تقرير المخزون، الأكبر فرق الأول
  function stockLoss(res) {
    const gap = (x) => Number(x.cost) - Number(x.value);
    return (res.rows || []).filter((x) => Number(x.value) > 0 && gap(x) > 0).sort((a, b) => gap(b) - gap(a));
  }

  // سؤال نعم/لا فوق شباك الاختيارات (Y / N / Enter / Esc = لا، والأسهم بين الزراير)، زي رسايل فارما فلاي.
  // extra = [اسم، دالة]: زرار تالت بين نعم ولا (S)، زي «اعرضهم» في تحذير تقرير المخزون
  function askForm(text, yes, no, extra) {
    const w = ui.body();
    if (!w) return;
    const box = document.createElement('div');
    box.className = 'sa-shade rp-ask';
    box.innerHTML = '<div class="sa-pop" role="alertdialog" aria-label="تأكيد"><div class="sa-popbar"><b>تأكيد</b></div><div class="sa-in">' +
      '<p class="sa-qtext">' + ui.esc(text) + '</p><div class="sa-acts"><button type="button" class="it-btn" data-ask="yes">نعم</button>' +
      (extra ? '<button type="button" class="it-btn it-soft" data-ask="list">' + ui.esc(extra[0]) + ' <kbd dir="ltr">S</kbd></button>' : '') +
      '<button type="button" class="it-btn it-soft" data-ask="no">لا</button></div></div></div>';
    w.appendChild(box);
    const done = (a) => { box.remove(); if (a === 'yes') yes(); else if (a === 'list') extra[1](); else no(); };
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-ask]'); if (b) { e.stopPropagation(); done(b.dataset.ask); } });
    box.rpKey = (e) => {
      const bs = Array.from(box.querySelectorAll('[data-ask]')), i = bs.indexOf(document.activeElement);
      // الشاشة يمين لشمال: الشمال = الزرار اللي بعده
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Tab') bs[(i + ((e.key === 'ArrowRight' || (e.key === 'Tab' && e.shiftKey)) ? bs.length - 1 : 1)) % bs.length].focus();
      else if (e.code === 'KeyY') done('yes');
      else if (e.code === 'KeyS' && extra) done('list');
      else if (e.code === 'KeyN' || e.key === 'Escape') done('no');
      else if (e.key === 'Enter') done(i < 0 ? 'yes' : bs[i].dataset.ask);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    box.querySelector('[data-ask="yes"]').focus();
  }
  document.addEventListener('keydown', (e) => {
    const box = ui && ui.on() && kind() === 'report' && ui.body() && ui.body().querySelector('.rp-ask');
    if (box) box.rpKey(e);
  }, true);

  // ------------------------------------------------------------------ شاشة النتيجة
  function openGrid(res) {
    const g = st.grid = { sub: res.sub, all: res.rows || [], cols: res.cols };
    reset();
    const btns = [['reset', 'الحالة الاساسية'], ['filter', 'فلتر متقدم']].concat(catCol(g.cols) ? [['cats', 'فئات الأصناف']] : []).concat([['include', 'احتواء الخلية'], ['exclude', 'عدم احتواء الخلية'], ['hide', 'حذف العمود'],
      ['total', 'الاجمالى'], ['excel', 'تحويل الى اكسل'], ['print', 'طباعة'], ['group', 'حذف المكرر وتجميع المحتوى'], ['graph', 'رسم بيانى'], ['back', 'خروج']]);
    const pharmacy = (document.getElementById('pharmacyName') || {}).textContent || '';
    ui.openWindow((REPORTS[st.key] || st).title,
      '<div class="rg">' +
        '<div class="rg-side cd-noprint">' + btns.map((b) => '<button type="button" class="it-btn' + (b[0] === 'back' ? ' it-soft' : '') + '" data-g="' + b[0] + '">' + b[1] + '</button>').join('') + '</div>' +
        '<div class="rg-main">' +
          '<div class="rg-head"><div><b class="rg-ph">' + ui.esc(pharmacy) + '</b><p class="rg-sub">' + ui.esc(g.sub) + '</p></div>' +
            '<div class="rg-pager cd-noprint hidden"><button type="button" class="it-btn it-soft" data-g="prev" aria-label="الصفحة اللى قبلها">‹</button><span id="rgPage" dir="ltr"></span>' +
              '<button type="button" class="it-btn it-soft" data-g="next" aria-label="الصفحة اللى بعدها">›</button></div>' +
            '<div class="rg-info"><input type="search" id="rgFind" class="cd-noprint" placeholder="بحث فى النتيجة" aria-label="بحث فى النتيجة">' + window.AgzaMedia.mic('#rgFind', 'قول اللي بتدوّر عليه') + '<span id="rgCount" dir="ltr"></span></div>' +
          '</div>' +
          '<div class="rg-wrap" tabindex="0"><table class="rg-table" dir="ltr"><thead></thead><tbody></tbody><tfoot></tfoot></table></div>' +
          '<p id="rpMsg" class="it-msg cd-noprint" role="status"></p>' +
        '</div></div><div class="sa-pops"></div>', 'repgrid');
    draw();
    wire();
    $q('.rg-wrap').focus();
  }

  function reset() {
    const g = st.grid;
    g.rows = g.all.slice(); g.view = g.cols.slice(); g.filters = []; g.sel = null; g.sort = null; g.totals = false; g.page = 0; g.find = ''; g.grouped = false; g.cats = null;
    g.baseCols = g.cols;
  }
  const raw = (row, c) => { const v = row[c.k]; return v === null || v === undefined ? '' : v; };
  const text = (row, c) => {
    const v = raw(row, c);
    if (v === '') return '';
    if (c.t === 'm') return money(v);
    if (c.t === 'q') return qty(v);
    if (c.t === 'd') return String(v).replace(/-/g, '/');
    if (c.t === 'e') return String(v).slice(0, 7).replace('-', '/');
    return String(v);
  };

  function apply() {
    const g = st.grid;
    let rows = g.base || g.all;
    g.filters.forEach((f) => { rows = rows.filter(f); });
    if (g.cats) rows = rows.filter((r) => g.cats.has(catOf(r, g.cats.col)));
    if (g.find) {
      const q = g.find.toLowerCase();
      const hit = rows.filter((r) => g.view.some((c) => text(r, c).toLowerCase().indexOf(q) >= 0));
      // مفيش بالحروف زي ما هي: بنطق اسم الصنف (المتقال بالعربي)
      rows = hit.length || !g.view.some((c) => c.k === 'name') ? hit : window.AgzaMedia.soundNames(g.find, rows, (r) => r.name, 500);
    }
    if (g.sort) {
      const c = g.sort.col, dir = g.sort.dir, num = c.t === 'm' || c.t === 'q' || !!c.sk;   // sk: عمود نصه «عبوات : أجزاء» بيترتب برقم إجمالي الوحدات
      rows = rows.slice().sort((a, b) => {
        const x = c.sk ? a[c.sk] : raw(a, c), y = c.sk ? b[c.sk] : raw(b, c);
        const d = num || (typeof x === 'number' && typeof y === 'number') ? Number(x || 0) - Number(y || 0) : String(x).localeCompare(String(y), 'ar', { numeric: true });
        return d * dir;
      });
    }
    g.rows = rows;
  }

  function draw() {
    const g = st.grid, cols = g.view, pages = Math.max(1, Math.ceil(g.rows.length / PAGE));
    if (g.page >= pages) g.page = pages - 1;
    const from = g.page * PAGE;
    const cls = (c) => (c.t === 'm' || c.t === 'q' ? ' class="n"' : '');
    $q('.rg-table thead').innerHTML = '<tr>' + cols.map((c, i) => '<th data-col="' + i + '"' + (g.sel && g.sel.col === c.k ? ' class="sel"' : '') + '><bdi>' + ui.esc(c.h) + '</bdi>' +
      (g.sort && g.sort.col === c ? (g.sort.dir > 0 ? ' ▲' : ' ▼') : '') + '</th>').join('') + '</tr>';
    $q('.rg-table tbody').innerHTML = g.rows.slice(from, from + PAGE).map((r, j) => '<tr>' + cols.map((c, i) =>
      '<td data-r="' + (from + j) + '" data-col="' + i + '"' + cls(c) + '>' + (c.k === 'name' && r.code ? window.AgzaMedia.pic(r.code) : '') + '<bdi>' + ui.esc(text(r, c)) + '</bdi></td>').join('') + '</tr>').join('') ||
      '<tr><td class="rg-none" colspan="' + cols.length + '"><bdi>' + ((g.base || g.all).length ? 'لم يثمر البحث عن وجود نتائج' : 'لا توجد نتائج بهذا التقرير') + '</bdi></td></tr>';   // نصوص فارما فلاي
    $q('.rg-table tfoot').innerHTML = g.totals ? '<tr>' + cols.map((c, i) => {
      if (c.s) return '<td class="n">' + (c.t === 'm' ? money : qty)(g.rows.reduce((a, r) => a + Number(r[c.k] || 0), 0)) + '</td>';
      return '<td>' + (i === 0 ? '<bdi>الاجمالى</bdi>' : '') + '</td>';
    }).join('') + '</tr>' : '';
    $q('#rgCount').textContent = 'Showing ' + g.rows.length + ' out of ' + (g.base || g.all).length;
    const cn = g.cats ? Array.from(g.cats) : [];
    $q('.rg-sub').textContent = (g.sub || '') + (cn.length ? ' · ' + g.cats.col.h + ': ' + cn.slice(0, 3).join('، ') + (cn.length > 3 ? ' و' + (cn.length - 3) + ' غيرهم' : '') : '');
    $q('.rg-pager').classList.toggle('hidden', pages < 2);
    $q('#rgPage').textContent = (g.page + 1) + ' of ' + pages;
    const td = g.sel && g.sel.r !== null ? $q('td[data-r="' + g.sel.r + '"][data-col="' + cols.findIndex((c) => c.k === g.sel.col) + '"]') : null;
    if (td) td.classList.add('sel');
  }
  const refresh = () => { apply(); st.grid.page = 0; st.grid.sel = st.grid.sel ? { col: st.grid.sel.col, r: null, v: st.grid.sel.v } : null; draw(); };

  function selected(needCell) {
    const g = st.grid;
    const c = g.sel && g.view.find((x) => x.k === g.sel.col);
    if (!c || (needCell && g.sel.v === undefined)) { say(needCell ? 'دوس على خلية فى الجدول الأول' : 'دوس على خلية فى العمود الأول', true); return null; }
    return c;
  }

  // «حذف المكرر وتجميع المحتوى»: سطر لكل قيمة في العمود المختار، والأعمدة اللي بتتجمع بتتجمع
  function group() {
    const c = selected(false);
    if (!c) return;
    const g = st.grid, map = new Map(), sums = g.view.filter((x) => x.s && x !== c);
    g.rows.forEach((r) => {
      const key = text(r, c);
      let o = map.get(key);
      if (!o) { o = { _n: 0 }; o[c.k] = r[c.k]; sums.forEach((s) => { o[s.k] = 0; }); map.set(key, o); }
      o._n += 1;
      sums.forEach((s) => { o[s.k] += Number(r[s.k] || 0); });
    });
    g.base = Array.from(map.values()).map((o) => { sums.forEach((s) => { o[s.k] = Math.round(o[s.k] * 100) / 100; }); return o; });
    g.view = [c, C('_n', 'عدد السطور', 'q', 1)].concat(sums);
    g.filters = []; g.sort = null; g.find = ''; g.sel = null; g.grouped = true; g.cats = null;
    $q('#rgFind').value = '';
    refresh();
  }

  const pops = () => $q('.sa-pops');
  const closePop = () => { pops().innerHTML = ''; };
  function openFilter() {
    const g = st.grid;
    const opts = g.view.map((c) => '<option value="' + c.k + '"' + (g.sel && g.sel.col === c.k ? ' selected' : '') + '>' + ui.esc(c.h) + '</option>').join('');
    pops().innerHTML = '<div class="sa-shade"><div class="sa-pop" data-name="rpfilter" role="dialog" aria-label="فلتر متقدم" tabindex="-1">' +
      '<div class="sa-popbar"><b>فلتر متقدم</b><button type="button" class="sa-x1" data-g="popclose" aria-label="قفل">×</button></div><div class="sa-in rp-filter">' +
      '<label>العمود<select id="rfCol">' + opts + '</select></label>' +
      // الشروط الست بتاعة فارما فلاي (و«يحتوى على» زيادة)، وقايمة بقيم العمود
      '<label>الشرط<select id="rfOp">' + FOPS.map((o) => '<option value="' + o[0] + '">' + o[1] + '</option>').join('') + '</select></label>' +
      '<label>القيمة<input type="text" id="rfVal" list="rfList' + FORM + '" autocomplete="off"></label>' +
      '<label class="rf-to hidden">الى<input type="text" id="rfVal2" list="rfList' + FORM + '" autocomplete="off"></label><datalist id="rfList' + FORM + '"></datalist>' +
      '<p class="sa-err ag-err rf-err" role="alert"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn" data-g="filtergo">موافق <kbd dir="ltr">Enter</kbd></button></div></div></div></div>';
    const fill = () => {
      const c = g.view.find((x) => x.k === val('rfCol'));
      const seen = new Set();
      (g.base || g.all).forEach((r) => { if (c && seen.size < 300) { const t = text(r, c); if (t !== '') seen.add(t); } });
      $q('#rfList' + FORM).innerHTML = Array.from(seen).sort((a, b) => a.localeCompare(b, 'ar', { numeric: true })).map((t) => '<option value="' + ui.esc(t) + '">').join('');
    };
    const two = () => { $q('.rf-to').classList.toggle('hidden', val('rfOp') !== 'between'); $q('.rf-err').textContent = ''; };
    $q('#rfCol').addEventListener('change', fill);
    $q('#rfOp').addEventListener('change', two);
    fill(); two();
    $q('#rfVal').focus();
  }
  const FOPS = [['eq', 'يساوى'], ['between', 'من … الى'], ['gt', 'أكبر من'], ['ge', 'أكبر من أو يساوى'], ['lt', 'أصغر من'], ['le', 'أصغر من أو يساوى'], ['has', 'يحتوى على']];
  // قيمة الفلتر بنوع العمود: رقم، أو تاريخ (2031-01-15 / 15/01/2031 / 2031/01/15، والصلاحية شهر/سنة)، أو كلام
  function filterKey(c, v) {
    const t = ascii(v).trim();
    if (c.t === 'd' || c.t === 'e') {
      let m = t.match(/^(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2}))?$/), y, mo, d;
      if (m) { y = m[1]; mo = m[2]; d = m[3]; } else if ((m = t.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/))) { d = m[1]; mo = m[2]; y = m[3]; }
      else if ((m = t.match(/^(\d{1,2})[-/](\d{4})$/))) { mo = m[1]; y = m[2]; } else return null;
      const p2 = (x) => String(x).padStart(2, '0');
      if (Number(mo) < 1 || Number(mo) > 12) return null;
      return c.t === 'e' || !d ? y + '-' + p2(mo) : y + '-' + p2(mo) + '-' + p2(d);
    }
    const n = Number(t.replace(/,/g, ''));
    return t !== '' && isFinite(n) ? n : (c.t === 'm' || c.t === 'q' ? null : t.toLowerCase());
  }
  function addFilter() {
    const g = st.grid, c = g.view.find((x) => x.k === val('rfCol')), op = val('rfOp'), v = val('rfVal'), v2 = val('rfVal2');
    const err = (t) => { $q('.rf-err').textContent = t; $q('#rfVal').select(); };
    if (!c || !v) return;
    if (op === 'between' && !v2) { err('Please supply 2 values'); return; }
    const low = v.toLowerCase();
    if (op === 'has') {
      g.filters.push((r) => text(r, c).toLowerCase().indexOf(low) >= 0);
    } else {
      const a = filterKey(c, v), b = op === 'between' ? filterKey(c, v2) : null;
      const date = c.t === 'd' || c.t === 'e';
      // نص فارما فلاي: القيمة لازم من نوع العمود (رقم لعمود أرقام، تاريخ لعمود تواريخ)
      if (a === null || (op === 'between' && b === null) || (op !== 'eq' && !date && typeof a !== 'number' && (c.t === 'm' || c.t === 'q'))) { err('يجب ادخال قيمة من نفس نوع العمود المراد المقارنة به'); return; }
      const key = (r) => {
        const x = raw(r, c);
        if (x === '') return null;
        if (date) return String(x).slice(0, String(a).length);
        return typeof a === 'number' && isFinite(Number(x)) ? Number(x) : text(r, c).toLowerCase();
      };
      const cmp = (x, y) => (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar', { numeric: true }));
      g.filters.push((r) => {
        if (op === 'eq' && text(r, c).toLowerCase() === low) return true;
        const x = key(r);
        if (x === null) return false;
        const d = cmp(x, a);
        if (op === 'eq') return d === 0;
        if (op === 'gt') return d > 0;
        if (op === 'ge') return d >= 0;
        if (op === 'lt') return d < 0;
        if (op === 'le') return d <= 0;
        const lo = cmp(a, b) <= 0 ? a : b, hi = lo === a ? b : a;
        return cmp(x, lo) >= 0 && cmp(x, hi) <= 0;
      });
    }
    closePop();
    refresh();
  }

  // «فئات الأصناف» (فارما فلاي CatsSelect): «ضع علامة صح امام فئات الأصناف» + «أختيار الكل»، من الفئات اللي في النتيجة نفسها بعدد سطورها.
  // «موافق» = النتيجة على الفئات المعلّمة بس (والإجمالي والطباعة والاكسل عليها)، والعنوان بيقول الفئات. الكل = من غير فلتر
  const NOCAT = 'من غير تصنيف';
  const catCol = (cols) => cols.find((x) => x.k === 'category') || cols.find((x) => x.k === 'main_category') || null;
  const catOf = (r, c) => text(r, c) || NOCAT;
  function openCats() {
    const g = st.grid, c = catCol(g.view);
    if (!c) { say(g.grouped ? 'النتيجة متجمعة على عمود تانى: «الحالة الاساسية» الأول' : 'عمود التصنيف اتحذف: «الحالة الاساسية» الأول', true); return; }
    const n = new Map();
    let rows = g.base || g.all;
    g.filters.forEach((f) => { rows = rows.filter(f); });
    rows.forEach((r) => { const k = catOf(r, c); n.set(k, (n.get(k) || 0) + 1); });
    const keys = Array.from(n.keys()).sort((a, b) => (a === NOCAT) - (b === NOCAT) || a.localeCompare(b, 'ar', { numeric: true }));
    const on1 = (k) => !g.cats || g.cats.col !== c || g.cats.has(k);
    pops().innerHTML = '<div class="sa-shade"><div class="sa-pop rg-cats" data-name="rpcats" role="dialog" aria-label="فئات الأصناف" tabindex="-1">' +
      '<div class="sa-popbar"><b>فئات الأصناف</b><button type="button" class="sa-x1" data-g="popclose" aria-label="قفل">×</button></div><div class="sa-in">' +
      '<p class="rc-q">ضع علامة صح امام فئات الأصناف المطلوبة <small class="ag-muted">(' + ui.esc(c.h) + ')</small></p>' +
      '<label class="rp-check rc-all"><input type="checkbox" id="rcAll"' + (keys.every(on1) ? ' checked' : '') + '><span>أختيار الكل</span></label>' +
      '<div class="rp-picks rc-list" role="group" aria-label="الفئات">' + keys.map((k) => '<label class="rp-check"><input type="checkbox" name="rcCat" value="' + ui.esc(k) + '"' + (on1(k) ? ' checked' : '') + '>' +
        '<span dir="auto">' + ui.esc(k) + '</span><small class="ag-muted" dir="ltr">' + n.get(k) + '</small></label>').join('') + '</div>' +
      '<p class="sa-err ag-err rc-err" role="alert"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn" data-g="catsgo">موافق <kbd dir="ltr">Enter</kbd></button><span class="it-sp"></span>' +
      '<button type="button" class="it-btn it-soft" data-g="popclose">خروج</button></div></div></div></div>';
    st.catCol = c;
    const first = $q('.rg-cats input[name="rcCat"]');
    (first || $q('.rg-cats')).focus();
  }
  function catsGo() {
    const g = st.grid, box = $q('.rg-cats');
    if (!box) return;
    const all = [...box.querySelectorAll('input[name="rcCat"]')], on = all.filter((e) => e.checked).map((e) => e.value);
    if (!on.length) { box.querySelector('.rc-err').textContent = 'اختار فئة واحدة على الأقل'; return; }
    if (on.length === all.length) g.cats = null;
    else { g.cats = new Set(on); g.cats.col = st.catCol; }
    closePop();
    refresh();
  }

  const loadXl = () => window.AgzaMedia.xlsx();
  function excel() {
    const g = st.grid, title = (REPORTS[st.key] || st).title.replace(/[\\/:*?"<>|[\]…؟]/g, ' ').replace(/\s+/g, ' ').trim();
    const aoa = [g.view.map((c) => c.h)].concat(g.rows.map((r) => g.view.map((c) => {
      const v = raw(r, c);
      return v !== '' && (c.t === 'm' || c.t === 'q') ? Number(v) : text(r, c);
    })));
    say('بجهز ملف اكسل…');
    loadXl().then((X) => {
      const wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), title.slice(0, 31));
      X.writeFile(wb, title + ' ' + today() + '.xlsx');
      say('الملف نزل فى التنزيلات');
    }).catch(() => say('ملف اكسل مااتعملش', true));
  }

  // الطباعة: النتيجة كلها (مش الصفحة اللي على الشاشة بس)، لحد 5000 سطر
  function print() {
    const g = st.grid;
    if (g.rows.length > 5000) { say('النتيجة ' + g.rows.length + ' سطر: صغّرها بالفلتر قبل الطباعة (أو نزّلها اكسل)', true); return; }
    const el = $q('.rg'), was = g.page;
    // تحذير فارما فلاي لو الأعمدة أعرض من الورقة (A4 بالعرض ≈ 1050 بكسل)؛ الطباعة بتكمل والخط بيصغر
    say($q('.rg-table').scrollWidth > 1050 ? 'عرض التقرير اكبر من عرض ورقة الطباعة' : '', true);
    const body = $q('.rg-table tbody'), keepHtml = body.innerHTML;
    body.innerHTML = g.rows.map((r) => '<tr>' + g.view.map((c) => '<td' + (c.t === 'm' || c.t === 'q' ? ' class="n"' : '') + '><bdi>' + ui.esc(text(r, c)) + '</bdi></td>').join('') + '</tr>').join('');
    document.body.classList.add('cd-printing');
    el.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); el.classList.remove('cd-print'); body.innerHTML = keepHtml; g.page = was; }
  }

  // ------------------------------------------------------------------ «رسم بيانى» من جدول النتيجة (GraphForm فى فارما فلاي)
  // العمود المختار (أرقام) على السطور اللى ظاهرة بترتيبها: «تمثيل بالأعمدة» أو «تمثيل بالخط المنكسر»، و«طباعة».
  // أعمدة رفيعة بلون واحد من خط الصفر (السالب تحته)، تحتها رقم السطر، وأكبر قيمة مكتوبة فوقها؛ الباقى بالوقوف على العمود.
  const GRAPH_MAX = 200;
  function graph() {
    const g = st.grid, c = selected(false);
    if (!c) return;
    if (c.t !== 'm' && c.t !== 'q') { say('اختار عمود فيه أرقام (دوس على خلية فيه)', true); return; }
    if (!g.rows.length) { say('لا توجد نتائج بهذا التقرير', true); return; }
    const lab = g.view.find((x) => x.k === 'name') || g.view.find((x) => x !== c && x.t !== 'm' && x.t !== 'q') || null;
    st.graph = { c: c, lab: lab, rows: g.rows.slice(0, GRAPH_MAX) };
    pops().innerHTML = '<div class="sa-shade"><div class="sa-pop rg-graph" data-name="rpgraph" role="dialog" aria-label="رسم بيانى" tabindex="-1">' +
      '<div class="sa-popbar"><b>رسم بيانى</b><button type="button" class="sa-x1" data-g="popclose" aria-label="قفل">×</button></div><div class="sa-in">' +
      '<div class="rc-modes cd-noprint">' + radio('rgShape', 'bar', 'تمثيل بالأعمدة', true) + radio('rgShape', 'line', 'تمثيل بالخط المنكسر') + '</div>' +
      '<h3 class="rc-title"><bdi>' + ui.esc(c.h) + '</bdi>' + (lab ? ' <small class="ag-muted">على <bdi>' + ui.esc(lab.h) + '</bdi></small>' : '') + '</h3>' +
      '<p class="rc-sub"><bdi>' + ui.esc(g.sub || '') + '</bdi></p>' +
      '<div class="rc-plot" dir="ltr"><svg class="rc-svg" role="img"></svg><div class="rc-tip" dir="rtl" hidden></div></div>' +
      (g.rows.length > GRAPH_MAX ? '<p class="ag-muted rg-gmore">الرسم لأول ' + GRAPH_MAX + ' سطر من ' + g.rows.length + ': صغّر النتيجة بالفلتر</p>' : '') +
      '<div class="it-bottom cd-noprint"><span class="it-sp"></span><button type="button" class="it-btn" data-g="gprint">طباعة</button>' +
      '<button type="button" class="it-btn it-soft" data-g="popclose">خروج</button></div></div></div></div>';
    drawGraph();
    $q('.rg-graph').focus();
  }
  function drawGraph() {
    const gr = st.graph, svg = $q('.rg-graph .rc-svg');
    if (!gr || !svg) return;
    const W = Math.max(260, $q('.rg-graph .rc-plot').clientWidth), H = 260, L = 64, R = 8, T = 20, B = 24, n = gr.rows.length;
    const v = gr.rows.map((r) => Number(raw(r, gr.c)) || 0);
    const hi = Math.max(0, Math.max.apply(null, v)), lo = Math.min(0, Math.min.apply(null, v)), span = hi - lo || 1;
    const mag = Math.pow(10, Math.floor(Math.log10(span))), step = [1, 2, 2.5, 5, 10].map((k) => k * mag / 2).find((s) => span / s <= 5) || mag * 5;
    const top = Math.ceil(hi / step) * step, bot = Math.floor(lo / step) * step, range = top - bot || step;
    const y = (x) => T + (H - T - B) * (top - x) / range, y0 = y(0);
    const slot = (W - L - R) / n, bw = Math.max(1, Math.min(34, slot - 2));
    const line = !!($q('input[name="rgShape"][value="line"]') || {}).checked;
    const every = Math.max(1, Math.ceil(26 / slot));
    svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('aria-label', 'رسم بيانى: ' + gr.c.h + ' (الأرقام فى الجدول)');
    let out = '';
    for (let i = 0; bot + i * step <= top + step / 2; i++) {
      const k = Math.round((bot + i * step) * 100) / 100;
      out += '<line class="' + (k === 0 && bot < 0 ? 'rc-zero' : 'rc-grid') + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(k) + '" y2="' + y(k) + '"></line>' +
        '<text class="rc-axis" x="' + (L - 6) + '" y="' + (y(k) + 4) + '" text-anchor="end">' + qty(k) + '</text>';
    }
    const mid = (i) => L + slot * i + slot / 2;
    if (line && n > 1) out += '<polyline class="rc-line" points="' + v.map((x, i) => mid(i) + ',' + y(x)).join(' ') + '"></polyline>';
    const best = v.indexOf(Math.max.apply(null, v)), worst = v.indexOf(Math.min.apply(null, v));
    v.forEach((x, i) => {
      const left = L + slot * i + (slot - bw) / 2, h = Math.abs(y(x) - y0), rad = Math.min(4, bw / 2, h);
      if (line) out += '<circle class="rc-dot" data-i="' + i + '" cx="' + mid(i) + '" cy="' + y(x) + '" r="' + (n > 60 ? 2.5 : 4) + '"></circle>';
      else if (h > 0 && x > 0) out += '<path class="rc-bar" data-i="' + i + '" d="M' + left + ' ' + y0 + 'v' + -(h - rad) + 'q0 ' + -rad + ' ' + rad + ' ' + -rad + 'h' + (bw - 2 * rad) + 'q' + rad + ' 0 ' + rad + ' ' + rad + 'v' + (h - rad) + 'z"></path>';
      else if (h > 0) out += '<path class="rc-bar" data-i="' + i + '" d="M' + left + ' ' + y0 + 'v' + (h - rad) + 'q0 ' + rad + ' ' + rad + ' ' + rad + 'h' + (bw - 2 * rad) + 'q' + rad + ' 0 ' + rad + ' ' + -rad + 'v' + -(h - rad) + 'z"></path>';
      if ((i === best && x > 0) || (i === worst && x < 0)) {
        out += '<text class="rc-val" x="' + Math.min(W - R - 26, Math.max(L + 26, mid(i))) + '" y="' + (x < 0 ? y(x) + 15 : y(x) - 6) + '" text-anchor="middle">' + qty(x) + '</text>';
      }
      if (i % every === 0) out += '<text class="rc-axis" x="' + mid(i) + '" y="' + (H - 7) + '" text-anchor="middle">' + (i + 1) + '</text>';
      out += '<rect class="rc-hit" data-i="' + i + '" x="' + (L + slot * i) + '" y="' + T + '" width="' + slot + '" height="' + (H - T - B) + '"></rect>';
    });
    svg.innerHTML = out;
  }
  function graphTip(i) {
    const t = $q('.rg-graph .rc-tip'), gr = st.graph;
    if (!t || !gr) return;
    $q('.rg-graph .rc-svg').querySelectorAll('.on').forEach((x) => x.classList.remove('on'));
    if (i === null) { t.hidden = true; return; }
    const r = gr.rows[i], mark = $q('.rg-graph [data-i="' + i + '"]:not(.rc-hit)'), hit = $q('.rg-graph .rc-hit[data-i="' + i + '"]');
    if (mark) mark.classList.add('on');
    t.innerHTML = '<b><bdi>' + ui.esc(gr.lab ? text(r, gr.lab) : 'سطر ' + (i + 1)) + '</bdi></b><span>' + ui.esc(gr.c.h) + ' <bdi>' + ui.esc(text(r, gr.c)) + '</bdi></span>';
    t.hidden = false;
    const x = Number(hit.getAttribute('x')) + Number(hit.getAttribute('width')) / 2;
    t.style.left = Math.max(0, Math.min($q('.rg-graph .rc-plot').clientWidth - t.offsetWidth, x - t.offsetWidth / 2)) + 'px';
  }
  // «طباعة» الرسم لوحده (العنوان والفترة فوقه)
  function printGraph() {
    const el = $q('.rg-graph');
    if (!el) return;
    graphTip(null);
    document.body.classList.add('cd-printing');
    el.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); el.classList.remove('cd-print'); }
  }

  function gridAct(a) {    const g = st.grid;
    say('');
    if (a === 'reset') { g.base = null; reset(); $q('#rgFind').value = ''; refresh(); } else
    if (a === 'filter') openFilter(); else
    if (a === 'cats') openCats(); else
    if (a === 'catsgo') catsGo(); else
    if (a === 'include' || a === 'exclude') {
      const c = selected(true);
      if (!c) return;
      const v = g.sel.v;
      g.filters.push((r) => (text(r, c) === v) === (a === 'include'));
      refresh();
    } else
    if (a === 'hide') {
      const c = selected(false);
      if (!c || g.view.length < 2) return;
      g.view = g.view.filter((x) => x !== c);
      g.sel = null;
      if (g.sort && g.sort.col === c) g.sort = null;
      refresh();
    } else
    if (a === 'total') { g.totals = !g.totals; draw(); } else
    if (a === 'excel') excel(); else
    if (a === 'print') print(); else
    if (a === 'group') group(); else
    if (a === 'graph') graph(); else
    if (a === 'gprint') printGraph(); else
    if (a === 'prev') { if (g.page) { g.page -= 1; draw(); $q('.rg-wrap').scrollTop = 0; } } else
    if (a === 'next') { if ((g.page + 1) * PAGE < g.rows.length) { g.page += 1; draw(); $q('.rg-wrap').scrollTop = 0; } } else
    if (a === 'popclose') closePop(); else
    if (a === 'filtergo') addFilter(); else
    if (a === 'back') { st.seq++; if (st.back) st.back(); else if (REPORTS[st.key].direct) ui.closeWindow(); else openForm(); }
  }

  // ------------------------------------------------------------------ «رسومات بيانية»: متوسط البيع فى اليوم (24 شهر / 12 / سنة) أو أيام شهر
  const whole = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
  // mode: من القايمة («رسومات بيانية توضيحية» ← البند)، ومن غيرها «اخر 12 شهر»
  function openCharts(mode) {
    const d = new Date(), m = ['24', '12', 'year', 'month'].indexOf(mode) >= 0 ? mode : '12';
    ui.openWindow(REPORTS['rep-charts'].title,
      '<div class="rp rp-chart"><div class="rp-box rc-modes cd-noprint">' + radio('rpMode', '24', 'اخر 24 شهر', m === '24') + radio('rpMode', '12', 'اخر 12 شهر', m === '12') +
      radio('rpMode', 'year', 'شهور سنة', m === 'year') + radio('rpMode', 'month', 'ايام شهر', m === 'month') +
      '<select id="rpMonth" aria-label="الشهر">' + MONTHS.map((m, i) => '<option value="' + (i + 1) + '"' + (i === d.getMonth() ? ' selected' : '') + '>' + m + '</option>').join('') + '</select>' +
      '<select id="rpYear" aria-label="السنة"><option>' + d.getFullYear() + '</option></select>' + check('rpLine', 'تمثيل بالخط المنكسر') + '</div>' +
      '<h3 class="rc-title"></h3><p class="rc-sub"></p><div class="rc-plot" dir="ltr"><svg class="rc-svg" role="img"></svg><div class="rc-tip" dir="rtl" hidden></div></div>' +
      '<div class="rc-tablewrap"><table class="rp-months rc-table"><thead></thead><tbody></tbody></table></div>' +
      '<p id="rpMsg" class="it-msg cd-noprint" role="status"></p><div class="it-bottom cd-noprint"><span class="it-sp"></span><button type="button" class="it-btn" data-act="print">طباعة</button>' +
      '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div></div>', 'report');
    wire();
    chart();
  }
  const chartMode = () => { const e = $q('input[name="rpMode"]:checked'); return e ? e.value : '12'; };
  function chart() {
    const token = ++st.seq, mode = chartMode();
    $q('#rpMonth').hidden = mode !== 'month';
    $q('#rpYear').hidden = mode !== 'month' && mode !== 'year';
    say('بحسب…');
    ui.call('/rpc/report_chart', { method: 'POST', body: { p: { mode: mode, year: val('rpYear'), month: val('rpMonth') } } }).then((r) => {
      if (token !== st.seq || !mine()) return;
      const now = new Date().getFullYear(), years = [];
      for (let y = Math.max(now, r.year); y >= Math.min(r.first_year, r.year); y--) years.push('<option' + (y === r.year ? ' selected' : '') + '>' + y + '</option>');
      $q('#rpYear').innerHTML = years.join('');
      st.chart = r;
      const days = r.mode === 'month';
      $q('.rc-title').textContent = days ? 'مبيعات كل يوم' : 'متوسط البيع فى اليوم';
      $q('.rc-table thead').innerHTML = days ? '<tr><th>اليوم</th><th>المبيعات</th></tr>' : '<tr><th>الشهر</th><th>المبيعات</th><th>عدد الأيام</th><th>متوسط اليوم</th></tr>';
      $q('.rc-table tbody').innerHTML = r.points.slice().reverse().map((p) => '<tr><th>' + pointName(p) + '</th><td dir="ltr">' + whole(p.total) + '</td>' +
        (days ? '' : '<td dir="ltr">' + p.days + '</td><td dir="ltr">' + whole(p.avg) + '</td>') + '</tr>').join('');
      draw1();
      say(r.points.length ? '' : 'مفيش مبيعات فى الفترة دى');
    }).catch((e) => { if (e.message !== '401' && token === st.seq && mine()) say(e.message, true); });
  }
  const pointName = (p) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(p.start); return st.chart.mode === 'month' ? dmy(p.start) : MONTHS[Number(m[2]) - 1] + ' ' + m[1]; };
  // «طباعة» زي فارما فلاي: الرسم والجدول، وتحت العنوان الفترة اللى اتختارت
  function printChart() {
    const el = $q('.rp-chart'), r = st.chart;
    if (!el || !r || !r.points.length) { say('مفيش رسم يتطبع', true); return; }
    const lab = ($q('input[name="rpMode"]:checked + span') || {}).textContent || '';
    $q('.rc-sub').textContent = lab + (r.mode === 'month' ? ' ' + MONTHS[r.month - 1] + ' ' + r.year : r.mode === 'year' ? ' ' + r.year : '');
    document.body.classList.add('cd-printing');
    el.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); el.classList.remove('cd-print'); }
  }
  // أعمدة رفيعة بلون واحد: القيمة على الأعلى وعلى آخر عمود بس، والباقى بالوقوف عليه (أو من الجدول تحت)
  // «تمثيل بالخط المنكسر»: نفس النقط بخط 2px ونقطة على كل شهر/يوم
  function draw1() {
    const svg = $q('.rc-svg'), r = st.chart;
    if (!svg || !r) return;
    const W = Math.max(280, $q('.rc-plot').clientWidth), H = 240, L = 52, R = 6, T = 18, B = 34, pts = r.points, n = pts.length;
    svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('aria-label', $q('.rc-title').textContent + ': الأرقام فى الجدول تحت');
    if (!n) { svg.innerHTML = ''; return; }
    const v = pts.map((p) => Math.max(0, Number(r.mode === 'month' ? p.total : p.avg)));
    const top = Math.max.apply(null, v) || 1;
    const mag = Math.pow(10, Math.floor(Math.log10(top))), step = [1, 2, 2.5, 5, 10].map((k) => k * mag / 2).find((s) => top / s <= 4) || mag * 5;
    const max = Math.ceil(top / step) * step;
    const slot = (W - L - R) / n, bw = Math.max(2, Math.min(34, slot - 2));
    const y = (val1) => T + (H - T - B) * (1 - val1 / max);
    const every = Math.max(1, Math.ceil((r.mode === 'year' ? 52 : r.mode === 'month' ? 18 : 40) / slot));
    // تحت العمود: رقم اليوم أو الشهر؛ والسنة سطر تانى تحت أول عمود وتحت يناير (فى «اخر كذا شهر»)
    const part = (p) => /^(\d{4})-(\d{2})-(\d{2})/.exec(p.start);
    const label = (p) => String(Number(part(p)[r.mode === 'month' ? 3 : 2]));
    const yearUnder = (p, i) => (r.mode === '12' || r.mode === '24') && (i === 0 || part(p)[2] === '01') ? part(p)[1] : '';
    let out = '';
    for (let g = 0; g <= max + step / 2; g += step) {
      out += '<line class="rc-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(g) + '" y2="' + y(g) + '"></line>' +
        '<text class="rc-axis" x="' + (L - 6) + '" y="' + (y(g) + 4) + '" text-anchor="end">' + whole(g) + '</text>';
    }
    const best = v.indexOf(Math.max.apply(null, v)), line = !!($q('#rpLine') || {}).checked;
    if (line && n > 1) out += '<polyline class="rc-line" points="' + pts.map((p, i) => (L + slot * i + slot / 2) + ',' + y(v[i])).join(' ') + '"></polyline>';
    pts.forEach((p, i) => {
      const x = L + slot * i + (slot - bw) / 2, h = H - B - y(v[i]), rad = Math.min(4, bw / 2, h);
      if (line) out += '<circle class="rc-dot" data-i="' + i + '" cx="' + (x + bw / 2) + '" cy="' + y(v[i]) + '" r="' + (n > 40 ? 3 : 4.5) + '"></circle>';
      else if (h > 0) out += '<path class="rc-bar" data-i="' + i + '" d="M' + x + ' ' + (H - B) + 'v' + -(h - rad) + 'q0 ' + -rad + ' ' + rad + ' ' + -rad + 'h' + (bw - 2 * rad) + 'q' + rad + ' 0 ' + rad + ' ' + rad + 'v' + (h - rad) + 'z"></path>';
      if (i === best || (i === n - 1 && best !== n - 1 && (n - 1 - best) * slot > 48)) out += '<text class="rc-val" x="' + Math.min(W - R - 22, Math.max(L + 22, x + bw / 2)) + '" y="' + (y(v[i]) - 5) + '" text-anchor="middle">' + whole(v[i]) + '</text>';
      if (i % every === 0 || yearUnder(p, i)) out += '<text class="rc-axis" x="' + (x + bw / 2) + '" y="' + (H - 19) + '" text-anchor="middle">' + label(p) + '</text>';
      if (yearUnder(p, i) && (i > 0 || n < 2 || !yearUnder(pts[1], 1))) out += '<text class="rc-axis rc-year" x="' + (x + bw / 2) + '" y="' + (H - 5) + '" text-anchor="middle">' + yearUnder(p, i) + '</text>';
      out += '<rect class="rc-hit" data-i="' + i + '" x="' + (L + slot * i) + '" y="' + T + '" width="' + slot + '" height="' + (H - T - B) + '"></rect>';
    });
    svg.innerHTML = out;
  }
  function tip(i) {
    const t = $q('.rc-tip'), r = st.chart;
    if (!t || !r) return;
    $q('.rc-svg').querySelectorAll('.rc-bar.on, .rc-dot.on').forEach((x) => x.classList.remove('on'));
    if (i === null) { t.hidden = true; return; }
    const p = r.points[i], bar = $q('.rc-bar[data-i="' + i + '"], .rc-dot[data-i="' + i + '"]'), hit = $q('.rc-hit[data-i="' + i + '"]');
    if (bar) bar.classList.add('on');
    t.innerHTML = '<b>' + pointName(p) + '</b>' + (r.mode === 'month' ? '<span>المبيعات <bdi>' + whole(p.total) + '</bdi></span>' :
      '<span>متوسط اليوم <bdi>' + whole(p.avg) + '</bdi></span><span>المبيعات <bdi>' + whole(p.total) + '</bdi> فى ' + p.days + ' يوم</span>');
    t.hidden = false;
    const x = Number(hit.getAttribute('x')) + Number(hit.getAttribute('width')) / 2;
    t.style.left = Math.max(0, Math.min($q('.rc-plot').clientWidth - t.offsetWidth, x - t.offsetWidth / 2)) + 'px';
  }
  window.addEventListener('resize', () => { if (ui && st && st.key === 'rep-charts' && mine()) draw1(); if (ui && st && kind() === 'repgrid' && st.graph && $q('.rg-graph')) { graphTip(null); drawGraph(); } });

  // ------------------------------------------------------------------ «المشتريات بالنسبة للمبيعات»
  function openRatio() {
    ui.openWindow(REPORTS['rep-ratio'].title,
      '<div class="rp rp-ratio"><div class="rp-box rp-dates"><label>تقرير مقارنة المشتريات بالنسبة للمبيعات لسنة<select id="rpYear"></select></label></div>' +
      '<table class="rp-months"><thead><tr><th></th><th>المبيعات</th><th>المشتريات</th><th>النسبة</th></tr></thead><tbody></tbody><tfoot></tfoot></table>' +
      '<p id="rpMsg" class="it-msg" role="status"></p><div class="it-bottom"><span class="it-sp"></span><button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div></div>', 'report');
    wire();
    ratio(null);
  }
  function ratio(year) {
    const token = ++st.seq;
    say('بحسب…');
    ui.call('/rpc/report_ratio', { method: 'POST', body: { p_year: year } }).then((r) => {
      if (token !== st.seq || !mine()) return;
      const now = new Date().getFullYear(), years = [];
      for (let y = Math.max(now, r.year); y >= Math.min(r.first_year, r.year); y--) years.push('<option' + (y === r.year ? ' selected' : '') + '>' + y + '</option>');
      $q('#rpYear').innerHTML = years.join('');
      const pct = (p, s) => (Number(s) ? Math.round(100 * Number(p) / Number(s)) : 0);
      const row = (name, s, p) => '<tr><th>' + name + '</th><td dir="ltr">' + whole(s) + '</td><td dir="ltr">' + whole(p) + '</td><td dir="ltr">' + pct(p, s) + '%</td></tr>';
      $q('.rp-months tbody').innerHTML = r.months.map((m) => row(MONTHS[m.m - 1], m.sales, m.purchases)).join('');
      const sum = (k) => r.months.reduce((a, m) => a + Number(m[k] || 0), 0);
      $q('.rp-months tfoot').innerHTML = row('المجموع', sum('sales'), sum('purchases'));
      say('');
    }).catch((e) => { if (e.message !== '401' && token === st.seq && mine()) say(e.message, true); });
  }

  // ------------------------------------------------------------------ الأحداث (مرة لكل شباك: openWindow بيعمل body جديد)
  let custTimer = 0;
  function wire() {
    const body = ui.body();
    if (body.rpWired) return;
    body.rpWired = true;
    // قاعدة خانات الأرقام: دوسة = الرقم كله متعلّم عليه، تكتب فوقه على طول
    const pick = (e) => { if (e.target.type === 'number') e.target.select(); };   // على طول (من غير مهلة): الكتابة السريعة ماتتمسحش
    body.addEventListener('focusin', pick);
    body.addEventListener('click', pick);
    body.addEventListener('click', (e) => {
      if (!mine()) return;
      const act = e.target.closest('[data-act]');
      if (act) { if (act.dataset.act === 'show') show(); else if (act.dataset.act === 'print') printChart(); else ui.closeWindow(); return; }
      const gb = e.target.closest('[data-g]');
      if (gb) { gridAct(gb.dataset.g); return; }
      const cust = e.target.closest('[data-cust]');
      if (cust) {
        st.customer = { id: Number(cust.dataset.cust), name: cust.dataset.name };
        $q('#rpCust').value = st.customer.name;
        $q('#rpCustList').innerHTML = '';
        return;
      }
      if (kind() !== 'repgrid') return;
      const g = st.grid, th = e.target.closest('th[data-col]'), td = e.target.closest('td[data-col]');
      if (th) {
        const c = g.view[Number(th.dataset.col)];
        g.sort = { col: c, dir: g.sort && g.sort.col === c ? -g.sort.dir : 1 };
        g.sel = { col: c.k, r: null };
        apply(); g.page = 0; draw();
      } else if (td) {
        const c = g.view[Number(td.dataset.col)], r = Number(td.dataset.r);
        $q('.rg-table').querySelectorAll('.sel').forEach((x) => x.classList.remove('sel'));
        td.classList.add('sel');
        g.sel = { col: c.k, r: r, v: text(g.rows[r], c) };
        say('');
      }
    });
    body.addEventListener('change', (e) => {
      if (!mine()) return;
      if (e.target.id === 'rpYear' && st.key === 'rep-ratio') ratio(Number(e.target.value));
      if (st.key === 'rep-charts' && (e.target.id === 'rpYear' || e.target.id === 'rpMonth' || e.target.name === 'rpMode')) chart();
      if (st.key === 'rep-charts' && e.target.id === 'rpLine') { tip(null); draw1(); }
      if (e.target.name === 'rgShape') { graphTip(null); drawGraph(); }
      if (e.target.id === 'rcAll') $q('.rg-cats').querySelectorAll('input[name="rcCat"]').forEach((x) => { x.checked = e.target.checked; });
      if (e.target.name === 'rcCat') { const l = [...$q('.rg-cats').querySelectorAll('input[name="rcCat"]')]; $q('#rcAll').checked = l.every((x) => x.checked); $q('.rc-err').textContent = ''; }
      if (e.target.id === 'rpSup' && e.target.value) $q('input[name="rpWho"][value="one"]').checked = true;
      if (e.target.id === 'rpCustKind') { st.customer = null; $q('#rpCust').value = ''; $q('#rpCustList').innerHTML = ''; $q('#rpCust').focus(); }   // نوع تاني: العميل يتختار من جديد
    });
    body.addEventListener('input', (e) => {
      if (!mine()) return;
      if (e.target.id === 'rgFind') { st.grid.find = e.target.value.trim(); refresh(); return; }
      if (e.target.id !== 'rpCust') return;
      clearTimeout(custTimer);
      st.customer = null;
      const q = e.target.value.trim();
      if (q.length < 2) { $q('#rpCustList').innerHTML = ''; return; }
      const ck = ($q('#rpCustKind') || {}).value, only = ck === 'credit' ? '&is_credit=eq.true' : ck === 'delivery' ? '&is_delivery=eq.true' : '';
      custTimer = setTimeout(() => {
        ui.call('/v_customer_pick?select=id,name,phone' + only + '&name=ilike.*' + encodeURIComponent(q.replace(/[*(),]/g, ' ')) + '*&order=name&limit=8').then((rows) => (rows.length ? rows : ui.call('/v_customer_pick?select=id,name,phone' + only).then((all) => window.AgzaMedia.soundNames(q, all, (x) => x.name, 8)))).then((rows) => {
          if (!mine() || val('rpCust') !== q) return;
          $q('#rpCustList').innerHTML = rows.map((x) => '<button type="button" data-cust="' + x.id + '" data-name="' + ui.esc(x.name) + '">' + ui.esc(x.name) + '</button>').join('') ||
            '<p class="ag-muted">' + (ck === 'delivery' ? 'مفيش عميل توصيل بالاسم ده' : ck === 'credit' ? 'مفيش عميل آجل بالاسم ده' : 'مفيش عميل بالاسم ده') + '</p>';
        }).catch(() => { /* القايمة مش ضرورية */ });
      }, 250);
    });
    const over = (e) => {
      if (!mine()) return;
      const hit = e.target.closest ? e.target.closest('.rc-hit') : null;
      if (kind() === 'repgrid') { if (st.graph && $q('.rg-graph')) graphTip(hit ? Number(hit.dataset.i) : null); return; }
      if (st.key !== 'rep-charts') return;
      tip(hit ? Number(hit.dataset.i) : null);
    };
    body.addEventListener('pointerover', over);
    body.addEventListener('click', over);
    body.addEventListener('keydown', (e) => {
      if (!mine() || e.key !== 'Enter' || e.ctrlKey || e.altKey) return;
      if (e.target.closest && e.target.closest('.rg-cats') && e.target.tagName !== 'BUTTON') { e.preventDefault(); catsGo(); return; }
      if (e.target.id === 'rfVal' || e.target.id === 'rfVal2') { e.preventDefault(); if (e.target.id === 'rfVal' && val('rfOp') === 'between' && !val('rfVal2')) $q('#rfVal2').focus(); else addFilter(); return; }
      if (kind() === 'report' && st.key !== 'rep-ratio' && st.key !== 'rep-charts' && e.target.tagName !== 'BUTTON') { e.preventDefault(); show(); }
    });
  }

  // Esc والفلتر مفتوح بيقفل الفلتر بس (مش الشباك كله)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !ui || !ui.on() || kind() !== 'repgrid' || !pops() || !pops().firstChild) return;
    e.preventDefault();
    e.stopPropagation();
    closePop();
  }, true);
  // Esc على جدول النتيجة = نفس «خروج»: رجوع للفورم (أو للشاشة اللي فتحته)، مش قفل التقرير كله. agza.js بينده ui.back قبل ما يقفل الشباك
  const escBack = () => {
    if (!st || !st.grid || kind() !== 'repgrid' || $q('.sa-shade')) return false;
    gridAct('back');
    return true;
  };

  function open(key) {
    return (u, arg) => {
      ui = u;
      ui.back = escBack;
      st = { key: key, seq: 0, opts: null, grid: null, customer: null, arg: arg || null };
      const r = REPORTS[key], role = (u.session && u.session.role) || '';
      if (!r.who.test(role)) {
        u.openWindow(r.title, '<div class="ag-soon"><p class="ag-soon-h">التقرير ده ' + (r.who === MANAGERS ? 'للمالك والمدير' : 'للمالك والمدير والصيدلى') + '</p><p>دورك (' + u.esc(ROLE_AR[role] || role) + ') مايفتحوش.</p></div>', 'report-denied');
        return;
      }
      // صلاحية من «برنامج المستخدمين» (مفتاح ناقص = مسموح، والمالك مسموحله)
      const sp = (u.session && u.session.perms) || {};
      if (r.perm && role !== 'owner' && sp[r.perm] === false) {
        u.openWindow(r.title, '<div class="ag-soon"><p class="ag-soon-h">ليس لديك الصلاحية لاتمام العملية</p><p>الصلاحية من «برنامج المستخدمين».</p></div>', 'report-denied');
        return;
      }
      if (r.ratio) { openRatio(); return; }
      if (r.charts) { openCharts(arg); return; }
      openForm();
      if (r.direct) show();
    };
  }
  Object.keys(REPORTS).forEach((k) => { window.AgzaScreens[k] = open(k); });
  // شاشة تانية بتعرض نتيجتها في نفس الجدول («اصناف هذه الفئة»)، و«خروج» بيرجع لها. الأعمدة: {k, h, t, s}
  window.AgzaScreens._grid = (u, o) => {
    ui = u;
    ui.back = escBack;
    st = { key: '_grid', seq: 0, opts: null, grid: null, customer: null, title: o.title, back: o.back };
    openGrid({ sub: o.sub, rows: o.rows, cols: o.cols.map((c) => C(c.k, c.h, c.t, c.s)) });
  };
});
window.AgzaGrid = (u, o) => window.AgzaScreens._grid(u, o);
