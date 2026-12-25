/* أجزا (2026-12-11): «مبيعات نقدية لم تسدد» (قايمة مبيعات) و«المبيعات المحفوظة» (من شاشة البيع: خيارات ← 7)، زي فارما فلاي:
   frmPosPartialSavedTickets («المبيعات المحفوظة»: «اكتب جزء من الاسم المراد البحث عنه» و«استلام نقدية» ← «ادخل المبلغ المراد دفعه من تحت حساب
   العملية المحفوظة») و frmPosPendingCash («عمليات البيع الغير مسددة» بتتحدّث لوحدها، و«اتمام العملية» ← «استلام نقدية مبيعات نقدية»: المدفوع والباقى).
   البيعة بباقي بتتعمل من «انهاء ← حفظ مع استلام جزء من الثمن» (أو F4 في شباك «مبيعات نقدية»)، والبيعة اللي مستنية الكاشير من «كاشير منفصل».
   لمستنا: الاتنين في شاشة واحدة بفلتر النوع، اجمالى الباقى تحت، الاسكانر بيقرا رقم الفاتورة من البون فيفتح استلامها على طول، «الحركة» بكل استلام
   والباقي بعده، وإيصال للاستلام. الفلوس بتدخل درج «نقدي». الدفتر: ph.open_sales_list / open_sale_detail / open_sale_collect. */
