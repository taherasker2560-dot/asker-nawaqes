/* أجزا، المرحلة 3 (2026-12-07): «بدائل الأصناف»: نسخة من شاشة فارما فلاي.
   قايمة «الاسم العلمى» و ID، والكتابة بتدوّر بجزء من الاسم. «اضافة» / «تعديل» / «حذف» / «الاصناف المسجلة» (Enter) / «خروج» (Esc).
   «الاصناف المسجلة»: أصناف الاسم بتركيزها وسعرها والموجود، وإضافة صنف (كود أو باركود أو اسم) أو شيله.
   القراية لكل اللي بيبيع، والتعديل للمالك والمدير والصيدلي. الدفتر: ph.sci_list / sci_items / sci_save / sci_delete / sci_item_set. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  let ui = null;
  let st = null;      // { list, view, sel, pops, busy }
  const esc = (s) => ui.esc(s);
  const role = () => (ui && ui.session && ui.session.role) || '';
  const canEdit = () => /^(owner|manager|pharmacist)$/.test(role());
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'sci'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#scMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say(e.message || String(e), 'ag-err'); };
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const money = (n) => (n == null ? '' : Number(n).toFixed(2));
  const stock = (u, parts) => {
    const a = Math.abs(Number(u) || 0);
    return (Number(u) < 0 ? '-' : '') + (parts > 1 ? Math.floor(a / parts) + ' : ' + Math.round((a % parts) * 100) / 100 : a);
  };
  const here = () => st.view[st.sel] || null;

  function html() {
    const b = (act, label, key, edit) => '<button type="button" class="it-btn" data-act="' + act + '"' + (edit && !canEdit() ? ' disabled' : '') + '>' + label + (key ? ' <kbd>[' + key + ']</kbd>' : '') + '</button>';
    return '<div class="sa sc">' +
      '<div class="sc-body"><div class="sc-side">' + b('add', 'اضافة', 'Ins', true) + b('edit', 'تعديل', '', true) + b('del', 'حذف', '', true) +
        b('items', 'الاصناف المسجلة', 'Enter') + b('exit', 'خروج', 'Esc') + '</div>' +
        '<div class="sc-main"><div class="mic-row"><label class="sa-f"><span>اكتب جزء من الاسم المراد البحث عنه</span><input id="scQ" type="text" dir="auto" autocomplete="off" spellcheck="false"></label>' + window.AgzaMedia.mic('#scQ', 'قول الاسم العلمى') + '</div>' +
          '<div class="sa-list sc-list"><table><thead><tr><th>الاسم العلمى</th><th class="sc-n">الأصناف</th><th class="sc-id">ID</th></tr></thead><tbody></tbody></table></div></div></div>' +
      '<p id="scMsg" class="sa-msg" role="status"></p><div class="sa-pops"></div></div>';
  }
  function filter(keepId) {
    const q = ($q('#scQ').value || '').trim().toLowerCase();
    st.view = (st.list || []).filter((r) => !q || r.name.toLowerCase().includes(q));
    if (q && !st.view.length) st.view = window.AgzaMedia.soundNames(q, st.list || [], (r) => r.name, 40);   // «باراسيتامول» تلاقي PARACETAMOL
    const k = keepId == null ? -1 : st.view.findIndex((r) => r.id === keepId);
    st.sel = k >= 0 ? k : 0;
    render();
  }
  function render() {
    const body = $q('.sc-list tbody');
    if (!body) return;
    body.innerHTML = st.view.map((r, i) => '<tr data-k="' + i + '"' + (i === st.sel ? ' class="on"' : '') + '><td dir="auto">' + esc(r.name) + '</td><td dir="ltr">' + esc(r.n) + '</td><td dir="ltr">' + esc(r.id) + '</td></tr>').join('') ||
      '<tr><td colspan="3" class="sc-empty">' + (st.list ? 'مفيش اسم بالحروف دي' : 'بجيب الأسماء…') + '</td></tr>';
    const none = !here();
    ['edit', 'del', 'items'].forEach((a) => { const x = $q('[data-act="' + a + '"]'); if (x) x.disabled = none || (a !== 'items' && !canEdit()); });
    const on = body.querySelector('tr.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  const home = () => { if (mine() && !st.pops.length) { const x = $q('#scQ'); if (x) x.focus({ preventScroll: true }); } };

  // ------------------------------------------------------------------ الشبابيك الصغيرة
  function popup(name, title, inner, wide) {
    const shade = document.createElement('div');
    shade.className = 'sa-shade';
    shade.innerHTML = '<div class="sa-pop' + (wide ? ' wide' : '') + '" role="dialog" aria-label="' + esc(title) + '" data-name="' + name + '">' +
      '<div class="sa-popbar"><b dir="auto">' + esc(title) + '</b><button type="button" class="sa-x1" data-close aria-label="قفل">×</button></div><div class="sa-in">' + inner + '</div></div>';
    $q('.sa-pops').appendChild(shade);
    const p = { name, shade, key: null, back: null, q: (s) => shade.querySelector(s) };
    shade.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(p); });
    st.pops.push(p);
    return p;
  }
  function close(p) {
    const i = st.pops.indexOf(p);
    if (i < 0) return;
    st.pops.splice(i, 1);
    p.shade.remove();
    const top = st.pops[st.pops.length - 1];
    if (top && top.back) top.back(); else home();
  }
  function ask(text, yes) {
    const p = popup('ask', 'تأكيد', '<p class="sa-qtext" dir="auto">' + esc(text) + '</p><div class="sa-acts"><button type="button" class="it-btn" data-yes>نعم</button><button type="button" class="it-btn it-soft" data-close data-no>لا</button></div>');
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
    const p = popup('name', row ? 'تعديل الاسم العلمى' : 'اضافة اسم علمى', '<label class="sa-f"><span>الاسم العلمى</span><input data-sci type="text" dir="auto" autocomplete="off" maxlength="200" value="' +
      esc(row ? row.name : ($q('#scQ').value || '').trim()) + '"></label><p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-ok>موافق</button><button type="button" class="it-btn it-soft" data-close>الغاء</button></div>');
    const box = p.q('[data-sci]');
    const ok = () => {
      if (st.busy) return;
      st.busy = true;
      rpc('sci_save', { p_id: row ? row.id : null, p_name: box.value }).then((r) => {
        st.busy = false; st.list = r.list; close(p); $q('#scQ').value = ''; filter(r.id); say('اتحفظ', 'ag-ok');
      }).catch((e) => { st.busy = false; p.q('.sa-err').textContent = e.message; });
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => (e.key === 'Enter' ? (ok(), true) : false);
    box.focus(); box.select();
  }
  function remove() {
    const row = here();
    if (!row || !canEdit()) return;
    ask('حذف «' + row.name + '»' + (row.n ? ' ومعاه ' + row.n + ' صنف مسجل تحته؟ (الأصناف نفسها مابتتمسحش)' : '؟'), () => {
      rpc('sci_delete', { p_id: row.id }).then((list) => { st.list = list; filter(null); say('اتحذف', 'ag-ok'); }).catch(fail);
    });
  }

  // «الاصناف المسجلة»
  function openItems() {
    const row = here();
    if (!row) return;
    let rows = [], at = 0, found = [], foundMore = false, fat = 0, seq = 0, timer = 0, pending = false, wanted = false;
    const edit = canEdit();
    const p = popup('items', row.name, '<div class="sa-list sc-items"><table><thead><tr><th>الكود</th><th>اسم الصنف</th><th>التركيز</th><th>سعر البيع</th><th>الموجود</th></tr></thead><tbody></tbody></table></div>' +
      (edit ? '<div class="sc-add"><div class="mic-row"><label class="sa-f"><span>اضافة صنف: كود أو باركود أو اسم</span><input data-find type="text" dir="auto" autocomplete="off" spellcheck="false"></label>' + window.AgzaMedia.mic('.sa-pop input[data-find]', 'قول اسم الصنف') + '</div>' +
        '<label class="sa-f sc-conc"><span>التركيز</span><input data-conc type="text" inputmode="decimal" dir="ltr" autocomplete="off"></label></div>' +
        '<div class="sa-list sc-found" hidden><table><tbody></tbody></table></div>' : '') +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts">' + (edit ? '<button type="button" class="it-btn it-soft" data-remove>حذف من القايمة <kbd>[Del]</kbd></button>' : '') +
      '<span class="it-sp"></span><button type="button" class="it-btn" data-close>خروج</button></div>', true);
    const body = p.q('.sc-items tbody'), find = p.q('[data-find]'), conc = p.q('[data-conc]'), box = p.q('.sc-found'), err = (t) => { p.q('.sa-err').textContent = t || ''; };
    const draw = () => {
      at = clamp(at, 0, Math.max(0, rows.length - 1));
      body.innerHTML = rows.map((r, i) => '<tr data-k="' + i + '" class="' + (i === at ? 'on ' : '') + (r.active === false ? 'none' : '') + '"><td dir="ltr">' + esc(r.id) + '</td><td dir="auto">' + window.AgzaMedia.pic(r.id) + esc(r.name_en) + '</td><td dir="ltr">' +
        (r.concentration == null ? '' : Number(r.concentration)) + '</td><td dir="ltr">' + money(r.price) + '</td><td dir="ltr">' + stock(r.onhand, r.pack_parts) + '</td></tr>').join('') ||
        '<tr><td colspan="5" class="sc-empty">مفيش أصناف تحت الاسم ده</td></tr>';
      const x = p.q('[data-remove]');
      if (x) x.disabled = !rows.length;
    };
    const drawFound = () => {
      if (!box) return;
      box.hidden = !found.length;
      box.querySelector('tbody').innerHTML = found.map((r, i) => '<tr data-f="' + i + '"' + (i === fat ? ' class="on"' : '') + '><td dir="ltr">' + esc(r.id) + '</td><td dir="auto">' + window.AgzaMedia.pic(r.id) + esc(r.name_en) + '</td><td dir="ltr">' + money(r.public_price) + '</td></tr>').join('') +
        (foundMore ? '<tr class="sa-more"><td colspan="3" class="ag-muted">فيه أصناف تانية: اكتب حروف أكتر من الاسم</td></tr>' : '');
      const on = box.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const load = (list) => { rows = list || []; draw(); const r = st.list.filter((x) => x.id === row.id)[0]; if (r) r.n = rows.length; render(); };
    const put = (item, remove) => {
      if (st.busy) return;
      const c = ascii(conc ? conc.value : '').trim().replace(',', '.');
      // زي فارما فلاي: التركيز لازم، ونفس الصنف مرتين تحت نفس الاسم بيترفض
      if (!remove && !(Number(c) > 0)) { err(c ? 'التركيز رقم أكبر من صفر' : 'يجب ادخال قيمة للتركيز'); conc.focus(); return; }
      if (!remove && rows.some((r) => String(r.id) === String(item))) { err('الاسم العلمى المختار تمت اضافته من قبل لهذا الصنف (لتغيير التركيز: شيله [Del] وضيفه تاني)'); return; }
      st.busy = true; err('');
      rpc('sci_item_set', remove ? { p_sci: row.id, p_item: String(item), p_remove: true } : { p_sci: row.id, p_item: String(item), p_concentration: Number(c) })
        .then((list) => {
          st.busy = false; load(list);
          if (!remove) { find.value = ''; conc.value = ''; found = []; foundMore = false; drawFound(); at = Math.max(0, rows.findIndex((r) => String(r.id) === String(item))); draw(); find.focus(); }
        }).catch((e) => { st.busy = false; err(e.message); });
    };
    const search = () => {
      clearTimeout(timer);
      const q = ascii(find.value).trim(), my = ++seq;
      const words = q.replace(/[(),"*\\%:]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 6);
      let job;
      if (/^\d+$/.test(q)) job = rpc('pos_item', { q }).then((it) => (it ? [{ id: it.id, name_en: it.name_en, public_price: it.price }] : []));
      else if (words.length) {
        const conds = words.map((t, i) => { const a = i ? '*' : ''; return 'or(name_en.ilike.' + a + t + '*,name_ar.ilike.' + a + t + '*)'; });
        job = ui.call('/v_item_list?select=id,name_en,name_ar,public_price&active=eq.true&and=' + encodeURIComponent('(' + conds.join(',') + ')') + '&order=name_en.asc&limit=41')   // 41: عشان نعرف إن فيه أكتر من الأربعين اللي بتتعرض
          .then((rows) => window.AgzaMedia.soundItems(ui, q, 'id,name_en,name_ar,public_price', rows, { limit: 40 }));
      } else job = Promise.resolve([]);
      pending = true;
      job.then((list) => {
        if (my !== seq || st.pops.indexOf(p) < 0) return;
        pending = false; foundMore = !!list && list.length > 40;
        if (foundMore) { const cut = list.slice(0, 40); cut.bySound = list.bySound; list = cut; }
        found = list || []; fat = 0; drawFound(); err(q && !found.length ? 'مفيش صنف بالاسم أو الكود ده' : '');
        if (wanted) { wanted = false; if (found.length === 1 && !found.bySound) put(found[0].id); }
      }).catch((e) => { if (my === seq) { pending = false; err(e.message); } });
    };
    if (find) {
      find.addEventListener('input', () => { found = []; foundMore = false; drawFound(); seq += 1; pending = false; clearTimeout(timer); timer = setTimeout(search, 200); });
      box.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-f]'); if (tr) put(found[Number(tr.getAttribute('data-f'))].id); });
      p.q('[data-remove]').onclick = () => { const r = rows[at]; if (r) ask('شيل «' + r.name_en + '» من تحت «' + row.name + '»؟', () => put(r.id, true)); };
    }
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); draw(); } });
    p.key = (e) => {
      const typing = e.target === find && find.value.trim() !== '';
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const step = e.key === 'ArrowDown' ? 1 : -1;
        if (found.length) { fat = clamp(fat + step, 0, found.length - 1); drawFound(); } else { at += step; draw(); }
        return true;
      }
      if (e.key === 'Enter' && (e.target === find || e.target === conc)) {
        if (found.length) put(found[fat].id);
        else if (pending) wanted = true;
        else if (find.value.trim()) { wanted = true; search(); }
        return true;
      }
      if (e.key === 'Delete' && edit && !typing && e.target !== conc) { const x = p.q('[data-remove]'); if (!x.disabled) x.click(); return true; }
      return false;
    };
    p.back = () => { if (find) find.focus(); };
    rpc('sci_items', { p_id: row.id }).then((list) => { if (st.pops.indexOf(p) >= 0) load(list); }).catch((e) => err(e.message));
    (find || p.q('.sa-acts [data-close]')).focus();
  }

  // ------------------------------------------------------------------ الفتح
  function open(u) {
    ui = u;
    st = { list: null, view: [], sel: 0, pops: [], busy: false };
    u.openWindow('بدائل الأصناف', html(), 'sci');
    const body = u.body();
    body.addEventListener('click', (e) => {
      if (!mine() || e.target.closest('.sa-shade')) return;
      const act = e.target.closest('[data-act]');
      if (act) {
        const a = act.getAttribute('data-act');
        if (a === 'exit') u.closeWindow();
        else if (a === 'add') openName(null);
        else if (a === 'edit') { if (here()) openName(here()); } else if (a === 'del') remove(); else openItems();
        return;
      }
      const tr = e.target.closest('.sc-list tr[data-k]');
      if (tr) { st.sel = Number(tr.getAttribute('data-k')); say(''); render(); home(); }
    });
    body.addEventListener('dblclick', (e) => { if (mine() && !st.pops.length && e.target.closest('.sc-list tr[data-k]')) openItems(); });
    $q('#scQ').addEventListener('input', () => { say(''); filter(null); });
    render();
    home();
    const mineNow = st;
    rpc('sci_list').then((list) => { if (st !== mineNow || !mine()) return; st.list = list || []; filter(null); }).catch(fail);
  }
  window.AgzaScreens.sci = open;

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
    if (e.key === 'Enter' && !(e.target.closest && e.target.closest('.sc-side button, .ag-win-bar button'))) { stop(); openItems(); }
  }, true);
})();
