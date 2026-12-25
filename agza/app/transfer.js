/* أجزا (2026-12-08): «تحويل بضائع من مخزن الى آخر» (Shift+F12): نسخة من شاشة فارما فلاي.
   فوق «من» و«الى» (فاضيين لحد «جديد»؛ «جديد» ← المخزن المنقول منه ← المنقول اليه من غير الأول). السطور:
   «م | الكود* | اسم الصنف | سعر البيع | تاريخ الصلاحية | عبوة | وحدة | M». الكود أو الباركود ← Enter ← «اختيار تاريخ الصلاحية» من اللي
   عليه رصيد في المنقول منه (المنتهي كمان) ← العبوة ← الوحدة. M على السطر = ملاحظة على الصنف. «خيارات»: «تحميل الأصناف من فاتورة
   مشتريات معلوم رقمها» و«تحميل الأصناف التى يقل تاريخ صلاحيتها عن تاريخ معين». أول «خروج» بيلغي العملية (ويسأل عن الحفظ لو فيه
   سطور)، والتاني بيقفل. السطور بتفضل لو الشباك اتقفل (localStorage). للمالك والمدير والصيدلي. الدفتر: ph.transfer_item /
   transfer_from_invoice / transfer_expiring / save_transfer. «بيانات المخازن» ← «تحويل بضائع المخزن الى آخر» بيفتحها والمخزن مختار.
   2026-12-12: الشيل من النواقص زي فارما فلاي (RemoveFromReorder): للمالك، لما المنقول اليه مخزن الهالك السطور بتنزل متعلّمة «يتشال»
   (عمود «النواقص»)، وR على السطر = «الغاء حذف الصنف من تقرير النواقص» ودوسة تانية ترجّعه. الحفظ بيقول كام صنف اتشال.
   2026-12-18: زرار «رواكد» (للمالك) زي فارما فلاي: أصناف التحويل بالمباع في آخر 18 شهر وآخر بيع، مفيش حاجة متعلّمة من الأول، و«علّم اللي ما
   اتباعش خالص» بيعلّم بس، وبعد «نعم» المعلّم بس بيتشال من النواقص (ph.dead_items_check / dead_items_remove). حد «الراكد» مش معروف فمفيش تلقائي. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia;   // 🎤 وصور الأصناف (media.js)
  let ui = null;
  let st = null;      // { draft: {uuid, from, to, note, lines}, sel, cur, pops, busy, user, stores, last }

  // ------------------------------------------------------------------ أدوات
  const esc = (s) => ui.esc(s);
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const mmyy = (x) => (x ? x.slice(5, 7) + '/' + x.slice(0, 4) : '');
  const money = (n) => (n == null ? '' : Number(n).toFixed(2));
  const packs = (u, parts) => (parts > 1 ? Math.floor(u / parts) : Math.round(u * 100) / 100);
  const rest = (u, parts) => (parts > 1 ? Math.round((u % parts) * 100) / 100 : 0);
  const stock = (u, parts) => (u < 0 ? '-' : '') + packs(Math.abs(u), parts) + ' : ' + rest(Math.abs(u), parts);
  const uuid = () => {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const r = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
    r[6] = (r[6] & 15) | 64; r[8] = (r[8] & 63) | 128;
    const h = r.map((b) => (b + 256).toString(16).slice(1)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  const role = () => (ui && ui.session && ui.session.role) || '';
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'stocktransfer'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#trMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const store = (id) => (st.stores || []).filter((s) => s.id === id)[0] || null;
  const storeName = (id) => { const s = store(id); return s ? s.name : ''; };
  const lsKey = () => 'agza.transfer.' + st.user;
  const keep = () => { try { localStorage.setItem(lsKey(), JSON.stringify(st.draft)); } catch (e) { /* مفيش تخزين */ } };
  const fresh = () => ({ uuid: uuid(), from: null, to: null, note: '', lines: [] });
  // التحويل اتبعت والرد ضاع (sent = اللي اتبعت): الرقم بيفضل هو هو لحد ما الحفظ يرد، عشان الدوسة التانية ماتعملش تحويل تاني
  const renew = () => { if (!st.draft.sent) st.draft.uuid = uuid(); };
  function loadDraft() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(lsKey()) || 'null'); } catch (e) { d = null; }
    return d && d.uuid && Array.isArray(d.lines) ? d : fresh();
  }
  const started = () => !!(st.draft.from && st.draft.to);
  // الشيل من النواقص (فارما فلاي RemoveFromReorder): للمالك بس زي «شيل صنف من النواقص»؛ المنقول اليه مخزن الهالك = السطور متعلّمة من الأول
  const owner = () => role() === 'owner';
  const toWaste = () => !!(st.draft.to && (store(st.draft.to) || {}).expired);
  const autoDrop = () => owner() && toWaste();
  const dropCol = () => started() && owner() && (toWaste() || st.draft.lines.some((l) => l.drop));
  const dropN = () => st.draft.lines.filter((l) => l.drop).length;
  const dropSay = () => { const n = dropN(); return n ? ' — و' + (n === 1 ? 'صنف واحد هيتشال' : n + ' أصناف هيتشالوا') + ' من تقرير النواقص (R على السطر تلغي)' : ''; };

  // ------------------------------------------------------------------ الشاشة
  function html() {
    const side = (k, label) => '<label class="sa-f tr-store"><span>' + label + '</span><span class="tr-pick"><output data-s="' + k + '" dir="auto"></output>' +
      '<button type="button" class="it-btn it-soft" data-act="pick-' + k + '" aria-label="اختار المخزن ' + label + '">..</button></span></label>';
    return '<div class="sa tr">' +
      '<div class="tr-top">' + side('from', 'من') + side('to', 'الى') +
        '<button type="button" class="it-btn it-soft tr-opts" data-act="opts">خيارات ▾</button></div>' +
      '<div class="sa-grid aj-grid tr-grid"><table><thead><tr></tr></thead>' +
        '<tbody class="sa-rows"></tbody></table></div>' +
      '<div class="tr-notes"><label class="sa-f"><span>ملاحظات</span><span class="mic-row"><input id="trNote" type="text" dir="auto" maxlength="300" autocomplete="off">' +
        M.mic('#trNote', 'قول الملاحظة') + '</span></label><span class="ag-muted">لعمل ملاحظات على صنف - <kbd>M</kbd>' +
        (owner() ? '<br>الغاء حذف الصنف من تقرير النواقص - <kbd>R</kbd>' : '') + '</span></div>' +
      '<p id="trMsg" class="sa-msg" role="status"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn" data-act="exit">خروج</button><button type="button" class="it-btn" data-act="new">جديد</button>' +
        '<button type="button" class="it-btn" data-act="print">طباعة</button>' +
        (owner() ? '<button type="button" class="it-btn" data-act="dead">رواكد</button>' : '') + '<span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="del">حذف السطر <kbd>[Del]</kbd></button>' +
        '<button type="button" class="it-btn" data-act="save" hidden>حفظ</button></div>' +
      '<div class="tr-sheet"></div><div class="sa-pops"></div></div>';
  }
  const cells = (v) => v.map((c, i) => '<td' + (i === 1 || i === 3 || i === 4 || i === 5 || i === 6 ? ' dir="ltr"' : ' dir="auto"') + ' data-c="' + i + '">' + c + '</td>').join('');
  const expText = (x) => (x ? mmyy(x) : 'من غير تاريخ');
  const dropCell = (l) => (l.drop ? '<b class="tr-drop-on">يتشال</b>' : '');
  function render() {
    const body = $q('.sa-rows');
    if (!body) return;
    const d = st.draft;
    const dc = dropCol();
    const head = $q('.tr-grid thead tr');
    if (head) head.innerHTML = '<th class="aj-n">م</th><th class="aj-code">الكود*</th><th>اسم الصنف</th><th class="aj-p">سعر البيع</th><th class="aj-x">الصلاحية</th>' +
      '<th class="aj-q">عبوة</th><th class="aj-q">وحدة</th><th class="tr-m">M</th>' + (dc ? '<th class="tr-drop" title="الغاء حذف الصنف من تقرير النواقص - R">النواقص</th>' : '');
    const set = (k, v) => { const e = $q('[data-s="' + k + '"]'); if (e) e.textContent = v; };
    set('from', storeName(d.from));
    set('to', storeName(d.to));
    const note = $q('#trNote');
    if (note && document.activeElement !== note) note.value = d.note || '';
    if (note) note.disabled = !started();
    const rows = d.lines.map((l, i) => '<tr data-i="' + i + '"' + (i === st.sel ? ' class="on"' : '') + '>' +
      cells([i + 1, l.item_id, M.pic(l.item_id) + esc(l.name), money(l.price), expText(l.expiry), packs(l.units, l.parts), rest(l.units, l.parts) || '', esc(l.memo || '')].concat(dc ? [dropCell(l)] : [])) + '</tr>');
    let entry = '';
    if (started()) {
      const c = st.cur, n = d.lines.length + 1;
      if (!c || !c.step) {
        entry = cells([n, '<input class="aj-in" data-step="code" autocomplete="off" inputmode="numeric" dir="ltr" aria-label="كود الصنف" value="' + esc(c ? c.item.id : '') + '">',
          c ? M.pic(c.item.id) + esc(c.item.name_en) : '<button type="button" class="it-btn it-soft aj-say" data-say="item">🎤 قول اسم الصنف</button>', '', '', '', '', '']);
      } else {
        const parts = c.item.pack_parts;
        const box = (step, value, label) => (c.step === step ? '<input class="aj-in" data-step="' + step + '" autocomplete="off" inputmode="numeric" dir="ltr" aria-label="' + label + '" value="' + esc(value) + '">' : esc(value));
        entry = cells([n, c.item.id, M.pic(c.item.id) + esc(c.item.name_en), money(c.item.price), expText(c.expiry), box('qty', c.qty == null ? '' : c.qty, 'عبوة'),
          parts > 1 ? box('parts', c.parts == null ? '' : c.parts, 'وحدة') : '', 'الموجود: ' + stock(c.have, parts)]);
      }
      entry = '<tr class="sa-entry">' + entry + (dc ? '<td data-c="8"></td>' : '') + '</tr>';
    }
    body.innerHTML = rows.join('') + entry || '<tr><td colspan="' + (dc ? 9 : 8) + '" class="sc-empty">اضغط «جديد» واختار المخزن المنقول منه والمنقول اليه</td></tr>';
    const save = $q('[data-act="save"]');
    if (save) save.hidden = !d.lines.length;
    home();
  }
  function home() {
    if (!mine() || st.pops.length) return;
    const e = $q('.aj-in');
    if (e) { e.focus(); e.select(); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  function reset(msg, kind) { st.cur = null; render(); say(msg || '', kind); }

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
  // قايمة اختيار بالأسهم وEnter والدوسة (والأرقام لو مفيش عناوين)
  function picker(name, title, head, rows, pick, cancel, acts) {
    const p = popup(name, title, '<div class="sa-list aj-pick"><table' + (head ? ' dir="ltr"' : '') + '>' + (head ? '<thead><tr>' + head.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead>' : '') +
      '<tbody>' + rows.map((r, i) => '<tr data-r="' + i + '" tabindex="-1">' + r.map((c) => '<td dir="auto">' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' +
      (acts ? '<div class="sa-acts"><button type="button" class="it-btn" data-take>اختيار</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>' : ''));
    let at = 0;
    const mark = () => { const trs = p.shade.querySelectorAll('tbody tr'); trs.forEach((tr, i) => tr.classList.toggle('on', i === at)); if (trs[at]) trs[at].focus(); };
    const take = (i) => { close(p); pick(i); };
    p.esc = () => { close(p); if (cancel) cancel(); };
    p.shade.querySelector('tbody').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-r]'); if (tr) { at = Number(tr.getAttribute('data-r')); if (acts) mark(); else take(at); } });
    p.shade.querySelector('tbody').addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-r]'); if (tr) take(Number(tr.getAttribute('data-r'))); });
    if (acts) p.q('[data-take]').onclick = () => take(at);
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); mark(); return true; }
      if (e.key === 'Enter') { take(at); return true; }
      const d = Number(ascii(e.key));
      if (!head && e.key.length === 1 && d >= 1 && d <= rows.length) { take(d - 1); return true; }
      return false;
    };
    mark();
    return p;
  }

  // ------------------------------------------------------------------ المخازن
  // شباك «اسم المخزن | ID» + اختيار / خروج زي فارما فلاي
  function pickStore(which, then) {
    const skip = which === 'to' ? st.draft.from : null;
    const list = (st.stores || []).filter((s) => s.id !== skip);
    if (!list.length) { say('مفيش مخازن تانية', 'ag-err'); return; }
    picker('store', which === 'from' ? 'المخزن المنقول منه' : 'المخزن المنقول اليه', ['اسم المخزن', 'ID'],
      list.map((s) => [esc(s.name) + (s.expired ? ' <small>منتهى الصلاحية</small>' : ''), s.no]), (i) => {
        st.draft[which] = list[i].id;
        if (which === 'from' && st.draft.to === list[i].id) st.draft.to = null;
        keep();
        render();
        if (then) then();
      }, () => render(), true);
  }
  // then: بعد ما المخزنين يتختاروا (من «بيانات المخازن»: كل المحتويات تنزل سطور)
  function startNew(from, then) {
    st.draft = fresh();
    st.sel = -1;
    st.cur = null;
    if (from) st.draft.from = from;
    keep();
    render();
    say('');
    const toStep = () => pickStore('to', () => { if (!started()) return; if (then) then(); else reset('اكتب كود الصنف أو اسمه، وEnter'); });
    if (from) toStep(); else pickStore('from', toStep);
  }
  function askNew() {
    if (!st.stores) { st.early = true; if (st.getStores) st.getStores(); return; }   // «جديد» قبل ما المخازن توصل: بيتنفذ أول ما توصل، ولو طلبها فشل بيتطلب تاني
    if (st.draft.lines.length) { ask('الغاء التحويل الحالي وعدم حفظه؟', () => startNew(null)); return; }
    startNew(null);
  }
  function changeStore(which) {
    if (st.draft.lines.length) { say('امسح السطور الأول وبعدين غيّر المخزن', 'ag-err'); return; }
    if (which === 'to' && !st.draft.from) { pickStore('from', () => pickStore('to', () => reset(''))); return; }
    pickStore(which, () => { if (which === 'from' && !st.draft.to) pickStore('to', () => reset('')); else reset(''); });
  }

  // 🎤 «قول اسم الصنف»: البحث بالاسم، واللي يختاره يدخل زي ما اتكتب كوده
  function openFind(q0) {
    const p = popup('find', 'بحث عن صنف', '<div class="sa-line"><label for="trQ">الاسم</label><input id="trQ" type="text" dir="auto" autocomplete="off" spellcheck="false">' +
      M.mic('#trQ', 'قول اسم الصنف') + '</div><div class="sa-list aj-pick"><table><tbody></tbody></table></div>');
    p.typing = true;
    let list = [], at = 0, seq = 0, timer = 0, fresh = true, want = false;   // fresh: القايمة دي بتاعة المكتوب. want: Enter اتداس قبل النتيجة
    const input = p.q('#trQ'), body = p.q('tbody');
    const draw = () => {
      body.innerHTML = list.slice(0, 60).map((r, i) => '<tr data-k="' + i + '"' + (i === at ? ' class="on"' : '') + '><td dir="ltr">' + esc(r.id) + '</td><td dir="auto">' + M.pic(r.id) + esc(r.name_en) +
        '</td><td dir="ltr">' + money(r.public_price) + '</td></tr>').join('') +
        (list.length > 60 ? '<tr class="sa-more"><td colspan="9" class="ag-muted">فيه أصناف تانية: اكتب حروف أكتر من الاسم</td></tr>' : '') ||
        (fresh && input.value.trim() ? '<tr><td colspan="9" class="sc-empty">مفيش صنف بالاسم ده</td></tr>' : '');   // طلبنا 61 عشان نعرف إن فيه أكتر
      const on = body.querySelector('tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const take = (i) => { const r = list[i]; if (!r) return; close(p); code(String(r.id)); };
    const run = () => {
      const q = ascii(input.value).trim(), my = ++seq; fresh = false;
      const words = q.split(/[\s,()*"\\%_]+/).filter(Boolean).slice(0, 6);
      if (!words.length) { list = []; fresh = true; want = false; draw(); return; }
      const cols = 'id,name_en,name_ar,public_price,onhand_units';
      const conds = words.map((t) => 'or(name_en.ilike.*' + t + '*,name_ar.ilike.*' + t + '*)');
      ui.call('/v_item_list?select=' + cols + '&active=eq.true&and=' + encodeURIComponent('(' + conds.join(',') + ')') + '&order=name_en.asc&limit=61')
        .then((rows) => M.soundItems(ui, q, cols, rows))
        .then((rows) => { if (my === seq && st.pops.indexOf(p) >= 0) { list = rows || []; at = 0; fresh = true; draw(); if (want) { want = false; if (list.length === 1 && !list.bySound) take(0); } } })
        .catch((e) => { if (e.message !== '401') say(e.message, 'ag-err'); });
    };
    input.addEventListener('input', () => { fresh = false; want = false; clearTimeout(timer); timer = setTimeout(run, 200); });
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = Math.max(0, Math.min(Math.min(list.length, 60) - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); draw(); return true; }
      if (e.key === 'Enter') { if (fresh) take(at); else { want = true; clearTimeout(timer); run(); } return true; }
      return false;
    };
    input.value = q0 || '';
    input.focus();
    if (q0) run();
    return p;
  }

  // ------------------------------------------------------------------ السطر
  // اللي اتحجز في سطور فوق من نفس الصنف والصلاحية
  const waiting = (id, expiry) => st.draft.lines.filter((l) => l.item_id === id && (l.expiry || null) === (expiry || null)).reduce((s, l) => s + l.units, 0);
  function code(text) {
    const q = ascii(text).trim();
    if (!q || st.busy || !started()) return;
    st.busy = true;
    say('');
    rpc('transfer_item', { q, p_from: st.draft.from }).then((it) => {
      st.busy = false;
      if (!mine()) return;
      if (!it) { if (/^\d+$/.test(q)) { say('مفيش صنف بالكود أو الباركود ده', 'ag-err'); home(); } else openFind(q); return; }   // اسم مش كود: يتدوّر عليه
      if (!it.track_stock) { say('«' + it.name_en + '» مالوش رصيد في المخزن', 'ag-err'); home(); return; }
      const parts = it.pack_parts;
      const have = it.batches.map((b) => ({ expiry: b.expiry || null, qty: Number(b.qty) - waiting(it.id, b.expiry) })).filter((b) => b.qty > 0);
      if (!have.length) { st.cur = { item: it }; render(); say('«' + it.name_en + '» مفيش رصيد في ' + storeName(st.draft.from), 'ag-err'); return; }
      const take = (b) => { st.cur = { item: it, step: 'qty', expiry: b.expiry, have: b.qty }; render(); };
      if (have.length === 1) { take(have[0]); return; }
      st.cur = { item: it };
      render();
      picker('expiry', 'اختيار تاريخ الصلاحية', ['Expiry Date', 'Packs', 'Units'], have.map((b) => [expText(b.expiry), packs(b.qty, parts), rest(b.qty, parts)]),
        (i) => take(have[i]), () => reset(''));
    }).catch((e) => { st.busy = false; if (e.message !== '401') say(e.message, 'ag-err'); });
  }
  const whole = (s) => { const t = ascii(s).trim(); return t === '' ? 0 : /^\d{1,6}$/.test(t) ? Number(t) : -1; };
  function enter(step, text) {
    const c = st.cur;
    if (step === 'code') { code(text); return; }
    const parts = c.item.pack_parts;
    const n = whole(text);
    if (step === 'qty') {
      if (n < 0) { say('العبوة رقم صحيح', 'ag-err'); home(); return; }
      c.qty = n; say('');
      if (parts > 1) { c.step = 'parts'; render(); return; }
    } else {
      if (n < 0 || n >= parts) { say('الوحدة أقل من ' + parts, 'ag-err'); home(); return; }
      c.parts = n; say('');
    }
    const u = (c.qty || 0) * (parts > 1 ? parts : 1) + (c.parts || 0);
    if (u <= 0) { c.step = 'qty'; render(); say('اكتب الكمية', 'ag-err'); return; }
    if (u > c.have) { c.step = 'qty'; c.parts = null; render(); say('الكمية المدخلة اكبر من الكمية الموجودة ولها نفس تاريخ الصلاحية', 'ag-err'); return; }
    push({ item_id: c.item.id, name: c.item.name_en, price: c.item.price, parts, expiry: c.expiry, units: u, memo: '', drop: autoDrop() });
    reset('');
  }
  function push(line) {
    st.draft.lines.push(line);
    st.sel = st.draft.lines.length - 1;
    renew();
    keep();
  }
  function removeLine() {
    if (st.sel < 0 || st.sel >= st.draft.lines.length) { say('اختار السطر الأول', 'ag-err'); return; }
    st.draft.lines.splice(st.sel, 1);
    renew();
    st.sel = Math.min(st.sel, st.draft.lines.length - 1);
    keep();
    reset('');
  }
  // M: ملاحظة على الصنف اللي عليه العلامة
  function memo() {
    const l = st.draft.lines[st.sel];
    if (!l) { say('اختار السطر الأول (بالأسهم) وبعدين M', 'ag-err'); return; }
    const p = popup('memo', 'ملاحظة على صنف', '<p class="ag-muted" dir="ltr">' + esc(l.name) + '</p><div class="mic-row"><label class="sa-f"><span>الملاحظة</span>' +
      '<input data-memo type="text" dir="auto" maxlength="200" autocomplete="off" value="' + esc(l.memo || '') + '"></label>' + M.mic('.sa-pop input[data-memo]', 'قول الملاحظة') + '</div>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-ok>حفظ</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    p.typing = true;
    const box = p.q('[data-memo]');
    const ok = () => { l.memo = box.value.trim().slice(0, 200); renew(); keep(); close(p); render(); };
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => (e.key === 'Enter' ? (ok(), true) : false);
    box.focus(); box.select();
  }
  // R: «الغاء حذف الصنف من تقرير النواقص» على السطر اللي عليه العلامة، ودوسة تانية ترجّع الحذف (اختياري زي فارما فلاي)
  function toggleDrop() {
    if (!owner()) { say('شيل صنف من النواقص للمالك بس', 'ag-err'); return; }
    const l = st.draft.lines[st.sel];
    if (!l) { say('اختار السطر الأول (بالأسهم) وبعدين R', 'ag-err'); return; }
    l.drop = !l.drop;
    renew();
    keep();
    render();
    say('«' + l.name + '» ' + (l.drop ? 'هيتشال من تقرير النواقص بعد الحفظ' : 'مش هيتشال من تقرير النواقص'), l.drop ? '' : 'ag-ok');
  }

  // ------------------------------------------------------------------ «خيارات»
  function options() {
    if (!started()) { say('اضغط «جديد» الأول', 'ag-err'); return; }
    picker('opts', 'خيارات', null, [['تحميل الأصناف من فاتورة مشتريات معلوم رقمها'], ['تحميل الأصناف التى يقل تاريخ صلاحيتها عن تاريخ معين']],
      (i) => (i === 0 ? fromInvoice() : expiring()), null);
  }
  // سطور جاية من فاتورة أو تاريخ: لحد الموجود في المنقول منه، واللي مالوش رصيد بيتساب
  function addLoaded(lines, label) {
    let added = 0, cut = 0, none = 0;
    (lines || []).forEach((r) => {
      const have = Number(r.have) - waiting(r.item_id, r.expiry);
      const units = Math.min(Number(r.units), have);
      if (units <= 0) { none++; return; }
      if (units < Number(r.units)) cut++;
      st.draft.lines.push({ item_id: r.item_id, name: r.name_en, price: r.price, parts: r.pack_parts, expiry: r.expiry || null, units, memo: '', drop: autoDrop() });
      added++;
    });
    renew();
    st.sel = st.draft.lines.length - 1;
    keep();
    reset(label + ': اتحمّل ' + added + ' سطر' + (cut ? '، و' + cut + ' سطر على قد الموجود' : '') + (none ? '، و' + none + ' سطر مالهوش رصيد في ' + storeName(st.draft.from) : ''), added ? 'ag-ok' : 'ag-err');
  }
  function fromInvoice() {
    const p = popup('inv', 'تحميل الأصناف من فاتورة مشتريات معلوم رقمها', '<label class="sa-f"><span>رقم الفاتورة</span><input data-no type="text" dir="ltr" autocomplete="off" inputmode="numeric"></label>' +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>اختيار</button><button type="button" class="it-btn it-soft" data-close>الغاء</button></div>');
    p.typing = true;
    const box = p.q('[data-no]');
    const ok = () => {
      if (st.busy) return;
      st.busy = true;
      rpc('transfer_from_invoice', { p_no: ascii(box.value).trim(), p_from: st.draft.from }).then((r) => {
        st.busy = false;
        close(p);
        const where = r.location_id && r.location_id !== st.draft.from ? ' (الفاتورة كانت على ' + r.location + ')' : '';
        const before = st.draft.lines.length;
        addLoaded(r.lines, 'فاتورة ' + r.no + (r.supplier ? ' ' + r.supplier : '') + where);
        // زي فارما فلاي: الملاحظات بتقول التحويل اتحمّل من أنهي فاتورة
        const said = 'تم تحميل بيانات هذا التحويل من فاتورة مشتريات رقم ' + r.no;
        if (st.draft.lines.length > before && st.draft.note.indexOf(said) < 0) {
          st.draft.note = ((st.draft.note ? st.draft.note + ' · ' : '') + said).slice(0, 300);
          const box = $q('#trNote'); if (box) box.value = st.draft.note;
          keep();
        }
      }).catch((e) => { st.busy = false; p.q('.sa-err').textContent = e.message; });
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => (e.key === 'Enter' ? (ok(), true) : false);
    box.focus();
  }
  // «بيانات المخازن» ← «تحويل بضائع المخزن الى آخر» زي فارما فلاي: كل أصناف المخزن بصلاحياتها بتنزل سطور
  function loadAll() {
    if (st.busy || !started()) return;
    st.busy = true;
    say('بجيب محتويات ' + storeName(st.draft.from) + '…');
    rpc('transfer_store_all', { p_from: st.draft.from }).then((rows) => {
      st.busy = false;
      if (!mine()) return;
      if (!(rows || []).length) { reset('مفيش رصيد في ' + storeName(st.draft.from), 'ag-err'); return; }
      addLoaded(rows, 'كل محتويات ' + storeName(st.draft.from));
    }).catch((e) => { st.busy = false; if (e.message !== '401') say(e.message, 'ag-err'); });
  }
  function expiring() {
    const d = new Date(), pad = (n) => (n < 10 ? '0' : '') + n;
    const today = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const p = popup('exp', 'تحميل الأصناف التى يقل تاريخ صلاحيتها عن تاريخ معين', '<label class="sa-f"><span>تاريخ الصلاحية أقل من</span><input data-d type="date" value="' + today + '"></label>' +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>اختيار</button><button type="button" class="it-btn it-soft" data-close>الغاء</button></div>');
    p.typing = true;
    const box = p.q('[data-d]');
    const ok = () => {
      if (st.busy || !box.value) return;
      st.busy = true;
      rpc('transfer_expiring', { p_from: st.draft.from, p_before: box.value }).then((rows) => {
        st.busy = false;
        close(p);
        addLoaded(rows, 'صلاحيته قبل ' + box.value);
      }).catch((e) => { st.busy = false; p.q('.sa-err').textContent = e.message; });
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => (e.key === 'Enter' ? (ok(), true) : false);
    box.focus();
  }

  // ------------------------------------------------------------------ «رواكد» (فارما فلاي): أصناف التحويل بمبيعات آخر 18 شهر
  // الحد اللي فارما فلاي بيسمّي بيه الصنف «راكد» مش معروف: مفيش حاجة متعلّمة من الأول ولا بتتشال لوحدها
  const dmy = (d) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '');
  const howMany = (n) => (n === 1 ? 'صنف واحد' : n === 2 ? 'صنفين' : n + (n <= 10 ? ' أصناف' : ' صنف'));
  function dead() {
    if (st.busy) return;
    if (!st.draft.lines.length) { say('حط أصناف في التحويل الأول', 'ag-err'); home(); return; }
    const names = new Map();   // الصنف اللي في كذا سطر مرة واحدة، بترتيب السطور
    st.draft.lines.forEach((l) => { if (!names.has(l.item_id)) names.set(l.item_id, l.name); });
    st.busy = true;
    say('بشوف المبيعات…');
    const mineNow = st;
    rpc('dead_items_check', { p: { ids: Array.from(names.keys()) } }).then((r) => {
      mineNow.busy = false;
      if (st !== mineNow || !mine()) return;
      say('');
      const by = new Map((r.rows || []).map((x) => [Number(x.item_id), x]));
      deadList(r.since, Array.from(names, ([id, name]) => Object.assign({ id, name }, by.get(id))).filter((x) => by.has(x.id)));
    }).catch((e) => { mineNow.busy = false; if (e.message !== '401' && st === mineNow && mine()) { say(e.message, 'ag-err'); home(); } });
  }
  function deadList(since, rows) {
    const sold = (x) => { const u = Number(x.sold), left = rest(u, x.parts); return packs(u, x.parts) + (left ? ' : ' + left : ''); };
    const p = popup('dead', 'رواكد: أصناف مايتطلبوش تاني', '<p class="tr-dead-note">المباع من ' + dmy(since) + ' (آخر 18 شهر). علّم اللي مايتطلبش تاني: المعلّم بس هيتشال من النواقص.</p>' +
      '<div class="sa-list tr-dead"><table><thead><tr><th></th><th>اسم الصنف</th><th>المباع</th><th>آخر بيع</th><th>النواقص</th></tr></thead><tbody>' +
      rows.map((x, i) => '<tr data-k="' + i + '" tabindex="-1"' + (x.listed ? '' : ' class="tr-off"') + '>' +
        '<td><input type="checkbox" tabindex="-1" aria-label="علّم ' + esc(x.name) + '"' + (x.listed ? '' : ' disabled') + '></td>' +
        '<td dir="auto">' + M.pic(x.id) + esc(x.name) + '</td><td dir="ltr">' + sold(x) + '</td><td dir="ltr">' + (x.last_sale ? dmy(x.last_sale) : 'مفيش') + '</td>' +
        '<td dir="rtl">' + (x.listed ? 'في النواقص' : 'مش في النواقص') + '</td></tr>').join('') + '</tbody></table></div>' +
      '<p class="sa-count" role="status"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn it-soft" data-zero>علّم اللي ما اتباعش خالص</button>' +
      '<button type="button" class="it-btn" data-take>شيل المعلّم من النواقص</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const body = p.q('tbody'), count = p.q('.sa-count'), boxes = Array.from(p.shade.querySelectorAll('tbody input'));
    let at = 0;
    const note = (t, kind) => { count.textContent = t; count.className = 'sa-count' + (kind ? ' ' + kind : ''); };
    const tally = () => note(rows.some((x) => x.listed) ? 'متعلّم: ' + boxes.filter((b) => b.checked).length + ' من ' + rows.length : 'مفيش صنف هنا في النواقص أصلا');
    const mark = () => { Array.prototype.forEach.call(body.children, (tr, i) => tr.classList.toggle('on', i === at)); const tr = body.children[at]; if (tr) tr.focus(); };
    const toggle = (i) => { const b = boxes[i]; if (b && !b.disabled) { b.checked = !b.checked; tally(); } };
    const take = () => {
      const ids = rows.filter((x, i) => boxes[i].checked).map((x) => x.id);
      if (!ids.length) { note('علّم صنف واحد على الأقل', 'ag-err'); mark(); return; }
      ask('تشيل ' + howMany(ids.length) + ' من النواقص؟', () => deadRemove(p, ids, note), mark, true);
    };
    body.addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-k]');
      if (!tr) return;
      at = Number(tr.getAttribute('data-k'));
      if (e.target.tagName === 'INPUT') tally(); else toggle(at);
      mark();
    });
    p.q('[data-zero]').onclick = () => {
      let n = 0;
      rows.forEach((x, i) => { if (x.listed && !(Number(x.sold) > 0)) { boxes[i].checked = true; n++; } });
      tally();
      if (!n) note('مفيش صنف في النواقص ما اتباعش خالص');
      mark();
    };
    p.q('[data-take]').onclick = take;
    p.key = (e) => {
      const a = document.activeElement, btn = a && a.tagName === 'BUTTON' && p.shade.contains(a) ? a : null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at = Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); mark(); return true; }
      if (e.key === ' ') { if (btn) btn.click(); else toggle(at); return true; }
      if (e.key === 'Enter') { if (btn) btn.click(); else take(); return true; }
      return false;
    };
    tally();
    mark();
  }
  function deadRemove(p, ids, note) {
    if (st.busy) return;
    st.busy = true;
    const mineNow = st;
    rpc('dead_items_remove', { p: { ids } }).then((r) => {
      mineNow.busy = false;
      if (st !== mineNow || !mine()) return;
      close(p);
      say(r.n ? 'اتشال من النواقص ' + howMany(r.n) + ' (بيرجع بإيدك لو اتطلب)' : 'مفيش حاجة اتشالت: مش في النواقص', r.n ? 'ag-ok' : '');
    }).catch((e) => { mineNow.busy = false; if (e.message !== '401' && st === mineNow && mine()) note(e.message, 'ag-err'); });
  }

  // ------------------------------------------------------------------ الحفظ والطباعة والخروج
  // سطر لسه بيتكتب (الكمية أو الصلاحية): الحفظ كان بيعدّي من غيره ومحدش ياخد باله
  const half = () => { if (!st.cur || !st.cur.step) return false; say('كمّل السطر اللي بتكتبه (Enter)، أو امسحه بـEsc', 'ag-err'); home(); return true; };
  function save(after) {
    if (st.busy || !st.draft.lines.length || half()) return;
    st.busy = true;
    say('بيتحفظ…');
    const d = st.draft;
    const p = { client_uuid: d.uuid, from: d.from, to: d.to, note: d.note || '',
      lines: d.lines.map((l) => Object.assign({ item_id: l.item_id, expiry: l.expiry || null, units: l.units, memo: l.memo || '' }, l.drop ? { drop: true } : {})) };
    const sig = JSON.stringify([p.from, p.to, p.note, p.lines]);
    rpc('save_transfer', { p }).then((r) => {
      st.busy = false;
      const late = !!(r.repeat && d.sent && d.sent !== sig);   // اتعدّل بعد ما اتبعت: المتحفظ هو الأولاني
      st.last = { no: r.no, from: d.from, to: d.to, note: d.note, lines: d.lines, at: new Date() };
      st.draft = fresh();
      st.sel = -1;
      keep();
      if (!mine()) return;
      reset('اتحفظ التحويل ' + r.no + ' (' + r.lines + ' سطر)' + (r.repeat ? ' (كان متحفظ قبل كده)' : '') +
        (r.dropped ? '، واتشال من تقرير النواقص ' + (r.dropped === 1 ? 'صنف واحد' : r.dropped + ' أصناف') + ' (بيرجع بإيدك لو اتطلب)' : '') +
        (late ? ' — التعديل اللي بعد ما اتبعت ماتحفظش: اعمله تحويل جديد' : ''), late ? 'ag-err' : 'ag-ok');
      // زي فارما فلاي: «ارسال الأصناف الى حقيبة اللواصق؟» (العلب، والأجزاء الفاضلة علبة) ← شباك «طباعة لواصق»
      const L = window.AgzaLabels;
      if (L && !r.repeat) {
        L.afterSave(ui, { question: 'ارسال الأصناف الى حقيبة اللواصق؟', src: 'تحويل بضائع ' + r.no,
          lines: d.lines.map((l) => ({ item_id: l.item_id, expiry: l.expiry ? String(l.expiry).slice(0, 7) : null, packs: Math.ceil(Number(l.units) / Math.max(1, Number(l.parts) || 1)) })) },
        () => { if (!mine()) return; home(); if (after) after(); });
      } else if (after) after();
    }).catch((e) => {
      st.busy = false;
      if (/^الدفتر مش بيرد|^الدفتر رد بـ 5\d\d/.test(e.message || '')) { if (!d.sent) d.sent = sig; keep(); if (mine()) { say('التحويل اتبعت للدفتر ومارجعش رد: دوس حفظ تاني من غير ما تغيّر حاجة', 'ag-err'); home(); } return; }
      if (e.message !== '401' && mine()) { say('ماتحفظش: ' + e.message, 'ag-err'); home(); }
    });
  }
  // زرار «حفظ» زي فارما فلاي: «هل تريد اتمام عملية الحفظ» الأول («نعم» عليها المؤشر)
  function askSave() {
    if (st.busy) return;
    if (!st.draft.lines.length) { say('مفيش أصناف', 'ag-err'); return; }
    ask('هل تريد اتمام عملية الحفظ' + dropSay(), () => save(), null, true);
  }
  // «طباعة»: التحويل اللي على الشاشة، والشاشة فاضية = «اختار العملية المراد طباعتها» من المحفوظ زي فارما فلاي
  function print() {
    if (st.draft.lines.length) { printDoc({ no: '', from: st.draft.from, to: st.draft.to, note: st.draft.note, lines: st.draft.lines, at: new Date() }); return; }
    pickPrint();
  }
  function printDoc(d) {
    const sheet = $q('.tr-sheet');
    const dc = d.lines.some((l) => l.drop);
    sheet.innerHTML = '<h2>تحويل بضائع من ' + esc(d.fromName || storeName(d.from)) + ' الى ' + esc(d.toName || storeName(d.to)) + '</h2>' +
      '<p>' + (d.no ? 'رقم ' + esc(d.no) + ' — ' : 'لسه ماتحفظش — ') + esc(ui.when(d.at)) + '</p>' +
      '<table><thead><tr><th>م</th><th>الكود</th><th>اسم الصنف</th><th>سعر البيع</th><th>الصلاحية</th><th>عبوة</th><th>وحدة</th><th>ملاحظات</th>' +
        (dc ? '<th>النواقص</th>' : '') + '</tr></thead><tbody>' +
      d.lines.map((l, i) => '<tr><td>' + (i + 1) + '</td><td dir="ltr">' + l.item_id + '</td><td dir="ltr">' + esc(l.name) + '</td><td dir="ltr">' + money(l.price) + '</td><td dir="ltr">' +
        expText(l.expiry) + '</td><td>' + packs(l.units, l.parts) + '</td><td>' + (rest(l.units, l.parts) || '') + '</td><td>' + esc(l.memo || '') + '</td>' +
        (dc ? '<td>' + (l.drop ? (d.no ? 'اتشال' : 'يتشال') : '') + '</td>' : '') + '</tr>').join('') + '</tbody></table>' +
      (d.note ? '<p>ملاحظات: ' + esc(d.note) + '</p>' : '');
    document.body.classList.add('cd-printing');
    sheet.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); sheet.classList.remove('cd-print'); }
  }
  function pickPrint() {
    let list = [], at = 0, seq = 0;
    const p = popup('prn', 'اختار العملية المراد طباعتها', '<label class="sa-f"><span>الرقم أو الملاحظات</span><input data-q type="text" dir="auto" autocomplete="off" spellcheck="false"></label>' +
      '<p class="sa-count"></p><div class="sa-list"><table><thead><tr><th>الرقم</th><th>التاريخ</th><th>من</th><th>الى</th><th>سطور</th><th>ملاحظات</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="sa-foot"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    p.typing = true;
    const box = p.q('[data-q]'), body = p.q('tbody'), count = p.q('.sa-count');
    let lastQ = null;
    const mark = () => { Array.prototype.forEach.call(body.children, (tr, i) => tr.classList.toggle('on', i === at)); const on = body.children[at]; if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); };
    const run = () => {
      const q = box.value.trim(), my = ++seq;
      lastQ = q;
      count.textContent = 'بيدوّر…';
      rpc('transfer_list', { p_q: q || null }).then((rows) => {
        if (my !== seq || st.pops.indexOf(p) < 0) return;
        list = rows || []; at = 0;
        count.textContent = list.length ? 'عدد التحويلات: ' + list.length : 'مفيش تحويلات محفوظة' + (q ? ' بـ«' + q + '»' : '');
        body.innerHTML = list.map((x, i) => '<tr data-k="' + i + '"><td dir="ltr">' + esc(x.no || '') + '</td><td dir="ltr">' + esc(ui.when(x.at)) + '</td><td>' + esc(x.from) + '</td><td>' + esc(x.to) + '</td>' +
          '<td dir="ltr">' + esc(x.lines) + '</td><td dir="auto">' + esc(x.note || '') + '</td></tr>').join('');
        mark();
      }).catch((e) => { if (my === seq) { count.textContent = e.message; count.classList.add('ag-err'); } });
    };
    const take = (i) => {
      const r = list[i];
      if (!r || st.busy) return;
      st.busy = true;
      rpc('transfer_view', { p_id: r.id }).then((v) => {
        st.busy = false;
        if (st.pops.indexOf(p) < 0) return;
        close(p);
        printDoc({ no: v.no, from: v.from, to: v.to, fromName: v.from_name, toName: v.to_name, note: v.note, at: v.at,
          lines: (v.lines || []).map((l) => ({ item_id: l.item_id, name: l.name, price: l.price, parts: Math.max(1, Number(l.parts) || 1), expiry: l.expiry, units: Number(l.units), memo: l.memo, drop: !!l.drop })) });
      }).catch((e) => { st.busy = false; count.textContent = e.message; count.classList.add('ag-err'); });
    };
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); mark(); box.focus(); } });
    body.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
    p.key = (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key];
      if (step) { at = Math.max(0, Math.min(list.length - 1, at + step)); mark(); return true; }
      if (e.key === 'Enter') { if (box.value.trim() !== lastQ) run(); else take(at); return true; }
      return false;
    };
    run();
    box.focus();
  }  function cancelOp() { st.draft = fresh(); st.sel = -1; keep(); reset('اتلغى'); }
  // أول «خروج» بيلغي العملية، والتاني بيقفل الشاشة (زي فارما فلاي)
  function exit() {
    if (st.draft.lines.length) {
      if (half()) return;
      ask('حفظ هذا التحويل؟' + dropSay(), () => save(), () => ask('الغاء المدخلات وعدم حفظها؟', cancelOp), true);
      return;
    }
    if (st.draft.from || st.draft.to) { cancelOp(); return; }
    ui.closeWindow();
  }

  // ------------------------------------------------------------------ الفتح والكيبورد
  function open(u, opt) {
    ui = u;
    st = { draft: null, sel: -1, cur: null, pops: [], busy: false, user: (u.session && u.session.username) || '', stores: null, last: null };
    if (!/^(owner|manager|pharmacist)$/.test(role())) {
      u.openWindow('تحويل بضائع من مخزن الى آخر', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير والصيدلي</p><p>دورك (' + u.esc(u.roleName(role())) + ') مايفتحهاش.</p></div>', 'stocktransfer-denied');
      return;
    }
    st.draft = loadDraft();
    u.openWindow('تحويل بضائع من مخزن الى آخر', html(), 'stocktransfer');
    const body = u.body();
    body.addEventListener('click', (e) => {
      if (e.target.closest('.sa-shade')) return;
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') exit(); else if (a === 'new') askNew(); else if (a === 'print') print(); else if (a === 'del') removeLine();
        else if (a === 'save') askSave(); else if (a === 'opts') options(); else if (a === 'pick-from') changeStore('from'); else if (a === 'pick-to') changeStore('to');
        else if (a === 'dead') dead();
        return;
      }
      if (e.target.closest('[data-say]')) { M.say(openFind().q('[data-voice]')); return; }
      const tr = e.target.closest('tr[data-i]');
      if (tr) { st.sel = Number(tr.getAttribute('data-i')); body.querySelectorAll('tr[data-i]').forEach((x) => x.classList.toggle('on', x === tr)); }
    });
    body.addEventListener('input', (e) => { if (e.target.id === 'trNote') { st.draft.note = e.target.value.slice(0, 300); renew(); keep(); } });
    render();
    const mineNow = st;
    let busy = false;
    const load = () => {
      if (busy) return;
      busy = true;
      say('بجيب المخازن…');
      rpc('store_list').then((list) => {
        if (st !== mineNow || !mine()) return;
        const early = st.early;
        st.early = false; st.getStores = null;
        st.stores = list || [];
        // مخزن اتمسح من ساعة ما المسودة اتحفظت: تبدأ من الأول
        if ((st.draft.from && !store(st.draft.from)) || (st.draft.to && !store(st.draft.to))) st.draft = fresh();
        // كود أو كمية اتكتبوا قبل ما المخازن توصل: بيفضلوا في الخانة
        const was = $q('.aj-in'), typed = was ? [was.getAttribute('data-step'), was.value] : null;
        render();
        const box = typed && typed[1] ? $q('.aj-in[data-step="' + typed[0] + '"]') : null;
        if (box) { box.value = typed[1]; if (document.activeElement === box) box.setSelectionRange(typed[1].length, typed[1].length); }
        const from = opt && opt.from && store(opt.from) ? opt.from : null;
        if (st.draft.lines.length) { say('فيه ' + st.draft.lines.length + ' سطر لسه ماتحفظوش' + (from && from !== st.draft.from ? ': احفظهم أو الغيهم الأول' : '')); if (early) askNew(); }
        else if (from) startNew(from, opt.all ? loadAll : null);
        else { say(started() ? '' : 'اضغط «جديد» واختار المخزن المنقول منه والمنقول اليه'); if (early) askNew(); }
      }).catch((e) => { busy = false; if (st === mineNow) st.early = false; if (e.message !== '401' && st === mineNow && mine()) say(e.message, 'ag-err'); });
    };
    st.getStores = load;
    load();
  }
  window.AgzaScreens.stocktransfer = open;

  // M وR ممكن يكونوا أول اسم الصنف اللي بيتكتب: كانوا بيفتحوا الملاحظة، أو يعلّموا السطر «يتشال من النواقص» (2026-12-23)
  const letter = window.AgzaLetter ? window.AgzaLetter({ cell: () => $q('.aj-in[data-step="code"]'), top: () => st.pops[st.pops.length - 1],
    alive: () => !!ui && ui.on() && mine() && !st.pops.length && !st.cur && !st.busy && st.draft.lines.length > 0 }) : null;
  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (letter && letter.key(e.code, e, stop)) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (letter && letter.inPop(top, e.code, e, close)) return;
      if (e.key === 'Escape') { top.esc(); stop(); } else if (top.key && top.key(e)) stop(); else if (top.typing) e.stopImmediatePropagation(); else if (e.key !== 'Tab') stop();
      return;
    }
    const a = document.activeElement;
    if (a && a.id === 'trNote') { if (e.key === 'Escape' || e.key === 'Enter') { home(); stop(); } else e.stopImmediatePropagation(); return; }
    const input = a && a.classList && a.classList.contains('aj-in') ? a : null;
    if (e.key === 'Escape') {
      if (st.cur) reset(''); else if (input && input.value) input.value = ''; else exit();
      stop();
    } else if (e.key === 'Enter' && input) { enter(input.getAttribute('data-step'), input.value); stop(); }
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && st.draft.lines.length) {
      st.sel = Math.max(0, Math.min(st.draft.lines.length - 1, (st.sel < 0 ? st.draft.lines.length - 1 : st.sel) + (e.key === 'ArrowDown' ? 1 : -1)));
      ui.win().querySelectorAll('tr[data-i]').forEach((x, i) => x.classList.toggle('on', i === st.sel));
      stop();
    } else if (e.key === 'Delete' && (!input || !input.value)) { removeLine(); stop(); }
    else if ((e.code === 'KeyM' || e.key === 'm' || e.key === 'M') && (!input || !input.value) && st.draft.lines.length) { stop(); command(e, memo, input); }
    else if ((e.code === 'KeyR' || e.key === 'r' || e.key === 'R') && (!input || !input.value) && st.draft.lines.length) { stop(); command(e, toggleDrop, input); }
  }, true);
  function command(e, act, input) { if (letter && input && input.getAttribute('data-step') === 'code') letter.hold(e.code, e, act); else act(); }
})();
