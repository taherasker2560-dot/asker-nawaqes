/* أجزا، المرحلة 4 (2026-12-08): قايمة «معاملات النقدية» زي فارما فلاي، على دفتر أجزا.
   «تسليم خزينة النقدية» (Ctrl+D): الكاشير بيعد الدرج من غير ما يشوف المفروض (زي فارما فلاي)، و«*» = عد الفئات، و«المبلغ الذى سيبقى»
     فكّة في الدرج. المالك والمدير بيشوفوا المتوقع والعجز / الزيادة. الدرج = خزنة طريقة الدفع «كاش»، والخزنة اللي بتستلم = الرئيسية.
   «متابعة خزينة النقدية» (Ctrl+F): الورديات الأحدث الأول (المتوقع والفعلي والفرق)، و«تفاصيل الوردية» و«تعديل القيمة» و«طباعة».
   «مدفوعات نقدية»: «سداد مشتريات» (فواتير المورد اللي لسه، والمختار بيتعلّم «مسددة») و«متنوعة» (مصروف ببند، أو سحب لصاحب المنشأة).
   «استلام نقدية»: «مبيعات آجلة» (تحصيل من عميل آجل، الكاشير كمان، بيدخل الدرج) و«متنوعة» (مقبوضات ببند، أو تمويل من صاحب المنشأة).
   و«تعريف مجالات المصروفات والمقبوضات» و«تحويل نقدية بين الحسابات» و«الحسابات النقدية والبنوك» (النقدية / البنوك، و«الحركة»)،
   و«نتيجة الشيكات». 🎤 في خانات البحث والملاحظات. الدفتر: ph.handover_info / cash_handover / shift_list / … (202612080100). */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia || { mic: () => '', dictate: () => '', hush: () => {}, soundNames: () => [] };
  const KINDS = ['cash-handover', 'cash-follow', 'cash-pay', 'cash-receive', 'cash-collect', 'cash-supplier', 'cash-cats', 'cash-transfer', 'cash-accounts', 'cash-checks'];
  const DENOMS = [200, 100, 50, 20, 10, 5, 1, 0.5, 0.25];
  let ui = null;
  let pops = [];
  let keyFor = null;      // مفاتيح الشاشة المفتوحة (من غير شباك صغير)

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => iso(new Date());
  const monthStart = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-01'; };
  const dmy = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (s || ''); };
  const stamp = (t) => (ui && t ? ui.when(t) : '—');
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٫,]/g, (c) => (c === '٫' ? '.' : ''));
  const amount = (v) => { const t = ascii(v).trim(); return t === '' ? null : (/^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN); };
  const words = (t) => ascii(t).replace(/[*(),.%\\]/g, ' ').split(/\s+/).filter(Boolean);
  const uuid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)));
  const role = () => (ui && ui.session && ui.session.role) || '';
  const boss = () => /^(owner|manager)$/.test(role());
  const kindNow = () => { const w = ui && ui.win(); return w ? w.getAttribute('data-kind') : ''; };
  const mine = () => KINDS.indexOf(kindNow()) >= 0;
  const $q = (s) => { const w = ui && ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const signed = (n) => { const v = Number(n || 0); return '<b class="' + (v < 0 ? 'cs-neg' : v > 0 ? 'cs-pos' : '') + '" dir="ltr">' + money(v) + '</b>'; };
  const gap = (n) => { const v = Number(n || 0); return v < 0 ? 'عجز ' + money(-v) : v > 0 ? 'زيادة ' + money(v) : 'مظبوط'; };

  function flash(text, bad) {
    const m = $q('#csMsg');
    if (!m) return;
    m.textContent = text || '';
    m.className = 'it-msg' + (bad ? ' ag-err' : text ? ' ag-ok' : '');
  }
  function fail(e) { if (e && e.message !== '401' && mine()) flash(e.message, true); }
  function denied(title, who) {
    ui.openWindow(title, '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي ' + who + '</p><p>دورك (' + esc(role()) + ') مايفتحهاش.</p></div>', 'cash-denied');
  }
  function shell(title, kind, inner) {
    pops = [];
    keyFor = null;
    ui.openWindow(title, '<div class="cs">' + inner + '<p id="csMsg" class="it-msg" role="status"></p><div class="sa-pops"></div></div>', kind);
    const body = ui.body();
    // كل خانة رقم: الضغطة بتعلّم الرقم كله، فالكتابة بتبدّله (زي خانات السيستم)
    body.addEventListener('focusin', (e) => { const t = e.target; if (t.matches && t.matches('input[inputmode="decimal"]')) setTimeout(() => { if (document.activeElement === t) t.select(); }, 0); });
    body.addEventListener('click', (e) => { if (e.target.closest('[data-act="exit"]') && !e.target.closest('.sa-pop')) ui.closeWindow(); });
    return body;
  }
  // Enter بيودّي للخانة اللي بعدها، وآخر خانة بتحفظ
  function enterNext(e, ids, save) {
    if (e.key !== 'Enter' || e.ctrlKey || e.altKey) return false;
    const t = e.target, list = ids.map((id) => $q('#' + id)).filter((x) => x && !x.disabled && x.offsetParent !== null);
    const i = list.indexOf(t);
    if (i < 0) return false;
    if (i === list.length - 1) { save(); return true; }
    list[i + 1].focus();
    return true;
  }

  // ------------------------------------------------------------------ الشبابيك الصغيرة
  function popup(name, title, inner, wide) {
    const host = $q('.sa-pops');
    const shade = document.createElement('div');
    shade.className = 'sa-shade';
    shade.innerHTML = '<div class="sa-pop' + (wide ? ' wide' : '') + '" role="dialog" aria-label="' + esc(title) + '" data-name="' + name + '">' +
      '<div class="sa-popbar"><b>' + esc(title) + '</b><button type="button" class="sa-x1" data-close aria-label="قفل">×</button></div><div class="sa-in">' + inner + '</div></div>';
    host.appendChild(shade);
    const w = shade.firstChild;
    const p = { name, w, shade, key: null, esc: null, q: (s) => w.querySelector(s), err: (t) => { const x = w.querySelector('.sa-err'); if (x) x.textContent = t || ''; } };
    w.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) { if (p.esc) p.esc(); else close(p); } });
    w.addEventListener('focusin', (e) => { const t = e.target; if (t.matches && t.matches('input[inputmode="decimal"]')) setTimeout(() => { if (document.activeElement === t) t.select(); }, 0); });
    pops.push(p);
    return p;
  }
  function close(p) {
    const i = pops.indexOf(p);
    if (i < 0) return;
    M.hush();
    pops.splice(i, 1);
    p.shade.remove();
    if (p.back && p.back.focus) setTimeout(() => p.back.focus(), 0);
  }
  const top = () => pops[pops.length - 1];
  // «تأكيد»: «لا» عليها المؤشر زي أسئلة فارما فلاي؛ Y / N والأسهم وEnter
  function ask(text, yes) {
    const back = document.activeElement;
    const p = popup('ask', 'تأكيد', '<p class="sa-qtext">' + esc(text) + '</p><div class="sa-acts"><button type="button" class="it-btn" data-yes>نعم</button><button type="button" class="it-btn it-soft" data-no>لا</button></div>');
    p.back = back;
    const y = p.q('[data-yes]'), n = p.q('[data-no]');
    y.onclick = () => { p.back = null; close(p); yes(); };
    n.onclick = () => close(p);
    n.focus();
    p.key = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (e.code === 'KeyY') { y.click(); return true; }
      if (e.code === 'KeyN') { n.click(); return true; }
      if (e.key === 'Enter') { (document.activeElement === y ? y : n).click(); return true; }
      return false;
    };
  }
  function printEl(el) {
    document.body.classList.add('cd-printing');
    el.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); el.classList.remove('cd-print'); }
  }

  // ------------------------------------------------------------------ الحسابات (للاختيار)
  let accounts = [];
  function loadAccounts() { return rpc('cash_accounts_list').then((r) => { accounts = r || []; return accounts; }); }
  function accountOptions(sel, onlyActive) {
    const list = accounts.filter((a) => !onlyActive || a.active);
    const group = (tab, label) => {
      const g = list.filter((a) => a.tab === tab);
      return g.length ? '<optgroup label="' + label + '">' + g.map((a) => '<option value="' + a.id + '"' + (String(a.id) === String(sel) ? ' selected' : '') + '>' +
        esc(a.name) + ' (' + money(a.balance) + ')</option>').join('') + '</optgroup>' : '';
    };
    return group('cash', 'النقدية') + group('bank', 'البنوك');
  }
  const accName = (id) => (accounts.find((a) => String(a.id) === String(id)) || {}).name || '';
  const safeId = () => { const s = accounts.find((a) => a.safe && a.active) || accounts.find((a) => a.active && !a.drawer) || accounts.find((a) => a.active); return s ? s.id : ''; };

  // ------------------------------------------------------------------ «تسليم خزينة النقدية» (Ctrl+D)
  function denomsPopup(onTake) {
    const p = popup('denoms', 'عد الفئات',
      '<table class="cs-den"><thead><tr><th>الفئة</th><th>العدد</th><th>القيمة</th></tr></thead><tbody>' +
      DENOMS.map((d, i) => '<tr><td dir="ltr">' + d + '</td><td><input data-d="' + i + '" inputmode="decimal" dir="ltr" autocomplete="off"></td><td dir="ltr" data-v="' + i + '"></td></tr>').join('') +
      '</tbody></table><div class="sa-f huge"><span>المجموع</span><output data-total dir="ltr">0.00</output></div><p class="sa-err ag-err"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-take>تمام</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    p.back = $q('#chCounted');
    const boxes = Array.prototype.slice.call(p.w.querySelectorAll('input[data-d]'));
    const sum = () => {
      let t = 0, bad = false;
      boxes.forEach((b, i) => {
        const n = amount(b.value);
        if (n !== null && (isNaN(n) || n % 1)) bad = true;
        const v = n && !isNaN(n) ? n * DENOMS[i] : 0;
        t += v;
        p.q('[data-v="' + i + '"]').textContent = v ? money(v) : '';
      });
      p.q('[data-total]').textContent = money(t);
      p.err(bad ? 'العدد رقم صحيح' : '');
      return bad ? NaN : Math.round(t * 100) / 100;
    };
    p.w.addEventListener('input', sum);
    const take = () => { const t = sum(); if (isNaN(t)) return; p.back = null; close(p); onTake(t); };
    p.q('[data-take]').onclick = take;
    p.key = (e) => {
      if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return false;
      const i = boxes.indexOf(document.activeElement);
      if (e.key === 'Enter' && (i < 0 || i === boxes.length - 1)) { if (document.activeElement && document.activeElement.hasAttribute('data-close')) return false; take(); return true; }
      const j = i + (e.key === 'ArrowUp' ? -1 : 1);
      if (i >= 0 && boxes[j]) { boxes[j].focus(); return true; }
      return e.key === 'Enter';
    };
    boxes[0].focus();
  }

  function openHandover(u) {
    ui = u;
    const big = boss();
    const st = { info: null, uuid: uuid(), busy: false };
    const body = shell('تسليم خزينة النقدية', 'cash-handover',
      '<div class="cs-facts">' +
        '<div><span>الخزينة</span><b id="chDrawer">…</b></div><div><span>هتتسلم لـ</span><b id="chSafe">…</b></div>' +
        '<div><span>الوردية</span><b id="chShift" dir="ltr">…</b></div><div><span>من</span><b id="chSince" dir="ltr">…</b></div>' +
        '<div><span>فواتير البيع في الوردية</span><b id="chSales" dir="ltr">…</b></div>' +
        (big ? '<div class="cs-exp"><span>المفروض يكون في الدرج</span><b id="chExpected" dir="ltr">…</b></div>' : '') +
      '</div>' +
      '<div class="cs-form">' +
        '<div class="cs-count"><label class="sa-f huge"><span>المبلغ الموجود فعلًا في الدرج</span><input id="chCounted" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
          '<button type="button" class="it-btn it-soft" data-act="denoms"><kbd>*</kbd> عد الفئات</button></div>' +
        '<label class="sa-f big"><span>المبلغ الذى سيبقى في الدرج (فكّة)</span><input id="chLeft" inputmode="decimal" dir="ltr" autocomplete="off" value="0"></label>' +
        '<div class="sa-f big"><span>هيتسلم للخزنة</span><output id="chGive" dir="ltr">—</output></div>' +
        (big ? '<div class="sa-f big"><span>العجز / الزيادة</span><output id="chDiff" dir="ltr">—</output></div>' : '') +
      '</div>' +
      (big ? '' : '<p class="it-hint">اعد اللي في الدرج واكتبه: البرنامج بيقارنه بالمبيعات، والمالك بيشوف النتيجة.</p>') +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-act="save">تسليم <kbd>Enter</kbd></button>' +
        (big ? '<button type="button" class="it-btn it-soft" data-act="follow">متابعة خزينة النقدية <kbd dir="ltr">Ctrl+F</kbd></button>' : '') +
        '<span class="it-sp"></span><button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div>');
    const counted = $q('#chCounted'), left = $q('#chLeft');
    const calc = () => {
      const c = amount(counted.value), l = amount(left.value) || 0;
      $q('#chGive').textContent = c === null || isNaN(c) || isNaN(l) ? '—' : money(c - l);
      if (big) {
        const d = $q('#chDiff');
        if (c === null || isNaN(c) || !st.info || st.info.expected == null) { d.textContent = '—'; d.className = ''; return; }
        const v = Math.round((c - Number(st.info.expected)) * 100) / 100;
        d.textContent = gap(v);
        d.className = v < 0 ? 'short' : '';
      }
    };
    const load = () => rpc('handover_info').then((r) => {
      if (kindNow() !== 'cash-handover') return;
      st.info = r || {};
      if (!st.info.drawer) { flash('مفيش درج للكاش: طريقة الدفع «كاش» مش مربوطة بخزنة', true); return; }
      $q('#chDrawer').textContent = st.info.drawer;
      $q('#chSafe').textContent = st.info.safe || 'مفيش خزنة تستلم';
      $q('#chShift').textContent = st.info.shift_no == null ? 'جديدة' : st.info.shift_no;
      $q('#chSince').textContent = stamp(st.info.since);
      $q('#chSales').textContent = st.info.sales == null ? '0' : st.info.sales;
      if (big) $q('#chExpected').textContent = money(st.info.expected);
      calc();
    }).catch(fail);
    const save = () => {
      if (st.busy) return;
      const c = amount(counted.value), l = amount(left.value) || 0;
      if (c === null || isNaN(c)) { flash('اكتب المبلغ اللي اتعد في الدرج', true); counted.focus(); return; }
      if (isNaN(l) || l > c) { flash('المبلغ اللي هيفضل لازم من صفر لحد اللي اتعد', true); left.focus(); return; }
      ask('تسليم الدرج: اتعد ' + money(c) + (l ? '، ويفضل ' + money(l) + ' فكّة' : '') + '، والخزنة «' + (st.info && st.info.safe || '') + '» تستلم ' + money(c - l) + '؟', () => {
        st.busy = true;
        rpc('cash_handover', { p: { counted: c, left: l, client_uuid: st.uuid } }).then((r) => {
          st.busy = false;
          if (kindNow() !== 'cash-handover') return;
          st.uuid = uuid();
          flash('اتسلمت الوردية ' + r.shift_no + ': الخزنة «' + (r.safe || (st.info && st.info.safe) || '') + '» استلمت ' + money(Number(r.counted) - Number(r.left || 0)) +
            (Number(r.left) ? '، وفضل في الدرج ' + money(r.left) : '') + (r.diff != null ? ' · المتوقع ' + money(r.expected) + ' · ' + gap(r.diff) : ''));
          counted.value = ''; left.value = '0';
          load();
          counted.focus();
        }).catch((e) => { st.busy = false; fail(e); });
      });
    };
    body.addEventListener('input', calc);
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || e.target.closest('.sa-pop')) return;
      const a = b.getAttribute('data-act');
      if (a === 'save') save();
      else if (a === 'denoms') denomsPopup((t) => { counted.value = String(t); calc(); left.focus(); });
      else if (a === 'follow') openFollow(ui);
    });
    keyFor = (e) => {
      if ((e.key === '*' || e.code === 'NumpadMultiply') && (e.target === counted || !e.target.matches('input, select, textarea'))) {
        denomsPopup((t) => { counted.value = String(t); calc(); left.focus(); });
        return true;
      }
      return enterNext(e, ['chCounted', 'chLeft'], save);
    };
    load();
    counted.focus();
  }

  // ------------------------------------------------------------------ «متابعة خزينة النقدية» (Ctrl+F)
  function openFollow(u) {
    ui = u;
    if (!boss()) { denied('متابعة خزينة النقدية', 'للمالك والمدير'); return; }
    const st = { rows: [], sel: 0, more: true };
    const body = shell('متابعة خزينة النقدية', 'cash-follow',
      '<p class="cs-sub">الخزينة: <b id="cfDrawer">…</b> · الورديات الأحدث الأول، والشغالة متوقعها = اللي في الدرج دلوقتي</p>' +
      '<div class="cd-main"><div class="cd-gridwrap"><table class="cd-grid cs-grid"><thead><tr><th>الوردية</th><th>البداية</th><th>النهاية</th>' +
        '<th class="num">المتوقع</th><th class="num">الفعلي</th><th class="num">الفرق</th><th class="num">فضل في الدرج</th><th>استلمتها</th><th>المستخدم</th><th>الجهاز</th></tr></thead>' +
        '<tbody id="cfRows"></tbody></table></div>' +
        '<div class="cd-side cd-noprint"><button type="button" class="it-btn" data-act="detail">تفاصيل الوردية <kbd>Enter</kbd></button>' +
          '<button type="button" class="it-btn" data-act="fix">تعديل القيمة</button>' +
          '<button type="button" class="it-btn" data-act="hand">تسليم خزينة النقدية <kbd dir="ltr">Ctrl+D</kbd></button>' +
          '<button type="button" class="it-btn it-soft" data-act="more">ورديات أقدم</button>' +
          '<button type="button" class="it-btn" data-act="print">طباعة</button>' +
          '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div></div>');
    const tb = $q('#cfRows');
    const rowHtml = (r, i) => '<tr data-i="' + i + '" class="' + (r.open ? 'open' : '') + (i === st.sel ? ' sel' : '') + '">' +
      '<td dir="ltr">' + esc(r.no) + (r.open ? ' <span class="cs-tag">شغالة</span>' : '') + '</td><td dir="ltr">' + esc(stamp(r.start)) + '</td>' +
      '<td dir="ltr">' + (r.open ? '—' : esc(stamp(r.end))) + '</td><td class="num">' + (r.expected == null ? '—' : money(r.expected)) + '</td>' +
      '<td class="num">' + (r.counted == null ? '—' : money(r.counted)) + '</td><td class="num">' + (r.diff == null ? '—' : signed(r.diff)) + '</td>' +
      '<td class="num">' + (r.open || r.left == null ? '—' : money(r.left)) + '</td><td dir="auto">' + esc(r.safe || '') + '</td>' +
      '<td dir="auto">' + esc(r.user || '') + '</td><td dir="auto">' + esc(r.machine || '') + '</td></tr>';
    const draw = () => {
      tb.innerHTML = st.rows.length ? st.rows.map(rowHtml).join('') : '<tr><td colspan="10" class="ag-muted">مفيش ورديات لسه</td></tr>';
      const on = tb.querySelector('tr.sel');
      if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
      $q('[data-act="more"]').disabled = !st.more;
    };
    const load = (older) => {
      const last = st.rows[st.rows.length - 1];
      return rpc('shift_list', { p: older && last ? { before_id: last.id } : {} }).then((r) => {
        if (kindNow() !== 'cash-follow') return;
        $q('#cfDrawer').textContent = (r && r.drawer) || '—';
        const got = (r && r.rows) || [];
        st.rows = older ? st.rows.concat(got) : got;
        st.more = got.length >= 300;
        if (!older) st.sel = Math.min(st.sel, Math.max(0, st.rows.length - 1));
        draw();
      }).catch(fail);
    };
    const cur = () => st.rows[st.sel];
    const detail = () => { const r = cur(); if (r) shiftDetail(r); };
    const fix = () => {
      const r = cur();
      if (!r) return;
      if (r.open) { flash('الوردية دي لسه شغالة: سلّمها الأول («تسليم خزينة النقدية»)', true); return; }
      const p = popup('fix', 'تعديل القيمة: الوردية ' + r.no,
        '<div class="sa-two"><div class="sa-f"><span>المتوقع</span><output dir="ltr">' + money(r.expected) + '</output></div>' +
        '<div class="sa-f"><span>الفعلي المسجل</span><output dir="ltr">' + money(r.counted) + '</output></div></div>' +
        '<label class="sa-f huge"><span>العد الفعلي الصح</span><input data-new inputmode="decimal" dir="ltr" autocomplete="off" value="' + esc(r.counted) + '"></label>' +
        '<p class="sa-tip">الفرق بيتسجل حركة على «' + esc(r.safe || 'الخزنة اللي استلمت') + '» (زي تصحيح فارما فلاي).</p><p class="sa-err ag-err"></p>' +
        '<div class="sa-acts"><button type="button" class="it-btn" data-ok>حفظ</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      p.back = tb;
      const box = p.q('[data-new]');
      const ok = () => {
        const v = amount(box.value);
        if (v === null || isNaN(v)) { p.err('اكتب الرقم'); box.focus(); return; }
        if (v === Number(r.counted)) { p.err('نفس القيمة: مفيش تعديل'); return; }
        ask('تعديل الوردية ' + r.no + ' من ' + money(r.counted) + ' لـ ' + money(v) + '؟ «' + (r.safe || '') + '» هتتعدل بـ ' + money(v - Number(r.counted)), () => {
          rpc('fix_shift_count', { p: { shift_id: r.id, counted: v } }).then((x) => {
            close(p);
            flash('اتعدلت الوردية ' + x.shift_no + ': الفعلي ' + money(x.counted) + ' · ' + gap(x.diff));
            load(false);
          }).catch((e) => { if (pops.indexOf(p) >= 0) p.err(e.message); else fail(e); });
        });
      };
      p.q('[data-ok]').onclick = ok;
      p.key = (e) => { if (e.key === 'Enter' && e.target === box) { ok(); return true; } return false; };
      box.focus();
    };
    tb.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-i]'); if (tr) { st.sel = Number(tr.getAttribute('data-i')); draw(); } });
    tb.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-i]'); if (tr) { st.sel = Number(tr.getAttribute('data-i')); detail(); } });
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || e.target.closest('.sa-pop')) return;
      const a = b.getAttribute('data-act');
      b.blur();                                   // Enter بعدها = «تفاصيل الوردية» زي فارما فلاي، مش الزرار تاني
      if (a === 'detail') detail();
      else if (a === 'fix') fix();
      else if (a === 'hand') openHandover(ui);
      else if (a === 'more') load(true);
      else if (a === 'print') printEl($q('.cs'));
    });
    keyFor = (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 15, PageUp: -15 }[e.key];
      if (step && st.rows.length) { st.sel = Math.max(0, Math.min(st.rows.length - 1, st.sel + step)); draw(); return true; }
      if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) { detail(); return true; }
      return false;
    };
    load(false);
  }
  function shiftDetail(r) {
    const p = popup('detail', 'تفاصيل الوردية ' + r.no, '<p class="sa-count">بحسب…</p>', true);
    rpc('shift_detail', { p_shift: r.id }).then((d) => {
      if (pops.indexOf(p) < 0) return;
      const s = d.shift || {};
      p.q('.sa-in').innerHTML =
        '<div class="cs-facts"><div><span>من</span><b dir="ltr">' + esc(stamp(s.start)) + '</b></div><div><span>لحد</span><b dir="ltr">' + (s.open ? 'شغالة' : esc(stamp(s.end))) + '</b></div>' +
        '<div><span>فكّة البداية</span><b dir="ltr">' + money(s.opening) + '</b></div>' +
        (s.open ? '' : '<div><span>المتوقع</span><b dir="ltr">' + money(s.expected) + '</b></div><div><span>الفعلي</span><b dir="ltr">' + money(s.counted) + '</b></div>' +
          '<div><span>الفرق</span>' + signed(s.diff) + '</div>') + '</div>' +
        '<table class="ag-table cs-heads"><thead><tr><th>البند</th><th>العدد</th><th class="num">المبلغ</th></tr></thead><tbody>' +
          (d.heads || []).map((h) => '<tr><td dir="auto">' + esc(h.head) + '</td><td dir="ltr">' + h.n + '</td><td class="num">' + signed(h.total) + '</td></tr>').join('') +
          '<tr class="cs-sum"><td>الإجمالي</td><td dir="ltr">' + (d.n || 0) + '</td><td class="num">' + signed(d.total) + '</td></tr></tbody></table>' +
        '<div class="cd-rwrap cs-detail"><table class="cd-rtable"><thead><tr><th>اليوم</th><th>الوقت</th><th>البند</th><th>البيان</th><th class="num">داخل</th><th class="num">خارج</th><th>بواسطة</th></tr></thead><tbody>' +
          ((d.rows || []).length ? d.rows.map((x) => '<tr><td dir="ltr">' + esc(dmy(x.day)) + '</td><td dir="ltr">' + esc(x.time) + '</td><td dir="auto">' + esc(x.head) + '</td>' +
            '<td dir="auto">' + esc(x.note || '') + '</td><td class="num">' + (Number(x.in) ? money(x.in) : '') + '</td><td class="num">' + (Number(x.out) ? money(x.out) : '') + '</td>' +
            '<td dir="auto">' + esc(x.by || '') + '</td></tr>').join('') : '<tr><td colspan="7" class="ag-muted">مفيش حركات في الوردية دي</td></tr>') +
        '</tbody></table></div>' +
        '<div class="sa-acts cd-noprint"><button type="button" class="it-btn" data-print>طباعة</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>';
      p.q('[data-print]').onclick = () => printEl(p.w);
      p.q('[data-close]').focus();
    }).catch((e) => { if (pops.indexOf(p) >= 0) p.q('.sa-in').innerHTML = '<p class="ag-err">' + esc(e.message) + '</p><div class="sa-acts"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>'; });
  }

  // ------------------------------------------------------------------ «متنوعة»: مدفوعات واستلام
  const MISC = {
    pay: { title: 'مدفوعات نقدية متنوعة', kind: 'cash-pay', cat: 'out', fn: 'save_misc_payment', acc: 'يتخصم من',
      kinds: [['expense', 'مصروفات (بند)'], ['owner', 'سحب / الدفع لصاحب المنشأة']], catLabel: 'بند المدفوعات' },
    rec: { title: 'استلام نقدية متنوعة', kind: 'cash-receive', cat: 'in', fn: 'save_misc_receipt', acc: 'يتضاف لـ',
      kinds: [['revenue', 'مقبوضات (بند)'], ['owner', 'تمويل من صاحب المنشأة']], catLabel: 'بند المقبوضات' }
  };
  function openMisc(u, which) {
    ui = u;
    const c = MISC[which];
    if (!boss()) { denied(c.title, 'للمالك والمدير'); return; }
    const st = { uuid: uuid(), cats: [], busy: false };
    const body = shell(c.title, c.kind,
      '<div class="cs-kinds" role="radiogroup" aria-label="العملية">' + c.kinds.map((k, i) =>
        '<label class="' + (i ? '' : 'on') + '"><input type="radio" name="cmKind" value="' + k[0] + '"' + (i ? '' : ' checked') + '>' + k[1] + '</label>').join('') + '</div>' +
      '<div class="cs-fields">' +
        '<label class="it-f" id="cmCatWrap"><span>' + c.catLabel + '</span><select id="cmCat"></select></label>' +
        '<label class="it-f"><span>المبلغ</span><input id="cmAmount" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
        '<label class="it-f"><span>' + c.acc + '</span><select id="cmAcc"></select></label>' +
        '<div class="mic-row"><label class="it-f"><span>ملاحظات</span><input id="cmNote" maxlength="300" dir="auto" autocomplete="off"></label>' + M.dictate('#cmNote', 'قول الملاحظة') + '</div>' +
      '</div>' +
      '<p class="it-hint" id="cmHint"></p>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-act="save">حفظ <kbd>Enter</kbd></button>' +
        '<button type="button" class="it-btn it-soft" data-act="cats">تعريف البنود</button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div>' +
      '<h3 class="cs-h">اللي اتسجل دلوقتي</h3><table class="ag-table cs-done"><tbody id="cmDone"><tr><td class="ag-muted">لسه</td></tr></tbody></table>');
    const kindVal = () => (body.querySelector('input[name="cmKind"]:checked') || {}).value;
    const showKind = () => {
      const withCat = kindVal() !== 'owner';
      $q('#cmCatWrap').hidden = !withCat;
      Array.prototype.forEach.call(body.querySelectorAll('.cs-kinds label'), (l) => l.classList.toggle('on', l.querySelector('input').checked));
      $q('#cmHint').textContent = withCat ? (st.cats.length ? '' : 'مفيش بنود ' + (c.cat === 'out' ? 'مدفوعات' : 'مقبوضات') + ': اعملها من «تعريف البنود»')
        : (which === 'pay' ? 'السحب لصاحب المنشأة مش مصروف: مابيدخلش في المكسب والخسارة' : 'التمويل من صاحب المنشأة مش إيراد: مابيدخلش في المكسب والخسارة');
    };
    const fillAcc = (sel) => { $q('#cmAcc').innerHTML = accountOptions(sel || $q('#cmAcc').value || safeId(), true); };
    const load = () => Promise.all([rpc('cash_categories_list'), loadAccounts()]).then(([cats]) => {
      if (kindNow() !== c.kind) return;
      st.cats = (cats || []).filter((x) => x.kind === c.cat && x.active);
      $q('#cmCat').innerHTML = st.cats.map((x) => '<option value="' + x.id + '">' + esc(x.name) + '</option>').join('');
      fillAcc();
      showKind();
    }).catch(fail);
    const save = () => {
      if (st.busy) return;
      const k = kindVal(), a = amount($q('#cmAmount').value), acc = $q('#cmAcc').value, cat = $q('#cmCat').value;
      if (k !== 'owner' && !cat) { flash('اختار البند (أو اعمله من «تعريف البنود»)', true); return; }
      if (!a || isNaN(a) || a <= 0) { flash('اكتب المبلغ', true); $q('#cmAmount').focus(); return; }
      if (!acc) { flash('اختار الحساب', true); return; }
      const what = k === 'owner' ? c.kinds[1][1] : ($q('#cmCat').selectedOptions[0] || {}).textContent;
      ask(what + ': ' + money(a) + ' ' + (which === 'pay' ? 'من' : 'في') + ' «' + accName(acc) + '»؟', () => {
        st.busy = true;
        const body2 = { kind: k, amount: a, account_id: Number(acc), note: $q('#cmNote').value, client_uuid: st.uuid };
        if (k !== 'owner') body2.category_id = Number(cat);
        rpc(c.fn, { p: body2 }).then((r) => {
          st.busy = false;
          if (kindNow() !== c.kind) return;
          st.uuid = uuid();
          flash('اتسجل ' + r.no + (r.balance != null ? ' · رصيد «' + accName(acc) + '» دلوقتي ' + money(r.balance) : ''));
          const done = $q('#cmDone');
          if (done.querySelector('.ag-muted')) done.innerHTML = '';
          done.insertAdjacentHTML('afterbegin', '<tr><td dir="ltr">' + esc(r.no) + '</td><td dir="auto">' + esc(what) + '</td><td class="num" dir="ltr">' + money(a) + '</td>' +
            '<td dir="auto">' + esc(accName(acc)) + '</td><td dir="auto">' + esc($q('#cmNote').value) + '</td></tr>');
          $q('#cmAmount').value = ''; $q('#cmNote').value = '';
          loadAccounts().then(() => { if (kindNow() === c.kind) fillAcc(acc); }).catch(() => {});
          $q('#cmAmount').focus();
        }).catch((e) => { st.busy = false; fail(e); });
      });
    };
    body.addEventListener('change', (e) => { if (e.target.name === 'cmKind') { showKind(); ($q('#cmCatWrap').hidden ? $q('#cmAmount') : $q('#cmCat')).focus(); } });
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || e.target.closest('.sa-pop')) return;
      if (b.getAttribute('data-act') === 'save') save();
      else if (b.getAttribute('data-act') === 'cats') openCats(ui, c.cat);
    });
    keyFor = (e) => enterNext(e, ['cmCat', 'cmAmount', 'cmAcc', 'cmNote'], save);
    load().then(() => { const f = $q('#cmCatWrap').hidden ? $q('#cmAmount') : $q('#cmCat'); if (f) f.focus(); });
  }

  // ------------------------------------------------------------------ «مبيعات آجلة»: تحصيل من عميل
  const CUST = 'id,name,phone,balance,legacy_id,active';
  function findCustomers(q) {
    const t = ascii(q).trim();
    if (/^\d{1,9}$/.test(t)) return ui.call('/v_customer_pick?select=' + CUST + '&or=' + encodeURIComponent('(legacy_id.eq.' + t + ',id.eq.' + t + ')') + '&limit=5');
    const ts = words(t).slice(0, 5);
    if (!ts.length) return Promise.resolve([]);
    const and = encodeURIComponent('(' + ts.map((x) => 'name.ilike.*' + x + '*').join(',') + ')');
    return ui.call('/v_customer_pick?select=' + CUST + '&active=eq.true&and=' + and + '&order=name.asc&limit=12')
      .then((r) => (r && r.length ? r : ui.call('/v_customer_pick?select=' + CUST + '&active=eq.true').then((all) => M.soundNames(t, all, (x) => x.name, 12))));
  }
  function findSuppliers(q) {
    const S = 'id,name,legacy_id,active', t = ascii(q).trim();
    if (/^\d{1,9}$/.test(t)) return ui.call('/suppliers?select=' + S + '&or=' + encodeURIComponent('(legacy_id.eq.' + t + ',id.eq.' + t + ')') + '&limit=5');
    const ts = words(t).slice(0, 5);
    if (!ts.length) return ui.call('/suppliers?select=' + S + '&active=eq.true&order=name.asc&limit=30');
    const and = encodeURIComponent('(' + ts.map((x) => 'name.ilike.*' + x + '*').join(',') + ')');
    return ui.call('/suppliers?select=' + S + '&active=eq.true&and=' + and + '&order=name.asc&limit=30')
      .then((r) => (r && r.length ? r : ui.call('/suppliers?select=' + S + '&active=eq.true').then((all) => M.soundNames(t, all, (x) => x.name, 12))));
  }
  // خانة بحث بنتايج تحتها: الأسهم تختار وEnter ياخد
  function picker(input, hitsBox, find, label, take) {
    let list = [], at = 0, seq = 0, timer = 0;
    const draw = () => {
      hitsBox.classList.toggle('hidden', !list.length);
      hitsBox.innerHTML = list.map((x, i) => '<button type="button" data-k="' + i + '" class="' + (i === at ? 'on' : '') + '">' + label(x) + '</button>').join('');
    };
    const run = () => {
      const my = ++seq, q = input.value;
      if (!q.trim()) { list = []; draw(); return; }
      find(q).then((r) => { if (my !== seq) return; list = r || []; at = 0; draw(); }).catch(fail);
    };
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 200); });
    hitsBox.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) { const x = list[Number(b.getAttribute('data-k'))]; list = []; draw(); take(x); } });
    return {
      key: (e) => {
        if (e.target !== input) return false;
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) { at = Math.max(0, Math.min(list.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))); draw(); return true; }
        if (e.key === 'Enter') {
          clearTimeout(timer);
          if (list[at]) { const x = list[at]; list = []; draw(); take(x); return true; }
          run();
          return true;
        }
        return false;
      },
      clear: () => { list = []; draw(); }
    };
  }
  function openCollect(u) {
    ui = u;
    if (!/^(owner|manager|pharmacist|cashier)$/.test(role())) { denied('مبيعات آجلة', 'للصيدلية بس'); return; }
    const big = boss();
    const st = { cust: null, uuid: uuid(), drawer: null, busy: false };
    const body = shell('استلام نقدية: مبيعات آجلة', 'cash-collect',
      '<div class="mic-row cs-find"><label class="it-f"><span>العميل (الاسم أو الكود)</span><input id="ccQ" type="text" dir="auto" autocomplete="off" spellcheck="false"></label>' + M.mic('#ccQ', 'قول اسم العميل') + '</div>' +
      '<div class="sa-hits hidden" id="ccHits"></div>' +
      '<div class="sa-info cs-who" id="ccWho"><p class="ag-muted">اكتب اسم العميل أو كوده واختاره</p></div>' +
      '<div class="cs-fields">' +
        '<label class="it-f"><span>المبلغ المحصّل</span><input id="ccAmount" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
        (big ? '<label class="it-f"><span>يدخل في</span><select id="ccAcc"></select></label>' : '<div class="it-f"><span>يدخل في</span><output id="ccDrawer">…</output></div>') +
        '<label class="it-f"><span>رقم الإيصال</span><input id="ccReceipt" dir="auto" maxlength="40" autocomplete="off"></label>' +
        '<div class="mic-row"><label class="it-f"><span>ملاحظات</span><input id="ccNote" maxlength="300" dir="auto" autocomplete="off"></label>' + M.dictate('#ccNote', 'قول الملاحظة') + '</div>' +
      '</div>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-act="save">تحصيل <kbd>Enter</kbd></button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div>');
    const showWho = () => {
      const c = st.cust;
      $q('#ccWho').innerHTML = c ? '<p class="sa-nm" dir="auto">' + esc(c.name) + (c.legacy_id ? ' <small dir="ltr">كود ' + esc(c.legacy_id) + '</small>' : '') + '</p>' +
        '<div class="sa-facts">' + (c.phone ? '<span>تليفون <b dir="ltr">' + esc(c.phone) + '</b></span>' : '') +
        '<span>المديونية <b dir="ltr" class="' + (Number(c.balance) > 0 ? 'cs-neg' : '') + '">' + money(c.balance) + '</b></span></div>'
        : '<p class="ag-muted">اكتب اسم العميل أو كوده واختاره</p>';
    };
    const take = (c) => {
      st.cust = c;
      $q('#ccQ').value = c.name;
      showWho();
      const a = $q('#ccAmount');
      a.value = Number(c.balance) > 0 ? String(c.balance) : '';
      a.focus();
    };
    const pick = picker($q('#ccQ'), $q('#ccHits'), findCustomers, (x) => '<span dir="auto">' + esc(x.name) + (x.legacy_id ? ' <small dir="ltr">' + esc(x.legacy_id) + '</small>' : '') + '</span>' +
      '<small dir="ltr">' + money(x.balance) + '</small>', take);
    const save = () => {
      if (st.busy) return;
      const c = st.cust, a = amount($q('#ccAmount').value);
      if (!c) { flash('اختار العميل الأول', true); $q('#ccQ').focus(); return; }
      if (!a || isNaN(a) || a <= 0) { flash('اكتب المبلغ', true); $q('#ccAmount').focus(); return; }
      const acc = big ? Number($q('#ccAcc').value) : st.drawer;
      if (!acc) { flash('مفيش درج للكاش يدخل فيه', true); return; }
      const go = () => {
        st.busy = true;
        rpc('post_payment', { p: { kind: 'from_customer', party_id: c.id, amount: a, account_id: acc, receipt_no: $q('#ccReceipt').value.trim() || null,
          note: $q('#ccNote').value.trim() || null, client_uuid: st.uuid } }).then((r) => {
          st.busy = false;
          if (kindNow() !== 'cash-collect') return;
          st.uuid = uuid();
          return ui.call('/v_customer_pick?select=' + CUST + '&id=eq.' + Number(c.id)).then((rows) => {
            const n = (rows || [])[0];
            if (n) { st.cust = n; showWho(); }
            flash('اتسجل ' + r.no + ': اتحصّل ' + money(a) + ' من «' + c.name + '»' + (n ? ' · المديونية دلوقتي ' + money(n.balance) : ''));
            $q('#ccAmount').value = ''; $q('#ccReceipt').value = ''; $q('#ccNote').value = '';
            $q('#ccQ').focus(); $q('#ccQ').select();
          });
        }).catch((e) => { st.busy = false; fail(e); });
      };
      const prompt = 'تحصيل ' + money(a) + ' من «' + c.name + '»' + (big ? ' في «' + accName(acc) + '»' : '') + '؟';
      if (a > Number(c.balance)) ask('المبلغ أكبر من المديونية (' + money(c.balance) + '): الزيادة هتبقى رصيد له. ' + prompt, go); else ask(prompt, go);
    };
    body.addEventListener('click', (e) => { const b = e.target.closest('[data-act="save"]'); if (b && !e.target.closest('.sa-pop')) save(); });
    keyFor = (e) => pick.key(e) || enterNext(e, ['ccAmount', 'ccAcc', 'ccReceipt', 'ccNote'], save);
    rpc('handover_info').then((h) => {
      if (kindNow() !== 'cash-collect') return;
      st.drawer = h && h.drawer_id;
      if (!big) $q('#ccDrawer').textContent = (h && h.drawer) || 'مفيش درج';
    }).catch(fail);
    if (big) loadAccounts().then(() => { if (kindNow() === 'cash-collect') $q('#ccAcc').innerHTML = accountOptions((accounts.find((a) => a.drawer) || {}).id, true); }).catch(fail);
    $q('#ccQ').focus();
  }

  // ------------------------------------------------------------------ «سداد مشتريات»
  function openPaySupplier(u, opts) {
    ui = u;
    if (!boss()) { denied('سداد مشتريات', 'للمالك والمدير'); return; }
    const st = { sup: null, rows: [], picked: new Set(), typed: false, uuid: uuid(), busy: false };
    const body = shell('مدفوعات نقدية: سداد مشتريات', 'cash-supplier',
      '<div class="mic-row cs-find"><label class="it-f"><span>المورد (الاسم أو الرقم)</span><input id="cpQ" type="text" dir="auto" autocomplete="off" spellcheck="false"></label>' + M.mic('#cpQ', 'قول اسم المورد') + '</div>' +
      '<div class="sa-hits hidden" id="cpHits"></div>' +
      '<p class="cs-sub" id="cpWho">اختار المورد: فواتيره اللي لسه هتنزل هنا</p>' +
      '<div class="cd-gridwrap cs-inv"><table class="cd-grid cs-grid"><thead><tr><th><input type="checkbox" id="cpAll" aria-label="الكل"></th><th>رقم الفاتورة</th><th>التاريخ</th><th>النوع</th><th class="num">المبلغ</th></tr></thead>' +
        '<tbody id="cpRows"></tbody></table></div>' +
      '<p class="cs-sub">المختار: <b id="cpN" dir="ltr">0</b> · بمبلغ <b id="cpSel" dir="ltr">0.00</b></p>' +
      '<div class="cs-fields">' +
        '<label class="it-f"><span>المبلغ المدفوع</span><input id="cpAmount" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
        '<label class="it-f"><span>يتدفع من</span><select id="cpAcc"></select></label>' +
        '<label class="it-f"><span>رقم الإيصال</span><input id="cpReceipt" dir="auto" maxlength="40" autocomplete="off"></label>' +
        '<div class="mic-row"><label class="it-f"><span>ملاحظات</span><input id="cpNote" maxlength="300" dir="auto" autocomplete="off"></label>' + M.dictate('#cpNote', 'قول الملاحظة') + '</div>' +
      '</div>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-act="save">سداد <kbd>Enter</kbd></button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div>');
    const tb = $q('#cpRows');
    const selTotal = () => st.rows.filter((r) => st.picked.has(r.doc_type + ':' + r.doc_id)).reduce((a, r) => a + Number(r.total || 0), 0);
    const draw = () => {
      tb.innerHTML = !st.sup ? '' : st.rows.length ? st.rows.map((r) => {
        const k = r.doc_type + ':' + r.doc_id;
        return '<tr data-k="' + esc(k) + '" class="' + (st.picked.has(k) ? 'sel' : '') + '"><td><input type="checkbox"' + (st.picked.has(k) ? ' checked' : '') + ' aria-label="اختار"></td>' +
          '<td dir="ltr">' + esc(r.no || '') + '</td><td dir="ltr">' + esc(dmy(r.day)) + '</td><td>' + esc(r.kind) + '</td><td class="num">' + signed(r.total) + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="ag-muted">كل فواتير المورد ده متعلّم عليها مسددة</td></tr>';
      const t = Math.round(selTotal() * 100) / 100;
      $q('#cpN').textContent = st.picked.size;
      $q('#cpSel').textContent = money(t);
      $q('#cpAll').checked = st.rows.length > 0 && st.picked.size === st.rows.length;
      if (!st.typed) $q('#cpAmount').value = t > 0 ? String(t) : '';
    };
    const loadSup = (s) => rpc('supplier_unsettled', { p_supplier: s.id }).then((r) => {
      if (kindNow() !== 'cash-supplier') return;
      st.sup = s; st.rows = (r && r.rows) || []; st.picked = new Set(); st.typed = false;
      $q('#cpQ').value = s.name;
      $q('#cpWho').innerHTML = '<b dir="auto">' + esc(s.name) + '</b> · المديونية ' + signed(r && r.balance) + ' · فواتير لسه: <b dir="ltr">' + st.rows.length + '</b>';
      draw();
    }).catch(fail);
    const pick = picker($q('#cpQ'), $q('#cpHits'), findSuppliers, (x) => '<span dir="auto">' + esc(x.name) + '</span><small dir="ltr">' + esc(x.legacy_id || x.id) + '</small>',
      (s) => loadSup(s).then(() => $q('#cpAmount').focus()));
    const toggle = (k) => { if (st.picked.has(k)) st.picked.delete(k); else st.picked.add(k); draw(); };
    tb.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) toggle(tr.getAttribute('data-k')); });
    $q('#cpAll').addEventListener('change', (e) => { st.picked = e.target.checked ? new Set(st.rows.map((r) => r.doc_type + ':' + r.doc_id)) : new Set(); draw(); });
    $q('#cpAmount').addEventListener('input', () => { st.typed = $q('#cpAmount').value.trim() !== ''; });
    const save = () => {
      if (st.busy) return;
      const s = st.sup, a = amount($q('#cpAmount').value), acc = $q('#cpAcc').value;
      if (!s) { flash('اختار المورد الأول', true); $q('#cpQ').focus(); return; }
      if (!a || isNaN(a) || a <= 0) { flash('اكتب المبلغ المدفوع', true); $q('#cpAmount').focus(); return; }
      if (!acc) { flash('اختار الحساب', true); return; }
      const settle = st.rows.filter((r) => st.picked.has(r.doc_type + ':' + r.doc_id)).map((r) => ({ doc_type: r.doc_type, doc_id: r.doc_id }));
      ask('سداد ' + money(a) + ' لـ «' + s.name + '» من «' + accName(acc) + '»' + (settle.length ? '، وتتعلّم ' + settle.length + ' فاتورة مسددة' : '') + '؟', () => {
        st.busy = true;
        rpc('pay_supplier', { p: { supplier_id: s.id, amount: a, account_id: Number(acc), receipt_no: $q('#cpReceipt').value.trim(), note: $q('#cpNote').value.trim(),
          client_uuid: st.uuid, settle } }).then((r) => {
          st.busy = false;
          if (kindNow() !== 'cash-supplier') return;
          st.uuid = uuid();
          flash('اتسجل ' + r.no + ': اتدفع ' + money(a) + ' لـ «' + s.name + '»' + (r.settled ? '، و' + r.settled + ' فاتورة اتعلّمت مسددة' : '') + ' · المديونية دلوقتي ' + money(r.balance));
          $q('#cpReceipt').value = ''; $q('#cpNote').value = '';
          loadSup(s);
          loadAccounts().then(() => { if (kindNow() === 'cash-supplier') $q('#cpAcc').innerHTML = accountOptions(acc, true); }).catch(() => {});
        }).catch((e) => { st.busy = false; fail(e); });
      });
    };
    body.addEventListener('click', (e) => { const b = e.target.closest('[data-act="save"]'); if (b && !e.target.closest('.sa-pop')) save(); });
    keyFor = (e) => pick.key(e) || enterNext(e, ['cpAmount', 'cpAcc', 'cpReceipt', 'cpNote'], save);
    loadAccounts().then(() => { if (kindNow() === 'cash-supplier') $q('#cpAcc').innerHTML = accountOptions(safeId(), true); }).catch(fail);
    const s = opts && opts.supplier;
    if (s && s.id) loadSup({ id: s.id, name: s.name || '' }).then(() => $q('#cpAmount').focus());
    else $q('#cpQ').focus();
  }

  // ------------------------------------------------------------------ «تعريف مجالات المصروفات والمقبوضات»
  function datesHtml() {
    return '<div class="cd-dates cs-dates"><label>من<input type="date" data-from value="' + monthStart() + '"></label><label>الى<input type="date" data-to value="' + today() + '"></label>' +
      '<button type="button" class="it-btn" data-show>عرض</button></div>';
  }
  function openCats(u, tab) {
    ui = u;
    if (!boss()) { denied('تعريف مجالات المصروفات والمقبوضات', 'للمالك والمدير'); return; }
    const st = { all: [], tab: tab || 'out', sel: 0 };
    const body = shell('تعريف مجالات المصروفات والمقبوضات', 'cash-cats',
      '<div class="cd-tabs"><button type="button" data-tab="out">مدفوعات</button><button type="button" data-tab="in">مقبوضات</button><output id="ckN"></output></div>' +
      '<div class="cd-main"><div class="cd-gridwrap"><table class="cd-grid cs-grid"><thead><tr><th>البند</th><th>الحالة</th></tr></thead><tbody id="ckRows"></tbody></table></div>' +
        '<div class="cd-side cd-noprint"><button type="button" class="it-btn" data-act="new">جديد <kbd>Ins</kbd></button><button type="button" class="it-btn" data-act="edit">تعديل <kbd>Enter</kbd></button>' +
          '<button type="button" class="it-btn" data-act="moves">الحركة</button><button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div></div>');
    const tb = $q('#ckRows');
    const list = () => st.all.filter((c) => c.kind === st.tab);
    const draw = () => {
      Array.prototype.forEach.call(body.querySelectorAll('[data-tab]'), (b) => b.classList.toggle('on', b.getAttribute('data-tab') === st.tab));
      const l = list();
      st.sel = Math.min(st.sel, Math.max(0, l.length - 1));
      $q('#ckN').textContent = 'عدد البنود: ' + l.length;
      tb.innerHTML = l.length ? l.map((c, i) => '<tr data-i="' + i + '" class="' + (i === st.sel ? 'sel' : '') + (c.active ? '' : ' off') + '"><td dir="auto">' + esc(c.name) + '</td>' +
        '<td>' + (c.active ? 'شغال' : 'موقوف') + '</td></tr>').join('') : '<tr><td colspan="2" class="ag-muted">مفيش بنود: «جديد» يعمل واحد</td></tr>';
    };
    const load = () => rpc('cash_categories_list').then((r) => { if (kindNow() === 'cash-cats') { st.all = r || []; draw(); } }).catch(fail);
    const edit = (c) => {
      const p = popup('cat', c ? 'تعديل بند' : 'بند جديد',
        '<label class="sa-f"><span>اسم البند</span><input data-name maxlength="60" dir="auto" autocomplete="off" value="' + esc(c ? c.name : '') + '"></label>' +
        '<label class="sa-f"><span>النوع</span><select data-kind class="cs-sel"><option value="out">مدفوعات</option><option value="in">مقبوضات</option></select></label>' +
        (c ? '<label class="it-chk"><input type="checkbox" data-active' + (c.active ? ' checked' : '') + '> شغال</label>' : '') +
        '<p class="sa-err ag-err"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>حفظ</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      p.back = tb;
      p.q('[data-kind]').value = c ? c.kind : st.tab;
      const ok = () => {
        const b = { name: p.q('[data-name]').value.trim(), kind: p.q('[data-kind]').value };
        if (c) { b.id = c.id; b.active = p.q('[data-active]').checked; }
        rpc('save_cash_category', { p: b }).then((r) => { close(p); st.tab = b.kind; flash('اتحفظ البند «' + r.name + '»'); load(); })
          .catch((e) => p.err(e.message));
      };
      p.q('[data-ok]').onclick = ok;
      p.key = (e) => { if (e.key === 'Enter' && e.target.matches('input, select')) { ok(); return true; } return false; };
      p.q('[data-name]').focus();
    };
    const moves = (c) => {
      const p = popup('cmoves', 'الحركة: ' + c.name, datesHtml() + '<div class="cs-out"></div><div class="sa-acts cd-noprint"><button type="button" class="it-btn" data-print>طباعة</button>' +
        '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
      p.back = tb;
      const show = () => {
        p.q('.cs-out').innerHTML = '<p class="sa-count">بحسب…</p>';
        rpc('category_moves', { p: { category_id: c.id, from: p.q('[data-from]').value, to: p.q('[data-to]').value } }).then((r) => {
          if (pops.indexOf(p) < 0) return;
          p.q('.cs-out').innerHTML = '<p class="cs-sub">من ' + esc(dmy(r.from)) + ' لـ ' + esc(dmy(r.to)) + ' · ' + r.n + ' حركة · الإجمالي <b dir="ltr">' + money(r.total) + '</b></p>' +
            '<div class="cd-rwrap"><table class="cd-rtable"><thead><tr><th>الرقم</th><th>التاريخ</th><th>الوقت</th><th class="num">المبلغ</th><th>الحساب</th><th>ملاحظات</th><th>بواسطة</th></tr></thead><tbody>' +
            ((r.rows || []).length ? r.rows.map((x) => '<tr><td dir="ltr">' + esc(x.no || '') + '</td><td dir="ltr">' + esc(dmy(x.day)) + '</td><td dir="ltr">' + esc(x.time) + '</td>' +
              '<td class="num">' + money(x.amount) + '</td><td dir="auto">' + esc(x.account) + '</td><td dir="auto">' + esc(x.note || '') + '</td><td dir="auto">' + esc(x.by || '') + '</td></tr>').join('')
              : '<tr><td colspan="7" class="ag-muted">مفيش حركة في الفترة دي</td></tr>') + '</tbody></table></div>';
        }).catch((e) => { if (pops.indexOf(p) >= 0) p.q('.cs-out').innerHTML = '<p class="ag-err">' + esc(e.message) + '</p>'; });
      };
      p.q('[data-show]').onclick = show;
      p.q('[data-print]').onclick = () => printEl(p.w);
      show();
    };
    body.addEventListener('click', (e) => {
      if (e.target.closest('.sa-pop')) return;
      const t = e.target.closest('[data-tab]');
      if (t) { st.tab = t.getAttribute('data-tab'); st.sel = 0; draw(); t.blur(); return; }   // Enter بعدها للجدول مش للزرار
      const tr = e.target.closest('tr[data-i]');
      if (tr) { st.sel = Number(tr.getAttribute('data-i')); draw(); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const a = b.getAttribute('data-act'), c = list()[st.sel];
      b.blur();
      if (a === 'new') edit(null);
      else if (a === 'edit' && c) edit(c);
      else if (a === 'moves' && c) moves(c);
    });
    tb.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-i]'); if (tr) { st.sel = Number(tr.getAttribute('data-i')); const c = list()[st.sel]; if (c) edit(c); } });
    keyFor = (e) => {
      const l = list(), step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step && l.length) { st.sel = Math.max(0, Math.min(l.length - 1, st.sel + step)); draw(); return true; }
      if (e.key === 'Insert') { edit(null); return true; }
      if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) { if (l[st.sel]) edit(l[st.sel]); return true; }
      return false;
    };
    load();
  }

  // ------------------------------------------------------------------ «تحويل نقدية بين الحسابات»
  function openTransfer(u) {
    ui = u;
    if (!boss()) { denied('تحويل نقدية بين الحسابات', 'للمالك والمدير'); return; }
    const st = { uuid: uuid(), busy: false };
    const body = shell('تحويل نقدية بين الحسابات', 'cash-transfer',
      '<div class="cs-fields">' +
        '<label class="it-f"><span>من حساب</span><select id="ctFrom"></select></label>' +
        '<label class="it-f"><span>الى حساب</span><select id="ctTo"></select></label>' +
        '<label class="it-f"><span>المبلغ</span><input id="ctAmount" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
        '<div class="mic-row"><label class="it-f"><span>ملاحظات</span><input id="ctNote" maxlength="200" dir="auto" autocomplete="off"></label>' + M.dictate('#ctNote', 'قول الملاحظة') + '</div>' +
      '</div>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-act="save">تحويل <kbd>Enter</kbd></button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div>' +
      '<h3 class="cs-h">اللي اتسجل دلوقتي</h3><table class="ag-table cs-done"><tbody id="ctDone"><tr><td class="ag-muted">لسه</td></tr></tbody></table>');
    const fill = (from, to) => {
      $q('#ctFrom').innerHTML = accountOptions(from, true);
      $q('#ctTo').innerHTML = accountOptions(to, true);
    };
    const save = () => {
      if (st.busy) return;
      const f = $q('#ctFrom').value, t = $q('#ctTo').value, a = amount($q('#ctAmount').value);
      if (!f || !t || f === t) { flash('اختار حسابين مختلفين', true); return; }
      if (!a || isNaN(a) || a <= 0) { flash('اكتب المبلغ', true); $q('#ctAmount').focus(); return; }
      ask('تحويل ' + money(a) + ' من «' + accName(f) + '» لـ «' + accName(t) + '»؟', () => {
        st.busy = true;
        rpc('post_cash_transfer', { p: { from_account: Number(f), to_account: Number(t), amount: a, note: $q('#ctNote').value.trim(), client_uuid: st.uuid } }).then((no) => {
          st.busy = false;
          if (kindNow() !== 'cash-transfer') return;
          st.uuid = uuid();
          return loadAccounts().then(() => {
            const bf = accounts.find((x) => String(x.id) === f), bt = accounts.find((x) => String(x.id) === t);
            flash('اتسجل ' + no + ' · «' + accName(f) + '» دلوقتي ' + money(bf && bf.balance) + ' · «' + accName(t) + '» ' + money(bt && bt.balance));
            const done = $q('#ctDone');
            if (done.querySelector('.ag-muted')) done.innerHTML = '';
            done.insertAdjacentHTML('afterbegin', '<tr><td dir="ltr">' + esc(no) + '</td><td dir="auto">' + esc(accName(f)) + ' ← ' + esc(accName(t)) + '</td><td class="num" dir="ltr">' + money(a) + '</td><td dir="auto">' + esc($q('#ctNote').value) + '</td></tr>');
            $q('#ctAmount').value = ''; $q('#ctNote').value = '';
            fill(f, t);
            $q('#ctAmount').focus();
          });
        }).catch((e) => { st.busy = false; fail(e); });
      });
    };
    body.addEventListener('click', (e) => { const b = e.target.closest('[data-act="save"]'); if (b && !e.target.closest('.sa-pop')) save(); });
    keyFor = (e) => enterNext(e, ['ctFrom', 'ctTo', 'ctAmount', 'ctNote'], save);
    loadAccounts().then(() => {
      if (kindNow() !== 'cash-transfer') return;
      const s = safeId(), d = (accounts.find((a) => a.drawer) || {}).id;
      fill(s, d && d !== s ? d : '');
      $q('#ctFrom').focus();
    }).catch(fail);
  }

  // ------------------------------------------------------------------ «الحسابات النقدية والبنوك»
  function openAccounts(u) {
    ui = u;
    if (!boss()) { denied('الحسابات النقدية والبنوك', 'للمالك والمدير'); return; }
    const st = { tab: 'cash', sel: 0 };
    const body = shell('الحسابات النقدية والبنوك', 'cash-accounts',
      '<div class="cd-tabs"><button type="button" data-tab="cash">النقدية</button><button type="button" data-tab="bank">البنوك</button><output id="caN"></output></div>' +
      '<div class="cd-main"><div class="cd-gridwrap"><table class="cd-grid cs-grid"><thead><tr><th>الكود</th><th>اسم الحساب</th><th class="num">الرصيد</th><th class="num">الحركات</th><th>الحالة</th></tr></thead>' +
        '<tbody id="caRows"></tbody></table></div>' +
        '<div class="cd-side cd-noprint"><button type="button" class="it-btn" data-act="new">جديد <kbd>Ins</kbd></button><button type="button" class="it-btn" data-act="edit">تعديل</button>' +
          '<button type="button" class="it-btn" data-act="moves">الحركة <kbd>Enter</kbd></button><button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div></div>' +
      '<p class="cs-sub">إجمالي <span id="caTabName"></span>: <b id="caSum" dir="ltr">0.00</b></p>');
    const tb = $q('#caRows');
    const list = () => accounts.filter((a) => a.tab === st.tab);
    const draw = () => {
      Array.prototype.forEach.call(body.querySelectorAll('[data-tab]'), (b) => b.classList.toggle('on', b.getAttribute('data-tab') === st.tab));
      const l = list();
      st.sel = Math.min(st.sel, Math.max(0, l.length - 1));
      $q('#caN').textContent = 'عدد الحسابات: ' + l.length;
      tb.innerHTML = l.length ? l.map((a, i) => '<tr data-i="' + i + '" class="' + (i === st.sel ? 'sel' : '') + (a.active ? '' : ' off') + '"><td dir="ltr">' + esc(a.code || a.id) + '</td>' +
        '<td dir="auto">' + esc(a.name) + (a.drawer ? ' <span class="cs-tag">درج الكاش</span>' : '') + (a.safe ? ' <span class="cs-tag">بتستلم الورديات</span>' : '') + '</td>' +
        '<td class="num">' + signed(a.balance) + '</td><td class="num" dir="ltr">' + Number(a.n || 0).toLocaleString('en-US') + '</td><td>' + (a.active ? 'شغال' : 'موقوف') + '</td></tr>').join('')
        : '<tr><td colspan="5" class="ag-muted">مفيش حسابات هنا</td></tr>';
      $q('#caTabName').textContent = st.tab === 'cash' ? 'النقدية' : 'البنوك';
      $q('#caSum').textContent = money(l.reduce((s, a) => s + Number(a.balance || 0), 0));
    };
    const load = () => loadAccounts().then(() => { if (kindNow() === 'cash-accounts') draw(); }).catch(fail);
    const edit = (a) => {
      const p = popup('acc', a ? 'تعديل حساب' : 'حساب جديد',
        '<label class="sa-f"><span>اسم الحساب</span><input data-name maxlength="60" dir="auto" autocomplete="off" value="' + esc(a ? a.name : '') + '"></label>' +
        '<label class="sa-f"><span>في</span><select data-acctab class="cs-sel"><option value="cash">النقدية</option><option value="bank">البنوك</option></select></label>' +
        (a ? '<label class="it-chk"><input type="checkbox" data-active' + (a.active ? ' checked' : '') + '> شغال</label>' : '') +
        '<p class="sa-err ag-err"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>حفظ</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      p.back = tb;
      p.q('[data-acctab]').value = a ? a.tab : st.tab;
      const ok = () => {
        const b = { name: p.q('[data-name]').value.trim(), tab: p.q('[data-acctab]').value };
        if (a) { b.id = a.id; b.active = p.q('[data-active]').checked; }
        rpc('save_cash_account', { p: b }).then((r) => { close(p); st.tab = b.tab; flash('اتحفظ الحساب «' + r.name + '»'); load(); }).catch((e) => p.err(e.message));
      };
      p.q('[data-ok]').onclick = ok;
      p.key = (e) => { if (e.key === 'Enter' && e.target.matches('input, select')) { ok(); return true; } return false; };
      p.q('[data-name]').focus();
    };
    const moves = (a) => {
      const p = popup('amoves', 'الحركة: ' + a.name, datesHtml() + '<div class="cs-out"></div><div class="sa-acts cd-noprint"><button type="button" class="it-btn" data-print>طباعة</button>' +
        '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
      p.back = tb;
      const show = () => {
        p.q('.cs-out').innerHTML = '<p class="sa-count">بحسب…</p>';
        rpc('account_moves', { p: { account_id: a.id, from: p.q('[data-from]').value, to: p.q('[data-to]').value } }).then((r) => {
          if (pops.indexOf(p) < 0) return;
          const rows = r.rows || [];
          p.q('.cs-out').innerHTML = '<div class="cs-facts"><div><span>رصيد أول الفترة</span><b dir="ltr">' + money(r.opening) + '</b></div><div><span>داخل</span><b dir="ltr">' + money(r.in) + '</b></div>' +
            '<div><span>خارج</span><b dir="ltr">' + money(r.out) + '</b></div><div><span>رصيد آخر الفترة</span>' + signed(r.closing) + '</div></div>' +
            (Number(r.n) > rows.length ? '<p class="sa-tip">ظاهر آخر ' + rows.length + ' حركة من ' + r.n + ': قصّر الفترة عشان تشوف الباقي</p>' : '') +
            '<div class="cd-rwrap"><table class="cd-rtable"><thead><tr><th>اليوم</th><th>الوقت</th><th>المستند</th><th>البيان</th><th class="num">داخل</th><th class="num">خارج</th><th class="num">الرصيد</th></tr></thead><tbody>' +
            (rows.length ? rows.map((x) => '<tr><td dir="ltr">' + esc(dmy(x.day)) + '</td><td dir="ltr">' + esc(x.time) + '</td><td dir="ltr">' + esc(x.doc || '') + '</td>' +
              '<td dir="auto">' + esc(x.note || '') + '</td><td class="num">' + (Number(x.in) ? money(x.in) : '') + '</td><td class="num">' + (Number(x.out) ? money(x.out) : '') + '</td>' +
              '<td class="num">' + money(x.balance) + '</td></tr>').join('') : '<tr><td colspan="7" class="ag-muted">مفيش حركة في الفترة دي</td></tr>') + '</tbody></table></div>';
          const w = p.q('.cd-rwrap');
          if (w) w.scrollTop = w.scrollHeight;   // الأحدث تحت زي كشف الحساب
        }).catch((e) => { if (pops.indexOf(p) >= 0) p.q('.cs-out').innerHTML = '<p class="ag-err">' + esc(e.message) + '</p>'; });
      };
      p.q('[data-show]').onclick = show;
      p.q('[data-print]').onclick = () => printEl(p.w);
      show();
    };
    body.addEventListener('click', (e) => {
      if (e.target.closest('.sa-pop')) return;
      const t = e.target.closest('[data-tab]');
      if (t) { st.tab = t.getAttribute('data-tab'); st.sel = 0; draw(); t.blur(); return; }   // Enter بعدها للجدول مش للزرار
      const tr = e.target.closest('tr[data-i]');
      if (tr) { st.sel = Number(tr.getAttribute('data-i')); draw(); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const act = b.getAttribute('data-act'), a = list()[st.sel];
      b.blur();
      if (act === 'new') edit(null);
      else if (act === 'edit' && a) edit(a);
      else if (act === 'moves' && a) moves(a);
    });
    tb.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-i]'); if (tr) { st.sel = Number(tr.getAttribute('data-i')); const a = list()[st.sel]; if (a) moves(a); } });
    keyFor = (e) => {
      const l = list(), step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step && l.length) { st.sel = Math.max(0, Math.min(l.length - 1, st.sel + step)); draw(); return true; }
      if (e.key === 'Insert') { edit(null); return true; }
      if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) { if (l[st.sel]) moves(l[st.sel]); return true; }
      return false;
    };
    load();
  }

  function openChecks(u) {
    ui = u;
    shell('نتيجة الشيكات', 'cash-checks', '<div class="ag-soon"><p class="ag-soon-h">مفيش شيكات متسجلة</p>' +
      '<p>الدفع والتحصيل في أجزا كاش أو تحويل بين الحسابات. لما يبقى فيه شيكات، نتيجتها هتبان هنا.</p></div>' +
      '<div class="it-bottom"><span class="it-sp"></span><button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div>');
  }

  // ------------------------------------------------------------------ الكيبورد
  document.addEventListener('keydown', (e) => {
    if (!ui || e.isComposing || !mine()) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const p = top();
    if (p) {
      if (e.key === 'Escape') { stop(); if (p.esc) p.esc(); else close(p); return; }
      if (e.key === 'Enter' && e.target.closest && e.target.closest('button')) { e.stopImmediatePropagation(); return; }   // الزرار نفسه بيتداس
      if (p.key && p.key(e)) { stop(); return; }
      if (e.ctrlKey && !/^Key[ACVXZ]$/.test(e.code)) e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (e.altKey || (e.ctrlKey && e.key !== 'Enter')) return;    // Ctrl+D / Ctrl+F وباقي القوايم: agza.js
    if (e.key === 'Enter' && e.target.closest && e.target.closest('button, [data-voice]')) return;
    if (keyFor && keyFor(e)) stop();
  }, true);

  window.AgzaScreens.handover = openHandover;
  window.AgzaScreens.cashfollow = openFollow;
  window.AgzaScreens.paysupplier = openPaySupplier;
  window.AgzaScreens.miscpay = (u) => openMisc(u, 'pay');
  window.AgzaScreens.collect = openCollect;
  window.AgzaScreens.miscreceive = (u) => openMisc(u, 'rec');
  window.AgzaScreens.cashcats = (u) => openCats(u, 'out');
  window.AgzaScreens.transfer = openTransfer;
  window.AgzaScreens.checks = openChecks;
  window.AgzaScreens.accounts = openAccounts;
})();
