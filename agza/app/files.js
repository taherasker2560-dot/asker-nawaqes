/* أجزا، المرحلة 5 (2026-12-08): قايمة «ملفات»، نسخة من شاشات فارما فلاي:
   «برنامج المستخدمين» (اسم الدخول | ID | مشرف؛ اضافة / تعديل / حذف / تحديد القوائم / تقرير الدخول والخروج / خروج)
   «تحديد القوائم» = نسخة من شريط القوايم بمربع قدام كل بند (Exit / Save & Exit). الدفتر نفسه بيرفض الشاشة اللي مش من قوايمه (ph.menu_gate)
   «كروت الموظفين» و«كروت مندوبين التوصيل» (ID | الاسم، الحالية / المحذوفة؛ الكارت: «بيانات التوظيف F3» و«بيانات اخرى F4»)
   «أنواع الوظائف» (ID | الوظيفة) · «اعدادات فلاى» (بيانات المنشأة، تابع بيانات المنشأة، خيارات النسخ الاحتياطية)
   «عمل نسخة احتياطية» (Shift+F9): الطلب بيروح للجهاز (watch-books.ps1 ← backup-books.ps1) والنتيجة بتظهر هنا.
   الدفتر: ph.user_list / save_user / delete_user / save_user_menus / login_report · job_* · emp_* · settings_get / save_settings · request_refresh('backup'). */