window.AgzaFile(function () {   // كل شباك بنسخته: «مبيعات نقدية لم تسدد» و«المبيعات المحفوظة» مفتوحين مع بعض
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  let ui = null;
  let st = null;      // { list, sel, pops, busy, all, kind, info, timer }
  const esc = (s) => ui.esc(s);
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.isConnected && w.getAttribute('data-kind') === 'unpaid'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#upMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say(e.message || String(e), 'ag-err'); };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const plain = (n) => Number(n || 0).toFixed(2);
  const cents = (n) => Math.round(Number(n || 0) * 100);
  const ascii = (s) => String(s || '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
  const isNum = (t) => /^\d+(\.\d{1,2})?$/.test(ascii(t).trim());
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)));
  const when = (t) => {
    if (!t) return '';
    const d = new Date(t);
    if (isNaN(d)) return String(t).slice(0, 16);
    const p = (x) => (x < 10 ? '0' : '') + x;
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  };
  const KIND = { partial: 'جزء من الثمن', cashier: 'الكاشير' };
  const TITLE = { partial: 'المبيعات المحفوظة', cashier: 'عمليات البيع الغير مسددة', '': 'مبيعات نقدية لم تسدد' };
  // «اكتب جزء من الاسم المراد البحث عنه» (أو رقم الفاتورة من البون)
  const rows = () => {
    const q = ascii((($q('#upFind') || {}).value || '')).trim(), F = window.AskerFuzzy;
    const fold = (s) => (F ? F.fold(String(s || '')) : String(s || '').toLowerCase());
    return q ? (st.list || []).filter((r) => fold(r.name).indexOf(fold(q)) >= 0 || String(r.no || '').toUpperCase().indexOf(q.toUpperCase()) >= 0) : (st.list || []);
  };
  const here = () => rows()[st.sel] || null;

  function html() {
    const b = (act, label, key) => '<button type="button" class="it-btn" data-act="' + act + '">' + label + (key ? ' <kbd>[' + key + ']</kbd>' : '') + '</button>';
    return '<div class="sa sc up">' +
      '<div class="sc-body"><div class="sc-side">' + b('collect', 'استلام نقدية', 'Enter') + b('moves', 'الحركة', 'F4') + b('print', 'طباعة الفاتورة', 'F5') +
        b('exit', 'خروج', 'Esc') + '</div>' +
        '<div class="sc-main"><div class="mic-row"><label class="sa-f"><span>اكتب جزء من الاسم المراد البحث عنه، أو امسح البون</span>' +
          '<input id="upFind" type="search" dir="auto" autocomplete="off"></label>' + window.AgzaMedia.mic('#upFind', 'قول اسم العملية') + '</div>' +
          '<div class="up-tools"><label class="up-kindf">النوع <select id="upKind"><option value="">الكل</option><option value="partial">جزء من الثمن</option>' +
            '<option value="cashier">الكاشير</option></select></label>' +
            '<label class="gc-all"><input id="upAll" type="checkbox"> كل العمليات (حتى اللي اتسددت)</label></div>' +
          '<div class="sa-list sc-list up-list"><table><thead><tr><th>اسم العملية</th><th>رقم الفاتورة</th><th>التاريخ</th><th>الاجمالى</th><th>المدفوع</th>' +
          '<th>الباقى</th><th>البياع</th></tr></thead><tbody></tbody><tfoot></tfoot></table></div></div></div>' +
      '<p id="upMsg" class="sa-msg" role="status"></p><div class="sa-pops"></div></div>';
  }
  function render(keepId) {
    const body = $q('.up-list tbody');
    if (!body) return;
    const find = $q('#upFind');
    if (keepId != null && find && document.activeElement !== find && !rows().some((r) => r.id === keepId)) find.value = '';   // اللي بيتكتب دلوقتي مابيتمسحش
    const list = rows();
    if (keepId != null) { const k = list.findIndex((r) => r.id === keepId); if (k >= 0) st.sel = k; }
    st.sel = clamp(st.sel, 0, Math.max(0, list.length - 1));
    body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '" class="' + (i === st.sel ? 'on' : '') + (Number(r.left) > 0 ? '' : ' up-done') + '">' +
      '<td dir="auto">' + esc(r.name || '') + (st.kind ? '' : ' <span class="gc-st">' + KIND[r.kind] + '</span>') +
        (Number(r.left) > 0 ? '' : ' <span class="gc-st">اتسددت</span>') + '</td>' +
      '<td dir="ltr">' + esc(r.no) + '</td><td dir="ltr">' + esc(when(r.at)) + '</td><td dir="ltr">' + money(r.total) + '</td><td dir="ltr">' + money(r.paid) + '</td>' +
      '<td dir="ltr"><b>' + money(r.left) + '</b></td><td dir="auto">' + esc(r.by || '') + '</td></tr>').join('') ||
      '<tr><td colspan="7" class="sc-empty">' + (!st.list ? 'بجيب…' : st.kind === 'partial' ? 'لا توجد اى مبيعات محفوظة' : 'مفيش مبيعات نقدية مستنية الدفع') + '</td></tr>';
    // لمستنا: اجمالى الباقى اللي لسه برّه
    const open = list.filter((r) => Number(r.left) > 0);
    const foot = $q('.up-list tfoot');
    if (foot) foot.innerHTML = list.length ? '<tr><th colspan="7">اجمالى الباقى (' + open.length + ' عملية): <b dir="ltr">' +
      money(open.reduce((a, r) => a + Number(r.left || 0), 0)) + '</b></th></tr>' : '';
    const row = here(), set = (a, off) => { const x = $q('[data-act="' + a + '"]'); if (x) x.disabled = off; };
    set('collect', !row || !(Number(row.left) > 0));
    set('moves', !row);
    set('print', !row);
    const on = body.querySelector('tr.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  const home = () => { if (mine() && !st.pops.length) { const x = $q('.up-list'); if (x) x.focus({ preventScroll: true }); } };
  function load(keepId) {
    const mineNow = st, my = st.nth = (st.nth || 0) + 1;
    return rpc('open_sales_list', { p: { kind: st.kind || null, all: st.all } })
      .then((list) => { if (st !== mineNow || mineNow.nth !== my || !mine()) return; st.list = list || []; render(keepId); })
      .catch(fail);
  }

  function popup(title, inner, wide) {
    const shade = document.createElement('div');
    shade.className = 'sa-shade';
    shade.innerHTML = '<div class="sa-pop' + (wide ? ' wide' : '') + '" role="dialog" aria-label="' + esc(title) + '"><div class="sa-popbar"><b dir="auto">' + esc(title) +
      '</b><button type="button" class="sa-x1" data-close aria-label="قفل">×</button></div><div class="sa-in">' + inner + '</div></div>';
    $q('.sa-pops').appendChild(shade);
    const p = { shade, key: null, q: (s) => shade.querySelector(s) };
    shade.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(p); });
    st.pops.push(p);
    return p;
  }
  function close(p) {
    const i = st.pops.indexOf(p);
    if (i < 0) return;
    st.pops.splice(i, 1);
    p.shade.remove();
    home();
  }
  function ask(text, yes) {
    const p = popup('تأكيد', '<p class="sa-qtext" dir="auto">' + esc(text) + '</p><div class="sa-acts"><button type="button" class="it-btn" data-yes>نعم</button><button type="button" class="it-btn it-soft" data-close data-no>لا</button></div>');
    const y = p.q('[data-yes]'), n = p.q('[data-no]');
    y.onclick = () => { close(p); yes(); };
    y.focus();
    p.key = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (e.code === 'KeyY') { y.click(); return true; }
      if (e.code === 'KeyN') { n.click(); return true; }
      if (e.key === 'Enter') { (document.activeElement === n ? n : y).click(); return true; }
      return false;
    };
  }
  const info = () => (st.info ? Promise.resolve(st.info) : rpc('receipt_info').then((i) => { st.info = i || {}; return st.info; }).catch(() => ({})));

  // «استلام نقدية»: جزء من الثمن = أي مبلغ لحد الباقي؛ الكاشير = البيعة كلها، والمدفوع بيطلّع الباقى للعميل
  function collect(row) {
    if (!row || !(Number(row.left) > 0)) return;
    say('');
    const cash = row.kind === 'cashier', left = cents(row.left);
    const big = (label, attr) => '<label class="sa-f"><span>' + label + '</span><output class="up-big" ' + attr + ' dir="ltr"></output></label>';
    const p = popup(cash ? 'استلام نقدية مبيعات نقدية' : 'استلام نقدية',
      '<p class="up-who" dir="auto">' + esc(row.name || (cash ? 'بيعة للكاشير' : '')) + ' · <bdi dir="ltr">' + esc(row.no) + '</bdi></p>' +
      big(cash ? 'قيمة المبيعات' : 'الباقى على العملية', 'data-left') +
      (cash ? '' : '<p class="ag-muted">ادخل المبلغ المراد دفعه من تحت حساب العملية المحفوظة</p>') +
      '<label class="sa-f"><span>' + (cash ? 'المدفوع' : 'المبلغ') + '</span><input data-amt type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="' + plain(row.left) + '"></label>' +
      big(cash ? 'الباقى' : 'الباقى بعدها', 'data-rest') +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>' + (cash ? 'اتمام' : 'استلام') + ' (Enter)</button>' +
      '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    const amt = p.q('[data-amt]'), rest = p.q('[data-rest]'), err = (t) => { p.q('.sa-err').textContent = t || ''; };
    p.q('[data-left]').textContent = money(row.left);
    const calc = () => {
      const t = amt.value.trim(), v = isNum(t) ? cents(ascii(t)) : null;
      rest.textContent = v == null ? '—' : money((cash ? v - left : left - v) / 100);
      rest.classList.toggle('short', v != null && (cash ? v < left : v > left));
      return v;
    };
    amt.addEventListener('input', () => { err(''); calc(); });
    const uid = uuid();
    const ok = () => {
      if (st.busy) return;
      const v = calc();
      if (v == null) { err('اكتب المبلغ أرقام بس'); amt.select(); return; }
      if (v <= 0) { err('المبلغ لازم يبقى أكبر من صفر'); amt.select(); return; }
      if (cash && v < left) { err('المدفوع أقل من قيمة المبيعات'); amt.select(); return; }
      if (!cash && v > left) { err('المبلغ أكتر من الباقي على العملية (' + money(row.left) + ')'); amt.select(); return; }
      st.busy = true;
      err('');
      rpc('open_sale_collect', { p: { client_uuid: uid, sale_id: row.id, amount: plain((cash ? left : v) / 100) } }).then((r) => {
        st.busy = false;
        close(p);
        // البون خلص: رقمه بيتشال من البحث على طول، مش لما القايمة توصل (البون اللي بعده كان بيتكتب جنبه)
        if (!(Number(r.left) > 0)) { row.left = 0; const f = $q('#upFind'); if (f && f.value && !st.all) f.value = ''; render(row.id); }
        const change = cash ? v - left : 0;
        const done = (r.repeat ? 'الاستلام ده اتسجل قبل كده: ' : 'اتسجل: ') + 'استلام ' + money(r.amount) + ' · فاتورة ' + r.no +
          (Number(r.left) > 0 ? ' · الباقى ' + money(r.left) : ' · اتسددت') + (change > 0 ? ' · الباقى للعميل ' + money(change / 100) : '');
        say(done, 'ag-ok');
        // «فتح درج النقدية» (اعدادات فلاى، للجهاز ده): الفلوس اللي اتاستلمت داخلة الدرج
        if (window.AgzaDrawer) window.AgzaDrawer.open().then((d) => { if (!d.ok) say(done + ' · ' + d.error, 'ag-err'); });
        return load(row.id).then(() => {
          if (cash) return info().then((i) => { if (i.after_cash !== false) printSale(row.id, i); });   // البون اتقفل: الإيصال بأصنافه عند الكاشير
          ask('تطبع إيصال الاستلام؟', () => info().then((i) => window.AgzaReceipt && window.AgzaReceipt.printCollect(Object.assign({ at: new Date().toISOString(),
            by: (ui.session && ui.session.name) || '' }, r), i, home)));
        });
      }).catch((e) => { st.busy = false; err(e.message); });
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => (e.key === 'Enter' && !(e.target.closest && e.target.closest('button[data-close]')) ? (ok(), true) : false);
    calc();
    amt.focus(); amt.select();
  }

  // «الحركة»: وقت البيع وكل «استلام نقدية» والباقي بعده
  function moves(row) {
    if (!row) return;
    const p = popup('حركة فاتورة ' + row.no + (row.name ? ' · ' + row.name : ''), '<div class="sa-list gc-moves"><table><thead><tr><th>الوقت</th><th>الحركة</th><th>المبلغ</th>' +
      '<th>الباقى بعدها</th><th>المستخدم</th></tr></thead><tbody><tr><td colspan="5">بجيب…</td></tr></tbody></table></div><p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-close>خروج</button></div>', true);
    p.q('.sa-acts [data-close]').focus();
    rpc('open_sale_detail', { p_id: row.id }).then((d) => {
      if (st.pops.indexOf(p) < 0) return;
      p.q('tbody').innerHTML = (d.moves || []).map((m) => '<tr><td dir="ltr">' + esc(when(m.at)) + '</td><td>' + esc(m.what) + '</td><td dir="ltr">' + money(m.amount) + '</td>' +
        '<td dir="ltr">' + money(m.left) + '</td><td dir="auto">' + esc(m.by || '') + '</td></tr>').join('');
    }).catch((e) => { p.q('.sa-err').textContent = e.message; p.q('tbody').innerHTML = ''; });
  }

  // «طباعة الفاتورة»: إيصال البيعة بأصنافها، والمدفوع لحد دلوقتي والباقى
  function receiptOf(d) {
    const mmyy = (x) => (x ? String(x).slice(5, 7) + '/' + String(x).slice(2, 4) : '');
    return { kind: 'sale', how: Number(d.left) > 0 || d.kind === 'partial' ? 'partial' : 'cash', no: d.no, at: d.at, seller: d.by || '',
      // الضريبة = الصافى − (المجموع − الخصم): التفاصيل مابترجعهاش لوحدها
      gross: cents(d.subtotal), disc: cents(d.discount), vat: Math.max(0, cents(d.total) - cents(d.subtotal) + cents(d.discount) - cents(d.fee)), total: cents(d.total), paid: cents(d.paid), change: 0, open_name: d.name || '', pays: [],
      lines: (d.lines || []).map((l) => {
        const parts = Math.max(1, Number(l.parts) || 1), q = Number(l.qty) || 0, packs = Math.trunc(q / parts);
        return { id: l.item_id, name: l.name, price: q ? Math.round(Number(l.total) / q * parts * 100) : 0, packs, units: parts > 1 ? Math.round((q - packs * parts) * 100) / 100 : 0,
          parts, unit: l.unit, total: cents(l.total), x: mmyy(l.expiry) };
      }) };
  }
  function printSale(id, i) {
    return rpc('open_sale_detail', { p_id: id }).then((d) => { if (window.AgzaReceipt) window.AgzaReceipt.print(receiptOf(d), i || {}, home); }).catch(fail);
  }

  // الاسكانر بيكتب رقم الفاتورة من البون وبعده Enter: لو بيعة واحدة بالرقم ده يفتح استلامها
  function scan() {
    const q = ascii(($q('#upFind') || {}).value || '').trim().toUpperCase();
    if (!q) return false;
    const hit = (st.list || []).filter((r) => String(r.no || '').toUpperCase() === q);
    if (hit.length === 1) { st.sel = rows().indexOf(hit[0]); render(); if (Number(hit[0].left) > 0) collect(hit[0]); else say('تم التحصيل لهذا البون من قبل', 'ag-err'); return true; }
    if (/^[A-Z]+-\d{4}-\d+$/.test(q) && !rows().length) {
      rpc('open_sales_list', { p: { q, all: true } }).then((l) => {
        const r = (l || []).find((x) => String(x.no).toUpperCase() === q);
        say(r ? (Number(r.left) > 0 ? '' : 'تم التحصيل لهذا البون من قبل') : 'مفيش بيعة غير مسددة بالرقم ده', r && Number(r.left) > 0 ? '' : 'ag-err');
        const f = $q('#upFind');
        if (f && document.activeElement === f) f.select();
      }).catch(fail);
      return true;
    }
    return false;
  }

  function open(u, as) {
    ui = u;
    const kind = as === 'partial' ? as : '';
    if (st && st.timer) clearInterval(st.timer);
    st = { list: null, sel: 0, pops: [], busy: false, all: false, kind, info: null, timer: 0 };
    u.openWindow(TITLE[kind], html(), 'unpaid');
    const body = u.body();
    $q('.up-list').tabIndex = 0;
    $q('#upKind').value = kind;
    const act = (a) => {
      if (a === 'exit') u.closeWindow();
      else if (a === 'collect') collect(here());
      else if (a === 'moves') moves(here());
      else if (a === 'print' && here()) info().then((i) => printSale(here().id, i));
    };
    st.act = act;
    body.addEventListener('click', (e) => {
      if (!mine() || e.target.closest('.sa-shade')) return;
      const b = e.target.closest('[data-act]');
      if (b) { if (!b.disabled) act(b.getAttribute('data-act')); return; }
      const tr = e.target.closest('.up-list tr[data-k]');
      if (tr) { st.sel = Number(tr.getAttribute('data-k')); say(''); render(); home(); }
    });
    body.addEventListener('dblclick', (e) => { if (mine() && !st.pops.length && e.target.closest('.up-list tr[data-k]')) act('collect'); });
    $q('#upFind').addEventListener('input', () => { st.sel = 0; say(''); render(); });
    $q('#upKind').addEventListener('change', (e) => { st.kind = e.target.value; st.sel = 0; st.list = null; render(); load(); });
    $q('#upAll').addEventListener('change', (e) => { st.all = e.target.checked; st.sel = 0; st.list = null; render(); load(); });
    render();
    home();
    load().then(() => { const a = document.activeElement; if (!(a && a.matches('input[type="search"]') && ui.win() && ui.win().contains(a))) home(); });   // راح يكتب قبل ما القايمة توصل: المؤشر بيفضل معاه
    // بتتحدّث لوحدها كل 15 ثانية (فارما فلاي Timer1): البيعات اللي البياعين بيحفظوها بتظهر عند الكاشير
    const me = st;
    st.timer = setInterval(() => {
      if (st !== me) { clearInterval(me.timer); return; }   // اتفتحت من جديد: العداد القديم يقف
      if (mine() && !st.pops.length && !st.busy && document.visibilityState === 'visible') { const r = here(); load(r ? r.id : null); }
    }, 15000);
  }
  window.AgzaScreens.unpaid = open;

  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { stop(); close(top); return; }
      if (e.key === 'Enter' && e.target.closest && e.target.closest('button[data-close]')) { e.stopImmediatePropagation(); return; }
      if (top.key && top.key(e)) { stop(); return; }
      if (e.key !== 'Tab') e.stopImmediatePropagation();
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const inFind = e.target && e.target.id === 'upFind';
    // الأسهم في «النوع» بتغيّر اختيارها، مش السطر
    const step = e.target && e.target.tagName === 'SELECT' ? 0 : { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) { stop(); st.sel = clamp(st.sel + step, 0, Math.max(0, rows().length - 1)); say(''); render(); return; }
    if (e.key === 'Enter' && inFind && scan()) { stop(); return; }
    const k = { F4: 'moves', F5: 'print' }[e.key] || (e.key === 'Enter' ? 'collect' : '');
    if (k) { stop(); const b = $q('[data-act="' + k + '"]'); if (b && !b.disabled) st.act(k); }
  }, true);
});
