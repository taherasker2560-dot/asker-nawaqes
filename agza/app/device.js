// أجزا (2026-12-13): «خيارات التشغيل» اللي فاضلة من اعدادات فارما فلاي، للجهاز ده (زي «كاشير منفصل» و«درج النقدية»):
//   «الوان النوافذ» (SkinsCombo)        : أزرق أجزا، أو نفس الأزرق بتباين عالي (كتابة أغمق وخطوط أوضح للشاشة اللي عليها نور جامد)
//   «شفافية النوافذ» (txtTransparency)  : شباك أجزا كله شفاف شوية؛ صفحة المتصفح ماتقدرش تعملها لنفسها، فبيعملها برنامج أجزا الصغير
//                                          على الجهاز (drawer.ps1، POST /drawer/window)
//   «بالامكان فتح اكثر من نسخة من البرنامج»: لو مقفولة، الشباك التاني بيقول إن أجزا مفتوح وتختار تشتغل فين (عمر ما يبقى فيه شباكين
//                                          شغالين: فاتورة مفتوحة هنا وهناك)
//   «اظهار اعلانات فلاى» (chkAdEnabled)  : عندنا «نصايح أجزا» بدل الإعلانات: سطر في الشاشة الرئيسية بمفتاح أو ميزة، بيتغير لوحده
(function () {
  'use strict';
  const KEY = 'agza.device.look';
  const SKINS = [['blue', 'أزرق أجزا'], ['contrast', 'أزرق بتباين عالي']];
  const OPACITY = [0, 10, 20, 30, 40];
  const BASE = 'http://127.0.0.1:8092/drawer/';
  const NOAPP = 'شفافية النوافذ محتاجة برنامج أجزا الصغير على الجهاز ده (بيقوم لوحده مع أجزا في خلال دقيقتين)';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function conf() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { c = {}; }
    return {
      skin: SKINS.some((s) => s[0] === c.skin) ? c.skin : 'blue',
      opacity: OPACITY.indexOf(Number(c.opacity)) >= 0 ? Number(c.opacity) : 0,
      multi: c.multi !== false,
      tips: c.tips !== false
    };
  }
  function applySkin() { document.documentElement.classList.toggle('ag-contrast', conf().skin === 'contrast'); }
  // الشفافية: من غير شفافية ومحدش غيّرها = مفيش حاجة تتبعت (الشباك الجديد مش شفاف أصلًا)
  function applyOpacity(force) {
    const op = conf().opacity;
    if (!force && !op) return Promise.resolve({ ok: true, skipped: true });
    return fetch(BASE + 'window', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ opacity: (100 - op) / 100 }) })
      .then((r) => r.json())
      .then((r) => (r && r.ok ? r : { ok: false, error: 'شفافية النوافذ: ' + ((r && r.error) || 'ماتعملتش') }))
      .catch(() => ({ ok: false, error: NOAPP }));
  }
  function save(c) {
    try { localStorage.setItem(KEY, JSON.stringify({ skin: c.skin, opacity: Number(c.opacity) || 0, multi: c.multi !== false, tips: c.tips !== false })); } catch (e) { /* مفيش تخزين */ }
    applySkin();
    drawTip();
  }

  // ------------------------------------------------------------------ «نصايح أجزا» (مكان «اظهار اعلانات فلاى»)
  // كل نصيحة مفتاح أو ميزة موجودة فعلًا في أجزا
  const TIPS = [
    'Ctrl+S على فاتورة فيها أصناف بيفتح فاتورة جديدة، وعلى الفاتورة الفاضية بيرجّعك للأولى',
    'في شاشة البيع: «/» مبيعات غير مكودة، و«*» أصناف سريعة البيع',
    'F2 خصم على الفاتورة، وShift+F2 خصم على الصنف المختار',
    '«اختار الصلاحية»: اكتب الصلاحية المطبوعة على العلبة زي 03/2028 واضغط Enter',
    'خيارات المبيعات ← «تحضير الأصناف بالرف» (P): ورقة بأصناف الفاتورة مترتبة بالرف والدرج',
    'التقرير اللي فيه عمود التصنيف: «فئات الأصناف» بتختار الفئات اللي تطلع في التقرير والطباعة',
    'Shift+F9 نسخة احتياطية دلوقتي، وأجزا بيعمل نسخه لوحده بمواعيد «اعدادات فلاى»',
    'M في شاشة البيع مذكرة على الفاتورة، وShift+X إلغاء العملية',
    'خيارات المبيعات ← «فتح خزينة النقدية» (O): الدرج من غير بيعة، لو متظبط في «اعدادات فلاى ← خيارات الطباعة»',
    'Ctrl+D تسليم خزينة النقدية، وCtrl+F متابعة خزينة النقدية'
  ];
  let tipAt = Math.floor(Math.random() * TIPS.length), tipTimer = 0;
  function drawTip() {
    const el = document.getElementById('agTip');
    if (!el) return;
    const on = conf().tips;
    el.hidden = !on;
    if (!on) { clearInterval(tipTimer); tipTimer = 0; return; }
    el.innerHTML = '<b>نصيحة</b><span>' + esc(TIPS[tipAt % TIPS.length]) + '</span>';
    if (!tipTimer) tipTimer = setInterval(() => { tipAt += 1; drawTip(); }, 45000);
  }

  // ------------------------------------------------------------------ «بالامكان فتح اكثر من نسخة من البرنامج»
  // الشبابيك بتكلّم بعض على BroadcastChannel (نفس الجهاز ونفس المتصفح): الشباك الجديد بيسأل «فيه حد؟»، واللي شغال بيرد.
  // كل شباك بيرد دايمًا (حتى لو الإعداد مفتوح)، والقفل بس لما الإعداد مقفول
  const ID = Date.now().toString(36) + Math.random().toString(36).slice(2);
  const bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel('agza-one') : null;
  let locked = '';
  function lock(kind) {
    locked = kind;
    let el = document.getElementById('agOne');
    if (!el) {
      el = document.createElement('div');
      el.id = 'agOne';
      el.className = 'ag-one';
      el.setAttribute('role', 'alertdialog');
      el.setAttribute('aria-modal', 'true');
      document.body.appendChild(el);
    }
    const other = kind === 'other';
    el.innerHTML = '<div class="ag-card"><img src="icons/arabic-192.png" alt="" class="ag-logo"><h1>أجزا</h1>' +
      '<p>' + (other ? 'أجزا مفتوح بالفعل في شباك تاني على الجهاز ده.' : 'أجزا اتفتح في شباك تاني على الجهاز ده، والشغل بقى هناك.') + '</p>' +
      '<p class="ag-muted">«بالامكان فتح اكثر من نسخة من البرنامج» مقفولة من «اعدادات فلاى ← خيارات التشغيل»: شباك واحد بس يشتغل.</p>' +
      '<button type="button" class="ag-main" data-one="here">' + (other ? 'اشتغل هنا (والتاني يقف)' : 'ارجع اشتغل هنا') + '</button>' +
      '<button type="button" class="ag-one-close" data-one="close">اقفل الشباك ده</button><p class="ag-err" data-one-msg role="alert"></p></div>';
    document.documentElement.classList.add('ag-locked');
    const b = el.querySelector('[data-one="here"]');
    if (b) b.focus();
  }
  function unlock() {
    locked = '';
    const el = document.getElementById('agOne');
    if (el) el.remove();
    document.documentElement.classList.remove('ag-locked');
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-one]');
    if (!b) return;
    if (b.getAttribute('data-one') === 'here') { if (bc) bc.postMessage({ t: 'take', id: ID }); unlock(); return; }
    window.close();
    // الشباك اللي اتفتح من الأيقونة ممكن مايتقفلش من الصفحة
    setTimeout(() => { const m = document.querySelector('[data-one-msg]'); if (m) m.textContent = 'اقفله من علامة × اللي فوق'; }, 300);
  });
  // وهو مقفول: مفيش مفتاح يوصل للشاشات اللي ورا (غير التنقل بين زرارين الرسالة)
  window.addEventListener('keydown', (e) => {
    if (!locked) return;
    const inBox = e.target && e.target.closest && e.target.closest('#agOne');
    if (inBox && (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  if (bc) {
    bc.onmessage = (e) => {
      const d = e.data || {};
      if (d.t === 'who' && d.id !== ID && !locked) bc.postMessage({ t: 'here', to: d.id });
      else if (d.t === 'here' && d.to === ID && !locked && !conf().multi) lock('other');
      else if (d.t === 'take' && d.id !== ID && !conf().multi) lock('taken');
    };
    if (!conf().multi) bc.postMessage({ t: 'who', id: ID });
  }

  applySkin();
  drawTip();
  const tip = document.getElementById('agTip');
  if (tip) tip.addEventListener('click', () => { tipAt += 1; drawTip(); });
  applyOpacity(false);
  window.AgzaDevice = { KEY, SKINS, OPACITY, TIPS, conf, save, applyOpacity, drawTip };
})();