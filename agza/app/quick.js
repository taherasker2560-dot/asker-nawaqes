/* أجزا، المرحلة 3 (2026-12-07): «أعدادات الأصناف سريعة البيع»: نسخة من شاشة فارما فلاي.
   6 صفحات ليها أسامي، وكل صفحة 6 × 6 خانة (أول عمود من الشمال، وتابات الصفحات تحت من الشمال لليمين). الخانة: اسم الزرار وسعر الصنف.
   «أعداد صنف» (Enter) ← كود أو باركود أو اسم ← اسم الزرار. «مسح» (Del). «بيانات الصنف». «تغيير اسم الفئة». «خروج» (Esc).
   PageUp / PageDown أو أرقام 1-6 بتقلب الصفحات. نفس الشبكة بتتفتح بـ «*» في شاشة البيع (window.AgzaQuick).
   للمالك والمدير. الدفتر: ph.quick_grid / ph.quick_set / ph.quick_page_name. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const SIZE = 6;
  const price = (n) => (n == null ? '' : Number(n).toFixed(3));        // 3 خانات زي فارما فلاي
  const MOVES = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] };   // الشبكة من الشمال لليمين
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

  // ------------------------------------------------------------------ الشبكة (للشاشة دي ولـ «*» في البيع)
  const at = (data, page, r, c) => data.items.filter((q) => q.page === page && q.row === r && q.col === c)[0] || null;
  function gridHtml(data, page, sel, esc) {
    let h = '';
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const q = at(data, page, r, c);
        h += '<button type="button" tabindex="-1" class="qk-cell' + (q ? (q.active === false ? ' off' : '') : ' empty') + (sel.r === r && sel.c === c ? ' on' : '') +
          '" data-r="' + r + '" data-c="' + c + '"' + (q ? '' : ' aria-label="خانة فاضية"') + '>' +
          (q ? window.AgzaMedia.pic(q.item_id, 'plain') + '<span dir="auto">' + esc(q.label) + '</span><b dir="ltr">' + price(q.price) + '</b>' : '') + '</button>';
      }
    }
    return '<div class="qk-grid" dir="ltr">' + h + '</div>';
  }
  const tabsHtml = (data, page, esc) => '<div class="qk-tabs" dir="ltr" role="tablist">' + data.pages.map((p) =>
    '<button type="button" tabindex="-1" role="tab" aria-selected="' + (p.page === page) + '" data-page="' + p.page + '"' + (p.page === page ? ' class="on"' : '') + '>' +
    '<span dir="auto">' + esc(p.name) + '</span></button>').join('') + '</div>';
  // مفتاح ← { page, sel } الجديدين، أو null لو المفتاح مش بتاع الشبكة
  function step(code, data, page, sel) {
    const m = MOVES[code];
    if (m) return { page, sel: { r: clamp(sel.r + m[0], 0, SIZE - 1), c: clamp(sel.c + m[1], 0, SIZE - 1) } };
    const i = data.pages.map((p) => p.page).indexOf(page);
    if (code === 'PageDown' || code === 'PageUp') return { page: data.pages[clamp(i + (code === 'PageDown' ? 1 : -1), 0, data.pages.length - 1)].page, sel };
    const d = /^(?:Digit|Numpad)([1-6])$/.exec(code);
    if (d) { const p = data.pages[Number(d[1]) - 1]; return { page: p ? p.page : page, sel }; }
    return null;
  }
  window.AgzaQuick = { gridHtml, tabsHtml, step, at };

  // ------------------------------------------------------------------ شاشة الإعدادات
  let ui = null;
  let st = null;      // { data, page, sel, pops, busy }
  const esc = (s) => ui.esc(s);
  const role = () => (ui && ui.session && ui.session.role) || '';
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'quick'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#qkMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say(e.message || String(e), 'ag-err'); };
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const here = () => (st.data ? at(st.data, st.page, st.sel.r, st.sel.c) : null);

  function html() {
    const b = (act, label, key) => '<button type="button" class="it-btn" data-act="' + act + '">' + label + (key ? ' <kbd>[' + key + ']</kbd>' : '') + '</button>';
    return '<div class="sa qk">' +
      '<div class="qk-body"><div class="qk-side">' + b('set', 'أعداد صنف', 'Enter') + b('clear', 'مسح', 'Del') + b('info', 'بيانات الصنف') +
        b('rename', 'تغيير اسم الفئة') + b('exit', 'خروج', 'Esc') + '</div>' +
        '<div class="qk-main" tabindex="0" aria-label="شبكة الأصناف سريعة البيع"><div class="qk-board"></div><div class="qk-pages"></div></div></div>' +
      '<p id="qkMsg" class="sa-msg" role="status"></p><div class="sa-pops"></div></div>';
  }
  function render() {
    const board = $q('.qk-board');
    if (!board || !st.data) return;
    board.innerHTML = gridHtml(st.data, st.page, st.sel, esc);
    $q('.qk-pages').innerHTML = tabsHtml(st.data, st.page, esc);
    const q = here();
    Array.prototype.forEach.call(ui.win().querySelectorAll('[data-act="clear"], [data-act="info"]'), (x) => { x.disabled = !q; });
    home();
  }
  const home = () => { if (mine() && !st.pops.length) { const m = $q('.qk-main'); if (m) m.focus({ preventScroll: true }); } };

  // ------------------------------------------------------------------ الشبابيك الصغيرة
  function popup(name, title, inner, wide) {
    const shade = document.createElement('div');
    shade.className = 'sa-shade';
    shade.innerHTML = '<div class="sa-pop' + (wide ? ' wide' : '') + '" role="dialog" aria-label="' + esc(title) + '" data-name="' + name + '">' +
      '<div class="sa-popbar"><b>' + esc(title) + '</b><button type="button" class="sa-x1" data-close aria-label="قفل">×</button></div><div class="sa-in">' + inner + '</div></div>';
    $q('.sa-pops').appendChild(shade);
    const p = { name, shade, key: null, q: (s) => shade.querySelector(s) };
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
  const acts = (ok) => '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>' + ok + '</button>' +
    '<button type="button" class="it-btn it-soft" data-close>الغاء</button></div>';

  function save(rpcName, body, done, p) {
    if (st.busy) return;
    st.busy = true;
    rpc(rpcName, body).then((data) => { st.busy = false; if (data) st.data = data; if (p) close(p); render(); say(done, 'ag-ok'); })
      .catch((e) => { st.busy = false; const x = p && p.q('.sa-err'); if (x) x.textContent = e.message; else fail(e); });
  }

  // «أعداد صنف»: كود أو باركود أو جزء من الاسم ← اختيار الصنف ← «اسم الزرار»
  function openFind() {
    if (!st.data) return;
    if (here()) { say('يجب مسح المحتويات اولا («مسح» Del)', 'ag-err'); return; }   // زي فارما فلاي: الخانة المليانة ماتتكتبش فوقها
    let list = [], sel = 0, seq = 0, timer = 0, wanted = false, pending = false;
    const p = popup('find', 'أعداد صنف', '<div class="sa-line"><label for="qkQ">الصنف</label><input id="qkQ" type="text" dir="auto" autocomplete="off" spellcheck="false">' + window.AgzaMedia.mic('#qkQ', 'قول اسم الصنف') + '</div>' +
      '<p class="sa-count"></p><div class="sa-list"><table><thead><tr><th>الكود</th><th>اسم الصنف</th><th>سعر البيع</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="sa-foot"><span>اكتب الكود أو الاسم · الأسهم تختار · Enter</span><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const input = p.q('#qkQ'), body = p.q('tbody'), count = p.q('.sa-count');
    const mark = () => { Array.prototype.forEach.call(body.children, (tr, i) => tr.classList.toggle('on', i === sel)); const on = body.children[sel]; if (on) on.scrollIntoView({ block: 'nearest' }); };
    const take = (i) => { const r = list[i]; if (!r) return; close(p); openLabel(r.id, r.name_en, ''); };
    const run = () => {
      clearTimeout(timer);
      pending = true;
      const q = ascii(input.value).trim(), my = ++seq;
      const words = q.replace(/[(),"*\\%:]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 6);
      let ask;
      if (/^\d+$/.test(q)) ask = rpc('pos_item', { q }).then((it) => (it ? [{ id: it.id, name_en: it.name_en, public_price: it.price }] : []));
      else if (words.length) {
        const conds = words.map((t, i) => { const a = i ? '*' : ''; return 'or(name_en.ilike.' + a + t + '*,name_ar.ilike.' + a + t + '*)'; });
        ask = ui.call('/v_item_list?select=id,name_en,name_ar,public_price&active=eq.true&and=' + encodeURIComponent('(' + conds.join(',') + ')') + '&order=name_en.asc&limit=61')   // 61: عشان نعرف إن فيه أكتر من الستين اللي بتتعرض
          .then((found) => window.AgzaMedia.soundItems(ui, q, 'id,name_en,name_ar,public_price', found));
      } else ask = Promise.resolve([]);
      ask.then((rows) => {
        if (my !== seq || st.pops.indexOf(p) < 0) return;
        pending = false;
        list = rows || []; sel = 0;
        const more = list.length > 60;
        if (more) { const cut = list.slice(0, 60); cut.bySound = list.bySound; list = cut; }
        body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '"><td dir="ltr">' + esc(r.id) + '</td><td dir="auto">' + window.AgzaMedia.pic(r.id) + esc(r.name_en) + '</td><td dir="ltr">' + price(r.public_price) + '</td></tr>').join('') +
          (more ? '<tr class="sa-more"><td colspan="3" class="ag-muted">فيه أصناف تانية: اكتب حروف أكتر من الاسم</td></tr>' : '');
        count.textContent = !q ? '' : list.length ? '' : 'مفيش صنف بالاسم أو الكود ده';
        mark();
        if (wanted) { wanted = false; if (list.length === 1 && !list.bySound) take(0); }
      }).catch((e) => { if (my === seq) { pending = false; count.textContent = e.message; } });
    };
    input.addEventListener('input', () => { pending = false; list = []; seq += 1; clearTimeout(timer); timer = setTimeout(run, 200); });
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { sel = clamp(sel + (e.key === 'ArrowDown' ? 1 : -1), 0, Math.max(0, list.length - 1)); mark(); return true; }
      if (e.key !== 'Enter') return false;
      if (list.length) take(sel);
      else if (pending) wanted = true;                        // Enter قبل ما الرد يوصل
      else if (input.value.trim()) { wanted = true; run(); }
      return true;
    };
    input.focus();
  }
  function openLabel(itemId, name, label) {
    const { page, sel } = st, old = here();
    const p = popup('label', 'اسم الزرار', '<p class="sa-qtext" dir="auto">' + esc(name) + '</p>' +
      '<label class="sa-f"><span>الاسم اللي يظهر على الزرار</span><input data-label type="text" dir="auto" autocomplete="off" maxlength="60" value="' +
      esc(label || (old && old.item_id === itemId ? old.label : name).slice(0, 60)) + '"></label>' + acts('موافق'));
    const box = p.q('[data-label]');
    const ok = () => save('quick_set', { p_page: page, p_row: sel.r, p_col: sel.c, p_item: String(itemId), p_label: box.value.trim() === name ? '' : box.value.trim() }, 'اتحفظ', p);
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => (e.key === 'Enter' ? (ok(), true) : false);
    box.focus(); box.select();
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
  function clearCell() {
    const q = here(), { page, sel } = st;
    if (!q) return;
    ask('مسح «' + q.label + '» من الشبكة؟', () => save('quick_set', { p_page: page, p_row: sel.r, p_col: sel.c }, 'اتمسح'));
  }
  // «بيانات الصنف» (frmItemInfo): الصورة، والاسم والكود والسعر والموجود، والمواد الفعالة، والمكونات، واستهلاك الشهر ده واللي فات واللي قبله
  async function itemInfo() {
    const q = here();
    if (!q) return;
    let it = null;
    try { it = await rpc('pos_item', { q: String(q.item_id) }); } catch (e) { fail(e); return; }
    if (!it || !mine() || st.pops.length) return;
    const parts = Number(it.pack_parts) > 1 ? Number(it.pack_parts) : 1;
    const fmt = (n) => { const u = Math.abs(Number(n) || 0); return (Number(n) < 0 ? '-' : '') + (parts > 1 ? Math.floor(u / parts) + ' : ' + Math.round((u % parts) * 100) / 100 : String(Math.round(u * 100) / 100)); };
    const row = (label, v, dir) => '<div class="sa-f"><span>' + label + '</span><output dir="' + (dir || 'ltr') + '">' + esc(v) + '</output></div>';
    const more = (label, key) => '<div class="sa-f"><span>' + label + '</span><div class="qk-more" dir="auto" data-' + key + '>…</div></div>';
    const p = popup('info', 'بيانات الصنف', '<div class="qk-info">' + window.AgzaMedia.pic(it.id, 'big') + '<div>' +
      row('اسم الصنف', it.name_en, 'auto') + row('الكود', it.id) + row('سعر البيع', price(it.price)) + row('الموجود', fmt(it.onhand)) + '</div></div>' +
      (it.active === false ? '<p class="ag-err">الصنف ده ملغى</p>' : '') + '<p class="qk-notes" dir="auto" data-notes hidden></p>' + more('المواد الفعالة', 'sci') + more('المكونات', 'parts') +
      '<div class="sa-list qk-cons"><table><thead><tr><th>استهلاك الشهر ده</th><th>الشهر اللي فات</th><th>اللي قبله</th></tr></thead><tbody><tr data-cons><td colspan="3">…</td></tr></tbody></table></div>' +
      '<div class="sa-acts"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    p.q('.sa-acts button').focus();
    const set = (sel, html) => { const el = p.q(sel); if (el && st.pops.indexOf(p) >= 0) el.innerHTML = html; };
    // «ملاحظات» الصنف (كارت الصنف ← أخرى): لو فيه بتبان فوق
    ui.call('/items?id=eq.' + Number(it.id) + '&select=notes').then((r) => {
      const el = p.q('[data-notes]'), t = r && r[0] && r[0].notes;
      if (el && t && st.pops.indexOf(p) >= 0) { el.textContent = '📝 ' + t; el.hidden = false; }
    }).catch(() => {});
    rpc('item_consumption', { p_item: it.id }).then((r) => {
      const m = (r && r.months) || [];
      set('[data-cons]', [0, 1, 2].map((k) => '<td dir="ltr">' + esc(fmt(m[k] || 0)) + '</td>').join(''));
    }).catch(() => set('[data-cons]', '<td colspan="3">—</td>'));
    Promise.all([ui.call('/item_sci?item_id=eq.' + Number(it.id) + '&select=sci_id,concentration'), rpc('sci_list')]).then(([a, names]) => {
      const nm = {}; (names || []).forEach((n) => { nm[n.id] = n.name; });
      const list = (a || []).map((x) => (nm[x.sci_id] || '#' + x.sci_id) + (x.concentration ? ' ' + Number(x.concentration) : ''));
      set('[data-sci]', list.length ? list.map(esc).join(' + ') : 'لا يوجد');
    }).catch(() => set('[data-sci]', '—'));
    ui.call('/item_contents?master_item_id=eq.' + Number(it.id) + '&select=item_id,qty_units').then((c) => {
      if (!c || !c.length) { set('[data-parts]', 'لا يوجد'); return null; }
      return ui.call('/items?select=id,name_en&id=in.(' + c.map((x) => Number(x.item_id)).join(',') + ')').then((ns) => {
        const nm = {}; (ns || []).forEach((n) => { nm[n.id] = n.name_en; });
        set('[data-parts]', c.map((x) => esc(nm[x.item_id] || '#' + x.item_id) + ' × <bdi dir="ltr">' + esc(Number(x.qty_units)) + '</bdi>').join('، '));
      });
    }).catch(() => set('[data-parts]', '—'));
  }  function rename() {
    if (!st.data) return;
    const page = st.page, now = (st.data.pages.filter((x) => x.page === page)[0] || {}).name || '';
    const p = popup('rename', 'تغيير اسم الفئة', '<label class="sa-f"><span>اسم الفئة</span><input data-cat type="text" dir="auto" autocomplete="off" maxlength="40" value="' + esc(now) + '"></label>' + acts('موافق'));
    const box = p.q('[data-cat]');
    const ok = () => save('quick_page_name', { p_page: page, p_name: box.value }, 'اسم الفئة اتغير', p);
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => (e.key === 'Enter' ? (ok(), true) : false);
    box.focus(); box.select();
  }

  // ------------------------------------------------------------------ الفتح
  function open(u) {
    ui = u;
    st = { data: null, page: 1, sel: { r: 0, c: 0 }, pops: [], busy: false };
    if (!/^(owner|manager)$/.test(role())) {
      u.openWindow('أعدادات الأصناف سريعة البيع', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير</p><p>دورك (' + u.esc(role()) + ') مايفتحهاش.</p></div>', 'quick-denied');
      return;
    }
    u.openWindow('أعدادات الأصناف سريعة البيع', html(), 'quick');
    u.body().addEventListener('click', (e) => {
      if (!mine() || e.target.closest('.sa-shade')) return;
      const act = e.target.closest('[data-act]');
      if (act) {
        const a = act.getAttribute('data-act');
        if (a === 'exit') u.closeWindow(); else ({ set: openFind, clear: clearCell, info: itemInfo, rename })[a]();
        return;
      }
      if (!st.data) return;
      const tab = e.target.closest('[data-page]');
      if (tab) { st.page = Number(tab.getAttribute('data-page')); say(''); render(); return; }
      const cell = e.target.closest('.qk-cell');
      if (cell) { st.sel = { r: Number(cell.getAttribute('data-r')), c: Number(cell.getAttribute('data-c')) }; say(''); render(); }
    });
    u.body().addEventListener('dblclick', (e) => { if (mine() && e.target.closest('.qk-cell') && !st.pops.length) openFind(); });
    const mineNow = st;
    rpc('quick_grid').then((data) => { if (st !== mineNow || !mine()) return; st.data = data; render(); }).catch(fail);
  }
  window.AgzaScreens.quick = open;

  document.addEventListener('keydown', (e) => {
    if (!ui || !mine() || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { stop(); close(top); return; }
      if (e.key === 'Enter' && e.target.closest && e.target.closest('button[data-close]')) { e.stopImmediatePropagation(); return; }
      if (top.key && top.key(e)) { stop(); return; }
      if (e.key !== 'Tab') e.stopImmediatePropagation();
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey || !st.data) return;
    if (e.key === 'Enter' && e.target.closest && e.target.closest('.qk-side button, .ag-win-bar button')) return;   // زرار عليه المؤشر: Enter بيدوسه
    const next = step(e.code, st.data, st.page, st.sel);
    if (next) { stop(); st.page = next.page; st.sel = next.sel; say(''); render(); return; }
    if (e.key === 'Enter') { stop(); openFind(); return; }
    if (e.key === 'Delete') { stop(); clearCell(); }
  }, true);
})();
