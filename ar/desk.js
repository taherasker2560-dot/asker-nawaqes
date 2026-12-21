/* «أجزا على الكمبيوتر» (owner 2026-11-29: «اى تعديل عالسيستم يتنسخ للبرنامج و العكس فى الاتجاهين»; the way, 2026-12-05 «ابدأ»):
   the SAME system page with a wide face for the laptop, not a second program. Nothing here is a copy of a screen:
   - the side list on the right is drawn from the bottom bar's five sections and each section's small tabs, and a click on it
     presses the ORIGINAL button, so every rule of the phone (a staff member's sections, the badges, the section you are in,
     the small tab each section remembers) stays the phone's own;
   - Alt+1…5 open the five sections in the bottom bar's order, Alt+6 the reports (owner), Alt+7 «اسأل السيستم» (owner), Alt+0 the settings, Ctrl+S the sale (PharmaFly's key, ar/desk-pos.js),
     F3 the search (the rest of the old program's keys, F1 F4 the arrows and the line of keys under the screen: ar/desk-keys.js).
   On: «?desk=1» (kept on this computer), off: «?desk=0»; with neither, it turns on by itself on a wide screen with a mouse.
   The look is in ar/desk.css, every rule under html.desk / html.desk-in, so the phone never changes. */
(function () {
  const KEY = 'asker-desk';
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  try {
    const p = new URLSearchParams(location.search).get('desk');
    if (p === '1' || p === '0') localStorage.setItem(KEY, p);
  } catch (e) { /* private window: the address still decides */ }
  const pref = () => { try { return localStorage.getItem(KEY); } catch (e) { return new URLSearchParams(location.search).get('desk'); } };
  const mq = window.matchMedia ? window.matchMedia('(min-width: 1100px) and (pointer: fine)') : null;
  const want = () => { const p = pref(); return p === '1' ? true : p === '0' ? false : !!(mq && mq.matches); };

  const secBtn = (g) => document.querySelector(`.bottomnav [data-group="${g}"]`);
  const tabBtn = (t) => document.querySelector(`.subbar [data-tab="${t}"]`);
  // hidden on the phone (a staff member's closed section, «stf-only», [hidden]) = hidden here too; an element's own computed
  // display does not change when its bar is hidden, so this still works while the bottom bar is put away on the desk
  const gone = (o) => !o || getComputedStyle(o).display === 'none';
  const ASK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M21 21l-4.3-4.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const REP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19h16M7 16v-5M12 16V6M17 16v-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const POS_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 7.5h7M8.5 11.5h7M8.5 15.5h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

  // 1) the side list, drawn from the page's own bars
  let built = 0;
  function subs(group) {
    const bar = document.querySelector(`.subbar[data-for="${group}"]`);
    if (!bar) return '';
    const chip = (b) => `<button type="button" class="dk-sub" data-dtab="${esc(b.dataset.tab)}"><span>${esc(b.textContent.trim())}</span></button>`;
    const pgs = [...bar.querySelectorAll('[data-pgroup]')];
    const inner = pgs.length
      ? pgs.map((g) => {
          const row = bar.querySelector(`[data-pfor="${g.dataset.pgroup}"]`);
          return `<div class="dk-pg"><p class="dk-ph">${esc(g.textContent.trim())}</p>${row ? [...row.querySelectorAll('[data-tab]')].map(chip).join('') : ''}</div>`;
        }).join('')
      : [...bar.querySelectorAll('[data-tab]')].map(chip).join('');
    return `<div class="dk-subs" data-dfor="${esc(group)}" hidden>${inner}</div>`;
  }
  function build() {
    let side = $('deskSide');
    if (!side) {
      side = document.createElement('nav');
      side.id = 'deskSide';
      side.className = 'dk-side';
      side.setAttribute('aria-label', 'الأقسام');
      document.body.appendChild(side);
      side.addEventListener('click', onSide);
    }
    const secs = [...document.querySelectorAll('.bottomnav [data-group]')];
    side.innerHTML = '<div class="dk-list">' +
      // «الكاشير» first (owner 2026-12-05): the same «البيع المؤقت» as PharmaFly's sale screen (ar/desk-pos.js), Ctrl+S from anywhere as there
      `<button type="button" class="dk-sec dk-pos" data-dpos>${POS_ICON}<span>الكاشير</span><kbd dir="ltr">Ctrl+S</kbd></button>` +
      secs.map((b, i) => {
        const svg = b.querySelector('svg')?.outerHTML || '';
        const label = (b.querySelector('span') || b).textContent.trim();
        return `<button type="button" class="dk-sec" data-dgroup="${esc(b.dataset.group)}">${svg}<span>${esc(label)}</span><kbd dir="ltr">Alt+${i + 1}</kbd></button>` + subs(b.dataset.group);
      }).join('') +
      `<button type="button" class="dk-sec dk-rep" data-go="reports">${REP_ICON}<span>التقارير</span><kbd dir="ltr">Alt+6</kbd></button>` +
      // «🔎 اسأل السيستم» (ar/ask.js, owner 2026-12-21): the question box, Alt+7; owner only like the reports
      `<button type="button" class="dk-sec dk-ask" data-go="ask">${ASK_ICON}<span>اسأل السيستم</span><kbd dir="ltr">Alt+7</kbd></button>` +
      // the settings (the header's own button), Alt+0 like the mockup; the keys of every screen are in the thin line under it (ar/desk-keys.js)
      `<button type="button" class="dk-sec dk-set" data-dset>${$('settingsBtn')?.querySelector('svg')?.outerHTML || ''}<span>الإعدادات</span><kbd dir="ltr">Alt+0</kbd></button>` +
      '</div>';
    built = document.querySelectorAll('.subbar [data-tab]').length;
  }
  function onSide(e) {
    const g = e.target.closest('[data-dgroup]');
    const t = e.target.closest('[data-dtab]');
    if (e.target.closest('[data-dset]')) { $('settingsBtn')?.click(); return; }
    if (e.target.closest('[data-dpos]')) { openPos(); return; }
    if (g) secBtn(g.dataset.dgroup)?.click();
    else if (t) tabBtn(t.dataset.dtab)?.click();
    else if (!e.target.closest('[data-go]')) return; // «التقارير» is a [data-go]: ar/look.js opens it like the phone's own button
    window.scrollTo({ top: 0 });
    requestAnimationFrame(sync);
  }

  // 2) the list follows the phone's bars: the section you are in, its small tabs, what is closed, the badges
  function badge(from, to) {
    const v = from && from.getAttribute('data-badge');
    if (v) to.setAttribute('data-badge', v); else to.removeAttribute('data-badge');
  }
  function sync() {
    const side = $('deskSide');
    if (!side || !root.classList.contains('desk-in')) return;
    if (document.querySelectorAll('.subbar [data-tab]').length !== built) build();
    let lit = null;
    side.querySelectorAll('[data-dgroup]').forEach((x) => {
      const o = secBtn(x.dataset.dgroup);
      const on = !!o && !o.classList.contains('secondary');
      if (on) lit = x.dataset.dgroup;
      x.classList.toggle('on', on);
      x.hidden = gone(o);
      badge(o, x);
    });
    side.querySelectorAll('[data-dfor]').forEach((s) => (s.hidden = s.dataset.dfor !== lit));
    side.querySelectorAll('[data-dtab]').forEach((x) => {
      const o = tabBtn(x.dataset.dtab);
      x.classList.toggle('on', !!o && o.classList.contains('on'));
      x.hidden = gone(o);
      badge(o, x);
    });
    side.querySelectorAll('.dk-pg').forEach((p) => (p.hidden = !p.querySelector('[data-dtab]:not([hidden])')));
    // «الكاشير»: lit while the sale screen is open; gone for a staff member who cannot sell
    const pos = side.querySelector('.dk-pos');
    if (pos) {
      pos.hidden = gone(tabBtn('tempsale'));
      pos.classList.toggle('on', !!$('tempSalePanel') && !$('tempSalePanel').classList.contains('hidden'));
    }
    // «اسأل السيستم»: lit while its page is open; owner only
    const ask = side.querySelector('.dk-ask');
    if (ask) {
      ask.hidden = root.classList.contains('staff');
      ask.classList.toggle('on', !$('askPanel')?.classList.contains('hidden'));
    }
    // the reports page lights no button of the bar (ar/app.js GROUP_OF); owner only, like its button on the phone
    const rep = side.querySelector('.dk-rep');
    if (rep) {
      rep.hidden = root.classList.contains('staff');
      rep.classList.toggle('on', !lit && !$('reportsPanel')?.classList.contains('hidden'));
    }
  }
  let queued = false;
  const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; apply(); }); };

  // 3) on / off, and «inside the system» (not on the sign-in card)
  function measure() {
    const bar = document.querySelector('.appbar');
    if (bar) root.style.setProperty('--desk-top', Math.round(bar.getBoundingClientRect().height) + 'px');
  }
  function apply() {
    const on = want();
    if (on && !$('deskSide')) build();
    root.classList.toggle('desk', on);
    root.classList.toggle('desk-in', on && !!$('app') && !$('app').classList.contains('hidden'));
    if (root.classList.contains('desk-in')) { measure(); sync(); addXl(); markPicked(); }
  }

  // 4) the keys (only on the desk face, and never while a key is held with Ctrl / the Windows key)
  function go(btn) { if (btn && !btn.hidden) { btn.click(); return true; } return false; }
  // «الكاشير» = the sale screen (ar/desk-pos.js draws it and puts the cursor in «الكود»)
  function openPos() {
    const o = tabBtn('tempsale');
    if (gone(o)) return false;
    o.click();
    window.scrollTo({ top: 0 });
    requestAnimationFrame(sync);
    return true;
  }
  function onKey(e) {
    if (!root.classList.contains('desk-in') || e.ctrlKey || e.metaKey) return;
    const side = $('deskSide');
    if (e.altKey && /^Digit[0-9]$/.test(e.code)) {
      const n = Number(e.code.slice(5));
      const secs = side ? [...side.querySelectorAll('[data-dgroup]')] : [];
      const btn = n >= 1 && n <= secs.length ? secs[n - 1] : n === 6 ? side?.querySelector('.dk-rep') : n === 7 ? side?.querySelector('.dk-ask') : n === 0 ? side?.querySelector('.dk-set') : null;
      if (go(btn)) e.preventDefault();
      return;
    }
    if (e.altKey || e.shiftKey) return;
    if (e.key === 'F3') {
      e.preventDefault(); // the browser's own «find in page» stays on Ctrl+F
      const q = $('hsQ');
      if (!q) return;
      if (q.offsetParent === null) secBtn('home')?.click(); // the temporary sale, the count and the reports hide the search
      window.scrollTo({ top: 0 });
      setTimeout(() => { q.focus(); q.select(); }, 60);
    }
  }

  // 5) step 2: the customer / supplier whose statement is open beside the list is marked in the list (the statement is the
  //    page's own: ar/customers.js, ar/vendors.js; this only remembers which row was pressed)
  const picked = { cu: null, ve: null };
  function markPicked() {
    if (!root.classList.contains('desk-in')) return;
    const st = history.state || {};
    if (st.cuSt != null && picked.cu == null) picked.cu = String(st.cuSt);
    const open = (id) => { const s = $(id); return !!s && !s.classList.contains('hidden'); };
    const cu = open('cuSt') ? picked.cu : null, ve = open('veSt') ? picked.ve : null;
    document.querySelectorAll('#cuRows [data-cu]').forEach((r) => r.classList.toggle('dk-picked', cu != null && r.dataset.cu === cu));
    document.querySelectorAll('#veRows [data-ve-open]').forEach((r) => r.classList.toggle('dk-picked', ve != null && r.dataset.veOpen === ve));
  }
  function onPick(e) {
    const r = e.target.closest && e.target.closest('#cuRows [data-cu], #veRows [data-ve-open]');
    if (!r) return;
    if (r.dataset.cu != null) picked.cu = r.dataset.cu; else picked.ve = r.dataset.veOpen;
    setTimeout(markPicked, 0);
  }

  // 6) step 2: «⬇ Excel» over every table of a report (the mockup: «التقارير بجداول كاملة تنزل Excel»). A real .xlsx from the table
  //    as it is on the screen (rows hidden on the screen stay out), right to left, numbers as numbers; the SheetJS file the page
  //    already uses to read Excel files (vendor/). The invoice's own small tables (review, a supplier's invoice lines) get none.
  const NO_XL = '.rv-lines, .ve-lines, .ia-lines';
  function addXl() {
    if (!root.classList.contains('desk-in')) return;
    document.querySelectorAll('main section.card table:not([data-dkx])').forEach((t) => {
      if (t.matches(NO_XL) || t.closest('.hidden') || t.rows.length < 3) return;
      t.dataset.dkx = '1';
      const bar = document.createElement('div');
      bar.className = 'dk-xl-bar';
      bar.innerHTML = '<button type="button" class="dk-xl" aria-label="نزّل الجدول Excel" title="نزّل الجدول Excel">⬇ Excel</button>';
      t.parentNode.insertBefore(bar, t);
    });
  }
  let xlLib = null;
  function loadXl() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!xlLib) {
      xlLib = new Promise((ok, no) => {
        const s = document.createElement('script');
        s.src = 'vendor/xlsx-0.20.3.full.min.js';
        s.onload = () => (window.XLSX ? ok(window.XLSX) : no(new Error('xlsx')));
        s.onerror = () => { xlLib = null; no(new Error('xlsx')); };
        document.head.appendChild(s);
      });
    }
    return xlLib;
  }
  const NUM = /^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/;
  // the table as he sees it: rows and parts hidden on the screen stay out, the pieces of a cell (a name and its small line) keep a
  // space between them, a plain number becomes a number (a code like 11/26/300 or «12%» stays text, never a date)
  function tableRows(t) {
    const aoa = [];
    for (const tr of t.rows) {
      if (!tr.getClientRects().length) continue;
      const row = [];
      for (const c of tr.cells) {
        if (!c.getClientRects().length) continue;
        const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT), parts = [];
        let n;
        while ((n = w.nextNode())) { if (n.parentElement && n.parentElement.getClientRects().length) parts.push(n.nodeValue); }
        const v = parts.join(' ').replace(/\s+/g, ' ').trim(), x = v.replace(/−/g, '-');
        row.push(NUM.test(x) ? Number(x.replace(/,/g, '')) : v);
        for (let k = 1; k < (c.colSpan || 1); k++) row.push('');
      }
      aoa.push(row);
    }
    return aoa;
  }
  async function onXl(e) {
    const b = e.target.closest && e.target.closest('.dk-xl');
    if (!b) return;
    const bar = b.closest('.dk-xl-bar'), t = bar && bar.nextElementSibling;
    if (!t || t.tagName !== 'TABLE') return;
    const panel = t.closest('section.card');
    const title = ((panel && panel.querySelector('h2')) || {}).textContent || 'تقرير';
    const clean = title.replace(/[\\/:*?"<>|[\]]/g, ' ').replace(/[\u{1F000}-\u{1FFFF}☀-➿️]/gu, '').replace(/\s+/g, ' ').trim() || 'تقرير';
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    b.disabled = true;
    try {
      const X = await loadXl();
      const ws = X.utils.aoa_to_sheet(tableRows(t));
      const wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, ws, clean.slice(0, 31));
      wb.Workbook = { Views: [{ RTL: true }] };
      X.writeFile(wb, `${clean} ${day}.xlsx`);
    } catch (err) {
      b.textContent = '⬇ Excel ✕';
    } finally { b.disabled = false; }
  }
  let laterXl = false;
  const queueXl = () => { if (laterXl) return; laterXl = true; requestAnimationFrame(() => { laterXl = false; addXl(); markPicked(); }); };

  function start() {
    apply();
    document.addEventListener('click', onPick, true);
    document.addEventListener('click', onXl);
    const main = document.querySelector('main');
    if (main) new MutationObserver(queueXl).observe(main, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    const mo = new MutationObserver(later);
    const watch = { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'data-badge', 'style'] };
    const nav = document.querySelector('.bottomnav');
    if (nav) mo.observe(nav, watch);
    document.querySelectorAll('.subbar').forEach((s) => mo.observe(s, watch));
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    if ($('app')) mo.observe($('app'), { attributes: true, attributeFilter: ['class'] });
    if ($('reportsPanel')) mo.observe($('reportsPanel'), { attributes: true, attributeFilter: ['class'] });
    if ($('askPanel')) mo.observe($('askPanel'), { attributes: true, attributeFilter: ['class'] });
    if (mq) (mq.addEventListener ? mq.addEventListener('change', later) : mq.addListener(later));
    window.addEventListener('resize', later);
    document.addEventListener('keydown', onKey);
  }
  window.AskerDesk = { apply, sync, on: () => root.classList.contains('desk-in') };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
