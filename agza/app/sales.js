/* أجزا، المرحلة 3 (2026-12-07): «تسجيل مبيعات» (Ctrl+S) و«تسجيل مرتجعات» (Ctrl+R): نسخة من شاشة فارما فلاي على دفتر أجزا.
   الجدول بأعمدة فارما فلاي، والكتابة في خانة «الكود» على طول: كود أو باركود + Enter ينزّل الصنف، واسم + Enter يفتح «بحث عن صنف».
   المفاتيح بمكانها على الكيبورد (فالعربي شغال): + الكمية والأجزاء، − حذف صنف، * أصناف سريعة البيع، / مبيعات غير مكودة، F2 خصم،
   C نقدي، R آجل، S حفظ للإسترجاع (من غير قبض)، M مذكرة (الحرف بيستنى ربع ثانية: وراه حرف تاني = اسم صنف)، Shift+X إلغاء العملية، Ctrl+S الفاتورة اللي بعدها (أو جديدة)، PgUp/PgDn بين الفواتير المفتوحة،
   Ctrl+L «استخدام الأدوية» (لمستنا: ملصق الاستخدام على طابعة الباركود، openUsage).
   الصنف اللي ليه أكتر من صلاحية عليها رصيد: بيسأل «اختار الصلاحية» (Esc = الأقرب). «سعر متغيّر» و«أصناف متنوعة»: بيسأل عن السعر.
   الحفظ: ph.post_sale / ph.post_sale_return في نداء واحد (client_uuid: لو النت قطع واتبعتت تاني مابتتسجلش مرتين). القيمة على الشاشة
   بنفس حساب الدفتر (ph.line_value) بالقروش. الفواتير المفتوحة بتفضل لو الشباك أو الصفحة اتقفلت (localStorage) لحد ما تتحفظ أو تتلغي. */
window.AgzaFile(function () {   // كل شباك بنسخته (screens.js)
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  // أقصى عدد مفتوح (طلبه 2026-12-08: «شاشات البيع اخرهم 3 والمرتجع اخرها 2»)، وكل فاتورة فيها حاجة شباك لوحدها على الكمبيوتر
  const MAX = { sale: 3, return: 2 };
  const M = window.AgzaMedia;   // 🎤 وصور الأصناف (media.js)
  const COLS = 'id,name_en,name_ar,public_price,pack_parts,unit_name,onhand_units,supplier';
  let ui = null;
  let kind = 'sale';            // 'sale' | 'return'
  let books = null, booksUser = null;
  let sel = -1;                 // السطر المختار في الفاتورة اللي قدامه
  let pops = [];                // الشبابيك الصغيرة المفتوحة فوق الشاشة (آخر واحد فوق)
  let adding = 0, saving = false, misc = null, msgT = 0;
  let rinfo = null;             // ph.receipt_info: سطور الإيصال وخيارات الطباعة (بتتجاب كل ما الشاشة تتفتح)

  // ------------------------------------------------------------------ أدوات
  const esc = (s) => ui.esc(s);
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const numText = (s) => ascii(s).replace('٫', '.').replace(/,/g, '.').trim();
  const num = (s) => { const t = numText(s); return t === '' ? 0 : Number(t); };
  const noPct = (x) => { if (/[%٪]\s*$/.test(x.value)) x.value = x.value.replace(/[%٪]\s*$/, ''); };   // «10%» في خانة النسبة = 10
  const isNum = (s) => /^-?\d{0,7}(\.\d{0,3})?$/.test(numText(s)) && !Number.isNaN(num(s));
  const clean = (s) => ascii(s).replace(/[,()*"\\%_]/g, '').trim();       // اللي بيبوّظ فلتر PostgREST أو LIKE (النقطة تفضل: «2.5» مش «25»)
  const words = (s) => String(s).split(/[\s,()*"\\%_]+/).map(clean).filter(Boolean);   // الحروف دي بتفصل الكلام، مش بتلزقه
  // التقريب لأقرب قرش زي الدفتر (النص لفوق): الكسر العشري في المتصفح بينقص شعرة (4608.5 بتبقى 4608.4999)، فالشاشة كانت بتقول قرش أقل
  const rnd = (x) => Math.round(x + 1e-7);
  const cents = (x) => rnd(Number(x || 0) * 100);
  const n2 = (c) => (Math.round(Number(c || 0)) / 100).toFixed(2);         // قروش → «12.50»
  // جدول الفاتورة زي فارما فلاي: «سعر البيع» و«المجموع» بتلات أرقام (3.000)، والإجمالي تحت برقمين
  const n3 = (c) => (Math.round(Number(c || 0)) / 100).toFixed(3);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const mmyy = (x) => (x ? String(x).slice(5, 7) + '/' + String(x).slice(0, 4) : '');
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
    if (u < 0) return '-' + qtyText(-u, p, unit);          // السالب زي الموجب بعلامة ناقص: «-1 شريط» مش «-0.33»
    if (p <= 1) return String(Math.round(u / p * 100) / 100);
    const packs = Math.floor(u / p), rem = Math.round((u - packs * p) * 100) / 100;
    if (!packs) return rem + ' ' + (unit || 'وحدة');           // من غير علبة كاملة: «1 شريط» مش «0 و1 شريط»
    return packs + (rem ? ' و' + rem + ' ' + (unit || 'وحدة') : '');
  }

  // قيمة السطر زي الدفتر (ph.line_value): العلبة بسعرها، والوحدات بنصيبها من سعر العلبة. بالقروش عشان الكسور
  // قيمة الكمية بسعر البيع زي الدفتر (ph.line_value): علب بس = سعرها، ولو فيها وحدات من العلبة بتترفع لفوق لأقرب 5 قروش زي فارما فلاي
  // (الشريط من 200 ÷ 3 = 66.67 → 66.70). نص القرش بيتشال، والشعرة (1e-7) للكسر العشري
  const partsC = (c, parts, packs, units) => (parts <= 1 || !(units % parts) ? rnd((packs + units / Math.max(1, parts)) * c)
    : Math.max(0, Math.ceil((packs * c + units * c / parts - 0.5) / 5 - 1e-7) * 5));
  // والعرض (عروض وتخفيضات) زي الدفتر (ph.offer_value): قيمة السطر × (1 − النسبة) مقرّبة لقرش، في البيع بس
  // k = نوع الفاتورة اللي السطر فيها (الشباك الجانبي لفاتورة من النوع التاني بيبعتها)، وإلا النوع اللي شغّال دلوقتي
  const offOf = (l, k = kind) => (k === 'sale' && !l.vp && !l.pass && !l.noStock ? Number(l.off) || 0 : 0);
  // «اضافة خصم على صنف» (Shift+F2، فارما فلاي frmPosDiscount): نسبة على السطر بإيد البياع، بتبدّل العرض لو عليه عرض. في البيع بس
  const handOf = (l, k = kind) => (k === 'sale' ? Number(l.hd) || 0 : 0);
  const pctOf = (l, k = kind) => handOf(l, k) || offOf(l, k);
  const baseCents = (l) => partsC(cents(l.price), l.parts, l.packs || 0, l.units || 0);
  const lineCents = (l, k = kind) => {
    const v = baseCents(l), o = pctOf(l, k);
    return o > 0 ? rnd(v * (100 - o) / 100) : v;
  };
  const need = (l) => (l.packs || 0) * l.parts + (l.units || 0);
  // صلاحيات البياع (برنامج المستخدمين = Users.Can* في فارما فلاي): مفتاح ناقص = مسموح، والمالك مسموحله كل حاجة
  const can = (k) => { const s = ui && ui.session; return !s || s.role === 'owner' || !s.perms || s.perms[k] !== false; };
  const NOT = {
    sell_cash: 'غير مسموح لك اجراء مبيعات نقدية', sell_credit: 'غير مسموح لك اجراء مبيعات آجلة', cancel_sales: 'غير مسموح لك الغاء او حذف المبيعات',
    save_sales: 'غير مسموح لك حفظ المبيعات', sales_discount: 'غير مصرح لك بعمل خصم', sell_zero_stock: 'غير مسموح لك ببيع صنف بكمية اكثر من المسجلة',
    sell_hd: 'غير مسموح لك اجراء مبيعات توصيل طلبات'
  };
  const allow = (k) => { if (can(k)) return true; flash(NOT[k], true); return false; };
  const grossC = (b, k = kind) => b.lines.reduce((s, l) => s + lineCents(l, k), 0);
  // «ضريبة القيمة المضافة» زي الدفتر (ph.post_sale): نسبة نوع ضريبة الصنف (vat من ph.pos_item) على قيمة السطر بعد العرض / خصم الصنف،
  // مقرّبة لقرش، وفوق السعر زي فارما فلاي. الإجمالي = السطور + الضريبة − الخصم، وحد الخصم على السطور من غير الضريبة (زي الدفتر)
  const vatCents = (l, k = kind) => { const p = Number(l.vat) || 0; return p > 0 ? rnd(lineCents(l, k) * p / 100) : 0; };
  const vatC = (b, k = kind) => b.lines.reduce((s, l) => s + vatCents(l, k), 0);
  const taxedC = (b, k = kind) => grossC(b, k) + vatC(b, k);
  // «تقريب اجمالى الفاتورة» (فارما فلاي TotalFraction): المجموع قبل الخصم بيترفع لفوق لأقرب 5 قروش (أو اللي المالك يختاره)، والخصم بعده
  // زي ما اتكتب بالقرش من غير تقريب (اتقاست على تذاكره: 120 − 11.88 = 108.12). الرفع بيتسجل على الخصم (بالسالب = زيادة).
  // b.disc = اللي اتكتب، و roundD(b, اللي اتكتب) = خصم الدفتر، و setDisc بيرجّع خصم الدفتر لاللي اتكتب
  const roundStep = () => (rinfo ? Math.round(Number(rinfo.total_round || 0) * 100) : 0);
  // المرتجع: الدفتر مابيقبلش خصم بالسالب («زيادة»)، فلو الرفع هيزوّد عن السطور التقريب فيه لتحت (47.99 ترجع 47.95)، وإلا المرتجع مايتحفظش
  // وفارما فلاي بيرفع مجموع الفاتورة مرة واحدة: لو فيها كذا سطر شرايط، القيم بكسورها (قبل ما كل سطر يترفع) هي اللي بتتجمع وتترفع، فالرفع
  // ممكن يطلع بالناقص 5 قروش (3 سطور من علبة 100 ÷ 3: السطور 100.05 والإجمالي 100.00). اتقاست على تذاكره وطلعت زيها
  const overC = (b, k) => b.lines.reduce((s, l) => (l.parts <= 1 || !((l.units || 0) % l.parts) || pctOf(l, k) ? s
    : s + baseCents(l) - ((l.packs || 0) + (l.units || 0) / l.parts) * cents(l.price)), 0);
  const riseC = (b, k = kind) => {
    const s = roundStep(), g = taxedC(b, k);
    if (s <= 1 || g <= 0) return 0;
    const t = Math.max(0, Math.ceil((g - overC(b, k) - 0.5) / s - 1e-7) * s);
    return (k === 'return' && t > g ? Math.floor(g / s) * s : t) - g;
  };
  const roundD = (b, v, k = kind) => {
    if (v == null) return v;
    const g = taxedC(b, k), up = riseC(b, k);
    return v >= g ? (v <= g + up ? g : v) : v - up;   // خصم الفاتورة كلها = صفر بالظبط
  };
  const setDisc = (b, v) => { b.disc = (v + riseC(b)) / 100; };
  const discC = (b, k = kind) => roundD(b, cents(b.disc), k);
  const dueC = (b, k = kind) => taxedC(b, k) - discC(b, k);
  // رصيد السطر: صلاحيته المختارة أو كل الصلاحيات. لو الفاتورة اتبعتت (b): ناقص اللي باقي سطور نفس الصنف فيها واخدينه
  // (نفس الصلاحية لو السطر ليه صلاحية، وإلا كل السطور التانية بتاعة الصنف)، عشان سطرين لنفس الصنف مايعدّوش الرصيد.
  // السطور اللي قبله بس: الأول بياخد الأول، فلو الرصيد 1 والصنف على سطرين، التاني بس اللي ناقص (زي فارما فلاي: السؤال في المسحة التانية)
  const before = (l, b) => { const i = b.lines.indexOf(l); return i < 0 ? b.lines : b.lines.slice(0, i); };
  const usedByOthers = (l, b) => (!b ? 0 : before(l, b).reduce((s, o) => s + (o !== l && o.id === l.id && o.track && !o.noStock && (!l.batch || o.batch === l.batch) ? need(o) : 0), 0));
  const usedAny = (l, b) => b.lines.reduce((s, o) => s + (o !== l && o.id === l.id && o.track && !o.noStock ? need(o) : 0), 0);   // كل سطور الصنف التانية، أي صلاحية
  const avail = (l, b) => Math.max(0, (l.batch ? (l.batches.find((x) => x.id === l.batch) || { q: 0 }).q : l.batches.reduce((s, x) => s + x.q, 0)) - usedByOthers(l, b));
  const over = (l, b) => kind === 'sale' && l.track && !l.noStock && need(l) > avail(l, b);
  // «الموجود» في سؤال الكمية: لو الصلاحية المختارة قليلة وفيه من غيرها، الاتنين يتقالوا (كان بيقول 1 والصنف عليه 119)
  const haveText = (l, b) => {
    const all = l.batches.reduce((s, x) => s + x.q, 0), q = (u) => qtyText(u, l.parts, l.unit);
    return l.batch && l.x && all > avail(l, b) ? 'الموجود من ' + mmyy(l.x) + ': ' + q(avail(l, b)) + '، ومن كل الصلاحيات: ' + q(all) : 'الموجود ' + q(avail(l, b));
  };

  // ------------------------------------------------------------------ الفواتير المفتوحة
  // cust = العميل الآجل (R)، ccust = العميل النقدي (اتختار في «مبيعات نقدية» أو بالاسكانر على كارته): { id, code, name, disc }
  const newBill = () => ({ uuid: uuid(), lines: [], disc: 0, cust: null, ccust: null, sub: null, note: '', rx: null });
  const user = () => (ui && ui.session && ui.session.username) || '';
  const lsKey = () => 'agza.bills.' + user();
  function loadBooks() {
    let b = null;
    try { b = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) { b = null; }
    const ok = (x) => (x && Array.isArray(x.bills) && x.bills.length ? { bills: x.bills, cur: clamp(Number(x.cur) || 0, 0, x.bills.length - 1) } : { bills: [newBill()], cur: 0 });
    booksUser = user();
    return { sale: ok(b && b.sale), return: ok(b && b.return) };
  }
  // المبيعات والمرتجعات شباكين مفتوحين مع بعض (2026-12-21)، كل واحد بنسخته من الملف ده وبفواتيره (books[kind])، والاتنين في نفس الخانة
  // على الجهاز: كل شباك بيكتب فواتيره هو بس، وفواتير التاني بتتقري من الجهاز وقت الحاجة ومابيتكتبش فوقها
  const OTHER = { sale: 'return', return: 'sale' };
  function keep() {
    try {
      const all = loadBooks();
      all[kind] = books[kind];
      books = all;
      localStorage.setItem(lsKey(), JSON.stringify(books));
    } catch (e) { /* مفيش تخزين: الفاتورة على الشاشة بس */ }
  }
  const book = () => books[kind];
  const bill = () => { const k = book(); k.cur = clamp(k.cur, 0, k.bills.length - 1); return k.bills[k.cur]; };
  const chosen = () => { const n = bill().lines.length; return !n ? -1 : sel < 0 || sel >= n ? n - 1 : sel; };
  // أي تغيير في السطور بيشيل الخصم (زي السيستم): الخصم اتحسب على فاتورة تانية
  // tb = الفاتورة اللي السطر اتغيّر فيها (لو مش هي اللي قدامه دلوقتي): الخصم بيتشال منها هي مش من اللي قدامه
  function changed(keepDisc, tb) {
    const b = tb || bill();
    if (!keepDisc && b.disc) { b.disc = 0; if (b === bill()) flash('الخصم اتشال: دوس F2 تاني لو عاوزه', true); }
    keep();
    render();
  }
  // الفاتورة بتتحفظ دلوقتي، أو صنف لسه بينزل: مفيش تغيير في الفواتير ولا السطور لحد ما يخلص (اللمسة بتروح للفاتورة اللي بتتحفظ وتتشال معاها)
  function holdOn() {
    if (saving) { flash('استنى، الفاتورة بتتحفظ', true); return true; }
    if (adding) { flash('لحظة: الصنف لسه بينزل، جرّب تاني', true); return true; }
    return false;
  }
  // فاتورة اتبعتت للدفتر ومارجعش رد (النت قطع): ممكن تكون اتحفظت، فمفيش تعديل فيها غير «حفظ» تاني بنفس اللي اتبعت (نفس الرقم المميّز، فمابتتسجلش مرتين)
  const sentOpt = new WeakMap();
  function locked(b) {
    b = b || bill();
    if (!b.sent) return false;
    flash('الفاتورة اتبعتت للدفتر ومارجعش رد: دوس C تاني الأول عشان نتأكد إنها اتسجلت (مابتتسجلش مرتين)', true);
    return true;
  }
  // دوسة C أو R على فاتورة مستنية الرد: بتتبعت تاني بنفس اللي اتبعت من غير شباكات
  // بعد ما الصفحة تتفتح تاني (الـWeakMap بيضيع): اللي اتبعت محفوظ مع الفاتورة نفسها من غير الرقم السري (sentAs)
  function resend() {
    const b = bill(), o = sentOpt.get(b) || b.sentAs;
    if (!b.sent || !o) return false;
    save(o);
    return true;
  }
  // الفواتير الفاضية اللي مش قدامه بتتشال
  function prune() {
    const bk = book(), cur = bk.bills[bk.cur];
    bk.bills = bk.bills.filter((x) => x === cur || x.lines.length || x.cust || x.ccust || x.note);
    bk.cur = Math.max(0, bk.bills.indexOf(cur));
  }
  // Ctrl+S على شاشة البيع نفسها: الفاتورة المفتوحة اللي بعدها (1 ← 2 ← 3 ← 1)، وعلى الأخيرة وفيها حاجة: فاتورة جديدة.
  // وصلوا لأقصى عدد وكلهم مليانين: بيلف ويرجع للأولى (طلبه 2026-12-23، كان بيقف على التالتة برسالة «أقصى عدد»)
  function nextBill() {
    if (holdOn()) return;
    const bk = book();
    if (bk.cur < bk.bills.length - 1) bk.cur += 1;
    else if (bill().lines.length && bk.bills.length < MAX[kind]) { bk.bills.push(newBill()); bk.cur = bk.bills.length - 1; }
    else if (bk.bills.length > 1) bk.cur = 0;
    else { home(); return; }
    prune(); sel = -1; keep(); render(); home();
  }
  // «New Sales» و«Returns» على شاشة فارما فلاي (Alt+N / Alt+R): فاتورة مبيعات فاضية أو مرتجع فاضي، من البيع أو من المرتجع.
  // لمستنا: لو فيه فاتورة فاضية مفتوحة بيروح لها بدل ما يفتح واحدة زيادة
  function fresh(want) {
    if (pops.length || holdOn()) return;
    if (want !== kind) { goOther(want, true); return; }
    const bk = books[want];
    if (filled(bk.bills[bk.cur] || newBill())) {
      const empty = bk.bills.findIndex((x) => !filled(x));
      if (empty >= 0) bk.cur = empty;
      else if (bk.bills.length >= MAX[want]) { flash((want === 'return' ? 'أقصى عدد مرتجعات مفتوحة ' : 'أقصى عدد فواتير مبيعات مفتوحة ') + MAX[want] + ': احفظ أو الغي واحدة', true); return; }
      else { bk.bills.push(newBill()); bk.cur = bk.bills.length - 1; }
    }
    prune(); sel = -1; keep(); render(); home();
  }
  // الشباك التاني (Ctrl+S / Ctrl+R): بييجي قدام بفواتيره. blank = وعلى فاتورة فاضية (Alt+N / Alt+R)
  function goOther(want, blank) {
    if (pops.length || holdOn()) return;
    window.AgzaNewBill = blank ? want : '';
    if (ui.show(want === 'return' ? 'returns' : 'sales')) return;
    window.AgzaNewBill = '';
    flash(want === 'return' ? 'غير مسموح لك اجراء مرتجعات' : 'غير مسموح لك اجراء مبيعات', true);
  }
  function blankAsked() { if (window.AgzaNewBill === kind) { window.AgzaNewBill = ''; fresh(kind); } }
  function stepBill(n) {
    const bk = book();
    if (bk.bills.length < 2 || holdOn()) return;
    bk.cur = (bk.cur + n + bk.bills.length) % bk.bills.length;
    prune(); sel = -1; keep(); render(); home();
  }

  // ------------------------------------------------------------------ كل فاتورة شباك (على الكمبيوتر)
  // الفاتورة اللي شغال فيها هي الشاشة الحقيقية، وكل فاتورة تانية من نوعها فيها حاجة شباك للعرض بس جنبها: أصنافها وإجماليها.
  // كل الشبابيك بنفس حجم الشاشة الأساسية ومكانها (طلبه 2026-12-15؛ كانت متدرّجة وأصغر)، والتانيين وراها: PgDn / PgUp بيتنقل بينهم.
  // مكان كل شباك برقمه (مبيعات 0-2، مرتجع 3-4)، وبيتسحب من عنوانه ومكانه بيتفتكر، ودوسة على الجزء الباين منه تخليه هو الشغّال.
  const SLOT0 = { sale: 0, return: MAX.sale };
  const filled = (b) => b.lines.length > 0 || !!b.cust || !!b.ccust || !!b.note;
  let ghostSig = '', layoutKey = '', recent = [];
  function others() {
    const out = [];
    book().bills.forEach((b, i) => { if (i !== book().cur && filled(b)) out.push({ k: kind, i: i, b: b }); });
    // اللي سابه آخر واحد فوق التانيين
    return out.sort((a, b) => recent.indexOf(a.k + a.i) - recent.indexOf(b.k + b.i));
  }
  function ghostHtml(g) {
    const ret = g.k === 'return', b = g.b;
    const rows = b.lines.map((l, i) => '<tr><td>' + (i + 1) + '</td><td dir="ltr">' + esc(l.id) + '</td><td class="sa-name"><span dir="auto">' + esc(l.name) + '</span></td><td>' + esc(l.packs || 0) +
      '</td><td>' + esc(l.parts > 1 ? (l.units || 0) : 0) + '</td><td dir="ltr">' + n3(cents(l.price)) + '</td><td dir="ltr">' + n3(lineCents(l, g.k)) + '</td></tr>').join('');
    const info = ['<span>' + (ret ? 'مرتجع ' : 'فاتورة ') + (g.i + 1) + ' من ' + books[g.k].bills.length + '</span>'];
    if (b.cust) info.push('<span>آجل: <b>' + esc(b.cust.name) + '</b></span>');
    if (b.ccust) info.push('<span>عميل نقدي: <b>' + esc(b.ccust.name) + '</b></span>');
    if (b.note) info.push('<span>فيها مذكرة</span>');
    const due = dueC(b, g.k), name = (ret ? 'تسجيل مرتجعات · مرتجع ' : 'تسجيل مبيعات · فاتورة ') + (g.i + 1);
    return '<section class="sa-g' + (ret ? ' ret' : '') + '" data-k="' + g.k + '" data-b="' + g.i + '" data-pos="bill-' + g.k + g.i + '" style="--i:' + (SLOT0[g.k] + g.i) + '" aria-label="' + esc(name) + '">' +
      '<div class="ag-win-bar"><b>' + esc(name) + '</b></div><div class="sa-g-body">' +
      '<div class="sa-head"><h2 class="sa-h">' + (ret ? 'مرتجعات' : 'مبيعات') + '</h2><span class="sa-title">' + (ret ? 'تسجيل المرتجعات' : 'تسجيل المبيعات') + '</span><span class="sa-bill">' + info.join('<i>·</i>') + '</span></div>' +
      '<div class="sa-grid"><table dir="ltr"><colgroup><col class="c-n"><col class="c-code"><col><col class="c-q"><col class="c-q"><col class="c-p"><col class="c-t"></colgroup>' +
        '<thead><tr><th>م</th><th>الكود</th><th>اسم الصنف</th><th>الكمية</th><th>أجزاء</th><th>سعر البيع</th><th>المجموع</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="sa-g-foot"><span>دوس على الشباك عشان تشتغل فيه</span><div class="sa-total"><small>' + (ret ? 'إجمالي المرتجع' : 'الإجمالي') + '</small><strong dir="ltr">' + n2(due) + '</strong></div></div>' +
      '</div></section>';
  }
  // «كبر حجم المبلغ فى فاتورة المبيعات قد ما تقدر» (طلبه 2026-12-14): على الكمبيوتر الرقم بياخد أكبر مقاس يدخل في لوح الإجمالي
  // (العرض والطول)، فالرقم القصير بيبقى ضخم والطويل بيصغر لحد ما يدخل. الموبايل زي ما هو (looks.css)
  const BIG = window.matchMedia ? window.matchMedia('(min-width: 900px) and (min-height: 560px)') : null;
  let fitAt = '';
  function fitTotal() {
    const live = ui && ui.win && ui.win(), box = live && live.querySelector('.sa-sum .sa-total'), s = box && box.querySelector('strong');
    if (!s) return;
    const on = BIG && BIG.matches && box.clientHeight > 0;
    if (!on) { s.style.removeProperty('--tot-fs'); fitAt = ''; return; }
    const key = s.textContent + '|' + box.clientWidth + 'x' + box.clientHeight + '|' + (box.querySelector('.sa-sub') || {}).textContent;
    if (key === fitAt) return;
    fitAt = key;
    // الرقم في نص صفه (بين «الإجمالي» وسطر الخصم): بيدخل لو مابيطلعش برّه عرضه ولا فوق «الإجمالي» ولا تحت آخر اللوح
    const sm = box.querySelector('small'), sb = box.querySelector('.sa-sub'), cs = getComputedStyle(box);
    const fits = (px) => {
      s.style.setProperty('--tot-fs', px + 'px');
      const r = s.getBoundingClientRect(), b = box.getBoundingClientRect();
      const top = sm && sm.offsetHeight ? sm.getBoundingClientRect().bottom : b.top + parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth);
      const bottom = sb && sb.offsetHeight ? sb.getBoundingClientRect().top : b.bottom - parseFloat(cs.paddingBottom) - parseFloat(cs.borderBottomWidth);
      return s.scrollWidth <= s.clientWidth + 1 && r.top >= top - 1 && r.bottom <= bottom + 1;
    };
    let lo = 30, hi = 140;
    if (!fits(lo)) return;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (fits(m)) lo = m; else hi = m; }
    // «صغره شويه» (طلبه 2026-12-16): حوالي 72% من أكبر مقاس يدخل (كان حوالي 89 على 1366، بقى حوالي 64)
    s.style.setProperty('--tot-fs', Math.max(30, Math.round(lo * 0.72)) + 'px');
  }
  window.addEventListener('resize', () => { fitAt = ''; fitTotal(); });
  // الخط «ريدكس» (2026-12-15) بيتحمّل بعد أول رسمة: المقاس يتحسب تاني بالخط الحقيقي
  // ready لوحده ممكن يكون خلص قبل ما الخط يبدأ يتحمّل (لو البيع اتفتح بدري): loadingdone بتيجي مع كل خط بيخلص تحميل
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fitAt = ''; fitTotal(); });
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { fitAt = ''; fitTotal(); });
  function layout() {
    const live = ui.win(), wins = live && live.parentNode;
    if (!wins) return;
    const me = kind + book().cur;
    if (recent[recent.length - 1] !== me) recent = recent.filter((x) => x !== me).concat(me);
    const oth = drawn ? [] : others(), multi = oth.length > 0, pos = multi ? 'bill-' + me : '';
    wins.classList.toggle('ag-multi', multi);
    live.style.setProperty('--i', String(SLOT0[kind] + book().cur));
    const bar = live.querySelector('.ag-win-bar b');
    if (bar) bar.textContent = (kind === 'return' ? 'تسجيل مرتجعات' : 'تسجيل مبيعات') + (multi ? (kind === 'return' ? ' · مرتجع ' : ' · فاتورة ') + (book().cur + 1) : '');
    const key = multi + '|' + pos;
    if (key !== layoutKey) {
      layoutKey = key;
      if (pos) live.setAttribute('data-pos', pos); else live.removeAttribute('data-pos');
      ui.place(live);
    }
    const html = oth.map(ghostHtml).join('');
    if (html === ghostSig) return;
    ghostSig = html;
    Array.prototype.forEach.call(wins.querySelectorAll('.sa-g'), (g) => g.remove());
    wins.insertAdjacentHTML('beforeend', html);
    Array.prototype.forEach.call(wins.querySelectorAll('.sa-g'), (g) => {
      g.agOff = live.agOff;   // الشباك متزحزح عن شباك تاني: فواتيره وراه بالظبط
      ui.drag(g, (far) => { g.agMoved = far; });
      g.addEventListener('click', () => {
        if (g.agMoved) { g.agMoved = false; return; }   // سحب من العنوان، مش دوسة
        press(Number(g.getAttribute('data-b')));
      });
      const grid = g.querySelector('.sa-grid');
      if (grid) grid.scrollTop = grid.scrollHeight;
    });
  }
  function press(i) {
    if (pops.length || saving || adding) return;   // شباك صغير مفتوح (فلوسه بتاعة الفاتورة دي) أو صنف لسه بينزل: الفواتير التانية تستنى
    book().cur = i; prune(); sel = -1; keep(); render(); home();
  }

  // ------------------------------------------------------------------ الشاشة
  const isMine = () => { const w = ui && ui.win(); return !!w && w.isConnected && (w.getAttribute('data-kind') === 'sales' || w.getAttribute('data-kind') === 'returns'); };
  const $q = (s) => { const b = ui.body(); return b ? b.querySelector(s) : null; };
  const codeBox = () => $q('#saCode');
  // ترتيب شاشة فارما فلاي (طلبه 2026-12-08: «هيئة الفاتورة بتاعت البيع»، «من الشمال لليمين»): «مبيعات» فوق على الشمال، الجدول من الشمال
  // لليمين (م على الشمال والمجموع على اليمين)، وتحته شريط + − * /، وتحت على الشمال مربع الصنف و«انهاء» و«خيارات»، وعلى اليمين ضريبة القيمة
  // المضافة والإجمالي الكبير، وآخر سطر المفاتيح من الشمال: C R S M F2 Shift+X
  // «عصري» (طلبه 2026-12-22، modern.css): نفس الشاشة ونفس المفاتيح والأسئلة، بترتيب تاني: الأصناف سطور واسعة، وخانة الكود كبيرة تحت،
  // والحساب والصنف المختار في عمود على الشمال. الجدول من الشمال لليمين زي كل جداول الأصناف. الموبايل بترتيبه العادي في الشكلين
  const md = () => !!(window.AgzaApp && window.AgzaApp.fixed && window.AgzaApp.fixed());
  let drawn = false;   // الشاشة مرسومة بترتيب «عصري»؟
  // راس الجدول وسطر الصنف واحد في الشكلين (طلبه 2026-12-22: «فيه حاجات مبتظهرش فى العصرى اختصارات و عواميد زى الضريبه»):
  // عمود جديد هنا بيظهر في «كلاسيك» و«عصري» مع بعض. «عصري» بيزوّد − و+ حوالين العدد و«الموجود» تحت الاسم (كلامهم من modern.css)
  const HEAD = '<colgroup><col class="c-n"><col class="c-code"><col><col class="c-q"><col class="c-q"><col class="c-p"><col class="c-d"><col class="c-x"><col class="c-d"><col class="c-t"></colgroup>' +
    '<thead><tr><th>م</th><th>الكود</th><th>اسم الصنف</th><th>الكمية</th><th>أجزاء</th><th>سعر البيع</th><th>خصم</th><th>الصلاحية</th><th class="sa-x">Vat</th><th>المجموع</th></tr></thead>';
  const ic = (n) => '<svg class="md-ic" aria-hidden="true"><use href="#md-' + n + '"/></svg>';
  function htmlM() {
    const k = (key, label, title, cls) => '<button type="button" data-key="' + key + '"' + (cls ? ' class="' + cls + '"' : '') + '><span>' + title + '</span><kbd dir="ltr">' + label + '</kbd></button>';
    return '<div class="sa sa-md">' +
      '<div class="md-main"><div class="sa-head md-head"><h2 class="sa-h"></h2><span class="sa-title"></span><div class="md-bills"></div><span class="sa-bill"></span>' +
          '<div class="md-tools">' + k('F2', 'F2', 'خصم') + k('SF2', 'Shift+F2', 'خصم صنف') + k('M', 'M', 'مذكرة') + k('X', 'Shift+X', 'إلغاء العملية', 'bad') + '</div></div>' +
        '<div class="sa-grid"><table dir="ltr">' + HEAD + '<tbody class="sa-rows"></tbody></table>' +
          '<div class="md-empty">' + ic('cart') + '<b></b><span>امسح الباركود، أو اكتب الكود أو أول حروف من الاسم في الخانة اللي تحت</span></div></div>' +
        '<p class="sa-msg" role="status"></p>' +
        '<div class="md-entry">' + ic('search') + '<input id="saCode" type="text" dir="auto" autocomplete="off" spellcheck="false" aria-label="الكود" placeholder="اكتب الكود أو الباركود أو اسم الصنف…">' +
          '<button type="button" class="md-round" data-say="item" aria-label="قول اسم الصنف" title="قول اسم الصنف">' + ic('mic') + '</button>' +
          '<button type="button" class="md-round go" data-go aria-label="نزّل الصنف" title="نزّل الصنف (Enter)">' + ic('enter') + '</button></div>' +
        '<div class="md-keys">' + k('plus', '+', 'بيع بالوحدات') + k('minus', '−', 'حذف صنف') + k('star', '*', 'أصناف سريعة البيع') + k('slash', '/', 'مبيعات غير مكودة') + '</div></div>' +
      '<aside class="md-acc"><div class="md-card md-tot"><div class="md-cust"><span>العميل</span><b class="md-pill" dir="auto"></b></div>' +
          '<dl><dt>عدد الأصناف</dt><dd data-m="n"></dd><dt>قبل الخصم</dt><dd data-m="g" dir="ltr"></dd><dt data-m="dl">الخصم</dt><dd data-m="d" dir="ltr"></dd></dl>' +
          '<div class="sa-vat"><span>ضريبة القيمة المضافة</span><output dir="ltr">0.00</output></div>' +
          '<div class="sa-total"><small></small><strong dir="ltr">0.00</strong><span class="sa-sub"></span></div>' +
          '<div class="md-pay">' + k('C', 'C', '<span class="sa-cash">مبيعات نقدية</span>') + k('R', 'R', '<span class="sa-credit">مبيعات آجلة</span>') + k('H', 'H', 'توصيل طلبات') + '</div>' +
          '<button type="button" class="md-end" data-end><span></span></button>' +
          '<div class="md-more">' + k('S', 'S', 'حفظ') + '<button type="button" data-opts><span>خيارات</span></button>' +
            '<button type="button" class="md-use md-sale" data-use><span>استخدام الأدوية</span><kbd dir="ltr">Ctrl+L</kbd></button></div></div>' +
        '<div class="md-card md-item"><small class="md-it">الصنف اللي واقف عليه</small><div class="sa-info"></div></div></aside>' +
      '<div class="sa-pops"></div></div>';
  }
  // الشكل اتغيّر (أو الشاشة ضاقت) والبيع مفتوح: يترسم بالترتيب الجديد، والفواتير زي ما هي (في books). شباك صغير مفتوح أو حفظ شغال: لما يخلص
  function redress() {
    if (!ui || !isMine() || drawn === md() || pops.length || saving || adding) return false;
    ui.body().innerHTML = html();
    fitAt = ''; ghostSig = ''; layoutKey = '';
    return true;
  }
  // − و+ حوالين العدد في «عصري» (نفس أسئلة «بيع بالوحدات»: زيادة عن الموجود بتسأل). السطر الأجزاء بس: بيزوّدوا وينقّصوا الأجزاء
  const stepper = (n, least) => '<span class="md-q" dir="ltr"><button type="button" tabindex="-1" data-step="-1" aria-label="قلّل واحدة"' + (least ? ' disabled' : '') + '></button><b>' + esc(n) + '</b><button type="button" tabindex="-1" data-step="1" aria-label="زوّد واحدة"></button></span>';
  function lineRow(l, i, ci, b) {
    const only = drawn && l.parts > 1 && !l.packs && l.units > 0;
    return '<tr data-i="' + i + '" class="' + (i === ci ? 'on' : '') + (over(l, b) ? ' over' : '') + '"><td>' + (i + 1) + '</td><td dir="ltr">' + esc(l.id) + '</td>' +
      '<td class="sa-name">' + M.pic(l.noStock ? 0 : l.id) + '<span dir="auto">' + esc(l.name) + '</span>' + (l.ar && l.ar !== l.name ? '<small dir="auto">' + esc(l.ar) + '</small>' : '') +
        (drawn && l.track && !l.noStock ? '<small class="md-u" data-have="الموجود ' + esc(qtyText(l.onhand, l.parts, l.unit)) + '"></small>' : '') +
        (l.serial ? '<small class="sa-sn" dir="ltr">S/N ' + esc(l.serial) + '</small>' : l.sn && kind === 'sale' ? '<small class="sa-sn sa-snmiss">من غير رقم متسلسل (N)</small>' : '') + '</td>' +
      '<td>' + (drawn && !only ? stepper(l.packs || 0, (l.packs || 0) <= 1) : esc(l.packs || 0)) + '</td><td' + (drawn && l.parts > 1 && l.unit ? ' title="' + esc(l.unit) + '"' : '') + '>' + (only ? stepper(l.units, l.units <= 1) : esc(l.parts > 1 ? (l.units || 0) : 0)) + '</td><td dir="ltr"' + (l.vp || l.pass ? ' class="sa-vp" data-c="p" title="دوسة = سعر بيع جديد"' : '') + '>' + n3(cents(l.price)) + '</td>' +
      (handOf(l) ? '<td class="sa-hand" dir="ltr" data-c="d" title="خصم على الصنف (Shift+F2)">' + esc(handOf(l)) + '%</td>'
        : offOf(l) ? '<td class="sa-off" dir="ltr" data-c="d" title="' + esc(l.offName) + '">' + esc(offOf(l)) + '%</td>' : '<td dir="ltr" data-c="d">0</td>') + '<td dir="ltr" data-c="x"' + (soonX(l) ? ' class="sa-soon" title="صلاحية قريبة: 3 شهور أو أقل"' : '') + '>' + xCell(l) + '</td><td class="sa-x" dir="ltr"' + (vatCents(l) ? ' title="ضريبة ' + esc(l.vat) + '%"' : '') + '>' + (vatCents(l) ? n3(vatCents(l)) : '0') + '</td><td dir="ltr">' + n3(lineCents(l)) + '</td></tr>';
  }
  function drawM(b) {
    const ret = kind === 'return', bk = book(), g = taxedC(b), d = discC(b), set = (k, v) => { const e = $q('[data-m="' + k + '"]'); if (e) e.textContent = v; };
    $q('.sa-md').classList.toggle('none', !b.lines.length);
    $q('.md-empty b').textContent = ret ? 'المرتجع فاضي' : 'الفاتورة فاضية';
    $q('.md-bills').innerHTML = bk.bills.map((x, i) => '<button type="button" class="md-bill' + (i === bk.cur ? ' on' : '') + '" data-bill="' + i + '"' + (i === bk.cur ? ' aria-current="true"' : '') + '>' + (ret ? 'مرتجع ' : 'فاتورة ') + (i + 1) +
      (x.lines.length ? ' <u>' + x.lines.length + '</u>' : '') + '</button>').join('') +
      (bk.bills.length < MAX[kind] && b.lines.length ? '<button type="button" class="md-bill add" data-bill="new" title="' + (ret ? 'مرتجع جديد (Alt+R)' : 'فاتورة جديدة (Alt+N)') + '" aria-label="جديدة">+</button>' : '');
    $q('.md-pill').textContent = b.cust ? b.cust.name + ' (آجل)' : b.ccust ? b.ccust.name : 'نقدي';
    set('n', String(b.lines.length)); set('g', n2(g)); set('dl', d < 0 ? 'زيادة' : 'الخصم'); set('d', n2(Math.abs(d)));
    $q('.md-end span').textContent = ret ? 'انهاء المرتجع' : 'انهاء البيع';
  }
  // − و+ على السطر: علبة (أو جزء لو السطر أجزاء بس)
  function step(i, n) {
    const b = bill(), l = b.lines[i];
    if (!l || holdOn() || locked(b)) return;
    sel = i;
    if (l.hasX && l.parts === 1 && !isBoss()) { render(); flash('هذا الصنف له تاريخ للصلاحية وموجود بالعبوة جزء واحد فلا يجوذ تغيير كميته لغير المشرفين', true); return; }
    let packs = l.packs || 0, units = l.parts > 1 ? l.units || 0 : 0;
    if (l.parts > 1 && !packs && units) { units += n; if (units >= l.parts) { packs = 1; units = 0; } } else packs += n;
    if (packs < 0 || units < 0 || (!packs && !units)) return;
    const want = packs * l.parts + units, apply = () => { l.packs = packs; l.units = units; changed(); };
    if (kind === 'sale' && l.track && !l.noStock && want > need(l) && want > avail(l, b)) {
      if (!can('sell_zero_stock')) { render(); flash(NOT.sell_zero_stock, true); return; }
      ask('الكمية المدخلة غير مسجلة (' + haveText(l, b) + '). تكمل؟', apply);
      return;
    }
    apply();
  }
  function html() {
    drawn = md();
    if (drawn) return htmlM();
    const k = (key, label, title) => '<button type="button" data-key="' + key + '"><kbd dir="ltr">' + label + '</kbd><span>' + title + '</span></button>';
    return '<div class="sa sa-pos">' +
      '<div class="sa-head"><h2 class="sa-h"></h2><span class="sa-live">شغّالة دلوقتي</span><span class="sa-title"></span><span class="sa-bill"></span></div>' +
      '<div class="sa-grid"><table dir="ltr">' +
        HEAD + '<tbody class="sa-rows"></tbody>' +
        '<tbody class="sa-entry"><tr><td class="sa-n"></td><td class="sa-cell" colspan="2"><div class="mic-row"><input id="saCode" type="text" dir="ltr" autocomplete="off" spellcheck="false" aria-label="الكود" placeholder="الكود أو الباركود أو الاسم + Enter"><button type="button" class="vo-mic" data-say="item" aria-label="قول اسم الصنف" title="قول اسم الصنف">🎤</button></div></td><td colspan="7"></td></tr></tbody>' +
      '</table></div>' +
      '<p class="sa-msg" role="status"></p>' +
      '<div class="sa-hints">' + k('plus', '+', 'بيع بالوحدات') + k('minus', '−', 'حذف صنف') + k('star', '*', 'أصناف سريعة البيع') + k('slash', '/', 'مبيعات غير مكودة') + '</div>' +
      '<div class="sa-under"><div class="sa-lead"><div class="sa-info"></div>' +
          // «مبيعات جديدة» و«مرتجعات» اتشالوا من هنا (طلبه 2026-12-15: «فاتحلى زراير مبيعات و مرتجعات ليه … و احنا عندنا اختصار»): Alt+N / Alt+R
          '<div class="sa-btns"><button type="button" class="it-btn it-soft" data-end>انهاء</button><button type="button" class="it-btn it-soft" data-opts>خيارات</button>' +
            '<button type="button" class="it-btn it-soft" data-use>استخدام الأدوية <kbd dir="ltr">Ctrl+L</kbd></button></div></div>' +
        '<div class="sa-sum"><div class="sa-vat"><span>ضريبة القيمة المضافة</span><output dir="ltr">0.00</output></div>' +
          '<div class="sa-total"><small></small><strong dir="ltr">0.00</strong><span class="sa-sub"></span></div></div></div>' +
      '<div class="sa-keys">' + k('C', 'C', '<span class="sa-cash">مبيعات نقدية</span>') + k('R', 'R', '<span class="sa-credit">مبيعات آجلة</span>') + k('H', 'H', '<span class="sa-hdk">توصيل طلبات</span>') + k('S', 'S', 'حفظ') +
        k('M', 'M', 'مذكرة') + k('F2', 'F2', 'خصم') + k('SF2', 'Shift+F2', 'خصم صنف') + k('X', 'Shift+X', 'إلغاء العملية') + '</div>' +
      '<div class="sa-pops"></div></div>';
  }
  function open(k) {
    kind = k;
    if (!books || booksUser !== user()) {
      books = loadBooks();
      // الفواتير اللي فضلت مفتوحة من قبل: أسعارها وموجودها من الدفتر دلوقتي
      book().bills.forEach((b) => {
        if (b.lines.length && !b.sent) refresh(b).then((n) => { if (n) { keep(); render(); flash('أسعار في فاتورة مفتوحة اتحدّثت من الدفتر', true); } });
      });
    }
    pops = []; sel = -1; ghostSig = ''; layoutKey = '';
    receiptInfo(true).then(() => { if (isMine()) render(); });   // التقريب بيوصل بعد الفتح: الإجمالي يترسم مقرّب من غير ما يستنى تغيير
    ui.openWindow(k === 'return' ? 'تسجيل مرتجعات' : 'تسجيل مبيعات', html(), k === 'return' ? 'returns' : 'sales');
    ui.onFront = blankAsked;
    const body = ui.body();
    body.addEventListener('click', onClick);
    body.addEventListener('dblclick', onDbl);
    body.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches('input[inputmode]')) e.target.select(); });   // الرقم يتعلّم كله والكتابة تبدّله
    render();
    home();
    if (k === 'return' && ui.session && ui.session.role === 'cashier') receiptInfo().then((r) => { if (kind === 'return' && !(r && r.cashier_returns)) flash('المرتجع للصيدلي أو المدير أو المالك: الكاشير مايسجلش مرتجع', true); });
    if (k === 'sale' && window.AgzaSaleFrom) { const f = window.AgzaSaleFrom; window.AgzaSaleFrom = null; fromQuote(f); }
    // «مرتجعات» من «مبيعات الجملة»: الفاتورة نفسها تفتح على طول (زي «بحث عن مستند» ← «تحميل»)
    if (k === 'return' && window.AgzaReturnDoc) { const d = window.AgzaReturnDoc; window.AgzaReturnDoc = null; openDoc(d.sale_id); }
    blankAsked();
  }
  // «تحويل الى فاتورة بيع» من «عرض أسعار» (زي فارما فلاي): أصناف العرض بكمياتها بتنزل فاتورة جديدة، بأسعار النهارده (السعر المتغيّر = سعر العرض)،
  // والمذكرة = رقم العرض واسم العميل. الرصيد والصلاحية زي أي فاتورة: السطر اللي أكتر من الموجود بيبان، والصلاحية الأقرب لو ماتختارتش.
  // خصم العرض مابيتنقلش (أي تغيير في السطور بيشيل الخصم هنا أصلًا): F2 لو عاوزه
  async function fromQuote(f) {
    const bk = book();
    if (filled(bill())) {
      if (bk.bills.length >= MAX.sale) { flash('أقصى عدد فواتير مبيعات مفتوحة ' + MAX.sale + ': احفظ أو الغي واحدة وحوّل العرض تاني', true); return; }
      bk.bills.push(newBill()); bk.cur = bk.bills.length - 1;
    }
    const b = bill();
    b.note = String(f.note || '').slice(0, 300);
    let miss = 0;
    for (const q of f.lines || []) {
      let it = null;
      try { it = await fetchItem(String(q.id)); } catch (e) { if (e.message === '401') return; }
      if (!it || !it.active) { miss += 1; continue; }
      const l = lineOf(it);
      l.packs = Number(q.packs) || 0;
      l.units = l.parts > 1 ? Number(q.units) || 0 : 0;
      if ((l.vp || l.pass) && q.price != null) l.price = Number(q.price);
      b.lines.push(l);
    }
    // نفس أسئلة نزول الصنف (afterAdd): اللي مش مسموحله يبيع من غير رصيد، سطر الصنف اللي أكتر من الموجود بيطلع؛ والمحظور بيعه بيتسأل عليه
    let short = 0;
    if (!can('sell_zero_stock')) {
      b.lines.slice().forEach((l) => { if (l.track && !l.noStock && avail(l, b) < need(l)) { b.lines.splice(b.lines.indexOf(l), 1); short += 1; } });
    }
    sel = -1; keep(); render(); home();
    const banned = b.lines.filter((l) => l.blocked);
    if (banned.length) {
      ask('تم حظر بيع هذا الصنف: ' + banned.map((l) => l.name).join('، ') + '. هل انت متأكد من بيعه؟',
        () => { banned.forEach((l) => { l.blockOk = true; }); keep(); },
        () => { banned.forEach((l) => { const i = b.lines.indexOf(l); if (i >= 0) b.lines.splice(i, 1); }); keep(); render(); home(); });
    }
    const sns = b.lines.filter((l) => l.sn && !l.serial).length;
    // رقم العرض إنجليزي: معزول في آخر الجملة عشان مايلخبطش ترتيب الكلام
    flash('اتنقل ' + b.lines.length + ' صنف من ' + f.from + (miss ? ' — ' + miss + ' صنف ملغى أو مش موجود ماتنقلش' : '') +
      (f.disc ? ' — خصم العرض ماتنقلش: F2 لو عاوزه' : '') + (short ? ' — ' + short + ' صنف أكتر من الرصيد ماتنقلش: ' + NOT.sell_zero_stock : '') +
      (sns ? ' — ' + sns + ' صنف محتاج رقم مسلسل: N' : ''), !!miss || !!f.disc || !!short || !!sns);
  }
  function xCell(l) {
    if (kind === 'return') return l.rx ? '<button type="button" class="sa-link" data-x>' + mmyy(l.rx) + '</button>' : l.hasX && !l.noStock ? '<button type="button" class="sa-link" data-x>؟</button>' : '';
    if (l.noStock || !l.track) return '';
    const many = l.batches.length > 1;
    if (l.x) return many ? '<button type="button" class="sa-link" data-x>' + mmyy(l.x) + '</button>' : mmyy(l.x);
    // صلاحية اتختارت ومالهاش تاريخ والصنف ليه تواريخ: «؟» زي كاشير السيستم
    if (l.batch && l.batches.some((x) => x.x)) return many ? '<button type="button" class="sa-link" data-x>؟</button>' : '؟';
    return many ? '<button type="button" class="sa-link" data-x>الأقرب</button>' : '';
  }
  // الصلاحية القريبة (3 شهور أو أقل) بلون في خانتها، زي كاشير السيستم
  const expiring = (x) => { const now = new Date(); return (Number(String(x).slice(0, 4)) - now.getFullYear()) * 12 + Number(String(x).slice(5, 7)) - 1 - now.getMonth() <= 3; };
  const soonX = (l) => kind === 'sale' && !l.noStock && l.track && (l.x ? expiring(l.x) : !l.batch && l.batches[0] && l.batches[0].x && expiring(l.batches[0].x));
  function render() {
    if (!ui || !isMine()) return;
    redress();
    const b = bill(), ret = kind === 'return', ci = chosen();
    const root = $q('.sa');
    root.classList.toggle('ret', ret);
    $q('.sa-h').textContent = ret ? 'مرتجعات' : 'مبيعات';
    $q('.sa-title').textContent = ret ? 'تسجيل المرتجعات' : 'تسجيل المبيعات';
    const info = ['<span' + (drawn ? ' class="md-sr"' : '') + '>' + (ret ? 'مرتجع ' : 'فاتورة ') + (book().cur + 1) + ' من ' + book().bills.length + '</span>'];
    if (b.cust && !drawn) info.push('<span>آجل: <b>' + esc(b.cust.name) + '</b></span>');
    if (!ret && b.ccust) info.push('<span class="sa-ccust" title="عميل نقدي: خصمه بيتحط في «مبيعات نقدية»">عميل نقدي: <b>' + esc(b.ccust.name) + '</b>' +
      (b.ccust.disc ? ' · خصم ' + esc(b.ccust.disc) + '%' : '') + ' <button type="button" class="sa-link" data-ccx aria-label="شيل العميل النقدي من الفاتورة">×</button></span>');
    if (!ret && toCashier()) info.push('<span class="sa-tocash" title="البيع النقدي من الجهاز ده بيتحفظ مستني الكاشير">كاشير منفصل</span>');
    if (b.note) info.push('<span>فيها مذكرة</span>');
    $q('.sa-bill').innerHTML = info.join('<i>·</i>');
    if (drawn) drawM(b);
    $q('.sa-rows').innerHTML = b.lines.map((l, i) => lineRow(l, i, ci, b)).join('');
    if (!drawn) $q('.sa-n').textContent = String(b.lines.length + 1);
    drawInfo(b, ci);
    const g = taxedC(b), d = discC(b);
    $q('.sa-total small').textContent = ret ? 'إجمالي المرتجع' : 'الإجمالي';
    $q('.sa-total strong').textContent = n2(g - d);
    $q('.sa-vat output').textContent = n2(vatC(b));
    $q('.sa-vat').classList.toggle('on', vatC(b) > 0);
    $q('.sa-sub').innerHTML = d ? '<span>' + (d > 0 ? 'خصم' : 'زيادة') + '</span> <b dir="ltr">' + n2(Math.abs(d)) + '</b> <span>' + (d > 0 ? 'من' : 'على') + '</span> <b dir="ltr">' + n2(g) + '</b>' : '';
    $q('.sa-cash').textContent = ret ? 'مرتجع نقدي' : 'مبيعات نقدية';
    $q('.sa-credit').textContent = ret ? 'مرتجع آجل' : 'مبيعات آجلة';
    layout();
    fitTotal();
    const on = $q('.sa-rows tr.on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }
  // «كوتة المبيعات» و«اقل مبيعات من الصنف» (كارت الصنف): تنبيه بس تحت السطر المختار، مابيمنعش البيع
  const limits = new Map();   // رقم الصنف → حدوده واللي اتباع منه (null = من غير حدود)
  let infoAt = null;
  function limitWarns(l, b) {
    if (l.noStock) return [];
    const id = Number(l.id);
    if (!limits.has(id)) {
      limits.set(id, null);
      ui.call('/rpc/sale_limits', { method: 'POST', body: { p_item: id } })
        .then((r) => { if (r) { limits.set(id, r); if (infoAt && isMine() && $q('.sa-info')) drawInfo(infoAt[0], infoAt[1]); } })
        .catch(() => { limits.delete(id); });
    }
    const m = limits.get(id);
    if (!m) return [];
    const q = Math.round((need(l) + usedAny(l, b)) / l.parts * 100) / 100, out = [];
    const quota = (max, sold, when) => { if (Number(max) > 0 && Number(sold) + q > Number(max) + 0.001) out.push('<span class="ag-err sa-quota">بيعدّي كوتة ' + when + ' (' + esc(Number(max)) + ' علبة): اتباع منها ' + esc(Number(sold)) + '</span>'); };
    quota(m.daily_quota, m.sold_day, 'اليوم');
    quota(m.monthly_quota, m.sold_month, 'الشهر');
    if (Number(m.min_sale) > 0 && q < Number(m.min_sale) - 0.001) out.push('<span class="sa-note sa-quota">أقل مبيعات من الصنف ده ' + esc(Number(m.min_sale)) + ' علبة</span>');
    return out;
  }
  // المربع المنقّط: اسم السطر المختار، الموجود، له تاريخ، الأجزاء (زي «الكمية / له تاريخ / الأجزاء» في فارما فلاي)
  function drawInfo(b, ci) {
    const box = $q('.sa-info'), l = b.lines[ci];
    infoAt = [b, ci];
    if (!l) { box.innerHTML = ''; return; }
    // زي مربع فارما فلاي: «سعر البيع»، «الكمية الموجودة»، «له تاريخ صلاحية»، «الاجزاء»، «Primary Vendor»
    const facts = ['<span>سعر البيع <b dir="ltr">' + n2(cents(l.price)) + '</b></span>'];
    if (l.track && !l.noStock) {
      facts.push('<span>الكمية الموجودة <b dir="auto">' + esc(qtyText(l.onhand, l.parts, l.unit)) + '</b></span>');
      facts.push('<span>له تاريخ صلاحية <b>' + (l.batches.some((x) => x.x) ? 'نعم' : 'لا') + '</b></span>');
    }
    facts.push('<span>أجزاء <b>' + esc(l.parts) + '</b></span>');
    // الباقي بعد البيعة: الموجود ناقص اللي كل سطور الصنف ده في الفاتورة واخدينه (مش السطر ده بس)
    if (kind === 'sale' && l.track && !l.noStock) facts.push('<span>الباقي بعد البيعة <b dir="auto">' + esc(qtyText(l.onhand - need(l) - usedAny(l, b), l.parts, l.unit)) + '</b></span>');
    if (!l.noStock) facts.push('<span>المورد الأساسى <b dir="auto">' + esc(l.supplier || '—') + '</b></span>');
    if (kind === 'sale' && l.subs && l.subs.length) facts.push('<button type="button" class="sa-link sa-subs-btn" data-subs>بدايل (' + l.subs.length + ') <kbd dir="ltr">Alt+B</kbd></button>');
    const warn = [];
    if (kind === 'sale' && l.track && !l.noStock && avail(l, b) <= 0) warn.push('<span class="sa-note">' + (l.expired > 0 ? 'صلاحيته خلصت: هيتباع من غير رصيد صالح' : 'مفيش رصيد: هيتباع من غير رصيد') + '</span>');
    else if (over(l, b)) warn.push('<span class="ag-err">الكمية أكتر من الموجود</span>');
    if (l.ctrl && kind === 'sale') warn.push('<span class="sa-note">صنف جدول: هيتطلب اسم المريض والدكتور</span>');
    if (l.noStock) warn.push('<span class="sa-note">مبيعات غير مكودة: من غير حركة مخزون</span>');
    if (handOf(l)) warn.push('<span class="sa-offer sa-handnote">خصم على الصنف <b dir="ltr">' + esc(handOf(l)) + '%</b> = <b dir="ltr">' + n2(baseCents(l) - lineCents(l)) + '</b>' +
      (offOf(l) ? ' (بدل عرض «' + esc(l.offName) + '»)' : '') + '</span>');
    else if (offOf(l)) warn.push('<span class="sa-offer">عرض «' + esc(l.offName) + '»: خصم <b dir="ltr">' + esc(offOf(l)) + '%</b>' + (l.offTo ? ' لحد <b dir="ltr">' + esc(l.offTo) + '</b>' : '') + '</span>');
    if (kind === 'sale') warn.push(...limitWarns(l, b));
    box.innerHTML = M.pic(l.noStock ? 0 : l.id, 'big') + '<div class="sa-nm"><span dir="auto">' + esc(l.name) + '</span>' + (l.ar && l.ar !== l.name ? '<small dir="auto">' + esc(l.ar) + '</small>' : '') + '</div>' +
      '<div class="sa-facts">' + facts.join('') + warn.join('') + '</div>';
  }
  const sound = (kind) => { if (window.AgzaDevice && window.AgzaDevice.beep) window.AgzaDevice.beep(kind); };
  function flash(t, bad) {
    const m = ui && isMine() && $q('.sa-msg');
    if (!m) return;
    if (t && bad) sound('bad');
    m.textContent = t || '';
    m.className = 'sa-msg' + (bad ? ' ag-err' : t ? ' ag-ok' : '');
    clearTimeout(msgT);
    if (t) msgT = setTimeout(() => { if (m.textContent === t) { m.textContent = ''; m.className = 'sa-msg'; } }, bad ? 9000 : 15000);
  }
  // «مفيش صنف بالكود…» و«ملغى» و«مالوش سعر»: بتتشال أول ما الصنف الصح ينزل (باقي الرسايل، زي الدرج والطابعة، بتفضل بوقتها)
  let missed = '';
  function miss(t) { missed = t; flash(t, true); }
  function calm() { const m = missed && $q('.sa-msg'); if (m && m.textContent === missed) flash(''); missed = ''; }
  // المؤشر دايمًا في خانة الكود (الاسكانر بيكتب فيها)، إلا لو فيه شباك مفتوح
  function home() {
    if (!ui || !isMine() || pops.length) return;
    const c = codeBox();
    if (c && document.activeElement !== c) c.focus({ preventScroll: true });
  }
  function onClick(e) {
    if (e.target.closest('.sa-shade')) return;
    // الفاتورة بتتحفظ: مفيش دوسة تغيّر فاتورة أو سطر
    if (saving && e.target.closest('[data-key], [data-go], [data-bill], [data-end], [data-opts], [data-ccx], [data-subs], [data-use], [data-say], .sa-rows tr')) { flash('استنى، الفاتورة بتتحفظ', true); return; }
    if (e.target.closest('[data-say]')) { const s = openSearch(''); M.say(s.q('[data-voice]')); return; }   // 🎤 جنب الكود: «بحث عن صنف» وهو سامع
    if (e.target.closest('[data-end]')) { openEnd(); return; }   // «انهاء»: شباك فارما فلاي (نقدية / آجلة / حفظ للإسترجاع / إلغاء / رجوع)
    if (e.target.closest('[data-opts]')) { openOptions(); return; }
    if (e.target.closest('[data-use]')) { openUsage(); return; }   // زرار «استخدام الأدوية» (زي Ctrl+L)
    if (e.target.closest('[data-subs]')) { openSubs(); return; }
    if (e.target.closest('[data-ccx]')) { const b = bill(); if (locked(b)) return; if (b.ccust) { flash('«' + b.ccust.name + '» اتشال من الفاتورة'); b.ccust = null; keep(); render(); } home(); return; }
    if (e.target.closest('[data-go]')) { const c = codeBox(); if (c && !holdOn()) goCode(c); home(); return; }
    const bl = e.target.closest('[data-bill]');
    if (bl) { const v = bl.getAttribute('data-bill'); if (v === 'new') fresh(kind); else press(Number(v)); return; }
    const st = e.target.closest('[data-step]');
    if (st) { step(Number(st.closest('tr').getAttribute('data-i')), Number(st.getAttribute('data-step'))); home(); return; }
    const k = e.target.closest('[data-key]');
    if (k) {
      const f = { C: openCash, R: openCredit, H: openHD, S: openHold, M: openMemo, F2: openDiscount, SF2: () => openItemDisc(), X: cancel, plus: openParts, minus: openRemove, star: openQuick, slash: openUncoded }[k.getAttribute('data-key')];
      if (f) f();
      return;
    }
    const tr = e.target.closest('.sa-rows tr[data-i]');
    if (tr) {
      sel = Number(tr.getAttribute('data-i'));
      render();
      const l = bill().lines[sel];
      if (e.target.closest('[data-x]') && l) { if (locked()) return; if (kind === 'return') openRetExp(l); else openExp(l); return; }
      if (e.target.closest('[data-c="p"]') && l && (l.vp || l.pass)) { openPrice(l, true); return; }   // «أدخل سعر بيع جديد للصنف»
      if (e.target.closest('[data-c="d"]') && l) { openItemDisc(l); return; }   // «اضافة خصم على صنف»
    }
    if (!pops.length && !e.target.closest('input, textarea, button, select')) home();
  }
  function onDbl(e) {
    if (e.target.closest('.sa-shade')) return;
    const tr = e.target.closest('.sa-rows tr[data-i]');
    if (saving) return;
    if (tr && !e.target.closest('[data-x]')) { sel = Number(tr.getAttribute('data-i')); openParts(); }
  }
  function move(n) {
    const len = bill().lines.length;
    if (!len) return;
    sel = clamp(chosen() + n, 0, len - 1);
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
    const p = { name, w, shade, key: null, esc: null, busy: null, q: (s) => w.querySelector(s), err: (t) => { const x = w.querySelector('.sa-err'); if (x) x.textContent = t || ''; } };
    // busy = الشباك بيحفظ دلوقتي: × و«خروج» وEsc مابيقفلوهوش لحد ما الرد يرجع (الفاتورة بتتشال ساعتها)
    w.addEventListener('click', (e) => { if (e.target.closest('[data-close]') && !(p.busy && p.busy())) close(p); });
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
  const acts = (ok, other) => '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn sa-ok" data-ok>' + ok + '</button>' +
    (other == null ? '<button type="button" class="it-btn it-soft" data-close>خروج</button>' : other) + '</div>';
  const focusSel = (x) => { if (x) { x.focus(); if (x.select) x.select(); } };
  const nameOut = (l) => '<div class="sa-f"><span>اسم الصنف</span><output dir="auto">' + esc(l.name) + '</output></div>';

  // «تأكيد»: «نعم» عليها المؤشر (طلبه 2026-12-14: «يجي متحفز اوتوماتيك على نعم»؛ كان «لا» زي فارما فلاي)؛ Y / N والأسهم وEnter، وEsc = لا
  // once = مفتاح للرسالة: مربع «عدم اظهار هذه الرسالة مرة اخرى» (فارما فلاي ChkConfirm)، والإجابة بتتحفظ للمستخدم على الجهاز ده
  function ask(text, yes, no, once) {
    const NA = once && window.AgzaNoAsk, kept = NA ? NA.get(once) : '';
    if (kept === 'y') { yes(); return; }
    if (kept === 'n') { if (no) no(); return; }
    const p = popup('ask', 'تأكيد', '<p class="sa-qtext">' + esc(text) + '</p>' + (NA ? '<label class="sa-once"><input type="checkbox" data-once> عدم اظهار هذه الرسالة مرة اخرى</label>' : '') +
      '<div class="sa-acts"><button type="button" class="it-btn it-soft" data-yes>نعم</button><button type="button" class="it-btn sa-ok" data-no>لا</button></div>');
    const y = p.q('[data-yes]'), n = p.q('[data-no]'), keep = (v) => { const c = p.q('[data-once]'); if (c && c.checked) NA.set(once, v); };
    // اللي عليه المؤشر (الافتراضي) بالشكل الأساسي الغامق، والتاني خفيف
    const paint = () => { const onY = document.activeElement === y; y.classList.toggle('it-soft', !onY); n.classList.toggle('it-soft', onY); };
    y.addEventListener('focus', paint); n.addEventListener('focus', paint);
    y.onclick = () => { keep('y'); close(p); yes(); };
    n.onclick = () => { keep('n'); close(p); if (no) no(); };
    p.esc = () => n.click();   // Esc = «لا»
    y.focus();
    p.key = (c) => {
      if (c === 'ArrowLeft' || c === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (c === 'KeyY') { y.click(); return true; }
      if (c === 'KeyN') { n.click(); return true; }
      if (c === 'Enter') { (document.activeElement === y ? y : n).click(); return true; }
      return false;
    };
  }

  // «بحث عن صنف»: بداية الاسم (عربي أو إنجليزي)، وF3 «البحث في وسط الاسم»؛ الأسهم تختار وEnter ينزّل الصنف
  function fetchNames(q, mid) {
    const ts = words(q).slice(0, 6);
    if (!ts.length) return Promise.resolve([]);
    const conds = ts.map((t, i) => { const a = mid || i ? '*' : ''; return 'or(name_en.ilike.' + a + t + '*,name_ar.ilike.' + a + t + '*)'; });
    return ui.call('/v_item_list?select=' + COLS + '&active=eq.true&and=' + encodeURIComponent('(' + conds.join(',') + ')') + '&order=name_en.asc&limit=101')
      .then((rows) => M.soundItems(ui, q, COLS, rows, { mid }));   // الكلام العربي (المتقال) بيلاقي الاسم الإنجليزي بنطقه
  }
  // «By price» في بحث فارما فلاي: الأصناف اللي سعر بيعها كده بالظبط
  function fetchPrice(q) {
    return ui.call('/v_item_list?select=' + COLS + '&active=eq.true&public_price=eq.' + encodeURIComponent(String(num(q))) + '&order=name_en.asc&limit=101');
  }
  function openSearch(text, auto) {
    let mid = false, byPrice = false, list = [], at = 0, moved = false, seq = 0, timer = 0, wantEnter = !!auto, loading = false, typed = false;
    const p = popup('search', 'بحث عن صنف',
      '<div class="sa-line"><label for="saQ">الاسم</label><input id="saQ" type="text" dir="auto" autocomplete="off" spellcheck="false">' + M.mic('#saQ', 'قول اسم الصنف') +
      '<button type="button" class="it-btn it-soft sa-mid" aria-pressed="false">البحث في وسط الاسم [F3]</button>' +
      '<button type="button" class="it-btn it-soft sa-byp" aria-pressed="false">بالسعر [F4]</button>' +
      '<button type="button" class="it-btn it-soft sa-smart" aria-pressed="false">البحث الذكى [F2]</button>' +
      // شاشة «الأصناف» كلها (بحثها بالمورد والفئة والسعر [F2])، و«اختيار» فيها بيرجّع الصنف للسطر (فارما فلاي Items cmdSelect)
      '<button type="button" class="it-btn it-soft sa-itwin">شاشة الأصناف [F6]</button></div>' +
      '<p class="sa-count"></p><div class="sa-list"><table><thead><tr><th>الكود</th><th>اسم الصنف</th><th>سعر البيع</th><th>المورد</th><th>الموجود</th></tr></thead><tbody></tbody></table></div>' +
      // سطر الحالة وزرارين «اختيار» و«خروج» زي «نتيجة البحث عن صنف» في فارما فلاي (frmItemsResults)، والبحث نفسه بيتملي وانت بتكتب
      '<p class="sa-stat" role="status"></p>' +
      '<div class="sa-foot"><button type="button" class="it-btn" data-pick>اختيار</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const input = p.q('#saQ'), body = p.q('tbody'), count = p.q('.sa-count'), midB = p.q('.sa-mid'), bypB = p.q('.sa-byp'), stat = p.q('.sa-stat');
    const mark = () => {
      Array.prototype.forEach.call(body.children, (tr, i) => tr.classList.toggle('on', i === at));
      const on = body.children[at];
      if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
      const r = list[at];
      stat.textContent = r ? 'المختار: ' + r.name_en + ' · سعر البيع ' + (r.public_price == null ? '—' : n2(cents(r.public_price))) + ' · الموجود ' + qtyText(r.onhand_units, r.pack_parts, r.unit_name || 'شريط') + (r.supplier ? ' · ' + r.supplier : '') : '';
    };
    const draw = () => {
      const q = input.value.trim();
      count.innerHTML = !q ? '' : 'عدد أصناف نتيجة البحث: <b>' + (list.length > 100 ? '100+' : list.length) + '</b>';
      body.innerHTML = list.slice(0, 100).map((r, i) => '<tr data-k="' + i + '" class="' + (Number(r.onhand_units) > 0 ? '' : 'none') + '"><td dir="ltr">' + esc(r.id) + '</td>' +
        '<td class="sa-name">' + M.pic(r.id) + '<span dir="auto">' + esc(r.name_en) + '</span>' + (r.name_ar && r.name_ar !== r.name_en ? '<small dir="auto">' + esc(r.name_ar) + '</small>' : '') + '</td>' +
        '<td dir="ltr">' + (r.public_price == null ? '' : n2(cents(r.public_price))) + '</td><td class="sa-sup" dir="auto">' + esc(r.supplier || '') + '</td><td dir="ltr">' + esc(qtyText(r.onhand_units, r.pack_parts, r.unit_name || 'شريط')) + '</td></tr>').join('') +
        (list.length > 100 ? '<tr class="sa-more"><td colspan="5" class="ag-muted">فيه أصناف تانية: اكتب حروف أكتر من الاسم</td></tr>' : '');
      mark();
    };
    const take = (i) => { const r = list[i]; if (!r) return; close(p); addCode(String(r.id)); };
    const run = () => {
      clearTimeout(timer);
      typed = false;
      const q = input.value.trim(), my = ++seq;
      if (!clean(q)) { list = []; at = 0; loading = false; draw(); return; }
      if (byPrice && !(isNum(q) && num(q) > 0)) { list = []; at = 0; loading = false; draw(); count.textContent = 'اكتب السعر أرقام'; return; }
      loading = true;
      count.textContent = 'بدوّر…';
      (byPrice ? fetchPrice(q) : fetchNames(q, mid)).then((rows) => {
        if (my !== seq || pops.indexOf(p) < 0) return;
        loading = false; list = rows || []; at = 0; draw();
        // نتيجة واحدة بتنزل لوحدها بس لو اسمها هو اللي اتكتب؛ اللي جه بالنطق يشوفه الأول
        if (wantEnter) { wantEnter = false; if (list.length === 1 && !list.bySound) take(0); else if (list.length) { moved = true; mark(); } else count.textContent = 'مفيش صنف بالاسم ده'; }
      }).catch((e) => { if (my === seq) { loading = false; count.textContent = e.message; } });
    };
    input.addEventListener('input', () => { moved = false; typed = true; clearTimeout(timer); timer = setTimeout(run, 200); });
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); moved = true; mark(); input.focus(); } });
    body.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
    const toggle = () => { mid = !mid; midB.setAttribute('aria-pressed', String(mid)); midB.classList.toggle('on', mid); moved = false; run(); input.focus(); };
    const togglePrice = () => {
      byPrice = !byPrice; bypB.setAttribute('aria-pressed', String(byPrice)); bypB.classList.toggle('on', byPrice);
      p.q('label[for="saQ"]').textContent = byPrice ? 'السعر' : 'الاسم';
      input.setAttribute('inputmode', byPrice ? 'decimal' : 'text');
      moved = false; run(); input.focus();
    };
    midB.onclick = toggle;
    bypB.onclick = togglePrice;
    // «[F2] البحث الذكى»: اختيار الجهاز، بيفضل لحد ما يتقفل
    const smartB = p.q('.sa-smart');
    const paintSmart = () => { const on = M.smartOn(); smartB.setAttribute('aria-pressed', String(on)); smartB.classList.toggle('on', on); };
    const toggleSmart = () => { M.setSmart(!M.smartOn()); paintSmart(); moved = false; run(); input.focus(); };
    smartB.onclick = toggleSmart;
    paintSmart();
    const toItems = () => {
      window.AgzaItemsPick = { from: kind === 'sale' ? 'البيع' : 'المرتجع', q: byPrice ? '' : input.value.trim(), take: pickedItem };
      close(p);
      if (!ui.go || !ui.go('items')) { window.AgzaItemsPick = null; flash('شاشة «الأصناف» مش متاحة ليك', true); }
    };
    p.q('.sa-itwin').onclick = toItems;
    p.q('[data-pick]').onclick = () => { if (list[at]) take(at); else { count.textContent = input.value.trim() ? 'مفيش صنف تختاره' : 'اكتب اسم الصنف الأول'; input.focus(); } };
    p.key = (c) => {
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[c];
      if (step) { at = clamp(at + step, 0, Math.max(0, Math.min(list.length, 100) - 1)); moved = true; mark(); return true; }
      if (c === 'F2') { toggleSmart(); return true; }
      if (c === 'F3') { toggle(); return true; }
      if (c === 'F4') { togglePrice(); return true; }
      if (c === 'F6') { toItems(); return true; }
      if (c !== 'Enter') return false;
      const q = ascii(input.value).trim();
      if (!byPrice && /^\d+$/.test(q)) { close(p); addCode(q); return true; }          // كود أو باركود اتكتب في البحث (بالسعر: الرقم سعر)
      if (typed) { wantEnter = true; run(); return true; }               // Enter قبل ما البحث يبدأ: يبدأ دلوقتي، والنتيجة تتاخد لما توصل
      if (loading) { wantEnter = true; return true; }
      if (list.length === 1 || (moved && list.length)) take(at);
      else if (list.length) { moved = true; mark(); }                    // أول Enter بيدخل القايمة، والتانية بتاخد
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
    const bs = (it.batches || []).map((x) => ({ id: x.batch_id, x: x.expiry || null, q: Number(x.qty) || 0 }));
    const one = bs.length === 1 ? bs[0] : null;
    const pass = !!it.pass_through;
    return {
      id: it.id, name: it.name_en, ar: it.name_ar || '', parts: Math.max(1, Number(it.pack_parts) || 1), byUnit: it.sell_by_unit !== false,
      unit: it.unit_name || 'شريط', price: Number(it.price || 0), vp: !!it.variable_price, pass,
      track: it.track_stock !== false && !pass, ctrl: !!it.is_controlled, onhand: Number(it.onhand || 0),
      batches: pass ? [] : bs, batch: one && !pass ? one.id : null, x: one && !pass ? one.x : null, packs: 1, units: 0, noStock: pass,
      off: Number(it.offer) || 0, offName: it.offer_name || '', offTo: it.offer_to || '', vat: Number(it.vat) || 0,
      supplier: it.supplier || '', expired: Number(it.expired_units) || 0, blocked: !!it.sale_blocked,
      // له صلاحية؟ علامة الكارت، ولو فاضية فمن التشغيلات. known = آخر الصلاحيات اللي اتسجلت عليه (المرتجع بيقترحها)
      hasX: !pass && it.track_stock !== false && (it.has_expiry === true || (it.has_expiry == null && bs.some((x) => x.x))),
      known: Array.isArray(it.known_x) ? it.known_x.map(String) : [],
      // «صنف له رقم متسلسل» (البيع بيسأل عنه) و«معلومات الضمان» (على الإيصال)
      sn: !!it.has_serial, gi: it.guaranty || '', serial: ''
    };
  }
  async function fetchItem(code) {
    adding += 1;
    try { return await ui.call('/rpc/pos_item', { method: 'POST', body: { q: String(code) } }); } finally { adding -= 1; }
  }
  // أسعار السطور من الدفتر تاني (فاتورة فضلت مفتوحة من قبل، أو السعر اتغيّر في الكارت): الإجمالي على الشاشة = اللي الدفتر هيحسبه.
  // بيرجّع كام سطر سعره اتغيّر
  let offMoved = 0;              // آخر refresh: كام سطر عرضه بدأ أو خلص
  let vatMoved = 0;              // وكام سطر ضريبته اتغيّرت
  // «تغيير كود هذا الصنف» وفاتورة مفتوحة على الجهاز بالكود القديم: السطر بياخد الكود الجديد. بيرجّع كام سطر اتغيّر
  let codeMoved = 0;
  async function remap(b) {
    codeMoved = 0;
    const ids = Array.from(new Set(b.lines.map((l) => Number(l.id)).filter((x) => x > 0)));
    if (!ids.length) return 0;
    let r = null;
    try { r = await ui.call('/rpc/item_code_now', { method: 'POST', body: { p_ids: ids } }); } catch (e) { return 0; }
    (Array.isArray(r) ? r : []).forEach((m) => {
      b.lines.forEach((l) => { if (Number(l.id) === Number(m.old)) { l.id = Number(m.new); codeMoved += 1; } });
    });
    return codeMoved;
  }
  async function refresh(b) {
    vatMoved = 0;
    let n = await remap(b);
    const ids = Array.from(new Set(b.lines.map((l) => l.id)));   // «/» كمان: عشان ضريبة الصنف بس
    offMoved = 0;
    for (const id of ids) {
      let it = null;
      try { it = await fetchItem(String(id)); } catch (e) { continue; }
      if (!it) continue;
      const f = lineOf(it);
      b.lines.forEach((l) => {
        if (l.id !== id) return;
        if ((Number(l.vat) || 0) !== f.vat) { l.vat = f.vat; n += 1; vatMoved += 1; }
        if (l.noStock) return;
        if (!l.vp && cents(l.price) !== cents(f.price)) { l.price = f.price; n += 1; }
        if ((Number(l.off) || 0) !== f.off) { l.off = f.off; l.offName = f.offName; l.offTo = f.offTo; n += 1; offMoved += 1; }
        l.onhand = f.onhand; l.batches = f.batches; l.ctrl = f.ctrl; l.supplier = f.supplier; l.expired = f.expired;
        if (l.batch && !f.batches.some((x) => x.id === l.batch)) { l.batch = null; l.x = null; }
      });
    }
    return n;
  }
  // gs = الباركود المربع GS1 (gs1.js): الصنف بالباركود الدولي، والصلاحية من الملصق نفسه
  // الصنف اللي اتختار من شباك «الأصناف»: الفاتورة بتيجي قدام (ولو اتقفلت بتتفتح تاني بأصنافها المحفوظة) والصنف بينزل فيها
  function pickedItem(r) {
    if (!(isMine() && ui.on())) ui.show(kind === 'return' ? 'returns' : 'sales');
    if (!isMine()) return;
    if (holdOn()) return;
    if (pops.length) { flash('اقفل الشباك المفتوح في الفاتورة الأول، وبعدين اختار الصنف', true); return; }   // السداد مفتوح: الإجمالي مايتغيرش من تحته
    addCode(String(r.id));
  }
  // كودين ورا بعض والرد على التاني سبق: كل صنف بينزل بترتيب ما اتكتب، عشان «+» بعدهم تشتغل على الأخير
  let lane = Promise.resolve();
  async function addCode(code, gs) {
    const before = lane;
    let landed;
    lane = new Promise((r) => { landed = r; });
    try { await landCode(code, gs, before); } finally { landed(); }
  }
  async function landCode(code, gs, before) {
    const b = bill(), k = kind;
    if (saving) { flash('استنى، الفاتورة بتتحفظ', true); return; }
    if (locked(b)) return;
    let it = null;
    try { it = await fetchItem(code); if (!it && gs && gs.alt !== code) it = await fetchItem(gs.alt); } catch (e) { if (e.message !== '401') flash(e.message, true); return; }
    await before;
    if (!it && CARD_RX.test(code)) { scanCard(code); return; }   // كارت العميل النقدي (99 + رقمه): مش صنف
    if (!it) { miss('مفيش صنف بالكود ' + code); setTimeout(home, 0); return; }
    // الملغى مايتباعش، لكن المرتجع بيقبله (الدفتر بيرجّع الصنف الملغى في المرتجع الحر)
    if (!it.active && k === 'sale') { miss('الصنف ' + it.name_en + ' ملغى: مايتباعش'); return; }
    if (it.price == null && !it.variable_price && !it.pass_through) { miss(it.name_en + ' مالوش سعر: اكتب سعره في كارت الصنف (Ctrl+I)'); return; }
    const l = lineOf(it);
    if (gs && gs.x && k === 'sale' && l.track && !l.noStock) l.label = gs.x;
    calm();
    b.lines.push(l);
    if (b === bill() && k === kind) sel = b.lines.length - 1;
    changed(false, b);   // الخصم بيتشال من الفاتورة اللي الصنف نزل فيها
    const g = $q('.sa-grid');
    if (g) g.scrollTop = g.scrollHeight;
    afterAdd(b, k, l, () => { const i = b.lines.indexOf(l); if (i >= 0) b.lines.splice(i, 1); if (b === bill()) sel = -1; changed(true, b); });
  }
  // كارت العميل النقدي المطبوع (cards.js / receipt.js): الاسكانر على الباركود بيحط العميل على الفاتورة، وخصمه بيتحط لوحده في «مبيعات نقدية» (لمستنا)
  const CARD_RX = /^99(\d{10})$/;
  async function scanCard(code) {
    const id = Number(CARD_RX.exec(code)[1]), b = bill(), k = kind;
    if (k === 'return') { flash('كارت العميل للبيع بس', true); setTimeout(home, 0); return; }
    if (locked(b)) return;
    if (!(rinfo && rinfo.cash_customers)) { flash('ده كارت عميل، والعملاء النقدي مقفولين: افتحهم من «اعدادات فلاى ← خيارات التشغيل»', true); setTimeout(home, 0); return; }
    let r = null;
    try { r = await findCustomers(String(id), true, true, true); } catch (e) { if (e.message !== '401') flash(e.message, true); return; }
    const c = r && r[0];
    if (!c) { flash('مفيش عميل نقدي بالكارت ده', true); setTimeout(home, 0); return; }
    if (!c.active) { flash('العميل «' + c.name + '» محذوف: ارجعه من «كروت العملاء ← نقدا» الأول', true); setTimeout(home, 0); return; }
    b.ccust = { id: c.id, code: c.code, name: c.name, disc: c.disc };
    if (b === bill() && k === kind) { keep(); render(); }
    flash('العميل النقدي: ' + c.name + (c.disc ? ' · خصمه ' + c.disc + '% هيتحط في «مبيعات نقدية»' : ''));
    setTimeout(home, 0);
  }
  // باركود إيصال «للكاشير» أو بيعة عليها باقي، من شاشة البيع (فارما فلاي): «الآن ادخل مبلغ … الى الخزينة» وEnter يحصّله
  const BON_RX = /^[A-Z]+-\d{4}-\d+$/;
  async function scanBon(no) {
    if (saving) { flash('استنى، الفاتورة بتتحفظ', true); return; }
    let list = null;
    try { list = await ui.call('/rpc/open_sales_list', { method: 'POST', body: { p: { q: no, all: true } } }); } catch (e) { if (e.message !== '401') flash(e.message, true); return; }
    const r = (list || []).find((x) => String(x.no).toUpperCase() === no);
    if (!r) { flash('مفيش بيعة غير مسددة بالرقم ' + no, true); setTimeout(home, 0); return; }
    if (bill().lines.length) { flash('يجب انهاء عملية البيع اولا قبل ادخال ايصال اخر', true); setTimeout(home, 0); return; }
    if (!(Number(r.left) > 0)) { flash('تم ادخال هذا الإيصال من قبل', true); setTimeout(home, 0); return; }
    flash('');
    const p = popup('bon', 'استلام ايصال ' + r.no, '<p class="sa-qtext">الآن ادخل مبلغ <b dir="ltr">' + n2(cents(r.left)) + '</b> الى الخزينة</p>' +
      (r.name ? '<p class="ag-muted" dir="auto">' + esc(r.name) + '</p>' : '') + acts('اتمام (Enter)'));
    const uid = uuid();
    let busy = false;
    const ok = () => {
      if (busy) return;
      busy = true;
      ui.call('/rpc/open_sale_collect', { method: 'POST', body: { p: { client_uuid: uid, sale_id: r.id, amount: n2(cents(r.left)) } } }).then((res) => {
        close(p);
        const done = (res.repeat ? 'الاستلام ده اتسجل قبل كده: ' : 'اتسجل: ') + 'استلام ' + n2(cents(res.amount)) + ' · فاتورة ' + res.no + (Number(res.left) > 0 ? ' · الباقى ' + n2(cents(res.left)) : ' · اتسددت');
        flash(done);
        if (window.AgzaDrawer) window.AgzaDrawer.open().then((d) => { if (!d.ok) flash(done + ' · ' + d.error, true); });
      }).catch((e) => { busy = false; p.err(e.message); });
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (c) => (c === 'Enter' ? (ok(), true) : false);
    focusSel(p.q('[data-ok]'));
  }
  // اللي فارما فلاي بيسأل عنه وقت ما الصنف ينزل: مفيش رصيد (أو صلاحيته خلصت)، وبعدها الصلاحية لو أكتر من واحدة، وبعدها السعر
  // للصنف «سعر متغيّر». «لا» على سؤال الرصيد = undo (السطر بيطلع، أو البديل بيرجع الصنف الأصلي)
  function afterAdd(b, k, l, undo) {
    // «حظر بيع هذا الصنف» في كارته: فارما فلاي بيسأل الأول، و«لا» = السطر بيطلع
    if (k === 'sale' && l.blocked && !l.blockOk) {
      ask('تم حظر بيع هذا الصنف. هل انت متأكد من بيعه؟', () => { l.blockOk = true; afterAdd(b, k, l, undo); }, undo);
      return;
    }
    const then = () => { if (l.vp || l.pass) openPrice(l); else if (k === 'sale' && l.sn && !l.serial) openSerial(l); };
    const next = () => {
      if (l.label) useLabel(l, then, undo);
      else if (k === 'sale' && l.track && l.batches.length > 1) openExp(l, then);
      else if (k === 'return' && l.hasX && !l.noStock && !l.rx) openRetExp(l, then, undo);
      else then();
    };
    if (l.price === 0 && !l.vp && !l.pass) flash('هذا الصنف سعر بيعه = 0', true);   // تحذير فارما فلاي، والبيع يكمّل
    if (k === 'sale' && !l.noStock) findSubs(l);
    // الرصيد بعد اللي سطور الصنف ده التانية في الفاتورة واخدينه: كود اتمسح مرتين والرصيد 1 بيسأل في التانية
    if (k === 'sale' && l.track && !l.noStock && avail(l, b) < need(l)) {
      // اللي مش مسموحله يبيع من غير رصيد: رسالة فارما فلاي والسطر بيطلع
      if (!can('sell_zero_stock')) { undo(); flash(NOT.sell_zero_stock, true); return; }
      ask(avail(l, b) > 0 ? 'الكمية المدخلة أكتر من المسجلة (' + haveText(l, b) + '). تكمل؟'
        : l.expired > 0 ? 'هذا الصنف انتهت مدة صلاحيته للاستخدام. تكمل البيع؟' : 'لا يوجد رصيد مسجل لهذا الصنف. هل تريد الاستمرار؟', next, undo);
      return;
    }
    next();
  }
  // «بدايل الصنف» (Alt+B، زي كاشير السيستم): نفس الأسماء العلمية بالظبط وعليها رصيد، من «بدائل الأصناف» (ph.pos_subs).
  // بتتجاب لما الصنف ينزل في البيع، والعدد بيبان في مربع الصنف
  function findSubs(l) {
    ui.call('/rpc/pos_subs', { method: 'POST', body: { p_item: l.id } }).then((r) => {
      l.subs = (r || []).map((x) => ({ id: x.id, name: x.name_en, ar: x.name_ar || '', price: Number(x.price) || 0,
        parts: Math.max(1, Number(x.pack_parts) || 1), onhand: Number(x.onhand) || 0, sure: !!x.sure }));
      if (!l.subs.length) return;
      keep();
      if (bill().lines.indexOf(l) >= 0) render();
    }).catch(() => { /* من غير بدايل: البيع شغال عادي */ });
  }
  function openSubs() {
    if (kind !== 'sale') return;
    const l = bill().lines[chosen()];
    if (!l) { flash('ضيف صنف الأول', true); return; }
    if (!l.subs || !l.subs.length) { flash('مفيش بدايل عليها رصيد للصنف ده في «بدائل الأصناف»', true); return; }
    let at = 0;
    const p = popup('subs', 'بدايل الصنف', nameOut(l) +
      '<div class="sa-list sa-subs"><table><thead><tr><th>الكود</th><th>اسم الصنف</th><th>سعر البيع</th><th>الموجود</th><th>التركيز</th></tr></thead><tbody>' +
      l.subs.map((s, i) => '<tr data-k="' + i + '"><td dir="ltr">' + esc(s.id) + '</td><td class="sa-name">' + M.pic(s.id) + '<span dir="auto">' + esc(s.name) + '</span>' +
        (s.ar && s.ar !== s.name ? '<small dir="auto">' + esc(s.ar) + '</small>' : '') + '</td><td dir="ltr">' + n2(cents(s.price)) + '</td><td dir="ltr">' + esc(qtyText(s.onhand, s.parts)) + '</td>' +
        '<td>' + (s.sure ? 'نفس التركيز' : '<span class="sa-note">اتأكد من التركيز</span>') + '</td></tr>').join('') +
      '</tbody></table></div><div class="sa-foot"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const rows = p.w.querySelectorAll('tbody tr');
    // السطر المختار بيفضل باين: 14 بديل أطول من القايمة والسهم كان بينزل تحت من غير ما القايمة تمشي معاه (طلبه 2026-12-14)
    const mark = () => Array.prototype.forEach.call(rows, (tr, i) => { tr.classList.toggle('on', i === at); if (i === at && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' }); });
    const take = () => { const s = l.subs[at]; if (!s) return; close(p); swap(l, s); };
    p.w.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); mark(); } });
    p.w.addEventListener('dblclick', (e) => { if (e.target.closest('tr[data-k]')) take(); });
    p.key = (c) => {
      if (c === 'ArrowDown' || c === 'ArrowUp') { at = clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, l.subs.length - 1); mark(); return true; }
      if (c === 'PageDown' || c === 'PageUp') { at = clamp(at + (c === 'PageDown' ? 8 : -8), 0, l.subs.length - 1); mark(); return true; }
      if (c === 'Home' || c === 'End') { at = c === 'Home' ? 0 : l.subs.length - 1; mark(); return true; }
      if (c === 'Enter') { take(); return true; }
      return false;
    };
    mark();
    p.w.setAttribute('tabindex', '-1');
    p.w.focus();
  }
  // البديل مكان السطر: نفس العبوات، والأجزاء لو البديل بيتباع بيها وعدده يسمح
  async function swap(l, s) {
    const b = bill(), k = kind;
    if (b.lines.indexOf(l) < 0 || locked(b)) return;
    let it = null;
    try { it = await fetchItem(String(s.id)); } catch (e) { if (e.message !== '401') flash(e.message, true); return; }
    if (!it || !it.active) { flash('البديل ده ملغى: مايتباعش', true); return; }
    if (it.price == null && !it.variable_price && !it.pass_through) { flash(it.name_en + ' مالوش سعر: اكتب سعره في كارت الصنف (Ctrl+I)', true); return; }
    const i = b.lines.indexOf(l);
    if (i < 0) return;
    const n = lineOf(it);
    n.packs = l.packs || 0;
    n.units = n.parts > 1 && n.byUnit && (l.units || 0) < n.parts ? (l.units || 0) : 0;
    if (!n.packs && !n.units) n.packs = 1;
    b.lines[i] = n;
    if (b === bill()) sel = i;
    changed(false, b);   // خصم الفاتورة اللي اتبدّل فيها، مش اللي على الشاشة دلوقتي (الصنف ممكن يكون نزل بعد ما اتنقل لفاتورة تانية)
    flash('اتبدّل «' + l.name + '» بـ «' + n.name + '»');
    afterAdd(b, k, n, () => { const j = b.lines.indexOf(n); if (j >= 0) b.lines[j] = l; changed(true, b); });
  }
  // «اختار الصلاحية»: الصلاحيات اللي عليها رصيد في مكان البيع، الأقرب الأول؛ Esc = الأقرب (الدفتر بيختار)
  // وتحتها «ادخل تاريخ الصلاحية المطبوع على الصنف فى هيئة mm/yyyy» زي فارما فلاي: المكتوب بيمشي زي صلاحية الباركود المربع (useLabel):
  // موجودة = بتتاخد (والجدول الأصفر لو فيه أقرب)، مش مسجلة = «غير مسجل بالنظام / هل تريد المتابعة؟»، و«لا» بترجع للاختيار
  function openExp(l, then) {
    const cur = bill();
    // الكمية في كل تشغيلة ناقص اللي سطور الصنف التانية في الفاتورة واخدينه منها
    const left = (x) => Math.max(0, x.q - cur.lines.reduce((s, o) => s + (o !== l && o.id === l.id && o.track && !o.noStock && o.batch === x.id ? need(o) : 0), 0));
    // صف لكل شهر صلاحية: كل شراء بيعمل تشغيلة جديدة فنفس الشهر ممكن يتكرر، فالكمية مجموعها
    const groups = [];
    l.batches.forEach((x) => {
      const m = x.x ? String(x.x).slice(0, 7) : '';
      let g = groups.find((y) => y.m === m);
      if (!g) { g = { m, x: x.x, list: [], q: 0 }; groups.push(g); }
      g.list.push(x); g.q += left(x);
    });
    // الدفتر بيبيع السطر من تشغيلة واحدة (batch_id): الشهر المتقسّم بياخد أصغر تشغيلة فيه تكفي كمية السطر؛ ولو مفيش واحدة تكفي لوحدها
    // والشهر مجموعه يكفي، null = مايتاخدش (السطر مابيتقسمش على تشغيلتين). مجموعه مايكفيش: أكبر تشغيلة، والسؤال العادي «أكتر من الموجود» بيطلع
    const pickIn = (g) => {
      if (g.list.length === 1) return g.list[0];
      const n = need(l), fit = g.list.filter((x) => left(x) >= n).sort((a, b) => left(a) - left(b))[0];
      if (fit) return fit;
      if (g.q >= n) return null;
      return g.list.slice().sort((a, b) => left(b) - left(a))[0];
    };
    let at = Math.max(0, groups.findIndex((g) => g.list.some((x) => x.id === l.batch)));
    const p = popup('exp', 'اختار الصلاحية', nameOut(l) +
      '<div class="sa-list sa-exp"><table><thead><tr><th>الصلاحية</th><th>الموجود</th></tr></thead><tbody>' +
      groups.map((g, i) => '<tr data-k="' + i + '"><td dir="ltr">' + (g.x ? mmyy(g.x) : 'من غير صلاحية') + '</td><td dir="ltr">' + esc(qtyText(g.q, l.parts, l.unit)) + '</td></tr>').join('') +
      '</tbody></table></div>' +
      field('أو ادخل تاريخ الصلاحية المطبوع على الصنف فى هيئة mm/yyyy', 'data-xt inputmode="numeric" dir="ltr" placeholder="mm/yyyy" maxlength="8"', '', 'sa-xtype') +
      '<p class="sa-err ag-err" role="alert"></p>' +
      // زرارين شباك فارما فلاي «اختيار تاريخ الصلاحية»: «الأقرب» بتسيب الدفتر يختار الأقرب صلاحية (نفس Esc)
      '<div class="sa-acts"><button type="button" class="it-btn sa-ok" data-pick>اختيار (Enter)</button><button type="button" class="it-btn it-soft" data-nearest>الأقرب (Esc)</button></div>');
    const rows = p.w.querySelectorAll('tbody tr');
    const mark = () => Array.prototype.forEach.call(rows, (tr, i) => tr.classList.toggle('on', i === at));
    const take = (x) => { l.batch = x ? x.id : null; l.x = x ? x.x : null; close(p); changed(true); if (then) then(); };
    // صلاحية أبعد وفيه أقرب عليها رصيد: فارما فلاي بيقول «يوجد تاريخ صلاحية يجب بيعه قبل التاريخ المدخل» بجدول أصفر
    const done = (g) => {
      const x = g ? pickIn(g) : null;
      if (g && !x) { p.err('الشهر ده متقسّم على أكتر من تشغيلة والكمية أكبر من أي واحدة لوحدها: قلّل الكمية أو دوس الأقرب (Esc)'); return; }
      const before = x && x.x ? l.batches.filter((y) => y !== x && left(y) > 0 && y.x && String(y.x).slice(0, 7) < String(x.x).slice(0, 7)) : [];
      if (!before.length) { take(x); return; }
      warnEarlier(l, before, () => { expTask(l, { kind: 'early', batch_id: x.id }); take(x); }, () => { p.w.focus(); });
    };
    const xt = p.q('[data-xt]');
    const typed = () => {
      const x = expText(xt.value);
      if (!x) { p.err('اكتب الصلاحية زي 03/2028'); focusSel(xt); return; }
      close(p);
      l.label = x;
      useLabel(l, then || (() => {}), () => openExp(l, then));
    };
    xt.addEventListener('input', () => p.err(''));
    p.w.addEventListener('click', (e) => {
      if (e.target.closest('[data-pick]')) { done(groups[at]); return; }
      if (e.target.closest('[data-nearest]')) { take(null); return; }
      const tr = e.target.closest('tr[data-k]');
      if (tr) { at = Number(tr.getAttribute('data-k')); mark(); done(groups[at]); }
    });
    p.key = (c) => {
      if (c === 'ArrowDown' || c === 'ArrowUp') { at = clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, groups.length - 1); mark(); return true; }
      // رقم وانت على الجدول = بتكتب الصلاحية المطبوعة (الرقم بيروح للخانة)
      if (/^(Digit|Numpad)[0-9]$/.test(c) && document.activeElement !== xt) { xt.focus(); return false; }
      if (c === 'Enter') { if (xt.value.trim()) typed(); else if (document.activeElement && document.activeElement.hasAttribute('data-nearest')) take(null); else done(groups[at]); return true; }
      return false;
    };
    p.esc = () => take(null);
    mark();
    p.w.setAttribute('tabindex', '-1');
    p.w.focus();
  }
  // الصلاحية المكتوبة بالإيد، زي شاشة المشتريات: 03/2028 أو 3/28 أو 0328 أو 328 أو 032028 ← 'YYYY-MM'، وغير كده null
  function expText(v) {
    const s = ascii(v == null ? '' : v).replace(/\s/g, ''), m = /^(\d{1,2})[/\-.](\d{2}|\d{4})$/.exec(s) || /^(\d{2})(\d{2}|\d{4})$/.exec(s) || /^(\d)(\d{2})$/.exec(s);
    const mo = m ? Number(m[1]) : 0, yr = m ? (m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2])) : 0;
    return mo < 1 || mo > 12 || yr < 2000 || yr > 2099 ? null : yr + '-' + String(mo).padStart(2, '0');
  }
  // المرتجع: «ادخل تاريخ الصلاحية المطبوع على الصنف فى هيئة mm/yyyy» زي فارما فلاي، والرصيد بيرجع على الصلاحية دي.
  // جاهز فيه الأقرب اللي عليه رصيد (أو آخر واحدة اتسجلت) ومتعلّم، وتحت الصلاحيات المعروفة للصنف بدوسة. Esc أول مرة = السطر بيطلع
  function openRetExp(l, then, undo) {
    const list = Array.from(new Set(l.batches.filter((x) => x.x).map((x) => String(x.x).slice(0, 7)).concat(l.known))).sort().reverse().slice(0, 8);
    const first = l.rx || (l.batches.filter((x) => x.x && x.q > 0)[0] || {}).x || list[0] || '';
    const p = popup('retx', 'تاريخ الصلاحية', nameOut(l) +
      '<p class="sa-qtext">ادخل تاريخ الصلاحية المطبوع على الصنف فى هيئة mm/yyyy</p>' +
      field('الصلاحية', 'data-rx inputmode="numeric" dir="ltr" placeholder="mm/yyyy"', first ? mmyy(String(first).slice(0, 7)) : '', 'big') +
      (list.length ? '<div class="sa-chips">' + list.map((m) => '<button type="button" class="it-btn it-soft" data-m="' + esc(m) + '" dir="ltr">' + mmyy(m) + '</button>').join('') + '</div>' : '') +
      acts('موافق (Enter)'));
    const box = p.q('[data-rx]');
    const ok = (v) => {
      const x = expText(v == null ? box.value : v);
      if (!x) { p.err('اكتب الصلاحية زي 03/2028'); focusSel(box); return; }
      l.rx = x;
      close(p);
      changed(true);
      const now = new Date();
      if (l.rx < now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0')) flash('الصلاحية دي خلصت: المرتجع هيدخل على رصيد منتهي الصلاحية', true);
      if (then) then();
    };
    p.q('[data-ok]').onclick = () => ok();
    p.w.addEventListener('click', (e) => { const c = e.target.closest('[data-m]'); if (c) ok(mmyy(c.getAttribute('data-m'))); });
    p.key = (c) => (c === 'Enter' ? (ok(), true) : false);
    if (undo && !l.rx) p.esc = () => { close(p); undo(); flash('المرتجع محتاج تاريخ الصلاحية المطبوع على العلبة: السطر طلع', true); };
    focusSel(box);
  }
  // الصلاحية المقروية من الباركود المربع: زي فارما فلاي «Will use the given Expiry found on the label»؛ لو مش في الدفتر
  // «تاريخ الصلاحية المدخل غير مسجل بالنظام» (نعم = الاختيار من الموجود، لا = السطر بيطلع). فيه أقرب عليها رصيد = الجدول الأصفر
  function useLabel(l, then, undo) {
    const want = l.label;
    l.label = null;
    const same = l.batches.filter((x) => x.x && String(x.x).slice(0, 7) === want);
    const hit = same.filter((x) => x.q > 0)[0] || same[0];
    const pickList = () => { if (l.batches.length > 1) openExp(l, then); else then(); };
    if (!hit) {
      ask('تاريخ الصلاحية المدخل (' + mmyy(want) + ') غير مسجل بالنظام. هل تريد المتابعة؟', () => { expTask(l, { kind: 'unreg', month: want }); pickList(); }, undo);
      return;
    }
    const take = () => { l.batch = hit.id; l.x = hit.x; changed(true); flash('هيتباع بالصلاحية المطبوعة على الملصق: ' + mmyy(hit.x)); then(); };
    const before = l.batches.filter((y) => y !== hit && y.q > 0 && y.x && hit.x && y.x < hit.x);
    if (before.length) warnEarlier(l, before, () => { expTask(l, { kind: 'early', batch_id: hit.id }); take(); }, pickList); else take();
  }
  // زي فارما فلاي: البياع كمّل بعد التنبيه = مهمة في «قائمة المهام» («Expiry logic error» / «Non registered ExpiryDate»)
  // ساعة السؤال. الدفتر بيتأكد من الشرط بنفسه، والبيع مايستناش الرد ولا يقف لو فشل
  function expTask(l, x) {
    ui.call('/rpc/sale_expiry_task', { method: 'POST', body: { p: Object.assign({ item_id: l.id }, x) } }).catch(() => { /* المهمة مش أهم من البيعة */ });
  }
  // الجدول الأصفر: الصلاحيات الأقرب اللي عليها رصيد (التاريخ / الكمية / الأجزاء)؛ «رجوع للاختيار» عليها المؤشر
  function warnEarlier(l, before, go, back) {
    const row = (y) => {
      const packs = l.parts > 1 ? Math.floor(y.q / l.parts) : y.q, rest = l.parts > 1 ? Math.round((y.q - packs * l.parts) * 100) / 100 : 0;
      return '<tr><td dir="ltr">' + mmyy(y.x) + '</td><td dir="ltr">' + esc(packs) + '</td><td dir="ltr">' + esc(rest) + '</td></tr>';
    };
    const p = popup('early', 'تنبيه', '<p class="sa-qtext">يوجد تاريخ صلاحية يجب بيعه قبل التاريخ المدخل</p>' +
      '<div class="sa-list sa-early"><table><thead><tr><th>التاريخ</th><th>الكمية</th><th>الأجزاء</th></tr></thead><tbody>' + before.map(row).join('') + '</tbody></table></div>' +
      '<div class="sa-acts" data-keep><button type="button" class="it-btn" data-yes>كمّل بالتاريخ ده</button><button type="button" class="it-btn it-soft sa-ok" data-no>رجوع للاختيار</button></div>');
    const y = p.q('[data-yes]'), n = p.q('[data-no]');
    y.onclick = () => { close(p); go(); };
    n.onclick = () => { close(p); back(); };
    p.esc = () => n.click();
    p.key = (c) => {
      if (c === 'ArrowLeft' || c === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (c === 'KeyY') { y.click(); return true; }
      if (c === 'KeyN') { n.click(); return true; }
      if (c === 'Enter') { (document.activeElement === y ? y : n).click(); return true; }
      return false;
    };
    n.focus();
  }
  // «أدخل سعر البيع للصنف» («سعر متغيّر» و«أصناف متنوعة»)، وسعر الكارت جاهز
  function openPrice(l, again) {
    if (locked()) return;
    const p = popup('price', again ? 'أدخل سعر بيع جديد للصنف' : 'أدخل سعر البيع للصنف', nameOut(l) + numField(l.parts > 1 ? 'سعر العلبة' : 'السعر', 'data-p', l.price ? n2(cents(l.price)) : '', 'big') + acts('موافق (Enter)'));
    const box = p.q('[data-p]');
    const ok = () => {
      if (!isNum(box.value) || !(num(box.value) > 0)) { p.err('اكتب السعر'); focusSel(box); return; }
      const v = num(box.value), b = bill();
      close(p);
      let n = 0;
      b.lines.forEach((o) => { if (o === l || (o.id === l.id && o.vp && !o.noStock)) { o.price = v; n += 1; } });
      changed();
      if (n > 1) flash('السعر ده اتطبق على كل سطور الصنف في الفاتورة');
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (c) => (c === 'Enter' ? (ok(), true) : false);
    focusSel(box);
  }

  // «ادخل رقم التعريف الخاص بك» (فارما فلاي PosPIN): الرقم من «كروت الموظفين»، والدفتر بيقول اسم صاحبه. الرقم بيتخبّى زي كلمة السر،
  // والغلط مابيحفظش. Esc = رجوع للفاتورة
  function openPin(done) {
    const p = popup('pin', 'ادخل رقم التعريف الخاص بك', '<label class="sa-f big"><span>رقم التعريف</span><input data-pin type="password" inputmode="numeric" maxlength="12" autocomplete="off" dir="ltr"></label>' +
      '<p class="ag-muted sa-pinwho" data-pinwho></p>' + acts('موافق (Enter)'));
    const box = p.q('[data-pin]');
    let asking = false;
    const ok = async () => {
      const v = ascii(box.value).replace(/\s/g, '');
      if (!/^\d{1,12}$/.test(v)) { p.err('اكتب رقم التعريف (أرقام بس)'); focusSel(box); return; }
      if (asking) return;
      asking = true;
      p.err('');
      p.q('[data-pinwho]').textContent = 'بيتأكد…';
      try {
        const r = await ui.call('/rpc/sale_pin_check', { method: 'POST', body: { p_pin: v } });
        asking = false;
        if (pops.indexOf(p) < 0) return;
        close(p);
        done({ pin: v, name: (r && r.name) || '' });
      } catch (e) {
        asking = false;
        if (e.message === '401') return;
        p.q('[data-pinwho]').textContent = '';
        p.err(e.message);
        focusSel(box);
      }
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (c) => (c === 'Enter' ? (ok(), true) : false);
    focusSel(box);
  }
  // «ادخل الرقم المتسلسل للصنف» (صنف له رقم متسلسل) زي فارما فلاي، و«اختيار رقم متسلسل» من أرقام الكارت اللي لسه مااتباعتش.
  // الرقم اللي مش متسجل بيتسجل مع البيعة (ph.sale_serials)، و«من غير رقم» (Esc) السطر بيفضل من غير رقم. الرقم بيبان تحت اسم الصنف
  // وعلى الإيصال، وN على السطر بتغيّره
  function openSerial(l) {
    if (!l) { flash('ضيف صنف الأول', true); return; }
    if (!l.sn) { flash('الصنف ده مالوش رقم متسلسل (علّم عليه من كارت الصنف)', true); return; }
    if (locked()) return;
    const p = popup('serial', 'ادخل الرقم المتسلسل للصنف', nameOut(l) + field('الرقم المتسلسل', 'data-sn maxlength="25" dir="ltr"', l.serial || '', 'big') +
      '<div class="sa-sns"><b>اختيار رقم متسلسل</b><div class="sa-snlist" data-snlist>بيتحمّل…</div></div>' +
      acts('موافق (Enter)', '<button type="button" class="it-btn it-soft" data-close>من غير رقم (Esc)</button>'));
    const box = p.q('[data-sn]');
    let all = [];
    const usedHere = () => new Set(bill().lines.filter((o) => o !== l && o.serial).map((o) => o.serial.toLowerCase()));
    ui.call('/item_serials?item_id=eq.' + Number(l.id) + '&select=serial,sold&order=id.asc&limit=1000').then((r) => {
      all = r || [];
      const el = p.q('[data-snlist]');
      if (!el) return;
      const used = usedHere(), free = all.filter((x) => !x.sold && !used.has(String(x.serial).toLowerCase()));
      el.innerHTML = free.length ? free.map((x) => '<button type="button" class="it-btn it-soft" data-snpick="' + esc(x.serial) + '" dir="ltr">' + esc(x.serial) + '</button>').join('')
        : '<span class="ag-muted">مفيش أرقام فاضية في كارت الصنف: اكتب الرقم</span>';
    }).catch(() => { const el = p.q('[data-snlist]'); if (el) el.textContent = ''; });
    const ok = (v) => {
      const s = String(v == null ? box.value : v).trim();
      if (!s) { p.err('اكتب الرقم المتسلسل (أو «من غير رقم»)'); focusSel(box); return; }
      if (s.length > 25) { p.err('الرقم المتسلسل لحد 25 حرف'); focusSel(box); return; }
      if (usedHere().has(s.toLowerCase())) { p.err('الرقم ده على سطر تاني في الفاتورة'); focusSel(box); return; }
      const hit = all.find((x) => String(x.serial).toLowerCase() === s.toLowerCase());
      if (hit && hit.sold) { p.err('الرقم المتسلسل ده اتباع قبل كده'); focusSel(box); return; }
      l.serial = hit ? hit.serial : s;
      close(p);
      changed(true);   // الرقم المتسلسل مالوش دعوة بالقيمة: خصم الفاتورة بيفضل
    };
    p.q('[data-ok]').onclick = () => ok();
    p.w.addEventListener('click', (e) => { const b = e.target.closest('[data-snpick]'); if (b) ok(b.getAttribute('data-snpick')); });
    p.key = (c) => (c === 'Enter' ? (ok(), true) : false);
    focusSel(box);
  }

  // ------------------------------------------------------------------ مفاتيح الشاشة
  // «تغيير الكمية ـ الوحدة» (+): الأجزاء الأول (1 جاهز) وبعدين العبوات، وقيمتهم
  function openParts() {
    const b = bill(), i = chosen(), l = b.lines[i];
    if (!l) { flash('ضيف صنف الأول', true); return; }
    if (locked(b)) return;
    // زي فارما فلاي: صنف له تاريخ صلاحية وفي العبوة جزء واحد، كميته مابتتغيّرش غير بالمشرف (المالك أو المدير)؛ الباقي كل علبة بتنزل لوحدها بصلاحيتها
    if (l.hasX && l.parts === 1 && !isBoss()) { flash('هذا الصنف له تاريخ للصلاحية وموجود بالعبوة جزء واحد فلا يجوذ تغيير كميته لغير المشرفين', true); return; }
    const parts = l.parts > 1 && l.byUnit;
    const p = popup('parts', 'تغيير الكمية ـ الوحدة', nameOut(l) +
      '<div class="sa-two">' + numField('أجزاء', 'data-w' + (parts ? '' : ' readonly'), parts ? 1 : 0, 'big') + numField('العبوات', 'data-q', parts ? 0 : (l.packs || 1), 'big') + '</div>' +
      numField('بالقيمة', 'data-v', '', 'big') + acts('موافق (Enter)'));
    const w = p.q('[data-w]'), q = p.q('[data-q]'), out = p.q('[data-v]');
    const valueOf = (packs, units) => lineCents(Object.assign({}, l, { packs, units }));
    const worth = () => { out.value = n2(valueOf(num(q.value), num(w.value))); p.err(''); };
    // زي فارما فلاي: «بالقيمة» بتتكتب كمان (بيع بمبلغ): أكبر كمية قيمتها مش أكتر من المبلغ، بالأجزاء لو الصنف بيتباع بيها
    const byValue = () => {
      p.err('');
      if (!isNum(out.value) || !(num(out.value) > 0)) return;
      const want = cents(num(out.value));
      const one = parts ? valueOf(0, 1) : valueOf(1, 0);
      if (!(one > 0)) return;
      let n = Math.floor(want / one);
      while (n > 0 && valueOf(Math.floor(n / (parts ? l.parts : 1)), parts ? n % l.parts : 0) > want) n -= 1;
      if (!n) { p.err('المبلغ أقل من سعر ' + (parts ? 'ال' + l.unit : 'العبوة') + ' (' + n2(one) + ')'); return; }
      if (parts) { q.value = String(Math.floor(n / l.parts)); w.value = String(n % l.parts); } else q.value = String(n);
    };
    w.addEventListener('input', worth);
    q.addEventListener('input', worth);
    out.addEventListener('input', byValue);
    const ok = () => {
      if (!isNum(w.value) || !isNum(q.value)) { p.err('اكتب أرقام بس'); return; }
      let packs = num(q.value), units = parts ? num(w.value) : 0;
      if (packs < 0 || units < 0 || !Number.isInteger(packs) || !Number.isInteger(units)) { p.err('الكمية أرقام صحيحة من غير سالب'); return; }
      // زي فارما فلاي: الأجزاء أقل من أجزاء العلبة (مابتتحوّلش علب لوحدها)
      if (units >= l.parts) { p.err('القيمة المدخلة اكبر من عدد الأجزاء: هذا الصنف يحتوى على ' + l.parts + ' جزء بالعبوة'); focusSel(w); return; }
      if (!packs && !units) { p.err('اكتب الكمية'); return; }
      const apply = () => { l.packs = packs; l.units = units; changed(); };
      const want = packs * l.parts + units;
      const more = kind === 'sale' && l.track && !l.noStock && want > need(l) && want > avail(l, b);
      if (more && !can('sell_zero_stock')) { p.err(NOT.sell_zero_stock); focusSel(parts ? w : q); return; }
      close(p);
      // الكمية زادت وبقت أكتر من الموجود: فارما فلاي بيسأل «الكمية المدخلة غير مسجلة»
      if (more) {
        ask('الكمية المدخلة غير مسجلة (' + haveText(l, b) + '). تكمل؟', apply);
        return;
      }
      apply();
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (c) => {
      const a = document.activeElement;
      if (c === 'ArrowDown') { focusSel(a === w ? q : out); return true; }
      if (c === 'ArrowUp') { focusSel(a === out ? q : parts ? w : q); return true; }
      if (c === 'Enter') { ok(); return true; }
      return false;
    };
    worth();
    focusSel(parts ? w : q);
    if (!parts && l.parts > 1) p.err('الصنف ده مابيتباعش بالـ' + l.unit);
  }
  // «حذف صنف» (−): رقم صف الصنف، و1 جاهز زي فارما فلاي. Enter = «موافق» على طول من غير الماوس (طلبه 2026-12-14: «عايزك تحفز لي النعم
  // بحيث لما ادوس انتر»)، والزرار مكتوب عليه كده
  function openRemove() {
    const b = bill(), n = b.lines.length;
    if (!n) return;
    if (!allow('cancel_sales')) return;   // «الغاء او حذف المبيعات»: وإلا السطور تتمسح واحد واحد بدل الإلغاء
    if (locked(b)) return;
    const p = popup('remove', 'حذف صنف', numField('ادخل رقم صف الصنف المراد ازالته', 'data-n', 1, 'big') + acts('موافق (Enter)', '<button type="button" class="it-btn it-soft" data-close>إلغاء (Esc)</button>'));
    const box = p.q('[data-n]');
    const ok = () => {
      const k = num(box.value);
      if (!Number.isInteger(k) || k < 1 || k > n) { p.err('رقم الصف من 1 لـ ' + n); focusSel(box); return; }
      close(p);
      b.lines.splice(k - 1, 1);
      sel = -1;
      changed();
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (c) => (c === 'Enter' ? (ok(), true) : false);
    focusSel(box);
  }
  // «الأصناف سريعة البيع» (*): نفس شبكة «أعدادات الأصناف سريعة البيع» (quick.js). الأسهم تختار، Enter أو الضغطة تنزّل الصنف،
  // PageUp / PageDown أو 1-6 تقلب الصفحة. بتتفتح على آخر صفحة وخانة اتاخد منهم
  let quickAt = { page: 1, sel: { r: 0, c: 0 } }, quickWait = false;
  async function openQuick() {
    if (quickWait) return;
    const Q = window.AgzaQuick;
    let data = null;
    quickWait = true;
    try { data = await ui.call('/rpc/quick_grid', { method: 'POST', body: {} }); } catch (e) { if (e.message !== '401') flash(e.message, true); return; } finally { quickWait = false; }
    if (!isMine() || pops.length) return;
    if (!data || !data.items.length) { flash('مفيش أصناف سريعة البيع لسه: «الأصناف ← عمليات أخرى ← أعدادات الأصناف سريعة البيع»', true); return; }
    const p = popup('quick', 'الأصناف سريعة البيع', '<div class="qk-board"></div><div class="qk-pages"></div>', true);
    let page = quickAt.page, spot = quickAt.sel;
    // العلامة على خانة فاضية: Enter مابيعملش حاجة ومش باين ليه. بتبدأ على أول صنف (في الصفحة دي، أو أول صفحة فيها أصناف)
    if (!Q.at(data, page, spot.r, spot.c)) {
      const order = (x) => [x.page === page ? 0 : 1, x.page, x.row, x.col], f = data.items.slice().sort((a, b) => { const A = order(a), B = order(b), i = A.findIndex((v, j) => v !== B[j]); return i < 0 ? 0 : A[i] - B[i]; })[0];
      if (f) { page = f.page; spot = { r: f.row, c: f.col }; }
    }
    const draw = () => { p.q('.qk-board').innerHTML = Q.gridHtml(data, page, spot, esc); p.q('.qk-pages').innerHTML = Q.tabsHtml(data, page, esc); };
    const take = () => {
      const q = Q.at(data, page, spot.r, spot.c);
      if (!q) return;
      quickAt = { page, sel: spot };
      close(p);
      addCode(String(q.item_id));
    };
    p.w.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-page]');
      if (tab) { page = Number(tab.getAttribute('data-page')); draw(); return; }
      const cell = e.target.closest('.qk-cell');
      if (cell) { spot = { r: Number(cell.getAttribute('data-r')), c: Number(cell.getAttribute('data-c')) }; draw(); take(); }
    });
    p.key = (c) => {
      if (c === 'Enter') { take(); return true; }
      const next = Q.step(c, data, page, spot);
      if (!next) return false;
      page = next.page; spot = next.sel; draw();
      return true;
    };
    draw();
    p.w.tabIndex = -1;
    p.w.focus();          // مافيش حروف تتكتب في خانة الكود اللي ورا
  }
  // «مبيعات غير مكودة» (/): الكمية وسعر الوحدة، وبتنزل سطر على «أصناف متنوعة» (الكود 1) من غير حركة مخزون
  let uncodedWait = false;
  async function openUncoded() {
    // فارما فلاي: المرتجع غير المكود للمشرف بس (المالك والمدير)
    if (kind === 'return' && ui.session && !['owner', 'manager'].includes(ui.session.role)) { flash('لا يمكن قبول مرتجعات اصناف غير مكودة لغير المشرفين', true); return; }
    if (uncodedWait || pops.some((x) => x.name === 'uncoded') || locked() || holdOn()) return;   // «/» مرتين ورا بعض: شباك واحد
    if (!misc) {
      uncodedWait = true;
      try { misc = await fetchItem('1'); } catch (e) { flash(e.message, true); return; } finally { uncodedWait = false; }
      if (!misc || !misc.pass_through) { misc = null; flash('مفيش «أصناف متنوعة» (الكود 1) في الدفتر', true); return; }
      if (!isMine() || pops.length) return;
    }
    const p = popup('uncoded', 'مبيعات غير مكودة', '<div class="sa-two">' + numField('الكمية', 'data-q', 1, 'big') + numField('سعر الوحدة', 'data-p', '', 'big') + '</div>' + acts('موافق'));
    const q = p.q('[data-q]'), price = p.q('[data-p]');
    const ok = () => {
      const n = num(q.value), v = num(price.value);
      if (!isNum(q.value) || !Number.isInteger(n) || n < 1) { p.err('الكمية رقم صحيح'); focusSel(q); return; }
      // صفر مقبول: «دفع حساب عميل من فاتورة المبيعات» (طلبه 2026-12-15) = «/» بصفر ثم «مبيعات آجلة» والمبلغ في «المدفوع بواسطة العميل»
      if (!isNum(price.value) || !(v >= 0)) { p.err('اكتب السعر'); focusSel(price); return; }
      close(p);
      const l = lineOf(misc);
      l.packs = n; l.price = v;
      bill().lines.push(l);
      sel = bill().lines.length - 1;
      changed();
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (c) => {
      if (c !== 'Enter') return false;
      if (document.activeElement === q) focusSel(price); else ok();
      return true;
    };
    focusSel(price);
  }
  // خانتين الخصم (F2، وجوه شباك الآجل): نسبة أو قيمة، واللي يتكتب في واحدة يفضّي التانية. بالسالب = «زيادة» زي فارما فلاي
  const discFields = (b) => '<div class="sa-two">' + numField('نسبة الخصم', 'data-pc', '') + numField('الخصم بالقيمة', 'data-am', b.disc ? n2(cents(b.disc)) : '') + '</div>';
  function discBind(p, b, changedFn) {
    const pc = p.q('[data-pc]'), am = p.q('[data-am]'), first = am.value;
    let touched = false, card = false;
    pc.addEventListener('input', () => { noPct(pc); touched = true; card = false; am.value = ''; changedFn(); });
    am.addEventListener('input', () => { touched = true; card = false; pc.value = ''; changedFn(); });
    return {
      pc, am, touched: () => touched,
      // «نسبة الخصم الممنوحة للعميل» من كارته (فارما فلاي DiscountRule): بتتحط لوحدها، والكتابة في الخانة بتبدّلها
      card: () => card,
      byCard(pct) { touched = true; card = true; am.value = ''; pc.value = String(pct); changedFn(); },
      // النسبة المكتوبة فوق 100%: فارما فلاي بيرفضها بجملتها
      over100: () => touched && !!pc.value.trim() && isNum(pc.value) && num(pc.value) > 100,
      // الخصم بالقروش (موجب = خصم، سالب = زيادة)، أو null لو الكتابة غلط
      value() {
        if (!touched) return discC(b);
        if (pc.value.trim()) return isNum(pc.value) ? roundD(b, rnd((grossC(b) + riseC(b)) * num(pc.value) / 100)) : null;
        return isNum(am.value) ? roundD(b, cents(num(am.value))) : null;
      },
      // الخانتين زي ما كانوا لما الشباك اتفتح (زرار اتداس بيرجّع اللي اتكتب)
      reset() { touched = false; card = false; pc.value = ''; am.value = first; }
    };
  }
  // الأزرار السريعة (زي كاشير السيستم #517؛ طلبه 2026-12-08: «إضافة نص وإضافة جنيه وإضافة 2 جنيه وخصم نص وخصم 2 جنيه وخصم جنيه»):
  // «خصم» ½ 1 2 3 و«زوّد» ½ 1 2 3، و«تقريب لـ5» لتحت ولفوق. المفاتيح بمكان الحرف على الكيبورد (فالعربي شغال)، ومش أرقام عشان الأرقام
  // بتتكتب في الخانات: الصف اللي فوق = خصم، الصف الأوسط = زيادة، Z وX = التقريب. القيمة بالقروش: موجب = خصم، سالب = زيادة
  const QUICK = [['KeyQ', 'Q', 50], ['KeyW', 'W', 100], ['KeyE', 'E', 200], ['KeyR', 'R', 300], ['KeyA', 'A', -50], ['KeyS', 'S', -100], ['KeyD', 'D', -200], ['KeyF', 'F', -300]];
  const frac = (c) => (c === 50 ? '½' : String(c / 100));
  const quickHtml = () => '<div class="sa-quick">' + [1, -1].map((sg) => '<div>' + QUICK.filter((q) => Math.sign(q[2]) === sg).map(([, k, c]) =>
    '<button type="button" data-quick="' + c + '"><span>' + (sg > 0 ? 'خصم' : 'زوّد') + '</span> <b dir="ltr">' + frac(Math.abs(c)) + '</b><kbd dir="ltr">' + k + '</kbd></button>').join('') + '</div>').join('') +
    '</div><div class="sa-round"></div>';
  // «تقريب لـ5»: الفاتورة لأقرب 5 جنيه تحت وفوق، و«disc» = اللي يتزوّد على الخصم عشان توصل (موجب = خصم، سالب = زيادة)
  function roundOptions(due) {
    if (!(due > 0)) return [];
    const down = Math.floor(due / 500) * 500, up = Math.ceil(due / 500) * 500, out = [];
    if (down !== due && down > 0) out.push({ to: down, disc: due - down });
    if (up !== due) out.push({ to: up, disc: due - up });
    return out;
  }
  let opened = { c: '', at: 0 };   // آخر حرف اتداس على الشاشة نفسها وإمتى: الحرف اللي فتح الشباك (S = حفظ) مايدوسش زرار جوه
  // اللي الزرار اختاره رقم واحد للفاتورة كلها، وبيبدّل اللي اتكتب، والكتابة بتبدّله تاني. الدوسة التانية على نفس الزرار بترجّعه، إلا في
  // شباك F2 (instant): هناك الزرار بيتطبّق على الفاتورة على طول والشباك بيتقفل
  function adjustBar(p, b, d, changedFn, instant) {
    const bar = p.q('.sa-quick'), rounds = p.q('.sa-round');
    let quick = null, round = null;   // round = { disc: خصم الفاتورة بعد التقريب، rel: اللي الزرار بيوريه }
    const typed = () => { const v = d.value(); return v == null ? discC(b) : v; };
    // الخصم مايعدّيش الفاتورة (زي المكتوب)
    const value = () => (quick != null ? roundD(b, Math.min(quick, grossC(b))) : round != null ? round.disc : d.value());
    const marks = () => bar.querySelectorAll('[data-quick]').forEach((x) => x.classList.toggle('on', quick != null && Number(x.getAttribute('data-quick')) === quick));
    const drawRounds = () => {
      const opts = round == null ? roundOptions(taxedC(b) - (quick != null ? value() : typed())) : [{ to: taxedC(b) - round.disc, disc: round.rel }];
      rounds.innerHTML = opts.map((o, i) => '<button type="button" class="' + (round == null ? '' : 'on') + '" data-round="' + o.disc + '"><span>تقريب لـ</span> <b dir="ltr">' + n2(o.to) +
        '</b> <small><span>' + (o.disc > 0 ? 'خصم' : 'زيادة') + '</span> <b dir="ltr">' + n2(Math.abs(o.disc)) + '</b></small><kbd dir="ltr">' + (i ? 'X' : 'Z') + '</kbd></button>').join('');
    };
    const done = () => { drawRounds(); marks(); changedFn(); if (instant) instant(); };
    const pickQuick = (c) => {
      quick = !instant && quick === c ? null : c;
      round = null;
      d.reset();
      if (quick != null) d.am.value = n2(quick);
      done();
    };
    const pickRound = (x) => {
      if (round != null) round = null;
      else {
        const rel = Number(x.getAttribute('data-round'));
        round = { disc: (quick != null ? value() : typed()) + rel, rel };
        if (quick != null) { quick = null; d.reset(); }
      }
      done();
    };
    const tap = (e, go) => {
      e.stopPropagation();
      if (e.detail > 1) return;          // الدبل كليك دوسة واحدة
      if (instant) deafen();             // الشباك بيتقفل بعد أول دوسة: التانية ماتنزلش على الفاتورة اللي تحته
      go();
    };
    bar.addEventListener('click', (e) => { const x = e.target.closest('[data-quick]'); if (x) tap(e, () => pickQuick(Number(x.getAttribute('data-quick')))); });
    rounds.addEventListener('click', (e) => { const x = e.target.closest('[data-round]'); if (x) tap(e, () => pickRound(x)); });
    drawRounds();
    return {
      value, picked: () => quick != null || round != null,
      clear() { quick = null; round = null; drawRounds(); marks(); },
      // حرف زرار؟ true لو كان
      key(c, e) {
        const q = QUICK.find((x) => x[0] === c), z = c === 'KeyZ' || c === 'KeyX';
        if (!q && !z) return false;
        // حرف متساب مضغوط، أو الحرف اللي لسه فاتح الشباك ده: مش دوسة على الزرار
        if ((e && e.repeat) || (c === opened.c && Date.now() - opened.at < 700)) return true;
        if (q) pickQuick(q[2]);
        else { const x = rounds.querySelectorAll('[data-round]')[c === 'KeyZ' ? 0 : 1]; if (x) pickRound(x); }
        return true;
      }
    };
  }
  // الدوسة التانية من دبل كليك (والـdblclick اللي بعدها) ماتتسمعش: الشباك اتقفل والفاتورة تحت الماوس
  function deafen() {
    const at = Date.now();
    const eat = (e) => { if (e.type === 'dblclick' || e.detail > 1 || (e.detail === 1 && Date.now() - at < 250)) { e.preventDefault(); e.stopImmediatePropagation(); } };
    window.addEventListener('click', eat, true);
    window.addEventListener('dblclick', eat, true);
    setTimeout(() => { window.removeEventListener('click', eat, true); window.removeEventListener('dblclick', eat, true); }, 700);
  }
  // «أقصى نسبة خصم» (اعدادات فلاى ← خيارات التشغيل، زي MaximumDiscount في فارما فلاي): الجملة لو الخصم أعلى منها، وإلا ''.
  // الزيادة (بالسالب) مالهاش حد، والمالك مستثنى زي باقي الصلاحيات
  // التوصيل: «أقصى نسبة خصم على مبيعات التوصيل» (HDDiscount) لو متسجلة، وغير كده زي باقي المبيعات
  function overMax(v, how) {
    const own = !rinfo ? 0 : how === 'hd' ? Number(rinfo.hd_max_discount) : how === 'credit' ? Number(rinfo.credit_max_discount) : 0;   // حد لوحده للتوصيل وللآجل
    const max = own > 0 ? own : rinfo ? Number(rinfo.max_discount) : 0, s = ui && ui.session;
    // زي فارما فلاي (DiscountOnItems): الخصم على الأصناف بإيد البياع بيتحسب مع خصم الفاتورة من الإجمالي قبل الخصم
    const hand = bill().lines.reduce((t, l) => t + (handOf(l) ? baseCents(l) - lineCents(l) : 0), 0), g = grossC(bill()) + hand;
    if (!(max > 0) || !(v > 0) || !(g > 0) || (s && s.role === 'owner')) return '';
    if ((v + hand) * 100 <= g * max + 0.5 + roundStep() * 100) return '';   // كسر تقريب الإجمالي مش خصم زيادة
    return 'نسبة الخصم اعلى من الخصم المسموح' + (how === 'credit' ? ' على المبيعات الآجلة' : how === 'cash' ? ' على المبيعات النقدية' : how === 'hd' ? ' على مبيعات التوصيل' : '') + ' (' + max + '%): يجب تقليل نسبة الخصم';
  }
  // نسبة فوق 100% أو أعلى من المسموح: الجملة (والشباك بيقولها)، وإلا ''
  const discErr = (d, v, how) => (d && d.over100() ? 'لا يمكن ادخال نسبة خصم اكبر من 100%' : overMax(v, how));
  function openDiscount() {
    const b = bill();
    const ret = kind === 'return';   // زي فارما فلاي: المرتجع ليه خصم كمان (اللي بيرجع للعميل الصافي)
    if (!b.lines.length) { flash('ضيف صنف الأول', true); return; }
    if (!allow('sales_discount') || locked(b)) return;
    const p = popup('disc', 'خصم', discFields(b) + (ret ? '' : quickHtml()) + shown('بعد الخصم', 'data-v', 'big') + acts('موافق (Enter)'));
    const out = p.q('[data-v]');
    let d = null, bar = null;
    const val = () => (bar ? bar.value() : d.value());
    const worth = () => { const v = val(); out.textContent = v == null ? '—' : n2(taxedC(b) - v); p.err(''); };
    const ok = () => {
      const v = val();
      if (v == null) { p.err('اكتب أرقام بس'); return; }
      const er = ret ? (d.over100() ? 'لا يمكن ادخال نسبة خصم اكبر من 100%' : v < 0 ? 'الخصم على المرتجع مايبقاش بالسالب' : '') : discErr(d, v, '');
      if (er) { p.err(er); return; }
      if (v > grossC(b)) { p.err('الخصم أكبر من الفاتورة'); return; }
      close(p);
      setDisc(b, v);
      changed(true);
    };
    d = discBind(p, b, () => { if (bar) bar.clear(); worth(); });
    if (!ret) bar = adjustBar(p, b, d, worth, ok);   // الزرار بيتطبّق على الفاتورة على طول
    p.q('[data-ok]').onclick = ok;
    p.key = (c, e) => {
      if (bar && bar.key(c, e)) return true;
      const a = document.activeElement;
      if (c === 'ArrowDown' && a === d.pc) { focusSel(d.am); return true; }   // زي فارما فلاي: ↓ من النسبة للقيمة، ↑ ترجع
      if (c === 'ArrowUp' && a === d.am) { focusSel(d.pc); return true; }
      if (c !== 'Enter') return false;
      if (a && a.matches('[data-quick], [data-round]')) { a.click(); return true; }
      if (a === d.pc && !d.pc.value.trim()) focusSel(d.am); else ok();       // «F2، Enter» يروح للقيمة
      return true;
    };
    worth();
    focusSel(d.pc);
  }
  // «اضافة خصم على صنف» (Shift+F2 أو دوسة على خانة «خصم» في السطر؛ فارما فلاي frmPosDiscount): نسبة أو قيمة على السطر المختار، وبتبدّل
  // العرض لو عليه عرض. «لا يمكن عمل خصم على صنف سعر بيعه صفر» و«أقصى نسبة خصم» زي فارما فلاي. لمستنا: قيمة الصنف قبل وبعد، و«شيل الخصم»
  function openItemDisc(line) {
    const b = bill(), l = line || b.lines[chosen()];
    if (kind === 'return') { flash('الخصم على صنف في البيع بس: المرتجع خصمه على الفاتورة كلها (F2)', true); return; }
    if (!l) { flash('ضيف صنف الأول', true); return; }
    if (!(cents(l.price) > 0)) { flash('لا يمكن عمل خصم على صنف سعر بيعه صفر', true); return; }
    if (!allow('sales_discount') || locked(b)) return;
    const base = baseCents(l), had = handOf(l);
    const p = popup('ldisc', 'اضافة خصم على صنف', nameOut(l) +
      '<div class="sa-two">' + numField('نسبة الخصم', 'data-pc', had ? String(had) : '') + numField('الخصم بالقيمة', 'data-am', '') + '</div>' +
      (offOf(l) ? '<p class="sa-tip">عليه عرض «' + esc(l.offName) + '» <b dir="ltr">' + esc(offOf(l)) + '%</b>: الخصم ده بيبدّله</p>' : '') +
      '<div class="sa-two">' + shown('قيمة الصنف', 'data-b') + shown('بعد الخصم', 'data-v', 'big') + '</div>' +
      acts('موافق (Enter)', (had ? '<button type="button" class="it-btn it-soft" data-off>شيل الخصم</button>' : '') + '<button type="button" class="it-btn it-soft" data-close>خروج</button>'));
    const pc = p.q('[data-pc]'), am = p.q('[data-am]'), out = p.q('[data-v]');
    p.q('[data-b]').textContent = n2(base);
    // النسبة برقمين بعد العلامة (زي عمود الخصم في الدفتر)، والقيمة بتتحوّل لنسبة من قيمة الصنف؛ null = كتابة غلط، 0 = فاضي
    const pct = () => {
      if (pc.value.trim()) return isNum(pc.value) ? Math.round(num(pc.value) * 100) / 100 : null;
      if (am.value.trim()) return isNum(am.value) ? Math.round(cents(num(am.value)) * 10000 / base) / 100 : null;
      return 0;
    };
    const after = (o) => (o > 0 ? rnd(base * (100 - o) / 100) : base);
    const worth = () => { const o = pct(); out.textContent = o == null ? '—' : n2(after(Math.min(Math.max(o, 0), 100))); p.err(''); };
    pc.addEventListener('input', () => { noPct(pc); am.value = ''; worth(); });
    am.addEventListener('input', () => { pc.value = ''; worth(); });
    const set = (o) => {
      close(p);
      const inv = !!b.disc;
      l.hd = o > 0 ? o : 0;
      changed();   // زي أي تغيير في السطور: خصم الفاتورة بيتشال
      if (!inv) flash(o > 0 ? 'خصم ' + o + '% على ' + l.name : 'الخصم على ' + l.name + ' اتشال');
    };
    const ok = () => {
      const o = pct();
      if (o == null) { p.err('اكتب أرقام بس'); return; }
      if (o < 0) { p.err('الخصم على الصنف مايبقاش بالسالب'); return; }
      if (am.value.trim() && cents(num(am.value)) > base) { p.err('الخصم أكبر من قيمة الصنف'); return; }
      if (o > 100) { p.err('لا يمكن ادخال نسبة خصم اكبر من 100%'); return; }
      const max = rinfo ? Number(rinfo.max_discount) : 0, s = ui && ui.session;
      if (max > 0 && o > max && !(s && s.role === 'owner')) { p.err('نسبة الخصم اعلى من الخصم المسموح (' + max + '%): يجب تقليل نسبة الخصم'); return; }
      if (o === had) { close(p); return; }
      if (o < had || l.noStock || (s && s.role === 'owner')) { set(o); return; }
      // «نسبة الخصم تعدت النسبة المتاحة»: الخصم ده مايسيبش «أدنى ربح» المتسجل في «اعدادات فلاى»
      if (p.asking) return;
      p.asking = true;
      ui.call('/rpc/discount_ok', { method: 'POST', body: { p_item: Number(l.id), p_pct: o, p_price: Number(l.price) } })
        .then((ok) => { p.asking = false; if (!out.isConnected) return; if (ok === false) p.err('نسبة الخصم تعدت النسبة المتاحة: يجب تقليل نسبة الخصم'); else set(o); })
        .catch((e) => { p.asking = false; if (out.isConnected) p.err(e.message); });
    };
    p.q('[data-ok]').onclick = ok;
    if (had) p.q('[data-off]').onclick = () => set(0);
    p.key = (c) => {
      const a = document.activeElement;
      if (c === 'ArrowDown' && a === pc) { focusSel(am); return true; }   // زي شباك الخصم: ↓ من النسبة للقيمة، ↑ ترجع
      if (c === 'ArrowUp' && a === am) { focusSel(pc); return true; }
      if (c !== 'Enter') return false;
      if (a && a.matches('[data-off]')) { a.click(); return true; }
      if (a === pc && !pc.value.trim() && !had) focusSel(am); else ok();
      return true;
    };
    worth();
    focusSel(pc);
  }
  // «مبيعات نقدية» (C): القيمة، والأزرار السريعة، والمدفوع (جاهز ومتعلّم وبيمشي مع القيمة لحد ما يتكتب فيه)، والباقي؛ Enter يحفظ،
  // و«[F2] Extra» يفتح خانتين الخصم زي فارما فلاي
  // «كاشير منفصل» (فارما فلاي SeparateCashier، اعداد للجهاز من «اعدادات فلاى ← خيارات التشغيل»): «نقدية» من الجهاز ده بتتحفظ مستنية الكاشير
  // من غير فلوس، والبون بيتطبع برقم الفاتورة باركود؛ الكاشير بيستلم من «مبيعات نقدية لم تسدد» بالاسكانر
  function toCashier() { try { return localStorage.getItem('agza.device.cashier') === '1'; } catch (e) { return false; } }
  function openCash() {
    const b = bill();
    if (!b.lines.length) { flash('ضيف صنف الأول', true); return; }
    if (resend()) return;   // فاتورة مستنية الرد: بتتبعت تاني بنفس اللي اتبعت
    const ret = kind === 'return';
    if (!ret && !allow('sell_cash')) return;
    if (!ret && toCashier()) { save({ how: 'cashier', paid: 0, change: 0, pays: [] }); return; }
    // كارت / محفظة / InstaPay (فارما فلاي «كروت ائتمان»: القيمة والرقم): طرق الدفع اللي ليها حساب في الدفتر، والباقي نقدي
    const cards = !ret && rinfo && Array.isArray(rinfo.pay_methods) ? rinfo.pay_methods : [];
    // كوبون هدية (فارما فلاي: رقم الكوبون ← «رصيد الكوبون: … باسم: …» وقيمة الكوبون): بيبان لو فيه كوبونات عليها رصيد
    const cpOn = !ret && !!(rinfo && rinfo.coupons);
    const pms = cpOn ? cards.concat([{ code: 'coupon', name: 'كوبون' }]) : cards;
    const splitName = (cards.length ? 'كارت / محفظة' : '') + (cpOn ? (cards.length ? ' / ' : '') + 'كوبون' : '');
    // «اختيار عميل نقدى» (فارما فلاي frmPOSCashIn: «كود العميل» و«اسم العميل»، وخصمه من كارته): لو «استخدام العملاء النقدى» مفتوح في الإعدادات
    const ccOn = !ret && !!(rinfo && rinfo.cash_customers), ccMust = ccOn && !!rinfo.cash_customer_must;
    const ccRow = !ccOn ? '' : '<div class="sa-two sa-ccrow">' + field('كود العميل' + (ccMust ? ' *' : ''), 'data-ccode inputmode="numeric" dir="ltr"', b.ccust ? b.ccust.code : '') +
      '<div class="mic-row">' + field('اسم العميل', 'data-cname dir="auto"', b.ccust ? b.ccust.name : '') + M.mic('.sa-pop[data-name="cash"] input[data-cname]', 'قول اسم العميل') + '</div></div>' +
      '<div class="sa-hits sa-chits hidden"></div><p class="sa-cpst" data-ccst role="status"></p>';
    const p = popup('cash', ret ? 'مرتجع نقدي' : 'مبيعات نقدية', shown(ret ? 'قيمة المرتجع' : 'قيمة المبيعات', 'data-v', 'huge') + ccRow +
      (ret ? '' : quickHtml()) + '<div class="sa-extra hidden">' + discFields(b) + '</div>' +
      (pms.length ? '<div class="sa-split hidden">' + pms.map((m) => m.code === 'coupon'
        // الكوبون: الرقم الأول (الاسكانر بيكتبه من الباركود المطبوع عليه) وبعده القيمة
        ? '<div class="sa-prow sa-cprow">' + field('رقم الكوبون', 'data-pref="coupon" maxlength="30" dir="ltr"', '') + numField('قيمة الكوبون', 'data-pm="coupon"', '') +
          '</div><p class="sa-cpst" data-cpst role="status"></p>'
        : '<div class="sa-prow">' + numField(esc(m.name), 'data-pm="' + esc(m.code) + '"', '') +
          field('رقم الكارت / العملية', 'data-pref="' + esc(m.code) + '" maxlength="40" dir="ltr"', '') + '</div>').join('') + '</div>' : '') +
      // «المدفوع» و«الباقى» جنب بعض: الباقى بيبان من غير سحب على شاشة 768
      (ret ? '' : '<div class="pay-two">' + numField('المدفوع', 'data-paid', '', 'huge sa-paidf') + shown('الباقى', 'data-rest', 'huge') + '</div>') +
      acts('موافق (Enter)', '<button type="button" class="it-btn it-soft" data-extra>خصم إضافي [F2]</button>' +
        (pms.length ? '<button type="button" class="it-btn it-soft" data-split>' + splitName + ' <kbd dir="ltr">F3</kbd></button>' : '') +
        (ret ? '' : '<button type="button" class="it-btn it-soft" data-part>جزء من الثمن <kbd dir="ltr">F4</kbd></button>')));
    p.w.classList.add('pay');   // نفس شكل شبابيك الدفع (طلبه 2026-12-15)
    const out = p.q('[data-v]'), paid = p.q('[data-paid]'), rest = p.q('[data-rest]'), extra = p.q('.sa-extra'), split = p.q('.sa-split');
    // مبالغ الكارت / المحفظة بالقرش (NaN = مكتوب غلط)
    const other = () => pms.reduce((s, m) => { const t = p.q('[data-pm="' + m.code + '"]').value.trim(); return s + (!t ? 0 : isNum(t) ? cents(num(t)) : NaN); }, 0);
    let typedPaid = false, d = null, bar = null;
    const discNow = () => (bar ? bar.value() : d ? d.value() : roundD(b, 0));
    const worth = () => {
      const v = discNow(), due = v == null ? null : taxedC(b) - v;
      out.textContent = due == null ? '—' : n2(due);
      if (!paid) return;
      const o = other(), cashDue = due == null || isNaN(o) ? null : due - o;   // النقدي = القيمة ناقص الكارت / المحفظة
      if (!typedPaid && cashDue != null) paid.value = n2(Math.max(0, cashDue));
      const r = cashDue != null && isNum(paid.value) ? cents(num(paid.value)) - cashDue : null;
      rest.textContent = r == null ? '—' : n2(r);
      rest.classList.toggle('short', r != null && r < 0);
    };
    const back = () => focusSel(paid || p.q('[data-ok]'));
    const cpRef = p.q('[data-pref="coupon"]'), cpAmt = p.q('[data-pm="coupon"]'), cpSt = p.q('[data-cpst]');
    let cpn = null;   // آخر كوبون اتدوّر عليه: { serial, balance, holder, expired } أو { serial, none }
    const cpText = (c) => (c.none ? 'مفيش كوبون بالرقم ده' : c.expired ? 'الكوبون ده صلاحيته خلصت' : Number(c.balance) <= 0 ? 'الكوبون ده رصيده خلص'
      : 'رصيد الكوبون: ' + n2(cents(c.balance)) + (c.holder ? '   باسم: ' + c.holder : ''));
    const cpBad = (c) => !c || c.none || c.expired || Number(c.balance) <= 0;
    const lookCpn = () => {
      const sn = cpRef ? cpRef.value.trim() : '';
      if (!sn) { cpn = null; if (cpSt) { cpSt.textContent = ''; cpSt.classList.remove('ag-err'); } return Promise.resolve(null); }
      if (cpn && cpn.serial === sn) return Promise.resolve(cpn);
      cpSt.textContent = 'بدوّر على الكوبون…';
      cpSt.classList.remove('ag-err');
      return ui.call('/rpc/gift_card_info', { method: 'POST', body: { p_serial: sn } }).then((r) => {
        if (cpRef.value.trim() !== sn) return cpn;   // الرقم اتغيّر وهو بيدوّر
        cpn = r && r.serial ? r : { serial: sn, none: true };
        cpSt.textContent = cpText(cpn);
        cpSt.classList.toggle('ag-err', cpBad(cpn));
        // القيمة لوحدها: على قد رصيد الكوبون أو اللي فاضل على الفاتورة
        if (!cpBad(cpn) && !cpAmt.value.trim()) {
          const v = discNow(), rest = v == null ? 0 : taxedC(b) - v - other();
          if (!isNaN(rest)) { cpAmt.value = n2(Math.max(0, Math.min(cents(cpn.balance), rest))); worth(); }
        }
        return cpn;
      }).catch((e) => { if (e && e.message !== '401') { cpSt.textContent = e.message || String(e); cpSt.classList.add('ag-err'); } return null; });
    };
    if (cpRef) {
      cpRef.addEventListener('input', () => { cpn = null; cpSt.textContent = ''; cpSt.classList.remove('ag-err'); });
      cpRef.addEventListener('change', () => { lookCpn(); });
    }
    d = discBind(p, b, () => { if (bar) bar.clear(); p.err(''); worth(); });
    if (!ret) {
      bar = adjustBar(p, b, d, () => { p.err(''); worth(); back(); });
      paid.addEventListener('input', () => { typedPaid = true; p.err(''); worth(); });
      if (split) split.addEventListener('input', () => { p.err(''); worth(); });
    }
    // العميل النقدي: بكوده (أو باركود كارته) أو بجزء من اسمه / تليفونه، وخصمه من كارته بيتحط لوحده لو مفيش خصم اتعمل (زي خصم العميل الآجل)
    const ccode = p.q('[data-ccode]'), cname = p.q('[data-cname]'), clist = p.q('.sa-chits'), ccst = p.q('[data-ccst]');
    let cc = ccOn && b.ccust ? b.ccust : null, chits = [], cat = 0, cseq = 0, ctimer = 0, cwait = false, cgo = false;   // cwait/cgo: Enter قبل ما البحث يرد
    const ccSay = () => { if (ccst) ccst.textContent = cc ? 'العميل النقدي: ' + cc.name + (cc.disc ? ' · خصمه ' + cc.disc + '% على الفاتورة' : ' · مالوش خصم على كارته') : ''; };
    const ccDisc = (c) => {
      if (!d) return;
      if (c && c.disc > 0 && (d.card() || (!d.touched() && !cents(b.disc) && !(bar && bar.picked())))) d.byCard(c.disc);
      else if (!(c && c.disc > 0) && d.card()) d.reset();
      worth();
    };
    const ccHide = () => { chits = []; if (clist) { clist.classList.add('hidden'); clist.innerHTML = ''; } };
    const ccShow = () => {
      clist.classList.toggle('hidden', !chits.length);
      clist.innerHTML = chits.map((c, i) => '<button type="button" class="' + (i === cat ? 'on' : '') + '" data-h="' + i + '"><span dir="auto">' + esc(c.name) + '</span><small>كود <bdi dir="ltr">' + esc(c.code) + '</bdi>' +
        (c.disc ? ' · خصم ' + esc(c.disc) + '%' : '') + (c.phone ? ' · <bdi dir="ltr">' + esc(c.phone) + '</bdi>' : '') + '</small></button>').join('');
    };
    const ccChoose = (c) => {
      if (!c.active) { p.err('العميل ده محذوف'); return; }
      clearTimeout(ctimer); cseq += 1; cwait = false;
      cc = { id: c.id, code: c.code, name: c.name, disc: c.disc };
      ccode.value = c.code; cname.value = c.name; ccHide(); p.err(''); ccDisc(cc); ccSay();
      focusSel(paid);
    };
    const ccDrop = () => { if (cc) { cc = null; ccDisc(null); ccSay(); } };
    const ccByCode = () => {
      const t = ascii(ccode.value).trim();
      if (!t) { focusSel(cname); return; }
      if (!/^\d+$/.test(t)) { p.err('الكود أرقام بس'); return; }
      const m = CARD_RX.exec(t);   // باركود الكارت المطبوع
      findCustomers(m ? String(Number(m[1])) : t, true, true, !!m).then((r) => { if (r[0]) ccChoose(r[0]); else p.err('مفيش عميل نقدي بالكود ده'); }).catch((e) => p.err(e.message));
    };
    if (ccode) {
      ccode.addEventListener('input', () => { if (nameNotCode(ccode, cname)) return; ccDrop(); ccHide(); });
      cname.addEventListener('input', () => {
        ccDrop(); cat = 0; clearTimeout(ctimer);
        const q = cname.value.trim(), my = ++cseq;
        cgo = false; cwait = q.length > 1;
        if (!cwait) { ccHide(); return; }
        ctimer = setTimeout(() => findCustomers(q, false, true).then((r) => {
          if (my !== cseq || pops.indexOf(p) < 0) return;
          cwait = false; chits = r;
          if (cgo && r.length === 1) ccChoose(r[0]); else { ccShow(); if (!r.length && cgo) p.err('مفيش عميل نقدي بالاسم ده'); }
        }).catch((e) => { cwait = false; p.err(e.message); }), 200);
      });
      clist.addEventListener('click', (e) => { const x = e.target.closest('[data-h]'); if (x) ccChoose(chits[Number(x.getAttribute('data-h'))]); });
    }
    const more = () => { if (!extra) return; extra.classList.remove('hidden'); focusSel(d.pc); };
    const showSplit = () => {
      if (!split) return;
      split.classList.remove('hidden');
      p.q('.sa-paidf span').textContent = 'المدفوع نقدا';
      focusSel(p.q('[data-pm]'));
    };
    const ok = () => {
      const v = discNow();
      if (v == null) { p.err('الخصم أرقام بس'); more(); return; }
      if (ccMust && !cc) { p.err('لازم تختار العميل النقدى: كوده أو اسمه'); focusSel(ccode); return; }
      if (ccOn && !cc && cname.value.trim()) { p.err('اختار العميل من القايمة، أو امسح اسمه'); focusSel(cname); return; }
      // خصم كارت العميل النقدي: نسبة المالك للعميل ده، مش خصم البياع (مالوش صلاحية ولا «أقصى نسبة خصم»)
      const byCard = d.card() && !bar.picked();
      const er = ret ? (d.over100() ? 'لا يمكن ادخال نسبة خصم اكبر من 100%' : v < 0 ? 'الخصم على المرتجع مايبقاش بالسالب' : '')
        : (bar.picked() || (d.touched() && !byCard)) && can('sales_discount') ? discErr(d, v, 'cash') : '';   // خصم اتعمل هنا (F2 اتفحص وقتها)
      if (er) { p.err(er); more(); return; }
      if (v > grossC(b)) { p.err('الخصم أكبر من الفاتورة'); more(); return; }
      const due = taxedC(b) - v;
      let change = 0;
      const pays = [];
      for (const m of pms) {
        const a = p.q('[data-pm="' + m.code + '"]'), t = a.value.trim();
        if (!t) continue;
        if (!isNum(t) || cents(num(t)) < 0) { p.err('اكتب مبلغ ' + m.name + ' أرقام بس'); showSplit(); focusSel(a); return; }
        if (cents(num(t)) > 0) pays.push({ method: m.code, name: m.name, amount: cents(num(t)), ref: p.q('[data-pref="' + m.code + '"]').value.trim() });
      }
      const cp = pays.find((x) => x.method === 'coupon');
      if (cp) {
        if (!cp.ref) { p.err('اكتب رقم الكوبون'); showSplit(); focusSel(cpRef); return; }
        if (!cpn || cpn.serial !== cp.ref) { lookCpn().then((c) => { if (c && pops.indexOf(p) >= 0) ok(); }); return; }   // لسه ماتدوّرش عليه
        if (cpBad(cpn)) { p.err(cpText(cpn)); showSplit(); focusSel(cpRef); return; }
        if (cp.amount > cents(cpn.balance)) { p.err('رصيد الكوبون ' + n2(cents(cpn.balance)) + ' بس'); showSplit(); focusSel(cpAmt); return; }
      }
      const nonCash = pays.reduce((s, x) => s + x.amount, 0);
      if (nonCash > due) { p.err((cards.length ? 'الكارت / المحفظة' : '') + (cpOn ? (cards.length ? ' / ' : '') + 'الكوبون' : '') + ' أكتر من قيمة المبيعات'); showSplit(); return; }
      const cashDue = due - nonCash;
      if (paid && !(cashDue === 0 && !paid.value.trim())) {
        if (!isNum(paid.value)) { p.err(/^\d{6,}$/.test(numText(paid.value)) ? 'ده رقم ملصق مش مبلغ' : 'اكتب المدفوع أرقام بس'); focusSel(paid); return; }
        change = cents(num(paid.value)) - cashDue;
        if (change < 0) { p.err('المدفوع أقل من قيمة المبيعات: كمّل المبلغ، أو بيع آجل (R)، أو احفظها باسم مع استلام جزء من الثمن (F4)'); focusSel(paid); return; }
      }
      const had = ret ? d.touched() : (bar.picked() || d.touched());
      if (had && v !== discC(b) && !can('sales_discount') && !(!ret && byCard)) { p.err(NOT.sales_discount); return; }
      close(p);
      if (ccOn) b.ccust = cc;
      if (had) { setDisc(b, v); keep(); render(); } else if (ccOn) keep();
      save({ how: 'cash', paid: due, change, pays });
    };
    p.q('[data-ok]').onclick = ok;
    if (extra) p.q('[data-extra]').onclick = more;
    if (split) p.q('[data-split]').onclick = showSplit;
    // «حفظ عملية البيع مع استلام جزء من الثمن»: من هنا بالخصم اللي اتعمل والمدفوع اللي اتكتب
    const toPart = () => {
      if (ret) return;
      if (d.card() && !bar.picked()) { d.reset(); worth(); }   // جزء من الثمن مالوش عميل: خصم كارت العميل النقدي مايتنقلش
      const v = discNow();
      if (v == null) { p.err('الخصم أرقام بس'); more(); return; }
      const er = (bar.picked() || d.touched()) && can('sales_discount') ? discErr(d, v, 'cash') : '';
      if (er) { p.err(er); more(); return; }
      if (v > grossC(b)) { p.err('الخصم أكبر من الفاتورة'); more(); return; }
      const had = bar.picked() || d.touched();
      if (had && v !== discC(b) && !can('sales_discount')) { p.err(NOT.sales_discount); return; }
      const typed = typedPaid && isNum(paid.value) ? cents(num(paid.value)) : null;
      close(p);
      if (had) { setDisc(b, v); keep(); render(); }
      openPartial(typed);
    };
    if (!ret) p.q('[data-part]').onclick = toPart;
    p.key = (c, e) => {
      // رقم الكارت / العملية / الكوبون ممكن يبقى فيه حروف: الحروف بتتكتب فيه، مش أزرار الخصم السريع
      const inRef = document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-pref], [data-ccode], [data-cname]');
      if (chits.length && document.activeElement === cname && (c === 'ArrowDown' || c === 'ArrowUp')) { cat = clamp(cat + (c === 'ArrowDown' ? 1 : -1), 0, chits.length - 1); ccShow(); return true; }
      if (bar && !inRef && bar.key(c, e)) return true;
      if (c === 'F2' && extra) { more(); return true; }
      if (c === 'F3' && split) { showSplit(); return true; }
      if (c === 'F4' && !ret) { toPart(); return true; }
      const a = document.activeElement;
      if (d && ((c === 'ArrowDown' && a === d.pc) || (c === 'ArrowUp' && a === d.am))) { focusSel(c === 'ArrowDown' ? d.am : d.pc); return true; }   // زي شباك الخصم
      if (c !== 'Enter') return false;
      if (a && a.hasAttribute('data-extra')) more();
      else if (a && a.hasAttribute('data-split')) showSplit();
      else if (a && a === ccode) ccByCode();
      else if (a && a === cname) { if (cwait) cgo = true; else if (chits[cat]) ccChoose(chits[cat]); else if (cc || !cname.value.trim()) focusSel(paid); else p.err(cname.value.trim().length < 2 ? 'اكتب حرفين من الاسم على الأقل' : 'مفيش عميل نقدي بالاسم ده'); }
      else if (a && a === cpRef) lookCpn().then(() => { if (!cpBad(cpn)) focusSel(cpAmt); });
      else if (a && a.matches('[data-pm], [data-pref]')) {   // Enter في الكارت / المحفظة: الخانة اللي بعدها، وآخرهم «المدفوع»
        // الفاتورة اتغطّت كلها، أو خانة مبلغ فاضية بعد مبلغ اتكتب: «المدفوع» على طول من غير ما يعدّي على باقي الطرق (كانت 6 Enter للفيزا، 2026-12-23)
        const boxes = Array.prototype.slice.call(split.querySelectorAll('input')), amt = a.matches('[data-pm]'), o = other(), v = discNow();
        const full = !isNaN(o) && o > 0 && v != null && o >= taxedC(b) - v;
        if (amt && !a.value.trim()) focusSel(o > 0 ? paid : (boxes.slice(boxes.indexOf(a) + 1).find((x) => !x.matches('[data-pref]') || x === cpRef) || paid));
        else if (!amt && full) focusSel(paid);
        else focusSel(boxes[boxes.indexOf(a) + 1] || paid);
      }
      else if (a && a.matches('[data-quick], [data-round]')) a.click();
      else if (d && (a === d.pc || a === d.am)) back();
      else if (a && a.matches && a.matches('button') && !a.hasAttribute('data-ok')) a.click();   // Enter على زرار (جزء من الثمن F4 …) بيدوسه، مش بيحفظ
      else ok();
      return true;
    };
    worth();
    if (cc) { ccDisc(cc); ccSay(); }   // عميل اتختار بالاسكانر على كارته قبل الشباك
    if (ccMust && !cc) focusSel(ccode); else back();
  }
  // اسم العميل اتكتب في خانة الكود: بيكمّل في خانة الاسم والبحث بيشتغل عليه لوحده
  function nameNotCode(codeB, nameB) {
    const v = codeB.value;
    if (!/\p{L}/u.test(v)) return false;
    codeB.value = '';
    nameB.focus();
    nameB.value = v;
    nameB.setSelectionRange(v.length, v.length);
    nameB.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  // العميل: بكوده بالظبط (كود فارما فلاي أو كوده في أجزا)، أو بجزء من اسمه أو رقم تليفونه
  const CUST = 'id,name,phone,credit_limit,balance,active,legacy_id,max_ticket,discount_pct,has_subs,inst_late,inst_late_amount,inst_first_due,pay_before,pay_after,pay_variable,fixed_fee,is_credit';
  const custOf = (r) => ({ id: r.id, code: r.legacy_id || String(r.id), name: r.name, phone: r.phone || '', limit: Number(r.credit_limit) || 0,
    max: Number(r.max_ticket) || 0, balance: Number(r.balance) || 0, active: r.active !== false, disc: Number(r.discount_pct) || 0, subs: !!r.has_subs,
    late: Number(r.inst_late) || 0, lateAmt: Number(r.inst_late_amount) || 0, lateFrom: r.inst_first_due || '',
    // «نسبة التحمل» قبل وبعد الخصم، «متغيرة»، والدمغة (كارت العميل): «أقل مبلغ واجب دفعه» في شباك الآجل
    pb: Number(r.pay_before) || 0, pa: Number(r.pay_after) || 0, pvar: !!r.pay_variable, fee: Number(r.fixed_fee) || 0,
    credit: r.is_credit !== false });   // من «كروت العملاء ← آجلون»
  // cash = العملاء النقديين بس (شباك «مبيعات نقدية»)، ourId = الرقم ده رقم العميل في أجزا (من باركود الكارت)، مش كود فارما فلاي
  function findCustomers(q, byCode, cash, ourId) {
    const t = ascii(q).trim(), only = cash ? '&is_cash=eq.true' : '';
    if (byCode) {
      if (!/^\d{1,15}$/.test(t)) return Promise.resolve([]);
      return ui.call('/v_customer_pick?select=' + CUST + only + (ourId ? '&id=eq.' + t : '&or=' + encodeURIComponent('(legacy_id.eq.' + t + ',id.eq.' + t + ')')) + '&limit=3')
        .then((r) => (r || []).map(custOf).sort((a, b) => (b.code === t) - (a.code === t)));
    }
    const ts = words(t).slice(0, 5);
    if (!ts.length) return Promise.resolve([]);
    const and = encodeURIComponent('(' + ts.map((x) => 'or(name.ilike.*' + x + '*,phone.ilike.*' + x + '*)').join(',') + ')');
    return ui.call('/v_customer_pick?select=' + CUST + only + '&active=eq.true&and=' + and + '&order=name.asc&limit=100')
      .then((r) => (r && r.length ? M.nameFirst(q, r, null, 12) : ui.call('/v_customer_pick?select=' + CUST + only + '&active=eq.true').then((all) => M.soundNames(t, all, (x) => x.name, 12))))
      .then((r) => (r || []).map(custOf));
  }
  // «متابعة المبيعات» و«متابعة المدفوعات» من شباك الآجل (فارما فلاي cmdFollow / cmdCashFlow): شباك فوقه، والفاتورة زي ما هي.
  // للمالك والمدير والصيدلي (الدفتر بيرفض الكاشير)
  const watcher = () => /^(owner|manager|pharmacist)$/.test((ui.session && ui.session.role) || '');
  function custTable(p, heads, rows, empty) {
    p.q('.sa-in').innerHTML = '<div class="cd-rwrap"><table class="cd-rtable"><thead><tr>' + heads.map((h) => '<th' + (h[1] ? ' class="num"' : '') + '>' + h[0] + '</th>').join('') + '</tr></thead><tbody>' +
      (rows.length ? rows.map((r) => '<tr>' + r.map((x, i) => '<td' + (heads[i][1] ? ' class="num"' : '') + ' dir="auto">' + esc(x == null ? '' : x) + '</td>').join('') + '</tr>').join('') : '<tr><td colspan="' + heads.length + '" class="ag-muted">' + empty + '</td></tr>') +
      '</tbody></table></div><div class="sa-acts"><button type="button" class="it-btn it-soft sa-ok" data-close>خروج</button></div>';
    focusSel(p.q('[data-close]'));
  }
  function custSales(c) {
    const p = popup('cfollow', 'متابعة المبيعات: ' + c.name, '<p class="sa-count">بجيب…</p>', true);
    const to = new Date(), from = new Date(to.getTime() - 90 * 864e5), day = (d) => d.toISOString().slice(0, 10);
    ui.call('/rpc/sales_follow', { method: 'POST', body: { p: { customer_id: c.id, from: day(from), to: day(to), kind: 'all', limit: 500 } } }).then((r) => {
      if (pops.indexOf(p) < 0) return;
      custTable(p, [['النوع'], ['رقم الفاتورة'], ['الوقت'], ['الإجمالي', 1], ['المدفوع', 1], ['الآجل', 1]], (r.rows || []).map((x) => [x.kind === 'return' ? 'مرتجع' : Number(x.on_credit) > 0 ? 'آجل' : 'نقدي',
        x.legacy_no || x.no, ui.when(x.at), n2(cents(x.total)), n2(cents(x.paid)), n2(cents(x.on_credit))]), 'مفيش فواتير للعميل ده آخر 3 شهور');
    }).catch((e) => { if (pops.indexOf(p) >= 0) p.q('.sa-in').innerHTML = '<p class="ag-err">' + esc(e.message) + '</p><div class="sa-acts"><button type="button" class="it-btn it-soft sa-ok" data-close>خروج</button></div>'; });
  }
  function custPays(c) {
    const p = popup('cpays', 'متابعة المدفوعات: ' + c.name, '<p class="sa-count">بجيب…</p>', true);
    ui.call('/rpc/customer_statement', { method: 'POST', body: { p_id: c.id } }).then((s) => {
      if (pops.indexOf(p) < 0) return;
      custTable(p, [['التاريخ'], ['الرقم'], ['البيان'], ['القيمة', 1], ['الرصيد بعدها', 1]], (s.rows || []).filter((x) => x.type === 'payment' || x.type === 'adjust').map((x) =>
        // سند الرد (RF) بيزوّد حسابه في الدفتر: «رد فلوس»، والتحصيل بيقلّله
        [x.day, x.no, (x.type === 'payment' ? (Number(x.amount) > 0 ? 'رد فلوس' : 'تحصيل') : 'تعديل') + (x.note ? ' · ' + x.note : ''), n2(-cents(x.amount)), n2(cents(x.after))]), 'مفيش مدفوعات آخر 3 شهور');
    }).catch((e) => { if (pops.indexOf(p) >= 0) p.q('.sa-in').innerHTML = '<p class="ag-err">' + esc(e.message) + '</p><div class="sa-acts"><button type="button" class="it-btn it-soft sa-ok" data-close>خروج</button></div>'; });
  }
  // «مبيعات آجلة» (R): العميل بكوده أو اسمه، حسابه قبل وبعد، والمدفوع دلوقتي، والخصم، وملاحظة
  function openCredit() {
    const b = bill();
    if (!b.lines.length) { flash('ضيف صنف الأول', true); return; }
    if (resend()) return;   // فاتورة مستنية الرد: بتتبعت تاني بنفس اللي اتبعت
    const ret = kind === 'return';
    if (!ret && !allow('sell_credit')) return;
    let cust = b.cust, hits = [], at = 0, seq = 0, timer = 0;
    // شكل شبابيك الدفع (طلبه 2026-12-15: «شكل الشاشة بتاعت الدفع دي زبالة … لا بألوان ولا بتنسيق»، ووافق على الرسمة): العميل فوق وحسابه وحدوده
    // جنبه، الخانات يمين والحساب كله في لوح واحد شمال وتحته المديونية الجديدة كبيرة، وزرار «حفظ» واحد بلون البرنامج. نفس خانات فارما فلاي
    const row = (label, attr, cls) => '<div class="pay-row' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><b ' + attr + ' dir="ltr"></b></div>';
    const p = popup('credit', ret ? 'مرتجع آجل' : 'مبيعات آجلة',
      '<div class="pay-who">' + field('كود العميل', 'data-code inputmode="numeric" dir="ltr"', cust ? cust.code || cust.id : '') +
      '<div class="mic-row">' + field('اسم العميل', 'data-name dir="auto"', cust ? cust.name : '') + M.mic('.sa-pop[data-name="credit"] input[data-name]', 'قول اسم العميل') + '</div></div>' +
      '<div class="sa-hits hidden"></div>' +
      // حساب العميل دلوقتي («عليه» / «ليه») وحدوده ونسبة خصمه من كارته (فارما فلاي: «حد المبيعات الآجلة»، «اقصى قيمة لكل عملية بيع»، «نسبة الخصم الممنوحة للعميل»)
      '<div class="pay-chips"><span class="pay-chip" data-balchip><i data-balword>حسابه</i> <b data-bal dir="ltr">—</b></span>' +
        '<span class="pay-chip" title="حد المبيعات الآجلة"><i>حد الآجل</i> <b data-limit dir="ltr">—</b></span>' +
        (ret ? '' : '<span class="pay-chip" title="اقصى قيمة لكل عملية بيع"><i>أقصى للبيعة</i> <b data-max dir="ltr">—</b></span>') +
        '<span class="pay-chip" title="نسبة الخصم الممنوحة للعميل"><i>خصمه</i> <b data-cdisc dir="ltr">—</b></span></div>' +
      // العميل عليه قسط جه ميعاده ولسه («جدولة المديونية»): سطر تنبيه تحت العميل
      (ret ? '' : '<p class="sa-inst hidden" data-inst role="status"></p>') +
      '<div class="pay-main"><div class="pay-ins">' + discFields(b) +
        // المرتجع: «المدفوع للعميل» (فارما فلاي «مرتجعات آجلة»، طلبه 2026-12-15): بيطلع من الدرج وحسابه بينزل بيه، فبيدّي العميل فلوسه اللي ليه
        numField(ret ? 'المدفوع للعميل' : 'المدفوع بواسطة العميل', 'data-paid', '', 'pay-big') + '</div>' +
      '<div class="pay-sum">' + (ret ? '' : row('قيمة المبيعات', 'data-gross')) + row(ret ? 'قيمة المرتجع' : 'القيمة بعد الخصم', 'data-v') +
        // «نسبة التحمل» قبل وبعد الخصم والدمغة و«أقل مبلغ واجب دفعه» (frmPOSCredit lblBefore / lblAfter / lblFixed / lblMustPay): للعميل اللي على كارته بس
        (ret ? '' : row('نسبة التحمل للعميل قبل الخصم', 'data-pbv', 'sa-cv hidden') +
          '<div class="pay-row sa-cv hidden"><span>نسبة التحمل للعميل بعد الخصم</span><b dir="ltr"><input data-pct class="sa-pct hidden" inputmode="decimal" dir="ltr" aria-label="نسبة التحمل للعميل بعد الخصم %"> <span data-pav></span></b></div>' +
          row('قيمة ثابتة مضافة (دمغة) بالجنيه', 'data-fee', 'sa-cv hidden') + row('أقل مبلغ واجب دفعه', 'data-must', 'sa-cv sa-must hidden')) +
        row(ret ? 'المدفوع للعميل' : 'المدفوع', 'data-given', 'pay-paid') + (ret ? '' : row('المتبقى من الفاتورة', 'data-rest', 'pay-cut')) +
        '<div class="pay-res"><span>' + (ret ? 'حسابه بعد المرتجع' : 'المديونية الجديدة') + '</span><strong><i data-aw></i> <b data-after dir="ltr">—</b></strong>' +
          '<em>' + (ret ? 'كان' : 'المديونية السابقة') + ' <i data-bw></i> <b data-before dir="ltr">—</b></em></div></div></div>' +
      // «رقم الموظف» و«اسم الموظف» (فارما فلاي frmPOSCredit txtSubCustomer): العامل في شركة ليها حساب، و«اختيار» من «عملاء تابعون» بتوع العميل
      (ret ? '' : '<div class="pay-more"><div class="sa-two sa-subrow">' + field('رقم الموظف', 'data-sno maxlength="30" dir="ltr"', b.sub ? b.sub.no : '') +
        '<div class="mic-row">' + field('اسم الموظف', 'data-sname maxlength="60" dir="auto"', b.sub ? b.sub.name : '') + M.mic('.sa-pop[data-name="credit"] input[data-sname]', 'قول اسم الموظف') +
        '<button type="button" class="it-btn it-soft sa-subpick" data-subpick title="اختيار من «عملاء تابعون» (F5)">اختيار <kbd>F5</kbd></button></div></div>' +
        '<div class="sa-hits sa-shits hidden"></div>' +
        '<div class="mic-row">' + field('ملاحظات', 'data-note maxlength="300" dir="auto"', b.note) + M.dictate('.sa-pop[data-name="credit"] input[data-note]', 'قول الملاحظة') + '</div></div>') +
      acts('حفظ <kbd dir="ltr">Enter</kbd>', '<button type="button" class="it-btn it-soft" data-cfollow' + (watcher() ? '' : ' disabled') + '>متابعة المبيعات</button>' +
        '<button type="button" class="it-btn it-soft" data-cpays' + (watcher() ? '' : ' disabled') + '>متابعة المدفوعات</button><button type="button" class="it-btn it-soft pay-exit" data-close>خروج <kbd dir="ltr">Esc</kbd></button>'), true);
    p.w.classList.add('pay');
    const code = p.q('[data-code]'), name = p.q('[data-name]'), note = p.q('[data-note]'), paid = p.q('[data-paid]'), list = p.q('.sa-hits'), okB = p.q('[data-ok]');
    const sno = p.q('[data-sno]'), sname = p.q('[data-sname]'), slist = p.q('.sa-shits'), spick = p.q('[data-subpick]');
    const inst = p.q('[data-inst]'), pct = p.q('[data-pct]');
    const instShow = (c) => {
      if (!inst) return;
      const on = !!(c && c.late);
      inst.classList.toggle('hidden', !on);
      inst.textContent = on ? 'عليه ' + (c.late === 1 ? 'قسط مستحق' : c.late + ' أقساط مستحقة') + ' (' + n2(cents(c.lateAmt)) + ') من يوم ' +
        String(c.lateFrom).split('-').reverse().join('/') + ' · «جدولة المديونية»' : '';
    };
    // موظفين العميل («عملاء تابعون» + اللي اتكتبوا على فواتيره قبل كده): بيتحمّلوا لما العميل يتختار
    let subs = [], shits = [], sat = 0, sfor = 0, sload = null, finding = null;
    // F5 أو رقم الموظف قبل ما العميل أو موظفينه يوصلوا: بيستنى (كان بيقول «مالوش موظفين متسجلين»)
    const later = (f) => { const w = finding || sload; if (w) w.then(() => { if (pops.indexOf(p) >= 0) later(f); }); else f(); };
    // F5 أو زرارها والأسامي لسه بتوصل: القايمة بتتفتح أول ما توصل، إلا لو كمّل كتابة في خانة تانية (كانت بتسحب المؤشر من «المدفوع»)
    let keyN = 0;
    p.w.addEventListener('pointerdown', () => { keyN += 1; }, true);   // والمفاتيح بتتعدّ في p.key
    const pickLater = () => { const n = keyN; later(() => { if (keyN === n) subPick(); }); };
    const subHide = () => { shits = []; if (slist) { slist.classList.add('hidden'); slist.innerHTML = ''; } };
    const subShow = () => {
      slist.classList.toggle('hidden', !shits.length);
      slist.innerHTML = shits.map((x, i) => '<button type="button" class="' + (i === sat ? 'on' : '') + '" data-sh="' + i + '"><span dir="auto">' + esc(x.name) + '</span><small>' +
        (x.no ? 'رقم <bdi dir="ltr">' + esc(x.no) + '</bdi>' : 'من غير رقم') + (x.id ? '' : ' · من الفواتير') + '</small></button>').join('');
    };
    const subLoad = (c) => {
      subs = []; sfor = c ? c.id : 0;
      if (!sno || !c) return Promise.resolve([]);
      const id = c.id;
      const mine = ui.call('/rpc/customer_subs_list', { method: 'POST', body: { p_customer: id } }).then((r) => {
        if (sfor !== id) return [];
        subs = ((r && r.rows) || []).filter((x) => x.active !== false).map((x) => ({ id: x.id, no: x.no || '', name: x.name }));
        if (spick) spick.disabled = !subs.length;
        return subs;
      }).catch(() => []).then((r) => { if (sload === mine) sload = null; return r; });
      return (sload = mine);
    };
    const subMatch = (q) => { const t = q.trim().toLowerCase(); return subs.filter((x) => !t || x.name.toLowerCase().indexOf(t) >= 0 || x.no.toLowerCase().indexOf(t) >= 0).slice(0, 12); };
    const subChoose = (x) => { sno.value = x.no; sname.value = x.name; subHide(); focusSel(note || paid || okB); };
    const subPick = () => {
      if (!sno) return;
      if (!cust) { p.err('اختار العميل الأول'); focusSel(code); return; }
      shits = subMatch(sname.value); sat = 0;
      if (!shits.length) { p.err(subs.length ? 'مفيش موظف بالاسم ده في «عملاء تابعون»' : 'العميل ده مالوش موظفين متسجلين: اكتب الرقم والاسم'); focusSel(sname); return; }
      subShow(); sname.focus();
    };
    let d = null, autoPaid = false;
    // الدمغة (قيمة ثابتة لكل مبيعة) على البيع الآجل بس، فوق القيمة بعد الخصم
    const feeNow = () => (!ret && cust ? cents(cust.fee) : 0);
    const dueNow = () => { const v = d ? d.value() : roundD(b, 0); return taxedC(b) - (v == null ? 0 : v) + feeNow(); };
    // نسبة التحمل بعد الخصم: من الكارت، أو اللي البياع كتبها لو «نسبة التحمل متغيرة»
    const paNow = () => (!cust ? 0 : cust.pvar && pct && isNum(pct.value) ? Math.max(0, Math.min(100, num(pct.value))) : cust.pa);
    // «أقل مبلغ واجب دفعه» = قيمة المبيعات × نسبة قبل الخصم + القيمة بعد الخصم × نسبة بعد الخصم + الدمغة (مايعدّيش الإجمالي)
    const mustNow = () => {
      if (ret || !cust) return 0;
      const g = taxedC(b), due = dueNow(), after = due - feeNow();
      return Math.min(rnd(g * cust.pb / 100) + rnd(after * paNow() / 100) + feeNow(), due);
    };
    const covers = () => {
      if (ret) return;
      const on = !!(cust && (cust.pb || cust.pa || cust.pvar || cust.fee));
      p.w.querySelectorAll('.sa-cv').forEach((x) => x.classList.toggle('hidden', !on));
      if (!on) { if (paid && autoPaid) { paid.value = ''; autoPaid = false; } return; }
      const g = taxedC(b), after = dueNow() - feeNow(), m = mustNow();
      p.q('[data-pbv]').textContent = cust.pb + '% = ' + n2(rnd(g * cust.pb / 100));
      pct.classList.toggle('hidden', !cust.pvar);
      p.q('[data-pav]').textContent = (cust.pvar ? '% ' : cust.pa + '% ') + '= ' + n2(rnd(after * paNow() / 100));
      p.q('[data-fee]').textContent = n2(feeNow());
      p.q('[data-must]').textContent = n2(m);
      // المدفوع بيتكتب لوحده بأقل مبلغ (لحد ما البياع يكتب غيره)
      if (paid && (autoPaid || !paid.value.trim())) { paid.value = m > 0 ? n2(m) : ''; autoPaid = m > 0; }
    };
    const worth = () => {
      covers();
      const due = dueNow(), given = paid && isNum(paid.value) ? cents(num(paid.value)) : 0;
      p.q('[data-v]').textContent = n2(due - feeNow());
      // المرتجع: قيمته بتنزل من حسابه، واللي اتدفعله بيرجّعه (رد فلوس)
      const before = cust ? cents(cust.balance) : null, after = cust ? before + (ret ? given - due : due - given) : null;
      // الرقم من غير سالب والكلمة جنبه: موجب = «عليه»، سالب = «ليه» (الحساب بالسالب = ليه فلوس عندنا)
      const word = (v) => (v > 0 ? 'عليه' : v < 0 ? 'ليه' : '');
      p.q('[data-bal]').textContent = cust ? n2(Math.abs(before)) : '—';
      p.q('[data-balword]').textContent = cust && before ? word(before) : 'حسابه';
      p.q('[data-balchip]').classList.toggle('due', !!cust && before > 0);
      p.q('[data-balchip]').classList.toggle('own', !!cust && before < 0);
      p.q('[data-before]').textContent = cust ? n2(Math.abs(before)) : '—';
      p.q('[data-bw]').textContent = cust ? word(before) : '';
      p.q('[data-after]').textContent = cust ? n2(Math.abs(after)) : '—';
      p.q('[data-aw]').textContent = cust ? word(after) : '';
      p.q('.pay-res').classList.toggle('own', !!cust && after < 0);
      p.q('[data-given]').textContent = n2(given);
      if (!ret) p.q('[data-rest]').textContent = n2(due - given);
      p.q('[data-limit]').textContent = cust ? (cust.limit ? n2(cents(cust.limit)) : 'مفيش حد') : '—';
      if (!ret) { p.q('[data-gross]').textContent = n2(taxedC(b)); p.q('[data-max]').textContent = cust ? (cust.max ? n2(cents(cust.max)) : 'مفيش حد') : '—'; }
      p.q('[data-cdisc]').textContent = cust ? (cust.disc ? cust.disc + '%' : 'مفيش') : '—';
      p.err(cust && !ret && cust.limit && after > cents(cust.limit) ? 'هيعدّي الحد بالفاتورة دي' : '');
    };
    d = discBind(p, b, worth);
    // زي فارما فلاي: العميل اللي على كارته «نسبة الخصم الممنوحة للعميل» الفاتورة بتتعمل بيها لوحدها (لو مفيش خصم اتكتب على الفاتورة)،
    // وعميل تاني من غير نسبة بيرجّع خصم الفاتورة زي ما كان
    const cardDisc = (c) => {
      if (!d || !c) return;
      if (c.disc > 0 && (d.card() || (!d.touched() && !cents(b.disc)))) d.byCard(c.disc);
      else if (!(c.disc > 0) && d.card()) { d.reset(); worth(); }
    };
    const hide = () => { hits = []; list.classList.add('hidden'); list.innerHTML = ''; };
    const choose = (c) => {
      if (!c.active) { p.err('العميل ده ملغى'); return; }
      // زي فارما فلاي: شباك الآجل للعملاء الآجلين بس (Cards.IsCreditCustomer). غيرهم مديونيته مابتظهرش في كروت الآجل
      if (!c.credit) { p.err('«' + c.name + '» مش من العملاء الآجلين (كروت العملاء ← آجلون)'); return; }
      clearTimeout(timer); seq += 1; wait = false;
      // الموظف تبع العميل اللي اتحمّلت قايمته (sfor): عميل تاني = الخانات بتفضى (حتى لو الكود اتكتب من جديد والعميل اتشال)
      const was = sfor;
      cust = c; code.value = c.code; name.value = c.name; hide(); if (pct) pct.value = c.pvar ? String(c.pa) : ''; cardDisc(c); worth(); instShow(c);
      if (sno && was !== c.id) { if (was) { sno.value = ''; sname.value = ''; } subHide(); subLoad(c); }
      // العميل اللي عليه «تطبيق أعضاء تابعون»: المؤشر في رقم الموظف
      focusSel(sno && c.subs ? sno : (c.pvar && pct ? pct : (paid || okB)));
    };
    const showHits = () => {
      list.classList.toggle('hidden', !hits.length);
      list.innerHTML = hits.map((c, i) => '<button type="button" class="' + (i === at ? 'on' : '') + '" data-h="' + i + '"><span dir="auto">' + esc(c.name) + '</span><small>كود <bdi dir="ltr">' + esc(c.code) + '</bdi>' + (c.phone ? ' · <bdi dir="ltr">' + esc(c.phone) + '</bdi>' : '') + '</small></button>').join('');
    };
    code.addEventListener('input', () => { if (nameNotCode(code, name)) return; cust = null; hide(); worth(); instShow(null); });
    // wait: البحث لسه ماردّش. Enter ساعتها (go) بيستناه: عميل واحد = بيتختار، وأكتر = القايمة بتبان
    let wait = false, go1 = false;
    name.addEventListener('input', () => {
      cust = null; at = 0; clearTimeout(timer); worth(); instShow(null);
      const q = name.value.trim(), my = ++seq;
      go1 = false; wait = q.length > 1;
      if (!wait) { hide(); return; }
      timer = setTimeout(() => findCustomers(q).then((r) => {
        if (my !== seq || pops.indexOf(p) < 0) return;
        wait = false; hits = r = r.filter((x) => x.credit);
        if (go1 && r.length === 1) choose(r[0]); else { showHits(); if (!r.length && go1) p.err('مفيش عميل آجل بالاسم ده'); }
      }).catch((e) => { wait = false; p.err(e.message); }), 200);
    });
    if (paid) paid.addEventListener('input', () => { autoPaid = false; worth(); });
    if (pct) pct.addEventListener('input', () => { p.err(''); worth(); });
    list.addEventListener('click', (e) => { const x = e.target.closest('[data-h]'); if (x) choose(hits[Number(x.getAttribute('data-h'))]); });
    if (sno) {
      sname.addEventListener('input', () => { sat = 0; if (!subs.length) { subHide(); return; } shits = sname.value.trim().length < 1 ? [] : subMatch(sname.value); subShow(); });
      sno.addEventListener('input', subHide);
      slist.addEventListener('click', (e) => { const x = e.target.closest('[data-sh]'); if (x) subChoose(shits[Number(x.getAttribute('data-sh'))]); });
      spick.onclick = pickLater;
    }
    const ok = () => {
      if (!cust) { p.err('اختار العميل بكوده أو اسمه'); focusSel(code); return; }
      const v = d ? d.value() : roundD(b, 0);
      if (v == null) { p.err('الخصم أرقام بس'); return; }
      // خصم الكارت: نسبة المالك للعميل ده، مش خصم البياع (مالوش صلاحية ولا «أقصى نسبة خصم»)
      const er = ret ? (d.over100() ? 'لا يمكن ادخال نسبة خصم اكبر من 100%' : v < 0 ? 'الخصم على المرتجع مايبقاش بالسالب' : '')
        : d.touched() && !d.card() && can('sales_discount') ? discErr(d, v, 'credit') : '';
      if (er) { p.err(er); return; }
      if (v > grossC(b)) { p.err('الخصم أكبر من الفاتورة'); return; }
      if (d && d.touched() && !d.card() && v !== discC(b) && !can('sales_discount')) { p.err(NOT.sales_discount); return; }
      if (!ret && cust.pvar && pct && pct.value.trim() && !(isNum(pct.value) && num(pct.value) >= 0 && num(pct.value) <= 100)) { p.err('نسبة التحمل من 0 لـ 100%'); focusSel(pct); return; }
      const due = taxedC(b) - v + feeNow(), must = mustNow(), fee = feeNow();
      let given = 0;
      if (paid) {
        if (paid.value.trim() && !isNum(paid.value)) { p.err('اكتب المدفوع أرقام بس'); focusSel(paid); return; }
        given = cents(num(paid.value));
        if (given < 0) { p.err('المدفوع مايبقاش بالسالب'); focusSel(paid); return; }
        // المدفوع أكتر من الفاتورة = الزيادة بتنزل من حساب العميل (زي فارما فلاي؛ «المديونية الجديدة» بتبيّنها قبل الحفظ).
        // المرتجع: «المدفوع للعميل» بيطلع من الدرج وحسابه بينزل بيه («حسابه بعد المرتجع» بتبيّنه)
      }
      const sub = sno && (sno.value.trim() || sname.value.trim()) ? { no: ascii(sno.value).trim(), name: sname.value.trim() } : null;
      const go = () => {
        b.cust = { id: cust.id, code: cust.code, name: cust.name };
        b.sub = sub;
        if (note) b.note = note.value.trim();
        if (d && d.touched()) setDisc(b, v);
        close(p);
        keep(); render();
        // المديونية قبل وبعد للإيصال (زي OldBalance / NewBalance في قالب فارما فلاي)
        const before = cents(cust.balance);
        save({ how: 'credit', paid: given, change: 0, fee, acct: { name: cust.name, before, after: before + (ret ? given - due : due - given), sub: sub ? [sub.name, sub.no].filter(Boolean).join(' · ') : '' } });
      };
      // «أقصى حد لكل عملية بيع» على كارت العميل: فارما فلاي بيسأل ويسيبك تكمّل
      // المدفوع أقل من «أقل مبلغ واجب دفعه»: فارما فلاي بيسأل ويسيبك تكمّل
      const paidOk = () => (!ret && must > 0 && given < must ? ask('القيمة المدفوعة اقل من القيمة التى يجب دفعها (' + n2(must) + '). هل تريد الاستمرار؟', go) : go());
      if (!ret && cust.max && due > cents(cust.max)) { ask('هذا العميل تعدى حد المبيعات المخصص له (' + n2(cents(cust.max)) + '). توافق على البيع؟', paidOk); return; }
      paidOk();
    };
    okB.onclick = ok;
    p.q('[data-cfollow]').onclick = () => { if (cust) custSales(cust); else { p.err('اختار العميل الأول'); focusSel(code); } };
    p.q('[data-cpays]').onclick = () => { if (cust) custPays(cust); else { p.err('اختار العميل الأول'); focusSel(code); } };
    p.key = (c) => {
      if (c !== 'F5') keyN += 1;
      if (hits.length && (c === 'ArrowDown' || c === 'ArrowUp')) { at = clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, hits.length - 1); showHits(); return true; }
      if (shits.length && (c === 'ArrowDown' || c === 'ArrowUp')) { sat = clamp(sat + (c === 'ArrowDown' ? 1 : -1), 0, shits.length - 1); subShow(); return true; }
      if (c === 'F5' && sno) { pickLater(); return true; }
      const a = document.activeElement;
      if (d && ((c === 'ArrowDown' && a === d.pc) || (c === 'ArrowUp' && a === d.am))) { focusSel(c === 'ArrowDown' ? d.am : d.pc); return true; }
      if (c !== 'Enter') return false;
      if (a === code) {
        const t = ascii(code.value).trim();
        if (!t) { focusSel(name); return true; }
        if (!/^\d+$/.test(t)) { p.err('الكود أرقام بس'); return true; }
        const mine = findCustomers(t, true).then((r) => { if (r[0]) choose(r[0]); else p.err('مفيش عميل بالكود ده'); }).catch((e) => p.err(e.message)).then(() => { if (finding === mine) finding = null; });
        finding = mine;
      } else if (a === name) {
        if (wait) go1 = true; else if (hits[at]) choose(hits[at]); else if (cust) focusSel(sno && cust.subs ? sno : (paid || okB)); else p.err(name.value.trim().length < 2 ? 'اكتب حرفين من الاسم على الأقل' : 'مفيش عميل بالاسم ده');
      } else if (sno && a === sno) {
        // الرقم بيجيب اسمه من القايمة، ورقم جديد: اكتب اسمه
        if (!sno.value.trim()) { focusSel(note || paid || okB); return true; }
        later(() => {
          if (document.activeElement !== sno) return;
          const t = ascii(sno.value).trim(), x = t && subs.find((y) => y.no === t);
          if (x) subChoose(x); else focusSel(t ? sname : (note || paid || okB));
        });
      } else if (sno && a === sname) {
        if (shits[sat]) subChoose(shits[sat]); else focusSel(note || paid || okB);
      } else if (a === note || (pct && a === pct) || (d && (a === d.pc || a === d.am))) focusSel(paid || okB);
      // المرتجع من غير «المدفوع للعميل»: Enter بيحفظ على طول زي ما كان قبل الخانة دي
      else if (a === paid) { if (ret && !paid.value.trim()) ok(); else okB.focus(); }
      else if (a && a.hasAttribute('data-close')) close(p);
      else if (a && a.matches && a.matches('button') && !a.hasAttribute('data-ok')) a.click();   // Enter على زرار (اختيار F5 …) بيدوسه، مش بيحفظ
      else ok();
      return true;
    };
    worth();
    focusSel(cust ? (paid || okB) : code);
    // عميل متسجل على الفاتورة من قبل: حسابه وحدوده من الدفتر دلوقتي
    if (cust) {
      const id = cust.id;
      findCustomers(String(id), true).then((r) => { const x = r.find((y) => y.id === id); if (x && cust && cust.id === id) { cust = x; code.value = x.code; if (pct && !pct.value) pct.value = x.pvar ? String(x.pa) : ''; cardDisc(x); worth(); instShow(x); } }).catch(() => { /* الشباك هيفضل بالمتسجل */ });
      subLoad(cust);
    }
  }
  // ------------------------------------------------------------------ «توصيل طلبات» (H، أو «انهاء ← توصيل طلبات»)
  // فارما فلاي: H ← «بحث عن حساب» (frmCustomersHDSearch: جزء من الأسم، رقم التليفون) ← «مبيعات / مرتجعات توصيل للمنازل» (frmPOSHD): «عميل آخر [F5]»،
  // «حساب جديد [F6]»، «تعديل [F7]»، «مندوب توصيل الطلبات» (في الخدمة / الكل)، نسبة الخصم والخصم بالقيمة، «المبلغ المتوقع دفعه» و«النقد المنصرف كباقى».
  // الفاتورة كلها بتفضل على المندوب لحد «اتمام التوصيل» في «مبيعات توصيل لم تسلم» (Ctrl+E)، والفكة بتطلع مع المندوب من درج «نقدي» دلوقتي.
  // لمستنا: البحث بجزء من الاسم من أي حتة وفي كل أرقام العميل والعنوان قدامه، جنب كل مندوب معاه كام طلب لسه برّه، أزرار المبالغ اللي العميل
  // غالبًا هيدفع بيها، والإيصال بيتطبع دايمًا بالعنوان والتليفونات (للمندوب). المرتجع: نفس الشباك من غير فلوس متوقعة، مرتجع نقدي على العميل
  const telOf = (t) => String(t == null ? '' : t).replace(/^20(1[0125]\d{8})$/, '0$1');
  const fold = (s) => ascii(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
  const HDC = CUST + ',title,building,street,floor,flat,area,address,other_phones';
  const hdOf = (r) => Object.assign(custOf(r), { title: r.title || '', building: r.building || '', street: r.street || '', area: r.area || '', floor: r.floor || '', flat: r.flat || '',
    more: r.address || '', where: [[r.building, r.street].filter(Boolean).join(' '), r.floor ? 'الدور ' + r.floor : '', r.flat ? 'شقة ' + r.flat : '', r.area].filter(Boolean).join(' · '),
    phones: [r.phone].concat(r.other_phones || []).filter(Boolean).map(telOf) });
  // المبالغ اللي العميل غالبًا هيدفع بيها: الإجمالي بالظبط، وأقرب 5 و10 و50 و100 و200 و500 فوقه
  function notesFor(due) {
    const out = [due];
    [500, 1000, 5000, 10000, 20000, 50000].forEach((s) => { const v = Math.ceil(due / s) * s; if (v > due && out.indexOf(v) < 0) out.push(v); });
    return out.slice(0, 5);
  }
  function openHD() {
    const b = bill(), ret = kind === 'return';
    if (!b.lines.length) { flash('ضيف صنف الأول', true); return; }
    if (!allow('sell_hd') || locked(b)) return;
    const S = window.AgzaStaff;
    let all = null, cust = null, hits = [], at = 0, boys = null, boy = null, scope = 'duty', autoExp = true, d = null, timer = 0;
    const p = popup('hd', ret ? 'مرتجعات توصيل للمنازل' : 'مبيعات توصيل للمنازل',
      '<div class="sa-hd"><div class="sa-hdcol"><h4 class="sa-hdh">بحث عن حساب</h4>' +
        '<div class="mic-row">' + field('جزء من الأسم', 'data-hq dir="auto"', '') + M.mic('.sa-pop[data-name="hd"] input[data-hq]', 'قول اسم العميل') + '</div>' +
        field('رقم التليفون', 'data-ht inputmode="tel" dir="ltr"', '') +
        '<div class="sa-hits sa-hdhits hidden"></div><div class="sa-hdc" data-hdc></div>' +
        '<div class="sa-hdbtns"><button type="button" class="it-btn it-soft" data-hother>عميل آخر <kbd>F5</kbd></button>' +
          '<button type="button" class="it-btn it-soft" data-hnew>حساب جديد <kbd>F6</kbd></button>' +
          '<button type="button" class="it-btn it-soft" data-hedit disabled>تعديل <kbd>F7</kbd></button></div>' +
        '<div class="mic-row">' + field(ret ? 'مذكرة' : 'ملاحظات <kbd>F2</kbd>', 'data-note maxlength="300" dir="auto"', b.note) + M.dictate('.sa-pop[data-name="hd"] input[data-note]', 'قول الملاحظة') + '</div>' +
      '</div><div class="sa-hdcol"><h4 class="sa-hdh">مندوب توصيل الطلبات</h4>' +
        '<div class="sa-hdscope" role="tablist"><button type="button" class="on" data-scope="duty">في الخدمة</button><button type="button" data-scope="all">الكل</button></div>' +
        '<div class="sa-boys" data-boys><p class="ag-muted">بجيب…</p></div>' +
        (ret ? '' : discFields(b) + '<div class="sa-two">' + shown('الاجمالي', 'data-v', 'big') + numField('المبلغ المتوقع دفعه', 'data-exp', '', 'big') + '</div>' +
          '<div class="sa-notes" data-cashes></div>' + shown('النقد المنصرف كباقى', 'data-co', 'big')) +
      '</div></div>' + acts(ret ? 'حفظ المرتجع' : 'حفظ وطباعة'), true);
    const qn = p.q('[data-hq]'), qt = p.q('[data-ht]'), list = p.q('.sa-hdhits'), card = p.q('[data-hdc]'), edit = p.q('[data-hedit]');
    const boxB = p.q('[data-boys]'), exp = p.q('[data-exp]'), note = p.q('[data-note]'), okB = p.q('[data-ok]');
    const dueNow = () => { const v = d ? d.value() : discC(b); return taxedC(b) - (v == null ? 0 : v); };
    const firstBoy = () => boxB.querySelector('[data-boy].on') || boxB.querySelector('[data-boy]');
    // ---- العميل
    const loadAll = () => (all ? Promise.resolve(all) : ui.call('/v_customer_pick?select=' + HDC + '&is_delivery=eq.true&active=eq.true&order=name.asc&limit=5000')
      .then((r) => { all = (r || []).map(hdOf); return all; }));
    const find = () => {
      const q = fold(qn.value), t = ascii(qt.value).replace(/\D/g, '').replace(/^0+/, '');
      if (!q && !t) return [];
      const ws = q ? q.split(' ') : [];
      let r = all.filter((c) => ws.every((w) => fold(c.name).indexOf(w) >= 0) && (!t || c.phones.some((x) => ascii(x).replace(/\D/g, '').indexOf(t) >= 0)));
      if (!r.length && q && !t) r = M.soundNames(qn.value, all, (x) => x.name, 12);   // الاسم بالصوت أو بإملا تاني
      return r.slice(0, 12);
    };
    const showHits = () => {
      list.classList.toggle('hidden', !hits.length);
      list.innerHTML = hits.map((c, i) => '<button type="button" class="' + (i === at ? 'on' : '') + '" data-h="' + i + '"><span dir="auto">' + esc((c.title ? c.title + ' ' : '') + c.name) + '</span><small>' +
        esc(c.where || 'من غير عنوان') + (c.phones[0] ? ' · <bdi dir="ltr">' + esc(c.phones[0]) + '</bdi>' : '') + '</small></button>').join('');
    };
    const drawCust = () => {
      edit.disabled = !cust;
      card.classList.toggle('on', !!cust);
      card.innerHTML = !cust ? '<p class="ag-muted">اكتب جزء من اسم العميل أو رقم تليفونه</p>'
        : '<b dir="auto">' + esc((cust.title ? cust.title + ' ' : '') + cust.name) + '</b>' + (cust.where ? '<span dir="auto">' + esc(cust.where) + '</span>' : '<span class="ag-err">من غير عنوان: «تعديل» (F7)</span>') +
          (cust.more ? '<small dir="auto">' + esc(cust.more) + '</small>' : '') +
          (cust.phones.length ? '<small>' + cust.phones.map((x) => '<bdi dir="ltr">' + esc(x) + '</bdi>').join(' · ') + '</small>' : '') +
          (cust.disc ? '<small>خصم العميل ' + esc(cust.disc) + '%</small>' : '');
    };
    // «خصم» من كارت العميل (زي الآجل): بيتحط لوحده لو مفيش خصم اتكتب على الفاتورة، وعميل تاني من غير خصم بيرجّع اللي كان
    const cardDisc = (c) => {
      if (!d) return;
      if (c && c.disc > 0 && (d.card() || (!d.touched() && !cents(b.disc)))) d.byCard(c.disc);
      else if (!(c && c.disc > 0) && d.card()) { d.reset(); worth(); }
    };
    const choose = (c) => {
      if (!c.active) { p.err('العميل ده ملغى'); return; }
      clearTimeout(timer); seq += 1; wait = false;
      cust = c; hits = []; showHits(); p.err('');
      qn.value = c.name; qt.value = c.phones[0] || '';
      drawCust(); cardDisc(c); worth();
      focusSel(boy ? (exp || note) : (firstBoy() || exp || note));
    };
    let wait = false, go1 = false, seq = 0;   // Enter قبل ما القايمة تيجي: بيستناها
    const search = () => {
      cust = null; drawCust(); at = 0; clearTimeout(timer);
      const my = ++seq;
      go1 = false; wait = !!(qn.value.trim() || qt.value.trim());
      if (!wait) { hits = []; showHits(); p.err(''); return; }
      timer = setTimeout(() => loadAll().then(() => {
        if (pops.indexOf(p) < 0 || my !== seq) return;
        wait = false; hits = find();
        if (go1 && hits.length === 1) { choose(hits[0]); return; }
        showHits();
        p.err(hits.length ? '' : 'مفيش عميل توصيل بالاسم أو الرقم ده: «حساب جديد» (F6)');
      }).catch((e) => { wait = false; if (e.message !== '401') p.err(e.message); }), 120);
    };
    const other = () => {
      clearTimeout(timer); seq += 1; wait = false;
      cust = null; qn.value = ''; qt.value = ''; hits = []; showHits(); drawCust(); cardDisc(null); worth(); p.err(''); focusSel(qn);
    };
    // «حساب جديد» (F6) و«تعديل» (F7) من جوه البيع: كارت التوصيل (زي «كروت العملاء ← توصيل طلبات») والعميل بيتختار على طول
    const form = (c) => {
      if (!/^(owner|manager|pharmacist)$/.test((ui.session && ui.session.role) || '')) { p.err('إضافة وتعديل عملاء التوصيل للمالك أو المدير أو الصيدلي'); return; }
      const v = c || { phones: [] };
      if (!c && qt.value.trim()) v.phones = [ascii(qt.value).replace(/[\s()\-]/g, '')];   // الرقم اللي اتدور بيه
      if (!c && !qt.value.trim() && qn.value.trim()) v.name = qn.value.trim();
      const f = popup('hdform', c ? 'بيانات عميل توصيل' : 'حساب جديد',
        '<div class="sa-two sa-hdname">' + field('اللقب', 'data-ft maxlength="30" dir="auto"', v.title) + field('الإســـم', 'data-fn maxlength="80" dir="auto"', v.name) + '</div>' +
        '<div class="sa-two sa-hdname">' + field('رقم المبنى', 'data-fb maxlength="20" dir="auto"', v.building) + field('إسم الشارع', 'data-fs maxlength="120" dir="auto"', v.street) + '</div>' +
        '<div class="sa-three">' + field('المنطقة', 'data-fa maxlength="80" dir="auto"', v.area) + field('رقم الدور', 'data-ff maxlength="20" dir="auto"', v.floor) +
          field('رقم الشقة', 'data-fl maxlength="20" dir="auto"', v.flat) + '</div>' +
        field('معلومات اخرى', 'data-fm maxlength="300" dir="auto"', v.more) +
        field('أرقام التليفون <small>(أكتر من رقم: بينهم مسافة)</small>', 'data-fp inputmode="tel" dir="ltr"', (v.phones || []).join(' ')) + acts('حفظ (Enter)'));
      const boxes = Array.prototype.slice.call(f.w.querySelectorAll('input'));
      let busy = false;
      const ok = () => {
        if (busy) return;
        const g = (k) => f.q('[data-' + k + ']').value.trim();
        if (!g('fn')) { f.err('اكتب اسم العميل'); focusSel(f.q('[data-fn]')); return; }
        const phones = ascii(g('fp')).split(/[\s,،;]+/).map((x) => x.replace(/[()\-]/g, '')).filter(Boolean);
        if (phones.some((x) => !/^\+?\d{5,15}$/.test(x))) { f.err('رقم التليفون مش مظبوط'); focusSel(f.q('[data-fp]')); return; }
        const body = { id: c ? c.id : null, delivery: true, name: g('fn'), phones, title: g('ft'), building: g('fb'), street: g('fs'), area: g('fa'), floor: g('ff'), flat: g('fl'), address: g('fm') };
        if (!c) body.cash_ok = true;   // زي «حساب جديد» في الكروت: «تمكين العميل من الشراء نقدا» متعلّمة
        busy = true; f.err('بيتحفظ…');
        ui.call('/rpc/save_customer', { method: 'POST', body: { p: body } }).then((r) => {
          close(f);
          all = null;   // القايمة تتحمّل من جديد بالكارت الجديد
          return loadAll().then(() => {
            const x = all.find((y) => y.id === r.id);
            if (x) choose(x);
            if (r.warn) p.err('تنبيه: ' + r.warn);
          });
        }).catch((e) => { busy = false; if (e.message !== '401') f.err(e.message); });
      };
      f.q('[data-ok]').onclick = ok;
      f.key = (k) => {
        if (k !== 'Enter') return false;
        const a = document.activeElement, i = boxes.indexOf(a);
        if (i >= 0 && boxes[i + 1]) focusSel(boxes[i + 1]); else ok();
        return true;
      };
      focusSel(f.q(c ? '[data-fn]' : v.name ? '[data-ft]' : '[data-fn]'));
    };
    // ---- المندوب: «في الخدمة» دلوقتي (ساعات الشغل وأيام العطلات من كارته) أو «الكل»
    const shownBoys = () => (boys || []).filter((x) => scope === 'all' || (S && S.onDuty(x, new Date())));
    const drawBoys = () => {
      p.w.querySelectorAll('[data-scope]').forEach((x) => x.classList.toggle('on', x.getAttribute('data-scope') === scope));
      if (!boys) return;
      const l = shownBoys();
      if (boy && !l.some((x) => x.id === boy.id)) boy = null;
      if (!boy && l.length === 1) boy = l[0];
      boxB.innerHTML = !boys.length ? '<p class="ag-err">لا يوجد بيانات مسجلة لمندوبين التوصيل</p><button type="button" class="it-btn it-soft" data-addboy>كروت مندوبين توصيل الطلبات</button>'
        : !l.length ? '<p class="ag-muted">لا يوجد بيانات لمندوبين التوصيل في الوقت العمل: «الكل»</p>'
        : l.map((x) => '<button type="button" class="sa-boy' + (boy && boy.id === x.id ? ' on' : '') + '" data-boy="' + esc(x.id) + '"><b dir="auto">' + esc(x.name) + '</b><small>' +
            (Number(x.out) ? 'معاه ' + Number(x.out) + (Number(x.out) === 1 ? ' طلب' : ' طلبات') + ' برّه' : 'مفيش معاه طلبات') +
            (x.phones && x.phones[0] ? ' · <bdi dir="ltr">' + esc(telOf(x.phones[0])) + '</bdi>' : '') + '</small></button>').join('');
    };
    ui.call('/rpc/delivery_boys', { method: 'POST', body: {} }).then((r) => {
      if (pops.indexOf(p) < 0) return;
      boys = r || [];
      drawBoys();
      if (boys.length && !shownBoys().length) {
        // بيكتب اسم العميل فعلًا (أو اختاره): السؤال كان بياكل باقي حروف الاسم، فالكل بيتعرض من غيره (2026-12-23)
        if (cust || qn.value.trim() || qt.value.trim()) { scope = 'all'; drawBoys(); return; }
        ask('لا يوجد بيانات لمندوبين التوصيل في الوقت العمل. هل تود تحميل كل مندوبين التوصيل المتاحين؟', () => { scope = 'all'; drawBoys(); focusSel(cust ? firstBoy() || exp || note : qn); }, () => focusSel(qn), 'sale.boys-all');
      }
    }).catch((e) => { boys = []; if (e.message !== '401') boxB.innerHTML = '<p class="ag-err">' + esc(e.message) + '</p>'; });
    boxB.addEventListener('click', (e) => {
      const x = e.target.closest('[data-boy]');
      if (x) { boy = boys.find((y) => String(y.id) === x.getAttribute('data-boy')) || null; drawBoys(); p.err(''); focusSel(exp || note); return; }
      if (e.target.closest('[data-addboy]')) { close(p); if (!ui.go || !ui.go('delivery')) flash('«كروت مندوبين توصيل الطلبات» مش متاحة ليك', true); }
    });
    p.w.querySelectorAll('[data-scope]').forEach((x) => { x.onclick = () => { scope = x.getAttribute('data-scope'); drawBoys(); const f1 = firstBoy(); if (f1) f1.focus(); }; });
    // ---- الفلوس: الاجمالي بعد الخصم، والمتوقع (بيمشي مع الاجمالي لحد ما يتكتب فيه)، والفكة اللي بتطلع مع المندوب
    function worth() {
      if (ret) return;
      const due = dueNow();
      p.q('[data-v]').textContent = n2(due);
      if (autoExp) exp.value = n2(due);
      const e = exp.value.trim() && isNum(exp.value) ? cents(num(exp.value)) : null, co = p.q('[data-co]');
      co.textContent = e == null ? '—' : n2(e - due);
      co.classList.toggle('short', e != null && e < due);
      p.q('[data-cashes]').innerHTML = notesFor(due).map((v, i) => '<button type="button" class="' + (e === v ? 'on' : '') + '" data-cash="' + v + '">' +
        (i ? '' : '<small>بالظبط</small> ') + '<b dir="ltr">' + n2(v) + '</b></button>').join('');
    }
    if (!ret) {
      d = discBind(p, b, worth);
      exp.addEventListener('input', () => { autoExp = false; p.err(''); worth(); });
      p.q('[data-cashes]').addEventListener('click', (e) => {
        const x = e.target.closest('[data-cash]');
        if (!x) return;
        const v = Number(x.getAttribute('data-cash'));
        exp.value = n2(v); autoExp = v === dueNow(); worth(); okB.focus();
      });
    }
    qn.addEventListener('input', search);
    qt.addEventListener('input', search);
    list.addEventListener('click', (e) => { const x = e.target.closest('[data-h]'); if (x) choose(hits[Number(x.getAttribute('data-h'))]); });
    p.q('[data-hother]').onclick = other;
    p.q('[data-hnew]').onclick = () => form(null);
    edit.onclick = () => { if (cust) form(cust); };
    const ok = () => {
      if (!cust) { p.err('يجب اختيار عميل أولا'); focusSel(qn); return; }
      if (!boy) {
        // محدش في الخدمة و«لا» على السؤال: Enter كان بيعيد نفس الرسالة والمؤشر مايوصلش لأي مندوب. «الكل» بيتعرض والمؤشر على أول واحد
        if (boys && boys.length && !shownBoys().length) { scope = 'all'; drawBoys(); }
        if (boy) { focusSel(exp || note); return; }
        p.err(boys && !boys.length ? 'لا يوجد بيانات مسجلة لمندوبين التوصيل' : 'اختار مندوب التوصيل'); const f1 = firstBoy(); if (f1) f1.focus(); return;
      }
      const hd = { id: cust.id, name: (cust.title ? cust.title + ' ' : '') + cust.name, where: cust.where, more: cust.more, phones: cust.phones, boy: boy.name, boyId: boy.id };
      if (ret) {
        b.note = note.value.trim();
        close(p); keep(); render();
        save({ how: 'delivery', paid: 0, change: 0, hd });
        return;
      }
      const v = d.value();
      if (v == null) { p.err('الخصم أرقام بس'); return; }
      // خصم الكارت: نسبة المالك للعميل ده، مش خصم البياع (مالوش صلاحية ولا «أقصى نسبة خصم»)
      const er = d.touched() && !d.card() && can('sales_discount') ? discErr(d, v, 'hd') : '';
      if (er) { p.err(er); return; }
      if (v > grossC(b)) { p.err('الخصم أكبر من الفاتورة'); return; }
      if (d.touched() && !d.card() && v !== discC(b) && !can('sales_discount')) { p.err(NOT.sales_discount); return; }
      const due = taxedC(b) - v;
      if (!exp.value.trim() || !isNum(exp.value)) { p.err('اكتب المبلغ المتوقع دفعه أرقام بس'); focusSel(exp); return; }
      const e = cents(num(exp.value));
      if (e < due) { p.err('المبلغ المتوقع دفعه يجب ان يكون اكبر من او يساوي الاجمالي'); focusSel(exp); return; }
      if (d.touched()) setDisc(b, v);
      b.note = note.value.trim();
      close(p); keep(); render();
      save({ how: 'delivery', paid: 0, change: e - due, expected: e, hd });
    };
    okB.onclick = ok;
    p.key = (c) => {
      if (hits.length && (c === 'ArrowDown' || c === 'ArrowUp')) { at = clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, hits.length - 1); showHits(); return true; }
      if (c === 'F5') { other(); return true; }
      if (c === 'F6') { form(null); return true; }
      if (c === 'F7') { if (cust) form(cust); else p.err('يجب اختيار عميل أولا'); return true; }
      if (c === 'F2') { focusSel(note); return true; }
      const a = document.activeElement;
      if (d && ((c === 'ArrowDown' && a === d.pc) || (c === 'ArrowUp' && a === d.am))) { focusSel(c === 'ArrowDown' ? d.am : d.pc); return true; }
      // بين المندوبين بالأسهم
      if ((c === 'ArrowLeft' || c === 'ArrowRight' || c === 'ArrowDown' || c === 'ArrowUp') && a && a.hasAttribute('data-boy')) {
        const bs = Array.prototype.slice.call(boxB.querySelectorAll('[data-boy]')), i = bs.indexOf(a);
        const nx = bs[clamp(i + (c === 'ArrowLeft' || c === 'ArrowDown' ? 1 : -1), 0, bs.length - 1)];
        if (nx) nx.focus();
        return true;
      }
      if (c !== 'Enter') return false;
      if (a === qn || a === qt) {
        if (wait) go1 = true;
        else if (hits[at]) choose(hits[at]);
        else if (cust) focusSel(firstBoy() || exp || note);
        else if (a === qn && !qt.value.trim()) focusSel(qt);
        else p.err('مفيش عميل توصيل بالاسم أو الرقم ده: «حساب جديد» (F6)');
        return true;
      }
      if (a && a.matches('button:not([data-ok])')) { a.click(); return true; }
      if (d && (a === d.pc || a === d.am)) { focusSel(exp); return true; }
      ok();
      return true;
    };
    drawCust();
    worth();
    focusSel(qn);
  }
  // «مذكرة» (M): بتتحفظ مع الفاتورة، بيع أو مرتجع (زي xMemo في فارما فلاي)
  function openMemo() {
    const b = bill();
    if (locked(b)) return;
    const p = popup('memo', 'مذكرة', '<div class="mic-row"><label class="sa-f"><span>اكتب المذكرة (بتتحفظ مع الفاتورة)</span><textarea data-t rows="4" maxlength="300" dir="auto">' + esc(b.note) + '</textarea></label>' +
      M.dictate('.sa-pop[data-name="memo"] textarea', 'قول المذكرة') + '</div>' + acts('موافق (Enter)'));
    const t = p.q('[data-t]');
    const ok = () => { b.note = t.value.trim(); close(p); keep(); render(); };
    p.q('[data-ok]').onclick = ok;
    p.key = (c, e) => (c === 'Enter' && !e.shiftKey ? (ok(), true) : false);
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
  }
  // صنف جدول في الفاتورة: اسم المريض والدكتور (ورقم الروشتة) قبل الحفظ، زي ما الدفتر بيطلب
  function openRx(then) {
    const b = bill(), rx = b.rx || {};
    const named = (label, key, value) => '<div class="mic-row">' + field(label, key + ' dir="auto"', value) + M.mic('.sa-pop[data-name="rx"] input[' + key + ']', 'قول ' + label) + '</div>';
    const p = popup('rx', 'بيانات الروشتة (صنف جدول)', named('اسم المريض', 'data-pt', rx.patient) + named('اسم الدكتور', 'data-dr', rx.doctor) +
      field('رقم الروشتة', 'data-no dir="auto"', rx.no) + acts('موافق (Enter)'));
    const pt = p.q('[data-pt]'), dr = p.q('[data-dr]'), no = p.q('[data-no]');
    const ok = () => {
      if (!pt.value.trim()) { p.err('اكتب اسم المريض'); focusSel(pt); return; }
      if (!dr.value.trim()) { p.err('اكتب اسم الدكتور'); focusSel(dr); return; }
      b.rx = { patient: pt.value.trim(), doctor: dr.value.trim(), no: no.value.trim() };
      close(p); keep();
      then();
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (c) => {
      if (c !== 'Enter') return false;
      const a = document.activeElement;
      if (a === pt) focusSel(dr); else if (a === dr) focusSel(no); else ok();
      return true;
    };
    focusSel(pt);
  }
  function cancel() {
    const b = bill();
    if (!b.lines.length && !b.disc && !b.cust && !b.ccust && !b.note) return;
    if (!allow('cancel_sales')) return;
    if (holdOn()) return;
    ask(b.sent ? 'الفاتورة دي اتبعتت للدفتر ومارجعش رد وممكن تكون اتحفظت. تلغيها من الشاشة بس؟' : kind === 'return' ? 'تلغي المرتجع ده؟' : 'تلغي العملية دي؟', () => {
      const bk = book();
      unhold(b);
      // فيه فواتير تانية مفتوحة: شباك دي بيتقفل واللي بعدها تبقى الشغّالة (زي الحفظ)، ولوحدها: بتفضى
      if (bk.bills.length > 1) { bk.bills.splice(bk.cur, 1); bk.cur = clamp(bk.cur, 0, bk.bills.length - 1); } else bk.bills[bk.cur] = newBill();
      prune(); sel = -1; keep(); render();
    });
  }
  // شباك أزرار (انهاء، خيارات): كل زرار بحرفه أو رقمه، والأسهم تختار وEnter أو الدوسة تنفّذ. row = [الاسم، المفتاح، الدالة، كود المفتاح]
  function menuPopup(name, title, rows, foot) {
    const p = popup(name, title, '<div class="sa-menu">' + rows.map((r, i) => r === '-' ? '<hr>' :
      '<button type="button" data-o="' + i + '"' + (r[2] ? '' : ' disabled') + '><span>' + r[0] + '</span><kbd dir="ltr">' + r[1] + '</kbd></button>').join('') + '</div>' + (foot || ''));
    const btns = Array.prototype.slice.call(p.w.querySelectorAll('[data-o]:not([disabled])'));
    const go = (i) => { const r = rows[i]; if (!r || !r[2]) return; close(p); r[2](); };
    p.w.addEventListener('click', (e) => { const x = e.target.closest('[data-o]'); if (x) go(Number(x.getAttribute('data-o'))); });
    p.key = (c, e) => {
      const at = btns.indexOf(document.activeElement);
      if (c === 'ArrowDown' || c === 'ArrowUp') { btns[clamp((at < 0 ? -1 : at) + (c === 'ArrowDown' ? 1 : -1), 0, btns.length - 1)].focus(); return true; }
      if (c === 'Enter') { const x = btns[at < 0 ? 0 : at]; if (x) go(Number(x.getAttribute('data-o'))); return true; }
      if (e && e.repeat) return true;
      if (c === opened.c && Date.now() - opened.at < 700) return true;   // الحرف اللي لسه فاتح الشباك
      const i = rows.findIndex((r) => r !== '-' && r[2] && r[3] && r[3].indexOf(c) >= 0);
      if (i >= 0) { go(i); return true; }
      return false;
    };
    if (btns[0]) btns[0].focus();
    return p;
  }
  // «انهاء» (شباك فارما فلاي frmPOSEnd): نقــدية، آجـلة، توصيل طلبات (cmdHD)، حفظ للإسترجاع، إلغاء العملية، رجوع للبيع.
  // الفاتورة فاضية: مفيش حاجة تنتهي، فالشاشة بتتقفل والفواتير المفتوحة التانية بتفضل
  function openEnd() {
    const ret = kind === 'return';
    if (!bill().lines.length) { ui.closeWindow(); return; }
    menuPopup('end', 'انهاء', [
      [ret ? 'مرتجع نقدي' : toCashier() ? 'نقــدية (للكاشير)' : 'نقــدية', 'C', openCash, ['KeyC', 'Digit1', 'Numpad1']],
      [ret ? 'مرتجع آجل' : 'آجـلة', 'R', openCredit, ['KeyR', 'Digit2', 'Numpad2']],
      [ret ? 'مرتجع توصيل طلبات' : 'توصيل طلبات', 'H', openHD, ['KeyH', 'Digit7', 'Numpad7']],
      ['حفظ للإسترجاع', '3', openHold, ['Digit3', 'Numpad3']],
      ['إلغاء العملية', 'Shift+X', cancel, ['Shift+KeyX', 'Digit4', 'Numpad4']],
      !ret && ['حفظ مع استلام جزء من الثمن', 'P', () => openPartial(null), ['KeyP', 'Digit6', 'Numpad6']],
      ['تبادل اصناف', 'K', openExchange, ['KeyK', 'Digit8', 'Numpad8']],
      [ret ? 'رجوع للمرتجع' : 'رجوع للبيع', 'Esc', () => {}, ['Digit5', 'Numpad5']]
    ].filter(Boolean));
  }
  // بعد الحفظ أو «حفظ للإسترجاع»: الفاتورة بتطلع من المفتوحة واللي بعدها تبقى الشغّالة
  // حفظ رده ضاع وبعدها الفاتورة خلصت بطريقة تانية: تذكرتها (لو اتحفظت) ماتفضلش في «المحفوظة» وتتباع مرتين
  function unhold(b) {
    if (!b.hu) return;
    const id = b.hu;
    b.hu = null;
    ui.call('/rpc/drop_held_uuid', { method: 'POST', body: { p_uuid: id } }).catch(() => {});
  }
  function dropBill(k, b) {
    unhold(b);
    const bk = books[k], i = bk.bills.indexOf(b), was = bk.bills[bk.cur];
    if (i >= 0) bk.bills.splice(i, 1);
    if (!bk.bills.length) bk.bills.push(newBill());
    // لو المستخدم كان على فاتورة تانية وقت الحفظ: يفضل عليها. وإلا اللي بعد الفاتورة اللي اتحفظت
    const keepAt = was && was !== b ? bk.bills.indexOf(was) : -1;
    bk.cur = keepAt >= 0 ? keepAt : clamp(i < 0 ? bk.cur : i, 0, bk.bills.length - 1);
    if (k === kind) { prune(); sel = -1; }
    keep();
    render();
  }
  async function isItem(s) {
    const t = s.toLowerCase();
    if (s.length < 2) return false;
    try { return (await fetchNames(s)).some((r) => [r.name_en, r.name_ar].some((n) => String(n || '').toLowerCase().indexOf(t) === 0)); } catch (e) { return false; }
  }
  // «[S] حفظ» و«انهاء ← حفظ للإسترجاع»: «ادخل اسم لتعريف تذكرة البيع»، والفاتورة بتتحفظ في الدفتر من غير قبض ولا خروج بضاعة وترجع من أي جهاز.
  // (لحد 2026-12-24 كان S بيفتح شباك النقدي زي C بالظبط، والمالك لقاها)
  function openHold() {
    const b = bill(), k = kind;
    if (!b.lines.length) { flash('ضيف صنف الأول', true); return; }
    if (!allow('save_sales') || locked(b)) return;
    const p = popup('hold', 'حفظ للإسترجاع', '<div class="mic-row">' + field('ادخل اسم لتعريف تذكرة البيع', 'data-n maxlength="60" dir="auto"', b.held ? b.held : b.cust ? b.cust.name : b.ccust ? b.ccust.name : '') +
      M.mic('.sa-pop[data-name="hold"] input[data-n]', 'قول الاسم') + '</div>' + acts('حفظ (Enter)', (k === 'sale' ? '<button type="button" class="it-btn it-soft" data-part>جزء من الثمن <kbd dir="ltr">F4</kbd></button>' : '') + '<button type="button" class="it-btn it-soft" data-close>خروج</button>'));
    const box = p.q('[data-n]'), ch = () => (opened.p === p && opened.run) || '';
    let busy = false, first = 0, sure = false;
    box.addEventListener('input', () => { p.err(''); if (!first) first = Date.now(); });
    const ok = async () => {
      const name = box.value.trim();
      if (busy) return;
      if (!name) { p.err('ادخل اسم لتعريف تذكرة البيع'); focusSel(box); return; }
      busy = true;
      // اللي بيكتب على مهله اسم صنف أوله S: الشباك فتح بأول حرف وباقي الاسم نزل في خانة الاسم. لو فيه صنف بالاسم ده بيسأل الأول
      const item = ch() + name;
      if (!sure && ch() && first && first - opened.at < 1500 && await isItem(item)) {
        busy = false;
        ask('فيه أصناف اسمها بيبدأ بـ«' + item + '»: عاوز تدوّر على الصنف؟', () => { close(p); openSearch(item, true); }, () => { sure = true; ok(); });
        return;
      }
      // الرد ممكن يضيع والتذكرة اتحفظت: رقمها (b.hu) بيفضل مع الفاتورة، فالمحاولة التانية بتعدّل نفس التذكرة، ولو الفاتورة اتباعت أو اتلغت التذكرة بتتشال
      if (!b.hu) { b.hu = uuid(); keep(); }
      try {
        await ui.call('/rpc/hold_sale', { method: 'POST', body: { p: { client_uuid: b.hu, kind: k, name, total: dueC(b) / 100,
          bill: { lines: b.lines, disc: b.disc, cust: b.cust, ccust: b.ccust || null, sub: b.sub || null, note: b.note, rx: b.rx, use: b.use || null } } } });
      } catch (e) { busy = false; if (/اتحمّلت من الاسترجاع/.test(e.message)) { b.hu = null; keep(); } if (e.message !== '401') p.err(e.message); return; }
      close(p);
      b.hu = null;
      dropBill(k, b);
      flash('اتحفظت للإسترجاع باسم «' + name + '»: ترجع من «خيارات ← ' + (k === 'return' ? 'تذاكر مرتجعات محفوظة' : 'تذاكر مبيعات محفوظة') + '»');
    };
    // العميل هيدفع جزء دلوقتي: نفس الاسم لـ«حفظ عملية البيع مع استلام جزء من الثمن»
    const part = () => { if (busy) return; const name = box.value.trim(); close(p); openPartial(null, name); };
    if (p.q('[data-part]')) p.q('[data-part]').onclick = part;
    p.q('[data-ok]').onclick = ok;
    p.key = (c, e) => {
      if (e && e.repeat && c === opened.c && opened.p === p && !first) return true;   // سايب S مضغوط: مش كتابة
      if (c === 'F4' && k === 'sale') { part(); return true; }
      if (c !== 'Enter') return false;
      const a = document.activeElement;
      if (a && a.matches && a.matches('button') && !a.hasAttribute('data-ok')) a.click(); else ok();
      return true;
    };
    p.busy = () => busy;
    focusSel(box);
  }
  // «حفظ عملية البيع مع استلام جزء من الثمن» (فارما فلاي frmPosPartialSaveTicket: اسم العملية، الاجمالى، المدفوع، حفظ / خروج): البيعة بتتحفظ
  // والبضاعة بتطلع، واللي اتدفع بيدخل الدرج، والباقي على اسم العملية لحد «استلام نقدية» من «خيارات ← المبيعات المحفوظة» أو «مبيعات نقدية لم تسدد».
  // لمستنا: «الباقى» بيتحسب وانت بتكتب، والاسم بالصوت. typed = المدفوع اللي اتكتب في شباك «مبيعات نقدية» (بالقرش) لو جاي منه
  function openPartial(typed, named) {
    const b = bill();
    if (!b.lines.length) { flash('ضيف صنف الأول', true); return; }
    if (kind !== 'sale' || !allow('sell_cash') || locked(b)) return;
    const due = dueC(b);
    const p = popup('partial', 'حفظ عملية البيع مع استلام جزء من الثمن', '<div class="mic-row">' +
      field('اسم العملية', 'data-n maxlength="80" dir="auto"', named ? named : b.cust ? b.cust.name : b.ccust ? b.ccust.name : '') + M.mic('.sa-pop[data-name="partial"] input[data-n]', 'قول اسم العملية') + '</div>' +
      shown('الاجمالى', 'data-v', 'huge') + numField('المدفوع', 'data-paid', typed != null && typed < due ? n2(typed) : '', 'huge') + shown('الباقى', 'data-rest', 'huge') +
      acts('حفظ (Enter)'));
    const box = p.q('[data-n]'), paid = p.q('[data-paid]'), rest = p.q('[data-rest]');
    p.q('[data-v]').textContent = n2(due);
    const calc = () => {
      const t = paid.value.trim(), v = !t ? 0 : isNum(t) ? cents(num(t)) : null;
      rest.textContent = v == null ? '—' : n2(due - v);
      rest.classList.toggle('short', v != null && v >= due);
      return v;
    };
    paid.addEventListener('input', () => { p.err(''); calc(); });
    box.addEventListener('input', () => p.err(''));
    const ok = () => {
      const name = box.value.trim(), v = calc();
      if (!name) { p.err('اكتب اسم العملية'); focusSel(box); return; }
      if (v == null) { p.err('اكتب المدفوع أرقام بس'); focusSel(paid); return; }
      if (v >= due) { p.err('المدفوع هو الإجمالي كله: احفظها مبيعات نقدية (C)'); focusSel(paid); return; }
      close(p);
      save({ how: 'partial', paid: v, change: 0, pays: [], name });
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (c) => {
      if (c !== 'Enter') return false;
      if (document.activeElement === box && !paid.value.trim()) focusSel(paid); else ok();
      return true;
    };
    calc();
    focusSel(box.value ? paid : box);
  }
  // «تذاكر مبيعات محفوظة» (شباك فارما فلاي «استرجاع فاتورة مبيعات»: تحميل / الغاء / خروج)
  let heldWait = false;
  async function openHeld() {
    if (heldWait) return;
    const k = kind;
    let rows = null;
    heldWait = true;
    try { rows = await ui.call('/rpc/held_list', { method: 'POST', body: { p_kind: k } }); } catch (e) { if (e.message !== '401') flash(e.message, true); return; } finally { heldWait = false; }
    if (!isMine() || pops.length || k !== kind) return;
    rows = rows || [];
    let at = 0;
    const p = popup('held', k === 'return' ? 'استرجاع فاتورة مرتجع' : 'استرجاع فاتورة مبيعات', rows.length ?
      '<div class="sa-list sa-held"><table><thead><tr><th>الاسم</th><th>الأصناف</th><th>الإجمالي</th><th>اتحفظت</th><th>حفظها</th></tr></thead><tbody>' +
        rows.map((r, i) => '<tr data-k="' + i + '"><td dir="auto">' + esc(r.name) + '</td><td dir="ltr">' + esc(r.lines) + '</td><td dir="ltr">' + n2(cents(r.total)) + '</td>' +
          '<td dir="ltr">' + esc(r.at) + '</td><td dir="auto">' + esc(r.by || '') + '</td></tr>').join('') + '</tbody></table></div>' +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn sa-ok" data-load>تحميل (Enter)</button>' +
        '<button type="button" class="it-btn it-soft" data-drop>الغاء (Del)</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>'
      : '<p class="sa-qtext">لا توجد اى مبيعات محفوظة</p><div class="sa-acts"><button type="button" class="it-btn it-soft sa-ok" data-close>خروج</button></div>', true);
    const trs = p.w.querySelectorAll('tbody tr');
    const mark = () => Array.prototype.forEach.call(trs, (tr, i) => tr.classList.toggle('on', i === at));
    const load = async () => {
      const r = rows[at];
      if (!r) return;
      const bk = books[k], cur = bill();
      if (filled(cur) && bk.bills.length >= MAX[k]) { p.err((k === 'return' ? 'أقصى عدد مرتجعات مفتوحة ' : 'أقصى عدد فواتير مبيعات مفتوحة ') + MAX[k] + ': احفظ أو الغي واحدة'); return; }
      let got = null;
      r.token = r.token || uuid();   // الرد ضاع: Enter تاني بيرجّع نفس التذكرة بدل ما تبقى اتاخدت ومش على الشاشة
      try { got = await ui.call('/rpc/take_held', { method: 'POST', body: { p_id: r.id, p_token: r.token } }); } catch (e) { if (e.message !== '401') p.err(e.message); return; }
      close(p);
      const src = (got && got.bill) || {}, nb = newBill();
      nb.lines = Array.isArray(src.lines) ? src.lines : []; nb.disc = Number(src.disc) || 0; nb.cust = src.cust || null; nb.ccust = src.ccust || null; nb.sub = src.sub || null; nb.note = src.note || ''; nb.rx = src.rx || null;
      if (src.use) nb.use = src.use;
      nb.held = r.name;   // لو اتحفظت تاني: بنفس الاسم
      // الفاتورة اللي عليها عميل أو مذكرة من غير أصناف بتفضل (زي «تحويل الى فاتورة بيع»)
      if (!filled(cur)) bk.bills[bk.cur] = nb; else { bk.bills.push(nb); bk.cur = bk.bills.length - 1; }
      sel = -1; prune(); keep(); render();
      flash('اترجعت التذكرة «' + r.name + '»');
      // أسعارها وموجودها من الدفتر دلوقتي (ممكن تكون اتحفظت من بدري)
      if (await refresh(nb)) { keep(); render(); flash('اترجعت التذكرة «' + r.name + '»، وأسعار فيها اتحدّثت من الدفتر', true); }
    };
    const drop = () => {
      const r = rows[at];
      if (!r) return;
      if (!can('cancel_sales')) { p.err(NOT.cancel_sales); return; }
      ask('تلغي التذكرة «' + r.name + '»؟', async () => {
        try { await ui.call('/rpc/drop_held', { method: 'POST', body: { p_id: r.id } }); } catch (e) { if (e.message !== '401') flash(e.message, true); return; }
        close(p);
        flash('اتلغت التذكرة «' + r.name + '»');
        openHeld();
      });
    };
    p.w.addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-k]');
      if (tr) { at = Number(tr.getAttribute('data-k')); mark(); }
      if (e.target.closest('[data-load]')) load();
      if (e.target.closest('[data-drop]')) drop();
    });
    p.w.addEventListener('dblclick', (e) => { if (e.target.closest('tr[data-k]')) load(); });
    p.key = (c) => {
      if (!rows.length) return c === 'Enter' ? (close(p), true) : false;
      if (c === 'ArrowDown' || c === 'ArrowUp') { at = clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, rows.length - 1); mark(); return true; }
      if (c === 'Enter') { if (!(document.activeElement && document.activeElement.matches('[data-drop], [data-close]'))) load(); else document.activeElement.click(); return true; }
      if (c === 'Delete') { drop(); return true; }
      return false;
    };
    mark();
    p.w.setAttribute('tabindex', '-1');
    p.w.focus();
  }
  // «خيارات» (شباك فارما فلاي «خيارات المبيعات»): تسليم خزينة النقدية، تذاكر مبيعات محفوظة، الرجوع للمبيعات، وبنود فارما فلاي التانية بأرقامها
  function openOptions() {
    const ret = kind === 'return', many = book().bills.length > 1;
    const handover = () => {
      if (book().bills.concat(loadBooks()[OTHER[kind]].bills).some((x) => x.lines.length)) { flash('يجب انهاء عملية البيع الحالية اولا: احفظ أو الغي الفواتير المفتوحة', true); return; }
      if (!ui.show || !ui.show('ctrl+d')) flash('«تسليم خزينة النقدية» مش متاحة ليك', true);
    };
    menuPopup('opts', ret ? 'خيارات المرتجعات' : 'خيارات المبيعات', [
      ['تسليم خزينة النقدية', 'Ctrl+D', handover, ['Digit1', 'Numpad1']],
      [ret ? 'تذاكر مرتجعات محفوظة' : 'تذاكر مبيعات محفوظة', '2', openHeld, ['Digit2', 'Numpad2']],
      ['فتح خزينة النقدية', 'O', openDrawerNow, ['KeyO']],
      [ret ? 'الرجوع للمرتجعات' : 'الرجوع للمبيعات', 'Esc', () => {}, ['Digit3', 'Numpad3']],
      ['طباعة آخر عملية بيع', '4', printLast, ['Digit4', 'Numpad4']],
      !ret && ['ارباح الفاتورة', '5', openProfit, ['Digit5', 'Numpad5']],
      ['ارسال الاصناف الى حقيبة اللواصق', '6', toLabels, ['Digit6', 'Numpad6']],
      ['تحضير الأصناف بالرف', 'P', openPrepare, ['KeyP']],
      !ret && ['المبيعات المحفوظة (جزء من الثمن)', '7', openSaved, ['Digit7', 'Numpad7']],
      !ret && ['مبيعات توصيل لم تسلم', '8', openPending, ['Digit8', 'Numpad8']],
      ['بحث عن مستند', '9', openFind, ['Digit9', 'Numpad9']],
      !ret && ['فاتورة مبيعات غير مرصدة', '0', openUnposted, ['Digit0', 'Numpad0']],
      !ret && ['متابعة فواتير المبيعات الغير مرصدة', 'U', openUnpostedList, ['KeyU']],
      // «تطبيق الضريبة» مالوش مفتاح فبيفضل هنا. مفاتيح الشاشة (F2، Shift+X، Ctrl+R …) اتشالت من هنا (12-15، طلبه: «انت اهتميت بتكرار
      // الازرار فى كل حته … شيل اللى ملوش لزمه»): بتشتغل من الكيبورد ومن سطر المفاتيح زي ما هي
      '-',
      ['تطبيق الضريبة المضافة على الصنف', '', vatOn]
    ].filter(Boolean));
  }

  // «فتح خزينة النقدية» (خيارات المبيعات زي فارما فلاي): الدرج من غير بيعة، بإعداد الجهاز ده («اعدادات فلاى ← خيارات الطباعة»)
  function openDrawerNow() {
    const D = window.AgzaDrawer;
    if (!D || !D.conf().on) { flash('درج النقدية مقفول على الجهاز ده: افتحه من «اعدادات فلاى ← خيارات الطباعة ← درج النقدية»', true); return; }
    flash('بيفتح الدرج…');
    D.open().then((d) => flash(d.ok ? 'اتفتح درج النقدية' : d.error, !d.ok));
  }
  // «تحضير الأصناف بالرف» (فارما فلاي Order [Prepare] مع أدراج RackMisr): أصناف الفاتورة مترتبة بالرف والدرج من كارت الصنف، عشان اللي
  // بيحضّر الطلب يلف الرفوف مرة واحدة، وبتتطبع على ورقة الإيصال. اللي مالوش رف في الآخر. (جهاز الأدراج نفسه بروتوكوله مش معروف: الورقة بتعمل شغله)
  async function openPrepare() {
    const b = bill();
    if (!b.lines.length) { flash('مفيش أصناف في الفاتورة', true); return; }
    const ids = Array.from(new Set(b.lines.map((l) => Number(l.id)).filter((x) => x > 0))), at = {};
    try {
      const rows = ids.length ? await ui.call('/items?select=id,rack,drawer&id=in.(' + ids.join(',') + ')') : [];
      (rows || []).forEach((r) => { at[r.id] = r; });
    } catch (e) { if (e.message !== '401') flash(e.message, true); return; }
    const qty = (l) => [l.packs ? l.packs + ' علبة' : '', l.units ? l.units + ' ' + (l.unit || 'وحدة') : ''].filter(Boolean).join(' و') || '0';
    const list = b.lines.map((l, i) => ({ i, name: l.name, qty: qty(l), rack: at[l.id] ? at[l.id].rack : null, drawer: at[l.id] ? at[l.id].drawer : null }))
      .sort((x, y) => (x.rack == null) - (y.rack == null) || (x.rack || 0) - (y.rack || 0) || (x.drawer || 0) - (y.drawer || 0) || x.i - y.i);
    const none = list.filter((x) => x.rack == null).length;
    const cell = (v) => (v == null ? '<span class="ag-muted">—</span>' : esc(v));
    const p = popup('prep', 'تحضير الأصناف بالرف', '<div class="sa-list sa-prep"><table><thead><tr><th>الرف</th><th>الدرج</th><th>اسم الصنف</th><th>الكمية</th></tr></thead><tbody>' +
      list.map((x) => '<tr><td dir="ltr">' + cell(x.rack) + '</td><td dir="ltr">' + cell(x.drawer) + '</td><td class="sa-name"><span dir="auto">' + esc(x.name) + '</span></td><td>' + esc(x.qty) + '</td></tr>').join('') +
      '</tbody></table></div><div class="sa-foot"><span>' + (none ? (none === 1 ? 'صنف واحد مالوش رف' : none + ' أصناف مالهاش رف') + ': في الآخر · الرف والدرج من كارت الصنف' : 'مترتبة بالرف وبعده الدرج') + '</span></div>' +
      '<div class="sa-acts"><button type="button" class="it-btn sa-ok" data-pprint>طباعة (Enter)</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const print = () => receiptInfo(false).then((info) => {
      if (!window.AgzaReceipt) return;
      window.AgzaReceipt.printPrep({ no: 'فاتورة ' + (book().bills.indexOf(b) + 1), at: new Date().toISOString(), by: (ui.session && ui.session.name) || '', rows: list }, info || {}, home);
      close(p);
    });
    p.q('[data-pprint]').onclick = print;
    p.key = (c) => (c === 'Enter' ? (print(), true) : false);
    p.w.setAttribute('tabindex', '-1');
    p.w.focus();
  }

  // ------------------------------------------------------------------ «تبادل اصناف» (فارما فلاي frmPosExchange، K)
  // الفاتورة اللي على الشاشة بتتسجل على «عملية تبادل» بدل البيع: شاشة البيع = «خروج بضائع» (من الصلاحية اللي اتختارت)، وشاشة المرتجعات =
  // «دخول بضائع» (بالصلاحية اللي اتكتبت). «اختيار حساب تبادل»: العمليات الحالية بالمنصرف والمستلم، أو «عملية جديدة» باسمها
  // («ادخل اسم مناسب لعملية التبادل»). القيمة بسعر البيع من غير خصم: خصم كل ناحية بيتحط في «انهاء عملية التبادل» (Ctrl+K).
  // للمالك والمدير اللي «يمكنه اجراء عمليات تبادل». الدفتر: ph.exchange_list / ph.save_exchange / ph.save_exchange_doc
  let xchBusy = false;
  async function openExchange() {
    const s = (ui && ui.session) || {}, b = bill(), k = kind, out = k === 'sale';
    if (!/^(owner|manager)$/.test(s.role || '') || !can('exchange')) { flash('غير مسموح لك اجراء تبادل', true); return; }
    if (!b.lines.length) { flash('مفيش أصناف في الفاتورة', true); return; }
    if (locked(b)) return;
    const bad = b.lines.find((l) => l.noStock || !l.track);
    if (bad) { sel = b.lines.indexOf(bad); render(); flash('«' + bad.name + '» مالوش رصيد في المخزن: مايدخلش في التبادل', true); return; }
    // دخول بضائع: الصنف اللي له صلاحية لازم صلاحيته تتكتب (زي المرتجع)
    const noX = !out ? b.lines.find((l) => l.hasX && !l.rx) : null;
    if (noX) { sel = b.lines.indexOf(noX); render(); openRetExp(noX, openExchange); return; }
    if (xchBusy) return;
    xchBusy = true;
    let rows = null;
    try { rows = await ui.call('/rpc/exchange_list', { method: 'POST', body: {} }); } catch (e) { xchBusy = false; if (e.message !== '401') flash(e.message, true); return; }
    xchBusy = false;
    if (!isMine() || pops.length || bill() !== b) return;
    const ops = (rows || []).filter((r) => !r.settled);
    // قيمة السطر بسعر البيع زي الدفتر (ph.line_value): اللي الشباك بيوريه هو اللي بيتسجل
    const xval = (l) => partsC(cents(l.price), l.parts, l.packs || 0, l.parts > 1 ? (l.units || 0) : 0);
    const listC = window.AgzaTotal(b.lines, xval);   // المجموع بيترفع مرة واحدة زي الفاتورة (ph.round_total)
    const lost = cents(b.disc) > 0 || b.lines.some((l) => handOf(l) > 0 || offOf(l) > 0);
    let at = ops.length ? 0 : -1, cust = null, found = [];
    // «مبيعات آجلة مع الاستبدال» (فارما فلاي PosCreditExchange، «آجل مع التبادل»): عميل آجل بياخد ويرجّع بضاعة على عملية تبادل باسمه
    // (ph.customer_exchange بيفتحها أول مرة)، ومديونيتها لوحدها («مديونية التبادل» في «خيارات عميل آجل»). عميل الفاتورة (R) بييجي متختار
    const p = popup('xch', 'تبادل اصناف', '<p class="ag-muted sa-fnote">' + (out ? 'الأصناف دي هتطلع «خروج بضائع» على عملية التبادل، مش بيعة' : 'الأصناف دي هتدخل «دخول بضائع» من عملية التبادل، مش مرتجع') + '</p>' +
      (ops.length ? '<div class="sa-list sa-xlist"><table><thead><tr><th>اختيار حساب تبادل</th><th>المنصرف</th><th>المستلم</th><th>الفرق</th></tr></thead><tbody>' +
        ops.map((r, i) => '<tr data-k="' + i + '"><td dir="auto">' + esc(r.name) + '</td><td dir="ltr">' + n2(cents(r.out_total)) + '</td><td dir="ltr">' + n2(cents(r.in_total)) +
          '</td><td dir="ltr">' + n2(cents(r.out_total) - cents(r.in_total)) + '</td></tr>').join('') + '</tbody></table></div>'
        : '<p class="sa-qtext">مفيش عملية تبادل مفتوحة: اكتب اسم العملية الجديدة أو اختار عميل آجل</p>') +
      '<div class="sa-xnew">' + field(ops.length ? 'أو عملية جديدة باسم' : 'اسم عملية التبادل', 'data-xname maxlength="80" dir="auto"', '') +
        field('أو عميل آجل (مبيعات آجلة مع الاستبدال): الكود أو الاسم + Enter', 'data-xcust maxlength="60" dir="auto"', '') + '</div>' +
      '<div class="sa-list sa-xcusts" hidden><table><tbody></tbody></table></div><p class="sa-xwho" data-xwho hidden></p>' +
      '<div class="sa-docsum"><span>' + (out ? 'قيمة البضائع المنصرفة' : 'قيمة البضائع المستلمة') + '</span><b dir="ltr">' + n2(listC) + '</b><small>' + b.lines.length + ' صنف بسعر البيع</small></div>' +
      (lost ? '<p class="ag-muted sa-fnote">خصم الفاتورة والعروض مابيتنقلوش: خصم التبادل بيتحط في «انهاء عملية التبادل»</p>' : '') +
      acts('حفظ (F10)'), true);
    const nameBox = p.q('[data-xname]'), custBox = p.q('[data-xcust]'), trs = p.w.querySelectorAll('.sa-xlist tbody tr');
    const mark = () => Array.prototype.forEach.call(trs, (tr, i) => tr.classList.toggle('on', i === at && !nameBox.value.trim() && !cust));
    const who = p.q('[data-xwho]'), cl = p.q('.sa-xcusts');
    const pick = (c) => {
      cust = c;
      nameBox.value = '';
      cl.hidden = true;
      who.hidden = false;
      who.innerHTML = 'العميل: <b dir="auto">' + esc(c.name) + '</b> <bdi dir="ltr">' + esc(c.code) + '</bdi> · مديونية التبادل <b dir="ltr" data-xdebt>…</b>' +
        ' <button type="button" class="sa-link" data-xdrop>شيل العميل</button>';
      mark();
      ui.call('/rpc/customer_exchange_debt', { method: 'POST', body: { p_id: c.id } })
        .then((d) => { const o = p.q('[data-xdebt]'); if (o && cust === c) o.textContent = n2(cents(d && d.debt)); })
        .catch(() => { const o = p.q('[data-xdebt]'); if (o) o.textContent = '—'; });
    };
    const drop = () => { cust = null; who.hidden = true; who.innerHTML = ''; mark(); };
    const search = async () => {
      const q = custBox.value.trim();
      if (!q) return;
      p.err('');
      let rows = [];
      try { rows = await findCustomers(q, /^\d+$/.test(ascii(q))); } catch (e) { if (e.message !== '401') p.err(e.message); return; }
      if (pops.indexOf(p) < 0) return;
      found = rows.filter((c) => c.active);
      if (found.length === 1) { custBox.value = ''; pick(found[0]); return; }
      if (!found.length) { cl.hidden = true; p.err('مفيش عميل آجل بالكود أو الاسم ده'); return; }
      cl.querySelector('tbody').innerHTML = found.map((c, i) => '<tr data-c="' + i + '"><td dir="ltr">' + esc(c.code) + '</td><td dir="auto">' + esc(c.name) + '</td><td dir="ltr">' + esc(c.phone) + '</td></tr>').join('');
      cl.hidden = false;
    };
    let posting = false, made = null;   // made = العملية الجديدة اللي اتعملت في محاولة فشلت بعدها: المحاولة التانية بنفس الاسم بتستعملها بدل عملية فاضية تانية
    p.busy = () => posting;
    const go = async () => {
      if (posting) return;
      const name = nameBox.value.trim();
      if (!cust && !name && at < 0) { p.err('ادخل اسم مناسب لعملية التبادل'); focusSel(nameBox); return; }
      posting = true;
      p.err('');
      let op = cust || name ? null : ops[at], debt = null;
      try {
        if (cust) { const r = await ui.call('/rpc/customer_exchange', { method: 'POST', body: { p: { customer_id: cust.id } } }); op = { id: r.id, name: r.customer, cust: true }; debt = cents(r.debt); }
        else if (!op && made && made.typed === name) op = made.op;
        else if (!op) { const r = await ui.call('/rpc/save_exchange', { method: 'POST', body: { p: { name } } }); op = { id: r.id, name: r.name }; made = { typed: name, op }; }
        const body = { client_uuid: b.uuid, exchange_id: op.id, direction: out ? 'out' : 'in',
          lines: b.lines.map((l) => ({ item_id: l.id, packs: l.packs || 0, units: l.parts > 1 ? (l.units || 0) : 0, price: l.vp ? l.price : null,
            expiry: out ? (l.x ? String(l.x).slice(0, 7) : null) : (l.rx || null) })) };
        const r = await ui.call('/rpc/save_exchange_doc', { method: 'POST', body: { p: body } });
        posting = false;
        close(p);
        dropBill(k, b);
        const total = cents(r && r.total);
        const after = debt == null ? '' : ' · مديونية التبادل ' + n2(r && r.repeat ? debt : debt + (out ? total : -total));
        flash((r && r.repeat ? 'اتسجلت قبل كده: ' : 'اتسجلت: ') + (out ? 'خروج بضائع' : 'دخول بضائع') + ' رقم ' + ((r && r.no) || '—') +
          (op.cust ? ' على حساب ' + op.name + ' (آجل مع الاستبدال)' : ' على «' + op.name + '»') + ' · القيمة ' + n2(total) + after + ' · المتابعة من «عمليات تبادل البضائع» (Ctrl+K)');
        // «ايصال تبادل بضائع - صرف / استقبال»: «طباعة آخر عملية بيع» بتلاقيه
        const rc = { kind: 'exchange', how: out ? 'out' : 'in', no: (r && r.no) || '', at: new Date().toISOString(), seller: (ui.session && ui.session.name) || '',
          gross: total, disc: 0, vat: 0, total, paid: total, change: 0, fee: 0, cust: { name: op.name }, pays: [], open_name: '', hd: null,
          lines: b.lines.map((l) => ({ id: l.id, name: l.name, price: cents(l.price), packs: l.packs || 0, units: l.parts > 1 ? (l.units || 0) : 0, parts: l.parts, unit: l.unit,
            total: xval(l), x: out ? (l.x ? mmyy(l.x) : '') : (l.rx ? mmyy(l.rx) : ''), sn: '', gi: '' })) };
        try { localStorage.setItem(lastKey(), JSON.stringify(rc)); } catch (e) { /* مفيش تخزين */ }
      } catch (e) {
        posting = false;
        if (e.message !== '401') p.err(e.message);
      }
    };
    p.w.addEventListener('click', (e) => {
      const tr = e.target.closest('.sa-xlist tr[data-k]');
      if (tr) { at = Number(tr.getAttribute('data-k')); nameBox.value = ''; drop(); }
      const c = e.target.closest('.sa-xcusts tr[data-c]');
      if (c) { custBox.value = ''; pick(found[Number(c.getAttribute('data-c'))]); }
      if (e.target.closest('[data-xdrop]')) drop();
      if (e.target.closest('[data-ok]')) go();
    });
    p.w.addEventListener('dblclick', (e) => { if (e.target.closest('.sa-xlist tr[data-k]')) go(); });
    nameBox.addEventListener('input', () => { p.err(''); if (nameBox.value.trim()) drop(); else mark(); });
    custBox.addEventListener('input', () => p.err(''));
    p.key = (c) => {
      const a = document.activeElement;
      if (c === 'F10') { go(); return true; }
      if ((c === 'ArrowDown' || c === 'ArrowUp') && ops.length && a !== nameBox && a !== custBox) { at = clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, ops.length - 1); drop(); return true; }
      if (c === 'Enter') {
        if (a && a.matches && a.matches('button')) { a.click(); return true; }
        if (a === custBox && custBox.value.trim()) { search(); return true; }
        go(); return true;
      }
      return false;
    };
    if (b.cust && b.cust.id) pick({ id: b.cust.id, code: b.cust.code || String(b.cust.id), name: b.cust.name });
    mark();
    if (ops.length || cust) { p.w.setAttribute('tabindex', '-1'); p.w.focus(); } else focusSel(nameBox);
  }

  // ------------------------------------------------------------------ «فاتورة مبيعات غير مرصدة» (فارما فلاي frmPosFakeSales)
  // «خيارات ← 0»: الأصناف اللي على الشاشة بتتطبع «فاتورة مبيعات» باسم العميل وبالتاريخ والوقت اللي يتكتبوا، بخصم (نسبة أو قيمة)، ومابتأثرش على
  // الأرصدة ولا الخزنة. مثال: عميل اشترى قبل كده من غير اسم وعايز فاتورة باسمه. لمستنا: «رقم فاتورة البيع الأصلية» بيربطها بالبيعة الحقيقية.
  // «خيارات ← U» = «متابعة فواتير المبيعات الغير مرصدة»: طباعة تاني، وحذف للمالك. للمالك والمدير (AllowFakeSales). الدفتر: ph.save_unposted_sale
  const isBoss = () => /^(owner|manager)$/.test(((ui && ui.session) || {}).role || '');
  const nowHM = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const unpRc = (d) => ({ kind: 'unposted', how: 'cash', no: d.no, at: d.at, seller: (ui.session && ui.session.name) || '',
    gross: cents(d.gross), disc: cents(d.discount), vat: 0, total: cents(d.net), paid: cents(d.net), change: 0, fee: 0, cust: { name: d.customer }, pays: [], open_name: '', hd: null,
    lines: (d.lines || []).map((l) => ({ id: l.item_id, name: l.name, price: cents(l.price), packs: Number(l.packs) || 0, units: Number(l.units) || 0, parts: Number(l.parts) || 1,
      unit: l.unit || '', total: cents(l.value), x: '', sn: '', gi: '' })) });
  const printUnp = (d, back) => receiptInfo(false).then((info) => {
    const R = window.AgzaReceipt;
    if (!info || !R || !R.printSheet) { flash('الإيصال محتاج تحديث البرنامج', true); return null; }
    // ورقة A4 برأس المنشأة واللوجو (قالب FakeSalesInvoiceTemplate في فارما فلاي)
    return ui.call('/rpc/firm_head', { method: 'POST', body: {} }).then((head) => R.printSheet(unpRc(d), info, head, back || home)).catch((e) => { if (e.message !== '401') flash(e.message, true); });
  });
  let unpBusy = false;
  function openUnposted() {
    if (!isBoss()) { flash('غير مسموح لك عمل فاتورة مبيعات غير مرصدة: للمالك والمدير', true); return; }
    const b = bill(), k = kind;
    if (!b.lines.length) { flash('الفاتورة فاضية: ضيف الأصناف اللي هتتطبع في الفاتورة الأول', true); return; }
    const lineV = (l) => partsC(cents(l.price), l.parts, l.packs || 0, l.parts > 1 ? (l.units || 0) : 0);   // زي شاشة البيع والدفتر
    const gross = window.AgzaTotal(b.lines, lineV);
    const disc0 = clamp(cents(b.disc), 0, gross);
    const p = popup('unp', 'فاتورة مبيعات غير مرصدة',
      '<p class="ag-muted sa-fnote">فاتورة مبيعات مطبوعة بالأصناف اللي على الشاشة: مابتخصمش من المخزون ومابتدخلش فلوس الخزنة</p>' +
      '<div class="sa-unp">' + field('اسم العميل', 'data-un maxlength="80" dir="auto"', (b.cust && b.cust.name) || '') +
        '<label class="sa-f"><span>تاريخ الفاتورة</span><input data-ud type="date" dir="ltr" max="' + today() + '" value="' + today() + '"></label>' +
        '<label class="sa-f"><span>الوقت</span><input data-ut type="time" dir="ltr" value="' + nowHM() + '"></label>' +
        field('رقم فاتورة البيع الأصلية (لو فيه)', 'data-us maxlength="40" dir="ltr"', '') +
        field('الخصم %', 'data-up inputmode="decimal" dir="ltr"', disc0 && gross ? String(Math.round(disc0 * 10000 / gross) / 100) : '') +
        field('قيمة الخصم', 'data-uv inputmode="decimal" dir="ltr"', disc0 ? n2(disc0) : '') + '</div>' +
      '<div class="sa-docsum sa-unpsum"><span>الإجمالي <b dir="ltr">' + n2(gross) + '</b></span><span>الخصم <b dir="ltr" data-ux>' + n2(disc0) + '</b></span>' +
        '<span>بعد الخصم <b dir="ltr" data-un2>' + n2(gross - disc0) + '</b></span><small>' + b.lines.length + ' صنف</small></div>' +
      acts('حفظ وطباعة (F10)'), true);
    const nm = p.q('[data-un]'), dd = p.q('[data-ud]'), tt = p.q('[data-ut]'), sn = p.q('[data-us]'), pc = p.q('[data-up]'), vl = p.q('[data-uv]');
    let disc = disc0;
    const show = () => { p.q('[data-ux]').textContent = n2(disc); p.q('[data-un2]').textContent = n2(gross - disc); };
    // النسبة والقيمة مربوطين: اللي بيتكتب فيه بيحسب التاني
    pc.addEventListener('input', () => {
      p.err('');
      const v = pc.value.trim();
      if (v && !(isNum(v) && num(v) >= 0 && num(v) <= 100)) { p.err('النسبة من 0 لـ 100'); return; }
      disc = v ? rnd(gross * num(v) / 100) : 0;
      vl.value = disc ? n2(disc) : '';
      show();
    });
    vl.addEventListener('input', () => {
      p.err('');
      const v = vl.value.trim();
      if (v && !(isNum(v) && cents(num(v)) >= 0)) { p.err('اكتب الخصم أرقام بس'); return; }
      disc = v ? cents(num(v)) : 0;
      if (disc > gross) { p.err('الخصم أكبر من الفاتورة'); return; }
      pc.value = disc && gross ? String(Math.round(disc * 10000 / gross) / 100) : '';
      show();
    });
    nm.addEventListener('input', () => p.err(''));
    p.busy = () => unpBusy;
    const go = async () => {
      if (unpBusy) return;
      const name = nm.value.trim().replace(/\s+/g, ' ');
      if (!name) { p.err('اكتب اسم العميل'); focusSel(nm); return; }
      if (!dd.value) { p.err('اختار تاريخ الفاتورة'); dd.focus(); return; }
      if (!/^\d{2}:\d{2}/.test(tt.value)) { p.err('اكتب الوقت'); tt.focus(); return; }
      if (disc < 0 || disc > gross) { p.err('الخصم أكبر من الفاتورة'); focusSel(vl); return; }
      const at = dd.value + 'T' + tt.value.slice(0, 5) + ':00';
      if (new Date(at).getTime() > Date.now() + 5 * 60000) { p.err('تاريخ الفاتورة لسه ماجاش'); dd.focus(); return; }
      unpBusy = true;
      p.err('');
      const body = { client_uuid: b.uuid, customer_name: name, customer_id: (b.cust && b.cust.id) || null, doc_at: new Date(at).toISOString(), discount: disc / 100,
        sale_no: ascii(sn.value).trim(), lines: b.lines.map((l) => ({ item_id: l.id, packs: l.packs || 0, units: l.parts > 1 ? (l.units || 0) : 0, price: l.price })) };
      let r = null;
      try { r = await ui.call('/rpc/save_unposted_sale', { method: 'POST', body: { p: body } }); } catch (e) { unpBusy = false; if (e.message !== '401') p.err(e.message); return; }
      unpBusy = false;
      close(p);
      dropBill(k, b);
      flash((r.repeat ? 'اتسجلت قبل كده: ' : 'اتسجلت: ') + 'فاتورة مبيعات غير مرصدة رقم ' + r.no + ' باسم ' + name + ' · بعد الخصم ' + n2(cents(r.net)) +
        ' · مابتأثرش على المخزون ولا الخزنة · المتابعة من «خيارات» ← U');
      printUnp({ no: r.no, at, customer: name, gross: r.gross, discount: r.discount, net: r.net,
        lines: b.lines.map((l) => ({ item_id: l.id, name: l.name, price: l.price, packs: l.packs || 0, units: l.parts > 1 ? (l.units || 0) : 0, parts: l.parts, unit: l.unit,
          value: lineV(l) / 100 })) });
    };
    p.w.addEventListener('click', (e) => { if (e.target.closest('[data-ok]')) go(); });
    p.key = (c) => {
      if (c === 'F10') { go(); return true; }
      if (c === 'Enter') { const a = document.activeElement; if (a && a.matches && a.matches('button')) { a.click(); return true; } go(); return true; }
      return false;
    };
    focusSel(nm);
  }
  // «متابعة فواتير المبيعات الغير مرصدة» (زرار «خيارات المبيعات» في فارما فلاي): من / إلى، وبحث بالرقم أو الاسم؛ «طباعة» و«حذف» (المالك)
  let unpLast = { from: '', to: '', q: '' };
  function openUnpostedList() {
    if (!isBoss()) { flash('غير مسموح لك: متابعة الفواتير الغير مرصدة للمالك والمدير', true); return; }
    const owner = ((ui && ui.session) || {}).role === 'owner';
    const from0 = unpLast.from || (() => { const d = new Date(); d.setDate(d.getDate() - 30); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
    let rows = [], at = 0;
    const p = popup('unpl', 'متابعة فواتير المبيعات الغير مرصدة',
      '<div class="sa-unpbar"><label class="sa-f"><span>من</span><input data-lf type="date" dir="ltr" value="' + esc(from0) + '"></label>' +
        '<label class="sa-f"><span>إلى</span><input data-lt type="date" dir="ltr" value="' + esc(unpLast.to || today()) + '"></label>' +
        field('الرقم أو اسم العميل', 'data-lq maxlength="60" dir="auto"', unpLast.q) + '</div>' +
      '<p class="ag-muted sa-fwhat" data-lw></p>' +
      '<div class="sa-list sa-unpl"><table><thead><tr><th>الرقم</th><th>التاريخ</th><th>العميل</th><th>الإجمالي</th><th>الخصم</th><th>بعد الخصم</th><th>فاتورة البيع</th><th>اتعملت</th></tr></thead><tbody></tbody></table></div>' +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn sa-ok" data-lp>طباعة (Enter)</button>' +
      (owner ? '<button type="button" class="it-btn it-soft" data-ldel>حذف (Delete)</button>' : '') +
      '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const lf = p.q('[data-lf]'), lt = p.q('[data-lt]'), lq = p.q('[data-lq]'), tb = p.q('.sa-unpl tbody');
    const mark = () => Array.prototype.forEach.call(tb.querySelectorAll('tr[data-k]'), (tr, i) => { tr.classList.toggle('on', i === at); if (i === at && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' }); });
    const draw = () => {
      tb.innerHTML = rows.map((r, i) => '<tr data-k="' + i + '"><td dir="ltr">' + esc(r.no) + '</td><td dir="ltr">' + esc(r.day) + ' ' + esc(r.time) + '</td><td dir="auto">' + esc(r.customer) +
        '</td><td dir="ltr">' + n2(cents(r.gross)) + '</td><td dir="ltr">' + (Number(r.discount) ? n2(cents(r.discount)) : '') + '</td><td dir="ltr">' + n2(cents(r.net)) +
        '</td><td dir="ltr">' + esc(r.sale_no || '') + '</td><td dir="auto"><small>' + esc(r.by || '') + ' · <bdi dir="ltr">' + esc(r.made_at) + '</bdi></small></td></tr>').join('') ||
        '<tr><td colspan="8" class="ag-muted">مفيش فواتير غير مرصدة في الفترة دي</td></tr>';
      const net = rows.reduce((s, r) => s + cents(r.net), 0);
      p.q('[data-lw]').textContent = rows.length ? rows.length + ' فاتورة · بعد الخصم ' + n2(net) : '';
      at = clamp(at, 0, Math.max(0, rows.length - 1));
      mark();
    };
    let seq = 0;
    const load = async () => {
      unpLast = { from: lf.value, to: lt.value, q: lq.value.trim() };
      const my = (seq += 1);
      let got;
      try { got = (await ui.call('/rpc/unposted_sales_list', { method: 'POST', body: { p: { from: lf.value, to: lt.value, q: ascii(lq.value).trim() } } })) || []; }
      catch (e) { if (e.message !== '401') p.err(e.message); return; }
      if (my !== seq || pops.indexOf(p) < 0) return;
      rows = got;   // بعد الفحص: رد قديم مابيغيّرش الصفوف من ورا اللي باين
      draw();
    };
    const printIt = async () => {
      const r = rows[at];
      if (!r) return;
      try { const d = await ui.call('/rpc/unposted_sale', { method: 'POST', body: { p_id: r.id } }); printUnp(d, () => { if (pops.indexOf(p) >= 0) p.w.focus(); }); }
      catch (e) { if (e.message !== '401') p.err(e.message); }
    };
    const del = () => {
      const r = rows[at];
      if (!owner || !r) return;
      ask('متأكد من حذف الفاتورة الغير مرصدة ' + r.no + ' باسم ' + r.customer + '؟', async () => {
        try { await ui.call('/rpc/delete_unposted_sale', { method: 'POST', body: { p_id: r.id } }); flash('اتحذفت الفاتورة ' + r.no); load(); }
        catch (e) { if (e.message !== '401') flash(e.message, true); }
      }, () => { if (pops.indexOf(p) >= 0) p.w.focus(); });
    };
    lf.addEventListener('change', load); lt.addEventListener('change', load);
    let qt = null;
    lq.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(load, 300); });
    p.w.addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-k]');
      if (tr) { at = Number(tr.getAttribute('data-k')); mark(); }
      if (e.target.closest('[data-lp]')) printIt();
      if (e.target.closest('[data-ldel]')) del();
    });
    p.w.addEventListener('dblclick', (e) => { if (e.target.closest('tr[data-k]')) printIt(); });
    p.key = (c) => {
      if (c === 'ArrowDown' || c === 'ArrowUp') { if (rows.length) { at = clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, rows.length - 1); mark(); } return true; }
      if (c === 'Enter') { const a = document.activeElement; if (a && a.matches && a.matches('button')) { a.click(); return true; } printIt(); return true; }
      if (c === 'Delete' && document.activeElement !== lq) { del(); return true; }
      return false;
    };
    p.w.setAttribute('tabindex', '-1');
    p.w.focus();
    load();
  }

  // ------------------------------------------------------------------ «بحث عن مستند» (فارما فلاي TicketFinderForm)
  // «خيارات ← 9»: «كود البيع» أو «التاريخ» (ولمستنا «فيها صنف»)، وبعدها «نتيجة البحث عن مستند» (تحميل / خروج). «تحميل» بيفتح الفاتورة
  // بأصنافها واللي رجع منها قبل كده، ومنها: «مرتجع نقدي» / «مرتجع آجل» (نفس سعرها ونصيبها من خصمها وضريبتها، ومايترجعش أكتر من اللي
  // اتباع: ph.post_sale_return بـ sale_id)، و«طباعة»، و«بيع نفس الأصناف» (فاتورة جديدة بأسعار النهارده). الدفتر: ph.find_sale_doc / ph.sale_doc
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const qtyOf = (u, parts, unit) => {
    const x = Number(u) || 0, n = Math.max(1, Number(parts) || 1);
    if (n === 1) return String(Math.round(x * 100) / 100);
    const pk = Math.floor(x / n + 1e-9), rest = Math.round((x - pk * n) * 100) / 100;
    return rest ? (pk ? pk + ' و' : '') + rest + ' ' + (unit || 'جزء') : String(pk);
  };
  // التاريخ والكود الإنجليزي جوه جملة عربي: معزولين عشان مايتقلبوش (15-11-2026)
  const ltrBits = (s) => esc(s).replace(/(\d{4}-\d{2}-\d{2}|[A-Za-z]+-\d{4}-\d+)/g, '<bdi dir="ltr">$1</bdi>');
  let findLast = { q: '', day: '', item: '' }, findBusy = false, docBusy = false;
  function openFind() {
    const s = (ui && ui.session) || {};
    if (s.role === 'cashier') { flash('غير مسموح لك البحث عن مستند: للصيدلي أو المدير أو المالك', true); return; }
    const p = popup('find', 'بحث عن مستند', field('كود البيع', 'data-fq maxlength="40" dir="ltr"', findLast.q) +
      '<label class="sa-f"><span>التاريخ</span><input data-fd type="date" dir="ltr" max="' + today() + '" value="' + esc(findLast.day || today()) + '"></label>' +
      field('فيها صنف (الكود أو أول الاسم)', 'data-fi maxlength="60" dir="auto"', findLast.item) +
      '<p class="ag-muted sa-fnote">كود البيع لوحده يكفي، ومن غيره البحث في يوم التاريخ</p>' + acts('بحث (Enter)'));
    const q = p.q('[data-fq]'), d = p.q('[data-fd]'), it = p.q('[data-fi]');
    const go = async () => {
      const v = { q: ascii(q.value).trim(), day: d.value, item: it.value.trim() };
      if (!v.q && !v.day) { p.err('اكتب كود البيع أو اختار التاريخ'); focusSel(q); return; }
      if (findBusy) return;
      findBusy = true;
      p.err('');
      let rows = null;
      try { rows = await ui.call('/rpc/find_sale_doc', { method: 'POST', body: { p: { q: v.q, day: v.q ? '' : v.day, item: v.item } } }); } catch (e) { findBusy = false; if (e.message !== '401') p.err(e.message); return; }
      findBusy = false;
      if (pops.indexOf(p) < 0) return;
      findLast = v;
      close(p);
      openFound(rows || [], (v.q ? 'كود البيع ' + v.q : 'يوم ' + v.day) + (v.item ? ' · فيها «' + v.item + '»' : ''));
    };
    p.q('[data-ok]').onclick = go;
    p.key = (c) => (c === 'Enter' ? (go(), true) : false);
    focusSel(q);
  }
  // «نتيجة البحث عن مستند» (فارما فلاي TicketFinderResults: تحميل / خروج)، ولمستنا «بحث تاني»
  function openFound(rows, what) {
    let at = 0;
    const p = popup('found', 'نتيجة البحث عن مستند', (rows.length ?
      '<p class="ag-muted sa-fwhat">' + (rows.length >= 300 ? 'أول 300 فاتورة' : rows.length === 1 ? 'فاتورة واحدة' : rows.length + ' فاتورة') + ' · ' + ltrBits(what) + '</p>' +
      '<div class="sa-list sa-found"><table><thead><tr><th>كود البيع</th><th>اليوم</th><th>الوقت</th><th>العميل</th><th>الأصناف</th><th>الإجمالي</th><th>رجع منها</th></tr></thead><tbody>' +
      rows.map((r, i) => '<tr data-k="' + i + '"><td dir="ltr">' + esc(r.no) + (r.pf ? '<small>فارما فلاي</small>' : '') + '</td><td dir="ltr">' + esc(r.day) + '</td><td dir="ltr">' + esc(r.time) +
        '</td><td dir="auto">' + esc(r.customer || (r.credit ? 'آجل' : 'نقدي')) + '</td><td dir="ltr">' + esc(r.lines) + '<small>' + esc(r.items || '') + '</small></td><td dir="ltr">' + n2(cents(r.total)) +
        '</td><td dir="ltr">' + (Number(r.returned) ? n2(cents(r.returned)) : '') + '</td></tr>').join('') + '</tbody></table></div>' +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn sa-ok" data-load>تحميل (Enter)</button>'
      : '<p class="sa-qtext">مفيش فاتورة بيع: ' + ltrBits(what) + '</p><div class="sa-acts">') +
      '<button type="button" class="it-btn it-soft" data-again>بحث تاني</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const trs = p.w.querySelectorAll('tbody tr');
    const mark = () => Array.prototype.forEach.call(trs, (tr, i) => { tr.classList.toggle('on', i === at); if (i === at && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' }); });
    const load = () => { const r = rows[at]; if (!r) return; close(p); openDoc(r.id); };
    const again = () => { close(p); openFind(); };
    p.w.addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-k]');
      if (tr) { at = Number(tr.getAttribute('data-k')); mark(); }
      if (e.target.closest('[data-load]')) load();
      if (e.target.closest('[data-again]')) again();
    });
    p.w.addEventListener('dblclick', (e) => { if (e.target.closest('tr[data-k]')) load(); });
    p.key = (c) => {
      if (c === 'ArrowDown' || c === 'ArrowUp') { if (rows.length) { at = clamp(at + (c === 'ArrowDown' ? 1 : -1), 0, rows.length - 1); mark(); } return true; }
      if (c === 'Enter') { const a = document.activeElement; if (a && a.matches && a.matches('[data-again]')) again(); else if (rows.length) load(); else again(); return true; }
      return false;
    };
    mark();
    p.w.setAttribute('tabindex', '-1');
    p.w.focus();
  }
  // الفاتورة نفسها («تحميل»): أصنافها، واللي رجع من كل صنف، وخانة «مرتجع» (علب، وأجزاء للصنف اللي بيتباع بيها) قصاد اللي لسه يترجع
  async function openDoc(id) {
    if (docBusy) return;
    docBusy = true;
    let d = null;
    try { d = await ui.call('/rpc/sale_doc', { method: 'POST', body: { p_id: id } }); } catch (e) { docBusy = false; if (e.message !== '401') flash(e.message, true); return; }
    docBusy = false;
    if (!d || !isMine() || pops.length) return;
    const ret = kind === 'return';
    const L = (d.lines || []).map((l) => Object.assign({}, l, { parts: Math.max(1, Number(l.parts) || 1), left: Math.max(0, Math.round((Number(l.qty_units) - Number(l.returned || 0)) * 100) / 100), back: 0, val: 0, tax: 0 }));
    const any = L.some((l) => l.left > 0);
    const two = (l) => l.parts > 1 && (l.sell_by_unit || Math.round(l.left * 100) % (l.parts * 100) !== 0);
    // اللي هيرجع زي الدفتر بالقرش (ph.post_sale_return): نصيب كل اللي رجع من السطر لحد دلوقتي بعد خصم الفاتورة، ناقص اللي اتدفع فيه قبل كده،
    // والضريبة على نصيبه قبل الخصم. ولما الفاتورة تكمل رجوع، آخر سطر بياخد كسور التقريب: المرتجعات كلها = اللي اتدفع بالظبط.
    // أرقام صحيحة (BigInt) من غير كسور عشرية
    const N = (x, k) => BigInt(Math.round(Number(x || 0) * k)), div = (a, b) => (b > 0n ? Number((2n * a + b) / (2n * b)) : 0);
    const upTo = (l, u) => N(l.returned, 100) + N(u, 100);
    const valC = (l, u) => Math.max(0, div(N(l.line_total, 100) * upTo(l, u) * N(d.back_net, 100) * N(d.back_wf, 1e8), N(l.qty_units, 100) * N(d.subtotal, 100) * 100000000n) - cents(l.returned_value));
    const taxC = (l, u) => Math.max(0, div(N(l.line_total, 100) * upTo(l, u) * N(l.vat_pct, 100), N(l.qty_units, 100) * 10000n) - cents(l.returned_vat));
    const close2 = (rows, key, whole, done) => {   // آخر سطر بيقفل على المجموع، في حدود كسور التقريب بس
      const picked = rows.filter((l) => l.back > 0), priced = picked.filter((l) => cents(l.line_total) > 0), last = priced[priced.length - 1] || picked[picked.length - 1];   // السطر المجاني مابيشيلش كسر
      if (!last || rows.some((l) => Math.abs(l.left - l.back) > 1e-9)) return;
      const diff = whole - done - picked.reduce((s, l) => s + l[key], 0);
      if (Math.abs(diff) <= L.length + 1) last[key] = Math.max(0, last[key] + diff) + (key === 'val' ? cents(d.back_up || 0) : 0);   // back_up: قروش «تقريب الإجمالي»
    };
    const packP = (l) => cents(l.pack_price == null ? Number(l.unit_price) * l.parts : l.pack_price);   // سعر العلبة من الدفتر: سعر الشريط مرفوع لأقرب 5 قروش
    const split = (l, u) => { const pk = Math.floor(u / l.parts + 1e-9); return { packs: pk, units: l.parts > 1 ? Math.round((u - pk * l.parts) * 100) / 100 : 0 }; };
    const dflt = d.refund === 'credit' && d.customer_id ? 'credit' : 'cash';
    const btn = (attr, label, main) => '<button type="button" class="it-btn' + (main ? ' sa-ok' : ' it-soft') + '" ' + attr + '>' + label + '</button>';
    const p = popup('doc', (d.pf ? 'تذكرة فارما فلاي ' : 'فاتورة مبيعات ') + d.no,
      '<div class="sa-dochd"><span dir="ltr">' + esc(d.day) + ' ' + esc(d.time) + '</span><span>' + esc(d.customer ? (Number(d.on_credit) > 0 ? 'آجل: ' : 'عميل: ') + d.customer : 'نقدي') + '</span>' +
        (d.by ? '<span>البائع: ' + esc(d.by) + '</span>' : '') + '<span>الإجمالي <b dir="ltr">' + n2(cents(d.total)) + '</b>' + (Number(d.discount) ? ' · خصم <b dir="ltr">' + n2(cents(d.discount)) + '</b>' : '') +
        (Number(d.vat) ? ' · ضريبة <b dir="ltr">' + n2(cents(d.vat)) + '</b>' : '') + '</span></div>' +
      ((d.returns || []).length ? '<p class="ag-muted sa-docret">رجع منها قبل كده: ' + d.returns.map((r) => '<bdi dir="ltr">' + esc(r.no) + '</bdi> (<bdi dir="ltr">' + esc(r.day) + '</bdi>) بـ ' + n2(cents(r.total))).join(' · ') + '</p>' : '') +
      (d.note ? '<p class="ag-muted sa-docret">' + esc(d.note) + '</p>' : '') +
      '<div class="sa-list sa-doc"><table><thead><tr><th>الكود</th><th>اسم الصنف</th><th>الكمية</th><th>سعر البيع</th><th>المجموع</th><th>الصلاحية</th><th>رجع</th><th>مرتجع</th></tr></thead><tbody>' +
      L.map((l, i) => '<tr data-k="' + i + '"' + (l.left > 0 ? '' : ' class="none"') + '><td dir="ltr">' + esc(l.item_id) + '</td><td dir="ltr">' + esc(l.name) + '</td><td dir="ltr">' + esc(qtyOf(l.qty_units, l.parts, l.unit)) +
        '</td><td dir="ltr">' + n2(packP(l)) + '</td><td dir="ltr">' + n2(cents(l.line_total)) + '</td><td dir="ltr">' + (l.expiry ? mmyy(l.expiry) : '') +
        '</td><td dir="ltr">' + (Number(l.returned) ? esc(qtyOf(l.returned, l.parts, l.unit)) : '') + '</td><td class="sa-back">' + (l.left > 0
          ? '<input data-bp="' + i + '" inputmode="decimal" dir="ltr" autocomplete="off" aria-label="علب راجعة من ' + esc(l.name) + '" placeholder="0">' +
            (two(l) ? '<input data-bu="' + i + '" inputmode="decimal" dir="ltr" autocomplete="off" aria-label="' + esc(l.unit || 'أجزاء') + ' راجعة من ' + esc(l.name) + '" placeholder="' + esc(l.unit || 'جزء') + '">' : '')
          : 'رجعت كلها') + '</td></tr>').join('') + '</tbody></table></div>' +
      (any ? '<div class="sa-docsum"><span>قيمة المرتجع</span><b dir="ltr" data-sum>0.00</b><small data-sumv></small></div>' : '<p class="sa-qtext">الفاتورة دي رجعت كلها</p>') +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts">' +
      (any ? btn('data-rc', 'مرتجع نقدي' + (dflt === 'cash' ? ' (F10)' : ''), dflt === 'cash') + (d.customer_id ? btn('data-rr', 'مرتجع آجل' + (dflt === 'credit' ? ' (F10)' : ''), dflt === 'credit') : '') +
        btn('data-all', 'المتبقي كله') : '') + btn('data-print', 'طباعة') + (!ret ? btn('data-sell', 'بيع نفس الأصناف') : '') + btn('data-close', 'خروج') + '</div>', true);
    const ins = Array.prototype.slice.call(p.w.querySelectorAll('[data-bp], [data-bu]'));
    const read = () => {
      let bad = null;
      L.forEach((l, i) => {
        const a = p.q('[data-bp="' + i + '"]'), b = p.q('[data-bu="' + i + '"]');
        l.back = 0; l.val = 0; l.tax = 0;
        if (!a) return;
        const ta = a.value.trim(), tb = b ? b.value.trim() : '';
        if ((ta && !isNum(ta)) || (tb && !isNum(tb))) { bad = bad || [a, 'اكتب الكمية أرقام بس']; return; }
        const u = Math.round(((ta ? num(ta) : 0) * l.parts + (tb ? num(tb) : 0)) * 100) / 100;
        if (u < 0) { bad = bad || [a, 'الكمية مش بالسالب']; return; }
        if (u > l.left + 1e-9) bad = bad || [a, 'مايتنفعش ترجّع أكتر من ' + qtyOf(l.left, l.parts, l.unit) + ' من ' + l.name];
        l.back = u;
        if (u > 0) { l.val = valC(l, u); l.tax = taxC(l, u); }
      });
      const all2 = (k) => L.reduce((s, l) => s + cents(l[k]), 0);
      close2(L, 'val', cents(d.back_total), all2('returned_value'));
      close2(L.filter((l) => Number(l.vat_pct) > 0), 'tax', cents(d.vat), all2('returned_vat'));
      const sum = L.reduce((s, l) => s + l.val, 0), vat = L.reduce((s, l) => s + l.tax, 0);
      const o = p.q('[data-sum]'), v = p.q('[data-sumv]');
      if (o) o.textContent = n2(sum + vat);
      if (v) v.textContent = vat ? 'منها ضريبة ' + n2(vat) : '';
      return { bad, total: sum + vat };
    };
    const all = () => {
      L.forEach((l, i) => {
        const a = p.q('[data-bp="' + i + '"]'), b = p.q('[data-bu="' + i + '"]');
        if (!a) return;
        if (b) { const x = split(l, l.left); a.value = String(x.packs); b.value = x.units ? String(x.units) : ''; } else a.value = String(Math.round(l.left / l.parts * 100) / 100);
      });
      p.err('');
      read();
    };
    let posting = false;
    // رقم واحد للشباك كله: لو الرد ضاع بعد ما الدفتر سجّل، «حفظ» تاني بيرجع نفس المرتجع بدل ما يسجّله مرتين
    const uid = uuid();
    const post = async (refund, picked, who) => {
      if (posting) return;
      posting = true;
      const body = { client_uuid: uid, sale_id: d.id, refund, lines: picked.map((l) => ({ sale_line_id: l.line_id, qty_units: l.back })) };
      let path = '/rpc/post_sale_return';
      if (who) { body.pin = who.pin; path += '_pin'; }   // «استخدام رقم التعريف فى المبيعات»: المرتجع باسم الموظف
      let r = null;
      try { r = await ui.call(path, { method: 'POST', body: { p: body } }); } catch (e) { posting = false; if (e.message !== '401') p.err(e.message); return; }
      posting = false;
      close(p);
      const total = cents(r && r.total);
      flash('اتحفظ: مرتجع رقم ' + ((r && r.no) || '—') + ' من الفاتورة ' + d.no + ' · الإجمالي ' + n2(total) + (refund === 'credit' ? ' · على حساب ' + d.customer : '') + (r && r.employee ? ' · باسم ' + r.employee : ''));
      // «طباعة آخر عملية بيع» بتلاقيه
      const rc = { kind: 'return', how: refund, no: (r && r.no) || '', at: new Date().toISOString(), seller: (who && who.name) || (ui.session && ui.session.name) || '',
        gross: picked.reduce((s, l) => s + l.val, 0), disc: 0, vat: cents(r && r.vat), total, paid: total, change: 0, fee: 0,
        lines: picked.map((l) => Object.assign({ id: l.item_id, name: l.name, price: packP(l), parts: l.parts, unit: l.unit, total: l.val, x: '', sn: '', gi: '' }, split(l, l.back))),
        cust: refund === 'credit' ? { name: d.customer } : null, pays: [], open_name: '', hd: null };
      try { localStorage.setItem(lastKey(), JSON.stringify(rc)); } catch (e) { /* مفيش تخزين: «طباعة آخر عملية بيع» مش هتلاقيه */ }
    };
    const back = (refund) => {
      const r = read();
      if (r.bad) { p.err(r.bad[1]); focusSel(r.bad[0]); return; }
      const picked = L.filter((l) => l.back > 0);
      if (!picked.length) { p.err('اكتب الكمية اللي راجعة قصاد الصنف (أو «المتبقي كله»)'); if (ins[0]) focusSel(ins[0]); return; }
      if (refund === 'credit' && !d.customer_id) { p.err('مرتجع آجل محتاج عميل: الفاتورة دي من غير عميل'); return; }
      ask('حفظ ' + (refund === 'credit' ? 'مرتجع آجل على حساب ' + d.customer : 'مرتجع نقدي') + ' من الفاتورة ' + d.no + ' بـ ' + n2(r.total) + '؟', () => {
        if (rinfo && rinfo.pin_in_sales) openPin((who) => post(refund, picked, who)); else post(refund, picked, null);
      });
    };
    const print = () => receiptInfo(false).then((info) => {
      if (!info || !window.AgzaReceipt) { p.err('الإيصال محتاج تحديث البرنامج'); return; }
      window.AgzaReceipt.print({ kind: 'sale', how: Number(d.on_credit) > 0 ? 'credit' : 'cash', no: d.no, at: d.day + 'T' + d.time + ':00', seller: d.by || '',
        gross: L.reduce((s, l) => s + cents(l.line_total), 0), disc: cents(d.discount), vat: cents(d.vat), total: cents(d.total), paid: cents(d.paid), change: 0, fee: cents(d.fee),
        lines: L.map((l) => Object.assign({ id: l.item_id, name: l.name, price: packP(l), parts: l.parts, unit: l.unit, total: cents(l.line_total), x: l.expiry ? mmyy(l.expiry) : '', sn: '', gi: '' }, split(l, Number(l.qty_units)))),
        cust: d.customer ? { name: d.customer } : null, pays: [], open_name: '', hd: null }, info, () => { if (pops.indexOf(p) >= 0) p.w.focus(); });
    });
    // «بيع نفس الأصناف»: زي «تحويل الى فاتورة بيع» من عرض الأسعار (أسعار النهارده، والسعر المتغيّر بسعر الفاتورة القديمة)
    const sell = () => {
      close(p);
      fromQuote({ from: 'الفاتورة ' + d.no, note: 'نفس أصناف الفاتورة ' + d.no,
        lines: L.map((l) => Object.assign({ id: l.item_id, price: l.variable ? packP(l) / 100 : null }, split(l, Number(l.qty_units)))) });
    };
    p.w.addEventListener('input', () => { p.err(''); read(); });
    p.w.addEventListener('click', (e) => {
      if (e.target.closest('[data-rc]')) back('cash');
      else if (e.target.closest('[data-rr]')) back('credit');
      else if (e.target.closest('[data-all]')) all();
      else if (e.target.closest('[data-print]')) print();
      else if (e.target.closest('[data-sell]')) sell();
    });
    p.key = (c) => {
      const a = document.activeElement, i = ins.indexOf(a);
      if (c === 'F10') { if (any) back(dflt); return true; }
      if (c === 'Enter') {
        if (a && a.matches && a.matches('button')) { a.click(); return true; }
        if (i >= 0 && i < ins.length - 1) { focusSel(ins[i + 1]); return true; }
        if (i >= 0) { const m = p.q('.sa-acts .sa-ok'); if (m) m.focus(); return true; }
        return false;
      }
      if ((c === 'ArrowDown' || c === 'ArrowUp') && i >= 0) { focusSel(ins[clamp(i + (c === 'ArrowDown' ? 1 : -1), 0, ins.length - 1)]); return true; }
      return false;
    };
    if (ins[0]) focusSel(ins[0]); else { p.w.setAttribute('tabindex', '-1'); p.w.focus(); }
  }

  // «تطبيق الضريبة المضافة على الصنف» (فارما فلاي: «متأكد من تطبيق الضريبة المضافة على هذا الصنف؟»): الصنف المختار بياخد أول نوع ضريبة
  // شغال (ph.item_vat_on)، وسطوره في كل الفواتير المفتوحة بتتحسب بالضريبة لو النوع «على المبيعات». للي بيعدّل كارت الصنف (الكاشير لأ)
  function setVat(id, v) {
    if (!books || booksUser !== user()) return;
    book().bills.forEach((x) => x.lines.forEach((y) => { if (y.id === id) y.vat = v; }));
    keep();
    if (isMine()) render();
  }
  document.addEventListener('agza-item-vat', (e) => { if (e.detail) setVat(e.detail.id, e.detail.vat); });
  function vatOn() {
    const l = bill().lines[chosen()], s = (ui && ui.session) || {};
    if (!l) { flash('اختار الصنف اللي هتطبّق عليه الضريبة الأول', true); return; }
    if (s.role === 'cashier') { flash('غير مسموح لك تعديل كارت الصنف', true); return; }
    ask('متأكد من تطبيق الضريبة المضافة على هذا الصنف؟ ' + l.name, async () => {
      let r = null;
      try { r = await ui.call('/rpc/item_vat_on', { method: 'POST', body: { p_item: l.id } }); } catch (e) { if (e.message !== '401') flash(e.message || 'الضريبة ماتطبّقتش', true); return; }
      if (!r) return;
      const v = Number(r.vat) || 0;
      setVat(l.id, v);
      document.dispatchEvent(new CustomEvent('agza-item-vat', { detail: { id: l.id, vat: v } }));   // وشباك المبيعات أو المرتجعات التاني لو مفتوح
      flash(!v ? 'الصنف على «' + r.name + '»، بس النوع ده مش «على المبيعات»: فعّله من الأصناف ← عمليات أخرى ← ضريبة القيمة المضافة'
        : r.already ? 'الصنف عليه «' + r.name + '» أصلًا: ' + v + '%' : 'اتطبّقت «' + r.name + '» ' + v + '% على الصنف', !v);
    });
  }
  // «المبيعات المحفوظة» (فارما فلاي frmPosPartialSavedTickets): شاشة «مبيعات نقدية لم تسدد» على «جزء من الثمن»، والفواتير المفتوحة بتفضل زي ما هي
  function openSaved() {
    if (!ui.go || !ui.go('unpaid', 'partial')) { flash('«المبيعات المحفوظة» مش متاحة ليك', true); }
  }
  // «مبيعات توصيل لم تسلم» (Ctrl+E) من شاشة البيع: «اتمام التوصيل» لما المندوب يرجع، والفواتير المفتوحة بتفضل زي ما هي
  function openPending() {
    if (!ui.go || !ui.go('undelivered')) flash('«مبيعات توصيل لم تسلم» مش متاحة ليك', true);
  }
  // «ارسال الاصناف الي حقيبة اللواصق؟؟» زي فارما فلاي (من البيع أو المرتجع): أصناف الفاتورة المفتوحة بصلاحيتها، العلب والأجزاء الفاضلة علبة،
  // وبعدها شباك «طباعة لواصق». من «خيارات ← 6» عشان مايوقفش الكاشير بسؤال بعد كل فاتورة (إمتى فارما فلاي بيسأله مش باين في الـexe)
  function toLabels() {
    const L = window.AgzaLabels, b = bill(), ret = kind === 'return';
    if (!L) return;
    const lines = b.lines.filter((l) => !l.noStock).map((l) => ({ item_id: Number(l.id),
      expiry: ret ? (l.rx || null) : (l.x ? String(l.x).slice(0, 7) : null),
      packs: (l.packs || 0) + Math.ceil((l.units || 0) / Math.max(1, l.parts)) })).filter((x) => x.packs >= 1);
    if (!lines.length) { flash('مفيش أصناف في الفاتورة تتبعت لحقيبة اللواصق', true); return; }
    L.afterSave(ui, { question: 'ارسال الاصناف الي حقيبة اللواصق؟؟', src: ret ? 'مرتجعات' : 'مبيعات', lines }, () => { if (isMine()) home(); });
  }
  // ------------------------------------------------------------------ «استخدام الأدوية» (Ctrl+L، لمستنا، طلبه 2026-12-14)
  // أسامي أصناف الفاتورة، وجنب كل صنف خانة يتكتب فيها استخدامه. المؤشر على أول صنف، وEnter ينزل على اللي بعده (وبعد الأخير على «طباعة»).
  // تحت الخانة اقتراحات الصنف ده: الجمل اللي اتطبعت له قبل كده، الأكتر الأول (ph.usage_list)؛ الأسهم تختار وEnter ياخدها، أو يكتب براحته
  // (الكتابة بتفلتر الاقتراحات). Delete على اقتراح متعلّم = يتشال (ph.usage_drop: المالك والمدير والصيدلي). Ctrl+P = ملصق لكل صنف خانته
  // مليانة، بعدد «ملصقات»، على طابعة الباركود (AgzaLabels.usage)، واللي اتطبع بيتحفظ (ph.usage_save). المكتوب بيفضل مع الفاتورة (b.use)
  // لو الشباك اتقفل. الفاتورة فاضية: أصناف آخر بيعة اتحفظت على الجهاز ده (البيعة اتحفظت والعميل لسه واقف).
  let lastUse = { no: null, use: {} };
  function openUsage() {
    if (kind !== 'sale') { flash('استخدام الأدوية من شاشة البيع (Ctrl+S)', true); return; }
    const b = bill();
    let src = b.lines.filter((l) => !l.noStock && Number(l.id) > 0), from = 'الفاتورة اللي مفتوحة', store = null;
    if (src.length) { b.use = b.use || {}; store = b.use; }
    else {
      let rc = null;
      try { rc = JSON.parse(localStorage.getItem(lastKey()) || 'null'); } catch (e) { rc = null; }
      src = rc && rc.kind === 'sale' && Array.isArray(rc.lines) ? rc.lines.filter((l) => Number(l.id) > 0) : [];
      if (!src.length) { flash('مفيش أصناف في الفاتورة: ضيف الأصناف الأول', true); return; }
      if (lastUse.no !== rc.no) lastUse = { no: rc.no, use: {} };
      store = lastUse.use;
      from = 'آخر بيعة اتحفظت' + (rc.no ? ' (فاتورة ' + rc.no + ')' : '');
    }
    const seen = new Set(), rows = [];
    src.forEach((l) => { const id = Number(l.id); if (!seen.has(id)) { seen.add(id); rows.push({ id, name: l.name, ar: l.ar && l.ar !== l.name ? l.ar : '' }); } });
    const p = popup('usage', 'استخدام الأدوية', '<p class="sa-usrc">' + esc(from) + ' · ' + rows.length + (rows.length === 1 ? ' صنف' : rows.length <= 10 ? ' أصناف' : ' صنف') + '</p>' +
      '<div class="sa-list sa-use"><table><thead><tr><th>الكود</th><th>اسم الصنف</th><th>الاستخدام</th><th>ملصقات</th></tr></thead><tbody>' +
      rows.map((r, i) => '<tr data-k="' + i + '"><td dir="ltr">' + esc(r.id) + '</td><td class="sa-name"><span dir="auto">' + esc(r.name) + '</span>' + (r.ar ? '<small dir="auto">' + esc(r.ar) + '</small>' : '') + '</td>' +
        '<td class="sa-ucell"><input class="sa-uin" type="text" dir="rtl" maxlength="160" autocomplete="off" spellcheck="false" aria-label="استخدام ' + esc(r.name) + '" value="' + esc(store[r.id] || '') + '"></td>' +
        '<td class="sa-ucnt"><input class="sa-un" type="text" inputmode="numeric" dir="ltr" maxlength="2" aria-label="عدد ملصقات ' + esc(r.name) + '" value="' + esc(store['n' + r.id] == null ? 1 : store['n' + r.id]) + '"></td></tr>').join('') +
      '</tbody></table></div><div class="sa-usug" role="listbox" aria-label="اقتراحات الصنف" hidden></div>' +
      '<div class="sa-foot"><span><kbd dir="ltr">Enter</kbd> اللي بعده · <kbd dir="ltr">↓ ↑</kbd> تختار من الاقتراحات · <kbd dir="ltr">Ctrl+P</kbd> طباعة · <kbd dir="ltr">Delete</kbd> على الاقتراح يشيله · الخانة الفاضية مالهاش ملصق</span></div>' +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn sa-ok" data-uprint>طباعة على طابعة الباركود (Ctrl+P)</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const ins = Array.prototype.slice.call(p.w.querySelectorAll('.sa-uin')), cnts = Array.prototype.slice.call(p.w.querySelectorAll('.sa-un'));
    const box = p.q('.sa-usug'), trs = p.w.querySelectorAll('tbody tr');
    let at = 0, sat = -1, shown = [], list = {}, busy = false;
    const fold = (s) => String(s || '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
    const uses = (n) => (n === 1 ? 'مرة' : n === 2 ? 'مرتين' : n <= 10 ? n + ' مرات' : n + ' مرة');
    // الاقتراحات تحت الخانة: مكانها من مكان الخانة جوه الشباك (اللستة بتتسكرل)
    const place = () => {
      if (box.hidden) return;
      const par = box.offsetParent || p.shade, pr = par.getBoundingClientRect(), ir = ins[at].getBoundingClientRect();
      box.style.top = (ir.bottom - pr.top + par.scrollTop + 2) + 'px';
      box.style.left = (ir.left - pr.left + par.scrollLeft) + 'px';
      box.style.width = ir.width + 'px';
    };
    const draw = () => {
      const r = rows[at], inp = ins[at], q = fold(inp.value), all = list[r.id] || [];
      shown = all.filter((x) => { const t = fold(x.text); return !q || (t.indexOf(q) >= 0 && t !== q); });
      if (sat >= shown.length) sat = shown.length - 1;
      if (!shown.length || document.activeElement !== inp) { box.hidden = true; return; }
      box.innerHTML = '<p>اتكتب للصنف ده قبل كده (الأكتر الأول)</p>' + shown.map((x, i) => '<div role="option" data-s="' + i + '"' + (i === sat ? ' class="on" aria-selected="true"' : '') + '>' +
        '<span dir="rtl">' + esc(x.text) + '</span><small>' + uses(Number(x.uses) || 1) + '</small></div>').join('');
      box.hidden = false;
      place();
    };
    const mark = (i) => {
      at = clamp(i, 0, rows.length - 1); sat = -1;
      Array.prototype.forEach.call(trs, (tr, k) => tr.classList.toggle('on', k === at));
      const inp = ins[at], n = inp.value.length;
      inp.focus();
      try { inp.setSelectionRange(n, n); } catch (e) { /* مش خانة كلام */ }
      draw();
    };
    const next = () => { if (at < rows.length - 1) mark(at + 1); else { box.hidden = true; p.q('[data-uprint]').focus(); } };
    const take = () => {
      const x = shown[sat];
      if (!x) return;
      ins[at].value = x.text; store[rows[at].id] = x.text; keep();
      next();
    };
    const count = (i) => { const v = ascii(cnts[i].value).trim(), n = v === '' ? 0 : Number(v); return /^\d{1,2}$/.test(v || '0') && n <= 20 ? n : -1; };
    const drop = (x) => {
      const r = rows[at];
      ui.call('/rpc/usage_drop', { method: 'POST', body: { p_item: r.id, p_text: x.text } }).then(() => {
        list[r.id] = (list[r.id] || []).filter((y) => y.text !== x.text);
        sat = -1; p.err('الاقتراح اتشال: مش هيطلع للصنف ده تاني'); if (pops.indexOf(p) >= 0) draw();
      }).catch((e) => { if (e.message !== '401') p.err(e.message); });
    };
    const print = () => {
      if (busy) return;
      const L = window.AgzaLabels;
      if (!L || !L.usage) { p.err('الطباعة محتاجة تحديث البرنامج'); return; }
      const out = [], save = [];
      for (let i = 0; i < rows.length; i++) {
        const text = ins[i].value.replace(/\s+/g, ' ').trim(), n = count(i);
        if (n < 0) { p.err('عدد الملصقات من 0 لـ 20'); cnts[i].focus(); cnts[i].select(); return; }
        if (!text || !n) continue;
        save.push({ item_id: rows[i].id, text });
        for (let k = 0; k < n; k++) out.push({ name: rows[i].name, text });
      }
      if (!out.length) { p.err('اكتب استخدام صنف واحد على الأقل'); mark(at); return; }
      busy = true; p.err('');
      L.usage(ui, out, (m, bad) => {
        busy = false;
        if (bad) { p.err(m); return; }
        close(p); flash(m);
        ui.call('/rpc/usage_save', { method: 'POST', body: { p: { lines: save } } })
          .catch((e) => { if (e.message !== '401') flash(m + ' · بس الاستخدامات ماتحفظتش للاقتراحات: ' + e.message, true); });
      });
    };
    p.w.addEventListener('input', (e) => {
      const i = ins.indexOf(e.target), j = cnts.indexOf(e.target);
      if (i >= 0) { store[rows[i].id] = e.target.value; sat = -1; keep(); draw(); }
      if (j >= 0) { store['n' + rows[j].id] = e.target.value; keep(); }
    });
    p.w.addEventListener('focusin', (e) => {
      const i = ins.indexOf(e.target), j = cnts.indexOf(e.target), k = i >= 0 ? i : j;
      if (k >= 0 && k !== at) { at = k; sat = -1; Array.prototype.forEach.call(trs, (tr, n) => tr.classList.toggle('on', n === at)); }
      if (i >= 0) draw(); else box.hidden = true;
    });
    box.addEventListener('mousedown', (e) => { const d = e.target.closest('[data-s]'); if (d) { e.preventDefault(); sat = Number(d.getAttribute('data-s')); take(); } });
    p.q('.sa-use').addEventListener('scroll', place);
    p.q('[data-uprint]').onclick = print;
    p.esc = () => { if (sat >= 0) { sat = -1; draw(); } else close(p); };
    p.key = (c) => {
      const a = document.activeElement, inUse = ins.indexOf(a) >= 0, inCnt = cnts.indexOf(a) >= 0;
      if (c === 'Ctrl+KeyP') { print(); return true; }
      if (c === 'Enter') {
        if (a && a.matches && a.matches('[data-uprint]')) { print(); return true; }
        if (inUse && sat >= 0 && !box.hidden) { take(); return true; }
        if (inUse || inCnt) { next(); return true; }
        return false;
      }
      if (c === 'ArrowDown' || c === 'ArrowUp') {
        const down = c === 'ArrowDown';
        if (inUse && !box.hidden && (down || sat >= 0)) { sat = clamp(sat + (down ? 1 : -1), -1, shown.length - 1); draw(); return true; }
        if (inUse || inCnt) { mark(at + (down ? 1 : -1)); return true; }
        return false;
      }
      if (c === 'Delete' && inUse && !box.hidden && sat >= 0) { drop(shown[sat]); return true; }
      return false;
    };
    mark(0);
    ui.call('/rpc/usage_list', { method: 'POST', body: { p_items: rows.map((r) => r.id) } })
      .then((m) => { list = m || {}; if (pops.indexOf(p) >= 0) draw(); })
      .catch((e) => { if (e.message !== '401' && pops.indexOf(p) >= 0) p.err('الاقتراحات ماتجابتش: ' + e.message); });
  }
  // «ارباح الفاتورة» (خيارات ← 5) زي فارما فلاي: «ارباح اجمالى المبيعات المسجلة» وسطر كل صنف («ارباح مبيعات الصنف»: سعر البيع،
  // التكلفة، الربحية، نسبة الربحية)، والسطر المختار متعلّم. لمين له «الاطلاع على تكاليف الاصناف» (الكاشير لأ).
  // التكلفة على قانون التكلفة (آخر فاتورة شرا للصنف، ph.bill_costs)، وB بيبدّل لـ«متوسط سعر التكلفة» وبعده «حساب الارباح في كارت الصنف»
  // (طريقة كل صنف: قيمة ثابتة في العلبة أو نسبة من اللي اتدفع أو المتوسط؛ اللي مالوش طريقة على القانون)، والشباك بيقول الأساس اللي شغال،
  // وبيفتح على القانون كل مرة. صنف مالوش شرا: مالوش تكلفة وبرّه حساب الربح (ومكتوب كام صنف). خصم الفاتورة بينزل من الإجمالي
  let profitWait = false;
  async function openProfit() {
    const b = bill(), s = (ui && ui.session) || {};
    if (s.role !== 'owner' && (s.role === 'cashier' || (s.perms && s.perms.show_cost === false))) { flash('غير مسموح لك الاطلاع على تكاليف الاصناف', true); return; }
    if (!b.lines.length) { flash('الفاتورة فاضية: مفيش ارباح تتحسب', true); return; }
    if (profitWait) return;
    let rows = null;
    profitWait = true;
    try { rows = await ui.call('/rpc/bill_costs', { method: 'POST', body: { p: { items: b.lines.map((l) => Number(l.id)) } } }); } catch (e) { if (e.message !== '401') flash(e.message, true); return; } finally { profitWait = false; }
    if (rows == null) { flash('غير مسموح لك الاطلاع على تكاليف الاصناف', true); return; }
    if (!isMine() || pops.length || bill() !== b) return;
    const by = {};
    rows.forEach((r) => { by[r.item_id] = r; });
    let basis = 'law';
    const NAME = { law: 'آخر فاتورة شرا (قانون التكلفة)', avg: 'متوسط سعر التكلفة', item: 'حساب الارباح في كارت الصنف' };
    const SHORT = { law: 'آخر فاتورة شرا', avg: 'متوسط سعر التكلفة', item: 'حساب الارباح للصنف' }, NEXT = { law: 'avg', avg: 'item', item: 'law' };
    // تكلفة الجزء على الأساس اللي شغال (زي ph.sale_line_item_costs وقت البيع)
    const unitCost = (l, r, v) => {
      if (basis !== 'item') return r[basis];
      const q = need(l), paid = q ? v / 100 / q : 0, x = Number(r.value) || 0;
      if (r.method === 'fixed') return Math.max(0, paid - x / (Number(r.parts) || 1));
      if (r.method === 'pct') return paid * (1 - x / 100);
      if (r.method === 'avg' && r.avg != null) return r.avg;
      return r.law;
    };
    const pc = (p, v) => (v ? (Math.round(p / v * 10000) / 100).toFixed(2) : '—');
    const qty = (l) => (l.parts > 1 && l.units ? (l.packs ? l.packs + ' و' : '') + l.units + ' ' + (l.unit || 'جزء') : String(l.packs || 0));   // «2 شريط» / «1 و2 شريط»
    const p = popup('profit', 'ارباح الفاتورة', '<p class="sa-pbasis"></p><div class="sa-list sa-held sa-profit"><table><thead><tr><th>اسم الصنف</th><th>الكمية</th>' +
      '<th>سعر البيع</th><th>التكلفة</th><th>الربحية</th><th>نسبة الربحية %</th></tr></thead><tbody></tbody></table></div><div class="sa-ptot"></div>' +
      '<div class="sa-acts"><button type="button" class="it-btn it-soft" data-basis></button><button type="button" class="it-btn sa-ok" data-close>خروج (Enter)</button></div>', true);
    const draw = () => {
      let sale = 0, cost = 0, miss = 0;
      p.q('tbody').innerHTML = b.lines.map((l, i) => {
        const r = by[l.id] || {}, v = lineCents(l), u = unitCost(l, r, v);
        if (u == null) { miss += 1; return '<tr' + (i === sel ? ' class="on"' : '') + ' data-miss><td dir="auto">' + esc(l.name) + '</td><td dir="auto">' + esc(qty(l)) + '</td><td dir="ltr">' + n2(v) + '</td><td colspan="3">مالوش شرا: مالوش تكلفة</td></tr>'; }
        const c = Math.round(need(l) * Number(u) * 100);
        sale += v; cost += c;
        return '<tr' + (i === sel ? ' class="on"' : '') + '><td dir="auto">' + esc(l.name) + '</td><td dir="auto">' + esc(qty(l)) + '</td><td dir="ltr">' + n2(v) + '</td><td dir="ltr">' + n2(c) + '</td>' +
          '<td dir="ltr">' + n2(v - c) + '</td><td dir="ltr">' + pc(v - c, v) + '</td></tr>';
      }).join('');
      const d = Math.min(discC(b), sale), net = sale - d;
      p.q('.sa-pbasis').innerHTML = 'التكلفة على: <b>' + NAME[basis] + '</b>' + (basis === 'item' ? ' <span data-pnote>(الصنف اللي مالوش طريقة: على آخر فاتورة شرا)</span>' : '');
      p.q('[data-basis]').textContent = 'على ' + SHORT[NEXT[basis]] + ' (B)';
      p.q('.sa-ptot').innerHTML = '<h4>ارباح اجمالى المبيعات المسجلة</h4><div class="sa-pnums">' +
        '<span>المبيعات</span><b dir="ltr">' + n2(sale) + '</b>' + (d ? '<span>خصم الفاتورة</span><b dir="ltr">' + n2(-d) + '</b>' : '') +
        '<span>التكلفة</span><b dir="ltr">' + n2(cost) + '</b><span>الربحية</span><b dir="ltr" data-pv>' + n2(net - cost) + '</b>' +
        '<span>نسبة الربحية</span><b dir="ltr" data-pp>' + pc(net - cost, net) + '%</b></div>' +
        (miss ? '<p class="ag-muted" data-pmiss>' + (miss === 1 ? 'صنف واحد مالوش شرا' : miss + ' أصناف مالهاش شرا') + ': برّه حساب الربح</p>' : '');
    };
    const flip = () => { basis = NEXT[basis]; draw(); };
    p.q('[data-basis]').onclick = flip;
    p.key = (c) => {
      if (c === 'KeyB') { flip(); return true; }
      if (c === 'Enter') { close(p); return true; }
      return false;
    };
    draw();
    p.q('[data-close].sa-ok').focus();
  }

  // ------------------------------------------------------------------ الحفظ في الدفتر
  async function save(opt) {
    const b = bill(), k = kind;
    if (saving) return;
    if (adding) { flash('لحظة: الصنف لسه بينزل، جرّب تاني', true); return; }
    if (k === 'sale' && b.lines.some((l) => l.ctrl) && !(b.rx && b.rx.patient && b.rx.doctor)) { openRx(() => save(opt)); return; }
    const noX = k === 'return' ? b.lines.find((l) => l.hasX && !l.noStock && !l.rx) : null;
    if (noX) { sel = b.lines.indexOf(noX); render(); openRetExp(noX, () => save(opt)); return; }
    // «استخدام رقم التعريف فى المبيعات» (خيارات التشغيل): الفاتورة والمرتجع باسم الموظف صاحب الرقم
    if (rinfo && rinfo.pin_in_sales && !opt.who) { openPin((who) => save(Object.assign({}, opt, { who }))); return; }
    const lines = b.lines.map((l) => {
      const x = { item_id: l.id, packs: l.packs || 0, units: l.units || 0 };
      if (l.batch && k === 'sale') x.batch_id = l.batch;
      if (k === 'return' && l.rx) x.expiry = l.rx;
      if (l.vp || l.pass) x.price = l.price;
      else if (k === 'sale') x.pp = Number(l.price);   // السعر اللي الشاشة حسبت بيه: لو كارت الصنف اتغيّر من ساعتها الدفتر بيقول والشاشة بتتحدّث
      if (l.noStock) x.no_stock = true;
      // العرض اللي الشاشة حسبت بيه: لو خلص من ساعة ما الصنف نزل الدفتر بيقول (ولو بدأ، المدفوع بيزيد عن الإجمالي)، والشاشة بتتحدّث
      if (k === 'sale' && handOf(l) > 0) x.disc = handOf(l);   // «اضافة خصم على صنف»: بدل العرض
      else if (k === 'sale' && offOf(l) > 0) x.offer = offOf(l);
      x.vat = Number(l.vat) || 0;   // ضريبة الصنف اللي الشاشة حسبت بيها: لو اتغيّرت الدفتر بيقول والشاشة بتتحدّث
      return x;
    });
    let path, body, cashIn = 0;
    if (k === 'sale') {
      path = '/rpc/post_sale';
      // الكارت / المحفظة بمبالغها وأرقامها، والباقي نقدي
      const pays = opt.pays || [], cashPart = (opt.paid || 0) - pays.reduce((s, x) => s + x.amount, 0);
      cashIn = cashPart;
      body = { client_uuid: b.uuid, lines, discount: discC(b, k) / 100,
        payments: (cashPart > 0 ? [{ method: 'cash', amount: cashPart / 100 }] : []).concat(pays.map((x) => (x.ref ? { method: x.method, amount: x.amount / 100, ref: x.ref } : { method: x.method, amount: x.amount / 100 }))) };
      if (b.note) body.note = b.note;
      if (b.rx) body.rx = b.rx;
      if (opt.how === 'credit' && b.cust) { body.customer_id = b.cust.id; body.fee = (opt.fee || 0) / 100; }   // الدمغة اللي الشباك حسب بيها
      if (opt.how === 'credit' && b.cust && b.sub) { if (b.sub.no) body.sub_no = b.sub.no; if (b.sub.name) body.sub_name = b.sub.name; }   // «رقم / اسم الموظف»
      if (opt.how === 'cash' && b.ccust) body.customer_id = b.ccust.id;   // العميل النقدي على الفاتورة (المدفوع كله)
      if (opt.how === 'partial') { body.open_kind = 'partial'; body.open_name = opt.name; }   // الباقي على اسم العملية
      if (opt.how === 'cashier') body.open_kind = 'cashier';   // الكاشير هو اللي بيستلم الفلوس
      // «توصيل طلبات»: الفاتورة كلها على المندوب لحد «اتمام التوصيل»، والفكة بتطلع معاه من الدرج
      if (opt.how === 'delivery') { body.open_kind = 'delivery'; body.customer_id = opt.hd.id; body.delivery_boy_id = opt.hd.boyId; body.expected = n2(opt.expected); }
      if (opt.override) body.override_limit = true;
    } else {
      path = '/rpc/post_sale_return';
      body = { client_uuid: b.uuid, refund: opt.how === 'credit' ? 'credit' : 'cash', lines };
      if (discC(b, k)) body.discount = discC(b, k) / 100;
      if (opt.how === 'credit' && b.cust) body.customer_id = b.cust.id;
      // «المدفوع للعميل» في «مرتجع آجل»: سند رد فلوس من الدرج في نفس العملية (ph.post_sale_return paid_out)
      if (opt.how === 'credit' && b.cust && opt.paid > 0) body.paid_out = opt.paid / 100;
      if (b.note) body.note = b.note;
      // مرتجع توصيل: نقدي على عميل التوصيل، والمندوب اللي رجّع البضاعة في المذكرة
      if (opt.how === 'delivery') { body.customer_id = opt.hd.id; body.note = ['مرتجع توصيل · المندوب ' + opt.hd.boy, b.note].filter(Boolean).join(' · ').slice(0, 300); }
    }
    if (opt.who) { body.pin = opt.who.pin; path += '_pin'; }   // post_sale_pin / post_sale_return_pin: الحفظ والموظف في عملية واحدة
    if ((opt.how === 'cash' || opt.how === 'partial' || opt.how === 'cashier' || opt.how === 'delivery') && b.cust) { b.cust = null; b.sub = null; keep(); }   // بيع نقدي: العميل الآجل بيطلع من الفاتورة
    // الإيصال من الفاتورة زي ما هي على الشاشة دلوقتي (الرقم والإجمالي من الدفتر بعد الحفظ)
    const rc = { kind: k, how: opt.how, no: '', at: '', seller: (opt.who && opt.who.name) || (ui.session && ui.session.name) || '', gross: grossC(b), disc: discC(b, k), vat: vatC(b),
      lines: b.lines.map((l) => ({ id: l.id, name: l.name, price: cents(l.price), packs: l.packs || 0, units: l.parts > 1 ? (l.units || 0) : 0, parts: l.parts, unit: l.unit,
        total: lineCents(l), x: k === 'sale' && l.x ? mmyy(l.x) : '', sn: k === 'sale' ? l.serial || '' : '', gi: k === 'sale' ? l.gi || '' : '' })),
      fee: opt.how === 'credit' ? opt.fee || 0 : 0,
      cust: opt.how === 'credit' && opt.acct ? opt.acct : opt.how === 'cash' && b.ccust ? { name: b.ccust.name } : opt.how === 'delivery' ? { name: opt.hd.name } : null,
      pays: (opt.pays || []).map((x) => ({ name: x.name, amount: x.amount })), open_name: opt.name || '',
      // التوصيل: العنوان والتليفونات والمندوب على الإيصال (هو اللي بيروح مع الطلب)
      hd: opt.how === 'delivery' ? { where: opt.hd.where, more: opt.hd.more, phones: opt.hd.phones, boy: opt.hd.boy } : null };
    saving = true;
    flash('بيتحفظ…');
    let r = null;
    try {
      r = await ui.call(path, { method: 'POST', body: { p: body } });
    } catch (e) {
      saving = false;
      const m = e.message || '';
      if (m === '401') return;
      // النت قطع ومارجعش رد: الفاتورة ممكن تكون اتحفظت. بتتعلّم «اتبعتت» ومفيش تعديل فيها، و«حفظ» تاني بيبعتها بنفس الرقم المميّز (مابتتسجلش مرتين)
      if (/^الدفتر مش بيرد|^الدفتر رد بـ 5\d\d/.test(m)) {
        b.sent = true; sentOpt.set(b, opt);
        try { b.sentAs = JSON.parse(JSON.stringify(Object.assign({}, opt, { who: null }))); } catch (x) { b.sentAs = null; }
        keep(); render();
        flash('الفاتورة اتبعتت للدفتر ومارجعش رد: دوس C تاني (ماتعدّلش فيها، ومابتتسجلش مرتين)', true);
        return;
      }
      b.sent = false; b.sentAs = null;   // الدفتر رد برفض: مااتحفظتش
      if (k === 'sale' && /هيعدّي حده/.test(m) && !opt.override) { flash(''); ask(m + '. توافق على البيع؟', () => save(Object.assign({}, opt, { override: true }))); return; }
      // الإجمالي اللي اتبعت مش زي الدفتر: سعر صنف اتغيّر من ساعة ما نزل. الأسعار تتجاب تاني وهو يراجع ويحفظ
      if (/أكتر من الإجمالي|ومفيش عميل|مالوش سعر|العرض على|الضريبة على|السعر على|المبلغ المتوقع دفعه|صنف مش موجود/.test(m) && await refresh(b)) {
        keep(); render();
        flash(codeMoved ? 'كود صنف في الفاتورة اتغيّر من كارت الصنف: السطر اتحدّث للكود الجديد، راجعها واحفظ تاني' : vatMoved ?'ضريبة صنف اتغيّرت من ساعة ما نزل: الإجمالي اتعدّل، راجعه واحفظ تاني' : offMoved ? 'عرض على صنف بدأ أو خلص من ساعة ما نزل: الإجمالي اتعدّل، راجعه واحفظ تاني' : 'سعر صنف اتغيّر في الدفتر من ساعة ما نزل: الإجمالي اتعدّل، راجعه واحفظ تاني', true);
        return;
      }
      flash(m, true);
      return;
    }
    saving = false;
    dropBill(k, b);
    // الأرقام المتسلسلة بعد الحفظ (زي «مهمة الصلاحية»): لو ماتسجلتش البيعة محفوظة، والشاشة بتقول
    const sns = k === 'sale' ? b.lines.filter((l) => l.serial).map((l) => ({ item_id: l.id, serial: l.serial })) : [];
    if (sns.length && r && r.sale_id) {
      ui.call('/rpc/sale_serials', { method: 'POST', body: { p: { sale_id: r.sale_id, serials: sns } } })
        .catch((e) => { if (e.message !== '401') flash('الفاتورة اتحفظت، بس الأرقام المتسلسلة ماتسجلتش: ' + e.message, true); });
    }
    const total = cents(r && r.total), credit = cents(r && r.on_credit);
    const what = (k === 'sale' ? 'فاتورة' : 'مرتجع') + ' رقم ' + ((r && r.no) || '—');
    // المرتجع نفس صيغة «اتحفظ: مرتجع رقم …» بتاعة المرتجع من فاتورة
    const savedMsg = (k === 'return' ? (r && r.repeat ? 'المرتجع ده اتحفظ قبل كده: ' : 'اتحفظ: ') : (r && r.repeat ? 'الفاتورة دي اتحفظت قبل كده: ' : 'اتحفظت: ')) + what + ' · الإجمالي ' + n2(total) +
      (credit > 0 ? ' · آجل ' + n2(credit) : '') + (opt.pays || []).map((x) => ' · ' + x.name + ' ' + n2(x.amount)).join('') +
      // «دفع حساب عميل»: اللي اتدفع زيادة عن الفاتورة اتسجل تحصيل من حسابه بسند
      (cents(r && r.collected) > 0 ? ' · تحصيل من حسابه ' + n2(cents(r.collected)) + (r.collect_no ? ' (' + r.collect_no + ')' : '') : '') +
      // «المدفوع للعميل» في المرتجع الآجل: طلع من الدرج بسند رد فلوس
      (cents(r && r.paid_out) > 0 ? ' · المدفوع للعميل ' + n2(cents(r.paid_out)) + (r.pay_no ? ' (' + r.pay_no + ')' : '') : '') +
      (opt.change > 0 ? ' · الباقي للعميل ' + n2(opt.change) : '') + (r && r.coupon_left != null ? ' · رصيد الكوبون ' + n2(cents(r.coupon_left)) : '') +
      (opt.how === 'cashier' ? ' · مستنية الكاشير: البون اتطبع' : '') + (opt.how === 'partial' ? ' · اتدفع ' + n2(opt.paid || 0) + ' · الباقي ' + n2(cents(r && r.unpaid)) + ' على «' + opt.name + '»: من «خيارات ← المبيعات المحفوظة»' : '') +
      (opt.how === 'delivery' && k === 'sale' ? ' · مع المندوب ' + opt.hd.boy + (cents(r && r.change_out) > 0 ? ' · فكة من الدرج ' + n2(cents(r.change_out)) : '') + ' · بتتقفل من «مبيعات توصيل لم تسلم»' : '') +
      (opt.how === 'delivery' && k === 'return' ? ' · ' + opt.hd.name + ' · المندوب ' + opt.hd.boy : '') + (r && r.employee ? ' · باسم ' + r.employee : '');
    limits.clear();
    flash(savedMsg);
    sound('ok');
    rc.no = (r && r.no) || ''; rc.at = new Date().toISOString(); rc.total = total;
    if (rc.cust && r && (r.sub_no || r.sub_name)) rc.cust.sub = [r.sub_name, r.sub_no].filter(Boolean).join(' · ');   // الرقم لوحده: الاسم من «عملاء تابعون»
    // النقدي: اللي العميل إداه؛ التوصيل: اللي هيدفعه للمندوب (المتوقع)؛ الآجل وجزء من الثمن: اللي اتدفع دلوقتي
    rc.paid = opt.how === 'cash' ? total + (opt.change || 0) : opt.how === 'delivery' ? total + cents(r && r.change_out) : (opt.paid || 0);
    rc.change = opt.how === 'delivery' ? cents(r && r.change_out) : opt.change || 0;
    if (r && r.coupon_left != null) rc.coupon_left = cents(r.coupon_left);
    try { localStorage.setItem(lastKey(), JSON.stringify(rc)); } catch (e) { /* مفيش تخزين: «طباعة آخر عملية بيع» مش هتلاقيها */ }
    // «طباعة ايصال المبيعات بعد الحفظ» (خيارات الطباعة): النقدي والآجل كل واحد لوحده، ومعاه «فاتورة كبيرة» للآجل / التوصيل لو الجهاز مختارها
    const R = window.AgzaReceipt, big = k === 'sale' && R && R.bigConf ? R.bigConf() : null;
    const sheet = big && ((opt.how === 'credit' && big.credit) || (opt.how === 'delivery' && big.delivery))
      ? () => ui.call('/rpc/firm_head', { method: 'POST', body: {} }).then((h) => R.printSheet(rc, rinfo || {}, h, home)).catch(() => flash(savedMsg + ' · الفاتورة الكبيرة ماتطبعتش: اطبعها من «متابعة المبيعات»', true))
      : null;
    const receipt = (info) => R.print(rc, info, sheet ? () => { sheet(); } : home);
    if (k === 'sale' && opt.how === 'cashier' && R) R.print(rc, rinfo || {}, home);   // البون دايمًا: هو اللي بيروح للكاشير
    else if (k === 'sale' && opt.how === 'delivery') { if (R && !(rinfo && rinfo.after_hd === false)) receipt(rinfo || {}); else if (sheet) sheet(); }   // الإيصال بيروح مع المندوب
    else if (k === 'sale' && rinfo && R && (opt.how === 'credit' ? rinfo.after_credit : rinfo.after_cash)) receipt(rinfo);
    else if (sheet) sheet();
    // «فتح درج النقدية» (اعدادات فلاى ← خيارات الطباعة، للجهاز ده) زي فارما فلاي بعد الحفظ: البيعة اللي فيها فلوس نقدي داخلة أو فكة خارجة،
    // والمرتجع النقدي. «نقدية» للكاشير مابتفتحش (الكاشير بيفتحه وهو بيستلم)، والكارت / المحفظة من غير فكة مالهاش دعوة بالدرج
    const toDrawer = k === 'sale' ? opt.how !== 'cashier' && (cashIn > 0 || rc.change > 0) : opt.how !== 'credit' || (opt.paid || 0) > 0;   // المرتجع الآجل اللي اتدفع فيه للعميل كمان
    if (toDrawer && window.AgzaDrawer) window.AgzaDrawer.open().then((d) => { if (!d.ok) flash(savedMsg + ' · ' + d.error, true); });
    home();
  }
  // ------------------------------------------------------------------ الإيصال
  const lastKey = () => 'agza.lastsale.' + user();
  function receiptInfo(fresh) {
    if (rinfo && !fresh) return Promise.resolve(rinfo);
    return ui.call('/rpc/receipt_info', { method: 'POST', body: {} }).then((r) => { rinfo = r || null; return rinfo; }).catch(() => rinfo);
  }
  // «طباعة آخر عملية بيع» (خيارات): آخر بيعة أو مرتجع اتحفظ على الجهاز ده
  function printLast() {
    let rc = null;
    try { rc = JSON.parse(localStorage.getItem(lastKey()) || 'null'); } catch (e) { rc = null; }
    if (!rc || !Array.isArray(rc.lines)) { flash('مفيش عملية بيع اتحفظت على الجهاز ده لسه', true); return; }
    ask('متأكد من طباعة آخر عملية بيع؟', () => receiptInfo(false).then((info) => {
      if (info && window.AgzaReceipt) window.AgzaReceipt.print(rc, info, home); else flash('الإيصال محتاج تحديث البرنامج', true);
    }), home, 'sale.print-last');
  }

  // ------------------------------------------------------------------ الكيبورد: قبل معالج agza.js العام، وللشاشة دي بس
  function combo(e) {
    const k = e.code === 'NumpadEnter' ? 'Enter' : e.code || e.key;
    return (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey && !/^Numpad(Add|Subtract|Multiply|Divide)$/.test(k) ? 'Shift+' : '') + k;
  }
  const typingIn = (t) => !!t && t.matches && t.matches('input, textarea, select');
  // اللي اتكتب في خانة الكود (Enter، أو زرار «نزّل الصنف» في «عصري»)
  function goCode(cell) {
    const text = cell.value.trim(), empty = !text;
    cell.value = '';
    const g = !empty && window.AgzaGs1 ? window.AgzaGs1.parse(ascii(text)) : null;
    if (empty) openSearch('');
    else if (g) addCode(g.code, g);   // الباركود المربع اللي على العلبة: الصنف وصلاحيته
    else if (/^[\d\s]+$/.test(ascii(text))) addCode(ascii(text).replace(/\s/g, ''));
    else if (kind === 'sale' && BON_RX.test(ascii(text).toUpperCase())) scanBon(ascii(text).toUpperCase());
    else openSearch(text, true);
  }
  // التصميم اتغيّر من «اعدادات فلاى» أو الشاشة ضاقت: البيع المفتوح يترسم بترتيبه
  ['agza-look', 'resize'].forEach((ev) => window.addEventListener(ev, () => { if (ui && isMine() && drawn !== md()) render(); }));
  // ------------------------------------------------------------------ حرف أمر ولا أول اسم صنف؟ (طلبه 2026-12-23)
  // C نقدي، R آجل، H توصيل، S حفظ، M مذكرة، K تبادل: وفي الفاتورة أصناف، اسم الصنف اللي أوله حرف منهم كان بيفتح الشباك بدل ما يتكتب، وباقي حروفه
  // كانت بتدوس زراير الخصم (cefax + Enter كان بيسجّل البيعة). فالحرف بيستنى ربع ثانية: جه وراه حرف = اسم في خانة الكود، وأي مفتاح تاني
  // (Enter، رقم المدفوع، F2…) بينفّذ الأمر في ساعته. «كاشير منفصل» بيحفظ من غير شباك: بيستنى ضعفها.
  const NAME_MS = 250;
  let held = null;
  const charKey = (e) => !e.ctrlKey && !e.altKey && !e.metaKey && (e.key.length === 1 || /^\p{L}{2}$/u.test(e.key));   // «لا» مفتاح واحد بحرفين
  function dropHeld() { const h = held; if (h) clearTimeout(h.t); held = null; return h; }
  function holdKey(c, e, act) {
    dropHeld();
    held = { c, ch: e.key, act, b: bill(), at: Date.now(), t: setTimeout(fireHeld, act === openCash && kind === 'sale' && toCashier() ? 2 * NAME_MS : NAME_MS) };
  }
  function fireHeld() {
    if (held && adding) { clearTimeout(held.t); held.t = setTimeout(fireHeld, 60); return; }   // الصنف لسه بينزل: الشباك يفتح بعده، بإجماليه
    const h = dropHeld(), cell = codeBox();
    if (!h || !h.b.lines.length || !ui || !ui.on() || !isMine() || pops.length || h.b !== bill() || !cell || cell.value.trim()) return;   // الفاتورة أو الشاشة اتغيّرت في ربع الثانية دي
    if (saving) { flash('استنى، الفاتورة بتتحفظ', true); return; }
    opened = { c: h.c, at: Date.now(), run: h.ch, n: 1, last: h.at, gap: 0, lc: h.c };   // الحرف اللي فتح الشباك مايدوسش زرار جوه
    h.act();
    opened.p = top();
  }
  // أول الاسم بيرجع لخانة الكود، والحرف اللي اتداس دلوقتي بيتكتب وراه لوحده
  function nameStart(s) {
    const cell = codeBox();
    if (!cell) return;
    cell.focus();
    cell.value = s;
    cell.setSelectionRange(s.length, s.length);
  }
  // اللي بيكتب على مهله: شباك النقدي فتح بأول حرف وباقي الاسم نازل فيه. حرف مالوش زرار هنا، أو تالت حرف ورا بعض، = اسم صنف: الشباك بيتقفل من غير أي خصم
  function nameInCash(p, c, e) {
    const o = opened;
    if (p.name !== 'cash' || o.p !== p || !o.run || /^(Shift|CapsLock)$/.test(e.key)) return false;
    const a = document.activeElement, box = a && a.matches && a.matches('input') && !a.hasAttribute('data-paid');   // خانة تانية في الشباك (خصم، رقم كارت، عميل): كتابة فيها
    if (box || !charKey(e) || !/\p{L}/u.test(e.key)) { o.run = ''; return false; }
    const now = Date.now(), gap = now - o.last, quick = o.gap < 700 && gap < 700;
    const btn = kind === 'sale' && (c === 'KeyZ' || c === 'KeyX' || QUICK.some((x) => x[0] === c));
    // نفس الحرف اللي فتح الشباك تاني، أو سايبه مضغوط: مابيعملش حاجة. وS بعد شوية = «زوّد 1» زي ما هي
    if (e.repeat || (c === o.c && o.n === 1 && (!btn || now - o.at < 700))) { e.preventDefault(); e.stopImmediatePropagation(); return true; }
    if (gap >= 1500) { o.run = ''; return false; }   // اتأخر: ده مش باقي اسم، ده حرف في الشباك نفسه
    if ((btn ? o.n >= 2 && quick && c !== o.lc && c !== 'KeyZ' && c !== 'KeyX' : true)) {
      const s = o.run;
      o.run = '';
      close(p);
      nameStart(s);
      e.stopImmediatePropagation();   // من غير preventDefault: الحرف ده بيتكتب في خانة الكود
      return true;
    }
    o.run += e.key; o.n += 1; o.last = now; o.gap = gap; o.lc = c;
    return false;
  }
  let switchT = 0;
  function switchSoon(want) {
    let n = 0;
    clearTimeout(switchT);
    const go = () => {
      if (adding) { if ((n += 1) < 200) switchT = setTimeout(go, 50); return; }
      if (!ui || !ui.on() || !isMine() || pops.length || saving) return;   // الصنف فتح سؤال (الصلاحية، الرصيد): يتجاوب الأول
      if (want === kind) nextBill(); else goOther(want);
    };
    switchT = setTimeout(go, 50);
  }
  // ------------------------------------------------------------------ الكاشير سبق الجهاز (2026-12-24)
  // الصنف لسه بينزل (الجهاز مشغول) واتداس «+» أو «−» أو F2: الشباك كان بيفتح على الصنف اللي قبله، والصلاحية تفتح فوقيه. دلوقتي المفتاح واللي بعده
  // بيستنوا بترتيبهم لحد ما الصنف ينزل، وبعدها بيتنفّذوا كأن الصنف كان نازل (زي فارما فلاي: المفاتيح عنده بتستنى دورها)
  const LATE = new Set(['NumpadAdd', 'Equal', 'Shift+Equal', 'NumpadSubtract', 'Minus', 'NumpadMultiply', 'Shift+Digit8', 'NumpadDivide', 'Slash',
    'F2', 'Shift+F2', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Alt+KeyB', 'Alt+KeyN', 'Alt+KeyR']);
  const late = [], pause = (ms) => new Promise((r) => setTimeout(r, ms));
  let lateOn = false;
  function lateKey(e) {
    if (late.length < 60) late.push({ key: e.key, code: e.code, ctrlKey: e.ctrlKey, altKey: e.altKey, shiftKey: e.shiftKey, metaKey: e.metaKey });
    if (!lateOn) runLate();
  }
  async function runLate() {
    lateOn = true;
    try {
      while (late.length) {
        for (let n = 0; adding && n < 600; n += 1) await pause(25);
        if (saving) {
          // الفاتورة لسه بتتحفظ واتكتب كود الصنف اللي بعدها: بيستنى وينزل في الفاتورة الجديدة. لو الحفظ ماتمش: الكود بيفضل مكتوب، ومابينزلش في القديمة
          const k = kind, b = bill();
          while (saving) await pause(25);
          if (books[k].bills.includes(b) || pops.length || !codeBox()) return;
          codeBox().focus();
          continue;
        }
        if (held) fireHeld();   // C وبعدها 50: شباك النقدي الأول، وبعدها الرقم فيه
        await pause(15);        // الشباك اللي فتح بياخد المؤشر
        if (adding || !ui || !ui.on() || !isMine()) return;
        pressKey(late.shift());
      }
    } finally { late.length = 0; lateOn = false; }
  }
  function pressKey(k) {
    const ev = new KeyboardEvent('keydown', Object.assign({ bubbles: true, cancelable: true }, k));
    ev.agLate = true;
    if (!(document.activeElement || document.body).dispatchEvent(ev)) return;
    const a = document.activeElement;
    if (k.key === 'Enter' && a && a.matches('button')) a.click();
    else if (typingIn(a) && !k.ctrlKey && !k.altKey && !k.metaKey && (k.key.length === 1 || k.key === 'Backspace')) document.execCommand(k.key === 'Backspace' ? 'delete' : 'insertText', false, k.key.length === 1 ? k.key : null);
  }
  // الاسكانر بيكتب أرقامه أسرع من أي إيد (أقل من 60 جزء من الألف بين الرقم والتاني) وبعدها Enter: علبة اتمررت وشباك مفتوح كانت بتحفظ الفاتورة باسم
  // الباركود، أو تحطه في «المدفوع»، أو تجاوب «نعم» على سؤال. الشبابيك اللي بتاخد باركود (البحث، الكارت، الكوبون، المسلسل) زي ما هي
  const scan = { n: 0, at: 0, p: null, boxes: [] };   // boxes = خانات الشباك قبل ما الاسكانر يكتب
  function scanEnd(e, c) {
    const now = Date.now();
    if (e.agLate) { scan.n = 0; return false; }
    if (e.repeat || /^(Period|Comma|NumpadDecimal)$/.test(e.code)) { scan.n = 0; scan.at = 0; return false; }   // رقم بكسور، أو زرار مضغوط: مش باركود
    if (/^(Digit|Numpad)\d$/.test(e.code) && !e.ctrlKey && !e.altKey) {
      const p = top(), fresh = now - scan.at >= 60;
      if (fresh) scan.n = 0;
      if (fresh || p !== scan.p) { scan.p = p; scan.boxes = p ? Array.prototype.map.call(p.w.querySelectorAll('input, textarea'), (x) => [x, x.value]) : []; }
      scan.n += 1; scan.at = now;
    }
    const yes = c === 'Enter' && scan.n >= 6 && now - scan.at < 120;
    if (c === 'Enter') scan.n = 0;
    return yes;
  }
  const NOSCAN = { hold: 1, partial: 1, memo: 1, disc: 1, ldisc: 1, ask: 1, parts: 1, remove: 1, early: 1, end: 1, opts: 1, held: 1, subs: 1 };
  const noScan = (p, t) => !!NOSCAN[p.name] || !!(t && t.matches && t.matches('[data-paid], button'));
  document.addEventListener('keydown', function (e) {
    if (!ui || !ui.on() || e.isComposing || !isMine()) return;
    const c = combo(e), t = e.target;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const scanned = scanEnd(e, c);
    if (lateOn && !e.agLate) {
      if (/^(Shift|Control|Alt|AltGraph|Meta|CapsLock)$/.test(e.key)) return;
      stop(); lateKey(e); return;
    }
    if (held) {
      if (/^(Shift|Control|Alt|AltGraph|Meta|CapsLock)$/.test(e.key)) return;
      if (c === 'Escape') { stop(); dropHeld(); return; }
      if (c === held.c) { stop(); fireHeld(); return; }   // داس الحرف مرتين، أو سايبه مضغوط
      // رقم بعد الحرف = المدفوع (C وبعدها 50)، إلا من الاسكانر (بين كل حرف والتاني أقل من 50 جزء من الألف): كود فيه حروف
      if (charKey(e) && (!/\d/.test(ascii(e.key)) || Date.now() - held.at < 50)) { nameStart(dropHeld().ch); return; }
      if (adding) { stop(); lateKey(e); return; }   // الشباك مستني الصنف اللي بينزل: المفتاح ده بيستنى معاه
      fireHeld();   // Enter، F2، Ctrl+S…: الأمر الأول، والمفتاح بيكمّل على شباكه
    }
    if (c === 'Ctrl+KeyS' || c === 'Ctrl+KeyR') {
      stop();
      const want = c === 'Ctrl+KeyS' ? 'sale' : 'return';
      if (adding && !pops.length && !saving) { switchSoon(want); return; }   // الصنف لسه بينزل: بينزل في فاتورته الأول وبعدها التبديل لوحده (كان بيترفض)
      if (pops.length || holdOn()) return;   // شباك الفاتورة دي مفتوح، أو بتتحفظ
      if (want === kind) nextBill(); else goOther(want);
      return;
    }
    const p = top();
    if (p) {
      if (c === 'Escape') { stop(); if (p.busy && p.busy()) return; if (p.esc) p.esc(); else close(p); return; }
      if (scanned && noScan(p, t)) {
        stop();
        scan.boxes.forEach((x) => { if (x[0].value !== x[1]) { x[0].value = x[1]; x[0].dispatchEvent(new Event('input', { bubbles: true })); } });
        const why = 'ده باركود: خلّص الشباك ده أو اقفله الأول، وبعدها مرّر الباركود';
        if (p.q('.sa-err')) p.err(why); else flash(why, true);
        return;
      }
      if (c === 'Enter' && t.closest && t.closest('button[data-close]')) { e.stopImmediatePropagation(); return; }   // Enter على «خروج» بيدوسه هو
      if (nameInCash(p, c, e)) return;
      if (p.key && p.key(c, e)) { stop(); return; }
      if (/^F\d+$/.test(c) && !/^F(1|5|11|12)$/.test(c)) e.preventDefault();
      if (e.ctrlKey && !/^Ctrl\+(Key[ACVXZ]|Shift\+.*)$/.test(c)) e.preventDefault();   // اختصارات القوايم مش وشباك مفتوح
      e.stopImmediatePropagation();   // الكتابة تروح لخانة الشباك، ومحدش تاني يسمعها
      return;
    }
    if (adding && !saving && LATE.has(c) && !(codeBox() && codeBox().value.trim())) { stop(); lateKey(e); return; }
    if (saving && c === 'Enter' && codeBox() && codeBox().value.trim() && t === codeBox()) { stop(); lateKey(e); return; }   // كود الصنف اللي بعد الفاتورة دي
    if (saving && (c === 'Alt+KeyB' || c === 'Alt+KeyN' || c === 'Alt+KeyR' || c === 'F2' || c === 'Shift+F2' || c === 'Enter' || c === 'PageDown' || c === 'PageUp')) { stop(); flash('استنى، الفاتورة بتتحفظ', true); return; }   // الفاتورة بتتحفظ: مفيش لمس
    if (c === 'Alt+KeyB') { stop(); openSubs(); return; }   // بدايل الصنف المختار
    if (c === 'Alt+KeyN' || c === 'Alt+KeyR') { stop(); fresh(c === 'Alt+KeyN' ? 'sale' : 'return'); return; }   // «New Sales» / «Returns»
    if (c === 'Ctrl+KeyL') { stop(); openUsage(); return; }   // «استخدام الأدوية»: ملصق على طابعة الباركود (المتصفح كان بياخدها لخانة العنوان)
    if (e.altKey || e.ctrlKey) return;   // اختصارات القوايم (Ctrl+I…) والنسخ واللصق: زي أي حتة
    const cell = codeBox();
    if (!cell) return;
    if (c === 'Enter' && t.closest && t.closest('.sa button')) return;   // زرار عليه المؤشر: Enter بيدوسه
    const text = cell.value.trim(), empty = !text, b = bill(), busy = b.lines.length > 0 || adding > 0;
    if (c === 'Enter') {
      stop();
      goCode(cell);
      return;
    }
    if (c === 'Escape') { if (!empty) { stop(); cell.value = ''; } return; }   // فاضية: الشباك بيتقفل (agza.js) والفواتير بتفضل
    if (c === 'ArrowDown' || c === 'ArrowUp') { stop(); move(c === 'ArrowDown' ? 1 : -1); return; }
    if (c === 'PageDown' || c === 'PageUp') { stop(); stepBill(c === 'PageDown' ? 1 : -1); return; }
    if (c === 'F2') { stop(); opened = { c, at: Date.now() }; openDiscount(); return; }
    if (c === 'Shift+F2') { stop(); opened = { c, at: Date.now() }; openItemDisc(); return; }
    if (/^F\d+$/.test(c) && !/^F(1|5|11|12)$/.test(c)) { stop(); return; }
    if (empty) {
      const act = {
        NumpadAdd: openParts, Equal: openParts, 'Shift+Equal': openParts,
        NumpadSubtract: openRemove, Minus: openRemove,
        NumpadMultiply: openQuick, 'Shift+Digit8': openQuick,
        NumpadDivide: openUncoded, Slash: openUncoded,
        'Shift+KeyX': cancel
      }[c];
      const word = (busy && { KeyC: openCash, KeyR: openCredit, KeyH: openHD, KeyS: openHold, KeyM: openMemo, KeyK: openExchange }[c])
        || (busy && kind === 'sale' && c === 'KeyN' && b.lines.some((o) => o.sn) && (() => openSerial(b.lines[chosen()])));   // N: بس لو في الفاتورة صنف له رقم
      if (act || word) {
        stop();
        if (saving) { flash('استنى، الفاتورة بتتحفظ', true); return; }
        // Shift+X (إلغاء العملية) ممكن يكون أول اسم مكتوب كابيتال: Xithrone كان بيسأل عن الإلغاء، وEnter = «نعم» (2026-12-23)
        if (word || (c === 'Shift+KeyX' && b.lines.length)) { holdKey(c, e, word || act); return; }
        opened = { c, at: Date.now() };
        act();
        return;
      }
    }
    if (t !== cell && e.key && e.key.length === 1 && !typingIn(t)) cell.focus();   // الكتابة تروح لخانة الكود
  }, true);

  window.AgzaScreens.sales = function (u) { ui = u; open('sale'); };
  window.AgzaScreens.returns = function (u) { ui = u; open('return'); };
});
