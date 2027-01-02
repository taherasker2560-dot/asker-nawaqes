/* «🎤» voice typing for the boxes where he writes to the system (owner 2026-11-22: «عايزك تعمل لي عند الحاجات اللي هي بقى انا بديلها اوامر بالكتابه دي زرار
   لمايك، بحيث ان انا اقول له على الحاجه بدل ما اكتبها وهو يكتبها، بس بنفس تعامله معاك كده زي ما انا ببعت لك» and «شوف ايه اللي محتاج الحاجات ديت واعمله منك لنفسك»).
   A button with data-voice="<css selector of its box>" sits next to an input or textarea. A tap = the phone listens (Chrome's own speech recognition, Egyptian Arabic, the
   words appear in the box while he speaks). The words are ADDED to what is already in the box, like dictating on the keyboard; the box
   then gets its «input» and «change» events (screens that save when a box changes keep working); he still presses the box's own «ابعت» / save himself.
   It goes on listening until he is quiet for a few seconds, says «تمام», or taps again (owner 2026-12-31: «بيدينى وقت معين للكلام قصير و بيفصل انا عاوزة يفصل لما اسكت
   او اقول تمام»): the browser closes its own ear at every breath, so it is opened again and the words are kept. «تمام» said on its own is the end, not a word of the text;
   inside a sentence it stays. A search box is one name: there the first pause still ends it. «ملاحظاتي» (ar/notes.js) uses this too.
   A screen drawn again while he speaks keeps the words (the box is found again by its selector).
   The system's music steps aside while he talks (ar/music.js). Nothing here sends anything anywhere. */
