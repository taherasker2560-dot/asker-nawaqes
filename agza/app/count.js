/* أجزا (2026-12-08): «جرد المخزون» (Ctrl+U): نسخة من معالج فارما فلاي.
   Step 0 «جرد الأصناف التى لم يتم جردها منذ …؟» + «كل المخازن» أو «مخزن واحد ..» و«اختيار مخزن» + «طباعة قائمة بالأصناف ذات الأرصدة السالبة»، Step 1 «ضع علامة صح امام فئات الأصناف
   المراد جردها» + «أختيار الكل»، Step 2 «إختار الصنف الذى ستبدأ به الجرد»، Step 3 «… الذي ستنتهي به الجرد»؛ خروج / السابق / التالى.
   «نتيجة البحث لجرد المخزون»: «كود | اسم الصنف | الكمية قبل | الأجزاء | سعر البيع | القيمة البيعية | الكمية بعد | الأجزاء | X | المخزن | ☐»،
   سطر لكل صنف × مخزن. «الكمية بعد» بتتكتب في السطر (رقم = يبدأ الكتابة، Enter = اللي بعده) وبتعلّم ☐. تحت: «القيمة البيعية قبل الجرد ←
   بعد الجرد»، و«تعديل الكمية» بيحفظ الفرق للي عليهم ☐. «جدول تعديل الكمية» (F2) زي فارما فلاي (frmCountUpdate): كمية لكل تاريخ صلاحية
   للصنف في المخزن + «إضافة تاريخ» + «حفظ و خروج» (بيكتب «الكمية بعد» والتواريخ، والحفظ من «تعديل الكمية»)؛ صاحب [X] (صلاحية رصيدها سالب) بيتعدل من هنا بس.
   اللي اتكتب بيفضل لو الشباك اتقفل (localStorage). «طباعة لواصق»: الأصناف الظاهرة بتواريخها للحقيبة (labels.js). للمالك والمدير،
   و«جرد مؤجل» زي فارما فلاي (اعدادات فلاى): الصيدلي والكاشير بيجردوا والكميات بتستنى موافقة المشرف («تعديل المخزون ← تعديلات تحتاج موافقة المشرف»).
   الصنف اللي عليه تعديل مستني: «يوجد لهذا الصنف بعض عمليات تعديل الرصيد …» و«هل تود ازالة هذه التعديلات للبدء من جديد؟».
   الدفتر: ph.cat_list('sub') / store_list / count_names / count_sheet (p_store: فاضي = كل المخازن) / count_months / count_negative / save_stock_count (months لكل سطر)
   / count_access (مؤجل؟ وكام تعديل مستني) / pending_count_clear. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia;
  let ui = null;
  let st = null;      // { deferred (جرد مؤجل: للموافقة), pending (كام تعديل مستني موافقة المشرف)، step, since, store (null = كل المخازن، 0 = مخزن واحد لسه ماتختارش), stores, cats (null = الكل), catList, names, from, to, rows, after {key: units}, months {key: [{month, units}]}, off {key: true}, sel, edit, pops, busy, uuid, user }

  const esc = (s) => ui.esc(s);
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const packs = (u, parts) => (parts > 1 ? Math.trunc(u / parts) : Math.round(u * 100) / 100);
  const rest = (u, parts) => (parts > 1 ? Math.round((u - Math.trunc(u / parts) * parts) * 100) / 100 : 0);
  const value = (u, r) => (Number(u) / (r.parts > 1 ? r.parts : 1)) * Number(r.price || 0);
  const keyOf = (r) => r.item_id + ':' + r.location_id;
  const uuid = () => {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const r = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
    r[6] = (r[6] & 15) | 64; r[8] = (r[8] & 63) | 128;
    const h = r.map((b) => (b + 256).toString(16).slice(1)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  const role = () => (ui && ui.session && ui.session.role) || '';
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'stockcount'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#cnMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say(e.message || String(e), 'ag-err'); };
  const lsKey = () => 'agza.count.' + st.user;
  const keep = () => {
    try {
      if (!Object.keys(st.after).length) { localStorage.removeItem(lsKey()); return; }
      localStorage.setItem(lsKey(), JSON.stringify({ since: st.since, store: st.store, cats: st.cats, range: st.range, after: st.after, months: st.months, off: st.off, uuid: st.uuid }));
    } catch (e) { /* مفيش تخزين */ }
  };
  const loadDraft = () => { try { const d = JSON.parse(localStorage.getItem(lsKey()) || 'null'); return d && d.after ? d : null; } catch (e) { return null; } };
  const nameAt = (i) => (st.names[i] || {}).name || '';

  // ------------------------------------------------------------------ المعالج
  function shell(inner, foot) {
    return '<div class="sa cn">' + inner + '<p id="cnMsg" class="sa-msg" role="status"></p>' + foot + '<div class="cn-sheet"></div><div class="sa-pops"></div></div>';
  }
  const wizFoot = () => '<div class="it-bottom cn-wiz-foot"><button type="button" class="it-btn" data-act="exit">خروج</button><span class="it-sp"></span>' +
    '<button type="button" class="it-btn it-soft" data-act="back"' + (st.step ? '' : ' disabled') + '>السابق</button>' +
    '<button type="button" class="it-btn" data-act="next">التالى</button></div>';
  function draw() {
    const body = ui.body();
    if (!body) return;
    if (st.step === 0) {
      body.innerHTML = shell('<p class="cn-step">Step 0</p><div class="cn-box"><label class="sa-f"><span>جرد الأصناف التى لم يتم جردها منذ …؟</span>' +
        '<span class="tr-pick"><input id="cnSince" type="date" value="' + esc(st.since || '') + '"><button type="button" class="it-btn it-soft" data-act="cal" aria-label="اختار التاريخ">..</button></span></label>' +
        '<p class="ag-muted">فاضي = كل الأصناف. «آخر جرد» من فارما فلاي، وكل جرد هنا بيكتبه.</p>' +
        // زي فارما فلاي: «كل المخازن» أو «مخزن واحد ..» (واحد بس فيهم عليه علامة) و«اختيار مخزن»
        '<div class="cn-stores"><label class="cn-st"><input type="checkbox" id="cnAllStores"' + (st.store === null ? ' checked' : '') + '> كل المخازن</label>' +
        '<label class="cn-st"><input type="checkbox" id="cnOneStore"' + (st.store !== null ? ' checked' : '') + '> مخزن واحد ..</label>' +
        '<label class="cn-st"><span>اختيار مخزن</span><select id="cnStore"' + (st.store === null ? ' disabled' : '') + '><option value="0">—</option>' +
          (st.stores || []).map((s) => '<option value="' + s.id + '"' + (s.id === st.store ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('') + '</select></label></div>' +
        '<button type="button" class="it-btn it-soft" data-act="neg">طباعة قائمة بالأصناف ذات الأرصدة السالبة</button>' + pendNote() + '</div>', wizFoot());
      const d = $q('#cnSince');
      d.addEventListener('change', () => { st.since = d.value || ''; });
      const all = $q('#cnAllStores'), one = $q('#cnOneStore'), sel = $q('#cnStore');
      const setStore = (v) => { st.store = v; all.checked = v === null; one.checked = v !== null; sel.disabled = v === null; if (v === null) sel.value = '0'; };
      all.addEventListener('change', () => { if (all.checked) setStore(null); else { setStore(Number(sel.value) || 0); sel.focus(); } });
      one.addEventListener('change', () => { if (one.checked) { setStore(Number(sel.value) || 0); sel.focus(); } else setStore(null); });
      sel.addEventListener('change', () => { st.store = Number(sel.value) || 0; if (st.store) say(''); });
      if (!st.stores) {
        // بيملا القايمة بس (مش رسم الخطوة من جديد: كده شباك «تكمّل الجرد؟» اللي فوقها كان بيضيع)
        rpc('store_list', {}).then((list) => {
          st.stores = list || [];
          const s = mine() && st.step === 0 ? $q('#cnStore') : null;
          if (s) s.innerHTML = '<option value="0">—</option>' + st.stores.map((x) => '<option value="' + x.id + '"' + (x.id === st.store ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('');
          // الغلطة بتبان في الخطوة دي بس: «جرد الصنف» من الكارت بيروح للنتيجة على طول، ورد متأخر كان بيمسح رسالتها (وقعت على CI)
        }).catch((e) => { if (mine() && st.step === 0) fail(e); });
      }
      d.focus();
    } else if (st.step === 1) {
      const all = st.cats === null;
      body.innerHTML = shell('<p class="cn-step">Step 1</p><p class="cn-q">ضع علامة صح امام فئات الأصناف المراد جردها</p>' +
        '<label class="cn-all"><input type="checkbox" id="cnAll"' + (all ? ' checked' : '') + '> أختيار الكل</label>' +
        '<div class="sa-list cn-cats">' + (st.catList || []).map((c) => '<label class="cn-cat"><input type="checkbox" data-cat="' + c.id + '"' +
          (all || (st.cats || []).indexOf(c.id) >= 0 ? ' checked' : '') + '> <span dir="auto">' + esc(c.name) + '</span> <small>' + (c.items || 0) + '</small></label>').join('') +
        (st.catList ? '' : '<p class="ag-muted">بجيب الفئات…</p>') + '</div>', wizFoot());
      const box = $q('#cnAll');
      box.addEventListener('change', () => { st.cats = box.checked ? null : []; ui.body().querySelectorAll('[data-cat]').forEach((x) => { x.checked = box.checked; }); });
      ui.body().querySelectorAll('[data-cat]').forEach((x) => x.addEventListener('change', () => {
        const ids = Array.prototype.filter.call(ui.body().querySelectorAll('[data-cat]'), (y) => y.checked).map((y) => Number(y.getAttribute('data-cat')));
        st.cats = ids.length === (st.catList || []).length ? null : ids;
        box.checked = st.cats === null;
      }));
      box.focus();
    } else if (st.step === 2 || st.step === 3) {
      body.innerHTML = shell('<p class="cn-step">Step ' + st.step + '</p><p class="cn-q">' + (st.step === 2 ? 'إختار الصنف الذى ستبدأ به الجرد' : 'إختار الصنف الذي ستنتهي به الجرد') + '</p>' +
        '<div class="mic-row"><label class="sa-f"><span>اكتب جزء من الاسم</span><input id="cnFind" type="search" dir="ltr" autocomplete="off"></label>' + M.mic('#cnFind', 'قول اسم الصنف') + '</div>' +
        '<div class="sa-list cn-names" tabindex="0"><table><tbody></tbody></table></div>', wizFoot());
      const find = $q('#cnFind');
      find.addEventListener('input', () => { const i = findName(find.value); if (i >= 0) { setPick(i); } });
      drawNames();
      find.focus();
    } else {
      drawSheet();
    }
  }
  // قايمة الأسامي: بنرسم حوالين المختار بس (الأسامي ممكن تبقى آلاف)
  const pick = () => (st.step === 2 ? st.from : st.to);
  function setPick(i) {
    const n = st.names.length;
    i = Math.max(st.step === 3 ? st.from : 0, Math.min(n - 1, i));
    if (st.step === 2) { st.from = i; if (st.to < i) st.to = n - 1; } else st.to = i;
    drawNames();
  }
  function drawNames() {
    const body = $q('.cn-names tbody');
    if (!body) return;
    if (!st.names.length) { body.innerHTML = '<tr><td class="sc-empty">مفيش أصناف بالشروط دي</td></tr>'; return; }
    const at = pick(), lo = Math.max(st.step === 3 ? st.from : 0, at - 60), hi = Math.min(st.names.length, at + 60);
    let h = '';
    for (let i = lo; i < hi; i++) h += '<tr data-n="' + i + '"' + (i === at ? ' class="on"' : '') + '><td dir="ltr">' + esc(st.names[i].id) + '</td><td dir="ltr">' + M.pic(st.names[i].id) + esc(st.names[i].name) + '</td></tr>';
    body.innerHTML = h;
    const on = body.querySelector('tr.on');
    if (on) on.scrollIntoView({ block: 'center' });
    say((st.to - st.from + 1) + ' صنف من ' + st.names.length + ' — ' + (st.step === 2 ? 'البداية: ' : 'النهاية: ') + nameAt(at));   // الاسم الإنجليزي في الآخر عشان الترتيب مايتلخبطش
  }
  function findName(q) {
    const t = ascii(q).trim().toUpperCase();
    if (!t) return -1;
    const lo = st.step === 3 ? st.from : 0;
    for (let i = lo; i < st.names.length; i++) if (String(st.names[i].name).toUpperCase().indexOf(t) === 0) return i;
    for (let i = lo; i < st.names.length; i++) if (String(st.names[i].name).toUpperCase().indexOf(t) >= 0) return i;
    return -1;
  }

  function next() {
    if (st.busy) return;
    say('');
    if (st.step === 0) {
      if (st.store === 0) { say('اختار المخزن اللي هتجرده', 'ag-err'); const s = $q('#cnStore'); if (s) s.focus(); return; }
      st.step = 1;
      draw();
      if (!st.catList) {
        rpc('cat_list', { p_kind: 'sub' }).then((list) => { st.catList = (list || []).filter((c) => c.active || c.items); if (mine() && st.step === 1) draw(); }).catch(fail);
      }
    } else if (st.step === 1) {
      if (st.cats && !st.cats.length) { say('علّم فئة واحدة على الأقل', 'ag-err'); return; }
      st.busy = true;
      say('بجيب الأصناف…');
      rpc('count_names', { p_since: st.since || null, p_cats: st.cats, p_store: st.store || null }).then((names) => {
        st.busy = false;
        st.names = names || [];
        st.from = 0; st.to = Math.max(0, st.names.length - 1);
        if (!mine()) return;
        if (!st.names.length) { say('لا توجد اصناف مسجلة ولها رصيد لتلك الوحدات', 'ag-err'); return; }   // نص فارما فلاي
        st.step = 2;
        draw();
      }).catch((e) => { st.busy = false; fail(e); });
    } else if (st.step === 2) {
      st.step = 3; draw();
    } else if (st.step === 3) {
      loadSheet({ from: nameAt(st.from) || null, to: nameAt(st.to) || null });
    }
  }
  function back() { if (st.step > 0 && st.step < 4 && !st.busy) { st.step--; draw(); } }

  // ------------------------------------------------------------------ «نتيجة البحث لجرد المخزون»
  // range = {from, to} أسامي أول وآخر صنف (فاضي = من الأول / لحد الآخر). msg بيبان بعد ما النتيجة تترسم
  function loadSheet(range, msg, kind) {
    st.busy = true;
    say('بجيب الأرصدة…');
    const r0 = range || {};
    rpc('count_sheet', { p_since: st.since || null, p_cats: st.cats, p_from: r0.from || null, p_to: r0.to || null, p_store: st.store || null }).then((rows) => {
      st.busy = false;
      st.rows = rows || [];
      st.range = { from: r0.from || null, to: r0.to || null };
      st.step = 4;
      st.sel = Math.min(st.sel || 0, Math.max(0, st.rows.length - 1));
      st.edit = null;
      keep();
      if (!mine()) return;
      draw();
      if (msg) say(msg, kind);
    }).catch((e) => { st.busy = false; fail(e); });
  }
  const HEAD = ['كود', 'اسم الصنف', 'الكمية قبل', 'الأجزاء', 'سعر البيع', 'القيمة البيعية', 'الكمية بعد', 'الأجزاء', 'X', 'المخزن', '☐'];
  function rowHtml(r, i) {
    const k = keyOf(r), a = st.after[k], has = a != null, on = has && !st.off[k];
    const ed = st.edit && st.edit.i === i;
    const box = (part, v) => '<input class="aj-in cn-in" data-part="' + part + '" inputmode="numeric" dir="ltr" autocomplete="off" aria-label="الكمية بعد" value="' + esc(v) + '">';
    const ap = has ? packs(a, r.parts) : '', ar = has && r.parts > 1 ? rest(a, r.parts) : '';
    return '<tr data-i="' + i + '" class="' + (i === st.sel ? 'on ' : '') + (r.x ? 'cn-x ' : '') + (has ? 'cn-done' : '') + '">' +
      '<td dir="ltr">' + r.item_id + '</td><td dir="ltr">' + M.pic(r.item_id) + esc(r.name) + (r.pending ? ' <small class="cn-pend" dir="rtl" title="عليه تعديل جرد مستني موافقة المشرف">مستني موافقة</small>' : '') + '</td>' +
      '<td dir="ltr">' + packs(Number(r.units), r.parts) + '</td><td dir="ltr">' + (r.parts > 1 ? rest(Number(r.units), r.parts) : '') + '</td>' +
      '<td dir="ltr">' + money(r.price) + '</td><td dir="ltr">' + money(value(r.units, r)) + '</td>' +
      '<td dir="ltr" class="cn-after">' + (ed ? box('p', st.edit.p != null ? st.edit.p : ap) : ap) + (has && st.months[k] && !ed ? '<span class="cn-mon" title="اتكتبت من «جدول تعديل الكمية»">•</span>' : '') + '</td>' +
      '<td dir="ltr" class="cn-after">' + (ed && r.parts > 1 ? box('u', st.edit.u != null ? st.edit.u : ar) : ar) + '</td>' +
      '<td class="cn-xc">' + (r.x ? 'X' : '') + '</td><td dir="auto">' + esc(r.store) + '</td>' +
      '<td><input type="checkbox" data-tick' + (on ? ' checked' : '') + (has ? '' : ' disabled') + ' aria-label="يتعدل"></td></tr>';
  }
  function totals() {
    let before = 0, after = 0, n = 0;
    st.rows.forEach((r) => {
      const k = keyOf(r), a = st.after[k];
      before += value(r.units, r);
      if (a != null && !st.off[k]) { after += value(a, r); n++; } else after += value(r.units, r);
    });
    const e = $q('.cn-totals');
    if (e) e.innerHTML = '<span>القيمة البيعية قبل الجرد <b dir="ltr">' + money(before) + '</b></span><span>←</span><span>بعد الجرد <b dir="ltr">' + money(after) + '</b></span>' +
      '<span class="ag-muted">' + st.rows.length + ' سطر، اتكتب ' + Object.keys(st.after).length + '، هيتعدل ' + n + '</span>';
  }
  function drawSheet() {
    const body = ui.body();
    body.innerHTML = shell('<p class="cn-q">نتيجة البحث لجرد المخزون' + (st.range && st.range.from ? ' <small dir="ltr">' + esc(st.range.from) + ' ← ' + esc(st.range.to || '') + '</small>' : '') + '</p>' +
      '<div class="sa-grid cn-grid" tabindex="0"><table><thead><tr>' + HEAD.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
        (st.rows.map(rowHtml).join('') || '<tr><td colspan="11" class="sc-empty">مفيش أصناف</td></tr>') + '</tbody></table></div>' +
      '<p class="cn-last" dir="auto"></p><div class="cn-totals"></div>' +
      '<p class="ag-muted cn-note">يجب عمل تعديل كمية للصنف صاحب العلامة [أكس] بسبب وجود تواريخ صلاحية لهذا الصنف ذات رصيد سالب</p>' +
      (st.deferred ? '<p class="cn-defer">جرد مؤجل: «تعديل الكمية» بيبعت الكميات لموافقة المشرف، والمخزون مابيتغيرش غير لما يوافق</p>' : ''),
      '<div class="it-bottom"><button type="button" class="it-btn" data-act="apply">تعديل الكمية</button><button type="button" class="it-btn" data-act="months">جدول تعديل الكمية <small>F2</small></button>' +
        '<button type="button" class="it-btn" data-act="print">طباعة الأصناف</button>' +
        '<button type="button" class="it-btn" data-act="labels">طباعة لواصق</button><span class="it-sp"></span><button type="button" class="it-btn" data-act="exit">خروج</button></div>');
    totals();
    lastLine();
    focusGrid();
  }
  // زي فارما فلاي: «اخر جرد مسجل تم لهذا الصنف» للسطر اللي عليه المؤشر
  function lastLine() {
    const e = $q('.cn-last'), r = st.rows[st.sel];
    if (e) e.innerHTML = !r ? '' : r.last_counted ? 'اخر جرد مسجل تم لهذا الصنف: <b dir="ltr">' + esc(r.last_counted) + '</b>' : 'لم يتم تسجيل تاريخ للجرد من قبل لهذا الصنف';
  }
  function patch(i) {
    const tr = $q('.cn-grid tr[data-i="' + i + '"]');
    if (!tr || !st.rows[i]) return;
    tr.outerHTML = rowHtml(st.rows[i], i);
  }
  function focusGrid() {
    if (!mine() || st.pops.length) return;
    const inp = st.edit && $q('.cn-grid tr[data-i="' + st.edit.i + '"] .cn-in[data-part="' + st.edit.part + '"]');
    if (inp) { inp.focus(); inp.select(); inp.scrollIntoView({ block: 'nearest' }); return; }
    const g = $q('.cn-grid');
    if (g) g.focus({ preventScroll: true });
    const on = $q('.cn-grid tr.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  function select(i) {
    if (!st.rows.length) return;
    const old = st.sel;
    st.sel = Math.max(0, Math.min(st.rows.length - 1, i));
    st.edit = null;
    patch(old);
    patch(st.sel);
    lastLine();
    focusGrid();
  }
  // الكتابة في «الكمية بعد»: رقم على السطر بيفتح الخانة، Enter من العبوة للأجزاء وبعدين السطر اللي بعده
  function startEdit(first) {
    const r = st.rows[st.sel];
    if (!r) return;
    if (r.pending) { unlock(r, () => startEdit(first)); return; }
    if (r.x) { openMonths(); return; }   // صاحب [X] بيتعدل من «جدول تعديل الكمية» بس
    st.edit = { i: st.sel, part: 'p', p: first != null ? first : null, u: null };
    patch(st.sel);
    focusGrid();
    if (first != null) { const inp = $q('.cn-in[data-part="p"]'); if (inp) { inp.value = first; const n = inp.value.length; inp.setSelectionRange(n, n); } }
  }
  const whole = (s) => { const t = ascii(s).trim(); return t === '' ? null : /^\d{1,6}$/.test(t) ? Number(t) : -1; };
  function commitEdit(go) {
    const r = st.rows[st.edit.i];
    const pIn = $q('.cn-in[data-part="p"]'), uIn = $q('.cn-in[data-part="u"]');
    const p = whole(pIn ? pIn.value : st.edit.p), u = r.parts > 1 ? whole(uIn ? uIn.value : st.edit.u) : 0;
    if (p === -1 || u === -1) { say('الكمية رقم صحيح', 'ag-err'); return false; }
    if (r.parts > 1 && u != null && u >= r.parts) { say('الأجزاء أقل من ' + r.parts, 'ag-err'); return false; }
    const k = keyOf(r);
    if (p == null && (u == null || u === 0)) delete st.after[k];
    else st.after[k] = (p || 0) * (r.parts > 1 ? r.parts : 1) + (u || 0);
    delete st.months[k];
    delete st.off[k];
    const i = st.edit.i;
    st.edit = null;
    patch(i);
    keep();
    totals();
    say('');
    if (go) select(i + 1); else focusGrid();
    return true;
  }
  function onEnter() {
    const r = st.rows[st.edit.i];
    if (st.edit.part === 'p' && r.parts > 1) {
      const pIn = $q('.cn-in[data-part="p"]');
      st.edit.p = pIn ? pIn.value : st.edit.p;
      st.edit.part = 'u';
      const uIn = $q('.cn-in[data-part="u"]');
      if (uIn) { uIn.focus(); uIn.select(); }
      return;
    }
    commitEdit(true);
  }

  // ------------------------------------------------------------------ «تعديل الكمية» والطباعة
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
    M.hush();
    st.pops.splice(i, 1);
    p.shade.remove();
    if (st.step === 4) focusGrid();
  }
  function ask(text, yes, no) {
    const p = popup('تأكيد', '<p class="sa-qtext" dir="auto">' + esc(text).replace(/\n/g, '<br>') + '</p><div class="sa-acts"><button type="button" class="it-btn" data-yes>نعم</button><button type="button" class="it-btn it-soft" data-no>لا</button></div>');
    const y = p.q('[data-yes]'), n = p.q('[data-no]');
    y.onclick = () => { close(p); yes(); };
    n.onclick = () => { close(p); if (no) no(); };
    y.focus();
    p.key = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (e.code === 'KeyY') { y.click(); return true; }
      if (e.code === 'KeyN') { n.click(); return true; }
      if (e.key === 'Enter') { (document.activeElement === y ? y : n).click(); return true; }
      return false;
    };
    p.esc = () => n.click();
  }
  function apply() {
    if (st.edit && !commitEdit(false)) return;
    const pick = st.rows.filter((r) => st.after[keyOf(r)] != null && !st.off[keyOf(r)]);
    const ok = pick.filter((r) => (!r.x || st.months[keyOf(r)]) && !r.pending), xs = pick.filter((r) => r.x && !st.months[keyOf(r)]).length, held = pick.filter((r) => r.pending).length;
    if (!ok.length) { say(held ? 'الأصناف دي عليها تعديلات لسه مستنية موافقة المشرف' : xs ? 'الأصناف اللي عليها [X]: اكتب كمياتها من «جدول تعديل الكمية» (F2)' : 'اكتب «الكمية بعد» للأصناف اللي اتجردت', 'ag-err'); return; }
    const diff = ok.filter((r) => Math.abs(st.after[keyOf(r)] - Number(r.units)) >= 0.005).length;
    ask((st.deferred ? 'إرسال كميات ' + ok.length + ' صنف لموافقة المشرف (' : 'تعديل كميات ' + ok.length + ' صنف (') + diff + ' فيهم فرق)' + (xs ? '؟ و' + xs + ' صنف عليهم [X] مش هيتعدلوا' : '؟'), () => {
      if (st.busy) return;
      st.busy = true;
      say('بيتحفظ…');
      const p = { client_uuid: st.uuid, scope: 'جرد المخزون' + (st.range && st.range.from ? ': ' + st.range.from + ' ← ' + (st.range.to || '') : ''),
        rows: ok.map((r) => {
          const k = keyOf(r), o = { item_id: r.item_id, location_id: r.location_id, units: st.after[k] };
          if (st.months[k]) o.months = st.months[k].map((m) => ({ month: m.month, units: m.units }));
          return o;
        }) };
      rpc('save_stock_count', { p }).then((res) => {
        st.busy = false;
        const done = new Set(ok.map(keyOf));
        Object.keys(st.after).forEach((k) => { if (done.has(k)) { delete st.after[k]; delete st.months[k]; } });
        st.off = {};
        st.uuid = uuid();
        keep();
        if (!mine()) return;
        const nos = (res.nos || []).join('، ');
        const msg = res.repeat ? 'الجرد ده كان متحفظ قبل كده' + (nos ? ' (' + nos + ')' : '')
          : res.deferred ? 'اتبعت ' + res.pending + ' صنف لموافقة المشرف' + (res.same ? '، و' + res.same + ' مطابق اتسجل جرده' : '')
          : 'اتعدل: ' + res.counted + ' صنف اتجرد، ' + res.changed + ' فيهم فرق' + (nos ? ' (' + nos + ')' : '');
        loadSheet(st.range, msg, 'ag-ok');
      }).catch((e) => { st.busy = false; if (mine()) say('ماتحفظش: ' + e.message, 'ag-err'); });
    });
  }
  // «جدول تعديل الكمية» زي فارما فلاي (frmCountUpdate): الصنف في المخزن، كمية لكل تاريخ صلاحية، «إضافة تاريخ» و«حفظ و خروج».
  // بيكتب «الكمية بعد» (مجموع التواريخ) والتواريخ نفسها للسطر، والحفظ الفعلي من «تعديل الكمية» زي باقي الجرد
  const mmYYYY = (m) => (m ? m.slice(5) + '/' + m.slice(0, 4) : 'بدون تاريخ');
  function openMonths() {
    if (st.edit && !commitEdit(false)) return;
    const r = st.rows[st.sel];
    if (!r || st.busy) return;
    if (r.pending) { unlock(r, openMonths); return; }
    const k = keyOf(r), parts = r.parts > 1 ? r.parts : 1;
    const p = popup('جدول تعديل الكمية', '<p class="cn-mhead"><b dir="ltr">' + esc(r.name) + '</b> <span class="ag-muted">' + esc(r.store) + '</span></p>' +
      '<div class="sa-list cn-mtab"><table><thead><tr><th>تاريخ الصلاحية</th><th>الكمية قبل</th><th>الكمية</th>' + (parts > 1 ? '<th>الاجزاء</th>' : '') + '<th></th></tr></thead>' +
      '<tbody><tr><td colspan="5">بجيب التواريخ…</td></tr></tbody><tfoot></tfoot></table></div><p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn it-soft" data-add>إضافة تاريخ</button><button type="button" class="it-btn" data-save>حفظ و خروج</button>' +
      '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    const err = (t) => { p.q('.sa-err').textContent = t || ''; };
    let list = null;   // [{month, before, units, neg}]
    const val = (u) => (u == null ? '' : String(u));
    const draw = () => {
      p.q('tbody').innerHTML = list.map((m, i) => '<tr data-m="' + i + '"' + (m.neg ? ' class="cn-x"' : '') + '><td dir="ltr">' + esc(mmYYYY(m.month)) + '</td>' +
        '<td dir="ltr">' + packs(m.before, parts) + (parts > 1 ? ' : ' + rest(m.before, parts) : '') + '</td>' +
        '<td><input class="aj-in cn-min" data-part="p" inputmode="numeric" dir="ltr" autocomplete="off" aria-label="الكمية" value="' + esc(val(packs(m.units, parts))) + '"></td>' +
        (parts > 1 ? '<td><input class="aj-in cn-min" data-part="u" inputmode="numeric" dir="ltr" autocomplete="off" aria-label="الاجزاء" value="' + esc(val(rest(m.units, parts))) + '"></td>' : '') +
        '<td class="cn-xc">' + (m.neg ? 'X' : '') + '</td></tr>').join('') || '<tr><td colspan="5">مفيش رصيد للصنف في المخزن ده: «إضافة تاريخ»</td></tr>';
      sum();
    };
    // اللي مكتوب في الخانات ← وحدات لكل تاريخ (null = فيه غلط)
    const read = () => {
      const out = [];
      for (let i = 0; i < list.length; i++) {
        const tr = p.q('tr[data-m="' + i + '"]');
        const a = whole(tr.querySelector('[data-part="p"]').value), b = parts > 1 ? whole(tr.querySelector('[data-part="u"]').value) : 0;
        if (a === -1 || b === -1) { err(mmYYYY(list[i].month) + ': الكمية رقم صحيح'); return null; }
        if (parts > 1 && b != null && b >= parts) { err(mmYYYY(list[i].month) + ': الأجزاء أقل من ' + parts); return null; }
        out.push({ month: list[i].month, units: (a || 0) * parts + (b || 0) });
      }
      return out;
    };
    const sum = () => {
      const got = read();
      const before = list.reduce((s, m) => s + Number(m.before || 0), 0);
      p.q('tfoot').innerHTML = '<tr><td>المجموع</td><td dir="ltr">' + packs(before, parts) + (parts > 1 ? ' : ' + rest(before, parts) : '') + '</td><td dir="ltr" colspan="' + (parts > 1 ? 2 : 1) + '">' +
        (got ? (() => { const t = got.reduce((s, m) => s + m.units, 0); return packs(t, parts) + (parts > 1 ? ' : ' + rest(t, parts) : ''); })() : '—') + '</td><td></td></tr>';
      if (got) err('');
    };
    const inputs = () => Array.from(p.shade.querySelectorAll('.cn-min'));
    const focusAt = (i) => { const a = inputs(); if (!a.length) { p.q('[data-add]').focus(); return; } const el = a[Math.max(0, Math.min(a.length - 1, i))]; el.focus(); el.select(); };
    p.shade.addEventListener('input', (e) => { if (e.target.closest('.cn-min')) sum(); });
    p.shade.addEventListener('focusin', (e) => { const el = e.target.closest('.cn-min'); if (el) el.select(); });
    const save = () => {
      if (!list) return;
      const got = read();
      if (!got) return;
      if (!got.length) { err('مفيش تواريخ: «إضافة تاريخ»'); return; }
      st.after[k] = got.reduce((s, m) => s + m.units, 0);
      st.months[k] = got;
      delete st.off[k];
      close(p);
      patch(st.sel); keep(); totals();
      say('«' + r.name + '»: اتكتبت كميته بالتواريخ (' + got.length + '). اضغط «تعديل الكمية» للحفظ', 'ag-ok');
    };
    // «إضافة تاريخ»: زي فارما فلاي «ادخل تاريخ صلاحية مناسب على هيئة 12/…» و«التاريخ المدخل موجود، يجب اختيار تاريخ مختلف»
    const add = () => {
      if (!list) return;
      const got = read();
      if (!got) return;
      got.forEach((g, i) => { list[i].units = g.units; });
      const y = new Date().getFullYear() + 1;
      const a = popup('إضافة تاريخ', '<label class="sa-f"><span>ادخل تاريخ صلاحية مناسب على هيئة 12/' + y + '</span>' +
        '<input class="aj-in cn-mnew" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="mm/yyyy"></label><p class="sa-err ag-err" role="alert"></p>' +
        '<div class="sa-acts"><button type="button" class="it-btn" data-ok>موافق</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      const inp = a.q('.cn-mnew');
      const ok = () => {
        const t = ascii(inp.value).trim().match(/^(\d{1,2})\s*[\/\-.]\s*(\d{2}|\d{4})$/);
        const mo = t ? Number(t[1]) : 0, yr = t ? (t[2].length === 2 ? 2000 + Number(t[2]) : Number(t[2])) : 0;
        if (!t || mo < 1 || mo > 12 || yr < 2000 || yr > 2099) { a.q('.sa-err').textContent = 'ادخل تاريخ صلاحية مناسب على هيئة 12/' + y; inp.select(); return; }
        const m = yr + '-' + String(mo).padStart(2, '0');
        if (list.some((x) => x.month === m)) { a.q('.sa-err').textContent = 'التاريخ المدخل موجود، يجب اختيار تاريخ مختلف'; inp.select(); return; }
        close(a);
        list.push({ month: m, before: 0, units: 0, neg: false });
        list.sort((x, z) => (x.month == null ? -1 : z.month == null ? 1 : x.month < z.month ? -1 : x.month > z.month ? 1 : 0));
        draw();
        focusAt(inputs().indexOf(p.q('tr[data-m="' + list.findIndex((x) => x.month === m) + '"] .cn-min')));
      };
      a.q('[data-ok]').onclick = ok;
      a.key = (e) => { if (e.key === 'Enter') { ok(); return true; } return false; };
      inp.focus();
    };
    p.q('[data-add]').onclick = add;
    p.q('[data-save]').onclick = save;
    p.key = (e) => {
      const a = inputs(), at = a.indexOf(document.activeElement);
      if (e.key === 'Insert') { add(); return true; }
      if (e.key === 'Enter' && at >= 0) { if (at === a.length - 1) p.q('[data-save]').focus(); else focusAt(at + 1); return true; }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && at >= 0) { const per = parts > 1 ? 2 : 1; focusAt(at + (e.key === 'ArrowDown' ? per : -per)); return true; }
      return false;
    };
    rpc('count_months', { p_item: r.item_id, p_store: r.location_id }).then((rows) => {
      if (st.pops.indexOf(p) < 0) return;
      const had = st.months[k] || null;
      list = (rows || []).map((m) => ({ month: m.month || null, before: Number(m.units || 0), neg: !!m.neg, units: Math.max(0, Number(m.units || 0)) }));
      if (had) {
        had.forEach((h) => { const x = list.find((m) => m.month === h.month); if (x) x.units = h.units; else list.push({ month: h.month, before: 0, units: h.units, neg: false }); });
        list.sort((x, z) => (x.month == null ? -1 : z.month == null ? 1 : x.month < z.month ? -1 : x.month > z.month ? 1 : 0));
      }
      draw();
      focusAt(0);
    }).catch((e) => { if (st.pops.indexOf(p) >= 0) { err(e.message); p.q('tbody').innerHTML = ''; } });
  }
  function printEl(el) {
    document.body.classList.add('cd-printing');
    el.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); el.classList.remove('cd-print'); }
  }
  // «طباعة الأصناف» = «تقرير جرد المخزون» زي قالب فارما فلاي (Templates\CountInventory.tml): اسم المنشأة فوق، و«كود | اسم الصنف | العد الفعلى |
  // سعر البيع | الكمية» من الشمال؛ العد الفعلى «----:----» للي لسه ماتعدّش. المخزن جنب الاسم لو الجرد فيه أكتر من مخزن
  function printSheet() {
    const s = $q('.cn-sheet');
    if (st.rows.length > 5000) { say('النتيجة ' + st.rows.length + ' سطر: صغّرها (من صنف لصنف) قبل الطباعة', 'ag-err'); return; }
    const q = (u, parts) => packs(u, parts) + (parts > 1 ? ':' + rest(u, parts) : '');
    const stores = Array.from(new Set(st.rows.map((r) => r.store)));
    const firm = ((document.getElementById('pharmacyName') || {}).textContent || '').trim();
    s.innerHTML = (firm ? '<h1 class="cn-firm" dir="auto">' + esc(firm) + '</h1>' : '') + '<h2>تقرير جرد المخزون</h2><p class="cn-ph">' + esc(ui.when(new Date())) +
      (stores.length === 1 ? ' — ' + esc(stores[0]) : '') + (st.range && st.range.from ? ' — <bdi dir="ltr">' + esc(st.range.from) + '</bdi> ← <bdi dir="ltr">' + esc(st.range.to || '') + '</bdi>' : '') + '</p>' +
      '<table dir="ltr"><thead><tr><th>كود</th><th>اسم الصنف</th><th>العد الفعلى</th><th>سعر البيع</th><th>الكمية</th></tr></thead><tbody>' +
      st.rows.map((r) => {
        const a = st.after[keyOf(r)];
        return '<tr><td>' + r.item_id + '</td><td>' + esc(r.name) + (stores.length > 1 ? ' — <span dir="rtl">' + esc(r.store) + '</span>' : '') + (r.x ? ' [X]' : '') + '</td><td>' +
          (a != null ? q(a, r.parts) : '----:----') + '</td><td>' + money(r.price) + '</td><td>' + q(Number(r.units), r.parts) + '</td></tr>';
      }).join('') +
      '</tbody></table>';
    printEl(s);
  }
  // «جرد مؤجل» زي فارما فلاي: الصنف اللي عليه تعديل لسه مستني موافقة المشرف. «نعم» = التعديلات دي بتتشال ويبدأ من جديد
  function unlock(r, then) {
    ask('يوجد لهذا الصنف بعض عمليات تعديل الرصيد لم يتم الموافقة عليها بعد\nهل تود ازالة هذه التعديلات للبدء من جديد؟', () => {
      if (st.busy) return;
      st.busy = true;
      rpc('pending_count_clear', { p_item: r.item_id, p_store: r.location_id }).then(() => {
        st.busy = false;
        r.pending = false;
        if (!mine()) return;
        patch(st.sel);
        say('اتشالت التعديلات اللي كانت مستنية على «' + r.name + '»', 'ag-ok');
        then();
      }).catch((e) => { st.busy = false; fail(e); });
    });
  }
  // Step 0: المؤجل بيعرف إن جرده هيستنى، والمالك/المشرف بيعرف إن فيه تعديلات مستنياه (وزرار يفتحها)
  function pendNote() {
    if (st.deferred) return '<p class="cn-defer">جرد مؤجل: الكميات اللي هتكتبها هتستنى موافقة المشرف قبل ما المخزون يتغير</p>';
    if (!st.pending) return '';
    return '<p class="cn-defer">فيه ' + st.pending + ' تعديل جرد مستني موافقتك <button type="button" class="it-btn it-soft" data-act="pending">تعديلات تحتاج موافقة المشرف</button></p>';
  }
  // «طباعة قائمة بالأصناف ذات الأرصدة السالبة»
  function negatives() {
    // زي فارما فلاي: «قائمة بأصناف لها ارصدة سالبة» بسعر البيع والصلاحية والفئة والمخزن
    const p = popup('قائمة بأصناف لها ارصدة سالبة', '<div class="sa-list cn-neg"><table><thead><tr><th>كود</th><th>اسم الصنف</th><th>سعر البيع</th><th>الرصيد</th><th>الصلاحيات السالبة</th><th>الفئة</th><th>المخزن</th></tr></thead>' +
      '<tbody><tr><td colspan="7">بجيب…</td></tr></tbody></table></div><p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts cd-noprint"><button type="button" class="it-btn" data-print>طباعة</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    p.q('[data-print]').onclick = () => printEl(p.q('.sa-pop'));
    p.q('[data-close]').focus();
    rpc('count_negative').then((rows) => {
      if (st.pops.indexOf(p) < 0) return;
      p.q('tbody').innerHTML = (rows || []).map((r) => '<tr><td dir="ltr">' + r.item_id + '</td><td dir="ltr">' + M.pic(r.item_id) + esc(r.name) + '</td><td dir="ltr">' + money(r.price) + '</td><td dir="ltr">' +
        packs(Number(r.units), r.parts) + (r.parts > 1 ? ' : ' + rest(Number(r.units), r.parts) : '') + '</td><td dir="ltr">' + esc(r.neg || '') + '</td><td dir="auto">' + esc(r.cat || '') + '</td><td>' + esc(r.store) + '</td></tr>').join('') ||
        '<tr><td colspan="7">مفيش أصناف رصيدها سالب</td></tr>';
    }).catch((e) => { p.q('.sa-err').textContent = e.message; p.q('tbody').innerHTML = ''; });
  }
  // «طباعة لواصق» زي فارما فلاي: الأصناف الظاهرة بتواريخ صلاحيتها المسجلة تروح الحقيبة ← شباك «طباعة لواصق» (labels.js)
  function labels() {
    const L = window.AgzaLabels;
    if (!L || !st.rows.length) { say('مفيش أصناف ظاهرة', 'ag-err'); return; }
    L.ask('متأكد من ارسال الأصناف الظاهرة الى حقيبة اللواصق مع استخدام تواريخ الصلاحية المسجلة بالنظام؟', '', () => {
      L.sendStock(ui, st.rows.map((r) => ({ item_id: r.item_id, location_id: r.location_id })), 'جرد المخزون', (n, err) => {
        if (!mine()) return;
        if (n < 0) say(err, 'ag-err'); else if (!n) say('مفيش رصيد للأصناف الظاهرة', 'ag-err'); else say('اتبعت ' + n + ' سطر لحقيبة اللواصق', 'ag-ok');
        focusGrid();
      });
    }, () => { if (mine()) focusGrid(); }, true);
  }
  function exit() {
    if (st.step === 4 && Object.keys(st.after).length) {
      ask('فيه ' + Object.keys(st.after).length + ' صنف اتكتبت كميتهم ولسه ماتعدلوش. تقفل؟ (هيفضلوا لما تفتح الجرد تاني)', () => ui.closeWindow());
      return;
    }
    ui.closeWindow();
  }

  // ------------------------------------------------------------------ الفتح والكيبورد
  function open(u) {
    ui = u;
    st = { step: 0, since: '', store: null, stores: null, cats: null, catList: null, names: [], from: 0, to: 0, rows: [], after: {}, months: {}, off: {}, sel: 0, edit: null, pops: [], busy: false,
      uuid: uuid(), user: (u.session && u.session.username) || '', range: null };
    const denied = (on) => u.openWindow('جرد المخزون', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير</p><p>دورك (' + u.esc(role()) + ') مايفتحهاش' +
      (on === false ? '، إلا لو المالك فتح «جرد مؤجل» من «اعدادات فلاى ← خيارات التشغيل» (الجرد بيستنى موافقة المشرف).' : '.') + '</p></div>', 'stockcount-denied');
    if (/^(owner|manager)$/.test(role())) {
      start(u);
      // فيه تعديلات جرد مستنية موافقته؟ سطر في Step 0 بزرار يفتحها
      rpc('count_access').then((a) => {
        st.pending = (a && a.pending) || 0;
        const box = mine() && st.step === 0 && st.pending ? $q('.cn-box') : null;
        if (box && !box.querySelector('.cn-defer')) box.insertAdjacentHTML('beforeend', pendNote());
      }).catch(() => { /* دفتر قديم: من غير السطر */ });
      return;
    }
    // «جرد مؤجل» (اعدادات فلاى): الصيدلي والكاشير بيجردوا، والجرد بيستنى موافقة المشرف
    if (!/^(pharmacist|cashier)$/.test(role())) { denied(); return; }
    u.openWindow('جرد المخزون', '<p class="sc-empty">…</p>', 'stockcount');
    rpc('count_access').then((a) => {
      if (!mine()) return;
      if (a && a.mode === 'deferred') { st.deferred = true; start(u); } else denied(!!(a && a.deferred_on));
    }).catch(() => { if (mine()) denied(); });
  }
  function start(u) {
    u.openWindow('جرد المخزون', '', 'stockcount');
    const body = u.body();
    body.addEventListener('click', (e) => {
      if (e.target.closest('.sa-shade')) return;
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') exit(); else if (a === 'next') next(); else if (a === 'back') back(); else if (a === 'neg') negatives();
        else if (a === 'apply') apply(); else if (a === 'print') printSheet(); else if (a === 'labels') labels(); else if (a === 'months') openMonths();
        else if (a === 'pending') { window.AgzaPendingOpen = true; if (!ui.go('adjust')) { window.AgzaPendingOpen = false; say('«تعديل المخزون» مش من القوايم بتاعتك', 'ag-err'); } }
        else if (a === 'cal') { const d = $q('#cnSince'); if (d) { d.focus(); if (d.showPicker) try { d.showPicker(); } catch (er) { /* مش مدعوم */ } } }
        return;
      }
      const tick = e.target.closest('[data-tick]');
      if (tick) {
        const i = Number(tick.closest('tr').getAttribute('data-i')), k = keyOf(st.rows[i]);
        if (tick.checked) delete st.off[k]; else st.off[k] = true;
        keep(); totals();
        return;
      }
      const n = e.target.closest('tr[data-n]');
      if (n) { setPick(Number(n.getAttribute('data-n'))); return; }
      const tr = e.target.closest('.cn-grid tr[data-i]');
      if (tr && !e.target.closest('.cn-in')) {
        const i = Number(tr.getAttribute('data-i'));
        if (st.edit && !commitEdit(false)) return;
        if (i === st.sel && e.target.closest('.cn-after')) { startEdit(null); return; }
        select(i);
      }
    });
    body.addEventListener('dblclick', (e) => {
      if (e.target.closest('tr[data-n]')) { next(); return; }
      const tr = e.target.closest('.cn-grid tr[data-i]');
      if (tr && !st.edit) { st.sel = Number(tr.getAttribute('data-i')); startEdit(null); }
    });
    const d = loadDraft();
    // «جرد الصنف [F6]» من برنامج الأصناف: النتيجة على الصنف ده لوحده على طول
    const one = window.AgzaCountItem;
    window.AgzaCountItem = null;
    const goOne = () => { if (one && one.name) loadSheet({ from: one.name, to: one.name }, 'جرد الصنف «' + one.name + '»: اكتب «الكمية بعد» واضغط «تعديل الكمية»'); };
    draw();
    if (d) {
      ask('فيه جرد اتكتب فيه ' + Object.keys(d.after).length + ' صنف ولسه ماتعدلش. تكمّله؟', () => {
        st.since = d.since || ''; st.store = d.store || null; st.cats = d.cats === undefined ? null : d.cats; st.after = d.after || {}; st.months = d.months || {}; st.off = d.off || {}; st.uuid = d.uuid || uuid();
        loadSheet(d.range || null, 'رجّعت ' + Object.keys(st.after).length + ' صنف اتكتبت كميتهم قبل كده');
      }, () => { try { localStorage.removeItem(lsKey()); } catch (e) { /* مفيش تخزين */ } goOne(); });
    } else goOne();
  }
  window.AgzaScreens.stockcount = open;

  document.addEventListener('keydown', (e) => {
    if (!mine() || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { stop(); if (top.esc) top.esc(); else close(top); return; }
      if (top.key && top.key(e)) { stop(); return; }
      if (e.key !== 'Tab') e.stopImmediatePropagation();
      return;
    }
    const a = document.activeElement;
    if (st.step < 4) {
      if (e.key === 'Escape') { stop(); exit(); return; }
      if (st.step >= 2) {
        const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 15, PageUp: -15 }[e.key];
        if (step) { stop(); setPick(pick() + step); return; }
        if (e.key === 'Home' && a && a.id !== 'cnFind') { stop(); setPick(0); return; }
        if (e.key === 'End' && a && a.id !== 'cnFind') { stop(); setPick(st.names.length - 1); return; }
      }
      if (e.key === 'Enter' && !(a && a.matches && a.matches('button'))) { stop(); next(); return; }
      if (a && (a.id === 'cnFind' || a.id === 'cnSince' || a.id === 'cnStore')) e.stopImmediatePropagation();
      return;
    }
    // النتيجة
    if (st.edit) {
      if (e.key === 'Enter' || e.key === 'Tab') { stop(); onEnter(); return; }
      if (e.key === 'Escape') { stop(); const i = st.edit.i; st.edit = null; patch(i); focusGrid(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { stop(); if (commitEdit(false)) select(st.sel + (e.key === 'ArrowDown' ? 1 : -1)); return; }
      e.stopImmediatePropagation();
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 15, PageUp: -15 }[e.key];
    if (step) { stop(); select(st.sel + step); return; }
    if (e.key === 'Home') { stop(); select(0); return; }
    if (e.key === 'End') { stop(); select(st.rows.length - 1); return; }
    if (e.key === 'Escape') { stop(); exit(); return; }
    if (e.key === 'F2') { stop(); openMonths(); return; }
    if (e.key === 'Enter') { stop(); startEdit(null); return; }
    const dg = ascii(e.key);
    if (/^\d$/.test(dg)) { stop(); startEdit(dg); return; }
    if (e.key === 'Delete' && st.rows[st.sel]) {
      stop();
      delete st.after[keyOf(st.rows[st.sel])];
      delete st.months[keyOf(st.rows[st.sel])];
      patch(st.sel); keep(); totals();
      return;
    }
    if (e.key === ' ' && st.rows[st.sel] && st.after[keyOf(st.rows[st.sel])] != null) {
      stop();
      const k = keyOf(st.rows[st.sel]);
      if (st.off[k]) delete st.off[k]; else st.off[k] = true;
      patch(st.sel); keep(); totals();
    }
  }, true);
})();
