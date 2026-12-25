/* أجزا، المرحلة 4 (2026-12-08): قايمة «معاملات النقدية» نسخة من شاشات فارما فلاي (اتراجعت على فارما فلاي نفسه، قراية بس)، على دفتر أجزا.
   «جرد خزينة النقدية» (Ctrl+D): «المبلغ الذى سيبقى بالخزينة» و«قيمة المبيعات» (اللي اتعد في الدرج، الخانة الكبيرة)، و«*» = «شاشة عد النقدية»
     (من ٥ قروش لـ ٥٠٠ جنيه). الكاشير مابيشوفش المفروض (زي فارما فلاي)، والمالك والمدير بيشوفوا المتوقع والعجز / الزيادة في سطر صغير.
   «متابعة خزينة النقدية» (Ctrl+F): مسلسل، البداية والإنتهاء (تاريخ ووقت)، المبلغ المتوقع والعد الفعلى والفارق، المستخدم والماكينة.
   «تصفية مشتريات»: فواتير المورد اللي لسه («قيمة المنشأة للفاتورة» و«القيمة الآجلة للفاتورة») و«سدد»، والقيمة والخصم والمدفوع على الجنب،
     و«لتغيير قيمة الفاتورة» (ph.change_purchase_total: «ادخل قيمة الفاتورة الآجلة» ← «متأكد من تغيير قيمة الفاتورة»).
   «صرف / استلام نقدية متنوعة»: «العملية» (سحب أو تمويل صاحب المنشأة، وبعدها البنود)، «الحركة»، المبلغ، الحساب، «بيان الحركة».
   «تصفية مبيعات أجلة»: فواتير العميل الآجلة اللي لسه، والخصم (للمالك والمدير) والمدفوع، و«متابعة المدفوعات» و«متابعة المبيعات».
   «تعريف مجالات المصروفات و المقبوضات» (حساب دائن / مدين)، «تحويل نقدية بين الحسابات»، «نتيجة الشيكات الشهرية»، و«حسابات الأموال»
   («الكاش داخل المنشأة» F2 / «البنوك» F3، والرصيد الأفتتاحي، و«الحركة» = آخر N عملية الأحدث الأول). 🎤 في خانات البحث والبيان.
   الدفتر: ph.handover_info / cash_handover / shift_list / supplier_unsettled / pay_supplier / customer_unsettled / collect_customer /
   account_moves_last / … (202612080100 و202612080300).
   الشيكات (2026-12-10، 202612108200): «اختيار الحساب» فيه [F3] الشيكات زي فارما فلاي (رقم الشيك، تاريخ الاستحقاق، وحساب البنك)، في
   «تصفية مشتريات» (شيك لمورد) و«تصفية مبيعات أجلة» (شيك من عميل ببنكه: «اختيار البنك المسحوب عليه الشيك» اضافة / تعديل / حذف).
   «نتيجة الشيكات الشهرية»: مجموع كل يوم بالاستحقاق، والدوسة على اليوم بتفتح «الشيكات» («تعديل بيانات الشيك»، «اتصرف»، «الغاء الشيك»). */
