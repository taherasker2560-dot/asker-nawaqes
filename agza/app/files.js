/* أجزا، المرحلة 5 (2026-12-08): قايمة «ملفات»، نسخة من شاشات فارما فلاي:
   «برنامج المستخدمين» (اسم الدخول | ID | مشرف؛ اضافة / تعديل / حذف / تحديد القوائم / تقرير الدخول والخروج / خروج)
   «تحديد القوائم» = نسخة من شريط القوايم بمربع قدام كل بند (Exit / Save & Exit). الدفتر نفسه بيرفض الشاشة اللي مش من قوايمه (ph.menu_gate)
   «كروت الموظفين» (ID | الاسم، الحالية / المحذوفة؛ الكارت: «بيانات التوظيف F3» و«بيانات اخرى F4») و«كروت مندوبين توصيل الطلبات» (نفس القايمة،
   والكارت زي «مندوب توصيل طلبات»: الاسم، وقت بداية العمل، عدد ساعات العمل، ايام العطلات؛ و«في الخدمة» دلوقتي في القايمة)
   «أنواع الوظائف» (ID | الوظيفة) · «اعدادات فلاى» (بيانات المنشأة، تابع بيانات المنشأة، خيارات النسخ الاحتياطية)
   «عمل نسخة احتياطية» (Shift+F9): الطلب بيروح للجهاز (watch-books.ps1 ← backup-books.ps1) والنتيجة بتظهر هنا.
   الدفتر: ph.user_list / save_user / delete_user / save_user_menus / login_report · job_* · emp_* · settings_get / save_settings · request_refresh('backup') · restore_info / request_restore («استرجاع نسخة» للمالك). */
