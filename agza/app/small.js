/* أجزا (2026-12-09): شاشات صغيرة من فارما فلاي.
   «الآلة الحاسبة» (أدوات، Ctrl+Y): بتفتح فوق الشاشة اللي شغال فيها (مابتقفلهاش)، وبتتسحب من عنوانها ومكانها بيتفتكر. الكيبورد وهي
     متعلّمة: الأرقام و + − * / و . و % و ( )، Enter أو = النتيجة، Backspace يمسح رقم، Delete أو C يمسح الكل، Esc أو Ctrl+Y يقفلها.
     200+15% = 230 و200*15% = 30 زي آلات المحلات. آخر 8 عمليات تحت، و«نسخ» بينسخ النتيجة.
   «مبيعات توصيل لم تسلم» (مبيعات، Ctrl+E): زي فارما فلاي لما مفيش: رسالة «لا توجد طلبات غير منتهية». أجزا لسه مافيهوش توصيل
     (مفيش بيعة بتستنى تسليم)، فالرسالة دي هي الحقيقة لحد ما التوصيل يتبني. */
(function () {
  'use strict';
  window.AgzaScreens = window.AgzaScreens || {};
  const ascii = (s) => String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const appHidden = () => { const a = document.getElementById('app'); return !!a && a.classList.contains('hidden'); };

  // ------------------------------------------------------------------ الآلة الحاسبة
  let el = null, expr = '', done = false, tape = [];
  // 200+15% = 230 (النسبة من اللي قبلها)، و200*15% = 30
  function evaluate(s) {
    let i = 0;
    const peek = () => s[i];
    const number = () => {
      const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
      if (!m) throw new Error('bad');
      i += m[0].length;
      return parseFloat(m[0]);
    };
    function factor(base) {
      let v;
      if (peek() === '-') { i++; return -factor(base); }
      if (peek() === '+') { i++; return factor(base); }
      if (peek() === '(') { i++; v = sum(); if (peek() === ')') i++; } else v = number();
      while (peek() === '%') { i++; v = base == null ? v / 100 : base * v / 100; }
      return v;
    }
    function term(base) {
      let v = factor(base);
      while (peek() === '*' || peek() === '/') { const op = s[i++]; const r = factor(null); v = op === '*' ? v * r : v / r; }
      return v;
    }
    function sum() {
      let v = term(null);
      while (peek() === '+' || peek() === '-') { const op = s[i++]; const r = term(v); v = op === '+' ? v + r : v - r; }
      return v;
    }
    const v = sum();
    if (i < s.length || !isFinite(v)) throw new Error('bad');
    return Math.round(v * 1e6) / 1e6;
  }
  const show = (s) => s.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−');
  const fmt = (v) => String(v);
  function preview() {
    try { return expr ? fmt(evaluate(expr)) : '0'; } catch (e) { return ''; }
  }
  function draw() {
    if (!el) return;
    el.querySelector('.ca-expr').textContent = show(expr) || ' ';
    const r = el.querySelector('.ca-res');
    r.textContent = done ? (tape[0] ? tape[0].res : '0') : (preview() || '…');
    r.classList.toggle('ca-done', done);
    el.querySelector('.ca-tape').innerHTML = tape.map((t) => '<li><span>' + show(t.expr) + '</span><b>= ' + t.res + '</b></li>').join('');
  }
  function press(k) {
    const ops = '+-*/';
    if (k === 'C') { expr = ''; done = false; }
    else if (k === 'back') { if (done) { expr = ''; done = false; } else expr = expr.slice(0, -1); }
    else if (k === '=') {
      if (!expr) return;
      let v;
      try { v = evaluate(expr); } catch (e) { el.querySelector('.ca-res').textContent = 'العملية مش كاملة'; return; }
      tape.unshift({ expr, res: fmt(v) });
      tape = tape.slice(0, 8);
      expr = fmt(v);
      done = true;
    } else {
      if (done) { if (ops.indexOf(k) < 0 && k !== '%') expr = ''; done = false; }   // رقم بعد = يبدأ عملية جديدة، وعلامة تكمّل على النتيجة
      if (ops.indexOf(k) >= 0 && ops.indexOf(expr.slice(-1)) >= 0 && !(k === '-' && expr.slice(-1) !== '-')) expr = expr.slice(0, -1);   // علامتين ورا بعض: التانية مكان الأولى
      if (k === '.' && /\d*\.\d*$/.test(expr.split(/[-+*/()%]/).pop())) return;
      if (expr.length < 60) expr += k;
    }
    draw();
  }
  function calcHtml() {
    const b = (k, label, cls) => '<button type="button" data-k="' + k + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + label + '</button>';
    return '<div class="ag-win-bar"><b>الآلة الحاسبة</b><button type="button" class="ag-close" data-k="close" aria-label="قفل">×</button></div>' +
      '<div class="ca-body"><div class="ca-screen"><div class="ca-expr" dir="ltr"></div><div class="ca-res" dir="ltr">0</div></div>' +
      '<div class="ca-keys" dir="ltr">' +
        b('C', 'C', 'ca-fn') + b('back', '⌫', 'ca-fn') + b('%', '%', 'ca-fn') + b('/', '÷', 'ca-op') +
        b('7', '7') + b('8', '8') + b('9', '9') + b('*', '×', 'ca-op') +
        b('4', '4') + b('5', '5') + b('6', '6') + b('-', '−', 'ca-op') +
        b('1', '1') + b('2', '2') + b('3', '3') + b('+', '+', 'ca-op') +
        b('0', '0', 'ca-zero') + b('.', '.') + b('=', '=', 'ca-eq') +
      '</div><div class="ca-under"><button type="button" class="it-btn it-soft" data-k="copy">نسخ النتيجة</button><span class="ag-muted">Esc يقفل</span></div>' +
      '<ul class="ca-tape" dir="ltr"></ul></div>';
  }
  function closeCalc() { if (el) { el.remove(); el = null; } }
  function openCalc(u) {
    if (el) {
      if (el.contains(document.activeElement)) { closeCalc(); return; }   // Ctrl+Y تاني وهي متعلّمة: تقفل
      el.focus();
      return;
    }
    el = document.createElement('section');
    el.className = 'ca';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'الآلة الحاسبة');
    el.setAttribute('data-kind', 'calc');
    el.tabIndex = -1;
    el.innerHTML = calcHtml();
    document.body.appendChild(el);
    if (u && u.drag) u.drag(el);
    el.addEventListener('click', (e) => {
      const k = e.target.closest('[data-k]');
      if (!k) return;
      const v = k.getAttribute('data-k');
      if (v === 'close') { closeCalc(); return; }
      if (v === 'copy') {
        const t = el.querySelector('.ca-res').textContent;
        if (navigator.clipboard && /^-?[\d.]+$/.test(t)) navigator.clipboard.writeText(t).then(() => { k.textContent = 'اتنسخت ✓'; setTimeout(() => { if (el) k.textContent = 'نسخ النتيجة'; }, 1200); }).catch(() => { /* مفيش حافظة */ });
        el.focus();
        return;
      }
      press(v);
      el.focus();   // الكيبورد يفضل على الآلة بعد الدوسة
    });
    draw();
    el.focus();
  }
  window.AgzaScreens.calc = openCalc;

  // ------------------------------------------------------------------ «مبيعات توصيل لم تسلم»: رسالة فارما فلاي
  let box = null;
  function closeBox() { if (box) { box.remove(); box = null; } }
  function openBox() {
    closeBox();
    box = document.createElement('div');
    box.className = 'ag-msgshade';
    box.innerHTML = '<div class="ag-msgbox" role="alertdialog" aria-label="مبيعات توصيل لم تسلم" tabindex="-1"><p>لا توجد طلبات غير منتهية</p>' +
      '<button type="button" class="it-btn" data-ok>موافق</button></div>';
    document.body.appendChild(box);
    box.addEventListener('click', (e) => { if (e.target.closest('[data-ok]') || e.target === box) closeBox(); });
    box.querySelector('[data-ok]').focus();
  }
  window.AgzaScreens.undelivered = openBox;

  // الكيبورد قبل أي شاشة (على window): الرسالة بتاخد كل الأزرار لحد ما تتقفل، والآلة بتاخدها وهي متعلّمة بس
  window.addEventListener('keydown', (e) => {
    if (appHidden()) { closeBox(); closeCalc(); return; }
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (box) {
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') closeBox();
      stop();
      return;
    }
    if (!el || !el.contains(document.activeElement) || e.isComposing) return;
    if (e.ctrlKey || e.metaKey || e.altKey) {
      if (e.ctrlKey && !e.shiftKey && !e.altKey && e.code === 'KeyY') { closeCalc(); stop(); }
      return;   // باقي اختصارات البرنامج شغالة عادي
    }
    if (e.key === 'F2' && !e.shiftKey) { closeCalc(); stop(); return; }   // F2 تاني وهي متعلّمة بيقفلها (زي Ctrl+Y)
    const k = ascii(e.key);
    if (/^[0-9]$/.test(k) || k === '.' || k === '+' || k === '-' || k === '*' || k === '/' || k === '%' || k === '(' || k === ')') press(k);
    else if (k === '×' || k === 'x' || k === 'X') press('*');
    else if (k === '÷') press('/');
    else if (k === '٫' || k === ',') press('.');
    else if (e.key === 'Enter' || k === '=') press('=');
    else if (e.key === 'Backspace') press('back');
    else if (e.key === 'Delete' || e.code === 'KeyC') press('C');
    else if (e.key === 'Escape') closeCalc();
    else if (e.key === 'Tab') return;
    // أي زرار تاني وهي متعلّمة مايوصلش للشاشة اللي تحتها (S في البيع = حفظ مثلًا)
    stop();
  }, true);
})();