window.AgzaFile(function (FORM) {   // كل شباك بنسخته (screens.js)
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia || { mic: () => '', dictate: () => '', hush: () => {}, soundNames: () => [], nameFirst: (q, l) => l };
  // «بيان الحركة»: لحد 300 حرف (فارما فلاي 200، CashFlow.zMemo)، وقرب الآخر الخانة بتقول فاضل كام حرف
  const NOTES = { cmNote: 1, cpNote: 1, ccNote: 1 };
  function noteLeft(t) {
    const s = t && t.parentNode && t.parentNode.querySelector('.cm-left');
    if (!s) return;
    const left = (Number(t.getAttribute('maxlength')) || 300) - t.value.length;
    s.textContent = left > 60 ? '' : left > 0 ? 'فاضل ' + left + ' حرف' : 'البيان وصل لآخره (300 حرف)';
  }
  document.addEventListener('input', (e) => { if (e.target && NOTES[e.target.id]) noteLeft(e.target); });
  const KINDS = ['cash-handover', 'cash-follow', 'cash-pay', 'cash-receive', 'cash-collect', 'cash-supplier', 'cash-cats', 'cash-transfer', 'cash-accounts', 'cash-checks'];
  // «شاشة عد النقدية» زي فارما فلاي: الأصغر الأول. الفئات بالعملة اللي في «اعدادات فلاى ← خيارات اللغة» (AgzaCurrency)
  const DENOMS_BY = {
    EGP: [[0.05, 0.1, 0.2, 0.25, 0.5, 1, 5, 10, 20, 50, 100, 200, 500], 'قرشا', 'جنيه'],
    SAR: [[0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 50, 100, 200, 500], 'هللة', 'ريال'],
    AED: [[0.25, 0.5, 1, 5, 10, 20, 50, 100, 200, 500, 1000], 'فلس', 'درهم']
  };
  const curMoney = () => DENOMS_BY[window.AgzaCurrency] || DENOMS_BY.EGP;
  const CATKIND = { out: 'حساب دائن (مدفوعات)', in: 'حساب مدين (مقبوضات)' };
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'ابريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const WEEK = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
  let ui = null;
  let pops = [];
  let keyFor = null;      // مفاتيح الشاشة المفتوحة (من غير شباك صغير)
  let exitGuard = null;   // «خروج» / Esc: لو رجّعت true يبقى سألت وماتقفلش

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const r2 = (n) => Math.round(Number(n || 0) * 100) / 100;
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => iso(new Date());
  const monthStart = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-01'; };
  const dmy = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (s || ''); };
  const at = (t) => { const d = t ? new Date(t) : null; return d && !isNaN(d) ? d : null; };
  const dayOf = (t) => { const d = at(t); return d ? pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() : '—'; };
  const timeOf = (t) => { const d = at(t); return d ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : '—'; };
  const stamp = (t) => (ui && t ? ui.when(t) : '—');
  const arDigits = (s) => String(s).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
  const denomName = (d) => (d < 1 ? '× ( ' + arDigits(Math.round(d * 100)) + ' ) ' + curMoney()[1] : '× ( ' + arDigits(d) + ' ) ' + curMoney()[2]);
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٫,]/g, (c) => (c === '٫' ? '.' : ''));
  const amount = (v) => { const t = ascii(String(v == null ? '' : v).trim().replace(/,(?=[\d٠-٩]{1,2}$)/, '.')).trim();   // «1,5» = 1.5، و«1,500» = 1500
    return t === '' ? null : (/^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN); };
  const words = (t) => ascii(t).replace(/[*(),.%\\]/g, ' ').split(/\s+/).filter(Boolean);
  const uuid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)));
  const ROLE_AR = { owner: 'المالك', manager: 'مشرف', pharmacist: 'صيدلى', cashier: 'كاشير' };   // اسم الدور بالعربي في رسايل «مايفتحهاش»
  const role = () => (ui && ui.session && ui.session.role) || '';
  const boss = () => /^(owner|manager)$/.test(role());
  const kindNow = () => { const w = ui && ui.win(); return w ? w.getAttribute('data-kind') : ''; };
  const mine = () => KINDS.indexOf(kindNow()) >= 0;
  const $q = (s) => { const w = ui && ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const signed = (n) => { const v = Number(n || 0); return '<b class="' + (v < 0 ? 'cs-neg' : v > 0 ? 'cs-pos' : '') + '" dir="ltr">' + money(v) + '</b>'; };
  const mon = (n) => '<span dir="ltr"' + (Number(n) < 0 ? ' class="cs-neg"' : '') + '>' + money(n) + '</span>';
  // «المديونية» و«فواتير لسه» شارات جنب الاسم (شكل شبابيك الدفع، طلبه 2026-12-15)؛ الـ « · » بينهم بيستخبى في الشكل وبيفضل في النص
  const chip = (label, val, cls) => '<span class="pay-sep"> · </span><span class="pay-chip' + (cls ? ' ' + cls : '') + '">' + (label ? '<i>' + label + '</i> ' : '') + val + '</span>';
  // اسم الحركة زي فارما فلاي: التحويل بين الحسابات «- سحب» من الحساب و«- ايداع» فيه
  const opName = (x) => (x.op === 'تحويل نقدية بين الحسابات' ? x.op + (Number(x.amount) < 0 ? ' - سحب' : ' - ايداع') : x.op || '');
  const gap = (n) => { const v = Number(n || 0); return v < 0 ? 'عجز ' + money(-v) : v > 0 ? 'زيادة ' + money(v) : 'مظبوط'; };

  function flash(text, bad) {
    const m = $q('#csMsg');
    if (!m) return;
    m.textContent = text || '';
    m.className = 'it-msg' + (bad ? ' ag-err' : text ? ' ag-ok' : '');
  }
  function fail(e) { if (e && e.message !== '401' && mine()) flash(e.message, true); }
  function denied(title, who) {
    ui.openWindow(title, '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي ' + who + '</p><p>دورك (' + esc(ROLE_AR[role()] || role()) + ') مايفتحهاش.</p></div>', 'cash-denied');
  }
  function shell(title, kind, inner) {
    pops = [];
    keyFor = null;
    exitGuard = null;
    ui.onFront = null;
    ui.openWindow(title, '<div class="cs">' + inner + '<p id="csMsg" class="it-msg" role="status"></p><div class="sa-pops"></div></div>', kind);
    // × الشباك واختصارات القوايم وكليك القوايم بتعدّي على الحارس برضه («متأكد من الخروج وعدم الحفظ؟»)
    if (ui.onLeave) ui.onLeave((go) => (exitGuard ? exitGuard(go) : false));
    const body = ui.body();
    // كل خانة رقم: الضغطة بتعلّم الرقم كله (agza.js، في نفس اللحظة). التعليم المتأخر اللي كان هنا كان بيبلع أول رقم لو اتكتب بسرعة (1000 بقت 000)
    body.addEventListener('click', (e) => { if (e.target.closest('[data-act="exit"]') && !e.target.closest('.sa-pop') && !(exitGuard && exitGuard())) ui.closeWindow(); });
    body.addEventListener('click', (e) => {   // «..» أو اسم الحساب نفسه
      const o = e.target.closest('.cs-accrow output'), b = e.target.closest('[data-pickacc]') || (o && o.parentNode.querySelector('[data-pickacc]'));
      if (b && !e.target.closest('.sa-pop')) pickAccount(b);
    });
    return body;
  }
  // المبلغ أكبر من المديونية: يبان في السؤال قبل ما يتسجل (رقم زيادة غلط كان بيعدّي بسؤال عادي)
  const moreThan = (bal, sum) => { const over = r2(sum - Math.max(0, Number(bal) || 0)); return bal == null || over <= 0 ? '' : Number(bal) > 0 ? '\nالمبلغ أكبر من المديونية (' + money(bal) + '): الزيادة ' + money(over) + ' هتبقى رصيد لك عنده' : '\nمالوش مديونية دلوقتي: المبلغ كله هيبقى رصيد لك عنده'; };
  // الخروج وفيه مبلغ مكتوب لسه ماتحفظش: نفس سؤال فارما فلاي في التصفية
  function leaveGuard(dirty) {
    return (go) => {
      if (!dirty()) return false;
      const t = top();
      if (t && t.save) close(t);
      else if (t && t.name === 'ask') return true;
      ask('متأكد من الخروج وعدم الحفظ؟', typeof go === 'function' ? go : () => ui.closeWindow());
      return true;
    };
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
    pops.push(p);
    return p;
  }
  function close(p) {
    const i = pops.indexOf(p);
    if (i < 0) return;
    M.hush();
    pops.splice(i, 1);
    p.shade.remove();
    const back = p.back;
    if (back && back.focus) { back.focus(); setTimeout(() => { if (!top() && document.activeElement === document.body) back.focus(); }, 0); }
  }
  const top = () => pops[pops.length - 1];
  // «تأكيد»: «نعم» عليها المؤشر (طلبه 2026-12-14؛ كان «لا» زي فارما فلاي)؛ Y / N والأسهم وEnter
  // o = { no: بعد «لا» } (yesFirst فاضل للنداءات القديمة)
  function ask(text, yes, o) {
    const opt = o || {};
    const back = document.activeElement;
    const p = popup('ask', 'تأكيد', '<p class="sa-qtext">' + esc(text) + '</p><div class="sa-acts"><button type="button" class="it-btn" data-yes>نعم</button><button type="button" class="it-btn it-soft" data-no>لا</button></div>');
    p.back = back;
    p.save = !!opt.save;   // سؤال قبل حفظ فلوس (fresher)
    const y = p.q('[data-yes]'), n = p.q('[data-no]');
    y.onclick = () => { p.back = null; close(p); yes(); };
    n.onclick = () => { close(p); if (opt.no) opt.no(); };
    p.esc = () => n.click();   // Esc و× = «لا»: كان بيقفل السؤال بس والشاشة بتفضل من غير مؤشر
    y.focus();
    p.key = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { (document.activeElement === y ? n : y).focus(); return true; }
      if (e.code === 'KeyY') { y.click(); return true; }
      if (e.code === 'KeyN') { n.click(); return true; }
      if (e.key === 'Enter') { (document.activeElement === y ? y : n).click(); return true; }
      return false;
    };
  }
  // شاشات كتير مفتوحة مع بعض: الحساب ممكن يتغيّر من شاشة تانية والشباك ده مفتوح. reload بيقراه من الدفتر تاني واللي اتكتب واتعلّم بيفضل:
  // true = اتغيّر، false = زي ما هو، null = قراية قديمة أو الشباك اتقفل. body = جسم الشباك ده بعينه (نفس الملف بيخدم الشباك اللي بعده)
  // fresher: الشباك رجع قدام. لو فيه شغل لسه ماتحفظش (dirty) سؤال الحفظ القديم بيتقفل ويتقاله يراجع
  function fresher(st, body, reload, dirty, text) {
    ui.onFront = () => {
      if (!body.isConnected || st.busy) return;
      const had = dirty();
      reload().then((changed) => {
        if (!changed || !(had || dirty())) return;
        const t = top();
        if (t && t.save) close(t);
        flash(text, true);
      }).catch(fail);
    };
  }
  // sure: بعد «نعم» وقبل ما الفلوس تتسجل بيتأكد إن الحساب لسه زي ما كان في السؤال، وإلا مايسجلش
  function sure(st, body, reload, text, post) {
    if (st.busy) return;
    st.busy = true;
    reload().then((changed) => {
      if (changed === false && body.isConnected) { post(); return; }
      st.busy = false;
      if (body.isConnected) flash(text, true);
    }).catch((e) => { st.busy = false; if (body.isConnected) fail(e); });
  }
  const CHANGED = 'الحساب اتغيّر من شاشة تانية: الأرقام اتحدّثت، راجعها قبل الحفظ';
  // land: المؤشر بيروح لأول خانة، إلا لو المستخدم راح لخانة تانية في الشباك وبيكتب فيها (was = الخانة اللي بنسيبها)
  const land = (id, was) => {
    const a = document.activeElement, to = $q(id);
    if (to && (!a || a === was || !a.matches('input, select, textarea') || !to.closest('.ag-win').contains(a))) to.focus();
  };
  function printEl(el) {
    const wait = el.querySelector('.cs-out > .sa-count');   // الجدول لسه بيتحسب: الورقة كانت بتطلع فاضية
    if (wait && /بحسب…/.test(wait.textContent)) { wait.textContent = 'لسه بحسب… استنى ثانية وبعدين اطبع'; return; }
    document.body.classList.add('cd-printing');
    el.classList.add('cd-print');
    try { window.print(); } finally { document.body.classList.remove('cd-printing'); el.classList.remove('cd-print'); }
  }

  // ------------------------------------------------------------------ الحسابات (للاختيار)
  let accounts = [];
  function loadAccounts() { return rpc('cash_accounts_list').then((r) => { accounts = r || []; return accounts; }); }
  const accOf = (id) => accounts.find((a) => String(a.id) === String(id));
  const accName = (id) => (accOf(id) || {}).name || '';
  const safeId = () => { const s = accounts.find((a) => a.safe && a.active) || accounts.find((a) => a.active && !a.drawer) || accounts.find((a) => a.active); return s ? s.id : ''; };
  // «اختيار الحساب» زي فارما فلاي (CashAccountSelect): اسم الحساب وجنبه «..» بيفتح شباك بتابين [F2] النقدية / [F4] البنوك
  // ([F3] الشيكات مركونة). الزرار «..» شايل رقم الحساب في value، فالكود بيقرا $q('#id').value زي القايمة اللي كانت.
  // Enter على «..» بيفتح الشباك، وEnter في الشباك بياخد الحساب ويروح للخانة اللي بعده.
  function accBox(id, label, chq, noChq) {
    return '<div class="it-f cs-accf"><span>' + label + '</span><div class="it-pickrow cs-accrow"><output id="' + id + 'Name" dir="auto">—</output>' +
      '<button type="button" class="it-btn it-soft" id="' + id + '" data-pickacc value=""' + (chq ? ' data-cheque="' + chq + '"' : '') +
      (noChq ? ' data-nochq="' + esc(noChq) + '"' : '') + ' aria-label="' + label + ': اختيار الحساب" title="اختيار الحساب">..</button></div></div>';
  }
  // الشيك المختار على زرار الحساب (data-chq): {no, due, bank_id, bank}
  const chqOf = (id) => { const b = $q('#' + id); try { return b && b.dataset.chq ? JSON.parse(b.dataset.chq) : null; } catch (e) { return null; } };
  const chqLine = (c, acc) => '🧾 شيك رقم ' + c.no + (c.bank ? ' · ' + c.bank : '') + ' · يستحق ' + dmy(c.due) + (acc ? ' · ' + acc : '');
  // الحساب المختار؛ لو مش موجود أو موقوف: أول حساب نقدية شغال (زي القايمة لما المختار مايبقاش فيها)
  function setAcc(id, v) {
    const b = $q('#' + id);
    if (!b) return;
    const act = accounts.filter((a) => a.active);
    const a = act.find((x) => String(x.id) === String(v)) || act.find((x) => x.tab === 'cash') || act[0];
    b.value = a ? String(a.id) : '';
    delete b.dataset.chq;
    const n = $q('#' + id + 'Name');
    if (n) n.textContent = a ? a.name : '—';
  }
  function pickAccount(btn) {
    const list = accounts.filter((a) => a.active);
    const mode = btn.getAttribute('data-cheque');   // out = شيك لمورد، in = شيك من عميل، فاضي = الشاشة دي مافيهاش شيكات
    const was = chqOf(btn.id);
    let tab = was ? 'chq' : (accOf(btn.value) || {}).tab === 'bank' ? 'bank' : 'cash';
    const rows = () => list.filter((a) => a.tab === (tab === 'cash' ? 'cash' : 'bank'));
    let at = Math.max(0, rows().findIndex((a) => String(a.id) === String(btn.value)));
    const bank = { id: was ? was.bank_id : null, name: was ? was.bank : '' };
    const p = popup('acc', 'اختيار الحساب',
      '<div class="cd-tabs cs-acctabs"><button type="button" data-tab="cash">النقدية <kbd dir="ltr">F2</kbd></button>' +
        '<button type="button" data-tab="chq">الشيكات <kbd dir="ltr">F3</kbd></button><button type="button" data-tab="bank">البنوك <kbd dir="ltr">F4</kbd></button></div>' +
      (mode ? '<div class="cs-chqf hidden"><div class="fl-row">' +
          '<label class="sa-f"><span>رقم الشيك</span><input data-cq="no" dir="ltr" maxlength="30" autocomplete="off" value="' + esc(was ? was.no : '') + '"></label>' +
          '<label class="sa-f"><span>تاريخ الاستحقاق</span><input data-cq="due" type="date" value="' + esc(was ? was.due : '') + '"></label></div>' +
          (mode === 'in' ? '<div class="sa-f"><span>البنك المسحوب عليه الشيك</span><div class="it-pickrow"><output data-cq="bankname" dir="auto">' + esc(bank.name || '—') + '</output>' +
            '<button type="button" class="it-btn it-soft" data-cq="bank" title="اختيار البنك المسحوب عليه الشيك" aria-label="اختيار البنك المسحوب عليه الشيك">..</button></div></div>' : '') +
          '<p class="cs-sub">' + (mode === 'out' ? 'يتصرف من حساب البنك اللي تحت' : 'يتودع في حساب البنك اللي تحت') + ': والخزنة بتتحرك يوم الصرف بس</p></div>'
        : '<p class="cs-chqf cs-sub ag-err hidden">' + esc(btn.getAttribute('data-nochq') || 'الشيك بيتكتب من «تصفية مشتريات» (لمورد) أو «تصفية مبيعات أجلة» (من عميل)') + '</p>') +
      '<div class="cd-gridwrap cs-accgrid"><table class="cd-grid cs-grid"><thead><tr><th>الكود</th><th>اسم الحساب</th><th class="num">الرصيد</th><th class="num cs-chqcol">تحت الصرف</th></tr></thead><tbody></tbody></table></div>' +
      '<p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-ok>اختيار <kbd>Enter</kbd></button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    p.back = btn;
    const draw = () => {
      Array.prototype.forEach.call(p.w.querySelectorAll('[data-tab]'), (b) => b.classList.toggle('on', b.getAttribute('data-tab') === tab));
      const f = p.q('.cs-chqf');
      f.classList.toggle('hidden', tab !== 'chq');
      p.w.classList.toggle('cs-chqtab', tab !== 'cash');
      const off = tab === 'chq' && !mode;
      p.q('.cs-accgrid').classList.toggle('hidden', off);
      p.q('[data-ok]').disabled = off;
      const r = rows();
      at = Math.max(0, Math.min(at, r.length - 1));
      p.q('tbody').innerHTML = r.length ? r.map((a, i) => '<tr data-i="' + i + '"' + (i === at ? ' class="sel"' : '') + '><td dir="ltr">' + esc(a.code || '') + '</td>' +
        '<td dir="auto">' + esc(a.name) + '</td><td class="num">' + mon(a.balance) + '</td>' +
        '<td class="num cs-chqcol">' + (Number(a.cheques) ? mon(a.cheques) : '') + '</td></tr>').join('')
        : '<tr><td colspan="4" class="ag-muted">' + (tab !== 'cash' ? 'مفيش بنوك: اعملها من «حسابات الأموال»' : 'مفيش حسابات نقدية') + '</td></tr>';
      const on = p.q('tr.sel');
      if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    };
    const cq = (k) => p.q('[data-cq="' + k + '"]');
    const take = (byKey) => {
      const a = rows()[at];
      if (tab === 'chq') {
        if (!mode) return;
        const no = ascii(cq('no').value).trim(), due = cq('due').value;
        if (!no) { p.err('ادخل رقم الشيك'); cq('no').focus(); return; }
        if (!due) { p.err('ادخل تاريخ استحقاق الشيك'); cq('due').focus(); return; }
        if (mode === 'in' && !bank.id) { p.err('اختار البنك المسحوب عليه الشيك'); cq('bank').focus(); return; }
        if (!a) { p.err('مفيش بنوك: اعملها من «حسابات الأموال»'); return; }
        p.back = null;
        close(p);
        setAcc(btn.id, a.id);
        const c = { no, due, bank_id: mode === 'in' ? bank.id : null, bank: mode === 'in' ? bank.name : '' };
        btn.dataset.chq = JSON.stringify(c);
        const n = $q('#' + btn.id + 'Name');
        if (n) n.textContent = chqLine(c, a.name);
        btn.dispatchEvent(new Event('change', { bubbles: true }));
        btn.focus();
        if (byKey && keyFor) keyFor({ key: 'Enter', target: btn });
        return;
      }
      if (!a) return;
      p.back = null;
      close(p);
      setAcc(btn.id, a.id);
      btn.dispatchEvent(new Event('change', { bubbles: true }));
      btn.focus();
      if (byKey && keyFor) keyFor({ key: 'Enter', target: btn });   // بالكيبورد: يروح للخانة اللي بعده زي Enter في باقي الخانات
    };
    const go = (t) => {
      const was2 = tab;
      tab = t; p.err('');
      if ((was2 === 'cash') !== (t === 'cash')) at = 0;   // زي قبل كده: التبويب التاني من أوله
      draw();
      if (t === 'chq' && mode) { const x = cq('no'); x.focus(); x.select(); } else p.q('[data-ok]').focus();
    };
    p.w.addEventListener('input', () => p.err(''));
    const pickB = () => pickChequeBank(bank.id, (b) => { bank.id = b.id; bank.name = b.name; cq('bankname').textContent = b.name; p.err(''); p.q('[data-ok]').focus(); }, cq('bank'));
    p.w.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tab]');
      if (t) { go(t.getAttribute('data-tab')); return; }
      if (e.target.closest('[data-cq="bank"]')) { pickB(); return; }
      const r = e.target.closest('tr[data-i]');
      if (r) { at = Number(r.getAttribute('data-i')); draw(); }
      if (e.target.closest('[data-ok]')) take(e.detail === 0);   // detail 0 = Enter على الزرار
    });
    p.w.addEventListener('dblclick', (e) => { const r = e.target.closest('tr[data-i]'); if (r) { at = Number(r.getAttribute('data-i')); take(false); } });
    p.key = (e) => {
      if (e.key === 'F2') { go('cash'); return true; }
      if (e.key === 'F3') { go('chq'); return true; }
      if (e.key === 'F4') { go('bank'); return true; }
      const inBox = e.target.matches && e.target.matches('input');
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step && !(inBox && e.target.type === 'date')) { const n = rows().length; if (n) { at = Math.max(0, Math.min(n - 1, at + step)); draw(); } return true; }
      if (e.key === 'Enter') {
        if (e.target === cq('no')) { cq('due').focus(); return true; }
        if (e.target === cq('due') && mode === 'in' && !bank.id) { pickB(); return true; }
        if (e.target === cq('bank')) { pickB(); return true; }
        take(true); return true;
      }
      return false;
    };
    draw();
    if (tab === 'chq' && mode) cq('no').focus(); else p.q('[data-ok]').focus();
  }

  // «اختيار البنك المسحوب عليه الشيك» (فارما فلاي IncomingChecksBanks): اضافة / تعديل / حذف، وEnter بياخد البنك
  function pickChequeBank(cur, onPick, back) {
    const st = { list: [], at: 0 };
    const p = popup('chqbank', 'اختيار البنك المسحوب عليه الشيك',
      '<div class="cd-gridwrap cs-accgrid"><table class="cd-grid cs-grid"><thead><tr><th>الاسم</th><th class="num">شيكات</th></tr></thead><tbody><tr><td colspan="2" class="ag-muted">بيحمّل…</td></tr></tbody></table></div>' +
      '<p class="sa-err ag-err" role="alert"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-b="ok">اختيار <kbd>Enter</kbd></button><button type="button" class="it-btn it-soft" data-b="add">اضافة</button>' +
        '<button type="button" class="it-btn it-soft" data-b="edit">تعديل</button><button type="button" class="it-btn it-soft" data-b="del">حذف</button>' +
        '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    p.back = back;
    const draw = () => {
      st.at = Math.max(0, Math.min(st.at, st.list.length - 1));
      p.q('tbody').innerHTML = st.list.length ? st.list.map((b, i) => '<tr data-i="' + i + '"' + (i === st.at ? ' class="sel"' : '') + '><td dir="auto">' + esc(b.name) + '</td>' +
        '<td class="num" dir="ltr">' + (Number(b.n) || '') + '</td></tr>').join('') : '<tr><td colspan="2" class="ag-muted">مفيش بنوك: دوس «اضافة»</td></tr>';
      const on = p.q('tr.sel');
      if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    };
    const load = (focusId) => rpc('cheque_banks_list').then((r) => {
      if (pops.indexOf(p) < 0) return;
      st.list = r || [];
      const i = st.list.findIndex((b) => String(b.id) === String(focusId != null ? focusId : cur));
      if (i >= 0) st.at = i;
      draw();
    }).catch((e) => p.err(e.message));
    const name = (title, label, now, done) => {
      const w = popup('chqbankname', title, '<label class="sa-f"><span>' + label + '</span><input data-n dir="auto" maxlength="60" autocomplete="off" value="' + esc(now || '') + '"></label>' +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>حفظ</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      w.back = p.q('[data-b="ok"]');   // بعد الحفظ: Enter بياخد البنك اللي اتعلّم
      const box = w.q('[data-n]');
      const ok = () => {
        const v = box.value.trim();
        if (v.length < 2) { w.err(label); box.focus(); return; }
        done(v).then(() => close(w)).catch((e) => { w.err(e.message); box.focus(); });
      };
      w.q('[data-ok]').onclick = ok;
      w.key = (e) => { if (e.key === 'Enter' && e.target === box) { ok(); return true; } return false; };
      box.focus(); box.select();
    };
    const act = {
      ok() { const b = st.list[st.at]; if (!b) return; p.back = null; close(p); onPick(b); },
      add() { name('بنك جديد', 'ادخل اسم البنك', '', (v) => rpc('cheque_bank_save', { p: { name: v } }).then((r) => load(r.id))); },
      edit() {
        const b = st.list[st.at];
        if (!b) return;
        name('تعديل البنك', 'قم بادخال الاسم المعدل للحساب', b.name, (v) => rpc('cheque_bank_save', { p: { id: b.id, name: v } }).then((r) => load(r.id)));
      },
      del() {
        const b = st.list[st.at];
        if (!b) return;
        ask('هل تريد حذف البنك: ' + b.name, () => rpc('cheque_bank_delete', { p_id: b.id }).then(() => load()).catch((e) => p.err(e.message)));
      }
    };
    p.w.addEventListener('click', (e) => {
      const b = e.target.closest('[data-b]');
      if (b) { act[b.getAttribute('data-b')](); return; }
      const r = e.target.closest('tr[data-i]');
      if (r) { st.at = Number(r.getAttribute('data-i')); draw(); if (e.detail > 1) act.ok(); }
    });
    p.key = (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) { st.at += step; draw(); return true; }
      if (e.key === 'Insert') { act.add(); return true; }
      if (e.key === 'Delete') { act.del(); return true; }
      if (e.key === 'Enter') { act.ok(); return true; }
      return false;
    };
    p.q('[data-b="ok"]').focus();
    load();
  }

  // الجنب زي فارما فلاي: القيمة، الخصم، القيمة بعد الخصم، رصيد بالحساب، المدفوع، وحفظ / خروج
  // شكل شبابيك الدفع (طلبه 2026-12-15): الجنب لوح الحساب، وتحت المدفوع «المديونية بعد الدفع» كبيرة (الرصيد − المدفوع − الخصم، زي الدفتر)،
  // والزراير صف واحد تحت الشاشة: «حفظ» بلون البرنامج والباقي هادي و«خروج» في الآخر
  function sideHtml(pre, discOk, extra) {
    return '<div class="cs-side pay-sum">' +
      '<div class="sa-f"><span>القيمة</span><output id="' + pre + 'Val" dir="ltr">0.00</output></div>' +
      '<label class="sa-f"><span>الخصم</span><input id="' + pre + 'Disc" inputmode="decimal" dir="ltr" autocomplete="off" value="0"' +
        (discOk ? '' : ' disabled title="الخصم للمالك والمدير بس"') + '></label>' +
      // «نسبة» الخصم جنب قيمته (سداد المشتريات في فارما فلاي)
      (pre === 'cp' ? '<label class="sa-f"><span>نسبة الخصم %</span><input id="cpPct" inputmode="decimal" dir="ltr" autocomplete="off"></label>' : '') +
      '<div class="sa-f"><span>القيمة بعد الخصم</span><output id="' + pre + 'Net" dir="ltr">0.00</output></div>' +
      '<div class="sa-f"><span>رصيد بالحساب</span><output id="' + pre + 'Bal" dir="ltr">—</output></div>' +
      '<label class="sa-f huge pay-big"><span>المدفوع</span><input id="' + pre + 'Paid" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
      '<div class="pay-res"><span>المديونية بعد الدفع</span><strong><b id="' + pre + 'After" dir="ltr">—</b></strong></div></div>' +
      '<div class="cs-sideacts pay-acts cd-noprint"><button type="button" class="it-btn sa-ok" data-act="save">حفظ <kbd>Enter</kbd></button>' + (extra || '') +
        '<button type="button" class="it-btn it-soft pay-exit" data-act="exit">خروج <kbd dir="ltr">Esc</kbd></button></div>';
  }

  // ------------------------------------------------------------------ «جرد خزينة النقدية» (Ctrl+D)
  function denomsPopup(onTake) {
    const DENOMS = curMoney()[0];
    const p = popup('denoms', 'شاشة عد النقدية',
      '<table class="cs-den"><thead><tr><th>العدد</th><th>الفئة</th><th class="num">القيمة</th></tr></thead><tbody>' +
      DENOMS.map((d, i) => '<tr><td><input data-d="' + i + '" inputmode="decimal" dir="ltr" autocomplete="off" aria-label="عدد ' + esc(denomName(d)) + '"></td>' +
        '<td>' + denomName(d) + '</td><td class="num" dir="ltr" data-v="' + i + '"></td></tr>').join('') +
      '</tbody></table><div class="sa-f huge"><span>المجموع</span><output data-total dir="ltr">0.00</output></div><p class="ag-muted cs-denhint">اضغط ( * ) لمسح كل المحتويات</p><p class="sa-err ag-err"></p>' +
      '<div class="sa-acts"><button type="button" class="it-btn" data-take>موافق</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
    p.back = $q('#chCounted');
    const boxes = Array.prototype.slice.call(p.w.querySelectorAll('input[data-d]'));
    const sum = () => {
      let t = 0, bad = false;
      boxes.forEach((b, i) => {
        const n = amount(b.value);
        if (n !== null && (isNaN(n) || n % 1)) bad = true;
        const v = n && !isNaN(n) ? r2(n * DENOMS[i]) : 0;
        t += v;
        p.q('[data-v="' + i + '"]').textContent = v ? money(v) : '';
      });
      p.q('[data-total]').textContent = money(t);
      p.err(bad ? 'العدد رقم صحيح' : '');
      return bad ? NaN : r2(t);
    };
    p.w.addEventListener('input', sum);
    const take = () => { const t = sum(); if (isNaN(t)) return; p.back = null; close(p); onTake(t); };
    p.q('[data-take]').onclick = take;
    // زي فارما فلاي: الخروج بعد العد بيسأل، و«*» بيمسح كل الخانات
    p.esc = () => { if (boxes.some((b) => b.value.trim())) ask('متأكد من الخروج؟ سيتم الغاء نتيجة العد', () => close(p)); else close(p); };
    p.key = (e) => {
      if (e.key === '*') { boxes.forEach((b) => { b.value = ''; }); sum(); boxes[0].focus(); return true; }
      if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return false;
      const i = boxes.indexOf(document.activeElement);
      if (e.key === 'Enter' && (i < 0 || i === boxes.length - 1)) { if (document.activeElement && document.activeElement.hasAttribute('data-close')) return false; take(); return true; }
      const j = i + (e.key === 'ArrowUp' ? -1 : 1);
      if (i >= 0 && boxes[j]) { boxes[j].focus(); return true; }
      return e.key === 'Enter';
    };
    boxes[0].focus();
  }

  // «مذكرات الوردية»: «مفكرة الأحوال» اللي اتكتبت من بداية الوردية لحد آخرها (فارما فلاي بيجيب المذكرات من تاريخ معيّن:
  // «Remarks where Settled = 0 and ztime >= …»)، عشان اللي مستلم الوردية يعرف اللي حصل فيها
  function shiftNotes(from, to) {
    const ms = (x) => new Date(x).getTime(), a = from ? ms(from) : null, b = to ? ms(to) : null;
    return rpc('note_list', { p_kind: 'shift' }).then((list) => (list || []).filter((n) => (a == null || ms(n.at) >= a) && (b == null || ms(n.at) <= b)).reverse());
  }
  function notesHtml(list) {
    return '<div class="cs-notes"><b>مذكرات الوردية <small>(مفكرة الأحوال)</small></b>' + (list.length
      ? '<ul>' + list.map((n) => '<li><span dir="ltr">' + esc(stamp(n.at)) + '</span> <span dir="auto">' + esc(n.body) + '</span></li>').join('') + '</ul>'
      : '<p class="ag-muted">مفيش مذكرات اتكتبت في الوردية دي</p>') + '</div>';
  }
  function openHandover(u) {
    ui = u;
    const big = boss();
    const st = { info: null, uuid: uuid(), busy: false };
    const body = shell('جرد خزينة النقدية', 'cash-handover',
      '<div class="cs-facts">' +
        '<div><span>الخزينة</span><b id="chDrawer">…</b></div><div><span>هتتسلم لـ</span><b id="chSafe">…</b></div>' +
        '<div><span>الوردية</span><b id="chShift" dir="ltr">…</b></div><div><span>من</span><b id="chSince" dir="ltr">…</b></div>' +
        '<div><span>فواتير البيع في الوردية</span><b id="chSales" dir="ltr">…</b></div>' +
      '</div>' +
      '<div class="cs-jard">' +
        // زي فارما فلاي: رقم ثابت من «اعدادات فلاى» (MoneyLeftInCashDrawer)، مش خانة بتتكتب
        '<label class="sa-f cs-left"><span>المبلغ الذى سيبقى بالخزينة</span><input id="chLeft" dir="ltr" value="0.00" readonly tabindex="-1" title="بيتغير من «اعدادات فلاى»"></label>' +
        '<label class="cs-big"><span>قيمة المبيعات</span><input id="chCounted" inputmode="decimal" dir="ltr" autocomplete="off" placeholder="0.00"></label>' +
        '<p class="cs-star">اضغط <kbd>*</kbd> لاظهار شاشة عد النقدية</p>' +
        '<p class="cs-sub" id="chLine"></p>' +
      '</div>' +
      '<div id="chNotes"></div>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-act="save">اتمام عملية الجرد <kbd>Enter</kbd></button>' +
        '<button type="button" class="it-btn it-soft" data-act="denoms"><kbd>*</kbd> شاشة عد النقدية</button>' +
        (big ? '<button type="button" class="it-btn it-soft" data-act="follow">متابعة خزينة النقدية <kbd dir="ltr">Ctrl+F</kbd></button>' : '') +
        '<span class="it-sp"></span><button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div>');
    const counted = $q('#chCounted'), left = $q('#chLeft'), line = $q('#chLine');
    exitGuard = leaveGuard(() => (amount(counted.value) || 0) > 0);
    // سطر صغير تحت: اللي هيتسلم للخزنة، وللمالك والمدير المتوقع والعجز / الزيادة
    const calc = () => {
      const c = amount(counted.value), l = amount(left.value) || 0;
      if (c === null || isNaN(c) || isNaN(l)) { line.innerHTML = ''; return; }
      let t = 'هيتسلم لـ «' + esc((st.info && st.info.safe) || 'الخزنة') + '»: <b dir="ltr">' + money(c - l) + '</b>';
      if (big && st.info && st.info.expected != null) {
        const v = r2(c - Number(st.info.expected));
        t += ' · المتوقع <b dir="ltr">' + money(st.info.expected) + '</b> · <b id="chDiff" class="' + (v < 0 ? 'cs-neg' : v > 0 ? 'cs-pos' : '') + '">' + gap(v) + '</b>';
      }
      line.innerHTML = t;
    };
    // true = الوردية اتغيّرت (بيع أو حركة من شاشة تانية). mark = آخر حركة على الدرج: الكاشير مابيشوفش المتوقع، فالمرتجع والتحصيل بيبانوا منها
    let seq = 0;
    const load = () => { const my = seq += 1; return rpc('handover_info').then((r) => {
      if (my !== seq || !body.isConnected) return null;
      const sig = (x) => [x.shift_no, x.since, x.sales, x.expected, x.keep, x.mark].join('|'), was = st.info;
      st.info = r || {};
      if (!st.info.drawer) { flash('مفيش درج للكاش: طريقة الدفع «كاش» مش مربوطة بخزنة', true); return false; }
      $q('#chDrawer').textContent = st.info.drawer;
      $q('#chSafe').textContent = st.info.safe || 'مفيش خزنة تستلم';
      $q('#chShift').textContent = st.info.shift_no == null ? 'جديدة' : st.info.shift_no;
      $q('#chSince').textContent = stamp(st.info.since);
      $q('#chSales').textContent = st.info.sales == null ? '0' : st.info.sales;
      left.value = Number(st.info.keep || 0).toFixed(2);
      calc();
      shiftNotes(st.info.since, null).then((list) => { const box = $q('#chNotes'); if (box && body.isConnected) box.innerHTML = notesHtml(list); }).catch(() => {});
      return !!was && sig(was) !== sig(st.info);
    }); };
    const AGAIN = 'في بيع أو حركة اتسجلت بعد ما فتحت الشاشة دي: عدّ الدرج تاني قبل الحفظ';
    fresher(st, body, load, () => counted.value.trim() !== '' || pops.some((p) => p.name === 'denoms'), AGAIN);
    let early = false;
    const save = () => {
      if (st.busy) return;
      if (!st.info) {   // بيانات الدرج لسه ماوصلتش: «المبلغ الذى سيبقى» مش معروف، فالحفظ بيستناها
        if (!early) { early = true; load().then(() => { early = false; if (st.info && st.info.drawer && body.isConnected) save(); }).catch((e) => { early = false; fail(e); }); }
        return;
      }
      const c = amount(counted.value), l = amount(left.value) || 0;
      if (c === null || isNaN(c)) { flash('اكتب «قيمة المبيعات»: المبلغ اللي اتعد في الدرج', true); counted.focus(); return; }
      if (isNaN(l) || l > c) { flash('المبلغ اللي اتعد أقل من «المبلغ الذى سيبقى بالخزينة» ' + money(l), true); counted.focus(); return; }
      // سؤال فارما فلاي: «متأكد من اتمام عملية الجرد؟» و«المبلغ الذى تم عده» و(للمالك والمدير) العجز أو الزيادة بخزينة النقدية
      const ex = big && st.info && st.info.expected != null ? r2(c - Number(st.info.expected)) : null;
      ask('متأكد من اتمام عملية الجرد؟\nالمبلغ الذى تم عده: ' + money(c) + (l ? '\nالمبلغ الذى سيبقى بالخزينة: ' + money(l) : '') +
        (ex === null ? '' : '\n' + (ex < 0 ? 'العجز' : ex > 0 ? 'الزيادة' : 'لا عجز ولا زيادة') + ' بخزينة النقدية: ( ' + money(Math.abs(ex)) + ' )') +
        '\n«' + ((st.info && st.info.safe) || '') + '» تستلم ' + money(c - l), () => sure(st, body, load, AGAIN, () => {
        rpc('cash_handover', { p: { counted: c, left: l, client_uuid: st.uuid } }).then((r) => {
          st.busy = false;
          if (!body.isConnected) return;
          st.uuid = uuid();
          const done = 'اتقفلت الوردية ' + r.shift_no + ': «' + (r.safe || (st.info && st.info.safe) || '') + '» استلمت ' + money(Number(r.counted) - Number(r.left || 0)) +
            (Number(r.left) ? '، وفضل بالخزينة ' + money(r.left) : '') + (r.diff != null ? ' · المتوقع ' + money(r.expected) + ' · ' + gap(r.diff) : '');
          flash(done);
          // «ShiftCloseReceipt»: إيصال التقفيل بيتطبع بعد التسليم لو الجهاز مختاره
          if (window.AgzaReceipt && window.AgzaReceipt.bigConf && window.AgzaReceipt.bigConf().shift) printShiftReceipt(null);
          // «فتح درج النقدية» بعد الجرد زي فارما فلاي (اعدادات فلاى، للجهاز ده): الفلوس بتطلع من الدرج للخزنة
          if (window.AgzaDrawer) window.AgzaDrawer.open().then((d) => { if (!d.ok && body.isConnected) flash(done + ' · ' + d.error, true); });
          counted.value = '';
          load().catch(fail);
          counted.focus();
        }).catch((e) => { st.busy = false; fail(e); });
      }), { save: true });
    };
    const denoms = () => denomsPopup((t) => { counted.value = String(t); calc(); counted.focus(); });
    body.addEventListener('input', calc);
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || e.target.closest('.sa-pop')) return;
      const a = b.getAttribute('data-act');
      if (a === 'save') save();
      else if (a === 'denoms') denoms();
      else if (a === 'follow' && !ui.show('cashfollow')) flash('«متابعة خزينة النقدية» مش متاحة ليك', true);   // في شباكها
    });
    keyFor = (e) => {
      if ((e.key === '*' || e.code === 'NumpadMultiply') && (e.target === counted || e.target === left || !e.target.matches('input, select, textarea'))) { denoms(); return true; }
      return enterNext(e, ['chCounted'], save);
    };
    load().catch(fail);
    counted.focus();
  }

  // ------------------------------------------------------------------ «متابعة خزينة النقدية» (Ctrl+F)
  function openFollow(u) {
    ui = u;
    if (!boss()) { denied('متابعة خزينة النقدية', 'للمالك والمدير'); return; }
    const st = { rows: [], sel: 0, more: true, limit: 100 };
    shell('متابعة خزينة النقدية', 'cash-follow',
      '<p class="cs-sub">الخزينة: <b id="cfDrawer">…</b></p>' +
      '<div class="cd-main"><div class="cd-gridwrap"><table class="cd-grid cs-grid"><thead><tr><th>مسلسل</th><th>تاريخ البداية</th><th>وقت البداية</th>' +
        '<th>تاريخ الإنتهاء</th><th>وقت الإنتهاء</th><th class="num">المبلغ المتوقع</th><th class="num">العد الفعلى</th><th class="num">الفارق</th><th>المستخدم</th><th>الماكينة</th></tr></thead>' +
        '<tbody id="cfRows"></tbody></table></div>' +
        '<div class="cd-side cd-noprint"><button type="button" class="it-btn" data-act="drawer">فتح خزينة النقدية</button>' +
          '<button type="button" class="it-btn" data-act="fix">تعديل القيمة</button>' +
          '<button type="button" class="it-btn" data-act="detail">تفاصيل الوردية <kbd>Enter</kbd></button>' +
          '<button type="button" class="it-btn" data-act="print">طباعة كشف</button>' +
          '<button type="button" class="it-btn" data-act="hand">جرد الخزينة <kbd dir="ltr">Ctrl+D</kbd></button>' +
          '<button type="button" class="it-btn it-soft" data-act="more">ورديات أقدم</button>' +
          '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div></div>');
    const body = ui.body();
    const tb = $q('#cfRows');
    const rowHtml = (r, i) => '<tr data-i="' + i + '" class="' + (r.open ? 'open' : '') + (i === st.sel ? ' sel' : '') + '">' +
      '<td dir="ltr">' + esc(r.no) + (r.open ? ' <span class="cs-tag">شغالة</span>' : '') + '</td><td dir="ltr">' + esc(dayOf(r.start)) + '</td><td dir="ltr">' + esc(timeOf(r.start)) + '</td>' +
      '<td dir="ltr">' + (r.open ? '—' : esc(dayOf(r.end))) + '</td><td dir="ltr">' + (r.open ? '—' : esc(timeOf(r.end))) + '</td>' +
      '<td class="num cs-green">' + (r.expected == null ? '—' : money(r.expected)) + '</td><td class="num">' + (r.counted == null ? '—' : money(r.counted)) + '</td>' +
      '<td class="num">' + (r.diff == null ? '—' : signed(r.diff)) + '</td><td dir="auto">' + esc(r.user || '') + '</td><td dir="auto">' + esc(r.machine || '') + '</td></tr>';
    const draw = () => {
      tb.innerHTML = st.rows.length ? st.rows.map(rowHtml).join('') : '<tr><td colspan="10" class="ag-muted">مفيش ورديات لسه</td></tr>';
      const on = tb.querySelector('tr.sel');
      if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
      $q('[data-act="more"]').disabled = !st.more;
    };
    const load = (older) => {
      const last = st.rows[st.rows.length - 1];
      return rpc('shift_list', { p: Object.assign({ limit: st.limit }, older && last ? { before_id: last.id } : {}) }).then((r) => {
        if (kindNow() !== 'cash-follow') return;
        $q('#cfDrawer').textContent = (r && r.drawer) || '—';
        const got = (r && r.rows) || [];
        st.rows = older ? st.rows.concat(got) : got;
        st.more = got.length >= st.limit;
        if (!older) st.sel = Math.min(st.sel, Math.max(0, st.rows.length - 1));
        draw();
      }).catch(fail);
    };
    const cur = () => st.rows[st.sel];
    const detail = () => { const r = cur(); if (r) shiftDetail(r); };
    const fix = () => {
      const r = cur();
      if (!r) return;
      if (r.open) { flash('هذه الوردية لم تجرد بعد. لجرد الخزينة اضغط الزرار المسئول عن ذلك بأسفل («جرد الخزينة»)', true); return; }   // نص فارما فلاي
      const p = popup('fix', 'تعديل القيمة: الوردية ' + r.no,
        '<div class="sa-two"><div class="sa-f"><span>المبلغ المتوقع</span><output dir="ltr">' + money(r.expected) + '</output></div>' +
        '<div class="sa-f"><span>العد الفعلى المسجل</span><output dir="ltr">' + money(r.counted) + '</output></div></div>' +
        '<label class="sa-f huge"><span>العد الفعلى الصح</span><input data-new inputmode="decimal" dir="ltr" autocomplete="off" value="' + esc(r.counted) + '"></label>' +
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
            flash('اتعدلت الوردية ' + x.shift_no + ': العد الفعلى ' + money(x.counted) + ' · ' + gap(x.diff));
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
      else if (a === 'hand' && !ui.show('handover')) flash('«جرد خزينة النقدية» مش متاحة ليك', true);   // في شباكها
      else if (a === 'more') load(true);
      // «طباعة كشف» زي فارما فلاي: إيصال الوردية المختارة، والشغالة لأ
      else if (a === 'print') { const r = cur(); if (r && r.open) flash('يجب اقفال هذه الوردية قبل طباعتها', true); else if (r) shiftDetail(r, true); }
      // «فتح خزينة النقدية»: الدرج بإعداد الجهاز ده (نفس «خيارات المبيعات ← O»)؛ كان بيقول «لسه مفيش درج» من قبل ما الدرج يتبني
      else if (a === 'drawer') {
        const D = window.AgzaDrawer;
        if (!D || !D.conf().on) flash('درج النقدية مقفول على الجهاز ده: افتحه من «اعدادات فلاى ← خيارات الطباعة ← درج النقدية»', true);
        else { flash('بيفتح الدرج…'); D.open().then((d) => flash(d.ok ? 'اتفتح درج النقدية' : d.error, !d.ok)); }
      }
    });
    keyFor = (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 15, PageUp: -15 }[e.key];
      if (step && st.rows.length) { st.sel = Math.max(0, Math.min(st.rows.length - 1, st.sel + step)); draw(); return true; }
      if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) { detail(); return true; }
      return false;
    };
    // زي فارما فلاي: أول ما الشاشة تفتح «ادخل عدد العمليات المراد اظهارها» (100 = اللي فارما فلاي بيبدأ بيه، Esc = 100)
    const p = popup('count', 'متابعة خزينة النقدية',
      '<label class="sa-f huge"><span>ادخل عدد العمليات المراد اظهارها</span><input data-n inputmode="numeric" dir="ltr" autocomplete="off" value="100"></label>' +
      '<p class="sa-err ag-err"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>موافق</button><button type="button" class="it-btn it-soft" data-close>إلغاء</button></div>');
    const nBox = p.q('[data-n]');
    const go = (n) => { close(p); st.limit = n; load(false); };
    const ok = () => {
      const n = Number(String(nBox.value).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).trim());
      if (!Number.isInteger(n) || n < 1 || n > 2000) { p.err('اكتب رقم من 1 لـ 2000'); nBox.focus(); return; }
      go(n);
    };
    p.q('[data-ok]').onclick = ok;
    p.esc = () => go(100);
    p.key = (e) => { if (e.key === 'Enter') { ok(); return true; } return false; };
    nBox.focus();
    nBox.select();
  }
  // «إيصال تقفيل الوردية» 80 مم: p_shift فاضي = الوردية اللي لسه متسلمة
  function printShiftReceipt(id) {
    if (!window.AgzaReceipt || !window.AgzaReceipt.printShift) { flash('الطباعة محتاجة تحديث البرنامج', true); return; }
    Promise.all([rpc('shift_receipt', id == null ? {} : { p_shift: id }), rpc('receipt_info')]).then(([s, i]) => window.AgzaReceipt.printShift(s, i || {})).catch(fail);
  }
  function shiftDetail(r, andPrint) {
    const p = popup('detail', 'تفاصيل الوردية ' + r.no, '<p class="sa-count">بحسب…</p>', true);
    rpc('shift_detail', { p_shift: r.id }).then((d) => shiftNotes(d.shift && d.shift.start, d.shift && !d.shift.open ? d.shift.end : null).catch(() => null).then((notes) => {
      if (pops.indexOf(p) < 0) return;
      const s = d.shift || {};
      p.q('.sa-in').innerHTML =
        '<div class="cs-facts"><div><span>من</span><b dir="ltr">' + esc(stamp(s.start)) + '</b></div><div><span>لحد</span><b dir="ltr">' + (s.open ? 'شغالة' : esc(stamp(s.end))) + '</b></div>' +
        '<div><span>فكّة البداية</span><b dir="ltr">' + money(s.opening) + '</b></div>' +
        (s.open ? '' : '<div><span>المبلغ المتوقع</span><b dir="ltr">' + money(s.expected) + '</b></div><div><span>العد الفعلى</span><b dir="ltr">' + money(s.counted) + '</b></div>' +
          '<div><span>الفارق</span>' + signed(s.diff) + '</div>' +
          (r.left != null ? '<div><span>فضل بالخزينة</span><b dir="ltr">' + money(r.left) + '</b></div>' : '') +
          (r.safe ? '<div><span>استلمتها</span><b dir="auto">' + esc(r.safe) + '</b></div>' : '')) + '</div>' +
        '<table class="ag-table cs-heads"><thead><tr><th>البند</th><th>العدد</th><th class="num">المبلغ</th></tr></thead><tbody>' +
          (d.heads || []).map((h) => '<tr><td dir="auto">' + esc(h.head) + '</td><td dir="ltr">' + h.n + '</td><td class="num">' + signed(h.total) + '</td></tr>').join('') +
          '<tr class="cs-sum"><td>الإجمالي</td><td dir="ltr">' + (d.n || 0) + '</td><td class="num">' + signed(d.total) + '</td></tr></tbody></table>' +
        '<div class="cd-rwrap cs-detail"><table class="cd-rtable"><thead><tr><th>اليوم</th><th>الوقت</th><th>البند</th><th>البيان</th><th class="num">داخل</th><th class="num">خارج</th><th>بواسطة</th></tr></thead><tbody>' +
          ((d.rows || []).length ? d.rows.map((x) => '<tr><td dir="ltr">' + esc(dmy(x.day)) + '</td><td dir="ltr">' + esc(x.time) + '</td><td dir="auto">' + esc(x.head) + '</td>' +
            '<td dir="auto">' + esc(x.note || '') + '</td><td class="num">' + (Number(x.in) ? money(x.in) : '') + '</td><td class="num">' + (Number(x.out) ? money(x.out) : '') + '</td>' +
            '<td dir="auto">' + esc(x.by || '') + '</td></tr>').join('') : '<tr><td colspan="7" class="ag-muted">مفيش حركات في الوردية دي</td></tr>') +
        '</tbody></table></div>' + (notes ? notesHtml(notes) : '') +
        '<div class="sa-acts cd-noprint"><button type="button" class="it-btn" data-print>طباعة</button><button type="button" class="it-btn" data-receipt>إيصال التقفيل (80مم)</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>';
      p.q('[data-print]').onclick = () => printEl(p.w);
      p.q('[data-receipt]').onclick = () => printShiftReceipt(r.id);
      p.q('[data-close]').focus();
      if (andPrint) printEl(p.w);
    })).catch((e) => { if (pops.indexOf(p) >= 0) p.q('.sa-in').innerHTML = '<p class="ag-err">' + esc(e.message) + '</p><div class="sa-acts"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>'; });
  }

  // ------------------------------------------------------------------ «الحركة» على بند أو على سحب / تمويل صاحب المنشأة
  function datesHtml() {
    return '<div class="cd-dates cs-dates"><label>من<input type="date" data-from value="' + monthStart() + '"></label><label>الى<input type="date" data-to value="' + today() + '"></label>' +
      '<button type="button" class="it-btn" data-show>عرض</button></div>';
  }
  function catMoves(title, params, back) {
    const p = popup('cmoves', 'الحركة: ' + title, datesHtml() + '<div class="cs-out"></div><div class="sa-acts cd-noprint"><button type="button" class="it-btn" data-print>طباعة</button>' +
      '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
    p.back = back;
    let nth = 0;   // آخر فترة اتطلبت هي اللي بتتعرض، حتى لو ردها وصل الأول
    const show = () => {
      const my = ++nth;
      p.q('.cs-out').innerHTML = '<p class="sa-count">بحسب…</p>';
      rpc('category_moves', { p: Object.assign({ from: p.q('[data-from]').value, to: p.q('[data-to]').value }, params) }).then((r) => {
        if (my !== nth || pops.indexOf(p) < 0) return;
        p.q('.cs-out').innerHTML = '<p class="cs-sub">من ' + esc(dmy(r.from)) + ' لـ ' + esc(dmy(r.to)) + ' · ' + r.n + ' حركة · الإجمالي <b dir="ltr">' + money(r.total) + '</b></p>' +
          '<div class="cd-rwrap"><table class="cd-rtable"><thead><tr><th>الرقم</th><th>التاريخ</th><th>الوقت</th><th class="num">المبلغ</th><th>الحساب</th><th>بيان الحركة</th><th>المستخدم</th></tr></thead><tbody>' +
          ((r.rows || []).length ? r.rows.map((x) => '<tr><td dir="ltr">' + esc(x.no || '') + '</td><td dir="ltr">' + esc(dmy(x.day)) + '</td><td dir="ltr">' + esc(x.time) + '</td>' +
            '<td class="num">' + money(x.amount) + '</td><td dir="auto">' + esc(x.account) + '</td><td dir="auto">' + esc(x.note || '') + '</td><td dir="auto">' + esc(x.by || '') + '</td></tr>').join('')
            : '<tr><td colspan="7" class="ag-muted">مفيش حركة في الفترة دي</td></tr>') + '</tbody></table></div>';
      }).catch((e) => { if (my === nth && pops.indexOf(p) >= 0) p.q('.cs-out').innerHTML = '<p class="ag-err">' + esc(e.message) + '</p>'; });
    };
    p.q('[data-show]').onclick = show;
    p.q('[data-print]').onclick = () => printEl(p.w);
    show();
  }

  // ------------------------------------------------------------------ «صرف / استلام نقدية متنوعة»
  const MISC = {
    pay: { title: 'صرف نقدية متنوعة', kind: 'cash-pay', cat: 'out', fn: 'save_misc_payment', acc: 'تخصم من حساب', catKind: 'expense',
      owner: 'سحب من صاحب المنشأة', ownerKey: 'out', ownerHint: 'السحب لصاحب المنشأة مش مصروف: مابيدخلش في المكسب والخسارة' },
    rec: { title: 'استلام نقدية متنوعة', kind: 'cash-receive', cat: 'in', fn: 'save_misc_receipt', acc: 'تضاف الى حساب', catKind: 'revenue',
      owner: 'تمويل من صاحب المنشأة', ownerKey: 'in', ownerHint: 'التمويل من صاحب المنشأة مش إيراد: مابيدخلش في المكسب والخسارة' }
  };
  function openMisc(u, which) {
    ui = u;
    const c = MISC[which];
    if (!boss()) { denied(c.title, 'للمالك والمدير'); return; }
    const st = { uuid: uuid(), cats: [], busy: false, ready: false, early: [] };   // early: أسهم اتداست قبل ما البنود توصل
    const body = shell(c.title, c.kind,
      '<div class="cs-fields">' +
        // «العملية» جدول بالبنود كلها بالأسهم زي فارما فلاي (MSFlexGrid1)، مش قايمة منسدلة
        '<div class="cs-op"><div class="it-f"><span>العملية</span><div class="cd-gridwrap cs-opgrid" id="cmOp" tabindex="0" role="listbox" aria-label="العملية">' +
          '<table class="cd-grid cs-grid"><tbody></tbody></table></div></div>' +
          '<button type="button" class="it-btn it-soft" data-act="moves">الحركة</button></div>' +
        '<label class="sa-f huge"><span>المبلغ</span><input id="cmAmount" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
        accBox('cmAcc', c.acc, '', which === 'pay' ? 'الشيك للمورد بيتكتب من «تصفية مشتريات»' : 'استلام الشيك من «تصفية مبيعات أجلة» (شيك من عميل)') +
        '<div class="mic-row"><label class="it-f"><span>بيان الحركة</span><input id="cmNote" maxlength="300" dir="auto" autocomplete="off"><small class="cm-left" aria-live="polite"></small></label>' + M.dictate('#cmNote', 'قول بيان الحركة') + '</div>' +
      '</div>' +
      '<p class="it-hint" id="cmHint"></p>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-act="save">حفظ <kbd>Enter</kbd></button>' +
        '<button type="button" class="it-btn it-soft" data-act="cats">تعريف المجالات</button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div>' +
      '<h3 class="cs-h">اللي اتسجل دلوقتي</h3><table class="ag-table cs-done"><tbody id="cmDone"><tr><td class="ag-muted">لسه</td></tr></tbody></table>');
    const op = $q('#cmOp');
    st.op = 'owner';
    const opRows = () => [{ v: 'owner', name: c.owner }].concat(st.cats.map((x) => ({ v: String(x.id), name: x.name })));
    const hint = () => {
      $q('#cmHint').textContent = st.op === 'owner' ? c.ownerHint
        : (st.cats.length ? '' : 'مفيش بنود ' + (c.cat === 'out' ? 'مدفوعات' : 'مقبوضات') + ': اعملها من «تعريف المجالات»');
    };
    const drawOps = () => {
      op.querySelector('tbody').innerHTML = opRows().map((x) => '<tr data-v="' + esc(x.v) + '"' + (x.v === st.op ? ' class="sel" aria-selected="true"' : '') + '><td dir="auto">' + esc(x.name) + '</td></tr>').join('');
      const on = op.querySelector('tr.sel');
      if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
      hint();
    };
    const setOp = (v) => { st.op = v; drawOps(); };
    const fillAcc = (sel) => setAcc('cmAcc', sel || $q('#cmAcc').value || safeId());
    const load = () => Promise.all([rpc('cash_categories_list'), loadAccounts()]).then(([cats]) => {
      if (kindNow() !== c.kind) return;
      st.cats = (cats || []).filter((x) => x.kind === c.cat && x.active);
      if (!opRows().some((x) => x.v === st.op)) st.op = 'owner';
      st.ready = true;
      drawOps();
      st.early.splice(0).forEach(move);
      fillAcc();
    }).catch(fail);
    const move = (step) => { const r = opRows(), i = r.findIndex((x) => x.v === st.op); setOp(r[Math.max(0, Math.min(r.length - 1, i + step))].v); };
    const opName = () => (opRows().find((x) => x.v === st.op) || {}).name || '';
    const save = () => {
      if (st.busy) return;
      const k = st.op === 'owner' ? 'owner' : c.catKind, a = amount($q('#cmAmount').value), acc = $q('#cmAcc').value;
      if (!st.op) { flash('اختار العملية', true); op.focus(); return; }
      // نصوص فارما فلاي
      if (a === null || isNaN(a)) { flash('يجب ادخال قيمة رقمية فى خانة المبلغ', true); $q('#cmAmount').focus(); return; }
      if (a === 0) { flash('يجب ادخال قيمة لا تساو صفر فى خانة المبلغ', true); $q('#cmAmount').focus(); return; }
      if (!acc) { flash(which === 'pay' ? 'اختار الحساب' : 'يجب اختيار حساب لاضافة المبلغ اليه', true); return; }
      const what = opName(), note = $q('#cmNote').value;
      const left = which === 'pay' && accOf(acc) ? r2(Number(accOf(acc).balance || 0) - a) : 0;
      ask(what + ': ' + money(a) + ' ' + (which === 'pay' ? 'من' : 'في') + ' «' + accName(acc) + '»' + (left < 0 ? '، ورصيده هيبقى بالسالب (' + money(-left) + ')' : '') + '؟', () => {
        st.busy = true;
        const body2 = { kind: k, amount: a, account_id: Number(acc), note: note, client_uuid: st.uuid };
        if (k !== 'owner') body2.category_id = Number(st.op);
        rpc(c.fn, { p: body2 }).then((r) => {
          st.busy = false;
          if (kindNow() !== c.kind) return;
          st.uuid = uuid();
          flash('اتسجل ' + r.no + (r.balance != null ? ' · رصيد «' + accName(acc) + '» دلوقتي ' + money(r.balance) : ''));
          const done = $q('#cmDone');
          if (done.querySelector('.ag-muted')) done.innerHTML = '';
          done.insertAdjacentHTML('afterbegin', '<tr><td dir="ltr">' + esc(r.no) + '</td><td dir="auto">' + esc(what) + '</td><td class="num" dir="ltr">' + money(a) + '</td>' +
            '<td dir="auto">' + esc(accName(acc)) + '</td><td dir="auto">' + esc(note) + '</td></tr>');
          $q('#cmAmount').value = ''; $q('#cmNote').value = ''; noteLeft($q('#cmNote'));
          loadAccounts().then(() => { if (kindNow() === c.kind) fillAcc(acc); }).catch(() => {});
          // زي فارما فلاي: «تمت العملية هل تريد اجراء مدفوعات لمبلغ آخر؟» («لا» بتقفل الشاشة)
          ask(which === 'pay' ? 'تمت العملية هل تريد اجراء مدفوعات لمبلغ آخر؟' : 'تمت العملية هل تريد استلام مبلغ آخر؟',
            () => $q('#cmAmount').focus(), { yesFirst: true, no: () => ui.closeWindow() });
        }).catch((e) => { st.busy = false; fail(e); });
      });
    };
    const moves = () => {
      if (st.op === 'owner') catMoves(c.owner, { owner: c.ownerKey }, op);
      else if (st.op) catMoves(opName(), { category_id: Number(st.op) }, op);
    };
    op.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-v]'); if (tr) setOp(tr.getAttribute('data-v')); op.focus(); });
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || e.target.closest('.sa-pop')) return;
      const a = b.getAttribute('data-act');
      if (a === 'save') save();
      else if (a === 'moves') moves();
      else if (a === 'cats' && !ui.show('cashcats')) flash('«تعريف مجالات المصروفات و المقبوضات» مش متاحة ليك', true);   // في شباكها
    });
    exitGuard = leaveGuard(() => (amount($q('#cmAmount').value) || 0) > 0);
    keyFor = (e) => {
      const step = e.target === op ? { ArrowDown: 1, ArrowUp: -1, Home: -1e9, End: 1e9 }[e.key] : 0;
      if (step) { if (st.ready) move(step); else st.early.push(step); return true; }
      return enterNext(e, ['cmOp', 'cmAmount', 'cmAcc', 'cmNote'], save);
    };
    let used = false;   // دوسة قبل ما القايمة توصل: المؤشر مايتسحبش من الخانة اللي راحلها
    ['pointerdown', 'keydown'].forEach((k) => body.addEventListener(k, () => { used = true; }, { once: true, capture: true }));
    load().then(() => { if (!used || document.activeElement === document.body) op.focus(); });
    ui.onFront = () => { if (kindNow() === c.kind) load(); };   // بند جديد اتعرّف في شباك تاني
  }

  // ------------------------------------------------------------------ البحث عن عميل / مورد
  const CUST = 'id,name,phone,balance,legacy_id,active';
  function findCustomers(q) {
    const t = ascii(q).trim();
    if (/^\d{1,9}$/.test(t)) return ui.call('/v_customer_pick?select=' + CUST + '&or=' + encodeURIComponent('(legacy_id.eq.' + t + ',id.eq.' + t + ')') + '&limit=5');
    const ts = words(t).slice(0, 5);
    if (!ts.length) return Promise.resolve([]);
    const and = encodeURIComponent('(' + ts.map((x) => 'name.ilike.*' + x + '*').join(',') + ')');
    return ui.call('/v_customer_pick?select=' + CUST + '&active=eq.true&and=' + and + '&order=name.asc&limit=100')
      .then((r) => (r && r.length ? M.nameFirst(q, r, null, 12) : ui.call('/v_customer_pick?select=' + CUST + '&active=eq.true').then((all) => M.soundNames(t, all, (x) => x.name, 12))));
  }
  function findSuppliers(q) {
    const S = 'id,name,legacy_id,active', t = ascii(q).trim();
    if (/^\d{1,9}$/.test(t)) return ui.call('/suppliers?select=' + S + '&or=' + encodeURIComponent('(legacy_id.eq.' + t + ',id.eq.' + t + ')') + '&limit=5');
    const ts = words(t).slice(0, 5);
    if (!ts.length) return ui.call('/suppliers?select=' + S + '&active=eq.true&order=name.asc&limit=30');
    const and = encodeURIComponent('(' + ts.map((x) => 'name.ilike.*' + x + '*').join(',') + ')');
    return ui.call('/suppliers?select=' + S + '&active=eq.true&and=' + and + '&order=name.asc&limit=100')
      .then((r) => (r && r.length ? M.nameFirst(q, r, null, 30) : ui.call('/suppliers?select=' + S + '&active=eq.true').then((all) => M.soundNames(t, all, (x) => x.name, 12))));
  }
  // خانة بحث بنتايج تحتها: الأسهم تختار وEnter ياخد
  // begin: Enter اتداس والبحث لسه بيرد: الاختيار الجديد بدأ من هنا
  function picker(input, hitsBox, find, label, take, begin) {
    let list = [], idx = 0, seq = 0, timer = 0, fresh = true, want = false;   // fresh: القايمة دي بتاعة المكتوب
    const draw = () => {
      hitsBox.classList.toggle('hidden', !list.length);
      hitsBox.innerHTML = list.map((x, i) => '<button type="button" data-k="' + i + '" class="' + (i === idx ? 'on' : '') + '">' + label(x) + '</button>').join('');
    };
    const one = () => { const x = list[idx]; list = []; draw(); take(x); };
    const run = () => {
      const my = ++seq, q = input.value; fresh = false;
      if (!q.trim()) { list = []; fresh = true; want = false; draw(); return; }
      find(q).then((r) => {
        if (my !== seq) return;
        list = r || []; idx = 0; fresh = true; draw();
        if (want) { want = false; if (list.length === 1 && !list.bySound) one(); }   // Enter اتداس قبل النتيجة
      }).catch(fail);
    };
    input.addEventListener('input', () => { fresh = false; want = false; clearTimeout(timer); timer = setTimeout(run, 200); });
    hitsBox.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) { const x = list[Number(b.getAttribute('data-k'))]; list = []; draw(); take(x); } });
    return {
      key: (e) => {
        if (e.target !== input) return false;
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) { idx = Math.max(0, Math.min(list.length - 1, idx + (e.key === 'ArrowDown' ? 1 : -1))); draw(); return true; }
        if (e.key === 'Enter') {
          clearTimeout(timer);
          if (fresh && list[idx]) { one(); return true; }
          want = true;
          if (begin && input.value.trim()) begin();
          run();
          return true;
        }
        return false;
      },
      clear: () => { list = []; draw(); }
    };
  }

  // ------------------------------------------------------------------ التصفية (مشتريات ومبيعات أجلة): الجدول والجنب
  // o: { pre, rows(), key(r), owed(r), paidTyped, accId() }
  function settleCalc(o, st) {
    const v = r2(st.rows.filter((r) => st.picked.has(o.key(r))).reduce((s, r) => s + Number(o.owed(r) || 0), 0));
    const d = amount($q('#' + o.pre + 'Disc').value);
    const disc = d && !isNaN(d) ? d : 0;
    $q('#' + o.pre + 'Val').textContent = money(v);
    $q('#' + o.pre + 'Net').textContent = money(v - disc);
    if (!st.typed) $q('#' + o.pre + 'Paid').value = v - disc > 0 ? String(r2(v - disc)) : '';
    accBal(o);
    afterCalc(o, st);
    return v;
  }
  const accBal = (o) => { const a = accOf(o.accId()); $q('#' + o.pre + 'Bal').textContent = a ? money(a.balance) : '—'; };   // رصيد الحساب المختار
  const owedSig = (o, rows) => rows.map((r) => o.key(r) + '=' + Number(o.owed(r) || 0)).join('|');   // الفواتير اللي لسه وباقي كل واحدة
  // «المديونية بعد الدفع»: الدفع والخصم الاتنين بينزّلوا الحساب (ph.pay_supplier / ph.collect_customer)
  function afterCalc(o, st) {
    const paid = amount($q('#' + o.pre + 'Paid').value), d = amount($q('#' + o.pre + 'Disc').value);
    const after = $q('#' + o.pre + 'After');
    if (after) after.textContent = st.bal == null ? '—' : money(r2(st.bal - (paid && !isNaN(paid) ? paid : 0) - (d && !isNaN(d) ? d : 0)));
  }

  // ------------------------------------------------------------------ «تصفية مشتريات» (مدفوعات نقدية - سداد مشتريات)
  function openPaySupplier(u, opts) {
    ui = u;
    if (!boss()) { denied('تصفية مشتريات', 'للمالك والمدير'); return; }
    const st = { sup: null, rows: [], picked: new Set(), typed: false, uuid: uuid(), busy: false };
    const body = shell('تصفية مشتريات', 'cash-supplier',
      '<div class="mic-row cs-find"><label class="it-f"><span>المورد (الاسم أو الرقم)</span><input id="cpQ" type="text" dir="auto" autocomplete="off" spellcheck="false"></label>' + M.mic('#cpQ', 'قول اسم المورد') + '</div>' +
      '<div class="sa-hits hidden" id="cpHits"></div>' +
      '<p class="cs-sub cs-who" id="cpWho">اختار المورد: فواتيره اللي لسه هتنزل هنا</p>' +
      '<div class="cs-pf pay"><div class="cs-pfmain">' +
        '<div class="cd-gridwrap cs-inv"><table class="cd-grid cs-grid"><thead><tr><th>م</th><th>رقم الفاتورة</th><th>تاريخها</th><th class="num">قيمة المنشأة للفاتورة</th>' +
          '<th class="num">القيمة الآجلة للفاتورة</th><th>سدد</th></tr></thead><tbody id="cpRows"></tbody></table></div>' +
        '<div class="cs-under"><label class="it-chk"><input type="checkbox" id="cpAll"> الكل <kbd>/</kbd></label>' +
          '<span>القيمة الغير المسددة <b id="cpOpen" dir="ltr">0.00</b></span><span>المختار <b id="cpN" dir="ltr">0</b></span></div>' +
        '<div class="cs-fields">' +
          accBox('cpAcc', 'تخصم من حساب', 'out') +
          '<label class="it-f"><span>رقم الإيصال</span><input id="cpReceipt" dir="auto" maxlength="40" autocomplete="off"></label>' +
          '<div class="mic-row"><label class="it-f"><span>بيان الحركة</span><input id="cpNote" maxlength="300" dir="auto" autocomplete="off"><small class="cm-left" aria-live="polite"></small></label>' + M.dictate('#cpNote', 'قول بيان الحركة') + '</div>' +
        '</div></div>' +
        sideHtml('cp', true, '<button type="button" class="it-btn it-soft" data-act="inv">فتح الفاتورة</button>' +
          '<button type="button" class="it-btn it-soft" data-act="val">لتغيير قيمة الفاتورة</button>' +
          '<button type="button" class="it-btn it-soft" data-act="sups">متابعة المدفوعات لهذا المورد</button>' +
          '<button type="button" class="it-btn it-soft" data-act="refresh">تحديث</button>') +
      '</div>');
    const tb = $q('#cpRows');
    const o = { pre: 'cp', key: (r) => r.doc_type + ':' + r.doc_id, owed: (r) => r.total, accId: () => $q('#cpAcc').value };
    // «نسبة الخصم %»: لو اتكتبت، الخصم = النسبة من قيمة المختار؛ لو الخصم اتكتب، النسبة بتتحسب منه
    const pickedVal = () => r2(st.rows.filter((r) => st.picked.has(o.key(r))).reduce((x, r) => x + Number(r.total || 0), 0));
    const refresh = () => {
      const v = pickedVal(), pct = amount($q('#cpPct').value);
      if (st.pctMode) $q('#cpDisc').value = pct && !isNaN(pct) && v > 0 ? String(r2(v * pct / 100)) : '0';
      settleCalc(o, st);
      if (!st.pctMode) { const d = amount($q('#cpDisc').value); $q('#cpPct').value = d && !isNaN(d) && v > 0 ? String(r2(d / v * 100)) : ''; }
      $q('#cpN').textContent = st.picked.size;
      $q('#cpAll').checked = st.rows.length > 0 && st.picked.size === st.rows.length;
    };
    const draw = () => {
      tb.innerHTML = !st.sup ? '' : st.rows.length ? st.rows.map((r, i) => {
        const k = o.key(r), on = st.picked.has(k);
        return '<tr data-k="' + esc(k) + '" class="' + (on ? 'sel' : '') + (st.cur === k ? ' cur' : '') + '"><td dir="ltr">' + (i + 1) + '</td><td dir="auto">' + esc(r.no || '') + '</td><td dir="ltr">' + esc(dmy(r.day)) + '</td>' +
          '<td class="num">' + mon(r.value) + '</td><td class="num">' + mon(r.total) + '</td><td><input type="checkbox"' + (on ? ' checked' : '') + ' aria-label="سدد"></td></tr>';
      }).join('') : '<tr><td colspan="6" class="ag-muted">كل فواتير المورد ده متسددة</td></tr>';
      $q('#cpOpen').textContent = money(st.rows.reduce((s, r) => s + Number(r.total || 0), 0));
      refresh();
    };
    // اختيار مورد: الخانات بتفضى والمؤشر بيتنقل في ساعتها، مش لما الحساب يوصل: كان اللي بيتكتب بدري بينزل «خصم» مش «مدفوع» (2026-12-24)
    // st.wait = الحساب لسه بييجي (الحفظ بيستنى)؛ st.clean = الخانات اتفضّت مع Enter، فاللي اتكتب بعدها بتاع المورد الجديد
    const WHO = $q('#cpWho').textContent;
    const wipe = () => { st.typed = false; st.pctMode = false; $q('#cpDisc').value = '0'; $q('#cpPct').value = ''; $q('#cpPaid').value = ''; };
    const blank = (s) => {
      if (st.sup && st.sup.id !== s.id) { st.sup = null; st.rows = []; st.bal = null; }
      if (!st.sup) $q('#cpWho').textContent = 'بجيب حساب «' + s.name + '»…';
      if (!st.clean) wipe();
      st.clean = false; st.picked = new Set(); st.cur = null; $q('#cpQ').value = s.name; st.shown = $q('#cpQ').value;
      draw();
    };
    // keep = قراية تانية لنفس المورد (fresher / sure / بعد الحفظ): اللي اتكتب واتعلّم بيفضل
    let seq = 0;
    const loadSup = (s, keep) => { const my = seq += 1; if (!keep) { st.wait = my; blank(s); } return rpc('supplier_unsettled', { p_supplier: s.id }).then((r) => {
      if (my !== seq || !body.isConnected || (keep && st.sup !== s)) return null;
      if (!keep) st.wait = 0;
      // ترتيب فارما فلاي: الإشعارات (المرتجعات) الأول، وبعدها الفواتير بترتيب إدخالها
      const rows = ((r && r.rows) || []).slice().sort((a, b) => (b.doc_type === 'purchase_return') - (a.doc_type === 'purchase_return') || Number(a.doc_id) - Number(b.doc_id));
      const bal = Number((r && r.balance) || 0);
      if (keep && bal === st.bal && owedSig(o, rows) === owedSig(o, st.rows)) return false;
      st.sup = s; st.rows = rows; st.bal = bal;
      if (keep) st.picked = new Set(rows.map(o.key).filter((k) => st.picked.has(k)));
      $q('#cpWho').innerHTML = '<b dir="auto">' + esc(s.name) + '</b>' + chip('المديونية', signed(r && r.balance), Number(r && r.balance) > 0 ? 'due' : '') +
        chip('فواتير لسه:', '<b dir="ltr">' + st.rows.length + '</b>');
      draw();
      return true;
    }).catch((e) => { if (keep) throw e; if (my === seq) { st.wait = 0; if (!st.sup && body.isConnected) $q('#cpWho').textContent = WHO; } fail(e); }); };
    const again = () => (st.sup && !st.wait ? loadSup(st.sup, true) : Promise.resolve(false));
    const dirty = () => st.sup && (st.picked.size || (amount($q('#cpPaid').value) || 0) > 0 || (amount($q('#cpDisc').value) || 0) > 0);
    fresher(st, body, () => { loadAccounts().then(() => { if (body.isConnected) accBal(o); }).catch(() => {}); return again(); }, dirty, CHANGED);
    // مورد تاني والأول مختار: «هل تريد تغيير هذا المورد» زي فارما فلاي («لا» = يفضل الأول)
    const pick = picker($q('#cpQ'), $q('#cpHits'), findSuppliers, (x) => '<span dir="auto">' + esc(x.name) + '</span><small dir="ltr">' + esc(x.legacy_id || x.id) + '</small>',
      (s) => {
        const go = () => { loadSup(s); land('#cpDisc', $q('#cpQ')); };
        if (!st.sup || st.sup.id === s.id) return go();
        const was = st.sup;
        ask('هل تريد تغيير هذا المورد', go, { yesFirst: true, no: () => { $q('#cpQ').value = was.name; $q('#cpDisc').focus(); } });
      }, () => { if (!st.sup) { wipe(); st.clean = true; } });
    // «متابعة المدفوعات لهذا المورد»: آخر مدفوعاته (من «خيارات مورد»)
    // «فتح الفاتورة» (زرار فارما فلاي في الشاشة دي): الفاتورة أو الإشعار الحالي بسطوره، و«طباعة»
    const openInv = () => {
      if (!st.sup) { flash('اختار المورد الأول', true); $q('#cpQ').focus(); return; }
      const r = st.rows.find((x) => o.key(x) === st.cur) || (st.picked.size === 1 ? st.rows.find((x) => st.picked.has(o.key(x))) : null);
      if (!r) { flash('دوس على الفاتورة الأول', true); return; }
      const back = r.doc_type === 'purchase_return';
      const p = popup('pinv', (back ? 'اشعار مرتجع مشتريات رقم ' : 'فاتورة مشتريات رقم ') + (r.no || ''), '<p class="sa-count">بيحمّل…</p>', true);
      p.back = $q('#cpQ');
      rpc('purchase_view', { p_kind: r.doc_type, p_id: r.doc_id }).then((v) => {
        if (pops.indexOf(p) < 0) return;
        if (!v) throw new Error('الفاتورة دي مش موجودة');
        const mm = (x) => (x ? String(x).slice(5, 7) + '/' + String(x).slice(0, 4) : '');
        const num = (x) => (x == null || x === '' ? '' : String(Number(x)));
        const heads = back ? ['م', 'الكود', 'اسم الصنف', 'الصلاحية', 'الكمية', 'سعر البيع', 'الخصم', 'إجمالي التكلفة']
          : ['م', 'الكود', 'اسم الصنف', 'الكمية', 'سعر البيع', 'الخصم', 'التكلفة', 'الصلاحية', 'بونص', 'إجمالي التكلفة'];
        const rows = (v.lines || []).map((l, i) => '<tr><td>' + (i + 1) + '</td><td dir="ltr">' + esc(l.code) + '</td><td dir="auto">' + esc(l.name) + (l.returned ? ' <b>إشعار</b>' : '') + '</td>' +
          (back ? '<td dir="ltr">' + mm(l.expiry) + '</td><td dir="ltr">' + num(l.units) + '</td><td class="num">' + money(l.price) + '</td><td dir="ltr">' + num(l.disc) + '</td>'
            : '<td dir="ltr">' + num(l.packs) + '</td><td class="num">' + money(l.price) + '</td><td dir="ltr">' + num(l.disc) + '</td><td class="num">' + Number(l.cost || 0).toFixed(3) + '</td>' +
              '<td dir="ltr">' + mm(l.expiry) + '</td><td dir="ltr">' + (Number(l.bonus) ? num(l.bonus) : '') + '</td>') +
          '<td class="num">' + mon(l.total) + '</td></tr>').join('');
        p.q('.sa-in').innerHTML = '<p class="cs-sub"><b dir="auto">' + esc(v.supplier || '') + '</b> · ' + esc(dmy(v.day)) + (v.our_no ? ' · رقمنا <span dir="ltr">' + esc(v.our_no) + '</span>' : '') +
            ' · ' + (v.settled ? 'مسددة' : 'غير مسددة') + '</p>' +
          '<div class="cd-rwrap"><table class="cd-rtable"><thead><tr>' + heads.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
            (rows || '<tr><td colspan="' + heads.length + '" class="ag-muted">مفيش سطور</td></tr>') + '</tbody></table></div>' +
          '<p class="cs-sub">' + (back ? 'اجمالي الاشعار ' : 'اجمالي الفاتورة ') + '<b>' + mon(v.total) + '</b></p>' +
          '<div class="sa-acts cd-noprint"><button type="button" class="it-btn" data-print>طباعة</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>';
        p.q('[data-print]').onclick = () => printEl(p.w);
        p.q('[data-close]').focus();
      }).catch((e) => { if (pops.indexOf(p) >= 0) p.q('.sa-in').innerHTML = '<p class="ag-err">' + esc(e.message) + '</p><div class="sa-acts"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>'; });
    };
    // «لتغيير قيمة الفاتورة» (زرار فارما فلاي في الشاشة دي): «ادخل قيمة الفاتورة الآجلة» ← «متأكد من تغيير قيمة الفاتورة»، للفاتورة
    // أو الإشعار الحالي (آخر واحدة اتداس عليها). الفرق بيتحط على الفاتورة كلها وفي حساب المورد، والسطور وتكلفتها زي ما هي
    const changeVal = () => {
      if (!st.sup) { flash('اختار المورد الأول', true); $q('#cpQ').focus(); return; }
      const r = st.rows.find((x) => o.key(x) === st.cur) || (st.picked.size === 1 ? st.rows.find((x) => st.picked.has(o.key(x))) : null);
      if (!r) { flash('دوس على الفاتورة الأول', true); return; }
      const back = r.doc_type === 'purchase_return', now = Math.abs(r2(r.total));
      const p = popup('pval', 'لتغيير قيمة الفاتورة',
        '<p class="cs-sub">' + (back ? 'اشعار مرتجع' : 'فاتورة مشتريات') + ' رقم <b dir="auto">' + esc(r.no || '') + '</b> · القيمة الآجلة دلوقتي <b dir="ltr">' + money(now) + '</b></p>' +
        '<label class="sa-f"><span>ادخل قيمة الفاتورة الآجلة</span><input data-val inputmode="decimal" dir="ltr" autocomplete="off" value="' + now.toFixed(2) + '"></label>' +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>موافق</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      p.back = $q('#cpQ');
      const box = p.q('[data-val]');
      const ok = () => {
        const v = amount(box.value);
        if (v === null || isNaN(v)) { p.err('ادخل قيمة الفاتورة الآجلة أرقام بس'); box.focus(); return; }
        if (r2(v) === now) { close(p); flash('القيمة زي ما هي: مفيش حاجة اتغيرت'); return; }
        ask('متأكد من تغيير قيمة الفاتورة', () => {
          rpc('change_purchase_total', { p: { client_uuid: uuid(), doc_type: r.doc_type, doc_id: r.doc_id, owed: r2(v) } }).then(() => {
            close(p);
            if (kindNow() !== 'cash-supplier') return;
            flash((back ? 'اتغيرت قيمة الاشعار ' : 'اتغيرت قيمة الفاتورة ') + (r.no || '') + ': ' + money(v) + ' بدل ' + money(now));
            // الفواتير من الدفتر تاني، والاختيار زي ما هو
            const keepPicked = new Set(st.picked), cur = st.cur;
            loadSup(st.sup).then(() => {
              if (kindNow() !== 'cash-supplier') return;
              st.rows.forEach((y) => { if (keepPicked.has(o.key(y))) st.picked.add(o.key(y)); });
              st.cur = cur; draw();
            });
          }).catch((e) => { if (pops.indexOf(p) >= 0) { p.err(e.message); box.focus(); } else fail(e); });
        });
      };
      p.q('[data-ok]').onclick = ok;
      p.key = (e) => { if (e.key === 'Enter' && e.target === box) { ok(); return true; } return false; };
      box.focus();
    };
    const sups = () => {
      const s = st.sup;
      if (!s) { flash('اختار المورد الأول', true); $q('#cpQ').focus(); return; }
      const p = popup('pays', 'متابعة المدفوعات: ' + s.name, '<p class="sa-count">بحسب…</p>', true);
      p.back = $q('#cpQ');
      rpc('supplier_payments', { p_id: s.id }).then((r) => {
        if (pops.indexOf(p) < 0) return;
        const rows = (r && r.rows) || [];
        p.q('.sa-in').innerHTML = '<p class="cs-sub" dir="ltr">Showing ' + rows.length + ' out of ' + Number((r && r.n) || 0) + '</p>' +
          '<div class="cd-rwrap"><table class="cd-rtable"><thead><tr><th>التاريخ</th><th>الرقم</th><th>رقم الإيصال</th><th class="num">المبلغ</th><th>الحساب</th><th>بيان الحركة</th></tr></thead><tbody>' +
          (rows.length ? rows.map((x) => '<tr><td dir="ltr">' + esc(dmy(String(x.at || '').slice(0, 10))) + '</td><td dir="ltr">' + esc(x.no || '') + '</td><td dir="auto">' + esc(x.receipt_no || '') + '</td>' +
            '<td class="num">' + money(x.amount) + '</td><td dir="auto">' + esc(x.account || '') + '</td><td dir="auto">' + esc(x.note || '') + '</td></tr>').join('')
            : '<tr><td colspan="6" class="ag-muted">مفيش مدفوعات للمورد ده</td></tr>') +
          '</tbody></table></div><div class="sa-acts cd-noprint"><button type="button" class="it-btn" data-print>طباعة</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>';
        p.q('[data-print]').onclick = () => printEl(p.w);
        p.q('[data-close]').focus();
      }).catch((e) => { if (pops.indexOf(p) >= 0) p.q('.sa-in').innerHTML = '<p class="ag-err">' + esc(e.message) + '</p><div class="sa-acts"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>'; });
    };
    const toggle = (k) => { if (st.picked.has(k)) st.picked.delete(k); else st.picked.add(k); draw(); };
    const all = (on) => { st.picked = on ? new Set(st.rows.map(o.key)) : new Set(); draw(); };
    // الضغط على الفاتورة بيعلّمها وبيخليها «الفاتورة الحالية» لـ «فتح الفاتورة»
    tb.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { st.cur = tr.getAttribute('data-k'); toggle(st.cur); } });
    $q('#cpAll').addEventListener('change', (e) => all(e.target.checked));
    $q('#cpPaid').addEventListener('input', () => { st.typed = $q('#cpPaid').value.trim() !== ''; afterCalc(o, st); });   // «المديونية بعد الدفع» بتتحسب وهو بيكتب
    $q('#cpDisc').addEventListener('input', () => { st.pctMode = false; refresh(); });
    $q('#cpPct').addEventListener('input', () => { st.pctMode = $q('#cpPct').value.trim() !== ''; if (!st.pctMode) $q('#cpDisc').value = '0'; refresh(); });
    $q('#cpAcc').addEventListener('change', refresh);
    const save = () => {
      if (st.busy) return;
      const s = st.sup, paid0 = amount($q('#cpPaid').value), disc0 = amount($q('#cpDisc').value), acc = $q('#cpAcc').value;
      if (st.wait) { flash('بجيب حساب المورد: ثانية ودوس تاني', true); return; }
      if (!s) { flash('اختار المورد الأول', true); $q('#cpQ').focus(); return; }
      if ($q('#cpQ').value !== st.shown) { flash('الاسم المكتوب مش «' + s.name + '»: اختار المورد من القايمة الأول', true); $q('#cpQ').focus(); return; }
      if (Number.isNaN(paid0) || Number.isNaN(disc0)) { flash('المدفوع والخصم أرقام', true); return; }   // NaN قبل ما «فاضي» يبقى 0
      const paid = paid0 || 0, disc = disc0 || 0;
      const settle = st.rows.filter((r) => st.picked.has(o.key(r))).map((r) => ({ doc_type: r.doc_type, doc_id: r.doc_id }));
      if (!paid && !disc && !settle.length) { flash('اكتب المدفوع أو الخصم، أو علّم «سدد» على الفواتير', true); $q('#cpPaid').focus(); return; }
      if (paid && !acc) { flash('اختار الحساب', true); return; }
      const chq = chqOf('cpAcc');
      if (chq && !paid) { flash('اكتب قيمة الشيك في «المدفوع»', true); $q('#cpPaid').focus(); return; }
      // زي فارما فلاي: الفواتير اللي اتعلّمت لازم المدفوع والخصم يغطوها
      const owedSel = r2(st.rows.filter((r) => st.picked.has(o.key(r))).reduce((x, r) => x + Number(r.total || 0), 0));
      // واللي اتدفعله تحت الحساب قبل كده بيتحسب، زي تصفية المبيعات: مجموع اللي لسه ناقص مديونيته
      const prior = st.bal == null ? 0 : Math.max(0, r2(st.rows.reduce((x, r) => x + Number(r.total || 0), 0) - st.bal)), need = Math.max(0, r2(owedSel - prior));
      if (settle.length && r2(paid + disc) < need) { flash('المبلغ المدفوع يجب ان يغطى مديونية الفواتير التى تم اختيارها (' + money(need) + (prior && need ? ' بعد الرصيد السابق ' + money(prior) : '') + ')', true); $q('#cpPaid').focus(); return; }
      ask('تصفية «' + s.name + '»: ' + (paid ? (chq ? 'شيك رقم ' + chq.no + ' بـ ' + money(paid) + ' من «' + accName(acc) + '» يستحق ' + dmy(chq.due)
        : 'مدفوع ' + money(paid) + ' من «' + accName(acc) + '»') : 'من غير دفع') + (disc ? '، وخصم ' + money(disc) : '') +
        (settle.length ? '، و' + settle.length + ' فاتورة تتعلّم مسددة' : '') + moreThan(st.bal, paid + disc) +
        (paid && !chq && accOf(acc) && r2(Number(accOf(acc).balance || 0) - paid) < 0 ? '\nرصيد «' + accName(acc) + '» هيبقى بالسالب (' + money(r2(paid - Number(accOf(acc).balance || 0))) + ')' : '') + '؟', () => sure(st, body, again, CHANGED, () => {
        rpc('pay_supplier', { p: { supplier_id: s.id, amount: paid, discount: disc, account_id: acc ? Number(acc) : null, receipt_no: $q('#cpReceipt').value.trim(),
          note: $q('#cpNote').value.trim(), client_uuid: st.uuid, settle, cheque: chq ? { no: chq.no, due: chq.due } : undefined } }).then((r) => {
          st.busy = false;
          if (!body.isConnected) return;
          st.uuid = uuid();
          flash('اتسجل ' + r.no + (paid ? ': اتدفع ' + money(paid) + ' لـ «' + s.name + '»' + (r.cheque ? ' بشيك رقم ' + chq.no + ' (' + r.cheque + ')' : '') : '') + (disc ? ' · خصم ' + money(disc) : '') +
            (r.settled ? ' · ' + r.settled + ' فاتورة اتعلّمت مسددة' : '') + ' · المديونية دلوقتي ' + money(r.balance));
          $q('#cpReceipt').value = ''; $q('#cpNote').value = ''; noteLeft($q('#cpNote'));
          // المدفوع والمتعلّم يتمسحوا قبل ما الفواتير تتجاب تاني: لو ماجاتش، الدوسة التانية ماتدفعش مرتين
          st.picked = new Set(); st.cur = null; wipe(); draw();
          loadAccounts().then(() => { if (body.isConnected) setAcc('cpAcc', chq ? safeId() : acc); }).catch(() => {}).then(() => { if (body.isConnected && st.sup === s && !st.wait) return loadSup(s, true); }).catch(fail);
          // زي فارما فلاي: «هل تريد سداد مشتريات اخرى؟» («نعم» = مورد تاني، «لا» = تقفل)
          ask('هل تريد سداد مشتريات اخرى؟', () => { const q = $q('#cpQ'); q.focus(); q.select(); }, { yesFirst: true, no: () => { st.sup = null; ui.closeWindow(); } });
        }).catch((e) => { st.busy = false; fail(e); });
      }), { save: true });
    };
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || e.target.closest('.sa-pop')) return;
      const a = b.getAttribute('data-act');
      if (a === 'save') save();
      else if (a === 'sups') sups();
      else if (a === 'inv') openInv();
      else if (a === 'val') changeVal();
      else if (a === 'refresh') { if (st.sup) loadSup(st.sup); else $q('#cpQ').focus(); }   // «Refresh»: فواتير المورد من الدفتر تاني
    });
    // زي فارما فلاي: الخروج وفيه تصفية لسه ماتحفظتش «متأكد من الخروج وعدم الحفظ؟»
    // go: لو جاي من × الشباك أو اختصار/قايمة (ui.onLeave) بيكمّل اللي كان رايحله، وإلا بيقفل الشاشة
    exitGuard = (go) => {
      if (!dirty()) return false;
      const t = top();
      if (t && t.save) close(t);   // سؤال الحفظ مفتوح: سؤال الخروج مكانه
      else if (t && t.name === 'ask') return true;   // السؤال ده مفتوح فعلًا: مانكررهوش
      ask('متأكد من الخروج وعدم الحفظ؟', typeof go === 'function' ? go : () => ui.closeWindow());
      return true;
    };
    keyFor = (e) => {
      if (e.key === '/' && !e.target.matches('input[type="text"], input:not([type]), textarea') && st.rows.length) { all(st.picked.size !== st.rows.length); return true; }
      return pick.key(e) || enterNext(e, ['cpDisc', 'cpPct', 'cpPaid', 'cpAcc', 'cpReceipt', 'cpNote'], save);
    };
    loadAccounts().then(() => { if (body.isConnected) { setAcc('cpAcc', safeId()); refresh(); } }).catch(fail);
    const s = opts && opts.supplier;
    if (s && s.id) { loadSup({ id: s.id, name: s.name || '' }).then((ok) => {
      if (!ok) return;
      // من «فاتورة مشتريات» بعد «هل تود سداد هذه الفاتورة؟»: الفاتورة دي متعلّم عليها
      const k = 'purchase:' + (opts.purchase || '');
      if (opts.purchase && st.rows.some((r) => o.key(r) === k)) { st.picked.add(k); draw(); const on = $q('#cpRows tr.sel'); if (on) on.scrollIntoView({ block: 'nearest' }); }
    }); land('#cpDisc', $q('#cpQ')); } else $q('#cpQ').focus();
  }

  // ------------------------------------------------------------------ «تصفية مبيعات أجلة» (استلام نقدية - مبيعات أجلة)
  function openCollect(u, opts) {
    ui = u;
    if (!/^(owner|manager|pharmacist|cashier)$/.test(role())) { denied('تصفية مبيعات أجلة', 'للصيدلية بس'); return; }
    const big = boss();
    const st = { cust: null, rows: [], n: 0, picked: new Set(), cur: null, typed: false, uuid: uuid(), drawer: null, busy: false };
    const notCashier = role() === 'cashier' ? ' disabled' : '';
    const body = shell('تصفية مبيعات أجلة', 'cash-collect',
      '<div class="mic-row cs-find"><label class="it-f"><span>اسم العميل (الاسم أو الكود)</span><input id="ccQ" type="text" dir="auto" autocomplete="off" spellcheck="false"></label>' + M.mic('#ccQ', 'قول اسم العميل') + '</div>' +
      '<div class="sa-hits hidden" id="ccHits"></div>' +
      '<p class="cs-sub cs-who" id="ccWho">اكتب اسم العميل أو كوده واختاره: فواتيره الآجلة اللي لسه هتنزل هنا</p>' +
      '<div class="cs-pf pay"><div class="cs-pfmain">' +
        '<div class="cd-gridwrap cs-inv"><table class="cd-grid cs-grid"><thead><tr><th>كود البيع</th><th>مبيعات/مرتجعات</th><th>التاريخ</th><th>الوقت</th><th class="num">قيمة البيع</th><th class="num">الخصم</th>' +
          '<th class="num">بعد الخصم</th><th class="num">المدفوع</th><th class="num">الباقي</th><th>اسم المشترك</th><th aria-label="اتحصلت"></th></tr></thead><tbody id="ccRows"></tbody></table></div>' +
        '<div class="cs-under"><label class="it-chk"><input type="checkbox" id="ccAll"> الكل</label>' +
          '<span>القيمة الغير المسددة <b id="ccOpen" dir="ltr">0.00</b></span><span>المختار <b id="ccN" dir="ltr">0</b></span></div>' +
        '<div class="cs-fields">' +
          (big ? accBox('ccAcc', 'تضاف الى حساب', 'in') : '<div class="it-f"><span>تضاف الى حساب</span><output id="ccDrawer">…</output></div>') +
          '<label class="it-f"><span>رقم الإيصال</span><input id="ccReceipt" dir="auto" maxlength="40" autocomplete="off"></label>' +
          '<div class="mic-row"><label class="it-f"><span>بيان الحركة</span><input id="ccNote" maxlength="300" dir="auto" autocomplete="off"><small class="cm-left" aria-live="polite"></small></label>' + M.dictate('#ccNote', 'قول بيان الحركة') + '</div>' +
        '</div></div>' +
        // زرار فارما فلاي في الشاشة دي: كشف حساب، فتح الفاتورة، المبالغ المخصومة، تغيير العميل، Refresh
        sideHtml('cc', big, '<button type="button" class="it-btn it-soft" data-act="stmt"' + notCashier + '>كشف حساب</button>' +
          '<button type="button" class="it-btn it-soft" data-act="inv"' + notCashier + '>فتح الفاتورة</button>' +
          '<button type="button" class="it-btn it-soft cs-long" data-act="discs"' + notCashier + '>اظهار تقرير المبالغ المخصومة لهذا العميل</button>' +
          '<button type="button" class="it-btn it-soft" data-act="pays"' + notCashier + '>متابعة المدفوعات</button>' +
          '<button type="button" class="it-btn it-soft" data-act="sales"' + notCashier + '>متابعة المبيعات</button>' +
          '<button type="button" class="it-btn it-soft" data-act="change">تغيير العميل</button>' +
          '<button type="button" class="it-btn it-soft" data-act="refresh">تحديث</button>') +
      '</div>');
    const tb = $q('#ccRows');
    const o = { pre: 'cc', key: (r) => r.doc_type + ':' + r.doc_id, owed: (r) => r.rest, accId: () => (big ? $q('#ccAcc').value : st.drawer) };
    const refresh = () => {
      settleCalc(o, st);
      $q('#ccN').textContent = st.picked.size;
      $q('#ccAll').checked = st.rows.length > 0 && st.picked.size === st.rows.length;
    };
    const draw = () => {
      tb.innerHTML = !st.cust ? '' : st.rows.length ? st.rows.map((r) => {
        const k = o.key(r), on = st.picked.has(k);
        return '<tr data-k="' + esc(k) + '" class="' + (on ? 'sel' : '') + (st.cur === k ? ' cur' : '') + '"><td dir="ltr">' + esc(r.no || '') + '</td><td>' + (r.doc_type === 'sale_return' ? 'مرتجعات' : 'مبيعات') + '</td>' +
          '<td dir="ltr">' + esc(dmy(r.day)) + '</td><td dir="ltr">' + esc(r.time || '') + '</td>' +
          '<td class="num">' + mon(r.value) + '</td><td class="num">' + mon(r.discount) + '</td><td class="num">' + mon(r.net) + '</td><td class="num">' + mon(r.paid) + '</td>' +
          '<td class="num"><b>' + mon(r.rest) + '</b></td><td dir="auto">' + esc(r.sub || '') + '</td><td><input type="checkbox"' + (on ? ' checked' : '') + ' aria-label="اتحصلت"></td></tr>';   // «اسم المشترك»: موظف الشركة على الفاتورة
      }).join('') : '<tr><td colspan="11" class="ag-muted">مفيش فواتير آجلة لسه للعميل ده</td></tr>';
      $q('#ccOpen').textContent = money(st.rows.reduce((s, r) => s + Number(r.rest || 0), 0));
      refresh();
      const w = tb.closest('.cd-gridwrap');
      if (w) w.scrollTop = w.scrollHeight;   // الأحدث تحت زي فارما فلاي
    };
    // زي سداد المورد: الخانات بتفضى والمؤشر بيتنقل ساعة الاختيار (st.wait / st.clean)
    const WHO = $q('#ccWho').textContent;
    const wipe = () => { st.typed = false; $q('#ccDisc').value = '0'; $q('#ccPaid').value = ''; };
    const blank = (c) => {
      if (st.cust && st.cust.id !== c.id) { st.cust = null; st.rows = []; st.n = 0; st.bal = null; }
      if (!st.cust) $q('#ccWho').textContent = 'بجيب حساب «' + c.name + '»…';
      if (!st.clean) wipe();
      st.clean = false; st.picked = new Set(); st.cur = null; $q('#ccQ').value = c.name; st.shown = $q('#ccQ').value;
      draw();
    };
    // keep = قراية تانية لنفس العميل (fresher / sure / بعد الحفظ): اللي اتكتب واتعلّم بيفضل
    let seq = 0;
    const loadCust = (c, keep) => { const my = seq += 1; if (!keep) { st.wait = my; blank(c); } return rpc('customer_unsettled', { p_customer: c.id }).then((r) => {
      if (my !== seq || !body.isConnected || (keep && st.cust !== c)) return null;
      if (!keep) st.wait = 0;
      const rows = (r && r.rows) || [], n = (r && r.n) || 0, bal = Number((r && r.balance) || 0);
      if (keep && bal === st.bal && n === st.n && owedSig(o, rows) === owedSig(o, st.rows)) return false;
      st.cust = c; st.rows = rows; st.n = n; st.bal = bal;
      if (keep) st.picked = new Set(rows.map(o.key).filter((k) => st.picked.has(k)));
      $q('#ccWho').innerHTML = '<b dir="auto">' + esc(c.name) + '</b>' + (c.legacy_id ? ' <small dir="ltr">كود ' + esc(c.legacy_id) + '</small>' : '') +
        (c.phone ? chip('', '<span dir="ltr">' + esc(c.phone) + '</span>') : '') + chip('المديونية', signed(r && r.balance), Number(r && r.balance) > 0 ? 'due' : Number(r && r.balance) < 0 ? 'own' : '') +
        chip('فواتير لسه:', '<b dir="ltr">' + st.n + '</b>' + (st.n > st.rows.length ? ' (ظاهر آخر ' + st.rows.length + ')' : ''));
      draw();
      return true;
    }).catch((e) => { if (keep) throw e; if (my === seq) { st.wait = 0; if (!st.cust && body.isConnected) $q('#ccWho').textContent = WHO; } fail(e); }); };
    const again = () => (st.cust && !st.wait ? loadCust(st.cust, true) : Promise.resolve(false));
    const dirty = () => st.cust && (st.picked.size || (amount($q('#ccPaid').value) || 0) > 0 || (amount($q('#ccDisc').value) || 0) > 0);
    fresher(st, body, () => { if (big) loadAccounts().then(() => { if (body.isConnected) accBal(o); }).catch(() => {}); return again(); }, dirty, CHANGED);
    const pick = picker($q('#ccQ'), $q('#ccHits'), findCustomers, (x) => '<span dir="auto">' + esc(x.name) + (x.legacy_id ? ' <small dir="ltr">' + esc(x.legacy_id) + '</small>' : '') + '</span>' +
      '<small dir="ltr">' + money(x.balance) + '</small>', (c) => { loadCust(c); land(big ? '#ccDisc' : '#ccPaid', $q('#ccQ')); }, () => { wipe(); st.clean = true; });
    const toggle = (k) => { if (st.picked.has(k)) st.picked.delete(k); else st.picked.add(k); draw(); };
    const all = (on) => { st.picked = on ? new Set(st.rows.map(o.key)) : new Set(); draw(); };
    // الضغط على الفاتورة بيعلّمها (زي الأول) وبيخليها «الفاتورة الحالية» لـ «فتح الفاتورة»
    tb.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { st.cur = tr.getAttribute('data-k'); toggle(st.cur); } });
    $q('#ccAll').addEventListener('change', (e) => all(e.target.checked));
    $q('#ccPaid').addEventListener('input', () => { st.typed = $q('#ccPaid').value.trim() !== ''; afterCalc(o, st); });   // «المديونية بعد الدفع» بتتحسب وهو بيكتب
    $q('#ccDisc').addEventListener('input', refresh);
    if (big) $q('#ccAcc').addEventListener('change', refresh);
    // «متابعة المدفوعات»: تحصيلات العميل وتعديلاته آخر 3 شهور (من كشف حسابه)
    const pays = () => {
      const c = st.cust;
      if (!c) { flash('اختار العميل الأول', true); $q('#ccQ').focus(); return; }
      const p = popup('pays', 'متابعة المدفوعات: ' + c.name, '<p class="sa-count">بحسب…</p>', true);
      p.back = $q('#ccQ');
      rpc('customer_statement', { p_id: c.id }).then((s) => {
        if (pops.indexOf(p) < 0) return;
        const rows = (s.rows || []).filter((x) => x.type === 'payment' || x.type === 'adjust');
        p.q('.sa-in').innerHTML = '<p class="cs-sub">من ' + esc(dmy(s.from)) + ' لـ ' + esc(dmy(s.to)) + ' · ' + rows.length + ' حركة</p>' +
          '<div class="cd-rwrap"><table class="cd-rtable"><thead><tr><th>التاريخ</th><th>الرقم</th><th>البيان</th><th class="num">القيمة</th><th class="num">الرصيد بعدها</th></tr></thead><tbody>' +
          (rows.length ? rows.map((x) => '<tr><td dir="ltr">' + esc(dmy(x.day)) + '</td><td dir="ltr">' + esc(x.no || '') + '</td><td dir="auto">' + esc((x.type === 'payment' ? 'تحصيل' : 'تعديل') + (x.note ? ' · ' + x.note : '')) + '</td>' +
            '<td class="num">' + money(-Number(x.amount)) + '</td><td class="num">' + money(x.after) + '</td></tr>').join('') : '<tr><td colspan="5" class="ag-muted">مفيش مدفوعات في الفترة دي</td></tr>') +
          '</tbody></table></div><div class="sa-acts cd-noprint"><button type="button" class="it-btn" data-print>طباعة</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>';
        p.q('[data-print]').onclick = () => printEl(p.w);
        p.q('[data-close]').focus();
      }).catch((e) => { if (pops.indexOf(p) >= 0) p.q('.sa-in').innerHTML = '<p class="ag-err">' + esc(e.message) + '</p><div class="sa-acts"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>'; });
    };
    const sales = () => {
      ui.open('salesfollow', st.cust ? { customer: { id: st.cust.id, name: st.cust.name } } : null);
    };
    const need = () => { if (!st.cust) { flash('اختار العميل الأول', true); $q('#ccQ').focus(); } return st.cust; };
    const back = (c) => () => openCollect(ui, { customer: c });
    // «كشف حساب لـ …»: كل فواتير العميل ومرتجعاته من الأقدم للأحدث، وكل واحدة مسددة ولا لأ (فارما فلاي)
    const stmt = () => {
      const c = need();
      if (!c) return;
      rpc('customer_tickets', { p_customer: c.id }).then((r) => {
        if (kindNow() !== 'cash-collect') return;
        const rows = ((r && r.rows) || []).map((x) => ({ no: x.no, day: x.day, time: x.time, kind: x.doc_type === 'sale_return' ? 'مرتجعات' : 'مبيعات',
          settled: x.settled ? 'مسددة' : 'غير مسددة', value: x.value, discount: x.discount, paid: x.paid, rest: x.rest }));
        window.AgzaGrid(ui, { title: 'كشف حساب لـ ' + c.name, sub: 'كل فواتير العميل' + (r && r.n > rows.length ? ' (آخر ' + rows.length + ' من ' + r.n + ')' : ''), rows,
          cols: [{ k: 'no', h: 'كود البيع' }, { k: 'day', h: 'التاريخ', t: 'd' }, { k: 'time', h: 'الوقت' }, { k: 'kind', h: 'مبيعات/مرتجعات' }, { k: 'settled', h: 'مسددة' },
            { k: 'value', h: 'قيمة البيع', t: 'm', s: 1 }, { k: 'discount', h: 'الخصم', t: 'm', s: 1 }, { k: 'paid', h: 'المدفوع', t: 'm', s: 1 }, { k: 'rest', h: 'الباقى', t: 'm', s: 1 }],
          back: back(c) });
      }).catch(fail);
    };
    // «تقرير المبالغ المخصومة من …»: خصومات التحصيل للعميل، الأحدث الأول
    const discs = () => {
      const c = need();
      if (!c) return;
      rpc('customer_discounts', { p_customer: c.id }).then((rows) => {
        if (kindNow() !== 'cash-collect') return;
        window.AgzaGrid(ui, { title: 'تقرير المبالغ المخصومة من ' + c.name, sub: 'خصومات التحصيل للعميل', rows: rows || [],
          cols: [{ k: 'day', h: 'التاريخ', t: 'd' }, { k: 'time', h: 'الوقت' }, { k: 'amount', h: 'المبلغ', t: 'm', s: 1 }, { k: 'customer', h: 'اسم العميل' }, { k: 'by', h: 'المستخدم' }, { k: 'note', h: 'البيان' }],
          back: back(c) });
      }).catch(fail);
    };
    // «فتح الفاتورة»: الفاتورة الحالية (آخر واحدة اتضغط عليها) في «متابعة المبيعات» بسطورها
    const openInv = () => {
      if (!need()) return;
      const r = st.rows.find((x) => o.key(x) === st.cur);
      if (!r) { flash('دوس على الفاتورة الأول', true); return; }
      ui.open('salesfollow', { customer: { id: st.cust.id, name: st.cust.name }, no: r.no, day: r.day });
    };
    const change = () => { seq += 1; st.wait = 0; st.cust = null; st.bal = null; st.rows = []; st.n = 0; st.picked = new Set(); st.cur = null; $q('#ccQ').value = ''; $q('#ccWho').textContent = WHO; wipe(); draw(); $q('#ccQ').focus(); };
    const save = () => {
      if (st.busy) return;
      const c = st.cust, paid0 = amount($q('#ccPaid').value), disc0 = big ? amount($q('#ccDisc').value) : null;
      if (st.wait) { flash('بجيب حساب العميل: ثانية ودوس تاني', true); return; }
      if (!c) { flash('اختار العميل الأول', true); $q('#ccQ').focus(); return; }
      if ($q('#ccQ').value !== st.shown) { flash('الاسم المكتوب مش «' + c.name + '»: اختار العميل من القايمة الأول', true); $q('#ccQ').focus(); return; }
      if (Number.isNaN(paid0) || Number.isNaN(disc0)) { flash('المدفوع والخصم أرقام', true); return; }   // NaN قبل ما «فاضي» يبقى 0
      const paid = paid0 || 0, disc = disc0 || 0;
      const acc = o.accId();
      const settle = st.rows.filter((r) => st.picked.has(o.key(r))).map((r) => ({ doc_type: r.doc_type, doc_id: r.doc_id }));
      if (!paid && !disc && !settle.length) { flash('اكتب المدفوع، أو علّم الفواتير اللي اتحصلت', true); $q('#ccPaid').focus(); return; }
      if (paid && !acc) { flash(big ? 'اختار الحساب' : 'مفيش درج للكاش يدخل فيه', true); return; }
      const chq = big ? chqOf('ccAcc') : null;
      if (chq && !paid) { flash('اكتب قيمة الشيك في «المدفوع»', true); $q('#ccPaid').focus(); return; }
      // زي فارما فلاي: البونات اللي اتعلّمت لازم المدفوع والخصم يغطوها
      const owedSel = r2(st.rows.filter((r) => st.picked.has(o.key(r))).reduce((x, r) => x + Number(r.rest || 0), 0));
      // «يجب ان يكون المبلغ المدفوع اكبر من … المجموع - الرصيد السابق»: اللي دفعه على الحساب قبل كده بيتحسب من المطلوب
      const prior = st.bal == null ? 0 : Math.max(0, r2(st.rows.reduce((x, r) => x + Number(r.rest || 0), 0) - st.bal));
      const need = Math.max(0, r2(owedSel - prior));
      if (settle.length && r2(paid + disc) < need) { flash('المبلغ المدفوع يجب ان يغطى مديونية البونات التى تم اختيارها (' + money(need) + (prior && need ? ' بعد الرصيد السابق ' + money(prior) : '') + ')', true); $q('#ccPaid').focus(); return; }
      const go = () => sure(st, body, again, CHANGED, () => {
        rpc('collect_customer', { p: { customer_id: c.id, amount: paid, discount: disc, account_id: acc ? Number(acc) : null, receipt_no: $q('#ccReceipt').value.trim() || null,
          note: $q('#ccNote').value.trim() || null, client_uuid: st.uuid, settle, cheque: chq ? { no: chq.no, due: chq.due, bank_id: chq.bank_id } : undefined } }).then((r) => {
          st.busy = false;
          if (!body.isConnected) return;
          st.uuid = uuid();
          flash('تمت الاضافة بنجاح · اتسجل ' + r.no + (paid ? ': اتحصّل ' + money(paid) + ' من «' + c.name + '»' + (r.cheque ? ' بشيك رقم ' + chq.no + ' (' + r.cheque + ')' : '') : '') + (disc ? ' · خصم ' + money(disc) : '') +
            (r.settled ? ' · ' + r.settled + ' فاتورة اتعلّمت متحصّلة' : '') + ' · المديونية دلوقتي ' + money(r.balance));
          $q('#ccReceipt').value = ''; $q('#ccNote').value = ''; noteLeft($q('#ccNote'));
          st.picked = new Set(); st.cur = null; wipe(); draw();   // زي سداد المورد: مايتحصّلش مرتين لو القايمة ماجاتش
          $q('#ccQ').focus(); $q('#ccQ').select();   // العميل اللي بعده على طول، من غير ما يستنى الحساب يتجاب تاني
          (big ? loadAccounts().then(() => { if (body.isConnected) setAcc('ccAcc', chq ? (accounts.find((a) => a.drawer) || {}).id : acc); }).catch(() => {}) : Promise.resolve())
            .then(() => { if (body.isConnected && st.cust === c && !st.wait) return loadCust(c, true); }).catch(fail);
        }).catch((e) => { st.busy = false; fail(e); });
      });
      const owed = st.rows.reduce((s, r) => s + Number(r.rest || 0), 0);
      const prompt = 'متأكد من أنهاء هذه العملية؟ تصفية «' + c.name + '»: ' + (paid ? (chq ? 'شيك رقم ' + chq.no + ' (' + chq.bank + ') بـ ' + money(paid) + ' يتودع في «' + accName(acc) + '» يستحق ' + dmy(chq.due)
        : 'مدفوع ' + money(paid) + (big ? ' في «' + accName(acc) + '»' : '')) : 'من غير دفع') + (disc ? '، وخصم ' + money(disc) : '') +
        (settle.length ? '، و' + settle.length + ' فاتورة تتعلّم متحصّلة' : '') + '؟';
      if (paid + disc > r2(owed) && r2(owed) > 0) ask('المدفوع أكبر من القيمة الغير المسددة (' + money(owed) + '): الزيادة هتبقى رصيد له. ' + prompt, go, { save: true }); else ask(prompt, go, { save: true });
    };
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || e.target.closest('.sa-pop')) return;
      const a = b.getAttribute('data-act');
      if (a === 'save') save(); else if (a === 'pays') pays(); else if (a === 'sales') sales(); else if (a === 'stmt') stmt(); else if (a === 'discs') discs();
      else if (a === 'inv') openInv(); else if (a === 'change') change(); else if (a === 'refresh') { if (need()) loadCust(st.cust); }
    });
    // زي سداد المورد: الخروج وفيه تحصيل لسه ماتحفظش بيسأل
    exitGuard = (go) => {
      if (!dirty()) return false;
      const t = top();
      if (t && t.save) close(t);
      else if (t && t.name === 'ask') return true;
      ask('متأكد من الخروج وعدم الحفظ؟', typeof go === 'function' ? go : () => ui.closeWindow());
      return true;
    };
    keyFor = (e) => pick.key(e) || enterNext(e, ['ccDisc', 'ccPaid', 'ccAcc', 'ccReceipt', 'ccNote'], save);
    rpc('handover_info').then((h) => {
      if (!body.isConnected) return;
      st.drawer = h && h.drawer_id;
      if (!big) { $q('#ccDrawer').textContent = (h && h.drawer) || 'مفيش درج'; refresh(); }
    }).catch(fail);
    if (big) loadAccounts().then(() => { if (body.isConnected) { setAcc('ccAcc', (accounts.find((a) => a.drawer) || {}).id); refresh(); } }).catch(fail);
    $q('#ccQ').focus();
    if (opts && opts.customer && opts.customer.id) loadCust(opts.customer);   // راجع من «كشف حساب» / «المبالغ المخصومة»
  }

  // ------------------------------------------------------------------ «تعريف مجالات المصروفات و المقبوضات»
  function openCats(u) {
    ui = u;
    if (!boss()) { denied('تعريف مجالات المصروفات و المقبوضات', 'للمالك والمدير'); return; }
    const st = { all: [], sel: 0, edit: null, busy: false };
    // زي فارما فلاي (frmCashAccountsOthers): الجدول، وتحته «اسم الحساب» والنوع (اختيار من اتنين) و«حساب ربح وخسارة» في نفس الشاشة،
    // و«اضافة» / «تعديل» / «حفظ» على الجنب (من غير شباك)
    const body = shell('تعريف مجالات المصروفات و المقبوضات', 'cash-cats',
      '<div class="cd-main"><div class="ck-left"><div class="cd-gridwrap"><table class="cd-grid cs-grid"><thead><tr><th>اسم الحساب</th><th>النوع</th><th>حساب ربح وخسارة</th></tr></thead><tbody id="ckRows"></tbody></table></div>' +
        '<div class="ck-form"><p class="tl-sub" id="ckMode">بند جديد</p>' +
          '<label class="sa-f"><span>اسم الحساب</span><input id="ckName" maxlength="60" dir="auto" autocomplete="off"></label>' +
          '<div class="ck-kinds" role="radiogroup" aria-label="النوع"><label class="it-chk"><input type="radio" form="' + FORM + '" name="ckKind" value="out" checked> ' + CATKIND.out + '</label>' +
            '<label class="it-chk"><input type="radio" form="' + FORM + '" name="ckKind" value="in"> ' + CATKIND.in + '</label></div>' +
          // «حساب ربح وخسارة» زي فارما فلاي: البند بيدخل في «حساب المكسب والخسارة» (الجديد عليه العلامة)
          '<div class="ck-checks"><label class="it-chk"><input type="checkbox" id="ckPnl" checked> حساب ربح وخسارة</label>' +
            '<label class="it-chk" id="ckActiveRow" hidden><input type="checkbox" id="ckActive" checked> شغال</label></div></div></div>' +
        '<div class="cd-side cd-noprint"><button type="button" class="it-btn" data-act="new">اضافة <kbd>Ins</kbd></button><button type="button" class="it-btn" data-act="edit">تعديل <kbd>Enter</kbd></button>' +
          '<button type="button" class="it-btn" data-act="save">حفظ <kbd>F10</kbd></button>' +
          '<button type="button" class="it-btn" data-act="moves">الحركة</button><button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div></div>' +
      '<p class="cs-sub" id="ckN"></p>');
    const tb = $q('#ckRows'), name = $q('#ckName');
    const draw = () => {
      const l = st.all;
      st.sel = Math.min(st.sel, Math.max(0, l.length - 1));
      $q('#ckN').textContent = 'عدد البنود: ' + l.length;
      tb.innerHTML = l.length ? l.map((c, i) => '<tr data-i="' + i + '" class="' + (i === st.sel ? 'sel' : '') + (c.active ? '' : ' off') + (st.edit && st.edit.id === c.id ? ' ck-on' : '') + '"><td dir="auto">' + esc(c.name) +
        (c.active ? '' : ' <span class="cs-tag">موقوف</span>') + '</td><td>' + (CATKIND[c.kind] || c.kind) + '</td><td class="ck-pnl">' + (c.in_pnl === false ? '' : '✓') + '</td></tr>').join('')
        : '<tr><td colspan="3" class="ag-muted">مفيش بنود: اكتب الاسم تحت و«حفظ»</td></tr>';
      const on = tb.querySelector('tr.sel');
      if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    };
    // الخانات تحت: بند جديد (c = null) أو البند اللي بيتعدل
    const fill = (c) => {
      st.edit = c || null;
      $q('#ckMode').textContent = c ? 'تعديل: ' + c.name : 'بند جديد';
      name.value = c ? c.name : '';
      const k = c ? c.kind : 'out';
      Array.prototype.forEach.call(body.querySelectorAll('input[name="ckKind"]'), (r) => { r.checked = r.value === k; });
      $q('#ckPnl').checked = !c || c.in_pnl !== false;
      $q('#ckActiveRow').hidden = !c;
      $q('#ckActive').checked = !c || !!c.active;
      draw();
    };
    const load = (focusId) => rpc('cash_categories_list').then((r) => {
      if (kindNow() !== 'cash-cats') return;
      st.all = r || [];
      if (focusId != null) { const i = st.all.findIndex((c) => String(c.id) === String(focusId)); if (i >= 0) st.sel = i; }
      draw();
    }).catch(fail);
    const edit = (c) => { fill(c); name.focus(); name.select(); };
    const save = () => {
      if (st.busy) return;
      const kind = (body.querySelector('input[name="ckKind"]:checked') || {}).value || 'out';
      const b = { name: name.value.trim(), kind: kind, in_pnl: $q('#ckPnl').checked };
      if (st.edit) { b.id = st.edit.id; b.active = $q('#ckActive').checked; }
      st.busy = true;
      rpc('save_cash_category', { p: b }).then((r) => {
        st.busy = false;
        if (kindNow() !== 'cash-cats') return;
        flash('اتحفظ «' + r.name + '»');
        fill(null);
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();   // الأسهم ترجع للجدول
        load(r.id);
      }).catch((e) => { st.busy = false; fail(e); name.focus(); });
    };
    body.addEventListener('click', (e) => {
      if (e.target.closest('.sa-pop')) return;
      const tr = e.target.closest('tr[data-i]');
      if (tr) { st.sel = Number(tr.getAttribute('data-i')); draw(); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const a = b.getAttribute('data-act'), c = st.all[st.sel];
      if (a === 'new') edit(null);
      else if (a === 'edit' && c) edit(c);
      else if (a === 'save') save();
      else if (a === 'moves' && c) catMoves(c.name, { category_id: c.id }, tb);
    });
    tb.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-i]'); if (tr) { st.sel = Number(tr.getAttribute('data-i')); const c = st.all[st.sel]; if (c) edit(c); } });
    keyFor = (e) => {
      const l = st.all, inForm = !!(e.target.closest && e.target.closest('.ck-form')), step = inForm ? 0 : { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step && l.length) { st.sel = Math.max(0, Math.min(l.length - 1, st.sel + step)); draw(); return true; }
      if (e.key === 'Insert') { edit(null); return true; }
      if (e.key === 'F10') { save(); return true; }
      if (e.key === 'Enter' && inForm) { save(); return true; }
      if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) { if (l[st.sel]) edit(l[st.sel]); return true; }
      return false;
    };
    fill(null);
    load();
  }

  // ------------------------------------------------------------------ «تحويل نقدية بين الحسابات»
  function openTransfer(u) {
    ui = u;
    if (!boss()) { denied('تحويل نقدية بين الحسابات', 'للمالك والمدير'); return; }
    const st = { uuid: uuid(), busy: false };
    const body = shell('تحويل نقدية بين الحسابات', 'cash-transfer',
      '<div class="cs-fields cs-one">' +
        accBox('ctFrom', 'تخصم من حساب', '', 'البرنامج لا يسمح بتحويل شيكات') +
        '<label class="sa-f huge"><span>القيمة</span><input id="ctAmount" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
        accBox('ctTo', 'تضاف الى حساب', '', 'البرنامج لا يسمح بتحويل شيكات') +
      '</div>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-act="save">حفظ <kbd>Enter</kbd></button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div>' +
      '<h3 class="cs-h">اللي اتسجل دلوقتي</h3><table class="ag-table cs-done"><tbody id="ctDone"><tr><td class="ag-muted">لسه</td></tr></tbody></table>');
    const fill = (from, to) => {
      setAcc('ctFrom', from);
      setAcc('ctTo', to);
    };
    const save = (below) => {
      if (st.busy) return;
      const f = $q('#ctFrom').value, t = $q('#ctTo').value, a = amount($q('#ctAmount').value);
      if (!f || !t || f === t) { flash('اختار حسابين مختلفين', true); return; }
      if (!a || isNaN(a) || a <= 0) { flash('اكتب القيمة', true); $q('#ctAmount').focus(); return; }
      // زي فارما فلاي: «حفظ» بيحفظ على طول من غير سؤال قبله، والسؤال الوحيد بعده «تمت العملية…». المبلغ أكبر من الرصيد: بيتحوّل برضه، بعد سؤال
      {
        st.busy = true;
        rpc('post_cash_transfer', { p: { from_account: Number(f), to_account: Number(t), amount: a, note: '', client_uuid: st.uuid, below: below === true } }).then((no) => {
          st.busy = false;
          if (kindNow() !== 'cash-transfer') return;
          st.uuid = uuid();
          // اتسجل: القيمة تتمسح الأول. لو الأرصدة مانزلتش بعدها القيمة كانت بتفضل، والدوسة التانية تحويل تاني
          $q('#ctAmount').value = '';
          const done = $q('#ctDone');
          if (done.querySelector('.ag-muted')) done.innerHTML = '';
          done.insertAdjacentHTML('afterbegin', '<tr><td dir="ltr">' + esc(no) + '</td><td dir="auto">' + esc(accName(f)) + ' ← ' + esc(accName(t)) + '</td><td class="num" dir="ltr">' + money(a) + '</td></tr>');
          return loadAccounts().then(() => true, () => false).then((fresh) => {
            if (kindNow() !== 'cash-transfer') return;
            const bf = accOf(f), bt = accOf(t);
            flash('اتسجل ' + no + (fresh ? ' · «' + accName(f) + '» دلوقتي ' + money(bf && bf.balance) + ' · «' + accName(t) + '» ' + money(bt && bt.balance) : ' (الأرصدة ماتحدّثتش)'));
            fill(f, t);
            // زي فارما فلاي: «تمت العملية هل تريد اجراء تحويل لمبلغ آخر؟» («لا» بتقفل الشاشة)
            ask('تمت العملية هل تريد اجراء تحويل لمبلغ آخر؟', () => $q('#ctAmount').focus(), { yesFirst: true, no: () => ui.closeWindow() });
          });
        }).catch((e) => {
          st.busy = false;
          if (below !== true && /مايكفيش/.test(e.message || '') && kindNow() === 'cash-transfer') { ask(e.message + '. رصيد «' + accName(f) + '» هيبقى بالسالب، نكمّل؟', () => save(true), { save: true }); return; }
          fail(e);
        });
      }
    };
    body.addEventListener('click', (e) => { const b = e.target.closest('[data-act="save"]'); if (b && !e.target.closest('.sa-pop')) save(); });
    exitGuard = leaveGuard(() => (amount($q('#ctAmount').value) || 0) > 0);
    keyFor = (e) => enterNext(e, ['ctFrom', 'ctAmount', 'ctTo'], () => save());
    loadAccounts().then(() => {
      if (kindNow() !== 'cash-transfer') return;
      const s = safeId(), d = (accounts.find((a) => a.drawer) || {}).id;
      fill(d && d !== s ? d : '', s);
      $q('#ctFrom').focus();
    }).catch(fail);
  }

  // ------------------------------------------------------------------ «حسابات الأموال» (الحسابات النقدية و البنوك)
  function openAccounts(u) {
    ui = u;
    if (!boss()) { denied('حسابات الأموال', 'للمالك والمدير'); return; }
    const st = { tab: 'cash', sel: 0 };
    const body = shell('حسابات الأموال', 'cash-accounts',
      '<div class="cd-tabs"><button type="button" data-tab="cash">الكاش داخل المنشأة <kbd>F2</kbd></button><button type="button" data-tab="bank">البنوك <kbd>F3</kbd></button><output id="caN"></output></div>' +
      '<div class="cd-main"><div class="cd-gridwrap"><table class="cd-grid cs-grid"><thead><tr><th>اسم الحساب</th><th class="num">الرصيد</th></tr></thead>' +
        '<tbody id="caRows"></tbody></table></div>' +
        '<div class="cd-side cd-noprint"><button type="button" class="it-btn" data-act="new">اضافة حساب <kbd>Ins</kbd></button><button type="button" class="it-btn" data-act="edit">تعديل الحساب</button>' +
          '<button type="button" class="it-btn" data-act="moves">الحركة <kbd>Enter</kbd></button><button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div></div>' +
      '<p class="cs-sub">إجمالي <span id="caTabName"></span>: <b id="caSum" dir="ltr">0.00</b></p>');
    const tb = $q('#caRows');
    const list = () => accounts.filter((a) => a.tab === st.tab);
    const draw = () => {
      Array.prototype.forEach.call(body.querySelectorAll('[data-tab]'), (b) => b.classList.toggle('on', b.getAttribute('data-tab') === st.tab));
      const l = list();
      st.sel = Math.min(st.sel, Math.max(0, l.length - 1));
      $q('#caN').textContent = 'عدد الحسابات: ' + l.length;
      tb.innerHTML = l.length ? l.map((a, i) => '<tr data-i="' + i + '" class="' + (i === st.sel ? 'sel' : '') + (a.active ? '' : ' off') + '">' +
        '<td dir="auto">' + esc(a.name) + (a.drawer ? ' <span class="cs-tag">درج الكاش</span>' : '') + (a.safe ? ' <span class="cs-tag">بتستلم الورديات</span>' : '') +
          (a.active ? '' : ' <span class="cs-tag">موقوف</span>') + '</td>' +
        '<td class="num">' + signed(a.balance) + '</td></tr>').join('')
        : '<tr><td colspan="2" class="ag-muted">مفيش حسابات هنا</td></tr>';
      $q('#caTabName').textContent = st.tab === 'cash' ? 'الكاش داخل المنشأة' : 'البنوك';
      $q('#caSum').textContent = money(l.reduce((s, a) => s + Number(a.balance || 0), 0));
    };
    const tab = (t) => { st.tab = t; st.sel = 0; draw(); };
    const load = () => loadAccounts().then(() => { if (kindNow() === 'cash-accounts') draw(); }).catch(fail);
    const edit = (a) => {
      const p = popup('acc', a ? 'تعديل الحساب' : 'اضافة حساب',
        '<label class="sa-f"><span>اسم الحساب</span><input data-name maxlength="60" dir="auto" autocomplete="off" value="' + esc(a ? a.name : '') + '"></label>' +
        '<label class="sa-f"><span>الرصيد الأفتتاحي</span><input data-open inputmode="decimal" dir="ltr" autocomplete="off" value="' + (a ? money(a.opening).replace(/,/g, '') : '0.00') + '"' +
          (a && a.drawer ? ' disabled' : '') + '></label>' +
        (a ? '<p class="cs-sub ca-openhint">' + (a.drawer ? 'درج الكاش: رصيده بيتظبط من «تسليم خزينة النقدية»'
          : 'لو اتغيّر: رصيد الحساب بيتغيّر بالفرق، والتعديل بيتسجل في «الحركة» باسمك') + '</p>' : '') +
        '<div class="cs-kinds" role="radiogroup" aria-label="نوع الحساب"><label><input type="radio" name="caKind" value="cash"> حساب نقدي</label>' +
          '<label><input type="radio" name="caKind" value="bank"> حساب بنكي</label></div>' +
        (a ? '<label class="it-chk"><input type="checkbox" data-active' + (a.active ? ' checked' : '') + '> شغال</label>' : '') +
        '<p class="sa-err ag-err"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>حفظ</button><button type="button" class="it-btn it-soft" data-close>إلغاء</button></div>');
      p.back = tb;
      const kinds = Array.prototype.slice.call(p.w.querySelectorAll('input[name="caKind"]'));
      const mark = () => kinds.forEach((k) => k.parentNode.classList.toggle('on', k.checked));
      kinds.forEach((k) => { k.checked = k.value === (a ? a.tab : st.tab); k.addEventListener('change', mark); });
      mark();
      const ok = () => {
        const b = { name: p.q('[data-name]').value.trim(), tab: (kinds.find((k) => k.checked) || {}).value || 'cash' };
        if (a) { b.id = a.id; b.active = p.q('[data-active]').checked; }
        const o = a && a.drawer ? null : amount(p.q('[data-open]').value);
        if (!(a && a.drawer)) {
          if (o === null) { p.err('يجب ادخال الرصيد الأفتتاحى للحساب'); p.q('[data-open]').focus(); return; }   // نص فارما فلاي
          if (isNaN(o)) { p.err('الرصيد الأفتتاحي رقم'); p.q('[data-open]').focus(); return; }
        }
        const was = a ? r2(a.opening) : 0, diff = a && !a.drawer ? r2(o - was) : 0;
        if (!a) b.opening = o || 0;
        else if (diff) b.opening = r2(o);
        const send = () => rpc('save_cash_account', { p: b }).then((r) => {
          close(p);
          st.tab = b.tab;
          flash('اتحفظ الحساب «' + r.name + '»');
          loadAccounts().then(() => {
            if (kindNow() !== 'cash-accounts') return;
            const i = list().findIndex((x) => String(x.id) === String(r.id));
            if (i >= 0) st.sel = i;
            draw();
          }).catch(fail);
        }).catch((e) => p.err(e.message));
        // تعديل الرصيد الأفتتاحي = فلوس: يتأكد الأول
        if (diff) ask('تعديل الرصيد الأفتتاحي لـ «' + a.name + '» من ' + money(was) + ' لـ ' + money(o) + '؟ رصيد الحساب هيتغيّر ' + (diff > 0 ? 'بزيادة ' : 'بنقص ') + money(Math.abs(diff)), send);
        else send();
      };
      p.q('[data-ok]').onclick = ok;
      p.key = (e) => { if (e.key === 'Enter' && e.target.matches('input[data-name], input[data-open]')) { const o = p.q('[data-open]'); if (e.target !== o && !o.disabled) o.focus(); else ok(); return true; } return false; };
      p.q('[data-name]').focus();
    };
    // «الحركة» زي فارما فلاي: يسأل عن عدد العمليات الأول، وبعدين آخر N عملية الأحدث الأول
    const moves = (a, n) => {
      const p = popup('amoves', 'حركة العمليات على حساب ' + a.name, '<p class="sa-count">بحسب…</p>', true);
      p.back = tb;
      rpc('account_moves_last', { p: { account_id: a.id, n } }).then((r) => {
        if (pops.indexOf(p) < 0) return;
        const rows = r.rows || [];
        p.q('.sa-in').innerHTML = '<p class="cs-sub" dir="ltr">Showing ' + rows.length + ' out of ' + Number(r.total || 0) + '</p>' +
          '<div class="cd-rwrap cs-moves"><table class="cd-rtable"><thead><tr><th>التاريخ</th><th>الوقت</th><th class="num">القيمة</th><th>العميل / المورد</th><th>العملية</th>' +
            '<th>بيان الحركة</th><th>المستخدم</th></tr></thead><tbody>' +
          (rows.length ? rows.map((x) => '<tr><td dir="ltr">' + esc(dmy(x.day)) + '</td><td dir="ltr">' + esc(x.time) + '</td><td class="num">' + mon(x.amount) + '</td>' +
            '<td dir="auto">' + esc(x.party || '') + '</td><td dir="auto">' + esc(opName(x)) + '</td><td dir="auto">' + esc(x.note || '') + '</td><td dir="auto">' + esc(x.user || '') + '</td></tr>').join('')
            : '<tr><td colspan="7" class="ag-muted">مفيش حركة على الحساب ده</td></tr>') + '</tbody></table></div>' +
          '<p class="cs-sub">مجموع اللي ظاهر: <b dir="ltr">' + money(rows.reduce((s, x) => s + Number(x.amount || 0), 0)) + '</b></p>' +
          '<div class="sa-acts cd-noprint"><button type="button" class="it-btn" data-print>طباعة</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>';
        p.q('[data-print]').onclick = () => printEl(p.w);
        p.q('[data-close]').focus();
      }).catch((e) => { if (pops.indexOf(p) >= 0) p.q('.sa-in').innerHTML = '<p class="ag-err">' + esc(e.message) + '</p><div class="sa-acts"><button type="button" class="it-btn it-soft" data-close>خروج</button></div>'; });
    };
    const askN = (a) => {
      const sp = (ui && ui.session && ui.session.perms) || {};
      if (role() !== 'owner' && sp.show_money_moves === false) { flash('ليس لديك الصلاحية لاتمام العملية', true); return; }
      const p = popup('askn', 'الحركة: ' + a.name, '<label class="sa-f big"><span>ادخل عدد العمليات المراد متابعتها</span><input data-n inputmode="decimal" dir="ltr" autocomplete="off" value="1000"></label>' +
        '<p class="sa-err ag-err"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>موافق</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      p.back = tb;
      const ok = () => {
        const n = amount(p.q('[data-n]').value);
        if (!n || isNaN(n) || n % 1) { p.err('اكتب عدد صحيح'); p.q('[data-n]').focus(); return; }
        close(p);
        moves(a, Math.min(n, 20000));
      };
      p.q('[data-ok]').onclick = ok;
      p.key = (e) => { if (e.key === 'Enter' && e.target.matches('input')) { ok(); return true; } return false; };
      p.q('[data-n]').focus();
    };
    body.addEventListener('click', (e) => {
      if (e.target.closest('.sa-pop')) return;
      const t = e.target.closest('[data-tab]');
      if (t) { tab(t.getAttribute('data-tab')); t.blur(); return; }   // Enter بعدها للجدول مش للزرار
      const tr = e.target.closest('tr[data-i]');
      if (tr) { st.sel = Number(tr.getAttribute('data-i')); draw(); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const act = b.getAttribute('data-act'), a = list()[st.sel];
      b.blur();
      if (act === 'new') edit(null);
      else if (act === 'edit' && a) edit(a);
      else if (act === 'moves' && a) askN(a);
    });
    tb.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-i]'); if (tr) { st.sel = Number(tr.getAttribute('data-i')); const a = list()[st.sel]; if (a) askN(a); } });
    keyFor = (e) => {
      const l = list(), step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (e.key === 'F2') { tab('cash'); return true; }
      if (e.key === 'F3') { tab('bank'); return true; }
      if (step && l.length) { st.sel = Math.max(0, Math.min(l.length - 1, st.sel + step)); draw(); return true; }
      if (e.key === 'Insert') { edit(null); return true; }
      // Enter = «الحركة» للحساب المختار. لو المؤشر واقف على زرار التبويب (F2 / F3) Enter كان بيدوسه تاني ويرجّع للكاش (2026-12-15)
      const onBtn = e.target.closest && e.target.closest('button');
      if (e.key === 'Enter' && (!onBtn || onBtn.hasAttribute('data-tab'))) { if (l[st.sel]) askN(l[st.sel]); return true; }
      return false;
    };
    load();
  }

  // ------------------------------------------------------------------ «نتيجة الشيكات الشهرية»
  function openChecks(u) {
    ui = u;
    if (!boss()) { denied('نتيجة الشيكات الشهرية', 'للمالك والمدير'); return; }
    const now = new Date();
    const st = { m: now.getMonth(), y: now.getFullYear() };
    const years = [];
    for (let y = st.y - 5; y <= st.y + 2; y++) years.push(y);
    const body = shell('نتيجة الشيكات الشهرية', 'cash-checks',
      '<div class="cs-calbar cd-noprint"><label class="it-f"><span>شهر</span><select id="chkM">' + MONTHS.map((n, i) => '<option value="' + i + '">' + n + '</option>').join('') + '</select></label>' +
        '<label class="it-f"><span>سنة</span><select id="chkY">' + years.map((y) => '<option value="' + y + '">' + y + '</option>').join('') + '</select></label></div>' +
      '<h3 class="cs-h" id="chkTitle"></h3>' +
      '<div class="cs-cal" id="chkCal"></div>' +
      '<p class="cs-sub">المجموع: <b dir="ltr" id="chkSum">0.00</b> <span id="chkSplit"></span></p>' +
      '<p class="it-hint">دوس على اليوم عشان تشوف شيكاته («الشيكات»). الشيك بيتكتب من «تصفية مشتريات» (لمورد) و«تصفية مبيعات أجلة» (من عميل) بـ [F3] الشيكات</p>' +
      '<div class="it-bottom cd-noprint"><button type="button" class="it-btn" data-act="print">طباعة</button><span class="it-sp"></span>' +
        '<button type="button" class="it-btn it-soft" data-act="exit">خروج</button></div>');
    st.days = {};
    st.sum = { total: 0, n: 0, out: 0, in: 0 };
    const key = (d) => st.y + '-' + pad(st.m + 1) + '-' + pad(d);
    const draw = () => {
      const first = new Date(st.y, st.m, 1), days = new Date(st.y, st.m + 1, 0).getDate(), lead = (first.getDay() + 1) % 7;   // السبت أول الأسبوع
      const isNow = (d) => st.y === now.getFullYear() && st.m === now.getMonth() && d === now.getDate();
      let cells = WEEK.map((w) => '<b class="cs-calh">' + w + '</b>').join('');
      for (let i = 0; i < lead; i++) cells += '<span class="cs-day off"></span>';
      for (let d = 1; d <= days; d++) {
        const x = st.days[key(d)];
        cells += x ? '<button type="button" class="cs-day has' + (isNow(d) ? ' now' : '') + (Number(x.pending) ? ' pend' : '') + '" data-day="' + key(d) + '" aria-label="شيكات يوم ' + d + '">' +
            '<i dir="ltr">' + d + '</i><em>' + x.n + ' شيك</em><small dir="ltr">' + money(x.total) + '</small></button>'
          : '<span class="cs-day' + (isNow(d) ? ' now' : '') + '"><i dir="ltr">' + d + '</i><small dir="ltr">0.00</small></span>';
      }
      $q('#chkCal').innerHTML = cells;
      $q('#chkTitle').textContent = MONTHS[st.m] + ' ' + st.y;
      $q('#chkSum').textContent = money(st.sum.total);
      $q('#chkSplit').textContent = st.sum.n ? '· ' + st.sum.n + ' شيك (لموردين ' + money(st.sum.out) + ' · من عملاء ' + money(st.sum.in) + ')' : '· مفيش شيكات الشهر ده';
    };
    let seq = 0;   // رد قديم متأخر مايكتبش على الشهر الأحدث
    const load = () => {
      const my = ++seq;
      return rpc('cheques_month', { p: { y: st.y, m: st.m + 1 } }).then((r) => {
        if (kindNow() !== 'cash-checks' || my !== seq) return;
        st.days = {};
        ((r && r.days) || []).forEach((x) => { st.days[String(x.day).slice(0, 10)] = x; });
        st.sum = { total: (r && r.total) || 0, n: (r && r.n) || 0, out: (r && r.out) || 0, in: (r && r.in) || 0 };
        draw();
      }).catch((e) => { if (my === seq) fail(e); });
    };
    // «الشيكات» (ChecksPerDay): شيكات اليوم، و«تعديل بيانات الشيك» / «اتصرف» / «الغاء الشيك»
    const STATUS = { pending: 'لسه', collected: 'اتصرف', cancelled: 'اتلغى' };
    const dayList = (day, back) => {
      const s2 = { rows: [], at: 0 };
      const p = popup('chqday', 'الشيكات: ' + dmy(day), '<div class="cd-rwrap cs-chqday"><table class="cd-rtable"><thead><tr><th>م</th><th>رقم الشيك</th><th>النوع</th><th>الاسم</th>' +
          '<th class="num">القيمة</th><th>البنك</th><th>الحساب</th><th>الحالة</th><th>البيان</th></tr></thead><tbody></tbody></table></div>' +
        '<p class="sa-err ag-err" role="alert"></p>' +
        '<div class="sa-acts cd-noprint"><button type="button" class="it-btn" data-d="edit">تعديل بيانات الشيك</button><button type="button" class="it-btn it-soft" data-d="chq">طباعة الشيك</button>' +
          '<button type="button" class="it-btn it-soft" data-d="collect">اتصرف</button>' +
          '<button type="button" class="it-btn it-soft" data-d="cancel">الغاء الشيك</button><button type="button" class="it-btn it-soft" data-d="print">طباعة القايمة</button>' +
          '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
      p.back = back;
      const cur = () => s2.rows[s2.at];
      const drawD = () => {
        s2.at = Math.max(0, Math.min(s2.at, s2.rows.length - 1));
        p.q('tbody').innerHTML = s2.rows.length ? s2.rows.map((x, i) => '<tr data-i="' + i + '" class="' + (i === s2.at ? 'sel ' : '') + 'st-' + x.status + '"><td dir="ltr">' + (i + 1) + '</td>' +
          '<td dir="ltr">' + esc(x.cheque_no) + '</td><td>' + (x.direction === 'out' ? 'لمورد' : 'من عميل') + '</td><td dir="auto">' + esc(x.party || '') + '</td>' +
          '<td class="num">' + money(x.amount) + '</td><td dir="auto">' + esc(x.bank || '') + '</td><td dir="auto">' + esc(x.account || '') + '</td>' +
          '<td>' + (STATUS[x.status] || x.status) + (x.status === 'collected' && x.collected_at ? ' <small dir="ltr">' + esc(dayOf(x.collected_at)) + '</small>' : '') + '</td>' +
          '<td dir="auto">' + esc(x.note || '') + '</td></tr>').join('') : '<tr><td colspan="9" class="ag-muted">مفيش شيكات اليوم ده</td></tr>';
        const x = cur();
        p.q('[data-d="edit"]').disabled = !x || x.status === 'cancelled';
        p.q('[data-d="collect"]').disabled = !x || x.status !== 'pending';
        p.q('[data-d="cancel"]').disabled = !x || x.status !== 'pending';
        p.q('[data-d="chq"]').disabled = !x || x.direction !== 'out' || x.status === 'cancelled';   // بنطبع الشيكات اللي بنكتبها بس
      };
      const loadD = () => rpc('cheques_day', { p: { day } }).then((r) => { if (pops.indexOf(p) < 0) return; s2.rows = (r && r.rows) || []; drawD(); }).catch((e) => p.err(e.message));
      const after = (x, msg) => { p.err(''); flash(msg); loadD(); load(); loadAccounts().catch(() => {}); return x; };
      const act = {
        edit() { const x = cur(); if (x && x.status !== 'cancelled') editCheque(x, p.q('[data-d="edit"]'), (y) => after(y, 'اتحفظت بيانات الشيك رقم ' + y.cheque_no)); },
        collect() {
          const x = cur();
          if (!x || x.status !== 'pending') return;
          ask('الشيك رقم ' + x.cheque_no + ' بـ ' + money(x.amount) + ' اتصرف؟ ' + (x.direction === 'out' ? 'هيتخصم من «' : 'هيتضاف لـ «') + x.account + '»',
            () => rpc('cheque_collect', { p_id: x.id }).then((y) => after(y, 'الشيك رقم ' + x.cheque_no + ' اتصرف')).catch((e) => p.err(e.message)));
        },
        cancel() {
          const x = cur();
          if (!x || x.status !== 'pending') return;
          ask('الغاء الشيك رقم ' + x.cheque_no + ' (اترفض أو اترجع)؟ ' + money(x.amount) + ' هترجع على «' + (x.party || '') + '» في كشف حسابه',
            () => rpc('cheque_cancel', { p_id: x.id }).then((y) => after(y, 'الشيك رقم ' + x.cheque_no + ' اتلغى ورجع على «' + (x.party || '') + '»')).catch((e) => p.err(e.message)));
        },
        print() { printEl(p.w); },
        chq() { const x = cur(); if (x && x.direction === 'out' && x.status !== 'cancelled') printCheque(x, p.q('[data-d="chq"]')); }
      };
      p.w.addEventListener('click', (e) => {
        const b = e.target.closest('[data-d]');
        if (b) { act[b.getAttribute('data-d')](); return; }
        const r = e.target.closest('tr[data-i]');
        if (r) { s2.at = Number(r.getAttribute('data-i')); drawD(); if (e.detail > 1) act.edit(); }
      });
      p.key = (e) => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (step) { s2.at += step; drawD(); return true; }
        if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) { act.edit(); return true; }
        return false;
      };
      p.q('[data-close]').focus();
      loadD();
    };
    // «طباعة الشيك»: تصميم الشيك (من «تصميم شيكات»، الافتراضى أو آخر واحد اتطبع بيه) ومعاينة قبل الطباعة
    const printCheque = (x, back) => {
      const L = window.AgzaLabels;
      const p = popup('chqprint', 'طباعة الشيك رقم ' + x.cheque_no,
        '<label class="sa-f"><span>تصميم الشيك</span><select data-pd="design"><option>بيحمّل…</option></select></label>' +
        '<div class="cq-pv" dir="ltr"></div><p class="cs-sub" data-pd="words" dir="auto"></p>' +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-pd="go" disabled>طباعة <kbd>Enter</kbd></button>' +
        '<button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
      p.back = back;
      const line = { due: String(x.due).slice(0, 10), party: x.party || '', amount: Number(x.amount), cheque_no: x.cheque_no, note: x.note || '' };
      const st2 = { list: [], ph: '' };
      const sel = () => st2.list.find((d) => String(d.id) === p.q('[data-pd="design"]').value) || null;
      const show = () => {
        const d = sel(), box = p.q('.cq-pv');
        if (!d || !L) { box.innerHTML = ''; return; }
        const k = Math.min(1, (Math.min(window.innerWidth - 80, 760)) / (Number(d.label_w) * 96 / 2.54));
        box.innerHTML = '<div class="cq-pvw" style="width:' + (Number(d.label_w) * k).toFixed(3) + 'cm;height:' + (Number(d.label_h) * k).toFixed(3) + 'cm">' +
          '<div class="cq-pvl" style="width:' + d.label_w + 'cm;height:' + d.label_h + 'cm;transform:scale(' + k + ')">' + L.labelHtml(d, line, st2.ph) + '</div></div>';
      };
      p.q('[data-pd="words"]').textContent = L ? L.words(line.amount) : '';
      rpc('cheque_designs_data').then((r) => {
        if (pops.indexOf(p) < 0) return;
        st2.list = (r && r.designs) || []; st2.ph = (r && r.pharmacy) || '';
        if (!st2.list.length) { p.err('مفيش تصميمات شيكات: اعملها من «ملفات ← تصميم شيكات»'); return; }
        let last = '';
        try { last = localStorage.getItem('agza.cheque.design') || ''; } catch (e) { last = ''; }
        const def = st2.list.find((d) => String(d.id) === last) || st2.list.find((d) => d.default) || st2.list[0];
        p.q('[data-pd="design"]').innerHTML = st2.list.map((d) => '<option value="' + d.id + '"' + (d === def ? ' selected' : '') + '>' + esc(d.name) + (d.default ? ' (الافتراضى)' : '') + '</option>').join('');
        p.q('[data-pd="go"]').disabled = false;
        show();
        p.q('[data-pd="go"]').focus();
      }).catch((e) => p.err(e.message));
      const go = () => {
        const d = sel();
        if (!d || !L) return;
        try { localStorage.setItem('agza.cheque.design', String(d.id)); } catch (e) { /* مفيش تخزين */ }
        L.print(L.sheet(d, [line], 0, st2.ph));
        flash('الشيك رقم ' + x.cheque_no + ' راح للطباعة');
        close(p);
      };
      p.w.addEventListener('change', (e) => { if (e.target.matches('[data-pd="design"]')) show(); });
      p.w.addEventListener('click', (e) => { if (e.target.closest('[data-pd="go"]')) go(); });
      p.key = (e) => { if (e.key === 'Enter' && !(e.target.matches && e.target.matches('select'))) { go(); return true; } return false; };
    };
    // «تعديل بيانات الشيك» (CheckData): القيمة، الاستحقاق، الرقم، المستفيد (والبنك لشيك العميل، والبيان)
    const editCheque = (x, back, done) => {
      const out = x.direction === 'out', paid = x.status === 'collected';
      const ed = { party: { id: x.party_id, name: x.party }, bank: { id: x.bank_id, name: x.bank } };
      const p = popup('chqedit', 'تعديل بيانات الشيك',
        '<div class="fl-row"><label class="sa-f"><span>القيمة</span><input data-e="amount" inputmode="decimal" dir="ltr" autocomplete="off" value="' + Number(x.amount).toFixed(2) + '"' + (paid ? ' disabled' : '') + '></label>' +
          '<label class="sa-f"><span>تاريخ الاستحقاق</span><input data-e="due" type="date" value="' + esc(String(x.due).slice(0, 10)) + '"></label></div>' +
        '<label class="sa-f"><span>رقم الشيك</span><input data-e="no" dir="ltr" maxlength="30" autocomplete="off" value="' + esc(x.cheque_no) + '"></label>' +
        '<div class="mic-row"><label class="sa-f"><span>' + (out ? 'المستفيد (المورد)' : 'العميل') + '</span><input data-e="party" dir="auto" autocomplete="off" value="' + esc(x.party || '') + '"' +
          (paid ? ' disabled' : '') + '></label></div><div class="sa-hits hidden" data-e="hits"></div>' +
        (out ? '' : '<div class="sa-f"><span>البنك المسحوب عليه الشيك</span><div class="it-pickrow"><output data-e="bankname" dir="auto">' + esc(x.bank || '—') + '</output>' +
          '<button type="button" class="it-btn it-soft" data-e="bank" aria-label="اختيار البنك المسحوب عليه الشيك">..</button></div></div>') +
        '<div class="mic-row"><label class="sa-f"><span>البيان</span><input data-e="note" dir="auto" maxlength="300" autocomplete="off" value="' + esc(x.note || '') + '"></label>' + M.dictate('.sa-pop input[data-e="note"]', 'قول البيان') + '</div>' +
        (paid ? '<p class="cs-sub">الشيك اتصرف: القيمة والمستفيد مايتغيروش</p>' : '<p class="cs-sub">فرق القيمة أو تغيير المستفيد بيتسجل في كشف الحساب</p>') +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>حفظ</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      p.back = back;
      const E = (k) => p.q('[data-e="' + k + '"]');
      const pk = picker(E('party'), E('hits'), out ? findSuppliers : findCustomers, (y) => '<span dir="auto">' + esc(y.name) + '</span><small dir="ltr">' + esc(y.legacy_id || y.id) + '</small>',
        (y) => { ed.party = { id: y.id, name: y.name }; E('party').value = y.name; E('note').focus(); });
      const save = () => {
        const a = amount(E('amount').value), no = ascii(E('no').value).trim(), due = E('due').value;
        if (a === null || isNaN(a) || a <= 0) { p.err('قيمة الشيك لازم تكون أكبر من صفر'); E('amount').focus(); return; }
        if (!due) { p.err('ادخل تاريخ استحقاق الشيك'); E('due').focus(); return; }
        if (!no) { p.err('ادخل رقم الشيك'); E('no').focus(); return; }
        if (E('party').value.trim() !== (ed.party.name || '')) { p.err(out ? 'اختار المورد من القايمة' : 'اختار العميل من القايمة'); E('party').focus(); return; }
        rpc('cheque_update', { p: { id: x.id, amount: a, due, cheque_no: no, party_id: ed.party.id, bank_id: out ? null : ed.bank.id, note: E('note').value.trim() } })
          .then((y) => { close(p); done(y); }).catch((e) => p.err(e.message));
      };
      p.w.addEventListener('click', (e) => {
        if (e.target.closest('[data-ok]')) save();
        else if (e.target.closest('[data-e="bank"]')) pickChequeBank(ed.bank.id, (b) => { ed.bank = { id: b.id, name: b.name }; E('bankname').textContent = b.name; }, E('bank'));
      });
      p.key = (e) => {
        if (pk.key(e)) return true;
        if (e.key === 'Enter' && e.target.matches && e.target.matches('input')) {
          const order = ['amount', 'due', 'no', 'party', 'note'].map(E).filter((y) => y && !y.disabled);
          const i = order.indexOf(e.target);
          if (i >= 0 && i < order.length - 1) order[i + 1].focus(); else save();
          return true;
        }
        return false;
      };
      const f = paid ? E('due') : E('amount'); f.focus(); if (f.select) f.select();
    };
    $q('#chkM').value = String(st.m);
    $q('#chkY').value = String(st.y);
    body.addEventListener('change', (e) => {
      if (e.target.id === 'chkM') st.m = Number(e.target.value);
      else if (e.target.id === 'chkY') st.y = Number(e.target.value);
      else return;
      st.days = {}; st.sum = { total: 0, n: 0, out: 0, in: 0 };
      draw(); load();
    });
    body.addEventListener('click', (e) => {
      if (e.target.closest('.sa-pop')) return;
      const b = e.target.closest('[data-act="print"]');
      if (b) { printEl($q('.cs')); return; }
      const d = e.target.closest('[data-day]');
      if (d) dayList(d.getAttribute('data-day'), d);
    });
    draw();
    load();
    $q('#chkM').focus();
  }

  // ------------------------------------------------------------------ الكيبورد
  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || e.isComposing || !mine()) return;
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
    // زرار التبويب (F2 / F3 …) مش استثناء: الشاشة تقرر Enter عليه («حسابات الأموال»: Enter = «الحركة»)، ولو ماقررتش الزرار بيتداس عادي
    if (e.key === 'Enter' && e.target.closest && e.target.closest('button:not([data-tab]), [data-voice]')) return;
    if (keyFor && keyFor(e)) { stop(); return; }
    if (e.key === 'Escape' && exitGuard && exitGuard()) stop();   // «متأكد من الخروج وعدم الحفظ؟»
  }, true);

  window.AgzaScreens.handover = openHandover;
  window.AgzaScreens.cashfollow = openFollow;
  window.AgzaScreens.paysupplier = openPaySupplier;
  window.AgzaScreens.miscpay = (u) => openMisc(u, 'pay');
  window.AgzaScreens.collect = openCollect;
  window.AgzaScreens.miscreceive = (u) => openMisc(u, 'rec');
  window.AgzaScreens.cashcats = (u) => openCats(u);
  window.AgzaScreens.transfer = openTransfer;
  window.AgzaScreens.checks = openChecks;
  window.AgzaScreens.accounts = openAccounts;
});
