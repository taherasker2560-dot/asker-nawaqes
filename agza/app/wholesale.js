/* أجزا (2026-12-12): «مبيعات الجملة» زي فارما فلاي (wholeSales2 «تسجيل مبيعات» لعميل الجملة).
   فوق: العميل («..» = عملاء الجملة بس)، كود الفاتورة، التاريخ، مندوب البيع، طريقة الدفع، نوع التسعير، المخزن،
   «تطبيق ضريبة مبيعات على هذه الفاتورة». السطور: «م | الكود | اسم الصنف | الكمية | أجزاء | سعر الجمهور | خصم% | القيمة»؛ الخصم من الدفتر
   (ph.wholesale_line: خصم الجملة / الموزع من كارت الصنف، أو آخر خصم للعميل، أو «خصم السطر»)، وF2 = خصم بالإيد («يمكنه اجراء خصم»).
   تحت: اجمالي جمهور · الاجمالي · خصم اضافى · اضافة · قيمة مضافة · ضريبة المبيعات · قيمة الفاتورة. الحساب نفس ph.post_sale (p.wholesale)،
   والدفتر بيرجع يحسب ويرفض لو اختلف. مبيعات (جديدة) / بحث / طباعة الفاتورة (InvoicePritingW4Discount) / تغيير العميل / مرتجعات / حفظ.
   المسودة بتفضل لو الشباك اتقفل (localStorage). «تعديل» فاتورة متحفظة (ph.wholesale_edit، «يمكنه تعديل مبيعات الجملة»): القديمة بترجع كلها
   في الدفتر والجديدة بنفس الكود؛ الخصم اللي كان بالإيد بيفضل، والباقي بيتحسب من كارت الصنف والعميل دلوقتي.
   «عرض أسعار جملة» (فارما فلاي Quotation، نفس الشاشة بالظبط): Q = true. رقم العرض بدل كود الفاتورة، الحفظ ph.save_wholesale_quote (ورقة
   للعميل: مابيحرّكش رصيد ولا فلوس)، والعرض المتحفظ بيتعدّل ويتحفظ تاني، و«تحويل الى فاتورة» (LoadFromQuotation) بيفتح «مبيعات الجملة» بنفس
   العميل والسطور، والفاتورة لما تتحفظ بتعلّم على العرض (ph.wholesale_quote_done). «رصيد المخزون» للصنف بيبان أول ما ينزل، زي فارما فلاي. */
