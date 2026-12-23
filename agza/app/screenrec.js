/* أجزا (2026-12-19): «تسجيلات الشاشة» (طلب المالك: يشوف اللي حصل على شاشة البرنامج).
   التسجيل من جوه البرنامج نفسه، مش فيديو: كل ما شاشة أجزا تتغيّر وحد شغّال عليها بتتاخد نسخة من اللي على الشاشة (الخانات باللي
   مكتوب فيها، وكلمات السر ورقم التعريف متخبيين)، والفرق بس بيتحفظ مضغوط في الدفتر كل شوية. أجزا بس: مافيش أي حاجة من برّه الشباك.
   «ملفات ← تسجيلات الشاشة» (المالك بس): يوم ومستخدم، الجلسة تتشغّل زي الفيديو (سرعة، لقطة لقطة، المفتاح والدوسة اللي اتعملت).
   الدفتر: ph.screenrec_state / screenrec_save / screenrec_list / screenrec_get / screenrec_set. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const API = '/rest/v1';
  const IDLE_MS = 60000;        // من غير لمس للبرنامج أكتر من دقيقة: مفيش لقطات (الساعة اللي بتتحرك وحدها مش تسجيل)
  const FLUSH_MS = 20000;
  const MIN_GAP = 400;          // أقل وقت بين لقطتين
  const SPLIT_MS = 10 * 60000;  // سكوت أطول من كده = جلسة جديدة في القايمة
  const SHORTCUT = /^(F\d{1,2}|Enter|Escape|Delete|Insert|Home|End|PageUp|PageDown)$/;

  let rec = null;               // التسجيل الشغّال
  let gen = 0;                  // «وقف» وسؤال الحالة لسه ماردّش: الرد القديم مايشغّلش حاجة

  // ------------------------------------------------------------------ أدوات
  function rpc(name, body, token, keep) {
    return fetch(API + '/rpc/' + name, { method: 'POST', keepalive: !!keep, headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body || {}) }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
  }
  function b64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(text) {
    const bin = atob(String(text || '').replace(/\s+/g, '')), a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return a;
  }
  function pack(text) {
    const bytes = new TextEncoder().encode(text);
    if (!window.CompressionStream) return Promise.resolve({ z: false, data: b64(bytes) });
    return new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
      .then((a) => ({ z: true, data: b64(new Uint8Array(a)) }));
  }
  function unpack(z, data) {
    const bytes = unb64(data);
    if (!z) return Promise.resolve(new TextDecoder().decode(bytes));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  const attrsOf = (el) => { const o = {}; for (let i = 0; i < el.attributes.length; i++) o[el.attributes[i].name] = el.attributes[i].value; return o; };

  // ------------------------------------------------------------------ اللقطة
  let inert = null;             // مستند خامل: النسخة فيه ماتحمّلش صور ولا تشغّل حاجة
  const thumbs = new Map();     // صورة برابط blob (بيموت مع الشباك) ← صورة صغيرة جوه التسجيل
  function thumb(img) {
    const src = img.getAttribute('src') || '';
    if (thumbs.has(src)) return thumbs.get(src);
    if (!img.complete || !img.naturalWidth) return '';
    let d = '';
    try {
      const k = Math.min(1, 96 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(img.naturalWidth * k));
      cv.height = Math.max(1, Math.round(img.naturalHeight * k));
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      d = cv.toDataURL('image/jpeg', 0.7);
    } catch (e) { d = ''; }
    thumbs.set(src, d);
    return d;
  }
  // كلمة السر، و«رقم التعريف الشخصى» في كارت المستخدم (خانته نص عادي)
  const secretBox = (e) => e.type === 'password' || e.classList.contains('fl-pin');
  function snapshot() {
    const body = document.body;
    inert = inert || document.implementation.createHTMLDocument('');
    const copy = inert.importNode(body, true);
    const live = body.querySelectorAll('input,select,textarea'), cp = copy.querySelectorAll('input,select,textarea');
    for (let i = 0; i < live.length; i++) {
      const e = live[i], x = cp[i];
      if (e.tagName === 'INPUT') {
        if (secretBox(e)) x.setAttribute('value', e.value ? '••••' : '');     // كلمة السر ورقم التعريف: مابتتسجلش
        else if (e.type === 'checkbox' || e.type === 'radio') { if (e.checked) x.setAttribute('checked', ''); else x.removeAttribute('checked'); }
        else if (e.type !== 'file') x.setAttribute('value', e.value);
      } else if (e.tagName === 'TEXTAREA') x.textContent = e.value;
      else {
        for (let j = 0; j < e.options.length; j++) {
          if (e.options[j].selected) x.options[j].setAttribute('selected', ''); else x.options[j].removeAttribute('selected');
        }
      }
    }
    const imgs = body.querySelectorAll('img'), ci = copy.querySelectorAll('img');
    for (let i = 0; i < imgs.length; i++) if ((imgs[i].getAttribute('src') || '').indexOf('blob:') === 0) ci[i].setAttribute('src', thumb(imgs[i]));
    const a = document.activeElement;
    if (a && a !== body && body.contains(a)) {
      const at = Array.prototype.indexOf.call(body.getElementsByTagName(a.tagName), a);
      const t = copy.getElementsByTagName(a.tagName)[at];
      if (t) t.setAttribute('data-rfocus', '');
    }
    Array.prototype.forEach.call(copy.querySelectorAll('script,iframe,video,audio,noscript,[data-norec]'), (e) => e.remove());
    return copy.innerHTML;
  }
  // الفرق عن اللقطة اللي فاتت: أول ناس زي بعض (p) وآخر زي بعض (s) والنص اللي اتغيّر (m)
  function diff(a, b) {
    const max = Math.min(a.length, b.length);
    let p = 0, s = 0;
    while (p < max && a.charCodeAt(p) === b.charCodeAt(p)) p++;
    while (s < max - p && a.charCodeAt(a.length - 1 - s) === b.charCodeAt(b.length - 1 - s)) s++;
    return { p: p, s: s, m: b.slice(p, b.length - s) };
  }
  function quiet() {
    const app = document.getElementById('app');
    return !app || app.classList.contains('hidden') || !!document.querySelector('.ag-slot.on > .ag-win[data-kind="screenrec"]');   // شاشة التسجيلات نفسها لأ
  }
  function grab() {
    const r = rec;
    if (!r) return;
    clearTimeout(r.timer); r.timer = 0;
    if (quiet()) return;
    const t0 = performance.now();
    const html = snapshot();
    const meta = JSON.stringify([attrsOf(document.documentElement), attrsOf(document.body), window.innerWidth, window.innerHeight,
      Math.round(window.scrollX), Math.round(window.scrollY)]);
    r.cost = performance.now() - t0;
    if (html === r.prev && meta === r.meta) return;
    const first = !r.frames.length;
    const f = first ? { t: Date.now(), h: html } : Object.assign({ t: Date.now() }, diff(r.prev, html));
    if (first || meta !== r.meta) f.v = JSON.parse(meta);
    r.prev = html; r.meta = meta;
    r.frames.push(f);
    if (!first) r.size += f.m.length;   // اللقطة الكاملة الأولى مابتتعدّش: الشاشة الكبيرة كانت هتبعت نسخة كاملة مع كل لقطة
    if (r.size > 1500000 || r.frames.length >= 400) flush();
  }
  function schedule() {
    const r = rec;
    if (!r || r.timer || Date.now() - r.lastAct > IDLE_MS) return;
    // الشاشة التقيلة (لقطتها بتاخد وقت) بتتلقط على مسافات أطول، فالتسجيل مايتقّلش البرنامج
    r.timer = setTimeout(grab, Math.max(MIN_GAP, Math.min(5000, r.cost * 25)));
  }

  // ------------------------------------------------------------------ الإرسال
  function send(r) {
    if (r.sending || !r.queue.length) return;
    r.sending = true;
    rpc('screenrec_save', { p: r.queue[0] }, r.token()).then((x) => {
      r.queue.shift(); r.sending = false;
      if (x && x.on === false) { r.queue.length = 0; if (rec === r) stop(); return; }
      send(r);
    }).catch((e) => {
      r.sending = false;
      if (/^4/.test(e.message)) r.queue.shift();   // مرفوضة: ماتتعادش. غير كده (الدفتر مش رادّ) تتبعت المرة الجاية
    });
  }
  // closing = الشباك بيتقفل أو بيستخبى: الحتة الصغيرة بتتبعت حالًا من غير ضغط (الضغط مش هيلحق، والمتصفح بيكمّل طلب لحد 64 كيلو بس)
  function flush(closing) {
    const r = rec;
    if (!r) return Promise.resolve();
    if (!r.frames.length) { send(r); return Promise.resolve(); }
    const frames = r.frames, events = r.events, seq = r.seq++;
    r.frames = []; r.events = []; r.size = 0;
    const text = JSON.stringify({ f: frames, e: events });
    const item = (z) => ({ tab: r.tab, seq: seq, from: frames[0].t, to: frames[frames.length - 1].t, frames: frames.length, z: z.z, data: z.data });
    const push = (x) => { r.queue.push(x); if (r.queue.length > 45) r.queue.shift(); send(r); };
    const bytes = closing === true ? new TextEncoder().encode(text) : null;
    if (bytes && bytes.length < 45000) {
      const x = item({ z: false, data: b64(bytes) });
      rpc('screenrec_save', { p: x }, r.token(), true).catch(() => { push(x); });
      return Promise.resolve();
    }
    return pack(text).then((z) => push(item(z)));
  }

  // ------------------------------------------------------------------ اللي بيحصل على الشاشة
  function note(ev) {
    const r = rec;
    r.events.push(ev);
    if (r.events.length > 500) r.events.shift();
  }
  function act() { rec.lastAct = Date.now(); schedule(); }
  const ON = {
    input: () => act(),
    change: () => act(),
    focusin: () => schedule(),
    wheel: () => act(),
    pointerdown: (e) => { note({ t: Date.now(), x: Math.round(e.clientX), y: Math.round(e.clientY) }); act(); },
    keydown: (e) => {
      const t = e.target, secret = t && t.tagName === 'INPUT' && secretBox(t);
      // المفاتيح الوظيفية والاختصارات بس (الحروف المكتوبة باينة في الخانة نفسها)، ومن خانة كلمة السر ولا حاجة
      if (!secret && !/^(Control|Alt|Shift|Meta)$/.test(e.key) && (e.ctrlKey || e.altKey || SHORTCUT.test(e.key))) {
        const key = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : e.key === ' ' ? 'Space' : e.key;
        note({ t: Date.now(), k: (e.ctrlKey ? 'Ctrl+' : '') + (e.shiftKey ? 'Shift+' : '') + (e.altKey ? 'Alt+' : '') + key });
      }
      act();
    },
    scroll: (e) => {
      const el = e.target;
      if (el && el.nodeType === 1) el.setAttribute('data-rs', Math.round(el.scrollTop) + ',' + Math.round(el.scrollLeft));
      act();
    }
  };
  const onHide = () => { if (document.hidden) { grab(); flush(true); } };

  function begin(token) {
    const r = {
      token: token, tab: Math.random().toString(36).slice(2, 8) + Date.now().toString(36), seq: 0, frames: [], events: [], size: 0,
      prev: '', meta: '', queue: [], sending: false, timer: 0, cost: 0, lastAct: Date.now()
    };
    rec = r;
    r.mo = new MutationObserver((list) => {
      for (let i = 0; i < list.length; i++) if (list[i].attributeName !== 'data-rs') { schedule(); return; }
    });
    r.mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    Object.keys(ON).forEach((n) => document.addEventListener(n, ON[n], { capture: true, passive: true }));
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    r.every = setInterval(() => flush(), FLUSH_MS);
    schedule();
  }
  // token: دالة بترجّع مفتاح الدخول الحالي (بيتغيّر بعد «تغيير كلمة السر»)
  function start(token) {
    stop();
    const g = gen, tk = token();
    if (!tk) return Promise.resolve(false);
    return rpc('screenrec_state', {}, tk).then((s) => {
      if (g !== gen || rec || !s || !s.on || !token()) return false;
      begin(token);
      return true;
    }).catch(() => false);   // دفتر من غير التسجيل لسه: من غير تسجيل
  }
  function stop() {
    gen++;
    const r = rec;
    if (!r) return;
    if (r.timer) grab();
    const tk = r.token();
    r.token = () => tk;      // الخروج: آخر حتة بتتبعت بمفتاح اللي كان داخل
    flush();
    rec = null;
    clearTimeout(r.timer); clearInterval(r.every);
    r.mo.disconnect();
    Object.keys(ON).forEach((n) => document.removeEventListener(n, ON[n], { capture: true }));
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', onHide);
  }
  window.AgzaRec = { start: start, stop: stop, flush: () => { if (rec && rec.timer) grab(); return flush(); }, on: () => !!rec };

  // ================================================================== الشاشة
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const hm = (t) => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const hms = (t) => { const d = new Date(t); return hm(t) + ':' + pad(d.getSeconds()); };
  const span = (ms) => {
    const m = Math.round(ms / 60000);
    return m < 1 ? 'أقل من دقيقة' : m < 60 ? m + ' دقيقة' : Math.floor(m / 60) + ' ساعة' + (m % 60 ? ' و' + (m % 60) + ' دقيقة' : '');
  };
  // أجزاء الجلسة (كل 20 ثانية جزء) ← جلسات: نفس الشباك ونفس الشخص، ومفيش سكوت طويل بينهم
  function sessions(parts) {
    const out = [], open = {};
    (parts || []).forEach((p) => {
      let s = open[p.tab];
      if (!s || p.user !== s.user || p.from - s.to > SPLIT_MS) { s = open[p.tab] = { tab: p.tab, user: p.user, from: p.from, to: p.to, frames: 0, parts: [] }; out.push(s); }
      s.parts.push({ seq: p.seq, at: s.frames, frames: p.frames });
      s.frames += p.frames;
      s.to = Math.max(s.to, p.to);
    });
    return out;
  }

  window.AgzaScreens.screenrec = function (ui) {
    ui.openWindow('تسجيلات الشاشة',
      '<div class="rc"><div class="rc-top">' +
        '<label class="sa-f"><span>اليوم</span><input type="date" class="rc-day"></label>' +
        '<label class="sa-f"><span>المستخدم</span><select class="rc-user"><option value="">الكل</option></select></label>' +
        '<span class="rc-gap"></span>' +
        '<label class="rc-check"><input type="checkbox" class="rc-enabled"> التسجيل شغّال</label>' +
        '<label class="sa-f rc-keep"><span>نحتفظ بالتسجيلات (يوم)</span><input type="number" min="1" max="365" class="rc-days"></label>' +
        '<span class="rc-mb ag-muted"></span></div>' +
      '<div class="rc-list sa-list" tabindex="0"><table><thead><tr><th>المستخدم</th><th>من</th><th>لحد</th><th>المدة</th><th>اللقطات</th></tr></thead><tbody></tbody></table></div>' +
      '<p class="rc-hint ag-muted">دوسة على أي سطر (أو Enter) بتشغّله</p>' +
      '<div class="rc-play hidden"><div class="rc-bar">' +
        '<button type="button" class="it-btn it-soft" data-r="back">رجوع للقايمة</button><b class="rc-who"></b><span class="rc-gap"></span>' +
        '<kbd class="rc-key" dir="ltr" hidden></kbd><output class="rc-time" dir="ltr"></output>' +
        '<button type="button" class="it-btn it-soft" data-r="prev" title="اللقطة اللي قبل (←)">‹ قبل</button>' +
        '<button type="button" class="it-btn" data-r="toggle">▶ تشغيل</button>' +
        '<button type="button" class="it-btn it-soft" data-r="next" title="اللقطة اللي بعد (→)">بعد ›</button>' +
        '<select class="rc-speed" aria-label="السرعة"><option value="1">1×</option><option value="2" selected>2×</option><option value="4">4×</option><option value="8">8×</option></select></div>' +
        '<input type="range" class="rc-seek" min="0" value="0" aria-label="مكان التشغيل">' +
        '<div class="rc-stage"><div class="rc-screen"><iframe sandbox="allow-same-origin" tabindex="-1" title="التسجيل"></iframe><i class="rc-click" hidden></i></div></div></div>' +
      '<p class="sa-msg rc-msg"></p></div>', 'screenrec');
    const win = ui.win();
    if (!win) return;
    const q = (s) => win.querySelector(s);
    const say = (t, bad) => { const m = q('.rc-msg'); m.textContent = t || ''; m.className = 'sa-msg rc-msg' + (bad ? ' err' : ''); };
    const call = (name, body) => ui.call('/rpc/' + name, { method: 'POST', body: body || {} });
    const fail = (e) => { if (e.message !== '401') say(e.message, true); };
    const st = { list: [], sel: 0, users: {}, play: null };

    // ---------------- القايمة
    function drawList() {
      q('.rc-list tbody').innerHTML = st.list.map((s, i) => '<tr data-k="' + i + '"' + (i === st.sel ? ' class="on"' : '') + '><td dir="auto">' + ui.esc(st.users[s.user] || '—') + '</td>' +
        '<td dir="ltr">' + hm(s.from) + '</td><td dir="ltr">' + hm(s.to) + '</td><td dir="auto">' + span(s.to - s.from) + '</td><td>' + ui.num(s.frames) + '</td></tr>').join('') ||
        '<tr><td colspan="5" class="ag-muted">مفيش تسجيلات في اليوم ده</td></tr>';
      const on = q('.rc-list tr.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    }
    function load(keepMsg) {
      if (!keepMsg) say('');
      const my = st.nth = (st.nth || 0) + 1;
      return call('screenrec_list', { p: { day: q('.rc-day').value || null, user: q('.rc-user').value || null } }).then((r) => {
        if (st.nth !== my || !document.contains(win)) return;
        q('.rc-day').value = r.day;
        const picked = q('.rc-user').value;
        st.users = {};
        (r.users || []).forEach((u) => { st.users[u.id] = u.name; });
        q('.rc-user').innerHTML = '<option value="">الكل</option>' + (r.users || []).map((u) => '<option value="' + ui.esc(u.id) + '">' + ui.esc(u.name) + '</option>').join('');
        q('.rc-user').value = picked;
        st.list = sessions(r.parts);
        st.sel = Math.max(0, st.list.length - 1);
        drawList();
        q('.rc-list').focus();
      }).catch(fail);
    }
    function settings(s) {
      q('.rc-enabled').checked = !!s.on;
      q('.rc-days').value = s.days;
      q('.rc-mb').textContent = s.mb == null ? '' : 'المساحة: ' + (s.mb < 1 ? 'أقل من 1' : ui.num(Math.round(s.mb))) + ' ميجا';
    }
    function save() {
      const days = Math.round(Number(q('.rc-days').value));
      if (!(days >= 1 && days <= 365)) { say('مدة الحفظ من 1 لـ 365 يوم', true); return; }
      const on = q('.rc-enabled').checked;
      call('screenrec_set', { p: { on: on, days: days } }).then((s) => {
        settings(s);
        say(on ? 'التسجيل شغّال، وبنحتفظ بآخر ' + days + ' يوم' : 'التسجيل اتقفل');
        if (on) start(() => ui.session && ui.session.token); else stop();
        load(true);   // رسالة «اتقفل / شغّال» تفضل باينة
      }).catch(fail);
    }

    // ---------------- التشغيل
    const frame = q('.rc-play iframe');
    function page() {
      const links = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map((l) => '<link rel="stylesheet" href="' + ui.esc(l.href) + '">').join('');
      const own = Array.from(document.head.querySelectorAll('style')).map((s) => s.outerHTML).join('');
      return '<!doctype html><html><head><meta charset="utf-8"><base href="' + ui.esc(location.href) + '">' + links + own +
        '<style>*{animation:none!important;transition:none!important}[data-rfocus]{outline:3px solid #e08a00!important;outline-offset:1px}</style></head><body></body></html>';
    }
    function chunk(p, k) {
      if (!p.cache[k]) {
        p.cache[k] = call('screenrec_get', { p_tab: p.s.tab, p_seq: p.s.parts[k].seq }).then((r) => {
          if (!r) throw new Error('الجزء ده اتمسح من الدفتر');
          return unpack(r.z, r.data);
        }).then((text) => {
          const o = JSON.parse(text);
          let html = '', view = null;
          o.f.forEach((f) => {
            html = f.h != null ? f.h : html.slice(0, f.p) + f.m + html.slice(html.length - f.s);
            f.html = html;
            view = f.v || view;
            f.view = view;
          });
          return o;
        });
        p.cache[k].catch(() => { delete p.cache[k]; });
      }
      return p.cache[k];
    }
    function partOf(p, n) {
      let k = p.s.parts.length - 1;
      while (k > 0 && p.s.parts[k].at > n) k--;
      return k;
    }
    function fit(view) {
      const w = view[2], h = view[3], stage = q('.rc-stage');
      const k = Math.min(1, (stage.clientWidth - 2) / w, Math.max(240, window.innerHeight - stage.getBoundingClientRect().top - 12) / h);
      frame.style.width = w + 'px'; frame.style.height = h + 'px'; frame.style.transform = 'scale(' + k + ')';
      q('.rc-screen').style.width = Math.floor(w * k) + 'px';
      q('.rc-screen').style.height = Math.floor(h * k) + 'px';
      return k;
    }
    function paint(p, f, events) {
      const d = frame.contentDocument;
      if (!d || !d.body) return;
      [[d.documentElement, f.view[0]], [d.body, f.view[1]]].forEach(([el, attrs]) => {
        Array.from(el.attributes).forEach((a) => el.removeAttribute(a.name));
        Object.keys(attrs).forEach((n) => { if (!/^on/i.test(n)) el.setAttribute(n, attrs[n]); });
      });
      d.body.innerHTML = f.html.replace(/<(meta|base|object|embed|link)\b[^>]*>/gi, '');   // التسجيل صورة للشاشة بس: مايحمّلش ولا يحوّل لحتة
      const k = fit(f.view);
      frame.contentWindow.scrollTo(f.view[4], f.view[5]);
      d.querySelectorAll('[data-rs]').forEach((el) => { const at = el.getAttribute('data-rs').split(','); el.scrollTop = Number(at[0]); el.scrollLeft = Number(at[1]); });
      const click = events.filter((e) => e.k == null).pop(), key = events.filter((e) => e.k != null).pop();
      const dot = q('.rc-click'), badge = q('.rc-key');
      dot.hidden = !click;
      if (click) { dot.style.left = Math.round(click.x * k) + 'px'; dot.style.top = Math.round(click.y * k) + 'px'; }
      badge.hidden = !key;
      badge.textContent = key ? key.k : '';
    }
    // يرسم اللقطة رقم n من الجلسة؛ بيرجّع وقتها
    function show(n) {
      const p = st.play;
      if (!p) return Promise.resolve(0);
      n = Math.max(0, Math.min(p.s.frames - 1, n));
      p.n = n;
      q('.rc-seek').value = n;
      const k = partOf(p, n), want = ++p.want;
      return Promise.all([p.ready, chunk(p, k)]).then(([, o]) => {
        if (st.play !== p || want !== p.want || !document.contains(win)) return 0;
        const i = Math.min(o.f.length - 1, n - p.s.parts[k].at), f = o.f[i];
        const since = i ? o.f[i - 1].t : 0;
        paint(p, f, (o.e || []).filter((e) => e.t > since && e.t <= f.t + MIN_GAP));
        q('.rc-time').textContent = hms(f.t) + '  ·  ' + (n + 1) + ' / ' + p.s.frames;
        if (k + 1 < p.s.parts.length) chunk(p, k + 1).catch(() => {});
        say('');
        return f.t;
      });
    }
    function pause() {
      const p = st.play;
      if (!p) return;
      p.on = false; p.run++;
      clearTimeout(p.timer);
      q('[data-r="toggle"]').textContent = '▶ تشغيل';
    }
    function timeOf(p, n) {
      const k = partOf(p, n);
      return chunk(p, k).then((o) => o.f[Math.min(o.f.length - 1, n - p.s.parts[k].at)].t);
    }
    // اللقطة اللي بعدها بعد الوقت اللي كان بينهم فعلًا (السكوت الطويل بيتقصّر لثانيتين)، مقسوم على السرعة
    function step(run) {
      const p = st.play;
      if (!p || p.run !== run || !document.contains(win)) return;
      const n = p.n;
      if (n >= p.s.frames - 1) { pause(); return; }
      const stop2 = (e) => { pause(); fail(e); };
      Promise.all([timeOf(p, n), timeOf(p, n + 1)]).then(([a, b]) => {
        if (st.play !== p || p.run !== run) return;
        p.timer = setTimeout(() => show(n + 1).then(() => step(run)).catch(stop2), Math.max(90, Math.min(2000, b - a) / Number(q('.rc-speed').value)));
      }).catch(stop2);
    }
    function toggle() {
      const p = st.play;
      if (!p) return;
      if (p.on) { pause(); return; }
      p.on = true;
      const run = ++p.run;
      q('[data-r="toggle"]').textContent = '⏸ وقّف';
      if (p.n >= p.s.frames - 1) show(0).then(() => step(run)).catch(fail);
      else step(run);
    }
    function jump(n) { pause(); show(n).catch(fail); }
    function openPlay(i) {
      const s = st.list[i];
      if (!s) return;
      st.sel = i; drawList();
      q('.rc-list').classList.add('hidden');
      q('.rc-top').classList.add('hidden');
      q('.rc-hint').classList.add('hidden');
      q('.rc-play').classList.remove('hidden');
      q('[data-r="toggle"]').focus();
      q('.rc-who').textContent = (st.users[s.user] || '—') + ' · ' + q('.rc-day').value + ' · ' + hm(s.from) + ' – ' + hm(s.to);
      q('.rc-seek').max = s.frames - 1;
      const p = st.play = { s: s, n: 0, on: false, run: 0, want: 0, timer: 0, cache: {}, ready: null };
      p.ready = new Promise((ok) => { frame.onload = () => ok(); frame.srcdoc = page(); });
      say('بيحمّل التسجيل…');
      show(0).then((t) => { if (t && st.play === p) toggle(); }).catch(fail);
    }
    function back() {
      pause();
      st.play = null;
      q('.rc-play').classList.add('hidden');
      q('.rc-list').classList.remove('hidden');
      q('.rc-top').classList.remove('hidden');
      q('.rc-hint').classList.remove('hidden');
      say('');
      q('.rc-list').focus();
    }

    // ---------------- الأزرار والمفاتيح
    q('.rc-day').addEventListener('change', () => load());
    q('.rc-user').addEventListener('change', () => load());
    q('.rc-enabled').addEventListener('change', save);
    q('.rc-days').addEventListener('change', save);
    q('.rc-list tbody').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) openPlay(Number(tr.getAttribute('data-k'))); });
    q('.rc-bar').addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      const r = b.getAttribute('data-r');
      if (r === 'back') back();
      else if (r === 'toggle') toggle();
      else if (st.play) jump(st.play.n + (r === 'next' ? 1 : -1));
    });
    q('.rc-seek').addEventListener('input', () => jump(Number(q('.rc-seek').value)));
    win.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (st.play) {
        const tag = e.target.tagName;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(); }
        else if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'SELECT') { e.preventDefault(); toggle(); }
        else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && tag !== 'SELECT') { e.preventDefault(); jump(st.play.n + (e.key === 'ArrowRight' ? 1 : -1)); }
        return;
      }
      if (!e.target.closest('.rc-list')) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        st.sel = Math.max(0, Math.min(st.list.length - 1, st.sel + (e.key === 'ArrowDown' ? 1 : -1)));
        drawList();
      } else if (e.key === 'Enter') { e.preventDefault(); openPlay(st.sel); }
    });

    call('screenrec_state').then((s) => { if (document.contains(win)) settings(s); }).catch(fail);
    load();
  };
})();
