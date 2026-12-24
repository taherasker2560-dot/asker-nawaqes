/* أجزا (2026-12-09): «حجز بضائع من عميل» (قايمة مبيعات): نسخة من «استمارة حجز بضائع» في فارما فلاي. فوق: رقم الحجز · اسم العميل
   («..» = كارت عميل، أو الاسم يتكتب) · التاريخ · مبلغ الحجز (F2). السطور زي البيع: «م | الكود* | اسم الصنف | الكمية | أجزاء | سعر البيع |
   المجموع» (الكود أو الباركود + Enter، الاسم + Enter أو 🎤 = بحث). تحت: اجمالى الاصناف، ولمستنا: مبلغ الحجز والباقي على العميل، وملاحظات.
   جديد / بحث / طباعة / حفظ / خروج زي فارما فلاي، ولمستنا: «تسليم للعميل» (فاتورة بيع بالأصناف والعربون بيتخصم: بيتحصّل الباقي بس) و«إلغاء
   الحجز» (العربون بيرجع). العربون بيدخل درج الكاش ساعة الحفظ. المسودة بتفضل لو الشباك اتقفل (localStorage).
   الدفتر: ph.save_reservation / reservation_list / reservation_get / deliver_reservation / cancel_reservation، والصنف من ph.pos_item. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia;   // 🎤 وصور الأصناف (media.js)
  let ui = null;
  let st = null;      // { draft, sel, cur, pops, busy, user, pharmacy }

  // ------------------------------------------------------------------ أدوات
  const esc = (s) => ui.esc(s);
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const numText = (s) => ascii(s).replace('٫', '.').replace(/,/g, '.').trim();
  const cents = (x) => Math.round(Number(x || 0) * 100);
  const n2 = (c) => (Math.round(Number(c || 0)) / 100).toFixed(2);
  // قيمة الكمية بسعر البيع زي الدفتر (ph.line_value) وفارما فلاي: لو فيها وحدات من العلبة بتترفع لفوق لأقرب 5 قروش (200 ÷ 3 = 66.67 → 66.70)
  const lineCents = (l) => { const c = cents(l.price), pk = Number(l.packs) || 0, u = Number(l.units) || 0;
    return l.parts <= 1 || !(u % l.parts) ? Math.round((pk + u / Math.max(1, l.parts)) * c + 1e-7) : Math.max(0, Math.ceil((pk * c + u * c / l.parts - 0.5) / 5 - 1e-7) * 5); };
  const subC = () => window.AgzaTotal(st.draft.lines, lineCents);   // المجموع بيترفع مرة واحدة زي فاتورة البيع
  const depC = () => cents(st.draft.dep);
  const today = () => { const d = new Date(), p = (n) => (n < 10 ? '0' : '') + n; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  const uuid = () => {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const r = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
    r[6] = (r[6] & 15) | 64; r[8] = (r[8] & 63) | 128;
    const h = r.map((b) => (b + 256).toString(16).slice(1)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  const role = () => (ui && ui.session && ui.session.role) || '';
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'reserve'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#rsMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const lsKey = () => 'agza.reserve.' + st.user;
  const keep = () => { try { localStorage.setItem(lsKey(), JSON.stringify(st.draft)); } catch (e) { /* مفيش تخزين */ } };
  const fresh = () => ({ uuid: uuid(), duuid: uuid(), id: null, no: '', date: today(), cust: null, name: '', dep: 0, note: '', lines: [],
    status: 'open', saleNo: '', dirty: false });
  function loadDraft() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) { d = null; }
    return d && d.uuid && Array.isArray(d.lines) ? d : fresh();
  }
  const locked = () => st.draft.status !== 'open';
  // أي تغيير: رقم حفظ جديد (اللي اتحفظ قبل كده مايترجعش بالغلط)
  function touched() { st.draft.uuid = uuid(); st.draft.dirty = true; keep(); }
  const custName = () => (st.draft.cust ? st.draft.cust.name : st.draft.name || '');
  const STATE = { open: 'محجوز', delivered: 'اتسلّم', cancelled: 'اتلغى' };

  // ------------------------------------------------------------------ الشاشة
  function html() {
    return '<div class="sa qt rs">' +
      '<div class="qt-top">' +
        '<label class="sa-f qt-no"><span>رقم الحجز<span class="rs-state" data-s="state"></span></span><output data-s="no" dir="ltr"></output></label>' +
        '<label class="sa-f qt-cust"><span>اسم العميل</span><span class="tr-pick"><input id="rsCust" type="text" dir="auto" maxlength="80" autocomplete="off" placeholder="اكتب الاسم، أو .. لكارت عميل">' +
          '<button type="button" class="it-btn it-soft" data-act="cust" aria-label="اختار كارت عميل">..</button></span></label>' +
        '<label class="sa-f qt-date"><span>التاريخ</span><input id="rsDate" type="date"></label>' +
        '<label class="sa-f rs-dep"><span>مبلغ الحجز <kbd>F2</kbd></span><input id="rsDep" type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="0"></label>' +
      '</div>' +
      '<div class="sa-grid qt-grid"><table><thead><tr><th class="qt-n">م</th><th class="qt-code">الكود*</th><th>اسم الصنف</th><th class="qt-q">الكمية</th>' +
        '<th class="qt-q">أجزاء</th><th class="qt-p">سعر البيع</th><th class="qt-p">المجموع</th></tr></thead><tbody class="sa-rows"></tbody></table></div>' +
      '<div class="qt-foot">' +
        '<label class="sa-f qt-note"><span>ملاحظات</span><span class="mic-row"><input id="rsNote" type="text" dir="auto" maxlength="300" autocomplete="off">' +
          M.mic('#rsNote', 'قول الملاحظة') + '</span></label>' +
        '<div class="qt-sums">' +
          '<div><span>اجمالى الاصناف</span><b data-s="sub" dir="ltr">0.00</b></div>' +
          '<div><span>مبلغ الحجز</span><b data-s="dep" dir="ltr">0.00</b></div>' +
          '<div class="qt-final"><span>الباقي على العميل</span><b data-s="left" dir="ltr">0.00</b></div>' +
        '</div>' +
      '</div>' +
      '<p id="rsMsg" class="sa-msg" role="status"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn" data-act="exit">خروج</button><button type="button" class="it-btn" data-act="new">جديد</button>' +
        '<button type="button" class="it-btn" data-act="find">بحث</button><button type="button" class="it-btn" data-act="print">طباعة</button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="del" data-edit>حذف السطر <kbd>[Del]</kbd></button>' +
        '<button type="button" class="it-btn it-soft" data-act="cancel" data-edit>إلغاء الحجز</button>' +
        '<button type="button" class="it-btn it-soft" data-act="deliver" data-edit>تسليم للعميل</button>' +
        '<button type="button" class="it-btn" data-act="save" data-edit>حفظ</button></div>' +
      '<div class="tr-sheet qt-sheet"></div><div class="sa-pops"></div></div>';
  }
  const cells = (v) => v.map((c, i) => '<td' + (i === 1 || i >= 3 ? ' dir="ltr"' : ' dir="auto"') + ' data-c="' + i + '">' + c + '</td>').join('');
  function render() {
    const body = $q('.sa-rows');
    if (!body) return;
    const d = st.draft, lock = locked();
    const set = (k, v) => { const e = $q('[data-s="' + k + '"]'); if (e) e.textContent = v; };
    set('no', d.no ? d.no + (d.dirty ? ' (اتعدّل)' : '') : 'جديد');
    const state = $q('[data-s="state"]');
    if (state) {
      state.textContent = d.id ? STATE[d.status] + (d.status === 'delivered' && d.saleNo ? ' · ' + d.saleNo : '') : '';
      state.className = 'rs-state' + (d.id ? ' rs-' + d.status : '');
    }
    const date = $q('#rsDate'), cust = $q('#rsCust'), note = $q('#rsNote'), dep = $q('#rsDep');
    if (date && document.activeElement !== date) date.value = d.date || today();
    if (cust && document.activeElement !== cust) cust.value = custName();
    if (cust) cust.classList.toggle('qt-card', !!d.cust);
    if (note && document.activeElement !== note) note.value = d.note || '';
    if (dep && document.activeElement !== dep) dep.value = n2(depC());
    [date, cust, note, dep].forEach((x) => { if (x) x.disabled = lock; });
    const pick = $q('[data-act="cust"]');
    if (pick) pick.disabled = lock;
    ui.win().querySelectorAll('[data-edit]').forEach((b) => { b.disabled = lock; });
    const rows = d.lines.map((l, i) => '<tr data-i="' + i + '"' + (i === st.sel ? ' class="on"' : '') + '>' +
      cells([i + 1, l.item_id, M.pic(l.item_id) + esc(l.name), l.packs || 0, l.parts > 1 ? (l.units || 0) : 0, n2(cents(l.price)), n2(lineCents(l))]) + '</tr>');
    const c = st.cur, n = d.lines.length + 1;
    let entry = '';
    if (lock) entry = '';
    else if (!c || !c.step) {
      entry = cells([n, '<input class="aj-in" data-step="code" autocomplete="off" dir="ltr" aria-label="كود الصنف" placeholder="الكود أو الاسم">',
        '<button type="button" class="it-btn it-soft aj-say" data-say="item">🎤 قول اسم الصنف</button>', '', '', '', '']);
    } else {
      const parts = c.item.pack_parts;
      const box = (step, value, label) => (c.step === step ? '<input class="aj-in" data-step="' + step + '" autocomplete="off" inputmode="decimal" dir="ltr" aria-label="' + label + '" value="' + esc(value) + '">' : esc(value));
      entry = cells([n, c.item.id, M.pic(c.item.id) + esc(c.item.name_en), box('qty', c.qty == null ? '' : c.qty, 'الكمية'),
        parts > 1 ? box('parts', c.parts == null ? '' : c.parts, 'أجزاء') : '', c.step === 'price' ? box('price', c.price == null ? '' : c.price, 'سعر البيع') : n2(cents(c.price)), '']);
    }
    body.innerHTML = rows.join('') + (entry ? '<tr class="sa-entry">' + entry + '</tr>' : '');
    sums();
    home();
  }
  function sums() {
    const set = (k, v) => { const e = $q('[data-s="' + k + '"]'); if (e) e.textContent = v; };
    const sub = subC(), dc = depC();
    set('sub', n2(sub));
    set('dep', n2(dc));
    set('left', n2(sub - dc));
  }
  function home() {
    if (!mine() || st.pops.length) return;
    const e = $q('.aj-in');
    if (e) { e.focus(); e.select(); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return; }
    const a = document.activeElement, w = ui.win();
    if (!a || !w.contains(a) || a === document.body) { const b = $q('[data-act="new"]'); if (b) b.focus(); }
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
  // قايمة بتتملي من البحث وهو بيكتب: الأسهم وEnter والدوسة
  function searchPop(name, title, head, label, voice, find, row, take) {
    const p = popup(name, title, '<div class="sa-line"><label for="rsFindQ">' + label + '</label><input id="rsFindQ" type="text" dir="auto" autocomplete="off" spellcheck="false">' +
      M.mic('#rsFindQ', voice) + '</div><div class="sa-list aj-pick"><table><thead><tr>' + head.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody></tbody></table></div>', true);
    p.typing = true;
    let list = [], at = 0, seq = 0, timer = 0, fresh = true, want = false;   // fresh: القايمة دي بتاعة المكتوب. want: Enter اتداس قبل النتيجة
    const cap = find.cap || 60;   // الباحث بيطلب cap+1 صف عشان نعرف إن فيه أكتر من اللي بيتعرض
    const input = p.q('#rsFindQ'), body = p.q('tbody');
    const draw = () => {
      body.innerHTML = list.slice(0, cap).map((r, i) => '<tr data-k="' + i + '"' + (i === at ? ' class="on"' : '') + '>' + row(r).map((c) => '<td dir="auto">' + c + '</td>').join('') + '</tr>').join('') +
        (list.length > cap ? '<tr class="sa-more"><td colspan="' + head.length + '" class="ag-muted">' + (find.moreText || 'فيه أصناف تانية: اكتب حروف أكتر من الاسم') + '</td></tr>' : '') ||
        (input.value.trim() ? '<tr><td colspan="' + head.length + '" class="sc-empty">مفيش نتايج</td></tr>' : '');
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const pick = (i) => { const r = list[i]; if (!r) return; close(p); take(r); };
    const run = () => {
      const q = ascii(input.value).trim(), my = ++seq; fresh = false;
      if (!q) { list = []; fresh = true; want = false; draw(); return; }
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

  // ------------------------------------------------------------------ الصنف
  const words = (q) => q.split(/[\s,()*"\\%_]+/).filter(Boolean).slice(0, 6);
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
      (r) => ['<bdi dir="ltr">' + esc(r.id) + '</bdi>', M.pic(r.id) + esc(r.name_en), '<bdi dir="ltr">' + n2(cents(r.public_price)) + '</bdi>',
        '<bdi dir="ltr">' + esc(r.onhand_units == null ? '' : Number(r.onhand_units)) + '</bdi>'], (r) => code(String(r.id)));
    if (q) p.run(q);
    return p;
  }
  function code(text) {
    const q = ascii(text).trim();
    if (!q || st.busy || locked()) return;
    if (!/^\d{1,15}$/.test(q) && !/^[0-9A-Za-z\-]{6,40}$/.test(q)) { openFind(q); return; }   // اسم مش كود ولا باركود: البحث
    st.busy = true;
    say('');
    rpc('pos_item', { q }).then((it) => {
      st.busy = false;
      if (!mine()) return;
      if (!it) { if (/^\d{1,6}$/.test(q)) { say('مفيش صنف بالكود ده', 'ag-err'); home(); } else openFind(q); return; }
      const parts = Number(it.pack_parts) || 1;
      const variable = !!it.variable_price || it.price == null;
      st.cur = { item: Object.assign({}, it, { pack_parts: parts }), step: variable ? 'price' : 'qty', price: variable ? null : Number(it.price), variable };
      render();
      if (!it.active) say('«' + it.name_en + '» متوقف (ملغى) في تعريف الأصناف', 'ag-err');
      else if (variable) say('«' + it.name_en + '» سعره متغيّر: اكتب سعر العلبة');
    }).catch((e) => { st.busy = false; if (e.message !== '401') say(e.message, 'ag-err'); });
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
      variable: c.variable, packs: c.qty || 0, units: parts > 1 ? (c.parts || 0) : 0 });
    st.sel = st.draft.lines.length - 1;
    touched();
    reset('');
  }
  function removeLine() {
    if (locked()) return;
    if (st.sel < 0 || st.sel >= st.draft.lines.length) { say('اختار السطر الأول', 'ag-err'); return; }
    st.draft.lines.splice(st.sel, 1);
    st.sel = Math.min(st.sel, st.draft.lines.length - 1);
    touched();
    reset('');
  }

  // ------------------------------------------------------------------ العميل
  function findCustomers(q) {
    const CUST = 'id,name,phone,legacy_id';
    if (/^\d{1,9}$/.test(q)) return ui.call('/v_customer_pick?select=' + CUST + '&or=' + encodeURIComponent('(legacy_id.eq.' + q + ',id.eq.' + q + ')') + '&limit=5');
    const ws = words(q).slice(0, 5);
    if (!ws.length) return Promise.resolve([]);
    const and = encodeURIComponent('(' + ws.map((x) => 'or(name.ilike.*' + x + '*,phone.ilike.*' + x + '*)').join(',') + ')');
    return ui.call('/v_customer_pick?select=' + CUST + '&active=eq.true&and=' + and + '&order=name.asc&limit=100')
      .then((r) => (r && r.length ? M.nameFirst(q, r, null, 41) : ui.call('/v_customer_pick?select=' + CUST + '&active=eq.true').then((all) => M.soundNames(q, all, (x) => x.name, 12))));
  }
  findCustomers.cap = 40;
  findCustomers.moreText = 'فيه عملاء تانيين: اكتب حروف أكتر من الاسم أو الكود';
  function pickCustomer() {
    if (locked()) return;
    const typed = $q('#rsCust') ? $q('#rsCust').value.trim() : '';
    const p = searchPop('cust', 'اختيار العميل', ['الكود', 'اسم العميل', 'التليفون'], 'الاسم أو الكود', 'قول اسم العميل', findCustomers,
      (r) => ['<bdi dir="ltr">' + esc(r.legacy_id || r.id) + '</bdi>', esc(r.name), '<bdi dir="ltr">' + esc(r.phone || '') + '</bdi>'], (r) => {
        st.draft.cust = { id: r.id, name: r.name };
        st.draft.name = '';
        touched();
        reset('العميل: ' + r.name);
      });
    if (typed && !st.draft.cust) p.run(typed);
  }

  // ------------------------------------------------------------------ بحث (الحجوزات)
  function findReservations() {
    const p = popup('found', 'بحث عن حجز', '<div class="fl-row"><label class="sa-f"><span>من</span><input data-from type="date"></label>' +
      '<label class="sa-f"><span>الى</span><input data-to type="date"></label><label class="sa-f"><span>رقم الحجز أو اسم العميل</span><input data-q type="text" dir="auto" autocomplete="off"></label></div>' +
      '<p class="ag-muted rs-hint">الحجوزات اللي لسه ماتسلّمتش بتظهر دايمًا، واللي اتقفلت حسب التاريخ</p>' +
      '<div class="sa-list aj-pick qt-found"><table><thead><tr><th>رقم الحجز</th><th>التاريخ</th><th>العميل</th><th>أصناف</th><th>الاجمالي</th><th>العربون</th><th>الحالة</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-take>فتح</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    p.typing = true;
    const d = new Date(Date.now() - 90 * 864e5), pad = (n) => (n < 10 ? '0' : '') + n;
    p.q('[data-from]').value = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    p.q('[data-to]').value = today();
    let list = [], at = 0, seq = 0, timer = 0, fresh = true, want = false;
    const body = p.q('tbody');
    const draw = () => {
      body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '" class="rs-' + esc(r.status) + (i === at ? ' on' : '') + '"><td dir="ltr">' + esc(r.no) + '</td><td dir="ltr">' + esc(r.date) + '</td><td dir="auto">' +
        esc(r.customer || '') + '</td><td>' + esc(r.lines) + '</td><td dir="ltr">' + n2(cents(r.total)) + '</td><td dir="ltr">' + n2(cents(r.deposit)) + '</td><td>' +
        esc(STATE[r.status] || r.status) + '</td></tr>').join('') || '<tr><td colspan="7" class="sc-empty">مفيش حجوزات</td></tr>';
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const run = () => {
      const my = ++seq; fresh = false;
      rpc('reservation_list', { p: { from: p.q('[data-from]').value, to: p.q('[data-to]').value, q: ascii(p.q('[data-q]').value).trim() } })
        .then((rows) => { if (my === seq && st.pops.indexOf(p) >= 0) { list = rows || []; at = 0; fresh = true; draw(); if (want) { want = false; if (list.length === 1 && !list.bySound) take(0); } } })
        .catch((e) => { if (e.message !== '401') body.innerHTML = '<tr><td colspan="7" class="ag-err">' + esc(e.message) + '</td></tr>'; });
    };
    const take = (i) => { const r = list[i]; if (!r) return; close(p); load(r.id); };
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
  // الحجز زي ما هو في الدفتر (بأسعاره يوم الحفظ)
  const fromServer = (r) => ({ uuid: uuid(), duuid: uuid(), id: r.id, no: r.no, date: r.date, cust: r.customer_id ? { id: r.customer_id, name: r.customer } : null,
    name: r.customer_id ? '' : (r.customer_name || ''), dep: Number(r.deposit) || 0, note: r.note || '', status: r.status || 'open', saleNo: r.sale_no || '', dirty: false,
    lines: (r.lines || []).map((l) => ({ item_id: l.item_id, name: l.name_en, ar: l.name_ar || '', parts: Number(l.pack_parts) || 1, unit: l.unit_name || '',
      price: Number(l.price), variable: !!l.variable, packs: Number(l.packs) || 0, units: Number(l.units) || 0 })) });
  function load(id, msg, kind) {
    const go = () => {
      st.busy = true;
      rpc('reservation_get', { p_id: id }).then((r) => {
        st.busy = false;
        if (!mine()) return;
        st.draft = fromServer(r);
        st.sel = -1;
        keep();
        reset(msg || ('حجز ' + r.no + ': ' + (r.status === 'open' ? 'تقدر تعدّله أو تسلّمه أو تطبعه' : STATE[r.status] + (r.sale_no ? ' في فاتورة ' + r.sale_no : ''))), kind || 'ag-ok');
      }).catch((e) => { st.busy = false; if (e.message !== '401') say(e.message, 'ag-err'); });
    };
    if (!msg && st.draft.lines.length && !locked() && (st.draft.dirty || !st.draft.id)) { ask('الغاء الحجز اللي على الشاشة وعدم حفظه؟', go); return; }
    go();
  }

  // ------------------------------------------------------------------ الحفظ والتسليم والإلغاء والطباعة
  // سطر لسه بيتكتب (الكمية أو الصلاحية): الحفظ كان بيعدّي من غيره ومحدش ياخد باله
  const half = () => { if (!st.cur || !st.cur.step) return false; say('كمّل السطر اللي بتكتبه (Enter)، أو امسحه بـEsc', 'ag-err'); home(); return true; };
  function save(after) {
    if (st.busy || locked() || half()) return;
    const d = st.draft;
    if (!d.lines.length) { say('مفيش أصناف في الحجز', 'ag-err'); home(); return; }
    if (!custName().trim()) { say('اكتب اسم العميل', 'ag-err'); const c = $q('#rsCust'); if (c) c.focus(); return; }
    if (st.badDep) { st.badDep = false; say('العربون اللي اتكتب مش رقم: راجعه (دلوقتي ' + n2(depC()) + ') واحفظ', 'ag-err'); const b = $q('#rsDep'); if (b) b.focus(); return; }
    if (depC() > subC()) { say('مبلغ الحجز أكبر من اجمالى الاصناف', 'ag-err'); return; }
    if (d.id && !d.dirty) { if (after) after(); else say('الحجز ' + d.no + ' متحفظ ومفيهوش تعديل', 'ag-ok'); return; }
    st.busy = true;
    say('بيتحفظ…');
    const p = { id: d.id, client_uuid: d.uuid, date: d.date || today(), customer_id: d.cust ? d.cust.id : null, customer_name: d.cust ? '' : (d.name || ''),
      deposit: Number(n2(depC())), note: d.note || '',
      lines: d.lines.map((l) => ({ item_id: l.item_id, packs: l.packs || 0, units: l.units || 0, price: l.variable ? l.price : null })) };
    rpc('save_reservation', { p }).then((r) => rpc('reservation_get', { p_id: r.id }).then((x) => {
      st.busy = false;
      st.draft = fromServer(x);
      keep();
      if (!mine()) return;
      reset('اتحفظ الحجز ' + r.no + ' — العربون ' + n2(cents(x.deposit)) + ' والباقي ' + n2(cents(x.total) - cents(x.deposit)) + (r.repeat ? ' (كان متحفظ قبل كده)' : ''), 'ag-ok');
      if (after) after();
    })).catch((e) => { st.busy = false; if (e.message !== '401' && mine()) { say('ماتحفظش: ' + e.message, 'ag-err'); home(); } });
  }
  function deliver() {
    if (st.busy || locked() || half()) return;
    const d = st.draft;
    if (!d.lines.length) { say('مفيش أصناف في الحجز', 'ag-err'); return; }
    // المبلغ من الدفتر: نفس اللي هيتحسب وقت التسليم (سعر النهارده وعرض الصنف وضريبته)، مش مجموع الأصناف المكتوبة على الشاشة
    const go = () => {
      st.busy = true;
      say('بيتحسب…');
      rpc('reservation_get', { p_id: st.draft.id }).then((g) => { st.busy = false; if (mine()) { say(''); sure(g); } })
        .catch((e) => { st.busy = false; if (e.message !== '401' && mine()) { say('ماتسلّمش: ' + e.message, 'ag-err'); home(); } });
    };
    const sure = (g) => {
      if (g.due == null) { say('ماتسلّمش: صنف في الحجز مالوش سعر: اكتب سعره في كارت الصنف', 'ag-err'); home(); return; }
      const due = cents(g.due), left = due - depC();
      ask('تسليم الحجز ' + st.draft.no + ' للعميل؟ هتتعمل فاتورة بيع بالأصناف بسعر النهارده: ' + n2(due) +
        (due !== subC() ? ' (كان ' + n2(subC()) + ' وقت الحجز)' : '') + '، والعربون (' + n2(depC()) + ') بيتخصم منها: ' +
        (left >= 0 ? 'تحصّل منه ' + n2(left) : 'ترجّعله ' + n2(-left)) + '.', () => {
        st.busy = true;
        say('بيتسلّم…');
        const id = st.draft.id;
        rpc('deliver_reservation', { p: { id, client_uuid: st.draft.duuid } }).then((r) => {
          st.busy = false;
          if (!mine()) return;
          const c = cents(r.collect);
          load(id, 'اتسلّم الحجز في فاتورة ' + r.sale_no + ' — ' + (c >= 0 ? 'حصّل من العميل ' + n2(c) : 'رجّع للعميل ' + n2(-c)) + ' (الفاتورة ' + n2(cents(r.total)) + ' والعربون ' + n2(cents(r.deposit)) + ')', 'ag-ok');
        }).catch((e) => { st.busy = false; if (e.message !== '401' && mine()) { say('ماتسلّمش: ' + e.message, 'ag-err'); home(); } });
      }, null, true);
    };
    // لازم يتحفظ الأول (بآخر تعديل)
    if (!d.id || d.dirty) save(go); else go();
  }
  function cancelRes() {
    if (st.busy || locked()) return;
    const d = st.draft;
    if (!d.id) { askNew(); return; }
    if (!/^(owner|manager|pharmacist)$/.test(role())) { say('إلغاء الحجز للمالك والمدير والصيدلي', 'ag-err'); return; }
    ask('إلغاء الحجز ' + d.no + '؟' + (depC() ? ' العربون (' + n2(depC()) + ') بيرجع للعميل من الدرج.' : ''), () => {
      st.busy = true;
      rpc('cancel_reservation', { p: { id: d.id } }).then((r) => {
        st.busy = false;
        if (!mine()) return;
        load(d.id, 'اتلغى الحجز ' + r.no + (cents(r.refund) ? ' — رجّع للعميل ' + n2(cents(r.refund)) : ''), 'ag-ok');
      }).catch((e) => { st.busy = false; if (e.message !== '401' && mine()) say('مااتلغاش: ' + e.message, 'ag-err'); });
    });
  }
  // «طباعة» = إيصال الحجز زي فارما فلاي (PreOrderReceipt، ورق 80 مم): رقم الحجز واسم العميل والأصناف ومبلغ الحجز والباقي.
  // الحجز لازم يتحفظ الأول عشان الإيصال يطلع برقمه
  function print() {
    const d = st.draft;
    if (!d.lines.length) { say('مفيش أصناف تطبعها', 'ag-err'); return; }
    if (!d.no || d.dirty) { say('احفظ الحجز الأول عشان الإيصال يطلع برقمه', 'ag-err'); return; }
    const sub = subC();
    const r = { kind: 'reservation', no: d.no, at: new Date().toISOString(), cust: { name: custName() },
      lines: d.lines.map((l) => ({ name: l.name, price: cents(l.price), packs: l.packs || 0, units: l.units || 0, unit: l.unit, total: lineCents(l) })),
      gross: sub, total: sub, paid: depC(), seller: (ui.session && ui.session.name) || '' };
    rpc('receipt_info', {}).then((info) => {
      if (!window.AgzaReceipt) return;
      window.AgzaReceipt.print(r, Object.assign({}, info || {}, { copies: 1 }), () => { if (st) home(); });
      say('اتبعت إيصال الحجز ' + d.no + ' للطابعة', 'ag-ok');
    }).catch((e) => say(e.message, 'ag-err'));
  }  function startNew() { st.draft = fresh(); st.sel = -1; keep(); reset('اكتب اسم العميل، وبعدين كود الصنف أو اسمه وEnter'); }
  function askNew() {
    if (st.draft.lines.length && !locked() && (st.draft.dirty || !st.draft.id)) { ask('الغاء الحجز الحالي وعدم حفظه؟', startNew); return; }
    startNew();
  }
  // أول «خروج» بيلغي الحجز اللي على الشاشة (ويسأل عن الحفظ لو فيه حاجة ماتحفظتش)، والتاني بيقفل (زي فارما فلاي)
  function exit() {
    const d = st.draft;
    if (!locked() && d.lines.length && (d.dirty || !d.id)) {
      if (half()) return;
      ask('حفظ الحجز ده؟', () => save(startNew), () => ask('الغاء المدخلات وعدم حفظها؟', startNew), true);
      return;
    }
    if (d.lines.length || d.id || custName() || d.note) { startNew(); return; }
    ui.closeWindow();
  }

  // ------------------------------------------------------------------ الفتح والكيبورد
  function open(u) {
    ui = u;
    st = { draft: null, sel: -1, cur: null, pops: [], busy: false, user: (u.session && u.session.username) || '', pharmacy: '' };
    if (!/^(owner|manager|pharmacist|cashier)$/.test(role())) {
      u.openWindow('استمارة حجز بضائع', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للي بيبيع</p><p>دورك (' + u.esc(u.roleName(role())) + ') مايفتحهاش.</p></div>', 'reserve-denied');
      return;
    }
    st.draft = loadDraft();
    u.openWindow('استمارة حجز بضائع', html(), 'reserve');
    const body = u.body();
    body.addEventListener('click', (e) => {
      if (e.target.closest('.sa-shade')) return;
      const b = e.target.closest('[data-act]');
      if (b) {
        if (b.disabled) return;
        const a = b.getAttribute('data-act');
        if (a === 'exit') exit(); else if (a === 'new') askNew(); else if (a === 'find') findReservations(); else if (a === 'print') print();
        else if (a === 'del') removeLine(); else if (a === 'save') save(); else if (a === 'cust') pickCustomer();
        else if (a === 'deliver') deliver(); else if (a === 'cancel') cancelRes();
        return;
      }
      if (e.target.closest('[data-say]')) { M.say(openFind().q('[data-voice]')); return; }
      const tr = e.target.closest('tr[data-i]');
      if (tr) { st.sel = Number(tr.getAttribute('data-i')); body.querySelectorAll('tr[data-i]').forEach((x) => x.classList.toggle('on', x === tr)); }
    });
    body.addEventListener('input', (e) => {
      const t = e.target, d = st.draft;
      if (locked()) return;
      if (t.id === 'rsNote') { d.note = t.value.slice(0, 300); touched(); }
      else if (t.id === 'rsDate') { d.date = t.value || today(); touched(); }
      else if (t.id === 'rsCust') { d.cust = null; d.name = t.value.slice(0, 80); t.classList.remove('qt-card'); touched(); }
      else if (t.id === 'rsDep') {
        const v = amount(t.value);
        st.badDep = v < 0;
        if (v < 0) { say('مبلغ الحجز رقم', 'ag-err'); return; }
        d.dep = v; touched();
        sums();
        say(depC() > subC() ? 'مبلغ الحجز أكبر من اجمالى الاصناف' : '', depC() > subC() ? 'ag-err' : '');
      }
    });
    body.addEventListener('focusin', (e) => { if (e.target.id === 'rsDep') e.target.select(); });
    body.addEventListener('focusout', (e) => { if (e.target.id === 'rsDep') e.target.value = n2(depC()); });
    render();
    const d = st.draft;
    say(d.id && d.status !== 'open' ? 'حجز ' + d.no + ': ' + STATE[d.status]
      : d.lines.length ? (d.id ? 'حجز ' + d.no + (d.dirty ? ': فيه تعديل لسه ماتحفظش' : '') : 'فيه ' + d.lines.length + ' صنف في حجز لسه ماتحفظش')
      : 'اكتب اسم العميل، وبعدين كود الصنف أو اسمه وEnter');
    ui.call('/settings?select=pharmacy_name').then((r) => { if (r && r[0]) st.pharmacy = r[0].pharmacy_name || ''; }).catch(() => { /* اسم الصيدلية مش ضروري */ });
  }
  window.AgzaScreens.reserve = open;

  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { top.esc(); stop(); } else if (top.key && top.key(e)) stop(); else if (top.typing) e.stopImmediatePropagation(); else if (e.key !== 'Tab') stop();
      return;
    }
    const a = document.activeElement;
    if (e.key === 'F2') { const d = $q('#rsDep'); if (d && !d.disabled) { d.focus(); d.select(); } stop(); return; }
    if (a && (a.id === 'rsNote' || a.id === 'rsCust' || a.id === 'rsDep' || a.id === 'rsDate')) {
      if (e.key === 'Escape' || e.key === 'Enter') {
        if (a.id === 'rsDep') { a.value = n2(depC()); sums(); }
        if (a.id === 'rsCust' && e.key === 'Enter' && a.value.trim() === '..') { a.value = ''; st.draft.name = ''; pickCustomer(); stop(); return; }
        home(); stop();
      } else e.stopImmediatePropagation();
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
})();
