/* أجزا (2026-12-11): «ضريبة القيمة المضافة» (الأصناف ← عمليات اخرى): نسخة من شاشة فارما فلاي VatData.
   جدول الأنواع «اسم نوع الضريبة | النسبة | على المشتريات | على المبيعات | الأصناف | الحالة»، و«اضافة» / «تعديل» / «ايقاف» / «خروج».
   شباك النوع زي فارما فلاي: اسم نوع الضريبة، النسبة، ☐ تطبق على فواتير المشتريات، ☐ تطبق على المبيعات، حفظ / خروج؛ ولمستنا: مثال الحسبة
   على علبة تكلفتها 100، وعدد الأصناف اللي عليها النوع (من كارت الصنف «تطبيق ضريبة القيمة المضافة»).
   القراية لكل اللي بيبيع، والتعديل للمالك والمدير. الدفتر: ph.vat_types_list / ph.save_vat_type. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  let ui = null;
  let st = null;      // { list, sel, pops, busy }
  const esc = (s) => ui.esc(s);
  const manager = () => /^(owner|manager)$/.test((ui && ui.session && ui.session.role) || '');
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'vat'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#vtMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say(e.message || String(e), 'ag-err'); };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const pct = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + '%';
  const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const here = () => (st.list || [])[st.sel] || null;

  function html() {
    const b = (act, label, key) => '<button type="button" class="it-btn" data-act="' + act + '">' + label + (key ? ' <kbd>[' + key + ']</kbd>' : '') + '</button>';
    return '<div class="sa sc">' +
      '<div class="sc-body"><div class="sc-side">' + b('add', 'اضافة', 'Insert') + b('edit', 'تعديل', 'Enter') + b('stop', 'ايقاف') + b('exit', 'خروج', 'Esc') + '</div>' +
        '<div class="sc-main"><div class="sa-list sc-list vt-list"><table><thead><tr><th>اسم نوع الضريبة</th><th>النسبة</th><th>على المشتريات</th><th>على المبيعات</th>' +
          '<th>الأصناف</th><th>الحالة</th></tr></thead><tbody></tbody></table></div>' +
          '<p class="ag-muted vt-note">الضريبة في فاتورة الشرا بتنزل لوحدها على الصنف اللي عليه «تطبيق ضريبة القيمة المضافة» في كارته، لو نوعه شغال و«على المشتريات».</p></div></div>' +
      '<p id="vtMsg" class="sa-msg" role="status"></p><div class="sa-pops"></div></div>';
  }
  function render(keepId) {
    const body = $q('.vt-list tbody');
    if (!body) return;
    const list = st.list || [];
    if (keepId != null) { const k = list.findIndex((r) => r.id === keepId); if (k >= 0) st.sel = k; }
    st.sel = clamp(st.sel, 0, Math.max(0, list.length - 1));
    const yes = (on) => (on ? '<span class="vt-yes">✓</span>' : '—');
    body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '"' + (i === st.sel ? ' class="on"' : '') + (r.active ? '' : ' data-off') + '><td dir="auto">' + esc(r.name) +
      '</td><td dir="ltr">' + pct(r.pct) + '</td><td>' + yes(r.on_purchases) + '</td><td>' + yes(r.on_sales) + '</td><td dir="ltr">' + Number(r.items || 0) +
      '</td><td>' + (r.active ? 'شغالة' : 'موقوفة') + '</td></tr>').join('') ||
      '<tr><td colspan="6" class="sc-empty">' + (st.list ? 'مفيش أنواع ضريبة: دوس «اضافة»' : 'بجيب الأنواع…') + '</td></tr>';
    const row = here(), set = (a, off) => { const x = $q('[data-act="' + a + '"]'); if (x) x.disabled = off; };
    set('add', !manager());
    set('edit', !row || !manager());
    set('stop', !row || !manager());
    const x = $q('[data-act="stop"]');
    if (x) x.textContent = row && !row.active ? 'تشغيل' : 'ايقاف';
    const on = body.querySelector('tr.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  const home = () => { if (mine() && !st.pops.length) { const x = $q('.vt-list'); if (x) x.focus({ preventScroll: true }); } };

  function popup(title, inner) {
    const shade = document.createElement('div');
    shade.className = 'sa-shade';
    shade.innerHTML = '<div class="sa-pop" role="dialog" aria-label="' + esc(title) + '"><div class="sa-popbar"><b dir="auto">' + esc(title) +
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
  function save(body, done, p) {
    if (st.busy) return;
    st.busy = true;
    rpc('save_vat_type', { p: body }).then((r) => {
      st.busy = false; st.list = r.list || []; if (p) close(p); render(r.id); say(done, 'ag-ok');
    }).catch((e) => { st.busy = false; if (p && st.pops.indexOf(p) >= 0) p.q('.sa-err').textContent = e.message; else fail(e); });
  }
  // شباك النوع زي فارما فلاي (VatData)
  function openType(row) {
    say('');
    const chk = (k, label, on) => '<label class="it-chk"><input type="checkbox" data-f="' + k + '"' + (on ? ' checked' : '') + '> ' + label + '</label>';
    const p = popup(row ? 'تعديل نوع الضريبة' : 'اضافة نوع ضريبة',
      '<div class="mic-row"><label class="sa-f"><span>اسم نوع الضريبة</span><input data-f="name" type="text" dir="auto" autocomplete="off" maxlength="60" value="' +
        esc(row ? row.name : '') + '"></label>' + window.AgzaMedia.mic('.sa-pop input[data-f="name"]', 'قول اسم نوع الضريبة') + '</div>' +
      '<label class="sa-f"><span>النسبة %</span><input data-f="pct" type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="' + esc(row ? String(Number(row.pct)) : '14') + '"></label>' +
      chk('on_purchases', 'تطبق على فواتير المشتريات', row ? row.on_purchases : true) + chk('on_sales', 'تطبق على المبيعات', row ? row.on_sales : false) +
      chk('active', 'شغالة', row ? row.active : true) +
      '<p class="ag-muted vt-eg" dir="auto"></p>' +
      (row && Number(row.items) ? '<p class="ag-muted">عليها ' + Number(row.items) + ' صنف من كارت الصنف</p>' : '') +
      '<p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-ok>حفظ</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    const f = (k) => p.q('[data-f="' + k + '"]');
    // لمستنا: الحسبة على علبة تكلفتها 100
    const eg = () => {
      const v = Number(String(f('pct').value).replace(',', '.'));
      p.q('.vt-eg').textContent = isFinite(v) && v >= 0 && v <= 100 ? 'مثال: علبة تكلفتها 100.00 ← ضريبتها ' + money(v) + ' والعلبة بـ ' + money(100 + v) : '';
    };
    f('pct').addEventListener('input', eg);
    eg();
    const ok = () => save({ id: row ? row.id : null, name: f('name').value, pct: String(f('pct').value).replace(',', '.').trim(),
      on_purchases: f('on_purchases').checked, on_sales: f('on_sales').checked, active: f('active').checked }, 'اتحفظ', p);
    p.q('[data-ok]').onclick = ok;
    // Enter من الاسم للنسبة (كان بيحفظ بـ14 على طول)، ومن النسبة حفظ
    p.key = (e) => {
      if (e.key !== 'Enter' || !e.target.matches || !e.target.matches('input[type="text"]')) return false;
      if (e.target === f('name') && f('name').value.trim()) { f('pct').focus(); f('pct').select(); } else ok();
      return true;
    };
    f('name').focus(); f('name').select();
  }
  function stop() {
    const r = here();
    if (!r) return;
    const on = !r.active;
    ask(on ? 'تشغيل نوع الضريبة «' + r.name + '»؟' : 'ايقاف نوع الضريبة «' + r.name + '»؟ الشرا مش هيحط ضريبته لوحده على أصنافه (' + Number(r.items || 0) + ' صنف)',
      () => save({ id: r.id, name: r.name, pct: r.pct, active: on }, on ? 'اتشغّل' : 'اتوقف'));
  }

  function open(u) {
    ui = u;
    st = { list: null, sel: 0, pops: [], busy: false };
    u.openWindow('ضريبة القيمة المضافة', html(), 'vat');
    const body = u.body();
    $q('.vt-list').tabIndex = 0;
    body.addEventListener('click', (e) => {
      if (!mine() || e.target.closest('.sa-shade')) return;
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') u.closeWindow();
        else if (a === 'add') openType(null);
        else if (a === 'edit') { if (here()) openType(here()); } else if (a === 'stop') stop();
        return;
      }
      const tr = e.target.closest('.vt-list tr[data-k]');
      if (tr) { st.sel = Number(tr.getAttribute('data-k')); say(''); render(); home(); }
    });
    body.addEventListener('dblclick', (e) => {
      if (!mine() || e.target.closest('.sa-shade')) return;
      if (e.target.closest('.vt-list tr[data-k]') && here() && manager()) openType(here());
    });
    render();
    home();
    const mineNow = st;
    rpc('vat_types_list').then((list) => { if (st !== mineNow || !mine()) return; st.list = list || []; render(); home(); }).catch(fail);
  }
  window.AgzaScreens.vat = open;

  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.isComposing) return;
    const stopE = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { stopE(); close(top); return; }
      if (e.key === 'Enter' && e.target.closest && e.target.closest('button[data-close]')) { e.stopImmediatePropagation(); return; }
      if (top.key && top.key(e)) { stopE(); return; }
      if (e.key !== 'Tab') e.stopImmediatePropagation();
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'Insert' && manager()) { stopE(); openType(null); return; }
    if (e.key === 'Enter' && here() && manager()) { stopE(); openType(here()); return; }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) { stopE(); st.sel = clamp(st.sel + step, 0, Math.max(0, (st.list || []).length - 1)); say(''); render(); }
  }, true);
})();
