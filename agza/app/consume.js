/* أجزا (2026-12-08): «حساب معدل استهلاك صنف» (Ctrl+J): نسخة من شاشة فارما فلاي.
   Code ID (كود أو باركود أو اسم + Enter) → اسم الصنف والمورد وسعر الجمهور ونسبة الخصم وإضافى والضريبة وسعر التكلفة،
   وعلى اليمين الموجود واستهلاك الشهر ده والخمسة اللي قبله (علب | وحدات). الخانة بتفضى بعد العرض عشان الصنف اللي بعده.
   الاستهلاك = المبيعات ناقص المرتجع بالشهر الميلادي زي فارما فلاي. التكلفة بقانون التكلفة (آخر فاتورة شرا).
   [Shft-R] «Show in Reorder» (أو Shift+R والخانة فاضية): الصنف يرجع لنواقص اليوم زي فارما فلاي (يطلع من حقيبة المورد ومن العامة) ← «تمت الأضافة».
   الدفتر: ph.pos_item + ph.item_consumption (قراية) + ph.shortage_move (to normal، الصيدلي وفوق). */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  let ui = null;
  let st = null;      // { found, at, seq, timer, wanted, pending, cur, busy }
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const LABELS = ['This Month Consumption', 'Last Month Consumption', 'Second Last Month', 'Third Last Month', 'Fourth Last Month', 'Fifth Last Month'];
  const esc = (s) => ui.esc(s);
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'consume'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#cuMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const num = (v) => (v == null ? '' : String(Math.round(Number(v) * 100) / 100));
  const split = (units, parts) => {
    const u = Number(units) || 0, p = Number(parts) || 1, packs = Math.trunc(u / p);
    return [packs, Math.round((u - packs * p) * 100) / 100];
  };

  const pair = (id, label, month) => '<div class="cu-pair" data-pair="' + id + '"><span class="cu-l" dir="ltr">' + label + '</span>' + (month ? '<small></small>' : '') +
    '<div dir="ltr"><output aria-label="' + label + ' packs"></output><output aria-label="' + label + ' units"></output></div></div>';
  const field = (id, label, cls) => '<label class="sa-f' + (cls ? ' ' + cls : '') + '"><span data-l="' + id + '">' + label + '</span><output id="' + id + '" dir="auto"></output></label>';

  function html() {
    return '<div class="sa cu">' +
      '<div class="cu-body"><div class="cu-main">' +
        '<div class="cu-top"><div class="mic-row cu-code"><label class="sa-f"><span dir="ltr">Code ID</span><input id="cuQ" type="text" dir="auto" autocomplete="off" spellcheck="false" placeholder="كود أو باركود أو اسم"></label>' +
          window.AgzaMedia.mic('#cuQ', 'قول اسم الصنف') + '</div>' +
          '<label class="sa-f cu-desc"><span dir="ltr">Description</span><output id="cuName" dir="auto"></output></label></div>' +
        '<div class="sa-list cu-found" hidden><table><tbody></tbody></table></div>' +
        '<label class="sa-f"><span>المورد الأساسى</span><output id="cuVendor" dir="auto"></output></label>' +
        '<div class="cu-prices">' + field('cuPrice', 'سعر الجمهور') + field('cuDisc', 'نسبة الخصم') + field('cuExtra', 'إضافى') + field('cuTax', 'الضريبة') + field('cuCost', 'سعر التكلفة') + '</div>' +
        '<p class="cu-note ag-muted" dir="auto"></p>' +
      '</div><div class="cu-side">' + pair('hand', 'Quantity in hand') + LABELS.map((l, i) => pair('m' + i, l, true)).join('') + '</div></div>' +
      '<p id="cuMsg" class="sa-msg" role="status"></p>' +
      '<div class="cu-foot"><button type="button" class="it-btn it-soft" data-act="exit">خروج <kbd>[Esc]</kbd></button>' +
        '<button type="button" class="it-btn it-soft" data-act="reorder" disabled>Show in Reorder <kbd>[Shft-R]</kbd></button></div></div>';
  }
  function fill(r) {
    const out = (id, v) => { $q('#' + id).textContent = v == null ? '' : v; };
    $q('#cuName').innerHTML = r ? window.AgzaMedia.pic(r.id) + '<bdi>' + esc(r.name) + '</bdi> <small dir="ltr">' + esc(r.id) + '</small>' : '';
    out('cuVendor', r && r.supplier);
    out('cuPrice', r && num(r.price));
    out('cuDisc', r && num(r.discount));
    out('cuExtra', r && num(r.extra));
    out('cuTax', r && num(r.tax));
    out('cuCost', r && num(r.cost));
    st.cur = r ? r.id : null;
    $q('[data-act="reorder"]').disabled = !r;
    $q('.cu-note').textContent = !r || r.cost == null ? '' : r.cost_basis === 'law' ? 'سعر التكلفة من آخر فاتورة شرا' : 'مفيش فاتورة شرا للصنف: سعر التكلفة محسوب من كارت الصنف';
    const set = (name, units) => {
      const box = $q('[data-pair="' + name + '"]').querySelectorAll('output'), v = r ? split(units, r.pack_parts) : ['', ''];
      box[0].textContent = v[0];
      box[1].textContent = v[1];
    };
    set('hand', r && r.units);
    const first = r && /^(\d{4})-(\d{2})/.exec(r.month || '');
    LABELS.forEach((l, i) => {
      set('m' + i, r && r.months[i]);
      $q('[data-pair="m' + i + '"] small').textContent = first ? MONTHS[((Number(first[2]) - 1 - i) % 12 + 12) % 12] : '';
    });
  }
  function drawFound() {
    const box = $q('.cu-found');
    if (!box) return;
    box.hidden = !st.found.length;
    box.querySelector('tbody').innerHTML = st.found.map((r, i) => '<tr data-f="' + i + '"' + (i === st.at ? ' class="on"' : '') + '><td dir="ltr">' + esc(r.id) + '</td><td dir="auto">' + window.AgzaMedia.pic(r.id) + esc(r.name_en) + '</td><td dir="ltr">' + num(r.public_price) + '</td></tr>').join('') +
      (st.more ? '<tr class="sa-more"><td colspan="3" class="ag-muted">فيه أصناف تانية: اكتب حروف أكتر من الاسم</td></tr>' : '');
    const on = box.querySelector('tr.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  function show(id) {
    const my = ++st.seq, mineNow = st;
    clearTimeout(st.timer);
    st.found = []; st.more = false; st.pending = false; st.wanted = false; drawFound(); say('');
    rpc('item_consumption', { p_item: id }).then((r) => {
      if (st !== mineNow || my !== st.seq || !mine()) return;
      fill(r);
      const q = $q('#cuQ'); q.value = ''; q.focus();
    }).catch((e) => { if (st === mineNow && my === st.seq && e.message !== '401') say(e.message, 'ag-err'); });
  }
  function search() {
    clearTimeout(st.timer);
    const q = ascii($q('#cuQ').value).trim(), my = ++st.seq, mineNow = st;
    const words = q.replace(/[(),"*\\%:]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 6);
    let job;
    if (/^\d+$/.test(q)) job = rpc('pos_item', { q }).then((it) => (it ? [{ id: it.id, name_en: it.name_en, public_price: it.price }] : []));
    else if (words.length) {
      const conds = words.map((t, i) => { const a = i ? '*' : ''; return 'or(name_en.ilike.' + a + t + '*,name_ar.ilike.' + a + t + '*)'; });
      job = ui.call('/v_item_list?select=id,name_en,name_ar,public_price&active=eq.true&and=' + encodeURIComponent('(' + conds.join(',') + ')') + '&order=name_en.asc&limit=41')   // 41: عشان نعرف إن فيه أكتر من الأربعين اللي بتتعرض
        .then((rows) => window.AgzaMedia.soundItems(ui, q, 'id,name_en,name_ar,public_price', rows, { limit: 40 }));
    } else job = Promise.resolve([]);
    st.pending = true;
    job.then((list) => {
      if (st !== mineNow || my !== st.seq || !mine()) return;
      st.pending = false; st.more = !!list && list.length > 40;
      if (st.more) { const cut = list.slice(0, 40); cut.bySound = list.bySound; list = cut; }
      st.found = list || []; st.at = 0; drawFound(); say(q && !st.found.length ? 'مفيش صنف بالاسم أو الكود ده' : '', 'ag-err');
      // كود أو باركود: Enter بيعرضه على طول
      if (st.wanted) { st.wanted = false; if (st.found.length === 1 && !st.found.bySound) show(st.found[0].id); else if (q && !st.found.length) $q('#cuQ').select(); }
    }).catch((e) => { if (st === mineNow && my === st.seq && e.message !== '401') { st.pending = false; say(e.message, 'ag-err'); } });
  }

  // [Shft-R] «Show in Reorder»: زي فارما فلاي ReOrderVisible=1 وReorderDifficult=0 وVendorIDBag=Null ثم «تمت الأضافة»
  function reorder() {
    if (!st.cur || st.busy) return;
    const mineNow = st;
    st.busy = true;
    rpc('shortage_move', { p: { ids: [st.cur], to: 'normal', bag_id: null } }).then(() => {
      if (st === mineNow) { st.busy = false; if (mine()) say('تمت الأضافة', 'ag-ok'); }
    }).catch((e) => { if (st === mineNow) { st.busy = false; if (mine() && e.message !== '401') say(e.message, 'ag-err'); } });
  }

  function open(u) {
    ui = u;
    st = { found: [], at: 0, seq: 0, timer: 0, wanted: false, pending: false, cur: null, busy: false };
    u.openWindow('حساب معدل استهلاك صنف', html(), 'consume');
    const body = u.body(), q = $q('#cuQ');
    body.addEventListener('click', (e) => {
      if (!mine()) return;
      if (e.target.closest('[data-act="exit"]')) { u.closeWindow(); return; }
      if (e.target.closest('[data-act="reorder"]')) { reorder(); return; }
      const tr = e.target.closest('tr[data-f]');
      if (tr) show(st.found[Number(tr.getAttribute('data-f'))].id);
    });
    q.addEventListener('input', () => { st.found = []; st.more = false; drawFound(); st.seq += 1; st.pending = false; say(''); clearTimeout(st.timer); st.timer = setTimeout(search, 200); });
    q.focus();
  }
  window.AgzaScreens.consume = open;

  const letter = window.AgzaLetter ? window.AgzaLetter({ cell: () => $q('#cuQ'), top: () => null, alive: () => !!ui && ui.on() && mine() && !!st.cur }) : null;

  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    const q = $q('#cuQ'), stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (letter && letter.key(e.code, e, stop)) return;
    // Shift+R والخانة فاضية والصنف معروض = «Show in Reorder» (لو فيها كتابة، الحرف بيتكتب عادي). بيستنى ربع ثانية: R كبيرة ممكن تكون أول اسم صنف
    if (e.shiftKey && e.code === 'KeyR' && st.cur && !q.value) { stop(); if (letter) letter.hold(e.code, e, reorder); else reorder(); return; }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && st.found.length) {
      stop(); st.at = clamp(st.at + (e.key === 'ArrowDown' ? 1 : -1), 0, st.found.length - 1); drawFound(); return;
    }
    if (e.key !== 'Enter' || e.target !== q) return;
    stop();
    if (st.found.length) show(st.found[st.at].id);
    else if (st.pending) st.wanted = true;
    else if (q.value.trim()) { st.wanted = true; search(); }
  }, true);
})();
