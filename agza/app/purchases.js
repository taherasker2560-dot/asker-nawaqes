/* أجزا، المرحلة 3 (2026-12-07): «فواتير مشتريات» (Ctrl+P) و«مرتجع مشتريات»: نسخة من شاشات فارما فلاي على دفتر أجزا.
   فوق: رقم فاتورة المورد ← تاريخ الفاتورة ← المورد (رقمه أو اسمه، أو «..») بـ Enter، وفي المرتجع رقم الاشعار وتاريخه والمورد والمخزن.
   السطر بيتكتب في الجدول زي فارما فلاي: الكود + Enter ← الكمية ← الخصم الأساسي (جاهز من آخر شرا) ← [الخصم الإضافي] ← الصلاحية
   (MMYYYY أو MM/YYYY أو MMYY) ← [البونص] ← سطر جديد. «خصم إضافي» و«بونص» بيشتغلوا بدوسة على عنوانهم (بتظهر *).
   في المرتجع: الكود ← «اختيار تاريخ الصلاحية» من الموجود في المخزن ← الكمية ← الخصم… التكلفة = السعر × (1 − الخصم) × (1 − الإضافي).
   المفاتيح وخانة الكود فاضية: + نفس الصنف اللي فات، − إشعار (يرجع السطر للمورد على نفس الفاتورة، والسطر بيتعلّم)، Delete حذف سطر،
   I سعر الصنف (السعر الجديد بيتكتب في الكارت مع الفاتورة)، U جرد الصنف، Esc «انهاء» (اجمالي قيمة الفاتورة: حفظ / عدم الحفظ / رجوع)،
   Shift+X إلغاء الفاتورة، F3 «بحث» عن فاتورة محفوظة بكودها (وتتفتح بسطورها و«طباعة الفاتورة»). دبل كليك على سطر أو Home على السطر المختار = تعديله (زي فارما فلاي: Home للكود وEnter يعيد السطر). الفاتورة بتفضل لو الشباك أو الصفحة اتقفلت (localStorage) لحد ما تتحفظ أو تتلغي.
   الحفظ: ph.save_purchase / ph.save_purchase_return في نداء واحد (client_uuid: لو النت قطع واتبعتت تاني مابتتسجلش مرتين).
   «تعديل» فاتورة محفوظة زي فارما فلاي (2026-12-10): «بحث» (F3) ← «تعديل الفاتورة»، والفاتورة بتنزل في الشاشة بسطورها (ph.purchase_edit_load)،
   وEsc «انهاء» يحفظ التعديل (ph.edit_purchase: الفرق بس في المخزون وحساب المورد). السطر اللي رجع بإشعار ومخزن الفاتورة مابيتعدلوش،
   وShift+X = «متأكد من عدم حفظ التعديلات على فاتورة المشتريات الحالية».
   «حذف الفاتورة» (2026-12-10) من نفس الشباك: ph.delete_purchase (أصنافها بتطلع من المخزون وإجماليها من حساب المورد، والرقم بيفضل).
   مابتتمسحش لو اتباع منها أو اتنقل، أو عليها إشعار، أو اتسدد منها (السبب بيظهر في الشباك).
   اشعار مرتجع المشتريات (2026-12-10) زيها: «تعديل الاشعار» (ph.purchase_return_edit_load ← ph.edit_purchase_return: الزيادة بتطلع من المخزون
   والنقص بيرجعه، والفرق في حساب المورد) و«حذف الاشعار» (ph.delete_purchase_return: أصنافه بترجع المخزون). المعمول من فاتورة («−») بيتبعها.
   فاتورة الشرا اللي الصفحة اتقفلت عليها قبل الحفظ بتتشال على جنب، والشاشة بتسأل عليها زي فارما فلاي (PurchaseInvoiceAutoSave):
   «تم العثور على فواتير شراء لم يتم حفظها بشكل صحيح» ← «اختار فاتورة مشتريات للتحميل» (تحميل / حذف / خروج)، أو «هل تريد حذف الفواتير الغير مكتملة؟».
   «[F2] البحث عن الأصناف المطلوبة من هذا المورد فقط» زي فارما فلاي (chkPOFrom): متعلّم لوحده لما المورد عليه طلبية لسه ماجتش (ph.purchase_po_items)،
   والبحث بالاسم بيدوّر فيها الأول: الصنف المطلوب بينزل في السطر أول ما حرفين أو تلاتة يميزوه؛ ومش لاقي فيها = كل الأصناف.
   «ضريبة» (2026-12-11، زي فارما فلاي): عمود بعد «سعر البيع» (ضريبة العلبة جاهزة من نوع الضريبة في كارت الصنف، والمؤشر بيقف عنده بدوسة على عنوانه)،
   وتحت الجدول «المجموع الأساسى» و«ضريبة» و☐ «1% ضريبة» و«المجموع الكلى»، و«انهاء» فيه «الاجمالى بدون ضرائب» و«ضريبة ارباح تجارية». الدفتر: ph.write_purchase_vat.
   (2026-12-11، زي فارما فلاي) عمود «أجزاء» بعد «الكمية» (علب + أجزاء؛ المؤشر بيقف عنده بدوسة على عنوانه والصنف أكتر من جزء)، وعمود «رقم التشغيلة»
   بعد «تاريخ الصلاحية» (لحد 25 حرف)، و«رقم المنشأة» فوق، و«خصم اضافى» و«تكاليف اضافية» في «انهاء»، و«الربحية» للسطر في المربع. الدفتر: ph.write_purchase_extras.
   (2026-12-11، زي فارما فلاي) زرار «Options» (Alt+O): «نوع الفاتورة»، «خصم اضافى» و«تكاليف اضافية» (بيظهروا تحت الجدول)، «ملاحظات على الفاتورة»،
   «تعديل سعر البيع» و«اختصارات». «نوع الفاتورة» («اختيار نوع فاتورة المشتريات»، وكمان أول Enter في رقم الفاتورة الفاضي زي فارما فلاي):
   «بحساب سعر التكلفة لكل صنف» = المؤشر بيقف عند «التكلفة» بدل الخصم، والخصم بيتحسب منها، والسطر في الدفتر = العدد × التكلفة بالظبط (ph.purchase_line_costs).
   السطر اللي تكلفته مكتوبة (l.cost) بيفضل بيها لحد ما الخصم يتكتب. «تعديل سعر البيع» (frmPurchaseCostUpdater): التكلفة الجديدة، اخر سعر تكلفة،
   سعر البيع الحالى والجديد، «وحدة تقريب سعر البيع» و«تعديل سعر البيع مع الحفاظ على نسبة الخصم» (خصم آخر شرا، أو نسبة الخصم في الكارت)؛
   الحفظ بيكتب السعر الجديد في السطور (والتكلفة بتفضل) وبيتكتب في كارت الصنف مع الفاتورة (set_price زي I).
   «فاتورة بالقيمة» (2026-12-17، زي فارما فلاي): الصنف اللي مالوش مخزون (pass_through أو track_stock = false، زي كود 1 «أصناف متنوعة»)
   بيتكتب سطر عادي بنفس المفاتيح (الكود ← الكمية = القيمة ← الخصم)، من غير صلاحية ولا رقم تشغيلة، وفي المرتجع من غير «اختيار تاريخ الصلاحية».
   قيمته في إجمالي الفاتورة/الاشعار وحساب المورد، ومالوش حركة مخزون ولا ربحية ولا لواصق، و«−» عليه بيرجّعه للمورد في اشعار الفاتورة زي أي سطر. */
