// أجزا على أي مقاس شاشة لوحده (كلامه 2027-01-01: «انت المفروض تظبت الشاشات تتطبع على اى مقاس شاشه بشكل تلقاىى»).
// الشاشات متصممة على مساحة معيّنة (WANT تحت). شاشة أصغر منها، أو تكبير من المتصفح أو من الويندوز، كانت بتخنق اسم الصنف وتطوّل السطر.
// هنا: لو المساحة أقل، البرنامج كله بيترسم أصغر بنفس النسبة (zoom على الصفحة) فبيفضل بترتيبه كامل. المساحة الكافية: مفيش أي فرق.
// الصفحة كلها بتشوف المساحة «بعد الرسم»: vh/vw (--vh و--vw في الـCSS)، قواعد @media، matchMedia، مقاس الشباك، مكان العناصر والماوس.
// قبل أي ملف تاني. الموبايل بترتيبه زي ما هو، والورق المطبوع بمقاسه الأصلي.
(function () {
  'use strict';
  const W = window, D = document, R = D.documentElement;
  const WANT = { royal: [1536, 760], modern: [1366, 700] };   // أقل مساحة بيبان فيها التصميم كامل (tests/e2e/agza-fit.spec.cjs). «كلاسيك» = مساحة لاب 1920×1080 على 125%: أي شاشة أصغر بتاخد نفس الرسمة ونفس عدد الأصناف
  const PHONE = 600, TOUCH = 900, LEAST = 0.43;
  let s = 1, printing = false;

  const getter = (o, k) => { const d = Object.getOwnPropertyDescriptor(o, k); return d && d.get; };
  const iw = getter(W, 'innerWidth'), ih = getter(W, 'innerHeight'), mm = W.matchMedia.bind(W);
  const real = () => [iw ? iw.call(W) : W.innerWidth, ih ? ih.call(W) : W.innerHeight];
  const px = (text) => (s === 1 ? text : String(text).replace(/(\d+(?:\.\d+)?)px/g, (_, n) => Math.round(n * s * 100) / 100 + 'px'));

  function want() {
    const [w, h] = real(), t = R.classList.contains('ag-d-modern') ? WANT.modern : WANT.royal;
    if (printing || w < PHONE || (w < TOUCH && mm('(pointer: coarse)').matches)) return 1;
    const k = Math.min(1, w / t[0], h / t[1]);
    return k > 0.97 ? 1 : h / Math.ceil(h / Math.max(LEAST, k));   // الارتفاع الجديد رقم صحيح: مفيش كسر بكسل تحت
  }

  // قواعد المقاسات (@media … px) بالمساحة الجديدة
  const rules = [], seen = new WeakSet();
  function collect() {
    const walk = (list) => { for (const r of list) { if (r.media && /\dpx/.test(r.media.mediaText)) rules.push([r, r.media.mediaText]); if (r.cssRules && r.cssRules.length) walk(r.cssRules); } };
    for (const sh of D.styleSheets) {
      if (seen.has(sh)) continue;
      try { walk(sh.cssRules); seen.add(sh); } catch (e) { /* ملف من برة أو لسه بيتحمّل */ }
    }
  }
  const own = D.createElement('style');
  own.id = 'agFit';
  function draw() {
    const [w, h] = real();
    own.textContent = s === 1 ? '' : 'html{zoom:' + s + ';--vw:' + (w / s / 100).toFixed(6) + 'px;--vh:' + (h / s / 100).toFixed(6) + 'px}' +
      'body>iframe{zoom:' + 1 / s + '}';   // ورق الطباعة (اللاصقة، الإيصال، الكوبون) iframe تحت body: التصغير كان بيوصله، فبيترجّع بمقاسه بالظبط
  }
  function fit() {
    const n = want(), was = s;
    s = n;
    if (n !== was || (n !== 1 && rules.length === 0)) { collect(); rules.forEach((x) => { const t = px(x[1]); if (x[0].media.mediaText !== t) x[0].media.mediaText = t; }); }
    draw();
    asks.forEach((q) => q.tell());
    return n !== was;
  }

  // matchMedia بالمساحة الجديدة، والسامعين بيتبلّغوا لما الإجابة تتغيّر
  const asks = new Set();
  W.matchMedia = function (q) {
    if (!/\dpx/.test(q)) return mm(q);
    const ears = new Set(), now = () => mm(px(q)).matches;
    let last = now();
    const m = {
      media: q, onchange: null, get matches() { return now(); },
      addEventListener: (k, f) => { if (k === 'change') { ears.add(f); asks.add(m); } }, removeEventListener: (k, f) => { ears.delete(f); },
      addListener: (f) => { ears.add(f); asks.add(m); }, removeListener: (f) => { ears.delete(f); },
      tell: () => { const v = now(); if (v === last) return; last = v; const e = { type: 'change', matches: v, media: q, target: m }; ears.forEach((f) => (f.handleEvent || f).call(f.handleEvent ? f : m, e)); if (m.onchange) m.onchange(e); },
    };
    return m;
  };

  // مقاس الشباك ومكان العناصر والماوس: كلهم بنفس المقياس اللي الشاشات بتكتب بيه (style.left وغيره)
  const size = (k, g) => { if (g) Object.defineProperty(W, k, { configurable: true, enumerable: true, get: () => { const v = g.call(W); return s === 1 ? v : Math.round(v / s); }, set(v) { Object.defineProperty(W, k, { configurable: true, enumerable: true, writable: true, value: v }); } }); };
  size('innerWidth', iw); size('innerHeight', ih);
  const gb = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () { const r = gb.call(this); return s === 1 ? r : new DOMRect(r.x / s, r.y / s, r.width / s, r.height / s); };
  ['clientX', 'clientY', 'x', 'y', 'pageX', 'pageY'].forEach((k) => {
    const g = getter(MouseEvent.prototype, k);
    if (g) Object.defineProperty(MouseEvent.prototype, k, { configurable: true, enumerable: true, get() { const v = g.call(this); return s === 1 ? v : v / s; } });
  });
  const at = D.elementFromPoint.bind(D);
  D.elementFromPoint = (x, y) => at(x * s, y * s);

  D.head.appendChild(own);
  // أول سامع للـresize: باقي الشاشات بتلاقي المقاس الجديد جاهز. التكبير من المتصفح (Ctrl + أو بكرة الماوس) بييجي هنا برضه
  W.addEventListener('resize', fit);
  W.addEventListener('beforeprint', () => { printing = true; fit(); });
  W.addEventListener('afterprint', () => { printing = false; fit(); });
  fit();
  W.AgzaFit = { fit: () => { if (fit()) W.dispatchEvent(new Event('resize')); }, get scale() { return s; } };   // device.js: لما التصميم يتغيّر
})();
