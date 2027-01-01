// أجزا (2026-12-13): «خيارات التشغيل» اللي فاضلة من اعدادات فارما فلاي، للجهاز ده (زي «كاشير منفصل» و«درج النقدية»):
//   «الوان النوافذ» (SkinsCombo)        : أزرق أجزا، أو نفس الأزرق بتباين عالي (كتابة أغمق وخطوط أوضح للشاشة اللي عليها نور جامد)
//   «شفافية النوافذ» (txtTransparency)  : شباك أجزا كله شفاف شوية؛ صفحة المتصفح ماتقدرش تعملها لنفسها، فبيعملها برنامج أجزا الصغير
//                                          على الجهاز (drawer.ps1، POST /drawer/window)
//   «بالامكان فتح اكثر من نسخة من البرنامج»: لو مقفولة، الشباك التاني بيقول إن أجزا مفتوح وتختار تشتغل فين (عمر ما يبقى فيه شباكين
//                                          شغالين: فاتورة مفتوحة هنا وهناك)
//   «اظهار اعلانات فلاى» (chkAdEnabled)  : عندنا «نصايح أجزا» بدل الإعلانات: سطر في الشاشة الرئيسية بمفتاح أو ميزة، بيتغير لوحده
// «تصميم البرنامج» و«الوان النوافذ» و«لمسة اللون» (طلبه 2026-12-13: «اعمل لي التصميمات الاربعه وتشكيله الوان محترمه كده، وتخليهم في
//   الاعدادات ان انا اقدر اغيرهم»): أربع تصميمات (looks.css) وتشكيلة ألوان من ألوان السيستم، أو لون من اختياره. اللون بيتغمّق
//   لوحده لحد ما الكتابة البيضا عليه تتقري (4.5:1). «الوان النوافذ» القديمة (أزرق أجزا / بتباين عالي) بقت «وضوح الكتابة».
//   وبعدها نفس اليوم: «ملكي» (ترتيب فارما فلاي بتشطيب فخم) بقى تصميم خامس وهو الأساسي في كل الشاشات («عاوزة استايل عام فى كل
//   شاشات البرنامج»)، والبرتقالي الهادي والفاقع اتزادوا على الألوان.
(function () {
  'use strict';
  const ED = window.AGZA_EDITION || {};
  const KEY = 'agza.device.look';
  const SKINS = [['blue', 'عادي'], ['contrast', 'تباين عالي']];
  // تصميم واحد «ملكي» (طلبه 2026-12-16: «هنشيل كل الحاجات اللي هي الاشكال بتاعت البرنامج، هنخلي الملكي بس ونحسنه»): الأربعة التانيين
  // (كلاسيك فخم، شريط جانبي، كاشير عصري، شريط أوامر) اتشالوا، وأي جهاز كان محفوظ عليه واحد منهم بيفتح على «ملكي»
  // وطلبه 2026-12-22: «هنخليهم واحد عصرى نطبق عليه الفاتح و الغامق و الالوان بالاضافه لتصميمنا الكلاسيك زى ماهو»: تصميمين. «كلاسيك» = «ملكي»
  // زي ما هو (looks.css، ag-d-royal)، و«عصري» (modern.css، ag-d-modern): قايمة على اليمين وشاشات ثابتة، فاتح أو غامق (ag-dark)
  const DESIGNS = [['royal', 'كلاسيك'], ['modern', 'عصري']];
  // «ملوّن» (طلبه 2026-12-26: «هنزود بس واحد كمان يبقى ملون، بحيث ان انا اخلي البرنامج كله باللون الاساسي اللي انا اختاره»): الفاتح والغامق زي ما هما
  const MODES = [['light', 'فاتح'], ['dark', 'غامق'], ['color', 'ملوّن']];
  // اللون التالت والرابع (لو موجودين) = الغامق والأغمق بتاعه: البرتقالي لو اتغمّق بالأسود أو بالأحمر بيطلع بني (طلبه: «ده مش برتقالى …
  const COLORS = [['calmsky', 'لبني هادي', '#217bab'], ['asker', ED.product ? 'أزرق ملكي' : 'أزرق عسكر', '#0a4aa6'], ['teal', 'تركواز', '#0e6b72'], ['emerald', 'زمردي', '#00796b'],
    ['green', 'أخضر', '#1d6f48'], ['crimson', 'عنابي', '#7d1028'], ['purple', 'بنفسجي', '#5b3a8c'], ['slate', 'رصاصي', '#455a64'],
    ['charcoal', 'فحمي', '#263238'], ['orangesoft', 'برتقالي هادي', '#e07a2e', '#cc6a20', '#b85d18'], ['orange', 'برتقالي فاقع', '#f05a00', '#dc5000', '#c44700'],
    ['own', 'لون من اختيارك', '']];
  // نسخة الشكل: 2 = «ملكي» بقى الأساسي، فأي جهاز كان محفوظ عليه تصميم قبل كده بيفتح على «ملكي» مرة واحدة، وبعدها اختياره بيتحفظ
  const LOOK_V = 2;
  const TOUCHES = [['gold', 'دهبي', '#c5a253'], ['silver', 'فضي', '#aeb6bf'], ['same', 'نفس اللون', '']];
  const HEX = /^#[0-9a-f]{6}$/i;
  // نسخة أغمق من اللون (نفس الدرجة) لحد 4.5:1 على الأبيض: للكتابة باللون على الأبيض بس (--accent-ink)
  function lum(hex) {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function readable(hex) {
    let h = String(hex || '').toLowerCase();
    if (!HEX.test(h)) return '#217bab';
    for (let i = 0; i < 40 && 1.05 / (lum(h) + 0.05) < 4.5; i++) {
      h = '#' + [1, 3, 5].map((j) => Math.max(0, Math.round(parseInt(h.slice(j, j + 2), 16) * 0.92)).toString(16).padStart(2, '0')).join('');
    }
    return h;
  }
  // «لون من اختيارك» بيفضل زي ما اختاره بالظبط (طلبه 2026-12-14: «جيت اعمل اخضر فوسفورى طلع زيتى»: كان بيتغمّق لحد ما الكتابة البيضا
  // تتقري، والأخضر الفسفوري لما يتغمّق بيبقى زيتي). اللون الزاهي الفاتح بيتكتب عليه بالغامق بدل الأبيض (ag-c-bright)، والغامق
  // (--deep/--deeper) من نفس اللون ونفس تشبّعه (HSL) مش متخلّط بأسود. readable() بقت للكتابة باللون على الأبيض بس (--accent-ink)
  function mainOf(c) {
    if (c.color === 'own') return HEX.test(String(c.own || '')) ? String(c.own).toLowerCase() : '#217bab';
    return (COLORS.find((x) => x[0] === c.color) || COLORS[0])[2];
  }
  function hsl(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l];
    const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  const hslText = (h, s, l) => 'hsl(' + Math.round(h) + ' ' + Math.round(s * 100) + '% ' + Math.round(l * 1000) / 10 + '%)';
  // اللون الزاهي: الكتابة البيضا عليه أقل من 3:1 (أخضر فسفوري، أصفر، لبني فاتح…)
  const isBright = (hex) => HEX.test(hex) && 1.05 / (lum(hex) + 0.05) < 3;
  function touchOf(c, main) {
    const t = TOUCHES.find((x) => x[0] === c.touch) || TOUCHES[0];
    return t[2] || 'color-mix(in srgb, ' + main + ' 55%, #fff)';
  }
  const mix = (a, b, part) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * part + parseInt(b.slice(i, i + 2), 16) * (1 - part)).toString(16).padStart(2, '0')).join('');
  const OPACITY = [0, 10, 20, 30, 40];
  const BASE = ED.drawer || 'http://127.0.0.1:8092/drawer/';
  const NOAPP = 'شفافية النوافذ محتاجة برنامج أجزا الصغير على الجهاز ده (بيقوم لوحده مع أجزا في خلال دقيقتين)';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function conf() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { c = {}; }
    return {
      skin: SKINS.some((s) => s[0] === c.skin) ? c.skin : 'blue',
      opacity: OPACITY.indexOf(Number(c.opacity)) >= 0 ? Number(c.opacity) : 0,
      multi: c.multi !== false,
      tips: c.tips !== false,
      // «خط الجداول» (فارما فلاي GridFontSize / GridFontBold) للجهاز ده
      font: [1, 2].indexOf(Number(c.font)) >= 0 ? Number(c.font) : 0,
      bold: c.bold === true,
      // «لون سطر وسطر» (فارما فلاي AlterRowsColorForTableData) و«بيع صامت» (SilentPos) للجهاز ده
      zebra: c.zebra === true,
      mute: c.mute === true,
      design: c.design === 'modern' ? 'modern' : 'royal',
      mode: c.mode === 'dark' || c.mode === 'color' ? c.mode : 'light',
      day: c.day === 'color' ? 'color' : 'light',   // اللي كان قبل الغامق: زرار الشمس بيرجّعه
      color: COLORS.some((x) => x[0] === c.color) ? c.color : 'calmsky',
      own: HEX.test(String(c.own || '')) ? String(c.own).toLowerCase() : '#217bab',
      touch: TOUCHES.some((t) => t[0] === c.touch) ? c.touch : 'gold'
    };
  }
  // الوضع الغامق: لون البرنامج بيفتّح لحد ما يبان على الأرضية الغامقة (min = أقل تباين)، ونفس الدرجة
  const DARK_BG = '#212121';
  function onDark(hex, min) {
    let h = hex;
    for (let i = 0; i < 60 && (lum(h) + 0.05) / (lum(DARK_BG) + 0.05) < min; i++) {
      h = '#' + [1, 3, 5].map((j) => { const v = parseInt(h.slice(j, j + 2), 16); return Math.min(255, Math.round(v + (255 - v) * 0.06 + 0.5)).toString(16).padStart(2, '0'); }).join('');
    }
    return h;
  }
  // الشكل على الصفحة: التصميم (class على <html>) واللون ولمسته (--accent و--gold) ولون شريط الموبايل. preview = تجربة من غير حفظ
  let previewing = false;
  function applyLook(c) {
    const k = Object.assign(conf(), c || {}), r = document.documentElement, modern = k.design === 'modern', dark = modern && k.mode === 'dark', full = modern && k.mode === 'color';
    const main = dark ? onDark(mainOf(k), 3) : mainOf(k);
    previewing = !!c;
    r.classList.toggle('ag-d-royal', !modern);
    r.classList.toggle('ag-d-modern', modern);
    if (window.AgzaFit) window.AgzaFit.fit();   // كل تصميم له مساحة (fit.js)
    r.classList.toggle('ag-dark', dark);
    r.classList.toggle('ag-full', full);
    r.classList.toggle('ag-contrast', k.skin === 'contrast');
    r.classList.toggle('ag-font-1', Number(k.font) === 1);
    r.classList.toggle('ag-font-2', Number(k.font) === 2);
    r.classList.toggle('ag-font-b', k.bold === true);
    r.classList.toggle('ag-zebra', k.zebra === true);
    r.style.setProperty('--accent', main);
    r.style.setProperty('--gold', touchOf(k, main));
    const own = k.color === 'own', bright = (own || dark) && isBright(main);
    const ce = !own && !dark && COLORS.find((x) => x[0] === k.color), dp = ce && ce[3];
    if (dp) { r.style.setProperty('--deep', dp); r.style.setProperty('--deeper', ce[4] || 'color-mix(in srgb, ' + dp + ' 78%, #0b0f14)'); }
    else if (own && HEX.test(main)) {
      // الغامق من نفس اللون: الزاهي بيغمق سنة صغيرة (الكتابة عليه غامقة)، والعادي أكتر (الكتابة عليه بيضا)
      const [h, s, l] = hsl(main);
      r.style.setProperty('--deep', hslText(h, s, l * (bright ? 0.86 : 0.66)));
      r.style.setProperty('--deeper', hslText(h, s, l * (bright ? 0.74 : 0.5)));
    } else { r.style.removeProperty('--deep'); r.style.removeProperty('--deeper'); }
    // الكتابة باللون على الأبيض لازم تتقري: لون فاتح بيتكتب بنسخة أغمق منه
    if (dark) r.style.setProperty('--accent-ink', onDark(main, 6));   // على الغامق: نسخة أفتح
    else if (own && HEX.test(main) && 1.05 / (lum(main) + 0.05) < 4.5) r.style.setProperty('--accent-ink', readable(main));
    else r.style.removeProperty('--accent-ink');
    // «ملوّن»: الأرضية هي اللون نفسه زي ما اتختار، والكتابة عليه أبيض، ولو اللون فاتح (الأبيض عليه مايتقريش) بتبقى غامقة
    if (full) {
      const pale = 1.05 / (lum(main) + 0.05) < 4;
      r.classList.toggle('ag-full-pale', pale);
      r.style.setProperty('--main', main);
      r.style.setProperty('--main-ink', readable(main));
    } else { r.classList.remove('ag-full-pale'); r.style.removeProperty('--main'); r.style.removeProperty('--main-ink'); }
    r.classList.toggle('ag-c-bright', bright);
    // لون فاتح (زي البرتقالي): الدهب المكتوب عليه بيبهت، فlooks.css بيخليه كريمي (ag-c-light). الزاهي جدًا ليه ag-c-bright بداله
    r.classList.toggle('ag-c-light', !bright && HEX.test(main) && lum(main) > 0.2);
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', dark ? '#171717' : full ? mix(main, 1.05 / (lum(main) + 0.05) < 4 ? '#ffffff' : '#000000', 0.84) : modern ? mix(main, '#fbfbfc', 0.14) : main);   // = --side في modern.css
    window.dispatchEvent(new CustomEvent('agza-look', { detail: { design: k.design, mode: k.mode, main } }));
    return k;
  }
  function applySkin() { applyLook(); }
  // الإعدادات اتقفلت من غير حفظ: يرجع الشكل المحفوظ
  function restore() { if (previewing) applyLook(); }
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
    const k = Object.assign(conf(), c || {});
    try {
      localStorage.setItem(KEY, JSON.stringify(Object.assign({ v: LOOK_V, skin: k.skin, opacity: Number(k.opacity) || 0, multi: k.multi !== false, tips: k.tips !== false,
        design: k.design === 'modern' ? 'modern' : 'royal', color: k.color, own: k.own, touch: k.touch }, k.mode === 'dark' || k.mode === 'color' ? { mode: k.mode } : {}, k.mode === 'dark' && k.day === 'color' ? { day: 'color' } : {}, Number(k.font) ? { font: Number(k.font) } : {}, k.bold === true ? { bold: true } : {}, k.zebra === true ? { zebra: true } : {}, k.mute === true ? { mute: true } : {})));
    } catch (e) { /* مفيش تخزين */ }
    applySkin();
    drawTip();
  }

  // ------------------------------------------------------------------ «نصايح أجزا» (مكان «اظهار اعلانات فلاى»)
  // كل نصيحة مفتاح أو ميزة موجودة فعلًا في أجزا
  const TIPS = [
    'Ctrl+S في البيع بينقلك للفاتورة اللي بعدها، وبعد الأخيرة بيفتح فاتورة جديدة (لحد 3)، ولما التلاتة يتملوا بيلف عليهم',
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
  // الشباك الشفاف ممكن يرجع من الخلفية من غير رسم (طلبه 2026-12-14: «لما بسيب البرنامج مفتوح فى الخلفيه … الاقيه شفاف»): أول ما يرجع
  // قدامه بتتعمل الشفافية تاني فالشباك بيترسم من جديد. من غير شفافية مفيش حاجة تتبعت (الشباك عادي مش layered)
  // وكمان الصفحة نفسها بتترسم تاني (طبقة جديدة لحظة وترجع)، فلو Chrome رجع بشاشة فاضية بتتملي
  let opAt = 0;
  const reOpacity = () => {
    if (document.hidden || Date.now() - opAt < 5000) return;
    opAt = Date.now();
    const st = document.documentElement.style;
    st.opacity = '0.999';
    requestAnimationFrame(() => requestAnimationFrame(() => { st.opacity = ''; }));
    if (conf().opacity) applyOpacity(true);
  };
  document.addEventListener('visibilitychange', reOpacity);
  window.addEventListener('focus', reOpacity);
  /* أصوات البيع: نغمة قصيرة واطية للرفض («مش موجود»، «مينفعش») ونغمة أعلى لما الفاتورة تتحفظ. من غير ملفات صوت */
  let audio = null;
  function beep(kind) {
    if (conf().mute) return false;
    try {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return false;
      audio = audio || new A();
      if (audio.state === 'suspended') audio.resume();
      const tones = kind === 'bad' ? [[220, 0], [180, 0.13]] : [[880, 0]];
      tones.forEach(([hz, at]) => {
        const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
        o.type = 'sine';
        o.frequency.value = hz;
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        o.connect(g); g.connect(audio.destination);
        o.start(t); o.stop(t + 0.12);
      });
      return true;
    } catch (e) { return false; }
  }
  window.AgzaDevice = { beep, KEY, SKINS, OPACITY, TIPS, DESIGNS, MODES, COLORS, TOUCHES, conf, save, applyOpacity, drawTip, applyLook, restore, readable };
})();
  // الطبقه اللى تحته ماثرة»)، فغامقه برتقاني أغمق سنة من نفس اللون