// أجزا (2026-12-30): كود التفعيل (نسخة التسطيب بس، AGZA_EDITION.product). القاعدة نفسها في الدفتر: 202612302200_agza_activation.sql.
//   الشريط الأصفر فوق: فاضل كام يوم. شاشة الكود: كود الطلب (مربع للكاميرا أو نسخ) وخانة الرد. «بعدين، كمّل شغل» طول ما فيه أيام.
//   المهلة خلصت: الشاشة بتقفل بعد ما الفاتورة المفتوحة تخلص (الدفتر بيقفل لوحده بعدها بنص ساعة). «نسيت كلمة السر؟» بنفس الطريقة.
// بتشتغل في agza.html وفي أول تشغيل (setup.html)، ومن غير دخول. window.AgzaLock
(function () {
  'use strict';
  const ED = window.AGZA_EDITION || {};
  if (!ED.product) { window.AgzaLock = null; return; }
  const RPC = '/rest/v1/rpc/';
  let st = null, box = null, timer = 0, host = {}, seen = false, pass = null;

  function h(tag, at, kids) {
    const e = document.createElement(tag);
    Object.keys(at || {}).forEach((k) => { if (k === 'text') e.textContent = at[k]; else if (k === 'html') e.innerHTML = at[k]; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), at[k]); else if (at[k] === true) e.setAttribute(k, ''); else if (at[k] != null && at[k] !== false) e.setAttribute(k, at[k]); });
    [].concat(kids || []).forEach((x) => { if (x != null) e.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
    return e;
  }
  function rpc(name, body) {
    return fetch(RPC + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify(body || {}) })
      .then((r) => r.json().catch(() => null).then((j) => { if (!r.ok) throw new Error((j && (j.error || j.message)) || 'الدفتر مش بيرد'); if (j && j.error) throw new Error(j.error); return j; }),
        () => { throw new Error('الدفتر مش بيرد: البرنامج شغال على الجهاز ده؟'); });
  }
  const p2 = (n) => String(n).padStart(2, '0');
  const day = (t) => { const d = new Date(t); return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear(); };
  const hour = (t) => { const d = new Date(t), x = d.getHours(); return (x % 12 || 12) + ':' + p2(d.getMinutes()) + (x < 12 ? ' الصبح' : x < 17 ? ' العصر' : ' بالليل'); };
  const stamp = (t) => { const d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const days = (n) => (n <= 0 ? 'النهارده آخر يوم' : n === 1 ? 'فاضل يوم واحد' : n === 2 ? 'فاضل يومين' : n <= 10 ? 'فاضل ' + n + ' أيام' : 'فاضل ' + n + ' يوم');
  const groups = (c) => c.match(/.{4}/g) || [];
  const WHY = { trial: 'نسخة تجربة', maint: 'صيانة', reinstall: 'اتمسح واتنزّل تاني', clock: 'الساعة اتغيّرت بالإيد', owner: 'كلمة سر المالك', maintpw: 'كلمة سر الصيانة' };
  function reason(r) {
    if (r.kind === 'maint') return 'اتعمله صيانة يوم ' + day(r.at) + ' الساعة ' + hour(r.at);
    if (r.kind === 'clock') return 'ساعة الجهاز اتغيّرت بالإيد' + (r.note ? ' (' + r.note + ')' : '');
    if (r.kind === 'reinstall') return 'البرنامج اتمسح من الجهاز ده واتنزّل تاني';
    return st.locked ? 'أيام التجربة خلصت' : 'نسخة تجربة';
  }

  // ------------------------------------------------------------ الرسالة اللي بتتبعت واتساب (السيرفر بيقرا السطور دي بأساميها)
  function message(o, short) {
    const l = [];
    if (!short) l.push('محتاج كود أجزا');
    if (o.pharmacy) l.push('الصيدلية: ' + o.pharmacy);
    if (o.phone) l.push('موبايل المالك: ' + o.phone);
    if (!short) l.push('السبب: ' + o.why.map((k) => WHY[k] || k).join('، '));
    if (o.who) l.push('مين: ' + o.who);
    if (o.at) l.push('إمتى: ' + stamp(o.at));
    if (o.what) l.push('اتعمل إيه: ' + o.what);
    if (!short) l.push('الجهاز: ' + o.device);
    const g = groups(o.code);
    l.push(short ? 'الكود: ' + o.code : 'الكود:\n' + g.slice(0, 5).join('-') + '\n' + g.slice(5).join('-'));
    return l.join('\n');
  }
  const link = (t) => 'https://wa.me/' + (ED.wa || '') + '?text=' + encodeURIComponent(t);
  const tel = (ED.wa || '').replace(/^20/, '0');
  // المربع: الرسالة كلها لو تتشاف بالكاميرا، ومن غير «اتعمل إيه» لو طويلة
  function square(o) {
    const q = window.AgzaQr; if (!q) return '';
    for (const x of [o, Object.assign({}, o, { what: '' }), { code: o.code, why: [], device: o.device }]) { const m = link(message(x, true)); if (m.length <= 780) return q.svg(m); }
    return '';
  }
  function copy(text, b) {
    const ok = () => { const t = b.textContent; b.textContent = 'اتنسخت: الزقها في الواتساب'; setTimeout(() => { b.textContent = t; }, 2500); };
    const old = () => { const a = h('textarea', { style: 'position:fixed;opacity:0' }); a.value = text; box.appendChild(a); a.select(); try { document.execCommand('copy'); ok(); } catch (e) { b.textContent = 'مااتنسخش: صوّر المربع'; } a.remove(); b.focus(); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, old); else old();
  }
  function send(o) {
    const b = h('button', { type: 'button', text: 'انسخ الرسالة', onclick: () => copy(message(o), b) });
    return h('div', { 'class': 'lk-send' }, [h('div', { 'class': 'lk-qr' }, [h('div', { 'class': 'lk-sq', html: square(o) }), h('div', { 'class': 'lk-code', dir: 'ltr', 'data-code': o.code }, groups(o.code).reduce((a, x, i) => { if (i % 2) a[a.length - 1].textContent += '-' + x; else a.push(h('div', { text: x })); return a; }, []))]), b, tel ? h('p', { 'class': 'lk-wa' }, ['رقم الواتساب: ', h('b', { dir: 'ltr', text: tel })]) : null]);
  }
  // خانة الأرقام: عربي أو إنجليزي، وبتتكتب 5 و5
  function digits(id, first) {
    const i = h('input', { id: id, 'class': 'lk-num', dir: 'ltr', inputmode: 'numeric', autocomplete: 'off', maxlength: 14, 'data-first': first, 'aria-label': 'كود الرد', placeholder: '00000 00000' });
    i.addEventListener('input', () => { const d = i.value.replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 1632).replace(/\D/g, '').slice(0, 10); i.value = d.length > 5 ? d.slice(0, 5) + ' ' + d.slice(5) : d; });
    return i;
  }

  // ------------------------------------------------------------ الشاشة نفسها
  function open(kids, sub, wide) {
    if (box) box.remove();
    box = h('div', { 'class': 'lk', role: 'dialog', 'aria-modal': 'true' }, [h('div', { 'class': 'lk-logo', dir: 'ltr', text: 'Agza' }), h('div', { 'class': 'lk-sub', text: sub || (st && st.pharmacy) || '' }), h('section', { 'class': 'lk-card' + (wide ? ' wide' : '') }, kids),
      h('div', { 'class': 'lk-sign', dir: 'ltr', html: 'Agza <small>tm</small>' })]);
    document.body.appendChild(box); document.documentElement.classList.add('lk-on');
    const f = box.querySelector('[data-first]'); if (f) f.focus();
    return box;
  }
  function close() { if (box) box.remove(); box = null; pass = null; document.documentElement.classList.remove('lk-on'); if (host.back) host.back(); }
  // المفاتيح والشاشة مفتوحة: مفيش اختصار يشتغل من ورا
  window.addEventListener('keydown', (e) => {
    if (!box) return;
    if (!box.contains(e.target)) { const f = box.querySelector('[data-first], button'); if (f) f.focus(); e.preventDefault(); }
    e.stopImmediatePropagation();
    if (box.agKey && box.agKey(e)) return;
    if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); const x = box.querySelector('[data-esc]'); if (x) x.click(); return; }
    if (/^F\d+$/.test(e.key) || ((e.ctrlKey || e.altKey) && !/^[acvxz]$/i.test(e.key) && !/^Key[ACVXZ]$/.test(e.code || ''))) { e.preventDefault(); return; }
    // الشاشة وقفت الحدث، فزرار الـEnter والـTab بيشتغلوا من هنا
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); const f = e.target.closest('form'); if (f) f.requestSubmit ? f.requestSubmit() : f.querySelector('[type=submit]').click(); }
    // Tab بيلف جوه الشاشة: مابيخرجش للي وراها
    if (e.key === 'Tab') { const f = [].filter.call(box.querySelectorAll('button, input, select, [tabindex="0"]'), (x) => !x.disabled && x.offsetParent); const i = f.indexOf(document.activeElement); if (f.length && ((e.shiftKey && i <= 0) || (!e.shiftKey && i === f.length - 1))) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
  }, true);

  function card() {
    const a = st && st.ask; if (!a) return;
    const o = { pharmacy: st.pharmacy, phone: st.phone, why: a.reasons.map((r) => r.kind), who: a.who, what: a.what, at: a.reasons.map((r) => r.at).sort()[0], device: st.device, code: a.code };
    const err = h('p', { 'class': 'lk-err', role: 'alert' }), num = digits('lkReply', true), go = h('button', { 'class': 'main', type: 'submit', text: 'فعّل أجزا' });
    const left = st.locked ? h('b', { text: 'أجزا مقفول لحد ما الكود يتكتب.' }) : h('b', { text: days(a.days) + '، ' });
    const f = h('form', { novalidate: true, onsubmit: (e) => {
      e.preventDefault(); err.textContent = '';
      if (num.value.replace(/\D/g, '').length !== 10) { err.textContent = 'كود الرد 10 أرقام'; num.focus(); return; }
      go.disabled = true;
      rpc('lic_activate', { p_code: num.value }).then((s) => { st = s; done(); }, (x) => { go.disabled = false; err.textContent = x.message; num.select(); num.focus(); });
    } }, [h('h2', { text: '2. اكتب الكود اللي هيرد عليك' }), h('p', { text: '10 أرقام، بتشتغل على الجهاز ده بس.' }), num, err, go,
      st.locked ? null : h('button', { type: 'button', 'data-esc': true, text: 'بعدين، كمّل شغل', onclick: close })]);
    const b = open([h('h1', { text: 'أجزا محتاج كود تفعيل' }), h('p', { 'class': 'lk-why' }, [h('b', { text: 'السبب: ' }), a.reasons.map(reason).join('، و') + '. ', left, st.locked ? '' : 'وبعدها مش هيفتح غير بالكود.']),
      h('div', { 'class': 'lk-two' }, [h('div', {}, [h('h2', { text: '1. ابعت الكود ده واتساب' }), h('p', { text: 'صوّر المربع بالموبايل: الواتساب بيفتح والرسالة مكتوبة، ابعتها.' }), send(o)]), f]),
      h('p', { 'class': 'lk-safe', text: 'الداتا والفواتير محفوظة زي ما هي، سواء اتكتب الكود أو لأ.' })], null, true);
    b.dataset.kind = st.locked ? 'locked' : 'ask';
  }
  function done() {
    bar();
    open([h('h1', { text: 'أجزا اتفعّل' }), h('p', { text: st.cloud ? 'النسخة السحابية شغالة لحد ' + day(st.cloud_until) + '. والبرنامج نفسه مفتوح على طول.' : 'مفتوح على طول على الجهاز ده.' }),
      h('button', { 'class': 'main', type: 'button', 'data-first': true, 'data-esc': true, text: 'كمّل شغل', onclick: () => { close(); if (host.opened) host.opened(); } })]).dataset.kind = 'done';
  }

  // ------------------------------------------------------------ الشريط الأصفر
  function bar() {
    const at = document.querySelector('#app .ag-desk') || null; let el = document.getElementById('lkBar');
    if (!at || !host.bar) return;
    let text = null, btn = null;
    if (st && st.ask) {
      const a = st.ask, k = a.reasons.map((r) => r.kind);
      text = [h('b', { text: (k.indexOf('trial') >= 0 ? 'نسخة تجربة: ' : 'محتاج كود تفعيل: ') + days(a.days) + '.' }), ' بعدها أجزا مش هيفتح غير بكود التفعيل.']; btn = 'هات كود التفعيل';
    } else if (st && st.cloud && st.cloud_days <= 5) text = [h('b', { text: 'النسخة السحابية: ' + days(Math.max(0, st.cloud_days - 1)) + '.' }), ' لو ما اتجددتش هترجع مستقلة، والبيع والحسابات شغالين زي ما هم.'];
    const sess = host.session && host.session();
    const by = sess && sess.by;
    if (by) { text = [h('b', { text: 'صيانة: ' + by + ' داخل بيوزر ' + (sess.name || sess.username) + '.' })]; btn = 'رجوع لشاشة الصيانة'; }
    if (!text) { if (el) el.remove(); return; }
    const n = h('div', { id: 'lkBar', 'class': 'lk-bar', role: 'status' }, [h('span', {}, text), btn ? h('button', { type: 'button', text: btn, onclick: () => { if (by) host.leave(); else card(); } }) : null]);
    if (el) el.replaceWith(n); else at.parentNode.insertBefore(n, at);
  }

  // ------------------------------------------------------------ كل دقيقة، وأول ما الشاشة تفتح
  function look() {
    clearTimeout(timer); timer = setTimeout(look, 60000);
    return rpc('lic_status').then((s) => {
      const before = st; st = s || null;
      if (!st || !st.on) { bar(); return st; }
      bar();
      if (st.locked) { if (!box || (box.dataset.kind !== 'locked' && !pass)) { if (st.hard || !host.busy || !host.busy()) card(); } }
      else if (box && box.dataset.kind === 'locked') { close(); if (host.opened) host.opened(); }
      else if (box && box.dataset.kind === 'ask' && before && before.ask && st.ask && before.ask.code !== st.ask.code) card();
      return st;
    }, () => null);
  }
  // أول ما حد يدخل: الشاشة بتظهر مرة لو فيه صيانة أو ساعة أو التجربة قربت تخلص
  function started() {
    seen = false; host.bar = true;
    return look().then((s) => { if (s && s.ask && !s.locked && !box && !seen && !(host.busy && host.busy()) && !(host.session && (host.session() || {}).by) && (s.ask.days <= 3 || s.ask.reasons.some((r) => r.kind !== 'trial'))) { seen = true; card(); } });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });

  // ------------------------------------------------------------ «نسيت كلمة السر؟»
  function forgot() {
    pass = 'pick';
    open([h('h1', { text: 'نسيت كلمة السر؟' }), h('p', { text: 'كلمة سر مين؟' }),
      h('button', { 'class': 'main', type: 'button', 'data-first': true, text: 'المالك', onclick: () => password('owner') }), h('button', { type: 'button', text: 'موظف الصيانة', onclick: () => password('maint') }),
      h('p', { 'class': 'lk-safe', text: 'الكاشير أو الصيدلي: المالك بيغيّرها له من «برنامج المستخدمين».' }), h('button', { type: 'button', 'class': 'link', 'data-esc': true, text: 'رجوع', onclick: close })]);
  }
  function password(who) {
    pass = who;
    rpc('lic_password_ask', { p_who: who }).then((r) => {
      const err = h('p', { 'class': 'lk-err', role: 'alert' }), num = digits('lkReply', true), go = h('button', { 'class': 'main', type: 'submit', text: 'غيّر كلمة السر' });
      const fld = (id, label, at) => { const i = h('input', Object.assign({ id: id, dir: 'ltr', maxlength: 72 }, at)); return { box: h('label', {}, [label, i]), i: i }; };
      const name = fld('lkName', 'اسمك', { dir: 'rtl', maxlength: 80, autocomplete: 'off' }), user = fld('lkUser', 'اسم الدخول (إنجليزي)', { maxlength: 40, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }),
        p = fld('lkNew', 'كلمة السر الجديدة', { type: 'password', autocomplete: 'new-password' }), q = fld('lkNew2', 'كلمة السر تاني', { type: 'password', autocomplete: 'new-password' });
      const o = { pharmacy: r.pharmacy, phone: r.phone, why: [who === 'owner' ? 'owner' : 'maintpw'], at: r.at, device: r.device, code: r.code };
      const f = h('form', { novalidate: true, onsubmit: (e) => {
        e.preventDefault(); err.textContent = '';
        const bad = num.value.replace(/\D/g, '').length !== 10 ? [num, 'كود الرد 10 أرقام'] : who === 'maint' && name.i.value.trim().length < 2 ? [name.i, 'اكتب اسمك'] : who === 'maint' && !r.has && !/^[a-z0-9_.-]{3,40}$/i.test(user.i.value.trim()) ? [user.i, 'اسم الدخول: حروف إنجليزي أو أرقام، من 3 لحد 40'] : !p.i.value ? [p.i, 'اكتب كلمة السر الجديدة'] : p.i.value !== q.i.value ? [q.i, 'كلمة السر والمرة التانية مش زي بعض'] : null;
        if (bad) { err.textContent = bad[1]; bad[0].focus(); return; }
        go.disabled = true;
        rpc('lic_password_set', { p_who: who, p_code: num.value, p_new: p.i.value, p_name: name.i.value.trim() || null, p_username: user.i.value.trim().toLowerCase() || null }).then((x) => {
          open([h('h1', { text: 'كلمة السر اتغيّرت' }), h('p', {}, ['اسم الدخول: ', h('b', { dir: 'ltr', text: x.username })]), h('button', { 'class': 'main', type: 'button', 'data-first': true, 'data-esc': true, text: 'ادخل', onclick: () => { close(); if (host.user) host.user(x.username); } })]);
        }, (x) => { go.disabled = false; err.textContent = x.message; });
      } }, [h('h2', { text: '2. اكتب الكود اللي هيرد عليك' }), num, who === 'maint' ? name.box : null, who === 'maint' && !r.has ? user.box : null, p.box, q.box, err, go, h('button', { type: 'button', 'data-esc': true, text: 'رجوع', onclick: close })]);
      open([h('h1', { text: who === 'owner' ? 'كلمة سر جديدة للمالك' : 'كلمة سر جديدة للصيانة' }),
        h('p', { text: who === 'owner' ? (r.phone ? 'كود الرد بيوصل على موبايل المالك اللي آخره ' + r.phone.slice(-3) + '.' : 'مفيش موبايل متسجل للمالك: كود الرد بيوصل بعد ما نتأكد إنه هو.') : 'موظف جديد بيستلم الصيانة، أو نفس الموظف نسي كلمة السر.' }),
        h('div', { 'class': 'lk-two' }, [h('div', {}, [h('h2', { text: '1. ابعت الكود ده واتساب' }), h('p', { text: 'صوّر المربع بالموبايل: الواتساب بيفتح والرسالة مكتوبة، ابعتها.' }), send(o)]), f])], r.pharmacy, true);
    }, (x) => { open([h('h1', { text: 'مانفعش' }), h('p', { text: x.message }), h('button', { type: 'button', 'data-first': true, 'data-esc': true, text: 'رجوع', onclick: close })]); });
  }
  // أول دخول للمالك بكلمة السر اللي الصيانة كتبتها: كلمة سر بتاعته هو، ومحدش يعدّيها
  function firstPassword(old, change) {
    return new Promise((ok) => {
      pass = 'first';
      const err = h('p', { 'class': 'lk-err', role: 'alert' }), fld = (id, label, first) => { const i = h('input', { id: id, type: 'password', dir: 'ltr', maxlength: 72, autocomplete: 'new-password', 'data-first': first }); return { box: h('label', {}, [label, i]), i: i }; };
      const p = fld('lkNew', 'كلمة السر الجديدة', true), q = fld('lkNew2', 'كلمة السر تاني'), go = h('button', { 'class': 'main', type: 'submit', text: 'احفظ وادخل' });
      open([h('h1', { text: 'اختار كلمة سر بتاعتك' }), h('p', { text: 'اللي دخلت بيها كتبها موظف الصيانة. اختار واحدة محدش يعرفها غيرك.' }), h('form', { novalidate: true, onsubmit: (e) => {
        e.preventDefault(); err.textContent = '';
        const bad = !p.i.value ? [p.i, 'اكتب كلمة السر الجديدة'] : p.i.value === old ? [p.i, 'دي نفس كلمة السر القديمة: اختار واحدة تانية'] : p.i.value !== q.i.value ? [q.i, 'كلمة السر والمرة التانية مش زي بعض'] : null;
        if (bad) { err.textContent = bad[1]; bad[0].focus(); return; }
        go.disabled = true; change(p.i.value).then((r) => { close(); ok(r); }, (x) => { go.disabled = false; err.textContent = x.message; p.i.focus(); });
      } }, [p.box, q.box, err, go])]);
    });
  }

  window.AgzaLock = { h, rpc, open, close, look, started, card, forgot, firstPassword, days, day, hour, stamp, message, state: () => st, isOpen: () => !!box, use: (x) => { host = Object.assign(host, x); }, bar,
    refused: () => { look().then((s) => { if (s && s.locked && (!box || box.dataset.kind !== 'locked')) card(); }); }, stop: () => { host.bar = false; const e = document.getElementById('lkBar'); if (e) e.remove(); } };
})();
