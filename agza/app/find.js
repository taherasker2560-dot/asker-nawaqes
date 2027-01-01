/* أجزا: خانات «بحث عن صنف» زي فارما فلاي (frmItemsSearch): «السعر» و«السعر الى»، «الفئة» و«المورد» بـ«..».
   طلب المالك (2026-12-26): «ببحث بالسعر من كذا لكذا، وببحث بالبارتيشن بتاع الصنف، يعني لو هو نقط او حبوب … بتنقل بالكيبورد وبتمشي»، في كل التصميمات.
   المفاتيح اتشافت على شاشة فارما فلاي نفسها (2026-12-26):
   ↓ / ↑ (وTab): الاسم ← السعر ← السعر الى ← «..» الفئة ← «..» المورد ← النتيجة. Enter في أي خانة = بحث، وعلى «..» يفتح القايمة.
   «السعر» لوحده = السعر ده بالظبط، ومع «السعر الى» = من كذا لكذا. القايمة: الكتابة بتصفّي بأي جزء من الاسم، وEnter ياخد ويروح للخانة اللي بعدها.
   مشترك بين البيع والمرتجع (sales.js) والمشتريات ومرتجعها (purchases.js): الشباك والنتيجة عندهم، والخانات هنا.
   وباقي الشاشات (تعديل المخزون، التحويل، التبادل، العروض، عروض الأسعار، الحجز، الجملة) الشباك كله من هنا: screen. */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 1776).replace(/٫/g, '.').replace(/[٬،]/g, ',');
  const plain = (s) => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ً-ْـ]/g, '');
  // أسماء الفئات في الدفتر بالإنجليزي (DROPS): الاسم اللي بيتقال بالعربي بيظهر جنبها، والبحث بيه بيلاقيها
  const SAY = [[/drop/i, 'نقط، قطرة'], [/tablet|capsul|\btabs?\b/i, 'حبوب، أقراص، كبسول، برشام'], [/syrup|suspension/i, 'شراب، معلق'], [/cream|ointment|\bgel/i, 'كريم، مرهم، جل'],
    [/supposit/i, 'لبوس'], [/sachet|granul|effer/i, 'أكياس، فوار'], [/ampoul|inject|\bamps?\b/i, 'أمبول، حقن'], [/vial/i, 'فيال، حقن'], [/mouth/i, 'مضمضة، غسول فم'], [/hair/i, 'شعر، شامبو'],
    [/skin/i, 'بشرة'], [/baby|infant/i, 'أطفال، لبن'], [/fridge/i, 'تلاجة'], [/accessor/i, 'مستلزمات، إكسسوارات'], [/soap/i, 'صابون'], [/spray/i, 'بخاخ'], [/douche?|doush/i, 'غسول'], [/herb/i, 'أعشاب'],
    [/protein/i, 'بروتين'], [/sugar/i, 'سكر دايت'], [/antisept/i, 'مطهر'], [/lab/i, 'معمل'], [/paper/i, 'ورق']];
  const say = (n) => { const x = SAY.find((y) => y[0].test(n)); return x ? x[1] : ''; };

  // اسم المفتاح زي البيع (combo)، من الحدث نفسه. الشاشات اللي شبابيكها بتاخد الحدث بس (p.key(e)) والبيع (p.key(c, e)) بينادوا نفس الدالة
  const chord = (e) => (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + (/^(Arrow|Page|Enter$|Delete$|Backspace$|F\d)/.test(e.key) ? e.key : e.code || e.key);
  const either = (fn) => (c, e) => {
    if (!c || !c.target) return fn(c, e);
    if (c.key === 'Enter' && c.target.closest && c.target.closest('button[data-close]')) return false;   // Enter على «خروج» بيدوسه هو
    const done = fn(chord(c), c);
    if (!done && /^F([2-46-9]|10)$/.test(chord(c))) c.preventDefault();   // F3 في الشباك مايفتحش بحث المتصفح (F1 وF5 وF11 وF12 زي ما هم)
    return done;
  };

  // Enter على خانة الكود الفاضية بيفتح البحث على طول، حتى ورا Enter اللي نزّل الصنف (كلامه 2026-12-26: كده بينزّل الصنف اللي بعده بالاسم).
  // المفتاح اللي فاضل مدوس مش دوسة جديدة
  let extra = false;
  window.addEventListener('keydown', (e) => { if (e.key === 'Enter') extra = e.repeat; }, true);
  const wanted = () => !extra;

  const KINDS = {
    cat: { title: 'اختيار فئة الأصناف', all: 'كل الفئات', col: 'category', path: '/categories?select=id,no,name_ar&active=eq.true&order=no.asc.nullslast,name_ar.asc', name: (x) => x.name_ar, code: (x) => (x.no == null ? x.id : x.no), hint: say },
    sup: { title: 'اختيار مورد', all: 'كل الموردين', col: 'supplier', path: '/suppliers?select=id,legacy_id,name&active=eq.true&order=name.asc', name: (x) => x.name, code: (x) => x.legacy_id || x.id, hint: () => '' }
  };
  const kept = {};   // القوايم بتتجاب مرة كل 5 دقايق
  function load(ui, k) {
    const h = kept[k];
    if (h && Date.now() - h.at < 300000) return Promise.resolve(h.list);
    return ui.call(KINDS[k].path).then((r) => { kept[k] = { at: Date.now(), list: r || [] }; return kept[k].list; });
  }

  /* علبة اتمرّرت (أو باركودها اتكتب) في خانة من خانات البحث: { code, gs } أو null. agza.js بيقول على Enter نفسه: e.agFast = كام رقم نزلوا بسرعة
     الاسكانر، وe.agAll = كل اللي نزلوا من ساعة ما الإيد سابت الكيبورد. الأولى بتقول «ده اسكانر»، والتانية هي الكود: السعر اللي كان مكتوب قبله بره، والباركود
     اللي الاسكانر وقف في نصه كامل (باقيه لوحده ممكن يبقى كود صنف تاني). gs = الباركود المربع (gs1.js) */
  const gs1 = (s) => (window.AgzaGs1 ? window.AgzaGs1.parse(s) : null);
  function boxCode(e, text, least) {
    const s = ascii(text).trim(), gs = gs1(s);
    if (gs) return { code: gs.code, gs };
    const n = (e && e.agFast) || 0, all = Math.max(n, (e && e.agAll) || 0), t = (/\d+$/.exec(s) || [''])[0];
    if (n < least || t.length < n) return null;
    // وقفة أطول من كده في نص الباركود: الباقي قصير والخانة كلها باركود سليم (رقم التحقق مظبوط) = هو الكود
    if (all < 8 && all < t.length && /^(\d{8}|\d{12,14})$/.test(t) && gs1('01' + t.padStart(14, '0'))) return { code: t };
    const code = t.slice(-all), st = gs1(code);   // ملصق العلبة ورا سعر اتكتب قبله
    return st ? { code: st.code, gs: st } : { code };
  }

  const pickBox = (k, label) => '<div class="sa-fp"><span>' + label + '</span><output data-out="' + k + '" data-open="' + k + '" class="ag-muted" dir="auto">الكل</output>' +
    '<button type="button" class="it-btn it-soft" data-open="' + k + '" aria-label="اختيار ' + label + '">..</button></div>';
  const html = () => '<div class="sa-flt" role="group" aria-label="بحث بالسعر والفئة والمورد">' +
    '<label class="sa-fp sa-pr"><span>السعر <kbd>[F4]</kbd></span><input data-p1 data-scan type="text" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
    '<label class="sa-fp sa-pr"><span>السعر الى</span><input data-p2 data-scan type="text" inputmode="decimal" dir="ltr" autocomplete="off"></label>' +
    pickBox('cat', 'الفئة') + pickBox('sup', 'المورد') + '</div>';

  /* o: ui، popup(name, title, inner)، close(p)، input (خانة الاسم)، change() الشروط اتغيّرت، go() ادخل على النتيجة،
     leave() المؤشر رجع للخانات، code(رقم) باركود اتمرّر والمؤشر في خانة سعر */
  function wire(p, o) {
    const p1 = p.q('[data-p1]'), p2 = p.q('[data-p2]'), btn = { cat: p.q('button[data-open="cat"]'), sup: p.q('button[data-open="sup"]') }, val = { cat: null, sup: null };
    const stops = [o.input, p1, p2, btn.cat, btn.sup];
    let timer = 0;
    const num = (x) => { const t = ascii(x.value).trim().replace(/,/g, '.'); return t === '' ? null : /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN; };
    const range = () => { const a = num(p1), b = num(p2); return { a, b, from: a, to: b == null ? a : b }; };   // «السعر» لوحده = بالظبط
    const f = {
      any: () => !!(val.cat || val.sup || num(p1) != null || num(p2) != null),
      typed: false,   // خانة سعر اتكتب فيها وبحثها لسه مابدأش
      bad() {
        const r = range();
        if (Number.isNaN(r.a) || Number.isNaN(r.b)) return 'اكتب السعر أرقام';
        return r.a != null && r.b != null && r.a > r.b ? '«السعر» أكبر من «السعر الى»' : '';
      },
      query() {
        const r = range(), q = [];
        if (r.from != null) q.push(r.from === r.to ? 'public_price=eq.' + r.from : 'public_price=gte.' + r.from);
        if (r.to != null && r.from !== r.to) q.push('public_price=lte.' + r.to);
        ['cat', 'sup'].forEach((k) => { if (val[k]) q.push(KINDS[k].col + '=eq.' + encodeURIComponent(KINDS[k].name(val[k]))); });
        return q.length ? '&' + q.join('&') : '';
      },
      // «المطلوب من المورد» (قايمة عند الشاشة نفسها) بنفس الشروط
      match(r) {
        const g = range(), v = r.public_price == null ? null : Number(r.public_price);
        if (g.from != null && !(v != null && v >= g.from - 1e-9)) return false;
        if (g.to != null && !(v != null && v <= g.to + 1e-9)) return false;
        return ['cat', 'sup'].every((k) => !val[k] || r[KINDS[k].col] === KINDS[k].name(val[k]));
      },
      open,
      // المفاتيح بتاعة الخانات (والمؤشر مش في النتيجة): true = اتعملت
      key(c, e) {
        const a = document.activeElement, i = stops.indexOf(a), on = a === btn.cat ? 'cat' : a === btn.sup ? 'sup' : '';
        if (c === 'Enter' && (a === p1 || a === p2)) { const t = ascii(a.value).trim(), h = boxCode(e, t, 3) || (/^\d{8,14}$/.test(t) ? { code: t } : null); if (h) { o.code(h.code, h.gs); return true; } }
        if (c === 'F4') { const x = a === p1 ? o.input : p1; x.focus(); x.select(); return true; }
        if (c === 'ArrowDown' || c === 'ArrowUp') {
          const n = (i < 0 ? 0 : i) + (c === 'ArrowDown' ? 1 : -1);
          if (n >= stops.length) o.go(); else if (n >= 0) { stops[n].focus(); if (stops[n].select) stops[n].select(); }
          return true;
        }
        if (!on) return false;
        if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space') { open(on); return true; }
        if (c === 'Delete' || c === 'Backspace') { set(on, null); o.change(); return true; }
        if (e && e.key && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) { open(on, e.key); return true; }   // حرف على «..» = القايمة بالحرف ده
        return false;
      }
    };
    function set(k, x) {
      val[k] = x;
      const out = p.q('output[data-out="' + k + '"]'), h = x ? KINDS[k].hint(KINDS[k].name(x)) : '';
      out.textContent = x ? KINDS[k].name(x) : 'الكل'; out.title = h; out.classList.toggle('ag-muted', !x); out.classList.toggle('on', !!x);
    }
    [p1, p2].forEach((x) => {
      x.addEventListener('input', () => { f.typed = true; clearTimeout(timer); timer = setTimeout(() => { if (f.typed) { f.typed = false; o.change(); } }, 250); });
      x.addEventListener('focus', () => { x.select(); });
    });
    stops.slice(1).forEach((x) => x.addEventListener('focus', () => o.leave()));
    p.w.addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) open(b.getAttribute('data-open')); });

    function open(k, first) {
      const K = KINDS[k];
      const w = o.popup('fpick', K.title, '<label class="sa-f"><span>اكتب جزء من الاسم المراد البحث عنه</span><input data-q type="text" dir="auto" autocomplete="off" spellcheck="false"></label>' +
        '<div class="sa-list sa-fplist"><table><thead><tr><th>الكود</th><th>الاسم</th></tr></thead><tbody></tbody></table></div>' +
        '<div class="sa-foot"><button type="button" class="it-btn" data-take>اختيار</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>');
      w.typing = true;
      const q = w.q('[data-q]'), tb = w.q('tbody');
      let all = [], shown = [], at = 0, ready = false, want = false;
      const paint = () => { Array.prototype.forEach.call(tb.children, (tr, i) => tr.classList.toggle('on', i === at)); const on = tb.children[at]; if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); };
      const draw = () => {
        tb.innerHTML = shown.map((x, i) => { const n = x.all ? K.all : K.name(x), h = x.all ? '' : K.hint(n);
          return '<tr data-k="' + i + '"><td dir="ltr">' + (x.all ? '' : esc(K.code(x))) + '</td><td><span dir="auto">' + esc(n) + '</span>' + (h ? '<small>' + esc(h) + '</small>' : '') + '</td></tr>'; }).join('') ||
          '<tr><td colspan="2" class="ag-muted">مفيش اسم فيه «' + esc(q.value.trim()) + '»</td></tr>';
        paint();
      };
      // زي فارما فلاي: أي جزء من الاسم؛ اللي بيبدأ باللي اتكتب الأول
      const filter = () => {
        const t = plain(ascii(q.value).trim()), pos = (x) => { const i = plain(K.name(x)).indexOf(t); return i === 0 ? 0 : i > 0 ? 1 : String(K.code(x)) === t ? 0 : plain(K.hint(K.name(x))).indexOf(t) >= 0 ? 1 : 9; };
        shown = t ? all.filter((x) => !x.all && pos(x) < 9).map((x, i) => ({ x, i, r: pos(x) })).sort((a, b) => a.r - b.r || a.i - b.i).map((y) => y.x) : all.slice();
        at = t || !val[k] ? 0 : Math.max(0, shown.findIndex((x) => x.id === val[k].id));
        draw();
      };
      const take = (i) => {
        const x = shown[i]; if (!x) return;
        o.close(w); set(k, x.all ? null : x);
        // زي فارما فلاي: بعد الاختيار على الخانة اللي بعدها، وبعد المورد على النتيجة
        if (k === 'cat') { btn.sup.focus(); o.change(); } else { btn.sup.focus(); o.change(); if (!x.all) o.go(); }
      };
      w.key = either((c, e) => {
        const s = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[c];
        if (s) { at = Math.max(0, Math.min(shown.length - 1, at + s)); paint(); return true; }
        if (c === 'Enter' || c === 'NumpadEnter') {
          const t = ascii(q.value).trim(), h = boxCode(e, t, 3) || (ready && !shown.length && /^\d{8,14}$/.test(t) ? { code: t } : null);
          if (h) { o.close(w); o.code(h.code, h.gs); } else if (ready) take(at); else want = true;   // باركود اتمرّر والقايمة مفتوحة
          return true;
        }
        return false;
      });
      w.esc = () => { o.close(w); btn[k].focus(); };
      w.w.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) setTimeout(() => { if (!o.busy || !o.busy()) btn[k].focus(); }, 0); });
      w.q('[data-take]').onclick = () => take(at);
      tb.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { at = Number(tr.getAttribute('data-k')); paint(); q.focus(); } });
      tb.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) take(Number(tr.getAttribute('data-k'))); });
      q.addEventListener('input', filter);
      q.value = first || '';
      q.focus();
      load(o.ui, k).then((l) => { all = [{ all: true }].concat(l); ready = true; filter(); if (want && w.w.isConnected) w.key('Enter'); })
        .catch((e) => { tb.innerHTML = '<tr><td colspan="2" class="ag-err">' + esc(e.message) + '</td></tr>'; });
      return w;
    }
    return f;
  }

  /* نتيجة البحث نفسها: الصفحات والمؤشر جواها وEnter (واحدة للبيع والمشتريات). o:
     ui، popup، close، input، cols (عدد الأعمدة)، auto (Enter اتداس في خانة الكود)، clean(نص)، top() الشباك ده اللي فوق؟، open() لسه مفتوح؟
     fetch(q, F, from, alive) صفوف (from = 0 أول مرة)، row(r) خلايا السطر، extra(list) كلام جنب العدد، status(r أو null) المؤشر على صنف
     take(r)، code(رقم، gs)، alone(list, q) صنف بينزل لوحده وهو بيتكتب، keys(c) مفاتيح الشاشة نفسها (F2، F3…) */
  const STEP = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }, FLAGS = ['bySound', 'fromPo', 'notPo', 'inLoc', 'cut'];
  function results(p, o) {
    const input = o.input, box = p.q('.sa-list'), body = box.querySelector('tbody'), count = p.q('.sa-count');
    // moved = المؤشر جوه النتيجة. want = مستني النتيجة: 'take' Enter (صنف واحد بينزل)، 'go' سهم (بيدخل القايمة بس). after = مفاتيح مستنية باقي القايمة
    let list = [], at = 0, moved = false, seq = 0, timer = 0, want = o.auto ? 'take' : '', loading = false, typed = false, more = false, from = 0, pull = null, after = [];
    const F = wire(p, { ui: o.ui, popup: o.popup, close: o.close, input, code: o.code, change: () => { moved = false; run(); }, go: () => enter(),
      leave: () => { want = ''; after = []; if (moved) { moved = false; mark(); } } });   // راح لخانة تانية: Enter اللي قبلها مايخطفش المؤشر
    const mark = () => {
      Array.prototype.forEach.call(body.children, (tr, i) => tr.classList.toggle('on', moved && i === at));
      const on = moved && body.children[at];
      if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
      if (o.status) o.status((moved && list[at]) || null);
    };
    const draw = () => {
      count.innerHTML = !input.value.trim() && !F.any() ? '' : 'عدد أصناف نتيجة البحث: <b>' + list.length + (more || list.cut ? '+' : '') + '</b>' + (o.extra ? o.extra(list) : '');
      body.innerHTML = list.map((r, i) => '<tr data-k="' + i + '" class="' + (o.faint === false || Number(r.onhand_units) > 0 ? '' : 'none') + '">' + o.row(r) + '</tr>').join('') +
        (more ? '<tr class="sa-more"><td colspan="' + o.cols + '" class="ag-muted">فيه أصناف تانية: انزل بالسهم أو بالماوس وهي بتكمّل</td></tr>' : '');
    };
    const flags = (to, src) => { FLAGS.forEach((k) => { if (src[k]) to[k] = src[k]; }); return to; };
    // أول مية صنف، والباقي بينزل لما يوصل لآخرهم (فارما فلاي بيعرضهم كلهم)
    const page = (rows) => {
      rows = rows || [];
      if (rows.next != null) { more = rows.more; from = rows.next; return rows; }   // الدفعة بتقول هي وقفت فين (مخزن المرتجع)
      from += 100;
      more = rows.length > 100 && !rows.bySound && !rows.fromPo && !rows.inLoc;
      if (!more && !(rows.inLoc && rows.length > 100)) return rows;
      const l = flags(rows.slice(0, 100), rows);
      if (!more) l.cut = true;
      return l;
    };
    const deeper = (then) => {
      if (!more) { if (then) then(); return; }
      if (loading || typed || F.typed) return;   // بحث جديد في السكة: القايمة دي هتتبدّل
      if (then) after.push(then);
      if (pull) return;
      const my = seq, live = () => my === seq && o.open();
      const job = o.fetch(input.value.trim(), F, from, live).then((rows) => {
        if (!live()) return;
        const had = new Set(list.map((r) => r.id)), was = box.scrollTop;
        list = flags(list.concat(page(rows).filter((r) => !had.has(r.id))), list);
        draw(); mark(); box.scrollTop = was;   // اللي بينزل بالماوس مايرجعش للصنف المتعلّم
      }).catch((e) => { if (live()) { after = []; count.textContent = e.message; } }).then(() => {
        if (pull !== job) return;
        pull = null;
        const q = after; after = [];
        q.forEach((fn) => { if (live()) fn(); });   // صنف نزل والشباك اتقفل: باقي الدوسات ملهاش مكان
      });
      pull = job;
    };
    box.addEventListener('scroll', () => { if (more && box.scrollTop + box.clientHeight > box.scrollHeight - 160) deeper(); });
    const take = (i) => { if (list[i]) o.take(list[i]); };
    // «ادخل على النتيجة»: الأسهم بعدها بتختار صنف، وEnter ياخده
    const enter = () => {
      if (typed || F.typed) { want = 'go'; run(); return; }
      if (loading) { want = 'go'; return; }
      if (!list.length) return;
      at = 0; moved = true; input.focus(); mark();
    };
    const run = () => {
      clearTimeout(timer);
      typed = F.typed = moved = false; pull = null; after = []; from = 0;
      const q = input.value.trim(), my = ++seq, live = () => my === seq && o.open(), bad = F.bad();
      if (bad || (!o.clean(q) && !F.any())) { list = []; at = 0; more = loading = false; want = ''; draw(); mark(); if (bad) count.textContent = bad; return; }
      loading = true;
      count.textContent = 'بدوّر…';
      o.fetch(q, F, 0, live).then((rows) => {
        if (!live()) return;
        loading = false; list = page(rows); at = 0; moved = false; draw(); box.scrollTop = 0; mark();
        const one = list.length === 1 && !F.any() && o.top();
        if (one && o.alone && document.activeElement === input && o.alone(list, q)) { want = ''; take(0); return; }
        if (!want) return;
        const w = want; want = '';
        // نتيجة واحدة بتنزل لوحدها بس لو اسمها هو اللي اتكتب؛ اللي جه بالنطق يشوفه الأول
        if (one && w === 'take' && !list.bySound) take(0);
        else if (!list.length) count.textContent = F.any() ? 'مفيش صنف بالشروط دي' : 'مفيش صنف بالاسم ده';
        else if (o.top()) enter();
      }).catch((e) => { if (live()) { loading = false; want = ''; count.textContent = e.message; } });
    };
    input.addEventListener('input', () => { moved = false; want = ''; after = []; mark(); typed = true; clearTimeout(timer); timer = setTimeout(run, 200); });
    const rowOf = (e) => { const tr = e.target.closest('tr[data-k]'); return tr ? Number(tr.getAttribute('data-k')) : -1; };
    body.addEventListener('click', (e) => { const i = rowOf(e); if (i >= 0) { at = i; moved = true; after = []; input.focus(); mark(); } });   // الماوس اختار: اللي كان مستني باقي القايمة اتلغى
    body.addEventListener('dblclick', (e) => { const i = rowOf(e); if (i >= 0) take(i); });
    const key = (c, e) => {
      const step = STEP[c], go = c === 'Enter', to = () => { at = Math.max(0, Math.min(list.length - 1, at + step)); mark(); };
      if (moved && after.length && (step || go)) { after.push(() => key(c, e)); return true; }   // باقي القايمة بينزل: المفتاح ده بعد اللي قبله
      if (step && moved) {
        if (at + step >= list.length && more) deeper(to);
        else if (at === 0 && step === -1) { moved = false; mark(); input.focus(); }   // ↑ من أول صنف = رجوع للخانات
        else to();
        return true;
      }
      if (step === 10) { enter(); return true; }
      if (step === -10) return true;
      if (!moved && F.key(c, e)) return true;   // ↓ ↑ بين الخانات وF4 و«..» زي فارما فلاي
      if (c === 'F4') { moved = false; mark(); return F.key(c, e); }
      if (o.keys && o.keys(c)) return true;
      if (!go) return false;
      const q = ascii(input.value).trim(), h = boxCode(e, q, 6);
      if (h) { o.code(h.code, h.gs); return true; }   // باركود اتمرّر على اسم مكتوب
      if (!moved && /^\d+$/.test(q) && (!F.any() || q.length >= 8 || (e && e.agFast >= 3))) { o.code(q); return true; }   // كود أو باركود اتكتب في البحث
      if (typed || F.typed) { want = 'take'; run(); }   // Enter قبل ما البحث يبدأ: يبدأ دلوقتي، والنتيجة تتاخد لما توصل
      else if (loading) want = 'take';
      else if (list.length && (moved || (list.length === 1 && !F.any()))) take(at);
      else if (list.length) enter();   // أول Enter بيدخل القايمة، والتانية بتاخد
      else count.textContent = F.bad() || (q || F.any() ? 'مفيش صنف بالشروط دي' : 'اكتب الاسم أو السعر، أو اختار الفئة أو المورد');
      return true;
    };
    return { F, key: either(key), run, again: () => { run(); input.focus(); },
      // «اختيار»: اللي اتعلّم بعد الكتابة، وإلا بحث الاسم الجديد الأول (اللي في القايمة لسه بتاع الاسم القديم)
      choose: () => {
        const some = !!input.value.trim() || F.any(), fresh = !typed && !F.typed;
        input.focus();
        if (moved && list[at]) take(at);
        else if (some && !fresh) { want = 'take'; run(); }
        else if (some && loading) want = 'take';
        else if (some && list.length === 1) take(0);
        else if (some && list.length) enter();
        else count.textContent = some ? 'مفيش صنف تختاره' : 'اكتب الاسم أو السعر، أو اختار الفئة أو المورد';
      } };
  }
  /* الشباك كله لباقي الشاشات (طلبه 2026-12-26 «أيوه، طبّقه»): نفس بحث البيع، من أول الاسم وF3 لوسطه. o:
     ui، id (خانة الاسم)، q (الاسم اللي اتكتب في خانة الكود)، popup، close، pops()، pick(كود أو باركود)، busy() الشاشة لسه بتحمّل حاجة
     live = «الموجود» هنا هو اللي يتباع (كل المخازن، من غير المنتهي): التعديل والتحويل بيشتغلوا على المنتهي كمان، فالاسم بيقولها والسطر مابيبهتش */
  const COLS = 'id,name_en,name_ar,public_price,pack_parts,unit_name,onhand_units,supplier,category';
  const clean = (s) => ascii(s).replace(/[,()*"\\%_]/g, '').trim();
  const words = (s) => String(s).split(/[\s,()*"\\%_]+/).map(clean).filter(Boolean).slice(0, 6);
  const price = (r) => (r.public_price == null ? '' : (Math.round(Number(r.public_price) * 100) / 100).toFixed(2));
  function stock(r) {
    const u = Number(r.onhand_units || 0), n = Number(r.pack_parts) || 1, a = Math.abs(u), sign = u < 0 ? '-' : '', unit = r.unit_name || 'شريط', two = (x) => Math.round(x * 100) / 100;
    if (n <= 1 || !u) return sign + two(a);
    const packs = Math.floor(a / n), rest = two(a - packs * n);
    return sign + (packs ? packs + (rest ? ' و' + rest + ' ' + unit : '') : rest + ' ' + unit);
  }
  function screen(o) {
    const ui = o.ui, M = window.AgzaMedia, own = (p) => { p.w = p.shade.firstChild; p.typing = true; return p; }, head = o.live ? 'الصالح (كل المخازن)' : 'الموجود (كل المخازن)';
    const p = own(o.popup('find', 'بحث عن صنف',
      '<div class="sa-line"><label for="' + o.id + '">الاسم</label><input id="' + o.id + '" type="text" dir="auto" autocomplete="off" spellcheck="false">' + M.mic('#' + o.id, 'قول اسم الصنف') + '</div>' +
      html() + '<div class="sa-line sa-togs"><button type="button" class="it-btn it-soft sa-mid" aria-pressed="false">البحث في وسط الاسم [F3]</button>' +
      '<button type="button" class="it-btn it-soft sa-smart" aria-pressed="false">البحث الذكى [F2]</button></div>' +
      '<p class="sa-count"></p><div class="sa-list"><table><thead><tr><th>الكود</th><th>اسم الصنف</th><th>سعر البيع</th><th>المورد</th><th>' + head + '</th></tr></thead><tbody></tbody></table></div>' +
      '<p class="sa-stat" role="status"></p>' +
      '<div class="sa-foot"><button type="button" class="it-btn" data-pick>اختيار</button><button type="button" class="it-btn it-soft" data-close>خروج</button></div>', true));
    const input = p.q('#' + o.id), midB = p.q('.sa-mid'), smartB = p.q('.sa-smart'), stat = p.q('.sa-stat');
    let mid = false;
    const fetch = (q, F, from) => {
      const ts = words(q), cut = F.query(), base = '/v_item_list?select=' + COLS + '&active=eq.true' + cut, page = '&order=name_en.asc,id.asc&limit=101' + (from ? '&offset=' + from : '');
      if (!ts.length) return cut ? ui.call(base + page) : Promise.resolve([]);
      const conds = ts.map((t, i) => { const a = mid || i ? '*' : ''; return 'or(name_en.ilike.' + a + t + '*,name_ar.ilike.' + a + t + '*)'; });
      const got = ui.call(base + '&and=' + encodeURIComponent('(' + conds.join(',') + ')') + page);
      return from ? got : got.then((rows) => (rows && rows.length > 100 ? rows : M.soundItems(ui, q, COLS, rows, cut ? { mid, cut, limit: 300 } : { mid })));
    };
    const pick = (v) => {
      if (o.busy && o.busy()) { stat.textContent = 'ثانية واحدة، الشاشة لسه بتحمّل. دوس تاني'; input.value = v; input.focus(); input.select(); return; }
      o.close(p); o.pick(String(v));
    };
    const paint = (b, on) => { b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); };
    const flip = { F3: () => { mid = !mid; paint(midB, mid); L.again(); }, F2: () => { M.setSmart(!M.smartOn()); paint(smartB, M.smartOn()); L.again(); } };
    const L = results(p, { ui, popup: (n, t, inner) => own(o.popup(n, t, inner)), close: o.close, input, cols: 5, auto: !!o.q, faint: !o.live, clean, fetch,
      top: () => { const l = o.pops(); return l[l.length - 1] === p; }, open: () => o.pops().indexOf(p) >= 0,
      row: (r) => '<td dir="ltr">' + esc(r.id) + '</td>' +
        '<td class="sa-name">' + M.pic(r.id) + '<span dir="auto">' + esc(r.name_en) + '</span>' + (r.name_ar && r.name_ar !== r.name_en ? '<small dir="auto">' + esc(r.name_ar) + '</small>' : '') + '</td>' +
        '<td dir="ltr">' + price(r) + '</td><td class="sa-sup" dir="auto">' + esc(r.supplier || '') + '</td><td dir="ltr">' + esc(stock(r)) + '</td>',
      status: (r) => { stat.textContent = r ? 'المختار: ' + r.name_en + ' · سعر البيع ' + (price(r) || '—') + ' · ' + head + ' ' + stock(r) + (r.supplier ? ' · ' + r.supplier : '') : ''; },
      take: (r) => pick(r.id), code: pick, keys: (c) => { if (flip[c]) flip[c](); return !!flip[c]; } });
    midB.onclick = flip.F3; smartB.onclick = flip.F2;
    paint(smartB, M.smartOn());
    p.q('[data-pick]').onclick = L.choose;
    p.key = L.key;
    input.value = o.q || '';
    if (o.q) L.run();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    return p;
  }
  window.AgzaFind = { html, results, screen, wanted };
})();
