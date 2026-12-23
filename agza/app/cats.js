/* أجزا (2026-12-08): «التصنيف الأساسي» و«التصنيف الفرعي»: نسخة من شاشتي فارما فلاي.
   جدول برقم كل تصنيف (ID) والكتابة بتدوّر بجزء من الاسم. «اضافة» / «تعديل» / «حذف»، والأساسي فيه «العمليات الحالية» و«العمليات المحذوفة».
   الفرعي زيادة: «اصناف هذه الفئة» (Enter، في جدول التقارير) و«تحويل الأصناف بهذه الفئة الى فئة اخرى».
   القراية لكل اللي بيبيع، والتعديل للمالك والمدير والصيدلي. الدفتر: ph.cat_list / cat_save / cat_active / cat_items / cat_move. */
window.AgzaFile(function () {   // كل شباك بنسخته (screens.js)
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  let ui = null;
  let st = null;      // { kind: 'main'|'sub', list, view, sel, gone, pops, busy }
  const TITLES = { main: 'التصنيف الأساسي', sub: 'التصنيف الفرعي' };
  const esc = (s) => ui.esc(s);
  const canEdit = () => /^(owner|manager|pharmacist)$/.test((ui && ui.session && ui.session.role) || '');
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'cats'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#ctMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say(e.message || String(e), 'ag-err'); };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const here = () => st.view[st.sel] || null;

  function html() {
    const sub = st.kind === 'sub';
    const b = (act, label, key) => '<button type="button" class="it-btn" data-act="' + act + '">' + label + (key ? ' <kbd>[' + key + ']</kbd>' : '') + '</button>';
    return '<div class="sa sc">' +
      '<div class="sc-body"><div class="sc-side">' + b('add', 'اضافة', 'Ins') + b('edit', 'تعديل') + b('del', 'حذف') +
        (sub ? b('items', 'اصناف هذه الفئة', 'Enter') + b('move', 'تحويل الأصناف بهذه الفئة الى فئة اخرى') : '') + b('exit', 'خروج', 'Esc') + '</div>' +
        '<div class="sc-main"><div class="mic-row"><label class="sa-f"><span>اكتب جزء من الاسم المراد البحث عنه</span><input id="ctQ" type="text" dir="auto" autocomplete="off" spellcheck="false"></label>' + window.AgzaMedia.mic('#ctQ', 'قول اسم التصنيف') + '</div>' +
          (sub ? '' : '<div class="ct-tabs" role="tablist"><button type="button" role="tab" data-tab="now" aria-selected="true">العمليات الحالية</button>' +
            '<button type="button" role="tab" data-tab="gone" aria-selected="false">العمليات المحذوفة</button></div>') +
          // زي فارما فلاي: الأساسي «ID | اسم النوع»، والفرعي «اسم الفئة | ID»
          '<div class="sa-list sc-list"><table><thead><tr>' + (sub ? '<th>اسم الفئة</th><th class="sc-n">الأصناف</th><th class="sc-id">ID</th>' : '<th class="sc-id">ID</th><th>اسم النوع</th><th class="sc-n">الأصناف</th>') + '</tr></thead><tbody></tbody></table></div></div></div>' +
      '<p id="ctMsg" class="sa-msg" role="status"></p><div class="sa-pops"></div></div>';
  }
  function filter(keepId) {
    const q = ($q('#ctQ').value || '').trim().toLowerCase();
    const all = (st.list || []).filter((r) => (st.gone ? !r.active : r.active));
    st.view = all.filter((r) => !q || r.name.toLowerCase().includes(q));
    if (q && !st.view.length) st.view = window.AgzaMedia.soundNames(q, all, (r) => r.name, 40);
    const k = keepId == null ? -1 : st.view.findIndex((r) => r.id === keepId);
    st.sel = k >= 0 ? k : 0;
    render();
  }
  function render() {
    const body = $q('.sc-list tbody');
    if (!body) return;
    const sub = st.kind === 'sub';
    body.innerHTML = st.view.map((r, i) => {
      const name = '<td dir="auto">' + esc(r.name) + '</td>', n = '<td dir="ltr">' + esc(r.items) + '</td>', id = '<td dir="ltr">' + esc(r.no) + '</td>';
      return '<tr data-k="' + i + '"' + (i === st.sel ? ' class="on"' : '') + '>' + (sub ? name + n + id : id + name + n) + '</tr>';
    }).join('') ||
      '<tr><td colspan="3" class="sc-empty">' + (!st.list ? 'بجيب التصنيفات…' : st.gone ? 'مفيش حاجة محذوفة' : 'مفيش اسم بالحروف دي') + '</td></tr>';
    const none = !here();
    const set = (a, off) => { const x = $q('[data-act="' + a + '"]'); if (x) x.disabled = off; };
    set('add', !canEdit() || st.gone);
    set('edit', none || !canEdit() || st.gone);
    set('del', none || !canEdit());
    set('items', none);
    set('move', none || !canEdit());
    const del = $q('[data-act="del"]');
    if (del) del.textContent = st.gone ? 'استرجاع' : 'حذف';
    const on = body.querySelector('tr.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  const home = () => { if (mine() && !st.pops.length) { const x = $q('#ctQ'); if (x) x.focus({ preventScroll: true }); } };

  // ------------------------------------------------------------------ الشبابيك الصغيرة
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
  function openName(row) {
    say('');
    const p = popup('اسم التصنيف', '<div class="mic-row"><label class="sa-f"><span>اسم التصنيف</span><input data-name type="text" dir="auto" autocomplete="off" maxlength="80" value="' +
      esc(row ? row.name : '') + '"></label>' + window.AgzaMedia.mic('.sa-pop input[data-name]', 'قول اسم التصنيف') + '</div><p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-ok>حفظ</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    const box = p.q('[data-name]');
    const ok = () => {
      if (st.busy) return;
      st.busy = true;
      rpc('cat_save', { p_kind: st.kind, p_id: row ? row.id : null, p_name: box.value }).then((r) => {
        st.busy = false; st.list = r.list; close(p); $q('#ctQ').value = ''; filter(r.id); say('اتحفظ', 'ag-ok');
      }).catch((e) => { st.busy = false; p.q('.sa-err').textContent = e.message; });
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => (e.key === 'Enter' && e.target === box ? (ok(), true) : false);
    box.focus(); box.select();
  }
  function remove() {
    const row = here();
    if (!row || !canEdit()) return;
    const back = st.gone;
    ask((back ? 'استرجاع «' : 'حذف «') + row.name + '»؟', () => {
      rpc('cat_active', { p_kind: st.kind, p_id: row.id, p_active: back }).then((list) => { st.list = list; filter(null); say(back ? 'رجع' : 'اتحذف', 'ag-ok'); }).catch(fail);
    });
  }

  // «اصناف هذه الفئة»: نفس جدول التقارير، و«خروج» بيرجع على نفس السطر
  function openItems() {
    const row = here();
    if (!row || st.kind !== 'sub' || st.busy) return;
    st.busy = true;
    say('بجيب أصناف «' + row.name + '»…');
    const mineNow = st, u = ui;
    rpc('cat_items', { p_id: row.id }).then((list) => {
      if (st !== mineNow || !mine()) return;
      st.busy = false;
      const rows = (list || []).map((r) => {
        const parts = Number(r.pack_parts) || 1, units = Number(r.units) || 0, packs = Math.trunc(units / parts);
        const sales = Number(r.sales) || 0, cost = r.cost == null ? null : Number(r.cost);
        return { code: r.code, name: r.name, price: r.price, supplier: r.supplier, packs: units ? packs : '', units: units && parts > 1 ? Math.round((units - packs * parts) * 100) / 100 : '',
          sales: sales || '', cost: cost || '', profit: sales && cost ? Math.round((1 - cost / sales) * 1000) / 10 : '' };
      });
      window.AgzaGrid(u, { title: TITLES.sub, sub: 'الأصناف المسجلة تحت تصنيف ' + row.name, rows, back: () => open(u, 'sub', row.id),
        cols: [{ k: 'code', h: 'الكود' }, { k: 'name', h: 'الاسم' }, { k: 'price', h: 'سعر البيع', t: 'm' }, { k: 'supplier', h: 'المورد الأساسى' },
          { k: 'packs', h: 'العبوات', t: 'q', s: 1 }, { k: 'units', h: 'الوحدات', t: 'q' }, { k: 'sales', h: 'القيمة سعر البيع', t: 'm', s: 1 },
          { k: 'cost', h: 'القيمة سعر تكلفة', t: 'm', s: 1 }, { k: 'profit', h: 'متوسط الربح %', t: 'q' }] });
    }).catch((e) => { if (st === mineNow) { st.busy = false; fail(e); } });
  }

  // «تحويل الأصناف بهذه الفئة الى فئة اخرى»
  function move() {
    const row = here();
    if (!row || st.kind !== 'sub' || !canEdit()) return;
    ask('متأكد من تحويل الأصناف المسجلة تحت فئة ' + row.name + ' الى فئة اخرى؟', () => {
      // زي فارما فلاي (CatSelectionList): «اكتب جزء من الاسم المراد البحث عنه» فوق القايمة، وبعد الاختيار سؤال تاني «لن يمكن الرجوع»
      const all = (st.list || []).filter((r) => r.active && r.id !== row.id);
      let others = all, at = 0;
      const p = popup('تحويل الى', '<input class="ct-find" type="text" dir="auto" autocomplete="off" spellcheck="false" placeholder="اكتب جزء من الاسم المراد البحث عنه" aria-label="بحث">' +
        '<div class="sa-list ct-pick"><table><tbody></tbody></table></div><p class="sa-err ag-err" role="alert"></p>' +
        '<div class="sa-acts"><button type="button" class="it-btn" data-ok>اختيار</button><button type="button" class="it-btn it-soft" data-close>الغاء</button></div>');
      const body = p.q('tbody'), find = p.q('.ct-find');
      const draw = () => {
        body.innerHTML = others.map((r, i) => '<tr data-k="' + i + '"' + (i === at ? ' class="on"' : '') + '><td dir="auto">' + esc(r.name) + '</td><td dir="ltr">' + esc(r.no) + '</td></tr>').join('');
        const on = body.querySelector('tr.on');
        if (on) on.scrollIntoView({ block: 'nearest' });
      };
      find.addEventListener('input', () => {
        const w = find.value.trim().toLowerCase();
        others = w ? all.filter((r) => String(r.name).toLowerCase().indexOf(w) >= 0 || String(r.no) === w) : all;
        at = 0; draw();
      });
      const ok = () => {
        const to = others[at];
        if (!to || st.busy) return;
        ask('لن يمكن الرجوع فى هذا التغيير. تحويل أصناف «' + row.name + '» الى «' + to.name + '»؟', () => {
          st.busy = true;
          rpc('cat_move', { p_from: row.id, p_to: to.id }).then((r) => {
            st.busy = false; st.list = r.list; close(p); filter(to.id); say('اتحول ' + r.moved + ' صنف من «' + row.name + '» الى «' + to.name + '»', 'ag-ok');
          }).catch((e) => { st.busy = false; p.q('.sa-err').textContent = e.message; });
        });
      };
      body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); draw(); } });
      body.addEventListener('dblclick', ok);
      p.q('[data-ok]').onclick = ok;
      p.key = (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = clamp(at + (e.key === 'ArrowDown' ? 1 : -1), 0, Math.max(0, others.length - 1)); draw(); return true; }
        if (e.key === 'Enter') { ok(); return true; }
        return false;
      };
      draw();
      find.focus();
    });
  }

  // ------------------------------------------------------------------ الفتح
  function open(u, kind, keepId) {
    ui = u;
    st = { kind, list: null, view: [], sel: 0, gone: false, pops: [], busy: false };
    u.openWindow(TITLES[kind], html(), 'cats');
    const body = u.body();
    body.addEventListener('click', (e) => {
      if (!mine() || e.target.closest('.sa-shade')) return;
      const tab = e.target.closest('[data-tab]');
      if (tab) {
        st.gone = tab.getAttribute('data-tab') === 'gone';
        body.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === tab)));
        say(''); filter(null); home();
        return;
      }
      const act = e.target.closest('[data-act]');
      if (act) {
        const a = act.getAttribute('data-act');
        if (a === 'exit') u.closeWindow();
        else if (a === 'add') openName(null);
        else if (a === 'edit') { if (here()) openName(here()); } else if (a === 'del') remove(); else if (a === 'items') openItems(); else if (a === 'move') move();
        return;
      }
      const tr = e.target.closest('.sc-list tr[data-k]');
      if (tr) { st.sel = Number(tr.getAttribute('data-k')); say(''); render(); home(); }
    });
    body.addEventListener('dblclick', (e) => { if (mine() && !st.pops.length && st.kind === 'sub' && e.target.closest('.sc-list tr[data-k]')) openItems(); });
    $q('#ctQ').addEventListener('input', () => { say(''); filter(null); });
    render();
    home();
    const mineNow = st;
    rpc('cat_list', { p_kind: kind }).then((list) => { if (st !== mineNow || !mine()) return; st.list = list || []; filter(keepId == null ? null : keepId); }).catch(fail);
  }
  window.AgzaScreens['cat-main'] = (u) => open(u, 'main');
  window.AgzaScreens['cat-sub'] = (u) => open(u, 'sub');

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
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key];
    if (step) { stop(); st.sel = clamp(st.sel + step, 0, Math.max(0, st.view.length - 1)); say(''); render(); return; }
    if (e.key === 'Enter' && !(e.target.closest && e.target.closest('.sc-side button, .ag-win-bar button, .ct-tabs button'))) { stop(); openItems(); }
  }, true);
});
