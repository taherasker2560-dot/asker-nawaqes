/* أجزا (2026-12-09): «عروض وتخفيضات» (الأصناف ← عمليات أخرى): نسخة من شاشة فارما فلاي «عروض خصومات».
   القايمة: العروض الشغالة واللي لسه هتبدأ والمحفوظة (فارما فلاي بيعرض الشغال بس)، جديد / خروج، و«كل العروض». لمستنا: تاب «العروض اللي خلصت»،
   وEnter يفتح العرض.
   العرض: بيان العرض · نسبة الخصم · من تاريخ + الوقت من · الى تاريخ + الوقت الى · جدول الأصناف · «[F10] حفظ» (بيتحفظ ومابيبدأش) و«ابدأ» (بيشغّله).
   الصنف بكوده أو باركوده أو اسمه (🎤 كمان) + Enter. لمستنا: السعر بعد الخصم قدام كل صنف، و«إيقاف العرض» قبل معاده.
   وقت العرض البيع بيحسب الصنف بسعره ناقص النسبة (الدفتر، ph.post_sale). للمالك والمدير. الدفتر: ph.offer_list / offer_get / save_offer / stop_offer. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia;
  const STATE = { running: 'شغال', soon: 'لسه هيبدأ', ended: 'خلص', stopped: 'اتوقف', draft: 'محفوظ (مابدأش)' };
  let ui = null;
  let st = null;      // { view: 'list'|'form', tab: 'now'|'old'|'all', list, sel, form, row, pops, busy }
  const esc = (s) => ui.esc(s);
  const role = () => (ui && ui.session && ui.session.role) || '';
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === 'offers'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const num = (s) => { const t = ascii(s).replace('٫', '.').replace(/,/g, '.').replace('%', '').trim(); return t === '' ? NaN : Number(t); };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const n2 = (x) => (x == null ? '' : Number(x).toFixed(2));
  const after = (price, pct) => (price == null || !(pct > 0) ? null : Math.round(Number(price) * (100 - pct)) / 100);
  const pad = (n) => String(n).padStart(2, '0');
  const localNow = (plusDays) => { const d = new Date(Date.now() + (plusDays || 0) * 864e5); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const show = (t) => (t ? t.replace('T', ' ') : '');
  const uuid = () => {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const r = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
    r[6] = (r[6] & 15) | 64; r[8] = (r[8] & 63) | 128;
    const h = r.map((b) => (b + 256).toString(16).slice(1)).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  const say = (t, kind) => { const m = $q('#ofMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say(e.message || String(e), 'ag-err'); };
  const blank = () => ({ id: null, name: '', pct: '', fromD: localNow(0), fromT: '00:00', toD: localNow(7), toT: '23:59', items: [], state: '', uuid: uuid(), stoppedAt: '' });
  const locked = () => !!st.form && (st.form.state === 'ended' || st.form.state === 'stopped');

  // ------------------------------------------------------------------ القايمة «عروض خصومات»
  function listHtml() {
    return '<div class="sa of">' +
      '<div class="of-tabs" role="tablist"><button type="button" role="tab" data-tab="now">العروض الحالية</button><button type="button" role="tab" data-tab="old">العروض اللي خلصت</button>' +
        '<button type="button" role="tab" data-tab="all">كل العروض</button></div>' +
      '<div class="sa-grid of-list"><table><thead><tr><th>بيان العرض</th><th class="of-p">نسبة الخصم</th><th class="of-d">من</th><th class="of-d">الى</th>' +
        '<th class="of-p">الأصناف</th><th class="of-p">الحالة</th><th class="of-u">المستخدم</th></tr></thead><tbody class="of-rows"></tbody></table><p class="of-empty ag-muted"></p></div>' +
      '<p id="ofMsg" class="sa-msg" role="status"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn" data-act="exit">خروج</button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="open">فتح <kbd>[Enter]</kbd></button><button type="button" class="it-btn" data-act="new">جديد</button></div>' +
      '<div class="sa-pops"></div></div>';
  }
  function drawList() {
    const body = $q('.of-rows');
    if (!body) return;
    Array.prototype.forEach.call(ui.win().querySelectorAll('[data-tab]'), (b) => {
      const on = b.getAttribute('data-tab') === st.tab;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on));
    });
    st.sel = clamp(st.sel, 0, Math.max(0, st.list.length - 1));
    body.innerHTML = st.list.map((o, i) => '<tr data-k="' + i + '" class="' + (i === st.sel ? 'on' : '') + '"><td dir="auto">' + esc(o.name) + '</td>' +
      '<td dir="ltr">' + esc(Number(o.pct)) + '%</td><td dir="ltr">' + esc(show(o.from)) + '</td><td dir="ltr">' + esc(show(o.to)) + '</td>' +
      '<td dir="ltr">' + esc(o.items) + '</td><td><span class="of-st of-' + esc(o.state) + '">' + esc(STATE[o.state] || o.state) + '</span></td><td dir="auto">' + esc(o.user || '') + '</td></tr>').join('');
    $q('.of-empty').textContent = st.list.length ? '' : st.tab === 'old' ? 'مفيش عروض خلصت في آخر سنة' : st.tab === 'all' ? 'مفيش عروض: «جديد» يعمل عرض'
      : 'مفيش عروض شغالة دلوقتي: «جديد» يعمل عرض';
    const open = $q('[data-act="open"]');
    if (open) open.disabled = !st.list.length;
    const on = body.querySelector('tr.on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }
  // الاختيار بس (من غير ما الجدول يترسم تاني: الدبل كليك محتاج نفس السطر)
  function markList() {
    st.sel = clamp(st.sel, 0, Math.max(0, st.list.length - 1));
    Array.prototype.forEach.call(ui.win().querySelectorAll('.of-rows tr'), (tr, i) => tr.classList.toggle('on', i === st.sel));
    const on = $q('.of-rows tr.on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }
  function loadList(keepSel) {
    const mineNow = st, my = st.nth = (st.nth || 0) + 1;
    const p = { old: st.tab === 'old' };
    if (st.tab === 'all') p.all = true;
    return rpc('offer_list', { p }).then((rows) => {
      if (st !== mineNow || mineNow.nth !== my || !mine() || st.view !== 'list') return;
      st.list = rows || [];
      if (!keepSel) st.sel = 0;
      drawList();
    }).catch(fail);
  }
  function toList(msg) {
    st.view = 'list'; st.form = null; st.pops = [];
    ui.body().innerHTML = listHtml();
    drawList();
    loadList(true).then(() => { if (msg) say(msg, 'ag-ok'); });
    const g = $q('.of-list');
    if (g) { g.tabIndex = 0; g.focus({ preventScroll: true }); }
  }

  // ------------------------------------------------------------------ العرض
  function formHtml() {
    return '<div class="sa of of-form">' +
      '<div class="of-top">' +
        '<label class="sa-f of-name"><span>بيان العرض</span><span class="mic-row"><input id="ofName" type="text" dir="auto" maxlength="80" autocomplete="off">' +
          M.mic('#ofName', 'قول بيان العرض') + '</span></label>' +
        '<label class="sa-f of-pct"><span>نسبة الخصم %</span><input id="ofPct" type="text" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
        '<label class="sa-f of-dt"><span>من تاريخ</span><input id="ofFromD" type="date"></label>' +
        '<label class="sa-f of-tm"><span>الوقت من</span><input id="ofFromT" type="time"></label>' +
        '<label class="sa-f of-dt"><span>الى تاريخ</span><input id="ofToD" type="date"></label>' +
        '<label class="sa-f of-tm"><span>الوقت الى</span><input id="ofToT" type="time"></label>' +
      '</div>' +
      '<p class="of-state" data-s="state"></p>' +
      '<div class="sa-grid of-grid"><table><thead><tr><th class="of-n">م</th><th class="of-c">الكود</th><th>اسم الصنف</th><th class="of-p">سعر البيع</th>' +
        '<th class="of-p">بعد الخصم</th><th class="of-x"></th></tr></thead><tbody class="sa-rows"></tbody>' +
        '<tfoot><tr class="of-entry"><td class="of-n">+</td><td colspan="5"><span class="mic-row"><input id="ofItem" type="text" dir="auto" autocomplete="off" spellcheck="false" ' +
          'placeholder="الكود أو الباركود أو اسم الصنف + Enter">' + M.mic('#ofItem', 'قول اسم الصنف') + '</span></td></tr></tfoot></table></div>' +
      '<p id="ofMsg" class="sa-msg" role="status"></p>' +
      '<div class="it-bottom"><button type="button" class="it-btn" data-act="back">خروج</button><button type="button" class="it-btn" data-act="new">جديد</button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="del" data-edit>حذف الصنف <kbd>[Del]</kbd></button>' +
        '<button type="button" class="it-btn it-soft" data-act="stop">إيقاف العرض</button>' +
        '<button type="button" class="it-btn it-soft" data-act="save" data-edit>حفظ <kbd>[F10]</kbd></button>' +
        '<button type="button" class="it-btn" data-act="start" data-edit>ابدأ</button></div>' +
      '<div class="sa-pops"></div></div>';
  }
  function readTop() {
    const f = st.form, v = (id) => { const e = $q('#' + id); return e ? e.value : ''; };
    f.name = v('ofName'); f.pct = v('ofPct'); f.fromD = v('ofFromD'); f.fromT = v('ofFromT'); f.toD = v('ofToD'); f.toT = v('ofToT');
  }
  function drawForm() {
    const body = $q('.sa-rows');
    if (!body) return;
    const f = st.form, lock = locked(), pct = num(f.pct);
    const s = $q('[data-s="state"]');
    s.innerHTML = f.id ? '<span class="of-st of-' + esc(f.state) + '">' + esc(STATE[f.state] || '') + '</span>' +
      (f.state === 'stopped' && f.stoppedAt ? ' <span>من ' + esc(show(f.stoppedAt)) + '</span>' : '') +
      (f.sold ? ' <span>· اتباع بيه في ' + esc(f.sold) + ' فاتورة</span>' : '') : '<span class="ag-muted">عرض جديد: اكتب البيان والنسبة والمدة والأصناف، وبعدين «حفظ» (يتحفظ ومايبدأش) أو «ابدأ»</span>';
    st.row = clamp(st.row, -1, f.items.length - 1);
    body.innerHTML = f.items.map((it, i) => '<tr data-k="' + i + '" class="' + (i === st.row ? 'on' : '') + '"><td>' + (i + 1) + '</td><td dir="ltr">' + esc(it.item_id) + '</td>' +
      '<td class="sa-name" dir="auto">' + M.pic(it.item_id) + '<span dir="auto">' + esc(it.name_en) + '</span>' + (it.name_ar && it.name_ar !== it.name_en ? '<small dir="auto">' + esc(it.name_ar) + '</small>' : '') + '</td>' +
      '<td dir="ltr">' + n2(it.price) + '</td><td dir="ltr" class="of-after">' + n2(after(it.price, pct)) + '</td>' +
      '<td class="of-x">' + (lock ? '' : '<button type="button" class="sa-link" data-rm="' + i + '" aria-label="شيل الصنف">×</button>') + '</td></tr>').join('');
    Array.prototype.forEach.call(ui.win().querySelectorAll('.of-top input, #ofItem'), (x) => { x.disabled = lock; });
    Array.prototype.forEach.call(ui.win().querySelectorAll('[data-edit]'), (x) => { x.disabled = lock; });
    const del = $q('[data-act="del"]');
    if (del && !lock) del.disabled = st.row < 0;
    const stop = $q('[data-act="stop"]');
    if (stop) { stop.disabled = !f.id || lock; stop.textContent = f.state === 'draft' ? 'الغاء العرض' : 'إيقاف العرض'; }
    const entry = $q('.of-entry');
    if (entry) entry.hidden = lock;
  }
  function toForm(o) {
    st.view = 'form'; st.pops = []; st.row = -1;
    const f = blank();
    if (o) {
      Object.assign(f, { id: o.id, name: o.name, pct: String(Number(o.pct)), state: o.state, sold: o.sold || 0, stoppedAt: o.stopped_at || '', items: o.items || [] });
      if (o.from) { f.fromD = o.from.slice(0, 10); f.fromT = o.from.slice(11, 16); }
      if (o.to) { f.toD = o.to.slice(0, 10); f.toT = o.to.slice(11, 16); }
    }
    st.form = f;
    ui.body().innerHTML = formHtml();
    const set = (id, v) => { const e = $q('#' + id); if (e) e.value = v; };
    set('ofName', f.name); set('ofPct', f.pct); set('ofFromD', f.fromD); set('ofFromT', f.fromT); set('ofToD', f.toD); set('ofToT', f.toT);
    drawForm();
    st.snap = snap();
    const first = locked() ? $q('[data-act="back"]') : (f.id ? $q('#ofItem') : $q('#ofName'));
    if (first) first.focus();
  }
  // «متأكد من الخروج بدون حفظ؟» (فارما فلاي): لو اتغيّر حاجة في العرض من ساعة ما اتفتح أو اتحفظ
  const snap = () => { const f = st.form; return f ? JSON.stringify([f.name.trim(), f.pct, f.fromD, f.fromT, f.toD, f.toT, f.items.map((x) => x.item_id)]) : ''; };
  function back() {
    if (st.view !== 'form') return;
    if (locked()) { toList(); return; }
    readTop();
    if (snap() !== st.snap) ask('متأكد من الخروج بدون حفظ؟', () => toList()); else toList();
  }
  function openOffer(id) {
    if (st.busy) return;
    st.busy = true;
    rpc('offer_get', { p_id: id }).then((o) => { st.busy = false; if (mine() && o) toForm(o); }).catch((e) => { st.busy = false; fail(e); });
  }

  // الصنف: كود أو باركود ← على طول، واسم ← «بحث عن صنف»
  async function addItem() {
    const box = $q('#ofItem');
    if (!box || locked()) return;
    const q = ascii(box.value).trim();
    if (!q) return;
    if (/^\d+$/.test(q)) {
      let it = null;
      try { it = await rpc('pos_item', { q }); } catch (e) { fail(e); return; }
      if (!mine() || st.view !== 'form') return;
      if (!it) { openFind(q); return; }
      take(it);
      return;
    }
    openFind(q);
  }
  function take(it) {
    const f = st.form, box = $q('#ofItem');
    if (!it) return;
    if (it.active === false) { say(it.name_en + ' ملغى: مايدخلش في عرض', 'ag-err'); return; }
    if (it.variable_price || it.pass_through) { say('سعر ' + it.name_en + ' بيتكتب ساعة البيع: مايدخلش في عرض', 'ag-err'); return; }
    if (it.price == null) { say(it.name_en + ' مالوش سعر: اكتب سعره في كارت الصنف (Ctrl+I)', 'ag-err'); return; }
    const at = f.items.findIndex((x) => String(x.item_id) === String(it.id));
    if (at >= 0) { st.row = at; drawForm(); say(it.name_en + ' في العرض فعلًا', 'ag-err'); }
    else {
      f.items.push({ item_id: it.id, name_en: it.name_en, name_ar: it.name_ar || '', price: it.price });
      st.row = f.items.length - 1; drawForm(); say('');
      if (Number(it.offer) > 0 && it.offer_name !== f.name) say(it.name_en + ' عليه عرض «' + (it.offer_name || '') + '» دلوقتي: الدفتر هيرفضه لو المدتين داخلين في بعض', 'ag-err');
    }
    if (box) { box.value = ''; box.focus(); }
    const g = $q('.of-grid');
    if (g) g.scrollTop = g.scrollHeight;
  }
  function removeItem(i) {
    const f = st.form;
    if (locked() || i < 0 || i >= f.items.length) return;
    f.items.splice(i, 1);
    st.row = Math.min(i, f.items.length - 1);
    drawForm();
  }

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
    const box = st.view === 'form' && $q('#ofItem');
    if (box && !box.disabled) box.focus();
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
  // «بحث عن صنف» بالاسم (زي «أعداد صنف»): الأسهم تختار وEnter ياخده
  function openFind(start) {
    let list = [], sel = 0, seq = 0, timer = 0, wanted = false, pending = false;
    const p = popup('find', 'بحث عن صنف', '<div class="sa-line"><label for="ofQ">الصنف</label><input id="ofQ" type="text" dir="auto" autocomplete="off" spellcheck="false">' + M.mic('#ofQ', 'قول اسم الصنف') + '</div>' +
      '<p class="sa-count"></p><div class="sa-list"><table><thead><tr><th>الكود</th><th>اسم الصنف</th><th>سعر البيع</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="sa-foot"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    const input = p.q('#ofQ'), body = p.q('tbody'), count = p.q('.sa-count');
    const mark = () => { Array.prototype.forEach.call(body.children, (tr, i) => tr.classList.toggle('on', i === sel)); const on = body.children[sel]; if (on) on.scrollIntoView({ block: 'nearest' }); };
    const pick = (i) => {
      const r = list[i];
      if (!r) return;
      close(p);
      rpc('pos_item', { q: String(r.id) }).then((it) => { if (mine() && st.view === 'form') take(it); }).catch(fail);
    };
    const run = () => {
      clearTimeout(timer);
      pending = true;
      const q = ascii(input.value).trim(), my = ++seq;
      const words = q.replace(/[(),"*\\%:]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 6);
      let ask2;
      if (/^\d+$/.test(q)) ask2 = rpc('pos_item', { q }).then((it) => (it ? [{ id: it.id, name_en: it.name_en, public_price: it.price }] : []));
      else if (words.length) {
        const conds = words.map((t, i) => { const a = i ? '*' : ''; return 'or(name_en.ilike.' + a + t + '*,name_ar.ilike.' + a + t + '*)'; });
        ask2 = ui.call('/v_item_list?select=id,name_en,name_ar,public_price&active=eq.true&and=' + encodeURIComponent('(' + conds.join(',') + ')') + '&order=name_en.asc&limit=61')   // 61: عشان نعرف إن فيه أكتر من الستين اللي بتتعرض
          .then((found) => M.soundItems(ui, q, 'id,name_en,name_ar,public_price', found));
      } else ask2 = Promise.resolve([]);
      ask2.then((rows) => {
        if (my !== seq || st.pops.indexOf(p) < 0) return;
        pending = false;
        list = rows || []; sel = 0;
        const more = list.length > 60;
        if (more) { const cut = list.slice(0, 60); cut.bySound = list.bySound; list = cut; }
        body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '"><td dir="ltr">' + esc(r.id) + '</td><td dir="auto">' + M.pic(r.id) + esc(r.name_en) + '</td><td dir="ltr">' + n2(r.public_price) + '</td></tr>').join('') +
          (more ? '<tr class="sa-more"><td colspan="3" class="ag-muted">فيه أصناف تانية: اكتب حروف أكتر من الاسم</td></tr>' : '');
        count.textContent = !q ? '' : list.length ? '' : 'مفيش صنف بالاسم أو الكود ده';
        mark();
        if (wanted) { wanted = false; if (list.length === 1 && !list.bySound) pick(0); }
      }).catch((e) => { if (my === seq) { pending = false; count.textContent = e.message; } });
    };
    input.addEventListener('input', () => { pending = false; list = []; seq += 1; clearTimeout(timer); timer = setTimeout(run, 200); });
    body.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) pick(Number(tr.getAttribute('data-k'))); });
    p.key = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { sel = clamp(sel + (e.key === 'ArrowDown' ? 1 : -1), 0, Math.max(0, list.length - 1)); mark(); return true; }
      if (e.key !== 'Enter') return false;
      if (list.length) pick(sel);
      else if (pending) wanted = true;
      else if (input.value.trim()) { wanted = true; run(); }
      return true;
    };
    input.value = start || '';
    const box = $q('#ofItem');
    if (box) box.value = '';
    input.focus();
    if (input.value) run();
  }

  // ------------------------------------------------------------------ «[F10] حفظ» و«ابدأ» و«إيقاف العرض»
  // draft = «حفظ»: العرض الجديد بيتحفظ ومابيبدأش (مالوش أثر في البيع لحد «ابدأ»)، والعرض اللي بدأ بيتحفظ تعديله وهو شغال
  function start(draft) {
    if (st.busy || locked()) return;
    readTop();
    const f = st.form, pct = num(f.pct);
    if (!f.name.trim()) { say('اكتب بيان العرض', 'ag-err'); $q('#ofName').focus(); return; }
    if (!(pct > 0 && pct < 100)) { say('نسبة الخصم أكبر من 0 وأقل من 100', 'ag-err'); $q('#ofPct').focus(); return; }
    if (!f.fromD || !f.toD) { say('اكتب من تاريخ والى تاريخ', 'ag-err'); return; }
    if (!f.items.length) { say('مفيش أصناف في العرض', 'ag-err'); $q('#ofItem').focus(); return; }
    const body = { client_uuid: f.uuid, name: f.name.trim(), pct, from: f.fromD + 'T' + (f.fromT || '00:00'), to: f.toD + 'T' + (f.toT || '23:59'),
      items: f.items.map((x) => x.item_id) };
    if (f.id) body.id = f.id;
    if (draft) body.draft = true;
    const wasDraft = f.state === 'draft';
    st.busy = true;
    say('بيتحفظ…');
    rpc('save_offer', { p: body }).then((r) => {
      st.busy = false;
      if (!mine()) return;
      const was = f.id;
      return rpc('offer_get', { p_id: r.id }).then((o) => {
        toForm(o);
        st.form.uuid = uuid();
        say(o.state === 'draft' ? 'العرض اتحفظ ومابدأش: «ابدأ» يشغّله في البيع'
          : (wasDraft ? 'العرض بدأ' : was ? 'العرض اتعدّل' : 'العرض اتحفظ') + ': ' + (o.state === 'running' ? 'شغال من دلوقتي في البيع' : o.state === 'soon' ? 'هيبدأ ' + show(o.from) : ''), 'ag-ok');
      });
    }).catch((e) => { st.busy = false; f.uuid = uuid(); fail(e); });
  }
  function stop() {
    const f = st.form;
    if (!f || !f.id || locked() || st.busy) return;
    const draft = f.state === 'draft';
    ask(draft ? 'الغاء العرض «' + f.name + '»؟ لسه مابدأش، فمفيش حاجة اتباعت بيه' : 'إيقاف العرض «' + f.name + '» من دلوقتي؟ اللي اتباع بيه يفضل زي ما هو', () => {
      st.busy = true;
      rpc('stop_offer', { p: { id: f.id } }).then(() => rpc('offer_get', { p_id: f.id })).then((o) => {
        st.busy = false;
        if (mine()) { toForm(o); say(draft ? 'العرض اتلغى' : 'العرض اتوقف: البيع رجع بالسعر كامل', 'ag-ok'); }
      }).catch((e) => { st.busy = false; fail(e); });
    });
  }

  // ------------------------------------------------------------------ الفتح
  function open(u) {
    ui = u;
    st = { view: 'list', tab: 'now', list: [], sel: 0, form: null, row: -1, pops: [], busy: false };
    if (!/^(owner|manager)$/.test(role())) {
      u.openWindow('عروض خصومات', '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمدير</p><p>دورك (' + u.esc(u.roleName(role())) + ') مايفتحهاش.</p></div>', 'offers-denied');
      return;
    }
    u.openWindow('عروض خصومات', listHtml(), 'offers');
    const body = u.body();
    body.addEventListener('click', (e) => {
      if (!mine() || e.target.closest('.sa-shade')) return;
      const act = e.target.closest('[data-act]');
      if (act && !act.disabled) {
        const a = act.getAttribute('data-act');
        if (a === 'exit') u.closeWindow();
        else if (a === 'new') toForm(null);
        else if (a === 'open') { const o = st.list[st.sel]; if (o) openOffer(o.id); }
        else if (a === 'back') back();
        else if (a === 'del') removeItem(st.row);
        else if (a === 'start') start(false);
        else if (a === 'save') start(true);
        else if (a === 'stop') stop();
        return;
      }
      const tab = e.target.closest('[data-tab]');
      const list = () => { const g = $q('.of-list'); if (g) g.focus({ preventScroll: true }); };   // Enter والأسهم للجدول مش للزرار
      if (tab) { st.tab = tab.getAttribute('data-tab'); st.list = []; drawList(); loadList(); list(); return; }
      const rm = e.target.closest('[data-rm]');
      if (rm) { removeItem(Number(rm.getAttribute('data-rm'))); return; }
      const tr = e.target.closest('tr[data-k]');
      if (tr && st.view === 'list') { st.sel = Number(tr.getAttribute('data-k')); markList(); list(); return; }
      if (tr && st.view === 'form') { st.row = Number(tr.getAttribute('data-k')); drawForm(); }
    });
    body.addEventListener('dblclick', (e) => {
      if (!mine() || st.view !== 'list' || st.pops.length) return;
      const tr = e.target.closest('tr[data-k]');
      if (tr) { const o = st.list[Number(tr.getAttribute('data-k'))]; if (o) openOffer(o.id); }
    });
    // النسبة بتتغيّر ← «بعد الخصم» يتحسب على طول
    body.addEventListener('input', (e) => { if (mine() && st.view === 'form' && e.target.id === 'ofPct') { readTop(); drawForm(); } });
    body.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches('#ofPct')) e.target.select(); });
    loadList();
    const g = $q('.of-list');
    if (g) { g.tabIndex = 0; g.focus({ preventScroll: true }); }
  }
  window.AgzaScreens.offers = open;

  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.isComposing) return;
    const stopIt = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { stopIt(); close(top); return; }
      if (e.key === 'Enter' && e.target.closest && e.target.closest('button[data-close]')) { e.stopImmediatePropagation(); return; }
      if (top.key && top.key(e)) { stopIt(); return; }
      if (e.key !== 'Tab') e.stopImmediatePropagation();
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const inBox = e.target.matches && e.target.matches('input, textarea');
    if (st.view === 'list') {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { stopIt(); st.sel = clamp(st.sel + (e.key === 'ArrowDown' ? 1 : -1), 0, Math.max(0, st.list.length - 1)); markList(); return; }
      if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) { stopIt(); const o = st.list[st.sel]; if (o) openOffer(o.id); return; }
      if (e.key === 'Insert') { stopIt(); toForm(null); }
      return;
    }
    // العرض: أول خروج (Esc) بيرجع للقايمة زي فارما فلاي (ولو فيه تغيير بيسأل)، والتاني بيقفل الشاشة
    if (e.key === 'Escape') { stopIt(); back(); return; }
    if (e.key === 'F10') { stopIt(); if (!locked()) start(true); return; }   // «[F10] حفظ»
    if (e.key === 'Enter' && e.target.id === 'ofItem') { stopIt(); addItem(); return; }
    if (e.key === 'Enter' && inBox && e.target.closest('.of-top')) {
      stopIt();
      const boxes = Array.prototype.slice.call(ui.win().querySelectorAll('.of-top input'));
      const i = boxes.indexOf(e.target);
      (boxes[i + 1] || $q('#ofItem')).focus();
      return;
    }
    if (inBox) return;
    const n = st.form ? st.form.items.length : 0;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { stopIt(); st.row = clamp(st.row + (e.key === 'ArrowDown' ? 1 : -1), 0, Math.max(0, n - 1)); drawForm(); return; }
    if (e.key === 'Delete') { stopIt(); removeItem(st.row); }
  }, true);
})();
