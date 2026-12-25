/* أجزا (2026-12-08): «بيانات المخازن» (Shift+F11): نسخة من شاشة فارما فلاي.
   جدول «اسم المخزن | ID | نوع المخزن»، و«اضافة» / «تعديل» / «حذف» / «جعل كافتراضى» / «هذا المخزن للأصناف منتهية الصلاحية» /
   «تقرير قيمة المخزون» (المجموع لكل مخزن، ومنه «تقرير المخزون بالأصناف» = شاشة فارما فلاي ReportStockValue / F7) / «خروج». «تحويل بضائع المخزن الى آخر» بيفتح شاشة التحويل (transfer.js) والمخزن ده «من».
   القراية لكل اللي بيبيع، والتعديل وقيمة المخزون للمالك والمدير. الدفتر: ph.store_list / store_save / store_delete / store_default / store_expired / store_value. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  let ui = null;
  let st = null;      // { list, sel, pops, busy }
  const esc = (s) => ui.esc(s);
  const manager = () => /^(owner|manager)$/.test((ui && ui.session && ui.session.role) || '');
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'stores'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#stMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say(e.message || String(e), 'ag-err'); };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // «اكتب جزء من الاسم المراد البحث عنه» زي فارما فلاي
  const rows = () => {
    const q = (($q('#stFind') || {}).value || '').trim(), F = window.AskerFuzzy;
    const fold = (s) => (F ? F.fold(String(s || '')) : String(s || '').toLowerCase());
    return q ? (st.list || []).filter((r) => fold(r.name).indexOf(fold(q)) >= 0) : (st.list || []);
  };
  const here = () => rows()[st.sel] || null;

  function html() {
    const b = (act, label, key) => '<button type="button" class="it-btn" data-act="' + act + '">' + label + (key ? ' <kbd>[' + key + ']</kbd>' : '') + '</button>';
    return '<div class="sa sc">' +
      '<div class="sc-body"><div class="sc-side">' + b('add', 'اضافة', 'Ins') + b('edit', 'تعديل') + b('del', 'حذف') + b('def', 'جعل كافتراضى') +
        b('exp', 'هذا المخزن للأصناف منتهية الصلاحية') + b('hide', 'اخفاء محتويات المخزن') + b('move', 'تحويل بضائع المخزن الى آخر') +
        b('value', 'تقرير قيمة المخزون') + b('exit', 'خروج', 'Esc') + '</div>' +
        '<div class="sc-main"><div class="mic-row"><label class="sa-f"><span>اكتب جزء من الاسم المراد البحث عنه</span><input id="stFind" type="search" dir="auto" autocomplete="off"></label>' +
          window.AgzaMedia.mic('#stFind', 'قول اسم المخزن') + '</div><div class="sa-list sc-list st-list"><table><thead><tr><th>اسم المخزن</th><th class="sc-id">ID</th><th>نوع المخزن</th></tr></thead><tbody></tbody></table></div></div></div>' +
      '<p id="stMsg" class="sa-msg" role="status"></p><div class="sa-pops"></div></div>';
  }
  function render(keepId) {
    const body = $q('.st-list tbody');
    if (!body) return;
    // مخزن اتضاف أو اتعدل والبحث مخبّيه: البحث بيتفضى عشان يبان
    const find = $q('#stFind');
    if (keepId != null && find && document.activeElement !== find && !rows().some((r) => r.id === keepId)) find.value = '';   // اللي بيتكتب دلوقتي مابيتمسحش
    const list = rows();
    if (keepId != null) { const k = list.findIndex((r) => r.id === keepId); if (k >= 0) st.sel = k; }
    st.sel = clamp(st.sel, 0, Math.max(0, list.length - 1));
    body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '"' + (i === st.sel ? ' class="on"' : '') + '><td dir="auto">' + esc(r.name) + (r.default ? ' <span class="st-def">افتراضى</span>' : '') +
      '</td><td dir="ltr">' + esc(r.no) + '</td><td>' + (r.expired ? 'منتهى الصلاحية' : r.hidden ? 'محتوياته مخفية' : 'مخزن عادى') + '</td></tr>').join('') ||
      '<tr><td colspan="3" class="sc-empty">' + (st.list ? 'مفيش مخازن' : 'بجيب المخازن…') + '</td></tr>';
    const row = here(), set = (a, off) => { const x = $q('[data-act="' + a + '"]'); if (x) x.disabled = off; };
    set('add', !manager());
    set('edit', !row || !manager());
    set('del', !row || !manager() || !!row.default);
    set('def', !row || !manager() || !!row.default || !!row.expired || !!row.hidden);
    set('exp', !row || !manager() || !!row.default);
    set('value', !manager());
    set('hide', !row || !manager() || !!row.default || !!row.expired);
    const h = $q('[data-act="hide"]');
    if (h) h.textContent = row && row.hidden ? 'اظهار محتويات المخزن' : 'اخفاء محتويات المخزن';
    set('move', !row || !/^(owner|manager|pharmacist)$/.test((ui.session && ui.session.role) || '') || !window.AgzaScreens.stocktransfer);
    const x = $q('[data-act="exp"]');
    if (x) x.textContent = row && row.expired ? 'رجّعه مخزن عادى' : 'هذا المخزن للأصناف منتهية الصلاحية';
    const on = body.querySelector('tr.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  const home = () => { if (mine() && !st.pops.length) { const x = $q('.st-list'); if (x) x.focus({ preventScroll: true }); } };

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
    n.focus();
    p.key = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (e.code === 'KeyY') { y.click(); return true; }
      if (e.code === 'KeyN') { n.click(); return true; }
      if (e.key === 'Enter') { (document.activeElement === y ? y : n).click(); return true; }
      return false;
    };
  }
  function openName(row) {
    say('');
    const p = popup(row ? 'تعديل اسم المخزن' : 'اضافة مخزن', '<div class="mic-row"><label class="sa-f"><span>ادخل الاسم المراد اضافته</span><input data-name type="text" dir="auto" autocomplete="off" maxlength="80" value="' +
      esc(row ? row.name : '') + '"></label>' + window.AgzaMedia.mic('.sa-pop input[data-name]', 'قول اسم المخزن') + '</div><p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-ok>OK</button><button type="button" class="it-btn it-soft" data-close>Cancel</button></div>');
    const box = p.q('[data-name]');
    const ok = () => {
      if (st.busy) return;
      st.busy = true;
      rpc('store_save', { p_id: row ? row.id : null, p_name: box.value }).then((r) => {
        st.busy = false; st.list = r.list; close(p); render(r.id); say('اتحفظ', 'ag-ok');
      }).catch((e) => { st.busy = false; p.q('.sa-err').textContent = e.message; });
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => (e.key === 'Enter' && e.target === box ? (ok(), true) : false);
    box.focus(); box.select();
  }
  const act = (name, body, done) => rpc(name, body).then((list) => { st.list = list; render(body.p_id); say(done, 'ag-ok'); }).catch(fail);
  function remove() {
    const r = here();
    if (r) ask('حذف مخزن «' + r.name + '»؟', () => act('store_delete', { p_id: r.id }, 'اتحذف'));
  }
  function makeDefault() {
    const r = here();
    if (r) ask('البيع يطلع من مخزن «' + r.name + '»؟', () => act('store_default', { p_id: r.id }, 'بقى المخزن الافتراضى'));
  }
  function expired() {
    const r = here();
    if (!r) return;
    const on = !r.expired;
    ask(on ? 'مخزن «' + r.name + '» للأصناف منتهية الصلاحية؟ رصيده مش هيتحسب في الموجود للبيع.' : 'مخزن «' + r.name + '» يرجع مخزن عادى؟ رصيده هيتحسب في الموجود.',
      () => act('store_expired', { p_id: r.id, p_on: on }, 'اتعدل'));
  }
  // فارما فلاي: «متأكد من اخفاء / اظهار محتويات المخزن». المخفي رصيده مايتحسبش في الموجود
  function hide() {
    const r = here();
    if (!r) return;
    const on = !r.hidden;
    ask('متأكد من ' + (on ? 'اخفاء' : 'اظهار') + ' محتويات المخزن «' + r.name + '»؟' + (on ? ' رصيده مش هيتحسب في الموجود للبيع.' : ''),
      () => act('store_hide', { p_id: r.id, p_on: on }, on ? 'محتوياته اتخفت' : 'محتوياته ظهرت'));
  }
  function value() {
    const p = popup('تقرير قيمة المخزون', '<div class="sa-list st-value"><table><thead><tr><th>المخزن</th><th>الأصناف</th><th>القيمة بسعر البيع</th><th>القيمة بالتكلفة</th></tr></thead><tbody><tr><td colspan="4">بحسب…</td></tr></tbody><tfoot></tfoot></table></div>' +
      '<p class="ag-muted">الموجود بس (الرصيد السالب مايطرحش). التكلفة من آخر فاتورة شرا للصنف.</p><p class="sa-err ag-err" role="alert"></p><div class="sa-acts">' +
      (window.AgzaScreens['rep-stock'] && here() ? '<button type="button" class="it-btn it-soft" data-items>تقرير المخزون بالأصناف: <span dir="auto">' + esc(here().name) + '</span></button>' : '') +
      '<button type="button" class="it-btn" data-close>خروج</button></div>', true);
    p.q('.sa-acts [data-close]').focus();
    // زي فارما فلاي: من هنا لشاشة «تقرير المخزون» (اخر فواتير / الخصم الأساسى / متوسط التكلفة) بجدول الأصناف والطباعة والاكسل،
    // لأصناف المخزن المختار في القايمة بس (طلبه 2026-12-12: المخازن التانية بتتفتح من المخازن نفسها؛ F7 لوحده = الافتراضى)
    const items = p.q('[data-items]'), pick = here();
    if (items) items.onclick = () => ui.open('rep-stock', { store: { id: pick.id, name: pick.name } });
    rpc('store_value').then((rows) => {
      if (st.pops.indexOf(p) < 0) return;
      const tr = (name, n, s, c, tag) => '<tr><' + (tag || 'td') + ' dir="auto">' + esc(name) + '</' + (tag || 'td') + '><td dir="ltr">' + n + '</td><td dir="ltr">' + money(s) + '</td><td dir="ltr">' + money(c) + '</td></tr>';
      p.q('tbody').innerHTML = (rows || []).map((r) => tr(r.name + (r.expired ? ' (منتهى الصلاحية)' : ''), r.items, r.sales, r.cost)).join('') || '<tr><td colspan="4">مفيش رصيد</td></tr>';
      const sum = (k) => (rows || []).reduce((a, r) => a + Number(r[k] || 0), 0);
      p.q('tfoot').innerHTML = (rows || []).length > 1 ? tr('الاجمالى', sum('items'), sum('sales'), sum('cost'), 'th') : '';
    }).catch((e) => { p.q('.sa-err').textContent = e.message; p.q('tbody').innerHTML = ''; });
  }

  function open(u) {
    ui = u;
    st = { list: null, sel: 0, pops: [], busy: false };
    u.openWindow('بيانات المخازن', html(), 'stores');
    const body = u.body();
    $q('.st-list').tabIndex = 0;
    body.addEventListener('click', (e) => {
      if (!mine() || e.target.closest('.sa-shade')) return;
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') u.closeWindow();
        else if (a === 'add') openName(null);
        else if (a === 'edit') { if (here()) openName(here()); } else if (a === 'del') remove(); else if (a === 'def') makeDefault(); else if (a === 'exp') expired(); else if (a === 'hide') hide(); else if (a === 'value') value();
        else if (a === 'move' && here()) { const id = here().id; ask('متأكد من نقل محتويات هذا المخزن الى مخزن آخر؟', () => u.open('stocktransfer', { from: id, all: true })); }
        return;
      }
      const tr = e.target.closest('.st-list tr[data-k]');
      if (tr) { st.sel = Number(tr.getAttribute('data-k')); say(''); render(); home(); }
    });
    $q('#stFind').addEventListener('input', () => { st.sel = 0; say(''); render(); });
    render();
    home();
    const mineNow = st;
    rpc('store_list').then((list) => { if (st !== mineNow || !mine()) return; st.list = list || []; render(); home(); }).catch(fail);
  }
  window.AgzaScreens.stores = open;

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
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) { stop(); st.sel = clamp(st.sel + step, 0, Math.max(0, rows().length - 1)); say(''); render(); }
  }, true);
})();
