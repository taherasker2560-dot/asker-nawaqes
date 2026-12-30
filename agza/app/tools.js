/* أجزا (2026-12-08): قايمة «أدوات»، نسخة من شاشات فارما فلاي:
   «مفكرة الأحوال» (قايمة «الموضوع»، اضافة / تعديل / مسح / خروج) · «مذكرات تقرير النواقص» (اضافة / تعديل / حذف / خروج)
   «قائمة المهام» («وصف المهمة» بمربع لكل سطر، «دبل كليك هنا لإضافة مهمة جديدة»، انهاء الكل، طباعة)
   «دليل التليفونات» (بحث، ID | الاسم، اضافة / تعديل / حذف / البيانات / انواع التليفون / طباعة / خروج)
   «انهاء الفترة المالية» (2026-12-10: الفترات بأرقامها، والإنهاء بسؤالين فارما فلاي؛ ph.fiscal_periods_list / end_fiscal_period)
   «ادوات ادارية للصيانة» (2026-12-10: قايمة عمليات فارما فلاي؛ ph.admin_refresh_stats / admin_mobiles / fix_negative_batches / import_items)
   «تعديل سعر بيع الاصناف حسب القرار» (2026-12-11: القرار بأرقامه ومنشور الوزارة، بمعاينة و«رجوع»؛ ph.price_decree_preview / price_list_match / price_apply / price_runs / price_run_undo)
   الدفتر: ph.note_list / note_save / note_delete · ph.task_list / task_add / task_done / task_done_all · ph.phone_list / phone_save / phone_delete / phone_kind_save / phone_kind_delete. */