window.AgzaFile(function () {   // كل شباك بنسخته (screens.js)
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia;   // 🎤 وصور الأصناف (media.js)
  const COLS = 'id,name_en,name_ar,public_price,pack_parts,onhand_units';
  const MAXQ = 9999;   // «الكمية المدخلة اكبر من المقبول» زي فارما فلاي: علب في السطر
  let ui = null;
  let kind = 'buy';             // 'buy' = فاتورة مشتريات | 'back' = اشعار مرتجع مشتريات
  let books = null, booksUser = null, locs = null;
  let sel = -1;                 // السطر المختار
  let entry = null;             // السطر اللي بيتكتب: { l, step, at } (at = مكانه لو بيتعدّل)
  let po = { sup: null, rows: [] };   // «الأصناف المطلوبة من هذا المورد»: أصناف طلبياته اللي لسه ماجتش (بأسمائها، للبحث على طول)
  let pops = [];
  let adding = 0, saving = false, msgT = 0, missed = '';   // missed = آخر رسالة «مفيش صنف / ملغى»
  let addWait = false;          // صنف بينزل (addCode مستني الدفتر): اللي بيتكتب في الوقت ده كمية مش كود جديد
  let heldQty = null;           // اللي اتكتب والصنف لسه بينزل (الكمية، وبعدها الخصم…): بيروح لخانات سطره بالترتيب أول ما يتفتح
  let viewBusy = false;         // «بحث» (F3) Enter مرتين: الفاتورة تتفتح مرة واحدة

  // ------------------------------------------------------------------ أدوات
  const esc = (s) => ui.esc(s);
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const numText = (s) => ascii(s).replace('٫', '.').replace(/,/g, '.').trim();
  const num = (s) => { const t = numText(s); return t === '' ? 0 : Number(t); };
  const isNum = (s) => /^\d{0,7}(\.\d{0,4})?$/.test(numText(s)) && !Number.isNaN(num(s));
  const clean = (s) => ascii(s).replace(/[,()*"\\%_]/g, '').trim();
  const words = (s) => String(s).split(/[\s,()*"\\%_]+/).map(clean).filter(Boolean);
  const cents = (x) => Math.round(Number(x || 0) * 100);
  const n2 = (c) => (Math.round(Number(c || 0)) / 100).toFixed(2);
  const n3 = (x) => (Math.round(Number(x || 0) * 1000) / 1000).toFixed(3);
  const pct = (x) => String(Math.round(Number(x || 0) * 10000) / 10000);   // الخصم بأربع أرقام زي فارما فلاي (27.2727 مش 27.27)
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const mmyy = (x) => (x ? String(x).slice(5, 7) + '/' + String(x).slice(0, 4) : '');
  const dmy = (x) => (x ? String(x).slice(8, 10) + '/' + String(x).slice(5, 7) + '/' + String(x).slice(0, 4) : '');
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const uuid = () => {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const r = (window.crypto && crypto.getRandomValues) ? crypto.getRandomValues(new Uint8Array(16)) : Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
    r[6] = (r[6] & 15) | 64; r[8] = (r[8] & 63) | 128;
    const h = Array.from(r, (b) => (b + 256).toString(16).slice(1)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  function qtyText(units, parts, unit) {
    const u = Number(units || 0), p = Number(parts || 1);
    if (!u) return '0';
    if (u < 0 || p <= 1) return String(Math.round(u / p * 100) / 100);
    const packs = Math.floor(u / p), rem = Math.round((u - packs * p) * 100) / 100;
    if (!packs) return rem + ' ' + (unit || 'وحدة');
    return packs + (rem ? ' و' + rem + ' ' + (unit || 'وحدة') : '');
  }
  // تاريخ الفاتورة: 7/12/2026 أو 07-12-26 أو 2026-12-07
  function parseDay(s) {
    const t = ascii(s).trim();
    let y, m, d;
    let r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
    if (r) { y = +r[1]; m = +r[2]; d = +r[3]; } else if ((r = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/.exec(t))) { d = +r[1]; m = +r[2]; y = +r[3]; } else return null;
    if (y < 100) y += 2000;
    const x = new Date(y, m - 1, d);
    if (x.getFullYear() !== y || x.getMonth() !== m - 1 || x.getDate() !== d) return null;
    return y + '-' + pad(m) + '-' + pad(d);
  }
  // الصلاحية زي فارما فلاي: 052028 أو 05/2028 أو 0528 أو 5/28؛ بتتسجل يوم 28 زي المنقول
  function parseX(s) {
    const t = ascii(s).replace(/\s/g, '');
    let m, y, r;
    if ((r = /^(\d{1,2})[/\-.](\d{2}|\d{4})$/.exec(t))) { m = +r[1]; y = +r[2]; } else if (/^\d{6}$/.test(t) || /^\d{4}$/.test(t)) { m = +t.slice(0, 2); y = +t.slice(2); } else if (/^\d{3}$/.test(t)) { m = +t.slice(0, 1); y = +t.slice(1); } else return null;
    if (y < 100) y += 2000;
    if (m < 1 || m > 12 || y < 2000 || y > 2099) return null;
    return y + '-' + pad(m) + '-28';
  }
  const monthsLeft = (x) => { const d = new Date(); return (Number(x.slice(0, 4)) - d.getFullYear()) * 12 + Number(x.slice(5, 7)) - (d.getMonth() + 1); };

  // الحساب زي الدفتر (ph.save_purchase): تكلفة السطر = العدد × السعر × (1 − الخصم) × (1 − الإضافي) بالقروش، والبونص من غير تكلفة.
  // العدد بالعلبة = العلب + الأجزاء ÷ أجزاء العلبة (لحد 6 أرقام زي الدفتر)
  const qOf = (l) => Math.round(((Number(l.packs) || 0) + (l.parts > 1 ? (Number(l.units) || 0) / l.parts : 0)) * 1e6) / 1e6;
  // السطر بتكلفة العلبة («بحساب سعر التكلفة»، أو «تعديل سعر البيع» ثبّتها): التكلفة × العدد بالظبط زي الدفتر، والخصم بيتحسب منها
  const fixedCost = (l) => l.cost != null && l.cost !== '' && Number.isFinite(Number(l.cost));
  // «ضريبة القيمة المضافة» جوه السعر زي فارما فلاي: السعر بعد الخصم = التكلفة + الضريبة، فإجمالي الفاتورة مابيزيدش بيها (2026-12-25).
  // السطر المكتوب بتكلفته («بحساب سعر التكلفة») تكلفته من غير الضريبة، والضريبة عليها
  const taxQ = (l, q) => Math.round(Math.round((Number(l.tax) || 0) * 1000) * Math.round(q * 1e6) / 1e7 + 1e-7);
  const taxTotC = (l) => taxQ(l, qOf(l));   // ضريبة العلب المدفوعة بالقروش، زي الدفتر: دي اللي جوه السعر
  // ضريبة السطر كله: العلب والبونص. فارما فلاي بيحسب ضريبة البونص كمان، ومالهاش سعر فبتزيد على الإجمالي
  const vatLineC = (l) => taxQ(l, qOf(l) + (Number(l.bonus) || 0));
  const paidPack = (l) => (fixedCost(l) ? Number(l.cost) + (Number(l.tax) || 0) : Number(l.price || 0) * (100 - (l.d1 || 0)) * (100 - (l.d2 || 0)) / 10000);
  const lineC = (l) => (fixedCost(l) ? Math.round(qOf(l) * Number(l.cost) * 100 + 1e-7)
    : Math.round(qOf(l) * cents(l.price) * (100 - (l.d1 || 0)) * (100 - (l.d2 || 0)) / 10000 + 1e-7) - taxTotC(l));
  const packCost = (l) => (fixedCost(l) ? Number(l.cost) : paidPack(l) - (Number(l.tax) || 0));
  const discOf = (l) => (fixedCost(l) ? (Number(l.price) > 0 ? 100 * (1 - paidPack(l) / Number(l.price)) : 0) : (l.d1 || 0));
  const disc2Of = (l) => (fixedCost(l) ? 0 : (l.d2 || 0));
  const costText = (l) => String(Math.round(packCost(l) * 10000) / 10000);
  // الخصم اتكتب على سطر تكلفته مكتوبة: السطر يرجع بالخصم (اللي ظاهر، والإضافي صفر)
  const unfix = (l) => { if (fixedCost(l)) { l.d1 = Math.max(0, Math.round(discOf(l) * 10000) / 10000); l.d2 = 0; l.cost = null; } };
  const sumC = (b) => b.lines.reduce((s, l) => s + lineC(l), 0);
  const backC = (b) => b.lines.reduce((s, l) => s + (l.back ? lineC(l) + vatLineC(l) : 0), 0);   // اللي بيرجع للمورد بيرجع بضريبته
  const saleC = (b) => b.lines.reduce((s, l) => s + (l.back || l.free ? 0 : (qOf(l) + (l.bonus || 0)) * cents(l.price)), 0);   // «بالقيمة» مالوش سعر جمهور
  const units = (l) => (qOf(l) + (l.bonus || 0)) * l.parts;
  // «الربحية» للسطر (زي نسبة الربح اللي تحت الجدول): (القيمة البيعية − التكلفة) ÷ القيمة البيعية
  const lineProfit = (l) => { const s = l.free ? 0 : (qOf(l) + (l.bonus || 0)) * cents(l.price); return s > 0 ? (s - lineC(l)) / s * 100 : null; };
  // ضريبة العلبة من نسبة نوع الضريبة (كارت الصنف) بـ 3 أرقام: من جوه السعر بعد الخصم (× النسبة ÷ (100 + النسبة))، أو على التكلفة المكتوبة،
  // إلا لو اتكتبت بإيد (taxSet). «ضريبة» الفاتورة = مجموع ضريبة السطور، و«1% ضريبة» (ضريبة ارباح تجارية) = 1% من المجموع الأساسى، زي الدفتر
  const autoTax = (l) => {
    const v = Number(l.vatPct) || 0;
    return Math.round((fixedCost(l) ? Number(l.cost) * v / 100 : paidPack(l) * v / (100 + v)) * 1000 + 1e-7) / 1000;
  };
  const fixTax = (l) => { if (!l.taxSet) l.tax = autoTax(l); return l; };
  const taxText = (l) => String(Math.round((Number(l.tax) || 0) * 1000) / 1000);
  const vatC = (b) => b.lines.reduce((s, l) => s + vatLineC(l), 0);
  // ضريبة مكتوبة بإيد أكبر من السعر بعد الخصم: التكلفة تبقى بالسالب
  const overTax = (l) => !fixedCost(l) && (Number(l.tax) || 0) > paidPack(l) + 0.0005;
  const oneC = (b) => (b.onePct ? Math.round(sumC(b) / 100) : 0);
  const grandC = (b) => sumC(b) + vatC(b) - oneC(b) - cents(b.xd) + cents(b.xc);   // «المجموع الكلى» (بالخصم والتكاليف الإضافية)
  // ------------------------------------------------------------------ الفاتورة المفتوحة (واحدة لكل شاشة)
  const newDraft = (old, k) => ({ uuid: uuid(), doc: '', day: today(), made: today(), sup: null, loc: (old && old.loc && (k || kind) === 'back') ? old.loc : null, lines: [], note: '',
                               cols: (old && old.cols) || { d2: false, bonus: false, tax: false, units: false, lot: false }, onePct: false, ref2: '', xd: 0, xc: 0,
                               costMode: false });   // «نوع الفاتورة» زي فارما فلاي: كل فاتورة جديدة «بحساب نسبة الخصم للأصناف» من الأول
  const user = () => (ui && ui.session && ui.session.username) || '';
  const lsKey = () => 'agza.purchases.' + user();
  function loadBooks() {
    let b = null;
    try { b = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) { b = null; }
    // مسودة من قبل ما الضريبة تبقى جوه السعر: المحسوبة لوحدها بتتحسب تاني (المكتوبة بإيد وفاتورة بتتعدل زي ما هم)
    const taxed = (x) => { if (!x.edit) x.lines.forEach((l) => { if (l && Number(l.vatPct) > 0) fixTax(l); }); return x; };
    const ok = (x) => (x && Array.isArray(x.lines) && x.uuid ? taxed(Object.assign(newDraft(x), x)) : newDraft());
    booksUser = user();
    // «فواتير شراء لم يتم حفظها» (فارما فلاي PurchaseInvoiceAutoSave): الفواتير اللي اتشالت على جنب
    const aside = (b && Array.isArray(b.aside) ? b.aside : []).filter((x) => x && Array.isArray(x.lines) && x.lines.length && x.uuid)
      .map((x) => taxed(Object.assign(newDraft(x, 'buy'), x)));
    return { buy: ok(b && b.buy), back: ok(b && b.back), aside };
  }
  // المشتريات ومرتجعها شباكين مفتوحين مع بعض (2026-12-21)، كل واحد بنسخته من الملف ده وبمسودته، والاتنين في نفس الخانة على الجهاز:
  // كل شباك بيكتب مسودته هو بس (واللي على جنب بتاعة الفواتير)، فمابيمسحش اللي في التاني
  function keep() {
    try {
      const all = loadBooks();
      all[kind] = books[kind];
      if (kind === 'buy') all.aside = books.aside;
      books = all;
      localStorage.setItem(lsKey(), JSON.stringify(books));
    } catch (e) { /* مفيش تخزين: الفاتورة على الشاشة بس */ }
  }
  // «تعديل» من شباك «بحث» وهي من النوع التاني: بتتفتح في شباكها هي
  const PKIND = { buy: 'purchases', back: 'preturns' };
  function editIn(k, id) {
    window.AgzaPurchaseEdit = { k, id };
    if (ui.show(PKIND[k])) return;
    window.AgzaPurchaseEdit = null;
    flash(k === 'back' ? 'مرتجع المشتريات للمالك أو المدير' : 'فواتير الشرا للمالك أو المدير أو الصيدلي', true);
  }
  function editAsked() {
    const x = window.AgzaPurchaseEdit;
    if (!x || x.k !== kind) return false;
    window.AgzaPurchaseEdit = null;
    if (kind === 'back') loadReturnEdit(x.id); else loadEdit(x.id);
    return true;
  }
  // فاتورة (أو اشعار) اتمسحت: لو كانت مفتوحة للتعديل، في الشباك ده أو في التاني، الشاشة بترجع فاضية
  function docGone(k, id) {
    if (k !== kind || !books || booksUser !== user()) return;
    const d = books[k];
    if (!d.edit || d.edit.id !== id) return;
    books[k] = newDraft(d, k); keep();
    if (isMine()) { entry = null; sel = -1; $q('#puDoc').value = ''; $q('#puDay').value = dmy(today()); $q('#puSup').value = ''; loadLocs(); render(); renderEntry(); }
  }
  document.addEventListener('agza-doc-gone', (e) => { if (e.detail) docGone(e.detail.k, e.detail.id); });
  const gone = (k, id) => document.dispatchEvent(new CustomEvent('agza-doc-gone', { detail: { k, id } }));
  const draft = () => books[kind];
  const chosen = () => { const n = draft().lines.length; return !n ? -1 : sel < 0 || sel >= n ? n - 1 : sel; };
  const role = () => (ui && ui.session && ui.session.role) || '';
  const allowed = () => (kind === 'back' ? /^(owner|manager)$/.test(role()) : /^(owner|manager|pharmacist)$/.test(role()));

  // ------------------------------------------------------------------ الشاشة
  const isMine = () => { const w = ui && ui.win(); return !!w && w.isConnected && (w.getAttribute('data-kind') === 'purchases' || w.getAttribute('data-kind') === 'preturns'); };
  const $q = (s) => { const b = ui.body(); return b ? b.querySelector(s) : null; };
  const codeBox = () => $q('#puCode');
  // الأعمدة بالترتيب: [المفتاح، العنوان، كلاس العرض]
  function cols() {
    const b = kind === 'back';
    return [['n', 'م', 'c-n'], ['code', 'الكود', 'c-code'], ['name', 'اسم الصنف', ''], b ? ['x', 'الصلاحية', 'c-x'] : null, ['qty', 'الكمية', 'c-q'], b ? null : ['units', 'أجزاء', 'c-q c-u'],
      ['price', 'سعر البيع', 'c-p'], b ? null : ['tax', 'ضريبة', 'c-d'], ['d1', b ? 'خصم تجارى' : 'خصم أساسي', 'c-d c-d1'], ['d2', 'خصم إضافي', 'c-d c-d2'], ['cost', 'التكلفة', 'c-p'], b ? null : ['x', 'الصلاحية', 'c-x'],
      b ? null : ['lot', 'رقم التشغيلة', 'c-x'], ['bonus', 'بونص', 'c-q'], ['total', 'إجمالي التكلفة', 'c-t']].filter(Boolean);
  }
  const TOG = { units: 'أجزاء', d2: 'خصم إضافي', bonus: 'بونص', tax: 'ضريبة', lot: 'رقم التشغيلة' };   // العناوين اللي بدوسة المؤشر بيقف عندها
  const LOTMAX = 25;   // «رقم التشغيلة» زي فارما فلاي (PurchaseItems.PatchNumber varchar 25)
  function html() {
    const k = (key, label, title) => '<button type="button" data-key="' + key + '"><kbd dir="ltr">' + label + '</kbd><span>' + title + '</span></button>';
    const back = kind === 'back';
    const f = (id, label, attr) => '<label class="pu-f"><span>' + label + '</span><input id="' + id + '" type="text" autocomplete="off" spellcheck="false" ' + (attr || '') + '></label>';
    return '<div class="sa pu' + (back ? ' ret' : '') + '">' +
      '<div class="sa-head"><h2 class="sa-h">' + (back ? 'مرتجع مشتريات' : 'مشتريات') + '</h2><span class="sa-title">' + (back ? 'اشعار مرتجع مشتريات' : 'فاتورة مشتريات') + '</span><span class="sa-bill"></span>' +
        // «طباعة لواصق» و«حذف كل الملصقات» زي فارما فلاي (cmdPrintBC / cmdLabelsClear)
        (back ? '' : '<span class="pu-lbl"><button type="button" class="it-btn it-soft" data-key="labels">طباعة لواصق</button><button type="button" class="it-btn it-soft" data-key="lclear">حذف كل الملصقات</button></span>') + '</div>' +
      '<div class="pu-top">' +
        f('puDoc', back ? 'رقم الاشعار' : 'رقم فاتورة المورد', 'dir="ltr" maxlength="60"') +
        f('puDay', back ? 'تاريخ الاشعار' : 'تاريخ الفاتورة', 'dir="ltr" inputmode="numeric"') +
        // «رقم المنشأة للفاتورة» زي فارما فلاي (txtRef2): مش في سلسلة Enter، بيتكتب لما يكون على الفاتورة
        (back ? '' : f('puRef2', 'رقم المنشأة', 'dir="ltr" maxlength="100" placeholder="لو مكتوب على الفاتورة"')) +
        '<div class="pu-f pu-sup"><span>المورد</span><div class="pu-supin"><input id="puSup" type="text" autocomplete="off" spellcheck="false" dir="auto" placeholder="رقمه أو اسمه + Enter">' +
          '<button type="button" class="it-btn it-soft" data-key="sup" aria-label="اختيار المورد">..</button><button type="button" class="vo-mic" data-say="sup" aria-label="قول اسم المورد" title="قول اسم المورد">🎤</button><output id="puSupName" dir="auto"></output></div></div>' +
        // «المخزن» بزرار «..» وشباك «اختيار المخزن» زي فارما فلاي، في الفاتورة والمرتجع
        '<div class="pu-f pu-sup pu-loc"><span>المخزن</span><div class="pu-supin"><button type="button" class="it-btn it-soft" data-key="loc" aria-label="اختيار المخزن">..</button><output id="puLoc" dir="auto"></output></div></div>' +
      '</div>' +
      '<div class="sa-grid pu-grid"><table><colgroup>' + cols().map((c) => '<col' + (c[2] ? ' class="' + c[2] + '"' : '') + '>').join('') + '</colgroup>' +
        '<thead><tr>' + cols().map((c) => '<th' + (TOG[c[0]] ? ' data-col="' + c[0] + '" class="pu-tog" title="دوس عشان المؤشر يقف عنده"' : '') + (c[0] === 'cost' ? ' data-h="cost"' : '') + '>' + c[1] + '</th>').join('') + '</tr></thead>' +
        '<tbody class="sa-rows"></tbody><tbody class="sa-entry"></tbody></table></div>' +
      (back ? '' : '<div class="pu-vat"><span>المجموع الأساسى <b dir="ltr" data-v="base">0.00</b></span><span>ضريبة <b dir="ltr" data-v="vat">0.00</b></span>' +
        '<label class="it-chk"><input type="checkbox" id="puOne"> 1% ضريبة</label><b dir="ltr" data-v="one"></b>' +
        // «خصم اضافى» و«تكاليف اضافية» تحت الجدول زي فارما فلاي (lblExtraDiscount / lblExtraCharge)، بيتكتبوا من «Options» أو «انهاء»
        '<span data-x="xd" hidden>خصم اضافى <b dir="ltr" data-v="xd"></b></span><span data-x="xc" hidden>تكاليف اضافية <b dir="ltr" data-v="xc"></b></span>' +
        '<span>المجموع الكلى <b dir="ltr" data-v="all">0.00</b></span></div>') +
      '<p class="sa-msg" role="status"></p>' +
      '<div class="sa-under"><div class="sa-info"></div><div class="sa-total"><small></small><strong dir="ltr">0.00</strong><span class="sa-sub"></span></div>' +
        // «إجمالى سعر الجمهور» في مربع زي «المجموع»، وتحته «نسبة الخصم الصافية» (طلبه 2026-12-14: «زي ما بتعمل اجمالي تكلفته، وبيبقى تحت ايه نسبة الخصم الصافية»)
        // بيتحسبوا مع الكتابة (ومعاها السطر اللي بيتكتب). بعد «المجموع» في الصفحة عشان «.sa-total» الأولاني يفضل هو المجموع
        (back ? '' : '<div class="sa-total pu-pubt"><small>إجمالى سعر الجمهور</small><strong dir="ltr" data-v="pub">0.00</strong>' +
          '<span class="pu-np">نسبة الخصم الصافية <b dir="ltr" data-v="np"></b></span></div>') + '</div>' +
      // «حصر البحث عن صنف فى المخزن المختار فقط» في المرتجع زي فارما فلاي (متعلّم من الأول)، و«المطلوبة من هذا المورد» في الفاتورة
      '<div class="sa-keys">' + (back ? '<button type="button" data-key="inloc" class="pu-po" role="checkbox" aria-checked="true"><i class="pu-box" aria-hidden="true"></i><kbd dir="ltr">F2</kbd>' +
        '<span>حصر البحث عن صنف فى المخزن المختار فقط</span></button>' : '<button type="button" data-key="po" class="pu-po" role="checkbox" aria-checked="false"><i class="pu-box" aria-hidden="true"></i><kbd dir="ltr">F2</kbd>' +
        '<span>البحث عن الأصناف المطلوبة من هذا المورد فقط</span><small id="puPoN" dir="ltr"></small></button>') + k('plus', '+', 'نفس الصنف اللي فات') + (back ? k('minus', '−', 'حذف سطر') : k('minus', '−', 'إشعار للمورد') + k('del', 'Delete', 'تغيير الصنف') + k('I', 'I', 'سعر الصنف')) +
        k('U', 'U', 'جرد الصنف') + k('edit', 'Home', 'تعديل') + k('end', 'Esc', 'انهاء') + k('X', 'Shift+X', 'إلغاء ' + (back ? 'الاشعار' : 'الفاتورة')) + k('find', 'F3', 'بحث') +
        (back ? '' : k('opt', 'Alt+O', 'خيارات')) + '</div>' +
      '<button type="button" class="md-only md-end" data-key="end"><span>انهاء ' + (back ? 'الاشعار' : 'الفاتورة') + '</span><kbd dir="ltr">Esc</kbd></button>' +   // «عصري»: الزرار الأساسي جنب الإجمالي
      '<div class="sa-pops"></div></div>';
  }
  let shop = {};   // ph.shop_options
  function open(k) {
    kind = k;
    if (!books || booksUser !== user()) {
      books = loadBooks();
      // الصفحة اتقفلت والفاتورة لسه ماتحفظتش: بتتشال على جنب، والشاشة بتسأل عليها زي فارما فلاي
      if (k === 'buy' && books.buy.lines.length && !books.buy.edit) { books.aside.push(books.buy); books.buy = newDraft(books.buy, 'buy'); keep(); }
    }
    // مسودة فاضية (مفيهاش سطور ومش تعديل) اتعملت من يوم فات وتاريخها لسه زي ما اتعملت: تاريخها النهارده، مش تاريخ امبارح.
    // التاريخ اللي كتبه بإيده (غير يوم عمل المسودة) بيفضل زي ما هو. المسودة القديمة من غير «made» = يوم عملها هو تاريخها
    let moved = false;
    [k].forEach((x) => {
      const z = books[x];
      if (!z || z.lines.length || z.edit) return;
      const made = String(z.made || z.day || '');
      if (made < today() && String(z.day || '') === made) { z.day = today(); z.made = today(); moved = true; }
      else if (!z.made) { z.made = made || today(); moved = true; }
    });
    if (moved) keep();
    pops = []; sel = -1; entry = null; heldQty = null;
    // «الفرق المقبول» وشهور تنبيه الصلاحية (اعدادات فلاى ← خيارات التشغيل): بتتجاب كل ما الشاشة تتفتح
    ui.call('/rpc/shop_options', { method: 'POST', body: {} }).then((r) => { shop = r || {}; }).catch(() => { /* دفتر قديم: الافتراضي */ });
    ui.openWindow(k === 'back' ? 'مرتجع مشتريات' : 'فواتير مشتريات', html(), k === 'back' ? 'preturns' : 'purchases');
    const body = ui.body();
    body.addEventListener('click', onClick);
    body.addEventListener('dblclick', onDbl);
    body.addEventListener('focusin', (e) => {
      if (!e.target.matches) return;
      if (e.target.matches('input[inputmode], #puDoc, #puSup, #puRef2, .pu-in')) e.target.select();
      if (entry && e.target.matches('.pu-in')) entry.step = e.target.getAttribute('data-s');   // Tab أو ماوس على خانة تانية في السطر
    });
    body.addEventListener('input', onInput);
    body.addEventListener('change', (e) => {
      if (e.target.id === 'puDay') {   // نفس رسايل Enter: التاريخ الغلط أو اللي بعد النهارده مايتسابش من غير كلمة، والخانة ترجع لتاريخ الفاتورة
        const x = parseDay(e.target.value);
        if (x && x <= today()) { draft().day = x; e.target.value = dmy(x); keep(); } else {
          flash(!x ? 'التاريخ يوم/شهر/سنة: 7/12/2026' : 'التاريخ بعد النهارده', true);
          e.target.value = dmy(draft().day);
        }
      }
      if (e.target.id === 'puOne') { draft().onePct = e.target.checked; keep(); render(); home(); }   // «1% ضريبة» (ضريبة ارباح تجارية) على الفاتورة
    });
    const d = draft();
    if (d.edit) setTimeout(() => { if (isMine() && draft() === d && d.edit) flash('لسه بتعدّل ' + (k === 'back' ? 'الاشعار' : 'الفاتورة') + ' رقم ' + (d.edit.code || d.edit.no) + ': كمّل، أو Shift+X يلغي التعديل', true); }, 60);
    $q('#puDoc').value = d.doc;
    $q('#puDay').value = dmy(d.day);
    $q('#puSup').value = d.sup ? (d.sup.no || d.sup.id) : '';
    loadLocs();
    render();
    renderEntry();
    if (!allowed()) flash(k === 'back' ? 'مرتجع المشتريات للمالك أو المدير' : 'فواتير الشرا للمالك أو المدير أو الصيدلي', true);
    focusSel(d.sup ? codeBox() : $q('#puDoc'));
    // الفاتورة اللي فضلت مفتوحة من قبل: أسعارها من الكارت دلوقتي
    if (d.lines.length) refresh(d).then((n) => { if (n) { keep(); render(); flash('سعر صنف في الفاتورة المفتوحة اتغيّر في الكارت: اتحدّث، راجعه', true); } });
    ui.onFront = editAsked;
    if (!editAsked() && k === 'buy' && books.aside.length && allowed()) offerAside();
    loadPo(d);
  }
  // «الأصناف المطلوبة من هذا المورد» (فارما فلاي Items.LastPOFrom): أكوادها من الدفتر وأسمائها من قايمة الأصناف، مرة لكل مورد
  async function loadPo(d) {
    if (kind !== 'buy' || !d.sup) { poMark(); return; }
    const sid = d.sup.id;
    if (po.sup !== sid) { po = { sup: sid, rows: [] }; poMark(); }
    let ids = [], rows = [];
    try { ids = (await ui.call('/rpc/purchase_po_items', { method: 'POST', body: { p_supplier: sid } })) || []; } catch (e) { ids = []; }
    for (let i = 0; i < ids.length; i += 150) {
      try { rows = rows.concat((await ui.call('/v_item_list?select=' + COLS + '&active=eq.true&id=in.(' + ids.slice(i, i + 150).join(',') + ')')) || []); } catch (e) { break; }
    }
    const cur = books && books.buy;
    if (!cur || !cur.sup || cur.sup.id !== sid) return;
    po = { sup: sid, rows };
    if (isMine()) poMark();
  }
  const poOn = () => { const d = draft(); return kind === 'buy' && !!d.sup && po.sup === d.sup.id && po.rows.length > 0 && !d.poOff; };
  function poMark() {
    const il = $q('[data-key="inloc"]');
    if (il) il.setAttribute('aria-checked', String(inLocOn()));
    const b = $q('[data-key="po"]');
    if (!b) return;
    const d = draft();
    b.setAttribute('aria-checked', String(poOn()));
    $q('#puPoN').textContent = d.sup && po.sup === d.sup.id ? '(' + po.rows.length + ')' : '';
  }
  // المرتجع: البحث بالاسم بيجيب الأصناف اللي عليها رصيد في المخزن المختار بس (والموجود فيه هو)، إلا لو العلامة اتشالت (لكل اشعار)
  const inLocOn = () => kind === 'back' && !draft().allLocs;
  function toggleInLoc() {
    if (kind !== 'back') return false;
    const d = draft();
    d.allLocs = !d.allLocs; keep(); poMark();
    flash(d.allLocs ? 'البحث في كل الأصناف: الصنف اللي مالوش رصيد في ' + locName() + ' مايرجعش منه' : 'البحث في الأصناف اللي عليها رصيد في ' + locName() + ' بس');
    return true;
  }
  // F2 أو دوسة على المربع: يعلّم / يشيل العلامة (لكل فاتورة)
  function togglePo() {
    const d = draft();
    if (kind !== 'buy') return false;
    if (!d.sup) { flash('اختار المورد الأول', true); return false; }
    if (po.sup !== d.sup.id || !po.rows.length) { flash('مفيش أصناف مطلوبة من ' + d.sup.name + ' لسه ماجتش', true); poMark(); return false; }
    d.poOff = !d.poOff; keep(); poMark();
    return true;
  }
  // البحث في المطلوب من المورد: أول كلمة من أول الاسم (إلا «وسط الاسم»)، والباقي في أي حتة، زي البحث العادي
  function poFind(q, mid) {
    const ts = words(q).slice(0, 6).map((t) => t.toLowerCase());
    if (!ts.length) return [];
    return po.rows.filter((r) => ts.every((t, i) => [r.name_en, r.name_ar || ''].some((n) => { const s = String(n || '').toLowerCase(); return mid || i ? s.includes(t) : s.startsWith(t); })))
      .sort((a, b) => String(a.name_en).localeCompare(String(b.name_en)));
  }
  async function loadLocs() {
    try { if (!locs) locs = await ui.call('/locations?select=id,name,is_default_sale&order=id'); } catch (e) { locs = null; flash(e.message, true); return; }
    const s = $q('#puLoc');
    if (!s || !locs) return;
    const d = draft();
    if (!d.loc || !locs.some((x) => x.id === d.loc)) { const def = locs.find((x) => x.is_default_sale) || locs[0]; d.loc = def ? def.id : null; keep(); }
    s.textContent = locName();
  }
  // «اختيار المخزن»: الأسهم تختار، Enter أو دوستين ياخدوه، والكود بعده. في المرتجع المخزن مايتغيّرش وفيه سطور (صلاحياتها من المخزن ده)
  async function openLocs() {
    if (draft().edit) { flash(kind === 'back' ? 'مخزن الاشعار مايتغيرش في التعديل: امسح الاشعار واعمله من المخزن الصح' : 'مخزن الفاتورة مايتغيرش في التعديل: البضاعة اتحطت فيه، انقلها بـ«تحويل»', true); return null; }
    if (!locs) await loadLocs();
    if (!locs || !isMine()) return null;
    const d = draft();
    let at = Math.max(0, locs.findIndex((x) => x.id === d.loc));
    const p = popup('loc', 'اختيار المخزن',
      '<div class="sa-list"><table><thead><tr><th>الرقم</th><th>اسم المخزن</th></tr></thead><tbody>' +
      locs.map((x, i) => '<tr data-k="' + i + '"><td dir="ltr">' + esc(x.id) + '</td><td dir="auto">' + esc(x.name) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<div class="sa-foot"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    const body = p.q('tbody');
    const mark = () => { Array.prototype.forEach.call(body.children, (tr, i) => tr.classList.toggle('on', i === at)); const on = body.children[at]; if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); };
    const take = (i) => {
      const x = locs[i]; if (!x) return;
      if (kind === 'back' && x.id !== d.loc && d.lines.length) { flash('امسح السطور الأول وبعدين غيّر المخزن', true); return; }
      close(p); d.loc = x.id; keep();
      const s = $q('#puLoc'); if (s) s.textContent = x.name;
      render(); entry = null; renderEntry(); focusSel(codeBox());
    };
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); mark(); } });
    body.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
    let num = '', numAt = 0;   // «الرقم» بيتكتب كمان: 2 ← المخزن اللي رقمه 2
    p.key = (c) => {
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[c], dg = /^(?:Digit|Numpad)(\d)$/.exec(c);
      if (step) { at = clamp(at + step, 0, locs.length - 1); mark(); return true; }
      if (dg) {
        num = Date.now() - numAt < 1200 ? num + dg[1] : dg[1]; numAt = Date.now();
        const i = locs.findIndex((x) => String(x.id) === num), j = i >= 0 ? i : locs.findIndex((x) => String(x.id).indexOf(num) === 0);
        if (j >= 0) { at = j; mark(); }
        return true;
      }
      if (c === 'Enter') { take(at); return true; }
      return false;
    };
    mark();
    return p;
  }
  const locName = () => { const x = (locs || []).find((y) => y.id === draft().loc); return x ? x.name : 'المخزن'; };

  // سطر في الجدول (المتسجل والمكتوب دلوقتي بنفس الأعمدة)
  function cell(l, c, i) {
    switch (c) {
      case 'n': return String(i + 1);
      case 'code': return esc(l.id);
      case 'name': return M.pic(l.id) + '<span dir="auto">' + esc(l.name) + '</span>' + (l.back ? ' <small class="pu-back">' + (l.lock ? 'رجع للمورد بإشعار' : 'إشعار: بيرجع للمورد') + '</small>' : l.ar && l.ar !== l.name ? '<small dir="auto">' + esc(l.ar) + '</small>' : '');
      case 'x': return l.x ? mmyy(l.x) : (kind === 'back' ? 'من غير' : '');
      case 'qty': return esc(l.packs);
      case 'units': return l.parts > 1 ? esc(l.units || 0) : '';
      case 'lot': return esc(l.patch || '');
      case 'price': return n2(cents(l.price)) + (l.setPrice ? ' <small class="pu-new">جديد</small>' : '');
      case 'd1': return pct(discOf(l));    // السطر بتكلفته: الخصم اللي بيطلّعها
      case 'd2': return pct(disc2Of(l));
      case 'tax': return l.tax ? n3(l.tax) : '0';
      case 'cost': return n3(packCost(l));
      case 'bonus': return esc(l.bonus || 0);
      case 'total': return n2(lineC(l));
      default: return '';
    }
  }
  const tdOf = (c) => '<td' + (/^(code|x|qty|units|lot|price|tax|d1|d2|cost|bonus|total)$/.test(c) ? ' dir="ltr"' : '') + (c === 'name' ? ' class="sa-name"' : '') + ' data-c="' + c + '">';
  function render() {
    if (!ui || !isMine()) return;
    poMark();
    const d = draft(), ci = entry || sel < 0 ? -1 : chosen(), back = kind === 'back', ed = d.edit;   // المؤشر على السطر الفاضي: مفيش سطر متعلّم
    $q('.sa-title').textContent = ed ? (back ? 'تعديل مرتجع مشتريات رقم ' : 'تعديل فاتورة مشتريات رقم ') + '\u2068' + ed.code + '\u2069' : back ? 'اشعار مرتجع مشتريات' : 'فاتورة مشتريات';
    $q('.sa').classList.toggle('pu-editing', !!ed);
    $q('.sa-rows').innerHTML = d.lines.map((l, i) => (entry && entry.at === i ? '' :
      '<tr data-i="' + i + '" class="' + (i === ci ? 'on' : '') + (l.back ? ' back' : '') + '">' + cols().map((c) => tdOf(c[0]) + cell(l, c[0], i) + '</td>').join('') + '</tr>')).join('');
    $q('.sa-grid thead').querySelectorAll('[data-col]').forEach((th) => {
      const on = !!d.cols[th.getAttribute('data-col')];
      th.classList.toggle('on', on);
      th.textContent = TOG[th.getAttribute('data-col')] + (on ? ' *' : '');
    });
    const thc = $q('.sa-grid thead [data-h="cost"]');   // «بحساب سعر التكلفة»: المؤشر بيقف عند «التكلفة» (بنجمة زي فارما فلاي)
    if (thc) { const cm = !back && !!d.costMode; thc.classList.toggle('pu-on', cm); thc.textContent = 'التكلفة' + (cm ? ' *' : ''); }
    const r2 = $q('#puRef2');   // «رقم المنشأة» من الفاتورة المفتوحة (بعد تحميل أو تعديل أو حفظ)، إلا وهو بيتكتب
    if (r2 && document.activeElement !== r2 && r2.value !== (d.ref2 || '')) r2.value = d.ref2 || '';
    const info = [];
    if (d.sup) info.push('<span>المورد: <b>' + esc(d.sup.name) + '</b></span>');
    info.push('<span>' + d.lines.length + ' سطر</span>');
    if (!back && d.costMode) info.push('<span class="pu-cm">بحساب سعر التكلفة لكل صنف</span>');   // «نوع الفاتورة»
    if (ed && ed.no) info.push('<span>رقمنا <b dir="ltr">' + esc(ed.no) + '</b></span>');   // «رقمنا الداخلي» زي فارما فلاي (txtInvoiceID)
    if (ed) info.push('<span>قبل التعديل <b dir="ltr">' + n2(ed.totalC) + '</b></span>');
    if (back && locs) info.push('<span>من: <b>' + esc(locName()) + '</b></span>');
    $q('.sa-bill').innerHTML = info.join('<i>·</i>');
    $q('#puSupName').textContent = d.sup ? d.sup.name : '';
    drawInfo();
    drawTotals();
    const on = $q('.sa-rows tr.on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }
  // الفاتورة بالسطر اللي بيتكتب (جديد أو بيتعدّل): الإجماليات بتمشي مع الكتابة، مش بعد ما السطر يتسجل
  function liveBooks(d) {
    const ls = d.lines.slice();
    if (entry && entry.l && qOf(entry.l) > 0) { if (entry.at >= 0 && entry.at < ls.length) ls[entry.at] = entry.l; else if (entry.at < 0) ls.push(entry.l); }
    return Object.assign({}, d, { lines: ls });
  }
  function drawTotals() {
    if (!ui || !isMine()) return;
    const d = liveBooks(draft()), back = kind === 'back';
    const s = sumC(d), r = backC(d);
    // تحت الجدول زي فارما فلاي: «المجموع الأساسى» و«ضريبة» و«1% ضريبة» و«المجموع الكلى»؛ والإجمالي الكبير = المجموع الكلى لما فيه ضريبة
    const vat = back ? 0 : vatC(d), one = back ? 0 : oneC(d), xd = back ? 0 : cents(d.xd), xc = back ? 0 : cents(d.xc), taxed = !!(vat || one || xd || xc);
    if (!back) {
      const v = (k, t) => { const x = $q('.pu-vat [data-v="' + k + '"]'); if (x) x.textContent = t; };
      v('base', n2(s)); v('vat', n2(vat)); v('one', d.onePct ? '-' + n2(one) : ''); v('xd', '-' + n2(xd)); v('xc', n2(xc)); v('all', n2(s + vat - one - xd + xc));
      const sx = (k, on) => { const x = $q('.pu-vat [data-x="' + k + '"]'); if (x) x.hidden = !on; };
      sx('xd', xd > 0); sx('xc', xc > 0);
      const c1 = $q('#puOne'); if (c1) c1.checked = !!d.onePct;
      // «إجمالى سعر الجمهور» = Σ (العلب + البونص) × سعر بيع السطر (من غير السطر اللي بيرجع للمورد)، و«نسبة الخصم الصافية» = (الجمهور − صافي التكلفة) ÷ الجمهور
      // صافي التكلفة = تكلفة السطور الباقية + الضريبة − الخصم الإضافي + التكاليف الإضافية. «1% ضريبة» مش بتتخصم: دي ضريبة بتتحجز من المورد مش توفير
      const kept = { lines: d.lines.filter((l) => !l.back && !l.free) }, pub = saleC(d), netCost = sumC(kept) + vatC(kept) - xd + xc;
      const pv = (k, t) => { const x = $q('.pu-pubt [data-v="' + k + '"]'); if (x) x.textContent = t; };
      pv('pub', n2(pub));
      pv('np', pub > 0 ? (Math.round((pub - netCost) / pub * 10000) / 100).toFixed(2) + '%' : '');
      const npb = $q('.pu-pubt [data-v="np"]'); if (npb) npb.classList.toggle('neg', pub > 0 && pub < netCost);
    }
    $q('.sa-total small').textContent = back ? 'إجمالي المرتجع' : taxed ? 'المجموع الكلى' : 'المجموع';
    $q('.sa-total strong').textContent = n2(s + vat - one - xd + xc);
    const sub = [];
    if (r) sub.push('<span>الإشعار</span> <b dir="ltr">-' + n2(r) + '</b>');
    $q('.sa-sub').innerHTML = sub.join(' · ');
  }
  // المربع المنقّط: الصنف اللي بيتكتب أو المختار: الموجود، له تاريخ، الأجزاء، وآخر شرا (زي مربع فارما فلاي)
  function drawInfo() {
    const box = $q('.sa-info'), l = entry ? entry.l : draft().lines[chosen()];
    if (!l) { box.innerHTML = ''; return; }
    const facts = ['<span>الموجود <b dir="ltr">' + esc(qtyText(l.onhand, l.parts, l.unit)) + '</b></span>',
      '<span>له تاريخ <b>' + (l.hasX === true ? 'نعم' : l.hasX === false ? 'لا' : 'مش معروف') + '</b></span>', '<span>الأجزاء <b>' + esc(l.parts) + '</b></span>',
      // زي مربع فارما فلاي: «سعر البيع» (اللي في الكارت) و«المورد الاساسى»
      '<span>سعر البيع <b dir="ltr">' + (l.cardPrice == null ? '—' : n2(cents(l.cardPrice))) + '</b></span>',
      '<span>المورد الاساسى <b dir="auto">' + (l.sup ? esc(l.sup) : '—') + '</b></span>'];
    if (kind === 'buy' && l.vatPct) facts.push('<span>ضريبة القيمة المضافة <b dir="ltr">' + Number(l.vatPct) + '%</b></span>');
    // «الربحية» للسطر ده (فارما فلاي بيحسبها مع حفظ السطور): بتتحسب مع الكتابة، وبالسالب = التكلفة أعلى من سعر البيع
    const pr = kind === 'buy' && !l.back ? lineProfit(l) : null;
    if (pr != null) facts.push('<span class="pu-prof' + (pr < 0 ? ' neg' : '') + '">الربحية <b dir="ltr" data-prof>' + pr.toFixed(2) + '%</b></span>');
    const z = l.last;
    if (z) facts.push('<span>آخر شرا <b dir="ltr">' + dmy(z.day) + '</b> من <b>' + esc(z.supplier) + '</b> بخصم <b dir="ltr">' + pct(z.disc) + '%</b>' +
      (Number(z.bonus) ? ' وبونص <b dir="ltr">' + esc(z.bonus) + '</b> على <b dir="ltr">' + esc(z.packs) + '</b>' : '') + '</span>');
    else if (!l.lineId) facts.push('<span>أول مرة يتشري</span>');
    const warn = [];
    if (l.back) warn.push('<span class="sa-note">' + (l.lock ? 'السطر ده رجع للمورد بإشعار: مايتعدلش («−» بيرجّعه شرا)' : 'إشعار: السطر ده بيرجع للمورد على نفس الفاتورة') + '</span>');
    if (l.free && !l.back) warn.push('<span class="sa-note">' + (kind === 'back' ? 'اشعار بالقيمة: الصنف ده مالوش مخزون ولا صلاحية، وقيمته في إجمالي الاشعار وحساب المورد'
      : 'فاتورة بالقيمة: الصنف ده مالوش مخزون ولا صلاحية، وقيمته في إجمالي الفاتورة وحساب المورد') + '</span>');
    if (l.setPrice) warn.push('<span class="sa-note">السعر الجديد ' + n2(cents(l.price)) + ' هيتكتب في كارت الصنف مع الفاتورة</span>');
    if (kind === 'buy' && !l.back && fixedCost(l) && Number(l.cost) > Number(l.price || 0)) {
      warn.push('<span class="sa-note pu-warn">التكلفة أعلى من سعر البيع: عدّل سعر البيع (I) أو من «خيارات» ← «تعديل سعر البيع» قبل الحفظ</span>');
    }
    box.innerHTML = M.pic(l.id, 'big') + '<div class="sa-nm"><span dir="auto">' + esc(l.name) + '</span>' + (l.ar && l.ar !== l.name ? '<small dir="auto">' + esc(l.ar) + '</small>' : '') + '</div>' +
      '<div class="sa-facts">' + facts.join('') + warn.join('') + '</div>';
  }
  // السطر اللي بيتكتب: خانة الكود لوحدها، أو الصنف بخانات الكمية والخصم والصلاحية والبونص
  // «بحساب سعر التكلفة لكل صنف»: «التكلفة» مكان الخصم الأساسي والإضافي
  const STEPS = () => (kind === 'back' ? ['qty', 'd1', 'd2', 'bonus'] : draft().costMode ? ['qty', 'units', 'tax', 'cost', 'x', 'lot', 'bonus']
    : ['qty', 'units', 'tax', 'd1', 'd2', 'x', 'lot', 'bonus']);
  // «أجزاء» بتتكتب للصنف اللي علبته أكتر من جزء بس
  // والصنف اللي «له تاريخ No» مالوش خانة صلاحية زي فارما فلاي: Enter بعد الخصم بيعدّيها؛ والسطر «بالقيمة» مالوش صلاحية ولا رقم تشغيلة
  const stepOn = (s) => (s === 'units' && !(entry && entry.l.parts > 1) ? false : s === 'x' && entry && entry.l.hasX === false ? false
    : s === 'lot' && entry && entry.l.free ? false : TOG[s] ? !!draft().cols[s] : true);
  function renderEntry() {
    const t = $q('.sa-entry');
    if (!t) return;
    const n = draft().lines.length, all = cols();
    if (!entry) {
      t.innerHTML = '<tr><td class="sa-n">' + (n + 1) + '</td><td class="sa-cell" colspan="2"><div class="mic-row"><input id="puCode" type="text" dir="ltr" autocomplete="off" spellcheck="false" aria-label="الكود" placeholder="الكود أو الباركود أو الاسم + Enter"><button type="button" class="vo-mic" data-say="item" aria-label="قول اسم الصنف" title="قول اسم الصنف">🎤</button></div></td><td colspan="' + (all.length - 3) + '"></td></tr>';
      return;
    }
    const l = entry.l, i = entry.at < 0 ? n : entry.at, steps = STEPS();
    const box = (c, v) => '<input class="pu-in" data-s="' + c + '" type="text" ' + (c === 'lot' ? 'maxlength="' + LOTMAX + '" spellcheck="false"' : 'inputmode="decimal"') +
      ' dir="ltr" autocomplete="off" value="' + esc(v) + '"' + (stepOn(c) ? '' : ' disabled') + '>';
    const val = { qty: l.packs || (l.units ? 0 : ''), units: l.units || 0, tax: taxText(l), d1: pct(discOf(l)), d2: pct(disc2Of(l)), cost: costText(l),
      x: l.x ? mmyy(l.x).replace('/', '') : '', lot: l.patch || '', bonus: l.bonus || 0 };
    // اللي ظاهر في الخانات أول ما السطر نزل: Enter عليه من غير تغيير مايلمسش التكلفة المكتوبة (مايقرّبهاش)
    entry.shown = { d1: val.d1, d2: val.d2, cost: val.cost };
    if (entry.cost0 === undefined) entry.cost0 = fixedCost(l) ? Number(l.cost) : null;
    entry.raw = { d1: l.d1 || 0, d2: l.d2 || 0 };   // الخصم بكل أرقامه: اللي ظاهر 4 بس، وEnter عليه من غير تغيير مايقرّبوش
    t.innerHTML = '<tr class="on">' + all.map((c) => {
      const k = c[0];
      if (steps.indexOf(k) >= 0) return tdOf(k) + box(k, val[k]) + '</td>';
      return tdOf(k) + cell(l, k, i) + '</td>';
    }).join('') + '</tr>';
  }
  const typedDisc = (s, v) => (entry.raw && entry.shown && v === entry.shown[s] && entry.cost0 == null ? entry.raw[s] : num(v));
  const stepBox = (s) => $q('.sa-entry input[data-s="' + s + '"]');
  function goStep(s) {
    entry.step = s;
    const x = stepBox(s);
    if (x) focusSel(x);
  }
  // قيمة الخانات اللي بتتكتب دلوقتي: التكلفة والإجمالي بيتحسبوا مع الكتابة
  function onInput(e) {
    if (e.target.id === 'puDoc') { draft().doc = e.target.value; keep(); return; }
    if (e.target.id === 'puRef2') { draft().ref2 = e.target.value; keep(); return; }
    if (!entry || !e.target.matches('.pu-in')) return;
    const l = entry.l, s = e.target.getAttribute('data-s'), v = e.target.value;
    if (s === 'lot') { l.patch = v; return; }
    if (s === 'qty' && isNum(v)) l.packs = num(v);
    if (s === 'units' && isNum(v)) l.units = num(v);
    if ((s === 'd1' || s === 'd2') && isNum(v) && num(v) <= 100 && !(fixedCost(l) && entry.shown && v === entry.shown[s])) { unfix(l); l[s] = typedDisc(s, v); }
    // «التكلفة»: اللي كان ظاهر = التكلفة المكتوبة بالظبط، وغيره = اللي اتكتب
    if (s === 'cost' && isNum(v) && ascii(v).trim()) l.cost = entry.shown && v === entry.shown.cost && entry.cost0 != null ? entry.cost0 : num(v);
    if (s === 'bonus' && isNum(v)) l.bonus = num(v);
    if (s === 'tax' && isNum(v)) { l.tax = Math.round(num(v) * 1000) / 1000; l.taxSet = true; entry.taxIn = true; }
    if (kind === 'buy' && s !== 'tax') fixTax(l);   // الضريبة ماشية مع التكلفة لحد ما تتكتب بإيد
    const tr = $q('.sa-entry tr');
    if (!tr) return;
    const c = tr.querySelector('[data-c="cost"]'), t = tr.querySelector('[data-c="total"]'), tb = tr.querySelector('input[data-s="tax"]');
    if (c && !c.querySelector('input')) c.textContent = n3(packCost(l));   // في «بحساب سعر التكلفة» التكلفة خانة، والخصم هو اللي بيتحسب
    ['d1', 'd2'].forEach((k) => { const x = tr.querySelector('[data-c="' + k + '"]'); if (x && !x.querySelector('input')) x.textContent = cell(l, k, 0); });
    if (t) t.textContent = n2(lineC(l));
    if (tb && s !== 'tax') tb.value = taxText(l);
    const pf = $q('.sa-info [data-prof]'), pr = lineProfit(l);   // «الربحية» ماشية مع الكتابة
    if (pf && pr != null) { pf.textContent = pr.toFixed(2) + '%'; pf.parentNode.classList.toggle('neg', pr < 0); }
    drawTotals();   // الإجماليات تحت الجدول والإجمالي الكبير مع السطر اللي بيتكتب
  }
  function flash(t, bad) {
    const m = ui && isMine() && $q('.sa-msg');
    if (!m) return;
    m.textContent = t || '';
    m.className = 'sa-msg' + (bad ? ' ag-err' : t ? ' ag-ok' : '');
    clearTimeout(msgT);
    if (t) msgT = setTimeout(() => { if (m.textContent === t) { m.textContent = ''; m.className = 'sa-msg'; } }, bad ? 9000 : 15000);
  }
  // المؤشر في خانة الكود (الاسكانر بيكتب فيها)، إلا لو فيه شباك مفتوح أو سطر بيتكتب أو خانة من اللي فوق
  function home() {
    if (!ui || !isMine() || pops.length) return;
    if (entry) { goStep(entry.step); return; }
    const a = document.activeElement;
    if (a && a.closest && a.closest('.pu-top')) return;
    const c = codeBox(), d = draft();
    // فاتورة لسه فاضية (اتفتحت تاني بـ Ctrl+P): زي أول مرة، المؤشر في رقم الفاتورة. كان في الكود، والرقم بيدوّر على صنف
    if (!d.sup && !d.doc && !d.lines.length && !d.edit && !(c && c.value) && $q('#puDoc')) { focusSel($q('#puDoc')); return; }
    if (c && a !== c) c.focus({ preventScroll: true });
  }
  const focusSel = (x) => { if (x) { x.focus(); if (x.select) x.select(); } };
  function onClick(e) {
    if (e.target.closest('.sa-shade')) return;
    const sayB = e.target.closest('[data-say]');
    if (sayB) {   // 🎤 جنب المورد أو الكود: شباك البحث وهو سامع
      if (sayB.getAttribute('data-say') === 'sup') M.say(openSuppliers('').q('[data-voice]'));
      else if (!draft().sup) { flash('اختار المورد الأول', true); focusSel($q('#puSup')); }
      else M.say(openSearch('').q('[data-voice]'));
      return;
    }
    const k = e.target.closest('[data-key]');
    if (k) {
      const L = window.AgzaLabels;
      const f = { po: togglePo, inloc: toggleInLoc, loc: openLocs, plus: repeatLast, minus: kind === 'back' ? removeLine : markBack, del: kind === 'back' ? removeLine : changeItem, I: openPrice, U: countItem, edit: editSel, end: openFinish, X: cancel, find: openFind, sup: () => openSuppliers(''),
        opt: openOptions,
        labels: () => L && L.open(ui, () => { if (isMine()) home(); }),
        lclear: () => L && L.clearAll(ui, (x) => { if (!isMine()) return; if (x) flash('حقيبة اللواصق اتفضّت (' + x.removed + ' سطر)'); home(); }) }[k.getAttribute('data-key')];
      if (f) f();
      return;
    }
    const th = e.target.closest('th[data-col]');
    if (th) { const d = draft(), c = th.getAttribute('data-col'); d.cols[c] = !d.cols[c]; keep(); render(); if (entry) { const v = stepBox(c); if (v) v.disabled = !stepOn(c); } home(); return; }
    const tr = e.target.closest('.sa-rows tr[data-i]');
    if (tr && !entry) { sel = Number(tr.getAttribute('data-i')); render(); }
    if (e.target.id === 'puCode' && sel >= 0) { sel = -1; render(); }   // دوسة على خانة الكود = المؤشر على السطر الفاضي
    if (!pops.length && !e.target.closest('input, textarea, button, select')) home();
  }
  function onDbl(e) {
    if (e.target.closest('.sa-shade') || entry) return;
    const tr = e.target.closest('.sa-rows tr[data-i]');
    if (tr) editLine(Number(tr.getAttribute('data-i')));
  }
  // الأسهم زي فارما فلاي: المؤشر بيمشي على السطور والسطر الفاضي اللي تحتهم (sel = -1). على سطر: Enter يكتبه تاني،
  // Delete يغيّر صنفه، و«−» بيرجّع السطر اللي فوقه
  function move(n) {
    const len = draft().lines.length;
    if (!len) return;
    const c = clamp((sel >= 0 && sel < len ? sel : len) + n, 0, len);
    sel = c >= len ? -1 : c;
    render();
  }

  // ------------------------------------------------------------------ الشبابيك الصغيرة
  function popup(name, title, inner, wide) {
    const host = $q('.sa-pops');
    const shade = document.createElement('div');
    shade.className = 'sa-shade';
    shade.innerHTML = '<div class="sa-pop' + (wide ? ' wide' : '') + '" role="dialog" aria-label="' + esc(title) + '" data-name="' + name + '">' +
      '<div class="sa-popbar"><b>' + esc(title) + '</b><button type="button" class="sa-x1" data-close aria-label="قفل">×</button></div><div class="sa-in">' + inner + '</div></div>';
    host.appendChild(shade);
    const w = shade.firstChild;
    const p = { name, w, shade, key: null, esc: null, q: (s) => w.querySelector(s), err: (t) => { const x = w.querySelector('.sa-err'); if (x) x.textContent = t || ''; } };
    w.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) { if (p.esc) p.esc(); else close(p); } });
    pops.push(p);
    return p;
  }
  function close(p) {
    const i = pops.indexOf(p);
    if (i < 0) return;
    M.hush();
    pops.splice(i, 1);
    p.shade.remove();
    home();
    setTimeout(home, 0);
  }
  const top = () => pops[pops.length - 1];
  const field = (label, attr, value, cls) => '<label class="sa-f' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><input ' + attr + ' type="text" autocomplete="off" value="' + esc(value == null ? '' : value) + '"></label>';
  const numField = (label, attr, value, cls) => field(label, attr + ' inputmode="decimal" dir="ltr"', value, cls);
  const shown = (label, attr, cls) => '<div class="sa-f' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><output ' + attr + ' dir="ltr"></output></div>';
  const nameOut = (l) => '<div class="sa-f"><span>اسم الصنف</span><output dir="auto">' + esc(l.name) + '</output></div>';
  // «تأكيد»: «نعم» عليها المؤشر (طلبه 2026-12-14؛ كان «لا» زي فارما فلاي)؛ Y / N والأسهم وEnter، وEsc = لا. yesFirst فاضل للنداءات القديمة
  // once = مفتاح للرسالة: مربع «عدم اظهار هذه الرسالة مرة اخرى» (فارما فلاي ChkConfirm)، والإجابة بتتحفظ للمستخدم على الجهاز ده
  function ask(text, yes, no, yesFirst, once) {
    const NA = once && window.AgzaNoAsk, kept = NA ? NA.get(once) : '';
    if (kept === 'y') { yes(); return; }
    if (kept === 'n') { if (no) no(); return; }
    const p = popup('ask', 'تأكيد', '<p class="sa-qtext">' + esc(text) + '</p>' + (NA ? '<label class="sa-once"><input type="checkbox" data-once> عدم اظهار هذه الرسالة مرة اخرى</label>' : '') +
      '<div class="sa-acts"><button type="button" class="it-btn sa-ok" data-yes>نعم</button><button type="button" class="it-btn it-soft" data-no>لا</button></div>');
    const y = p.q('[data-yes]'), n = p.q('[data-no]'), keep = (v) => { const c = p.q('[data-once]'); if (c && c.checked) NA.set(once, v); };
    y.onclick = () => { keep('y'); close(p); yes(); };
    n.onclick = () => { keep('n'); close(p); if (no) no(); };
    p.esc = () => n.click();
    y.focus();
    p.key = (c) => {
      if (c === 'ArrowLeft' || c === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (c === 'KeyY') { y.click(); return true; }
      if (c === 'KeyN') { n.click(); return true; }
      // Enter على «لا» = لا؛ على مربع «عدم اظهار» أو أي حتة تانية = «نعم» (المؤشر عليها)، مش «لا» والإجابة تتحفظ «لا» على طول
      if (c === 'Enter') { (document.activeElement === n ? n : y).click(); return true; }
      return false;
    };
  }
  // رسالة بزرار OK بس زي فارما فلاي (Enter أو Esc يقفلها)، وبعدها then()
  function tell(text, then) {
    const p = popup('msg', 'تنبيه', '<p class="sa-qtext">' + esc(text) + '</p><div class="sa-acts"><button type="button" class="it-btn sa-ok" data-ok>OK</button></div>');
    const ok = p.q('[data-ok]');
    ok.onclick = () => { close(p); if (then) then(); };
    p.esc = () => ok.click();
    ok.focus();
    p.key = (c) => { if (c === 'Enter' || c === 'Space') { ok.click(); return true; } return false; };
  }

  // ------------------------------------------------------------------ المورد
  const SUP = 'id,name,legacy_id,kind,active,short';
  const supOf = (r) => ({ id: r.id, name: r.name, no: r.legacy_id || '', short: r.short || '', kind: r.kind, active: r.active !== false });
  // زي فارما فلاي: المورد بالرقم، أو بالرمز (SKY، PHAR…: اللي رمزه بيبدأ بالمكتوب الأول، والمطابق بالظبط فوق)، أو بالاسم
  function findSuppliers(q) {
    const t = ascii(q).trim();
    if (/^\d{1,9}$/.test(t)) return ui.call('/suppliers?select=' + SUP + '&or=' + encodeURIComponent('(legacy_id.eq.' + t + ',id.eq.' + t + ')') + '&limit=5').then((r) => (r || []).map(supOf));
    const ts = words(t).slice(0, 5);
    if (!ts.length) return ui.call('/suppliers?select=' + SUP + '&active=eq.true&order=name.asc&limit=200').then((r) => (r || []).map(supOf));
    const code = /^[A-Za-z0-9\u0600-\u06FF._-]{1,20}$/.test(t) ? t : '';
    const and = encodeURIComponent('(' + ts.map((x) => 'name.ilike.*' + x + '*').join(',') + ')');
    return Promise.all([
      code ? ui.call('/suppliers?select=' + SUP + '&active=eq.true&short=ilike.' + encodeURIComponent(code + '*') + '&order=short.asc&limit=20') : Promise.resolve([]),
      ui.call('/suppliers?select=' + SUP + '&active=eq.true&and=' + and + '&order=name.asc&limit=50')
    ]).then(([byCode, byName]) => {
      const up = code.toUpperCase();
      const hit = (byCode || []).slice().sort((a, b) => (String(a.short).toUpperCase() === up ? 0 : 1) - (String(b.short).toUpperCase() === up ? 0 : 1));
      const seen = {}, all = hit.concat(byName || []).filter((x) => (seen[x.id] ? false : (seen[x.id] = true)));
      return all.length ? all : ui.call('/suppliers?select=' + SUP + '&active=eq.true').then((rows) => M.soundNames(t, rows, (x) => x.name, 12));
    }).then((r) => (r || []).map(supOf));
  }
  function clearMissed() {
    if (missed && $q('.sa-msg') && $q('.sa-msg').textContent === missed) flash('');
    missed = '';
  }
  function setSup(s) {
    const d = draft();
    clearMissed();
    if (!d.sup || d.sup.id !== s.id) d.poOff = false;   // مورد جديد: المربع متعلّم من الأول زي فارما فلاي
    d.sup = { id: s.id, name: s.name, no: s.no };
    keep();
    $q('#puSup').value = s.no || s.id;
    render();
    if (kind === 'back') {   // زي فارما فلاي: المورد ← «..» المخزن ← الكود (وفيه سطور: الكود على طول)
      if (!d.lines.length && !d.edit) openLocs(); else { entry = null; renderEntry(); focusSel(codeBox()); }
      return;
    }
    entry = null; renderEntry(); focusSel(codeBox());
    docCheck(d);
    loadPo(d);
  }
  // رقم فاتورة المورد اتدخل قبل كده؟ بيتقال أول ما المورد يتختار زي فارما فلاي، مش بعد ما الفاتورة كلها تتكتب:
  // «تم ادخال فاتورة سابقة لها نفس هذا الرقم» ← OK ← «هل تريد استخدام هذا الرقم لفاتورة اخرى؟» نعم = الفاتورة بتتحفظ بنفس الرقم
  // (dup_ok للدفتر)، لا = المؤشر يرجع للرقم يتغيّر (طلبه 2026-12-17: «زي فارما فلاي»؛ كان الدفتر بيرفض التكرار).
  // والمرتجع زي فارما فلاي: «رقم الاشعار مستعمل من قبل» بعد Enter على الرقم، لأي رقم عند أي مورد (ph.purchase_return_doc_used)
  async function docCheck(d) {
    const box = $q('#puDoc'), doc = (box ? box.value : d.doc || '').trim(), back = kind === 'back';
    if (!doc || (!back && !d.sup)) return;
    let no = null;
    try {
      no = back ? await ui.call('/rpc/purchase_return_doc_used', { method: 'POST', body: { p_doc: doc } })
        : await ui.call('/rpc/purchase_doc_used', { method: 'POST', body: { p_supplier: d.sup.id, p_doc: doc } });
    } catch (e) { return; }
    if (!no || (d.edit && no === d.edit.no) || d !== draft() || !isMine() || ($q('#puDoc') || {}).value.trim() !== doc) return;
    if (back) { flash('رقم الاشعار مستعمل من قبل (اشعارنا ' + no + ')', true); focusSel($q('#puDoc')); return; }
    if (d.dupOk === doc) return;   // اتسأل عليه قبل كده واتقال «نعم»
    dupAsk(d, doc, no);
  }
  function dupAsk(d, doc, no, then) {
    const was = document.activeElement;   // «نعم» بيرجّع المؤشر مكانه (التاريخ بعد الرقم، أو الكود بعد المورد)
    tell('تم ادخال فاتورة سابقة لها نفس هذا الرقم' + (no ? ' (فاتورتنا ' + no + ')' : ''), () => ask('هل تريد استخدام هذا الرقم لفاتورة اخرى؟',
      () => {
        if (d !== draft()) return;
        d.dupOk = doc; keep();
        if (then) then(); else if (was && was.isConnected && was !== document.body && isMine()) focusSel(was); else home();
      },
      () => { if (d !== draft() || !isMine()) return; flash('غيّر رقم فاتورة المورد'); focusSel($q('#puDoc')); }));
  }
  // Enter في خانة المورد: رقمه بالظبط ينزّله، واسمه أو رمزه أو فاضي يفتح «اختيار المورد» (الرمز المطابق أول سطر، وEnter ياخده)
  async function supEnter() {
    const t = ascii($q('#puSup').value).trim(), d = draft();
    if (d.sup && (t === String(d.sup.no) || t === String(d.sup.id))) { setSup(d.sup); return; }
    if (/^\d+$/.test(t)) {
      let r = [];
      try { r = await findSuppliers(t); } catch (e) { flash(e.message, true); return; }
      const hit = r.find((x) => String(x.no) === t) || r[0];
      if (hit && hit.active) { setSup(hit); return; }
      missed = hit ? 'المورد ' + hit.name + ' موقوف' : 'مفيش مورد بالرقم ' + t;
      flash(missed, true);
      focusSel($q('#puSup'));   // الرقم الغلط متحدد: اللي يتكتب بعده بيحل محله
      return;
    }
    openSuppliers(t);
  }
  function openSuppliers(text) {
    let list = [], at = 0, seq = 0, timer = 0, dirty = true, want = false;   // dirty: القايمة لسه ماتفلترتش على اللي اتكتب
    const p = popup('sup', 'اختيار المورد',
      '<div class="sa-line"><label for="puSupQ">الاسم أو الرقم أو الرمز</label><input id="puSupQ" type="text" dir="auto" autocomplete="off" spellcheck="false">' + M.mic('#puSupQ', 'قول اسم المورد') + '</div>' +
      '<p class="sa-count"></p><div class="sa-list"><table><thead><tr><th>الرقم</th><th>الرمز</th><th>اسم المورد</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="sa-foot"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const input = p.q('#puSupQ'), body = p.q('tbody'), count = p.q('.sa-count');
    const mark = () => { Array.prototype.forEach.call(body.children, (tr, i) => tr.classList.toggle('on', i === at)); const on = body.children[at]; if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); };
    const draw = () => {
      count.textContent = list.length ? 'عدد الموردين: ' + list.length : 'مفيش مورد بالاسم ده';
      body.innerHTML = list.map((s, i) => '<tr data-k="' + i + '"><td dir="ltr">' + esc(s.no || s.id) + '</td><td dir="ltr">' + esc(s.short) + '</td><td dir="auto">' + esc(s.name) + '</td></tr>').join('');
      mark();
    };
    const take = (i) => { const s = list[i]; if (!s) return; close(p); setSup(s); };
    const run = () => {
      const my = ++seq;
      clearTimeout(timer);
      findSuppliers(input.value).then((r) => {
        if (my !== seq || pops.indexOf(p) < 0) return;
        list = r || []; at = 0; dirty = false; draw();
        if (want) { want = false; take(at); }   // Enter اتداس قبل ما القايمة تتفلتر: ياخد أول سطر من النتيجة الجديدة
      }).catch((e) => { want = false; count.textContent = e.message; });
    };
    input.addEventListener('input', () => { dirty = true; clearTimeout(timer); timer = setTimeout(run, 200); });
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); mark(); input.focus(); } });
    body.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
    p.key = (c) => {
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[c];
      if (step) { at = clamp(at + step, 0, Math.max(0, list.length - 1)); mark(); return true; }
      if (c === 'Enter') { if (dirty) { want = true; run(); } else take(at); return true; }
      return false;
    };
    input.value = text || '';
    run();
    input.focus();
    return p;
  }

  // ------------------------------------------------------------------ «بحث» عن فاتورة محفوظة (F3) زي فارما فلاي
  // كود الفاتورة + Enter: لو فاتورة واحدة بالكود ده بالظبط بتتفتح على طول، ولو أكتر قايمة «رقم الفاتورة / المورد / التاريخ / القيمة»
  // (frmPurchaseInvoiceResult)، ولو مفيش بالظبط اللي فيها جزء من الكود. الكود فاضي = آخر الفواتير.
  function openFind() {
    const back = kind === 'back', doc = back ? 'purchase_return' : 'purchase';
    let list = [], at = 0, seq = 0, lastQ = null;
    const p = popup('find', back ? 'بحث عن اشعار مرتجع مشتريات' : 'بحث عن فاتورة مشتريات',
      '<div class="sa-line"><label for="puFindQ">' + (back ? 'رقم الاشعار' : 'كود الفاتورة') + '</label><input id="puFindQ" type="text" dir="ltr" autocomplete="off" spellcheck="false"></div>' +
      '<p class="sa-count"></p><div class="sa-list"><table><thead><tr><th>' + (back ? 'رقم الاشعار' : 'رقم الفاتورة') + '</th><th>اسم المورد</th><th>التاريخ</th><th>القيمة</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="sa-foot"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const input = p.q('#puFindQ'), body = p.q('tbody'), count = p.q('.sa-count');
    const mark = () => { Array.prototype.forEach.call(body.children, (tr, i) => tr.classList.toggle('on', i === at)); const on = body.children[at]; if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); };
    const take = (i) => { const r = list[i]; if (r) openView(doc, r.id); };
    const run = () => {
      const q = input.value.trim(), my = ++seq;
      lastQ = q;
      count.textContent = 'بيدوّر…';
      ui.call('/rpc/purchase_find', { method: 'POST', body: { p: { kind: doc, q: q } } }).then((r) => {
        if (my !== seq || pops.indexOf(p) < 0) return;
        list = (r && r.rows) || []; at = 0;
        const how = r && r.how;
        count.textContent = how === 'none' ? (back ? 'لا يوجد اشعار مرتجع له الكود المدخل' : 'لا توجد فاتورة مشتريات لها الكود المدخل')
          : how === 'part' ? 'مفيش بالكود ده بالظبط: دي اللي فيها «' + q + '» (' + list.length + ')'
          : how === 'last' ? 'آخر ' + (back ? 'الاشعارات' : 'الفواتير') + ' (' + list.length + ')' : 'عدد النتايج: ' + list.length;
        count.classList.toggle('ag-err', how === 'none');
        body.innerHTML = list.map((x, i) => '<tr data-k="' + i + '"><td dir="ltr">' + esc(x.code) + '</td><td dir="auto">' + esc(x.supplier) + '</td>' +
          '<td dir="ltr">' + esc(dmy(x.day)) + '</td><td dir="ltr">' + n2(cents(x.value)) + '</td></tr>').join('');
        mark();
        if (how === 'exact' && list.length === 1) take(0);   // زي فارما فلاي: الكود لفاتورة واحدة بيفتحها على طول
      }).catch((e) => { if (my === seq) { count.textContent = e.message; count.classList.add('ag-err'); } });
    };
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); mark(); input.focus(); } });
    body.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
    p.key = (c) => {
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[c];
      if (step) { at = clamp(at + step, 0, Math.max(0, list.length - 1)); mark(); return true; }
      if (c === 'Enter') { if (input.value.trim() !== lastQ) run(); else take(at); return true; }
      return false;
    };
    run();
    input.focus();
    return p;
  }
  // الفاتورة المحفوظة بسطورها، و«طباعة الفاتورة» (Ctrl+P أو الزرار)
  // Enter مرتين بسرعة في «بحث»: الفاتورة تتفتح مرة واحدة (والمفتوحة فعلًا ماتتفتحش فوق نفسها)
  async function openView(doc, id) {
    if (viewBusy) return;
    viewBusy = true;
    try { await openView0(doc, id); } finally { viewBusy = false; }
  }
  async function openView0(doc, id) {
    let v = null;
    try { v = await ui.call('/rpc/purchase_view', { method: 'POST', body: { p_kind: doc, p_id: id } }); } catch (e) { flash(e.message, true); return; }
    if (!v || !isMine()) { if (!v) flash('الفاتورة دي مش موجودة', true); return; }
    const back = v.kind === 'purchase_return', title = (back ? 'اشعار مرتجع مشتريات رقم ' : 'فاتورة مشتريات رقم ') + v.code;
    const lines = v.lines || [];
    // «ضريبة» (عمود وصفوف تحت) لما الفاتورة عليها ضريبة أو «1% ضريبة»
    const vatOn = !back && (Number(v.vat_total) > 0 || Number(v.one_pct_value) > 0 || lines.some((l) => Number(l.tax) > 0));
    // «أجزاء» و«رقم التشغيلة» بيظهروا لما سطر عليه منهم (زي الضريبة)
    const unitsOn = !back && lines.some((l) => Number(l.units) > 0), lotOn = !back && lines.some((l) => l.patch);
    const heads = back ? ['م', 'الكود', 'اسم الصنف', 'الصلاحية', 'الكمية', 'سعر البيع', 'الخصم', 'إجمالي التكلفة']
      : ['م', 'الكود', 'اسم الصنف', 'الكمية'].concat(unitsOn ? ['أجزاء'] : [], ['سعر البيع'], vatOn ? ['ضريبة'] : [], ['الخصم', 'التكلفة', 'الصلاحية'], lotOn ? ['رقم التشغيلة'] : [], ['بونص', 'إجمالي التكلفة']);
    const rowsHtml = lines.map((l, i) => '<tr' + (l.returned ? ' class="pu-vback"' : '') + '><td>' + (i + 1) + '</td><td>' + esc(l.code) + '</td>' +
      '<td class="pu-vname">' + esc(l.name) + (l.returned ? ' <b class="pu-back">إشعار</b>' : '') + '</td>' +
      (back ? '<td>' + esc(mmyy(l.expiry)) + '</td><td>' + esc(qtyText(l.units, l.parts, l.unit_name)) + '</td><td>' + n2(cents(l.price)) + '</td><td>' + esc(l.disc == null ? '' : pct(l.disc)) + '</td>'
        : '<td>' + esc(String(Number(l.packs))) + '</td>' + (unitsOn ? '<td>' + (Number(l.units) ? esc(String(Number(l.units))) : '') + '</td>' : '') +
          '<td>' + n2(cents(l.price)) + '</td>' + (vatOn ? '<td>' + (Number(l.tax) ? n3(l.tax) : '') + '</td>' : '') +
          '<td>' + esc(l.disc == null ? '' : pct(l.disc)) + '</td><td>' + n3(l.cost) + '</td>' +
          '<td>' + esc(mmyy(l.expiry)) + '</td>' + (lotOn ? '<td>' + esc(l.patch || '') + '</td>' : '') + '<td>' + esc(Number(l.bonus) ? String(Number(l.bonus)) : '') + '</td>') +
      '<td>' + n2(cents(l.total)) + '</td></tr>').join('');
    const linesC = lines.reduce((s, l) => s + cents(l.total), 0), adj = cents(v.adjust);
    const info = [['المورد', v.supplier + (v.supplier_no ? ' (' + v.supplier_no + ')' : '')], [back ? 'رقم الاشعار' : 'رقم الفاتورة', v.code, 1], !back && v.ref2 ? ['رقم المنشأة', v.ref2, 1] : null, ['التاريخ', dmy(v.day), 1],
      !back && v.cost_mode ? ['نوع الفاتورة', 'بحساب سعر التكلفة لكل صنف'] : null,
      ['رقمنا', v.our_no || '', 1], ['المخزن', v.location || ''], ['بواسطة', v.by || ''], ['وقت الإدخال', v.at ? dmy(v.at.slice(0, 10)) + ' ' + v.at.slice(11) : '', 1],
      ['الحالة', v.settled ? 'مسددة' : 'غير مسددة'], back && v.purchase_no ? ['على فاتورة', v.purchase_no, 1] : null, !back && v.return_no ? ['اشعار المرتجع', v.return_no, 1] : null,
      v.edits ? ['آخر تعديل', (v.edited_at ? dmy(v.edited_at.slice(0, 10)) + ' ' + v.edited_at.slice(11) : '') + (v.edited_by ? ' · ' + v.edited_by : '') + ' (' + v.edits + ' مرة)'] : null,
      v.note ? ['ملاحظات', v.note] : null].filter(Boolean);
    // الضريبة و«خصم اضافى» و«تكاليف اضافية» جزء من فرق الفاتورة: بيظهروا لوحدهم، والباقي «خصم» أو «تكاليف»
    const vatV = vatOn ? cents(v.vat_total) : 0, oneV = vatOn ? cents(v.one_pct_value) : 0;
    const xdV = back ? 0 : cents(v.extra_discount), xcV = back ? 0 : cents(v.extra_charge), rest = adj - vatV + oneV + xdV - xcV;
    // «إجمالى سعر الجمهور» و«نسبة الخصم الصافية» زي الشاشة (من غير السطر اللي رجع للمورد بإشعار؛ «1% ضريبة» مش بتتخصم)
    let pubC = 0, keptC = 0, backVat = 0;   // backVat = ضريبة السطر اللي رجع للمورد: رجعت معاه
    if (!back) {
      lines.forEach((l) => {
        const q = (Number(l.packs) || 0) + (Number(l.units) > 0 && Number(l.parts) > 1 ? Number(l.units) / Number(l.parts) : 0);
        if (l.returned) backVat += Math.round((Number(l.tax) || 0) * (q + (Number(l.bonus) || 0)) * 100 + 1e-7);
        if (l.returned || l.stockless) return;   // «بالقيمة» مش في سعر الجمهور، زي شاشة الإدخال
        pubC += (q + (Number(l.bonus) || 0)) * cents(l.price);
        keptC += cents(l.total);
      });
      pubC = Math.round(pubC);
    }
    // صافي التكلفة = السطور اللي فضلت + الضريبة − خصم اضافى + تكاليف اضافية ± «خصم/تكاليف على الفاتورة» (الفرق اللي اتسجل وقت الحفظ)
    const netC = keptC + vatV - backVat - xdV + xcV + rest;
    const pubOn = !back && pubC > 0;
    const sums = [['مجموع السطور', n2(linesC)], vatV ? ['ضريبة القيمة المضافة', n2(vatV)] : null, oneV ? ['ضريبة ارباح تجارية (1%)', '-' + n2(oneV)] : null,
      xdV ? ['خصم اضافى', '-' + n2(xdV)] : null, xcV ? ['تكاليف اضافية', n2(xcV)] : null,
      rest ? [rest < 0 ? 'خصم على الفاتورة' : 'تكاليف على الفاتورة', n2(rest)] : null,
      [back ? 'اجمالي الاشعار' : 'اجمالي الفاتورة', n2(cents(v.total))], vatOn ? ['الاجمالى بدون ضرائب', n2(cents(v.total_taxless))] : null,
      pubOn ? ['إجمالى سعر الجمهور', n2(pubC)] : null,
      pubOn ? ['نسبة الخصم الصافية', (Math.round((pubC - netC) / pubC * 10000) / 100).toFixed(2) + '%'] : null].filter(Boolean);
    const sheet = '<div class="pu-view"><h3 class="pu-vh">' + esc(title) + '</h3>' +
      '<dl class="pu-vinfo">' + info.map((x) => '<div><dt>' + x[0] + '</dt><dd dir="' + (x[2] ? 'ltr' : 'auto') + '">' + esc(x[1]) + '</dd></div>').join('') + '</dl>' +
      '<div class="sa-list pu-vlist"><table class="pu-vtab"><thead><tr>' + heads.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rowsHtml + '</tbody></table></div>' +
      '<dl class="pu-vsum">' + sums.map((x) => '<div><dt>' + x[0] + '</dt><dd dir="ltr">' + x[1] + '</dd></div>').join('') + '</dl></div>';
    const p = popup('pview', title, sheet +
      '<p class="sa-err ag-err cd-noprint" role="alert"></p>' +
      '<div class="sa-acts cd-noprint"><button type="button" class="it-btn sa-ok" data-print>طباعة الفاتورة (Ctrl+P)</button>' +
      '<button type="button" class="it-btn it-soft" data-edit>' + (back ? 'تعديل الاشعار' : 'تعديل الفاتورة') + '</button><button type="button" class="it-btn it-soft pu-del" data-del>' + (back ? 'حذف الاشعار' : 'حذف الفاتورة') + '</button>' +
      '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    p.w.classList.add('pu-vpop');
    const eb = p.q('[data-edit]');
    if (eb) eb.onclick = () => { if (v.edit_block) p.err(v.edit_block); else if (back !== (kind === 'back')) editIn(back ? 'back' : 'buy', v.id); else if (back) loadReturnEdit(v.id); else loadEdit(v.id); };
    const xb = p.q('[data-del]');
    if (xb) xb.onclick = () => {
      if (v.edit_block) { p.err(v.edit_block); return; }
      p.err('');
      if (back) ask('متأكد من حذف اشعار المرتجع رقم \u2068' + v.code + '\u2069؟ أصنافه هترجع المخزون، وقيمته (' + n2(cents(v.total)) + ') هتتشال من حساب المورد', () => delReturn(v, p));
      else ask('متأكد من حذف فاتورة المشتريات رقم \u2068' + v.code + '\u2069؟ أصنافها هتطلع من المخزون، وإجماليها (' + n2(cents(v.total)) + ') هيطلع من حساب المورد', () => askGone(v, () => delInvoice(v, p)));
    };
    p.print = () => {
      const name = (document.getElementById('pharmacyName') || {}).textContent || '';
      const paper = document.createElement('div');
      paper.className = 'pu-sheet';
      paper.innerHTML = (name ? '<h2>' + esc(name) + '</h2>' : '') + p.q('.pu-view').innerHTML;
      ui.body().appendChild(paper);
      document.body.classList.add('cd-printing');
      paper.classList.add('cd-print');
      try { window.print(); } finally { document.body.classList.remove('cd-printing'); paper.remove(); }
    };
    p.q('[data-print]').onclick = () => p.print();
    p.q('[data-print]').focus();
  }

  // «حذف» فاتورة محفوظة زي فارما فلاي («Are you sure to delete this Invoice»): الحذف بيتكتب حركات عكسية، والسبب لو مابتتمسحش في الشباك
  async function delInvoice(v, p) {
    let r = null;
    try { r = await ui.call('/rpc/delete_purchase', { method: 'POST', body: { p: { client_uuid: uuid(), purchase_id: v.id } } }); } catch (e) {
      if (e.message === '401') return; if (pops.indexOf(p) >= 0) p.err(e.message); else flash(e.message, true); return;
    }
    if (!isMine()) return;
    gone('buy', v.id);
    while (pops.length) close(top());
    flash((r && r.repeat ? 'اتمسحت قبل كده: ' : 'اتمسحت: ') + 'فاتورة مشتريات رقم ' + v.code + ' · أصنافها طلعت من المخزون، و' + n2(cents(r && r.old_total)) + ' طلعت من حساب المورد');
  }

  // «حذف» اشعار مرتجع محفوظ: أصنافه بترجع المخزون وقيمته بتتشال من حساب المورد (ph.delete_purchase_return)
  async function delReturn(v, p) {
    let r = null;
    try { r = await ui.call('/rpc/delete_purchase_return', { method: 'POST', body: { p: { client_uuid: uuid(), return_id: v.id } } }); } catch (e) {
      if (e.message === '401') return; if (pops.indexOf(p) >= 0) p.err(e.message); else flash(e.message, true); return;
    }
    if (!isMine()) return;
    gone('back', v.id);
    while (pops.length) close(top());
    flash((r && r.repeat ? 'اتمسح قبل كده: ' : 'اتمسح: ') + 'اشعار مرتجع رقم ' + v.code + ' · أصنافه رجعت المخزون، و' + n2(cents(r && r.old_total)) + ' اتشالت من حساب المورد');
  }
  // «تعديل مرتجع مشتريات» زي فارما فلاي: الاشعار بينزل في الشاشة بسطوره (كل سطر بصلاحيته)، والحفظ بيكتب الفرق بس (ph.edit_purchase_return).
  // اللي في الاشعار بيتحسب مع الموجود: السطر يزيد لحد الموجود + اللي رجع فيه، والصنف اللي يتضاف من نفس الصلاحية كمان
  async function loadReturnEdit(id) {
    const d0 = books.back;
    if (d0.lines.length && !(d0.edit && d0.edit.id === id)) {
      ask(d0.edit ? 'متأكد من عدم حفظ التعديلات على اشعار المرتجع الحالي' : 'متأكد من عدم حفظ اشعار المرتجع الحالي', () => { books.back = newDraft(d0, 'back'); keep(); loadReturnEdit(id); });
      return;
    }
    let v = null;
    try { v = await ui.call('/rpc/purchase_return_edit_load', { method: 'POST', body: { p_id: id } }); } catch (e) {
      const t = top(); if (e.message === '401') return; if (t && t.err) t.err(e.message); else flash(e.message, true); return;
    }
    if (!v || !isMine()) return;
    const ls = v.lines || [];
    const d = Object.assign(newDraft(books.back, 'back'), {
      doc: v.code || '', day: v.day, sup: { id: v.supplier.id, name: v.supplier.name, no: v.supplier.no || '' }, loc: v.location_id,
      edit: { id: v.id, no: v.no, code: v.code || v.no, totalC: cents(v.total), adjC: cents(v.adjust),
        orig: ls.map((x) => ({ item: x.item_id, batch: x.batch_id, x: x.expiry || null, u: Number(x.units) })) },
      // السطر «بالقيمة» (stockless): من غير صلاحية ولا رصيد يتقاس عليه
      lines: ls.map((x) => ({
        id: x.item_id, name: x.name, ar: x.ar || '', parts: Math.max(1, Number(x.parts) || 1), unit: x.unit || 'شريط',
        price: Number(x.price), cardPrice: x.card_price == null ? null : Number(x.card_price), setPrice: false, sup: '', onhand: Number(x.onhand || 0),
        hasX: x.stockless ? false : null, last: null, packs: Number(x.packs), bonus: 0, d1: Number(x.disc) || 0, d2: 0, x: x.stockless ? null : x.expiry || null, back: false,
        free: !!x.stockless, lineId: x.batch_id, batches: x.stockless ? [] : [{ id: x.batch_id, x: x.expiry || null, q: Number(x.have) }],
        batch: x.stockless ? null : x.batch_id })) });
    books.back = d; keep();
    while (pops.length) close(top());
    entry = null; sel = -1;
    $q('#puDoc').value = d.doc; $q('#puDay').value = dmy(d.day); $q('#puSup').value = d.sup.no || d.sup.id;
    loadLocs(); render(); renderEntry();
    flash('تعديل مرتجع مشتريات رقم ' + d.edit.code + ': Enter على الرقم والتاريخ والمورد بينزّلك على السطور، وسهم لفوق لحد السطر ثم Enter يكتبه تاني، أو امسحه (−)، وEsc «انهاء» يحفظ التعديل');
    focusSel($q('#puDoc'));   // زي فارما فلاي: «تعديل» بيبدأ من رقم الاشعار
  }

  // «تعديل» فاتورة محفوظة زي فارما فلاي: بتنزل في الشاشة بسطورها، والحفظ بيكتب الفرق بس (ph.edit_purchase).
  // الفاتورة الجديدة اللي كانت مفتوحة بتتشال على جنب («فواتير شراء لم يتم حفظها»)، وتعديل تاني لسه ماتحفظش بيسأل الأول
  async function loadEdit(id) {
    const d0 = draft();
    if (d0.edit && d0.edit.id !== id && d0.lines.length) {
      ask('متأكد من عدم حفظ التعديلات على فاتورة المشتريات الحالية', () => { books.buy = newDraft(d0, 'buy'); keep(); loadEdit(id); });
      return;
    }
    let v = null;
    try { v = await ui.call('/rpc/purchase_edit_load', { method: 'POST', body: { p_id: id } }); } catch (e) {
      const t = top(); if (e.message === '401') return; if (t && t.err) t.err(e.message); else flash(e.message, true); return;
    }
    if (!v || !isMine()) return;
    const cur = draft();
    if (!cur.edit && cur.lines.length) books.aside.push(cur);
    const d = Object.assign(newDraft(cur, 'buy'), {
      doc: v.code || '', day: v.day, sup: { id: v.supplier.id, name: v.supplier.name, no: v.supplier.no || '' }, loc: v.location_id, note: v.note || '', poOff: true,
      edit: { id: v.id, no: v.no, code: v.code || '', totalC: cents(v.total), adjC: cents(v.adjust), vatC: cents(v.vat_total), oneC: v.one_pct ? cents(v.one_pct_value) : 0,
        xdC: cents(v.extra_discount), xcC: cents(v.extra_charge), backs: (v.lines || []).filter((x) => x.returned).map((x) => x.line_id) },
      onePct: !!v.one_pct, ref2: v.ref2 || '', xd: Number(v.extra_discount) || 0, xc: Number(v.extra_charge) || 0, costMode: !!v.cost_mode,
      lines: (v.lines || []).map((x) => {
        const l = {
          id: x.item_id, name: x.name, ar: x.ar || '', parts: Math.max(1, Number(x.parts) || 1), unit: x.unit || 'شريط',
          price: Number(x.price), cardPrice: x.card_price == null ? null : Number(x.card_price), setPrice: false, sup: '', onhand: Number(x.onhand || 0),
          hasX: x.stockless || x.has_expiry === false ? false : x.has_expiry === true ? true : null, last: null,
          packs: Number(x.packs), units: Number(x.units) || 0, bonus: Number(x.bonus) || 0, d1: Number(x.disc) || 0, d2: 0, x: x.expiry || null,
          back: !!x.returned, lock: !!x.returned, free: !!x.stockless, lineId: x.line_id, batches: [], batch: null,   // free = سطر «بالقيمة»
          vatPct: Number(x.vat_pct) || 0, tax: Number(x.tax) || 0, patch: x.patch || '',     // العلب والأجزاء لوحدهم (ph.packs_split) ورقم التشغيلة
          cost: v.cost_mode && x.cost_exact != null && !x.returned ? Number(x.cost_exact) : null,
          costR: v.cost_mode && x.cost_exact != null && x.returned ? Number(x.cost_exact) : null };   // «بحساب سعر التكلفة»: تكلفة العلبة بالظبط
        // الخصم اللي على الورقة: السعر بعده = التكلفة + الضريبة (الدفتر حافظ التكلفة من غير ضريبتها). اللي اندفع أكبر من سعر البيع
        // (السعر اتعدّل بعد الشرا): مفيش خصم يطلّعه، فالسطر بيفضل بتكلفته، وإلا إجمالي الفاتورة كان بيقل وهي ماتغيرتش
        if (l.cost == null && x.cost_total != null) {
          const paid = cents(x.cost_total) + taxTotC(l), full = qOf(l) * cents(l.price);
          if (paid > full + 0.5) l.cost = Number(x.cost_total) / qOf(l);
          else if (full > 0 && (l.tax > 0 || lineC(l) !== cents(x.cost_total))) l.d1 = Math.max(0, Math.round(100 * (1 - paid / full) * 1e8) / 1e8);
          if (l.cost == null && l.d1 < 0) l.d1 = 0;   // شريط من علبة من غير خصم: −0.0001 تقريب، والدفتر مابيقبلش خصم بالسالب
        }
        // الضريبة المحفوظة: لو غير المحسوبة تفضل زي ما هي. الخصم راجع من تكلفة مقرّبة لقرش، فالمحسوبة ممكن تفرق آخر رقم
        l.taxSet = Math.abs(l.tax - autoTax(l)) > 0.0011 + 0.0013 / Math.max(qOf(l), 0.01);
        return l;
      }) });
    d.edit.vatC = vatC(d);   // ضريبة الفاتورة قبل التعديل بنفس حساب دلوقتي: اللي ماتغيرش إجماليه مايتغيرش
    if (d.lines.some((l) => l.bonus)) d.cols.bonus = true;   // بونص الفاتورة ظاهر ويتعدّل
    if (d.lines.some((l) => l.units)) d.cols.units = true;   // وكمان الأجزاء ورقم التشغيلة
    if (d.lines.some((l) => l.patch)) d.cols.lot = true;
    books.buy = d; keep();
    while (pops.length) close(top());
    entry = null; sel = -1;
    $q('#puDoc').value = d.doc; $q('#puDay').value = dmy(d.day); $q('#puSup').value = d.sup.no || d.sup.id;
    loadLocs(); render(); renderEntry();
    flash('تعديل فاتورة مشتريات رقم ' + d.edit.code + ': Enter على الرقم والتاريخ والمورد بينزّلك على السطور، وسهم لفوق لحد السطر ثم Enter يكتبه تاني (الكمية 0 بتشيله)، وDelete يغيّر صنفه، وEsc «انهاء» يحفظ التعديل' +
      (v.has_return ? '. السطر اللي رجع بإشعار بيرجع شرا بـ«−»' : ''));
    focusSel($q('#puDoc'));   // زي فارما فلاي: «تعديل» بيبدأ من رقم الفاتورة (Enter ×3 للسطور)
  }

  // ------------------------------------------------------------------ «بحث عن صنف»: بداية الاسم، وF3 وسط الاسم
  function fetchNames(q, mid) {
    const ts = words(q).slice(0, 6);
    if (!ts.length) return Promise.resolve([]);
    const conds = ts.map((t, i) => { const a = mid || i ? '*' : ''; return 'or(name_en.ilike.' + a + t + '*,name_ar.ilike.' + a + t + '*)'; });
    return ui.call('/v_item_list?select=' + COLS + '&active=eq.true&and=' + encodeURIComponent('(' + conds.join(',') + ')') + '&order=name_en.asc&limit=101')
      .then((rows) => M.soundItems(ui, q, COLS, rows, { mid }));   // الكلام العربي (المتقال) بيلاقي الاسم الإنجليزي بنطقه
  }
  async function locFind(q, mid) {
    const d = draft(), ts = words(q).slice(0, 6);
    if (!ts.length || !d.loc) return [];
    const have = new Map(), add = (st) => (st || []).forEach((r) => have.set(r.item_id, (have.get(r.item_id) || 0) + Number(r.qty_units)));
    const at = '/v_stock?select=item_id,qty_units&location_id=eq.' + d.loc + '&qty_units=gt.0';
    const conds = ts.map((t, i) => { const a = mid || i ? '*' : ''; return 'or(name_en.ilike.' + a + t + '*,name_ar.ilike.' + a + t + '*)'; });
    add(await ui.call(at + '&and=' + encodeURIComponent('(' + conds.join(',') + ')') + '&limit=3000'));
    let rows;
    if (have.size) {
      rows = (await ui.call('/v_item_list?select=' + COLS + '&active=eq.true&id=in.(' + Array.from(have.keys()).slice(0, 300).join(',') + ')&order=name_en.asc&limit=101')) || [];
    } else {   // مفيش بالحروف: بالنطق (الكلام العربي) من كل الأصناف، والموجود منها في المخزن
      const all = (await fetchNames(q, mid)) || [];
      if (all.length) add(await ui.call(at + '&item_id=in.(' + all.slice(0, 101).map((r) => r.id).join(',') + ')'));
      rows = all.filter((r) => have.has(r.id));
      rows.bySound = all.bySound;
    }
    rows.forEach((r) => { r.onhand_units = have.get(r.id) || 0; });
    rows.inLoc = true;
    return rows;
  }
  // swap = رقم السطر اللي صنفه بيتغيّر (Delete على السطر): الصنف اللي يتختار بيتكتب مكانه
  function openSearch(text, auto, swap) {
    let mid = false, list = [], at = 0, moved = false, seq = 0, timer = 0, wantEnter = !!auto, loading = false, typed = false;
    const p = popup('search', 'بحث عن صنف',
      '<div class="sa-line"><label for="puQ">الاسم</label><input id="puQ" type="text" dir="auto" autocomplete="off" spellcheck="false">' + M.mic('#puQ', 'قول اسم الصنف') +
      '<button type="button" class="it-btn it-soft sa-mid" aria-pressed="false">البحث في وسط الاسم [F3]</button>' +
      (kind === 'buy' ? '<button type="button" class="it-btn it-soft sa-byp sa-po" aria-pressed="false">المطلوبة من المورد [F2]</button>' :
        '<button type="button" class="it-btn it-soft sa-byp sa-inloc" aria-pressed="false">المخزن المختار فقط [F2]</button>') + '</div>' +
      '<p class="sa-count"></p><div class="sa-list"><table><thead><tr><th>الكود</th><th>اسم الصنف</th><th>سعر البيع</th><th>الموجود</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="sa-foot"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const input = p.q('#puQ'), body = p.q('tbody'), count = p.q('.sa-count'), midB = p.q('.sa-mid'), poB = p.q('.sa-po'), locB = p.q('.sa-inloc');
    const poShow = () => { if (poB) { poB.setAttribute('aria-pressed', String(poOn())); poB.classList.toggle('on', poOn()); } if (locB) { locB.setAttribute('aria-pressed', String(inLocOn())); locB.classList.toggle('on', inLocOn()); } };
    const mark = () => { Array.prototype.forEach.call(body.children, (tr, i) => tr.classList.toggle('on', i === at)); const on = body.children[at]; if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); };
    const draw = () => {
      const q = input.value.trim();
      count.innerHTML = !q ? '' : 'عدد أصناف نتيجة البحث: <b>' + (list.length > 100 ? '100+' : list.length) + '</b>' +
        (list.fromPo ? ' · من الأصناف المطلوبة من المورد' : list.notPo ? ' · مش في المطلوب من المورد: من كل الأصناف' : list.inLoc ? (list.length ? ' · الموجود في ' + esc(locName()) : ' · مفيش منه رصيد في ' + esc(locName()) + ': F2 يدوّر في كل الأصناف') : '');
      body.innerHTML = list.slice(0, 100).map((r, i) => '<tr data-k="' + i + '" class="' + (Number(r.onhand_units) > 0 ? '' : 'none') + '"><td dir="ltr">' + esc(r.id) + '</td>' +
        '<td class="sa-name">' + M.pic(r.id) + '<span dir="auto">' + esc(r.name_en) + '</span>' + (r.name_ar && r.name_ar !== r.name_en ? '<small dir="auto">' + esc(r.name_ar) + '</small>' : '') + '</td>' +
        '<td dir="ltr">' + (r.public_price == null ? '' : n2(cents(r.public_price))) + '</td><td dir="ltr">' + esc(qtyText(r.onhand_units, r.pack_parts)) + '</td></tr>').join('');
      mark();
    };
    const take = (i) => { const r = list[i]; if (!r) return; close(p); addCode(String(r.id), null, false, swap); };
    const run = () => {
      clearTimeout(timer);
      typed = false;
      const q = input.value.trim(), my = ++seq;
      if (!clean(q)) { list = []; at = 0; loading = false; draw(); return; }
      loading = true;
      count.textContent = 'بدوّر…';
      const usePo = poOn();
      (usePo ? Promise.resolve(poFind(q, mid)) : inLocOn() ? locFind(q, mid) : fetchNames(q, mid)).then((rows) => {
        if (!usePo) return rows;
        if (rows.length) { rows.fromPo = true; return rows; }
        return fetchNames(q, mid).then((all) => { all = all || []; all.notPo = true; return all; });   // مش في المطلوب من المورد: كل الأصناف
      }).then((rows) => {
        if (my !== seq || pops.indexOf(p) < 0) return;
        loading = false; list = rows || []; at = 0; draw();
        // زي فارما فلاي: الصنف المطلوب من المورد بينزل في السطر أول ما حرفين أو تلاتة يميزوه
        if (list.fromPo && list.length === 1 && clean(q).replace(/\s/g, '').length >= 2) { wantEnter = false; take(0); return; }
        if (wantEnter) { wantEnter = false; if (list.length === 1 && !list.bySound) take(0); else if (list.length) { moved = true; mark(); } else count.textContent = 'مفيش صنف بالاسم ده'; }
      }).catch((e) => { if (my === seq) { loading = false; count.textContent = e.message; } });
    };
    input.addEventListener('input', () => { moved = false; typed = true; clearTimeout(timer); timer = setTimeout(run, 200); });
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); moved = true; mark(); input.focus(); } });
    body.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
    const toggle = () => { mid = !mid; midB.setAttribute('aria-pressed', String(mid)); midB.classList.toggle('on', mid); moved = false; run(); input.focus(); };
    midB.onclick = toggle;
    const togglePoHere = () => { if (togglePo()) { poShow(); moved = false; run(); } input.focus(); };
    if (poB) { poB.onclick = togglePoHere; poShow(); }
    const toggleLocHere = () => { if (toggleInLoc()) { poShow(); moved = false; run(); } input.focus(); };
    if (locB) { locB.onclick = toggleLocHere; poShow(); }
    p.key = (c) => {
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[c];
      if (step) { at = clamp(at + step, 0, Math.max(0, Math.min(list.length, 100) - 1)); moved = true; mark(); return true; }
      if (c === 'F3') { toggle(); return true; }
      if (c === 'F2' && poB) { togglePoHere(); return true; }
      if (c === 'F2' && locB) { toggleLocHere(); return true; }
      if (c !== 'Enter') return false;
      const q = ascii(input.value).trim();
      if (/^\d+$/.test(q)) { close(p); addCode(q, null, false, swap); return true; }
      if (typed) { wantEnter = true; run(); return true; }
      if (loading) { wantEnter = true; return true; }
      if (list.length === 1 || (moved && list.length)) take(at);
      else if (list.length) { moved = true; mark(); }
      return true;
    };
    input.value = text || '';
    if (text) run();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    return p;
  }

  // ------------------------------------------------------------------ نزول الصنف
  function lineOf(it) {
    const z = it.last || null;
    // الخصم من آخر شرا، وصنف عمره ما اتشرى من نسبة الخصم والإضافى في الكارت (افتراضي الكارت زي فارما فلاي)
    const cd = 100 - (100 - (Number(it.card_disc) || 0)) * (100 - (Number(it.card_disc2) || 0)) / 100;
    // «فاتورة بالقيمة»: الصنف اللي مالوش مخزون (زي كود 1): من غير صلاحية ولا تشغيلات، والكمية = القيمة لما سعره 1
    const free = !!(it.pass_through || it.track_stock === false);
    return fixTax({
      id: it.id, name: it.name_en, ar: it.name_ar || '', parts: Math.max(1, Number(it.pack_parts) || 1), unit: it.unit_name || 'شريط',
      price: it.price == null ? 0 : Number(it.price), cardPrice: it.price == null ? null : Number(it.price), setPrice: false,
      sup: it.supplier || '', onhand: Number(it.onhand || 0), hasX: free ? false : it.has_expiry === true ? true : it.has_expiry === false ? false : null, last: z,
      packs: 1, units: 0, patch: '', bonus: 0, d1: z ? Number(z.disc) || 0 : kind === 'buy' && cd > 0 ? Math.round(cd * 10000) / 10000 : 0, d2: 0, x: null, back: false, free,
      batches: free ? [] : (it.batches || []).map((b) => ({ id: b.batch_id, x: b.expiry || null, q: Number(b.qty) || 0 })), batch: null,
      vatPct: kind === 'buy' ? Number(it.vat_pct) || 0 : 0, tax: 0, taxSet: false   // نسبة نوع الضريبة من الكارت (ph.purchase_item)
    });
  }
  async function fetchItem(code) {
    const d = draft(), body = { q: String(code) };
    if (d.sup) body.p_supplier = d.sup.id;
    if (kind === 'back' && d.loc) body.p_location = d.loc;
    adding += 1;
    try { return await ui.call('/rpc/purchase_item', { method: 'POST', body }); } finally { adding -= 1; }
  }
  // أسعار السطور من الكارت تاني (فاتورة فضلت مفتوحة، أو السعر اتغيّر في الكارت): بيرجّع كام سطر اتغيّر
  async function refresh(d) {
    const ids = Array.from(new Set(d.lines.map((l) => l.id)));
    let n = 0;
    for (const id of ids) {
      let it = null;
      try { it = await fetchItem(String(id)); } catch (e) { continue; }
      if (!it) continue;
      d.lines.forEach((l) => {
        if (l.id !== id) return;
        if (!l.setPrice && !l.lineId && it.price != null && cents(l.price) !== cents(it.price)) { l.price = Number(it.price); fixTax(l); n += 1; }
        l.cardPrice = it.price == null ? null : Number(it.price);
        l.onhand = Number(it.onhand || 0);
      });
    }
    return n;
  }
  // gs = الباركود المربع GS1 (gs1.js): الصنف بالباركود الدولي، والصلاحية من الملصق جاهزة في خانتها
  // byName = كلام فيه حروف وأرقام (كود بديل زي AB12345): لو مفيش صنف بيه يبقى بحث بالاسم
  // swap = السطر اللي بيتغيّر صنفه (Delete): الصنف الجديد بيتكتب مكانه
  async function addCode(code, gs, byName, swap) {
    const d = draft(), k = kind, row = swap != null && swap >= 0 && d.lines[swap] ? d.lines[swap] : null;
    const at = () => (row && d.lines[swap] === row ? swap : undefined);
    if (saving) { flash('بيتحفظ… استنى لحظة وبعدين كمّل', true); return; }
    if (!d.sup) { missed = 'اختار المورد الأول'; flash(missed, true); focusSel($q('#puSup')); return; }
    let it = null;
    addWait = true; heldQty = null;
    try { it = await fetchItem(code); if (!it && gs && gs.alt !== code) it = await fetchItem(gs.alt); } catch (e) { addWait = false; heldQty = null; if (e.message !== '401') flash(e.message, true); return; }
    addWait = false;
    const held = heldQty; heldQty = null;   // الكمية اللي اتكتبت والصنف بينزل: لسطر الصنف ده بس
    if (k !== kind || d !== draft()) return;
    if (saving) { flash('بيتحفظ… استنى لحظة وبعدين كمّل', true); return; }
    if (!it && byName) { openSearch(code, true, at()); return; }
    if (!it) { missed = 'مفيش صنف بالكود ' + code; flash(missed, true); setTimeout(home, 0); return; }
    if (!it.active) { missed = 'الصنف ' + it.name_en + ' ملغى'; flash(missed, true); return; }
    clearMissed();   // الصنف الصح نزل: رسالة الغلط اللي قبله بتتشال
    const l = lineOf(it);
    if (gs && gs.x && !l.free) { if (k === 'back') l.label = gs.x; else l.x = gs.x; }
    if (k === 'back' && l.free) { start(l, at(), held); return; }   // «بالقيمة»: من غير «اختيار تاريخ الصلاحية»
    if (k === 'back') {
      if (d.edit && d.edit.orig) {
        d.edit.orig.filter((o) => o.item === l.id).forEach((o) => {
          const b = l.batches.find((x) => x.id === o.batch);
          if (b) b.q += o.u; else l.batches.push({ id: o.batch, x: o.x, q: o.u });
        });
        l.batches.sort((a, b) => (a.x ? 0 : 1) - (b.x ? 0 : 1) || String(a.x || '').localeCompare(String(b.x || '')) || a.id - b.id);
      }
      if (!l.batches.length) { flash('مفيش رصيد من ' + l.name + ' في ' + locName(), true); return; }
      openBatch(l, () => start(l, at(), held));
      return;
    }
    const go = () => { if (l.cardPrice == null) openPrice(l, () => start(l, at(), held)); else start(l, at(), held); };
    // زي فارما فلاي: صنف عليه رصيد بالسالب بيسأل الأول
    // و«لا» = «هل تريد جرد هذا الصنف» (زي فارما فلاي، شافه روبوت المشتريات 11-29)، و«لا» تانية ترجع للكود
    if (it.negative && !l.free) { ask('الصنف ' + it.name_en + ' له ارصدة ذات قيمة سالبة هل تود فى الاستمرار', go, () => { if (canCount()) askCount(l, home); else home(); }, true); return; }
    go();
  }
  function start(l, at, held) {
    if (saving) { flash('بيتحفظ… استنى لحظة وبعدين كمّل', true); return; }
    // «بحساب سعر التكلفة»: التكلفة جاهزة من آخر شرا (قانون التكلفة)، أو من سعر البيع بالخصم اللي نزل؛ والسطر اللي بخصم بيتكتب بتكلفته بالظبط
    if (kind === 'buy' && draft().costMode && !fixedCost(l) && !l.back) {
      l.cost = at == null && l.last && Number(l.last.pack_cost) > 0 ? Number(l.last.pack_cost) : packCost(l);
      fixTax(l);
    }
    entry = { l, step: 'qty', at: at == null ? -1 : at };
    render(); renderEntry();
    const g = $q('.sa-grid');
    if (g && entry.at < 0) g.scrollTop = g.scrollHeight;
    goStep('qty');
    // كمية اتكتبت + Enter قبل ما الصنف ينزل: بتتحط في خانة الكمية وتتأكد كأنها اتكتبت بعد نزوله
    // واللي بعدها (الخصم، الصلاحية) كل واحدة في خانتها بالترتيب: كان آخر رقم بياخد مكان الكمية (2026-12-23). رقم الخانة رفضته: بيقف عليها ويبان
    (held || []).forEach((v, i, all) => {
      if (all.stopped || !entry || entry.l !== l) { if (!all.stopped) { all.stopped = true; flash('اتكتب «' + all.slice(i).join('، ') + '» والصنف لسه بينزل: راجع السطر واكتبهم تاني', true); } return; }
      const s = entry.step, b = stepBox(s);
      if (!b) { all.stopped = true; return; }
      b.value = i === 0 && s === 'qty' && isNum(v) ? String(num(v)) : v;
      b.dispatchEvent(new Event('input', { bubbles: true }));
      stepEnter();
      if (entry && entry.l === l && entry.step === s) all.stopped = true;
    });
  }
  function editLine(i) {
    if (saving) { flash('بيتحفظ… استنى لحظة وبعدين كمّل', true); return; }
    const l = draft().lines[i];
    if (!l) return;
    if (l.lock) { flash('السطر ده رجع للمورد بإشعار: مايتعدلش من هنا', true); return; }
    start(Object.assign({}, l), i);
  }
  function editSel() {   // Home: السطر المختار (بالأسهم) يتكتب تاني بقيمه
    const i = chosen();
    if (i < 0) { flash('مفيش سطور', true); return; }
    editLine(i);
  }
  // «اختيار تاريخ الصلاحية» في المرتجع: الموجود في المخزن، والأقدم الأول زي فارما فلاي
  function openBatch(l, then) {
    let at = Math.max(0, l.label ? l.batches.findIndex((x) => x.x && String(x.x).slice(0, 7) === l.label) : 0);   // صلاحية الملصق عليها المؤشر
    const p = popup('exp', 'اختيار تاريخ الصلاحية', nameOut(l) +
      '<div class="sa-list sa-exp"><table><thead><tr><th>الصلاحية</th><th>الموجود</th></tr></thead><tbody>' +
      l.batches.map((x, i) => '<tr data-k="' + i + '"' + (x.x && x.x < today() ? ' class="pu-old"' : '') + '><td dir="ltr">' + (x.x ? mmyy(x.x) : 'من غير صلاحية') + '</td><td dir="ltr">' + esc(qtyText(x.q, l.parts, l.unit)) + '</td></tr>').join('') +
      '</tbody></table></div>');
    const rows = p.w.querySelectorAll('tbody tr');
    const mark = () => Array.prototype.forEach.call(rows, (tr, i) => tr.classList.toggle('on', i === at));
    const done = (x) => { if (!x) return; l.batch = x.id; l.x = x.x; close(p); then(); };
    p.w.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) done(l.batches[Number(tr.getAttribute('data-k'))]); });
    p.key = (c) => {
      if (c === 'ArrowDown' || c === 'ArrowUp') { at = clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, l.batches.length - 1); mark(); return true; }
      if (c === 'Enter') { done(l.batches[at]); return true; }
      return false;
    };
    mark();
    p.w.setAttribute('tabindex', '-1');
    p.w.focus();
  }
  // Enter في خانة من خانات السطر: تتأكد وتروح للي بعدها، وفي الآخر السطر بيتسجل
  function stepEnter() {
    const l = entry.l, s = entry.step, box = stepBox(s), v = box ? box.value : '';
    const next = () => {
      const order = STEPS(), i = order.indexOf(s);
      const n = order.slice(i + 1).find(stepOn);
      if (n) goStep(n); else commit();
    };
    if (s === 'qty') {
      // صفر علب مسموح لو «أجزاء» شغالة للصنف ده (جزء أو اتنين من علبة)، والأجزاء بعدها.
      // وسطر موجود بيتكتب تاني بكمية 0 بيتشال من الفاتورة زي فارما فلاي
      const partsNext = stepOn('units'), zeroOk = partsNext || (l.units || 0) > 0 || entry.at >= 0;
      if (!isNum(v) || !(num(v) > 0 || (zeroOk && num(v) === 0 && ascii(v).trim() !== '')) || num(v) !== Math.round(num(v) * 100) / 100) {
        flash('القيمة المدخلة غير مقبولة: اكتب الكمية (علب)' + (partsNext ? '، أو 0 والأجزاء بعدها' : ''), true); focusSel(box); return;
      }
      if (num(v) > MAXQ && !l.free) { flash('الكمية المدخلة اكبر من المقبول (أقصى ' + MAXQ + ')', true); focusSel(box); return; }   // «بالقيمة»: الكمية = القيمة
      if ((l.units || 0) > 0 && num(v) !== Math.floor(num(v))) { flash('الكمية مع الأجزاء علب صحيحة: الكسر اكتبه أجزاء', true); focusSel(box); return; }
      // الكسر لازم يطلع أجزاء صحيحة (0.33 من علبة 3 أجزاء = 0.99 جزء كانت بتتسجل)
      if (l.parts > 1 && !l.free && Math.abs(num(v) * l.parts - Math.round(num(v) * l.parts)) > 1e-6) { flash('الكسر لازم يطلع أجزاء صحيحة (العلبة ' + l.parts + ' أجزاء): اكتب العلب صحيحة والباقي أجزاء', true); focusSel(box); return; }
      l.packs = num(v);
    } else if (s === 'units') {
      // «أجزاء» زي فارما فلاي: عدد صحيح، والأجزاء اللي تكمّل علبة بتتحسب علبة (5 أجزاء من علبة 3 = علبة و2)
      if (!isNum(v) || num(v) < 0 || num(v) !== Math.floor(num(v))) { flash('الأجزاء عدد صحيح (من 0 لحد ' + (l.parts - 1) + ')', true); focusSel(box); return; }
      let u = num(v), p = l.packs || 0;
      if (u > 0 && p !== Math.floor(p)) { flash('الكمية مع الأجزاء علب صحيحة: صحّح الكمية الأول', true); goStep('qty'); return; }
      if (u >= l.parts) { p += Math.floor(u / l.parts); u %= l.parts; }
      if (!(p + u > 0) && entry.at < 0) { flash('اكتب الكمية: علب أو أجزاء', true); focusSel(box); return; }
      if (p > MAXQ && !l.free) { flash('الكمية المدخلة اكبر من المقبول (أقصى ' + MAXQ + ')', true); focusSel(box); return; }
      l.packs = p; l.units = u;
      box.value = String(u);
      const qb = stepBox('qty'); if (qb) qb.value = String(p);
      if (kind === 'buy') fixTax(l);
    } else if (s === 'lot') {
      const t = String(v || '').trim();
      if (t.length > LOTMAX) { flash('رقم التشغيلة أقصاه ' + LOTMAX + ' حرف', true); focusSel(box); return; }
      l.patch = t;
    } else if (s === 'tax') {
      // «ضريبة» العلبة زي الدفتر: من 0 لحد سعر البيع، والمكتوبة بإيد بتفضل لو الخصم اتغيّر
      // (سقفها هنا سعر البيع: الخصم بيتكتب بعدها، والسقف بعد الخصم في خانة الخصم و«انهاء»)
      if (!isNum(v) || num(v) < 0 || num(v) > Number(l.price || 0)) { flash('الضريبة على العلبة من 0 لحد سعر البيع (' + n2(cents(l.price)) + ')', true); focusSel(box); return; }
      l.tax = Math.round(num(v) * 1000) / 1000;
      // Enter عليها من غير كتابة: المحسوبة لوحدها بتفضل ماشية مع الخصم اللي بعدها
      if (entry.taxIn) l.taxSet = Math.abs(l.tax - autoTax(l)) > 0.0005;
      box.value = taxText(l);
    } else if (s === 'd1' || s === 'd2') {
      if (!(fixedCost(l) && entry.shown && v === entry.shown[s])) {   // السطر بتكلفته والخصم زي ما هو: التكلفة بتفضل بالظبط
        if (!isNum(v) || num(v) > 100) { flash('الخصم نسبة من 0 لـ 100', true); focusSel(box); return; }
        const x = typedDisc(s, v);
        unfix(l);
        l[s] = x;
      }
      if (kind === 'buy') fixTax(l);
      if (kind === 'buy' && overTax(l)) { flash('الضريبة المكتوبة (' + taxText(l) + ') أكبر من السعر بعد الخصم (' + n3(paidPack(l)) + '): صحّح واحد منهم', true); focusSel(box); return; }
    } else if (s === 'cost') {
      // «بحساب سعر التكلفة لكل صنف» زي فارما فلاي: تكلفة العلبة، والخصم بيتحسب منها. أعلى من سعر البيع = تنبيه، والحفظ بيستنى سعر البيع يتعدّل
      const same = entry.shown && v === entry.shown.cost && entry.cost0 != null;
      if (!same && (!isNum(v) || !ascii(v).trim() || num(v) < 0)) { flash('التكلفة أرقام بس: تكلفة العلبة', true); focusSel(box); return; }
      l.cost = same ? entry.cost0 : num(v);
      fixTax(l);
      if (Number(l.cost) > Number(l.price || 0)) {
        flash('تكلفة ' + l.name + ' (' + costText(l) + ') أعلى من سعر بيعه (' + n2(cents(l.price)) + '): عدّل سعر البيع (I) أو من «خيارات» ← «تعديل سعر البيع» قبل الحفظ', true);
      }
    } else if (s === 'bonus') {
      if (!isNum(v) || num(v) < 0 || num(v) !== Math.round(num(v) * 100) / 100) { flash('القيمة المدخلة غير مقبولة: البونص أرقام بس', true); focusSel(box); return; }
      if (num(v) > MAXQ && !l.free) { flash('الكمية المدخلة اكبر من المقبول (أقصى ' + MAXQ + ')', true); focusSel(box); return; }
      l.bonus = num(v);
    } else if (s === 'x') {
      if (!ascii(v).trim()) {
        if (l.hasX !== false) { flash(l.name + ' له تاريخ صلاحية: اكتبه (مثلًا 052028)', true); focusSel(box); return; }
        l.x = null; next(); return;
      }
      const x = parseX(v);
      if (!x) { flash('الصلاحية شهر وسنة: 052028 أو 05/2028', true); focusSel(box); return; }
      const left = monthsLeft(x);
      if (left < 0) { flash('الصلاحية ' + mmyy(x) + ' فاتت', true); focusSel(box); return; }
      l.x = x;
      box.value = mmyy(x).replace('/', '');
      if (left < (Number(shop.purchase_validity_months) || 12)) { ask('التاريخ المدخل للصنف متبقى على انتهاء صلاحيته ' + left + ' شهر، هل تود في الاستمرار؟', next, () => goStep('x'), true); return; }
    }
    next();
  }
  function commit() {
    const d = draft(), l = entry.l, at = entry.at;
    if (saving) { flash('بيتحفظ… استنى لحظة وبعدين كمّل', true); return; }
    if (!(qOf(l) > 0) && at >= 0) {   // زي فارما فلاي: سطر اتكتب تاني بكمية 0 بيتشال (والمؤشر على السطر اللي بعده)
      d.lines.splice(at, 1);
      entry = null; sel = at < d.lines.length ? at : -1;
      keep(); render(); renderEntry(); focusSel(codeBox());
      flash('السطر اتشال من ' + (kind === 'back' ? 'الاشعار' : 'الفاتورة') + ' (الكمية 0)');
      return;
    }
    if (!(qOf(l) > 0)) { flash('اكتب الكمية: علب أو أجزاء', true); goStep('qty'); return; }   // 0 علب والأجزاء اتقفلت قبل ما تتكتب
    if (kind === 'back') {
      const b = l.batches.find((x) => x.id === l.batch), other = d.lines.reduce((s, o, i) => s + (i !== at && o.batch === l.batch ? units(o) : 0), 0);
      if (b && units(l) + other > b.q) { flash('الموجود من الصلاحية دي ' + qtyText(b.q, l.parts, l.unit) + ' بس', true); goStep('qty'); return; }
    }
    if (at >= 0) d.lines[at] = l; else d.lines.push(l);
    // زي فارما فلاي: بعد سطر جديد المؤشر على السطر الفاضي، وبعد سطر اتكتب تاني على السطر اللي بعده
    sel = at >= 0 && at + 1 < d.lines.length ? at + 1 : -1;
    entry = null;
    const m = $q('.sa-msg');
    if (m && m.classList.contains('ag-err')) flash('');   // غلط اتصلّح في السطر ده: مايفضلش ظاهر بعد ما السطر اتسجل
    keep(); render(); renderEntry();
    if (at < 0) { const g = $q('.sa-grid'); if (g) g.scrollTop = g.scrollHeight; }
    focusSel(codeBox());
  }
  function cancelEntry() {
    entry = null;
    const m = $q('.sa-msg');
    if (m && m.classList.contains('ag-err')) flash('');   // غلط السطر اللي اتلغى مايفضلش ظاهر
    render(); renderEntry(); focusSel(codeBox());
  }

  // ------------------------------------------------------------------ مفاتيح الشاشة
  function repeatLast() {
    const d = draft(), l = d.lines[d.lines.length - 1];
    if (!l) { flash('مفيش صنف قبل كده في الفاتورة', true); return; }
    addCode(String(l.id));
  }
  // «−» إشعار: السطر بيفضل في الفاتورة وبيرجع للمورد (زي ما فارما فلاي بيعلّمه أخضر)، ودوسة تانية بتشيله.
  // زي فارما فلاي: بيرجّع السطر اللي فوق المؤشر (المؤشر على السطر الفاضي = آخر سطر)، وعلى فاتورة محفوظة كمان في «تعديل»:
  // السطر بيرجع في اشعار مع الحفظ، والسطر اللي رجع قبل كده (lock) بيرجع شرا ويتعدّل (unback)، والقيم اللي في الدفتر في was
  const WAS = ['packs', 'units', 'bonus', 'd1', 'd2', 'x', 'price', 'setPrice', 'tax', 'vatPct', 'taxSet', 'patch', 'cost'];
  function markBack() {
    if (saving) { flash('بيتحفظ… استنى لحظة وبعدين كمّل', true); return; }
    const d = draft(), n = d.lines.length, l = d.lines[sel >= 0 && sel < n ? sel - 1 : n - 1];
    if (!l) { flash(n ? 'مفيش سطر فوق المؤشر: «−» بيرجّع السطر اللي فوقه' : 'مفيش سطور', true); return; }
    // فاتورة محفوظة: الاشعار اتعمل أو هيتعمل على حساب المورد، وده للمالك والمدير زي «مرتجع مشتريات» وحذفه (الدفتر بيرفضه من غيرهم)
    if (d.edit && !/^(owner|manager)$/.test(role())) { flash('ارجاع صنف على فاتورة محفوظة: للمالك والمدير بس', true); return; }
    ask((l.back ? 'متأكد من ازالة ارجاع هذا الصنف على الفاتورة؟' : 'متأكد من ارجاع هذا الصنف على الفاتورة؟') + ' (' + l.name + ')', () => {
      if (saving) return;
      if (l.lock) {
        l.was = {}; WAS.forEach((k) => { l.was[k] = l[k]; });
        l.lock = false; l.back = false; l.unback = true;
        if (l.costR != null) l.cost = l.costR;
      } else if (l.unback) { Object.assign(l, l.was, { back: true, lock: true, unback: false, was: null }); }
      else l.back = !l.back;
      keep(); render();
    });
  }
  // Delete على السطر اللي عليه المؤشر زي فارما فلاي: «هل تريد تغيير هذا الصنف؟» ← «بحث عن صنف» ← الصنف الجديد مكانه
  // (الكمية والخصم والصلاحية من الأول). السطر نفسه بيتشال بكمية 0: سهم لحد السطر ← Enter ← 0
  function changeItem() {
    if (saving) { flash('بيتحفظ… استنى لحظة وبعدين كمّل', true); return; }
    const d = draft(), i = sel, l = sel >= 0 ? d.lines[sel] : null;
    if (!l) { flash('اطلع بالسهم على السطر الأول: Delete بيغيّر صنفه، والكمية 0 بتشيله', true); return; }
    if (l.lock) { flash('السطر ده رجع للمورد بإشعار: مايتغيرش من هنا', true); return; }
    ask('هل تريد تغيير هذا الصنف؟ (' + l.name + ')', () => { if (saving || d !== draft() || d.lines[i] !== l) return; openSearch('', false, i); });
  }
  // Shift+I زي فارما فلاي: «بيانات صنف» للسطر اللي عليه المؤشر (على السطر الفاضي = آخر سطر)، والفاتورة بتفضل (Ctrl+P يرجّعها
  // والسعر الجديد بينزل على السطر لوحده). I لوحده = شباك «سعر الصنف» الصغير
  function openCard() {
    if (kind === 'back') { openPrice(); return; }
    const l = draft().lines[chosen()];
    if (!l) { flash('مفيش سطور', true); return; }
    if (!window.AgzaScreens.items) { openPrice(); return; }
    keep();
    window.AgzaItemOpen = { id: l.id };
    if (!ui.go('ctrl+i')) { window.AgzaItemOpen = null; flash('ليس لديك حقوق لفتح بيانات الصنف', true); }
  }
  function removeLine() {
    if (saving) { flash('بيتحفظ… استنى لحظة وبعدين كمّل', true); return; }
    const d = draft(), i = chosen(), l = d.lines[i];
    if (!l) return;
    if (l.lock) { flash('السطر ده رجع للمورد بإشعار: مايتمسحش من هنا', true); return; }
    ask('تمسح سطر ' + l.name + '؟', () => { if (saving) return; d.lines.splice(i, 1); sel = -1; keep(); render(); renderEntry(); });
  }
  // I: سعر بيع الصنف؛ السعر الجديد بيتطبق على سطور الصنف في الفاتورة وبيتكتب في الكارت لما الفاتورة تتحفظ
  function openPrice(l0, then) {
    if (kind === 'back') { flash('سعر الصنف بيتغيّر من فاتورة الشرا أو كارت الصنف (Ctrl+I)', true); return; }
    const d = draft(), l = l0 || (entry ? entry.l : d.lines[chosen()]);
    if (!l) { flash('اختار السطر الأول (بالأسهم)', true); return; }
    if (l.lock) { flash('السطر ده رجع للمورد بإشعار: مايتعدلش من هنا', true); return; }
    // «بيانات الصنف ( I )» زي فارما فلاي: من هنا كارت الصنف كله (للسطر اللي في الفاتورة، مش اللي لسه بيتكتب)
    const card = !then && !(entry && entry.l === l) && !!window.AgzaScreens.items;
    const p = popup('price', 'سعر الصنف', nameOut(l) + '<div class="sa-two">' + shown('السعر في الكارت', 'data-old', 'big') + numField('السعر الجديد', 'data-p', l.price ? n2(cents(l.price)) : '', 'big') + '</div>' +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn sa-ok" data-ok>موافق (Enter)</button>' +
      (card ? '<button type="button" class="it-btn it-soft" data-card>بيانات الصنف</button>' : '') + '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    const cb = p.q('[data-card]');
    if (cb) {
      cb.onclick = () => {   // الفاتورة بتفضل زي ما هي، وCtrl+P يرجّعها
        close(p); keep();
        window.AgzaItemOpen = { id: l.id };
        if (!ui.go('ctrl+i')) { window.AgzaItemOpen = null; flash('ليس لديك حقوق لفتح بيانات الصنف', true); }
      };
    }
    p.q('[data-old]').textContent = l.cardPrice == null ? 'مالوش سعر' : n2(cents(l.cardPrice));
    const box = p.q('[data-p]');
    const ok = () => {
      if (!isNum(box.value) || !(num(box.value) > 0)) { p.err('اكتب السعر'); focusSel(box); return; }
      const v = num(box.value);
      if (cents(v) === cents(l.price)) { close(p); if (then) then(); return; }
      close(p);
      ask('حفظ السعر الجديد ' + n2(cents(v)) + ' للصنف ' + l.name + '؟', () => {
        const same = (o) => o.id === l.id;
        [l].concat(d.lines.filter(same), entry && same(entry.l) ? [entry.l] : []).forEach((o) => { o.price = v; o.setPrice = cents(v) !== cents(o.cardPrice); fixTax(o); });
        keep(); render();
        if (entry) { const tr = $q('.sa-entry tr'); const c = tr && tr.querySelector('[data-c="price"]'); if (c) c.innerHTML = cell(entry.l, 'price', 0); onInput({ target: stepBox(entry.step) || { matches: () => false } }); }
        flash('السعر الجديد هيتكتب في كارت الصنف لما الفاتورة تتحفظ');
        if (then) then();
      }, () => { if (then && l.cardPrice != null) then(); }, true);
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (c) => (c === 'Enter' ? (ok(), true) : false);
    focusSel(box);
  }
  // «جرد الصنف (U)» زي فارما فلاي: «هل تريد جرد هذا الصنف» ← شاشة الجرد على الصنف ده لوحده (زي «جرد الصنف [F6]» في الكارت).
  // الفاتورة بتفضل زي ما هي (Ctrl+P يرجّعها). التصفير مش من هنا: غلطة رصيد من فاتورة بتتصلح من الفاتورة.
  function countItem() {
    const l = draft().lines[chosen()];
    if (!l) { flash('اختار السطر الأول (بالأسهم)', true); return; }
    if (!canCount()) { flash('ليس لديك حقوق لجرد هذا الصنف', true); return; }
    askCount(l);
  }
  const canCount = () => /^(owner|manager)$/.test(role());
  // l = {id, name}؛ no = اللي بيحصل على «لا»
  function askCount(l, no) {
    ask('هل تريد جرد هذا الصنف ' + l.name + '؟', () => {
      keep();
      window.AgzaCountItem = { id: l.id, name: l.name };
      if (!ui.go('ctrl+u')) { window.AgzaCountItem = null; flash('ليس لديك حقوق لجرد هذا الصنف', true); }
    }, no);
  }
  function cancel() {
    const d = draft();
    if (!d.lines.length && !d.doc && !d.sup) return;
    ask(d.edit ? (kind === 'back' ? 'متأكد من عدم حفظ التعديلات على اشعار المرتجع الحالي' : 'متأكد من عدم حفظ التعديلات على فاتورة المشتريات الحالية') : kind === 'back' ? 'تلغي اشعار المرتجع ده؟' : 'تلغي الفاتورة دي؟', () => {
      books[kind] = newDraft(d);
      entry = null; sel = -1; keep();
      $q('#puDoc').value = ''; $q('#puDay').value = dmy(today()); $q('#puSup').value = '';
      loadLocs(); render(); renderEntry(); focusSel($q('#puDoc'));
    });
  }

  // تعديل اتشالت سطوره كلها: الشباك كان بيتقفل ساكت والتعديل بيفضل مفتوح، والفاتورة الجديدة اللي بعده كانت بتتحفظ مكان القديمة (2026-12-23)
  function emptyEdit() {
    const d = draft(), back = kind === 'back', v = { id: d.edit.id, code: d.edit.code || d.edit.no };
    // عليها اشعار مرتجع: الدفتر مابيمسحهاش، فالسؤال كان بيودّي لرفض من غير طريق
    if (!back && (d.edit.backs || []).length) {
      flash('الفاتورة رقم ' + v.code + ' عليها اشعار مرتجع، فمابتتحذفش كده: Shift+X يلغي التعديل، افتحها تاني، شيل الارجاع بـ«−» واحفظ، وبعدها احذفها', true);
      home(); return;
    }
    ask('مفيش أصناف في ' + (back ? 'الاشعار' : 'الفاتورة') + ' رقم \u2068' + v.code + '\u2069. ' + (back ? 'تحذف الاشعار كله' : 'تحذف الفاتورة كلها') + '؟ (' + n2(d.edit.totalC) + (back ? ' هتتشال من حساب المورد)' : ' هتطلع من حساب المورد)'),
      () => (back ? delReturn(v, null) : askGone(v, () => delInvoice(v, null))),
      () => { flash('لسه بتعدّل ' + (back ? 'الاشعار' : 'الفاتورة') + ' رقم ' + v.code + ': رجّع أصنافها، أو Shift+X يلغي التعديل', true); home(); });
  }
  // تعديل قلّل صنف عن اللي طلع منه خلاص (اتباع أو رجع): رصيد الصلاحية هيبقى بالسالب، فبيتقال قبل الحفظ (كان بيعدّي ساكت، 2026-12-23)
  async function sureLess(d, yes) {
    if (!d.edit || kind !== 'buy') { yes(); return; }
    const sum = {};
    d.lines.filter((l) => !l.free).forEach((l) => { if (!l.back) sum[l.id] = (sum[l.id] || 0) + qOf(l) + (Number(l.bonus) || 0); });
    let g = [];
    if (saving) return;
    saving = true;   // Enter تاني والسؤال لسه رايح للدفتر مايفتحش «بحث عن صنف»
    try { g = await ui.call('/rpc/purchase_gone', { method: 'POST', body: { p_id: d.edit.id } }) || []; } catch (e) { if (e.message === '401') return; g = []; } finally { saving = false; }
    if (!isMine() || draft() !== d || pops.length) return;
    const by = {};
    g.forEach((x) => { const o = by[x.item_id] || (by[x.item_id] = { name: x.name, gone: 0 }); o.gone += Number(x.gone) || 0; });
    const low = Object.keys(by).filter((k) => by[k].gone > (sum[k] || 0) + 0.005).map((k) => by[k].name + ' (طلع منه ' + Math.round(by[k].gone * 100) / 100 + ' والفاتورة بقى فيها ' + Math.round((sum[k] || 0) * 100) / 100 + ')');
    if (!low.length) { yes(); return; }
    ask('رصيد الصلاحية هيبقى بالسالب: ' + low.slice(0, 3).join('، ') + (low.length > 3 ? ' و' + (low.length - 3) + ' كمان' : '') + '. تكمّل الحفظ؟', yes, () => home());
  }
  // قبل الحذف: اللي دخل بالفاتورة وطلع خلاص (اتباع أو رجع) رصيده هيبقى بالسالب، فبيتقال بالاسم الأول
  async function askGone(v, yes) {
    let l = [];
    try { l = await ui.call('/rpc/purchase_gone', { method: 'POST', body: { p_id: v.id } }) || []; } catch (e) { if (e.message === '401') return; l = []; }
    if (!isMine()) return;
    if (!l.length) { yes(); return; }
    ask('طلع من أصنافها خلاص: ' + l.slice(0, 3).map((x) => x.name + ' (' + x.gone + ' من ' + x.came + ')').join('، ') + (l.length > 3 ? ' و' + (l.length - 3) + ' كمان' : '') + '. رصيدهم في الصلاحية دي هيبقى بالسالب. تكمّل الحذف؟', yes);
  }

  // «فواتير شراء لم يتم حفظها» زي فارما فلاي: «نعم» = «اختار فاتورة مشتريات للتحميل»، «لا» = «هل تريد حذف الفواتير الغير مكتملة؟» (الافتراضي «لا»)
  function offerAside() {
    ask('تم العثور على فواتير شراء لم يتم حفظها بشكل صحيح، هل تريد تحميل هذه الفواتير؟', openAside,
      () => ask('هل تريد حذف الفواتير الغير مكتملة؟', () => { books.aside = []; keep(); flash('اتمسحت الفواتير الغير مكتملة'); }), true);
  }
  function openAside() {
    if (!books.aside.length || !isMine()) return null;
    let at = 0;
    const rowsHtml = () => books.aside.map((x, i) => '<tr data-k="' + i + '"><td dir="ltr">' + esc(x.doc || '—') + '</td><td dir="ltr">' + dmy(x.day) + '</td>' +
      '<td dir="auto">' + esc(x.sup ? x.sup.name : '—') + '</td><td dir="ltr">' + x.lines.length + '</td><td dir="ltr">' + n2(sumC(x)) + '</td></tr>').join('');
    const p = popup('aside', 'اختار فاتورة مشتريات للتحميل',
      '<div class="sa-list"><table><thead><tr><th>رقم الفاتورة</th><th>التاريخ</th><th>المورد</th><th>الأصناف</th><th>الإجمالي</th></tr></thead><tbody>' + rowsHtml() + '</tbody></table></div>' +
      '<div class="sa-foot"><button type="button" class="it-btn" data-load>تحميل</button>' +
      '<button type="button" class="it-btn it-soft" data-drop>حذف</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const body = p.q('tbody');
    const mark = () => { Array.prototype.forEach.call(body.children, (tr, i) => tr.classList.toggle('on', i === at)); const on = body.children[at]; if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); };
    // «تحميل»: الفاتورة على الشاشة (واللي كانت عليها وفيها سطور بتتشال مكانها)
    const take = (i) => {
      const x = books.aside[i]; if (!x) return;
      const cur = books.buy;
      books.aside.splice(i, 1);
      if (cur.lines.length) books.aside.push(cur);
      books.buy = x; keep(); close(p);
      entry = null; sel = -1;
      $q('#puDoc').value = x.doc; $q('#puDay').value = dmy(x.day); $q('#puSup').value = x.sup ? (x.sup.no || x.sup.id) : '';
      loadLocs(); render(); renderEntry(); focusSel(x.sup ? codeBox() : $q('#puDoc'));
      loadPo(x);
      refresh(x).then((n) => { if (n) { keep(); render(); flash('سعر صنف في الفاتورة اتغيّر في الكارت: اتحدّث، راجعه', true); } });
    };
    const drop = (i) => {
      if (!books.aside[i]) return;
      ask('متأكد من حذف الفاتورة دي؟', () => {
        books.aside.splice(i, 1); keep();
        if (!books.aside.length) { close(p); flash('اتمسحت الفواتير الغير مكتملة'); return; }
        body.innerHTML = rowsHtml(); at = clamp(at, 0, books.aside.length - 1); mark();
      });
    };
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); mark(); } });
    body.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
    p.q('[data-load]').onclick = () => take(at);
    p.q('[data-drop]').onclick = () => drop(at);
    p.key = (c) => {
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[c];
      if (step) { at = clamp(at + step, 0, books.aside.length - 1); mark(); return true; }
      if (c === 'Enter') { take(at); return true; }
      if (c === 'Delete') { drop(at); return true; }
      return false;
    };
    mark();
    return p;
  }

  // ------------------------------------------------------------------ «Options» زي فارما فلاي (cmdOptions، Alt+O)
  // قايمة صغيرة: الأسهم تختار وEnter يفتح، والرقم يفتح على طول
  function menu(name, title, rows, note) {
    let at = 0;
    const p = popup(name, title, '<div class="sa-list pu-menu"><table><tbody>' +
      rows.map((r, i) => '<tr data-k="' + i + '"><td class="pu-mk" dir="ltr">' + (i + 1) + '</td><td>' + r.label + '</td><td class="pu-mv" dir="auto">' + (r.value || '') + '</td></tr>').join('') +
      '</tbody></table></div>' + (note ? '<p class="ag-muted pu-mnote">' + note + '</p>' : '') +
      '<div class="sa-foot"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    const body = p.q('tbody');
    const mark = () => Array.prototype.forEach.call(body.children, (tr, i) => tr.classList.toggle('on', i === at));
    const take = (i) => { const r = rows[i]; if (!r) return; close(p); r.go(); };
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
    p.key = (c) => {
      if (c === 'ArrowDown' || c === 'ArrowUp') { at = clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, rows.length - 1); mark(); return true; }
      if (c === 'Enter') { take(at); return true; }
      const n = /^(Digit|Numpad)([1-9])$/.exec(c);
      if (n && rows[Number(n[2]) - 1]) { take(Number(n[2]) - 1); return true; }
      return false;
    };
    mark();
    p.w.setAttribute('tabindex', '-1');
    p.w.focus();
    return p;
  }
  const TYPES = ['بحساب نسبة الخصم للأصناف', 'بحساب سعر التكلفة لكل صنف'];
  function openOptions() {
    if (kind !== 'buy' || !isMine()) return null;
    const d = draft();
    return menu('opts', 'خيارات', [
      { label: 'نوع الفاتورة', value: esc(TYPES[d.costMode ? 1 : 0]), go: () => openType() },
      { label: 'خصم اضافى', value: d.xd ? '<b dir="ltr">' + n2(cents(d.xd)) + '</b>' : '', go: () => openAmount('xd') },
      { label: 'تكاليف اضافية', value: d.xc ? '<b dir="ltr">' + n2(cents(d.xc)) + '</b>' : '', go: () => openAmount('xc') },
      { label: 'ملاحظات على الفاتورة', value: d.note ? esc(d.note.length > 30 ? d.note.slice(0, 30) + '…' : d.note) : '', go: openNote },
      { label: 'تعديل سعر البيع', value: '', go: openUpdater },
      { label: 'اختصارات', value: '', go: openKeys }
    ]);
  }
  // «اختيار نوع فاتورة المشتريات» (فارما فلاي: «نوع الفاتورة» بصفين و«اختيار» / «الغاء»)
  function openType(after) {
    const d = draft();
    if (entry) { flash('كمّل السطر اللي بتكتبه أو دوس Esc عليه الأول', true); return null; }
    let at = d.costMode ? 1 : 0;
    const p = popup('type', 'أختيار نوع فاتورة المشتريات', '<div class="sa-list pu-menu"><table><thead><tr><th>نوع الفاتورة</th></tr></thead><tbody>' +
      TYPES.map((t, i) => '<tr data-k="' + i + '"><td>' + t + '</td></tr>').join('') + '</tbody></table></div>' +
      '<p class="ag-muted pu-mnote">«بحساب سعر التكلفة»: بتكتب تكلفة العلبة والخصم بيتحسب منها</p>' +
      '<div class="sa-acts"><button type="button" class="it-btn sa-ok" data-ok>اختيار</button><button type="button" class="it-btn it-soft" data-close>الغاء</button></div>');
    const body = p.q('tbody');
    const mark = () => Array.prototype.forEach.call(body.children, (tr, i) => tr.classList.toggle('on', i === at));
    const take = () => {
      close(p);
      const cm = at === 1;
      if (cm !== !!d.costMode) {
        d.costMode = cm; keep(); render();
        flash('نوع الفاتورة: ' + TYPES[at] + (cm ? ' · المؤشر بيقف عند «التكلفة»، والخصم بيتحسب منها' : ''));
      }
      if (after) setTimeout(after, 0);
    };
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); mark(); } });
    body.addEventListener('dblclick', (e) => { if (e.target.closest('tr[data-k]')) take(); });
    p.q('[data-ok]').onclick = take;
    p.esc = () => { close(p); if (after) setTimeout(after, 0); };
    p.key = (c) => {
      if (c === 'ArrowDown' || c === 'ArrowUp') { at = c === 'ArrowDown' ? 1 : 0; mark(); return true; }
      if (c === 'Enter') { take(); return true; }
      return false;
    };
    mark();
    p.w.setAttribute('tabindex', '-1');
    p.w.focus();
    return p;
  }
  // «خصم اضافى» / «تكاليف اضافية» على الفاتورة كلها (فارما فلاي «Please enter the Extra Discount Value»): بيظهروا تحت الجدول وفي «انهاء»
  function openAmount(k) {
    const d = draft(), title = k === 'xd' ? 'خصم اضافى' : 'تكاليف اضافية';
    const p = popup('amt', title, numField(k === 'xd' ? 'اكتب قيمة الخصم الإضافي' : 'اكتب قيمة التكاليف الإضافية', 'data-a', d[k] ? n2(cents(d[k])) : '', 'big') +
      '<p class="ag-muted pu-mnote">على الفاتورة كلها · صفر يشيله</p><p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn sa-ok" data-ok>موافق (Enter)</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    const box = p.q('[data-a]');
    const ok = () => {
      const t = box.value.trim();
      if (t && (!isNum(t) || num(t) < 0)) { p.err(title + ' أرقام بس'); focusSel(box); return; }
      d[k] = t ? cents(num(t)) / 100 : 0; keep(); close(p); render();
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (c) => (c === 'Enter' ? (ok(), true) : false);
    focusSel(box);
    return p;
  }
  function openNote() {
    const d = draft();
    const p = popup('note', 'ملاحظات على الفاتورة', '<div class="mic-row">' + field('ملاحظات على الفاتورة', 'data-n maxlength="300" dir="auto"', d.note) +
      M.dictate('.sa-pop input[data-n]', 'قول الملاحظة') + '</div>' +
      '<div class="sa-acts"><button type="button" class="it-btn sa-ok" data-ok>موافق (Enter)</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    const box = p.q('[data-n]');
    const ok = () => { d.note = box.value.trim(); keep(); close(p); };
    p.q('[data-ok]').onclick = ok;
    p.key = (c) => (c === 'Enter' ? (ok(), true) : false);
    focusSel(box);
    return p;
  }
  // «اختصارات»: مفاتيح الشاشة دي
  function openKeys() {
    const rows = [['Enter', 'الصنف بالكود أو الباركود أو الاسم، وفي السطر الخانة اللي بعدها'], ['+', 'نفس الصنف اللي فات'], ['−', 'إشعار: السطر يرجع للمورد على نفس الفاتورة'],
      ['Delete', 'حذف سطر'], ['I', 'سعر الصنف وبيانات الصنف'], ['U', 'جرد الصنف'], ['Home', 'تعديل السطر المختار (أو دبل كليك)'], ['↑ ↓', 'اختيار سطر'],
      ['F2', kind === 'back' ? 'حصر البحث عن صنف فى المخزن المختار فقط' : 'البحث عن الأصناف المطلوبة من هذا المورد فقط'], ['F3', 'بحث عن فاتورة محفوظة'], ['Esc', 'انهاء: حفظ / عدم الحفظ / رجوع'], ['Shift+X', 'إلغاء الفاتورة'],
      ['Alt+O', 'خيارات'], ['Ctrl+P', 'طباعة الفاتورة المفتوحة من «بحث»'], ['عنوان العمود', '«أجزاء» و«ضريبة» و«خصم إضافي» و«رقم التشغيلة» و«بونص»: دوسة = المؤشر يقف عنده']];
    const p = popup('keys', 'اختصارات', '<div class="sa-list pu-keys"><table><tbody>' +
      rows.map((r) => '<tr><td dir="ltr"><kbd>' + esc(r[0]) + '</kbd></td><td>' + esc(r[1]) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<div class="sa-foot"><span>Esc يقفل</span><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    p.w.setAttribute('tabindex', '-1');
    p.w.focus();
    return p;
  }

  // «تعديل سعر البيع» زي فارما فلاي (frmPurchaseCostUpdater): لكل صنف في الفاتورة التكلفة الجديدة واخر سعر تكلفة وسعر البيع الحالى والجديد.
  // «تعديل سعر البيع مع الحفاظ على نسبة الخصم» = التكلفة الجديدة ÷ (1 − خصم آخر شرا، أو نسبة الخصم في الكارت) مقرّب بالوحدة اللي اتختارت.
  // «حفظ التعديلات على اسعار البيع» = السعر الجديد في سطور الصنف (التكلفة بتفضل زي الورقة) وبيتكتب في الكارت مع الفاتورة (زي I)
  const UNITS = [[5, 'تقريب لاقرب 5 قروش'], [25, 'تقريب لاقرب 25 قروش'], [1, 'بدون تقريب']];
  function openUpdater() {
    const d = draft();
    if (entry) { flash('كمّل السطر اللي بتكتبه أو دوس Esc عليه الأول', true); return null; }
    const seen = {}, rows = [];
    d.lines.forEach((l) => {
      if (l.back || l.lock || l.free) return;   // «بالقيمة» (كود 1): سعره 1 عشان الكمية = القيمة، مايتعدّلش من هنا
      if (!seen[l.id]) { seen[l.id] = { id: l.id, name: l.name, cost: 0, cur: Number(l.price) || 0, last: null, disc: null, loaded: false }; rows.push(seen[l.id]); }
      seen[l.id].cost = packCost(l);   // آخر سطر للصنف
      seen[l.id].paid = paidPack(l);
      seen[l.id].cur = Number(l.price) || 0;
    });
    if (!rows.length) { flash('ضيف صنف الأول', true); return null; }
    rows.forEach((r) => { r.next = r.cur; });
    let unit = 5;
    const p = popup('upd', 'تعديل سعر البيع ',
      '<div class="pu-upd-u"><span>وحدة تقريب سعر البيع</span>' + UNITS.map((u) => '<label class="it-chk"><input type="radio" name="puUnit" value="' + u[0] + '"' + (u[0] === unit ? ' checked' : '') + '> ' + u[1] + '</label>').join('') + '</div>' +
      '<div class="sa-list pu-upd"><table><thead><tr><th>الكود</th><th>اسم الصنف</th><th>التكلفة الجديدة</th><th>اخر سعر تكلفة</th><th>سعر البيع الحالى</th><th>سعر البيع الجديد</th><th>الربحية</th></tr></thead><tbody>' +
      rows.map((r, i) => '<tr data-k="' + i + '"><td dir="ltr">' + esc(r.id) + '</td><td dir="auto" class="sa-name">' + esc(r.name) + '</td><td dir="ltr">' + n3(r.cost) + '</td>' +
        '<td dir="ltr" data-last>…</td><td dir="ltr">' + n2(cents(r.cur)) + '</td>' +
        '<td><input class="pu-in" data-np="' + i + '" type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="' + n2(cents(r.next)) + '"></td><td dir="ltr" data-pr></td></tr>').join('') +
      '</tbody></table></div><p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn it-soft" data-calc>تعديل سعر البيع مع الحفاظ على نسبة الخصم</button>' +
      '<button type="button" class="it-btn sa-ok" data-save>حفظ التعديلات على اسعار البيع </button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    p.w.classList.add('pu-updpop');
    const trs = p.w.querySelectorAll('tbody tr'), boxes = p.w.querySelectorAll('input[data-np]');
    const roundU = (x) => { const c = Math.round(x * 100); return Math.max(unit, Math.round(c / unit) * unit) / 100; };
    // «الربحية» الجديدة لكل صنف، و«بعض الأصناف سعر تكلفتها أعلى من سعر بيعها» زي فارما فلاي
    const check = () => {
      let bad = 0;
      rows.forEach((r, i) => {
        const pr = r.next > 0 ? (r.next - r.cost) / r.next * 100 : null, neg = !(r.next > 0) || r.next < r.cost;
        trs[i].querySelector('[data-pr]').textContent = pr == null ? '—' : pr.toFixed(2) + '%';
        trs[i].classList.toggle('pu-neg', neg); trs[i].classList.toggle('pu-chg', cents(r.next) !== cents(r.cur));
        if (neg) bad += 1;
      });
      p.err(bad ? 'بعض الأصناف سعر تكلفتها أعلى من سعر بيعها' : '');
      return bad;
    };
    boxes.forEach((b) => b.addEventListener('input', () => { const i = Number(b.getAttribute('data-np')); rows[i].next = isNum(b.value) && b.value.trim() ? num(b.value) : 0; check(); }));
    p.w.querySelectorAll('input[name="puUnit"]').forEach((x) => x.addEventListener('change', () => { unit = Number(x.value); }));
    // اخر سعر تكلفة ونسبة الخصم من الدفتر (ph.purchase_item: آخر شرا، ونسبة الخصم والإضافى في الكارت)
    rows.forEach((r, i) => {
      fetchItem(String(r.id)).then((it) => {
        r.loaded = true;
        if (it && it.last) { r.last = Number(it.last.pack_cost); r.disc = Number(it.last.disc); }
        else if (it && (Number(it.card_disc) > 0 || Number(it.card_disc2) > 0)) r.disc = 100 - (100 - Number(it.card_disc || 0)) * (100 - Number(it.card_disc2 || 0)) / 100;
        const c = trs[i] && trs[i].querySelector('[data-last]');
        if (c) c.textContent = r.last == null ? '—' : n3(r.last);
      }).catch(() => { r.loaded = true; const c = trs[i] && trs[i].querySelector('[data-last]'); if (c) c.textContent = '—'; });
    });
    p.q('[data-calc]').onclick = () => {
      if (rows.some((r) => !r.loaded)) { p.err('لحظة: اخر سعر تكلفة لسه بينزل'); return; }
      let none = 0;
      rows.forEach((r, i) => {
        if (r.disc == null || !(r.disc >= 0 && r.disc < 100)) { none += 1; return; }
        r.next = roundU(r.paid / (1 - r.disc / 100));   // الخصم على السعر بالضريبة
        boxes[i].value = n2(cents(r.next));
      });
      if (!check() && none) p.err(none + ' صنف مالوش خصم معروف (لا آخر شرا ولا نسبة خصم في الكارت): سعره زي ما هو، اكتبه بإيدك لو عايز');
    };
    const save = () => {
      if (check()) { focusSel(boxes[rows.findIndex((r) => !(r.next > 0) || r.next < r.cost)]); return; }
      const ch = rows.filter((r) => cents(r.next) !== cents(r.cur));
      if (!ch.length) { close(p); flash('مفيش سعر بيع اتغيّر'); return; }
      ch.forEach((r) => {
        d.lines.forEach((o) => {
          if (o.id !== r.id || o.back || o.lock || o.free) return;
          if (!fixedCost(o)) o.cost = packCost(o);   // التكلفة اللي على الورقة بتفضل، والخصم بيتحسب من السعر الجديد
          o.price = r.next; o.setPrice = cents(r.next) !== cents(o.cardPrice); fixTax(o);
        });
      });
      keep(); close(p); render();
      flash('عدد الاصناف اللتي تم تعديل سعر بيعها: ' + ch.length + ' · الأسعار الجديدة هتتكتب في كارت الصنف لما الفاتورة تتحفظ');
    };
    p.q('[data-save]').onclick = save;
    p.key = (c) => {
      const a = document.activeElement, i = a && a.hasAttribute && a.hasAttribute('data-np') ? Number(a.getAttribute('data-np')) : -1;
      if (i < 0) return false;
      if (c === 'ArrowDown' || c === 'ArrowUp' || c === 'Enter') {
        const j = i + (c === 'ArrowUp' ? -1 : 1);
        if (j >= 0 && j < boxes.length) focusSel(boxes[j]); else if (c === 'Enter') p.q('[data-save]').focus();
        return true;
      }
      return false;
    };
    check();
    p.q('[data-calc]').focus();
    return p;
  }

  // ------------------------------------------------------------------ «انهاء»: اجمالي قيمة الفاتورة، وحفظ / عدم الحفظ / رجوع
  function openFinish() {
    const d = draft(), back = kind === 'back';
    if (entry) { flash('كمّل السطر اللي بتكتبه أو دوس Esc عليه الأول', true); return; }
    if (!d.lines.length) { flash('ضيف صنف الأول', true); return; }
    // تكلفة أعلى من سعر البيع (السطر بتكلفته): الدفتر مابيقبلهاش، فسعر البيع يتعدّل الأول
    const hi = back ? -1 : d.lines.findIndex((l) => !l.back && fixedCost(l) && Number(l.cost) > Number(l.price || 0));
    if (hi >= 0) {
      sel = hi; render();
      flash('بعض الأصناف سعر تكلفتها أعلى من سعر بيعها (' + d.lines[hi].name + '): عدّل سعر البيع (I) أو من «خيارات» ← «تعديل سعر البيع»', true);
      return;
    }
    const ot = back ? -1 : d.lines.findIndex((l) => overTax(l));
    if (ot >= 0) { sel = ot; render(); flash('ضريبة ' + d.lines[ot].name + ' أكبر من سعره بعد الخصم (' + n3(paidPack(d.lines[ot])) + '): صحّح الضريبة أو الخصم', true); return; }
    const s = sumC(d), r = backC(d);
    const ed = d.edit;
    // زي فارما فلاي (frmPurchaseInvoiceEnd): الإجمالي الجاهز = السطور + الضريبة − «1% ضريبة»، وتحته «الاجمالى بدون ضرائب» و«ضريبة ارباح تجارية».
    // في التعديل: فرق الفاتورة القديم من غير ضريبتها القديمة، وعليه الضريبة دلوقتي
    const vat = back ? 0 : vatC(d), one = back ? 0 : oneC(d);
    // «خصم اضافى» و«تكاليف اضافية» على الفاتورة كلها (فارما فلاي extradiscount / extracharge): الإجمالي = السطور + الضريبة − 1% − الخصم + التكاليف (+ أي فرق تاني)
    const keepAdj = ed ? ed.adjC - (back ? 0 : (ed.vatC || 0) - (ed.oneC || 0) - (ed.xdC || 0) + (ed.xcC || 0)) : 0;
    let xd = back ? 0 : cents(d.xd), xc = back ? 0 : cents(d.xc);
    const p = popup('finish', back ? (ed ? 'انهاء تعديل اشعار مرتجع مشتريات' : 'انهاء اشعار مرتجع مشتريات') : ed ? 'انهاء تعديل فاتورة مشتريات' : 'انهاء فاتورة مشتريات',
      // شكل شبابيك الدفع (طلبه 2026-12-15): الخانات يمين، والحساب كله في لوح واحد شمال، وزرار «حفظ» واحد بلون البرنامج
      '<div class="pay-main"><div class="pay-ins">' +
      shown('مجموع السطور', 'data-sum', 'big') + numField(back ? 'الاجمالي المطبوع' : 'اجمالي قيمة الفاتورة', 'data-net', n2(s + keepAdj + vat - one - xd + xc), 'huge pay-big') +
      (back ? '' : '<div class="sa-two pu-xtra">' + numField('خصم اضافى', 'data-xd', xd ? n2(xd) : '') + numField('تكاليف اضافية', 'data-xc', xc ? n2(xc) : '') + '</div>') +
      (back ? '' : '<div class="mic-row">' + field('ملاحظات على الفاتورة', 'data-note maxlength="300" dir="auto"', d.note) + M.dictate('.sa-pop input[data-note]', 'قول الملاحظة') + '</div>') +
      '</div><div class="pay-sum">' +
      '<table class="sa-acct"><tbody>' + (ed ? '<tr><td>' + (back ? 'اجمالي الاشعار قبل التعديل' : 'اجمالي الفاتورة قبل التعديل') + '</td><td dir="ltr">' + n2(ed.totalC) + '</td></tr>' : '') +
      (back ? '' : '<tr><td>ضريبة القيمة المضافة</td><td dir="ltr" data-vat>' + n2(vat) + '</td></tr><tr><td>ضريبة ارباح تجارية (1%)</td><td dir="ltr" data-one>' + (one ? '-' + n2(one) : n2(0)) + '</td></tr>' +
        '<tr><td>الاجمالى بدون ضرائب</td><td dir="ltr" data-taxless></td></tr>') +
      '<tr><td>الفرق على الفاتورة كلها</td><td data-diff dir="ltr"></td></tr>' +
      (r ? '<tr><td>' + (ed ? 'الإشعار (رجع للمورد)' : 'الإشعار (بيرجع للمورد)') + '</td><td dir="ltr">-' + n2(r) + '</td></tr><tr><td>على المورد بعد الإشعار</td><td data-after dir="ltr"></td></tr>' : '') + '</tbody></table>' +
      // النتيجة كبيرة تحت الحساب: اللي على المورد من الفاتورة دي (بعد الإشعار لو فيه)
      '<div class="pay-res"><span>' + (back ? 'قيمة الاشعار' : r ? 'على المورد بعد الإشعار' : 'اجمالي الفاتورة') + '</span><strong><b data-res dir="ltr">—</b></strong></div></div></div>' +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn sa-ok" data-ok>حفظ <kbd dir="ltr">Enter</kbd></button>' +
      '<button type="button" class="it-btn it-soft" data-drop>عدم الحفظ</button><button type="button" class="it-btn it-soft pay-exit" data-close>رجوع <kbd dir="ltr">Esc</kbd></button></div>', true);
    p.w.classList.add('pay');
    p.q('[data-sum]').textContent = n2(s);
    const net = p.q('[data-net]'), note = p.q('[data-note]'), xdB = p.q('[data-xd]'), xcB = p.q('[data-xc]');
    const worth = () => {
      const v = isNum(net.value) ? cents(num(net.value)) : null;
      p.q('[data-diff]').textContent = v == null ? '—' : n2(v - s - vat + one + xd - xc);   // الفرق غير الضرايب والخصم والتكاليف الإضافية
      const tl = p.q('[data-taxless]');
      if (tl) tl.textContent = v == null ? '—' : n2(v - vat + one);
      const a = p.q('[data-after]');
      if (a) a.textContent = v == null ? '—' : n2(v - r);
      p.q('[data-res]').textContent = v == null ? '—' : n2(v - r);
      p.err('');
    };
    net.addEventListener('input', worth);
    // الخصم أو التكاليف اتغيروا: الإجمالي بيتحسب تاني بالفرق (اللي اتكتب في الإجمالي بإيد بيفضل فرقه)
    const xtra = (b) => {
      if (!isNum(b.value)) { p.err((b === xdB ? 'الخصم الإضافي' : 'التكاليف الإضافية') + ' أرقام بس'); return; }
      const nd = xdB ? cents(num(xdB.value)) : 0, nc = xcB ? cents(num(xcB.value)) : 0;
      if (isNum(net.value) && net.value.trim()) net.value = n2(cents(num(net.value)) - (nd - xd) + (nc - xc));
      xd = nd; xc = nc;
      d.xd = xd / 100; d.xc = xc / 100; keep();   // بيفضلوا مع الفاتورة لو «رجوع»
      render();                                    // وتحت الجدول كمان
      worth();
    };
    if (xdB) xdB.addEventListener('input', () => xtra(xdB));
    if (xcB) xcB.addEventListener('input', () => xtra(xcB));
    const ok = () => {
      if (!isNum(net.value) || !net.value.trim()) { p.err('اكتب الإجمالي أرقام بس'); focusSel(net); return; }
      if ((xdB && !isNum(xdB.value)) || (xcB && !isNum(xcB.value))) { p.err('الخصم الإضافي والتكاليف الإضافية أرقام بس'); focusSel(xdB && !isNum(xdB.value) ? xdB : xcB); return; }
      if (!d.sup) { close(p); flash('اختار المورد', true); focusSel($q('#puSup')); return; }
      if (!back && !d.doc.trim()) { close(p); flash('اكتب رقم فاتورة المورد', true); focusSel($q('#puDoc')); return; }
      if (note) d.note = note.value.trim();
      if (!back) { d.xd = xd / 100; d.xc = xc / 100; }
      const v = cents(num(net.value));
      close(p);
      keep();
      // «AcceptedPurchaseDifference»: فرق أكبر من المقبول على الفاتورة بيتسأل عنه قبل الحفظ
      const diff = v - s - vat + one + xd - xc, max = shop.purchase_max_diff;
      if (!back && max != null && Math.abs(diff) > cents(max) + 0.5) {
        if (!v && s > 0) flash('الإجمالي صفر والسطور بـ' + n2(s), true);
        ask('الفرق على الفاتورة كلها (' + n2(diff) + ') أكبر من الفرق المقبول (' + n2(cents(max)) + ')، هل تود الحفظ؟', () => sureLess(d, () => save(v)), () => { /* «لا»: الفاتورة زي ما هي */ }, true);
        return;
      }
      sureLess(d, () => save(v));
    };
    p.q('[data-ok]').onclick = ok;
    p.q('[data-drop]').onclick = () => { close(p); cancel(); };
    p.key = (c) => {
      if (c !== 'Enter') return false;
      const a = document.activeElement;
      if (a && a.hasAttribute('data-drop')) { a.click(); return true; }
      if (a && (a === xdB || a === xcB)) { focusSel(net); return true; }   // الخصم / التكاليف ← الإجمالي اللي اتحسب
      if (note && a === net) { focusSel(note); return true; }
      ok();
      return true;
    };
    worth();
    focusSel(net);
  }

  // ------------------------------------------------------------------ الحفظ في الدفتر
  async function save(netC) {
    const d = draft(), k = kind;
    if (saving) return;
    if (adding) { flash('لحظة: الصنف لسه بينزل، جرّب تاني', true); return; }
    if (!allowed()) { flash(k === 'back' ? 'مرتجع المشتريات للمالك أو المدير' : 'فواتير الشرا للمالك أو المدير أو الصيدلي', true); return; }
    let path, body;
    if (k === 'buy') {
      path = d.edit ? '/rpc/edit_purchase' : '/rpc/save_purchase';
      body = { client_uuid: d.uuid, supplier_id: d.sup.id, supplier_doc_no: d.doc.trim(), invoice_date: d.day, location_id: d.loc, net_total: netC / 100, note: d.note || null,
        lines: d.lines.map((l) => {
          const x = { item_id: l.id, packs: l.packs, bonus: l.bonus || 0, disc: Math.round(discOf(l) * 10000) / 10000, disc2: disc2Of(l), expiry: l.x, price: l.price,
            tax: Math.round((Number(l.tax) || 0) * 1000) / 1000, vat_pct: Number(l.vatPct) || 0,   // ضريبة العلبة ونسبتها (ph.write_purchase_vat)
            patch: String(l.patch || '').trim() };                                                    // «رقم التشغيلة» (ph.write_purchase_extras)
          if (l.parts > 1 && (Number(l.units) || 0) > 0) x.units = Number(l.units);                  // «أجزاء»: العلب + الأجزاء ÷ أجزاء العلبة في الدفتر
          if (fixedCost(l)) x.cost = Number(l.cost);                                                  // تكلفة العلبة: الدفتر بيحسب الخصم منها (ph.purchase_line_costs)
          else if (x.tax > 0) x.cost = lineC(l) / 100 / qOf(l);                                       // والسطر اللي عليه ضريبة: تكلفته من غيرها (الضريبة جوه السعر)
          if (l.setPrice) x.set_price = true;
          if (l.lineId) x.line_id = l.lineId;
          if (l.back && !l.lock) x.returned = true;                                                   // «−»: بيرجع للمورد في اشعار
          else if (l.unback) x.returned = false;                                                      // «−» تاني على سطر راجع: بيرجع شرا
          return x;
        }), one_pct: !!d.onePct,
        ref2: String(d.ref2 || '').trim(), extra_discount: Number(d.xd) || 0, extra_charge: Number(d.xc) || 0,   // «رقم المنشأة» و«خصم اضافى» و«تكاليف اضافية»
        cost_mode: !!d.costMode };                                                                               // «نوع الفاتورة»
      if (d.dupOk && d.dupOk === d.doc.trim()) body.dup_ok = true;   // «هل تريد استخدام هذا الرقم لفاتورة اخرى؟» نعم
      if (d.edit) {
        body.purchase_id = d.edit.id;
        // سطر كان راجع واتشال من الشاشة بعد «−» («حذف الصنف بعد ان كان مرتجعا» في فارما فلاي): الدفتر بيشيله من اشعاره ويمسحه
        const gone = (d.edit.backs || []).filter((id) => !d.lines.some((l) => l.lineId === id));
        if (gone.length) body.gone = gone;
      }
    } else {
      path = d.edit ? '/rpc/edit_purchase_return' : '/rpc/save_purchase_return';
      body = { client_uuid: d.uuid, supplier_id: d.sup.id, credit_note_no: d.doc.trim() || null, return_date: d.day, location_id: d.loc, net_total: netC / 100,
        lines: d.lines.map((l) => ({ item_id: l.id, batch_id: l.free ? null : l.batch, packs: l.packs, bonus: l.bonus || 0, price: l.price, disc: l.d1 || 0, disc2: l.d2 || 0 })) };
      if (d.edit) body.return_id = d.edit.id;
    }
    // اتبعتت والرد ضاع (d.sent = اللي اتبعت): نفس client_uuid، والدفتر بيرجّع المتحفظ لو كانت وصلت
    const sig = JSON.stringify(Object.assign({}, body, { client_uuid: null, dup_ok: null }));
    saving = true;
    flash('بيتحفظ…');
    let r = null;
    try {
      r = await ui.call(path, { method: 'POST', body: { p: body } });
    } catch (e) {
      saving = false;
      const m = e.message || '';
      if (m === '401') return;
      if (/^الدفتر مش بيرد|^الدفتر رد بـ 5\d\d/.test(m)) { if (!d.sent) d.sent = sig; keep(); flash((k === 'buy' ? 'الفاتورة اتبعتت' : 'المرتجع اتبعت') + ' للدفتر ومارجعش رد: دوس حفظ تاني من غير ما تغيّر حاجة', true); return; }
      if (/اتغيّر/.test(m) && await refresh(d)) { keep(); render(); flash('سعر صنف اتغيّر في الكارت من ساعة ما نزل: الفاتورة اتعدّلت، راجعها واحفظ تاني', true); return; }
      // الرقم طلع متكرر وقت الحفظ (ماتسألش عليه قبلها): نفس سؤال فارما فلاي، و«نعم» بيحفظ تاني
      if (k === 'buy' && !body.dup_ok && /^فاتورة المورد رقم .+ اتسجلت قبل كده/.test(m)) {
        const dm = m.match(/فاتورتنا ([^)]+)\)/);
        flash(''); dupAsk(d, d.doc.trim(), dm ? dm[1] : '', () => save(netC)); return;
      }
      flash(m, true);
      return;
    }
    saving = false;
    // اتعدّلت بعد ما اتبعتت والدفتر رجّع اللي كان وصل: التعديل ماتحفظش، يتقال
    const late = !!(r && r.repeat && d.sent && d.sent !== sig) ? ' — التعديل اللي بعد ما اتبعتت ماتحفظش: افتحها من «عرض» وعدّلها' : '';
    books[k] = newDraft(d, k);
    keep();
    if (k === kind && isMine()) {
      entry = null; sel = -1;
      $q('#puDoc').value = ''; $q('#puDay').value = dmy(today()); $q('#puSup').value = '';
      loadLocs(); render(); renderEntry();
    }
    // الأسئلة اللي بعد الحفظ بتيجي بعد رد الدفتر: لو بدأ فاتورة تانية أو فتح «بحث»، ماتاخدش مفاتيحه (N وبعدها F3 ورقم على طول كانت بتفتح السداد، 2026-12-23)
    const idle = () => { const n = draft(), q = $q('#puDoc'); return k === kind && isMine() && !pops.length && !!q && !q.value && !n.doc && !n.sup && !n.lines.length && !n.edit; };
    if (d.edit) {   // التعديل: مفيش سداد بعده، وفاتورة الشرا زي فارما فلاي بتسأل «ارسال الاصناف الى حقيبة اللواصق؟» (الفاتورة كلها)
      const code = (r && r.code) || d.doc.trim() || d.edit.code, buy = k === 'buy';
      flash(r && r.unchanged ? 'مفيش حاجة اتغيرت في ' + (buy ? 'فاتورة المشتريات' : 'اشعار المرتجع') + ' رقم ' + code
        : (r && r.repeat ? (buy ? 'اتعدّلت قبل كده: ' : 'اتعدّل قبل كده: ') : (buy ? 'اتعدّلت: ' : 'اتعدّل: ')) + (buy ? 'فاتورة مشتريات' : 'اشعار مرتجع') + ' رقم ' + code + ' · الإجمالي ' + n2(cents(r && r.total)) + ' بدل ' + n2(cents(r && r.old_total)) + (r && r.return_no ? ' · وإشعار المرتجع رقم ' + r.return_no : '') + late, !!late);
      focusSel($q('#puDoc'));
      const L = window.AgzaLabels;
      if (buy && r && !r.unchanged && !r.repeat && L) {
        const ls = d.lines.filter((l) => !l.back && !l.free).map((l) => ({ item_id: l.id, expiry: l.x ? String(l.x).slice(0, 7) : null, packs: Math.floor(qOf(l) + (Number(l.bonus) || 0)) })).filter((x) => x.packs > 0);
        if (ls.length) L.afterSave(ui, { src: 'تعديل فاتورة مشتريات ' + code, supplier_id: d.sup.id, lines: ls }, () => { if (idle()) focusSel($q('#puDoc')); });
      }
      return;
    }
    const what = (k === 'buy' ? 'فاتورة مشتريات' : 'اشعار مرتجع') + ' رقم ' + ((r && r.no) || '—');
    flash((r && r.repeat ? 'اتحفظت قبل كده: ' : 'اتحفظت: ') + what + ' · الإجمالي ' + n2(cents(r && r.total)) + (r && r.return_no ? ' · وإشعار المرتجع رقم ' + r.return_no : '') + late, !!late);
    focusSel($q('#puDoc'));
    // زي فارما فلاي: «هل تود سداد هذه الفاتورة؟» ← «تصفية مشتريات» والمورد والفاتورة دي متعلّم عليها (السداد للمالك والمدير)
    const pay = window.AgzaScreens.paysupplier;
    const payAsk = () => {
      if (k === 'buy' && r && !r.repeat && r.purchase_id && pay && /^(owner|manager)$/.test(role()) && k === kind && isMine()) {
        const sup = d.sup;
        ask('هل تود سداد هذه الفاتورة؟', () => ui.open('paysupplier', { supplier: { id: sup.id, name: sup.name }, purchase: r.purchase_id }), () => focusSel($q('#puDoc')), false, 'buy.pay-after-save');
        // «بحث» والسؤال ده ظاهر = «لا» والبحث يفتح (كان F3 بيضيع، ورقم الفاتورة وEnter بعده يفتحوا السداد)
        const q = top(), key = q && q.key;
        if (key) q.key = (c) => { if (c === 'F3') { q.q('[data-no]').click(); openFind(); return true; } return key(c); };
      }
    };
    // قبل السداد، زي فارما فلاي: «ارسال الاصناف الى حقيبة اللواصق؟» وشباك «طباعة لواصق» (العدد = العلب + البونص، والسطر المرتجع و«بالقيمة» لأ)
    const L = window.AgzaLabels;
    if (k === 'buy' && r && !r.repeat && L) {
      const ls = d.lines.filter((l) => !l.back && !l.free).map((l) => ({ item_id: l.id, expiry: l.x ? String(l.x).slice(0, 7) : null, packs: Math.floor(qOf(l) + (Number(l.bonus) || 0)) }));
      L.afterSave(ui, { src: 'فاتورة مشتريات ' + ((r && r.no) || ''), supplier_id: d.sup.id, lines: ls }, () => { if (idle()) { focusSel($q('#puDoc')); payAsk(); } });
    } else payAsk();
  }

  // ------------------------------------------------------------------ الكيبورد: قبل معالج agza.js العام، وللشاشة دي بس
  function combo(e) {
    const k = e.code === 'NumpadEnter' ? 'Enter' : e.code || e.key;
    return (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey && !/^Numpad(Add|Subtract|Multiply|Divide)$/.test(k) ? 'Shift+' : '') + k;
  }
  // خانات اللي فوق: Enter من رقم الفاتورة للتاريخ للمورد (وفي المرتجع للمخزن) وبعدين الكود
  function topEnter(t) {
    const d = draft();
    // زي فارما فلاي: أول Enter في فاتورة جديدة فاضية = «اختيار نوع فاتورة المشتريات» (Enter تانية تاخد «بحساب نسبة الخصم» ويرجع لرقم الفاتورة)
    if (t.id === 'puDoc' && kind === 'buy' && !t.value.trim() && !d.doc && !d.sup && !d.lines.length && !d.edit && !d.typeAsked) {
      d.typeAsked = true; keep(); openType(() => focusSel($q('#puDoc'))); return;
    }
    if (t.id === 'puDoc') { d.doc = t.value.trim(); keep(); focusSel($q('#puDay')); docCheck(d); return; }
    if (t.id === 'puDay') {
      const x = parseDay(t.value || '');
      if (!x) { missed = 'التاريخ يوم/شهر/سنة: 7/12/2026'; flash(missed, true); focusSel(t); return; }
      if (x > today()) { missed = 'التاريخ بعد النهارده'; flash(missed, true); focusSel(t); return; }
      clearMissed();
      d.day = x; t.value = dmy(x); keep(); focusSel($q('#puSup')); return;
    }
    if (t.id === 'puSup') { supEnter(); return; }
    if (t.id === 'puRef2') { d.ref2 = t.value.trim(); t.value = d.ref2; keep(); if (d.sup) focusSel(codeBox()); else focusSel($q('#puSup')); }
  }
  const letter = window.AgzaLetter ? window.AgzaLetter({ cell: codeBox, top, alive: () => !!ui && ui.on() && isMine() && !pops.length && !entry && !saving && !addWait && draft().lines.length > 0 }) : null;
  document.addEventListener('keydown', function (e) {
    if (!ui || !ui.on() || e.isComposing || !isMine()) return;
    const c = combo(e), t = e.target;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (letter && letter.key(c, e, stop)) return;
    if (c === 'Ctrl+KeyP') {                                                  // فاتورة المشتريات مفتوحة: مفيش فتح تاني (والطباعة لأ)
      stop();
      if (pops.length) { if (top().print) top().print(); return; }           // الفاتورة المحفوظة مفتوحة: Ctrl+P يطبعها
      if (kind === 'back') ui.show('purchases'); else home();                // من المرتجع: شباك المشتريات ييجي قدام (والمرتجع بيفضل وراه)
      return;
    }
    if (c === 'F3' && !pops.length) { stop(); openFind(); return; }   // «بحث» عن فاتورة محفوظة (Ctrl+F في أجزا = متابعة الخزينة زي فارما فلاي)
    const p = top();
    if (p) {
      if (c === 'Escape') { stop(); if (p.esc) p.esc(); else close(p); return; }
      if (c === 'Enter' && t.closest && t.closest('button[data-close]')) { e.stopImmediatePropagation(); return; }
      if (letter && letter.inPop(p, c, e, close)) return;
      if (p.key && p.key(c, e)) { stop(); return; }
      if (/^F\d+$/.test(c) && !/^F(1|5|11|12)$/.test(c)) e.preventDefault();
      if (e.ctrlKey && !/^Ctrl\+(Key[ACVXZ]|Shift\+.*)$/.test(c)) e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (c === 'Alt+KeyO' && kind === 'buy') { stop(); openOptions(); return; }   // «&Options» زي فارما فلاي
    if (e.altKey || e.ctrlKey) return;
    if (t.closest && t.closest('.pu-top')) {
      if (c === 'Enter') { stop(); topEnter(t); return; }
      if (c === 'Escape') return;                    // الشباك بيتقفل (agza.js) والفاتورة بتفضل
      e.stopImmediatePropagation();                   // الكتابة في الخانة، مش مفاتيح الشاشة
      return;
    }
    if (entry) {
      if (c === 'Enter') { stop(); stepEnter(); return; }
      // Tab زي Enter: الرقم بيتراجع ويتسجل (كان بيعدّي الخانة من غير ما الصلاحية أو الكمية تتشاف)، وShift+Tab مابيرجعش من ورا الخطوات
      if (c === 'Tab') { stop(); stepEnter(); return; }
      if (c === 'Shift+Tab') { stop(); return; }
      if (c === 'Escape') { stop(); cancelEntry(); return; }
      if (t.getAttribute && t.getAttribute('data-s') === 'lot') { if (/^F\d+$/.test(c) && !/^F(1|5|11|12)$/.test(c)) stop(); else e.stopImmediatePropagation(); return; }   // «رقم التشغيلة» حروف وأرقام: الكتابة فيه
      if ((c === 'KeyI' || c === 'Shift+KeyI') && kind === 'buy') { stop(); openPrice(); return; }   // الخانات أرقام بس، فـ I (وShift+I زي فارما فلاي) = سعر الصنف
      if (/^F\d+$/.test(c) && !/^F(1|5|11|12)$/.test(c)) { stop(); return; }
      return;
    }
    const cell = codeBox();
    if (!cell) return;
    if (c === 'Enter' && t.closest && t.closest('.sa button')) return;
    const text = cell.value.trim(), empty = !text, d = draft();
    if (c === 'Enter') {
      stop();
      // صنف لسه بينزل (كود + Enter + كمية + Enter بسرعة): الرقم القصير ده كميته، مش كود جديد يبدّل الصنف اللي جاي
      if (addWait && empty) return;   // Enter زيادة والصنف لسه بينزل: كانت بتفتح شباك البحث فوقه
      if (addWait) {
        const q = ascii(text).replace(/\s/g, '');
        cell.value = '';
        if (/^\d{1,4}(\.\d{1,2})?$/.test(q) && (heldQty || num(q) > 0)) (heldQty = heldQty || []).push(q);
        else if (heldQty && /^(\d{1,8}|\d{1,2}[/-]\d{2,4})$/.test(q)) heldQty.push(q);   // الصلاحية (052028)
        else { cell.value = text; flash('لحظة: الصنف لسه بينزل، دوس Enter تاني', true); }
        return;
      }
      cell.value = '';
      const gs = !empty && window.AgzaGs1 ? window.AgzaGs1.parse(ascii(text)) : null;
      const at = ascii(text).trim();
      if (empty && sel >= 0 && sel < d.lines.length) editLine(sel);   // زي فارما فلاي: Enter على كود سطر (بالأسهم) = يتكتب تاني
      else if (empty) openSearch('');
      else if (gs) addCode(gs.code, gs);   // الباركود المربع اللي على العلبة: الصنف وصلاحيته
      else if (/^[\d\s]+$/.test(ascii(text))) addCode(ascii(text).replace(/\s/g, ''));
      else if (/^[0-9A-Za-z-]{4,40}$/.test(at) && /\d/.test(at)) addCode(at, null, true);   // كود بديل حروف وأرقام (AB12345): الدفتر بيطابق الباركود النصي، ولو مفيش يبقى بحث بالاسم
      else openSearch(text, true);
      return;
    }
    if (c === 'Escape') {
      if (!empty) { stop(); cell.value = ''; return; }
      if (d.lines.length) { stop(); openFinish(); }   // زي فارما فلاي: Esc = «انهاء»؛ فاتورة فاضية = الشباك بيتقفل
      else if (d.edit) { stop(); emptyEdit(); }
      return;
    }
    if (c === 'ArrowDown' || c === 'ArrowUp') { stop(); move(c === 'ArrowDown' ? 1 : -1); return; }
    if (c === 'F2' && kind === 'buy') { stop(); togglePo(); return; }
    if (c === 'F2' && kind === 'back') { stop(); toggleInLoc(); return; }   // «حصر البحث عن صنف فى المخزن المختار فقط»   // «البحث عن الأصناف المطلوبة من هذا المورد فقط»
    if (/^F\d+$/.test(c) && !/^F(1|5|11|12)$/.test(c)) { stop(); return; }
    if (empty) {
      const act = {
        NumpadAdd: repeatLast, Equal: repeatLast, 'Shift+Equal': repeatLast,
        NumpadSubtract: kind === 'back' ? removeLine : markBack, Minus: kind === 'back' ? removeLine : markBack,
        Delete: kind === 'back' ? removeLine : changeItem, 'Shift+KeyX': cancel
      }[c] || (d.lines.length && { KeyI: openPrice, 'Shift+KeyI': openCard, KeyU: countItem, Home: editSel }[c]);
      // I وU (وShift+I وShift+X) ممكن يكونوا أول اسم صنف: INSULATARD وURSOFALK كانوا بيفتحوا السعر والجرد، والأرقام اللي بعدهم كانت بتتكتب رصيد (2026-12-23)
      if (act && letter && /^(Shift\+)?Key[A-Z]$/.test(c) && d.lines.length) { stop(); letter.hold(c, e, act); return; }
      if (act) { stop(); act(); return; }
    }
    if (t !== cell && e.key && e.key.length === 1 && !(t.matches && t.matches('input, textarea, select'))) cell.focus();
  }, true);

  window.AgzaScreens.purchases = function (u) { ui = u; open('buy'); };
  window.AgzaScreens.preturns = function (u) { ui = u; open('back'); };
});
