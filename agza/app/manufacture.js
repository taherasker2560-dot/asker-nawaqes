/* أجزا (2026-12-11): «تنفيذ أمر تصنيـــــع» (أصناف ← عمليات أخرى): نسخة من شاشة فارما فلاي (Manufact).
   فوق: «أمر تشغيل رقم» (الجديد بيقترح الرقم اللي بعد آخر رقم)، «تاريخ التشغيل»، «ملاحظات التشغيل».
   الجدول: «م | كود الصنف* | اسم الصنف | العبوات | سعر البيع | تكلفة العبوة | التكلفة | الصلاحية | البيان». الصنف لازم عليه علامة
   «صنف (له رصيد) يصنع من المكونات التالية» وله وصفة (كارت الصنف ← مكونات). الأزرار زي فارما فلاي: جديد · بحث · تعديل · خروج،
   وحفظ [F10] وحذف السطر [Del] («هل تود الغاء العملية؟»، «حفظ التعديلات الجديدة؟»).
   لمستنا: «المطلوب والموجود» من كل مكوّن قبل الحفظ (الناقص بالأحمر)، وتكلفة الأمر بقانون التكلفة (آخر فاتورة شرا لكل مكوّن)،
   وصلاحية الصنف المصنّع = أقرب صلاحية في مكوناته، و«بحث» بيفتح الأمر بالمكونات اللي اتصرفت فعلًا، والأمر اللي لسه ماتحفظش
   بيفضل محفوظ على الجهاز لو النور قطع. أوامر فارما فلاي للعرض بس.
   للمالك والمدير بس. الدفتر: ph.manufacture_list / manufacture_order / manufacture_need / save_manufacture، والصنف من ph.adjust_item. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia;   // 🎤 وصور الأصناف (media.js)
  let ui = null;
  let st = null;   // { mode: new|view|edit, id, source, info, lines, dsel, cur, need, done, pops, busy, dirty, uuid, today, seq, timer }

  // ------------------------------------------------------------------ أدوات
  const esc = (s) => ui.esc(s);
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const n2 = (v) => (v == null || v === '' ? '' : (Math.round(Number(v) * 100) / 100).toFixed(2));
  const uuid = () => {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const r = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
    r[6] = (r[6] & 15) | 64; r[8] = (r[8] & 63) | 128;
    const h = r.map((b) => (b + 256).toString(16).slice(1)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'manufacture'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#mfMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const lsKey = () => 'agza.manufacture.' + ((ui.session && ui.session.username) || '');
  const editable = () => st.mode !== 'view';
  const month = (iso) => (iso ? String(iso).slice(5, 7) + '/' + String(iso).slice(0, 4) : '');
  // الوحدات → «3 علبة + 2» (والكسور لحد رقمين)
  const packsText = (u, parts) => {
    const n = Math.max(1, Number(parts) || 1), v = Math.round((Number(u) || 0) * 100) / 100, p = Math.floor(v / n + 1e-9), r = Math.round((v - p * n) * 100) / 100;
    if (n === 1) return v + ' علبة';
    return (p ? p + ' علبة' : '') + (p && r ? ' + ' : '') + (r ? r + ' جزء' : '') || '0';
  };
  const head = () => ({ no: ($q('#mfNo') || {}).value || '', day: ($q('#mfDay') || {}).value || '', memo: ($q('#mfMemo') || {}).value || '' });
  function keep() {
    try {
      if (st.mode === 'new' && (st.lines.length || head().memo.trim())) localStorage.setItem(lsKey(), JSON.stringify(Object.assign(head(), { lines: st.lines })));
      else localStorage.removeItem(lsKey());
    } catch (e) { /* مفيش تخزين */ }
  }
  function forget() { try { localStorage.removeItem(lsKey()); } catch (e) { /* مفيش تخزين */ } }

  // ------------------------------------------------------------------ الشبابيك الصغيرة
  function popup(name, title, inner, wide) {
    const shade = document.createElement('div');
    shade.className = 'sa-shade';
    shade.innerHTML = '<div class="sa-pop' + (wide ? ' wide' : '') + '" role="dialog" aria-label="' + esc(title) + '" data-name="' + name + '">' +
      '<div class="sa-popbar"><b>' + esc(title) + '</b><button type="button" class="sa-x1" data-close aria-label="قفل">×</button></div><div class="sa-in">' + inner + '</div></div>';
    $q('.sa-pops').appendChild(shade);
    const p = { name, shade, key: null, esc: null, q: (s) => shade.querySelector(s) };
    shade.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) p.esc(); });
    p.esc = () => close(p);
    st.pops.push(p);
    return p;
  }
  function close(p) {
    const i = st.pops.indexOf(p);
    if (i < 0) return;
    M.hush();
    st.pops.splice(i, 1);
    p.shade.remove();
    home();
  }
  function ask(text, yes, no, yesFirst) {
    const p = popup('ask', 'تأكيد', '<p class="sa-qtext">' + esc(text) + '</p><div class="sa-acts"><button type="button" class="it-btn" data-yes>نعم</button><button type="button" class="it-btn it-soft" data-no>لا</button></div>');
    const y = p.q('[data-yes]'), n = p.q('[data-no]');
    y.onclick = () => { close(p); yes(); };
    n.onclick = () => { close(p); if (no) no(); };
    p.esc = () => n.click();
    (yesFirst ? y : n).focus();
    p.key = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (e.code === 'KeyY') { y.click(); return true; }
      if (e.code === 'KeyN') { n.click(); return true; }
      if (e.key === 'Enter') { (document.activeElement === y ? y : n).click(); return true; }
      return false;
    };
  }

  // ------------------------------------------------------------------ الشاشة
  function html() {
    return '<div class="sa mf">' +
      '<div class="mf-head">' +
        '<label class="sa-f mf-no"><span>أمر تشغيل رقم</span><input id="mfNo" maxlength="25" dir="ltr" autocomplete="off"></label>' +
        '<label class="sa-f mf-day"><span>تاريخ التشغيل</span><input id="mfDay" type="date" dir="ltr"></label>' +
        '<label class="sa-f mf-memo"><span>ملاحظات التشغيل</span><input id="mfMemo" maxlength="2000" dir="auto" autocomplete="off"></label>' +
      '</div>' +
      '<p class="mf-state" dir="auto"></p>' +
      '<div class="mf-body">' +
        '<div class="sa-grid mf-grid"><table><thead><tr><th class="mf-n">م</th><th class="mf-code">كود الصنف*</th><th>اسم الصنف</th><th class="mf-q">العبوات</th>' +
          '<th class="mf-p">سعر البيع</th><th class="mf-p">تكلفة العبوة</th><th class="mf-p">التكلفة</th><th class="mf-e">الصلاحية</th><th>البيان</th></tr></thead><tbody class="sa-rows"></tbody></table></div>' +
        '<aside class="mf-need" aria-live="polite"><h3 class="mf-nh">المطلوب والموجود</h3>' +
          '<div class="sa-grid"><table><thead><tr><th>المكوّن</th><th class="mf-u">المطلوب</th><th class="mf-u">الموجود</th></tr></thead><tbody class="mf-parts"></tbody></table></div>' +
          '<p class="mf-sum" dir="auto"></p></aside>' +
      '</div>' +
      '<p id="mfMsg" class="sa-msg" role="status"></p>' +
      '<div class="it-bottom mf-btns">' +
        '<button type="button" class="it-btn" data-act="new">جديد</button><button type="button" class="it-btn" data-act="find">بحث</button>' +
        '<button type="button" class="it-btn it-soft" data-act="edit">تعديل</button><span class="it-sp"></span>' +
        '<div class="mf-total"><span>تكلفة الأمر</span><b data-s="total" dir="ltr">0.00</b></div>' +
        '<button type="button" class="it-btn it-soft" data-act="del">حذف السطر <kbd>[Del]</kbd></button>' +
        '<button type="button" class="it-btn it-main" data-act="save">حفظ <kbd>[F10]</kbd></button>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div>' +
      '<div class="sa-pops"></div></div>';
  }
  const cells = (v, cls) => v.map((c, i) => '<td' + (i === 1 || (i >= 3 && i <= 7) ? ' dir="ltr"' : ' dir="auto"') + (cls && cls[i] ? ' class="' + cls[i] + '"' : '') + '>' + c + '</td>').join('');
  function drawLines() {
    const body = $q('.sa-rows');
    if (!body) return;
    const rows = st.lines.map((l, i) => '<tr data-i="' + i + '"' + (i === st.dsel ? ' class="on"' : '') + '>' +
      cells([i + 1, l.item_id, M.pic(l.item_id) + esc(l.name), l.packs, n2(l.price), n2(l.pack_cost), n2(l.pack_cost == null ? null : l.pack_cost * l.packs), esc(month(l.expiry)), esc(l.memo || '')]) + '</tr>');
    let entry = '';
    if (editable()) {
      const c = st.cur, n = st.lines.length + 1;
      if (!c) {
        entry = cells([n, '<input class="aj-in" data-step="code" autocomplete="off" dir="ltr" aria-label="كود الصنف" placeholder="الكود أو الاسم">',
          '<button type="button" class="it-btn it-soft aj-say" data-act="pick">اختار من الأصناف اللي بتتصنع</button>', '', '', '', '', '', '']);
      } else {
        const box = (step, value, label, mode) => (c.step === step ? '<input class="aj-in" data-step="' + step + '" autocomplete="off" inputmode="' + mode + '" dir="' + (step === 'memo' ? 'auto' : 'ltr') +
          '" aria-label="' + label + '" value="' + esc(value) + '"' + (step === 'memo' ? ' maxlength="1000" placeholder="Enter = تم"' : '') + '>' : esc(value));
        entry = cells([n, c.item.id, M.pic(c.item.id) + esc(c.item.name), box('packs', c.packs == null ? '' : c.packs, 'العبوات', 'numeric'), n2(c.item.price), n2(c.item.pack_cost),
          c.packs ? n2(c.item.pack_cost == null ? null : c.item.pack_cost * c.packs) : '', '', c.step === 'memo' ? box('memo', c.memo || '', 'البيان', 'text') : '']);
      }
      entry = '<tr class="sa-entry">' + entry + '</tr>';
    }
    body.innerHTML = rows.join('') + entry || '<tr><td colspan="9" class="sc-empty">مفيش أصناف</td></tr>';
    const total = st.mode === 'view' && st.info ? st.info.total_cost : st.need ? st.need.total_cost : null;
    const t = $q('[data-s="total"]');
    if (t) t.textContent = n2(total == null ? 0 : total);
    home();
  }
  function drawNeed() {
    const body = $q('.mf-parts'), sum = $q('.mf-sum'), h = $q('.mf-nh');
    if (!body) return;
    if (st.mode === 'view') {
      const parts = (st.info && st.info.parts) || [];
      h.textContent = 'المكونات اللي اتصرفت';
      body.innerHTML = parts.map((p) => '<tr><td dir="auto">' + M.pic(p.item_id) + esc(p.name) + '</td><td dir="ltr" class="mf-u">' + esc(packsText(p.units, p.parts)) + '</td><td dir="ltr" class="mf-u">' + n2(p.cost) + '</td></tr>').join('') ||
        '<tr><td colspan="3" class="sc-empty">' + (st.source === 'pharmafly' ? 'أمر من فارما فلاي: حركته في المخزن جاية من تاريخ الأصناف' : 'مفيش') + '</td></tr>';
      body.closest('table').querySelector('thead').innerHTML = '<tr><th>المكوّن</th><th class="mf-u">الكمية</th><th class="mf-u">التكلفة</th></tr>';
      sum.textContent = '';
      return;
    }
    h.textContent = 'المطلوب والموجود';
    body.closest('table').querySelector('thead').innerHTML = '<tr><th>المكوّن</th><th class="mf-u">المطلوب</th><th class="mf-u">الموجود</th></tr>';
    const parts = (st.need && st.lines.length && st.need.parts) || [];
    body.innerHTML = parts.map((p) => '<tr' + (p.short ? ' class="mf-short"' : '') + '><td dir="auto">' + M.pic(p.item_id) + esc(p.name) + (p.raw_material ? ' <small class="it-rawtag">خام</small>' : '') +
      '</td><td dir="ltr" class="mf-u">' + esc(packsText(p.need, p.parts)) + '</td><td dir="ltr" class="mf-u">' + esc(packsText(p.have, p.parts)) +
      (p.short ? '<small>ناقص ' + esc(packsText(Number(p.need) - Number(p.have), p.parts)) + '</small>' : '') + '</td></tr>').join('') ||
      '<tr><td colspan="3" class="sc-empty">اكتب الأصناف اللي هتتصنع، ومكوناتها بتظهر هنا</td></tr>';
    const short = st.need && st.lines.length ? Number(st.need.short) || 0 : 0;
    sum.className = 'mf-sum' + (short && !st.need.allow_negative ? ' ag-err' : '');
    sum.textContent = !parts.length ? '' : !short ? 'المكونات مكفية: الحفظ بيطلّعها من المخزن بأقرب صلاحية' :
      st.need.allow_negative ? 'ناقص ' + short + ' مكوّن (البيع بالسالب مسموح في الإعدادات، فالحفظ هيعدّي)' : 'ناقص ' + short + ' مكوّن: الحفظ مش هيعدّي قبل ما يكمل';
  }
  function drawHead() {
    const no = $q('#mfNo'), day = $q('#mfDay'), memo = $q('#mfMemo'), s = $q('.mf-state');
    if (!no) return;
    [no, day, memo].forEach((x) => { x.disabled = !editable(); });
    if (day) day.max = st.today || '';
    const i = st.info;
    s.className = 'mf-state' + (st.mode === 'new' ? '' : ' on');
    s.textContent = st.mode === 'new' ? 'أمر تشغيل جديد' :
      (st.mode === 'edit' ? 'تعديل امر تصنيع: ' : 'أمر محفوظ: ') + (i.at || '') + (i.user ? ' · ' + i.user : '') +
      (i.edits ? ' · اتعدّل ' + i.edits + ' مرة (آخر مرة ' + (i.edited_at || '') + ')' : '') + (st.source === 'pharmafly' ? ' · من فارما فلاي: للعرض بس' : '');
    const btn = (a) => $q('[data-act="' + a + '"]');
    btn('edit').disabled = st.mode !== 'view' || st.source === 'pharmafly';
    btn('save').disabled = !editable();
    btn('del').disabled = !editable();
  }
  function drawAll() { drawHead(); drawLines(); drawNeed(); }
  function home() {
    if (!mine() || st.pops.length) return;
    const e = $q('.aj-in');
    const a = document.activeElement, w = ui.win();
    if (a && w.contains(a) && /^(mfNo|mfDay|mfMemo)$/.test(a.id)) return;
    if (e) { e.focus(); if (e.select) e.select(); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }

  // «المطلوب والموجود»: كل ما الأصناف تتغير (بفاصل صغير)
  function needSoon() {
    clearTimeout(st.timer);
    if (!editable() || !st.lines.length) { st.need = null; drawNeed(); drawLines(); return; }
    st.timer = setTimeout(loadNeed, 180);
  }
  function loadNeed() {
    const my = ++st.seq, mineNow = st;
    rpc('manufacture_need', { p: { lines: st.lines.map((l) => ({ item_id: l.item_id, packs: l.packs })), id: st.mode === 'edit' ? st.id : null } }).then((r) => {
      if (st !== mineNow || my !== st.seq || !mine()) return;
      st.need = r || null;
      (r && r.lines || []).forEach((x, i) => { if (st.lines[i] && st.lines[i].item_id === x.item_id) st.lines[i].pack_cost = x.pack_cost; });
      drawLines(); drawNeed();
    }).catch((e) => { if (st === mineNow && e.message !== '401') say(e.message, 'ag-err'); });
  }

  // ------------------------------------------------------------------ الصنف
  function check(it) {
    return rpc('manufacture_need', { p: { lines: [{ item_id: it.id, packs: 1 }] } }).then((r) => {
      const x = r && r.lines && r.lines[0];
      if (!x || !x.manufactured) throw new Error('«' + it.name_en + '» مش صنف بيتصنع: علّم «صنف (له رصيد) يصنع من المكونات التالية» في كارت الصنف (تاب مكونات)');
      if (!Number(x.parts_count)) throw new Error('«' + it.name_en + '» مالوش مكونات: حط وصفته في كارت الصنف ← مكونات');
      return x;
    });
  }
  function takeItem(it) {
    st.busy = true;
    return check(it).then((x) => {
      st.busy = false;
      if (!mine() || !editable()) return;
      st.cur = { item: { id: it.id, name: it.name_en, parts: Number(it.pack_parts) || 1, price: x.price, pack_cost: x.pack_cost }, step: 'packs', packs: null, memo: '' };
      drawLines();
      say(it.active === false ? '«' + it.name_en + '» متوقف (ملغى) في تعريف الأصناف' : 'اكتب عدد العبوات اللي اتصنعت، وEnter', it.active === false ? 'ag-err' : '');
    }).catch((e) => { st.busy = false; if (e.message !== '401') { say(e.message, 'ag-err'); home(); } });
  }
  function code(text) {
    const q = ascii(text).trim();
    if (!q || st.busy) return;
    if (!/^\d{1,15}$/.test(q) && !/^[0-9A-Za-z\-]{6,40}$/.test(q)) { openPick(q); return; }
    st.busy = true;
    say('');
    rpc('adjust_item', { q }).then((it) => {
      st.busy = false;
      if (!mine() || !editable()) return;
      if (!it) { if (/^\d{1,6}$/.test(q)) { say('مفيش صنف بالكود ده', 'ag-err'); home(); } else openPick(q); return; }
      takeItem(it);
    }).catch((e) => { st.busy = false; if (e.message !== '401') say(e.message, 'ag-err'); });
  }
  // «اختار من الأصناف اللي بتتصنع»: القايمة كلها (مش كتير)، والكتابة بتفلتر بالاسم أو الكود
  function openPick(q) {
    const p = popup('pick', 'الأصناف اللي بتتصنع', '<div class="sa-line"><label for="mfPickQ">الاسم</label><input id="mfPickQ" type="text" dir="auto" autocomplete="off" spellcheck="false">' +
      M.mic('#mfPickQ', 'قول اسم الصنف') + '</div><div class="sa-list aj-pick"><table><thead><tr><th>الكود</th><th>اسم الصنف</th><th>سعر البيع</th></tr></thead><tbody></tbody></table></div>', true);
    let all = [], list = [], at = 0;
    const input = p.q('#mfPickQ'), body = p.q('tbody');
    const draw = () => {
      body.innerHTML = list.slice(0, 80).map((r, i) => '<tr data-k="' + i + '"' + (i === at ? ' class="on"' : '') + '><td dir="ltr">' + esc(r.id) + '</td><td dir="auto">' + M.pic(r.id) + esc(r.name_en) +
        '</td><td dir="ltr">' + n2(r.public_price) + '</td></tr>').join('') +
        (list.length > 80 ? '<tr class="sa-more"><td colspan="3" class="ag-muted">فيه أصناف تانية: اكتب حروف أكتر من الاسم</td></tr>' : '') ||
        '<tr><td colspan="3" class="sc-empty">' + (all.length ? 'مفيش صنف بالاسم ده بيتصنع' : 'مفيش أصناف بتتصنع لسه: علّم «صنف (له رصيد) يصنع من المكونات التالية» في كارت الصنف') + '</td></tr>';
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const filter = () => {
      const ws = ascii(input.value).toLowerCase().split(/\s+/).filter(Boolean);
      list = all.filter((r) => ws.every((w) => String(r.id) === w || String(r.name_en || '').toLowerCase().indexOf(w) >= 0 || String(r.name_ar || '').indexOf(w) >= 0));
      at = 0; draw();
    };
    const pick = (i) => { const r = list[i]; if (!r) return; close(p); takeItem(r); };
    ui.call('/items?select=id,name_en,name_ar,public_price,pack_parts,active&manufactured=eq.true&order=name_en.asc&limit=500').then((rows) => {
      if (st.pops.indexOf(p) < 0) return;
      all = rows || []; filter();
    }).catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
    input.addEventListener('input', filter);
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) pick(Number(tr.getAttribute('data-k'))); });
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = Math.max(0, Math.min(Math.min(list.length, 80) - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); draw(); return true; }
      if (e.key === 'Enter') { pick(at); return true; }
      return false;
    };
    input.value = q || '';
    draw();
    input.focus();
  }
  function step(input) {
    const c = st.cur, v = ascii(input.value).trim();
    if (!c) { code(v); return; }
    if (c.step === 'packs') {
      if (!/^\d{1,6}$/.test(v) || Number(v) < 1) { say('العبوات عدد صحيح (1 أو أكتر)', 'ag-err'); input.select(); return; }
      c.packs = Number(v); c.step = 'memo'; drawLines(); say('بيان السطر (لو فيه)، وEnter');
      return;
    }
    if (c.step === 'memo') {
      st.lines.push({ item_id: c.item.id, name: c.item.name, parts: c.item.parts, price: c.item.price, pack_cost: c.item.pack_cost, packs: c.packs, memo: String(input.value || '').trim().slice(0, 1000) });
      st.dsel = st.lines.length - 1;
      st.cur = null; st.dirty = true; st.uuid = uuid();
      keep(); say(''); drawLines(); needSoon();
    }
  }
  function delLine() {
    if (!editable()) return;
    if (st.cur) { st.cur = null; drawLines(); say(''); return; }
    const l = st.lines[st.dsel];
    if (!l) { say('اختار السطر الأول', 'ag-err'); return; }
    ask('حذف السطر «' + l.name + '»؟', () => {
      st.lines.splice(st.dsel, 1);
      st.dsel = Math.min(st.dsel, st.lines.length - 1);
      st.dirty = true; st.uuid = uuid(); keep(); drawLines(); needSoon();
    });
  }
  // دبل كليك على سطر = يرجع للكتابة (عبواته وبيانه)
  function reopenLine(i) {
    const l = st.lines[i];
    if (!editable() || !l || st.cur) return;
    st.lines.splice(i, 1);
    st.cur = { item: { id: l.item_id, name: l.name, parts: l.parts, price: l.price, pack_cost: l.pack_cost }, step: 'packs', packs: l.packs, memo: l.memo };
    st.dirty = true; st.uuid = uuid(); keep(); drawLines(); needSoon();
  }

  // ------------------------------------------------------------------ جديد / بحث / تعديل / حفظ / خروج
  function guard(go) { if (st.dirty || st.cur) ask('هل تود الغاء العملية؟', go); else go(); }
  function fresh(msg, kind) {
    st.mode = 'new'; st.id = null; st.source = 'ph'; st.info = null; st.lines = []; st.dsel = -1; st.cur = null; st.need = null; st.dirty = false; st.uuid = uuid();
    forget();
    const mineNow = st;
    drawAll();
    $q('#mfNo').value = ''; $q('#mfDay').value = st.today || ''; $q('#mfMemo').value = '';
    return rpc('manufacture_list', { p: { from: '9999-12-31' } }).then((r) => {
      if (st !== mineNow || !mine() || st.mode !== 'new') return;
      st.today = r.today || st.today;
      const no = $q('#mfNo'), day = $q('#mfDay');
      if (!no.value) no.value = r.next_no || '';
      if (!day.value) day.value = st.today || '';
      day.max = st.today || '';
      say(msg || 'اكتب كود الصنف اللي اتصنع أو اسمه، وEnter', kind);
    }).catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
  }
  function openOrder(id, msg, kind) {
    return rpc('manufacture_order', { p_id: id }).then((o) => {
      if (!mine()) return;
      st.mode = 'view'; st.id = o.id; st.source = o.source; st.info = o; st.cur = null; st.need = null; st.dirty = false; st.dsel = -1;
      st.lines = (o.lines || []).map((l) => ({ item_id: l.item_id, name: l.name, parts: l.parts, price: l.price, packs: Number(l.packs), memo: l.memo,
        pack_cost: l.unit_cost == null ? null : Number(l.unit_cost) * Math.max(1, Number(l.parts) || 1), expiry: l.expiry }));
      $q('#mfNo').value = o.no || ''; $q('#mfDay').value = o.day || ''; $q('#mfMemo').value = o.memo || '';
      drawAll();
      say(msg || (o.source === 'pharmafly' ? 'أمر التشغيل ده من فارما فلاي: للعرض بس' : '«تعديل» يفتحه للتعديل'), kind);
    }).catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
  }
  function openFind() {
    const p = popup('find', 'بحث عن أمر تشغيل', '<div class="mf-ff"><label class="sa-f"><span>رقم أو ملاحظة أو صنف</span><input id="mfFq" dir="auto" autocomplete="off"></label>' +
      '<label class="sa-f"><span>من</span><input id="mfFfrom" type="date" dir="ltr"></label><label class="sa-f"><span>إلى</span><input id="mfFto" type="date" dir="ltr"></label></div>' +
      '<div class="sa-list aj-pick mf-flist"><table><thead><tr><th>الرقم</th><th>التاريخ</th><th>الأصناف</th><th>التكلفة</th><th>الملاحظات</th></tr></thead><tbody></tbody></table></div>', true);
    let rows = [], at = 0, seq = 0, timer = 0, fresh = true, want = false;
    const body = p.q('tbody');
    const draw = () => {
      body.innerHTML = rows.map((r, i) => '<tr data-k="' + i + '"' + (i === at ? ' class="on"' : '') + '><td dir="ltr">' + esc(r.no) + (r.edited ? ' <small>اتعدّل</small>' : '') + (r.source === 'pharmafly' ? ' <small>فارما فلاي</small>' : '') +
        '</td><td dir="ltr">' + esc(r.day) + '</td><td dir="auto">' + esc(r.items || '') + '</td><td dir="ltr">' + n2(r.total_cost) + '</td><td dir="auto">' + esc(r.memo || '') + '</td></tr>').join('') ||
        '<tr><td colspan="5" class="sc-empty">مفيش أوامر تشغيل</td></tr>';
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const run = () => {
      const my = ++seq; fresh = false;
      rpc('manufacture_list', { p: { q: p.q('#mfFq').value, from: p.q('#mfFfrom').value, to: p.q('#mfFto').value } }).then((r) => {
        if (my !== seq || st.pops.indexOf(p) < 0) return;
        rows = r.rows || []; at = 0; fresh = true; draw();
        if (want) { want = false; if (rows.length === 1) pick(0); }
      }).catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
    };
    const pick = (i) => { const r = rows[i]; if (!r) return; close(p); openOrder(r.id); };
    p.shade.addEventListener('input', () => { fresh = false; want = false; clearTimeout(timer); timer = setTimeout(run, 220); });
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); draw(); } });
    body.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) pick(Number(tr.getAttribute('data-k'))); });
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); draw(); return true; }
      if (e.key === 'Enter') { if (fresh) pick(at); else { want = true; clearTimeout(timer); run(); } return true; }
      return false;
    };
    draw(); run();
    p.q('#mfFq').focus();
  }
  function edit() {
    if (st.mode !== 'view') { say('افتح أمر محفوظ الأول («بحث»)', 'ag-err'); return; }
    if (st.source === 'pharmafly') { say('أمر التشغيل ده من فارما فلاي: للعرض بس', 'ag-err'); return; }
    st.mode = 'edit'; st.uuid = uuid(); st.dirty = false;
    drawAll(); needSoon();
    say('غيّر اللي محتاجه و«حفظ»: الحركة القديمة بترجع والجديدة بتتسجل («تعديل امر تصنيع»). دبل كليك على السطر يرجّعه للكتابة');
  }
  function save() {
    if (!editable() || st.busy) return;
    if (st.cur) { say('كمّل السطر اللي بتكتبه (Enter) أو امسحه [Del]', 'ag-err'); home(); return; }
    const h = head();
    if (!h.no.trim()) { say('اكتب رقم أمر التشغيل', 'ag-err'); $q('#mfNo').focus(); return; }
    if (!st.lines.length) { say('مفيش أصناف', 'ag-err'); home(); return; }
    const go = () => {
      st.busy = true; say('بيحفظ…');
      const mineNow = st;
      rpc('save_manufacture', { p: { client_uuid: st.uuid, id: st.mode === 'edit' ? st.id : null, no: h.no.trim(), day: h.day || null, memo: h.memo.trim() || null,
        lines: st.lines.map((l) => ({ item_id: l.item_id, packs: l.packs, memo: l.memo || null })) } }).then((r) => {
        if (st !== mineNow) return;
        st.busy = false; forget();
        if (!mine()) return;
        openOrder(r.id, (r.edited ? 'اتعدّل أمر التشغيل رقم ' : 'اتحفظ أمر التشغيل رقم ') + r.no + ': المكونات طلعت من المخزن، و' + r.lines + ' صنف دخل بتكلفة ' + n2(r.total_cost), 'ag-ok');
      }).catch((e) => { if (st === mineNow) { st.busy = false; if (e.message !== '401') say(e.message, 'ag-err'); } });
    };
    if (st.mode === 'edit') ask('حفظ التعديلات الجديدة؟', go, null, true); else go();
  }
  function exit() { guard(() => { forget(); ui.closeWindow(); }); }

  function bind() {
    const w = ui.win();
    w.addEventListener('click', (e) => {
      if (!mine()) return;
      const a = e.target.closest('[data-act]');
      if (a && !a.disabled) {
        const k = a.getAttribute('data-act');
        if (k === 'new') guard(() => fresh());
        else if (k === 'find') guard(openFind);
        else if (k === 'edit') edit();
        else if (k === 'save') save();
        else if (k === 'del') delLine();
        else if (k === 'exit') exit();
        else if (k === 'pick') openPick('');
        return;
      }
      const tr = e.target.closest('.sa-rows tr[data-i]');
      if (tr) { st.dsel = Number(tr.getAttribute('data-i')); w.querySelectorAll('.sa-rows tr[data-i]').forEach((x) => x.classList.toggle('on', x === tr)); }
    });
    w.addEventListener('dblclick', (e) => { const tr = mine() && e.target.closest('.sa-rows tr[data-i]'); if (tr) reopenLine(Number(tr.getAttribute('data-i'))); });
    w.addEventListener('input', (e) => { if (mine() && /^(mfNo|mfDay|mfMemo)$/.test(e.target.id) && editable()) { st.dirty = true; keep(); } });
  }
  function open(u) {
    ui = u;
    const role = (u.session && u.session.role) || '';
    if (!/^(owner|manager)$/.test(role)) {
      st = null;
      u.openWindow('تنفيذ أمر تصنيـــــع', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير</p><p>دورك (' + u.esc(u.roleName(role)) + ') مايفتحهاش.</p></div>', 'manufacture-denied');
      return;
    }
    st = { mode: 'new', id: null, source: 'ph', info: null, lines: [], dsel: -1, cur: null, need: null, pops: [], busy: false, dirty: false, uuid: uuid(), today: '', seq: 0, timer: 0 };
    u.openWindow('تنفيذ أمر تصنيـــــع', html(), 'manufacture');
    bind();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) { saved = null; }
    fresh().then(() => {
      if (!saved || !mine() || st.mode !== 'new' || !Array.isArray(saved.lines)) return;
      st.lines = saved.lines; st.dirty = true;
      if (saved.no) $q('#mfNo').value = saved.no;
      if (saved.day) $q('#mfDay').value = saved.day;
      $q('#mfMemo').value = saved.memo || '';
      keep(); drawLines(); needSoon();
      say('فيه أمر تشغيل لسه ماتحفظش (' + st.lines.length + ' صنف): «حفظ» يحفظه أو «جديد» يلغيه');
    });
  }
  window.AgzaScreens.manufacture = open;

  // الكيبورد (قبل مفاتيح البرنامج): الشبابيك الصغيرة، Enter في الجدول، F10 حفظ، Del حذف السطر، Esc بيسأل لو فيه شغل ماتحفظش
  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { stop(); top.esc(); return; }
      if (top.key && !e.ctrlKey && !e.altKey && top.key(e)) stop();
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'F10') { stop(); save(); return; }
    if (e.key === 'Escape') {
      if (st.cur) { stop(); st.cur = null; drawLines(); say(''); return; }
      if (st.dirty) { stop(); exit(); }
      return;
    }
    const t = e.target, inEntry = t && t.classList && t.classList.contains('aj-in');
    if (e.key === 'Delete' && editable() && (!inEntry || (t.getAttribute('data-step') === 'code' && !t.value))) { stop(); delLine(); return; }   // في خانة الكمية والبيان Del بيمسح حروف
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && inEntry && !st.cur && st.lines.length) {
      stop(); st.dsel = Math.max(0, Math.min(st.lines.length - 1, (st.dsel < 0 ? st.lines.length : st.dsel) + (e.key === 'ArrowDown' ? 1 : -1)));
      ui.win().querySelectorAll('.sa-rows tr[data-i]').forEach((x) => x.classList.toggle('on', Number(x.getAttribute('data-i')) === st.dsel));
      return;
    }
    if (e.key === 'Enter' && inEntry) { stop(); step(t); }
  }, true);
})();
