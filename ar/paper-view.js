/* A paper's photo over the whole screen (owner 2027-01-02: «انا عايز صوره الفاتوره نفسها اللي احنا بعتنها في الجروب», his «اه ابنيه» on the picture): opened from an answer of
   «اسأل السيستم» (ar/ask.js). Two fingers, a double tap or the wheel make it bigger, one finger moves it, a side swipe (or ‹ ›) turns the page; ×, Esc and the phone's back
   button close it. It shows what it is given (pictures already on this phone) and reads nothing itself. */
(function (root) {
  'use strict';
  const MAX = 6;
  // the picture never leaves the screen: how far it may move at this size, for a side of w that shows in W
  const clampTo = (v, w, k, W) => { const m = Math.max(0, (w * k - W) / 2); return Math.min(m, Math.max(-m, v)); };
  // bigger or smaller around a point (from the middle of the screen), which stays under the finger
  const zoomAt = (s, k2, px, py) => { const k = Math.min(MAX, Math.max(1, k2)), r = k / s.k; return { k, x: px - (px - s.x) * r, y: py - (py - s.y) * r }; };
  // a side swipe on a page that is not enlarged: +1 = the next page (the finger goes right, as an Arabic page is turned), -1 = the one before, 0 = not a swipe
  const turnOf = (dx, dy) => (Math.abs(dx) < 60 || Math.abs(dx) < 1.5 * Math.abs(dy) ? 0 : dx > 0 ? 1 : -1);
  const api = { MAX, clampTo, zoomAt, turnOf };
  root.AskerPaperLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let S = null, pushed = 0;
  const box = () => document.getElementById('pzBox');
  const img = () => box()?.querySelector('.pz-img');
  function put() {
    const i = img(), st = box()?.querySelector('.pz-stage');
    if (!i || !st) return;
    S.x = clampTo(S.x, i.offsetWidth, S.k, st.clientWidth); S.y = clampTo(S.y, i.offsetHeight, S.k, st.clientHeight);
    i.style.transform = `translate(${S.x}px, ${S.y}px) scale(${S.k})`;
    i.classList.toggle('pz-in', S.k > 1);
  }
  const at = (e) => { const r = box().querySelector('.pz-stage').getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  function zoom(k, px, py) { Object.assign(S, zoomAt(S, k, px, py)); put(); }
  function show(i) {
    S.i = Math.max(0, Math.min(S.list.length - 1, i)); S.k = 1; S.x = S.y = 0;
    const p = S.list[S.i], n = S.list.length, b = box();
    b.querySelector('.pz-t').textContent = p.title || '';
    b.querySelector('.pz-stage').innerHTML = `<img class="pz-img" src="${esc(p.src)}" alt="${esc(p.title || '')}" draggable="false">`;
    b.querySelector('.pz-turn').hidden = n < 2;
    b.querySelector('.pz-n').textContent = `${S.i + 1} / ${n}`;
    b.querySelector('[data-pz="-1"]').disabled = S.i === 0; b.querySelector('[data-pz="1"]').disabled = S.i === n - 1;
  }
  function make() {
    const b = document.createElement('div');
    b.id = 'pzBox'; b.className = 'pz'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true');
    b.innerHTML = '<div class="pz-top"><b class="pz-t notr" dir="auto"></b><button type="button" class="pz-x" data-pz="x" aria-label="اقفل">×</button></div><div class="pz-stage"></div>' +
      '<div class="pz-foot"><span class="pz-turn" dir="rtl"><button type="button" dir="ltr" data-pz="-1" aria-label="الصفحة اللي قبلها">›</button><bdi class="pz-n notr"></bdi><button type="button" dir="ltr" data-pz="1" aria-label="الصفحة اللي بعدها">‹</button></span><span class="pz-how">كبّر بصوابعك</span></div>';
    document.body.appendChild(b);
    const st = b.querySelector('.pz-stage'), pts = new Map();
    let from = null, far = 0, mid = null, tapAt = 0, tapXY = [0, 0];
    const two = () => { const [p, q] = [...pts.values()]; return [Math.hypot(p[0] - q[0], p[1] - q[1]), (p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
    st.addEventListener('pointerdown', (e) => {
      try { st.setPointerCapture(e.pointerId); } catch (x) { /* a finger that is gone already */ }
      pts.set(e.pointerId, at(e));
      if (pts.size === 1) from = [...at(e), S.x, S.y]; else if (pts.size === 2) { const t = two(); far = t[0]; mid = [t[1], t[2]]; from = null; }
    });
    st.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, at(e));
      if (pts.size === 2 && far) { const t = two(); S.x += t[1] - mid[0]; S.y += t[2] - mid[1]; zoom(S.k * (t[0] / far), t[1], t[2]); far = t[0]; mid = [t[1], t[2]]; } else if (from && S.k > 1) { const p = at(e); S.x = from[2] + p[0] - from[0]; S.y = from[3] + p[1] - from[1]; put(); }
    });
    const up = (e) => {
      if (!pts.delete(e.pointerId)) return;
      far = 0;
      const p = at(e);
      if (from && !pts.size && e.type === 'pointerup') {
        const dx = p[0] - from[0], dy = p[1] - from[1];
        if (Math.hypot(dx, dy) < 12) {
          const twice = Date.now() - tapAt < 350 && Math.hypot(p[0] - tapXY[0], p[1] - tapXY[1]) < 40;
          tapAt = twice ? 0 : Date.now(); tapXY = p;
          if (twice) { if (S.k > 1) { S.k = 1; S.x = S.y = 0; put(); } else zoom(2.5, p[0], p[1]); }
        } else if (S.k === 1) { const t = turnOf(dx, dy); if (t && S.list[S.i + t]) show(S.i + t); }
      }
      from = null;
      if (pts.size === 1) { const q = [...pts.values()][0]; from = [q[0], q[1], S.x, S.y]; }   // one finger of the two is still down: it moves the page
    };
    for (const t of ['pointerup', 'pointercancel']) st.addEventListener(t, up);
    b.addEventListener('dragstart', (e) => e.preventDefault());
    st.addEventListener('wheel', (e) => { e.preventDefault(); const p = at(e); zoom(S.k * Math.exp(-e.deltaY / 400), p[0], p[1]); }, { passive: false });
    b.addEventListener('click', (e) => { const k = e.target.closest('[data-pz]'); if (!k) return; if (k.dataset.pz === 'x') close(); else show(S.i + Number(k.dataset.pz)); });
    return b;
  }
  // list = [{src, title}], i = the one that was pressed
  function open(list, i) {
    const l = (list || []).filter((p) => p && p.src);
    if (!l.length) return;
    close(true);
    S = { list: l, i: 0, k: 1, x: 0, y: 0, back: document.activeElement };
    make(); show(Number(i) || 0);
    try { history.pushState({ pz: ++pushed }, ''); } catch (e) { /* no history */ }
    box().querySelector('.pz-x').focus({ preventScroll: true });
  }
  function close(quiet) {
    if (!S) return;
    const b = S.back; S = null; box()?.remove();
    if (!quiet && history.state && history.state.pz === pushed) history.back();   // the step it added goes with it
    try { b?.focus?.({ preventScroll: true }); } catch (e) { /* it is gone */ }
  }
  root.addEventListener('popstate', (e) => { if (S && !(e.state && e.state.pz === pushed)) close(true); });
  root.addEventListener('resize', () => { if (S) put(); });
  document.addEventListener('keydown', (e) => {
    if (!S) return;
    const k = { Escape: () => close(), ArrowLeft: () => show(S.i + 1), ArrowRight: () => show(S.i - 1), '+': () => zoom(S.k * 1.4, 0, 0), '=': () => zoom(S.k * 1.4, 0, 0), '-': () => zoom(S.k / 1.4, 0, 0) }[e.key];
    if (k) { e.preventDefault(); e.stopImmediatePropagation(); k(); }
  }, true);
  root.AskerPaper = { open, close, up: () => !!S };
})(typeof window === 'undefined' ? globalThis : window);
