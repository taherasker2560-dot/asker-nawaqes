/* أجزا (2026-12-08، واتعمل من جديد 2026-12-17 زي فارما فلاي بالظبط): «جرد المخزون» (Ctrl+U)، نسخة من معالج فارما فلاي.
   Step 0 «جرد الأصناف التى لم يتم جردها منذ .....» + «طباعة قائمة بالأصناف ذات الأرصدة السالبة» (سطر لكل تاريخ صلاحية سالب)
   (سؤال «كل المخازن / مخزن معين» مخفي زي فارما فلاي عند المالك، شفناه 12-17: STORE_PICK)، Step 1 «ضع علامة صح امام فئات الأصناف المراد جردها»
   (مفيش فئة متعلّمة من الأول؛ الأسهم + Space)،
   Step 2 «إختار الصنف الذى ستبدأ به الجرد»، Step 3 «… الذي ستنتهي به الجرد» (بيبدأ على الصنف اللي اخترته، والقايمة من البداية لتحت)؛ خروج / السابق / التالى.
   Enter في أي خطوة = التالى (شفناه 12-18)، والتاريخ في Step 0 ممكن يفضل فاضي (التالى بيعدّي).
   «نتيجة البحث لجرد المخزون» (frmCountResults): سطر لكل صنف × مخزن، ومفيش كتابة في السطر نفسه. «تعديل الكمية» (أو Enter أو دبل كليك أو F2 أو رقم)
   بيفتح «جدول تعديل الكمية» (frmCountUpdate) للسطر المختار: كمية لكل تاريخ صلاحية (حتى اللي رصيده صفر، زي فارما فلاي 12-18) + «إضافة تاريخ» + «حفظ و خروج». «حفظ و خروج» بيحفظ الصنف ده
   على طول (زي فارما فلاي: الجرد بيتكتب صنف صنف)، و«الكمية بعد» و☐ بيتكتبوا على السطر. ☐ (Space أو كليك) = «اتعدّ ومطابق»: «آخر جرد» بيتكتب
   للمعلّم عند الخروج من النتيجة (ph.count_mark، الرصيد مايتلمسش). مفيش أسئلة تأكيد ولا مسودة. 4 أزرار زي فارما فلاي.
   «جرد الصنف [F6]» من الأصناف وU من المشتريات: الصنف بالكود (ph.count_item_sheet) في كل مخازنه، حتى اللي رصيده فيها صفر.
   «جرد مؤجل» (اعدادات فلاى): الصيدلي والكاشير بيجردوا، و«حفظ و خروج» بيبعت الصنف لموافقة المشرف («تعديل المخزون ← تعديلات تحتاج موافقة المشرف»).
   الصنف اللي عليه تعديل مستني: «يوجد لهذا الصنف بعض عمليات تعديل الرصيد …» و«هل تود ازالة هذه التعديلات للبدء من جديد؟».
   الدفتر: ph.cat_list('sub') / store_list / count_names / count_sheet / count_item_sheet / count_months / count_negative / save_stock_count / count_mark
   / count_access / pending_count_clear. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia;
  let ui = null;
  let st = null;      // { deferred, pending, step, since, store (null = كل المخازن، 0 = مخزن واحد لسه ماتختارش), stores, cats ([] = ولا فئة متعلّمة وده اللي بتبدأ بيه زي فارما فلاي، null = الكل), catList, names, from, to, rows, done {key: units بعد الجرد}, tick {key: true}, sel, pops, busy, one, range }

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
  const nameAt = (i) => (st.names[i] || {}).name || '';
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = () => { const d = new Date(); return d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const scope = () => (st.one ? 'جرد الصنف' : 'جرد المخزون' + (st.range && st.range.from ? ': ' + st.range.from + ' ← ' + (st.range.to || '') : ''));
  // ☐ من غير «حفظ و خروج»: «آخر جرد» بس (مش للي عليه [X] أو تعديل مستني)
  const marked = () => st.rows.filter((r) => st.tick[keyOf(r)] && st.done[keyOf(r)] == null && !r.x && !r.pending);

  // ------------------------------------------------------------------ المعالج
  function shell(inner, foot) {
    return '<div class="sa cn">' + inner + '<p id="cnMsg" class="sa-msg" role="status"></p>' + foot + '<div class="cn-sheet"></div><div class="sa-pops"></div></div>';
  }
  const wizFoot = () => '<div class="it-bottom cn-wiz-foot"><button type="button" class="it-btn" data-act="exit">خروج</button><span class="it-sp"></span>' +
    '<button type="button" class="it-btn it-soft" data-act="back"' + (st.step ? '' : ' disabled') + '>السابق</button>' +
    '<button type="button" class="it-btn" data-act="next">التالى</button></div>';
  const STORE_PICK = false;
  function draw() {
    const body = ui.body();
    if (!body) return;
    if (st.step === 0) {
      body.innerHTML = shell('<p class="cn-step">Step 0</p><div class="cn-box"><label class="sa-f"><span>جرد الأصناف التى لم يتم جردها منذ .....</span>' +
        '<span class="tr-pick"><input id="cnSince" type="date" value="' + esc(st.since || '') + '"><button type="button" class="it-btn it-soft" data-act="cal" aria-label="اختار التاريخ">..</button></span></label>' +
        '<p class="ag-muted">فاضي = كل الأصناف. «آخر جرد» من فارما فلاي، وكل جرد هنا بيكتبه.</p>' +
        // «هل تريد جرد كل المخازن أو مخزن معين» (كل المخازن / مخزن واحد .. / اختيار مخزن) موجودة في فارما فلاي بس مش بتظهر في Step 0 عند المالك
        // (شفناها 12-17: تاريخ + زرار السالب بس)، فهنا مخفية كمان؛ STORE_PICK = true بيرجّعها (الدفتر لسه بيقبل p_store)
        (STORE_PICK ? '<p class="cn-q">هل تريد جرد كل المخازن أو مخزن معين</p>' +
        '<div class="cn-stores"><label class="cn-st"><input type="checkbox" id="cnAllStores"' + (st.store === null ? ' checked' : '') + '> كل المخازن</label>' +
        '<label class="cn-st"><input type="checkbox" id="cnOneStore"' + (st.store !== null ? ' checked' : '') + '> مخزن واحد ..</label>' +
        '<label class="cn-st"><span>اختيار مخزن</span><select id="cnStore"' + (st.store === null ? ' disabled' : '') + '><option value="0">—</option>' +
          (st.stores || []).map((s) => '<option value="' + s.id + '"' + (s.id === st.store ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('') + '</select></label></div>' : '') +
        '<button type="button" class="it-btn it-soft" data-act="neg">طباعة قائمة بالأصناف ذات الأرصدة السالبة</button>' + pendNote() + '</div>', wizFoot());
      const d = $q('#cnSince');
      d.addEventListener('change', () => { st.since = d.value || ''; });
      if (STORE_PICK) {
        const all = $q('#cnAllStores'), one = $q('#cnOneStore'), sel = $q('#cnStore');
        const setStore = (v) => { st.store = v; all.checked = v === null; one.checked = v !== null; sel.disabled = v === null; if (v === null) sel.value = '0'; };
        all.addEventListener('change', () => { if (all.checked) setStore(null); else { setStore(Number(sel.value) || 0); sel.focus(); } });
        one.addEventListener('change', () => { if (one.checked) { setStore(Number(sel.value) || 0); sel.focus(); } else setStore(null); });
        sel.addEventListener('change', () => { st.store = Number(sel.value) || 0; if (st.store) say(''); });
        if (!st.stores) {
          // بيملا القايمة بس (مش رسم الخطوة من جديد)
          rpc('store_list', {}).then((list) => {
            st.stores = list || [];
            const s = mine() && st.step === 0 ? $q('#cnStore') : null;
            if (s) s.innerHTML = '<option value="0">—</option>' + st.stores.map((x) => '<option value="' + x.id + '"' + (x.id === st.store ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('');
          }).catch((e) => { if (mine() && st.step === 0) fail(e); });
        }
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
      if (st.cats && !st.cats.length) { say('يجب اختيار فئة الأصناف التى سوف يتم جردها', 'ag-err'); return; }   // نص فارما فلاي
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
      st.to = st.from;   // زي فارما فلاي (شفناه 12-18): Step 3 بيبدأ على الصنف اللي اخترته، والقايمة من البداية لتحت
      st.step = 3; draw();
    } else if (st.step === 3) {
      loadSheet({ from: nameAt(st.from) || null, to: nameAt(st.to) || null });
    }
  }
  function back() { if (st.step > 0 && st.step < 4 && !st.busy) { st.step--; draw(); } }

  // ------------------------------------------------------------------ «نتيجة البحث لجرد المخزون»
  function showRows(rows, msg) {
    st.rows = (rows || []).map((r) => Object.assign({}, r, { units: Number(r.units || 0) }));
    st.step = 4;
    st.sel = 0;
    st.done = {};
    st.tick = {};
    if (!mine()) return;
    draw();
    if (msg) say(msg);
  }
  // range = {from, to} أسامي أول وآخر صنف (فاضي = من الأول / لحد الآخر)
  function loadSheet(range) {
    st.busy = true;
    say('بجيب الأرصدة…');
    const r0 = range || {};
    rpc('count_sheet', { p_since: st.since || null, p_cats: st.cats, p_from: r0.from || null, p_to: r0.to || null, p_store: st.store || null }).then((rows) => {
      st.busy = false;
      st.range = { from: r0.from || null, to: r0.to || null };
      showRows(rows);
    }).catch((e) => { st.busy = false; fail(e); });
  }
  // «جرد الصنف [F6]» / U: الصنف بالكود في كل مخازنه، حتى اللي رصيده فيها صفر (زي فارما فلاي)
  function loadItem(one) {
    st.one = one;
    st.busy = true;
    say('بجيب الأرصدة…');
    rpc('count_item_sheet', { p_item: one.id }).then((rows) => {
      st.busy = false;
      st.range = null;
      showRows(rows, 'جرد الصنف «' + one.name + '»: «تعديل الكمية» (Enter) بيفتح «جدول تعديل الكمية»');
    }).catch((e) => { st.busy = false; fail(e); });
  }
  const HEAD = ['كود', 'اسم الصنف', 'الكمية قبل', 'الأجزاء', 'سعر البيع', 'القيمة البيعية', 'الكمية بعد', 'الأجزاء', 'X', 'المخزن', '☐'];
  function rowHtml(r, i) {
    const k = keyOf(r), a = st.done[k], has = a != null, on = has || !!st.tick[k];
    return '<tr data-i="' + i + '" class="' + (i === st.sel ? 'on ' : '') + (r.x ? 'cn-x ' : '') + (has ? 'cn-done' : '') + '">' +
      '<td dir="ltr">' + r.item_id + '</td><td dir="ltr">' + M.pic(r.item_id) + esc(r.name) + (r.pending ? ' <small class="cn-pend" dir="rtl" title="عليه تعديل جرد مستني موافقة المشرف">مستني موافقة</small>' : '') + '</td>' +
      '<td dir="ltr">' + packs(r.units, r.parts) + '</td><td dir="ltr">' + (r.parts > 1 ? rest(r.units, r.parts) : '') + '</td>' +
      '<td dir="ltr">' + money(r.price) + '</td><td dir="ltr">' + money(value(r.units, r)) + '</td>' +
      '<td dir="ltr" class="cn-after">' + (has ? packs(a, r.parts) : '') + '</td><td dir="ltr" class="cn-after">' + (has && r.parts > 1 ? rest(a, r.parts) : '') + '</td>' +
      '<td class="cn-xc">' + (r.x ? 'X' : '') + '</td><td dir="auto">' + esc(r.store) + '</td>' +
      '<td><input type="checkbox" data-tick tabindex="-1"' + (on ? ' checked' : '') + (has ? ' disabled' : '') + ' aria-label="اتجرد"></td></tr>';
  }
  function totals() {
    let before = 0, after = 0, n = 0, t = 0;
    st.rows.forEach((r) => {
      const k = keyOf(r), a = st.done[k];
      before += value(r.units, r);
      after += value(a != null ? a : r.units, r);
      if (a != null) n++; else if (st.tick[k]) t++;
    });
    const e = $q('.cn-totals');
    if (e) e.innerHTML = '<span>القيمة البيعية قبل الجرد <b dir="ltr">' + money(before) + '</b></span><span>←</span><span>القيمة البيعية بعد الجرد <b dir="ltr">' + money(after) + '</b></span>' +
      '<span class="ag-muted">' + st.rows.length + ' سطر، اتعدل ' + n + '، متعلّم مطابق ' + t + '</span>';
  }
  function drawSheet() {
    const body = ui.body();
    body.innerHTML = shell('<p class="cn-q">نتيجة البحث لجرد المخزون' + (st.range && st.range.from ? ' <small dir="ltr">' + esc(st.range.from) + ' ← ' + esc(st.range.to || '') + '</small>' : '') + '</p>' +
      '<div class="sa-grid cn-grid" tabindex="0"><table><thead><tr>' + HEAD.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
        (st.rows.map(rowHtml).join('') || '<tr><td colspan="11" class="sc-empty">' + (st.busy ? 'بجيب الأرصدة…' : 'مفيش أصناف') + '</td></tr>') + '</tbody></table></div>' +
      '<p class="cn-last" dir="auto"></p><div class="cn-totals"></div>' +
      '<p class="ag-muted cn-note">يجب عمل تعديل كمية للصنف صاحب العلامة [أكس] بسبب وجود تواريخ صلاحية لهذا الصنف ذات رصيد سالب</p>' +
      (st.deferred ? '<p class="cn-defer">جرد مؤجل: «حفظ و خروج» بيبعت كمية الصنف لموافقة المشرف، والمخزون مابيتغيرش غير لما يوافق</p>' : ''),
      // زي فارما فلاي: 4 أزرار بس
      '<div class="it-bottom"><button type="button" class="it-btn" data-act="apply">تعديل الكمية</button>' +
        '<button type="button" class="it-btn" data-act="print">طباعة الاصناف</button>' +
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
    if (!mine() || st.pops.length || st.step !== 4) return;
    const g = $q('.cn-grid');
    if (g) g.focus({ preventScroll: true });
    const on = $q('.cn-grid tr.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  function select(i) {
    if (!st.rows.length) return;
    const old = st.sel;
    st.sel = Math.max(0, Math.min(st.rows.length - 1, i));
    patch(old);
    patch(st.sel);
    lastLine();
    focusGrid();
  }
  // ☐ = «اتعدّ ومطابق» (زي فارما فلاي: «آخر جرد» بيتكتب للمعلّم من غير فرق)
  function toggleTick(i) {
    const r = st.rows[i];
    if (!r) return;
    const k = keyOf(r);
    if (st.done[k] == null) {
      if (r.x) say('«' + r.name + '» عليه [X]: «تعديل الكمية» (Enter) وصلّح تواريخه', 'ag-err');
      else if (r.pending) say('«' + r.name + '» عليه تعديل مستني موافقة المشرف', 'ag-err');
      else if (st.tick[k]) delete st.tick[k];
      else st.tick[k] = true;
    }
    patch(i);
    totals();
  }

  // ------------------------------------------------------------------ الشبابيك الصغيرة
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
  const whole = (s) => { const t = ascii(s).trim(); return t === '' ? null : /^\d{1,6}$/.test(t) ? Number(t) : -1; };

  // «جدول تعديل الكمية» زي فارما فلاي (frmCountUpdate): الصنف في المخزن، كمية لكل تاريخ صلاحية، «إضافة تاريخ» و«حفظ و خروج».
  // «حفظ و خروج» بيحفظ الصنف ده على طول (save_stock_count بسطر واحد بتواريخه). first = رقم اتكتب على السطر: بيبدأ بيه أول تاريخ
  const mmYYYY = (m) => (m ? m.slice(5) + '/' + m.slice(0, 4) : 'بدون تاريخ');
  function openMonths(first) {
    const i = st.sel, r = st.rows[i];
    if (!r || st.busy || st.pops.length) return;
    if (r.pending) { unlock(r, () => openMonths(first)); return; }
    const k = keyOf(r), parts = r.parts > 1 ? r.parts : 1;
    const p = popup('جدول تعديل الكمية', '<p class="cn-mhead"><span class="ag-muted">اسم الصنف</span> <b dir="ltr">' + esc(r.name) + '</b> <span class="ag-muted">' + esc(r.store) + '</span></p>' +
      '<div class="sa-list cn-mtab"><table><thead><tr><th>الصلاحية</th><th>الكمية قبل</th><th>الكمية</th>' + (parts > 1 ? '<th>الاجزاء</th>' : '') + '<th></th></tr></thead>' +
      '<tbody><tr><td colspan="5">بجيب التواريخ…</td></tr></tbody><tfoot></tfoot></table></div><p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-save>حفظ و خروج</button><button type="button" class="it-btn it-soft" data-add>إضافة تاريخ</button>' +
      '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    const err = (t) => { p.q('.sa-err').textContent = t || ''; };
    let list = null;   // [{month, before, units, neg}]
    const val = (u) => (u == null ? '' : String(u));
    const draw = () => {
      p.q('tbody').innerHTML = list.map((m, j) => '<tr data-m="' + j + '"' + (m.neg ? ' class="cn-x"' : '') + '><td dir="ltr">' + esc(mmYYYY(m.month)) + '</td>' +
        '<td dir="ltr">' + packs(m.before, parts) + (parts > 1 ? ' : ' + rest(m.before, parts) : '') + '</td>' +
        '<td><input class="aj-in cn-min" data-part="p" inputmode="numeric" dir="ltr" autocomplete="off" aria-label="الكمية" value="' + esc(val(packs(m.units, parts))) + '"></td>' +
        (parts > 1 ? '<td><input class="aj-in cn-min" data-part="u" inputmode="numeric" dir="ltr" autocomplete="off" aria-label="الاجزاء" value="' + esc(val(rest(m.units, parts))) + '"></td>' : '') +
        '<td class="cn-xc">' + (m.neg ? 'X' : '') + '</td></tr>').join('') || '<tr><td colspan="5">مفيش رصيد للصنف في المخزن ده: «إضافة تاريخ»</td></tr>';
      sum();
    };
    // اللي مكتوب في الخانات ← وحدات لكل تاريخ (null = فيه غلط)
    const read = () => {
      const out = [];
      for (let j = 0; j < list.length; j++) {
        const tr = p.q('tr[data-m="' + j + '"]');
        const a = whole(tr.querySelector('[data-part="p"]').value), b = parts > 1 ? whole(tr.querySelector('[data-part="u"]').value) : 0;
        if (a === -1 || b === -1) { err(mmYYYY(list[j].month) + ': الكمية رقم صحيح'); return null; }
        if (parts > 1 && b != null && b >= parts) { err(mmYYYY(list[j].month) + ': الأجزاء أقل من ' + parts); return null; }
        out.push({ month: list[j].month, units: (a || 0) * parts + (b || 0) });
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
    const focusAt = (j) => { const a = inputs(); if (!a.length) { p.q('[data-add]').focus(); return; } const el = a[Math.max(0, Math.min(a.length - 1, j))]; el.focus(); el.select(); };
    p.shade.addEventListener('input', (e) => { if (e.target.closest('.cn-min')) sum(); });
    p.shade.addEventListener('focusin', (e) => { const el = e.target.closest('.cn-min'); if (el) el.select(); });
    const save = () => {
      if (!list || p.busy) return;
      const got = read();
      if (!got) return;
      if (!got.length) { err('مفيش تواريخ: «إضافة تاريخ»'); return; }
      const units = got.reduce((s, m) => s + m.units, 0);
      p.busy = true; st.busy = true;
      err('');
      p.q('[data-save]').disabled = true;
      rpc('save_stock_count', { p: { client_uuid: uuid(), scope: scope(), rows: [{ item_id: r.item_id, location_id: r.location_id, units: units, months: got }] } }).then((res) => {
        st.busy = false;
        if (!mine()) return;
        close(p);
        st.done[k] = units;
        delete st.tick[k];
        if (res && res.deferred) r.pending = !(res.same > 0);
        else { r.x = false; r.last_counted = stamp(); }
        const nos = ((res && res.nos) || []).join('، ');
        say(res && res.deferred ? (res.same ? '«' + r.name + '» مطابق: اتسجل جرده' : 'اتبعت «' + r.name + '» لموافقة المشرف')
          : res && res.changed ? 'اتعدل «' + r.name + '»' + (nos ? ' (' + nos + ')' : '') : '«' + r.name + '» مطابق: اتسجل جرده', 'ag-ok');
        totals();
        // بعد الصنف المؤشر على اللي بعده
        if (i + 1 < st.rows.length) select(i + 1); else { patch(i); lastLine(); focusGrid(); }
      }).catch((e) => {
        st.busy = false;
        p.busy = false;
        if (st.pops.indexOf(p) < 0) return;
        p.q('[data-save]').disabled = false;
        err('ماتحفظش: ' + e.message);
      });
    };
    // «إضافة تاريخ»: زي فارما فلاي «ادخل تاريخ صلاحية مناسب على هيئة 12/…» و«التاريخ المدخل موجود، يجب اختيار تاريخ مختلف»
    const add = () => {
      if (!list || p.busy) return;
      const got = read();
      if (!got) return;
      got.forEach((g, j) => { list[j].units = g.units; });
      const y = new Date().getFullYear() + 1;
      const a = popup('إضافة تاريخ', '<label class="sa-f"><span>ادخل تاريخ صلاحية مناسب على هيئة 12/' + y + '</span>' +
        '<input class="aj-in cn-mnew" inputmode="numeric" dir="ltr" autocomplete="off" placeholder="mm/yyyy"></label><p class="sa-err ag-err" role="alert"></p>' +
        '<div class="sa-acts"><button type="button" class="it-btn" data-ok>موافق</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      const inp = a.q('.cn-mnew');
      const ok = () => {
        const v = ascii(inp.value).trim(), t = v.match(/^(\d{1,2})\s*[\/\-.]\s*(\d{2}|\d{4})$/) || v.match(/^(\d{2})(\d{2}|\d{4})$/) || v.match(/^(\d)(\d{2})$/);   // 052028 و0528 و528 زي المشتريات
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
      // التواريخ لسه بتنزل: الأرقام اللي بتتكتب بتستنى وتتحط في أول خانة (كانت بتضيع: 12 كانت بتبقى 1)
      if (!list) {
        if (/^[0-9٠-٩۰-۹]$/.test(e.key)) { first = (first == null ? '' : String(first)) + ascii(e.key); return true; }
        if (e.key === 'Backspace' && first != null) { first = String(first).slice(0, -1); return true; }
      }
      const a = inputs(), at = a.indexOf(document.activeElement);
      if (e.key === 'Insert') { add(); return true; }
      if (e.key === 'F10') { save(); return true; }
      if (e.key === 'Enter' && at >= 0) { if (at === a.length - 1) p.q('[data-save]').focus(); else focusAt(at + 1); return true; }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && at >= 0) { const per = parts > 1 ? 2 : 1; focusAt(at + (e.key === 'ArrowDown' ? per : -per)); return true; }
      return false;
    };
    rpc('count_months', { p_item: r.item_id, p_store: r.location_id }).then((rows) => {
      if (st.pops.indexOf(p) < 0) return;
      list = (rows || []).map((m) => ({ month: m.month || null, before: Number(m.units || 0), neg: !!m.neg, units: Math.max(0, Number(m.units || 0)) }));
      draw();
      // التواريخ اللي رصيدها صفر بتظهر زي فارما فلاي، بس المؤشر والرقم المكتوب بيروحوا لأول تاريخ رصيده مش صفر
      const at = Math.max(0, list.findIndex((m) => m.before !== 0)) * (parts > 1 ? 2 : 1);
      focusAt(at);
      if (first != null && list.length) {
        const inp = inputs()[at];
        inp.value = first;
        inp.setSelectionRange(inp.value.length, inp.value.length);
        sum();
      }
    }).catch((e) => { if (st.pops.indexOf(p) >= 0) { err(e.message); p.q('tbody').innerHTML = ''; } });
  }
  function printEl(el) {
    document.body.classList.add('cd-printing');
    el.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); el.classList.remove('cd-print'); }
  }
  // «طباعة الاصناف» = «تقرير جرد المخزون» زي قالب فارما فلاي (Templates\CountInventory.tml): اسم المنشأة فوق، و«كود | اسم الصنف | العد الفعلى |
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
        const k = keyOf(r), a = st.done[k] != null ? st.done[k] : st.tick[k] ? r.units : null;
        return '<tr><td>' + r.item_id + '</td><td>' + esc(r.name) + (stores.length > 1 ? ' — <span dir="rtl">' + esc(r.store) + '</span>' : '') + (r.x ? ' [X]' : '') + '</td><td>' +
          (a != null ? q(a, r.parts) : '----:----') + '</td><td>' + money(r.price) + '</td><td>' + q(r.units, r.parts) + '</td></tr>';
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
  // «طباعة قائمة بالأصناف ذات الأرصدة السالبة» زي فارما فلاي «قائمة بأصناف لها ارصدة سالبة»: سطر لكل تاريخ صلاحية سالب
  // (كود · اسم الصنف · سعر البيع · علب · وحدات · التاريخ · الفئة · المخزن)
  function negatives() {
    // الأعمدة والعداد بأسامي فارما فلاي بالظبط (شفناها 12-18): «كود الصنف | اسم الصنف | سعر البيع | العبوات | الوحدات | تاريخ الصلاحية | الفئة | المخزن» و«Showing N out of N»
    const p = popup('قائمة بأصناف لها ارصدة سالبة', '<p class="ag-muted cn-neg-n" dir="ltr"></p><div class="sa-list cn-neg"><table><thead><tr><th>كود الصنف</th><th>اسم الصنف</th><th>سعر البيع</th><th>العبوات</th><th>الوحدات</th><th>الصلاحية</th><th>الفئة</th><th>المخزن</th></tr></thead>' +
      '<tbody><tr><td colspan="8">بجيب…</td></tr></tbody></table></div><p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts cd-noprint"><button type="button" class="it-btn" data-print>طباعة</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    p.q('[data-print]').onclick = () => printEl(p.q('.sa-pop'));
    p.q('[data-close]').focus();
    rpc('count_negative').then((rows) => {
      if (st.pops.indexOf(p) < 0) return;
      p.q('.cn-neg-n').textContent = 'Showing ' + (rows || []).length + ' out of ' + (rows || []).length;
      p.q('tbody').innerHTML = (rows || []).map((r) => '<tr><td dir="ltr">' + r.item_id + '</td><td dir="ltr">' + M.pic(r.item_id) + esc(r.name) + '</td><td dir="ltr">' + money(r.price) + '</td><td dir="ltr">' +
        packs(Number(r.units), r.parts) + '</td><td dir="ltr">' + (r.parts > 1 ? rest(Number(r.units), r.parts) : '') + '</td><td dir="ltr">' + esc((r.expiry || '').split('/').reverse().join('/')) + '</td><td dir="auto">' + esc(r.cat || '') + '</td><td>' + esc(r.store) + '</td></tr>').join('') ||
        '<tr><td colspan="8">مفيش أصناف رصيدها سالب</td></tr>';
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
  // الخروج: «آخر جرد» للمعلّم ☐ (زي فارما فلاي: بيتكتب مع الخروج)، من غير سؤال. go = اللي كان رايحله (× أو شاشة تانية)
  function exit(go) {
    const done = typeof go === 'function' ? go : () => ui.closeWindow();
    const rows = st.step === 4 ? marked() : [];
    if (!rows.length) { done(); return; }
    if (st.busy) return;
    st.busy = true;
    say('بيتسجل «آخر جرد» للأصناف المعلّمة…');
    rpc('count_mark', { p_items: Array.from(new Set(rows.map((r) => r.item_id))) }).then(() => {
      st.busy = false;
      st.tick = {};
      done();
    }).catch((e) => { st.busy = false; if (mine()) say('ماتسجلش «آخر جرد» للمعلّم: ' + e.message, 'ag-err'); });
  }

  // ------------------------------------------------------------------ الفتح والكيبورد
  function open(u) {
    ui = u;
    st = { step: 0, since: '', store: null, stores: null, cats: [], catList: null, names: [], from: 0, to: 0, rows: [], done: {}, tick: {}, sel: 0, pops: [], busy: false,
      one: null, range: null };
    // مسودة النسخة القديمة (الكتابة في السطر) مالهاش لازمة دلوقتي: الجرد بيتحفظ صنف صنف
    try { localStorage.removeItem('agza.count.' + ((u.session && u.session.username) || '')); } catch (e) { /* مفيش تخزين */ }
    const denied = (on) => u.openWindow('جرد المخزون', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير</p><p>دورك (' + u.esc(u.roleName(role())) + ') مايفتحهاش' +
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
    // × الشباك أو شاشة تانية وفيه أصناف متعلّمة ☐: «آخر جرد» بيتسجل الأول وبعدين يكمّل
    if (u.onLeave) u.onLeave((go) => { if (!st || st.step !== 4 || !marked().length) return false; exit(go); return true; });
    const body = u.body();
    body.addEventListener('click', (e) => {
      if (e.target.closest('.sa-shade')) return;
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') exit(); else if (a === 'next') next(); else if (a === 'back') back(); else if (a === 'neg') negatives();
        else if (a === 'apply') openMonths(); else if (a === 'print') printSheet(); else if (a === 'labels') labels();
        else if (a === 'pending') { window.AgzaPendingOpen = true; if (!ui.go('adjust')) { window.AgzaPendingOpen = false; say('«تعديل المخزون» مش من القوايم بتاعتك', 'ag-err'); } }
        else if (a === 'cal') { const d = $q('#cnSince'); if (d) { d.focus(); if (d.showPicker) try { d.showPicker(); } catch (er) { /* مش مدعوم */ } } }
        return;
      }
      const tick = e.target.closest('[data-tick]');
      if (tick) {
        const i = Number(tick.closest('tr').getAttribute('data-i'));
        if (i !== st.sel) select(i);
        toggleTick(i);
        return;
      }
      const n = e.target.closest('tr[data-n]');
      if (n) { setPick(Number(n.getAttribute('data-n'))); return; }
      const tr = e.target.closest('.cn-grid tr[data-i]');
      if (tr) select(Number(tr.getAttribute('data-i')));
    });
    body.addEventListener('dblclick', (e) => {
      if (e.target.closest('tr[data-n]')) { next(); return; }
      const tr = e.target.closest('.cn-grid tr[data-i]');
      if (tr && !e.target.closest('[data-tick]')) { select(Number(tr.getAttribute('data-i'))); openMonths(); }
    });
    // «جرد الصنف [F6]» من برنامج الأصناف أو U من المشتريات: النتيجة على الصنف ده لوحده على طول (بالكود)
    const one = window.AgzaCountItem;
    window.AgzaCountItem = null;
    if (one && one.id) { st.step = 4; st.busy = true; draw(); loadItem(one); } else draw();
  }
  window.AgzaScreens.stockcount = open;

  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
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
      // Step 1: الأسهم بتتنقل بين الفئات وSpace بيعلّم (زي قايمة المربعات في فارما فلاي)
      if (st.step === 1 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        const boxes = Array.from(ui.body().querySelectorAll('#cnAll, [data-cat]'));
        const at = boxes.indexOf(a);
        stop();
        const nx = boxes[Math.max(0, Math.min(boxes.length - 1, at < 0 ? 0 : at + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (nx) { nx.focus(); const l = nx.closest('label'); if (l) l.scrollIntoView({ block: 'nearest' }); }
        return;
      }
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
    // النتيجة: الزرار اللي عليه المؤشر بيشتغل بـ Enter وSpace زي أي زرار
    if (a && a.matches && a.matches('button') && (e.key === 'Enter' || e.key === ' ')) return;
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 15, PageUp: -15 }[e.key];
    if (step) { stop(); select(st.sel + step); return; }
    if (e.key === 'Home') { stop(); select(0); return; }
    if (e.key === 'End') { stop(); select(st.rows.length - 1); return; }
    if (e.key === 'Escape') { stop(); exit(); return; }
    if (e.key === 'Enter' || e.key === 'F2') { stop(); openMonths(); return; }
    if (e.key === ' ') { stop(); toggleTick(st.sel); return; }
    const dg = ascii(e.key);
    if (/^\d$/.test(dg)) { stop(); openMonths(dg); }
  }, true);
})();
