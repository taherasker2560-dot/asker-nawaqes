/* أجزا، المرحلة 3 (2026-12-07): «تعديل المخزون» (Ctrl+B): نسخة من شاشة فارما فلاي.
   السطر: كود الصنف أو باركوده ← Enter ← «اختيار العملية» (خصم / اضافة / تصفير / خصم تحت بند هادر) ← في الخصم «اختيار تاريخ الصلاحية»
   من اللي عليه رصيد ← الكمية ← الأجزاء ← في الإضافة الصلاحية MMYYYY. فوق: اسم الصنف، الكمية، له تاريخ، الاجزاء.
   «خروج» (أو Esc) ← «حفظ هذه التعديلات على المخزون؟» ← «لا» ← «الغاء المدخلات وعدم حفظها؟». السطور بتفضل لو الشباك اتقفل (localStorage).
   فوق كمان «المخزن» زي فارما فلاي: «المخزن الافتراضى - …» وزرار «..» يختار مخزن تاني (لما مفيش سطور ماتحفظتش).
   «تعديلات تحتاج موافقة المشرف» زي فارما فلاي (PendingItemsWork «تعديلات للأصناف تحتاج لموافقة مشرف»): جرد الصيدلي والكاشير لما «جرد مؤجل»
   مفتوح، بمربعات + الكل / لا شئ / حذف / حفظ / خروج؛ «حفظ» بيحط المعدود + اللي اتحرك بعد الجرد. للمالك والمدير.
   الدفتر: ph.store_list / ph.adjust_item(q, p_store) / ph.save_stock_adjust (location_id) / count_access / pending_counts_list / pending_count_approve / pending_count_delete. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia;   // 🎤 وصور الأصناف (media.js)
  const OPS = [['deduct', 'خصم أصناف لتعديل المخزون', 'خصم'], ['add', 'اضافة أصناف لتعديل المخزون', 'اضافة'],
    ['zero', 'تصفير كمية هذا الصنف', 'تصفير'], ['waste', 'خصم الاصناف تحت بند هادر', 'هادر']];
  const opName = (k) => (OPS.filter((o) => o[0] === k)[0] || [])[2] || k;
  let ui = null;
  let st = null;      // { draft: {uuid, lines, store (null = الافتراضي)}, stores, sel, cur, pops, busy, user }

  // ------------------------------------------------------------------ أدوات
  const esc = (s) => ui.esc(s);
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const mmyy = (x) => (x ? x.slice(5, 7) + '/' + x.slice(0, 4) : '');
  const money = (n) => (n == null ? '' : Number(n).toFixed(2));
  const packs = (u, parts) => (parts > 1 ? Math.floor(u / parts) : u);
  const rest = (u, parts) => (parts > 1 ? Math.round((u % parts) * 100) / 100 : 0);
  // «6 : 1» = 6 علب ووحدة، زي فارما فلاي
  const stock = (u, parts) => (u < 0 ? '-' : '') + packs(Math.abs(u), parts) + ' : ' + rest(Math.abs(u), parts);
  const uuid = () => {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const r = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
    r[6] = (r[6] & 15) | 64; r[8] = (r[8] & 63) | 128;
    const h = r.map((b) => (b + 256).toString(16).slice(1)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  // 052028 أو 05/2028 أو 0528 أو 5/28 ← '2028-05'
  function parseX(s) {
    const t = ascii(s).replace(/\s/g, '');
    let m, y, r;
    if ((r = /^(\d{1,2})[/\-.](\d{2}|\d{4})$/.exec(t))) { m = +r[1]; y = +r[2]; } else if (/^\d{6}$/.test(t) || /^\d{4}$/.test(t)) { m = +t.slice(0, 2); y = +t.slice(2); } else if (/^\d{3}$/.test(t)) { m = +t.slice(0, 1); y = +t.slice(1); } else return null;
    if (y < 100) y += 2000;
    if (m < 1 || m > 12 || y < 2000 || y > 2099) return null;
    return y + '-' + pad(m);
  }
  const monthsLeft = (x) => { const d = new Date(); return (Number(x.slice(0, 4)) - d.getFullYear()) * 12 + Number(x.slice(5, 7)) - (d.getMonth() + 1); };
  const role = () => (ui && ui.session && ui.session.role) || '';
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'adjust'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#ajMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const lsKey = () => 'agza.adjust.' + st.user;
  const keep = () => { try { localStorage.setItem(lsKey(), JSON.stringify(st.draft)); } catch (e) { /* مفيش تخزين */ } };
  function loadDraft() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) { d = null; }
    return d && d.uuid && Array.isArray(d.lines) ? d : { uuid: uuid(), lines: [], store: null };
  }

  // ------------------------------------------------------------------ الشاشة
  function html() {
    const info = (label, k) => '<span>' + label + ' <b data-i="' + k + '" dir="auto"></b></span>';
    return '<div class="sa aj">' +
      '<div class="aj-store"><span>المخزن <b data-i="store" dir="auto"></b></span><button type="button" class="it-btn it-soft" data-act="store" aria-label="اختيار مخزن" title="اختيار مخزن">..</button></div>' +
      '<div class="aj-info">' + info('اسم الصنف', 'name') + info('الكمية', 'qty') + info('له تاريخ', 'hasx') + info('الاجزاء', 'parts') + info('سعر البيع', 'price') + info('المورد الأساسى', 'vendor') + '</div>' +
      '<div class="sa-grid aj-grid"><table><thead><tr><th class="aj-n">م</th><th class="aj-code">الكود</th><th>اسم الصنف</th><th class="aj-p">سعر البيع</th>' +
        '<th class="aj-op">العملية</th><th class="aj-q">الكمية</th><th class="aj-q">اجزاء</th><th class="aj-x">الصلاحية</th><th class="aj-note">ملاحظات</th></tr></thead>' +
        '<tbody class="sa-rows"></tbody></table></div>' +
      '<p id="ajMsg" class="sa-msg" role="status"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn it-soft" data-act="pending">تعديلات تحتاج موافقة المشرف <small class="aj-pn" data-i="pn"></small></button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn" data-act="new">جديد</button>' +
        '<button type="button" class="it-btn it-soft" data-act="del">حذف السطر <kbd>[Del]</kbd></button>' +
        '<button type="button" class="it-btn" data-act="exit">خروج</button></div>' +
      '<div class="sa-pops"></div></div>';
  }
  function showInfo(it) {
    const set = (k, v) => { const e = $q('[data-i="' + k + '"]'); if (e) e.textContent = v; };
    set('name', it ? it.name_en : '');
    set('qty', it ? stock(Number(it.onhand), it.pack_parts) : '');
    set('hasx', it ? (it.has_expiry === true ? 'Yes' : it.has_expiry === false ? 'No' : '') : '');
    set('parts', it ? it.pack_parts : '');
    set('price', it && it.price != null ? Number(it.price).toFixed(2) : '');   // زي فارما فلاي: سعر البيع والمورد الأساسي فوق الجدول
    set('vendor', (it && it.supplier) || '');
  }
  const cells = (v) => v.map((c, i) => '<td' + (i === 1 || i === 3 || i === 5 || i === 6 || i === 7 ? ' dir="ltr"' : ' dir="auto"') + ' data-c="' + i + '">' + c + '</td>').join('');
  function render() {
    const body = $q('.sa-rows');
    if (!body) return;
    const rows = st.draft.lines.map((l, i) => '<tr data-i="' + i + '"' + (i === st.sel ? ' class="on"' : '') + '>' +
      cells([i + 1, l.item_id, M.pic(l.item_id) + esc(l.name), money(l.price), opName(l.op), packs(l.units, l.parts), rest(l.units, l.parts) || '', mmyy(l.expiry), esc(l.note || '')]) + '</tr>');
    const c = st.cur, n = st.draft.lines.length + 1;
    let entry;
    if (!c || !c.op) {
      entry = cells([n, '<input class="aj-in" data-step="code" autocomplete="off" inputmode="numeric" dir="ltr" aria-label="كود الصنف" value="' + esc(c ? c.item.id : '') + '">',
        c ? M.pic(c.item.id) + esc(c.item.name_en) : '<button type="button" class="it-btn it-soft aj-say" data-say="item">🎤 قول اسم الصنف</button>', '', '', '', '', '', '']);
    } else {
      const box = (step, value, label) => (c.step === step ? '<input class="aj-in" data-step="' + step + '" autocomplete="off" inputmode="numeric" dir="ltr" aria-label="' + label + '" value="' + esc(value) + '">' : esc(value));
      entry = cells([n, c.item.id, M.pic(c.item.id) + esc(c.item.name_en), money(c.item.price), opName(c.op), box('qty', c.qty == null ? '' : c.qty, 'الكمية'),
        c.item.pack_parts > 1 ? box('parts', c.parts == null ? '' : c.parts, 'اجزاء') : '', c.op === 'add' ? box('exp', c.expText || '', 'تاريخ الصلاحية') : mmyy(c.expiry),
        c.op === 'add' ? '' : 'الموجود: ' + stock(c.have, c.item.pack_parts)]);
    }
    body.innerHTML = rows.join('') + '<tr class="sa-entry">' + entry + '</tr>';
    home();
  }
  function home() {
    if (!mine() || st.pops.length) return;
    const e = $q('.aj-in');
    if (e) { e.focus(); e.select(); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  function reset(msg, kind) { st.cur = null; showInfo(null); render(); say(msg || '', kind); }

  // ------------------------------------------------------------------ الشبابيك الصغيرة
  function popup(name, title, inner) {
    const shade = document.createElement('div');
    shade.className = 'sa-shade';
    shade.innerHTML = '<div class="sa-pop" role="dialog" aria-label="' + esc(title) + '" data-name="' + name + '">' +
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
  // رسالة بزرار واحد زي فارما فلاي (Enter أو Esc يقفلها، والمؤشر يرجع للخانة)
  function tell(text) {
    const p = popup('msg', 'تنبيه', '<p class="sa-qtext">' + esc(text) + '</p><div class="sa-acts"><button type="button" class="it-btn" data-ok>OK</button></div>');
    const ok = p.q('[data-ok]');
    ok.onclick = () => close(p);
    ok.focus();
    p.key = (e) => { if (e.key === 'Enter') { ok.click(); return true; } return false; };
  }
  // قايمة اختيار بالأسهم وEnter والدوسة (والأرقام)
  function picker(name, title, head, rows, pick, cancel) {
    const p = popup(name, title, '<div class="sa-list aj-pick"><table' + (head ? ' dir="ltr"' : '') + '>' + (head ? '<thead><tr>' + head.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead>' : '') +
      '<tbody>' + rows.map((r, i) => '<tr data-r="' + i + '" tabindex="-1">' + r.map((c) => '<td dir="auto">' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>');
    let at = 0;
    const mark = () => { const trs = p.shade.querySelectorAll('tbody tr'); trs.forEach((tr, i) => tr.classList.toggle('on', i === at)); trs[at].focus(); };
    const take = (i) => { close(p); pick(i); };
    p.esc = () => { close(p); cancel(); };
    p.shade.querySelector('tbody').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-r]'); if (tr) take(Number(tr.getAttribute('data-r'))); });
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); mark(); return true; }
      if (e.key === 'Enter') { take(at); return true; }
      const d = Number(ascii(e.key));
      if (!head && e.key.length === 1 && d >= 1 && d <= rows.length) { take(d - 1); return true; }
      return false;
    };
    mark();
  }

  // 🎤 «قول اسم الصنف»: البحث بالاسم، واللي يختاره يدخل زي ما اتكتب كوده
  function openFind(q0) {
    const p = popup('find', 'بحث عن صنف', '<div class="sa-line"><label for="ajQ">الاسم</label><input id="ajQ" type="text" dir="auto" autocomplete="off" spellcheck="false">' +
      M.mic('#ajQ', 'قول اسم الصنف') + '</div><div class="sa-list aj-pick"><table><tbody></tbody></table></div>');
    p.typing = true;   // فيه خانة بتتكتب: المفاتيح تفضل توصلها
    let list = [], at = 0, seq = 0, timer = 0, fresh = true, want = false;   // fresh: القايمة دي بتاعة المكتوب. want: Enter اتداس قبل النتيجة
    const input = p.q('#ajQ'), body = p.q('tbody');
    const draw = () => {
      body.innerHTML = list.slice(0, 60).map((r, i) => '<tr data-k="' + i + '"' + (i === at ? ' class="on"' : '') + '><td dir="ltr">' + esc(r.id) + '</td><td dir="auto">' + M.pic(r.id) + esc(r.name_en) +
        '</td><td dir="ltr">' + money(r.public_price) + '</td></tr>').join('') +
        (list.length > 60 ? '<tr class="sa-more"><td colspan="9" class="ag-muted">فيه أصناف تانية: اكتب حروف أكتر من الاسم</td></tr>' : '') ||
        (fresh && input.value.trim() ? '<tr><td colspan="9" class="sc-empty">مفيش صنف بالاسم ده</td></tr>' : '');   // طلبنا 61 عشان نعرف إن فيه أكتر
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const take = (i) => { const r = list[i]; if (!r) return; close(p); code(String(r.id)); };
    const run = () => {
      const q = ascii(input.value).trim(), my = ++seq; fresh = false;
      const words = q.split(/[\s,()*"\\%_]+/).filter(Boolean).slice(0, 6);
      if (!words.length) { list = []; fresh = true; want = false; draw(); return; }
      const cols = 'id,name_en,name_ar,public_price,onhand_units';
      const conds = words.map((t) => 'or(name_en.ilike.*' + t + '*,name_ar.ilike.*' + t + '*)');
      ui.call('/v_item_list?select=' + cols + '&active=eq.true&and=' + encodeURIComponent('(' + conds.join(',') + ')') + '&order=name_en.asc&limit=61')
        .then((rows) => M.soundItems(ui, q, cols, rows))
        .then((rows) => { if (my === seq && st.pops.indexOf(p) >= 0) { list = rows || []; at = 0; fresh = true; draw(); if (want) { want = false; if (list.length === 1 && !list.bySound) take(0); } } })
        .catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
    };
    input.addEventListener('input', () => { fresh = false; want = false; clearTimeout(timer); timer = setTimeout(run, 200); });
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = Math.max(0, Math.min(Math.min(list.length, 60) - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); draw(); return true; }
      if (e.key === 'Enter') { if (fresh) take(at); else { want = true; clearTimeout(timer); run(); } return true; }
      return false;
    };
    input.value = q0 || '';
    input.focus();
    if (q0) run();
    return p;
  }

  // ------------------------------------------------------------------ السطر
  const waiting = (id, expiry) => st.draft.lines.filter((l) => l.item_id === id && (l.op === 'deduct' || l.op === 'waste') && l.expiry === expiry).reduce((s, l) => s + l.units, 0);
  function code(text) {
    const q = ascii(text).trim();
    if (!q || st.busy) return;
    st.busy = true;
    say('');
    rpc('adjust_item', { q, p_store: st.draft.store || null }).then((it) => {
      st.busy = false;
      if (!mine()) return;
      if (!it) { if (/^\d+$/.test(q)) { say('مفيش صنف بالكود أو الباركود ده', 'ag-err'); home(); } else openFind(q); return; }   // اسم مش كود: يتدوّر عليه
      showInfo(it);
      if (!it.track_stock) { say('«' + it.name_en + '» مالوش رصيد في المخزن', 'ag-err'); home(); return; }
      if (st.draft.lines.some((l) => l.item_id === it.id && l.op === 'zero')) { say('الصنف ده متصفّر في سطر فوق', 'ag-err'); home(); return; }
      st.cur = { item: it };
      render();
      picker('op', 'اختيار العملية لتعديل المخزون', null, OPS.map((o) => [o[1]]), (i) => chooseOp(OPS[i][0]), () => reset(''));
    }).catch((e) => { st.busy = false; if (e.message !== '401') say(e.message, 'ag-err'); });
  }
  function chooseOp(op) {
    const it = st.cur.item, parts = it.pack_parts;
    if (op === 'zero') {
      if (!it.batches.length) { reset('«' + it.name_en + '» رصيده صفر أصلًا', 'ag-err'); return; }
      if (st.draft.lines.some((l) => l.item_id === it.id)) { reset('امسح سطور الصنف ده الأول وبعدين صفّره', 'ag-err'); return; }
      // زي فارما فلاي: «متأكد من تصفير الكمية الموجودة بالمخزن للصنف …» «الكمية الموجودة بالمخزن ستتحول الى صفر؟» («لا» الافتراضي)
      ask('متأكد من تصفير الكمية الموجودة بالمخزن للصنف ' + it.name_en + '؟ الكمية الموجودة بالمخزن (' + stock(Number(it.onhand), parts) + ') ستتحول الى صفر',
        () => push({ op, units: Number(it.onhand), expiry: null, note: 'كان: ' + stock(Number(it.onhand), parts) }), () => reset(''));
      return;
    }
    if (op === 'add') { st.cur = { item: it, op, step: 'qty' }; render(); return; }
    // خصم وهالك: من صلاحية عليها رصيد
    const have = it.batches.map((b) => ({ expiry: b.expiry, qty: Number(b.qty) - waiting(it.id, b.expiry) })).filter((b) => b.qty > 0);
    if (!have.length) { reset('«' + it.name_en + '» مفيش رصيد تخصم منه', 'ag-err'); return; }
    const take = (b) => { st.cur = { item: it, op, step: 'qty', expiry: b.expiry, have: b.qty }; render(); };
    // «له تاريخ» = لأ: من كل اللي موجود. صنف ليه تشغيلات قديمة بتواريخ كان بيخصم من أقرب تاريخ بس
    if (it.has_expiry === false) {
      const q = it.batches.reduce((s, b) => s + Number(b.qty), 0) - st.draft.lines.filter((l) => l.item_id === it.id && (l.op === 'deduct' || l.op === 'waste')).reduce((s, l) => s + l.units, 0);
      if (q > 0) { take({ expiry: null, qty: q }); return; }
    }
    if (have.length === 1 && !have[0].expiry) { take(have[0]); return; }
    picker('expiry', 'اختيار تاريخ الصلاحية', ['Expiry Date', 'Packs', 'Units'], have.map((b) => [mmyy(b.expiry) || 'من غير تاريخ', packs(b.qty, parts), rest(b.qty, parts)]),
      (i) => take(have[i]), () => reset(''));
  }
  function push(line) {
    const it = st.cur.item;
    st.draft.lines.push(Object.assign({ item_id: it.id, name: it.name_en, price: it.price, parts: it.pack_parts }, line));
    st.sel = st.draft.lines.length - 1;
    keep();
    reset('');
  }
  const whole = (s) => { const t = ascii(s).trim(); return t === '' ? 0 : /^\d{1,6}$/.test(t) ? Number(t) : -1; };
  function enter(step, text) {
    const c = st.cur;
    if (step === 'code') { code(text); return; }
    const parts = c.item.pack_parts;
    if (step === 'qty') {
      const n = whole(text);
      if (n < 0) { say('الكمية رقم صحيح', 'ag-err'); home(); return; }
      c.qty = n; say('');
      if (parts > 1) { c.step = 'parts'; render(); return; }
      after();
    } else if (step === 'parts') {
      const n = whole(text);
      if (n < 0 || n >= parts) { say('الأجزاء أقل من ' + parts, 'ag-err'); home(); return; }
      c.parts = n; say('');
      after();
    } else if (step === 'exp') {
      const t = ascii(text).trim();
      if (!t) {
        if (c.item.has_expiry === true) { say('الصنف ده له تاريخ صلاحية، اكتبه', 'ag-err'); home(); return; }
        finish(null); return;
      }
      const x = parseX(t);
      if (!x) { say('الصلاحية شهر وسنة: 052028 أو 05/2028', 'ag-err'); home(); return; }
      c.expText = mmyy(x);
      const left = monthsLeft(x);
      if (left < 0) { c.expText = ''; render(); say('تاريخ الصلاحية المدخل انتهى بالفعل', 'ag-err'); return; }   // زي فارما فلاي
      if (left < 12) { ask('التاريخ المدخل للصنف متبقى على انتهاء صلاحيته ' + left + ' شهر، هل تود في الاستمرار؟', () => finish(x), () => { c.expText = ''; render(); }, true); return; }
      finish(x);
    }
  }
  const unitsOf = (c) => (c.qty || 0) * (c.item.pack_parts > 1 ? c.item.pack_parts : 1) + (c.parts || 0);
  function after() {
    const c = st.cur, u = unitsOf(c);
    if (u <= 0) { c.step = 'qty'; render(); say('اكتب الكمية', 'ag-err'); return; }
    if (c.op !== 'add') {
      if (u > c.have) { c.step = 'qty'; render(); tell('الكمية المدخلة اكبر من الكمية الموجودة ولها نفس تاريخ الصلاحية'); return; }   // رسالة زي فارما فلاي، مش سطر
      finish(c.expiry);
      return;
    }
    if (c.item.has_expiry === false) { finish(null); return; }
    c.step = 'exp';
    render();
  }
  function finish(expiry) {
    const c = st.cur;
    push({ op: c.op, units: unitsOf(c), expiry, note: c.op === 'add' ? '' : 'كان في الصلاحية: ' + stock(c.have, c.item.pack_parts) });
  }

  // ------------------------------------------------------------------ الحفظ والخروج
  // سطر لسه بيتكتب (الكمية أو الصلاحية): الحفظ كان بيعدّي من غيره ومحدش ياخد باله
  const half = () => { if (!st.cur || !st.cur.step) return false; say('كمّل السطر اللي بتكتبه (Enter)، أو امسحه بـEsc', 'ag-err'); home(); return true; };
  function save() {
    if (st.busy || half()) return;
    st.busy = true;
    say('بيتحفظ…');
    const p = { client_uuid: st.draft.uuid, location_id: st.draft.store || null, lines: st.draft.lines.map((l) => ({ item_id: l.item_id, op: l.op, units: l.op === 'zero' ? null : l.units, expiry: l.expiry })) };
    // اللي اتضاف: «طباعة الملصقات؟» زي فارما فلاي (العلب = الوحدات ÷ الأجزاء، لأعلى)
    const d = st.draft, sig = JSON.stringify([p.location_id, p.lines]);
    const adds = st.draft.lines.filter((l) => l.op === 'add').map((l) => ({ item_id: l.item_id, expiry: l.expiry || null, packs: Math.max(1, Math.ceil(l.units / Math.max(1, l.parts || 1))) }));
    rpc('save_stock_adjust', { p }).then((r) => {
      st.busy = false;
      const late = !!(r.repeat && d.sent && d.sent !== sig);   // اتعدّل بعد ما اتبعت: المتحفظ هو الأولاني
      st.draft = { uuid: uuid(), lines: [], store: st.draft.store || null };
      st.sel = -1;
      keep();
      if (!mine()) return;
      reset('اتحفظ ' + r.no + (r.waste_no ? ' و' + r.waste_no + ' (الهادر)' : '') + (r.repeat ? ' (كان متحفظ قبل كده)' : '') +
        (late ? ' — التعديل اللي بعد ما اتبعت ماتحفظش: اعمله تاني' : ''), late ? 'ag-err' : 'ag-ok');
      if (adds.length && !r.repeat && window.AgzaLabels) window.AgzaLabels.afterSave(ui, { question: 'طباعة الملصقات؟', src: 'تعديل المخزون ' + r.no, lines: adds }, () => { if (mine()) home(); });
    }).catch((e) => {
      st.busy = false;
      if (/^الدفتر مش بيرد|^الدفتر رد بـ 5\d\d/.test(e.message || '')) { if (!d.sent) d.sent = sig; keep(); if (mine()) { say('التعديل اتبعت للدفتر ومارجعش رد: دوس حفظ تاني من غير ما تغيّر حاجة', 'ag-err'); home(); } return; }
      if (e.message !== '401' && mine()) { say('ماتحفظش: ' + e.message, 'ag-err'); home(); }
    });
  }
  function exit() {
    if (!st.draft.lines.length) { ui.closeWindow(); return; }
    if (half()) return;
    ask('حفظ هذه التعديلات على المخزون؟', save, () => {
      ask('الغاء المدخلات وعدم حفظها؟', () => { st.draft = { uuid: uuid(), lines: [], store: st.draft.store || null }; st.sel = -1; keep(); ui.closeWindow(); });
    }, true);
  }
  // «جديد» زي فارما فلاي (Ctrl+B ← جديد ← كود): تعديل جديد، ولو فيه سطور ماتحفظتش بيسأل الأول. الكتابة شغالة من غيره كمان
  function fresh() {
    const go = () => { st.draft = { uuid: uuid(), lines: [], store: st.draft.store || null }; st.sel = -1; keep(); reset('اكتب كود الصنف'); };
    if (!st.draft.lines.length) { go(); return; }
    if (half()) return;
    ask('حفظ هذه التعديلات على المخزون؟', save, () => ask('الغاء المدخلات وعدم حفظها؟', go), true);
  }
  // «المخزن» زي فارما فلاي: «المخزن الافتراضى - …» أو المخزن اللي اتختار
  function showStore() {
    const e = $q('[data-i="store"]');
    if (!e) return;
    const list = st.stores || [], def = list.filter((s) => s.default)[0], cur = list.filter((s) => s.id === st.draft.store)[0];
    e.textContent = st.draft.store ? (cur ? cur.name : '…') : 'المخزن الافتراضى - ' + (def ? def.name : '…');
  }
  function chooseStore() {
    if (st.busy) return;
    if (st.draft.lines.length) { say('احفظ السطور اللي فوق الأول (أو امسحها) عشان تغيّر المخزن', 'ag-err'); return; }
    const list = st.stores || [];
    if (!list.length) { say('لسه بيجيب المخازن', 'ag-err'); return; }
    picker('store', 'اختيار مخزن', null, list.map((s) => [esc(s.name) + (s.default ? ' <small>(الافتراضى)</small>' : '')]), (i) => {
      st.draft.store = list[i].default ? null : list[i].id;
      keep(); showStore();
      reset('المخزن: ' + list[i].name + ' — اكتب كود الصنف');
    }, () => reset(''));
  }
  function removeLine() {
    if (st.sel < 0 || st.sel >= st.draft.lines.length) { say('اختار السطر الأول', 'ag-err'); return; }
    st.draft.lines.splice(st.sel, 1);
    if (!st.draft.sent) st.draft.uuid = uuid();   // اتبعت والرد ضاع: نفس الرقم لحد ما الحفظ يرد (مايتحفظش مرتين)
    st.sel = Math.min(st.sel, st.draft.lines.length - 1);
    keep();
    reset('');
  }

  // ------------------------------------------------------------------ «تعديلات تحتاج موافقة المشرف» (جرد مؤجل)
  const qty = (u, parts) => (parts > 1 ? stock(Number(u), parts) : String(Math.round(Number(u) * 100) / 100));
  // عدد التعديلات المستنية جنب اسم الزرار
  function pendingBadge(n) {
    const set = (k) => { const e = $q('[data-i="pn"]'); if (e) e.textContent = k ? '(' + k + ')' : ''; };
    if (n != null) { set(n); return; }
    rpc('count_access').then((a) => { if (mine()) set((a && a.pending) || 0); }).catch(() => { /* دفتر قديم */ });
  }
  function openPending() {
    if (st.busy || st.pops.length) return;
    st.busy = true;
    say('');
    rpc('pending_counts_list').then((list) => {
      st.busy = false;
      if (!mine()) return;
      pendingBadge((list || []).length);
      if (!(list || []).length) { say('لا توجد اصناف تحتاج الى موافقة مشرف'); home(); return; }   // نص فارما فلاي
      pendingPop(list);
    }).catch((e) => { st.busy = false; if (e.message !== '401' && mine()) { say(e.message, 'ag-err'); home(); } });
  }
  // زي PendingItemsWork في فارما فلاي: مربع لكل تعديل + «الكل» / «لا شئ» / «حذف» / «حفظ» / «خروج». «هتبقى» = المعدود + اللي اتحرك بعد الجرد
  function pendingPop(list) {
    const p = popup('pending', 'تعديلات للأصناف تحتاج لموافقة مشرف', '<div class="sa-grid aj-pn-grid"><table><thead><tr><th>☐</th><th>المخزن</th><th>العملية</th><th>الكود</th>' +
      '<th>اسم الصنف</th><th>الكمية قبل</th><th>الكمية بعد</th><th>الفرق</th><th>الرصيد دلوقتي</th><th>هتبقى</th><th>بواسطة</th><th>الوقت</th></tr></thead><tbody></tbody></table></div>' +
      '<p class="ag-muted aj-pn-note">«الكمية قبل» = رصيد السيستم ساعة الجرد. «هتبقى» = اللي اتعدّ + اللي اتباع أو اتشرا من بعده، فالبيع اللي حصل قبل الموافقة مابيضيعش.</p>' +
      '<p class="sa-msg aj-pn-msg" role="status"></p><p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn it-soft" data-all>الكل</button><button type="button" class="it-btn it-soft" data-none>لا شئ</button>' +
      '<button type="button" class="it-btn it-soft" data-del>حذف <kbd>Del</kbd></button><button type="button" class="it-btn" data-ok>حفظ <kbd>F10</kbd></button>' +
      '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    p.shade.querySelector('.sa-pop').classList.add('aj-pnpop');
    let rows = list, at = 0, on = {};
    const err = (t) => { p.q('.sa-err').textContent = t || ''; if (t) p.q('.aj-pn-msg').textContent = ''; };
    const note = (t) => { const m = p.q('.aj-pn-msg'); m.textContent = t || ''; m.className = 'sa-msg aj-pn-msg' + (t ? ' ag-ok' : ''); };
    const draw = () => {
      p.q('tbody').innerHTML = rows.map((r, i) => {
        const d = Number(r.units) - Number(r.before), moved = !r.stale && Number(r.now) !== Number(r.before);
        return '<tr data-r="' + i + '" class="' + (i === at ? 'on ' : '') + (r.stale ? 'aj-pn-bad' : moved ? 'aj-pn-chg' : '') + '">' +
          '<td><input type="checkbox" data-pick aria-label="اختيار"' + (on[r.id] ? ' checked' : '') + '></td>' +
          '<td dir="auto">' + esc(r.store) + '</td><td dir="auto">' + esc(r.op) + (r.months ? ' <small>(بالتواريخ)</small>' : '') + '</td><td dir="ltr">' + r.item_id + '</td>' +
          '<td dir="ltr">' + M.pic(r.item_id) + esc(r.name) + '</td><td dir="ltr">' + qty(r.before, r.parts) + '</td><td dir="ltr">' + qty(r.units, r.parts) + '</td>' +
          '<td dir="ltr">' + (d > 0 ? '+' : d < 0 ? '-' : '') + qty(Math.abs(d), r.parts) + '</td><td dir="ltr">' + qty(r.now, r.parts) + '</td>' +
          '<td dir="ltr">' + (r.stale ? '<span title="الرصيد اتغير من وقت الجرد بالتواريخ: امسحه واجرده تاني">اتغير</span>' : '<b>' + qty(r.apply, r.parts) + '</b>') + '</td>' +
          '<td dir="auto">' + esc(r.by || '') + '</td><td dir="ltr">' + esc(r.at || '') + '</td></tr>';
      }).join('');
      const tr = p.q('tr.on');
      if (tr) tr.scrollIntoView({ block: 'nearest' });
    };
    const picked = () => rows.filter((r) => on[r.id]);
    const toggle = (i) => { const r = rows[i]; if (!r) return; on[r.id] = !on[r.id]; at = i; err(''); draw(); };
    const every = (v) => { on = {}; if (v) rows.forEach((r) => { on[r.id] = true; }); err(''); draw(); };
    // بعد الحفظ أو الحذف: القايمة من الدفتر تاني (والشباك بيتقفل لو فضيت)
    const reload = (msg) => rpc('pending_counts_list').then((l) => {
      if (st.pops.indexOf(p) < 0) return;
      rows = l || []; on = {}; at = Math.min(at, Math.max(0, rows.length - 1));
      pendingBadge(rows.length);
      if (!rows.length) { close(p); say(msg + ' — لا توجد اصناف تحتاج الى موافقة مشرف', 'ag-ok'); return; }
      draw(); err(''); note(msg);
    }).catch((e) => { if (st.pops.indexOf(p) >= 0) err(e.message); });
    const save = () => {
      const pick = picked();
      if (!pick.length) { err('لم يتم اختيار اى صنف'); return; }
      const bad = pick.filter((r) => r.stale)[0];
      if (bad) { err('«' + bad.name + '» رصيده اتغير من وقت الجرد: التعديل بالتواريخ مايتوافقش عليه، امسحه واجرده تاني'); return; }
      ask('موافقة على تعديل ' + pick.length + ' صنف؟ المخزون هيتعدل دلوقتي', () => {
        if (st.busy) return;
        st.busy = true;
        rpc('pending_count_approve', { p: { ids: pick.map((r) => r.id), client_uuid: uuid() } }).then((r) => {
          st.busy = false;
          reload('اتعدل ' + (r.approved || pick.length) + ' صنف' + ((r.nos || []).length ? ' (' + r.nos.join('، ') + ')' : ''));
        }).catch((e) => { st.busy = false; if (st.pops.indexOf(p) >= 0) err(e.message); });
      }, null, true);
    };
    const del = () => {
      const pick = picked();
      if (!pick.length) { err('لم يتم اختيار اى صنف'); return; }
      ask('متأكد من حذف هذه العملية؟', () => {
        if (st.busy) return;
        st.busy = true;
        rpc('pending_count_delete', { p_ids: pick.map((r) => r.id) }).then((r) => {
          st.busy = false;
          reload('اتشال ' + r.deleted + ' تعديل من غير ما المخزون يتغير');
        }).catch((e) => { st.busy = false; if (st.pops.indexOf(p) >= 0) err(e.message); });
      });
    };
    p.shade.addEventListener('click', (e) => {
      if (e.target.closest('[data-all]')) every(true); else if (e.target.closest('[data-none]')) every(false);
      else if (e.target.closest('[data-del]')) del(); else if (e.target.closest('[data-ok]')) save();
      else {
        const tr = e.target.closest('tr[data-r]');
        if (!tr) return;
        const i = Number(tr.getAttribute('data-r'));
        if (e.target.closest('[data-pick]')) toggle(i); else { at = i; draw(); }
      }
    });
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); draw(); return true; }
      if (e.key === 'Home' || e.key === 'End') { at = e.key === 'Home' ? 0 : rows.length - 1; draw(); return true; }
      if (e.key === ' ' || e.key === 'Enter') { toggle(at); return true; }
      if (e.key === 'F10') { save(); return true; }
      if (e.key === 'Delete') { del(); return true; }
      return false;
    };
    draw();
  }

  // ------------------------------------------------------------------ الفتح والكيبورد
  function open(u) {
    ui = u;
    st = { draft: null, sel: -1, cur: null, pops: [], busy: false, user: (u.session && u.session.username) || '' };
    if (!/^(owner|manager)$/.test(role())) {
      u.openWindow('تعديل المخزون', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير</p><p>دورك (' + u.esc(({ owner: 'المالك', manager: 'مشرف', pharmacist: 'صيدلى', cashier: 'كاشير' })[role()] || role()) + ') مايفتحهاش.</p></div>', 'adjust-denied');
      return;
    }
    st.draft = loadDraft();
    u.openWindow('تعديل المخزون', html(), 'adjust');
    const body = u.body();
    body.addEventListener('click', (e) => {
      if (e.target.closest('.sa-shade')) return;
      const b = e.target.closest('[data-act]');
      if (b) { const a = b.getAttribute('data-act'); if (a === 'exit') exit(); else if (a === 'new') fresh(); else if (a === 'store') chooseStore(); else if (a === 'pending') openPending(); else removeLine(); return; }
      if (e.target.closest('[data-say]')) { M.say(openFind().q('[data-voice]')); return; }
      const tr = e.target.closest('tr[data-i]');
      if (tr) { st.sel = Number(tr.getAttribute('data-i')); body.querySelectorAll('tr[data-i]').forEach((x) => x.classList.toggle('on', x === tr)); }
    });
    render();
    if (st.draft.lines.length) say('فيه ' + st.draft.lines.length + ' سطر لسه ماتحفظوش');
    showStore();
    rpc('store_list', {}).then((list) => {
      st.stores = list || [];
      // مخزن اتمسح أو اتغيّر من ساعة المسودة: يرجع للافتراضي
      if (st.draft.store && !st.stores.some((s) => s.id === st.draft.store)) { st.draft.store = null; keep(); }
      if (mine()) showStore();
    }).catch(() => { /* المخزن الافتراضي */ });
    pendingBadge();
    // من «جرد المخزون»: «فيه … تعديل جرد مستني موافقتك» ← الشاشة دي على القايمة على طول
    if (window.AgzaPendingOpen) { window.AgzaPendingOpen = false; openPending(); }
  }
  window.AgzaScreens.adjust = open;

  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.ctrlKey || e.altKey || e.metaKey) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { top.esc(); stop(); } else if (top.key && top.key(e)) stop(); else if (top.typing) e.stopImmediatePropagation(); else if (e.key !== 'Tab') stop();
      return;
    }
    const a = document.activeElement;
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