(function () {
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
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const val = (v) => esc(v == null ? '' : v);
  // صلاحيات فارما فلاي (شباك UserData): «له حق الاشراف» و«يمكنه تعديل الاصناف» فوق، وتحتهم 3 تابات. الكلام بحروفه من فارما فلاي.
  // soon = الشاشة بتاعتها لسه مش في أجزا (بيتحفظ وبيشتغل أول ما تتعمل)
  const PERM_TABS = [
    { name: 'المبيعات', perms: [['sell_credit', 'يمكنه اجراء مبيعات اجلة'], ['sell_hd', 'يمكنه اجراء مبيعات توصيل طلبات', 1], ['sell_cash', 'يمكنه اجراء مبيعات نقدية'],
      ['save_sales', 'يمكنه حفظ المبيعات'], ['cancel_sales', 'يمكنه الغاء او حذف اصناف من المبيعات'], ['edit_wholesales', 'يمكنه تعديل مبيعات الجملة', 1],
      ['show_cost', 'يمكنه الاطلاع على تكاليف الأصناف'], ['sell_zero_stock', 'يمكنه بيع اصناف ليس لها رصيد'], ['sales_discount', 'يمكنه عمل خصم على المبيعات'],
      ['exchange', 'يمكنه اجراء عمليات تبادل']] },
    { name: 'المشتريات', perms: [['edit_purchases', 'يمكنه تعديل فواتير الشراء', 1]] },
    { name: 'اخرى', perms: [['show_money_moves', 'يمكنه الاطلاع على حركة الحسابات النقدية والبنوك'], ['show_account_moves', 'يمكنه الاطلاع على حركة المصروفات والمقبوضات']] }
  ];
  const PERM_KEYS = ['change_item'].concat(...PERM_TABS.map((t) => t.perms.map((x) => x[0])));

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
    if (!manager()) {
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
    const out = [];
    const walk = (items, mi, sub) => items.forEach((it) => {
      if (it === '-') return;
      if (it.sub) { walk(it.sub, mi, it.name); return; }
      out.push({ key: it[3] || '', name: it[0], short: it[1] || '', menu: mi, sub: sub || '' });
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
        if (p1 && p1.length < 8) { err('كلمة السر لازم 8 حروف على الأقل', f('password')); return; }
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
    const my = openScreen(u, emp ? 'employees' : 'delivery', emp ? 'كروت الموظفين' : 'كروت مندوبين التوصيل',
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
      body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '"' + (i === my.sel ? ' class="on"' : '') + '><td dir="ltr" class="sc-id">' + esc(r.no) + '</td><td><span dir="auto">' + esc(r.name) + '</span>' +
        (jobName(r.job_id) || r.phone ? '<small dir="auto">' + esc([jobName(r.job_id), r.phone].filter(Boolean).join(' · ')) + '</small>' : '') + '</td></tr>').join('') ||
        '<tr><td colspan="2" class="sc-empty">' + (!my.list ? 'بجيب الكروت…' : my.tab === 'on' ? 'مفيش كروت' : 'مفيش كروت محذوفة') + '</td></tr>';
      $q('.fl-count').textContent = my.list ? u.num(list.length) + (emp ? ' موظف' : ' مندوب') : '';
      $q('[data-act="del"]').textContent = my.tab === 'on' ? 'حذف' : 'استرجاع';
      setOff('edit', !list.length);
      setOff('del', !list.length);
      $q('.fl-emps').querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.getAttribute('data-tab') === my.tab));
      showSel();
    };
    const take = (r) => { my.jobs = r.jobs || []; my.list = r.rows || []; };

    // الكارت: الاسم فوق، وتحته «بيانات التوظيف F3» و«بيانات اخرى F4»
    const card = (row) => {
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
        rpc('emp_save', { p: p }).then((r) => {
          my.busy = false;
          if (st !== my) return;
          take(r.list);
          if (!row) { my.tab = 'on'; const q = $q('#flFind'); if (q) q.value = ''; }
          w.exit = null; close(w); draw(r.id); say('«' + p.name + '» اتحفظ', 'ag-ok');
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
        else if (a === 'sales') say('المبيعات في أجزا بتتسجل باسم المستخدم اللي باع، مش على كارت ' + (emp ? 'الموظف' : 'المندوب') + ': افتح «متابعة المبيعات» (Ctrl+M) واختار المستخدم.');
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
  const EVERY = [0, 1, 2, 3, 4, 6, 8, 12, 24];
  function backupState(s) {
    const p = s.backup_pending, d = s.backup_last;
    const t = (x) => '<bdi dir="ltr">' + esc(ui.when(x)) + '</bdi>';
    return (p ? '<p class="ag-wait">' + (p.state === 'شغال' ? 'النسخة شغالة دلوقتي… (دقيقة أو اتنين)' : 'اتطلبت ' + t(p.asked_at) + ': هتبدأ في خلال دقيقتين') + '</p>' : '') +
      (d ? '<p class="' + (/^فشل/.test(d.result || '') ? 'ag-err' : 'ag-ok') + '">آخر نسخة (' + t(d.done_at) + '): ' + esc(d.result) + '</p>' : '<p class="ag-muted">لسه مفيش نسخة اتعملت من أجزا.</p>');
  }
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
    const draw = () => {
      const s = my.s, dirs = (s.backup_dirs || []).concat(['', '', '']).slice(0, 3);
      $q('.fl-panes').innerHTML =
        (s.can_edit ? '' : '<p class="ag-wait">التعديل هنا للمالك بس: انت شايفها بس.</p>') +
        '<div class="fl-pane" data-pane="main">' + box('اسم المنشأة (عربى)', 'pharmacy_name', 'type="text" dir="auto" maxlength="120"') + box('اسم المنشأة (انجليزى)', 'name_en', 'type="text" dir="ltr" maxlength="120"') +
          box('العنوان', 'address', 'type="text" dir="auto" maxlength="300"') + box('المدينة', 'city', 'type="text" dir="auto" maxlength="80"') +
          '<div class="fl-row">' + box('تليفون 1', 'tel', 'type="text" inputmode="tel" dir="ltr" maxlength="40"') + box('تليفون 2', 'tel2', 'type="text" inputmode="tel" dir="ltr" maxlength="40"') + '</div></div>' +
        '<div class="fl-pane" data-pane="more" hidden><div class="fl-row"><label class="sa-f"><span>بداية الشغل</span><select data-f="day_starts_at"' + off() + '>' +
            Array.from({ length: 13 }, (x, h) => '<option value="' + h + '"' + (h === s.day_starts_at ? ' selected' : '') + '>' + HOURS(h) + '</option>').join('') + '</select></label>' +
          '<label class="sa-f"><span>نهاية الشغل</span><output data-end>' + HOURS(s.day_starts_at) + ' (اليوم اللي بعده)</output></label></div>' +
          '<p class="ag-muted">يوم الصيدلية بيبدأ وبيخلص في الساعة دي: البيعة بعد نص الليل وقبلها بتتحسب على اليوم اللي قبله في التقارير والتقفيلة.</p>' +
          box('اسم الكاشير', 'cashier_name', 'type="text" dir="auto" maxlength="40"') + '</div>' +
        '<div class="fl-pane" data-pane="backup" hidden><p class="tl-sub">أماكن النسخ (من مكان لـ 3، أول مكان هو الأساسى)</p>' +
          dirs.map((d, i) => '<label class="sa-f"><span>المكان ' + (i + 1) + '</span><input data-dir="' + i + '" type="text" dir="ltr" autocomplete="off" maxlength="200" placeholder="' + (i ? '' : 'D:\\AgzaBackups') + '" value="' + val(d) + '"' + off() + '></label>').join('') +
          '<div class="fl-row"><label class="sa-f"><span>نسخة كاملة كل</span><select data-f="backup_every_hours"' + off() + '>' +
            EVERY.map((h) => '<option value="' + h + '"' + (h === s.backup_every_hours ? ' selected' : '') + '>' + (h ? h + ' ساعة' : 'بالطلب بس (Shift+F9)') + '</option>').join('') + '</select></label>' +
          box('يحتفظ بآخر (نسخة في كل مكان)', 'backup_keep', 'type="number" min="1" max="60" dir="ltr"') + '</div>' +
          '<div class="fl-bstate">' + backupState(s) + '</div></div>' +
        // «أقصى نسبة خصم» زي MaximumDiscount في إعدادات فارما فلاي: شاشة البيع بترفض الخصم الأعلى منها (المالك مستثنى)
        '<div class="fl-pane" data-pane="run" hidden><p class="tl-sub">المبيعات</p>' +
          '<div class="fl-row">' + box('أقصى نسبة خصم على المبيعات %', 'max_discount', 'type="text" inputmode="decimal" dir="ltr" placeholder="مفيش حد"') + '</div>' +
          '<p class="ag-muted">فاضي = مفيش حد. البياع مايقدرش يعمل خصم على الفاتورة أكبر من النسبة دي (نقدي أو آجل).</p>' +
          // MoneyLeftInCashDrawer في إعدادات فارما فلاي: «جرد خزينة النقدية» بيسيب المبلغ ده في الدرج، والباقي بيتسلم للخزنة
          '<p class="tl-sub">الخزينة</p><div class="fl-row">' + box('المبلغ الذى سيبقى بالخزينة', 'drawer_keep', 'type="text" inputmode="decimal" dir="ltr" placeholder="0.00"') + '</div>' +
          '<p class="ag-muted">«جرد خزينة النقدية» بيسيب المبلغ ده في الدرج بعد العد (فكة)، والباقي بيتسلم للخزنة. صفر = الدرج بيتسلم كله.</p>' +
          '<p class="ag-muted">أجزا بيفتح في شباك واحد بشكل السيستم، وصور الأصناف من السيستم.</p></div>' +
        '<div class="fl-pane" data-pane="lang" hidden><p class="ag-muted">أجزا بالعربي، والبلد مصر (الجنيه، وتوقيت القاهرة).</p></div>' +
        // «خيارات الطباعة» زي فارما فلاي: الإيصال بعد الحفظ، عدد النسخ، «كيفية طباعة فاتورة / ايصال المبيعات»، وسطور الإيصال
        '<div class="fl-pane" data-pane="print" hidden><p class="tl-sub">ايصال المبيعات</p>' +
          '<label class="fl-check"><input type="checkbox" data-c="receipt_after_cash"' + (s.receipt_after_cash ? ' checked' : '') + off() + '> طباعة ايصال المبيعات النقدية بعد الحفظ</label>' +
          '<label class="fl-check"><input type="checkbox" data-c="receipt_after_credit"' + (s.receipt_after_credit ? ' checked' : '') + off() + '> طباعة ايصال المبيعات الآجلة بعد الحفظ</label>' +
          '<div class="fl-row">' + box('عدد النسخ', 'receipt_copies', 'type="number" min="1" max="5" dir="ltr"') +
          '<label class="sa-f"><span>كيفية طباعة فاتورة / ايصال المبيعات</span><select data-f="receipt_order"' + off() + '>' +
            [['sale', 'غير مجمعة بترتيب البيع'], ['abc', 'غير مجمعة أبجديًا'], ['abc_grouped', 'مجمعة أبجديًا']].map((o) => '<option value="' + o[0] + '"' + (o[0] === (s.receipt_order || 'sale') ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label></div>' +
          '<p class="tl-sub">سطور الإيصال (اتنين فوق وتلاتة تحت)</p>' +
          [0, 1, 2, 3, 4].map((i) => '<label class="sa-f"><span>السطر ' + (i + 1) + '</span><input data-line="' + i + '" type="text" dir="auto" autocomplete="off" maxlength="60" placeholder="' +
            val(i === 0 ? s.pharmacy_name : i === 1 ? [s.address, s.tel].filter(Boolean).join(' · ') : '') + '" value="' + val((s.receipt_lines || [])[i]) + '"' + off() + '></label>').join('') +
          '<p class="ag-muted">السطر 1 و2 لو فاضيين: اسم المنشأة والعنوان والتليفون. الطابعة بتتختار من شباك الطباعة بتاع الجهاز.</p></div>';
      show(my.pane, false);
      setOff('save', !s.can_edit);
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
      p.backup_every_hours = Number(p.backup_every_hours);
      p.backup_keep = Number(ascii(p.backup_keep)) || 8;
      p.backup_dirs = Array.prototype.map.call($q('.fl-panes').querySelectorAll('[data-dir]'), (x) => x.value.trim()).filter(Boolean);
      $q('.fl-panes').querySelectorAll('[data-c]').forEach((x) => { p[x.getAttribute('data-c')] = x.checked; });
      p.receipt_copies = Math.min(5, Math.max(1, Number(ascii(p.receipt_copies)) || 1));
      p.receipt_lines = Array.prototype.map.call($q('.fl-panes').querySelectorAll('[data-line]'), (x) => x.value.trim());
      p.max_discount = ascii(p.max_discount || '').replace(/[%٪\s]/g, '');
      if (p.max_discount && !(/^\d+(\.\d+)?$/.test(p.max_discount) && Number(p.max_discount) <= 100)) {
        show('run', false); say(Number(p.max_discount) > 100 ? 'لا يمكن ادخال نسبة خصم اكبر من 100%' : 'أقصى نسبة خصم رقم بس', 'ag-err'); $q('[data-f="max_discount"]').focus(); return;
      }
      p.drawer_keep = ascii(p.drawer_keep || '').replace(/[,\s]/g, '') || '0';
      if (!/^\d+(\.\d{1,2})?$/.test(p.drawer_keep) || Number(p.drawer_keep) >= 1000000) {
        show('run', false); say('«المبلغ الذى سيبقى بالخزينة» رقم من صفر لأقل من مليون', 'ag-err'); $q('[data-f="drawer_keep"]').focus(); return;
      }
      if (p.pharmacy_name.length < 2) { show('main', false); say('اكتب اسم المنشأة', 'ag-err'); $q('[data-f="pharmacy_name"]').focus(); return; }
      if (!p.backup_dirs.length) { show('backup', false); say('اكتب مكان واحد على الأقل للنسخ الاحتياطية', 'ag-err'); $q('[data-dir="0"]').focus(); return; }
      my.busy = true;
      say('بيتحفظ…');
      rpc('save_settings', { p: p }).then((s) => {
        my.busy = false;
        if (st !== my || !mine()) return;
        const n = document.getElementById('pharmacyName');
        if (n) n.textContent = s.pharmacy_name;
        u.closeWindow();   // «حفظ و خروج» زي فارما فلاي
      }).catch((e) => { my.busy = false; fail(e); });
    };
    my.home = () => {};
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (b) { const a = b.getAttribute('data-act'); if (a === 'exit') u.closeWindow(); else if (a === 'save') save(); return; }
      const t = e.target.closest('[data-st]');
      if (t) show(t.getAttribute('data-st'), true);
    };
    $q('.fl').addEventListener('change', (e) => {
      if (e.target.getAttribute('data-f') !== 'day_starts_at') return;
      const o = $q('[data-end]');
      if (o) o.textContent = HOURS(Number(e.target.value)) + ' (اليوم اللي بعده)';
    });
    my.keys = (e) => {
      if (e.key === 'F10') { save(); return true; }
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { save(); return true; }
      return false;
    };
    load(my, 'settings_get', {}, (s) => { my.s = s || {}; draw(); show('main', true); });
  }

  // ------------------------------------------------------------------ عمل نسخة احتياطية (Shift+F9)
  function backup(u) {
    const my = openScreen(u, 'backup', 'عمل نسخة احتياطية',
      '<div class="fl fl-backup"><p>نسخة كاملة من دفتر أجزا (الأصناف والحركات والكروت والحسابات) في:</p><ul class="fl-dirs"><li class="ag-muted">…</li></ul>' +
      '<p class="ag-muted fl-keep"></p><div class="fl-bstate"></div>' +
      '<div class="tl-acts">' + btn('run', 'ابدأ النسخ') + btn('exit', 'خروج', 'it-soft tl-gap') + '</div></div>');
    if (!my) return;
    const draw = () => {
      const s = my.s;
      $q('.fl-dirs').innerHTML = (s.backup_dirs || []).map((d) => '<li dir="ltr">' + esc(d) + '</li>').join('');
      $q('.fl-keep').textContent = 'بيفضل آخر ' + u.num(s.backup_keep) + ' نسخ في كل مكان، والأقدم بيتمسح. ' +
        (s.backup_every_hours ? 'وبتتعمل لوحدها كل ' + u.num(s.backup_every_hours) + ' ساعة. ' : '') + 'الأماكن بتتغير من «اعدادات فلاى».';
      $q('.fl-bstate').innerHTML = backupState(s);
      setOff('run', !!s.backup_pending);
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
    my.home = () => { const b = $q('[data-act="run"]'); if (b && !b.disabled) b.focus({ preventScroll: true }); };
    my.click = (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const a = b.getAttribute('data-act');
      if (a === 'exit') u.closeWindow(); else if (a === 'run') run();
    };
    my.keys = () => false;
    my.home();
    refresh();
  }

  window.AgzaScreens.users = users;
  window.AgzaScreens.jobtypes = jobtypes;
  window.AgzaScreens.employees = (u) => staffCards(u, 'employee');
  window.AgzaScreens.delivery = (u) => staffCards(u, 'delivery');
  window.AgzaScreens.settings = settings;
  window.AgzaScreens.backup = backup;

  // الكيبورد: الشباك الصغير اللي فوق ياخد المفاتيح الأول (وEsc يقفله هو بس)
  document.addEventListener('keydown', (e) => {
    if (!ui || !mine() || e.isComposing) return;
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
})();
