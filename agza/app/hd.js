/* أجزا (2026-12-11): «مبيعات توصيل لم تسلم» (Ctrl+E، وفي شاشة البيع: خيارات ← 8)، زي فارما فلاي frmPOSHDPending («طلبات توصيل لم تنتهى»):
   جدول الطلبات (الكود، الوقت، المبلغ، الخصم، العميل، المندوب، الباقي المنصرف) وتحته أصناف الطلب المختار، و«اتمام التوصيل» (المندوب رجع بالفلوس:
   «استلام نقدية - تسوية مبيعات توصيل طلبات» في درج «نقدي» بالمبلغ المتوقع)، «تغيير العميل» («متأكد من تغيير عميل التوصيل؟»)، «تغيير مندوب
   التوصيل»، وطباعة الفاتورة. فاضية: «لا توجد طلبات غير منتهية». بتتحدّث لوحدها كل 15 ثانية.
   لمستنا: البحث باسم العميل أو المندوب أو رقم الفاتورة (الاسكانر بيقرا رقم الإيصال فيفتح «اتمام التوصيل» على طول)، فلتر المندوب، الطلب برّه بقاله
   قد إيه (واللي عدّى ساعة بلون)، وإجمالي اللي مع كل المندوبين تحت، و«واللي اتسلم آخر 7 أيام». الدفتر: ph.delivery_list / delivery_detail /
   delivery_done / delivery_change / delivery_boys. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  let ui = null;
  let st = null;      // { list, sel, pops, busy, all, boy, boys, info, timer, lines, linesFor }
  const esc = (s) => ui.esc(s);
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.isConnected && w.getAttribute('data-kind') === 'undelivered'; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#hdMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say(e.message || String(e), 'ag-err'); };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const cents = (n) => Math.round(Number(n || 0) * 100);
  const ascii = (s) => String(s || '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
  const fold = (s) => ascii(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
  const telOf = (t) => String(t == null ? '' : t).replace(/^20(1[0125]\d{8})$/, '0$1');
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)));
  const hm = (t) => { const d = new Date(t); if (isNaN(d)) return ''; const p = (x) => (x < 10 ? '0' : '') + x; return p(d.getHours()) + ':' + p(d.getMinutes()); };
  const when = (t) => {
    const d = new Date(t);
    if (isNaN(d)) return String(t || '').slice(0, 16);
    const p = (x) => (x < 10 ? '0' : '') + x;
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + hm(t);
  };
  // بقاله برّه قد إيه: «12 د» / «1 س 5 د»
  const since = (t) => { const m = Math.max(0, Math.floor((Date.now() - new Date(t).getTime()) / 60000)); return m < 60 ? m + ' د' : Math.floor(m / 60) + ' س' + (m % 60 ? ' ' + (m % 60) + ' د' : ''); };
  const late = (t) => Date.now() - new Date(t).getTime() >= 3600000;
  const qty = (l) => {
    const parts = Math.max(1, Number(l.parts) || 1), q = Number(l.qty) || 0, packs = Math.trunc(q / parts), u = Math.round((q - packs * parts) * 100) / 100;
    return !u ? String(packs) : (packs ? packs + ' و' : '') + u + ' ' + (l.unit || 'شريط');
  };
  const rows = () => {
    const q = fold(($q('#hdFind') || {}).value || '');
    return (st.list || []).filter((r) => (!st.boy || String(r.boy_id) === st.boy) &&
      (!q || fold(r.customer).indexOf(q) >= 0 || fold(r.boy).indexOf(q) >= 0 || String(r.no || '').toUpperCase().indexOf(q.toUpperCase()) >= 0 || fold(r.phone).indexOf(q) >= 0));
  };
  const here = () => rows()[st.sel] || null;
  const open1 = (r) => !!r && !r.delivered_at;

  function html() {
    const b = (act, label, key) => '<button type="button" class="it-btn" data-act="' + act + '">' + label + (key ? ' <kbd>[' + key + ']</kbd>' : '') + '</button>';
    return '<div class="sa sc up hdp">' +
      '<div class="sc-body"><div class="sc-side">' + b('done', 'اتمام التوصيل', 'Enter') + b('cust', 'تغيير العميل', 'F6') + b('boy', 'تغيير مندوب التوصيل', 'F7') +
        b('print', 'طباعة الفاتورة', 'F5') + b('exit', 'خروج', 'Esc') + '</div>' +
        '<div class="sc-main"><div class="mic-row"><label class="sa-f"><span>اكتب جزء من اسم العميل أو المندوب، أو امسح رقم الفاتورة</span>' +
          '<input id="hdFind" type="search" dir="auto" autocomplete="off"></label>' + window.AgzaMedia.mic('#hdFind', 'قول اسم العميل أو المندوب') + '</div>' +
          '<div class="up-tools"><label class="up-kindf">مندوب التوصيل <select id="hdBoy"><option value="">الكل</option></select></label>' +
            '<label class="gc-all"><input id="hdAll" type="checkbox"> واللي اتسلم آخر 7 أيام</label></div>' +
          '<div class="sa-list sc-list up-list hdp-list"><table><thead><tr><th>الكود</th><th>الوقت</th><th>المبلغ</th><th>الخصم</th><th>العميل</th><th>المندوب</th>' +
            '<th>الباقي المنصرف</th><th>المتوقع</th><th>برّه من</th></tr></thead><tbody></tbody><tfoot></tfoot></table></div>' +
          '<div class="hdp-where" aria-live="polite"></div>' +
          '<div class="sa-list hdp-lines"><table><thead><tr><th>اسم الصنف</th><th>الكمية</th><th>المجموع</th><th>الصلاحية</th></tr></thead><tbody></tbody></table></div>' +
        '</div></div>' +
      '<p id="hdMsg" class="sa-msg" role="status"></p><div class="sa-pops"></div></div>';
  }
  function render(keepId) {
    const body = $q('.hdp-list tbody');
    if (!body) return;
    const find = $q('#hdFind');
    if (keepId != null && find && document.activeElement !== find && !rows().some((r) => r.id === keepId)) find.value = '';   // اللي بيتكتب دلوقتي مابيتمسحش
    const list = rows();
    if (keepId != null) { const k = list.findIndex((r) => r.id === keepId); if (k >= 0) st.sel = k; }
    st.sel = clamp(st.sel, 0, Math.max(0, list.length - 1));
    body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '" class="' + (i === st.sel ? 'on' : '') + (r.delivered_at ? ' up-done' : '') + '">' +
      '<td dir="ltr">' + esc(r.no) + '</td><td dir="ltr">' + esc(when(r.at)) + '</td><td dir="ltr">' + money(r.total) + '</td><td dir="ltr">' + money(r.discount) + '</td>' +
      '<td dir="auto">' + esc((r.title ? r.title + ' ' : '') + (r.customer || '')) + (r.delivered_at ? ' <span class="gc-st">اتسلم ' + esc(hm(r.delivered_at)) + '</span>' : '') + '</td>' +
      '<td dir="auto">' + esc(r.boy || '') + '</td><td dir="ltr">' + money(r.change_out) + '</td><td dir="ltr"><b>' + money(r.expected) + '</b></td>' +
      '<td' + (!r.delivered_at && late(r.at) ? ' class="hdp-late" title="عدّى ساعة"' : '') + '>' + (r.delivered_at ? '' : esc(since(r.at))) + '</td></tr>').join('') ||
      '<tr><td colspan="9" class="sc-empty">' + (!st.list ? 'بجيب…' : 'لا توجد طلبات غير منتهية') + '</td></tr>';
    // لمستنا: اللي مع المندوبين لسه (اللي هيرجعوا بيه)
    const out = list.filter((r) => !r.delivered_at);
    const foot = $q('.hdp-list tfoot');
    if (foot) foot.innerHTML = out.length ? '<tr><th colspan="9">مع المندوبين (' + out.length + (out.length === 1 ? ' طلب' : ' طلبات') + '): المتوقع <b dir="ltr">' +
      money(out.reduce((a, r) => a + Number(r.expected || 0), 0)) + '</b> · منه فكة خرجت <b dir="ltr">' + money(out.reduce((a, r) => a + Number(r.change_out || 0), 0)) + '</b></th></tr>' : '';
    const row = here(), set = (a, off) => { const x = $q('[data-act="' + a + '"]'); if (x) x.disabled = off; };
    set('done', !open1(row)); set('cust', !open1(row)); set('boy', !open1(row)); set('print', !row);
    const where = $q('.hdp-where');
    if (where) where.innerHTML = row ? '<b dir="auto">' + esc((row.title ? row.title + ' ' : '') + (row.customer || '')) + '</b>' + (row.address ? ' <span dir="auto">' + esc(row.address) + '</span>' : '') +
      (row.phone ? ' · <bdi dir="ltr">' + esc(row.phone) + '</bdi>' : '') + (row.note ? ' · <small dir="auto">' + esc(row.note) + '</small>' : '') : '';
    const on = body.querySelector('tr.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
    lines(row);
  }
  // أصناف الطلب المختار (الجدول التاني)
  let lineT = 0;
  function lines(row) {
    const body = $q('.hdp-lines tbody');
    if (!body) return;
    if (!row) { st.linesFor = null; body.innerHTML = ''; return; }
    if (st.linesFor === row.id && st.lines) { drawLines(st.lines); return; }
    st.linesFor = row.id; st.lines = null;
    body.innerHTML = '<tr><td colspan="4" class="sc-empty">بجيب…</td></tr>';
    clearTimeout(lineT);
    lineT = setTimeout(() => rpc('delivery_detail', { p_id: row.id }).then((d) => {
      if (!mine() || st.linesFor !== row.id) return;
      st.lines = d; drawLines(d);
    }).catch(fail), 150);
  }
  function drawLines(d) {
    const body = $q('.hdp-lines tbody');
    if (!body) return;
    const mmyy = (x) => (x ? String(x).slice(5, 7) + '/' + String(x).slice(0, 4) : '');
    body.innerHTML = (d.lines || []).map((l) => '<tr><td dir="ltr" class="nm">' + esc(l.name) + '</td><td dir="auto">' + esc(qty(l)) + '</td><td dir="ltr">' + money(l.total) + '</td>' +
      '<td dir="ltr">' + esc(mmyy(l.expiry)) + '</td></tr>').join('');
  }
  const home = () => { if (mine() && !st.pops.length) { const x = $q('.hdp-list'); if (x) x.focus({ preventScroll: true }); } };
  function load(keepId) {
    const me = st, my = st.nth = (st.nth || 0) + 1;
    return rpc('delivery_list', { p: { all: st.all } })
      .then((list) => { if (st !== me || me.nth !== my || !mine()) return; st.list = list || []; if (st.lines && !st.list.some((r) => r.id === st.linesFor)) st.lines = null; render(keepId); })
      .catch(fail);
  }
  function loadBoys() {
    return rpc('delivery_boys').then((b) => {
      if (!mine()) return;
      st.boys = b || [];
      const sel = $q('#hdBoy');
      if (sel) sel.innerHTML = '<option value="">الكل</option>' + st.boys.map((x) => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('');
      if (sel) sel.value = st.boy;
    }).catch(() => { st.boys = []; });
  }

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
  const info = () => (st.info ? Promise.resolve(st.info) : rpc('receipt_info').then((i) => { st.info = i || {}; return st.info; }).catch(() => ({})));

  // «اتمام التوصيل»: المندوب رجع بالمتوقع (الفاتورة + الفكة اللي خرجت معاه)
  function done(row) {
    if (!open1(row)) return;
    say('');
    const big = (label, v, cls) => '<div class="sa-f"><span>' + label + '</span><output class="up-big' + (cls ? ' ' + cls : '') + '" dir="ltr">' + money(v) + '</output></div>';
    const p = popup('اتمام التوصيل',
      '<p class="up-who" dir="auto">' + esc((row.title ? row.title + ' ' : '') + row.customer) + ' · <bdi dir="ltr">' + esc(row.no) + '</bdi></p>' +
      '<p class="hdp-boyq" dir="auto">استلم من المندوب <b>' + esc(row.boy || '') + '</b></p>' +
      big('المبلغ المتوقع (يستلم منه)', row.expected) + '<div class="sa-two">' + big('الفاتورة', row.total) + big('الفكة اللي خرجت معاه', row.change_out) + '</div>' +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>اتمام التوصيل (Enter)</button>' +
      '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    const err = (t) => { p.q('.sa-err').textContent = t || ''; };
    const uid = uuid();
    const ok = () => {
      if (st.busy) return;
      st.busy = true; err('');
      rpc('delivery_done', { p: { client_uuid: uid, sale_id: row.id } }).then((r) => {
        st.busy = false;
        close(p);
        { const f = $q('#hdFind'); if (f && f.value && !st.all) { f.value = ''; render(row.id); } }   // الطلب خلص: رقمه بيتشال من البحث على طول، واللي بعده مابيتكتبش جنبه
        say((r.repeat ? 'التسليم ده اتسجل قبل كده: ' : 'اتسجل: ') + 'اتمام التوصيل · فاتورة ' + r.no + (r.boy ? ' · ' + r.boy : '') + ' · استلام ' + money(r.expected), 'ag-ok');
        return load(row.id);
      }).catch((e) => { st.busy = false; if (e.message !== '401') err(e.message); });
    };
    p.q('[data-ok]').onclick = ok;
    p.key = (e) => (e.key === 'Enter' && !(e.target.closest && e.target.closest('button[data-close]')) ? (ok(), true) : false);
    p.q('[data-ok]').focus();
  }
  // «تغيير العميل»: عميل توصيل تاني (بجزء من الاسم أو التليفون) ← «متأكد من تغيير عميل التوصيل؟»
  function changeCust(row) {
    if (!open1(row)) return;
    let all = null, hits = [], at = 0;
    const p = popup('تغيير العميل · ' + row.no, '<div class="sa-two"><label class="sa-f"><span>جزء من الأسم</span><input data-q type="text" dir="auto" autocomplete="off"></label>' +
      '<label class="sa-f"><span>رقم التليفون</span><input data-t type="text" inputmode="tel" dir="ltr" autocomplete="off"></label></div><div class="sa-hits hidden"></div>' +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    const q = p.q('[data-q]'), t = p.q('[data-t]'), list = p.q('.sa-hits'), err = (x) => { p.q('.sa-err').textContent = x || ''; };
    const show = () => {
      list.classList.toggle('hidden', !hits.length);
      list.innerHTML = hits.map((c, i) => '<button type="button" class="' + (i === at ? 'on' : '') + '" data-h="' + i + '"><span dir="auto">' + esc((c.title ? c.title + ' ' : '') + c.name) + '</span><small>' +
        esc([[c.building, c.street].filter(Boolean).join(' '), c.area].filter(Boolean).join(' · ') || 'من غير عنوان') + (c.phone ? ' · <bdi dir="ltr">' + esc(telOf(c.phone)) + '</bdi>' : '') + '</small></button>').join('');
    };
    const find = () => {
      const w = fold(q.value), d = ascii(t.value).replace(/\D/g, '').replace(/^0+/, '');
      if (!w && !d) { hits = []; show(); return; }
      const go = () => {
        const ws = w ? w.split(' ') : [];
        hits = all.filter((c) => c.id !== row.customer_id && ws.every((x) => fold(c.name).indexOf(x) >= 0) &&
          (!d || [c.phone].concat(c.other_phones || []).some((x) => ascii(telOf(x)).replace(/\D/g, '').indexOf(d) >= 0))).slice(0, 12);
        at = 0; show(); err(hits.length ? '' : 'مفيش عميل توصيل بالاسم أو الرقم ده');
      };
      if (all) go();
      else ui.call('/v_customer_pick?select=id,name,phone,other_phones,title,building,street,area,active&is_delivery=eq.true&active=eq.true&order=name.asc&limit=5000')
        .then((r) => { all = r || []; if (st.pops.indexOf(p) >= 0) go(); }).catch((e) => err(e.message));
    };
    const pick = (c) => ask('متأكد من تغيير عميل التوصيل؟ (' + row.customer + ' ← ' + c.name + ')', () => {
      rpc('delivery_change', { p: { sale_id: row.id, customer_id: c.id } }).then(() => {
        close(p); say('اتغيّر عميل الفاتورة ' + row.no + ' لـ«' + c.name + '»', 'ag-ok'); return load(row.id);
      }).catch((e) => { if (e.message !== '401') err(e.message); });
    });
    q.addEventListener('input', find);
    t.addEventListener('input', find);
    list.addEventListener('click', (e) => { const x = e.target.closest('[data-h]'); if (x) pick(hits[Number(x.getAttribute('data-h'))]); });
    p.key = (e) => {
      if (hits.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { at = clamp(at + (e.key === 'ArrowDown' ? 1 : -1), 0, hits.length - 1); show(); return true; }
      if (e.key === 'Enter' && (e.target === q || e.target === t)) { if (hits[at]) pick(hits[at]); return true; }
      return false;
    };
    q.focus();
  }
  // «تغيير مندوب التوصيل»: كل المندوبين، واللي في الخدمة دلوقتي متعلّم
  function changeBoy(row) {
    if (!open1(row)) return;
    const S = window.AgzaStaff, list = (st.boys || []).filter((x) => x.id !== row.boy_id);
    const p = popup('تغيير مندوب التوصيل · ' + row.no, '<p class="up-who" dir="auto">دلوقتي: <b>' + esc(row.boy || '') + '</b></p>' +
      (list.length ? '<div class="sa-boys">' + list.map((x) => '<button type="button" class="sa-boy" data-boy="' + esc(x.id) + '"><b dir="auto">' + esc(x.name) + '</b><small>' +
        (S && S.onDuty(x, new Date()) ? 'في الخدمة' : 'مش في وقت شغله') + ' · ' + (Number(x.out) ? 'معاه ' + Number(x.out) + (Number(x.out) === 1 ? ' طلب' : ' طلبات') : 'مفيش معاه طلبات') + '</small></button>').join('') + '</div>'
        : '<p class="ag-muted">مفيش مندوب تاني: «الموظفين ← كروت مندوبين توصيل الطلبات»</p>') +
      '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    const err = (x) => { p.q('.sa-err').textContent = x || ''; };
    p.shade.addEventListener('click', (e) => {
      const x = e.target.closest('[data-boy]');
      if (!x) return;
      const b = list.find((y) => String(y.id) === x.getAttribute('data-boy'));
      rpc('delivery_change', { p: { sale_id: row.id, boy_id: b.id } }).then(() => {
        close(p); say('الفاتورة ' + row.no + ' بقت مع «' + b.name + '»', 'ag-ok');
        return Promise.all([load(row.id), loadBoys()]);
      }).catch((e2) => { if (e2.message !== '401') err(e2.message); });
    });
    const bs = Array.prototype.slice.call(p.shade.querySelectorAll('[data-boy]'));
    p.key = (e) => {
      const i = bs.indexOf(document.activeElement);
      if (/^Arrow/.test(e.key) && bs.length) { bs[clamp(i + (e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? 1 : -1), 0, bs.length - 1)].focus(); return true; }
      return false;
    };
    if (bs[0]) bs[0].focus(); else p.q('[data-close]').focus();
  }
  // «طباعة الفاتورة»: نفس إيصال البيع (العنوان والتليفونات والمندوب، والمتوقع والفكة)
  function receiptOf(d) {
    const mmyy = (x) => (x ? String(x).slice(5, 7) + '/' + String(x).slice(2, 4) : '');
    // الضريبة = الصافى − (المجموع − الخصم): التفاصيل مابترجعهاش لوحدها
    return { kind: 'sale', how: 'delivery', no: d.no, at: d.at, seller: d.by || '', gross: cents(d.subtotal), disc: cents(d.discount),
      vat: Math.max(0, cents(d.total) - cents(d.subtotal) + cents(d.discount) - cents(d.fee)), total: cents(d.total),
      paid: cents(d.expected), change: cents(d.change_out), pays: [], cust: { name: (d.title ? d.title + ' ' : '') + (d.customer || '') },
      hd: { where: d.address || '', more: d.more || '', phones: d.phones || [], boy: d.boy || '' },
      lines: (d.lines || []).map((l) => {
        const parts = Math.max(1, Number(l.parts) || 1), q = Number(l.qty) || 0, packs = Math.trunc(q / parts);
        return { id: l.item_id, name: l.name, price: q ? Math.round(Number(l.total) / q * parts * 100) : 0, packs, units: parts > 1 ? Math.round((q - packs * parts) * 100) / 100 : 0,
          parts, unit: l.unit, total: cents(l.total), x: mmyy(l.expiry) };
      }) };
  }
  function printOne(row) {
    if (!row) return;
    Promise.all([rpc('delivery_detail', { p_id: row.id }), info()]).then(([d, i]) => { if (window.AgzaReceipt) window.AgzaReceipt.print(receiptOf(d), i || {}, home); }).catch(fail);
  }
  // الاسكانر بيكتب رقم الفاتورة من الإيصال وبعده Enter: طلب واحد بالرقم ده يفتح «اتمام التوصيل»
  function scan() {
    const q = ascii(($q('#hdFind') || {}).value || '').trim().toUpperCase();
    if (!/^[A-Z]+-\d{4}-\d+$/.test(q)) return false;
    const hit = (st.list || []).filter((r) => String(r.no || '').toUpperCase() === q);
    if (hit.length === 1) { st.sel = rows().indexOf(hit[0]); render(); if (open1(hit[0])) done(hit[0]); else say('الطلب ده اتسلم قبل كده', 'ag-err'); }
    else { say('مفيش طلب توصيل لسه برّه بالرقم ده', 'ag-err'); $q('#hdFind').select(); }
    return true;
  }

  function open(u) {
    ui = u;
    if (st && st.timer) clearInterval(st.timer);
    st = { list: null, sel: 0, pops: [], busy: false, all: false, boy: '', boys: [], info: null, timer: 0, lines: null, linesFor: null };
    u.openWindow('مبيعات توصيل لم تسلم', html(), 'undelivered');
    const body = u.body();
    $q('.hdp-list').tabIndex = 0;
    const act = (a) => {
      const r = here();
      if (a === 'exit') u.closeWindow();
      else if (a === 'done') done(r);
      else if (a === 'cust') changeCust(r);
      else if (a === 'boy') changeBoy(r);
      else if (a === 'print') printOne(r);
    };
    st.act = act;
    body.addEventListener('click', (e) => {
      if (!mine() || e.target.closest('.sa-shade')) return;
      const b = e.target.closest('[data-act]');
      if (b) { if (!b.disabled) act(b.getAttribute('data-act')); return; }
      const tr = e.target.closest('.hdp-list tr[data-k]');
      if (tr) { st.sel = Number(tr.getAttribute('data-k')); say(''); render(); home(); }
    });
    body.addEventListener('dblclick', (e) => { if (mine() && !st.pops.length && e.target.closest('.hdp-list tr[data-k]')) act('done'); });
    $q('#hdFind').addEventListener('input', () => { st.sel = 0; say(''); render(); });
    $q('#hdBoy').addEventListener('change', (e) => { st.boy = e.target.value; st.sel = 0; render(); });
    $q('#hdAll').addEventListener('change', (e) => { st.all = e.target.checked; st.sel = 0; st.list = null; render(); load(); });
    render();
    home();
    loadBoys();
    load().then(() => { const a = document.activeElement; if (!(a && a.matches('input[type="search"]') && ui.win() && ui.win().contains(a))) home(); });   // راح يكتب قبل ما القايمة توصل: المؤشر بيفضل معاه
    // بتتحدّث لوحدها كل 15 ثانية: الطلبات اللي بتتباع على أجهزة تانية بتظهر هنا
    const me = st;
    st.timer = setInterval(() => {
      if (st !== me) { clearInterval(me.timer); return; }
      if (mine() && !st.pops.length && !st.busy && document.visibilityState === 'visible') { const r = here(); load(r ? r.id : null); }
    }, 15000);
  }
  window.AgzaScreens.undelivered = open;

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
    const inFind = e.target && e.target.id === 'hdFind';
    // الأسهم في القايمة المنسدلة («مندوب التوصيل») بتغيّر اختيارها، مش السطر
    if (e.target && e.target.tagName === 'SELECT') return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) { stop(); st.sel = clamp(st.sel + step, 0, Math.max(0, rows().length - 1)); say(''); render(); return; }
    if (e.key === 'Enter' && inFind && scan()) { stop(); return; }
    const k = { F5: 'print', F6: 'cust', F7: 'boy' }[e.key] || (e.key === 'Enter' ? 'done' : '');
    if (k) { stop(); const b = $q('[data-act="' + k + '"]'); if (b && !b.disabled) st.act(k); }
  }, true);
})();
