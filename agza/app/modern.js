// التصميم «عصري» (طلبه 2026-12-22): القايمة اللي على اليمين والرئيسية. الشكل نفسه في modern.css، والشاشات الثابتة والتنقل في agza.js
// (fixed / goHome)، وترتيب البيع في sales.js. «كلاسيك» والموبايل مابيشوفوش حاجة من هنا (md-only).
// الكروت الأربعة أعداد بس (ph.home_counts): مفيش أي مبلغ على الشاشة الرئيسية.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n) => '<svg class="md-ic" aria-hidden="true"><use href="#md-' + n + '"/></svg>';
  const num = (n) => Number(n || 0).toLocaleString('en-US');
  const ROLES = { owner: 'المالك', manager: 'مشرف', pharmacist: 'صيدلي', cashier: 'كاشير' };
  // الزراير السريعة تحت البحث: [نوع الشاشة، الاسم، الأيقونة، الاختصار]
  const QUICK = [['sales', 'فاتورة بيع', 'cart', 'Ctrl+S'], ['returns', 'مرتجع', 'back', 'Ctrl+R'], ['purchases', 'فاتورة مشتريات', 'truck', 'Ctrl+P'],
    ['items', 'الأصناف', 'pill', 'Ctrl+I'], ['stockcount', 'جرد', 'box', 'Ctrl+U'], ['salesfollow', 'متابعة المبيعات', 'chart', 'Ctrl+M'], ['handover', 'تسليم الخزينة', 'wallet', 'Ctrl+D']];
  // كلام تاني بيتكتب للشاشة غير اسمها في القايمة
  const ALSO = { suppliers: 'رصيد حساب مورد موردين شركات', creditcards: 'رصيد حساب عميل زبون اجل', handover: 'تقفيل جرد الدرج الكاش', settings: 'الاعدادات الشكل التصميم الالوان غامق فاتح', stockcount: 'جرد',
    purchases: 'فاتورة شرا مشتريات', sales: 'بيع فاتورة كاشير', returns: 'مرتجع رجوع', 'rep-expiry': 'اكسباير صلاحية', 'rep-shortages': 'نواقص ناقص', items: 'كارت صنف سعر' };
  const fold = (s) => String(s || '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();

  window.AgzaModern = function (call) {
    const A = window.AgzaApp, D = window.AgzaDevice;
    let quickAt = 0, shortAt = 0, who = '', counts = {}, clock = 0;
    const home = () => A.fixed() && !$('welcome').classList.contains('hidden') && !$('app').classList.contains('hidden');

    // ---------------------------------------------------------------- القايمة اللي على اليمين
    $('mdNew').addEventListener('click', () => {
      window.AgzaNewBill = 'sale';   // نفس Alt+N: فاتورة فاضية، من غير ما تلمس اللي مفتوحة
      if (!A.open('sales')) { window.AgzaNewBill = ''; window.AgzaStatus.msg('غير مسموح لك اجراء مبيعات', true); }
    });
    $('mdGear').addEventListener('click', () => { if (!A.open('settings')) window.AgzaStatus.msg('غير مسموح لك بفتح «اعدادات فلاى»', true); });
    $('mdMode').addEventListener('click', () => {
      const c = D.conf();   // الشمس بترجّع اللي كان قبل الغامق: فاتح أو ملوّن
      D.save(c.mode === 'dark' ? { mode: c.day } : { mode: 'dark', day: c.mode });
      const sel = document.querySelector('.fl-settings [data-dev="mode"], [data-dev="mode"]');   // «اعدادات فلاى» مفتوحة: الاختيار اللي فيها يمشي معاه
      if (sel) sel.value = D.conf().mode;
    });
    function drawMe() {
      const s = A.session(), dark = document.documentElement.classList.contains('ag-dark');
      const name = (s && (s.name || s.username)) || '';
      $('mdName').textContent = name;
      $('mdRole').textContent = (s && ROLES[s.role]) || '';
      $('mdAv').textContent = name.replace(/^(م|د|مهندس|دكتور)\s*[.\/]?\s+/, '').charAt(0) || 'أ';
      $('mdMode').querySelector('use').setAttribute('href', dark ? '#md-sun' : '#md-moon');
      $('mdMode').title = dark ? (D.conf().day === 'color' ? 'الوضع الملوّن' : 'الوضع الفاتح') : 'الوضع الغامق';
    }

    // ---------------------------------------------------------------- الرئيسية
    function hello() {
      const s = A.session(), n = ((s && s.name) || '').trim(), h = new Date().getHours();
      const call = /^(م|مهندس|بشمهندس)\s*[.\/]\s*/.test(n) || /^(مهندس|بشمهندس)\s/.test(n) ? 'باشمهندس' : n;
      return (h >= 4 && h < 12 ? 'صباح الخير' : 'مساء الخير') + (call ? ' يا ' + call : '');
    }
    function tick() {
      const el = $('mdClock'), side = $('mdTime');
      if (!el) return;
      const d = new Date(), h = d.getHours();
      let day; try { day = d.toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { day = d.toLocaleDateString('ar'); }
      el.innerHTML = '<b dir="ltr">' + (h % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + '</b> ' + (h < 12 ? 'ص' : 'م') + ' · ' + esc(day);
      side.innerHTML = el.innerHTML;
      $('mdUser').textContent = Array.from($('userBox').children).map((x) => x.textContent).join(' · ');
      $('mdHello').textContent = hello();
    }
    function build() {
      if ($('mdQ')) return;
      $('mdTop').innerHTML = '<span id="mdClock"></span><span id="mdNote"></span>';
      $('mdStart').innerHTML = '<div class="md-hello"><h2 id="mdHello"></h2><p>تحب تعمل إيه دلوقتي؟</p></div>' +
        '<div class="md-find"><div class="md-entry">' + ic('search') + '<input id="mdQ" type="text" dir="auto" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="mdHits" aria-label="دوّر" placeholder="دوّر على صنف، أو اكتب اسم الشاشة: مرتجع، نواقص، كروت الموردين…">' +
          '<button type="button" class="md-round go" id="mdGo" aria-label="افتح">' + ic('enter') + '</button></div><ul id="mdHits" class="md-hits hidden" role="listbox"></ul></div>' +
        '<div id="mdQuick" class="md-quick"></div><div id="mdCards" class="md-cards"></div><div id="mdFoot" class="md-foot"><p id="mdUser"></p></div>';
      const q = $('mdQ'), hits = $('mdHits');
      let list = [], at = 0;
      const all = () => {
        const out = [], walk = (items, menu) => items.forEach((it) => { if (it === '-') return; if (it.sub) walk(it.sub, menu); else if (it[3] && !it[4] && A.can(it[3])) out.push({ kind: it[3], name: it[0], key: it[1], menu: menu }); });
        A.MENUS.forEach((m) => walk(m.items, m.name));
        return out;
      };
      const find = (text) => {
        const w = fold(text).split(' ').filter(Boolean), item = A.can('items') ? [{ item: text }] : [];
        if (!w.length) return [];
        if (/^[\d٠-٩\s]+$/.test(text)) return item;
        const score = (x) => { const n = fold(x.name), a = fold(ALSO[x.kind] || ''); if (!w.every((y) => n.includes(y) || a.includes(y))) return 0; return n.startsWith(w[0]) ? 4 : (' ' + a).includes(' ' + w[0]) ? 3 : (' ' + n).includes(' ' + w[0]) ? 2 : 1; };
        const scr = all().map((x) => [score(x), x]).filter((x) => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 6).map((x) => x[1]);
        return scr.concat(item);
      };
      const paint = () => {
        hits.innerHTML = list.map((x, i) => '<li role="option" data-h="' + i + '" class="' + (i === at ? 'on' : '') + '" aria-selected="' + (i === at) + '">' +
          (x.item ? ic('pill') + '<span>دوّر على «<b dir="auto">' + esc(x.item) + '</b>» في الأصناف</span>' : ic('enter') + '<span>' + esc(x.name) + '</span><small>' + esc(x.menu) + '</small>' + (x.key ? '<kbd dir="ltr">' + esc(x.key) + '</kbd>' : '')) + '</li>').join('');
        hits.classList.toggle('hidden', !list.length);
        q.setAttribute('aria-expanded', String(!!list.length));
      };
      const go = (x) => {
        if (!x) return;
        q.value = ''; list = []; paint();
        if (x.item) A.open('items', { q: x.item }); else A.open(x.kind);
      };
      q.addEventListener('input', () => { list = find(q.value.trim()); at = 0; paint(); });
      q.addEventListener('keydown', (e) => {
        if (e.isComposing || e.ctrlKey || e.altKey) return;
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) { at = (at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length; paint(); }
        else if (e.key === 'Enter') go(list[at]);
        else if (e.key === 'Escape' && q.value) { q.value = ''; list = []; paint(); }
        else return;
        e.preventDefault(); e.stopPropagation();
      });
      hits.addEventListener('mousedown', (e) => { const li = e.target.closest('[data-h]'); if (li) { e.preventDefault(); go(list[Number(li.getAttribute('data-h'))]); } });
      q.addEventListener('blur', () => { list = []; paint(); });
      q.addEventListener('focus', () => { if (q.value.trim()) { list = find(q.value.trim()); at = 0; paint(); } });
      $('mdGo').addEventListener('mousedown', (e) => e.preventDefault());
      $('mdGo').addEventListener('click', () => { if (list.length) go(list[at]); else q.focus(); });
      $('mdStart').addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) A.open(b.getAttribute('data-open')); });
      // الكتابة على الرئيسية بتروح لخانة البحث (اختصارات القوايم زي ما هي)
      document.addEventListener('keydown', (e) => {
        if (!home() || e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.key.length !== 1 || e.key === ' ') return;
        const t = e.target;
        if (document.querySelector('.sa-shade') || (t && t.closest && t.closest('input, textarea, select, [contenteditable]'))) return;
        q.focus();
      });
    }
    function drawQuick() {
      $('mdQuick').innerHTML = QUICK.filter((x) => A.can(x[0])).map((x) => '<button type="button" data-open="' + x[0] + '">' + ic(x[2]) + '<span>' + x[1] + '</span><kbd dir="ltr">' + x[3] + '</kbd></button>').join('');
    }
    function ago(at) {
      if (!at) return 'لسه مفيش فواتير';
      const d = new Date(at), m = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
      if (m < 1) return 'آخر واحدة دلوقتي';
      if (m < 60) return 'آخر واحدة من ' + m + ' دقيقة';
      if (m < 24 * 60) return 'آخر واحدة من ' + Math.floor(m / 60) + ' ساعة';
      return 'آخر فاتورة يوم ' + d.toLocaleDateString('en-GB', { day: 'numeric', month: 'numeric' });
    }
    function drawCards() {
      const c = counts, box = $('mdCards');
      const card = (kind, title, n, sub, warn) => (n == null || !A.can(kind) ? '' : '<button type="button" class="md-stat' + (warn && n > 0 ? ' warn' : '') + '" data-open="' + kind + '"><span>' + title + '</span><b dir="ltr">' + (n === '…' ? '…' : num(n)) + '</b><i>' + sub + '</i></button>');
      box.innerHTML = card('salesfollow', 'فواتير النهارده', c.sales, esc(ago(c.last_at))) + card('rep-shortages', 'أصناف ناقصة', c.short, 'افتح تقرير النواقص', true) +
        card('rep-expiry', 'صلاحيتها قربت', c.expiring, 'خلصت أو هتخلص في 30 يوم', true) + card('undelivered', 'طلبات توصيل', c.deliveries, 'لسه ماتسلمتش');
    }
    // العدّ السريع كل ما «الرئيسية» تفتح (مرة كل نص دقيقة)، والنواقص حسبتها أتقل: كل 10 دقايق
    function load() {
      const s = A.session(), me = (s && s.token) || '';
      if (!me) return;
      if (who !== me) { who = me; counts = {}; quickAt = shortAt = 0; }
      drawCards();
      if (Date.now() - quickAt > 30000) {
        quickAt = Date.now();
        call('/rpc/home_counts', { method: 'POST', body: {} }).then((r) => { if (who === me && r) { Object.assign(counts, r); drawCards(); } }).catch(() => { quickAt = 0; /* دفتر قديم من غير الدالة: من غير كروت */ });
      }
      if (Date.now() - shortAt > 600000 && A.can('rep-shortages')) {
        shortAt = Date.now();
        call('/rpc/home_shortages', { method: 'POST', body: {} }).then((n) => { if (who === me) { counts.short = n; drawCards(); } }).catch(() => { shortAt = 0; });
      }
    }
    // الحاجات اللي ليها مكان تاني في «عصري»: حالة النسخة الاحتياطية وتاريخ الداتا بيطلعوا فوق، وفي «كلاسيك» بيرجعوا مكانهم
    const spots = [['agBackup', 'mdNote'], ['welcomeData', 'mdNote'], ['agTrial', 'mdNote'], ['sideKeys', 'mdHot'], ['stData', 'mdNow'], ['systemLink', 'mdNow'], ['agTip', 'mdFoot']].map((x) => { const e = $(x[0]); return { e: e, to: x[1], from: e.parentNode, next: e.nextElementSibling }; });
    function dress() {
      const on = A.fixed();
      if (on) build();
      spots.forEach((x) => { if (on) { if (x.e.parentNode !== $(x.to)) $(x.to).appendChild(x.e); } else if (x.e.parentNode !== x.from) x.from.insertBefore(x.e, x.next && x.next.parentNode === x.from ? x.next : null); });
      drawMe();
      clearInterval(clock);
      if (on) { tick(); clock = setInterval(() => { tick(); if (home() && !document.hidden) load(); }, 20000); }
      if (home()) show();
    }
    function show() {
      build(); dressed = true;
      drawMe(); drawQuick(); tick(); load();
      setTimeout(() => {
        const a = document.activeElement;   // المؤشر في خانة تانية باينة: مايتاخدش منها (زرار الدخول اللي استخبى مش خانة)
        if (home() && !document.querySelector('.sa-shade') && !(a && a.matches('input, textarea, select') && a.offsetParent)) $('mdQ').focus({ preventScroll: true });
      }, 0);
    }
    let dressed = false;
    window.addEventListener('agza-look', dress);
    window.addEventListener('agza-home', () => { if (!dressed) dress(); else show(); });
    window.addEventListener('resize', () => { if (A.fixed() !== !!clock) dress(); });
    dress();
  };
})();
