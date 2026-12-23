/* أجزا (2026-12-09): «عمليات تبادل البضائع» (أصناف، Ctrl+K): نسخة من شاشة فارما فلاي.
   الشاشة: جدول «اسم العملية» بتابين «العمليات الحالية» و«العمليات السابقة» (لمستنا: قيمة المنصرف والمستلم وآخر حركة جنب الاسم).
   الأزرار: اضافة عملية · حذف العملية · تعديل الاسم · حركة العملية · متابعة الحركة · خروج بضائع · دخول بضائع · طباعة الحركة · خروج.
   «خروج بضائع» = «صرف بضائع لـ …» و«دخول بضائع» = «استلام بضائع من …»: «م | كود الصنف* | اسم الصنف | كمية | أجزاء | سعر البيع |
   الصلاحية | الاجمالى»، الإجمالي كبير، و«انهاء» بيحفظ. الخروج بيختار الصلاحية من اللي عليها رصيد، والدخول بتتكتب صلاحيته (شهر/سنة).
   «حركة العملية»: المنصرف والمستلم بالمستند (و«متابعة» بتفتح سطوره)، الخصم بالنسبة أو بالقيمة لكل ناحية، «فرق القيمة»، والحساب
   اللي الفرق يتخصم منه أو يتضاف عليه، و«انهاء عملية التبادل».
   للمالك والمدير بس. الدفتر: ph.exchange_list / save_exchange / delete_exchange / save_exchange_doc / exchange_moves / exchange_doc /
   finish_exchange، والصنف من ph.adjust_item (زي «تعديل المخزون»). */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia;   // 🎤 وصور الأصناف (media.js)
  let ui = null;
  let st = null;   // { mode, tab, list, sel, pops, busy, user, pharmacy, doc: {xid, name, dir, uuid, lines}, cur, dsel }

  // ------------------------------------------------------------------ أدوات
  const esc = (s) => ui.esc(s);
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const numText = (s) => ascii(s).replace('٫', '.').replace(/,/g, '.').trim();
  const cents = (x) => Math.round(Number(x || 0) * 100);
  const n2 = (c) => (Math.round(Number(c || 0)) / 100).toFixed(2);
  // قيمة الكمية بسعر البيع زي الدفتر (ph.line_value) وفارما فلاي: لو فيها وحدات من العلبة بتترفع لفوق لأقرب 5 قروش (200 ÷ 3 = 66.67 → 66.70)
  const lineCents = (l) => { const c = cents(l.price), pk = Number(l.packs) || 0, u = Number(l.units) || 0;
    return l.parts <= 1 || !(u % l.parts) ? Math.round((pk + u / Math.max(1, l.parts)) * c + 1e-7) : Math.max(0, Math.ceil((pk * c + u * c / l.parts - 0.5) / 5 - 1e-7) * 5); };
  const uuid = () => {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const r = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
    r[6] = (r[6] & 15) | 64; r[8] = (r[8] & 63) | 128;
    const h = r.map((b) => (b + 256).toString(16).slice(1)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  const role = () => (ui && ui.session && ui.session.role) || '';
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'exchange'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#xcMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const lsKey = () => 'agza.exchange.' + st.user;
  const keep = () => { try { localStorage.setItem(lsKey(), JSON.stringify(st.doc && st.doc.lines.length ? st.doc : null)); } catch (e) { /* مفيش تخزين */ } };
  const month = (iso) => (iso ? String(iso).slice(5, 7) + '/' + String(iso).slice(0, 4) : '');   // 2028-07 → 07/2028
  const qtyText = (l) => (l.packs || 0) + (l.parts > 1 && l.units ? ' + ' + l.units : '');
  const shown = () => st.list.filter((x) => (st.tab === 'old') === !!x.settled);
  const current = () => shown()[st.sel] || null;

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
  function closeAll() { while (st.pops.length) close(st.pops[st.pops.length - 1]); }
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
  // قايمة بالأسهم وEnter والدوسة
  function pickList(p, rows, take) {
    let at = 0;
    const body = p.q('tbody');
    const draw = () => {
      body.querySelectorAll('tr[data-k]').forEach((tr) => tr.classList.toggle('on', Number(tr.getAttribute('data-k')) === at));
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); draw(); } });
    body.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = Math.max(0, Math.min(rows - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); draw(); return true; }
      if (e.key === 'Enter') { if (rows) take(at); return true; }
      return false;
    };
    draw();
    return () => at;
  }

  // ------------------------------------------------------------------ الشاشة الرئيسية: العمليات
  function listHtml() {
    return '<div class="sa xc">' +
      '<div class="xc-tabs" role="tablist"><button type="button" role="tab" data-tab="cur">العمليات الحالية</button><button type="button" role="tab" data-tab="old">العمليات السابقة</button></div>' +
      '<div class="sa-grid xc-list"><table><thead><tr><th>اسم العملية</th><th class="xc-v">المنصرف</th><th class="xc-v">المستلم</th><th class="xc-d">آخر حركة</th></tr></thead>' +
        '<tbody class="xc-rows"></tbody></table></div>' +
      '<p id="xcMsg" class="sa-msg" role="status"></p>' +
      '<div class="it-bottom xc-btns">' +
        '<button type="button" class="it-btn" data-act="add">اضافة عملية</button><button type="button" class="it-btn it-soft" data-act="delete">حذف العملية</button>' +
        '<button type="button" class="it-btn it-soft" data-act="rename">تعديل الاسم</button><button type="button" class="it-btn" data-act="moves">حركة العملية</button>' +
        '<button type="button" class="it-btn it-soft" data-act="follow">متابعة الحركة</button><button type="button" class="it-btn" data-act="out">خروج بضائع</button>' +
        '<button type="button" class="it-btn" data-act="in">دخول بضائع</button><button type="button" class="it-btn it-soft" data-act="print">طباعة الحركة</button>' +
        '<span class="it-sp"></span><button type="button" class="it-btn" data-act="exit">خروج</button></div>' +
      '<div class="tr-sheet xc-sheet"></div><div class="sa-pops"></div></div>';
  }
  function drawList() {
    const body = $q('.xc-rows');
    if (!body) return;
    ui.win().querySelectorAll('[data-tab]').forEach((b) => { const on = b.getAttribute('data-tab') === st.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    const rows = shown();
    if (st.sel >= rows.length) st.sel = rows.length - 1;
    if (st.sel < 0 && rows.length) st.sel = 0;
    body.innerHTML = rows.map((x, i) => '<tr data-i="' + i + '"' + (i === st.sel ? ' class="on"' : '') + '><td dir="auto">' + esc(x.name) + '</td><td dir="ltr">' + n2(cents(x.out_total)) +
      '</td><td dir="ltr">' + n2(cents(x.in_total)) + '</td><td dir="ltr">' + esc(x.last_at ? String(x.last_at).slice(0, 10) : '') + '</td></tr>').join('') ||
      '<tr><td colspan="4" class="sc-empty">' + (st.tab === 'old' ? 'مفيش عمليات خلصت' : 'مفيش عمليات: «اضافة عملية» باسم المكان اللي بتبدّل معاه') + '</td></tr>';
    const on = body.querySelector('tr.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  function loadList(keepId, msg, kind) {
    return rpc('exchange_list').then((rows) => {
      if (!mine()) return;
      st.list = rows || [];
      if (keepId) {
        const x = st.list.find((r) => r.id === keepId);
        if (x) { st.tab = x.settled ? 'old' : 'cur'; st.sel = shown().indexOf(x); }
      }
      drawList();
      if (msg != null) say(msg, kind);
    }).catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
  }
  function showList(keepId, msg, kind) {
    st.mode = 'list';
    st.doc = null;      // المسودة اللي ماتحفظتش بتفضل في التخزين لحد ما تتحفظ أو تتلغي
    st.cur = null;
    st.pops = [];
    ui.openWindow('عمليات تبادل البضائع', listHtml(), 'exchange');
    bind();
    drawList();
    home();
    say(msg == null ? 'اختار العملية بالأسهم، وEnter = حركة العملية' : msg, kind);
    loadList(keepId);
  }
  function nameBox(title, value, done) {
    const p = popup('name', title, '<label class="sa-f"><span>اسم العملية</span><span class="mic-row"><input data-opname type="text" dir="auto" maxlength="80" autocomplete="off">' +
      M.mic('[data-opname]', 'قول اسم العملية') + '</span></label><p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>حفظ</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    p.typing = true;
    const input = p.q('[data-opname]');
    input.value = value || '';
    // زي فارما فلاي: الاسم الفاضي «ادخل اسم مناسب لعملية التبادل»
    const ok = () => { const v = input.value.trim(); if (!v) { p.q('.sa-err').textContent = 'ادخل اسم مناسب لعملية التبادل'; input.focus(); return; } close(p); done(v); };
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => { if (e.key === 'Enter') { ok(); return true; } return false; };
    input.focus();
    input.select();
  }
  function addOp() {
    nameBox('اضافة عملية', '', (name) => rpc('save_exchange', { p: { name } })
      .then((r) => loadList(r.id, 'اتضافت العملية «' + r.name + '»: «خروج بضائع» أو «دخول بضائع»', 'ag-ok'))
      .catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); }));
  }
  function renameOp() {
    const x = current();
    if (!x) { say('اختار العملية الأول', 'ag-err'); return; }
    if (x.settled) { say('هذه العملية منتهية لا يمكن تغيير اسمها', 'ag-err'); return; }   // نص فارما فلاي
    nameBox('تعديل الاسم', x.name, (name) => rpc('save_exchange', { p: { id: x.id, name } })
      .then((r) => loadList(r.id, 'الاسم اتعدّل', 'ag-ok')).catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); }));
  }
  function deleteOp() {
    const x = current();
    if (!x) { say('اختار العملية الأول', 'ag-err'); return; }
    if (x.docs) { say('العملية «' + x.name + '» عليها حركة بضاعة، مش هتتمسح', 'ag-err'); return; }
    ask('حذف العملية «' + x.name + '»؟', () => rpc('delete_exchange', { p_id: x.id })
      .then(() => loadList(null, 'العملية اتمسحت', 'ag-ok')).catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); }));
  }

  // ------------------------------------------------------------------ مستند واحد بسطوره («متابعة»)
  function showDoc(id) {
    rpc('exchange_doc', { p_id: id }).then((d) => {
      if (!mine()) return;
      const p = popup('doc', (d.direction === 'out' ? 'صرف بضائع لـ ' : 'استلام بضائع من ') + d.name, '<p class="xc-dochead">المستند <bdi dir="ltr">' + esc(d.no) + '</bdi> — <bdi dir="ltr">' +
        esc(d.day) + ' ' + esc(d.time) + '</bdi>' + (d.user ? ' — ' + esc(d.user) : '') + (d.source === 'pharmafly' ? ' — من فارما فلاي' : '') + '</p>' +
        '<div class="sa-list xc-doclines"><table><thead><tr><th>م</th><th>كود الصنف</th><th>اسم الصنف</th><th>كمية</th><th>أجزاء</th><th>سعر البيع</th><th>الصلاحية</th><th>الاجمالى</th></tr></thead><tbody>' +
        (d.lines || []).map((l, i) => '<tr><td>' + (i + 1) + '</td><td dir="ltr">' + esc(l.item_id) + '</td><td dir="ltr">' + M.pic(l.item_id) + esc(l.name_en) + '</td><td dir="ltr">' + esc(Number(l.packs)) +
          '</td><td dir="ltr">' + esc(Number(l.units)) + '</td><td dir="ltr">' + n2(cents(l.price)) + '</td><td dir="ltr">' + esc(month(l.expiry)) + '</td><td dir="ltr">' + n2(cents(l.line_total)) + '</td></tr>').join('') +
        '</tbody></table></div><p class="xc-big">الاجمالى <b dir="ltr">' + n2(cents(d.total)) + '</b></p><div class="sa-acts"><button type="button" class="it-btn" data-docprint>طباعة</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
      p.q('[data-docprint]').onclick = () => rpc('firm_head').then((head) => { if (window.AgzaReceipt) window.AgzaReceipt.printExchange(d, head); }).catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
      p.key = (e) => (e.key === 'Enter' && !(e.target.closest && e.target.closest('button')) ? (p.esc(), true) : false);
    }).catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
  }

  // ------------------------------------------------------------------ «حركة العملية»
  function movesBox() {
    const x = current();
    if (!x) { say('اختار العملية الأول', 'ag-err'); return; }
    Promise.all([rpc('exchange_moves', { p_id: x.id }), x.settled ? Promise.resolve([]) : rpc('cash_accounts_list').catch(() => [])]).then((res) => {
      if (!mine()) return;
      const m = res[0], accounts = (res[1] || []).filter((a) => a.active);
      const sum = (rows) => rows.reduce((s, r) => s + cents(r.total), 0);
      const outC = sum(m.out), inC = sum(m.in);
      const side = (k, title, rows, discC) => '<div class="xc-side" data-side="' + k + '"><div class="xc-sidehead"><h3>' + title + '</h3>' +
        '<button type="button" class="it-btn it-soft" data-follow="' + k + '"' + (rows.length ? '' : ' disabled') + '>متابعة</button></div>' +
        '<div class="sa-list xc-docs"><table><thead><tr><th>الكود</th><th>التاريخ</th><th>الوقت</th><th>القيمة</th></tr></thead><tbody>' +
        rows.map((r, i) => '<tr data-k="' + i + '"' + (i === 0 ? ' class="on"' : '') + '><td dir="ltr">' + esc(r.no) + '</td><td dir="ltr">' + esc(r.day) + '</td><td dir="ltr">' + esc(r.time) +
          '</td><td dir="ltr">' + n2(cents(r.total)) + '</td></tr>').join('') + (rows.length ? '' : '<tr><td colspan="4" class="sc-empty">مفيش</td></tr>') + '</tbody></table></div>' +
        '<div class="xc-calc"><label><span>القيمة</span><output dir="ltr">' + n2(k === 'out' ? outC : inC) + '</output></label>' +
        '<label><span>% الخصم</span><input data-pct="' + k + '" type="text" inputmode="decimal" dir="ltr" autocomplete="off"' + (m.settled ? ' disabled' : '') + '></label>' +
        '<label><span>الخصم بالقيمة</span><input data-val="' + k + '" type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="' + n2(discC) + '"' + (m.settled ? ' disabled' : '') + '></label>' +
        '<label><span>القيمة بعد الخصم</span><output data-net="' + k + '" dir="ltr"></output></label></div></div>';
      const p = popup('moves', 'حركة العملية: ' + m.name, '<div class="xc-moves">' + side('out', 'البضائع المنصرفة', m.out, cents(m.out_discount)) +
        side('in', 'بضائع تم استلامها', m.in, cents(m.in_discount)) + '</div>' +
        '<div class="xc-diff"><div><span>فرق القيمة</span><b data-diff dir="ltr"></b><small data-hint></small></div>' +
        '<label class="sa-f"><span>تخصم او تضاف الى حساب</span>' + (m.settled ? '<output>' + esc(m.account || 'من غير حساب') + '</output>' :
          '<select data-acc><option value="">من غير حساب (تتقفل بس)</option>' + accounts.map((a) => '<option value="' + a.id + '">' + esc(a.name) + '</option>').join('') + '</select>') + '</label></div>' +
        (m.settled ? '<p class="sa-msg ag-ok">العملية دي خلصت' + (m.settled_at ? ' يوم <bdi dir="ltr">' + esc(String(m.settled_at).slice(0, 10)) + '</bdi>' : '') + '</p>' : '') +
        '<p class="sa-msg" data-err role="status"></p><div class="sa-acts">' + (m.settled ? '' : '<button type="button" class="it-btn" data-finish>انهاء عملية التبادل</button>') +
        '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
      p.typing = true;
      const disc = { out: cents(m.out_discount), in: cents(m.in_discount) }, base = { out: outC, in: inC };
      const err = (t) => { p.q('[data-err]').textContent = t || ''; p.q('[data-err]').className = 'sa-msg' + (t ? ' ag-err' : ''); };
      const calc = (skip) => {
        ['out', 'in'].forEach((k) => {
          if (skip !== 'pct' + k) { const pc = p.q('[data-pct="' + k + '"]'); if (pc) pc.value = base[k] ? (Math.round(disc[k] * 10000 / base[k]) / 100).toString() : '0'; }
          if (skip !== 'val' + k) { const v = p.q('[data-val="' + k + '"]'); if (v) v.value = n2(disc[k]); }
          p.q('[data-net="' + k + '"]').textContent = n2(base[k] - disc[k]);
        });
        const diff = (base.out - disc.out) - (base.in - disc.in);
        p.q('[data-diff]').textContent = n2(diff);
        p.q('[data-hint]').textContent = diff > 0 ? 'لينا (بيدخل الخزنة)' : diff < 0 ? 'علينا (بيخرج من الخزنة)' : 'متعادلين';
        return diff;
      };
      p.shade.addEventListener('input', (e) => {
        const t = e.target, k = t.getAttribute('data-pct') || t.getAttribute('data-val');
        if (!k) return;
        const n = amount(t.value);   // «1,500» كانت بتتقري 1.50 من غير كلمة: دلوقتي غلط زي باقي خانات الشاشة
        if (n < 0) { err('الخصم رقم'); return; }
        disc[k] = t.hasAttribute('data-pct') ? Math.round(base[k] * n / 100) : Math.round(n * 100);
        err(disc[k] > base[k] ? 'الخصم أكبر من القيمة' : '');
        calc((t.hasAttribute('data-pct') ? 'pct' : 'val') + k);
      });
      p.shade.addEventListener('focusin', (e) => { if (e.target.matches('input')) e.target.select(); });
      p.shade.addEventListener('focusout', (e) => { if (e.target.matches('[data-pct],[data-val]')) calc(); });
      ['out', 'in'].forEach((k) => {
        const rows = m[k], list = p.q('[data-side="' + k + '"] tbody');
        let at = 0;
        list.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (!tr) return; at = Number(tr.getAttribute('data-k')); list.querySelectorAll('tr[data-k]').forEach((r) => r.classList.toggle('on', r === tr)); });
        list.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) showDoc(rows[Number(tr.getAttribute('data-k'))].id); });
        const f = p.q('[data-follow="' + k + '"]');
        if (f) f.onclick = () => { if (rows[at]) showDoc(rows[at].id); };
      });
      const fin = p.q('[data-finish]');
      if (fin) {
        fin.onclick = () => {
          if (disc.out > base.out || disc.in > base.in) { err('الخصم أكبر من القيمة'); return; }
          if (!base.out && !base.in) { err('العملية دي مفيهاش حركة: امسحها بدل ما تقفلها'); return; }
          const acc = p.q('[data-acc]') ? p.q('[data-acc]').value : '';
          const diff = calc(), accName = acc ? p.q('[data-acc]').selectedOptions[0].textContent : '';
          const text = 'انهاء العملية «' + m.name + '»؟' + (acc && diff ? ' فرق ' + n2(Math.abs(diff)) + (diff > 0 ? ' هيدخل «' : ' هيخرج من «') + accName + '»' : '') + ' (بعدها تروح العمليات السابقة)';
          ask(text, () => rpc('finish_exchange', { p: { id: m.id, out_discount: Number(n2(disc.out)), in_discount: Number(n2(disc.in)), account_id: acc ? Number(acc) : null } })
            .then((r) => { close(p); loadList(m.id, 'العملية «' + m.name + '» خلصت' + (r.money ? ' والفرق اتسجل على الحساب' : ''), 'ag-ok'); })
            .catch((e) => { if (e.message !== '401') err(e.message); }), null, true);
        };
      }
      p.key = (e) => {
        if (e.key === 'Enter' && document.activeElement && document.activeElement.matches('[data-pct],[data-val]')) { calc(); document.activeElement.blur(); return true; }
        return false;
      };
      calc();
      const first = p.q('[data-pct="out"]:not([disabled])');
      if (first) first.focus(); else p.q('[data-close].it-btn').focus();
    }).catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
  }

  // ------------------------------------------------------------------ «متابعة الحركة»: كل مستندات العملية بالوقت
  function followBox() {
    const x = current();
    if (!x) { say('اختار العملية الأول', 'ag-err'); return; }
    rpc('exchange_moves', { p_id: x.id }).then((m) => {
      if (!mine()) return;
      const all = m.out.map((r) => Object.assign({ kind: 'صرف بضائع' }, r)).concat(m.in.map((r) => Object.assign({ kind: 'استلام بضائع' }, r)))
        .sort((a, b) => (a.day + a.time < b.day + b.time ? -1 : a.day + a.time > b.day + b.time ? 1 : a.id - b.id));
      const p = popup('follow', 'متابعة الحركة: ' + m.name, '<div class="sa-list aj-pick xc-follow"><table><thead><tr><th>العملية</th><th>الكود</th><th>التاريخ</th><th>الوقت</th><th>القيمة</th></tr></thead><tbody>' +
        all.map((r, i) => '<tr data-k="' + i + '"><td>' + r.kind + '</td><td dir="ltr">' + esc(r.no) + '</td><td dir="ltr">' + esc(r.day) + '</td><td dir="ltr">' + esc(r.time) + '</td><td dir="ltr">' +
          n2(cents(r.total)) + '</td></tr>').join('') + (all.length ? '' : '<tr><td colspan="5" class="sc-empty">مفيش حركة لسه</td></tr>') + '</tbody></table></div>' +
        '<div class="sa-acts"><button type="button" class="it-btn" data-open' + (all.length ? '' : ' disabled') + '>متابعة</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
      const at = pickList(p, all.length, (i) => showDoc(all[i].id));
      p.q('[data-open]').onclick = () => { if (all[at()]) showDoc(all[at()].id); };
    }).catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
  }

  // ------------------------------------------------------------------ «طباعة الحركة»
  // بكلام ورقة فارما فلاي: «ملخص عمليات التبادل التى تمت على حساب …»، «قيمة البضائع المنصرفة / المستلمة»، «قيمة الخصم»، وترقيم «[ Page 1 of 2 ]»
  function printMoves() {
    const x = current();
    if (!x) { say('اختار العملية الأول', 'ag-err'); return; }
    rpc('exchange_moves', { p_id: x.id }).then((m) => {
      if (!mine()) return;
      const tbl = (title, rows) => '<h3>' + title + '</h3><table><thead><tr><th>الكود</th><th>التاريخ</th><th>الوقت</th><th>القيمة</th></tr></thead><tbody>' +
        rows.map((r) => '<tr><td dir="ltr">' + esc(r.no) + '</td><td dir="ltr">' + esc(r.day) + '</td><td dir="ltr">' + esc(r.time) + '</td><td dir="ltr">' + n2(cents(r.total)) + '</td></tr>').join('') +
        '</tbody></table>';
      const s = (rows) => rows.reduce((t, r) => t + cents(r.total), 0);
      const outC = s(m.out), inC = s(m.in), od = cents(m.out_discount), id = cents(m.in_discount);
      const sheet = $q('.xc-sheet');
      sheet.innerHTML = (st.pharmacy ? '<p class="qt-ph">' + esc(st.pharmacy) + '</p>' : '') + '<h2>ملخص عمليات التبادل التى تمت على حساب ' + esc(m.name) + '</h2>' +
        tbl('البضائع المنصرفة', m.out) + '<p>قيمة البضائع المنصرفة <b dir="ltr">' + n2(outC) + '</b>' + (od ? ' — قيمة الخصم <b dir="ltr">' + n2(od) + '</b>' : '') + ' — قيمة البضائع المنصرفة بعد الخصم <b dir="ltr">' + n2(outC - od) + '</b></p>' +
        tbl('بضائع تم استلامها', m.in) + '<p>قيمة البضائع المستلمة <b dir="ltr">' + n2(inC) + '</b>' + (id ? ' — قيمة الخصم <b dir="ltr">' + n2(id) + '</b>' : '') + ' — بعد الخصم <b dir="ltr">' + n2(inC - id) + '</b></p>' +
        '<p class="qt-tot">فرق القيمة: <b dir="ltr">' + n2((outC - od) - (inC - id)) + '</b>' + (m.settled ? ' — العملية خلصت' + (m.account ? ' على «' + esc(m.account) + '»' : '') : ' — لسه مفتوحة') + '</p>';
      document.body.classList.add('cd-printing');
      sheet.classList.add('cd-print');
      try { window.print(); } finally { document.body.classList.remove('cd-printing'); sheet.classList.remove('cd-print'); }
    }).catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
  }

  // ------------------------------------------------------------------ «خروج بضائع» / «دخول بضائع»
  function docTitle() { return (st.doc.dir === 'out' ? 'صرف بضائع لـ ' : 'استلام بضائع من ') + st.doc.name; }
  function docHtml() {
    return '<div class="sa xc xc-entry">' +
      '<div class="sa-grid xc-grid"><table><thead><tr><th class="xc-n">م</th><th class="xc-code">كود الصنف*</th><th>اسم الصنف</th><th class="xc-q">كمية</th><th class="xc-q">أجزاء</th>' +
        '<th class="xc-p">سعر البيع</th><th class="xc-e">الصلاحية</th><th class="xc-p">الاجمالى</th></tr></thead><tbody class="sa-rows"></tbody></table></div>' +
      '<div class="xc-foot"><div class="xc-total"><span>الاجمالى</span><b data-s="total" dir="ltr">0.00</b></div></div>' +
      '<p id="xcMsg" class="sa-msg" role="status"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn" data-act="back">خروج</button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="del">حذف السطر <kbd>[Del]</kbd></button>' +
        '<button type="button" class="it-btn" data-act="save">انهاء</button></div>' +
      '<div class="sa-pops"></div></div>';
  }
  const cells = (v) => v.map((c, i) => '<td' + (i === 1 || i >= 3 ? ' dir="ltr"' : ' dir="auto"') + ' data-c="' + i + '">' + c + '</td>').join('');
  function drawDoc() {
    const body = $q('.sa-rows');
    if (!body) return;
    const d = st.doc;
    const rows = d.lines.map((l, i) => '<tr data-i="' + i + '"' + (i === st.dsel ? ' class="on"' : '') + '>' +
      cells([i + 1, l.item_id, M.pic(l.item_id) + esc(l.name), l.packs || 0, l.parts > 1 ? (l.units || 0) : 0, n2(cents(l.price)), esc(month(l.expiry)), n2(lineCents(l))]) + '</tr>');
    const c = st.cur, n = d.lines.length + 1;
    let entry;
    if (!c || !c.step) {
      entry = cells([n, '<input class="aj-in" data-step="code" autocomplete="off" dir="ltr" aria-label="كود الصنف" placeholder="الكود أو الاسم">',
        '<button type="button" class="it-btn it-soft aj-say" data-say="item">🎤 قول اسم الصنف</button>', '', '', '', '', '']);
    } else {
      const parts = c.item.pack_parts;
      const box = (step, value, label, mode) => (c.step === step ? '<input class="aj-in" data-step="' + step + '" autocomplete="off" inputmode="' + (mode || 'decimal') + '" dir="ltr" aria-label="' + label + '" value="' + esc(value) + '"' +
        (step === 'expiry' ? ' placeholder="شهر/سنة"' : '') + '>' : esc(value));
      entry = cells([n, c.item.id, M.pic(c.item.id) + esc(c.item.name_en), box('qty', c.qty == null ? '' : c.qty, 'كمية'),
        parts > 1 ? box('parts', c.parts == null ? '' : c.parts, 'أجزاء') : '', c.step === 'price' ? box('price', c.price == null ? '' : c.price, 'سعر البيع') : n2(cents(c.price)),
        c.step === 'expiry' ? box('expiry', '', 'الصلاحية', 'text') : esc(month(c.expiry)), '']);
    }
    body.innerHTML = rows.join('') + '<tr class="sa-entry">' + entry + '</tr>';
    const t = $q('[data-s="total"]');
    if (t) t.textContent = n2(d.lines.reduce((s, l) => s + lineCents(l), 0));
    home();
  }
  function home() {
    if (!mine() || st.pops.length) return;
    if (st.mode === 'list') {
      const w = ui.win(), a = document.activeElement, list = w && w.querySelector('.xc-list');
      if (list && (!a || !w.contains(a) || a.tagName === 'BUTTON')) list.focus();
      return;
    }
    const e = $q('.aj-in');
    if (e) { e.focus(); e.select(); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  function reset(msg, kind) { st.cur = null; drawDoc(); say(msg || '', kind); }
  function showDocEntry(dir, x, saved) {
    st.mode = 'doc';
    st.pops = [];
    st.doc = saved && saved.xid === x.id && saved.dir === dir ? saved : { xid: x.id, name: x.name, dir, uuid: uuid(), lines: [] };
    st.doc.name = x.name;
    st.cur = null;
    st.dsel = -1;
    ui.openWindow(docTitle(), docHtml(), 'exchange');
    bind();
    drawDoc();
    say(st.doc.lines.length ? 'فيه ' + st.doc.lines.length + ' صنف لسه ماتحفظوش: «انهاء» يحفظهم' :
      dir === 'out' ? 'اكتب كود الصنف أو اسمه، وEnter. الصلاحية بتتختار من اللي عليها رصيد' : 'اكتب كود الصنف أو اسمه، وEnter. الصلاحية شهر/سنة (07/28)');
  }
  function startDoc(dir) {
    const x = current();
    if (!x) { say('اختار العملية الأول (أو «اضافة عملية»)', 'ag-err'); return; }
    if (x.settled) { say('هذه العملية منتهية لايمكن صرف او استقبال بضاعة لها', 'ag-err'); return; }   // نص فارما فلاي
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) { saved = null; }
    // زي فارما فلاي: صرف أو استقبال لسه ماتحفظش لازم يخلص الأول (عشان مايضيعش)
    if (saved && Array.isArray(saved.lines) && saved.lines.length && (saved.xid !== x.id || saved.dir !== dir)) {
      say('توجد عملية تبادل - ' + (saved.dir === 'out' ? 'صرف' : 'استقبال') + ' بضائع يجب انهائها اولا («' + saved.name + '»)', 'ag-err');
      return;
    }
    showDocEntry(dir, x, saved && Array.isArray(saved.lines) ? saved : null);
  }

  // الصنف
  const words = (q) => q.split(/[\s,()*"\\%_]+/).filter(Boolean).slice(0, 6);
  function findItems(q) {
    const ws = words(q);
    if (!ws.length) return Promise.resolve([]);
    const cols = 'id,name_en,name_ar,public_price,onhand_units';
    const conds = ws.map((t) => 'or(name_en.ilike.*' + t + '*,name_ar.ilike.*' + t + '*)');
    return ui.call('/v_item_list?select=' + cols + '&active=eq.true&and=' + encodeURIComponent('(' + conds.join(',') + ')') + '&order=name_en.asc&limit=61')   // 61: عشان نعرف إن فيه أكتر من اللي بيتعرض
      .then((rows) => M.soundItems(ui, q, cols, rows));
  }
  function openFind(q) {
    const p = popup('find', 'بحث عن صنف', '<div class="sa-line"><label for="xcFindQ">الاسم</label><input id="xcFindQ" type="text" dir="auto" autocomplete="off" spellcheck="false">' +
      M.mic('#xcFindQ', 'قول اسم الصنف') + '</div><div class="sa-list aj-pick"><table><thead><tr><th>الكود</th><th>اسم الصنف</th><th>سعر البيع</th><th>الرصيد</th></tr></thead><tbody></tbody></table></div>', true);
    p.typing = true;
    let list = [], at = 0, seq = 0, timer = 0, fresh = true, want = false;   // fresh: القايمة دي بتاعة المكتوب. want: Enter اتداس قبل النتيجة
    const input = p.q('#xcFindQ'), body = p.q('tbody');
    const draw = () => {
      body.innerHTML = list.slice(0, 60).map((r, i) => '<tr data-k="' + i + '"' + (i === at ? ' class="on"' : '') + '><td dir="ltr">' + esc(r.id) + '</td><td dir="auto">' + M.pic(r.id) + esc(r.name_en) +
        '</td><td dir="ltr">' + n2(cents(r.public_price)) + '</td><td dir="ltr">' + esc(r.onhand_units == null ? '' : Number(r.onhand_units)) + '</td></tr>').join('') +
        (list.length > 60 ? '<tr class="sa-more"><td colspan="4" class="ag-muted">فيه أصناف تانية: اكتب حروف أكتر من الاسم</td></tr>' : '') ||
        (input.value.trim() ? '<tr><td colspan="4" class="sc-empty">مفيش نتايج</td></tr>' : '');
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const pick = (i) => { const r = list[i]; if (!r) return; close(p); code(String(r.id)); };
    const run = () => {
      const t = ascii(input.value).trim(), my = ++seq; fresh = false;
      if (!t) { list = []; fresh = true; want = false; draw(); return; }
      findItems(t).then((rows) => { if (my === seq && st.pops.indexOf(p) >= 0) { list = rows || []; at = 0; fresh = true; draw(); if (want) { want = false; if (list.length === 1 && !list.bySound) pick(0); } } })
        .catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
    };
    input.addEventListener('input', () => { fresh = false; want = false; clearTimeout(timer); timer = setTimeout(run, 200); });
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) pick(Number(tr.getAttribute('data-k'))); });
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = Math.max(0, Math.min(Math.min(list.length, 60) - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); draw(); return true; }
      if (e.key === 'Enter') { if (fresh) pick(at); else { want = true; clearTimeout(timer); run(); } return true; }
      return false;
    };
    p.run = (t) => { input.value = t || ''; run(); };
    input.focus();
    if (q) p.run(q);
    return p;
  }
  function code(text) {
    const q = ascii(text).trim();
    if (!q || st.busy) return;
    if (!/^\d{1,15}$/.test(q) && !/^[0-9A-Za-z\-]{6,40}$/.test(q)) { openFind(q); return; }
    st.busy = true;
    say('');
    rpc('adjust_item', { q }).then((it) => {
      st.busy = false;
      if (!mine() || st.mode !== 'doc') return;
      if (!it) { if (/^\d{1,6}$/.test(q)) { say('مفيش صنف بالكود ده', 'ag-err'); home(); } else openFind(q); return; }
      if (it.track_stock === false) { say('«' + it.name_en + '» مالوش رصيد في المخزن', 'ag-err'); home(); return; }
      const parts = Number(it.pack_parts) || 1;
      const variable = it.price == null;
      const batches = (it.batches || []).filter((b) => Number(b.qty) > 0);
      if (st.doc.dir === 'out' && !batches.length) { say('«' + it.name_en + '» مالوش رصيد يخرج', 'ag-err'); home(); return; }
      st.cur = { item: Object.assign({}, it, { pack_parts: parts }), step: variable ? 'price' : 'qty', price: variable ? null : Number(it.price), variable, batches };
      drawDoc();
      if (!it.active) say('«' + it.name_en + '» متوقف (ملغى) في تعريف الأصناف', 'ag-err');
      else if (variable) say('«' + it.name_en + '» مالوش سعر: اكتب سعر العلبة');
      else if (st.doc.dir === 'out') say('الموجود: ' + batches.map((b) => (b.expiry ? month(b.expiry) + ' ← ' : '') + packsText(b.qty, parts)).join(' · '));
    }).catch((e) => { st.busy = false; if (e.message !== '401') say(e.message, 'ag-err'); });
  }
  const packsText = (u, parts) => { u = Number(u) || 0; const p = Math.floor(u / parts), r = u - p * parts; return p + (parts > 1 && r ? ' + ' + r : '') + ' علبة'; };
  const amount = (s, whole) => { const t = numText(s); if (t === '') return 0; return (whole ? /^\d{1,6}$/ : /^\d{1,7}(\.\d{1,2})?$/).test(t) ? Number(t) : -1; };
  // 7/28 · 07/2028 · 0728 · 2028-07 → 2028-07
  function parseMonth(s) {
    const t = ascii(s).trim().replace(/[\\.\-\s]+/g, '/');
    let m = /^(\d{1,2})\/(\d{2}|\d{4})$/.exec(t), mm, yy;
    if (m) { mm = Number(m[1]); yy = Number(m[2]); }
    else if ((m = /^(\d{4})\/(\d{1,2})$/.exec(t))) { yy = Number(m[1]); mm = Number(m[2]); }
    else if ((m = /^(\d{2})(\d{2}|\d{4})$/.exec(t) || /^(\d)(\d{2})$/.exec(t))) { mm = Number(m[1]); yy = Number(m[2]); }   // 052028 و0528 و528 زي المشتريات
    else return null;
    if (yy < 100) yy += 2000;
    if (mm < 1 || mm > 12 || yy < 2000 || yy > 2099) return null;
    return yy + '-' + (mm < 10 ? '0' : '') + mm;
  }
  function addLine() {
    const c = st.cur;
    st.doc.lines.push({ item_id: c.item.id, name: c.item.name_en, parts: c.item.pack_parts, price: c.price, variable: c.variable,
      packs: c.qty || 0, units: c.item.pack_parts > 1 ? (c.parts || 0) : 0, expiry: c.expiry || null });
    st.dsel = st.doc.lines.length - 1;
    st.doc.uuid = uuid();
    keep();
    reset('');
  }
  // الخروج: الصلاحية من اللي عليها رصيد (لو واحدة بس بتتاخد لوحدها)
  function pickExpiry() {
    const c = st.cur, parts = c.item.pack_parts, need = (c.qty || 0) * parts + (c.parts || 0);
    const rows = c.batches;
    if (rows.length === 1 && !rows[0].expiry) {
      if (Number(rows[0].qty) < need) { say('الكمية أكتر من الموجود (' + packsText(rows[0].qty, parts) + ')', 'ag-err'); c.step = 'qty'; c.parts = null; drawDoc(); return; }
      c.expiry = null; addLine(); return;
    }
    if (rows.length === 1) {
      if (Number(rows[0].qty) < need) { say('الكمية أكتر من الموجود بصلاحية ' + month(rows[0].expiry) + ' (' + packsText(rows[0].qty, parts) + ')', 'ag-err'); c.step = 'qty'; c.parts = null; drawDoc(); return; }
      c.expiry = rows[0].expiry; addLine(); return;
    }
    const p = popup('expiry', 'الصلاحية: ' + c.item.name_en, '<div class="sa-list aj-pick"><table><thead><tr><th>الصلاحية</th><th>الموجود</th></tr></thead><tbody>' +
      rows.map((b, i) => '<tr data-k="' + i + '"><td dir="ltr">' + esc(b.expiry ? month(b.expiry) : 'من غير صلاحية') + '</td><td>' + esc(packsText(b.qty, parts)) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<p class="sa-msg" data-err role="status"></p>');
    pickList(p, rows.length, (i) => {
      const b = rows[i];
      if (Number(b.qty) < need) { p.q('[data-err]').textContent = 'الكمية أكتر من الموجود بالصلاحية دي'; p.q('[data-err]').className = 'sa-msg ag-err'; return; }
      close(p);
      c.expiry = b.expiry || null;
      addLine();
    });
    p.esc = () => { close(p); c.step = 'qty'; c.parts = null; drawDoc(); };
  }
  function enter(step, text) {
    const c = st.cur;
    if (step === 'code') { code(text); return; }
    const parts = c.item.pack_parts;
    if (step === 'price') {
      const v = amount(text);
      if (v <= 0) { say('اكتب سعر العلبة', 'ag-err'); home(); return; }
      c.price = v; c.step = 'qty'; say(''); drawDoc(); return;
    }
    if (step === 'expiry') {
      const t = ascii(text).trim();
      if (!t && c.item.has_expiry !== true) { c.expiry = null; addLine(); return; }
      const m = parseMonth(t);
      if (!m) { say('الصلاحية شهر/سنة، زي 07/28', 'ag-err'); home(); return; }
      c.expiry = m; addLine(); return;
    }
    const n = amount(text, true);
    if (step === 'qty') {
      if (n < 0) { say('الكمية رقم صحيح', 'ag-err'); home(); return; }
      c.qty = n; say('');
      if (parts > 1) { c.step = 'parts'; drawDoc(); return; }
    } else {
      if (n < 0 || n >= parts) { say('الأجزاء أقل من ' + parts, 'ag-err'); home(); return; }
      c.parts = n; say('');
    }
    if (!(c.qty || 0) && !(c.parts || 0)) { c.step = 'qty'; c.parts = null; drawDoc(); say('اكتب الكمية', 'ag-err'); return; }
    if (st.doc.dir === 'out') { pickExpiry(); return; }
    if (c.item.has_expiry === false) { c.expiry = null; addLine(); return; }
    c.step = 'expiry';
    drawDoc();
    say(c.item.has_expiry ? 'اكتب الصلاحية (شهر/سنة)' : 'الصلاحية (شهر/سنة)، أو Enter من غيرها');
  }
  function removeLine() {
    if (st.dsel < 0 || st.dsel >= st.doc.lines.length) { say('اختار السطر الأول', 'ag-err'); return; }
    st.doc.lines.splice(st.dsel, 1);
    st.dsel = Math.min(st.dsel, st.doc.lines.length - 1);
    st.doc.uuid = uuid();
    keep();
    reset('');
  }
  // سطر لسه بيتكتب (الكمية أو الصلاحية): الحفظ كان بيعدّي من غيره ومحدش ياخد باله
  const half = () => { if (!st.cur || !st.cur.step) return false; say('كمّل السطر اللي بتكتبه (Enter)، أو امسحه بـEsc', 'ag-err'); home(); return true; };
  function saveDoc() {
    if (st.busy) return;
    const d = st.doc;
    if (!d.lines.length) { say('مفيش أصناف', 'ag-err'); home(); return; }
    st.busy = true;
    say('بيتحفظ…');
    const p = { client_uuid: d.uuid, exchange_id: d.xid, direction: d.dir,
      lines: d.lines.map((l) => ({ item_id: l.item_id, packs: l.packs || 0, units: l.units || 0, price: l.variable ? l.price : null, expiry: l.expiry || null })) };
    rpc('save_exchange_doc', { p }).then((r) => {
      st.busy = false;
      const xid = d.xid, what = d.dir === 'out' ? 'صرف البضائع' : 'استلام البضائع';
      st.doc = null;
      keep();
      if (!mine()) return;
      showList(xid, 'اتحفظ ' + what + ' (' + r.no + ') — الاجمالى ' + n2(cents(r.total)) + (r.repeat ? ' (كان متحفظ قبل كده)' : ''), 'ag-ok');
    }).catch((e) => { st.busy = false; if (e.message !== '401' && mine()) { say('ماتحفظش: ' + e.message, 'ag-err'); home(); } });
  }
  // «انهاء» زي فارما فلاي: «حفظ العملية؟» الأول («نعم» عليها المؤشر)
  function finishDoc() {
    if (st.busy || !st.doc || half()) return;
    if (!st.doc.lines.length) { say('مفيش أصناف', 'ag-err'); home(); return; }
    ask('حفظ العملية؟', saveDoc, null, true);
  }
  // «خروج» من المستند: يرجع للعمليات (ويسأل لو فيه أصناف ماتحفظتش)
  function back() {
    const d = st.doc;
    if (d && d.lines.length) {
      if (half()) return;
      ask('حفظ ' + (d.dir === 'out' ? 'صرف البضائع' : 'استلام البضائع') + ' ده؟', saveDoc, () => ask('الغاء المدخلات وعدم حفظها؟', () => { st.doc = null; keep(); showList(d.xid); }), true);
      return;
    }
    showList(d ? d.xid : null);
  }

  // ------------------------------------------------------------------ الفتح والكيبورد
  function bind() {
    const body = ui.body();
    body.addEventListener('click', (e) => {
      if (e.target.closest('.sa-shade')) return;
      const t = e.target.closest('[data-tab]');
      if (t) { st.tab = t.getAttribute('data-tab'); st.sel = 0; drawList(); return; }
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'add') addOp(); else if (a === 'delete') deleteOp(); else if (a === 'rename') renameOp(); else if (a === 'moves') movesBox();
        else if (a === 'follow') followBox(); else if (a === 'out' || a === 'in') startDoc(a); else if (a === 'print') printMoves();
        else if (a === 'exit') ui.closeWindow(); else if (a === 'back') back(); else if (a === 'del') removeLine(); else if (a === 'save') finishDoc();
        return;
      }
      if (e.target.closest('[data-say]')) { M.say(openFind().q('[data-voice]')); return; }
      const tr = e.target.closest('tr[data-i]');
      if (!tr) return;
      const i = Number(tr.getAttribute('data-i'));
      if (st.mode === 'list') { st.sel = i; drawList(); } else { st.dsel = i; body.querySelectorAll('tr[data-i]').forEach((x) => x.classList.toggle('on', x === tr)); }
    });
    body.addEventListener('dblclick', (e) => { if (st.mode === 'list' && e.target.closest('tr[data-i]')) movesBox(); });
    const list = body.querySelector('.xc-list');
    if (list) list.tabIndex = 0;
  }
  function open(u) {
    ui = u;
    st = { mode: 'list', tab: 'cur', list: [], sel: 0, pops: [], busy: false, user: (u.session && u.session.username) || '', pharmacy: '', doc: null, cur: null, dsel: -1 };
    const sp = (ui && ui.session && ui.session.perms) || {};
    if (role() === 'manager' && sp.exchange === false) {
      u.openWindow('عمليات تبادل البضائع', '<div class="ag-soon"><p class="ag-soon-h">غير مسموح لك اجراء تبادل</p><p>الصلاحية من «برنامج المستخدمين».</p></div>', 'exchange-denied');
      return;
    }
    if (!/^(owner|manager)$/.test(role())) {
      u.openWindow('عمليات تبادل البضائع', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير</p><p>دورك (' + u.esc(u.roleName(role())) + ') مايفتحهاش.</p></div>', 'exchange-denied');
      return;
    }
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) { saved = null; }
    showList(saved && saved.xid ? saved.xid : null, saved && saved.lines && saved.lines.length ?
      'فيه ' + (saved.dir === 'out' ? 'صرف' : 'استلام') + ' بضائع لـ «' + saved.name + '» لسه ماتحفظش: «' + (saved.dir === 'out' ? 'خروج بضائع' : 'دخول بضائع') + '» يرجّعه' : null);
    ui.call('/settings?select=pharmacy_name').then((r) => { if (r && r[0]) st.pharmacy = r[0].pharmacy_name || ''; }).catch(() => { /* اسم الصيدلية مش ضروري */ });
  }
  window.AgzaScreens.exchange = open;

  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { top.esc(); stop(); } else if (top.key && top.key(e)) stop(); else if (top.typing) e.stopImmediatePropagation(); else if (e.key !== 'Tab') stop();
      return;
    }
    if (st.mode === 'list') {
      const rows = shown();
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { if (rows.length) { st.sel = Math.max(0, Math.min(rows.length - 1, st.sel + (e.key === 'ArrowDown' ? 1 : -1))); drawList(); } stop(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { st.tab = st.tab === 'cur' ? 'old' : 'cur'; st.sel = 0; drawList(); stop(); }
      else if (e.key === 'Enter') { if (!(document.activeElement && document.activeElement.closest('button'))) { movesBox(); stop(); } }
      else if (e.key === 'Insert') { addOp(); stop(); }
      else if (e.key === 'F2') { renameOp(); stop(); }
      else if (e.key === 'Delete') { deleteOp(); stop(); }
      else if (e.key === 'Escape') { closeAll(); ui.closeWindow(); stop(); }
      return;
    }
    const a = document.activeElement;
    const input = a && a.classList && a.classList.contains('aj-in') ? a : null;
    if (e.key === 'Escape') {
      if (st.cur) reset(''); else if (input && input.value) input.value = ''; else back();
      stop();
    } else if (e.key === 'Enter' && input) { enter(input.getAttribute('data-step'), input.value); stop(); }
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && st.doc.lines.length) {
      st.dsel = Math.max(0, Math.min(st.doc.lines.length - 1, (st.dsel < 0 ? st.doc.lines.length - 1 : st.dsel) + (e.key === 'ArrowDown' ? 1 : -1)));
      ui.win().querySelectorAll('tr[data-i]').forEach((x, i) => x.classList.toggle('on', i === st.dsel));
      stop();
    } else if (e.key === 'Delete' && (!input || !input.value)) { removeLine(); stop(); }
  }, true);
})();