window.AgzaFile(function (FORM) {   // كل شباك بنسخته (screens.js)
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const M = window.AgzaMedia || { mic: () => '', dictate: () => '', soundNames: () => [] };
  const ALWAYS = ['passwd', 'switch', 'logout', 'about', 'update', 'keys'];   // كل مستخدم بيدخلهم (مش في «تحديد القوائم»)
  const ROLES = { owner: 'المالك', manager: 'مشرف', pharmacist: 'صيدلى', cashier: 'كاشير' };
  let ui = null;
  let st = null;      // { kind, list, sel, pops, busy, ... }
  let timer = 0;      // متابعة النسخة الاحتياطية وهي شغالة
  const esc = (s) => ui.esc(s);
  const role = () => (ui && ui.session && ui.session.role) || '';
  const manager = () => /^(owner|manager)$/.test(role());
  const mine = () => { const w = ui && ui.win(); return !!w && !!st && w.getAttribute('data-kind') === st.kind; };
  const $q = (s) => { const w = ui.win(); return w ? w.querySelector(s) : null; };
  const rpc = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const say = (t, kind) => { const m = $q('#flMsg'); if (m) { m.textContent = t || ''; m.className = 'sa-msg' + (kind ? ' ' + kind : ''); } };
  const fail = (e) => { if (e && e.message !== '401') say(e.message || String(e), 'ag-err'); };
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const btn = (act, label, cls) => '<button type="button" class="it-btn' + (cls ? ' ' + cls : '') + '" data-act="' + act + '">' + label + '</button>';
  const setOff = (a, off) => { const x = $q('[data-act="' + a + '"]'); if (x) x.disabled = off; };
  const msg = '<p id="flMsg" class="sa-msg" role="status"></p><div class="sa-pops"></div>';
  const F = () => window.AskerFuzzy;
  const fold = (s) => (F() ? F().fold(String(s || '')) : String(s || '').toLowerCase());
  const day = (t) => String(t || '').slice(0, 10);
  const today = () => { const d = new Date(), p = (x) => (x < 10 ? '0' : '') + x; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const val = (v) => esc(v == null ? '' : v);
  // ايام العطلات: بتتحفظ أسماء قصيرة («جمعة،سبت») عشان تتقري في كارت الموظف كمان. الترتيب زي الأسبوع عندنا (من السبت)
  const DAYS = [['سبت', 'السبت'], ['أحد', 'الأحد'], ['اثنين', 'الاثنين'], ['ثلاثاء', 'الثلاثاء'], ['أربعاء', 'الأربعاء'], ['خميس', 'الخميس'], ['جمعة', 'الجمعة']];
  const DAY_KEYS = ['سبت', 'احد', 'اثن|اتن', 'ثلا|تلا', 'ارب', 'خمي', 'جمع'];
  function offDays(text) {
    const out = [];
    String(text || '').split(/[،,؛;\s/\-]+/).forEach((t) => {
      const k = t.replace(/^و/, '').replace(/^ال/, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
      DAY_KEYS.forEach((p, i) => { if (k && new RegExp('^(' + p + ')').test(k) && out.indexOf(i) < 0) out.push(i); });
    });
    return out.sort((a, b) => a - b);
  }
  const dayIdx = (d) => (d.getDay() + 1) % 7;     // getDay: الأحد = 0 … السبت = 6؛ عندنا السبت = 0
  // «في الخدمة» زي فارما فلاي (مندوبين التوصيل في وقت العمل): بعد وقت بدايته بأقل من ساعات شغله، والوردية مش في يوم عطلته
  function onDuty(r, now) {
    if (!r || !r.start_time || !(Number(r.work_hours) > 0)) return false;
    const hm = String(r.start_time).slice(0, 5).split(':').map(Number);
    const start = hm[0] * 60 + (hm[1] || 0), at = now.getHours() * 60 + now.getMinutes();
    const back = (at - start + 1440) % 1440;               // الدقايق من بداية آخر وردية
    if (back >= Number(r.work_hours) * 60) return false;
    const began = new Date(now.getTime() - back * 60000);  // يوم بداية الوردية (ممكن امبارح لو بعد نص الليل)
    return offDays(r.weekly_off).indexOf(dayIdx(began)) < 0;
  }
  const boyHours = (r) => [r.start_time ? 'من ' + String(r.start_time).slice(0, 5) : '', Number(r.work_hours) > 0 ? Number(r.work_hours) + ' ساعات' : '',
    offDays(r.weekly_off).length ? 'عطلة: ' + offDays(r.weekly_off).map((i) => DAYS[i][1]).join(' و') : ''].filter(Boolean).join(' · ');
  window.AgzaStaff = { onDuty, offDays, DAYS };   // شباك «توصيل طلبات» في البيع بيختار المندوبين اللي في الخدمة
  // صلاحيات فارما فلاي (شباك UserData): «له حق الاشراف» و«يمكنه تعديل الاصناف» فوق، وتحتهم 3 تابات. الكلام بحروفه من فارما فلاي.
  // soon = الشاشة بتاعتها لسه مش في أجزا (بيتحفظ وبيشتغل أول ما تتعمل)
  const PERM_TABS = [
    { name: 'المبيعات', perms: [['sell_credit', 'يمكنه اجراء مبيعات اجلة'], ['sell_hd', 'يمكنه اجراء مبيعات توصيل طلبات'], ['sell_cash', 'يمكنه اجراء مبيعات نقدية'],
      ['save_sales', 'يمكنه حفظ المبيعات'], ['cancel_sales', 'يمكنه الغاء او حذف اصناف من المبيعات'], ['edit_wholesales', 'يمكنه تعديل مبيعات الجملة'],
      ['show_cost', 'يمكنه الاطلاع على تكاليف الأصناف'], ['sell_zero_stock', 'يمكنه بيع اصناف ليس لها رصيد'], ['sales_discount', 'يمكنه عمل خصم على المبيعات'],
      ['exchange', 'يمكنه اجراء عمليات تبادل']] },
    { name: 'المشتريات', perms: [['edit_purchases', 'يمكنه تعديل فواتير الشراء']] },
    { name: 'اخرى', perms: [['show_money_moves', 'يمكنه الاطلاع على حركة الحسابات النقدية والبنوك'], ['show_account_moves', 'يمكنه الاطلاع على حركة المصروفات والمقبوضات']] }
  ];
  const PERM_KEYS = ['change_item'].concat(...PERM_TABS.map((t) => t.perms.map((x) => x[0])));
  // نفس كلام الدفتر (auth.hash_password): «8 حروف» و«12 حرف»
  const pwRule = (n) => 'كلمة السر لازم ' + n + (n <= 10 ? ' حروف' : ' حرف') + ' على الأقل';

  // ------------------------------------------------------------------ الشبابيك الصغيرة (زي أدوات)
  function popup(title, inner, wide) {
    const shade = document.createElement('div');
    shade.className = 'sa-shade';
    shade.innerHTML = '<div class="sa-pop' + (wide ? ' wide' : '') + '" role="dialog" aria-label="' + esc(title) + '"><div class="sa-popbar"><b dir="auto">' + esc(title) +
      '</b><button type="button" class="sa-x1" data-close aria-label="قفل">×</button></div><div class="sa-in">' + inner + '</div></div>';
    $q('.sa-pops').appendChild(shade);
    const p = { shade, key: null, exit: null, q: (s) => shade.querySelector(s) };
    shade.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) (p.exit || (() => close(p)))(); });
    st.pops.push(p);
    return p;
  }
  function close(p) {
    const i = st.pops.indexOf(p);
    if (i < 0) return;
    st.pops.splice(i, 1);
    p.shade.remove();
    // لسه فيه شباك تحته (الكارت تحت سؤال «تقفل من غير حفظ؟»): المؤشر يرجع له، مش للقايمة اللي ورا
    const top = st.pops[st.pops.length - 1];
    if (top) { const f = top.shade.querySelector('input:not([disabled]), select:not([disabled]), textarea, button'); if (f) f.focus(); } else if (st.home) st.home();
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
  function openScreen(u, kind, title, html) {
    ui = u;
    clearTimeout(timer);
    if (!manager() && !(kind === 'backup' && role() === 'maint')) {
      st = null;
      u.openWindow(title, '<div class="ag-soon"><p class="ag-soon-h">الشاشة دي للمالك والمشرف</p><p>دورك (' + esc(ROLES[role()] || role()) + ') مايفتحهاش.</p></div>', kind + '-denied');
      return null;
    }
    st = { kind: kind, list: null, sel: 0, pops: [], busy: false };
    u.openWindow(title, html + msg, kind);
    const my = st;
    $q('.fl').addEventListener('click', (e) => { if (st === my && mine() && my.click) my.click(e); });
    return st;
  }
  function moveSel(e, len, draw) {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key];
    if (!step) return false;
    st.sel = clamp(st.sel + step, 0, Math.max(0, len - 1));
    say(''); draw();
    return true;
  }
  const load = (my, name, body, then) => rpc(name, body).then((r) => { if (st !== my || !mine()) return; then(r); }).catch(fail);
  // سطر الجدول المعلّم يفضل باين
  const showSel = () => { const on = $q('.fl-list tr.on'); if (on) on.scrollIntoView({ block: 'nearest' }); };

  // ------------------------------------------------------------------ برنامج المستخدمين
  // كل البنود اللي ليها شاشة، بالترتيب: [{key, name, short, menu, sub}]
  function menuItems() {
    const out = [], seen = {};
    const walk = (items, mi, sub) => items.forEach((it) => {
      if (it === '-') return;
      if (it.sub) { walk(it.sub, mi, it.name); return; }
      if (it[3] === 'screenrec') return;   // «تسجيلات الشاشة» للمالك بس: مش من اللي بيتحدد لمستخدم
      // كذا بند لنفس الشاشة (الرسومات الأربعة): مربع واحد «كل البنود» تحت اسم القايمة الفرعية
      if (it[3] && seen[it[3]]) { if (seen[it[3]].sub) seen[it[3]].name = 'كل البنود'; return; }
      const x = { key: it[3] || '', name: it[0], short: it[1] || '', menu: mi, sub: sub || '' };
      if (x.key) seen[x.key] = x;
      out.push(x);
    });
    ((window.AgzaApp && window.AgzaApp.MENUS) || []).forEach((m, mi) => walk(m.items, mi, ''));
    return out;
  }
  const pickable = (x) => x.key && ALWAYS.indexOf(x.key) < 0;

  function users(u) {
    const my = openScreen(u, 'users', 'برنامج المستخدمين',
      '<div class="fl sc fl-users"><div class="sc-body"><div class="sc-side">' + btn('add', 'اضافة') + btn('edit', 'تعديل') + btn('del', 'حذف') +
        btn('menus', 'تحديد القوائم') + btn('log', 'تقرير الدخول والخروج') + btn('exit', 'خروج', 'it-soft') + '</div>' +
      '<div class="sc-main"><div class="sa-list sc-list fl-list" tabindex="0"><table><thead><tr><th>اسم الدخول</th><th class="sc-id">ID</th><th class="fl-yes">مشرف</th></tr></thead><tbody></tbody></table></div>' +
        '<p class="fl-note ag-muted" dir="auto"></p></div></div></div>');
    if (!my) return;
    const all = menuItems().filter(pickable);
    const here = () => (my.list || [])[my.sel] || null;
    const draw = (keepId) => {
      const body = $q('.fl-list tbody');
      if (!body) return;
      const list = my.list || [];
      if (keepId != null) { const i = list.findIndex((r) => r.id === keepId); if (i >= 0) my.sel = i; }
      my.sel = clamp(my.sel, 0, Math.max(0, list.length - 1));
      body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '"' + (i === my.sel ? ' class="on"' : '') + '><td><b dir="ltr">' + esc(r.username) + '</b>' +
        '<small dir="auto">' + esc(r.name) + (r.me ? ' (انت)' : '') + '</small></td><td dir="ltr" class="sc-id">' + esc(r.no) + '</td><td class="fl-yes">' + (r.admin ? '✔' : '') + '</td></tr>').join('') ||
        '<tr><td colspan="3" class="sc-empty">' + (my.list ? 'مفيش مستخدمين' : 'بجيب المستخدمين…') + '</td></tr>';
      const r = here(), boss = r && r.role === 'owner';
      setOff('edit', !r || (boss && role() !== 'owner'));
      setOff('del', !r || boss || r.me);
      setOff('menus', !r || boss || r.me);
      const note = $q('.fl-note');
      if (note) {
        note.innerHTML = !r ? '' : esc(ROLES[r.role] || r.role) + ' · ' +
          (boss || r.role === 'manager' || !r.menus ? 'بيدخل كل القوايم' : 'بيدخل ' + u.num(r.menus.filter((k) => all.some((x) => x.key === k)).length) + ' بند من ' + u.num(all.length)) +
          ' · آخر دخول: ' + (r.last_login ? '<bdi dir="ltr">' + esc(u.when(r.last_login)) + '</bdi>' : 'لسه مادخلش');
      }
      showSel();
    };

    // اضافة / تعديل: اسم الدخول، الاسم، كلمة السر وتأكيدها، مشرف
    const write = (row) => {
      say('');
      const boss = !!row && row.role === 'owner', self = !!row && row.me;
      // مربع صلاحية: مفتاح ناقص = مسموح (متعلّم). المالك: كله متعلّم ومقفول
      const permBox = (k, label, soon) => '<label class="fl-check"><input data-perm="' + k + '" type="checkbox"' +
        (boss || !(row && row.perms && row.perms[k] === false) ? ' checked' : '') + (boss ? ' disabled' : '') + '> <span>' + esc(label) + '</span>' +
        (soon ? '<em>لسه</em>' : '') + '</label>';
      const w = popup(row ? 'تعديل مستخدم' : 'اضافة مستخدم',
        '<label class="sa-f"><span>اسم الدخول</span><input data-f="username" type="text" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40" value="' + val(row && row.username) + '"></label>' +
        '<div class="mic-row"><label class="sa-f"><span>الاسم</span><input data-f="name" type="text" dir="auto" autocomplete="off" maxlength="80" value="' + val(row && row.name) + '"></label>' +
          M.mic('.sa-pop input[data-f="name"]', 'قول الاسم') + '</div>' +
        '<div class="fl-row fl-pw"><label class="sa-f"><span>كلمة السر' + (row ? ' <small>(سيبها فاضية لو مش هتتغير)</small>' : '') + '</span><input data-f="password" type="password" dir="ltr" autocomplete="new-password" maxlength="72"></label>' +
        '<label class="sa-f"><span>تأكيد كلمة السر</span><input data-f="password2" type="password" dir="ltr" autocomplete="new-password" maxlength="72"></label></div>' +
        '<div class="fl-top"><label class="fl-check"><input data-f="admin" type="checkbox"' + (row ? (row.admin ? ' checked' : '') : '') + (boss || self ? ' disabled' : '') + '> <span>له حق الاشراف</span></label>' +
          permBox('change_item', 'يمكنه تعديل الاصناف') + '</div>' +
        '<div class="fl-bar fl-ptabs" role="tablist">' + PERM_TABS.map((t, i) => '<button type="button" role="tab" data-pt="' + i + '">' + esc(t.name) + '</button>').join('') + '</div>' +
        PERM_TABS.map((t, i) => '<div class="fl-perms" role="tabpanel" data-pp="' + i + '"' + (i ? ' hidden' : '') + '>' + t.perms.map((x) => permBox(x[0], x[1], x[2])).join('') + '</div>').join('') +
        '<p class="ag-muted fl-hint">' + (boss ? 'ده حساب المالك: بيدخل كل حاجة، والصلاحيات مابتتقفلش عليه.' : self ? '«له حق الاشراف» مايتشالش من حسابك انت.' :
          'له حق الاشراف: بيفتح المستخدمين والموظفين والإعدادات وتقارير المكسب. من غيره: صيدلى.') +
          (boss ? '' : ' المربع اللي جنبه «لسه»: شاشته لسه مش في أجزا، والعلامة بتتحفظ لحد ما تتعمل.') + '</p>' +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>OK</button><button type="button" class="it-btn it-soft" data-close>Cancel</button></div>', true);
      const f = (k) => w.q('[data-f="' + k + '"]');
      const ptab = (n) => {
        w.shade.querySelectorAll('[data-pt]').forEach((b) => { const on = Number(b.getAttribute('data-pt')) === n; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
        w.shade.querySelectorAll('[data-pp]').forEach((d) => { d.hidden = Number(d.getAttribute('data-pp')) !== n; });
      };
      ptab(0);
      w.shade.addEventListener('click', (e) => { const b = e.target.closest('[data-pt]'); if (b) ptab(Number(b.getAttribute('data-pt'))); });
      const err = (t, el) => { w.q('.sa-err').textContent = t; if (el) el.focus(); };
      const perms = () => { const o = {}; PERM_KEYS.forEach((k) => { const c = w.q('[data-perm="' + k + '"]'); if (c) o[k] = c.checked; }); return o; };
      const ok = () => {
        if (my.busy) return;
        const user = f('username').value.trim().toLowerCase(), name = f('name').value.trim(), p1 = f('password').value, p2 = f('password2').value;
        if (!/^[a-z0-9_.-]{3,40}$/.test(user)) { err('اسم الدخول: حروف إنجليزي صغيرة وأرقام، من 3 لـ 40', f('username')); return; }
        if (name.length < 2) { err('اكتب الاسم', f('name')); return; }
        if (!row && !p1) { err('اكتب كلمة السر', f('password')); return; }
        if (p1 && p1.length < (my.pwMin || 8)) { err(pwRule(my.pwMin || 8), f('password')); return; }
        if (p1 !== p2) { err('تأكيد كلمة السر مش زيها', f('password2')); return; }
        my.busy = true;
        rpc('save_user', { p: { id: row ? row.id : null, username: user, name: name, password: p1, admin: f('admin').checked, perms: perms() } }).then((r) => {
          my.busy = false;
          if (st !== my) return;
          my.list = r.list; close(w); draw(r.id);
          say(row ? 'اتحفظ' + (p1 && !self ? ': هيدخل تاني بكلمة السر الجديدة' : '') : 'المستخدم «' + user + '» اتضاف', 'ag-ok');
        }).catch((e) => { my.busy = false; err(e.message); });
      };
      w.q('[data-ok]').onclick = ok;
      w.key = (e) => (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox' ? (ok(), true) : false);
      (row ? f('name') : f('username')).focus();
    };
    const remove = () => {
      const r = here();
      if (!r || r.role === 'owner' || r.me) return;
      ask('حذف المستخدم «' + r.username + '»؟ الحساب بيتقفل، ومبيعاته وحركاته باسمه بتفضل زي ما هي.',
        () => load(my, 'delete_user', { p_id: r.id }, (list) => { my.list = list; draw(); say('«' + r.username + '» اتحذف', 'ag-ok'); }));
    };

    // تحديد القوائم: نسخة من شريط القوايم، وقدام كل بند مربع. الكل متعلّم = يدخل كل حاجة (حتى الشاشات اللي هتتبني بعدين)
    const menus = () => {
      const r = here();
      if (!r || r.role === 'owner' || r.me) return;
      // زي فارما فلاي: المشرف بيدخل كل القوايم (والدفتر مابيقفلش عليه)
      if (r.role === 'manager') { say('لا توجد حاجة لعمل تحديد القوائم لمشرف حيث ان المشرف يجب ان يدخل على كل القوائم', 'ag-err'); return; }
      const MENUS = (window.AgzaApp && window.AgzaApp.MENUS) || [];
      const items = menuItems();
      const chosen = new Set(r.menus ? r.menus : all.map((x) => x.key));
      let open = 0;
      const w = popup('تحديد القوائم: ' + r.username,
        '<div class="fl-bar" role="tablist">' + MENUS.map((m, i) => '<button type="button" role="tab" data-m="' + i + '">' + esc(m.name) + '</button>').join('') + '</div>' +
        '<div class="fl-drop" role="group"></div><div class="fl-menu-acts"><button type="button" class="it-btn it-soft" data-allm>علّم القايمة كلها</button>' +
        '<button type="button" class="it-btn it-soft" data-nonem>شيل القايمة كلها</button><output class="fl-count"></output></div>' +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>Save &amp; Exit</button><button type="button" class="it-btn it-soft" data-close>Exit</button></div>', true);
      const count = () => { w.q('.fl-count').textContent = 'متعلّم ' + u.num(all.filter((x) => chosen.has(x.key)).length) + ' بند من ' + u.num(all.length); };
      const drawMenu = () => {
        w.shade.querySelectorAll('[data-m]').forEach((b) => { const on = Number(b.getAttribute('data-m')) === open; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
        let sub = null;
        w.q('.fl-drop').innerHTML = items.filter((x) => x.menu === open).map((x) => {
          const head = x.sub && x.sub !== sub ? '<p class="fl-subh">' + esc(x.sub) + ' ‹</p>' : '';
          sub = x.sub;
          const always = ALWAYS.indexOf(x.key) >= 0, soon = !x.key;
          return head + '<label class="fl-mi' + (x.sub ? ' in' : '') + (soon ? ' soon' : '') + '"><input type="checkbox" data-key="' + esc(x.key) + '"' +
            (always || (!soon && chosen.has(x.key)) ? ' checked' : '') + (always || soon ? ' disabled' : '') + '><span>' + esc(x.name) + '</span>' +
            (always ? '<em>دايمًا</em>' : soon ? '<em>لسه</em>' : '') + (x.short ? '<kbd dir="ltr">' + esc(x.short) + '</kbd>' : '') + '</label>';
        }).join('');
        count();
      };
      const setMenu = (on) => { items.filter((x) => x.menu === open && pickable(x)).forEach((x) => { if (on) chosen.add(x.key); else chosen.delete(x.key); }); drawMenu(); };
      w.shade.addEventListener('click', (e) => {
        const m = e.target.closest('[data-m]');
        if (m) { open = Number(m.getAttribute('data-m')); drawMenu(); return; }
        if (e.target.closest('[data-allm]')) setMenu(true); else if (e.target.closest('[data-nonem]')) setMenu(false);
      });
      w.shade.addEventListener('change', (e) => {
        const k = e.target.getAttribute && e.target.getAttribute('data-key');
        if (!k) return;
        if (e.target.checked) chosen.add(k); else chosen.delete(k);
        count();
      });
      w.q('[data-ok]').onclick = () => {
        if (my.busy) return;
        const keys = all.filter((x) => chosen.has(x.key)).map((x) => x.key);
        if (!keys.length) { w.q('.sa-err').textContent = 'علّم بند واحد على الأقل (أو احذف المستخدم)'; return; }
        my.busy = true;
        rpc('save_user_menus', { p_id: r.id, p_menus: keys.length === all.length ? null : keys }).then((list) => {
          my.busy = false;
          if (st !== my) return;
          my.list = list; close(w); draw(r.id);
          say('قوايم «' + r.username + '» اتحفظت: هيدخل تاني ويلاقيها', 'ag-ok');
        }).catch((e) => { my.busy = false; w.q('.sa-err').textContent = e.message; });
      };
      // الأسهم يمين وشمال بين القوايم زي الشريط (الشمال = اللي بعدها)
      w.key = (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return false;
        open = (open + (e.key === 'ArrowLeft' ? 1 : MENUS.length - 1)) % MENUS.length;
        drawMenu();
        const first = w.q('.fl-drop input:not([disabled])');
        if (first) first.focus();
        return true;
      };
      drawMenu();
      w.q('[data-m="0"]').focus();
    };

    // تقرير الدخول والخروج: الفترة والمستخدم، والنتيجة في جدول التقارير
    const report = () => {
      say('');
      const to = today(), from = new Date(Date.now() - 30 * 864e5);
      const p2 = (x) => (x < 10 ? '0' : '') + x;
      const w = popup('تقرير الدخول والخروج',
        '<div class="fl-row"><label class="sa-f"><span>من</span><input data-f="from" type="date" value="' + from.getFullYear() + '-' + p2(from.getMonth() + 1) + '-' + p2(from.getDate()) + '"></label>' +
        '<label class="sa-f"><span>الى</span><input data-f="to" type="date" value="' + to + '"></label></div>' +
        '<label class="sa-f"><span>المستخدم</span><select data-f="user"><option value="">كل المستخدمين</option>' +
          (my.list || []).map((x) => '<option value="' + esc(x.id) + '">' + esc(x.username + ' · ' + x.name) + '</option>').join('') + '</select></label>' +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>عرض</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      const f = (k) => w.q('[data-f="' + k + '"]');
      const show = () => {
        if (my.busy) return;
        const a = f('from').value, b = f('to').value;
        if (!a || !b || a > b) { w.q('.sa-err').textContent = 'الفترة مش مظبوطة'; return; }
        my.busy = true;
        rpc('login_report', { p: { from: a, to: b, user: f('user').value || null } }).then((rows) => {
          my.busy = false;
          if (st !== my) return;
          window.AgzaGrid(u, { title: 'تقرير الدخول والخروج', sub: 'من ' + a + ' الى ' + b + (f('user').value ? ' · ' + f('user').selectedOptions[0].textContent : ''),
            // أعمدة فارما فلاي: تاريخ الدخول، وقت الدخول، تاريخ الخروج، وقت الخروج، الكمبيوتر المستخدم
            rows: (rows || []).map((x) => {
              const i = u.when(x.at_in).split(' '), o = x.at_out ? u.when(x.at_out).split(' ') : ['—', ''];
              return { no: x.no, username: x.username, name: x.name, in_day: i[0], in_time: i[1] || '', out_day: o[0], out_time: o[1] || '', machine: x.machine || '' };
            }),
            cols: [{ k: 'no', h: 'ID' }, { k: 'username', h: 'اسم الدخول' }, { k: 'name', h: 'الاسم' }, { k: 'in_day', h: 'تاريخ الدخول' }, { k: 'in_time', h: 'وقت الدخول' },
              { k: 'out_day', h: 'تاريخ الخروج' }, { k: 'out_time', h: 'وقت الخروج' }, { k: 'machine', h: 'الكمبيوتر المستخدم' }],
            back: () => users(u) });
        }).catch((e) => { my.busy = false; w.q('.sa-err').textContent = e.message; });
      };
      w.q('[data-ok]').onclick = show;
      w.key = (e) => (e.key === 'Enter' && e.target.tagName !== 'BUTTON' ? (show(), true) : false);
      w.q('[data-ok]').focus();
    };

    my.home = () => { const x = $q('.fl-list'); if (x && !my.pops.length) x.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') u.closeWindow(); else if (a === 'add') write(null); else if (a === 'edit') { if (here()) write(here()); }
        else if (a === 'del') remove(); else if (a === 'menus') menus(); else if (a === 'log') report();
        return;
      }
      const tr = e.target.closest('.fl-list tr[data-k]');
      if (tr) { my.sel = Number(tr.getAttribute('data-k')); say(''); draw(); if (e.detail > 1 && !$q('[data-act="edit"]').disabled) write(here()); }
    };
    my.keys = (e) => {
      if (moveSel(e, (my.list || []).length, draw)) return true;
      if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button')) && here() && !$q('[data-act="edit"]').disabled) { write(here()); return true; }
      if (e.key === 'Delete' && here()) { remove(); return true; }
      return false;
    };
    draw();
    my.home();
    load(my, 'user_list', {}, (list) => { my.list = list || []; const i = my.list.findIndex((r) => r.me); if (i >= 0) my.sel = i; draw(); });
    // «أقل عدد حروف لكلمة السر» من «اعدادات فلاى» (الدفتر بيتأكد برضه)
    rpc('settings_get').then((s) => { if (s && s.password_min) my.pwMin = Number(s.password_min); }).catch(() => {});
  }

  // ------------------------------------------------------------------ أنواع الوظائف
  function jobtypes(u) {
    const my = openScreen(u, 'jobtypes', 'أنواع الوظائف',
      '<div class="fl fl-jobs"><div class="sa-list fl-list tl-list" tabindex="0"><table><thead><tr><th class="sc-id">ID</th><th>اسم الموظيفة</th></tr></thead><tbody></tbody></table></div>' +
      '<div class="tl-acts">' + btn('add', 'اضافة') + btn('edit', 'تعديل') + btn('del', 'حذف') + btn('exit', 'خروج', 'it-soft tl-gap') + '</div></div>');
    if (!my) return;
    const here = () => (my.list || [])[my.sel] || null;
    const draw = (keepId) => {
      const body = $q('.fl-list tbody');
      if (!body) return;
      const list = my.list || [];
      if (keepId != null) { const i = list.findIndex((r) => r.id === keepId); if (i >= 0) my.sel = i; }
      my.sel = clamp(my.sel, 0, Math.max(0, list.length - 1));
      // عمودين زي فارما فلاي (ID | اسم الموظيفة)؛ عدد الموظفين على الوظيفة في التلميح
      body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '"' + (i === my.sel ? ' class="on"' : '') + (r.used ? ' title="' + esc(u.num(r.used) + ' موظف') + '"' : '') +
        '><td dir="ltr" class="sc-id">' + esc(r.no) + '</td><td dir="auto">' + esc(r.name) + '</td></tr>').join('') ||
        '<tr><td colspan="2" class="sc-empty">' + (my.list ? 'مفيش وظايف' : 'بجيب الوظايف…') + '</td></tr>';
      setOff('edit', !here());
      setOff('del', !here());
      showSel();
    };
    const write = (row) => {
      say('');
      const w = popup(row ? 'تعديل الوظيفة' : 'اضافة وظيفة', '<div class="mic-row"><label class="sa-f"><span>الوظيفة</span><input data-box type="text" dir="auto" autocomplete="off" maxlength="60" value="' +
        val(row && row.name) + '"></label>' + M.mic('.sa-pop input[data-box]', 'قول اسم الوظيفة') + '</div><p class="sa-err ag-err" role="alert"></p>' +
        '<div class="sa-acts"><button type="button" class="it-btn" data-ok>OK</button><button type="button" class="it-btn it-soft" data-close>Cancel</button></div>');
      const box = w.q('[data-box]');
      const ok = () => {
        if (my.busy) return;
        if (!box.value.trim()) { w.q('.sa-err').textContent = 'اكتب اسم الوظيفة'; box.focus(); return; }
        my.busy = true;
        rpc('job_save', { p_id: row ? row.id : null, p_name: box.value }).then((r) => {
          my.busy = false;
          if (st !== my) return;
          my.list = r.list; close(w); draw(r.id); say('اتحفظت', 'ag-ok');
        }).catch((e) => { my.busy = false; w.q('.sa-err').textContent = e.message; });
      };
      w.q('[data-ok]').onclick = ok;
      w.key = (e) => (e.key === 'Enter' && e.target === box ? (ok(), true) : false);
      box.focus(); box.select();
    };
    const remove = () => {
      const r = here();
      if (r) ask('حذف الوظيفة «' + r.name + '»؟', () => load(my, 'job_delete', { p_id: r.id }, (list) => { my.list = list; draw(); say('اتحذفت', 'ag-ok'); }));
    };
    my.home = () => { const x = $q('.fl-list'); if (x && !my.pops.length) x.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') u.closeWindow(); else if (a === 'add') write(null); else if (a === 'edit') { if (here()) write(here()); } else if (a === 'del') remove();
        return;
      }
      const tr = e.target.closest('.fl-list tr[data-k]');
      if (tr) { my.sel = Number(tr.getAttribute('data-k')); say(''); draw(); if (e.detail > 1) write(here()); }
    };
    my.keys = (e) => {
      if (moveSel(e, (my.list || []).length, draw)) return true;
      if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button')) && here()) { write(here()); return true; }
      if (e.key === 'Delete' && here()) { remove(); return true; }
      return false;
    };
    draw();
    my.home();
    load(my, 'job_list', {}, (list) => { my.list = list || []; draw(); });
  }

  // ------------------------------------------------------------------ كروت الموظفين / كروت مندوبين التوصيل
  function staffCards(u, kind) {
    const emp = kind === 'employee';
    const my = openScreen(u, emp ? 'employees' : 'delivery', emp ? 'كروت الموظفين' : 'كروت مندوبين توصيل الطلبات',
      '<div class="fl sc fl-emps"><div class="sc-body"><div class="sc-side">' + btn('add', 'اضافة') + btn('edit', 'تعديل') + btn('del', 'حذف') +
        btn('sales', 'متابعة المبيعات') + btn('exit', 'خروج', 'it-soft') + '</div>' +
      '<div class="sc-main"><div class="mic-row"><label class="sa-f"><span>اكتب جزء من الأسم المراد البحث عنه</span><input id="flFind" type="search" dir="auto" autocomplete="off"></label>' +
        M.mic('#flFind', emp ? 'قول اسم الموظف' : 'قول اسم المندوب') + '</div>' +
        '<div class="sa-list sc-list fl-list"><table><thead><tr><th class="sc-id">ID</th><th>' + (emp ? 'اسم الموظف' : 'اسم المندوب') + '</th></tr></thead><tbody></tbody></table></div>' +
        '<div class="cd-tabs" role="tablist"><button type="button" role="tab" data-tab="on" class="on">الحالية</button><button type="button" role="tab" data-tab="off">المحذوفة</button><output class="fl-count"></output></div>' +
      '</div></div></div>');
    if (!my) return;
    my.tab = 'on';
    my.jobs = [];
    const jobName = (id) => (my.jobs.filter((j) => j.id === id)[0] || {}).name || '';
    const rows = () => {
      const on = my.tab === 'on', list = (my.list || []).filter((r) => r.active === on);
      const q = (($q('#flFind') || {}).value || '').trim();
      if (!q) return list;
      const f = fold(ascii(q));
      const hit = list.filter((r) => fold([r.name, r.no, jobName(r.job_id), r.phone].join(' ')).indexOf(f) >= 0);
      return hit.length ? hit : M.soundNames(q, list, (r) => r.name);
    };
    const here = () => rows()[my.sel] || null;
    const draw = (keepId) => {
      const body = $q('.fl-list tbody');
      if (!body) return;
      const list = rows();
      if (keepId != null) { const i = list.findIndex((r) => r.id === keepId); if (i >= 0) my.sel = i; }
      my.sel = clamp(my.sel, 0, Math.max(0, list.length - 1));
      const now = new Date();
      body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '"' + (i === my.sel ? ' class="on"' : '') + '><td dir="ltr" class="sc-id">' + esc(r.no) + '</td><td><span dir="auto">' + esc(r.name) + '</span>' +
        // المندوب: «في الخدمة» دلوقتي (من وقت بدايته وساعاته وعطلاته) + مواعيده
        (!emp && r.active && onDuty(r, now) ? '<em class="fl-duty">في الخدمة</em>' : '') +
        (emp ? (jobName(r.job_id) || r.phone ? '<small dir="auto">' + esc([jobName(r.job_id), r.phone].filter(Boolean).join(' · ')) + '</small>' : '')
          : (boyHours(r) || r.phone ? '<small dir="auto">' + esc([boyHours(r), r.phone].filter(Boolean).join(' · ')) + '</small>' : '')) + '</td></tr>').join('') ||
        '<tr><td colspan="2" class="sc-empty">' + (!my.list ? 'بجيب الكروت…' : my.tab === 'on' ? 'مفيش كروت' : 'مفيش كروت محذوفة') + '</td></tr>';
      $q('.fl-count').textContent = my.list ? u.num(list.length) + (emp ? ' موظف' : ' مندوب') : '';
      $q('[data-act="del"]').textContent = my.tab === 'on' ? 'حذف' : 'استرجاع';
      setOff('edit', !list.length);
      setOff('del', !list.length);
      $q('.fl-emps').querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.getAttribute('data-tab') === my.tab));
      showSel();
    };
    const take = (r) => { my.jobs = r.jobs || []; my.list = r.rows || []; };

    // كارت المندوب زي فارما فلاي «مندوب توصيل طلبات» (DeliveryBoyData): الاسم، وقت بداية العمل (09:00)، عدد ساعات العمل، وايام العطلات بعلامات
    // على الأيام. لمستنا: أرقام تليفونه (عشان تكلمه وهو في الطريق). الخانات اللي مش في كارته (لو اتنقلت من فارما فلاي) بتفضل زي ما هي
    const boyCard = (row) => {
      say('');
      const c = row || {};
      const off = offDays(c.weekly_off);
      const odd = c.weekly_off && !off.length ? c.weekly_off : '';
      const w = popup('مندوب توصيل طلبات',
        '<div class="mic-row"><label class="sa-f"><span>اسم مندوب توصيل الطلبات</span><input data-f="name" type="text" dir="auto" autocomplete="off" maxlength="120" value="' + val(c.name) + '"></label>' +
          M.mic('.sa-pop input[data-f="name"]', 'قول الاسم') + '</div>' +
        '<div class="fl-boy"><div class="fl-boyl">' +
          '<label class="sa-f"><span>وقت بداية العمل</span><input data-f="start_time" type="time" value="' + (c.start_time ? String(c.start_time).slice(0, 5) : row ? '' : '09:00') + '"></label>' +
          '<label class="sa-f"><span>عدد ساعات العمل</span><input data-f="work_hours" type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="' + val(c.work_hours) + '"></label>' +
          '<div class="sa-f fl-tels"><span>ارقام التليفون</span><div class="fl-telrow"><input data-tel type="text" inputmode="tel" dir="ltr" maxlength="40" autocomplete="off">' +
            '<button type="button" class="it-btn it-soft" data-tel-add>اضافة</button><button type="button" class="it-btn it-soft" data-tel-del>حذف</button></div>' +
            '<select data-tels size="3" dir="ltr">' + (c.phones && c.phones.length ? c.phones : c.phone ? [c.phone] : []).map((t) => '<option>' + esc(t) + '</option>').join('') + '</select></div></div>' +
        '<div class="sa-f fl-off"><span>ايام العطلات</span><table class="fl-days"><thead><tr><th></th><th>اليوم</th></tr></thead><tbody>' +
          DAYS.map((d, i) => '<tr><td><input type="checkbox" data-day="' + i + '"' + (off.indexOf(i) >= 0 ? ' checked' : '') + ' aria-label="' + d[1] + '"></td><td>' + d[1] + '</td></tr>').join('') + '</tbody></table>' +
          (odd ? '<small class="ag-muted">مكتوبة في فارما فلاي: <bdi>' + esc(odd) + '</bdi></small>' : '') + '</div></div>' +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-save>حفظ <kbd>F10</kbd></button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
      const f = (k) => w.q('[data-f="' + k + '"]');
      const tels = w.q('[data-tels]'), tel = w.q('[data-tel]');
      const read = () => {
        const out = Object.assign({}, c, { kind: kind, id: row ? row.id : null });
        delete out.active;
        out.name = f('name').value.trim();
        out.start_time = f('start_time').value;
        out.work_hours = ascii(f('work_hours').value).trim();
        const days = [...w.shade.querySelectorAll('[data-day]')].filter((x) => x.checked).map((x) => DAYS[Number(x.getAttribute('data-day'))][0]);
        out.weekly_off = days.length ? days.join('،') : odd;
        out.phones = [...tels.options].map((o) => o.value);
        return out;
      };
      const first = JSON.stringify(read());
      const err = (t, el) => { w.q('.sa-err').textContent = t; if (el) el.focus(); };
      const save = () => {
        if (my.busy) return;
        const p = read();
        if (p.name.length < 2) { err('اكتب اسم المندوب', f('name')); return; }
        if (p.work_hours !== '' && !(Number(p.work_hours) >= 0 && Number(p.work_hours) <= 24)) { err('ساعات العمل من 0 لـ 24', f('work_hours')); return; }
        if (w.shade.querySelectorAll('[data-day]:checked').length === 7) { err('كل الأيام عطلة؟ شيل يوم على الأقل', w.q('[data-day]')); return; }
        my.busy = true;
        rpc('emp_save', { p: p }).then((r) => {
          my.busy = false;
          if (st !== my) return;
          take(r.list);
          if (!row) { my.tab = 'on'; const q = $q('#flFind'); if (q) q.value = ''; }
          w.exit = null; close(w); draw(r.id); say('«' + p.name + '» اتحفظ' + (r.warn ? '. تنبيه: ' + r.warn : ''), 'ag-ok');
        }).catch((e) => { my.busy = false; err(e.message); });
      };
      w.exit = () => {
        if (JSON.stringify(read()) === first) { close(w); return; }
        ask('تقفل الكارت من غير ما تحفظ اللي غيّرته؟', () => close(w));
      };
      const telAdd = () => {
        const t = ascii(tel.value).trim();
        if (!t) { tel.focus(); return; }
        if ([...tels.options].some((o) => o.value === t)) { err('الرقم ده موجود في القايمة', tel); return; }
        if (tels.options.length >= 10) { err('عشر أرقام تليفون بالكتير', tel); return; }
        const o = document.createElement('option'); o.textContent = t; tels.appendChild(o);
        tel.value = ''; err(''); tel.focus();
      };
      const telDel = () => {
        const i = tels.selectedIndex >= 0 ? tels.selectedIndex : tels.options.length - 1;
        if (i < 0) return;
        tels.remove(i);
        tels.selectedIndex = Math.min(i, tels.options.length - 1);
      };
      w.shade.addEventListener('click', (e) => {
        if (e.target.closest('[data-save]')) save();
        else if (e.target.closest('[data-tel-add]')) telAdd(); else if (e.target.closest('[data-tel-del]')) telDel();
      });
      w.shade.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches('input[inputmode="decimal"]')) e.target.select(); });
      w.key = (e) => {
        if (e.key === 'F10') { save(); return true; }
        if (e.key === 'Enter' && e.target === tel) { telAdd(); return true; }
        if (e.key === 'Delete' && e.target === tels) { telDel(); return true; }
        return false;
      };
      f('name').focus();
    };
    // الكارت: الاسم فوق، وتحته «بيانات التوظيف F3» و«بيانات اخرى F4»
    const card = (row) => {
      if (!emp) { boyCard(row); return; }
      say('');
      const c = row || {};
      const box = (label, k, attr) => '<label class="sa-f"><span>' + label + '</span><input data-f="' + k + '" autocomplete="off" ' + (attr || 'type="text" dir="auto"') + ' value="' + val(c[k]) + '"></label>';
      const area = (label, k, max) => '<div class="mic-row"><label class="sa-f"><span>' + label + '</span><textarea data-f="' + k + '" rows="2" dir="auto" maxlength="' + max + '">' + val(c[k]) + '</textarea></label>' +
        M.dictate('.sa-pop textarea[data-f="' + k + '"]', 'قول ' + label) + '</div>';
      const w = popup(emp ? (row ? 'بيانات موظف' : 'موظف جديد') : (row ? 'بيانات مندوب توصيل' : 'مندوب توصيل جديد'),
        '<div class="mic-row"><label class="sa-f"><span>' + (emp ? 'اسم الموظف' : 'اسم المندوب') + '</span><input data-f="name" type="text" dir="auto" autocomplete="off" maxlength="120" value="' + val(c.name) + '"></label>' +
          M.mic('.sa-pop input[data-f="name"]', 'قول الاسم') + '</div>' +
        '<div class="cd-tabs fl-ctabs" role="tablist"><button type="button" role="tab" data-ct="job" class="on">بيانات التوظيف <kbd>F3</kbd></button><button type="button" role="tab" data-ct="more">بيانات اخرى <kbd>F4</kbd></button></div>' +
        '<div class="fl-pane" data-pane="job"><div class="fl-row">' + box('تاريخ الالتحاق', 'joined_on', 'type="date"') + box('الراتب الأساسى', 'salary', 'type="text" inputmode="decimal" dir="ltr"') + '</div>' +
          '<label class="sa-f"><span>الوظيفة</span><select data-f="job_id"><option value="">—</option>' + my.jobs.map((j) => '<option value="' + j.id + '"' + (j.id === c.job_id ? ' selected' : '') + '>' + esc(j.name) + '</option>').join('') + '</select></label>' +
          '<div class="fl-row">' + box('رقم تحقيق الشخصية', 'id_card', 'type="text" inputmode="numeric" dir="ltr" maxlength="30"') + box('رقم التأمينات', 'insurance_no', 'type="text" dir="ltr" maxlength="30"') + '</div></div>' +
        // زي فارما فلاي «بيانات موظفين»: «متزوج / متزوجة» مربع، «المدينة»، «ارقام التليفون» قايمة باضافة وحذف، «رقم التعريف الشخصى» مستخبي
        '<div class="fl-pane" data-pane="more" hidden><div class="fl-row">' + box('تاريخ الميلاد', 'birth_date', 'type="date"') + box('الجنسية', 'nationality', 'type="text" dir="auto" maxlength="40"') +
            '<label class="fl-check fl-married"><input data-f="married" type="checkbox"' + (c.married === true ? ' checked' : '') + '> <span>متزوج / متزوجة</span></label></div>' +
          '<div class="fl-row">' + box('المدينة', 'city', 'type="text" dir="auto" maxlength="80"') +
            box('رقم التعريف الشخصى', 'pin', 'type="text" class="fl-pin" inputmode="numeric" dir="ltr" maxlength="12"') + '</div>' +
          area('العنوان', 'address', 300) +
          '<div class="fl-row"><div class="sa-f fl-tels"><span>ارقام التليفون</span><div class="fl-telrow"><input data-tel type="text" inputmode="tel" dir="ltr" maxlength="40" autocomplete="off">' +
              '<button type="button" class="it-btn it-soft" data-tel-add>اضافة</button><button type="button" class="it-btn it-soft" data-tel-del>حذف</button></div>' +
              '<select data-tels size="3" dir="ltr">' + (c.phones && c.phones.length ? c.phones : c.phone ? [c.phone] : []).map((t) => '<option>' + esc(t) + '</option>').join('') + '</select></div>' +
            box('البريد الالكترونى', 'email', 'type="email" dir="ltr" maxlength="120"') + '</div>' +
          '<div class="fl-row">' + box('ميعاد الحضور', 'start_time', 'type="time"') + box('عدد ساعات العمل', 'work_hours', 'type="text" inputmode="decimal" dir="ltr"') +
            box('الأجازة الأسبوعية', 'weekly_off', 'type="text" dir="auto" maxlength="40"') + '</div>' +
          box('تاريخ ترك العمل', 'left_on', 'type="date"') + area('ملاحظات', 'notes', 500) + '</div>' +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-save>حفظ <kbd>F10</kbd></button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
      const f = (k) => w.q('[data-f="' + k + '"]');
      if (c.start_time) f('start_time').value = String(c.start_time).slice(0, 5);
      const pane = (k) => {
        w.shade.querySelectorAll('[data-ct]').forEach((b) => b.classList.toggle('on', b.getAttribute('data-ct') === k));
        w.shade.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.getAttribute('data-pane') !== k; });
        const first = w.q('[data-pane="' + k + '"] input, [data-pane="' + k + '"] select');
        if (first) first.focus();
      };
      const read = () => {
        const out = { kind: kind, id: row ? row.id : null };
        w.shade.querySelectorAll('[data-f]').forEach((x) => { out[x.getAttribute('data-f')] = x.value.trim(); });
        out.married = f('married').checked;
        out.phones = [...w.q('[data-tels]').options].map((o) => o.value);
        out.pin = ascii(out.pin);
        out.job_id = out.job_id ? Number(out.job_id) : null;
        out.salary = ascii(out.salary).replace(/,/g, '');
        out.work_hours = ascii(out.work_hours);
        return out;
      };
      const first = JSON.stringify(read());
      const err = (t, el) => { w.q('.sa-err').textContent = t; if (el) el.focus(); };
      const save = () => {
        if (my.busy) return;
        const p = read();
        if (p.name.length < 2) { pane('job'); err('اكتب الاسم', f('name')); return; }
        if (p.salary !== '' && !(Number(p.salary) >= 0)) { pane('job'); err('الراتب رقم', f('salary')); return; }
        if (p.work_hours !== '' && !(Number(p.work_hours) >= 0 && Number(p.work_hours) <= 24)) { pane('more'); err('ساعات العمل من 0 لـ 24', f('work_hours')); return; }
        if (p.pin !== '' && !/^\d{1,12}$/.test(p.pin)) { pane('more'); err('رقم التعريف الشخصى أرقام بس (لحد 12 رقم)', f('pin')); return; }
        my.busy = true;
        rpc('emp_save', { p: Object.assign({}, p, { salary: p.salary === '' ? null : p.salary }) }).then((r) => {
          my.busy = false;
          if (st !== my) return;
          take(r.list);
          if (!row) { my.tab = 'on'; const q = $q('#flFind'); if (q) q.value = ''; }
          w.exit = null; close(w); draw(r.id); say('«' + p.name + '» اتحفظ' + (r.warn ? '. تنبيه: ' + r.warn : ''), 'ag-ok');
        }).catch((e) => { my.busy = false; err(e.message); });
      };
      // خروج والكارت اتغيّر: يسأل الأول
      w.exit = () => {
        if (JSON.stringify(read()) === first) { close(w); return; }
        ask('تقفل الكارت من غير ما تحفظ اللي غيّرته؟', () => close(w));
      };
      // «ارقام التليفون»: اضافة (أو Enter في الخانة) وحذف المختار
      const tels = w.q('[data-tels]'), tel = w.q('[data-tel]');
      const telAdd = () => {
        const t = ascii(tel.value).trim();
        if (!t) { tel.focus(); return; }
        if ([...tels.options].some((o) => o.value === t)) { err('الرقم ده موجود في القايمة', tel); return; }
        if (tels.options.length >= 10) { err('عشر أرقام تليفون بالكتير', tel); return; }
        const o = document.createElement('option'); o.textContent = t; tels.appendChild(o);
        tel.value = ''; err(''); tel.focus();
      };
      const telDel = () => {
        const i = tels.selectedIndex >= 0 ? tels.selectedIndex : tels.options.length - 1;
        if (i < 0) return;
        tels.remove(i);
        tels.selectedIndex = Math.min(i, tels.options.length - 1);
      };
      w.shade.addEventListener('click', (e) => {
        const t = e.target.closest('[data-ct]');
        if (t) pane(t.getAttribute('data-ct')); else if (e.target.closest('[data-save]')) save();
        else if (e.target.closest('[data-tel-add]')) telAdd(); else if (e.target.closest('[data-tel-del]')) telDel();
      });
      w.shade.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches('input[inputmode="decimal"]')) e.target.select(); });
      w.key = (e) => {
        if (e.key === 'F3') { pane('job'); return true; }
        if (e.key === 'F4') { pane('more'); return true; }
        if (e.key === 'F10') { save(); return true; }
        if (e.key === 'Enter' && e.target === tel) { telAdd(); return true; }
        if (e.key === 'Delete' && e.target === tels) { telDel(); return true; }
        return false;
      };
      f('name').focus();
    };
    const remove = () => {
      const r = here();
      if (!r) return;
      if (my.tab === 'off') { load(my, 'emp_delete', { p_id: r.id, p_active: true }, (x) => { take(x); draw(); say('«' + r.name + '» رجع للحالية', 'ag-ok'); }); return; }
      ask('حذف «' + r.name + '»؟ هيروح للمحذوفة وتقدر ترجّعه.', () => load(my, 'emp_delete', { p_id: r.id, p_active: false }, (x) => { take(x); draw(); say('«' + r.name + '» راح للمحذوفة', 'ag-ok'); }));
    };
    my.home = () => { const q = $q('#flFind'); if (q && !my.pops.length) q.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') u.closeWindow(); else if (a === 'add') card(null); else if (a === 'edit') { if (here()) card(here()); } else if (a === 'del') remove();
        // المندوب: «متابعة المبيعات» على فواتير التوصيل اللي خرجت معاه، والموظف: الفواتير اللي اتحفظت برقم التعريف بتاعه (زي فارما فلاي)
        else if (a === 'sales' && here() && window.AgzaScreens.salesfollow) u.open('salesfollow', emp ? { emp: { id: here().id, name: here().name } } : { boy: { id: here().id, name: here().name } });
        else if (a === 'sales') say(emp ? 'اختار الموظف الأول' : 'اختار المندوب الأول');
        return;
      }
      const t = e.target.closest('[data-tab]');
      if (t) { my.tab = t.getAttribute('data-tab'); my.sel = 0; say(''); draw(); my.home(); return; }
      const tr = e.target.closest('.fl-list tr[data-k]');
      if (tr) { my.sel = Number(tr.getAttribute('data-k')); say(''); draw(); if (e.detail > 1) card(here()); }
    };
    my.keys = (e) => {
      if (moveSel(e, rows().length, draw)) return true;
      if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button')) && here()) { card(here()); return true; }
      return false;
    };
    $q('#flFind').addEventListener('input', () => { my.sel = 0; say(''); draw(); });
    draw();
    my.home();
    load(my, 'emp_list', { p_kind: kind }, (r) => { take(r); draw(); });
  }

  // ------------------------------------------------------------------ اعدادات فلاى
  const HOURS = (h) => (h === 0 ? '12 بالليل' : h < 12 ? h + ' الصبح' : '12 الضهر');
  // «نهاية الشغل»: الساعة من نص ليل يوم الصيدلية (26 = 2 الصبح اليوم اللي بعده)
  const CLOCK = (h) => { const c = h % 24; return (c === 0 ? '12 بالليل' : c < 12 ? c + ' الصبح' : c === 12 ? '12 الضهر' : c < 18 ? (c - 12) + ' العصر' : (c - 12) + ' بالليل') + (h >= 24 ? ' (اليوم اللي بعده)' : ''); };
  const endOpts = (start, end) => '<option value="">24 ساعة: لحد ' + HOURS(start) + ' (اليوم اللي بعده)</option>' +
    Array.from({ length: 23 }, (x, i) => start + 1 + i).map((h) => '<option value="' + h + '"' + (h === end ? ' selected' : '') + '>' + CLOCK(h) + '</option>').join('');
  // «خيارات اللغة»: البلد والعملة (labels.js وcash.js بيقروا AgzaCurrency)
  const CURRENCIES = [['EGP', 'مصر: جنيه / قرش'], ['SAR', 'السعودية: ريال / هللة'], ['AED', 'الإمارات: درهم / فلس']];
  const EVERY = [0, 1, 2, 3, 4, 6, 8, 12, 24];
  function backupState(s) {
    const p = s.backup_pending, d = s.backup_last;
    const t = (x) => '<bdi dir="ltr">' + esc(ui.when(x)) + '</bdi>';
    return (p ? '<p class="ag-wait">' + (p.state === 'شغال' ? 'النسخة شغالة دلوقتي… (دقيقة أو اتنين)' : 'اتطلبت ' + t(p.asked_at) + ': هتبدأ في خلال دقيقتين') + '</p>' : '') +
      (d ? '<p class="' + (/^فشل/.test(d.result || '') ? 'ag-err' : 'ag-ok') + '">آخر نسخة (' + t(d.done_at) + '): ' + esc(d.result) + '</p>' : '<p class="ag-muted">لسه مفيش نسخة اتعملت من أجزا.</p>');
  }
  const DEV_CASHIER = 'agza.device.cashier';   // «كاشير منفصل» للجهاز ده (sales.js بيقراه)
  function devCashier() { try { return localStorage.getItem(DEV_CASHIER) === '1'; } catch (e) { return false; } }
  const noAsk = () => (window.AgzaNoAsk ? window.AgzaNoAsk.list() : []);
  function settings(u) {
    // الصفحات قايمة على الجنب بترتيب فارما فلاي: خيارات التشغيل، بيانات المنشأة، تابع، النسخ، الطباعة، اللغة (بتفتح على «بيانات المنشأة» زي الأول)
    const TABS = [['run', 'خيارات التشغيل'], ['main', 'بيانات المنشأة'], ['more', 'تابع بيانات المنشأة'], ['backup', 'خيارات النسخ الاحتياطية'], ['print', 'خيارات الطباعة'], ['lang', 'خيارات اللغة']];
    const my = openScreen(u, 'settings', 'اعدادات فلاى',
      '<div class="fl fl-settings"><div class="fl-sbody"><div class="cd-tabs fl-stabs" role="tablist" aria-orientation="vertical">' + TABS.map((t) => '<button type="button" role="tab" data-st="' + t[0] + '"' + (t[0] === 'main' ? ' class="on"' : '') + '>' + t[1] + '</button>').join('') + '</div>' +
      '<div class="fl-panes"><p class="sc-empty">بجيب الإعدادات…</p></div></div>' +
      '<div class="tl-acts">' + btn('save', 'حفظ و خروج <kbd>F10</kbd>') + btn('exit', 'خروج', 'it-soft tl-gap') + '</div></div>');
    if (!my) return;
    my.pane = 'main';
    const box = (label, k, attr) => '<label class="sa-f"><span>' + label + '</span><input data-f="' + k + '" autocomplete="off" ' + (attr || 'type="text" dir="auto"') + ' value="' + val(my.s[k]) + '"' + (my.s.can_edit ? '' : ' disabled') + '></label>';
    const off = () => (my.s.can_edit ? '' : ' disabled');
    // «فتح درج النقدية» و«منفذ الدرج» (OpenCashDrawer / CashDrawerPort في فارما فلاي): للجهاز ده زي «كاشير منفصل»، والبرنامج الصغير drawer.ps1 بيبعت للدرج
    const drawerPane = () => {
      const D = window.AgzaDrawer;
      if (!D) return '';
      const c = D.conf(), list = D.PORTS.slice();
      if (!list.some((x) => x[0] === c.port)) list.push([c.port, c.port.toUpperCase()]);
      return '<p class="tl-sub">درج النقدية (الجهاز ده)</p>' +
        '<label class="fl-check"><input type="checkbox" data-dev="drawer"' + (c.on ? ' checked' : '') + off() + '> فتح درج النقدية بعد البيعة النقدية والمرتجع النقدي وجرد الخزينة وتحصيل الكاشير</label>' +
        '<div class="fl-row"><label class="sa-f"><span>منفذ الدرج</span><select data-dev="dport"' + off() + '>' +
          list.map((x) => '<option value="' + x[0] + '"' + (x[0] === c.port ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select></label>' +
        '<label class="sa-f" data-dprinter' + (c.port === 'printer' ? '' : ' hidden') + '><span>طابعة الإيصالات</span><select data-dev="dprinter"' + off() + '><option value="">الطابعة الافتراضية للجهاز</option>' +
          (c.printer ? '<option value="' + val(c.printer) + '" selected>' + esc(c.printer) + '</option>' : '') + '</select></label></div>' +
        '<div class="fl-row fl-noask"><p class="ag-muted" data-dstate>بشوف برنامج الدرج على الجهاز…</p>' +
          '<button type="button" class="it-btn it-soft" data-act="dtest"' + off() + '>تجربة فتح الدرج</button></div>' +
        '<p class="ag-muted">الدرج المتوصل بطابعة الإيصالات: الإشارة بتروح للطابعة اللي تختارها. المتوصل بمنفذ: اختار المنفذ. البيعة بالكارت أو المحفظة من غير فكة، والآجل من غير مقدم، و«نقدية» للكاشير مابيفتحوش الدرج. ' +
          'لو الدرج مافتحش، البيعة بتفضل محفوظة والشاشة بتقول «' + D.MSG + '». الإعداد للجهاز ده بس.</p>';
    };
    // «الوان النوافذ» و«شفافية النوافذ» و«بالامكان فتح اكثر من نسخة من البرنامج» و«اظهار اعلانات فلاى» (Settings SkinsCombo / txtTransparency /
    // chkAdEnabled في فارما فلاي): للجهاز ده (device.js)، والإعلانات عندنا «نصايح أجزا»
    const lookPane = () => {
      const V = window.AgzaDevice;
      if (!V) return '';
      const c = V.conf();
      const opts = (list, cur) => list.map((s) => '<option value="' + s[0] + '"' + (s[0] === cur ? ' selected' : '') + '>' + esc(s[1]) + '</option>').join('');
      // الشكل واللون بيتجربوا على طول (device.js)، وبيتحفظوا مع «حفظ و خروج»؛ الخروج من غير حفظ بيرجّع اللي كان. تصميمين: كلاسيك وعصري (2026-12-22)
      return '<p class="tl-sub">شكل البرنامج (الجهاز ده)</p><div class="fl-row">' +
        '<label class="sa-f"><span>تصميم البرنامج</span><select data-dev="design"' + off() + '>' + opts(V.DESIGNS, c.design) + '</select></label>' +
        '<label class="sa-f fl-mode"' + (c.design === 'modern' ? '' : ' hidden') + '><span>الإضاءة</span><select data-dev="mode"' + off() + '>' + opts(V.MODES, c.mode) + '</select></label></div><div class="fl-row">' +
        '<label class="sa-f"><span>الوان النوافذ</span><select data-dev="color"' + off() + '>' + opts(V.COLORS, c.color) + '</select></label>' +
        '<label class="sa-f fl-own"' + (c.color === 'own' ? '' : ' hidden') + '><span>اللون</span><input type="color" data-dev="own" value="' + esc(c.own) + '"' + off() + '></label>' +
        '<label class="sa-f"><span>لمسة اللون</span><select data-dev="touch"' + off() + '>' + opts(V.TOUCHES, c.touch) + '</select></label></div>' +
        '<div class="fl-row"><label class="sa-f"><span>وضوح الكتابة</span><select data-dev="skin"' + off() + '>' + opts(V.SKINS, c.skin) + '</select></label>' +
        '<label class="sa-f"><span>شفافية النوافذ</span><select data-dev="opacity"' + off() + '>' +
          V.OPACITY.map((o) => '<option value="' + o + '"' + (o === c.opacity ? ' selected' : '') + '>' + (o ? o + '%' : 'من غير شفافية') + '</option>').join('') + '</select></label></div>' +
        '<div class="fl-row"><label class="sa-f"><span>حجم خط الجداول</span><select data-dev="font"' + off() + '>' + opts([[0, 'عادي'], [1, 'كبير'], [2, 'أكبر']], c.font) + '</select></label></div>' +
        '<label class="fl-check"><input type="checkbox" data-dev="bold"' + (c.bold ? ' checked' : '') + off() + '> خط الجداول عريض</label>' +
        '<label class="fl-check"><input type="checkbox" data-dev="zebra"' + (c.zebra ? ' checked' : '') + off() + '> لون سطر وسطر في الجداول</label>' +
        '<label class="fl-check"><input type="checkbox" data-dev="mute"' + (c.mute ? ' checked' : '') + off() + '> بيع صامت (من غير أصوات البيع)</label>' +
        '<label class="fl-check"><input type="checkbox" data-dev="multi"' + (c.multi ? ' checked' : '') + off() + '> بالامكان فتح اكثر من نسخة من البرنامج</label>' +
        '<label class="fl-check"><input type="checkbox" data-dev="tips"' + (c.tips ? ' checked' : '') + off() + '> اظهار نصايح أجزا في الشاشة الرئيسية (مكان «اظهار اعلانات فلاى»)</label>' +
        '<p class="ag-muted">التصميم واللون بيتغيروا قدامك أول ما تختار، وبيتحفظوا مع «حفظ و خروج». «عصري»: القوايم على اليمين والشاشات ثابتة، فاتح أو غامق أو ملوّن (البرنامج كله باللون اللي تختاره من «الوان النوافذ»)؛ «كلاسيك»: الشبابيك بتتسحب. «لون من اختيارك» بيفضل زي ما اخترته بالظبط، ولو فاتح زاهي الكتابة عليه بتبقى غامقة. ' +
          '«تباين عالي»: نفس اللون بكتابة أغمق وخطوط أوضح، للشاشة اللي عليها نور جامد. الشفافية لشباك أجزا كله، وبيعملها برنامج أجزا الصغير على الجهاز. ' +
          'لو «اكثر من نسخة» مش متعلّمة: الشباك التاني بيقول إن أجزا مفتوح وتختار تشتغل فين، فعمر ما يبقى فيه شباكين شغالين. النصايح مفاتيح وحاجات موجودة في أجزا، ودوسة عليها بتجيب اللي بعدها. الإعداد للجهاز ده بس.</p>';
    };
    const dconf = () => ({ on: true, port: ($q('[data-dev="dport"]') || {}).value || 'printer', printer: ($q('[data-dev="dprinter"]') || {}).value || '' });
    // البرنامج الصغير شغال؟ والمنافذ والطابعات اللي على الجهاز فعلًا
    const drawerState = () => {
      const D = window.AgzaDrawer;
      if (!D) return;
      D.ports().then((r) => {
        const el = $q('[data-dstate]');
        if (!el) return;
        if (!r || !r.ok) throw new Error('');
        el.textContent = 'برنامج الدرج شغال على الجهاز ده' + ((r.com || []).length ? ' · منافذ COM الموجودة: ' + r.com.join('، ') : ' · مفيش منافذ COM على الجهاز');
        const ps = $q('[data-dev="dprinter"]'), sp = $q('[data-dev="dport"]'), names = r.printers || [];
        if (ps) {
          const cur = ps.value;
          ps.innerHTML = '<option value="">الطابعة الافتراضية للجهاز' + (r.default ? ' (' + esc(r.default) + ')' : '') + '</option>' +
            names.map((n) => '<option value="' + val(n) + '"' + (n === cur ? ' selected' : '') + '>' + esc(n) + '</option>').join('') +
            (cur && names.indexOf(cur) < 0 ? '<option value="' + val(cur) + '" selected>' + esc(cur) + ' (مش موجودة على الجهاز)</option>' : '');
        }
        if (sp) (r.com || []).forEach((n) => { const v = String(n).toLowerCase(); if (/^com\d+$/.test(v) && !sp.querySelector('option[value="' + v + '"]')) sp.insertAdjacentHTML('beforeend', '<option value="' + v + '">' + esc(n) + '</option>'); });
      }).catch(() => { const el = $q('[data-dstate]'); if (el) { el.textContent = D.NOAPP; el.className = 'ag-wait'; } });
    };
    const draw = () => {
      const s = my.s, dirs = (s.backup_dirs || []).concat(['', '', '']).slice(0, 3);
      $q('.fl-panes').innerHTML =
        (s.can_edit ? '' : '<p class="ag-wait">التعديل هنا للمالك بس: انت شايفها بس.</p>') +
        '<div class="fl-pane" data-pane="main">' + box('اسم المنشأة (عربى)', 'pharmacy_name', 'type="text" dir="auto" maxlength="120"') + box('اسم المنشأة (انجليزى)', 'name_en', 'type="text" dir="ltr" maxlength="120"') +
          box('العنوان', 'address', 'type="text" dir="auto" maxlength="300"') + box('المدينة', 'city', 'type="text" dir="auto" maxlength="80"') +
          '<div class="fl-row">' + box('تليفون 1', 'tel', 'type="text" inputmode="tel" dir="ltr" maxlength="40"') + box('تليفون 2', 'tel2', 'type="text" inputmode="tel" dir="ltr" maxlength="40"') + '</div>' +
          // «mylogo.bmp» في فارما فلاي: اللوجو على رأس الفاتورة الكبيرة ومطالبة العميل
          '<div class="sa-f fl-logo"><span>لوجو الصيدلية (على الفاتورة الكبيرة)</span><div class="fl-logorow"><img data-logo-img alt="لوجو"' + (s.logo ? ' src="' + val(s.logo) + '"' : ' hidden') + '>' +
          '<input type="file" data-logo accept="image/png,image/jpeg,image/bmp,image/gif,image/webp"' + off() + '>' +
          '<button type="button" class="it-btn it-soft" data-act="nologo"' + (s.logo ? '' : ' hidden') + off() + '>مسح اللوجو</button></div></div></div>' +
        '<div class="fl-pane" data-pane="more" hidden><div class="fl-row"><label class="sa-f"><span>بداية الشغل</span><select data-f="day_starts_at"' + off() + '>' +
            Array.from({ length: 13 }, (x, h) => '<option value="' + h + '"' + (h === s.day_starts_at ? ' selected' : '') + '>' + HOURS(h) + '</option>').join('') + '</select></label>' +
          '<label class="sa-f"><span>نهاية الشغل</span><select data-f="day_ends_at" data-end' + off() + '>' + endOpts(s.day_starts_at, s.day_ends_at) + '</select></label></div>' +
          '<p class="ag-muted">يوم الصيدلية بيبدأ في «بداية الشغل»: البيعة بعد نص الليل وقبلها بتتحسب على اليوم اللي قبله في التقارير والتقفيلة. ' +
          'لو اخترت «نهاية الشغل»: بعدها أجزا بيعمل نسخة احتياطية لوحده مرة في اليوم.</p>' +
          box('اسم الكاشير', 'cashier_name', 'type="text" dir="auto" maxlength="40"') + '</div>' +
        '<div class="fl-pane" data-pane="backup" hidden><p class="tl-sub">أماكن النسخ (من مكان لـ 3، أول مكان هو الأساسى)</p>' +
          dirs.map((d, i) => '<label class="sa-f"><span>المكان ' + (i + 1) + '</span><input data-dir="' + i + '" type="text" dir="ltr" autocomplete="off" maxlength="200" placeholder="' + (i ? '' : 'D:\\AgzaBackups') + '" value="' + val(d) + '"' + off() + '></label>').join('') +
          '<div class="fl-row"><label class="sa-f"><span>نسخة كاملة كل</span><select data-f="backup_every_hours"' + off() + '>' +
            EVERY.map((h) => '<option value="' + h + '"' + (h === s.backup_every_hours ? ' selected' : '') + '>' + (h ? h + ' ساعة' : 'بالطلب بس (Shift+F9)') + '</option>').join('') + '</select></label>' +
          box('يحتفظ بآخر (نسخة في كل مكان)', 'backup_keep', 'type="number" min="1" max="60" dir="ltr"') + '</div>' +
          // باقي خيارات فارما فلاي: IDLEBackup و BackupOnExit (الضغط مالوش مربع: النسخ عندنا مضغوطة دايمًا)
          '<div class="fl-row">' + box('نسخة احتياطية بعد (دقيقة من لا - عمل على البرنامج)', 'backup_idle_minutes', 'type="text" inputmode="numeric" maxlength="3" dir="ltr" placeholder="0"') + '</div>' +
          '<label class="fl-check"><input type="checkbox" data-c="backup_on_exit"' + (s.backup_on_exit ? ' checked' : '') + off() + '> نسخة احتياطية عند الخروج</label>' +
          '<p class="ag-muted fl-bhint">الدقايق: 0 = مفيش. بعد آخر شغل على البرنامج بالمدة دي، الجهاز بيعمل نسخة لو فيه حاجة جديدة من آخر نسخة. و«عند الخروج»: «خروج» بيطلب نسخة كاملة لوحده لأي مستخدم.</p>' +
          '<div class="fl-bstate">' + backupState(s) + '</div></div>' +
        // «أقصى نسبة خصم» زي MaximumDiscount في إعدادات فارما فلاي: شاشة البيع بترفض الخصم الأعلى منها (المالك مستثنى)
        '<div class="fl-pane" data-pane="run" hidden><p class="tl-sub">المبيعات</p>' +
          '<div class="fl-row">' + box('أقصى نسبة خصم على المبيعات %', 'max_discount', 'type="text" inputmode="decimal" dir="ltr" placeholder="مفيش حد"') +
            // HDDiscount في فارما فلاي: حد لوحده لشباك «توصيل طلبات» («نسبة الخصم اعلى من الخصم المسموح على مبيعات التوصيل»)
            box('أقصى نسبة خصم على المبيعات الآجلة %', 'credit_max_discount', 'type="text" inputmode="decimal" dir="ltr" placeholder="زي المبيعات"') +
            box('أقصى نسبة خصم على مبيعات التوصيل %', 'hd_max_discount', 'type="text" inputmode="decimal" dir="ltr" placeholder="زي المبيعات"') + '</div>' +
          '<p class="ag-muted">فاضي = مفيش حد. البياع مايقدرش يعمل خصم على الفاتورة أكبر من النسبة دي. الآجل والتوصيل لو فاضيين: نفس حد المبيعات. خصم كارت العميل مش داخل في الحد.</p>' +
          '<div class="fl-row"><label class="sa-f"><span>أدنى ربح % في خصم الصنف</span><input data-minprofit type="text" inputmode="decimal" dir="ltr" placeholder="مفيش حد" value="' + val(my.minProfit || '') + '"' + off() + '></label></div>' +
          '<p class="ag-muted">خصم الصنف اللي ينزّل ربحه عن النسبة دي (على تكلفة آخر شرا) بيترفض. فاضي = مفيش حد، والمالك مستثنى.</p>' +
          '<div class="fl-row"><label class="sa-f"><span>تقريب اجمالى الفاتورة</span><select data-f="total_round"' + off() + '>' +
            [[0, 'من غير تقريب'], [0.05, 'لفوق لأقرب 5 قروش'], [0.1, 'لفوق لأقرب 10 قروش'], [0.25, 'لفوق لأقرب ربع جنيه'], [0.5, 'لفوق لأقرب نص جنيه'], [1, 'لفوق لأقرب جنيه']]
              .map((o) => '<option value="' + o[0] + '"' + (Number(s.total_round) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label></div>' +
          '<p class="ag-muted">مجموع الفاتورة قبل الخصم بيترفع لفوق زي فارما فلاي، والفرق بيتسجل زيادة. الخصم نفسه مابيتقرّبش.</p>' +
          '<label class="fl-check"><input type="checkbox" data-c="cashier_returns"' + (s.cashier_returns ? ' checked' : '') + off() + '> السماح للكاشير بعمل مرتجع</label>' +
          '<p class="ag-muted">مقفول = المرتجع للمالك والمدير والصيدلي بس. «المدفوع للعميل» في المرتجع الآجل بيفضل للصيدلي والمدير والمالك.</p>' +
          // UseCashCustomers و CashCustomerMust في فارما فلاي: «كود العميل» و«اسم العميل» في شباك «مبيعات نقدية»
          '<label class="fl-check"><input type="checkbox" data-c="use_cash_customers"' + (s.use_cash_customers ? ' checked' : '') + off() + '> استخدام العملاء النقدى (كود واسم العميل في «مبيعات نقدية»)</label>' +
          '<label class="fl-check"><input type="checkbox" data-c="cash_customer_must"' + (s.cash_customer_must ? ' checked' : '') + off() + '> لازم يتختار عميل نقدى مع كل بيعة نقدية</label>' +
          '<p class="ag-muted">العملاء من «ملفات ← كروت العملاء ← نقدا»: خصم كارت العميل بيتحط لوحده لما يتختار، والاسكانر على «كارت العميل» المطبوع بيختاره من شاشة البيع.</p>' +
          // UsePinNumberInSales في فارما فلاي: كل بيعة ومرتجع باسم الموظف صاحب «رقم التعريف الشخصى» (كروت الموظفين)
          '<label class="fl-check"><input type="checkbox" data-c="pin_in_sales"' + (s.pin_in_sales ? ' checked' : '') + off() + '> استخدام رقم التعريف فى المبيعات (البيع والمرتجع بيسألوا عن رقم الموظف قبل الحفظ)</label>' +
          '<p class="ag-muted">الرقم من «ملفات ← كروت الموظفين ← رقم التعريف الشخصى»، والفاتورة بتتسجل باسم الموظف وبيطلع على الإيصال، و«متابعة المبيعات» من كارته بتعرض بيعه. الموظف اللي ساب الشغل رقمه مايتقبلش.</p>' +
          // MoneyLeftInCashDrawer في إعدادات فارما فلاي: «جرد خزينة النقدية» بيسيب المبلغ ده في الدرج، والباقي بيتسلم للخزنة
          '<p class="tl-sub">الخزينة</p><div class="fl-row">' + box('المبلغ الذى سيبقى بالخزينة', 'drawer_keep', 'type="text" inputmode="decimal" dir="ltr" placeholder="0.00"') + '</div>' +
          '<p class="ag-muted">«جرد خزينة النقدية» بيسيب المبلغ ده في الدرج بعد العد (فكة)، والباقي بيتسلم للخزنة. صفر = الدرج بيتسلم كله.</p>' +
          // DefferedCountInventory في فارما فلاي: جرد غير المشرف بيستنى موافقته
          '<p class="tl-sub">المخزون</p><label class="fl-check"><input type="checkbox" data-c="deferred_count"' + (s.deferred_count ? ' checked' : '') + off() + '> جرد مؤجل: جرد الصيدلي والكاشير يستنى موافقة المشرف</label>' +
          '<p class="ag-muted">«جرد المخزون» بيفتح للصيدلي والكاشير، وكمياتهم بتروح «تعديل المخزون ← تعديلات تحتاج موافقة المشرف» لحد ما المالك أو المدير يوافق أو يمسح. المالك والمدير بيجردوا على طول.</p>' +
          // ReorderEnableViaSales في فارما فلاي: الصنف اللي يتباع (أو يخرج في «تبادل البضائع») يرجع لتقرير النواقص
          '<p class="tl-sub">النواقص</p><label class="fl-check"><input type="checkbox" data-c="reorder_via_sales"' + (s.reorder_via_sales ? ' checked' : '') + off() + '> اظهار الصنف بتقرير النواقص بعد بيعه</label>' +
          '<p class="ag-muted">كل صنف يتباع (حتى بـ «/») أو يخرج في «تبادل البضائع ← خروج بضائع» بيبان في «نواقص كل الشركات» عشان يتراجع ويتطلب. اللي في «النواقص العامة» بيفضل فيها، ومفيش صنف بيطلع من النواقص لوحده.</p>' +
          // فارما فلاي مالوش حد لكلمة السر؛ أجزا 8 من الأول والمالك يختار (4 لـ 32)
          '<p class="tl-sub">المستخدمين</p><div class="fl-row">' + box('أقل عدد حروف لكلمة السر', 'password_min', 'type="text" inputmode="numeric" maxlength="2" dir="ltr" placeholder="8"') + '</div>' +
          '<p class="ag-muted">من 4 لـ 32. بيمشي على كلمات السر الجديدة بس (المستخدم الجديد، وتغيير كلمة السر)، واللي اتعملت قبل كده زي ما هي.</p>' +
          // AcceptedPurchaseDifference و AllowedPurchasingValidityMonthes و VariableSalesPriceByDefault في فارما فلاي
          '<p class="tl-sub">المشتريات والأصناف</p><div class="fl-row">' + box('الفرق المقبول فى فاتورة المشتريات (جنيه)', 'purchase_max_diff', 'type="text" inputmode="decimal" dir="ltr" placeholder="من غير تنبيه"') +
            box('تنبيه الصلاحية اللي فاضلها أقل من (شهر)', 'purchase_validity_months', 'type="text" inputmode="numeric" maxlength="2" dir="ltr" placeholder="12"') + '</div>' +
          '<p class="ag-muted">«انهاء فاتورة مشتريات» بيسأل قبل الحفظ لو الفرق على الفاتورة كلها أكبر من الرقم ده. فاضي = من غير سؤال.</p>' +
          '<label class="fl-check"><input type="checkbox" data-c="new_item_variable_price"' + (s.new_item_variable_price ? ' checked' : '') + off() + '> الصنف الجديد «سعر متغير»</label>' +
          // ShowTaskListAtStartUp و TaskListKeepTaskAfterCompleteInHours
          '<p class="tl-sub">قايمة المهام</p><label class="fl-check"><input type="checkbox" data-c="tasks_at_start"' + (s.tasks_at_start ? ' checked' : '') + off() + '> قايمة المهام تفتح مع البرنامج لو فيها مهام</label>' +
          '<div class="fl-row">' + box('المهمة المنتهية تفضل ظاهرة (ساعة)', 'task_keep_hours', 'type="text" inputmode="numeric" maxlength="3" dir="ltr" placeholder="لآخر اليوم"') + '</div>' +
          // SeparateCashier في فارما فلاي: اعداد للجهاز نفسه (مش للصيدلية كلها)، فبيتحفظ على الجهاز ده
          '<p class="tl-sub">الجهاز ده</p><label class="fl-check"><input type="checkbox" data-dev="cashier"' + (devCashier() ? ' checked' : '') + off() + '> كاشير منفصل</label>' +
          // «عدم اظهار هذه الرسالة مرة اخرى» (فارما فلاي ChkConfirm): الرسايل اللي اتقفلت على الجهاز ده ترجع
          '<div class="fl-row fl-noask"><p class="ag-muted">رسايل اخترت فيها «عدم اظهار هذه الرسالة مرة اخرى»: <b data-noask>' + noAsk().length + '</b></p>' +
            '<button type="button" class="it-btn it-soft" data-act="noask"' + (noAsk().length ? '' : ' disabled') + '>رجّعها تظهر</button></div>' +
          '<p class="ag-muted">«نقدية» من شاشة البيع على الجهاز ده بتتحفظ من غير فلوس وبيتطبع بون برقم الفاتورة، والكاشير بيستلم من «مبيعات ← مبيعات نقدية لم تسدد» بالاسكانر على البون. الإعداد للجهاز ده بس.</p>' +
          // ItemsPicturesFolder في فارما فلاي (فولدر لازم يتعمل له اعداد): أجزا بيحفظ الصور جوه الدفتر، فمفيش مكان يتختار
          '<p class="tl-sub">صور الأصناف</p><p class="ag-muted">«كارت الصنف ← أخرى ← صورة الصنف» بيحفظ الصورة جوه الدفتر نفسه: بتظهر على كل الأجهزة وبتتنسخ مع النسخة الاحتياطية، ' +
            'والصنف اللي مالوش صورة بتظهر له صورة السيستم. <b data-picstats></b></p>' +
          lookPane() + '</div>' +
        '<div class="fl-pane" data-pane="lang" hidden><label class="sa-f"><span>البلد والعملة</span><select data-f="currency"' + off() + '>' +
            CURRENCIES.map((c) => '<option value="' + c[0] + '"' + (c[0] === (s.currency || 'EGP') ? ' selected' : '') + '>' + c[1] + '</option>').join('') + '</select></label>' +
          '<p class="ag-muted">العملة بتبان في «فقط … لا غير» على الشيكات، وفي فئات «شاشة عد النقدية». أجزا بالعربي، والمواعيد بتوقيت القاهرة.</p></div>' +
        // «خيارات الطباعة» زي فارما فلاي: الإيصال بعد الحفظ، عدد النسخ، «كيفية طباعة فاتورة / ايصال المبيعات»، وسطور الإيصال
        '<div class="fl-pane" data-pane="print" hidden><p class="tl-sub">ايصال المبيعات</p>' +
          '<label class="fl-check"><input type="checkbox" data-c="receipt_after_cash"' + (s.receipt_after_cash ? ' checked' : '') + off() + '> طباعة ايصال المبيعات النقدية بعد الحفظ</label>' +
          '<label class="fl-check"><input type="checkbox" data-c="receipt_after_credit"' + (s.receipt_after_credit ? ' checked' : '') + off() + '> طباعة ايصال المبيعات الآجلة بعد الحفظ</label>' +
          '<label class="fl-check"><input type="checkbox" data-c="receipt_after_hd"' + (s.receipt_after_hd === false ? '' : ' checked') + off() + '> طباعة ايصال مبيعات توصيل الطلبات بعد الحفظ</label>' +
          (window.AgzaReceipt && window.AgzaReceipt.bigConf ? '<label class="fl-check"><input type="checkbox" data-dev="bigcredit"' + (window.AgzaReceipt.bigConf().credit ? ' checked' : '') + off() + '> طباعة فاتورة كبيرة (نص A4) لمبيعات الآجل بعد الحفظ (الجهاز ده)</label>' +
          '<label class="fl-check"><input type="checkbox" data-dev="bighd"' + (window.AgzaReceipt.bigConf().delivery ? ' checked' : '') + off() + '> طباعة فاتورة كبيرة (نص A4) لمبيعات التوصيل بعد الحفظ (الجهاز ده)</label>' +
          '<label class="fl-check"><input type="checkbox" data-dev="bigshift"' + (window.AgzaReceipt.bigConf().shift ? ' checked' : '') + off() + '> طباعة إيصال تقفيل الوردية بعد تسليم الخزينة (الجهاز ده)</label>' : '') +
          (window.AgzaReceipt && window.AgzaReceipt.gapConf ? '<label class="sa-f"><span>مسافة فاضية تحت الإيصال (الجهاز ده)</span><select data-dev="rgap"' + off() + '>' + [[0, 'من غير'], [0.5, 'نص سنتي'], [1, 'سنتي'], [2, '2 سنتي'], [3, '3 سنتي']].map((o) => '<option value="' + o[0] + '"' + (o[0] === window.AgzaReceipt.gapConf() ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label>' : '') +
          (window.AgzaReceipt && window.AgzaReceipt.bigConf ? '<label class="sa-f"><span>عدد نسخ فاتورة الجملة (أصل، صورة، للمخزن، للحسابات)</span><select data-dev="wscopies"' + off() + '>' + [1, 2, 3, 4].map((n) => '<option value="' + n + '"' + (window.AgzaReceipt.bigConf().copies === n ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>' : '') +
          '<div class="fl-row">' + box('عدد النسخ', 'receipt_copies', 'type="number" min="1" max="5" dir="ltr"') +
          '<label class="sa-f"><span>كيفية طباعة فاتورة / ايصال المبيعات</span><select data-f="receipt_order"' + off() + '>' +
            [['sale', 'غير مجمعة بترتيب البيع'], ['abc', 'غير مجمعة أبجديًا'], ['abc_grouped', 'مجمعة أبجديًا']].map((o) => '<option value="' + o[0] + '"' + (o[0] === (s.receipt_order || 'sale') ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label></div>' +
          '<p class="tl-sub">سطور الإيصال (اتنين فوق وتلاتة تحت)</p>' +
          [0, 1, 2, 3, 4].map((i) => '<label class="sa-f"><span>السطر ' + (i + 1) + '</span><input data-line="' + i + '" type="text" dir="auto" autocomplete="off" maxlength="60" placeholder="' +
            val(i === 0 ? s.pharmacy_name : i === 1 ? [s.address, s.tel].filter(Boolean).join(' · ') : '') + '" value="' + val((s.receipt_lines || [])[i]) + '"' + off() + '></label>').join('') +
          '<p class="ag-muted">السطر 1 و2 لو فاضيين: اسم المنشأة والعنوان والتليفون. الطابعة بتتختار من شباك الطباعة بتاع الجهاز.</p>' + drawerPane() + '</div>';
      show(my.pane, false);
      setOff('save', !s.can_edit);
      drawerState();
      // كام صنف ليه صور جوه الدفتر وحجمها (المالك والمدير)
      rpc('item_pics_stats').then((r) => {
        const el = $q('[data-picstats]');
        if (!el || !r) return;
        el.textContent = Number(r.pics) ? 'دلوقتي: ' + r.items + ' صنف ليهم ' + r.pics + ' صورة (' + (Math.round(Number(r.bytes) / 104857.6) / 10) + ' ميجا).' : 'لسه مفيش صور اتحفظت.';
      }).catch(() => {});
    };
    const show = (k, focus) => {
      my.pane = k;
      $q('.fl-stabs').querySelectorAll('[data-st]').forEach((b) => b.classList.toggle('on', b.getAttribute('data-st') === k));
      $q('.fl-panes').querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.getAttribute('data-pane') !== k; });
      const first = focus && $q('[data-pane="' + k + '"] input:not([disabled]), [data-pane="' + k + '"] select:not([disabled])');
      if (first) first.focus();
    };
    const save = () => {
      if (my.busy || !my.s || !my.s.can_edit) return;
      const p = {};
      $q('.fl-panes').querySelectorAll('[data-f]').forEach((x) => { p[x.getAttribute('data-f')] = x.value.trim(); });
      p.day_starts_at = Number(p.day_starts_at);
      p.day_ends_at = p.day_ends_at === '' ? null : Number(p.day_ends_at);
      p.backup_every_hours = Number(p.backup_every_hours);
      p.backup_keep = Number(ascii(p.backup_keep)) || 8;
      p.backup_idle_minutes = Math.min(600, Math.max(0, Math.round(Number(ascii(p.backup_idle_minutes)) || 0)));
      p.backup_dirs = Array.prototype.map.call($q('.fl-panes').querySelectorAll('[data-dir]'), (x) => x.value.trim()).filter(Boolean);
      $q('.fl-panes').querySelectorAll('[data-c]').forEach((x) => { p[x.getAttribute('data-c')] = x.checked; });
      p.receipt_copies = Math.min(5, Math.max(1, Number(ascii(p.receipt_copies)) || 1));
      const dev = $q('[data-dev="cashier"]'), devOn = !!(dev && dev.checked);
      const rg = $q('[data-dev="rgap"]'), rgap = rg ? Number(rg.value) : null;
      const bc = $q('[data-dev="bigcredit"]'), big = bc ? { credit: bc.checked, delivery: !!($q('[data-dev="bighd"]') && $q('[data-dev="bighd"]').checked), shift: !!($q('[data-dev="bigshift"]') && $q('[data-dev="bigshift"]').checked), copies: Number(($q('[data-dev="wscopies"]') || {}).value) || 1 } : null;
      const dOn = $q('[data-dev="drawer"]'), dd = dOn ? Object.assign(dconf(), { on: dOn.checked }) : null;
      const lk = $q('[data-dev="skin"]') && window.AgzaDevice ? { skin: $q('[data-dev="skin"]').value, opacity: Number($q('[data-dev="opacity"]').value) || 0,
        multi: $q('[data-dev="multi"]').checked, tips: $q('[data-dev="tips"]').checked,
        design: $q('[data-dev="design"]').value, mode: $q('[data-dev="mode"]').value, color: $q('[data-dev="color"]').value, own: $q('[data-dev="own"]').value, touch: $q('[data-dev="touch"]').value,
        font: Number($q('[data-dev="font"]').value) || 0, bold: $q('[data-dev="bold"]').checked, zebra: $q('[data-dev="zebra"]').checked, mute: $q('[data-dev="mute"]').checked } : null;
      p.receipt_lines = Array.prototype.map.call($q('.fl-panes').querySelectorAll('[data-line]'), (x) => x.value.trim());
      p.max_discount = ascii(p.max_discount || '').replace(/[%٪\s]/g, '');
      if (p.max_discount && !(/^\d+(\.\d+)?$/.test(p.max_discount) && Number(p.max_discount) <= 100)) {
        show('run', false); say(Number(p.max_discount) > 100 ? 'لا يمكن ادخال نسبة خصم اكبر من 100%' : 'أقصى نسبة خصم رقم بس', 'ag-err'); $q('[data-f="max_discount"]').focus(); return;
      }
      p.hd_max_discount = ascii(p.hd_max_discount || '').replace(/[%٪\s]/g, '');
      if (p.hd_max_discount && !(/^\d+(\.\d+)?$/.test(p.hd_max_discount) && Number(p.hd_max_discount) <= 100)) {
        show('run', false); say(Number(p.hd_max_discount) > 100 ? 'لا يمكن ادخال نسبة خصم اكبر من 100%' : 'أقصى نسبة خصم على مبيعات التوصيل رقم بس', 'ag-err'); $q('[data-f="hd_max_discount"]').focus(); return;
      }
      p.credit_max_discount = ascii(p.credit_max_discount || '').replace(/[%٪\s]/g, '');
      if (p.credit_max_discount && !(/^\d+(\.\d+)?$/.test(p.credit_max_discount) && Number(p.credit_max_discount) <= 100)) {
        show('run', false); say(Number(p.credit_max_discount) > 100 ? 'لا يمكن ادخال نسبة خصم اكبر من 100%' : 'أقصى نسبة خصم على المبيعات الآجلة رقم بس', 'ag-err'); $q('[data-f="credit_max_discount"]').focus(); return;
      }
      p.purchase_max_diff = ascii(p.purchase_max_diff || '').replace(/[,\s]/g, '');
      if (p.purchase_max_diff && !/^\d{1,6}(\.\d{1,2})?$/.test(p.purchase_max_diff)) { show('run', false); say('«الفرق المقبول» رقم من صفر', 'ag-err'); $q('[data-f="purchase_max_diff"]').focus(); return; }
      p.purchase_validity_months = ascii(p.purchase_validity_months || '').replace(/\s/g, '') || '12';
      if (!/^([1-9]|[1-5]\d|60)$/.test(p.purchase_validity_months)) { show('run', false); say('«شهور الصلاحية» من 1 لـ 60', 'ag-err'); $q('[data-f="purchase_validity_months"]').focus(); return; }
      p.task_keep_hours = ascii(p.task_keep_hours || '').replace(/\s/g, '');
      if (p.task_keep_hours && !(/^\d{1,3}$/.test(p.task_keep_hours) && Number(p.task_keep_hours) <= 720)) { show('run', false); say('«المهمة المنتهية تفضل» من صفر لـ 720 ساعة', 'ag-err'); $q('[data-f="task_keep_hours"]').focus(); return; }
      p.drawer_keep = ascii(p.drawer_keep || '').replace(/[,\s]/g, '') || '0';
      if (!/^\d+(\.\d{1,2})?$/.test(p.drawer_keep) || Number(p.drawer_keep) >= 1000000) {
        show('run', false); say('«المبلغ الذى سيبقى بالخزينة» رقم من صفر لأقل من مليون', 'ag-err'); $q('[data-f="drawer_keep"]').focus(); return;
      }
      const mpEl = $q('[data-minprofit]'), minProfit = mpEl ? ascii(mpEl.value || '').replace(/[%٪\s]/g, '') : null;
      if (minProfit && !(/^\d+(\.\d+)?$/.test(minProfit) && Number(minProfit) <= 1000)) { show('run', false); say('«أدنى ربح» رقم من صفر لـ 1000', 'ag-err'); mpEl.focus(); return; }
      p.password_min = ascii(p.password_min || '').replace(/\s/g, '') || '8';
      if (!/^\d{1,2}$/.test(p.password_min) || Number(p.password_min) < 4 || Number(p.password_min) > 32) {
        show('run', false); say('«أقل عدد حروف لكلمة السر» رقم من 4 لـ 32', 'ag-err'); $q('[data-f="password_min"]').focus(); return;
      }
      p.password_min = Number(p.password_min);
      if (p.pharmacy_name.length < 2) { show('main', false); say('اكتب اسم المنشأة', 'ag-err'); $q('[data-f="pharmacy_name"]').focus(); return; }
      if (!p.backup_dirs.length) { show('backup', false); say('اكتب مكان واحد على الأقل للنسخ الاحتياطية', 'ag-err'); $q('[data-dir="0"]').focus(); return; }
      my.busy = true;
      say('بيتحفظ…');
      const saveMin = (s) => (minProfit === null || minProfit === (my.minProfit || '') ? s : rpc('save_min_profit', { p_pct: minProfit === '' ? null : Number(minProfit) }).then(() => { my.minProfit = minProfit; return s; }));
      rpc('save_settings', { p: p }).then((s) => (my.logo === undefined ? s : rpc('save_logo', { p_logo: my.logo }).then(() => s))).then(saveMin).then((s) => {
        my.busy = false;
        window.AgzaShop = s;   // الإعدادات الجديدة تمشي على طول من غير دخول تاني
        if (st !== my || !mine()) return;
        const n = document.getElementById('pharmacyName');
        if (n) n.textContent = s.pharmacy_name;
        try { localStorage.setItem(DEV_CASHIER, devOn ? '1' : ''); } catch (e) { /* مفيش تخزين: الجهاز بيفضل زي ما هو */ }
        if (big && window.AgzaReceipt) window.AgzaReceipt.saveBig(big);
        if (rgap != null && window.AgzaReceipt) window.AgzaReceipt.saveGap(rgap);
        if (dd && window.AgzaDrawer) window.AgzaDrawer.save(dd);
        if (lk) {
          const was = window.AgzaDevice.conf().opacity;
          window.AgzaDevice.save(lk);
          if (lk.opacity !== was) window.AgzaDevice.applyOpacity(true).then((r) => { if (!r.ok && window.AgzaStatus) window.AgzaStatus.msg(r.error, true); });
        }
        u.closeWindow();   // «حفظ و خروج» زي فارما فلاي
      }).catch((e) => { my.busy = false; fail(e); });
    };
    my.home = () => {};
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act');
        if (a === 'exit') u.closeWindow(); else if (a === 'save') save();
        else if (a === 'nologo') setLogo('');
        else if (a === 'dtest') {
          b.disabled = true; say('بيبعت للدرج…');
          window.AgzaDrawer.open(dconf()).then((d) => { b.disabled = false; say(d.ok ? 'الإشارة وصلت للدرج: المفروض يكون اتفتح' : d.error, d.ok ? 'ag-ok' : 'ag-err'); });
        } else if (a === 'noask') { if (window.AgzaNoAsk) window.AgzaNoAsk.clear(); $q('[data-noask]').textContent = '0'; b.disabled = true; say('الرسايل هترجع تظهر', 'ag-ok'); }
        return;
      }
      const t = e.target.closest('[data-st]');
      if (t) show(t.getAttribute('data-st'), true);
    };
    // اللون بيتجرب قدامه أول ما يختار (من غير حفظ)؛ قفل الشاشة من غير «حفظ و خروج» بيرجّع المحفوظ (agza.js closeWindow)
    const look = (e) => {
      const d = e.target.getAttribute('data-dev');
      if (!window.AgzaDevice || ['design', 'mode', 'color', 'own', 'touch', 'skin', 'font', 'bold', 'zebra'].indexOf(d) < 0) return false;
      const v = (k) => $q('[data-dev="' + k + '"]').value;
      const own = $q('.fl-own');
      if (own) own.hidden = v('color') !== 'own';
      const md = $q('.fl-mode');
      if (md) md.hidden = v('design') !== 'modern';
      window.AgzaDevice.applyLook({ design: v('design'), mode: v('mode'), color: v('color'), own: v('own'), touch: v('touch'), skin: v('skin'), font: Number(v('font')) || 0, bold: $q('[data-dev="bold"]').checked, zebra: $q('[data-dev="zebra"]').checked });
      return true;
    };
    $q('.fl').addEventListener('input', (e) => { if (e.target.getAttribute('data-dev') === 'own') look(e); });
    const setLogo = (url) => {
      my.logo = url;
      const img = $q('[data-logo-img]'), del = $q('[data-act="nologo"]');
      if (img) { if (url) { img.src = url; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; } }
      if (del) del.hidden = !url;
    };
    const readLogo = (file) => {
      if (!file) return;
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 480 / img.width, 240 / img.height), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);   // الشفاف يطلع أبيض على الورق
        URL.revokeObjectURL(url);
        let out = c.toDataURL('image/png');
        if (out.length > 400000) out = c.toDataURL('image/jpeg', 0.85);
        if (st !== my || !mine()) return;
        setLogo(out); say('اللوجو هيتحفظ مع «حفظ و خروج»');
      };
      img.onerror = () => { URL.revokeObjectURL(url); say('الملف ده مش صورة', 'ag-err'); };
      img.src = url;
    };
    $q('.fl').addEventListener('change', (e) => {
      if (e.target.hasAttribute('data-logo')) { readLogo(e.target.files && e.target.files[0]); return; }
      if (look(e)) return;
      if (e.target.getAttribute('data-dev') === 'dport') { const l = $q('[data-dprinter]'); if (l) l.hidden = e.target.value !== 'printer'; return; }
      if (e.target.getAttribute('data-f') !== 'day_starts_at') return;
      // «نهاية الشغل» بتتعاد من البداية الجديدة: نفس الساعة لو لسه في الـ24 ساعة، وإلا «24 ساعة»
      const o = $q('[data-end]'), st0 = Number(e.target.value), old = o && o.value !== '' ? Number(o.value) : null;
      if (o) o.innerHTML = endOpts(st0, old !== null && old > st0 && old - st0 < 24 ? old : null);
    });
    my.keys = (e) => {
      if (e.key === 'F10') { save(); return true; }
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { save(); return true; }
      return false;
    };
    load(my, 'settings_get', {}, (s) => {
      my.s = s || {}; draw(); show(my.pane || 'main', true);   // اختار قسم قبل ما الإعدادات توصل: مابيرجعش للأول
      // «أدنى ربح» ليه نداء لوحده (مش من ضمن settings_get)
      if (my.s.can_edit) rpc('min_profit').then((v) => { if (st !== my || !mine()) return; my.minProfit = v == null ? '' : String(Number(v)); const el = $q('[data-minprofit]'); if (el && !el.value) el.value = my.minProfit; }).catch(() => {});
    });
  }

  // ------------------------------------------------------------------ عمل نسخة احتياطية (Shift+F9)
  function backup(u) {
    const my = openScreen(u, 'backup', 'عمل نسخة احتياطية',
      '<div class="fl fl-backup"><p>نسخة كاملة من دفتر أجزا (الأصناف والحركات والكروت والحسابات) في:</p><ul class="fl-dirs"><li class="ag-muted">…</li></ul>' +
      '<p class="ag-muted fl-keep"></p><div class="fl-bstate"></div>' +
      '<div class="tl-acts">' + btn('run', 'ابدأ النسخ') + btn('restore', 'استرجاع نسخة…') + btn('exit', 'خروج', 'it-soft tl-gap') + '</div></div>');
    if (!my) return;
    $q('[data-act="restore"]').hidden = true;   // بيبان للمالك بعد ما الإعدادات توصل
    const draw = () => {
      const s = my.s;
      $q('.fl-dirs').innerHTML = (s.backup_dirs || []).map((d) => '<li dir="ltr">' + esc(d) + '</li>').join('');
      $q('.fl-keep').textContent = 'بيفضل آخر ' + u.num(s.backup_keep) + ' نسخ في كل مكان، والأقدم بيتمسح. ' +
        (s.backup_every_hours ? 'وبتتعمل لوحدها كل ' + u.num(s.backup_every_hours) + ' ساعة. ' : '') + 'الأماكن بتتغير من «اعدادات فلاى».';
      $q('.fl-bstate').innerHTML = backupState(s);
      setOff('run', !!s.backup_pending);
      const rb = $q('[data-act="restore"]');
      if (rb) rb.hidden = role() !== 'maint' && (!s.can_edit || !!(window.AGZA_EDITION || {}).product);   // الاسترجاع للمالك بس، وفي نسخة التسطيب للصيانة بس
    };
    const refresh = () => load(my, 'settings_get', {}, (s) => {
      my.s = s || {}; draw();
      if (window.AgzaStatus) window.AgzaStatus.backup();   // شريط تحت: «جاري عمل نسخة احتياطية…» وبعدها «آخر نسخة احتياطية»
      clearTimeout(timer);
      if (my.s.backup_pending) timer = setTimeout(() => { if (st === my && mine()) refresh(); }, 5000);
    });
    const run = () => {
      if (my.busy || !my.s || my.s.backup_pending) return;
      my.busy = true;
      setOff('run', true);
      rpc('request_refresh', { p_kind: 'backup' }).then(() => { my.busy = false; if (st === my && mine()) { say('اتطلبت', 'ag-ok'); refresh(); } })
        .catch((e) => { my.busy = false; setOff('run', false); fail(e); });
    };
    // «استرجاع نسخة احتياطية» (فارما فلاي BackupRestore)، للمالك بس: النسخ اللي أجزا عملها وفاضلة في الأماكن، الأحدث الأول.
    // الطلب بيروح للجهاز (watch-books.ps1 ← restore-books.ps1) والحالة بتتابع هنا كل 5 ثواني (الدفتر بيقف ثواني وقت التبديل بس).
    const restore = () => {
      say('');
      const w = popup('استرجاع نسخة احتياطية', '<p>اختار النسخة اللي الدفتر يرجع لها:</p>' +
        '<div class="sa-list fl-list fl-rlist" tabindex="0"><table><thead><tr><th>النسخة</th><th>الحجم</th><th>المكان</th></tr></thead><tbody></tbody></table></div>' +
        '<p class="ag-muted fl-rnote">كل اللي اتسجل بعد وقت النسخة (ولحد ما الاسترجاع يخلص) هيروح من الدفتر. الاسترجاع بياخد كام دقيقة.</p>' +
        '<div class="fl-rstate"></div><p class="sa-err ag-err" role="alert"></p>' +
        '<div class="sa-acts"><button type="button" class="it-btn" data-go>استرجاع</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
      const R = { info: null, sel: 0, rt: 0 };
      const open = () => st === my && my.pops.indexOf(w) >= 0;
      const when = (t) => '<bdi dir="ltr">' + esc(ui.when(t)) + '</bdi>';
      const fileAt = (f) => String(f || '').replace(/^Agza_(\d{4}-\d\d-\d\d)_(\d\d)(\d\d)\.dump$/, '$1 $2:$3');
      const files = () => (R.info && R.info.files) || [];
      const ltr = (s) => esc(s).replace(/(\d{4}-\d\d-\d\d \d\d:\d\d|Agza_[\w-]+\.dump)/g, '<bdi dir="ltr">$1</bdi>');   // التاريخ والملف وسط العربي
      const draw = () => {
        const i = R.info || {}, list = files(), p = i.pending, d = i.last;
        R.sel = clamp(R.sel, 0, Math.max(0, list.length - 1));
        w.q('tbody').innerHTML = list.map((f, k) => '<tr data-k="' + k + '"' + (k === R.sel ? ' class="on"' : '') + ' title="' + esc(f.file) + '"><td class="fl-rat">' + when(f.at) +
          '</td><td dir="ltr">' + esc(f.mb) + ' ميجا</td><td dir="ltr">' + esc(f.dirs) + '</td></tr>').join('') ||
          '<tr><td colspan="3" class="sc-empty">' + (R.info ? 'لسه مفيش نسخة اتعملت من أجزا: اعمل نسخة الأول' : 'بجيب النسخ…') + '</td></tr>';
        w.q('.fl-rstate').innerHTML =
          (p ? '<p class="ag-wait">' + (p.state === 'شغال' ? 'يتم الان استرجاع قاعدة البيانات (نسخة <bdi dir="ltr">' + esc(fileAt(p.file)) + '</bdi>)… كام دقيقة'
            : 'اتطلب استرجاع نسخة <bdi dir="ltr">' + esc(fileAt(p.file)) + '</bdi>: هيبدأ في خلال دقيقتين') + '</p>' : '') +
          (d ? '<p class="' + (/^فشل/.test(d.result || '') ? 'ag-err' : 'ag-ok') + '">آخر استرجاع (' + when(d.done_at) + '): ' + ltr(d.result) + '</p>' : '');
        w.q('[data-go]').disabled = !!p || !list.length;
        const on = w.q('tr.on');
        if (on) on.scrollIntoView({ block: 'nearest' });
      };
      const get = () => rpc('restore_info').then((r) => {
        if (!open()) return;
        R.info = r || {}; w.q('.sa-err').textContent = ''; draw();
        clearTimeout(R.rt);
        if (R.info.pending) R.rt = setTimeout(get, 5000);
      }).catch((e) => {
        if (!open()) return;
        // وقت التبديل الدفتر بيقف ثواني: نفضل نسأل لحد ما يرجع
        if (R.info && R.info.pending) { clearTimeout(R.rt); R.rt = setTimeout(get, 5000); } else w.q('.sa-err').textContent = e.message;
      });
      const go = () => {
        const f = files()[R.sel];
        if (!f || my.busy || (R.info && R.info.pending)) return;
        ask('متأكد من استرجاع النسخة اللى اتعملت ' + ui.when(f.at) + '؟ كل اللى اتسجل بعدها هيروح من الدفتر', () =>
          ask('الاسترجاع بياخد كام دقيقة، وأي حاجة تتسجل لحد ما يخلص هتروح هي كمان. تكمل؟', () => pass(f)));
      };
      // «ادخل كلمة السر الخاصة بهذه العملية» (فارما فلاي): هنا كلمة سر المالك نفسه، والدفتر هو اللي بيتأكد منها
      const pass = (f) => {
        const p = popup('كلمة السر', '<label class="sa-f"><span>ادخل كلمة السر الخاصة بهذه العملية</span><input data-op-pass type="password" dir="ltr" autocomplete="current-password" maxlength="72"></label>' +
          '<p class="ag-muted">كلمة سر دخولك انت' + (role() === 'maint' ? '' : ' (المالك)') + ': عشان محدش يرجّع الدفتر من جهاز سايبه مفتوح.</p><p class="sa-err ag-err" role="alert"></p>' +
          '<div class="sa-acts"><button type="button" class="it-btn" data-yes>استرجاع</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
        const inp = p.q('[data-op-pass]'), bad = (t) => { p.q('.sa-err').textContent = t; inp.select(); inp.focus(); };
        const ok = () => {
          if (my.busy) return;
          if (!inp.value) { bad('ادخل كلمة السر الخاصة بهذه العملية'); return; }
          my.busy = true;
          rpc('request_restore', { p_file: f.file, p_password: inp.value }).then(() => {
            my.busy = false; close(p); if (open()) { w.q('.fl-rlist').focus(); get(); }
          }).catch((e) => {
            my.busy = false;
            if (my.pops.indexOf(p) >= 0 && /كلمة السر/.test(e.message)) { bad(e.message); return; }
            close(p); if (open()) w.q('.sa-err').textContent = e.message;
          });
        };
        p.q('[data-yes]').onclick = ok;
        p.key = (e) => { if (e.key === 'Enter') { ok(); return true; } return false; };
        inp.focus();
      };
      w.q('[data-go]').onclick = go;
      w.shade.addEventListener('click', (e) => {
        const tr = e.target.closest('.fl-rlist tr[data-k]');
        if (tr) { R.sel = Number(tr.getAttribute('data-k')); draw(); if (e.detail > 1) go(); }
      });
      w.key = (e) => {
        const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key];
        if (step) { R.sel = clamp(R.sel + step, 0, Math.max(0, files().length - 1)); draw(); return true; }
        if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button'))) { go(); return true; }
        return false;
      };
      w.exit = () => { clearTimeout(R.rt); close(w); };
      draw();
      w.q('.fl-rlist').focus();
      get();
    };
    my.home = () => { const b = $q('[data-act="run"]'); if (b && !b.disabled) b.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const a = b.getAttribute('data-act');
      if (a === 'exit') u.closeWindow(); else if (a === 'run') run(); else if (a === 'restore') restore();
    };
    my.keys = () => false;
    my.home();
    refresh();
  }

  // ------------------------------------------------------------------ تصميم لواصق (زي فارما فلاي frmLabelDesigner)
  // يمين: التصميمات و«(الافتراضى)». فوق: «نسبة التكبير». في النص: المسطرة ومعاينة اللاصقة بعينة بيانات.
  // الأزرار: اضافة / تعديل (بيانات اللاصق frmLabelDefinition) · حذف · افتراضى · العناصر (frmLabelElements) · تحميل / حفظ (ملف .fld) · خروج.
  // الطباعة نفسها في شباك «طباعة لواصق» (labels.js) بالتصميم اللي يتختار هناك.
  const CM = 96 / 2.54;   // بكسل في السنتي
  const LD_TYPES = ['اسم الصنف', 'الباركود', 'اسم الصيدلية', 'سعر البيع', 'المورد', 'تاريخ الصلاحية', 'كود الصنف',
    'رسالة ثابتة 1', 'رسالة ثابتة 2', 'رسالة ثابتة 3', 'رسالة ثابتة 4', 'رسالة ثابتة 5',
    'تاريخ الاستحقاق', 'اسم المستفيد', 'المبلغ رقما', 'المبلغ كتابة', 'رقم الشيك', 'البيان',
    'رقم الباركود', 'سعر القطعة', 'ملاحظات الصنف', 'فئة التصنيف', 'ضمان الصنف', 'رقم الفاتورة'];
  // «تصميم لواصق» و«تصميم شيكات» (2026-12-10): نفس الشاشة، والشيك صفحة واحدة بعناصره (فارما فلاي CheckDesign)
  const LD_KIND = {
    label: { screen: 'labeldesign', title: 'تصميم لواصق', head: 'تصميمات اللواصق', noun: 'اللاصق', one: 'لاصق', data: 'labels_data', file: 'label',
      types: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20, 21, 22, 23], wrong: 'انت تحاول تحميل تصميم شيك فى تصاميم اللواصق' },
    cheque: { screen: 'chequedesign', title: 'تصميم شيكات', head: 'تصميمات الشيكات', noun: 'الشيك', one: 'تصميم شيك', data: 'cheque_designs_data', file: 'check',
      types: [12, 13, 14, 15, 16, 17, 2, 7, 8, 9, 10, 11], wrong: 'انت تحاول تحميل تصميم لاصق فى تصاميم الشيكات' }
  };
  const LD_ALIGN = ['لليسار', 'للوسط', 'لليمين'];
  const LD_ZOOM = 'agza.ld.zoom';
  const numIn = (s) => { const t = ascii(s).replace(/[٫,]/g, '.').trim(); return t === '' ? NaN : Number(t); };
  const r2 = (n) => Math.round(n * 100) / 100;
  // عينة البيانات للمعاينة: «عينة بيانات للعنصر» لو مكتوبة، وإلا صنف تجربة
  function ldLine(els, pharmacy) {
    const line = { name: 'DEMO ITEM 20 TAB', item_id: 1234, barcode: '6220000000017', price: 25.5, vendor: 'DEMO', expiry: '2028-07-01',
      due: '2031-01-31', party: 'اسم المستفيد', amount: 1250.5, cheque_no: '000123', note: 'سداد فواتير', parts: 2, notes: 'ملاحظة على الصنف', cat: 'مسكنات', guaranty: 'ضمان سنة', src: 'فاتورة مشتريات 15' };
    let ph = pharmacy || 'الصيدلية';
    (els || []).forEach((el) => {
      const x = String(el.example || '').trim(), t = Number(el.type);
      if (!x) return;
      if (t === 0) line.name = x; else if (t === 1) line.barcode = ascii(x); else if (t === 2) ph = x;
      else if (t === 3 && isFinite(numIn(x))) line.price = numIn(x); else if (t === 4) line.vendor = x;
      else if (t === 5) { const m = ascii(x).match(/^(\d{2})[-/](\d{2})$/); if (/^\d{4}-\d{2}/.test(x)) line.expiry = x; else if (m) line.expiry = '20' + m[2] + '-' + m[1] + '-01'; }
      else if (t === 6) line.item_id = x;
      else if (t === 12) { const m = ascii(x).match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/); if (/^\d{4}-\d{2}-\d{2}$/.test(ascii(x))) line.due = ascii(x); else if (m) line.due = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); }
      else if (t === 13) line.party = x;
      else if ((t === 14 || t === 15) && isFinite(numIn(x))) line.amount = numIn(x);
      else if (t === 16) line.cheque_no = x;
      else if (t === 17) line.note = x;
      else if (t === 18) line.barcode = ascii(x);
      else if (t === 19 && isFinite(numIn(x))) line.price = numIn(x) * line.parts;
      else if (t === 20) line.notes = x;
      else if (t === 21) line.cat = x;
      else if (t === 22) line.guaranty = x;
      else if (t === 23) line.src = 'فاتورة مشتريات ' + x;
    });
    return { line, ph };
  }
  // مسطرة بالسنتي: رقم كل سنتي، وشرطة كل نص سنتي (أو كل مللي من تكبير 200%)
  function ldRuler(len, z, vert) {
    let marks = '';
    for (let k = 0; k <= Math.floor(len + 1e-9); k++) marks += '<i style="' + (vert ? 'top' : 'left') + ':' + (k * z).toFixed(3) + 'cm"><b>' + k + '</b></i>';
    return '<div class="ld-r ' + (vert ? 'ld-rv' : 'ld-rh') + '" aria-hidden="true" style="' + (vert ? 'height' : 'width') + ':' + (len * z).toFixed(3) + 'cm;--tick:' +
      ((z >= 2 ? 0.1 : 0.5) * z).toFixed(3) + 'cm">' + marks + '</div>';
  }
  function ldCanvas(box, d, z, pharmacy, sel) {
    const L = window.AgzaLabels, W = Number(d.label_w), H = Number(d.label_h), s = ldLine(d.elements, pharmacy);
    box.innerHTML = '<div class="ld-canvas"><span></span>' + ldRuler(W, z, false) + ldRuler(H, z, true) +
      '<div class="ld-lblw" style="width:' + (W * z).toFixed(3) + 'cm;height:' + (H * z).toFixed(3) + 'cm"><div class="ld-lbl" style="width:' + W + 'cm;height:' + H +
      'cm;transform:scale(' + z + ')">' + (L && L.labelHtml ? L.labelHtml(d, s.line, s.ph, true) : '') + '</div></div></div>';
    const on = box.querySelector('.el[data-e="' + sel + '"]');
    if (on) on.classList.add('on');
  }

  function labelDesign(u, kind) {
    const K = LD_KIND[kind] || LD_KIND.label, chq = K === LD_KIND.cheque;
    let z0 = chq ? 1 : 4;
    try { z0 = clamp(Number(localStorage.getItem(LD_ZOOM + (chq ? '.cheque' : ''))) || z0, 1, 4); } catch (e) { /* مفيش تخزين */ }
    const my = openScreen(u, K.screen, K.title,
      '<div class="fl ld"><div class="ld-top"><label class="sa-f ld-zoom"><span>نسبة التكبير</span><select id="ldZoom">' +
        [1, 2, 3, 4].map((z) => '<option value="' + z + '"' + (z === z0 ? ' selected' : '') + '>تكبير ' + z * 100 + '%</option>').join('') + '</select></label>' +
        '<output class="ld-info" dir="auto"></output></div>' +
      '<div class="ld-body"><div class="sa-list fl-list ld-list" tabindex="0"><table><thead><tr><th>' + K.head + '</th></tr></thead><tbody></tbody></table></div>' +
        '<div class="ld-stage" dir="ltr"></div></div>' +
      '<div class="tl-acts">' + btn('add', 'اضافة') + btn('edit', 'تعديل') + btn('del', 'حذف') + btn('def', 'افتراضى') + btn('els', 'العناصر') +
        btn('imp', 'تحميل') + btn('exp', 'حفظ') + btn('exit', 'خروج', 'it-soft tl-gap') + '</div>' +
      '<input type="file" id="ldFile" accept=".fld,.json,application/json" hidden></div>');
    if (!my) return;
    my.zoom = z0;
    const here = () => (my.list || [])[my.sel] || null;
    const take = (r) => {
      my.list = (r && r.designs) || [];
      if (r && r.id != null) { const i = my.list.findIndex((x) => x.id === r.id); if (i >= 0) my.sel = i; }
    };
    const draw = () => {
      const body = $q('.ld-list tbody');
      if (!body) return;
      const list = my.list || [];
      my.sel = clamp(my.sel, 0, Math.max(0, list.length - 1));
      body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '"' + (i === my.sel ? ' class="on"' : '') + '><td dir="auto">' + esc(r.name) +
        (r.default ? ' <em class="ld-def">(الافتراضى)</em>' : '') + '<small dir="ltr">' + r.label_w + ' × ' + r.label_h + ' cm</small></td></tr>').join('') ||
        '<tr><td class="sc-empty">' + (my.list ? 'مفيش تصميمات' : 'بجيب التصميمات…') + '</td></tr>';
      const r = here();
      ['edit', 'del', 'def', 'els', 'exp'].forEach((a) => setOff(a, !r));
      setOff('def', !r || !!r.default);
      const box = $q('.ld-stage'), info = $q('.ld-info');
      if (r) {
        ldCanvas(box, r, my.zoom, my.pharmacy, -1);
        info.textContent = K.noun + ' ' + r.label_w + ' × ' + r.label_h + ' سم · الصفحة ' + r.page_w + ' × ' + r.page_h + ' سم · ' +
          (chq ? 'المسافة بالأعلى ' + r.top_margin + ' وعاليسار ' + r.left_margin + ' سم' : r.cols + ' عمود × ' + r.rows + ' صف') + ' · ' + (r.elements || []).length + ' عنصر';
      } else { box.innerHTML = ''; info.textContent = ''; }
      showSel();
    };
    const write = (name, body, done) => {
      if (my.busy) return;
      my.busy = true;
      rpc(name, body).then((r) => { my.busy = false; if (st !== my) return; take(r); draw(); say(done, 'ag-ok'); })
        .catch((e) => { my.busy = false; fail(e); });
    };

    // بيانات اللاصق (frmLabelDefinition). preset = تصميم من ملف («تحميل») بعناصره
    const define = (row, preset) => {
      say('');
      const base = here() || {};
      const c = preset || row || { name: '', label_w: base.label_w || (chq ? 17.5 : 3.8), label_h: base.label_h || (chq ? 8 : 2.5), cols: base.cols || 1, rows: base.rows || 1,
        h_gap: base.h_gap || 0, v_gap: base.v_gap || 0, top_margin: base.top_margin || 0, left_margin: base.left_margin || 0, page_w: base.page_w || (chq ? 17.5 : 4.1), page_h: base.page_h || (chq ? 8 : 2.8) };
      const box = (k, label, cm) => '<label class="sa-f"><span>' + label + (cm ? ' <small>سم</small>' : '') + '</span><input data-d="' + k + '" type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="' +
        val(c[k]) + '"></label>';
      // الشيك صفحة واحدة: الأعمدة والصفوف 1 والمسافات صفر (مستخبيين)
      const hid = (k, v) => '<input data-d="' + k + '" type="hidden" value="' + v + '">';
      const w = popup(chq ? (row ? 'تعديل تصميم الشيك' : preset ? 'تحميل تصميم شيك' : 'تصميم شيك جديد') : (row ? 'تعديل بيانات اللاصق' : preset ? 'تحميل تصميم لاصق' : 'لاصق جديد'),
        '<div class="mic-row"><label class="sa-f"><span>' + (chq ? 'اسم التصميم' : 'اسم اللاصق') + '</span><input data-d="name" type="text" dir="auto" autocomplete="off" maxlength="60" value="' + val(c.name) + '"></label>' +
          M.mic('.sa-pop input[data-d="name"]', chq ? 'قول اسم التصميم' : 'قول اسم اللاصق') + '</div>' +
        '<div class="fl-row">' + box('label_w', chq ? 'عرض الشيك' : 'العرض', 1) + box('label_h', chq ? 'طول الشيك' : 'الطول', 1) + '</div>' +
        (chq ? hid('cols', 1) + hid('rows', 1) + hid('h_gap', 0) + hid('v_gap', 0)
          : '<div class="fl-row">' + box('cols', 'عدد الأعمدة') + box('rows', 'عدد الصفوف') + box('h_gap', 'بين الأعمدة', 1) + box('v_gap', 'بين الصفوف', 1) + '</div>') +
        '<div class="fl-row">' + box('top_margin', 'المسافة بالأعلى', 1) + box('left_margin', 'المسافة عاليسار', 1) + box('page_w', 'عرض الصفحة', 1) + box('page_h', 'طول الصفحة', 1) + '</div>' +
        (chq ? '<p class="fl-hint sa-muted">المسافة بالأعلى وعاليسار = مكان الشيك في الطابعة (لو الطباعة طالعة مزحولة زوّدها أو قللها)</p>' : '') +
        (preset ? '<p class="fl-hint sa-muted">' + u.num((preset.elements || []).length) + ' عنصر هيتحفظوا مع ' + K.noun + '</p>' : '') +
        '<p class="sa-err ag-err" role="alert"></p><div class="sa-acts"><button type="button" class="it-btn" data-ok>حفظ</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true);
      const err = (t, k) => { w.q('.sa-err').textContent = t; if (k) { const x = w.q('[data-d="' + k + '"]'); x.focus(); x.select(); } };
      const ok = () => {
        if (my.busy) return;
        const p = { name: w.q('[data-d="name"]').value.trim() };
        if (!p.name) { err('لم تدخل اسم مناسب', 'name'); return; }
        for (const k of ['label_w', 'label_h', 'cols', 'rows', 'h_gap', 'v_gap', 'top_margin', 'left_margin', 'page_w', 'page_h']) {
          p[k] = numIn(w.q('[data-d="' + k + '"]').value);
          if (!isFinite(p[k]) || p[k] < 0 || (/_[wh]$/.test(k) && p[k] === 0)) { err('يجب ادخال قيمة رقمية فى هذا المجال', k); return; }
        }
        if (!(p.cols >= 1 && p.cols <= 6 && p.cols === Math.floor(p.cols))) { err('عدد الأعمدة من 1 لـ 6', 'cols'); return; }
        if (!(p.rows >= 1 && p.rows <= 20 && p.rows === Math.floor(p.rows))) { err('عدد الصفوف من 1 لـ 20', 'rows'); return; }
        if (p.label_w > p.page_w) { err('عرض ' + K.noun + ' اكبر من عرض الصفحة', 'label_w'); return; }
        if (p.label_h > p.page_h) { err('طول ' + K.noun + ' اكبر من طول الصفحة', 'label_h'); return; }
        if (row) p.id = row.id; else if (chq) p.kind = 'cheque';   // من غير kind = لاصق
        if (preset) p.elements = preset.elements || [];
        my.busy = true;
        rpc('save_label_design', { p }).then((r) => {
          my.busy = false;
          if (st !== my) return;
          take(r); close(w); draw();
          say(row ? 'اتحفظ' : preset ? 'اتحمّل التصميم «' + p.name + '»' : 'اتعمل ' + K.one + ' «' + p.name + '»: دوس «العناصر» وحط عليه اللي يتطبع', 'ag-ok');
        }).catch((e) => { my.busy = false; err(e.message); });
      };
      w.q('[data-ok]').onclick = ok;
      w.key = (e) => (e.key === 'Enter' && e.target.matches && e.target.matches('input') ? (ok(), true) : false);
      const f = w.q('[data-d="name"]'); f.focus(); f.select();
    };
    const remove = () => {
      const r = here();
      if (!r) return;
      if (r.default) { say('انت تقوم بمسح ' + K.noun + ' الافتراضى: اختار ' + (chq ? 'تصميم' : 'لاصق') + ' تاني «افتراضى» الأول', 'ag-err'); return; }
      ask('متأكد من مسح ' + (chq ? 'تصميم الشيك' : 'اللاصق') + ' «' + r.name + '»؟', () => write('delete_label_design', { p_id: r.id }, 'اتمسح'));
    };
    // «حفظ»: التصميم في ملف .fld (بيروح فولدر التنزيلات)، و«تحميل» بيرجّعه لاصق جديد
    const exportFile = () => {
      const r = here();
      if (!r) return;
      const o = { agza: 'label-design', v: 1, type: K.file, name: r.name };
      ['page_w', 'page_h', 'label_w', 'label_h', 'cols', 'rows', 'left_margin', 'top_margin', 'h_gap', 'v_gap', 'elements'].forEach((k) => { o[k] = r[k]; });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' }));
      a.download = String(r.name).replace(/[\\/:*?"<>|]+/g, '-') + '.fld';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      say('اتحفظ في الملف «' + a.download + '» (فولدر التنزيلات)', 'ag-ok');
    };
    const importFile = (file) => {
      if (!file) return;
      file.text().then((t) => {
        if (st !== my || !mine()) return;
        let o = null;
        try { o = JSON.parse(t); } catch (e) { o = null; }
        if (!o || o.agza !== 'label-design') { say('الملف ده مش ' + (chq ? 'تصميم شيك' : 'تصميم لاصق') + ' من أجزا', 'ag-err'); return; }
        if ((o.type === 'check') !== chq) { say(K.wrong, 'ag-err'); return; }
        define(null, o);
      });
    };

    // العناصر (frmLabelElements): المعاينة فوق، الجدول، و«النوع و الاحداثيات» و«الخطوط و بيانات اخرى»
    const elements = () => {
      const r = here();
      if (!r) return;
      say('');
      const W = Number(r.label_w), H = Number(r.label_h);
      const E = { list: (r.elements || []).map((x) => Object.assign({}, x)), sel: 0, mode: null, draft: null };
      // المعاينة على قد الشباك: بالعرض وبالطول (الجدول والخانات تحتها)
      const colW = window.innerWidth >= 900 ? Math.min(1100, window.innerWidth - 140) - 420 : window.innerWidth - 90;
      const z = Math.max(0.5, Math.min(4, Math.floor(Math.min(Math.min(680, colW) / (W * CM), 200 / (H * CM)) * 2) / 2));
      const fld = (k, label, attr) => '<label class="sa-f"><span>' + label + '</span><input data-k="' + k + '" autocomplete="off" ' + attr + '></label>';
      const dec = 'type="text" inputmode="decimal" dir="ltr"';
      const w = popup('عناصر ' + K.noun + ' «' + r.name + '»',
        '<div class="ld-egrid"><div class="ld-ea"><div class="ld-pv" dir="ltr"></div>' +
        '<div class="sa-list ld-elist" tabindex="0"><table><thead><tr><th>النوع</th><th>X</th><th>Y</th><th>المحاذاة</th><th>حجم الخط</th><th>سميك</th><th>زاوية الميل</th><th>عينة البيانات</th></tr></thead>' +
          '<tbody></tbody></table></div></div>' +
        '<div class="ld-eb"><div class="ld-fsrow"><fieldset class="ld-fs"><legend>النوع و الاحداثيات</legend><label class="sa-f"><span>النوع</span><select data-k="type">' +
            K.types.map((i) => '<option value="' + i + '">' + esc(LD_TYPES[i]) + '</option>').join('') + '</select></label>' +
            '<div class="fl-row">' + fld('x', 'X <small>سم</small>', dec) + fld('y', 'Y <small>سم</small>', dec) + '</div></fieldset>' +
          '<fieldset class="ld-fs"><legend>الخطوط و بيانات اخرى</legend><div class="ld-align" role="radiogroup" aria-label="المحاذاة">' +
            LD_ALIGN.map((a, i) => '<label><input type="radio" form="' + FORM + '" name="ldAlign" data-k="align" value="' + i + '"> ' + a + '</label>').join('') +
            '<label class="fl-check"><input type="checkbox" data-k="bold"> <span>سميك</span></label></div>' +
            '<div class="fl-row">' + fld('size', 'حجم الخط', dec) + fld('angle', 'زاوية الميل', 'type="text" inputmode="numeric" dir="ltr"') + '</div>' +
            '<div class="mic-row">' + fld('example', 'عينة بيانات للعنصر', 'type="text" dir="auto" maxlength="60"') + M.mic('.sa-pop input[data-k="example"]', 'قول الكلام') + '</div></fieldset></div></div></div>' +
        '<p class="sa-err ag-err ld-emsg" role="alert"></p><div class="sa-acts ld-eacts">' +
          [['add', 'اضافة'], ['edit', 'تعديل'], ['del', 'حذف'], ['save', 'حفظ'], ['cancel', 'الغاء'], ['exit', 'خروج']].map((b) =>
            '<button type="button" class="it-btn' + (b[0] === 'exit' || b[0] === 'cancel' ? ' it-soft' : '') + '" data-ea="' + b[0] + '">' + b[1] + '</button>').join('') + '</div>', true);
      w.shade.querySelector('.sa-pop').classList.add('ld-epop');
      const pv = w.q('.ld-pv');
      const msg = (t, good) => { const m = w.q('.ld-emsg'); m.textContent = t || ''; m.className = 'sa-err ld-emsg ' + (good ? 'ag-ok' : 'ag-err'); };
      const F = (k) => w.q('[data-k="' + k + '"]');
      const fill = (el) => {
        const v = el || {};
        F('type').value = v.type == null ? '' : String(v.type);
        ['x', 'y', 'size', 'angle'].forEach((k) => { F(k).value = v[k] == null ? '' : v[k]; });
        F('example').value = v.example || '';
        F('bold').checked = !!v.bold;
        w.shade.querySelectorAll('[data-k="align"]').forEach((x) => { x.checked = Number(x.value) === Number(v.align || 0); });
      };
      const read = () => {
        const a = w.shade.querySelector('[data-k="align"]:checked');
        return { type: F('type').value === '' ? NaN : Number(F('type').value), x: numIn(F('x').value), y: numIn(F('y').value), size: numIn(F('size').value),
          bold: F('bold').checked, align: a ? Number(a.value) : 0, angle: numIn(F('angle').value), example: F('example').value.trim() };
      };
      const fix = (el) => Object.assign({}, el, { x: isFinite(el.x) ? el.x : 0, y: isFinite(el.y) ? el.y : 0, size: isFinite(el.size) && el.size > 0 ? el.size : 6, angle: isFinite(el.angle) ? el.angle : 0 });
      const shown = () => (E.mode === 'add' ? E.list.concat([E.draft]) : E.mode === 'edit' ? E.list.map((x, i) => (i === E.sel ? E.draft : x)) : E.list);
      const hi = () => (E.mode === 'add' ? E.list.length : E.sel);
      const drawPv = () => { ldCanvas(pv, Object.assign({}, r, { elements: shown().map(fix) }), z, my.pharmacy, hi()); pv.classList.toggle('edit', !!E.mode); };
      const yes = '✓';
      const drawList = () => {
        w.q('.ld-elist tbody').innerHTML = E.list.map((x, i) => '<tr data-r="' + i + '"' + (i === E.sel && E.mode !== 'add' ? ' class="on"' : '') + '><td>' + esc(LD_TYPES[x.type] || x.type) +
          '</td><td dir="ltr">' + esc(x.x) + '</td><td dir="ltr">' + esc(x.y) + '</td><td>' + esc(LD_ALIGN[x.align || 0]) + '</td><td dir="ltr">' + esc(x.size) + '</td><td>' + (x.bold ? yes : '') +
          '</td><td dir="ltr">' + esc(x.angle || 0) + '</td><td dir="auto">' + esc(x.example || '') + '</td></tr>').join('') ||
          '<tr><td colspan="8" class="sc-empty">' + K.noun + ' مالوش عناصر: دوس «اضافة»</td></tr>';
        const on = w.q('.ld-elist tr.on');
        if (on) on.scrollIntoView({ block: 'nearest' });
      };
      const setMode = (m) => {
        E.mode = m;
        w.shade.querySelectorAll('[data-k]').forEach((x) => { x.disabled = !m; });
        const off = (a, o) => { w.q('[data-ea="' + a + '"]').disabled = o; };
        off('add', !!m); off('edit', !!m || !E.list.length); off('del', !!m || !E.list.length); off('save', !m); off('cancel', !m);
        drawList(); drawPv();
      };
      const pick = (i) => { if (E.mode || !E.list.length) return; E.sel = clamp(i, 0, E.list.length - 1); fill(E.list[E.sel]); msg(''); drawList(); drawPv(); };
      const persist = (list, at, done) => {
        if (my.busy) return;
        my.busy = true;
        rpc('save_label_design', { p: { id: r.id, elements: list } }).then((res) => {
          my.busy = false;
          if (st !== my) return;
          take(res); draw();
          const nr = (my.list || []).filter((x) => x.id === r.id)[0];
          E.list = ((nr && nr.elements) || list).map((x) => Object.assign({}, x));
          E.sel = clamp(at, 0, Math.max(0, E.list.length - 1)); E.draft = null;
          fill(E.list[E.sel]); setMode(null); msg(done, true);
          const b = w.q('[data-ea="add"]'); if (b) b.focus({ preventScroll: true });
        }).catch((e) => { my.busy = false; msg(e.message); });
      };
      const act = {
        add() {
          const used = E.list.map((x) => Number(x.type)), t = K.types.filter((i) => used.indexOf(i) < 0)[0];
          if (t == null) { msg('كل أنواع العناصر موجودة في ' + K.noun); return; }
          E.draft = { type: t, x: 0, y: 0, size: 8, bold: false, align: 0, angle: 0, example: '' };
          fill(E.draft); setMode('add'); msg(''); F('type').focus();
        },
        edit() { if (!E.list[E.sel]) return; E.draft = Object.assign({}, E.list[E.sel]); fill(E.draft); setMode('edit'); msg(''); F('x').focus(); F('x').select(); },
        del() {
          const x = E.list[E.sel];
          if (!x) return;
          ask('متأكد من الغاء «' + (LD_TYPES[x.type] || x.type) + '»؟', () => persist(E.list.filter((q, i) => i !== E.sel), E.sel - 1, 'اتشال'));
        },
        save() {
          if (!E.mode) return;
          const d = read();
          const bad = (t, k) => { msg(t); const f = F(k); f.focus(); if (f.select) f.select(); };
          if (K.types.indexOf(d.type) < 0) { bad('اختار نوع العنصر', 'type'); return; }
          if (E.list.some((x, i) => Number(x.type) === d.type && !(E.mode === 'edit' && i === E.sel))) { bad('العنصر ده موجود في ' + K.noun + ' قبل كده', 'type'); return; }
          for (const k of ['x', 'y', 'size', 'angle']) if (!isFinite(d[k])) { bad('يجب ادخال قيمة رقمية فى هذا المجال', k); return; }
          if (d.x < 0 || d.x > W) { bad('مكان العنصر بره ' + K.noun + ' (العرض ' + W + ' سم)', 'x'); return; }
          if (d.y < 0 || d.y > H) { bad('مكان العنصر بره ' + K.noun + ' (الطول ' + H + ' سم)', 'y'); return; }
          if (d.size < 1 || d.size > 72) { bad('حجم الخط من 1 لـ 72', 'size'); return; }
          if (d.angle < -360 || d.angle > 360) { bad('زاوية الميل من -360 لـ 360', 'angle'); return; }
          if (d.type >= 7 && d.type <= 11 && !d.example) { bad('يجب ادخال قيمة فى عينة البيانات', 'example'); return; }
          if (!d.example) delete d.example;
          const add = E.mode === 'add';
          persist(add ? E.list.concat([d]) : E.list.map((x, i) => (i === E.sel ? d : x)), add ? E.list.length : E.sel, 'اتحفظ');
        },
        cancel() { E.draft = null; fill(E.list[E.sel]); setMode(null); msg(''); },
        exit() { if (E.mode) ask('العنصر اتغير ومااتحفظش. تقفل من غير حفظ؟', () => close(w)); else close(w); }
      };
      w.exit = act.exit;
      w.shade.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ea]');
        if (b && !b.disabled) { act[b.getAttribute('data-ea')](); return; }
        const tr = e.target.closest('.ld-elist tr[data-r]');
        if (tr) { pick(Number(tr.getAttribute('data-r'))); if (e.detail > 1) act.edit(); }
      });
      const live = () => { if (!E.mode) return; E.draft = read(); drawPv(); };
      w.shade.addEventListener('input', live);
      w.shade.addEventListener('change', live);
      // على المعاينة: دوسة على عنصر بتختاره، وفي «اضافة / تعديل» العنصر بيتسحب بالصباع أو الماوس (X و Y بيتكتبوا لوحدهم)
      pv.addEventListener('pointerdown', (e) => {
        const t = e.target.closest('.el[data-e]');
        if (!E.mode) { if (t) pick(Number(t.getAttribute('data-e'))); return; }
        if (!t || Number(t.getAttribute('data-e')) !== hi()) return;
        e.preventDefault();
        const sx = e.clientX, sy = e.clientY, x0 = isFinite(E.draft.x) ? E.draft.x : 0, y0 = isFinite(E.draft.y) ? E.draft.y : 0, k = z * CM;
        try { pv.setPointerCapture(e.pointerId); } catch (er) { /* مش مهم */ }
        const mv = (ev) => {
          E.draft.x = r2(clamp(x0 + (ev.clientX - sx) / k, 0, W)); E.draft.y = r2(clamp(y0 + (ev.clientY - sy) / k, 0, H));
          F('x').value = E.draft.x; F('y').value = E.draft.y; drawPv();
        };
        const up = () => { pv.removeEventListener('pointermove', mv); pv.removeEventListener('pointerup', up); pv.removeEventListener('pointercancel', up); };
        pv.addEventListener('pointermove', mv); pv.addEventListener('pointerup', up); pv.addEventListener('pointercancel', up);
      });
      w.key = (e) => {
        const tag = e.target && e.target.matches ? e.target : null;
        if (E.mode) {
          if (e.key === 'Enter' && tag && tag.matches('input:not([type="radio"]):not([type="checkbox"]), select')) { act.save(); return true; }
          return false;
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (tag && tag.closest('select')) return false; pick(E.sel + (e.key === 'ArrowDown' ? 1 : -1)); return true; }
        if (e.key === 'Delete') { act.del(); return true; }
        if (e.key === 'Enter' && !(tag && tag.closest('button'))) { act.edit(); return true; }
        return false;
      };
      fill(E.list[0]); setMode(null);
      w.q('[data-ea="add"]').focus({ preventScroll: true });
    };

    my.home = () => { const x = $q('.ld-list'); if (x && !my.pops.length) x.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.getAttribute('data-act'), r = here();
        if (a === 'exit') u.closeWindow();
        else if (a === 'add') define(null);
        else if (a === 'edit') { if (r) define(r); }
        else if (a === 'del') remove();
        else if (a === 'def') { if (r && !r.default) write('label_design_default', { p_id: r.id }, '«' + r.name + '» بقى الافتراضى'); }
        else if (a === 'els') elements();
        else if (a === 'imp') $q('#ldFile').click();
        else if (a === 'exp') exportFile();
        return;
      }
      const tr = e.target.closest('.ld-list tr[data-k]');
      if (tr) { my.sel = Number(tr.getAttribute('data-k')); say(''); draw(); if (e.detail > 1) elements(); }
    };
    const zoomTo = (z) => {
      my.zoom = clamp(z, 1, 4);
      $q('#ldZoom').value = String(my.zoom);
      try { localStorage.setItem(LD_ZOOM + (chq ? '.cheque' : ''), String(my.zoom)); } catch (e) { /* مفيش تخزين */ }
      draw();
    };
    $q('#ldZoom').addEventListener('change', (e) => zoomTo(Number(e.target.value)));
    $q('#ldFile').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; importFile(f); });
    my.keys = (e) => {
      const inBox = e.target.closest && e.target.closest('input, select');
      if (!inBox && moveSel(e, (my.list || []).length, draw)) return true;
      if (e.key === 'Enter' && !(e.target.closest && e.target.closest('button, select')) && here()) { elements(); return true; }
      if (e.key === 'Delete' && !inBox && here()) { remove(); return true; }
      if ((e.key === '+' || e.key === '-') && !inBox) { zoomTo(my.zoom + (e.key === '+' ? 1 : -1)); return true; }
      return false;
    };
    draw();
    my.home();
    load(my, K.data, {}, (r) => {
      my.pharmacy = r && r.pharmacy;
      take({ designs: (r && r.designs) || [] });
      const d = my.list.findIndex((x) => x.default);
      my.sel = d >= 0 ? d : 0;
      draw();
    });
  }

  window.AgzaScreens.users = users;
  window.AgzaScreens.jobtypes = jobtypes;
  window.AgzaScreens.employees = (u) => staffCards(u, 'employee');
  window.AgzaScreens.delivery = (u) => staffCards(u, 'delivery');
  window.AgzaScreens.settings = settings;
  window.AgzaScreens.backup = backup;
  window.AgzaScreens.labeldesign = (u) => labelDesign(u, 'label');
  window.AgzaScreens.chequedesign = (u) => labelDesign(u, 'cheque');

  // الكيبورد: الشباك الصغير اللي فوق ياخد المفاتيح الأول (وEsc يقفله هو بس)
  document.addEventListener('keydown', (e) => {
    if (!ui || !ui.on() || !mine() || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    const top = st.pops[st.pops.length - 1];
    if (top) {
      if (e.key === 'Escape') { stop(); (top.exit || (() => close(top)))(); return; }
      if (e.key === 'Enter' && e.target.closest && e.target.closest('button[data-close]')) { e.stopImmediatePropagation(); return; }
      if (top.key && top.key(e)) { stop(); return; }
      if (e.key !== 'Tab') e.stopImmediatePropagation();
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (st.keys && st.keys(e)) stop();
  }, true);
});
