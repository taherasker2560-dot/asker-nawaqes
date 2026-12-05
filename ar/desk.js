/* «أجزا على الكمبيوتر» (owner 2026-11-29: «اى تعديل عالسيستم يتنسخ للبرنامج و العكس فى الاتجاهين»; the way, 2026-12-05 «ابدأ»):
   the SAME system page with a wide face for the laptop, not a second program. Nothing here is a copy of a screen:
   - the side list on the right is drawn from the bottom bar's five sections and each section's small tabs, and a click on it
     presses the ORIGINAL button, so every rule of the phone (a staff member's sections, the badges, the section you are in,
     the small tab each section remembers) stays the phone's own;
   - Alt+1…5 open the five sections in the bottom bar's order, Alt+6 the reports (owner), F2 the temporary sale, F3 the search.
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
  const REP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19h16M7 16v-5M12 16V6M17 16v-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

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
      secs.map((b, i) => {
        const svg = b.querySelector('svg')?.outerHTML || '';
        const label = (b.querySelector('span') || b).textContent.trim();
        return `<button type="button" class="dk-sec" data-dgroup="${esc(b.dataset.group)}">${svg}<span>${esc(label)}</span><kbd dir="ltr">Alt+${i + 1}</kbd></button>` + subs(b.dataset.group);
      }).join('') +
      `<button type="button" class="dk-sec dk-rep" data-go="reports">${REP_ICON}<span>التقارير</span><kbd dir="ltr">Alt+6</kbd></button>` +
      '</div>' +
      '<p class="dk-keys"><span><kbd dir="ltr">F2</kbd> البيع المؤقت</span><span><kbd dir="ltr">F3</kbd> البحث</span></p>';
    built = document.querySelectorAll('.subbar [data-tab]').length;
  }
  function onSide(e) {
    const g = e.target.closest('[data-dgroup]');
    const t = e.target.closest('[data-dtab]');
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
    if (root.classList.contains('desk-in')) { measure(); sync(); }
  }

  // 4) the keys (only on the desk face, and never while a key is held with Ctrl / the Windows key)
  function go(btn) { if (btn && !btn.hidden) { btn.click(); return true; } return false; }
  function onKey(e) {
    if (!root.classList.contains('desk-in') || e.ctrlKey || e.metaKey) return;
    const side = $('deskSide');
    if (e.altKey && /^Digit[0-9]$/.test(e.code)) {
      const n = Number(e.code.slice(5));
      const secs = side ? [...side.querySelectorAll('[data-dgroup]')] : [];
      const btn = n >= 1 && n <= secs.length ? secs[n - 1] : n === 6 ? side?.querySelector('.dk-rep') : null;
      if (go(btn)) e.preventDefault();
      return;
    }
    if (e.altKey || e.shiftKey) return;
    if (e.key === 'F2') {
      const o = tabBtn('tempsale');
      if (gone(o)) return;
      e.preventDefault();
      o.click();
      window.scrollTo({ top: 0 });
      setTimeout(() => { const q = $('tsQ'); if (q && q.offsetParent !== null) q.focus(); }, 80);
    } else if (e.key === 'F3') {
      e.preventDefault(); // the browser's own «find in page» stays on Ctrl+F
      const q = $('hsQ');
      if (!q) return;
      if (q.offsetParent === null) secBtn('home')?.click(); // the temporary sale, the count and the reports hide the search
      window.scrollTo({ top: 0 });
      setTimeout(() => { q.focus(); q.select(); }, 60);
    }
  }

  function start() {
    apply();
    const mo = new MutationObserver(later);
    const watch = { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'data-badge', 'style'] };
    const nav = document.querySelector('.bottomnav');
    if (nav) mo.observe(nav, watch);
    document.querySelectorAll('.subbar').forEach((s) => mo.observe(s, watch));
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    if ($('app')) mo.observe($('app'), { attributes: true, attributeFilter: ['class'] });
    if ($('reportsPanel')) mo.observe($('reportsPanel'), { attributes: true, attributeFilter: ['class'] });
    if (mq) (mq.addEventListener ? mq.addEventListener('change', later) : mq.addListener(later));
    window.addEventListener('resize', later);
    document.addEventListener('keydown', onKey);
  }
  window.AskerDesk = { apply, sync, on: () => root.classList.contains('desk-in') };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