(function (root) {
  'use strict';
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  // the words so far: what was in the box before, then what he said (final and still being heard)
  const join = (base, fin, interim) => clean([base, fin, interim].filter(Boolean).join(' '));
  // «تمام» at the end of a finished sentence ends the listening; on its own it is not written, unless it is all he said (an answer that is just «تمام»)
  const bare = (s) => clean(clean(s).replace(/[.,!?،؛؟…]+/g, ' '));
  function done(before, last) {
    const w = bare(last).split(' ');
    if (w[w.length - 1] !== 'تمام') return null;
    return w.length > 1 ? join(before, last) : (clean(before) || clean(last));
  }
  const api = { clean, join, done };
  root.AskerVoiceLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // mode 'replace' (a SEARCH box, owner 2026-11-22: «انت ليه ما عملتش مكان البيع؟ … عايز الصنف كونجستال بدل ما اكتبه اقوله»): what he says REPLACES the box and
  // the search runs while he speaks (an «input» event on every word heard)
  const QUIET = 3000;      // this long without a word after he spoke = he finished
  const FIRST = 8000;      // nothing said yet, or the browser hears a sound and has not written it yet (slow internet)
  // Chrome on Android writes the same words again and again when asked to go on listening by itself: there it is one sentence at a time, opened again after each
  const PHONE = /Android/i.test((root.navigator && root.navigator.userAgent) || '');
  let cur = null, toastTimer = 0;   // the listening now: { sel, mode, base, said (closed sentences), fin, interim, r, at (his last word), talking, ending, misses, timer }
  // several windows of the computer program can hold the same box: the one in front is meant, a window behind is inert
  const find = (q) => Array.prototype.find.call(document.querySelectorAll(q), (x) => !(x.closest && x.closest('[inert]'))) || null;
  const box = (c) => { try { return c && c.sel ? find(c.sel) : null; } catch (e) { return null; } };
  function toast(text) {
    let t = document.getElementById('voToast');
    if (!t) { t = document.createElement('div'); t.id = 'voToast'; t.className = 'vo-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = text; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3500);
  }
  function mark() {
    document.querySelectorAll('[data-voice]').forEach((b) => {
      const on = !!cur && b.dataset.voice === cur.sel;
      b.classList.toggle('rec', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function write(c) {
    const t = box(c);
    if (!t) return;
    const v = join(join(c.base, c.said), c.fin, c.interim), max = Number(t.maxLength) > 0 ? Number(t.maxLength) : 0;
    t.value = max ? v.slice(0, max) : v;
    t.dispatchEvent(new Event('asker-voice-text'));   // a box that grows with its words (ar/ask.js)
    if (max && v.length >= max) c.ending = true;   // no room for more
  }
  function fire(c) {
    const t = box(c);
    if (!t) return;
    t.dispatchEvent(new Event('input', { bubbles: true }));
    t.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const music = (on) => { try { if (root.AskerMusic) on ? root.AskerMusic.hold('rec') : root.AskerMusic.release('rec'); } catch (e) { /* no music */ } };
  const drop = (r) => { try { if (r) { if (r.abort) r.abort(); else r.stop(); } } catch (e) { /* already stopped */ } };
  // over: the words are in the box and its screen is told. byHim = he pressed something himself, so the cursor stays where he put it
  function finish(c, byHim) {
    if (cur !== c) return;
    const r = c.r;
    write(c); cur = null; clearTimeout(c.timer); mark(); music(false); drop(r);
    fire(c);
    const t = box(c);
    if (t && !byHim) { try { t.focus({ preventScroll: true }); const n = t.value.length; if (t.setSelectionRange) t.setSelectionRange(n, n); } catch (e) { /* not focusable */ } }
  }
  // asks the browser for its last words, then it is over (at once when it is between two sentences, and after 2.5 s when the browser never answers)
  function stop() {
    const c = cur;
    if (!c) return;
    c.ending = true;
    if (!c.r) { finish(c); return; }
    clearTimeout(c.timer); c.timer = setTimeout(() => finish(c), 2500);
    try { c.r.stop(); } catch (e) { finish(c); }
  }
  // dropped: what is already in the box stays, nothing more is written into it and the cursor is not moved back (the computer's cashier: a window that closed, or
  // he took over by a click or a key; a late word must never change a customer he has chosen or a figure he is typing, 2026-12-06)
  function cancel() {
    const c = cur;
    if (!c) return;
    cur = null; clearTimeout(c.timer); mark(); music(false); drop(c.r);
  }
  // when it stops by itself, counted from his last WORD: the noise of a busy place opens the browser's ear too, and must not keep it open for ever
  function arm(c) {
    if (cur !== c || c.mode === 'replace' || c.ending) return;
    const words = !!join(c.said, c.fin, c.interim), wait = words ? (c.talking ? FIRST : QUIET) : (c.talking ? 2 * FIRST : FIRST);
    clearTimeout(c.timer);
    c.timer = setTimeout(() => {
      if (cur !== c) return;
      if (!words) toast('مسمعتش حاجة، دوس واتكلم تاني.');
      stop();
    }, Math.max(0, c.at + wait - Date.now()));
  }
  function listen(c) {
    if (cur !== c) return;
    const search = c.mode === 'replace', r = new (root.SpeechRecognition || root.webkitSpeechRecognition)(), since = Date.now();
    r.lang = 'ar-EG'; r.continuous = !search && !PHONE; r.interimResults = true; r.maxAlternatives = 1;
    // each handler speaks only for its own listening: one that was dropped, or replaced by another box's, writes nothing
    const mine = () => cur === c && c.r === r;
    r.onspeechstart = () => { if (mine()) { c.talking = true; arm(c); } };
    r.onspeechend = () => { if (mine()) { c.talking = false; arm(c); } };
    r.onresult = (ev) => {
      if (!mine()) return;
      let f = '', i = '', before = '', last = '';
      for (let k = 0; k < ev.results.length; k++) { const x = ev.results[k], s = clean(x && x[0] && x[0].transcript); if (!s) continue; if (x.isFinal) { before = f; last = s; f = clean(f + ' ' + s); } else i = clean(i + ' ' + s); }
      c.fin = f; c.interim = i; c.misses = 0; if (!i) c.talking = false;
      const over = search || i || !last ? null : done(join(c.said, before), last);
      if (over !== null) { c.said = over; c.fin = ''; finish(c); return; }
      c.at = Date.now(); write(c); arm(c);
      if (search) { const t = box(c); if (t) t.dispatchEvent(new Event('input', { bubbles: true })); } else if (c.ending) stop();
    };
    r.onerror = (ev) => {
      if (!mine()) return;
      const e = ev && ev.error;
      if (e === 'aborted' || (e === 'no-speech' && !search)) return;   // it closed its ear on a silence: the end below decides
      c.ending = true;
      toast(e === 'not-allowed' || e === 'service-not-allowed' ? 'اسمح للمتصفح بالميكروفون الأول.' : e === 'no-speech' ? 'مسمعتش حاجة، دوس واتكلم تاني.' : 'مسمعتكش، قول تاني.');
    };
    r.onend = () => {
      if (!mine()) return;
      c.r = null; c.talking = false;
      c.said = join(c.said, c.fin, c.interim); c.fin = ''; c.interim = '';   // words he saw on the screen stay, also when the browser never finished them
      const t = box(c);
      if (search || c.ending || !t || !t.getClientRects().length || document.hidden) { finish(c); return; }
      // the browser closed by itself (a breath): opened again; one that closes at once again and again is left
      c.misses = Date.now() - since < 400 ? c.misses + 1 : 0;
      if (c.misses > 4) { finish(c); return; }
      arm(c);
      setTimeout(() => { if (cur === c && !c.r && !c.ending) listen(c); }, 60 + c.misses * 300);
    };
    c.r = r;
    try { r.start(); } catch (e) { c.r = null; const nothing = !c.said; finish(c); if (nothing) toast('مسمعتكش، قول تاني.'); }
  }
  function start(button) {
    if (!(root.SpeechRecognition || root.webkitSpeechRecognition)) { toast('الميكروفون مش متاح على المتصفح ده. اكتب بإيدك.'); return; }
    if (cur) { if (button.dataset.voice === cur.sel) { stop(); return; } finish(cur, true); }
    let t = null; try { t = find(button.dataset.voice); } catch (e) { t = null; }
    if (!t) return;
    const mode = button.dataset.voiceMode || '';
    if (mode === 'replace') { t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); }
    cur = { sel: button.dataset.voice, mode, base: mode === 'replace' ? '' : clean(t.value), said: '', fin: '', interim: '', r: null, at: Date.now(), talking: false, ending: false, misses: 0, timer: 0 };
    mark(); music(true); arm(cur); listen(cur);
  }
  // he sends or saves while it still listens: the words are in the box first, then his button does its work, and nothing is written after it
  const ours = () => cur && cur.mode !== 'replace';
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-voice]');
    if (!b) { if (ours() && e.target.closest && e.target.closest('button, a, summary, [role="button"], input[type="submit"]')) finish(cur, true); return; }
    e.preventDefault(); e.stopPropagation();
    start(b);
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.isTrusted && ours()) finish(cur, true); }, true);
  // he writes in the box with his own hand: it is his from here
  document.addEventListener('input', (e) => { if (e.isTrusted && ours() && e.target === box(cur)) cancel(); }, true);
  // a screen drawn again while he speaks makes a new button for the same box: it shows the listening state too
  new MutationObserver(() => { if (cur) mark(); }).observe(document.documentElement, { childList: true, subtree: true });
  root.AskerVoice = {
    // the button's html for a box (its css selector); screens put it right after the box
    button(selector, label, how) { return `<button type="button" class="vo-mic${how === 'replace' ? ' vo-search' : ''}" data-voice="${esc(selector)}"${how === 'replace' ? ' data-voice-mode="replace"' : ''} aria-label="${esc(label || 'اتكلم بدل ما تكتب')}" title="${esc(label || 'اتكلم بدل ما تكتب')}">🎤</button>`; },
    stop,
    cancel,
    listening: () => !!cur,
  };
})(typeof window === 'undefined' ? globalThis : window);