window.AgzaFile(function () {   // كل شباك بنسخته (screens.js)
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  let ui = null;
  let st = null;      // { kind, list, sel, pops, busy, ... }
  const esc = (s) => ui.esc(s);
  const M = window.AgzaMedia;
  const role = () => (ui && ui.session && ui.session.role) || '';
  const editor = () => /^(owner|manager|pharmacist)$/.test(role());
  const manager = () => /^(owner|manager)$/.test(role());
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === st.kind; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#tlMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say(e.message || String(e), 'ag-err'); };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const btn = (act, label, cls) => '<button type="button" class="it-btn' + (cls ? ' ' + cls : '') + '" data-act="' + act + '">' + label + '</button>';
  const setOff = (a, off) => { const x = $q('[data-act="' + a + '"]'); if (x) x.disabled = off; };
  const msg = '<p id="tlMsg" class="sa-msg" role="status"></p><div class="sa-pops"></div>';

  // ------------------------------------------------------------------ الشبابيك الصغيرة
  function popup(title, inner, wide) {
    const shade = document.createElement('div');
    shade.className = 'sa-shade';
    shade.innerHTML = '<div class="sa-pop' + (wide ? ' wide' : '') + '" role="dialog" aria-label="' + esc(title) + '"><div class="sa-popbar"><b dir="auto">' + esc(title) +
      '</b><button type="button" class="sa-x1" data-close aria-label="قفل">×</button></div><div class="sa-in">' + inner + '</div></div>';
    $q('.sa-pops').appendChild(shade);
    const p = { shade, key: null, esc: null, q: (s) => shade.querySelector(s) };
    shade.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) { if (p.esc) p.esc(); else close(p); } });
    st.pops.push(p);
    return p;
  }
  function close(p) {
    const i = st.pops.indexOf(p);
    if (i < 0) return;
    st.pops.splice(i, 1);
    p.shade.remove();
    if (st.home) st.home();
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
  // «ادخل المذكرة» / المهمة الجديدة: خانة واحدة و OK / Cancel
  function oneBox(title, label, value, voice, save, max, empty) {
    say('');
    const p = popup(title, '<div class="mic-row"><label class="sa-f"><span>' + label + '</span><input data-box type="text" dir="auto" autocomplete="off" maxlength="' + (max || 500) + '" value="' + esc(value) +
      '"></label>' + M.dictate('.sa-pop input[data-box]', voice) + '</div><p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-ok>OK</button><button type="button" class="it-btn it-soft" data-close>Cancel</button></div>');
    const box = p.q('[data-box]');
    const ok = () => {
      if (st.busy) return;
      if (!box.value.trim()) { p.q('.sa-err').textContent = empty || 'اكتب الأول'; box.focus(); return; }
      const my = st;
      my.busy = true;
      save(box.value).then(() => { my.busy = false; if (st === my) close(p); }).catch((e) => { my.busy = false; p.q('.sa-err').textContent = e.message; });
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => (e.key === 'Enter' && e.target === box ? (ok(), true) : false);
    box.focus(); box.select();
  }
  function openScreen(u, kind, title, html) {
    ui = u;
    st = { kind: kind, list: null, sel: 0, pops: [], busy: false };
    u.openWindow(title, html + msg, kind);
    return st;
  }
  function moveSel(e, len, draw) {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key];
    if (!step) return false;
    st.sel = clamp(st.sel + step, 0, Math.max(0, len - 1));
    say(''); draw();
    return true;
  }
  const load = (my, name, body, then) => rpc(name, body).then((r) => { if (st !== my || !mine()) return; then(r); }).catch(fail);

  // ------------------------------------------------------------------ مفكرة الأحوال / مذكرات تقرير النواقص
  function notes(u, k) {
    const shift = k === 'shift';
    const my = openScreen(u, shift ? 'notes' : 'reorder-notes', shift ? 'مفكرة الأحوال' : 'مذكرات تقرير النواقص',
      '<div class="tl tl-notes"><div class="sa-list tl-list" tabindex="0"><table><thead><tr><th>' + (shift ? 'الموضوع' : 'المذكرة') + '</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="tl-acts">' + btn('add', 'اضافة') + btn('edit', 'تعديل') + btn('del', shift ? 'مسح' : 'حذف') + btn('exit', 'خروج', 'it-soft tl-gap') + '</div></div>');
    const here = () => (my.list || [])[my.sel] || null;
    const draw = (keepId) => {
      const body = $q('.tl-list tbody');
      if (!body) return;
      if (keepId != null) { const i = (my.list || []).findIndex((r) => r.id === keepId); if (i >= 0) my.sel = i; }
      my.sel = clamp(my.sel, 0, Math.max(0, (my.list || []).length - 1));
      body.innerHTML = (my.list || []).map((r, i) => '<tr data-k="' + i + '"' + (i === my.sel ? ' class="on"' : '') + '><td dir="auto" title="' + esc(u.when(r.at)) + '">' + esc(r.body) + '</td></tr>').join('') ||
        '<tr><td class="sc-empty">' + (my.list ? 'مفيش مذكرات' : 'بجيب المذكرات…') + '</td></tr>';
      setOff('edit', !here() || !editor());
      setOff('del', !here() || !editor());
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const write = (row) => oneBox(row ? 'تعديل المذكرة' : 'اضافة مذكرة', 'ادخل المذكرة', row ? row.body : '', 'قول المذكرة',
      (text) => rpc('note_save', { p_kind: k, p_id: row ? row.id : null, p_body: text }).then((r) => { if (st !== my) return; my.list = r.list; draw(r.id); say('اتحفظت', 'ag-ok'); }),
      shift ? 255 : 500);   // «مفكرة الأحوال» زي فارما فلاي: الموضوع لحد 255 حرف
    const remove = () => {
      const r = here();
      if (r) ask((shift ? 'متأكد من مسح الملاحظة' : 'حذف المذكرة') + ' «' + r.body.slice(0, 60) + '»؟',   // نص فارما فلاي في «مفكرة الأحوال»
        () => load(my, 'note_delete', { p_id: r.id }, (list) => { my.list = list; draw(); say('اتمسحت', 'ag-ok'); }));
    };
    my.home = () => { const a = $q('[data-act="add"]'); if (a && !my.pops.length) a.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') u.closeWindow(); else if (a === 'add') write(null); else if (a === 'edit') { if (here()) write(here()); } else if (a === 'del') remove();
        return;
      }
      const tr = e.target.closest('.tl-list tr[data-k]');
      if (tr) { my.sel = Number(tr.getAttribute('data-k')); say(''); draw(); }
    };
    my.keys = (e) => (moveSel(e, (my.list || []).length, draw) ? true : e.key === 'Delete' && editor() && here() ? (remove(), true) : false);
    wire(u);
    draw();
    my.home();
    load(my, 'note_list', { p_kind: k }, (list) => { my.list = list || []; draw(); });
  }

  // ------------------------------------------------------------------ قائمة المهام
  // «تاريخ الاستحقاق» و«المخزن» (فارما فلاي TaskData: «كل المخازن / مخزن واحد»)، و«تعديل» المهمة (Update TaskList Set Description):
  // اللي ليها ميعاد فوق بالأقرب، والمتأخرة بتبان بلون. المهمة من غير مخزن = لكل المخازن، وفلتر المخزن بيبان لو فيه أكتر من مخزن
  function tasks(u) {
    const my = openScreen(u, 'tasks', 'قائمة المهام',
      '<div class="tl tl-tasks"><div class="tl-taskbar hidden"><label class="sa-f tl-locf"><span>المخزن</span><select data-loc><option value="">كل المخازن</option></select></label></div>' +
      '<div class="sa-list tl-list" tabindex="0"><table dir="ltr"><thead><tr><th class="tl-box"></th><th>وصف المهمة</th><th class="tl-due" dir="rtl">تاريخ الاستحقاق</th>' +
      '<th class="tl-lc hidden" dir="rtl">المخزن</th></tr></thead><tbody></tbody></table></div>' +
      '<p class="tl-count ag-muted" dir="rtl"></p><div class="tl-acts">' + btn('edit', 'تعديل') + btn('print', 'طباعة') + btn('all', 'انهاء الكل', 'tl-gap') + btn('exit', 'خروج', 'it-soft') + '</div></div>');
    // اللي خلص: زي فارما فلاي، اللي خلص النهارده بيفضل ظاهر متشطوب تحت المفتوحة، وشيل العلامة يرجّعه
    my.done = new Set();
    my.locs = []; my.loc = ''; my.view = [];
    const pad = (n) => (n < 10 ? '0' : '') + n;
    const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
    const dmy = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '');
    const many = () => my.locs.length > 1;
    // قايمة اتطلبت قبل العلامة ووصلت بعدها: العلامة اللي لسه متعلّمة بتفضل باينة
    const got = (list) => { my.list = list || []; my.done = new Set(my.list.filter((r) => r.done).map((r) => r.id)); (my.hot || []).forEach((on, id) => { if (on) my.done.add(id); else my.done.delete(id); }); };
    const dueCell = (r) => {
      if (!r.due) return '<td class="tl-due"></td>';
      const t = today(), open = !my.done.has(r.id);
      const late = open && r.due < t, now = open && r.due === t;
      return '<td class="tl-due' + (late ? ' tl-late' : now ? ' tl-now' : '') + '" dir="rtl">' + esc(dmy(r.due)) + (late ? ' <small>متأخرة</small>' : now ? ' <small>النهارده</small>' : '') + '</td>';
    };
    const row = (r, i, pos) => '<tr data-k="' + i + '"' + (pos + 1 === my.sel ? ' class="on' + (my.done.has(r.id) ? ' done' : '') + '"' : my.done.has(r.id) ? ' class="done"' : '') +
      '><td class="tl-box"><input type="checkbox" data-done="' + i + '"' + (my.done.has(r.id) ? ' checked' : '') + ' aria-label="خلصت"></td><td>' + (r.item ? M.pic(r.item) : '') + '<span dir="auto">' + esc(r.body) + '</span>' +
      (r.loc_name && many() ? '<small class="tl-lcs" dir="rtl">المخزن: ' + esc(r.loc_name) + '</small>' : '') + '</td>' +   // الموبايل: المخزن تحت المهمة
      dueCell(r) + '<td class="tl-lc' + (many() ? '' : ' hidden') + '" dir="rtl">' + esc(r.loc_name || '') + '</td></tr>';   // فاضي = كل المخازن
    // الفلتر: مهام المخزن ده + اللي لكل المخازن
    const shown = () => (my.list || []).map((r, i) => i).filter((i) => !my.loc || !my.list[i].loc || String(my.list[i].loc) === my.loc);
    const here = () => (my.sel > 0 && my.list ? my.list[my.view[my.sel - 1]] || null : null);
    const count = () => {
      const c = $q('.tl-count');
      if (c) {
        const open = my.list ? my.view.filter((i) => !my.done.has(my.list[i].id)).length : 0;
        const late = my.list ? my.view.filter((i) => { const r = my.list[i]; return !my.done.has(r.id) && r.due && r.due < today(); }).length : 0;
        c.textContent = my.list ? u.num(open) + ' مهمة مفتوحة' + (late ? ' · ' + u.num(late) + ' متأخرة' : '') + (my.loc ? ' في المخزن ده' : '') : '';
      }
      setOff('all', !manager() || !(my.list || []).some((r) => !my.done.has(r.id)));
      setOff('edit', !editor() || !here());
    };
    const mark = () => {   // السطر 0 = «اضافة مهمة»
      const trs = $q('.tl-list tbody').children;
      Array.prototype.forEach.call(trs, (tr, i) => tr.classList.toggle('on', i === my.sel));
      if (trs[my.sel]) trs[my.sel].scrollIntoView({ block: 'nearest' });
      setOff('edit', !editor() || !here());
    };
    const draw = () => {
      const body = $q('.tl-list tbody');
      if (!body) return;
      my.view = shown();
      my.sel = clamp(my.sel, 0, my.view.length);
      body.innerHTML = '<tr class="tl-new' + (my.sel === 0 ? ' on' : '') + '" data-new><td class="tl-box"></td><td><i dir="rtl">دبل كليك هنا لإضافة مهمة جديدة</i></td><td class="tl-due"></td>' +
        '<td class="tl-lc' + (many() ? '' : ' hidden') + '"></td></tr>' +
        (my.list ? my.view.map((i, pos) => row(my.list[i], i, pos)).join('') : '<tr><td></td><td class="sc-empty">بجيب المهام…</td><td></td><td class="tl-lc hidden"></td></tr>');
      setOff('all', !manager() || !(my.list || []).some((r) => !my.done.has(r.id)));
      setOff('print', !my.view.length);
      count();
    };
    // «مهمة جديدة» / «تعديل المهمة»: Task Description و«تاريخ الاستحقاق» (اختياري) و«المخزن» (لو فيه أكتر من مخزن)
    const write = (r) => {
      say('');
      const opts = '<option value="">كل المخازن</option>' + my.locs.map((l) => '<option value="' + esc(l.id) + '"' + (r && String(r.loc) === String(l.id) ? ' selected' : '') + '>' + esc(l.name) + '</option>').join('');
      const p = popup(r ? 'تعديل المهمة' : 'مهمة جديدة', '<div class="mic-row"><label class="sa-f"><span>وصف المهمة</span><input data-box type="text" dir="auto" autocomplete="off" maxlength="500" value="' +
        esc(r ? r.body : '') + '"></label>' + M.dictate('.sa-pop input[data-box]', 'قول المهمة') + '</div>' +
        '<div class="tl-two"><label class="sa-f"><span>تاريخ الاستحقاق</span><input data-due type="date" value="' + esc((r && r.due) || '') + '"></label>' +
        (many() ? '<label class="sa-f"><span>المخزن</span><select data-locin>' + opts + '</select></label>' : '') + '</div>' +
        '<p class="ag-muted tl-hint">من غير تاريخ = مهمة من غير ميعاد' + (many() ? '، ومن غير مخزن = لكل المخازن' : '') + '</p>' +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>OK</button><button type="button" class="it-btn it-soft" data-close>Cancel</button></div>');
      const box = p.q('[data-box]'), due = p.q('[data-due]'), lc = p.q('[data-locin]');
      if (!r && lc && my.loc) lc.value = my.loc;   // جديدة والفلتر على مخزن: نفس المخزن
      const ok = () => {
        if (my.busy) return;
        if (!box.value.trim()) { p.q('.sa-err').textContent = 'اكتب المهمة'; box.focus(); return; }
        const body = { p_body: box.value, p_due: due.value || null, p_loc: lc && lc.value ? Number(lc.value) : null };
        if (r) body.p_id = r.id;
        my.busy = true;
        rpc(r ? 'task_edit' : 'task_add', body).then((x) => {
          my.busy = false;
          if (st !== my) return;
          close(p);
          if (r) { const k = my.list.indexOf(r); if (k >= 0) my.list[k] = Object.assign({}, r, x); }
          else { my.list = [x].concat(my.list || []); my.sel = 1; }
          draw(); mark();
          // الترتيب زي الدفتر: اللي ليها ميعاد بالأقرب فوق
          load(my, 'task_list', {}, (list) => { got(list); const v = shown(); const at = v.findIndex((i) => my.list[i].id === x.id); my.sel = at >= 0 ? at + 1 : 0; draw(); mark(); });
          say(r ? 'اتعدّلت' : 'اتضافت', 'ag-ok');
        }).catch((e) => { my.busy = false; p.q('.sa-err').textContent = e.message; });
      };
      p.q('[data-ok]').onclick = ok;
      p.key = (e) => (e.key === 'Enter' && (e.target === box || e.target === due) ? (ok(), true) : false);
      box.focus(); box.select();
    };
    const add = () => write(null);
    const edit = () => { const r = here(); if (r && editor()) write(r); };
    const tick = (i, on) => {
      const r = my.list[i];
      if (!r) return;
      const set = (v) => { if (v) my.done.add(r.id); else my.done.delete(r.id); };
      const show = () => {
        const tr = $q('.tl-list tr[data-k="' + i + '"]');
        if (!tr) return;
        tr.classList.toggle('done', my.done.has(r.id));
        tr.querySelector('input').checked = my.done.has(r.id);
        const d = tr.querySelector('td.tl-due'); if (d) d.outerHTML = dueCell(r);
        count();
      };
      set(on); show();
      my.hot = my.hot || new Map(); my.hot.set(r.id, on);
      rpc('task_done', { p_id: r.id, p_done: on }).then(() => setTimeout(() => my.hot.delete(r.id), 2000)).catch((e) => { my.hot.delete(r.id); if (st !== my) return; set(!on); show(); fail(e); });
    };
    const all = () => ask('انهاء كل المهام المفتوحة (' + u.num(my.list.length - my.done.size) + ')؟', () =>
      load(my, 'task_done_all', { p_upto: my.list.reduce((m, r) => Math.max(m, r.id), 0) }, (n) => {
        say(u.num(n) + ' مهمة خلصت', 'ag-ok');
        if (my.hot) my.hot.clear();   // «انهاء كل المهام» بيغلب أي علامة لسه متشالة
        load(my, 'task_list', {}, (list) => { got(list); my.sel = 0; draw(); });
      }));
    const print = () => {
      const rows = my.view.map((i) => my.list[i]).filter((r) => !my.done.has(r.id)).map((r) => ({ body: r.body, due: dmy(r.due), loc: r.loc_name || 'كل المخازن' }));
      const cols = [{ k: 'body', h: 'وصف المهمة' }, { k: 'due', h: 'تاريخ الاستحقاق' }].concat(many() ? [{ k: 'loc', h: 'المخزن' }] : []);
      const lname = my.loc ? (my.locs.find((l) => String(l.id) === my.loc) || {}).name : '';
      window.AgzaGrid(u, { title: 'قائمة المهام', sub: 'المهام المفتوحة' + (lname ? ': ' + lname : ''), rows, cols, back: () => tasks(u) });
    };
    my.home = () => { const x = $q('.tl-list'); if (x && !my.pops.length) x.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') u.closeWindow(); else if (a === 'all') all(); else if (a === 'print') print(); else if (a === 'edit') edit();
        return;
      }
      const box = e.target.closest('input[data-done]');
      if (box) { tick(Number(box.getAttribute('data-done')), box.checked); return; }
      const tr = e.target.closest('.tl-list tbody tr');
      if (!tr) return;
      my.sel = Array.prototype.indexOf.call(tr.parentNode.children, tr);
      mark();
      // على الموبايل مفيش ضغطتين: ضغطة واحدة على «اضافة مهمة» تكفي؛ وضغطتين على مهمة = «تعديل»
      if (tr.hasAttribute('data-new') && (e.detail > 1 || window.matchMedia('(pointer: coarse)').matches)) add();
      else if (!tr.hasAttribute('data-new') && e.detail > 1) edit();
    };
    my.keys = (e) => {
      if (moveSel(e, my.view.length + 1, mark)) return true;
      if (e.key === 'Insert') { add(); return true; }   // زي باقي القوايم
      if (e.key === 'Enter' && my.sel === 0 && !(e.target.closest && e.target.closest('button, select'))) { add(); return true; }
      if (e.key === 'Enter' && my.sel > 0 && !(e.target.closest && e.target.closest('button, input, select')) && editor()) { edit(); return true; }
      if (e.key === ' ' && my.sel > 0 && !(e.target.closest && e.target.closest('button, input, select'))) { const r = here(); if (r) tick(my.list.indexOf(r), !my.done.has(r.id)); return true; }
      return false;
    };
    wire(u);
    const sel = $q('[data-loc]');
    sel.addEventListener('change', () => { if (st !== my) return; my.loc = sel.value; my.sel = 0; draw(); my.home(); });
    draw();
    my.home();
    load(my, 'task_list', {}, (list) => { got(list); draw(); });
    // المخازن: الفلتر وعمود «المخزن» بيبانوا لو فيه أكتر من مخزن
    u.call('/locations?select=id,name&order=id').then((l) => {
      if (st !== my || !mine()) return;
      my.locs = l || [];
      if (!many()) return;
      sel.insertAdjacentHTML('beforeend', my.locs.map((x) => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join(''));
      $q('.tl-taskbar').classList.remove('hidden');
      $q('th.tl-lc').classList.remove('hidden');
      draw();
    }).catch(() => {});
  }
  // ------------------------------------------------------------------ دليل التليفونات
  function phones(u) {
    const my = openScreen(u, 'phones', 'دليل التليفونات',
      '<div class="sa sc tl tl-phones"><div class="sc-body"><div class="sc-side">' + btn('add', 'اضافة') + btn('edit', 'تعديل') + btn('del', 'حذف') + btn('data', 'البيانات') +
        btn('kinds', 'انواع التليفون') + btn('print', 'طباعة دليل التليفونات') + btn('exit', 'خروج', 'it-soft') + '</div>' +
      '<div class="sc-main"><div class="mic-row"><label class="sa-f"><span>اكتب جزء من الأسم المراد البحث عنه</span><input id="tlFind" type="search" dir="auto" autocomplete="off"></label>' +
        M.mic('#tlFind', 'قول الاسم') + '</div><div class="sa-list sc-list tl-list"><table><thead><tr><th>الاسم</th><th class="sc-id">ID</th></tr></thead><tbody></tbody></table></div></div></div></div>');
    my.kinds = [];
    const F = window.AskerFuzzy;
    const fold = (s) => (F ? F.fold(String(s || '')) : String(s || '').toLowerCase());
    const kindName = (id) => (my.kinds.filter((k) => k.id === id)[0] || {}).name || '';
    const rows = () => {
      const q = (($q('#tlFind') || {}).value || '').trim();
      if (!q) return my.list || [];
      const f = fold(q), d = q.replace(/\D/g, '');
      const hit = (my.list || []).filter((p) => fold(p.name).indexOf(f) >= 0 || (d.length >= 3 && p.numbers.some((n) => n.tel.replace(/\D/g, '').indexOf(d) >= 0)));
      return hit.length ? hit : M.soundNames(q, my.list || [], (p) => p.name);
    };
    const here = () => rows()[my.sel] || null;
    const draw = (keepId) => {
      const body = $q('.tl-list tbody');
      if (!body) return;
      const list = rows();
      if (keepId != null) { const i = list.findIndex((p) => p.id === keepId); if (i >= 0) my.sel = i; }
      my.sel = clamp(my.sel, 0, Math.max(0, list.length - 1));
      body.innerHTML = list.map((p, i) => '<tr data-k="' + i + '"' + (i === my.sel ? ' class="on"' : '') + '><td dir="auto">' + esc(p.name) + '</td><td dir="ltr">' + esc(p.no) + '</td></tr>').join('') ||
        '<tr><td colspan="2" class="sc-empty">' + (my.list ? 'مفيش أسامي' : 'بجيب الدليل…') + '</td></tr>';
      setOff('add', !editor());
      setOff('edit', !list.length || !editor());
      setOff('del', !list.length || !editor());
      setOff('data', !list.length);
      setOff('kinds', !editor());
      setOff('print', !(my.list || []).length);
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const data = () => {
      const p = here();
      if (!p) return;
      const w = popup('بيانات اشخاص', '<label class="sa-f"><span>الأسم</span><input type="text" dir="auto" readonly value="' + esc(p.name) + '"></label>' +
        '<p class="tl-sub">التليفونات</p><div class="sa-list tl-tels"><table><thead><tr><th>النوع</th><th>التليفون</th></tr></thead><tbody>' +
        (p.numbers.map((n) => '<tr><td>' + esc(kindName(n.kind)) + '</td><td dir="ltr"><a href="tel:' + esc(n.tel.replace(/[^\d+]/g, '')) + '">' + esc(n.tel) + '</a></td></tr>').join('') ||
          '<tr><td colspan="2" class="sc-empty">مفيش أرقام</td></tr>') +
        '</tbody></table></div><div class="sa-acts"><button type="button" class="it-btn" data-close>خروج</button></div>');
      w.q('.sa-acts [data-close]').focus();
    };
    const line = (n) => '<div class="tl-tel"><select aria-label="النوع">' + kindOpts(n ? n.kind : null) +
      '</select><input type="text" inputmode="tel" dir="ltr" autocomplete="off" maxlength="40" aria-label="التليفون" value="' + esc(n ? n.tel : '') + '">' +
      '<button type="button" class="tl-telx" data-telx aria-label="حذف الرقم" title="حذف الرقم">×</button></div>';
    // «انواع التليفون» زي شاشة فارما فلاي (PersonTel): القايمة بالأسهم، اضافة / تعديل (Enter أو دبل كليك) / حذف (Del) / خروج. الدفتر بيقول رسايله
    const kindOpts = (sel) => my.kinds.map((k) => '<option value="' + k.id + '"' + (sel === k.id ? ' selected' : '') + '>' + esc(k.name) + '</option>').join('');
    const kindsPop = (after) => {
      let at = 0;
      const w = popup('انواع التليفون', '<div class="sa-list tl-kinds"><table><thead><tr><th>النوع</th></tr></thead><tbody></tbody></table></div><p class="sa-err ag-err" role="alert"></p>' +
        '<div class="sa-acts"><button type="button" class="it-btn" data-kadd>اضافة</button><button type="button" class="it-btn" data-kedit>تعديل</button>' +
        '<button type="button" class="it-btn" data-kdel>حذف</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      const err = (x) => { w.q('.sa-err').textContent = x || ''; };
      const draw2 = () => {
        at = clamp(at, 0, Math.max(0, my.kinds.length - 1));
        w.q('tbody').innerHTML = my.kinds.map((k, i) => '<tr data-k="' + i + '"' + (i === at ? ' class="on"' : '') + '><td dir="auto">' + esc(k.name) + '</td></tr>').join('') ||
          '<tr><td class="sc-empty">مفيش أنواع</td></tr>';
        w.q('[data-kedit]').disabled = w.q('[data-kdel]').disabled = !my.kinds.length;
      };
      const took = (r, name) => {
        my.kinds = r.kinds || []; my.list = r.people || my.list;
        if (name) { const i = my.kinds.findIndex((k) => k.name === name.trim()); if (i >= 0) at = i; }
        err(''); draw2();
      };
      const name = (k) => oneBox(k ? 'تعديل نوع التليفون' : 'اضافة نوع تليفون', 'اسم النوع', k ? k.name : '', 'قول اسم النوع',
        (v) => rpc('phone_kind_save', { p_id: k ? k.id : null, p_name: v }).then((r) => took(r, v)), 30, 'ادخل اسم لنوع التليفون');
      const del = () => {
        const k = my.kinds[at];
        if (k) ask('متأكد من حذف النوع «' + k.name + '»؟', () => rpc('phone_kind_delete', { p_id: k.id }).then((r) => took(r)).catch((e) => { if (e.message !== '401') err(e.message); }));
      };
      w.q('[data-kadd]').onclick = () => name(null);
      w.q('[data-kedit]').onclick = () => { if (my.kinds[at]) name(my.kinds[at]); };
      w.q('[data-kdel]').onclick = del;
      w.shade.addEventListener('click', (e) => { const tr = e.target.closest('.tl-kinds tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); draw2(); if (e.detail > 1 && my.kinds[at]) name(my.kinds[at]); } });
      w.esc = () => { close(w); if (after) after(); };
      w.key = (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at += e.key === 'ArrowDown' ? 1 : -1; draw2(); return true; }
        if (e.key === 'Delete') { del(); return true; }
        if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) { if (my.kinds[at]) name(my.kinds[at]); return true; }
        return false;
      };
      draw2();
      w.q('[data-kadd]').focus();
    };
    const write = (person) => {
      say('');
      const w = popup(person ? 'تعديل بيانات' : 'اضافة اسم', '<div class="mic-row"><label class="sa-f"><span>الأسم</span><input data-name type="text" dir="auto" autocomplete="off" maxlength="120" value="' +
        esc(person ? person.name : '') + '"></label>' + M.mic('.sa-pop input[data-name]', 'قول الاسم') + '</div><p class="tl-sub">التليفونات</p><div class="tl-lines">' +
        ((person && person.numbers.length ? person.numbers : [null]).map(line).join('')) + '</div><div class="sa-acts"><button type="button" class="it-btn it-soft" data-more>رقم كمان</button>' +
        (editor() ? '<button type="button" class="it-btn it-soft" data-kinds>انواع التليفون</button>' : '') + '</div>' +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>OK</button><button type="button" class="it-btn it-soft" data-close>Cancel</button></div>');
      const name = w.q('[data-name]');
      // زي فارما فلاي: الخروج وفيه تغيير بيسأل، وحذف رقم بيسأل
      const snap = () => name.value.trim() + '|' + Array.prototype.map.call(w.shade.querySelectorAll('.tl-tel'), (d) => d.querySelector('select').value + ':' + d.querySelector('input').value.trim()).filter((x) => !/:$/.test(x)).join(',');
      const was = snap();
      w.esc = () => { if (snap() !== was) ask('يوجد تغيير فى البيانات لم يتم حفظه، هل تريد الخروج بدون حفظ؟', () => close(w)); else close(w); };
      w.shade.addEventListener('click', (e) => {
        const x = e.target.closest('[data-telx]');
        if (!x) return;
        const d = x.closest('.tl-tel');
        const go = () => { if (w.shade.querySelectorAll('.tl-tel').length > 1) d.remove(); else d.querySelector('input').value = ''; };
        if (d.querySelector('input').value.trim()) ask('متأكد من حذف هذا الرقم', go); else go();
      });
      const ok = () => {
        if (my.busy) return;
        if (!name.value.trim()) { w.q('.sa-err').textContent = 'يجب ادخال اسم'; name.focus(); return; }
        my.busy = true;
        const numbers = Array.prototype.map.call(w.shade.querySelectorAll('.tl-tel'), (d) => ({ kind: Number(d.querySelector('select').value) || null, tel: d.querySelector('input').value.trim() }));
        if (numbers.some((x) => x.tel && !x.kind)) { my.busy = false; w.q('.sa-err').textContent = 'يجب اضافة فئة او نوع لأرقام التليفون'; return; }
        rpc('phone_save', { p_id: person ? person.id : null, p_name: name.value, p_numbers: numbers }).then((r) => {
          my.busy = false;
          if (st !== my) return;
          my.kinds = r.list.kinds; my.list = r.list.people; close(w);
          const f = $q('#tlFind'); if (f && !rows().some((p) => p.id === r.id)) f.value = '';
          draw(r.id); say('اتحفظ', 'ag-ok');
        }).catch((e) => { my.busy = false; w.q('.sa-err').textContent = e.message; });
      };
      w.q('[data-ok]').onclick = ok;
      w.q('[data-more]').onclick = () => { w.q('.tl-lines').insertAdjacentHTML('beforeend', line(null)); w.q('.tl-lines .tl-tel:last-child input').focus(); };
      // الأنواع اتغيّرت من جوه: كل قايمة بتتملي تاني وبتفضل على اختيارها
      if (w.q('[data-kinds]')) w.q('[data-kinds]').onclick = () => kindsPop(() => w.shade.querySelectorAll('.tl-tel select').forEach((s) => { const v = Number(s.value) || null; s.innerHTML = kindOpts(v); }));
      // Enter على الاسم ولسه مفيش رقم: يروح لخانة الرقم (كان بيحفظ اسم من غير تليفون)
      w.key = (e) => {
        if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return false;
        const tels = Array.prototype.slice.call(w.shade.querySelectorAll('.tl-tel input'));
        if (e.target === name && name.value.trim() && tels.length && tels.every((x) => !x.value.trim())) tels[0].focus(); else ok();
        return true;
      };
      name.focus(); name.select();
    };
    const remove = () => {
      const p = here();
      if (p) ask('حذف «' + p.name + '» من الدليل؟', () => load(my, 'phone_delete', { p_id: p.id }, (r) => { my.kinds = r.kinds; my.list = r.people; draw(); say('اتحذف', 'ag-ok'); }));
    };
    const print = () => window.AgzaGrid(u, { title: 'دليل التليفونات', sub: 'دليل التليفونات',
      rows: (my.list || []).reduce((out, p) => out.concat((p.numbers.length ? p.numbers : [null]).map((n) => ({ no: p.no, name: p.name, kind: n ? kindName(n.kind) : '', tel: n ? n.tel : '' }))), []),
      cols: [{ k: 'no', h: 'ID' }, { k: 'name', h: 'الاسم' }, { k: 'kind', h: 'النوع' }, { k: 'tel', h: 'التليفون' }], back: () => phones(u) });
    my.home = () => { const f = $q('#tlFind'); if (f && !my.pops.length) f.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') u.closeWindow(); else if (a === 'add') write(null); else if (a === 'edit') { if (here()) write(here()); }
        else if (a === 'del') remove(); else if (a === 'data') data(); else if (a === 'print') print(); else if (a === 'kinds') kindsPop(draw);
        return;
      }
      const tr = e.target.closest('.tl-list tr[data-k]');
      if (tr) { my.sel = Number(tr.getAttribute('data-k')); say(''); draw(); if (e.detail > 1) data(); }
    };
    my.keys = (e) => {
      if (moveSel(e, rows().length, draw)) return true;
      if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) { data(); return true; }
      return false;
    };
    wire(u);
    $q('#tlFind').addEventListener('input', () => { my.sel = 0; say(''); draw(); });
    draw();
    my.home();
    load(my, 'phone_list', {}, (r) => { my.kinds = r.kinds || []; my.list = r.people || []; draw(); });
  }

  // ------------------------------------------------------------------ انهاء الفترة المالية (زي فارما فلاي EndOfPeriod)
  // الفترات بأرقامها (الأحدث فوق، والشغالة «لسه شغالة»)، و«انهاء الفترة المالية» بسؤالين فارما فلاي. للمالك والمشرف.
  function endPeriod(u) {
    if (!/^(owner|manager)$/.test((u.session && u.session.role) || '')) {
      ui = u; st = null;
      u.openWindow('انهاء الفترة المالية', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمشرف</p></div>', 'endperiod-denied');
      return;
    }
    const my = openScreen(u, 'endperiod', 'انهاء الفترة المالية',
      '<div class="tl tl-period"><p class="ep-now" dir="auto"></p>' +
      '<div class="sa-list tl-list ep-list" tabindex="0"><table><thead><tr><th>#</th><th>من</th><th>الى</th><th>صافى المبيعات</th><th>المشتريات</th><th>المصروفات</th>' +
        '<th>المقبوضات</th><th>مخزون أول الفترة</th><th>مخزون آخر الفترة</th></tr></thead><tbody></tbody></table></div>' +
      '<p class="fl-hint">الأرقام زي «حساب المكسب والخسارة» على قانون التكلفة (آخر شرا). بعد الإنهاء «حساب المكسب والخسارة» بيبدأ من الفترة الجديدة.</p>' +
      '<div class="tl-acts">' + btn('end', 'انهاء الفترة المالية') + btn('exit', 'خروج', 'it-soft tl-gap') + '</div></div>');
    const dmy = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) + ' ' + s.slice(11, 16) : '');
    const n = (v) => (v == null ? '—' : u.num(v));
    const draw = () => {
      const body = $q('.ep-list tbody');
      if (!body) return;
      const list = my.list || [];
      my.sel = clamp(my.sel, 0, Math.max(0, list.length - 1));
      body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '"' + (i === my.sel ? ' class="on"' : '') + (r.open ? ' data-open' : '') + '><td dir="ltr">' + esc(r.no) +
        '</td><td dir="ltr">' + esc(dmy(r.from)) + '</td><td' + (r.open ? '>لسه شغالة' : ' dir="ltr">' + esc(dmy(r.to))) + '</td>' +
        ['net_sales', 'purchases', 'expenses', 'revenues', 'starting_stock', 'ending_stock'].map((k) => '<td dir="ltr">' + (r.open && k !== 'starting_stock' ? '—' : esc(n(r[k]))) + '</td>').join('') +
        '</tr>').join('') || '<tr><td colspan="9" class="sc-empty">' + (my.list ? 'مفيش فترات لسه: أول «انهاء» بيعمل أول فترة من أول عملية في الدفتر' : 'بجيب الفترات…') + '</td></tr>';
      const open = list.filter((r) => r.open)[0];
      $q('.ep-now').innerHTML = open ? 'الفترة المالية الحالية: من <b dir="ltr">' + esc(dmy(open.from)) + '</b> (' + esc(u.num(open.days)) + ' يوم)' : '';
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const run = () => {
      if (my.busy) return;
      my.busy = true;
      setOff('end', true);
      say('بقفل الفترة…');
      rpc('end_fiscal_period', {}).then((r) => {
        my.busy = false;
        if (st !== my || !mine()) return;
        setOff('end', false);
        my.list = r.list || []; my.sel = 0; draw();
        const c = r.closed || {};
        say('اتقفلت الفترة من ' + dmy(c.from) + ' لـ ' + dmy(c.to) + ': صافى المبيعات ' + n(c.net_sales) + ' · المشتريات ' + n(c.purchases) + ' · المصروفات ' + n(c.expenses) +
          ' · صافى الدخل ' + n(c.income) + '. والفترة الجديدة بدأت ' + dmy(r.open_since) + (r.backup ? '، واتطلبت نسخة احتياطية كاملة' : ''), 'ag-ok');
      }).catch((e) => { my.busy = false; setOff('end', false); fail(e); });
    };
    const end = () => ask('متأكد من انهاء الفترة المالية الحالية؟', () => ask('انت على وشك البدء فى فترة مالية جديدة. تكمل؟', run));
    my.home = () => { const b = $q('[data-act="end"]'); if (b && !my.pops.length) b.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) { const a = b.getAttribute('data-act'); if (a === 'exit') u.closeWindow(); else if (a === 'end') end(); return; }
      const tr = e.target.closest('.ep-list tr[data-k]');
      if (tr) { my.sel = Number(tr.getAttribute('data-k')); say(''); draw(); }
    };
    my.keys = (e) => moveSel(e, (my.list || []).length, draw);
    wire(u);
    draw();
    my.home();
    load(my, 'fiscal_periods_list', {}, (list) => { my.list = list || []; draw(); });
  }

  // ------------------------------------------------------------------ ادوات ادارية للصيانة (زي فارما فلاي AdminUtilities، Shift+Ctrl+F1)
  // نفس قايمة عمليات فارما فلاي بترتيبها. اللي ليه مقابل في أجزا بيشتغل بسؤال، والباقي بيقول ليه مش في أجزا. للمالك بس (فارما فلاي: بكلمة سر).
  const WIPE = 'مش في أجزا عمدًا: بتمسح من الدفتر ومالهاش رجوع';
  const ADMIN = [
    ['ادخال جملة SQL على قاعدة البيانات', '', 'مش في أجزا عمدًا: جملة واحدة غلط بتبوظ الدفتر ومالهاش رجوع'],
    ['عمل تحديث لبيانات للبرنامج', 'stats', 'بيحدّث إحصائيات الدفتر اللي البحث والتقارير ماشيين عليها'],
    ['تصفير لبيانات البرنامج بدون حذف الأصناف', '', WIPE],
    ['حذف كل محتويات قاعدة البيانات', '', WIPE],
    ['تصفير لبيانات البرنامج بدون حذف الأصناف والمحافظة على النواقص', '', WIPE],
    ['تغيير الرقم التعريفى لهذا الفرع', '', 'مش محتاجة: أجزا فرع واحد'],
    ['تعديل متوسط تكلفة الأصناف بناءا على فواتير المشتريات', '', 'مش محتاجة: متوسط التكلفة بيتحسب على طول من فواتير المشتريات'],
    ['البحث عن ارقام التليفون بدون عملاء', '', 'مش محتاجة: رقم العميل جوه كارته، مفيش رقم من غير عميل'],
    ['تصفير المبيعات النقدية القديمة حتى تاريخ محدد', '', WIPE],
    ['تعديل ارقام الموبايلات المسجلة حسب الانظمة الجديدة', 'mobiles', 'الأرقام القديمة (10 أرقام) للنظام الجديد (11 رقم): بيوريك الأول'],
    ['ادخال اصناف من ملف اكسل', 'excel', 'من ملف اكسل أو CSV: اسم الصنف وسعر البيع والباركود والأجزاء والشركة والكود، وبيوريك الأول'],
    ['تحويل قاعدة البيانات لسيرفر باراكودا', '', 'مش في أجزا: ده سيرفر فارما فلاي'],
    ['ضبط تكلفة الاصناف الغير صحيحة', '', 'مش محتاجة: الحسابات على آخر فاتورة شرا (قانون التكلفة)، وتكلفة الكارت بتفضل زي ما هي'],
    ['محاولة تعديل الارصدة السالبة', 'negative', 'زي الخروج: تاريخ الصلاحية السالب يبقى صفر والنقص يتشال من آخر تاريخ']
  ];
  // «ادخال اصناف من ملف اكسل»: xlsx / xls / csv، والأعمدة بتتعرف من أسمائها (عربي أو إنجليزي) في أول 10 سطور
  const XL_COLS = {
    name: ['اسم الصنف', 'الاسم', 'اسم', 'الصنف', 'الاسم الانجليزي', 'اسم انجليزي', 'name', 'item name', 'item', 'product name', 'product', 'english name', 'name en', 'description'],
    name_ar: ['الاسم العربي', 'اسم عربي', 'الاسم بالعربي', 'arabic name', 'name ar'],
    price: ['سعر البيع', 'السعر', 'سعر', 'سعر الجمهور', 'سعر العلبة', 'price', 'sales price', 'sale price', 'sell price', 'public price'],
    barcode: ['الباركود', 'باركود', 'barcode', 'bar code', 'ean', 'gtin'],
    code: ['كود الصنف', 'الكود', 'كود', 'code', 'item code', 'id'],
    parts: ['عدد الاجزاء', 'الاجزاء', 'اجزاء', 'عدد الوحدات', 'الوحدات', 'parts', 'units', 'pack parts', 'units per pack'],
    company: ['الشركة', 'شركة', 'الشركة المنتجة', 'company', 'manufacturer', 'maker']
  };
  const XL_NAMES = { name: 'اسم الصنف', name_ar: 'الاسم العربي', price: 'سعر البيع', barcode: 'الباركود', code: 'الكود', parts: 'الأجزاء', company: 'الشركة' };
  const xlNorm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\s_\-.:/\\()]+/g, '');
  const XL_MAP = {};
  Object.keys(XL_COLS).forEach((k) => XL_COLS[k].forEach((h) => { XL_MAP[xlNorm(h)] = k; }));
  const xlDig = (v) => String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776)).trim();
  // الرقم من الخانة: الأرقام العربي، والفاصلة العشرية، و«25 ج.م»؛ خانة فيها كلام من غير رقم بتتبعت زي ما هي فالدفتر يقول فيها مشكلة
  const xlNum = (v) => {
    if (typeof v === 'number') return String(v);
    const s = xlDig(v).replace(/٫/g, '.').replace(/[٬,](?=\d{3}(\D|$))/g, '').replace(/,/g, '.');
    const m = s.match(/-?\d+(?:\.\d+)?/);
    return m ? m[0] : s;
  };
  const loadXl = () => window.AgzaMedia.xlsx().catch(() => { throw new Error('ملف الاكسل مااتقراش'); });
  function readXl(file) {
    return loadXl().then((X) => (/\.csv$/i.test(file.name) ? file.text().then((t) => X.read(t.replace(/^﻿/, ''), { type: 'string', raw: true }))
      : file.arrayBuffer().then((b) => X.read(b, { type: 'array' })))
      .then((wb) => { const ws = wb.Sheets[wb.SheetNames[0]]; return ws ? X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' }) : []; }));
  }
  // سطر أسماء الأعمدة = أكتر سطر في أول 10 فيه أعمدة معروفة ومنها اسم الصنف
  function xlRows(aoa) {
    let head = -1, map = null, hits = 0;
    for (let i = 0; i < Math.min(10, aoa.length); i++) {
      const m = {};
      let h = 0;
      (aoa[i] || []).forEach((c, j) => { const k = XL_MAP[xlNorm(c)]; if (k && m[k] == null) { m[k] = j; h++; } });
      if (m.name != null && h > hits) { head = i; map = m; hits = h; }
    }
    if (!map) return null;
    const rows = [];
    for (let i = head + 1; i < aoa.length; i++) {
      const a = aoa[i] || [];
      if (!a.some((c) => String(c).trim() !== '')) continue;
      const g = (k) => (map[k] == null ? '' : a[map[k]]);
      rows.push({ line: i + 1, name: String(g('name')).trim(), name_ar: String(g('name_ar')).trim(), price: xlNum(g('price')), barcode: xlDig(g('barcode')),
        code: xlNum(g('code')), parts: xlNum(g('parts')), company: String(g('company')).trim() });
    }
    return { map: map, heads: aoa[head], rows: rows };
  }

  function adminTools(u) {
    // نسخة التسطيب: الأدوات دي لموظف أجزا بيوزر الصيانة، مش للمالك
    const pro = !!(window.AGZA_EDITION || {}).product;
    if (((u.session && u.session.role) || '') !== (pro ? 'maint' : 'owner')) {
      ui = u; st = null;
      u.openWindow('ادوات ادارية للصيانة', '<div class="ag-soon"><p class="ag-soon-h">' + (pro ? 'الشاشة دي للصيانة: كلّم موظف أجزا' : 'الشاشة دي للمالك بس') + '</p></div>', 'admintools-denied');
      return;
    }
    const my = openScreen(u, 'admintools', 'ادوات ادارية للصيانة',
      '<div class="tl tl-admin"><div class="sa-list tl-list adm-list" tabindex="0"><table><thead><tr><th>اسم العملية</th><th>في أجزا</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="tl-acts">' + btn('run', 'تنفيذ') + btn('exit', 'خروج', 'it-soft tl-gap') + '</div><input type="file" id="admFile" accept=".xlsx,.xls,.csv" hidden></div>');
    my.list = ADMIN;
    const draw = () => {
      const body = $q('.adm-list tbody');
      if (!body) return;
      body.innerHTML = ADMIN.map((r, i) => '<tr data-k="' + i + '"' + (i === my.sel ? ' class="on"' : '') + (r[1] ? ' data-run' : '') + '><td dir="auto">' + esc(r[0]) +
        '</td><td dir="auto" class="adm-why">' + esc(r[2]) + '</td></tr>').join('');
      setOff('run', !ADMIN[my.sel][1] || my.busy);
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const busy = (b, text) => { my.busy = b; say(text || ''); draw(); };
    const done = (text) => { busy(false); if (st === my && mine()) say(text, 'ag-ok'); };
    const oops = (e) => { busy(false); fail(e); };
    const mobiles = () => {
      busy(true, 'بدوّر على الأرقام القديمة…');
      rpc('admin_mobiles', { p_apply: false }).then((r) => {
        busy(false);
        if (st !== my || !mine()) return;
        if (!r.count) { say('مفيش أرقام موبايل قديمة: كل الأرقام على النظام الجديد', 'ag-ok'); return; }
        const p = popup('تعديل ارقام الموبايلات', '<p class="sa-qtext">' + esc(u.num(r.count)) + ' رقم قديم' + (r.taken ? ' (' + esc(u.num(r.taken)) + ' منهم رقمه الجديد لعميل تاني فهيفضل زي ما هو)' : '') + ':</p>' +
          '<div class="sa-list adm-mob"><table><thead><tr><th>مين</th><th>الاسم</th><th>القديم</th><th>الجديد</th></tr></thead><tbody>' +
          r.list.map((x) => '<tr' + (x.taken ? ' class="adm-taken"' : '') + '><td>' + esc(x.kind) + '</td><td dir="auto">' + esc(x.who) + '</td><td dir="ltr">' + esc(x.old) +
            '</td><td dir="ltr">' + (x.taken ? 'متاخد' : esc(x.new)) + '</td></tr>').join('') + '</tbody></table></div>' +
          '<div class="sa-acts"><button type="button" class="it-btn" data-yes>تعديل</button><button type="button" class="it-btn it-soft" data-close data-no>Cancel</button></div>');
        const y = p.q('[data-yes]');
        y.onclick = () => {
          close(p);
          busy(true, 'بعدّل…');
          rpc('admin_mobiles', { p_apply: true }).then((a) => done('اتعدل ' + u.num(a.applied) + ' رقم للنظام الجديد' + (a.taken ? '، و' + u.num(a.taken) + ' فضلوا زي ما هما' : ''))).catch(oops);
        };
        y.focus();
        p.key = (e) => (e.key === 'Enter' && e.target === y ? (y.click(), true) : false);
      }).catch(oops);
    };
    const excel = () => { const f = $q('#admFile'); if (f) { f.value = ''; f.click(); } };
    const xlPreview = (name, x, r) => {
      const cols = Object.keys(XL_NAMES).filter((k) => x.map[k] != null).map((k) => XL_NAMES[k] + ' ← «' + String(x.heads[x.map[k]]).trim() + '»').join(' · ');
      const line = (n) => (x.rows[n - 1] ? x.rows[n - 1].line : n);
      const what = (q) => (q.status === 'new' ? 'جديد' : q.dup_of ? 'مكرر في الملف (زي سطر ' + line(q.dup_of) + ')' : q.note || '');
      const list = (r.rows || []).concat((r.problems || []).filter((q) => q.n > (r.rows || []).length));
      const p = popup('ادخال اصناف من ملف اكسل', '<p class="sa-qtext" dir="auto">' + esc(name) + ': ' + esc(u.num(r.total)) + ' سطر</p>' +
        '<p class="fl-hint adm-xl-cols" dir="auto">الأعمدة: ' + esc(cols) + '</p>' +
        '<p class="adm-xl-sum">هيتضاف <b>' + esc(u.num(r.added)) + '</b> · موجود قبل كده <b>' + esc(u.num(r.existing)) + '</b> · فيه مشكلة <b>' + esc(u.num(r.bad)) + '</b></p>' +
        '<div class="sa-list adm-mob adm-xl"><table><thead><tr><th>السطر</th><th>اسم الصنف</th><th>سعر البيع</th><th>الباركود</th><th>الحالة</th></tr></thead><tbody>' +
        list.map((q) => {
          const s = x.rows[q.n - 1] || {};
          return '<tr class="adm-' + esc(q.status) + '"><td dir="ltr">' + esc(line(q.n)) + '</td><td dir="auto">' + esc(s.name || '') + '</td><td dir="ltr">' + esc(s.price || '') +
            '</td><td dir="ltr">' + esc(s.barcode || '') + '</td><td dir="auto">' + esc(what(q)) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<p class="fl-hint">الأرصدة مش من هنا: بتتدخل من «جرد المخزون».</p>' +
        '<div class="sa-acts"><button type="button" class="it-btn" data-yes' + (r.added ? '' : ' disabled') + '>ادخال</button><button type="button" class="it-btn it-soft" data-close data-no>Cancel</button></div>', true);
      const y = p.q('[data-yes]');
      y.onclick = () => {
        close(p);
        busy(true, 'بدخّل الأصناف…');
        rpc('import_items', { p: { dry: false, rows: x.rows } }).then((a) => done('اتضاف ' + u.num(a.added) + ' صنف من «' + name + '»' +
          (a.existing ? '، و' + u.num(a.existing) + ' كانوا موجودين' : '') + (a.bad ? '، و' + u.num(a.bad) + ' فيهم مشكلة' : ''))).catch(oops);
      };
      (r.added ? y : p.q('[data-no]')).focus();
      p.key = (e) => (e.key === 'Enter' && e.target === y ? (y.click(), true) : false);
    };
    const gotFile = (file) => {
      if (!file || my.busy) return;
      busy(true, 'بقرا الملف…');
      readXl(file).then((aoa) => {
        const x = xlRows(aoa);
        if (!x) throw new Error('مالقيتش عمود «اسم الصنف» في أول 10 سطور من الملف: أول سطر لازم يبقى فيه أسماء الأعمدة (اسم الصنف، سعر البيع، الباركود، …)');
        if (!x.rows.length) throw new Error('الملف مفيهوش أصناف تحت أسماء الأعمدة');
        if (x.rows.length > 20000) throw new Error('الملف فيه أكتر من 20,000 سطر: قسمه على أكتر من ملف');
        say('بعاين الأصناف…');
        return rpc('import_items', { p: { dry: true, rows: x.rows } }).then((r) => { busy(false); if (st === my && mine()) xlPreview(file.name, x, r); });
      }).catch(oops);
    };
    const run = () => {
      const r = ADMIN[my.sel];
      if (my.busy || my.pops.length) return;
      if (!r[1]) { say(r[0] + ': ' + r[2]); return; }
      if (r[1] === 'mobiles') { mobiles(); return; }
      if (r[1] === 'excel') { excel(); return; }
      ask('متأكد من «' + r[0] + '»؟', () => {
        if (r[1] === 'stats') {
          busy(true, 'بحدّث بيانات البرنامج…');
          rpc('admin_refresh_stats', {}).then((x) => done('اتحدثت بيانات البرنامج: ' + u.num(x.tables) + ' جدول')).catch(oops);
        } else {
          busy(true, 'بدوّر على الأرصدة السالبة…');
          rpc('fix_negative_batches', {}).then((x) => done('عدد المدخلات ولها أرصدة سالبة: ' + u.num(x.negative || 0) + ' · عدد المدخلات التى تم ضبطها: ' + u.num(x.fixed || 0))).catch(oops);
        }
      });
    };
    my.home = () => { const l = $q('.adm-list'); if (l && !my.pops.length) l.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) { const a = b.getAttribute('data-act'); if (a === 'exit') u.closeWindow(); else if (a === 'run') run(); return; }
      const tr = e.target.closest('.adm-list tr[data-k]');
      if (tr) { my.sel = Number(tr.getAttribute('data-k')); say(''); draw(); if (e.detail === 2) run(); }
    };
    my.keys = (e) => (moveSel(e, ADMIN.length, draw) ? true : e.key === 'Enter' && !e.target.closest('button') ? (run(), true) : false);
    wire(u);
    $q('#admFile').addEventListener('change', (e) => gotFile(e.target.files && e.target.files[0]));
    draw();
    my.home();
  }

  // ------------------------------------------------------------------ تعديل سعر بيع الاصناف حسب القرار (زي فارما فلاي PriceChangeForm2016)
  // فارما فلاي: «تغيير اسعار الاصناف اللتي يقل سعرها او يساوى 30 جنيه بنسبة 20 في المية او 2 جنيه حسب القرار من غير اعتبار لسعر الشريط»،
  // و«تحديث الاسعار بنائا على التعليمات الجديدة والمنشورة على موقع الوزارة». عندنا القرار بأرقامه، والمنشور من ملف اكسل،
  // والاتنين بمعاينة قبل التنفيذ، وكل تعديل عملية ليها «رجوع». الدفتر: 202612111000. للمالك والمشرف.
  const PL_COLS = {
    name: XL_COLS.name.concat(['الاسم التجاري', 'اسم تجاري', 'trade name', 'tradename', 'brand', 'brand name', 'drug name']),
    price: ['السعر الجديد', 'سعر جديد', 'new price', 'newprice', 'new public price', 'price new', 'السعر', 'سعر', 'سعر البيع', 'سعر الجمهور', 'price', 'public price'],
    old_price: ['السعر القديم', 'سعر قديم', 'old price', 'oldprice', 'old public price', 'price old'],
    barcode: XL_COLS.barcode
  };
  const PL_NAMES = { name: 'اسم الصنف', price: 'السعر الجديد', old_price: 'السعر القديم', barcode: 'الباركود' };
  const PL_MAP = {};
  Object.keys(PL_COLS).forEach((k) => PL_COLS[k].forEach((h) => { PL_MAP[xlNorm(h)] = k; }));
  function plRows(aoa) {
    let head = -1, map = null, hits = 0;
    for (let i = 0; i < Math.min(10, aoa.length); i++) {
      const m = {};
      let h = 0;
      (aoa[i] || []).forEach((c, j) => { const k = PL_MAP[xlNorm(c)]; if (k && m[k] == null) { m[k] = j; h++; } });
      if ((m.name != null || m.barcode != null) && m.price != null && h > hits) { head = i; map = m; hits = h; }
    }
    if (!map) return null;
    const rows = [];
    for (let i = head + 1; i < aoa.length; i++) {
      const a = aoa[i] || [];
      if (!a.some((c) => String(c).trim() !== '')) continue;
      const g = (k) => (map[k] == null ? '' : a[map[k]]);
      rows.push({ line: i + 1, name: String(g('name')).trim(), price: xlNum(g('price')), old_price: xlNum(g('old_price')), barcode: xlDig(g('barcode')) });
    }
    return { map: map, heads: aoa[head], rows: rows };
  }
  const ROUNDS = [['0', 'من غير تقريب'], ['0.25', 'لأقرب 25 قرش (لفوق)'], ['0.5', 'لأقرب 50 قرش (لفوق)'], ['1', 'لأقرب جنيه (لفوق)']];
  const KINDS = { decree: 'بالقرار', list: 'من المنشور', undo: 'رجوع' };
  function priceDecree(u) {
    if (!/^(owner|manager)$/.test((u.session && u.session.role) || '')) {
      ui = u; st = null;
      u.openWindow('تعديل سعر بيع الاصناف حسب القرار', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمشرف</p></div>', 'pricedecree-denied');
      return;
    }
    const num = (id, v, max) => '<input id="' + id + '" type="text" inputmode="decimal" dir="ltr" maxlength="' + (max || 7) + '" value="' + v + '">';
    const my = openScreen(u, 'pricedecree', 'تعديل سعر بيع الاصناف حسب القرار',
      '<div class="tl tl-price"><fieldset class="rp-box pd-box"><legend>بالقرار</legend>' +
        '<p class="pd-rule">الأصناف اللي سعرها أقل من أو يساوى ' + num('pdLimit', '30') + ' جنيه تزيد بنسبة ' + num('pdPct', '20', 5) + ' % أو ' + num('pdMin', '2') +
        ' جنيه (الأكبر فيهم)، من غير اعتبار لسعر الشريط</p>' +
        '<div class="pd-opts"><label class="sa-f"><span>التقريب</span><select id="pdRound">' + ROUNDS.map((r) => '<option value="' + r[0] + '">' + r[1] + '</option>').join('') + '</select></label>' +
        '<label class="sa-f"><span>التصنيف الرئيسى</span><select id="pdMain"><option value="">كل التصنيفات</option></select></label>' +
        '<label class="pd-chk"><input type="checkbox" id="pdStock"> الأصناف اللي ليها رصيد بس</label></div>' +
        '<p class="fl-hint">القيم الأولى هى قرار مايو 2016. الأصناف «سعر متغير» والخدمات مش داخلين.</p>' +
        '<div class="tl-acts">' + btn('decree', 'معاينة القرار') + '</div></fieldset>' +
      '<fieldset class="rp-box pd-box"><legend>من منشور الوزارة</legend>' +
        '<p class="pd-rule">تحديث الاسعار بنائا على التعليمات الجديدة والمنشورة على موقع الوزارة: ملف اكسل أو CSV فيه اسم الصنف والسعر الجديد ' +
        '(والسعر القديم والباركود لو موجودين).</p><div class="tl-acts">' + btn('list', 'اختيار ملف المنشور') + '</div></fieldset>' +
      '<p class="tl-sub">عمليات تعديل الأسعار</p>' +
      '<div class="sa-list tl-list pd-runs" tabindex="0"><table><thead><tr><th>#</th><th>النوع</th><th>الوقت</th><th>الأصناف</th><th>بواسطة</th><th>ملاحظة</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="tl-acts">' + btn('undo', 'رجوع عن العملية') + btn('exit', 'خروج', 'it-soft tl-gap') + '</div>' +
      '<input type="file" id="pdFile" accept=".xlsx,.xls,.csv" hidden></div>');
    const dmy = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) + ' ' + s.slice(11, 16) : '');
    const money = (v) => (v == null ? '' : Number(v).toFixed(2));
    const draw = () => {
      const body = $q('.pd-runs tbody');
      if (!body) return;
      const list = my.list || [];
      my.sel = clamp(my.sel, 0, Math.max(0, list.length - 1));
      body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '"' + (i === my.sel ? ' class="on"' : '') + (r.undone ? ' data-undone' : '') + '><td dir="ltr">' + esc(r.id) +
        '</td><td>' + esc(KINDS[r.kind] || r.kind) + (r.undone ? ' (اترجع فيها)' : '') + '</td><td dir="ltr">' + esc(dmy(r.at)) + '</td><td dir="ltr">' + esc(u.num(r.items)) +
        '</td><td dir="auto">' + esc(r.by || '') + '</td><td dir="auto">' + esc(r.note || '') + '</td></tr>').join('') ||
        '<tr><td colspan="6" class="sc-empty">' + (my.list ? 'مفيش عمليات لسه' : 'بجيب العمليات…') + '</td></tr>';
      const r = list[my.sel];
      setOff('undo', my.busy || !r || r.undone || r.kind === 'undo');
      setOff('decree', my.busy); setOff('list', my.busy);
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const runs = () => load(my, 'price_runs', {}, (l) => { my.list = l || []; draw(); });
    const busy = (b, text) => { my.busy = b; say(text || ''); draw(); };
    const oops = (e) => { busy(false); fail(e); };
    // الشباك المشترك: سطور بمربع، والتنفيذ باللي متعلّم
    const preview = (title, head, intro, rows, tail, kind, note) => {
      const p = popup(title, '<div class="pd-intro">' + intro + '</div>' +
        '<div class="sa-list adm-mob pd-prev"><table><thead><tr><th class="tl-box"><input type="checkbox" data-all checked aria-label="الكل"></th>' + head.map((h) => '<th>' + h + '</th>').join('') +
        '</tr></thead><tbody>' + rows.map((r, i) => '<tr class="pd-' + esc(r.cls) + '">' + '<td class="tl-box">' + (r.pick != null ? '<input type="checkbox" data-i="' + i + '"' + (r.pick ? ' checked' : '') + '>' : '') +
          '</td>' + r.cells.map((c) => '<td dir="auto">' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' + (tail || '') +
        '<div class="sa-acts"><button type="button" class="it-btn" data-yes>تنفيذ</button><button type="button" class="it-btn it-soft" data-close data-no>Cancel</button></div>', true);
      const y = p.q('[data-yes]');
      const picked = () => Array.prototype.map.call(p.shade.querySelectorAll('input[data-i]:checked'), (b) => rows[Number(b.getAttribute('data-i'))]);
      const count = () => { const n = picked().length; y.textContent = 'تنفيذ (' + u.num(n) + ' صنف)'; y.disabled = !n; };
      p.shade.addEventListener('change', (e) => {
        if (e.target.matches('[data-all]')) p.shade.querySelectorAll('input[data-i]').forEach((b) => { b.checked = e.target.checked; });
        count();
      });
      count();
      y.onclick = () => {
        const list = picked().map((r) => ({ id: r.id, price: Number(r.price) }));
        ask('متأكد من تعديل سعر بيع ' + u.num(list.length) + ' صنف؟', () => {
          close(p);
          busy(true, 'بعدّل الأسعار…');
          rpc('price_apply', { p: { kind: kind, note: note, rows: list } }).then((a) => {
            busy(false);
            if (st !== my || !mine()) return;
            say('اتعدل سعر ' + u.num(a.n) + ' صنف (العملية ' + a.run + '). لو فيه غلط: «رجوع عن العملية»', 'ag-ok');
            my.sel = 0; runs();
          }).catch(oops);
        });
      };
      (y.disabled ? p.q('[data-no]') : y).focus();
      p.key = (e) => (e.key === 'Enter' && e.target === y ? (y.click(), true) : false);
    };
    const decree = () => {
      if (my.busy || my.pops.length) return;
      const v = (id) => xlNum($q('#' + id).value);
      const q = { limit: v('pdLimit'), pct: v('pdPct'), min_inc: v('pdMin'), round: Number($q('#pdRound').value), main_category_id: $q('#pdMain').value || null, stock_only: $q('#pdStock').checked };
      busy(true, 'بحسب الأسعار الجديدة…');
      rpc('price_decree_preview', { p: q }).then((r) => {
        busy(false);
        if (st !== my || !mine()) return;
        if (!r.rows.length) { say('مفيش أصناف هيتغير سعرها بالقرار ده', 'ag-ok'); return; }
        const main = $q('#pdMain'), mname = main.value ? main.options[main.selectedIndex].text : '';
        const note = 'حتى ' + r.limit + ' جنيه: ' + r.pct + '% أو ' + r.min_inc + ' جنيه' + (mname ? ' · ' + mname : '');
        preview('تعديل سعر بيع الاصناف حسب القرار', ['الكود', 'اسم الصنف', 'السعر القديم', 'السعر الجديد', 'الرصيد'],
          '<p class="sa-qtext">' + esc(u.num(r.rows.length)) + ' صنف هيتغير سعره (' + esc(note) + '). شيل العلامة من اللي مش داخل فى القرار.</p>',
          r.rows.map((x) => ({ id: x.id, price: x.new, pick: true, cls: 'change',
            cells: [esc(x.id), esc(x.name), money(x.old), '<b>' + money(x.new) + '</b>', esc(u.num(x.stock))] })), '', 'decree', note);
      }).catch(oops);
    };
    const gotFile = (file) => {
      if (!file || my.busy) return;
      busy(true, 'بقرا ملف المنشور…');
      readXl(file).then((aoa) => {
        const x = plRows(aoa);
        if (!x) throw new Error('مالقيتش عمود «اسم الصنف» (أو الباركود) وعمود «السعر الجديد» في أول 10 سطور من الملف');
        if (!x.rows.length) throw new Error('الملف مفيهوش أصناف تحت أسماء الأعمدة');
        if (x.rows.length > 30000) throw new Error('الملف فيه أكتر من 30,000 سطر: قسمه على أكتر من ملف');
        say('بدوّر على أصناف المنشور…');
        return rpc('price_list_match', { p: { rows: x.rows } }).then((r) => {
          busy(false);
          if (st !== my || !mine()) return;
          const cols = Object.keys(PL_NAMES).filter((k) => x.map[k] != null).map((k) => PL_NAMES[k] + ' ← «' + String(x.heads[x.map[k]]).trim() + '»').join(' · ');
          const src = (q) => x.rows[q.n - 1] || {};
          const rows = r.rows.filter((q) => q.status === 'change' || q.status === 'guess').map((q) => ({ id: q.id, price: q.new, pick: q.status === 'change', cls: q.status,
            cells: [esc(src(q).line), esc(src(q).name || src(q).barcode), esc(q.item), money(q.old), '<b>' + money(q.new) + '</b>',
              q.status === 'guess' ? 'أقرب اسم: علّم عليه لو هو' : 'اتلاقى'] }));
          const lost = r.rows.filter((q) => q.status === 'none' || q.status === 'bad');
          const tail = lost.length ? '<p class="tl-sub">الاصناف الموجودة فى المنشور ولم يستطيع أجزا ايجاد مثيل لها فى البيانات المسجلة (' + esc(u.num(lost.length)) + ')</p>' +
            '<div class="sa-list adm-mob pd-lost"><table><thead><tr><th>السطر</th><th>اسم الصنف</th><th>السعر الجديد</th><th>ليه</th></tr></thead><tbody>' +
            lost.map((q) => '<tr><td dir="ltr">' + esc(src(q).line) + '</td><td dir="auto">' + esc(src(q).name || src(q).barcode) + '</td><td dir="ltr">' + esc(src(q).price) +
              '</td><td dir="auto">' + esc(q.note || 'مالوش مثيل') + '</td></tr>').join('') + '</tbody></table></div>' : '';
          if (!rows.length) {
            say(file.name + ': مفيش صنف سعره هيتغير (' + u.num(r.same) + ' زي ما هو، و' + u.num(r.none + r.bad) + ' مالوش مثيل)', 'ag-ok');
            return;
          }
          preview('تحديث الاسعار من منشور الوزارة', ['السطر', 'فى المنشور', 'الصنف عندنا', 'السعر القديم', 'السعر الجديد', 'الحالة'],
            '<p class="sa-qtext" dir="auto">' + esc(file.name) + ': ' + esc(u.num(r.total)) + ' سطر</p><p class="fl-hint" dir="auto">الأعمدة: ' + esc(cols) + '</p>' +
            '<p class="adm-xl-sum">هيتغير سعره <b>' + esc(u.num(r.change)) + '</b> · أقرب اسم <b>' + esc(u.num(r.guess)) + '</b> · سعره زي ما هو <b>' + esc(u.num(r.same)) +
            '</b> · مالوش مثيل <b>' + esc(u.num(r.none + r.bad)) + '</b></p>', rows, tail, 'list', file.name.slice(0, 300));
        });
      }).catch(oops);
    };
    const undo = () => {
      const r = (my.list || [])[my.sel];
      if (!r || r.undone || r.kind === 'undo' || my.busy || my.pops.length) return;
      ask('متأكد من الرجوع عن العملية ' + r.id + '؟ الأصناف اللي سعرها لسه زي ما العملية سابته هترجع لسعرها القديم', () => {
        busy(true, 'برجّع الأسعار…');
        rpc('price_run_undo', { p: { id: r.id } }).then((a) => {
          busy(false);
          if (st !== my || !mine()) return;
          say('رجع ' + u.num(a.n) + ' صنف لسعره القديم' + (a.skipped ? '، و' + u.num(a.skipped) + ' اتغير سعره بعد العملية فاتساب' : ''), 'ag-ok');
          my.sel = 0; runs();
        }).catch(oops);
      });
    };
    my.home = () => { const b = $q('[data-act="decree"]'); if (b && !my.pops.length && !$q('.tl-price').contains(document.activeElement)) b.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') u.closeWindow(); else if (a === 'decree') decree(); else if (a === 'undo') undo();
        else if (a === 'list') { const f = $q('#pdFile'); if (f && !my.busy) { f.value = ''; f.click(); } }
        return;
      }
      const tr = e.target.closest('.pd-runs tr[data-k]');
      if (tr) { my.sel = Number(tr.getAttribute('data-k')); say(''); draw(); }
    };
    my.keys = (e) => (e.target.closest('.pd-runs') ? moveSel(e, (my.list || []).length, draw) : false);
    wire(u);
    $q('#pdFile').addEventListener('change', (e) => gotFile(e.target.files && e.target.files[0]));
    draw();
    my.home();
    runs();
    u.call('/main_categories?select=id,name&active=is.true&order=no').then((l) => {
      const s = $q('#pdMain');
      if (st !== my || !mine() || !s) return;
      s.insertAdjacentHTML('beforeend', (l || []).map((c) => '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>').join(''));
    }).catch(() => {});
  }

  function wire(u) {
    const my = st;
    // الضغطات على .tl بس: الشباك نفسه بيتفتح من جديد كل مرة، فالمستمع بيروح معاه
    const root = $q('.tl');
    root.addEventListener('click', (e) => { if (st === my && mine()) my.click(e); });
  }

  window.AgzaScreens.notes = (u) => notes(u, 'shift');
  window.AgzaScreens['reorder-notes'] = (u) => notes(u, 'reorder');
  window.AgzaScreens.tasks = tasks;
  window.AgzaScreens.phones = phones;
  window.AgzaScreens.endperiod = endPeriod;
  window.AgzaScreens.admintools = adminTools;
  window.AgzaScreens.pricedecree = priceDecree;

  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { stop(); if (top.esc) top.esc(); else close(top); return; }
      if (e.key === 'Enter' && e.target.closest && e.target.closest('button[data-close]')) { e.stopImmediatePropagation(); return; }
      if (top.key && top.key(e)) { stop(); return; }
      if (e.key !== 'Tab') e.stopImmediatePropagation();
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (st.keys && st.keys(e)) stop();
  }, true);
});
