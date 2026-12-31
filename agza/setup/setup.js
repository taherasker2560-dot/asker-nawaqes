// أجزا (نسخة التسطيب): أول تشغيل، وموظف الصيانة هو اللي بيعمله. يوزر الصيانة ← الصيدلية وحساب المالك ← الداتا (نسخة أي برنامج، رابط، أو فاضي) ← المراجعة ← التسليم.
// من شاشة الصيانة بعد كده: ?again=1 = نقل داتا، ومعاها &review=1 = أرقام آخر نقل. مقفول ومحتاج كود (اتمسح واتنزّل تاني) = شاشة الكود الأول (lock.js).
// الشغل نفسه في الخلفية (import.ps1): لو الشباك اتقفل واتفتح تاني بيكمّل من نفس المكان
(function () {
  'use strict';
  var API = '/setup/api/', KEY = 'agza.session', card = document.getElementById('card'), steps = document.getElementById('steps');
  var again = /[?&]again\b/.test(location.search), look = /[?&]review\b/.test(location.search), L = window.AgzaLock, timer = null, token = '', worked = false, replace = false, stopped = false;
  try { token = (JSON.parse(localStorage.getItem(KEY) || 'null') || {}).token || ''; } catch (e) { /* مفيش تخزين */ }

  function h(tag, at, kids) {
    var e = document.createElement(tag);
    Object.keys(at || {}).forEach(function (k) { if (k === 'text') e.textContent = at[k]; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), at[k]); else if (at[k] === true) e.setAttribute(k, ''); else if (at[k] !== false && at[k] != null) e.setAttribute(k, at[k]); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function show(step, kids, wide) {
    clearTimeout(timer);
    [].forEach.call(steps.children, function (li, i) { li.className = i === step - 1 ? 'on' : ''; if (i === step - 1) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    card.className = 'card' + (wide ? ' wide' : ''); card.textContent = '';
    kids.forEach(function (k) { if (k) card.appendChild(k); });
    var f = card.querySelector('[data-first]'); if (f) f.focus();
  }
  function call(path, body, method) {
    var o = { method: method || (body === undefined ? 'GET' : 'POST'), headers: { 'X-Agza': '1' }, cache: 'no-store' };
    if (token) o.headers.Authorization = 'Bearer ' + token; if (replace) o.headers['X-Agza-Replace'] = '1';
    if (body !== undefined) o.body = JSON.stringify(body);
    return fetch(API + path, o).catch(function () { throw new Error('أجزا مش بيرد. اقفل الشباك وافتح أجزا من الأيقونة تاني'); }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (r.ok) return j; if (r.status === 423 && L) L.refused(); var e = new Error(j.error || 'أجزا مش بيرد. اقفل الشباك وافتح أجزا من الأيقونة تاني'); e.code = r.status; e.work = j.work; throw e; });
    });
  }
  function err() { return h('p', { 'class': 'err', role: 'alert' }); }
  function field(label, at, small) { var i = h('input', at); return { box: h('div', {}, [h('label', { 'for': at.id }, [label, small ? h('small', { text: ' ' + small }) : null]), i]), i: i }; }
  function num(v) { return v == null ? '' : Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function open() { location.replace('/agza.html'); }
  function keep(r, u) {
    token = r.token;
    try { localStorage.setItem(KEY, JSON.stringify({ token: r.token, name: r.name, role: r.role, username: u, menus: r.menus || null, perms: r.perms || {}, log_id: r.log_id || null, at: Date.now() })); } catch (e) { /* مفيش تخزين */ }
  }
  function login(u, p) {
    return fetch('/rest/v1/rpc/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) }).then(function (r) { return r.json(); }).then(function (r) {
      if (!r || !r.token) throw new Error((r && r.error) || 'اسم المستخدم أو كلمة السر غلط'); keep(r, u); return r;
    });
  }

  var USER = 'اسم الدخول: حروف إنجليزي أو أرقام، من 3 لحد 30، من غير مسافات', uname = /^[A-Za-z0-9._-]{3,30}$/;
  function form(kids, b, check, go) {
    var e = err();
    return h('form', { novalidate: true, onsubmit: function (ev) {
      ev.preventDefault(); e.textContent = ''; var bad = check();
      if (bad) { e.textContent = bad[1]; bad[0].i.focus(); return; }
      b.disabled = true; go().catch(function (x) { b.disabled = false; e.textContent = x.message; });
    } }, kids.concat([e, b]));
  }
  // ------------------------------------------------------------ 1 يوزر الصيانة
  function maint() {
    var name = field('اسمك', { id: 'fMName', maxlength: 80, 'data-first': true, autocomplete: 'off' }), user = field('اسم الدخول', { id: 'fMUser', dir: 'ltr', maxlength: 30, autocomplete: 'username', autocapitalize: 'off', spellcheck: 'false' }, '(إنجليزي)'),
      p1 = field('كلمة السر', { id: 'fMP1', type: 'password', dir: 'ltr', autocomplete: 'new-password' }, '(8 حروف أو أكتر)'), p2 = field('كلمة السر تاني', { id: 'fMP2', type: 'password', dir: 'ltr', autocomplete: 'new-password' });
    show(1, [h('h1', { text: 'موظف الصيانة' }), h('p', { text: 'اعمل يوزر الصيانة بتاعك على الجهاز ده. بيه بتنقل الداتا وبتظبط الجهاز، ومابيشوفش المبيعات ولا الأرباح. المالك ليه حساب تاني في الخطوة الجاية.' }),
      form([h('div', { 'class': 'two' }, [name.box, user.box, p1.box, p2.box])], h('button', { 'class': 'main', type: 'submit', text: 'كمّل' }), function () {
        return name.i.value.trim().length < 2 ? [name, 'اكتب اسمك'] : !uname.test(user.i.value.trim()) ? [user, USER] : p1.i.value.length < 8 ? [p1, 'كلمة السر: 8 حروف أو أكتر'] : p1.i.value !== p2.i.value ? [p2, 'كلمة السر والمرة التانية مش زي بعض'] : null;
      }, function () { var u = user.i.value.trim().toLowerCase(), p = p1.i.value; return call('maint', { name: name.i.value, username: u, password: p }).then(function () { return login(u, p); }).then(pharmacy); })]);
  }

  // ------------------------------------------------------------ 2 الصيدلية وحساب المالك
  function pharmacy() {
    var ph = field('اسم الصيدلية', { id: 'fPh', maxlength: 80, 'data-first': true, autocomplete: 'off' }),
      tel = field('تليفون الصيدلية', { id: 'fTel', dir: 'ltr', inputmode: 'tel', maxlength: 20, autocomplete: 'off' }, '(لو حابب، بيتطبع على الفاتورة)'), ad = field('العنوان', { id: 'fAd', maxlength: 300, autocomplete: 'off' }, '(لو حابب)'),
      name = field('اسم المالك', { id: 'fName', maxlength: 80, autocomplete: 'off' }), mob = field('موبايل المالك', { id: 'fMob', dir: 'ltr', inputmode: 'tel', maxlength: 16, autocomplete: 'off' }, '(كود كلمة السر بيوصل عليه)'),
      user = field('اسم دخول المالك', { id: 'fUser', dir: 'ltr', maxlength: 30, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }, '(إنجليزي)'), p1 = field('كلمة سر مؤقتة للمالك', { id: 'fP1', dir: 'ltr', maxlength: 72, autocomplete: 'off', spellcheck: 'false' }, '(هيغيّرها أول ما يدخل)');
    show(2, [h('h1', { text: 'الصيدلية والمالك' }), h('p', { text: 'أول ما المالك يدخل، البرنامج بيطلب منه كلمة سر جديدة محدش يعرفها غيره.' }),
      form([ph.box, h('div', { 'class': 'two' }, [tel.box, ad.box, name.box, mob.box, user.box, p1.box])], h('button', { 'class': 'main', type: 'submit', text: 'كمّل' }), function () {
        return ph.i.value.trim().length < 2 ? [ph, 'اكتب اسم الصيدلية'] : name.i.value.trim().length < 2 ? [name, 'اكتب اسم المالك'] : mob.i.value.replace(/[^0-9٠-٩]/g, '').length < 11 ? [mob, 'موبايل المالك 11 رقم ويبدأ بـ 01'] : !uname.test(user.i.value.trim()) ? [user, USER] : p1.i.value.length < 8 ? [p1, 'كلمة السر: 8 حروف أو أكتر'] : null;
      }, function () { return call('owner', { pharmacy: ph.i.value, phone: tel.i.value, address: ad.i.value, name: name.i.value, mobile: mob.i.value, username: user.i.value.trim().toLowerCase(), password: p1.i.value }).then(function () { data(); }); })]);
  }
  // تاريخ أو اسم ملف وسط كلام عربي: يفضل بترتيبه
  function ltr(t) { return '\u2066' + t + '\u2069'; }
  function signin(next, msg) {
    var u = field('اسم الدخول', { id: 'fU', dir: 'ltr', autocomplete: 'username', 'data-first': true }), p = field('كلمة السر', { id: 'fP', type: 'password', dir: 'ltr', autocomplete: 'current-password' }), e = err(); e.textContent = msg || '';
    show(0, [h('h1', { text: 'ادخل بيوزر الصيانة' }), h('form', { onsubmit: function (ev) { ev.preventDefault(); e.textContent = ''; login(u.i.value.trim(), p.i.value).then(function (r) { if (r.role !== 'maint') { token = ''; localStorage.removeItem(KEY); throw new Error('ده مش يوزر الصيانة: نقل الداتا شغلانة الصيانة'); } return next(); }).catch(function (x) { e.textContent = x.message; p.i.select(); }); } }, [u.box, p.box, e, h('button', { 'class': 'main', type: 'submit', text: 'دخول' })]), L ? h('button', { type: 'button', 'class': 'link', text: 'نسيت كلمة السر؟', onclick: L.forgot }) : null, again ? h('button', { type: 'button', 'class': 'link', text: 'رجوع للبرنامج', onclick: open }) : null]);
  }

  // ------------------------------------------------------------ 2 الداتا
  // فيه شغل اتعمل على أجزا: النقل بيبدأ دفتر جديد، فلازم يوافق الأول
  function working(back) {
    call('work').then(function (w) {
      if (!w.what) { worked = false; return data(); }
      show(3, [h('h1', { text: 'فيه شغل اتعمل على أجزا' }), h('p', { text: w.what }), h('p', { text: 'نقل الداتا بيبدأ دفتر جديد مكان ده. اليوزرات والإعدادات بيفضلوا، والشغل ده بيتحفظ في نسخة احتياطية الأول، وبترجع من شاشة الصيانة.' }),
        h('button', { 'class': 'main', type: 'button', 'data-first': true, text: 'سيب الشغل زي ما هو', onclick: back || open }), h('button', { type: 'button', text: 'احفظ الشغل ده، وانقل مكانه', onclick: function () { replace = true; data(); } })]);
    }, function (x) { if (x.code === 401 || x.code === 403) return signin(data, x.message); fail(x.message, function () { working(back); }); });
  }
  function data(msg) {
    if (worked && !replace) return working();
    var e = err(); if (typeof msg === 'string') e.textContent = msg; else if (stopped) { e.className = ''; e.textContent = 'النقل وقف، وأجزا زي ما كان. هات النسخة الصح.'; } stopped = false;
    var pick = h('input', { type: 'file', multiple: true, hidden: true, onchange: function () { send(pick.files); } });
    var drop = h('div', { 'class': 'drop', tabindex: 0, role: 'button', 'data-first': true, onclick: function () { pick.click(); }, onkeydown: function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick.click(); } } },
      [h('b', { text: 'ارمي النسخة الاحتياطية هنا' }), h('span', { text: 'أو دوس عشان تختارها. مضغوطة أو مفكوكة، أو ملف إكسل.' })]);
    ['dragover', 'dragenter'].forEach(function (n) { drop.addEventListener(n, function (ev) { ev.preventDefault(); drop.classList.add('over'); }); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('over'); });
    drop.addEventListener('drop', function (ev) {
      ev.preventDefault(); drop.classList.remove('over'); var it = ev.dataTransfer.items || [], dir = [].some.call(it, function (x) { var g = x.webkitGetAsEntry && x.webkitGetAsEntry(); return g && g.isDirectory; });
      if (dir) { e.textContent = 'ده فولدر: افتحه وارمي الملفات اللي جواه كلها مع بعض، أو اكتب مكانه في الخانة اللي تحت'; return; } send(ev.dataTransfer.files);
    });
    var url = h('input', { id: 'fUrl', 'aria-label': 'رابط النسخة', placeholder: 'الزق رابط النسخة هنا، أو مكانها على الجهاز', autocomplete: 'off', spellcheck: 'false' }), go = h('button', { type: 'submit', text: 'هات' });
    function send(files) {
      if (!files || !files.length) return; e.textContent = ''; var i = 0, n = files.length, total = 0, sent = 0, k; for (k = 0; k < n; k++) total += files[k].size;
      var ui = progress('بياخد النسخة', 'الملف بيتنسخ على الجهاز ده بس. مابيتبعتش لأي مكان.');
      (function next() {
        var x = new XMLHttpRequest(); x.open('POST', API + 'upload?name=' + encodeURIComponent(files[i].name) + '&i=' + i + '&n=' + n + '&t=' + (files[i].lastModified || 0)); x.setRequestHeader('X-Agza', '1'); x.setRequestHeader('Content-Type', 'application/octet-stream'); if (replace) x.setRequestHeader('X-Agza-Replace', '1'); if (token) x.setRequestHeader('Authorization', 'Bearer ' + token);
        x.upload.onprogress = function (ev) { ui.set(100 * (sent + ev.loaded) / Math.max(1, total), Math.round((sent + ev.loaded) / 1048576) + ' من ' + Math.round(total / 1048576) + ' ميجا'); };
        x.onerror = function () { data('الملف ماوصلش: جرّب تاني'); };
        x.onload = function () { var j = {}; try { j = JSON.parse(x.responseText); } catch (er) { /* مش json */ } if (x.status === 401) return signin(data, j.error); if (j.work) { worked = true; return data(); } if (x.status !== 200) return data(j.error || 'الملف ماوصلش: جرّب تاني'); sent += files[i].size; if (++i < n) next(); else watch(); };
        x.send(files[i]);
      })();
    }
    show(3, [h('h1', { text: 'هات داتا البرنامج القديم' }), h('p', { text: 'من أي برنامج صيدلية. أجزا بيقرا نسخة منها على الجهاز نفسه، والبرنامج القديم مابيتلمسش.' }), drop, pick, h('div', { 'class': 'or', text: 'أو' }),
      h('form', { 'class': 'ln', onsubmit: function (ev) { ev.preventDefault(); e.textContent = ''; go.disabled = true; call('link', { url: url.value }).then(watch, function (x) { go.disabled = false; if (x.code === 401) return signin(data, x.message); if (x.work) { worked = true; return data(); } e.textContent = x.message; url.focus(); }); } }, [url, go]), e,
      h('button', { type: 'button', text: again ? 'رجوع لشاشة الصيانة' : 'لأ، ابدأ ببرنامج فاضي', onclick: function (ev) { if (again) return open(); ev.target.disabled = true; call('empty', {}).then(function (r) { return r.job ? watch() : finish(); }).catch(function (x) { ev.target.disabled = false; e.textContent = x.message; }); } })]);
  }
  // canStop: زرار «وقّف النقل» بتأكيد. في «آخر خطوة» (الدفتر بيتبدّل) مابيظهرش
  function progress(title, note, canStop) {
    var i = h('i'), a = h('span', { text: 'بيبدأ' }), b = h('span'), from = Date.now(), bar = h('div', { 'class': 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }, [i]);
    var box = canStop ? h('div') : null;
    function ask(sure) {
      box.textContent = ''; if (!sure) return box.appendChild(h('button', { type: 'button', text: 'وقّف النقل', onclick: function () { ask(true); } }));
      var e = err(), no = h('button', { type: 'button', text: 'لأ، كمّل النقل', onclick: function () { ask(); } }), yes = h('button', { 'class': 'main', type: 'button', text: 'أيوه، وقّفه', onclick: function () {
        yes.disabled = no.disabled = true; e.textContent = ''; stopped = true;
        call('stop', {}).catch(function (x) { stopped = false; if (x.code === 401) return signin(watch, x.message); yes.disabled = no.disabled = false; e.textContent = x.message; });
      } });
      [h('p', { text: 'اللي اتنقل لحد دلوقتي هيتلغى. أجزا بيفضل زي ما كان، والبرنامج القديم مابيتلمسش.' }), e, yes, no].forEach(function (x) { box.appendChild(x); }); yes.focus({ preventScroll: true });
    }
    show(3, [h('h1', { text: title }), h('p', { text: note }), bar, h('div', { 'class': 'now' }, [a, b]), box]); if (box) ask();
    return { set: function (pct, text, at) { if (box) box.hidden = canStop === 'run' && pct >= 94; i.style.width = Math.max(1, Math.min(100, pct)) + '%'; bar.setAttribute('aria-valuenow', Math.round(pct)); if (text) a.textContent = text; var s = Math.max(0, Math.round((Date.now() - (at || from)) / 1000)); b.textContent = Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); } };
  }
  function finish() { call('finish', {}).then(again ? open : handover, function (x) { if (x.code === 401) return signin(finish, x.message); fail(x.message); }); }
  // الجهاز اتسلّم: مفتاح الصيانة اتقفل، والمالك بيدخل بحسابه
  function handover(r) {
    token = ''; try { localStorage.removeItem(KEY); } catch (e) { /* مفيش تخزين */ }
    show(4, [h('h1', { text: 'أجزا جاهز للتسليم' }), h('p', {}, ['المالك بيدخل باسم ', h('b', { dir: 'ltr', text: r.owner }), r.temp ? ' وكلمة السر المؤقتة اللي كتبتها، والبرنامج هيطلب منه كلمة سر جديدة.' : ' وكلمة السر اللي كان بيدخل بيها ساعة النسخة.']),
      h('p', { text: 'التجربة 10 أيام، والباقي منها مكتوب فوق في البرنامج. وأي دخول ليك بعد كده بيطلب كود تفعيل خلال 5 أيام.' }), h('button', { 'class': 'main', type: 'button', 'data-first': true, text: 'افتح أجزا', onclick: open })]);
  }
  function fail(why, retry, swapped) {
    show(3, [h('h1', { text: 'وقف قبل ما يخلص' }), h('p', { text: why || 'حصلت مشكلة' }), swapped ? h('button', { 'class': 'main', type: 'button', text: 'افتح أجزا', 'data-first': true, onclick: finish }) : h('p', { text: 'اللي على البرنامج دلوقتي زي ما هو، مفيش حاجة اتغيّرت.' }),
      retry && !swapped ? h('button', { 'class': 'main', type: 'button', text: 'جرّب تاني', 'data-first': true, onclick: retry }) : null, h('button', { type: 'button', text: 'هات نسخة تانية', onclick: function () { data(); } })]);
  }
  // الهارد محتاج ضبط في الويندوز قبل ما نسخة SQL Server تتفتح: بموافقته، وبعده ريستارت
  function disk(why, retry) {
    var e = err(), b = h('button', { 'class': 'main', type: 'button', 'data-first': true, text: 'اظبط الويندوز', onclick: function () {
      b.disabled = true; e.textContent = '';
      call('disk', {}).then(function () { show(3, [h('h1', { text: 'الويندوز اتظبط' }), h('p', { text: 'اعمل ريستارت للجهاز، وبعدها افتح أجزا ودوس «جرّب تاني»: هيكمّل بنفس النسخة.' })]); }, function (x) { b.disabled = false; if (x.code === 401) return signin(function () { disk(why, retry); }, x.message); e.textContent = x.message; });
    } });
    show(3, [h('h1', { text: 'الجهاز محتاج ضبط صغير' }), h('p', { text: why }), h('p', { text: 'الويندوز هيسألك «Yes» / «نعم» قبل ما يتغيّر.' }), e, b, h('button', { type: 'button', text: 'جرّب تاني', onclick: retry }), h('button', { type: 'button', text: 'هات نسخة تانية', onclick: function () { data(); } })]);
  }
  // الشغل اللي في الخلفية: كل ثانية يسأل وصل لفين
  function watch() {
    var ui = null, kind = '', lost = 0;
    (function tick() {
      call('job').then(function (j) {
        lost = 0;
        if (j.state === 'running') {
          if (!ui || kind !== j.kind) { kind = j.kind; ui = progress(kind === 'run' ? 'بينقل الداتا' : kind === 'empty' ? 'بيجهّز برنامج فاضي' : kind === 'clean' ? 'بيوقف النقل' : 'بيفهم النسخة', kind === 'run' ? 'سيب الجهاز مفتوح. لو قفلت الشباك ده النقل بيكمّل، وافتح أجزا تاني تلاقيه.' : kind === 'clean' ? 'بيمسح اللي اتنقل لحد دلوقتي. ثواني.' : 'بيقرا النسخة ويشوف فيها إيه.', kind === 'run' || kind === 'analyse' ? kind : ''); }
          ui.set(j.pct || 0, j.step, j.start ? Date.parse(j.start) : 0); timer = setTimeout(tick, 1000); return;
        }
        after(j);
      }, function (x) { if (x.code === 401 || x.code === 403) return signin(watch, x.message); if (++lost > 90) return fail(x.message, watch); timer = setTimeout(tick, 1000); });   // تبديل الدفتر بيوقف الرد كام ثانية
    })();
  }
  function after(j) {
    if (j.kind === 'clean') { if (stopped && j.state === 'failed') { stopped = false; return data('النقل وقف، وأجزا زي ما كان. فضل ملفات مؤقتة ماتمسحتش، وبتتمسح مع النقل اللي جاي.'); } return data(); }
    if (j.state === 'failed') return (j.code === 'sector' ? disk : fail)(j.error, function () { if (j.kind === 'run') return found(); call(j.kind === 'empty' ? 'empty' : 'again', {}).then(watch, function (x) { data(x.message); }); }, j.swapped);
    if (j.state === 'none') return data();
    if (j.kind === 'empty') return finish();
    if (j.kind === 'run') return review(j.result);
    found();
  }
  function found(msg) {
    call('found').then(function (f) {
      if (f.kind === 'pharmafly') return pf(f, msg);
      if (f.kind === 'agza') return mine(f);
      if (f.kind === 'other') return call('guess').then(function (g) { mapping(g, f, msg); });
      if (f.kind === 'locked') return locked(f);
      if (f.kind === 'bad') return data('«' + ltr(f.name) + '»: ' + f.why + '. البديل: ملف إكسل فيه الأصناف من البرنامج القديم');
      data();
    }).catch(function (x) { if (x.code === 401 || x.code === 403) return signin(found, x.message); data(x.message); });
  }
  // كذا نسخة في نفس المكان: يقول خد أنهي واحدة
  function chose(f) { return f.of > 1 ? h('p', { text: 'لقيت ' + num(f.of) + ' نسخ، وخدت أحدث واحدة: «' + ltr(f.name) + '»' + (f.date ? ' بتاريخ ' + ltr(f.date) : '') + '.' }) : null; }
  function mine(f) {
    var e = err(), b = h('button', { 'class': 'main', type: 'button', 'data-first': true, text: 'رجّع النسخة', onclick: function () { run({}, e, b); } });
    show(3, [h('h1', { text: 'دي نسخة من أجزا نفسه' }), h('p', { text: 'هترجع زي ما هي: كل الشغل والإعدادات واليوزرات اللي كانت عليها.' + (f.date ? ' النسخة اتعملت ' + ltr(f.date) + '.' : '') }), chose(f.of > 1 ? { of: f.of, name: f.name } : f),
      h('p', { text: 'بعدها المالك بيدخل بحسابه اللي في النسخة، ويوزر الصيانة بيفضل زي ما هو.' }), e, b, h('button', { type: 'button', text: 'هات نسخة تانية', onclick: function () { data(); } })]);
  }
  function run(body, e, b) { b.disabled = true; e.textContent = ''; call('run', body).then(function () { watch(); }, function (x) { b.disabled = false; if (x.code === 401) return signin(found, x.message); if (x.work) { worked = true; return data(); } e.textContent = x.message; }); }
  function locked(f) {
    var p = field('كلمة سر النسخة', { id: 'fLk', type: 'password', dir: 'ltr', 'data-first': true, autocomplete: 'off' }), e = err();
    show(3, [h('h1', { text: 'النسخة مقفولة بكلمة سر' }), h('p', { text: 'لو عارفها اكتبها، ولو مش عارفها هات ملف إكسل من البرنامج القديم.' }), h('form', { onsubmit: function (ev) { ev.preventDefault(); call('password', { password: p.i.value }).then(watch, function (x) { e.textContent = x.message; }); } }, [p.box, e, h('button', { 'class': 'main', type: 'submit', text: 'افتحها' })]), h('button', { type: 'button', text: 'هات نسخة تانية', onclick: function () { data(); } })]);
  }
  function pf(f, msg) {
    var e = err(), b = h('button', { 'class': 'main', type: 'button', 'data-first': true, text: 'انقل الداتا', onclick: function () { run({}, e, b); } }); e.textContent = msg || '';
    show(3, [h('h1', { text: 'دي نسخة فارما فلاي' }), h('p', { text: 'هينقل كل حاجة لوحده: الأصناف والأرصدة والصلاحية، والعملاء والموردين وحساباتهم، وكل الفواتير القديمة.' }), chose(f),
      h('table', {}, [h('tbody', {}, [h('tr', {}, [h('td', { text: 'آخر بيعة في النسخة' }), h('td', { 'class': 'n', text: f.last })]), h('tr', {}, [h('td', { text: 'عدد التذاكر' }), h('td', { 'class': 'n', text: num(f.tickets) })])])]),
      h('p', { style: 'margin:14px 0 0', text: 'لو آخر بيعة قديمة، هات نسخة أحدث الأول. النقل بياخد وقت على حسب عدد السنين، والشاشة بتقولك وصل لفين.' }), e, b, h('button', { type: 'button', text: 'هات نسخة تانية', onclick: function () { data(); } })]);
  }

  // ------------------------------------------------------------ برنامج أول مرة يتشاف: خانات البرنامج القديم قدام خانات أجزا
  var SETS = [
    ['items', 'الأصناف', [['name', 'اسم الصنف', 1], ['key', 'كود الصنف', 1], ['price', 'سعر البيع', 1], ['cost', 'سعر الشراء', 1], ['qty', 'الرصيد', 1], ['expiry', 'الصلاحية', 1], ['barcode', 'الباركود', 1], ['name_ar', 'الاسم العربي'], ['pack', 'وحدات العلبة'], ['maker', 'الشركة'], ['category', 'التصنيف']]],
    ['customers', 'العملاء', [['name', 'اسم العميل', 1], ['phone', 'التليفون'], ['balance', 'حساب العميل', 1]]],
    ['suppliers', 'الموردين', [['name', 'اسم المورد', 1], ['phone', 'التليفون'], ['balance', 'حساب المورد', 1]]]];
  function mapping(g, f, msg) {
    var m = g.map || {}, cols = {}, e = err(), all = false, body = h('div'); e.textContent = msg || '';
    (g.tables || []).forEach(function (t) { t.cols.forEach(function (c) { cols[t.id + '.' + c.no] = { t: t, c: c }; }); });
    SETS.forEach(function (s) { m[s[0]] = m[s[0]] || { table: 0, key: '', sign: 1, fields: {} }; });
    function get(s, k) { var o = m[s]; return k === 'key' ? (o.key ? o.table + '.' + o.key : '') : o.fields[k] ? o.fields[k].ref : ''; }
    function set(s, k, v) {
      var o = m[s];
      if (k === 'key') { o.key = v ? v.split('.')[1] : ''; o.keySure = true; return; }
      if (!v) delete o.fields[k]; else o.fields[k] = { ref: v, sure: true };
      if (k === 'name') { var t = v ? +v.split('.')[0] : 0; if (t !== +o.table) { o.table = t; o.key = ''; } }
    }
    function line(s, k, label) {
      var v = get(s, k), o = m[s], sure = k === 'key' ? true : o.fields[k] && o.fields[k].sure, used = {};
      var sel = h('select', { 'aria-label': label, id: 'm_' + s + '_' + k, onchange: function () { set(s, k, sel.value); draw(sel.id); } }, [h('option', { value: '', text: '—' })]);
      (g.tables || []).forEach(function (t) {
        if (k === 'key' && t.id !== +o.table) return;
        sel.appendChild(h('optgroup', { label: t.name + ' (' + num(t.rows) + ')' }, t.cols.map(function (c) { used[c.no] = 1; return h('option', { value: t.id + '.' + c.no, text: (g.tables.length > 1 ? t.name + '.' : '') + c.name }); })));
      });
      sel.value = v; var ex = v && cols[v] ? cols[v].c.sample.join('  |  ') : '';
      return h('div', { 'class': 'map' }, [h('b', { text: label }), sel, h('span', { 'class': 'ex', text: ex, title: ex }), h('span', v ? (sure ? { 'class': 'ok', text: '✓ واضح' } : { 'class': 'ask', text: 'راجعها' }) : { 'class': 'no', text: 'مش موجود' })]);
    }
    function option(label, id, value, list, on) { var s = h('select', { id: id, 'aria-label': label, onchange: function () { on(s.value); } }, list.map(function (x) { return h('option', { value: x[0], text: x[1] }); })); s.value = value; return h('div', { 'class': 'map opt' }, [h('b', { text: label }), s]); }
    function draw(focus) {
      body.textContent = '';
      SETS.forEach(function (s) {
        if (!get(s[0], 'name') && s[0] !== 'items' && !all) return;
        body.appendChild(h('h2', { text: s[1] })); body.appendChild(h('div', { 'class': 'map head' }, ['في أجزا', 'في البرنامج القديم', 'مثال من داتاك', ''].map(function (x) { return h('span', { text: x }); })));
        s[2].forEach(function (x) { if (x[2] || all || get(s[0], x[0])) body.appendChild(line(s[0], x[0], x[1])); });
        if (s[0] === 'items' && get('items', 'pack')) body.appendChild(option('الرصيد مكتوب', 'm_unit', m.qtyUnit || 'pack', [['pack', 'بالعلبة'], ['unit', 'بالوحدة (الشريط)']], function (v) { m.qtyUnit = v; }));
        if (s[0] !== 'items' && get(s[0], 'balance')) body.appendChild(option('الرقم الموجب', 'm_sign_' + s[0], String(m[s[0]].sign || 1), s[0] === 'customers' ? [['1', 'العميل عليه فلوس للصيدلية'], ['-1', 'العميل ليه فلوس عند الصيدلية']] : [['1', 'الصيدلية عليها فلوس للمورد'], ['-1', 'الصيدلية ليها فلوس عند المورد']], function (v) { m[s[0]].sign = +v; }));
      });
      more.textContent = all ? 'اخفي الخانات الزيادة' : 'اعرض كل الخانات'; var x = focus && document.getElementById(focus); if (x) x.focus();
    }
    var more = h('button', { type: 'button', 'class': 'link', onclick: function () { all = !all; draw(); } });
    var b = h('button', { 'class': 'main', type: 'button', text: 'كده مظبوط، انقل الداتا', onclick: function () {
      if (!get('items', 'name')) { e.textContent = 'اختار خانة اسم الصنف الأول'; return; }
      var out = { qtyUnit: m.qtyUnit || 'pack' }; SETS.forEach(function (s) { if (get(s[0], 'name')) out[s[0]] = m[s[0]]; }); run({ map: out }, e, b);
    } });
    if (!(g.tables || []).length) return data('النسخة اتفتحت ومالقيتش فيها جداول');
    show(3, [h('h1', { text: g.known ? 'برنامج أجزا يعرفه، بص عليها بسرعة' : 'برنامج جديد على أجزا، راجع معايا مرة واحدة' }), h('p', { text: 'ده اللي أجزا فهمه من «' + ltr(f.name) + '». غيّر أي سطر مش مظبوط، وهيفتكره للمرة الجاية.' }), chose(f), body, more, e, b, h('button', { type: 'button', text: 'هات نسخة تانية', onclick: function () { data(); } })], true);
    draw(); b.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ 3 المراجعة
  // قديمة = «مراجعة الأرقام» من شاشة الصيانة: حسابات العملاء والموردين مابتظهرش فيها، مطابقة ولا لأ بس
  function review(r, old) {
    if (r && r.source === 'agza') return back(r, old);
    r = r || { rows: [] }; var s = r.summary || {}, notes = [], from = r.source === 'pharmafly' ? 'في فارما فلاي' : 'في النسخة', diff = 0;
    function n(k, one) { if (s[k] > 0) notes.push(one.replace('#', num(s[k]))); }
    var rows = r.rows.map(function (x) { var d = Math.abs(Number(x[1] || 0) - Number(x[2] || 0)) >= 0.01; if (d) diff++; var money = old && /حسابات/.test(x[0]); return h('tr', {}, [h('td', { text: x[0] }), h('td', { 'class': 'n', text: money ? '—' : num(x[1]) }), h('td', { 'class': 'n', text: money ? '—' : num(x[2]) }), h('td', { 'class': d ? 'ask' : 'ok', text: d && money ? 'فيه فرق' : d ? 'فرق ' + num(Math.abs(Number(x[1] || 0) - Number(x[2] || 0))) : '✓ مطابق' })]); });
    n('noPrice', '# صنف من غير سعر بيع في النسخة: هتكتبه في كارت الصنف'); n('noCost', '# صنف من غير سعر شراء في النسخة'); n('unlinked', '# كود عليه رصيد ومالوش صنف في جدول الأصناف: ماتنقلش'); n('unnamed', '# سطر عليه رصيد من غير اسم صنف: ماتنقلش'); n('badQty', '# رصيد مكتوب بشكل مش مفهوم: ماتنقلش'); n('badPrice', '# سعر مكتوب بشكل مش مفهوم: ماتنقلش'); n('negatives', '# صنف رصيده بالسالب في النسخة: دخل بصفر'); n('badDates', '# تاريخ صلاحية مش مفهوم: الرصيد اتنقل من غير تاريخ'); n('noName', '# صف من غير اسم صنف ماتنقلش'); n('totals', '# سطر «إجمالي» في آخر الكشف: مش صنف، فماتنقلش'); n('nearExp', '# صنف ليه أكتر من صلاحية، والنسخة مابتقولش أنهي رصيد لأنهي: اتاخدت الأقرب'); if (s.mdy) notes.push('الصلاحية اتقرت «شهر/يوم/سنة»: بص على صنفين وقارنهم بالبرنامج القديم'); n('merged', '# صف زيادة لنفس الصنف (تشغيلات) اتلموا عليه'); if (s.cut) notes.push('مااتقراش كله (أكتر من 3 مليون سطر): ' + s.cut);
    [['customers', 'عميل'], ['suppliers', 'مورد']].forEach(function (w) { var o = s[w[0]] || {}; if (o.lost > 0) notes.push(num(o.lost) + ' حساب من غير اسم ' + w[1] + ': ماتنقلش'); if (o.bad > 0) notes.push(num(o.bad) + ' حساب ' + w[1] + ' مكتوب بشكل مش مفهوم: ماتنقلش'); });
    if (s.customers && s.customers.none) notes.push('العملاء مش في النسخة دي'); if (s.suppliers && s.suppliers.none) notes.push('الموردين مش في النسخة دي');
    if (r.source === 'other') notes.push('الفواتير القديمة مااتنقلتش: الحسابات والأرصدة دخلت «رصيد أول المدة»');
    if (r.saved) notes.push('الشغل اللي كان على أجزا قبل النقل محفوظ في النسخة ' + ltr(r.saved));
    var e = err(), b = again ? h('button', { 'class': 'main', type: 'button', 'data-first': true, text: 'رجوع لشاشة الصيانة', onclick: old ? open : finish }) : h('button', { 'class': 'main', type: 'button', 'data-first': true, text: 'تمام، سلّم الجهاز', onclick: function () { b.disabled = true; finish(); } });
    show(4, [h('h1', { text: diff ? 'الداتا اتنقلت، وفيه أرقام محتاجة تبص عليها' : 'الداتا اتنقلت، والأرقام مطابقة' }), h('p', { text: old ? 'أرقام آخر نقل، ساعتها.' : 'قارن الأرقام دي بالبرنامج القديم قبل ما تسلّم الجهاز.' }),
      h('table', {}, [h('thead', {}, [h('tr', {}, ['الحاجة', from, 'في أجزا', ''].map(function (x) { return h('th', { text: x }); }))]), h('tbody', {}, rows)]),
      notes.length ? h('ul', { 'class': 'notes' }, notes.map(function (x) { return h('li', { text: x }); })) : null, e, b, old ? null : h('button', { type: 'button', text: 'مش مظبوطة، انقل نسخة تانية', onclick: function () { data(); } })]);
  }

  function back(r, old) {
    var b = h('button', { 'class': 'main', type: 'button', 'data-first': true, text: again ? 'رجوع لشاشة الصيانة' : 'تمام، سلّم الجهاز', onclick: function () { if (old) return open(); b.disabled = true; finish(); } });
    show(4, [h('h1', { text: 'النسخة رجعت زي ما كانت' }), h('table', {}, [h('tbody', {}, r.rows.map(function (x) { return h('tr', {}, [h('td', { text: x[0] }), h('td', { 'class': 'n', text: typeof x[1] === 'number' ? num(x[1]) : x[1] })]); }))]),
      r.saved ? h('p', { style: 'margin:14px 0 0', text: 'الشغل اللي كان على أجزا قبلها محفوظ في النسخة ' + ltr(r.saved) }) : null, b, old ? null : h('button', { type: 'button', text: 'هات نسخة تانية', onclick: function () { data(); } })]);
  }
  function last() {
    call('review').then(function (r) {
      if (r && r.rows) return review(r, true);
      show(4, [h('h1', { text: 'لسه مفيش داتا اتنقلت' }), h('p', { text: 'المراجعة بتظهر هنا بعد ما تنقل داتا برنامج قديم.' }), h('button', { 'class': 'main', type: 'button', 'data-first': true, text: 'رجوع لشاشة الصيانة', onclick: open })]);
    }, function (x) { if (x.code === 401 || x.code === 403) return signin(last, x.code === 401 && token ? '' : x.message); fail(x.message, last); });
  }

  ['dragover', 'drop'].forEach(function (n) { window.addEventListener(n, function (ev) { ev.preventDefault(); }); });      // ملف وقع برّه المربع مايفتحش مكان الصفحة
  if (again) document.getElementById('sub').textContent = look ? 'مراجعة الأرقام' : 'نقل داتا برنامج قديم'; if (again) steps.hidden = true;
  function start() {
    call('status').then(function (s) {
      if (s.locked && L) { show(0, [h('h1', { text: 'أجزا محتاج كود تفعيل' })]); return L.look(); }
      worked = !!s.worked;
      if (s.ready && !again) return open();
      if (!s.maint && !s.owner) return maint();
      var next = look && again ? last : s.owner ? watch0 : pharmacy;
      if (!token) return signin(next);
      next();
    }, function (x) { show(0, [h('h1', { text: 'أجزا بيقوم' }), h('p', { text: x.message })]); timer = setTimeout(start, 1500); });
  }
  if (L) L.use({ opened: start, user: null });
  start();
  function watch0() { call('job').then(function (j) { if (j.state === 'running') watch(); else if (j.kind === 'analyse' && j.state === 'done') found(); else if (again && j.kind !== 'run') data(); else after(j); }, function (x) { if (x.code === 401 || x.code === 403) return signin(watch0, x.code === 401 && token ? '' : x.message); data(x.message); }); }
})();
