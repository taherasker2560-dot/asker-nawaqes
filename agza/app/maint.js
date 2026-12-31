// أجزا (2026-12-30): «شاشة الصيانة» (نسخة التسطيب بس): اللي بيسطّب البرنامج وينقل الداتا ويصلّح. مفيهاش مبيعات ولا أرباح ولا حسابات،
// والدفتر نفسه مابيردش على يوزر الصيانة غير في اللي هنا (auth.lic_gate). window.AgzaMaint: agza.js بيندهها لما اللي داخل دوره «maint»
(function () {
  'use strict';
  const L = window.AgzaLock;
  if (!L) { window.AgzaMaint = null; return; }
  const h = L.h, ROLE = { pharmacist: 'صيدلي', cashier: 'كاشير' };
  let A = {};   // { call, token(), open(kind), enter(session), out }
  const rpc = (name, body) => A.call('/rpc/' + name, { method: 'POST', body: body || {} });
  const tool = (name, args) => rpc('maint_tool', { p_name: name, p_args: args || {} });
  const back = () => h('button', { type: 'button', 'data-esc': true, text: 'رجوع لشاشة الصيانة', onclick: home });
  const sub = () => { const s = L.state(); return (s && s.pharmacy ? s.pharmacy + ' · ' : '') + 'يوزر الصيانة'; };
  function show(title, kids, wide, dead) {
    const b = L.open([h('h1', { text: title })].concat(kids), sub(), wide !== false);
    b.dataset.kind = 'maint'; b.agDead = dead; return b;
  }
  function trouble(err) { return (e) => { if (e.message !== '401') err.textContent = e.message; }; }

  // ------------------------------------------------------------ القايمة
  function warn() {
    const s = L.state(), a = s && s.ask, m = a && a.reasons.some((r) => r.kind !== 'trial');
    return h('p', { 'class': 'lk-why' }, ['دخولك اتسجّل. ', !a ? 'أجزا هيطلب كود تفعيل جديد خلال 5 أيام.' : m ? 'أجزا هيطلب كود تفعيل جديد: ' + L.days(a.days) + '.' : 'نسخة تجربة: ' + L.days(a.days) + '، وبعدها أجزا هيطلب كود التفعيل.']);
  }
  const TILES = [
    ['نقل داتا برنامج قديم', 'ملف النسخة أو رابطها', () => { location.href = '/agza/setup/setup.html?again=1'; }], ['مراجعة الأرقام', 'بعد النقل', () => { location.href = '/agza/setup/setup.html?again=1&review=1'; }],
    ['عمل نسخة احتياطية', 'واسترجاع نسخة', () => screen('backup')], ['تحديث البرنامج', 'ينزل ويتركّب لوحده', update], ['فحص الدفتر', 'وأدوات الصيانة', check], ['الطابعة والدرج والاسكانر', 'إعدادات الجهاز', device],
    ['ادخل بيوزر عادي', 'كاشير أو صيدلي، تشوف مشكلته', users], ['سجل الصيانة', 'مين دخل وإمتى وعمل إيه', () => log()], ['خروج', 'يسلّم الجهاز للمالك', () => { L.close(); A.out(); }]];
  function home() {
    const tiles = h('div', { 'class': 'lk-tiles' }, TILES.map((t, i) => h('button', { type: 'button', 'data-first': i === 0, onclick: t[2] }, [t[0], h('small', { text: t[1] })])));
    let now = ''; try { now = sessionStorage.getItem(DONE) || ''; sessionStorage.removeItem(DONE); } catch (e) { /* مفيش تخزين */ }
    const b = show('شاشة الصيانة', [now ? h('p', { 'class': 'lk-note ok', role: 'status' }, ['أجزا اتحدّث: الإصدار ', h('b', { dir: 'ltr', text: now })]) : null, warn(), tiles, h('p', { 'class': 'lk-safe', text: 'المبيعات والأرباح والحسابات مش ظاهرة هنا.' })]);
    // الأسهم بين المربعات، والرقم = المربع
    b.agKey = (e) => {
      const f = [].slice.call(tiles.children), i = f.indexOf(document.activeElement), cols = getComputedStyle(tiles).gridTemplateColumns.split(' ').length;
      const step = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
      if (step) { e.preventDefault(); const n = i < 0 ? 0 : i + step; if (f[n]) f[n].focus(); return true; }
      if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.altKey) { e.preventDefault(); f[e.key - 1].click(); return true; }
      return false;
    };
  }
  // شاشة من شاشات البرنامج نفسه (النسخة الاحتياطية، الأدوات): بتتفتح لوحدها، ولما تتقفل بيرجع هنا
  function screen(kind) { L.close(); A.open(kind); }

  // ------------------------------------------------------------ تحديث البرنامج: دوسة واحدة. الجديد بينزل ويتركّب وأجزا يقوم تاني لوحده (agza/setup/update.ps1)
  // البرنامج كله بيقف ثواني في النص: السؤال اللي مابيتردش عليه = لسه بيقوم، مش غلط
  const DONE = 'agza.updated';
  function setup(path, post) {
    return fetch('/setup/api/' + path, { method: post ? 'POST' : 'GET', headers: { 'X-Agza': '1', Authorization: 'Bearer ' + A.token() }, cache: 'no-store', body: post ? '{}' : undefined })
      .then((r) => r.json().catch(() => ({})).then((j) => { if (r.ok) return j; throw Object.assign(new Error(j.error || 'أجزا مش بيرد'), { code: r.status }); }), () => { throw Object.assign(new Error('أجزا مش بيرد. اقفل الشباك وافتح أجزا من الأيقونة تاني'), { code: 0 }); });
  }
  function update() {
    const have = (window.AGZA_EDITION || {}).version || '—', bar = h('i'), step = h('p', { 'class': 'lk-note', role: 'status', text: 'بيشوف آخر إصدار' });
    const b = show('تحديث البرنامج', [h('p', {}, ['الإصدار اللي على الجهاز: ', h('b', { dir: 'ltr', text: have })]), h('div', { 'class': 'lk-prog', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }, [bar]), step,
      h('p', { 'class': 'lk-safe', text: 'أجزا هيقف ثواني ويفتح تاني لوحده. الدفتر والإعدادات واليوزرات زي ما هم. ماتقفلش الجهاز.' })], false);
    const end = (title, kids) => { if (b.isConnected) show(title, kids, false); };
    const stop = (e) => end('التحديث وقف', [h('p', { 'class': 'lk-err', role: 'alert', text: e.message }), h('button', { 'class': 'main', type: 'button', 'data-first': true, text: 'جرّب تاني', onclick: update }), back()]);
    let lost = 0;
    const ask = () => { if (b.isConnected) setTimeout(() => setup('job').then(look, (e) => {
      if (e.code === 401 || e.code === 423) return location.reload();
      if (!lost) lost = Date.now(); if (Date.now() - lost > 12 * 60000) return stop(new Error('أجزا طوّل ومارجعش. اقفل الشباك وافتح أجزا من الأيقونة'));
      step.textContent = 'أجزا بيقوم على الإصدار الجديد'; ask();
    }), 900); };
    const look = (j) => {
      lost = 0; const r = j.result || {};
      if (j.state === 'running') { bar.style.width = Math.max(2, j.pct || 0) + '%'; bar.parentNode.setAttribute('aria-valuenow', Math.round(j.pct || 0)); if (j.step) step.textContent = j.step; return ask(); }
      if (j.state !== 'done') return stop(new Error(j.error || 'التحديث وقف: جرّب تاني'));
      if (r.same) return end('تحديث البرنامج', [h('p', { 'class': 'lk-note ok', role: 'status' }, ['عندك آخر إصدار: ', h('b', { dir: 'ltr', text: r.version })]), h('button', { type: 'button', 'data-first': true, 'data-esc': true, text: 'رجوع لشاشة الصيانة', onclick: home })]);
      bar.style.width = '100%'; step.textContent = 'أجزا اتحدّث: ' + r.version; try { sessionStorage.setItem(DONE, r.version); } catch (e) { /* مفيش تخزين */ }
      setTimeout(() => location.reload(), 700);
    };
    // الشباك اتقفل والتحديث شغال: دوسة تانية بترجع لنفس الشريط
    setup('update', true).then(ask, (e) => { if (e.code !== 409) return stop(e); setup('job').then((j) => { if (j.state === 'running' && j.kind === 'update') look(j); else stop(e); }, () => stop(e)); });
  }

  // ------------------------------------------------------------ فحص الدفتر: سليم ولا لأ، من غير أرقام
  function check() {
    const box = h('div', { 'class': 'lk-list', tabindex: 0 }, [h('table', {}, [h('tbody', {}, [h('tr', {}, [h('td', { text: 'بيراجع الدفتر… (على حسب حجمه)' })])])])]), err = h('p', { 'class': 'lk-err', role: 'alert' }), sum = h('p', { 'class': 'lk-note', role: 'status' });
    const b = show('فحص الدفتر', [h('p', { text: 'أجزا بيراجع حساباته بنفسه: الأرصدة والحسابات والخزن والترقيم.' }), box, sum, err, h('button', { type: 'button', 'data-first': true, text: 'أدوات الصيانة', onclick: () => screen('admintools') }), back()]);
    tool('check').then((r) => {
      if (!b.isConnected) return;
      const list = r || [], bad = list.filter((x) => !x.ok).length;
      box.querySelector('tbody').replaceChildren.apply(box.querySelector('tbody'), list.map((x) => h('tr', {}, [h('td', { text: x.name }), h('td', { 'class': x.ok ? 'ok' : 'no', text: x.ok ? 'سليم' : 'فيه مشكلة' })])));
      sum.className = 'lk-note ' + (bad ? 'no' : 'ok'); sum.textContent = bad ? 'فيه ' + bad + ' من ' + list.length + ' محتاج يتراجع' : 'الدفتر سليم: ' + list.length + ' فحص';
    }).catch(trouble(err));
  }

  // ------------------------------------------------------------ الطابعة والدرج والاسكانر (الجهاز ده)
  function device() {
    const D = window.AgzaDrawer, c = D.conf(), note = h('p', { 'class': 'lk-note', role: 'status' });
    const say = (t, bad) => { note.className = 'lk-note ' + (bad ? 'no' : 'ok'); note.textContent = t; };
    const on = h('input', { type: 'checkbox', id: 'lkDrawer' }); on.checked = c.on;
    const list = D.PORTS.slice(); if (!list.some((x) => x[0] === c.port)) list.push([c.port, c.port.toUpperCase()]);
    const port = h('select', { id: 'lkPort' }, list.map((x) => h('option', { value: x[0], text: x[1] }))); port.value = c.port;
    const prn = h('select', { id: 'lkPrinter' }, [h('option', { value: '', text: 'الطابعة الافتراضية للجهاز' }), c.printer ? h('option', { value: c.printer, text: c.printer }) : null]); prn.value = c.printer;
    const pbox = h('label', {}, ['طابعة الإيصالات', prn]);
    const cur = () => ({ on: on.checked, port: port.value, printer: prn.value });
    const save = () => { D.save(cur()); pbox.hidden = port.value !== 'printer'; };
    [on, port, prn].forEach((x) => x.addEventListener('change', () => { save(); say('اتحفظ على الجهاز ده'); }));
    pbox.hidden = c.port !== 'printer';
    const scan = h('input', { id: 'lkScan', dir: 'ltr', autocomplete: 'off', placeholder: 'وجّه الاسكانر على أي باركود' });
    let t0 = 0; scan.addEventListener('input', () => { if (scan.value.length === 1) t0 = Date.now(); });
    const b = show('الطابعة والدرج والاسكانر', [h('div', { 'class': 'lk-two' }, [
      h('div', {}, [h('h2', { text: 'الطابعة' }), h('p', { text: 'الورقة فيها عربي وباركود. الويندوز بيطبع على الطابعة الافتراضية للجهاز.' }), h('button', { type: 'button', 'data-first': true, text: 'اطبع ورقة تجربة', onclick: () => { window.AgzaReceipt.printTest((L.state() || {}).pharmacy || '', () => scan.focus()); say('اتبعتت للطابعة'); } }),
        h('h2', { style: 'margin-top:20px', text: 'الاسكانر' }), h('form', { onsubmit: (e) => { e.preventDefault(); const v = scan.value.trim(); if (!v) return; say('الاسكانر شغال: قرا ' + v + (Date.now() - t0 < 60 * v.length + 200 ? '' : '. اتكتب ببطء زي الكيبورد')); scan.value = ''; } }, [scan])]),
      h('div', {}, [h('h2', { text: 'درج النقدية' }), h('label', {}, [on, ' يتفتح لوحده بعد البيع النقدي']), h('label', {}, ['متوصل بـ', port]), pbox,
        h('button', { type: 'button', text: 'افتح الدرج دلوقتي', onclick: (e) => { const x = e.currentTarget; x.disabled = true; D.open(Object.assign(cur(), { on: true })).then((r) => { x.disabled = false; say(r.ok ? 'الإشارة وصلت للدرج: المفروض يكون اتفتح' : r.error, !r.ok); }); } })])]), note, back()]);
    D.ports().then((r) => { if (b.isConnected) ((r && r.printers) || []).forEach((n) => { const x = n && n.name ? n.name : n; if (x && x !== c.printer) prn.appendChild(h('option', { value: x, text: x })); }); }).catch(() => { if (b.isConnected) say(D.NOAPP, true); });
  }

  // ------------------------------------------------------------ ادخل بيوزر عادي
  function users() {
    const err = h('p', { 'class': 'lk-err', role: 'alert' }), body = h('tbody'), box = h('div', { 'class': 'lk-list' }, [h('table', {}, [h('thead', {}, [h('tr', {}, ['الاسم', 'اسم الدخول', 'الدور', ''].map((x) => h('th', { text: x })))]), body])]);
    const b = show('ادخل بيوزر عادي', [h('p', { text: 'بتشوف البرنامج زي ما هو شايفه، لمدة ساعتين. الدخول بيتسجل باسمك. المالك والمشرف مش هنا.' }), box, err, back()]);
    rpc('maint_users').then((list) => {
      if (!b.isConnected) return;
      if (!list || !list.length) { box.remove(); err.textContent = 'مفيش كاشير ولا صيدلي متسجل على البرنامج'; b.querySelector('[data-esc]').focus(); return; }
      list.forEach((u) => body.appendChild(h('tr', {}, [h('td', { dir: 'auto', text: u.name }), h('td', { dir: 'ltr', text: u.username }), h('td', { text: ROLE[u.role] || u.role }), h('td', {}, [h('button', { type: 'button', 'class': 'lk-go', text: 'ادخل', onclick: (e) => {
        const x = e.currentTarget; x.disabled = true; err.textContent = '';
        rpc('maint_enter', { p_id: u.id }).then((s) => { L.close(); A.enter(s); }).catch((er) => { x.disabled = false; trouble(err)(er); });
      } })])])));
      const f = body.querySelector('button'); if (f) f.focus();
    }).catch(trouble(err));
  }

  // ------------------------------------------------------------ سجل الصيانة (وللمالك من «عن البرنامج»)
  function log(close) {
    const err = h('p', { 'class': 'lk-err', role: 'alert' }), body = h('tbody'), box = h('div', { 'class': 'lk-list', tabindex: 0, 'data-first': true }, [h('table', {}, [h('thead', {}, [h('tr', {}, ['إمتى', 'مين', 'عمل إيه'].map((x) => h('th', { text: x })))]), body])]);
    const kids = [box, err, close ? h('button', { type: 'button', 'data-esc': true, text: 'رجوع', onclick: () => L.close() }) : back()];
    const b = close ? L.open([h('h1', { text: 'سجل الصيانة' })].concat(kids), null, true) : show('سجل الصيانة', kids);
    rpc('maint_log_list', {}).then((list) => {
      if (!b.isConnected) return;
      body.append.apply(body, (list || []).length ? list.map((x) => h('tr', {}, [h('td', { dir: 'ltr', text: L.stamp(x.at) }), h('td', { dir: 'auto', text: x.who }), h('td', { dir: 'auto', text: x.what })])) : [h('tr', {}, [h('td', { colspan: 3, text: 'لسه محدش عمل صيانة' })])]);
    }).catch(trouble(err));
  }

  window.AgzaMaint = { start: (a) => { A = a; document.documentElement.classList.add('ag-maint'); L.look().then(home); }, home, log: (call) => { A.call = call; log(true); }, stop: () => document.documentElement.classList.remove('ag-maint') };
})();
