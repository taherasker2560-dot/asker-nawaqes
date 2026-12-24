/* أجزا (2026-12-09): «عرض أسعار» (قايمة مبيعات): نسخة من شاشة فارما فلاي. فوق: رقم العرض · تاريخ العرض · اسم العميل («..» = كارت
   عميل، أو الاسم يتكتب). السطور زي البيع: «م | الكود* | اسم الصنف | الكمية | أجزاء | سعر البيع | المجموع»: الكود أو الباركود + Enter
   (الاسم + Enter أو 🎤 = بحث) ← الكمية ← الأجزاء. تحت: الاجمالي · الخصم (F2) · الاجمالي النهائي، وملاحظات. جديد / بحث / طباعة / حفظ / خروج.
   العرض ورقة للعميل بس: مابيحرّكش رصيد ولا فلوس. المسودة بتفضل لو الشباك اتقفل (localStorage). «بحث» بيفتح عرض قديم يتطبع أو يتعدّل.
   القيمة بنفس حساب البيع (ph.line_value). الدفتر: ph.save_quote / quote_list / quote_get، والصنف من ph.pos_item (زي البيع).
   12-09: «هل تود طباعة عرض السعر؟» بعد الحفظ، و«تحويل الى فاتورة بيع» (window.AgzaSaleFrom ← sales.js). */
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
  const discC = () => cents(st.draft.disc);
  const today = () => { const d = new Date(), p = (n) => (n < 10 ? '0' : '') + n; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  const uuid = () => {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const r = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
    r[6] = (r[6] & 15) | 64; r[8] = (r[8] & 63) | 128;
    const h = r.map((b) => (b + 256).toString(16).slice(1)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  const role = () => (ui && ui.session && ui.session.role) || '';
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'quotes'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#qtMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const lsKey = () => 'agza.quote.' + st.user;
  const keep = () => { try { localStorage.setItem(lsKey(), JSON.stringify(st.draft)); } catch (e) { /* مفيش تخزين */ } };
  const fresh = () => ({ uuid: uuid(), id: null, no: '', date: today(), cust: null, name: '', disc: 0, note: '', lines: [], dirty: false });
  function loadDraft() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) { d = null; }
    return d && d.uuid && Array.isArray(d.lines) ? d : fresh();
  }
  // أي تغيير: رقم حفظ جديد (اللي اتحفظ قبل كده مايترجعش بالغلط)
  function touched() { st.draft.uuid = uuid(); st.draft.dirty = true; keep(); }
  const custName = () => (st.draft.cust ? st.draft.cust.name : st.draft.name || '');

  // ------------------------------------------------------------------ الشاشة
  function html() {
    return '<div class="sa qt">' +
      '<div class="qt-top">' +
        '<label class="sa-f qt-no"><span>رقم العرض</span><output data-s="no" dir="ltr"></output></label>' +
        '<label class="sa-f qt-date"><span>تاريخ العرض</span><input id="qtDate" type="date"></label>' +
        '<label class="sa-f qt-cust"><span>اسم العميل</span><span class="tr-pick"><input id="qtCust" type="text" dir="auto" maxlength="80" autocomplete="off" placeholder="اكتب الاسم، أو .. لكارت عميل">' +
          '<button type="button" class="it-btn it-soft" data-act="cust" aria-label="اختار كارت عميل">..</button></span></label>' +
      '</div>' +
      '<div class="sa-grid qt-grid"><table><thead><tr><th class="qt-n">م</th><th class="qt-code">الكود*</th><th>اسم الصنف</th><th class="qt-q">الكمية</th>' +
        '<th class="qt-q">أجزاء</th><th class="qt-p">سعر البيع</th><th class="qt-p">المجموع</th></tr></thead><tbody class="sa-rows"></tbody></table></div>' +
      '<div class="qt-foot">' +
        '<label class="sa-f qt-note"><span>ملاحظات</span><span class="mic-row"><input id="qtNote" type="text" dir="auto" maxlength="300" autocomplete="off">' +
          M.mic('#qtNote', 'قول الملاحظة') + '</span></label>' +
        '<div class="qt-sums">' +
          '<div><span>الاجمالي</span><b data-s="sub" dir="ltr">0.00</b></div>' +
          '<label class="qt-disc"><span>الخصم <kbd>F2</kbd></span><input id="qtDisc" type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="0"></label>' +
          '<div class="qt-final"><span>الاجمالي النهائي</span><b data-s="total" dir="ltr">0.00</b></div>' +
        '</div>' +
      '</div>' +
      '<p id="qtMsg" class="sa-msg" role="status"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn" data-act="exit">خروج</button><button type="button" class="it-btn" data-act="new">جديد</button>' +
        '<button type="button" class="it-btn" data-act="find">بحث</button><button type="button" class="it-btn" data-act="print">طباعة</button>' +
        '<button type="button" class="it-btn it-soft" data-act="tosale">تحويل الى فاتورة بيع</button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="del">حذف السطر <kbd>[Del]</kbd></button>' +
        '<button type="button" class="it-btn" data-act="save">حفظ</button></div>' +
      '<div class="tr-sheet qt-sheet"></div><div class="sa-pops"></div></div>';
  }
  const cells = (v) => v.map((c, i) => '<td' + (i === 1 || i >= 3 ? ' dir="ltr"' : ' dir="auto"') + ' data-c="' + i + '">' + c + '</td>').join('');
  function render() {
    const body = $q('.sa-rows');
    if (!body) return;
    const d = st.draft;
    const set = (k, v) => { const e = $q('[data-s="' + k + '"]'); if (e) e.textContent = v; };
    set('no', d.no ? d.no + (d.dirty ? ' (اتعدّل)' : '') : 'جديد');
    const date = $q('#qtDate'), cust = $q('#qtCust'), note = $q('#qtNote'), disc = $q('#qtDisc');
    if (date && document.activeElement !== date) date.value = d.date || today();
    if (cust && document.activeElement !== cust) cust.value = custName();
    if (cust) cust.classList.toggle('qt-card', !!d.cust);
    if (note && document.activeElement !== note) note.value = d.note || '';
    if (disc && document.activeElement !== disc) disc.value = n2(discC());
    const rows = d.lines.map((l, i) => '<tr data-i="' + i + '"' + (i === st.sel ? ' class="on"' : '') + '>' +
      cells([i + 1, l.item_id, M.pic(l.item_id) + esc(l.name), l.packs || 0, l.parts > 1 ? (l.units || 0) : 0, n2(cents(l.price)), n2(lineCents(l))]) + '</tr>');
    const c = st.cur, n = d.lines.length + 1;
    let entry;
    if (!c || !c.step) {
      entry = cells([n, '<input class="aj-in" data-step="code" autocomplete="off" dir="ltr" aria-label="كود الصنف" placeholder="الكود أو الاسم">',
        '<button type="button" class="it-btn it-soft aj-say" data-say="item">🎤 قول اسم الصنف</button>', '', '', '', '']);
    } else {
      const parts = c.item.pack_parts;
      const box = (step, value, label) => (c.step === step ? '<input class="aj-in" data-step="' + step + '" autocomplete="off" inputmode="decimal" dir="ltr" aria-label="' + label + '" value="' + esc(value) + '">' : esc(value));
      entry = cells([n, c.item.id, M.pic(c.item.id) + esc(c.item.name_en), box('qty', c.qty == null ? '' : c.qty, 'الكمية'),
        parts > 1 ? box('parts', c.parts == null ? '' : c.parts, 'أجزاء') : '', c.step === 'price' ? box('price', c.price == null ? '' : c.price, 'سعر البيع') : n2(cents(c.price)), '']);
    }
    body.innerHTML = rows.join('') + '<tr class="sa-entry">' + entry + '</tr>';
    const sub = subC(), dc = discC();
    set('sub', n2(sub));
    set('total', n2(sub - dc));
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
  // قايمة بتتملي من البحث وهو بيكتب: الأسهم وEnter والدوسة
  function searchPop(name, title, head, label, voice, find, row, take) {
    const p = popup(name, title, '<div class="sa-line"><label for="qtFindQ">' + label + '</label><input id="qtFindQ" type="text" dir="auto" autocomplete="off" spellcheck="false">' +
      M.mic('#qtFindQ', voice) + '</div><div class="sa-list aj-pick"><table><thead><tr>' + head.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody></tbody></table></div>', true);
    p.typing = true;
    let list = [], at = 0, seq = 0, timer = 0, fresh = true, want = false;   // fresh: القايمة دي بتاعة المكتوب. want: Enter اتداس قبل النتيجة
    const cap = find.cap || 60;   // الباحث بيطلب cap+1 صف عشان نعرف إن فيه أكتر من اللي بيتعرض
    const input = p.q('#qtFindQ'), body = p.q('tbody');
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
    const p = searchPop('find', 'بحث عن صنف', ['الكود', 'اسم الصنف', 'سعر البيع'], 'الاسم', 'قول اسم الصنف', findItems,
      (r) => ['<bdi dir="ltr">' + esc(r.id) + '</bdi>', M.pic(r.id) + esc(r.name_en), '<bdi dir="ltr">' + n2(cents(r.public_price)) + '</bdi>'], (r) => code(String(r.id)));
    if (q) p.run(q);
    return p;
  }
  function code(text) {
    const q = ascii(text).trim();
    if (!q || st.busy) return;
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
    const typed = $q('#qtCust') ? $q('#qtCust').value.trim() : '';
    const p = searchPop('cust', 'اختيار العميل', ['الكود', 'اسم العميل', 'التليفون'], 'الاسم أو الكود', 'قول اسم العميل', findCustomers,
      (r) => ['<bdi dir="ltr">' + esc(r.legacy_id || r.id) + '</bdi>', esc(r.name), '<bdi dir="ltr">' + esc(r.phone || '') + '</bdi>'], (r) => {
        st.draft.cust = { id: r.id, name: r.name };
        st.draft.name = '';
        touched();
        reset('العميل: ' + r.name);
      });
    if (typed && !st.draft.cust) p.run(typed);
  }

  // ------------------------------------------------------------------ بحث (العروض القديمة)
  function findQuotes() {
    const p = popup('quotes', 'بحث عن عرض أسعار', '<div class="fl-row"><label class="sa-f"><span>من</span><input data-from type="date"></label>' +
      '<label class="sa-f"><span>الى</span><input data-to type="date"></label><label class="sa-f"><span>رقم العرض أو اسم العميل</span><input data-q type="text" dir="auto" autocomplete="off"></label></div>' +
      '<div class="sa-list aj-pick qt-found"><table><thead><tr><th>رقم العرض</th><th>التاريخ</th><th>العميل</th><th>أصناف</th><th>الاجمالي</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-take>فتح</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    p.typing = true;
    const d = new Date(Date.now() - 90 * 864e5), pad = (n) => (n < 10 ? '0' : '') + n;
    p.q('[data-from]').value = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    p.q('[data-to]').value = today();
    let list = [], at = 0, seq = 0, timer = 0, fresh = true, want = false;
    const body = p.q('tbody');
    const draw = () => {
      body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '"' + (i === at ? ' class="on"' : '') + '><td dir="ltr">' + esc(r.no) + '</td><td dir="ltr">' + esc(r.date) + '</td><td dir="auto">' +
        esc(r.customer || '') + '</td><td>' + esc(r.lines) + '</td><td dir="ltr">' + n2(cents(r.total)) + '</td></tr>').join('') || '<tr><td colspan="5" class="sc-empty">مفيش عروض</td></tr>';
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const run = () => {
      const my = ++seq; fresh = false;
      rpc('quote_list', { p: { from: p.q('[data-from]').value, to: p.q('[data-to]').value, q: ascii(p.q('[data-q]').value).trim() } })
        .then((rows) => { if (my === seq && st.pops.indexOf(p) >= 0) { list = rows || []; at = 0; fresh = true; draw(); if (want) { want = false; if (list.length === 1 && !list.bySound) take(0); } } })
        .catch((e) => { if (e.message !== '401') body.innerHTML = '<tr><td colspan="5" class="ag-err">' + esc(e.message) + '</td></tr>'; });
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
  // العرض زي ما هو في الدفتر (بأسعاره يوم الحفظ)
  const fromServer = (q) => ({ uuid: uuid(), id: q.id, no: q.no, date: q.date, cust: q.customer_id ? { id: q.customer_id, name: q.customer, address: q.address || '' } : null,
    name: q.customer_id ? '' : (q.customer_name || ''), disc: Number(q.discount) || 0, note: q.note || '', dirty: false,
    lines: (q.lines || []).map((l) => ({ item_id: l.item_id, name: l.name_en, ar: l.name_ar || '', parts: Number(l.pack_parts) || 1, unit: l.unit_name || '',
      price: Number(l.price), variable: !!l.variable, packs: Number(l.packs) || 0, units: Number(l.units) || 0 })) });
  function load(id) {
    const go = () => {
      st.busy = true;
      rpc('quote_get', { p_id: id }).then((q) => {
        st.busy = false;
        if (!mine()) return;
        st.draft = fromServer(q);
        st.sel = -1;
        keep();
        reset('عرض ' + q.no + ': تقدر تطبعه أو تعدّله وتحفظ', 'ag-ok');
      }).catch((e) => { st.busy = false; if (e.message !== '401') say(e.message, 'ag-err'); });
    };
    if (st.draft.lines.length && (st.draft.dirty || !st.draft.id)) { ask('الغاء العرض اللي على الشاشة وعدم حفظه؟', go); return; }
    go();
  }

  // ------------------------------------------------------------------ الحفظ والطباعة والخروج
  // سطر لسه بيتكتب (الكمية أو الصلاحية): الحفظ كان بيعدّي من غيره ومحدش ياخد باله
  const half = () => { if (!st.cur || !st.cur.step) return false; say('كمّل السطر اللي بتكتبه (Enter)، أو امسحه بـEsc', 'ag-err'); home(); return true; };
  function save(after) {
    if (st.busy || half()) return;
    const d = st.draft;
    if (!d.lines.length) { say('مفيش أصناف في العرض', 'ag-err'); home(); return; }
    if (discC() > subC()) { say('الخصم أكبر من الاجمالي', 'ag-err'); return; }
    if (d.id && !d.dirty) { say('العرض ' + d.no + ' متحفظ ومفيهوش تعديل', 'ag-ok'); if (after) after(); return; }
    st.busy = true;
    say('بيتحفظ…');
    const p = { id: d.id, client_uuid: d.uuid, date: d.date || today(), customer_id: d.cust ? d.cust.id : null, customer_name: d.cust ? '' : (d.name || ''),
      discount: Number(n2(discC())), note: d.note || '',
      lines: d.lines.map((l) => ({ item_id: l.item_id, packs: l.packs || 0, units: l.units || 0, price: l.variable ? l.price : null })) };
    // بعد الحفظ: العرض من الدفتر نفسه (السعر اللي اتحفظ بيه، لو سعر صنف اتغيّر من ساعة ما اتكتب)
    rpc('save_quote', { p }).then((r) => rpc('quote_get', { p_id: r.id }).then((q) => {
      st.busy = false;
      st.draft = fromServer(q);
      keep();
      if (!mine()) return;
      reset('اتحفظ العرض ' + r.no + ' — الاجمالي النهائي ' + n2(cents(q.total)) + (r.repeat ? ' (كان متحفظ قبل كده)' : ''), 'ag-ok');
      // زي فارما فلاي: بعد «حفظ» بيسأل عن الطباعة (Enter = نعم)
      if (after) after(); else ask('هل تود طباعة عرض السعر؟', print, null, true);
    })).catch((e) => { st.busy = false; if (e.message !== '401' && mine()) { say('ماتحفظش: ' + e.message, 'ag-err'); home(); } });
  }
  function print() {
    const d = st.draft;
    if (!d.lines.length) { say('مفيش أصناف تطبعها', 'ag-err'); return; }
    const sub = subC(), dc = discC();
    const qty = (l) => (l.packs || 0) + (l.parts > 1 && l.units ? ' و' + l.units + ' ' + (l.unit || 'جزء') : '');
    const sheet = $q('.qt-sheet');
    sheet.innerHTML = (st.pharmacy ? '<p class="qt-ph">' + esc(st.pharmacy) + '</p>' : '') + '<h2>عرض أسعار' + (d.no ? ' رقم ' + esc(d.no) : '') + '</h2>' +
      '<p>التاريخ: <bdi dir="ltr">' + esc(d.date || today()) + '</bdi>' + (custName() ? ' — السيد/ ' + esc(custName()) : '') + (d.no && !d.dirty ? '' : ' — لسه ماتحفظش') + '</p>' +
      (d.cust && d.cust.address ? '<p>العنوان: ' + esc(d.cust.address) + '</p>' : '') +
      '<table><thead><tr><th>م</th><th>الصنف</th><th>الكمية</th><th>سعر البيع</th><th>المجموع</th></tr></thead><tbody>' +
      d.lines.map((l, i) => '<tr><td>' + (i + 1) + '</td><td dir="ltr">' + esc(l.name) + '</td><td>' + esc(qty(l)) + '</td><td dir="ltr">' + n2(cents(l.price)) + '</td><td dir="ltr">' +
        n2(lineCents(l)) + '</td></tr>').join('') + '</tbody></table>' +
      '<p class="qt-tot">الاجمالي: <b dir="ltr">' + n2(sub) + '</b>' + (dc ? ' — الخصم: <b dir="ltr">' + n2(dc) + '</b>' : '') + ' — الاجمالي النهائي: <b dir="ltr">' + n2(sub - dc) + '</b></p>' +
      (window.AgzaLabels && window.AgzaLabels.words && sub - dc > 0 ? '<p class="qt-words">' + esc(window.AgzaLabels.words((sub - dc) / 100)) + '</p>' : '') +
      (d.note ? '<p>ملاحظات: ' + esc(d.note) + '</p>' : '') + '<p class="ag-muted">الأسعار حسب يوم العرض</p>';
    document.body.classList.add('cd-printing');
    sheet.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); sheet.classList.remove('cd-print'); }
  }
  // «تحويل الى فاتورة بيع» (زي فارما فلاي «انهاء العملية وتحويلها الى مبيعات»): العرض بيتحفظ الأول، وأصنافه بكمياتها بتنزل فاتورة بيع
  // جديدة في «تسجيل مبيعات» (بأسعار النهارده، والسعر المتغيّر بسعر العرض). الشاشة هنا بتفضى للعرض اللي بعده
  function toSale() {
    if (!st.draft.lines.length) { say('مفيش أصناف تتحوّل لفاتورة بيع', 'ag-err'); home(); return; }
    ask('انهاء العملية وتحويلها الى مبيعات؟', () => save(() => {
      const x = st.draft;
      const hand = { from: 'عرض أسعار رقم ' + x.no, note: 'عرض أسعار رقم ' + x.no + (custName() ? ' — ' + custName() : ''), disc: Number(x.disc) || 0,
        lines: x.lines.map((l) => ({ id: l.item_id, packs: l.packs || 0, units: l.units || 0, price: l.variable ? l.price : null })) };
      startNew();
      window.AgzaSaleFrom = hand;
      if (!ui.go || !ui.go('ctrl+s')) { window.AgzaSaleFrom = null; say('غير مسموح لك اجراء مبيعات: العرض ' + hand.from.replace('عرض أسعار رقم ', '') + ' متحفظ', 'ag-err'); }
    }), null, true);
  }
  function startNew() { st.draft = fresh(); st.sel = -1; keep(); reset('اكتب كود الصنف أو اسمه، وEnter'); }
  function askNew() {
    if (st.draft.lines.length && (st.draft.dirty || !st.draft.id)) { ask('الغاء العرض الحالي وعدم حفظه؟', startNew); return; }
    startNew();
  }
  // أول «خروج» بيلغي العرض اللي على الشاشة (ويسأل عن الحفظ لو فيه حاجة ماتحفظتش)، والتاني بيقفل (زي فارما فلاي)
  function exit() {
    const d = st.draft;
    if (d.lines.length && (d.dirty || !d.id)) {
      if (half()) return;
      ask('حفظ عرض الأسعار ده؟', () => save(startNew), () => ask('الغاء المدخلات وعدم حفظها؟', startNew), true);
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
      u.openWindow('عرض أسعار', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للي بيبيع</p><p>دورك (' + u.esc(u.roleName(role())) + ') مايفتحهاش.</p></div>', 'quotes-denied');
      return;
    }
    st.draft = loadDraft();
    u.openWindow('عرض أسعار', html(), 'quotes');
    const body = u.body();
    body.addEventListener('click', (e) => {
      if (e.target.closest('.sa-shade')) return;
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') exit(); else if (a === 'new') askNew(); else if (a === 'find') findQuotes(); else if (a === 'print') print();
        else if (a === 'del') removeLine(); else if (a === 'save') save(); else if (a === 'cust') pickCustomer(); else if (a === 'tosale') toSale();
        return;
      }
      if (e.target.closest('[data-say]')) { M.say(openFind().q('[data-voice]')); return; }
      const tr = e.target.closest('tr[data-i]');
      if (tr) { st.sel = Number(tr.getAttribute('data-i')); body.querySelectorAll('tr[data-i]').forEach((x) => x.classList.toggle('on', x === tr)); }
    });
    body.addEventListener('input', (e) => {
      const t = e.target, d = st.draft;
      if (t.id === 'qtNote') { d.note = t.value.slice(0, 300); touched(); }
      else if (t.id === 'qtDate') { d.date = t.value || today(); touched(); }
      else if (t.id === 'qtCust') { d.cust = null; d.name = t.value.slice(0, 80); t.classList.remove('qt-card'); touched(); }
      else if (t.id === 'qtDisc') {
        const v = amount(t.value);
        if (v < 0) { say('الخصم رقم', 'ag-err'); return; }
        d.disc = v; touched();
        const set = (k, x) => { const el = $q('[data-s="' + k + '"]'); if (el) el.textContent = x; };
        set('total', n2(subC() - discC()));
        say(discC() > subC() ? 'الخصم أكبر من الاجمالي' : '', discC() > subC() ? 'ag-err' : '');
      }
    });
    body.addEventListener('focusin', (e) => { if (e.target.id === 'qtDisc') e.target.select(); });
    body.addEventListener('focusout', (e) => { if (e.target.id === 'qtDisc') e.target.value = n2(discC()); });
    render();
    const d = st.draft;
    say(d.lines.length ? (d.id ? 'عرض ' + d.no + (d.dirty ? ': فيه تعديل لسه ماتحفظش' : '') : 'فيه ' + d.lines.length + ' صنف في عرض لسه ماتحفظش') : 'اكتب كود الصنف أو اسمه، وEnter');
    ui.call('/settings?select=pharmacy_name').then((r) => { if (r && r[0]) st.pharmacy = r[0].pharmacy_name || ''; }).catch(() => { /* اسم الصيدلية مش ضروري */ });
  }
  window.AgzaScreens.quotes = open;

  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { top.esc(); stop(); } else if (top.key && top.key(e)) stop(); else if (top.typing) e.stopImmediatePropagation(); else if (e.key !== 'Tab') stop();
      return;
    }
    const a = document.activeElement;
    if (e.key === 'F2') { const d = $q('#qtDisc'); if (d) { d.focus(); d.select(); } stop(); return; }
    if (a && (a.id === 'qtNote' || a.id === 'qtCust' || a.id === 'qtDisc' || a.id === 'qtDate')) {
      if (e.key === 'Escape' || e.key === 'Enter') { if (a.id === 'qtDisc') { a.value = n2(discC()); render(); } home(); stop(); } else e.stopImmediatePropagation();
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