window.AgzaFile(function () {   // كل شباك بنسخته (screens.js)
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia;
  let ui = null;
  let st = null;      // { draft, sel, cur, pops, busy, user, pharmacy, setup }
  let Q = false;      // «عرض أسعار جملة»: نفس الشاشة (شباك واحد بس بيبقى مفتوح)
  const PRICING = { 1: 'سعر الجمهور', 2: 'سعر الجملة', 3: 'سعر الموزع' };

  // ------------------------------------------------------------------ أدوات
  const esc = (s) => ui.esc(s);
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const numText = (s) => ascii(s).replace('٫', '.').replace(/,/g, '.').trim();
  const cents = (x) => Math.round(Number(x || 0) * 100);
  const n2 = (c) => (Math.round(Number(c || 0)) / 100).toFixed(2);
  const bp = (pct) => Math.round(Number(pct || 0) * 100);            // النسبة × 100 (رقم صحيح)
  const pctOf = (c, p) => Math.floor((c * bp(p) + 5000) / 10000);     // round(القيمة × النسبة / 100, 2) زي الدفتر
  const pctTxt = (p) => String(Math.round(Number(p || 0) * 100) / 100);
  // الوحدة = سعر العلبة ÷ عددها مقرّب لأقرب 5 قروش (ph.line_value)
  // قيمة الكمية بسعر البيع زي الدفتر (ph.line_value) وفارما فلاي: لو فيها وحدات من العلبة بتترفع لفوق لأقرب 5 قروش (200 ÷ 3 = 66.67 → 66.70)
  const pubCents = (l) => { const c = cents(l.price), pk = Number(l.packs) || 0, u = Number(l.units) || 0;
    return l.parts <= 1 || !(u % l.parts) ? Math.round((pk + u / Math.max(1, l.parts)) * c + 1e-7) : Math.max(0, Math.ceil((pk * c + u * c / l.parts - 0.5) / 5 - 1e-7) * 5); };
  // ph.offer_value = round(القيمة × (100 − النسبة) / 100, 2): التقريب على الباقي مش على الخصم، وإلا 12.25 بخصم 10٪ تطلع 11.02 والدفتر 11.03
  const lineCents = (l) => Math.floor((pubCents(l) * (10000 - bp(l.disc)) + 5000) / 10000);
  const today = () => { const d = new Date(), p = (n) => (n < 10 ? '0' : '') + n; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  const uuid = () => {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const r = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
    r[6] = (r[6] & 15) | 64; r[8] = (r[8] & 63) | 128;
    const h = r.map((b) => (b + 256).toString(16).slice(1)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  const role = () => (ui && ui.session && ui.session.role) || '';
  const manager = () => /^(owner|manager)$/.test(role());
  const can = (k) => { const s = ui && ui.session; return !s || s.role === 'owner' || !s.perms || s.perms[k] !== false; };
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === (Q ? 'wsquote' : 'wholesale'); };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#wsMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const lsKey = () => 'agza.' + (Q ? 'wsquote' : 'wholesale') + '.' + st.user;
  const keep = () => { try { localStorage.setItem(lsKey(), JSON.stringify(st.draft)); } catch (e) { /* مفيش تخزين */ } };
  const fresh = () => ({ uuid: uuid(), saved: null, edit_of: null, edit_no: '', from_quote: null, dirty: false, tp: null, cust: null, code: '', date: today(), pricing: 1, pay: '', rep: '', loc: '', tax: false, lines: [] });
  function loadDraft() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) { d = null; }
    return d && d.uuid && Array.isArray(d.lines) ? d : fresh();
  }
  // اتبعتت ومارجعش رد (sent): الرقم المميّز بيفضل زي ما هو، فالحفظ التاني يا بيلاقي الفاتورة اللي اتسجلت يا بيسجّلها مرة واحدة
  function touched() { if (!st.draft.sent) st.draft.uuid = uuid(); st.draft.dirty = true; keep(); }
  // الفاتورة المتحفظة مقفولة؛ العرض المتحفظ بيتعدّل لحد ما يتحوّل لفاتورة
  const locked = () => (Q ? !!(st.draft.saved && st.draft.saved.sale_id) : !!st.draft.saved);

  // الحساب زي الدفتر: السطور بعد خصمها، والخصم الاضافى والاضافة من كارت العميل، والضريبة على (الاجمالي − الخصم + الاضافة)، والدمغة فوق
  function sums() {
    const d = st.draft, c = d.cust || {};
    if (d.saved && !Q) {
      const v = d.saved;
      return { pub: d.lines.reduce((s, l) => s + pubCents(l), 0), sub: cents(v.subtotal), disc: cents(v.discount), chg: cents(v.charge), tax: cents(v.tax),
        fixed: cents(v.fixed_fee), total: cents(v.total), xd: v.extra_disc_pct, ch: v.charge_pct, tp: v.tax_pct };
    }
    const pub = d.lines.reduce((s, l) => s + pubCents(l), 0), sub = d.lines.reduce((s, l) => s + lineCents(l), 0);
    const disc = pctOf(sub, c.extra_discount), chg = pctOf(sub - disc, c.extra_charge);
    const tp = d.tax ? (d.tp != null ? d.tp : (st.setup ? st.setup.tax_pct : 0)) : 0, tax = pctOf(sub - disc + chg, tp), fixed = cents(c.fixed_fee);
    return { pub, sub, disc, chg, tax, fixed, total: sub - disc + chg + tax + fixed, xd: c.extra_discount, ch: c.extra_charge, tp };
  }

  // ------------------------------------------------------------------ الشاشة
  const sel = (id, label, cls) => '<label class="sa-f ws-pick ' + (cls || '') + '"><span>' + label + '</span><select id="' + id + '"></select></label>';
  function html() {
    return '<div class="sa qt ws">' +
      '<div class="qt-top">' +
        '<label class="sa-f qt-cust"><span>العميل</span><span class="tr-pick"><input id="wsCust" type="text" dir="auto" readonly placeholder="اختار عميل جملة بـ ..">' +
          '<button type="button" class="it-btn it-soft" data-act="cust" aria-label="اختار عميل الجملة">..</button></span></label>' +
        '<label class="sa-f ws-code"><span>' + (Q ? 'رقم العرض' : 'كود الفاتورة') + '</span><input id="wsCode" type="text" dir="ltr" maxlength="12" autocomplete="off"></label>' +
        '<label class="sa-f qt-date"><span>التاريخ</span><input id="wsDate" type="date"></label>' +
        sel('wsRep', 'مندوب البيع') + sel('wsPay', 'طريقة الدفع') + sel('wsPrice', 'نوع التسعير') + sel('wsLoc', 'المخزن') +
        '<label class="fl-check ws-tax"><input id="wsTax" type="checkbox"> <span data-s="taxlbl">تطبيق ضريبة مبيعات على هذه الفاتورة</span></label>' +
      '</div>' +
      '<p class="sa-facts ws-facts" data-s="facts"></p>' +
      '<div class="sa-grid qt-grid"><table><thead><tr><th class="qt-n">م</th><th class="qt-code">الكود</th><th>اسم الصنف</th><th class="qt-q">الكمية</th>' +
        '<th class="qt-q">أجزاء</th><th class="qt-p">سعر الجمهور</th><th class="qt-q">خصم%</th><th class="qt-p">القيمة</th></tr></thead><tbody class="sa-rows"></tbody></table></div>' +
      '<div class="qt-foot"><div class="qt-sums ws-sums">' +
        '<div><span>اجمالي جمهور</span><b data-s="pub" dir="ltr">0.00</b></div>' +
        '<div><span>الاجمالي</span><b data-s="sub" dir="ltr">0.00</b></div>' +
        '<div><span data-s="xdl">خصم اضافى</span><b data-s="disc" dir="ltr">0.00</b></div>' +
        '<div><span data-s="chl">اضافة</span><b data-s="chg" dir="ltr">0.00</b></div>' +
        '<div><span>قيمة مضافة</span><b data-s="fixed" dir="ltr">0.00</b></div>' +
        '<div><span data-s="tpl">ضريبة المبيعات</span><b data-s="tax" dir="ltr">0.00</b></div>' +
        '<div class="qt-final"><span>' + (Q ? 'قيمة العرض' : 'قيمة الفاتورة') + '</span><b data-s="total" dir="ltr">0.00</b></div>' +
      '</div></div>' +
      '<p id="wsMsg" class="sa-msg" role="status"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn" data-act="exit">خروج</button><button type="button" class="it-btn" data-act="new">' + (Q ? 'عرض جديد' : 'مبيعات') + '</button>' +
        '<button type="button" class="it-btn" data-act="find">بحث</button><button type="button" class="it-btn" data-act="print">' + (Q ? 'طباعة العرض' : 'طباعة الفاتورة') + '</button>' +
        (Q ? '<button type="button" class="it-btn it-soft" data-act="convert">تحويل الى فاتورة</button><button type="button" class="it-btn it-soft" data-act="cust2">تغيير العميل</button>'
          : '<button type="button" class="it-btn it-soft" data-act="edit">تعديل</button><button type="button" class="it-btn it-soft" data-act="cust2">تغيير العميل</button><button type="button" class="it-btn it-soft" data-act="returns">مرتجعات</button>') +
        '<span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="disc">خصم الصنف <kbd>[F2]</kbd></button>' +
        '<button type="button" class="it-btn it-soft" data-act="del">حذف السطر <kbd>[Del]</kbd></button>' +
        '<button type="button" class="it-btn" data-act="save">حفظ <kbd>[F10]</kbd></button></div>' +
      '<div class="tr-sheet qt-sheet ws-sheet"></div><div class="sa-pops"></div></div>';
  }
  const cells = (v) => v.map((c, i) => '<td' + (i === 1 || i >= 3 ? ' dir="ltr"' : ' dir="auto"') + ' data-c="' + i + '">' + c + '</td>').join('');
  const opts = (list, value, blank) => (blank ? '<option value="">' + blank + '</option>' : '') +
    list.map((o) => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(value == null ? '' : value) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('');
  function fillTop() {
    const d = st.draft, s = st.setup || { pay_methods: [], reps: [], locations: [] }, lock = locked();
    const set = (id, html, dis) => { const e = $q('#' + id); if (e) { e.innerHTML = html; e.disabled = !!dis; } };
    set('wsRep', opts(s.reps.map((e) => [e.id, e.name + ' (' + e.no + ')']), d.rep, '—'), lock);
    set('wsPay', opts(s.pay_methods.map((m) => [m.code, m.name]), d.pay, '— اختار —'), lock);
    set('wsPrice', opts([[1, PRICING[1]], [2, PRICING[2]], [3, PRICING[3]]], d.pricing), lock || !manager());
    set('wsLoc', opts(s.locations.map((l) => [l.id, l.name]), d.loc), lock);
    const code = $q('#wsCode'), date = $q('#wsDate'), tax = $q('#wsTax');
    if (code) { if (document.activeElement !== code) code.value = Q ? (d.saved ? d.saved.no : 'جديد') : (d.saved ? d.saved.code : d.code); code.readOnly = Q || lock; }
    if (date) { if (document.activeElement !== date) date.value = d.date || today(); date.readOnly = lock; }
    if (tax) { tax.checked = !!d.tax; tax.disabled = lock; }
  }
  function render() {
    const body = $q('.sa-rows');
    if (!body) return;
    const d = st.draft, c = d.cust;
    const set = (k, v) => { const e = $q('[data-s="' + k + '"]'); if (e) e.textContent = v; };
    const cust = $q('#wsCust');
    if (cust) { cust.value = c ? c.name : ''; cust.classList.toggle('qt-card', !!c); }
    fillTop();
    const head = Q ? (d.saved ? 'عرض أسعار ' + d.saved.no + ' متحفظ' + (d.saved.sale_code ? ' — اتحوّل لفاتورة جملة ' + d.saved.sale_code : d.dirty ? ' (فيه تعديل لسه ماتحفظش)' : '') : '')
      : d.saved ? 'فاتورة ' + d.saved.code + ' متحفظة (' + d.saved.no + ')' + (d.saved.edit_of ? ' تعديل لـ ' + d.saved.edit_of : '') + (d.saved.replaced ? ' — اتعدّلت: الجديدة ' + (d.saved.replaced_by || '') : '')
      : d.edit_of ? 'تعديل فاتورة ' + d.code + ' (' + d.edit_no + '): القديمة هترجع كلها والجديدة تتسجل بنفس الكود' : d.from_quote ? 'من عرض الأسعار ' + d.from_quote.no : '';
    set('facts', c ? [head, c.address || '', c.city || '',
      c.credit_limit == null ? '' : 'حد الائتمان ' + (Number(c.credit_limit) > 0 ? n2(cents(c.credit_limit)) : 'من غير حد'), c.balance != null ? 'المديونية ' + n2(cents(c.balance)) : ''].filter(Boolean).join(' · ')
      : 'اختار عميل الجملة الأول (..)');
    const rows = d.lines.map((l, i) => '<tr data-i="' + i + '"' + (i === st.sel ? ' class="on"' : '') + '>' +
      cells([i + 1, l.item_id, M.pic(l.item_id) + esc(l.name), l.packs || 0, l.parts > 1 ? (l.units || 0) : 0, n2(cents(l.price)),
        pctTxt(l.disc) + (l.hand ? '*' : ''), n2(lineCents(l))]) + '</tr>');
    const cur = st.cur, n = d.lines.length + 1;
    let entry = '';
    if (!locked()) {
      if (!cur || !cur.step) {
        entry = cells([n, '<input class="aj-in" data-step="code" autocomplete="off" dir="ltr" aria-label="كود الصنف" placeholder="الكود أو الاسم">',
          '<button type="button" class="it-btn it-soft aj-say" data-say="item">🎤 قول اسم الصنف</button>', '', '', '', '', '']);
      } else {
        const parts = cur.item.pack_parts;
        const box = (step, value, label) => (cur.step === step ? '<input class="aj-in" data-step="' + step + '" autocomplete="off" inputmode="decimal" dir="ltr" aria-label="' + label + '" value="' + esc(value) + '">' : esc(value));
        entry = cells([n, cur.item.id, M.pic(cur.item.id) + esc(cur.item.name_en), box('qty', cur.qty == null ? '' : cur.qty, 'الكمية'),
          parts > 1 ? box('parts', cur.parts == null ? '' : cur.parts, 'أجزاء') : '', cur.step === 'price' ? box('price', cur.price == null ? '' : cur.price, 'سعر البيع') : n2(cents(cur.price)),
          pctTxt(cur.disc), '']);
      }
      entry = '<tr class="sa-entry">' + entry + '</tr>';
    }
    body.innerHTML = rows.join('') + entry;
    const s = sums();
    set('pub', n2(s.pub)); set('sub', n2(s.sub)); set('disc', n2(s.disc)); set('chg', n2(s.chg)); set('fixed', n2(s.fixed)); set('tax', n2(s.tax)); set('total', n2(s.total));
    set('xdl', 'خصم اضافى ' + pctTxt(s.xd) + '%'); set('chl', 'اضافة ' + pctTxt(s.ch) + '%'); set('tpl', 'ضريبة المبيعات ' + pctTxt(s.tp) + '%');
    set('taxlbl', 'تطبيق ضريبة مبيعات على ' + (Q ? 'هذا العرض' : 'هذه الفاتورة') + ' (' + pctTxt(d.tp != null ? d.tp : st.setup ? st.setup.tax_pct : 0) + '%)');
    home();
  }
  function home() {
    if (!mine() || st.pops.length) return;
    const e = $q('.aj-in');
    if (e) { e.focus(); e.select(); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  function reset(msg, kind) { st.cur = null; render(); say(msg || '', kind); }

  // ------------------------------------------------------------------ الشبابيك الصغيرة
  function popup(name, title, inner, wide) {
    const shade = document.createElement('div');
    shade.className = 'sa-shade';
    shade.innerHTML = '<div class="sa-pop' + (wide ? ' wide' : '') + '" role="dialog" aria-label="' + esc(title) + '" data-name="' + name + '">' +
      '<div class="sa-popbar"><b>' + esc(title) + '</b><button type="button" class="sa-x1" data-close aria-label="قفل">×</button></div><div class="sa-in">' + inner + '</div></div>';
    $q('.sa-pops').appendChild(shade);
    const p = { name, shade, key: null, esc: null, q: (s) => shade.querySelector(s) };
    shade.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) p.esc(); });
    p.esc = () => close(p);
    st.pops.push(p);
    return p;
  }
  function close(p) {
    const i = st.pops.indexOf(p);
    if (i < 0) return;
    M.hush();
    st.pops.splice(i, 1);
    p.shade.remove();
    home();
  }
  function ask(text, yes, no, yesFirst) {
    const p = popup('ask', 'تأكيد', '<p class="sa-qtext">' + esc(text) + '</p><div class="sa-acts"><button type="button" class="it-btn" data-yes>نعم</button><button type="button" class="it-btn it-soft" data-no>لا</button></div>');
    const y = p.q('[data-yes]'), n = p.q('[data-no]');
    y.onclick = () => { close(p); yes(); };
    n.onclick = () => { close(p); if (no) no(); };
    p.esc = () => n.click();
    (yesFirst ? y : n).focus();
    p.key = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (e.code === 'KeyY') { y.click(); return true; }
      if (e.code === 'KeyN') { n.click(); return true; }
      if (e.key === 'Enter') { (document.activeElement === y ? y : n).click(); return true; }
      return false;
    };
  }
  function searchPop(name, title, head, label, voice, find, row, take) {
    const p = popup(name, title, '<div class="sa-line"><label for="wsFindQ">' + label + '</label><input id="wsFindQ" type="text" dir="auto" autocomplete="off" spellcheck="false">' +
      M.mic('#wsFindQ', voice) + '</div><div class="sa-list aj-pick"><table><thead><tr>' + head.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody></tbody></table></div>', true);
    p.typing = true;
    let list = [], at = 0, seq = 0, timer = 0, fresh = true, want = false;   // fresh: القايمة دي بتاعة المكتوب. want: Enter اتداس قبل النتيجة
    const cap = find.cap || 60;   // الباحث بيطلب cap+1 صف عشان نعرف إن فيه أكتر من اللي بيتعرض
    const input = p.q('#wsFindQ'), body = p.q('tbody');
    const draw = () => {
      body.innerHTML = list.slice(0, cap).map((r, i) => '<tr data-k="' + i + '"' + (i === at ? ' class="on"' : '') + '>' + row(r).map((c) => '<td dir="auto">' + c + '</td>').join('') + '</tr>').join('') +
        (list.length > cap ? '<tr class="sa-more"><td colspan="' + head.length + '" class="ag-muted">' + (find.moreText || 'فيه أصناف تانية: اكتب حروف أكتر من الاسم') + '</td></tr>' : '') ||
        '<tr><td colspan="' + head.length + '" class="sc-empty">مفيش نتايج</td></tr>';
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const pick = (i) => { const r = list[i]; if (!r) return; close(p); take(r); };
    const run = () => {
      const q = ascii(input.value).trim(), my = ++seq; fresh = false;
      find(q).then((rows) => { if (my === seq && st.pops.indexOf(p) >= 0) { list = rows || []; at = 0; fresh = true; draw(); if (want) { want = false; if (list.length === 1 && !list.bySound) pick(0); } } })
        .catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
    };
    input.addEventListener('input', () => { fresh = false; want = false; clearTimeout(timer); timer = setTimeout(run, 200); });
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) pick(Number(tr.getAttribute('data-k'))); });
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = Math.max(0, Math.min(Math.min(list.length, cap) - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); draw(); return true; }
      if (e.key === 'Enter') { if (fresh) pick(at); else { want = true; clearTimeout(timer); run(); } return true; }
      return false;
    };
    p.run = (q) => { input.value = q || ''; run(); };
    input.focus();
    return p;
  }

  // ------------------------------------------------------------------ العميل
  const words = (q) => q.split(/[\s,()*"\\%_]+/).filter(Boolean).slice(0, 6);
  const CUST = 'id,legacy_id,name,phone,city,area,pricing_type';
  function findCustomers(q) {
    const base = '/customers?select=' + CUST + '&is_wholesale=eq.true&active=eq.true&order=name.asc&limit=61';
    if (!q) return ui.call(base);
    if (/^\d{1,9}$/.test(q)) return ui.call(base + '&or=' + encodeURIComponent('(legacy_id.eq.' + q + ',id.eq.' + q + ')'));
    const ws = words(q).slice(0, 5);
    return ui.call(base + '&and=' + encodeURIComponent('(' + ws.map((x) => 'or(name.ilike.*' + x + '*,phone.ilike.*' + x + '*)').join(',') + ')')).then((r) => M.nameFirst(q, r));
  }
  findCustomers.cap = 60;
  findCustomers.moreText = 'فيه عملاء تانيين: اكتب حروف أكتر من الاسم أو الكود';
  // كارت العميل: نوع التسعير وطريقة الدفع والمندوب والضريبة بيتحطوا في الفاتورة، والخصم الاضافى والاضافة والدمغة من الكارت
  function takeCustomer(id, keepTop) {
    st.busy = true;
    return rpc('customer_card', { p_id: id }).then((c) => {
      st.busy = false;
      if (!c) throw new Error('العميل مش موجود');
      const d = st.draft;
      d.cust = { id: c.id, name: c.name, code: c.code, address: c.address || '', city: c.city || '', pricing_type: Number(c.pricing_type) || 1,
        extra_discount: Number(c.extra_discount) || 0, extra_charge: Number(c.extra_charge) || 0, fixed_fee: Number(c.fixed_fee) || 0,
        credit_limit: Number(c.credit_limit) || 0, balance: Number(c.balance) || 0 };
      if (!keepTop) {
        d.pricing = d.cust.pricing_type;
        d.pay = c.pay_method || ((st.setup && st.setup.pay_methods[0]) || {}).code || '';
        d.rep = c.sales_rep_id == null ? '' : String(c.sales_rep_id);
        d.tax = !!c.tax_enabled;
        d.tp = null;
      }
      touched();
      return reprice();
    }).catch((e) => { st.busy = false; if (e.message !== '401') say(e.message, 'ag-err'); });
  }
  function pickCustomer() {
    if (locked()) { say('الفاتورة دي متحفظة: «مبيعات» لفاتورة جديدة', 'ag-err'); return; }
    const p = searchPop('cust', 'اختيار عميل الجملة', ['الكود', 'اسم العميل', 'نوع التسعير', 'المدينة'], 'الاسم أو الكود', 'قول اسم العميل', findCustomers,
      (r) => ['<bdi dir="ltr">' + esc(r.legacy_id || r.id) + '</bdi>', esc(r.name), esc(PRICING[r.pricing_type] || ''), esc([r.area, r.city].filter(Boolean).join(' · '))],
      (r) => takeCustomer(r.id).then(() => reset('العميل: ' + r.name + (st.draft.lines.length ? ' — الأسعار اتحسبت على كارته' : ' — اكتب كود الصنف أو اسمه، وEnter'))));
    p.run('');
  }
  // نوع التسعير أو العميل اتغيّر: خصم كل سطر من الدفتر تاني (الخصم اللي بالإيد بيفضل)
  function reprice() {
    const d = st.draft;
    if (!d.cust || !d.lines.length) { render(); return Promise.resolve(); }
    return Promise.all(d.lines.map((l) => (l.hand ? Promise.resolve(null)
      : rpc('wholesale_line', { p_q: String(l.item_id), p_customer: d.cust.id, p_pricing: Number(d.pricing) }).then((it) => { if (it) { l.disc = Number(it.disc) || 0; if (!l.variable) l.price = Number(it.price); } })))
    ).then(() => { keep(); render(); });
  }

  // ------------------------------------------------------------------ الصنف
  function findItems(q) {
    const ws = words(q);
    if (!ws.length) return Promise.resolve([]);
    const cols = 'id,name_en,name_ar,public_price,onhand_units';
    const conds = ws.map((t) => 'or(name_en.ilike.*' + t + '*,name_ar.ilike.*' + t + '*)');
    return ui.call('/v_item_list?select=' + cols + '&active=eq.true&and=' + encodeURIComponent('(' + conds.join(',') + ')') + '&order=name_en.asc&limit=61')
      .then((rows) => M.soundItems(ui, q, cols, rows));
  }
  function openFind(q) {
    const p = searchPop('find', 'بحث عن صنف', ['الكود', 'اسم الصنف', 'سعر البيع', 'الرصيد'], 'الاسم', 'قول اسم الصنف', findItems,
      (r) => ['<bdi dir="ltr">' + esc(r.id) + '</bdi>', M.pic(r.id) + esc(r.name_en), '<bdi dir="ltr">' + n2(cents(r.public_price)) + '</bdi>', '<bdi dir="ltr">' + esc(r.onhand_units == null ? '' : r.onhand_units) + '</bdi>'],
      (r) => code(String(r.id)));
    if (q) p.run(q);
    return p;
  }
  function code(text) {
    const q = ascii(text).trim();
    if (!q || st.busy) return;
    if (!st.draft.cust) { say('يجب اختيار عميل أولا', 'ag-err'); pickCustomer(); return; }
    if (!/^\d{1,15}$/.test(q) && !/^[0-9A-Za-z\-]{6,40}$/.test(q)) { openFind(q); return; }
    st.busy = true;
    say('');
    rpc('wholesale_line', { p_q: q, p_customer: st.draft.cust.id, p_pricing: Number(st.draft.pricing) }).then((it) => {
      st.busy = false;
      if (!mine()) return;
      if (!it) { if (/^\d{1,6}$/.test(q)) { say('مفيش صنف بالكود ده', 'ag-err'); home(); } else openFind(q); return; }
      const parts = Number(it.pack_parts) || 1;
      const variable = !!it.variable_price || it.price == null;
      st.cur = { item: Object.assign({}, it, { pack_parts: parts }), step: variable ? 'price' : 'qty', price: variable ? null : Number(it.price), variable, disc: Number(it.disc) || 0 };
      render();
      if (!it.active) say('«' + it.name_en + '» متوقف (ملغى) في تعريف الأصناف', 'ag-err');
      else if (variable) say('«' + it.name_en + '» سعره متغيّر: اكتب سعر العلبة');
      else say('خصم ' + PRICING[st.draft.pricing] + ': ' + pctTxt(it.disc) + '% · رصيد المخزون ' + stockTxt(it));
    }).catch((e) => { st.busy = false; if (e.message !== '401') say(e.message, 'ag-err'); });
  }
  // «رصيد المخزون» للصنف (فارما فلاي lblQnt): علب وأجزاء
  function stockTxt(it) {
    const u = Number(it.onhand) || 0, pp = Number(it.pack_parts) || 1;
    if (u < 0 || pp <= 1) return String(Math.round((u / pp) * 100) / 100);
    const pk = Math.floor(u / pp), r = Math.round((u - pk * pp) * 100) / 100;
    return pk + (r ? ' و' + r + ' ' + (it.unit_name || 'جزء') : '');
  }
  const amount = (s, whole) => { const t = numText(s); if (t === '') return 0; return (whole ? /^\d{1,6}$/ : /^\d{1,7}(\.\d{1,2})?$/).test(t) ? Number(t) : -1; };
  function enter(step, text) {
    const c = st.cur;
    if (step === 'code') { code(text); return; }
    const parts = c.item.pack_parts;
    if (step === 'price') {
      const v = amount(text);
      if (v <= 0) { say('اكتب سعر العلبة', 'ag-err'); home(); return; }
      c.price = v; c.step = 'qty'; say(''); render(); return;
    }
    const n = amount(text, true);
    if (step === 'qty') {
      if (n < 0) { say('الكمية رقم صحيح', 'ag-err'); home(); return; }
      c.qty = n; say('');
      if (parts > 1) { c.step = 'parts'; render(); return; }
    } else {
      if (n < 0 || n >= parts) { say('الأجزاء أقل من ' + parts, 'ag-err'); home(); return; }
      c.parts = n; say('');
    }
    if (!(c.qty || 0) && !(c.parts || 0)) { c.step = 'qty'; c.parts = null; render(); say('اكتب الكمية', 'ag-err'); return; }
    st.draft.lines.push({ item_id: c.item.id, name: c.item.name_en, ar: c.item.name_ar || '', parts, unit: c.item.unit_name || '', price: c.price,
      variable: c.variable, packs: c.qty || 0, units: parts > 1 ? (c.parts || 0) : 0, disc: c.disc, hand: false });
    st.sel = st.draft.lines.length - 1;
    touched();
    reset('');
  }
  function removeLine() {
    if (locked()) { say('الفاتورة دي متحفظة', 'ag-err'); return; }
    if (st.sel < 0 || st.sel >= st.draft.lines.length) { say('اختار السطر الأول', 'ag-err'); return; }
    st.draft.lines.splice(st.sel, 1);
    st.sel = Math.min(st.sel, st.draft.lines.length - 1);
    touched();
    reset('');
  }
  // F2: خصم الصنف بالإيد (فارما فلاي «يمكنه اجراء خصم»)
  function lineDisc() {
    if (locked()) { say('الفاتورة دي متحفظة', 'ag-err'); return; }
    const l = st.draft.lines[st.sel];
    if (!l) { say('اختار السطر الأول', 'ag-err'); return; }
    if (!can('sales_discount')) { say('غير مصرح لك بعمل خصم', 'ag-err'); return; }
    const p = popup('disc', 'خصم الصنف', '<p class="sa-qtext">' + esc(l.name) + '</p><label class="sa-f big"><span>نسبة الخصم %</span><input data-disc inputmode="decimal" dir="ltr" autocomplete="off" value="' + esc(pctTxt(l.disc)) + '"></label>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-ok>موافق</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    p.typing = true;
    const inp = p.q('[data-disc]');
    const ok = () => {
      const t = numText(inp.value.replace(/[%٪]\s*$/, '')), v = Number(t);   // «10%» = 10
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(t) || v > 100) { say('لا يمكن ادخال نسبة خصم اكبر من 100%', 'ag-err'); inp.focus(); inp.select(); return; }
      close(p);
      l.disc = v; l.hand = true;
      touched();
      reset('خصم ' + l.name + ': ' + pctTxt(v) + '%');
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => { if (e.key === 'Enter') { ok(); return true; } return false; };
    inp.focus(); inp.select();
  }

  // ------------------------------------------------------------------ بحث (الفواتير القديمة)
  function findInvoices() {
    const p = popup('found', Q ? 'بحث عن عرض أسعار جملة' : 'بحث عن فاتورة جملة', '<div class="fl-row"><label class="sa-f"><span>من</span><input data-from type="date"></label>' +
      '<label class="sa-f"><span>الى</span><input data-to type="date"></label><label class="sa-f"><span>' + (Q ? 'رقم العرض أو اسم العميل' : 'كود الفاتورة أو اسم العميل') + '</span><input data-q type="text" dir="auto" autocomplete="off"></label></div>' +
      '<div class="sa-list aj-pick qt-found"><table><thead><tr><th>' + (Q ? 'رقم العرض' : 'كود الفاتورة') + '</th><th>التاريخ</th><th>العميل</th><th>أصناف</th><th>' +
        (Q ? 'قيمة العرض</th><th>الفاتورة' : 'قيمة الفاتورة') + '</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-take>فتح</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    p.typing = true;
    const d = new Date(Date.now() - 90 * 864e5), pad = (n) => (n < 10 ? '0' : '') + n;
    p.q('[data-from]').value = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    p.q('[data-to]').value = today();
    let list = [], at = 0, seq = 0, timer = 0, fresh = true, want = false;
    const body = p.q('tbody');
    const draw = () => {
      body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '"' + (i === at ? ' class="on"' : '') + '><td dir="ltr">' + esc(Q ? r.no : r.code) + '</td><td dir="ltr">' + esc(r.date) + '</td><td dir="auto">' +
        esc(r.customer || '') + '</td><td>' + esc(r.lines) + '</td><td dir="ltr">' + n2(cents(r.total)) + '</td>' + (Q ? '<td dir="ltr">' + esc(r.sale_code || '') + '</td>' : '') + '</tr>').join('') ||
        '<tr><td colspan="' + (Q ? 6 : 5) + '" class="sc-empty">' + (Q ? 'مفيش عروض' : 'مفيش فواتير') + '</td></tr>';
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const run = () => {
      const my = ++seq; fresh = false;
      const f = { from: p.q('[data-from]').value, to: p.q('[data-to]').value, q: ascii(p.q('[data-q]').value).trim() };
      rpc(Q ? 'quote_list' : 'wholesale_list', { p: Q ? Object.assign(f, { kind: 'wholesale' }) : f })
        .then((rows) => { if (my === seq && st.pops.indexOf(p) >= 0) { list = rows || []; at = 0; fresh = true; draw(); if (want) { want = false; if (list.length === 1 && !list.bySound) take(0); } } })
        .catch((e) => { if (e.message !== '401') body.innerHTML = '<tr><td colspan="5" class="ag-err">' + esc(e.message) + '</td></tr>'; });
    };
    const take = (i) => { const r = list[i]; if (!r) return; close(p); load(Q ? r.id : r.sale_id); };
    p.shade.addEventListener('input', () => { fresh = false; want = false; clearTimeout(timer); timer = setTimeout(run, 250); });
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); draw(); } });
    body.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
    p.q('[data-take]').onclick = () => take(at);
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = Math.max(0, Math.min(list.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); draw(); return true; }
      if (e.key === 'Enter') { if (fresh) take(at); else { want = true; clearTimeout(timer); run(); } return true; }
      return false;
    };
    p.q('[data-q]').focus();
    run();
  }
  // الفاتورة زي ما اتحفظت في الدفتر (للعرض والطباعة والمرتجع)
  const fromServer = (g) => ({ uuid: uuid(), saved: g, code: g.code || '', date: g.date, dirty: false, from_quote: null, tp: g.tax_pct == null ? null : Number(g.tax_pct), pricing: g.pricing_type, pay: g.pay_method, rep: g.rep_id == null ? '' : String(g.rep_id),
    loc: g.location_id == null ? '' : String(g.location_id), tax: !!g.tax_enabled,
    cust: { id: g.customer_id, name: g.customer, code: g.customer_code, address: g.address || '', city: g.city || '', pricing_type: g.pricing_type,
      extra_discount: Number(g.extra_disc_pct) || 0, extra_charge: Number(g.charge_pct) || 0, fixed_fee: Number(g.fixed_fee) || 0, credit_limit: null, balance: null },
    lines: (g.lines || []).map((l) => ({ item_id: l.item_id, name: l.name_en, ar: l.name_ar || '', parts: Number(l.pack_parts) || 1, unit: l.unit_name || '', exp: l.expiry || '',
      price: Number(l.price), variable: !!l.variable, packs: Number(l.packs) || 0, units: Number(l.units) || 0, disc: Number(l.disc) || 0, hand: !!l.hand })) });
  function load(id) {
    const go = () => {
      st.busy = true;
      rpc(Q ? 'wholesale_quote_get' : 'wholesale_get', { p_id: id }).then((g) => {
        st.busy = false;
        if (!mine()) return;
        if (!g) { say(Q ? 'العرض مش موجود' : 'الفاتورة مش موجودة', 'ag-err'); return; }
        st.draft = fromServer(g);
        st.sel = -1;
        keep();
        if (Q) reset('عرض الأسعار ' + g.no + (g.sale_code ? ': اتحوّل لفاتورة جملة ' + g.sale_code + '، تقدر تطبعه' : ': تقدر تعدّله وتحفظه، أو تطبعه، أو تحوّله لفاتورة'), 'ag-ok');
        else reset('فاتورة ' + g.code + ' (' + g.no + '): تقدر تطبعها أو تعمل منها مرتجع', 'ag-ok');
      }).catch((e) => { st.busy = false; if (e.message !== '401') say(e.message, 'ag-err'); });
    };
    if (unsaved()) { ask(Q ? 'الغاء العرض اللي على الشاشة وعدم حفظه؟' : 'الغاء الفاتورة اللي على الشاشة وعدم حفظها؟', go); return; }
    go();
  }

  // فيه شغل على الشاشة لسه ماتحفظش (العرض المتحفظ من غير تعديل مش محسوب)
  const unsaved = () => { const d = st.draft; return d.lines.length > 0 && !locked() && (!Q || !d.saved || d.dirty); };

  // ------------------------------------------------------------------ الحفظ والطباعة والخروج
  // سطر لسه بيتكتب (الكمية أو الصلاحية): الحفظ كان بيعدّي من غيره ومحدش ياخد باله
  const half = () => { if (!st.cur || !st.cur.step) return false; say('كمّل السطر اللي بتكتبه (Enter)، أو امسحه بـEsc', 'ag-err'); home(); return true; };
  function save() {
    if (st.busy || half()) return;
    const d = st.draft;
    if (locked()) { say(Q ? 'العرض ده اتحوّل لفاتورة جملة ' + d.saved.sale_code + ': «عرض جديد»' : 'الفاتورة ' + d.saved.code + ' متحفظة: «مبيعات» لفاتورة جديدة', 'ag-ok'); return; }
    if (Q && d.saved && !d.dirty) { say('عرض الأسعار ' + d.saved.no + ' متحفظ', 'ag-ok'); return; }
    if (!d.cust) { say('يجب اختيار عميل أولا', 'ag-err'); pickCustomer(); return; }
    if (!d.lines.length) { say(Q ? 'مفيش أصناف في العرض' : 'مفيش أصناف في الفاتورة', 'ag-err'); home(); return; }
    if (!d.pay) { say('لم يتم اختيار طريقة الدفع', 'ag-err'); const e = $q('#wsPay'); if (e) e.focus(); return; }
    const codeTxt = String(d.code || '').trim();
    if (codeTxt.length > 12) { say('كود الفاتورة: 12 حرف بالكتير', 'ag-err'); return; }
    const s = sums();
    st.busy = true;
    say('بيتحفظ…');
    const lines = d.lines.map((l) => Object.assign({ item_id: l.item_id, packs: l.packs || 0, units: l.units || 0 }, l.hand ? { disc: l.disc } : {}, l.variable ? { price: l.price } : {}));
    if (Q) { saveQuote(d, lines, s); return; }
    const p = { client_uuid: d.uuid, customer_id: d.cust.id, location_id: d.loc ? Number(d.loc) : null, lines,
      wholesale: { code: codeTxt, date: d.date || today(), pricing_type: Number(d.pricing), pay_method: d.pay, sales_rep_id: d.rep ? Number(d.rep) : null, tax: !!d.tax,
        total: Number(n2(s.total)) } };
    const editing = d.edit_of, fq = d.from_quote;
    rpc(editing ? 'wholesale_edit' : 'post_sale', { p: editing ? Object.assign({ sale_id: editing }, p) : p }).then((r) => rpc('wholesale_get', { p_id: r.sale_id }).then((g) => {
      st.busy = false;
      st.draft = fromServer(g);
      st.sel = -1;
      keep();
      nextCode();
      if (!mine()) return;
      // من «عرض أسعار جملة»: العرض بيتعلّم عليه كود الفاتورة
      if (fq) rpc('wholesale_quote_done', { p_quote: fq.id, p_sale: r.sale_id }).catch((e) => { if (e.message !== '401' && mine()) say('الفاتورة اتحفظت، بس العرض ' + fq.no + ' ماتعلّمش: ' + e.message, 'ag-err'); });
      reset((editing ? 'اتعدّلت فاتورة الجملة ' + g.code + ' (القديمة رجعت كلها ' + (r.return_no || '') + ')' : 'اتحفظت فاتورة الجملة ' + g.code + (fq ? ' من عرض الأسعار ' + fq.no : '')) + ' — ' + n2(cents(g.total)) + (Number(g.on_credit) > 0 ? ' على حساب العميل' : ' ' + (g.pay_name || '')) + (r.repeat ? ' (كانت متحفظة قبل كده)' : ''), 'ag-ok');
      ask('هل تود طباعة الفاتورة؟', print, null, true);
    })).catch((e) => {
      st.busy = false;
      if (e.message === '401' || !mine()) return;
      // الدفتر حسب غير الشاشة (سعر أو خصم اتغيّر): الأسعار بتتحدّث من الدفتر وهو يراجع ويحفظ تاني
      // النت قطع ومارجعش رد: الفاتورة ممكن تكون اتسجلت. بتتعلّم «اتبعتت» والحفظ التاني بنفس الرقم المميّز (مابتتسجلش مرتين)
      if (/^الدفتر مش بيرد|^الدفتر رد بـ 5\d\d/.test(e.message)) { d.sent = true; keep(); say('الفاتورة اتبعتت للدفتر ومارجعش رد: دوس حفظ تاني الأول', 'ag-err'); home(); return; }
      d.sent = false;   // الدفتر رد برفض: مااتسجلتش
      if (/حساب الفاتورة اتغيّر/.test(e.message)) { reprice().then(() => say(e.message + ' — الأسعار اتحدّثت: راجع واحفظ تاني', 'ag-err')); return; }
      say('ماتحفظش: ' + e.message, 'ag-err'); home();
    });
  }
  // «عرض أسعار جملة»: الدفتر بيحسب لوحده (كارت العميل والأصناف دلوقتي)، والشاشة بتعرض اللي رجع
  function saveQuote(d, lines, s) {
    const p = { id: d.saved ? d.saved.quote_id : null, client_uuid: d.uuid, customer_id: d.cust.id, location_id: d.loc ? Number(d.loc) : null, lines,
      wholesale: { date: d.date || today(), pricing_type: Number(d.pricing), pay_method: d.pay, sales_rep_id: d.rep ? Number(d.rep) : null, tax: !!d.tax } };
    rpc('save_wholesale_quote', { p }).then((r) => rpc('wholesale_quote_get', { p_id: r.id }).then((g) => {
      st.busy = false;
      st.draft = fromServer(g);
      st.sel = -1;
      keep();
      if (!mine()) return;
      reset('اتحفظ عرض الأسعار ' + g.no + ' — ' + n2(cents(g.total)) + (cents(g.total) === s.total ? '' : ' (الحساب اتحدّث من الدفتر: سعر أو خصم اتغيّر)') + (r.repeat ? ' (كان متحفظ قبل كده)' : ''), 'ag-ok');
      ask('هل تود طباعة عرض السعر؟', print, null, true);
    })).catch((e) => { st.busy = false; if (e.message === '401' || !mine()) return; say('ماتحفظش: ' + e.message, 'ag-err'); home(); });
  }
  function nextCode() { rpc('wholesale_setup').then((s) => { if (s && st) { st.setup = s; if (!locked() && !st.draft.code) { st.draft.code = s.next_code; keep(); render(); } } }).catch(() => { /* الكود بيفضل */ }); }
  // الطباعة زي فارما فلاي InvoicePritingW4Discount
  function print() {
    const d = st.draft;
    if (!d.lines.length) { say('مفيش أصناف تطبعها', 'ag-err'); return; }
    const s = sums(), c = d.cust || {}, set = st.setup || { reps: [], pay_methods: [] };
    const asSaved = d.saved && (!Q || !d.dirty);
    const rep = asSaved ? d.saved.rep : ((set.reps.find((e) => String(e.id) === String(d.rep)) || {}).name || '');
    const pay = asSaved ? d.saved.pay_name : ((set.pay_methods.find((m) => m.code === d.pay) || {}).name || '');
    const qty = (l) => (l.packs || 0) + (l.parts > 1 && l.units ? ' و' + l.units + ' ' + (l.unit || 'جزء') : '');
    const row = (k, v) => '<tr><th>' + esc(k) + '</th><td dir="ltr">' + v + '</td></tr>';
    const sheet = $q('.ws-sheet');
    // «الصلاحية»: بتتعرف بعد الحفظ بس (التشغيلات اللي اتصرفت فعلًا)
    const hasExp = d.lines.some((l) => l.exp);
    sheet.innerHTML = (st.pharmacy ? '<p class="qt-ph">' + esc(st.pharmacy) + '</p>' : '') +
      (Q ? '<h2>عرض أسعار' + (d.saved ? ' رقم ' + esc(d.saved.no) : '') + (asSaved ? '' : ' — لسه ماتحفظش') + '</h2>'
        : '<h2>فاتورة مبيعات رقم ' + esc(d.saved ? d.saved.code : (d.code || '')) + (d.saved ? '' : ' — لسه ماتحفظتش') + '</h2>') +
      '<table class="ws-head"><tbody>' + row('اسم العميل', esc(c.name || '')) + row('العنوان', esc([c.address, c.city].filter(Boolean).join(' — '))) +
        row(Q ? 'تاريخ العرض' : 'تاريخ الفاتورة', esc(d.date || today())) + row('اسم المندوب', esc(rep || '')) + row('طريقة الدفع', esc(pay || '')) + '</tbody></table>' +
      '<table><thead><tr><th>البند</th><th>اسم الصنف</th>' + (hasExp ? '<th>الصلاحية</th>' : '') + '<th>الكمية</th><th>خصم%</th><th>سعر الجمهور</th><th>الاجمالى</th><th>القيمة</th></tr></thead><tbody>' +
      d.lines.map((l, i) => '<tr><td>' + (i + 1) + '</td><td dir="ltr">' + esc(l.name) + '</td>' + (hasExp ? '<td dir="ltr">' + esc(l.exp || '') + '</td>' : '') + '<td>' + esc(qty(l)) + '</td><td dir="ltr">' + pctTxt(l.disc) + '</td><td dir="ltr">' +
        n2(cents(l.price)) + '</td><td dir="ltr">' + n2(pubCents(l)) + '</td><td dir="ltr">' + n2(lineCents(l)) + '</td></tr>').join('') + '</tbody></table>' +
      '<table class="ws-tot"><tbody>' + row('اجمالى جمهور', n2(s.pub)) + row('الاجمالى', n2(s.sub)) +
        (s.disc ? row('خصم اضافى ' + pctTxt(s.xd) + '%', n2(s.disc)) : '') + (s.chg ? row('اضافة ' + pctTxt(s.ch) + '%', n2(s.chg)) : '') +
        (s.fixed ? row('قيمة مضافة', n2(s.fixed)) : '') + row(Q ? 'قيمة العرض' : 'قيمة الفاتورة', n2(s.total - s.tax)) + row('ضريبة المبيعات', n2(s.tax)) +
        row('الأجمالى', '<b>' + n2(s.total) + '</b>') + '</tbody></table>';
    // زي فارما فلاي [WholeSalesPrinting]: نسخ معنونة، كل نسخة في ورقة (العدد من «اعدادات فلاى» للجهاز ده)
    const copies = !Q && window.AgzaReceipt && window.AgzaReceipt.bigConf ? window.AgzaReceipt.bigConf().copies : 1;
    if (copies > 1) {
      const one = sheet.innerHTML, heads = ['أصل الفاتورة', 'صورة الفاتورة', 'صورة للمخزن', 'صورة للحسابات'];
      sheet.innerHTML = heads.slice(0, copies).map((h) => '<section class="ws-copy"><p class="ws-copy-h">' + h + '</p>' + one + '</section>').join('');
    }
    document.body.classList.add('cd-printing');
    sheet.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); sheet.classList.remove('cd-print'); }
  }
  // «تعديل» فاتورة متحفظة: نفس الشاشة مفتوحة للكتابة على الفاتورة دي، والحفظ بيرجّع القديمة كلها ويسجل الجديدة بنفس الكود
  function editSaved() {
    const d = st.draft, v = d.saved;
    if (!v) { say(d.edit_of ? 'إنت بتعدّل الفاتورة دي: عدّل واحفظ (F10)' : 'افتح فاتورة متحفظة الأول (بحث)', 'ag-err'); return; }
    if (v.replaced) { say('الفاتورة دي اتعدّلت قبل كده: الجديدة ' + (v.replaced_by || ''), 'ag-err'); return; }
    if (v.returned) { say('الفاتورة دي اترجع منها قبل كده: التعديل مش هينفع، اعمل مرتجع', 'ag-err'); return; }
    if (!/^(owner|manager|pharmacist)$/.test(role()) || !can('edit_wholesales')) { say('غير مسموح لك تعديل مبيعات الجملة', 'ag-err'); return; }
    ask('تعديل فاتورة الجملة ' + v.code + '؟ القديمة هترجع كلها في الدفتر وتتسجل الجديدة بنفس الكود', () => {
      d.edit_of = v.sale_id; d.edit_no = v.no; d.code = v.code; d.date = v.date || d.date; d.saved = null; d.uuid = uuid();
      st.sel = -1;
      keep();
      reset('عدّل الأصناف والكميات واحفظ (F10)');
      // كارت العميل دلوقتي (الخصم الاضافى والاضافة والدمغة) وخصومات الأصناف اللي ماكانتش بالإيد
      takeCustomer(d.cust.id, true).then(() => { if (mine()) say('عدّل الأصناف والكميات واحفظ (F10): الخصم اللي كان بالإيد فضل زي ما هو'); });
    });
  }
  // «تحويل الى فاتورة» (فارما فلاي QuotationToSalesButton / LoadFromQuotation): العرض المتحفظ بيتفتح فاتورة جملة جديدة بنفس العميل والسطور
  function convert() {
    const d = st.draft, v = d.saved;
    if (!v) { say(d.lines.length ? 'احفظ العرض الأول (F10)' : 'افتح عرض متحفظ (بحث) أو اكتب عرض واحفظه', 'ag-err'); return; }
    if (v.sale_code) { say('العرض ده اتحوّل قبل كده لفاتورة جملة ' + v.sale_code, 'ag-err'); return; }
    if (d.dirty) { say('فيه تعديل لسه ماتحفظش: احفظ العرض الأول (F10)', 'ag-err'); return; }
    window.AgzaWholesaleFrom = { id: v.quote_id, no: v.no, cust: v.customer_id, pricing: d.pricing, pay: d.pay, rep: d.rep, loc: d.loc, tax: d.tax,
      lines: d.lines.map((l) => Object.assign({}, l)) };
    if (!ui.go || !ui.go('wholesale')) { window.AgzaWholesaleFrom = null; say('غير مسموح لك تفتح «مبيعات الجملة»', 'ag-err'); }
  }
  // فاتورة الجملة من العرض: العميل من كارته دلوقتي، ونوع التسعير وطريقة الدفع والمندوب والمخزن والضريبة من العرض، والخصم اللي بالإيد بيفضل
  function fromQuote(q) {
    const go = () => {
      startNew();
      const d = st.draft;
      d.from_quote = { id: q.id, no: q.no };
      d.pricing = Number(q.pricing) || 1; d.pay = q.pay || ''; d.rep = q.rep || ''; d.loc = q.loc || d.loc; d.tax = !!q.tax;
      d.lines = q.lines.map((l) => Object.assign({}, l));
      touched();
      takeCustomer(q.cust, true).then(() => { if (mine()) reset('فاتورة جملة من عرض الأسعار ' + q.no + ': راجع واحفظ (F10)', 'ag-ok'); });
    };
    if (unsaved()) { ask('الغاء الفاتورة اللي على الشاشة وعدم حفظها؟ (عشان تتفتح فاتورة من عرض الأسعار ' + q.no + ')', go); return; }
    go();
  }
  // «مرتجعات»: شاشة المرتجع على الفاتورة دي («بحث عن مستند» بكود البيع)
  function returns() {
    const d = st.draft;
    if (!d.saved) { say('افتح فاتورة متحفظة الأول (بحث)، والمرتجع بيترجع منها', 'ag-err'); return; }
    window.AgzaReturnDoc = { sale_id: d.saved.sale_id, no: d.saved.no };
    if (!ui.go || !ui.go('ctrl+r')) { window.AgzaReturnDoc = null; say('غير مسموح لك اجراء مرتجعات', 'ag-err'); return; }
  }
  function startNew(msg) {
    const old = st.draft;
    st.draft = fresh();
    st.sel = -1;
    const s = st.setup;
    if (s) { if (!Q) st.draft.code = s.next_code; const dl = s.locations.find((l) => l.default) || s.locations[0]; st.draft.loc = dl ? String(dl.id) : ''; }
    keep();
    reset(msg || 'اختار عميل الجملة (..) واكتب كود الصنف أو اسمه، وEnter');
    if (old && old.saved && !Q) nextCode();
  }
  function askNew() {
    if (st.draft.edit_of && !locked()) { ask('الغاء التعديل؟ (الفاتورة القديمة هتفضل زي ما هي)', () => startNew()); return; }
    if (unsaved()) { ask(Q ? 'الغاء العرض الحالي وعدم حفظه؟' : 'الغاء الفاتورة الحالية وعدم حفظها؟', () => startNew()); return; }
    startNew();
  }
  function exit() {
    const d = st.draft;
    if (unsaved()) {
      if (half()) return;
      ask(Q ? 'حفظ العرض ده؟' : 'حفظ الفاتورة دي؟', save, () => ask('الغاء المدخلات وعدم حفظها؟', () => startNew()), true);
      return;
    }
    if (d.lines.length || d.cust) { startNew(); return; }
    ui.closeWindow();
  }

  // ------------------------------------------------------------------ الفتح والكيبورد
  function open(u, quote) {
    ui = u;
    Q = !!quote;
    const TITLE = Q ? 'عرض أسعار جملة' : 'مبيعات الجملة';
    st = { draft: null, sel: -1, cur: null, pops: [], busy: false, user: (u.session && u.session.username) || '', pharmacy: '', setup: null };
    if (!/^(owner|manager|pharmacist|cashier)$/.test(role())) {
      u.openWindow(TITLE, '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للي بيبيع</p><p>دورك (' + u.esc(u.roleName(role())) + ') مايفتحهاش.</p></div>', Q ? 'wsquote-denied' : 'wholesale-denied');
      return;
    }
    st.draft = loadDraft();
    u.openWindow(TITLE, html(), Q ? 'wsquote' : 'wholesale');
    const body = u.body();
    body.addEventListener('click', (e) => {
      if (e.target.closest('.sa-shade')) return;
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') exit(); else if (a === 'new') askNew(); else if (a === 'find') findInvoices(); else if (a === 'print') print();
        else if (a === 'del') removeLine(); else if (a === 'save') save(); else if (a === 'cust' || a === 'cust2') pickCustomer();
        else if (a === 'returns') returns(); else if (a === 'disc') lineDisc(); else if (a === 'edit') editSaved(); else if (a === 'convert') convert();
        return;
      }
      if (e.target.closest('[data-say]')) { M.say(openFind().q('[data-voice]')); return; }
      const tr = e.target.closest('tr[data-i]');
      if (tr) { st.sel = Number(tr.getAttribute('data-i')); body.querySelectorAll('tr[data-i]').forEach((x) => x.classList.toggle('on', x === tr)); }
    });
    body.addEventListener('change', (e) => {
      const t = e.target, d = st.draft;
      if (locked()) return;
      if (t.id === 'wsRep') { d.rep = t.value; touched(); }
      else if (t.id === 'wsPay') { d.pay = t.value; touched(); }
      else if (t.id === 'wsLoc') { d.loc = t.value; touched(); }
      else if (t.id === 'wsTax') { d.tax = t.checked; d.tp = null; touched(); render(); }
      else if (t.id === 'wsPrice') { d.pricing = Number(t.value) || 1; touched(); reprice().then(() => say('الخصومات اتحسبت على ' + PRICING[d.pricing])); }
    });
    body.addEventListener('input', (e) => {
      const t = e.target, d = st.draft;
      if (locked()) return;
      if (t.id === 'wsCode') { d.code = t.value.slice(0, 12); touched(); }
      else if (t.id === 'wsDate') { d.date = t.value || today(); touched(); }
    });
    render();
    rpc('wholesale_setup').then((s) => {
      if (!s || !mine()) return;
      st.setup = s;
      const d = st.draft;
      if (!locked()) {
        if (!d.code && !Q) d.code = s.next_code;
        if (!d.loc) { const dl = s.locations.find((l) => l.default) || s.locations[0]; d.loc = dl ? String(dl.id) : ''; }
        keep();
      }
      render();
      // «تحويل الى فاتورة» من «عرض أسعار جملة»، وإلا العميل اللي في المسودة: بياناته من كارته تاني (حد الائتمان والمديونية)
      const fq = !Q && window.AgzaWholesaleFrom;
      if (fq) { window.AgzaWholesaleFrom = null; fromQuote(fq); }
      else if (d.cust && !locked() && !(Q && d.saved && !d.dirty)) takeCustomer(d.cust.id, true);
    }).catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
    const d = st.draft;
    say(Q ? (d.saved ? 'عرض الأسعار ' + d.saved.no + ' متحفظ' : d.lines.length ? 'فيه ' + d.lines.length + ' صنف في عرض لسه ماتحفظش' : 'اختار عميل الجملة (..) واكتب كود الصنف أو اسمه، وEnter')
      : d.saved ? 'فاتورة ' + d.saved.code + ' متحفظة' : d.lines.length ? 'فيه ' + d.lines.length + ' صنف في فاتورة لسه ماتحفظتش' : 'اختار عميل الجملة (..) واكتب كود الصنف أو اسمه، وEnter');
    ui.call('/settings?select=pharmacy_name').then((r) => { if (r && r[0]) st.pharmacy = r[0].pharmacy_name || ''; }).catch(() => { /* اسم الصيدلية مش ضروري */ });
  }
  window.AgzaScreens.wholesale = (u) => open(u, false);
  window.AgzaScreens.wsquote = (u) => open(u, true);

  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { top.esc(); stop(); } else if (top.key && top.key(e)) stop(); else if (top.typing) e.stopImmediatePropagation(); else if (e.key !== 'Tab') stop();
      return;
    }
    const a = document.activeElement;
    if (e.key === 'F2') { lineDisc(); stop(); return; }
    if (e.key === 'F10') { save(); stop(); return; }
    if (a && /^ws(Code|Date|Rep|Pay|Price|Loc|Tax)$/.test(a.id || '')) {
      if (e.key === 'Escape' || e.key === 'Enter') { home(); stop(); } else e.stopImmediatePropagation();
      return;
    }
    const input = a && a.classList && a.classList.contains('aj-in') ? a : null;
    if (e.key === 'Escape') {
      if (st.cur) reset(''); else if (input && input.value) input.value = ''; else exit();
      stop();
    } else if (e.key === 'Enter' && input) { enter(input.getAttribute('data-step'), input.value); stop(); }
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && st.draft.lines.length) {
      st.sel = Math.max(0, Math.min(st.draft.lines.length - 1, (st.sel < 0 ? st.draft.lines.length - 1 : st.sel) + (e.key === 'ArrowDown' ? 1 : -1)));
      ui.win().querySelectorAll('tr[data-i]').forEach((x, i) => x.classList.toggle('on', i === st.sel));
      stop();
    } else if (e.key === 'Delete' && (!input || !input.value)) { removeLine(); stop(); }
  }, true);
});
