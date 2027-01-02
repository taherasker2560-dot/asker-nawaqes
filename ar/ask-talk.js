/* «🗣️ كلّمني» inside «اسأل السيستم» (owner 2027-01-02, in the chat itself: «يطور ادم يخليه لما اكلمه كلنى بكلمك انت هنا فى كل اللى ظربتك عليه و علمتهولك»; built on his «أيوه، ابنيه»):
   he talks, and when he is quiet the same conversation answers him ALOUD, then listens again by itself. One chat, one memory, the same brain and the same cards as typing.
   - Listening is ar/voice.js as it is (the words go into the question's own box, whose row is out of sight while the bar is there). It never listens while it speaks.
   - What he hears is the answer's own sentence («say»: written by the brain and looked at on the laptop: money only for the five he named, 2027-01-02). An answer without one is read
     only when it is short and has no figure in it; otherwise «الإجابة على الشاشة».
   - An operation: the CARD is read to him from the card itself (ar/ask-ops.js, spoken), and only the word «أيوه», said alone after the question, is his «نفّذ». «تمام» or «آه» is
     asked again: people talk around him. «لا» leaves it. Anything else he says goes to the conversation («خليها ٤٠٠»), and the new card takes the place of the old one.
   - A card that cannot be read out whole, or opens WhatsApp, is left to his hand.
   Two silences, another page or a dark screen and it stops listening until he taps the microphone. Nothing here sends anything except through ar/ask.js and the card.
   THE SAME TALK INSIDE «آدم» (owner 2027-01-02, in the chat: «قوله يحدث ادم قبل ما اوصله عالموبايل باللى طلبناه»): Adam's app on his phone (adam-android/, TalkPage.kt) keeps this page
   open out of sight and puts window.AdamHost in it. Then Adam is the ear and the voice (his word «آدم», his voiceprint, his voice, a dark screen), and everything else is this file:
   one conversation, one memory, the same cards, the same five kinds of money. H is that app; without it nothing here changes. */
(function (root) {
  'use strict';
  // ---------- what is written on the bar (the English is in ar/i18n-en.js, checked in tests/ask-talk.cjs) ----------
  const T = {
    talk: 'كلّمني', talkHint: 'اتكلم والسيستم يرد عليك بصوته', off: 'اقفل الصوت', mic: 'المايك',
    hear: 'بسمعك…', hearSub: 'اتكلم براحتك، ولما تسكت هرد عليك.', yesSub: 'قول «أيوه» أو «لا»', pickSub: 'قول الاسم',
    think: 'بفكر…', thinkSub: 'هرد عليك بصوتي أول ما أخلص.', doing: 'بينفّذ…', say: 'بيتكلم…', saySub: 'دوس المايك لو عاوز تقاطعه.',
    ready: 'الرد جاهز', readySub: 'دوس المايك تسمعه.',
    pause: 'دوس المايك واتكلم', pauseSub: 'مش بيسمع دلوقتي.', noMic: 'الميكروفون مش متاح على المتصفح ده.', micShut: 'الميكروفون مقفول. اسمح للمتصفح بيه.',
  };
  // ---------- what he hears from the page itself. «أيوه» is never the LAST word of any of them: the microphone opens right after, and must not hear it from us ----------
  const S = {
    hi: 'اتفضّل', wait: 'لحظة', wait2: 'لسه بدوّر', onScreen: 'الإجابة على الشاشة', failed: 'السؤال ما وصلش. قوله تاني.', go: 'أنفّذ؟', agreed: 'تمام. أنفّذ؟', but: 'بس', also: 'وكمان', okay: 'ماشي كده؟', or: 'ولا',
    names: 'الأسماء على الشاشة، قول الاسم كامل.', miss: 'العملية على الشاشة، بس', hand: 'العملية على الشاشة. راجعها ودوس عليها بنفسك.', still: 'لسه مستني ردك. أنفّذ ولا أسيبها؟',
    needYes: 'قول «أيوه» صريحة عشان أنفّذ.', left: 'سبتها، ومفيش حاجة اتنفذت.', leftPart: 'سبتها، بس جزء منها كان اتنفذ. بُص عليها على الشاشة.', notLeft: 'معرفتش أسيبها. بُص على الكارت.',
    noCard: 'العملية دي ما طلعتش على كارت، ومفيش حاجة اتنفذت. قولها تاني.',
    changed: 'الكارت اتغيّر وإحنا بنتكلم، هقراه تاني.', stays: 'الكارت لسه على الشاشة.', instead: 'دي بدل اللي قبلها', other: 'اللي قبلها لسه على الشاشة من غير تنفيذ', bye: 'العملية لسه على الشاشة من غير تنفيذ.',
  };
  // ---------- pure helpers (tests/ask-talk.cjs) ----------
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const norm = (s) => clean(String(s ?? '').replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}\s]/gu, ' '));
  const AFTER = '(?: (?:ايوه|ايوا|نعم|نفذ|نفذها|نفذه|موافق|تمام|كده|كمل|يلا|صح|يا عم|يا باشا|يا ادم))*$';
  const YES = new RegExp('^(?:ايوه|ايوا|اي نعم|نعم|موافق)' + AFTER);
  const SOFT = new RegExp('^(?:اه|اها|اهه|تمام|كده تمام|ماشي|طيب|اوك|اوكي|اوكيه|حاضر|صح|يلا|نفذ|نفذها|نفذه|انفذ|كمل)' + AFTER);
  const NO = /^(?:لا|لاء|سيبها|بلاش|الغيها|كنسل|مش (?:عايز|عاوز|عايزها|عاوزها|دلوقتي)|متنفذش|ما تنفذش)(?: (?:لا|خلاص|سيبها|بلاش|الغيها|كنسل|شكرا|دلوقتي|مش|عايز|عاوز|عايزها|عاوزها|متنفذش|ما|تنفذش|يا عم|يا ادم))*$/;
  const END = /^(?:اقفل|اقفل الصوت|اقفل المايك|كفايه|كفايه كده|خلاص|خلاص كده|خلاص شكرا|خلاص كفايه|سلام|مع السلامه|شكرا|شكرا خلاص|شكرا ليك|متشكر|متشكرين|بس كده|اسكت)(?: يا (?:ادم|عم|باشا))?$/;
  // one whole answer, or null: a sentence that only begins with «أيوه» is not a yes («أيوه بس خليها ٤٠٠»)
  const answerOf = (text) => { const n = norm(text); return YES.test(n) ? 'yes' : NO.test(n) ? 'no' : END.test(n) ? 'end' : SOFT.test(n) ? 'soft' : null; };
  const ORDER = ['اول|اولاني', 'تاني|تانيه|ثاني', 'تالت|تالته|ثالث', 'رابع'].map((w) => new RegExp('^(?:ال)?(?:' + w + ')$'));
  const FILL = ['ايوه', 'اه', 'لا', 'اقصد', 'قصدي', 'هو', 'ده', 'دي', 'بتاع', 'واحد', 'عميل', 'مورد'];
  // which of the names he means: its place in the list, or words that are all in ONE of the names
  function pickOf(text, names) {
    const all = norm(text).split(' ').filter(Boolean), one = all.filter((w) => !FILL.includes(w) || all.length === 1);
    if (one.length === 1) { const i = ORDER.findIndex((r) => r.test(one[0])); if (i >= 0) return names[i] || null; }
    const bare = (w) => w.replace(/^ال(?=\S{3})/, ''), said = one.filter((w) => w.length > 1).map(bare);
    if (!said.length) return null;
    const hit = names.filter((p) => { const h = norm(p.name).split(' ').map(bare); return said.every((w) => h.includes(w)); });
    return hit.length === 1 ? hit[0] : null;
  }
  const plain = (s) => clean(String(s || '').replace(/[^\p{L}\p{M}\p{N}\s«»:،.؟?!%/()\-]/gu, ' '));
  const COUNT = (root.AskerAskOpsLib || require('./ask-ops.js')).NUMBER;   // a figure, or an amount in words
  // what he hears of an answer (m = the page's message: a = the function's answer, err = it did not come)
  function sayOf(m) {
    if (!m || m.err) return S.failed;
    if (m.noCard) return S.noCard;
    const a = m.a || {};
    if (clean(a.say)) return clean(a.say);
    const t = plain(a.text || m.text);
    return !t || t.length > 200 || a.table || COUNT.test(t) || /جني[هة]/.test(t) ? S.onScreen : t;
  }
  // a card's question in words (c = ar/ask-ops.js spoken); short = the same operation was just read, and he agreed to what was asked about it
  function lineOf(c, short) {
    if (c.s === 'go') return short ? S.agreed : `${c.read}. ${S.go}`;
    if (c.s === 'ask') return short ? `${S.also} ${c.say}. ${S.okay}` : `${c.read}. ${S.but} ${c.say}. ${S.okay}`;
    if (c.s === 'pick') return c.names.length > 4 ? `${c.say} ${S.names}` : `${c.say} ${c.names.map((p) => p.name).join(`، ${S.or} `)}؟`;
    if (c.s === 'miss') return `${S.miss} ${c.say}`;
    return S.hand;
  }
  // long speech is cut by some browsers: a sentence at a time
  function partsOf(text, max) {
    const out = [], top = max || 170;
    for (const s of clean(text).split(/(?<=[.؟?!])\s+/)) {
      if (!s) continue;
      let rest = s;
      while (rest.length > top) { let i = rest.lastIndexOf('، ', top); if (i < 60) i = rest.lastIndexOf(' ', top); if (i < 60) i = top; out.push(rest.slice(0, i + 1).trim()); rest = rest.slice(i + 1).trim(); }
      if (!rest) continue;
      // Adam's voice says short sentences together, in one breath
      if (max && out.length && out[out.length - 1].length + rest.length < max) out[out.length - 1] += ' ' + rest; else out.push(rest);
    }
    return out;
  }
  // thousands are said as one number
  const aloud = (s) => String(s).replace(/(\d)[,٬](?=\d{3}(?!\d))/g, '$1').replace(/[«»]/g, '');
  const api = { T, S, norm, answerOf, pickOf, sayOf, lineOf, partsOf, aloud };
  root.AskerAskTalkLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const A = () => root.AskerAsk, O = () => root.AskerAskOps, V = () => root.AskerVoice;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const WAITS = ['go', 'ask', 'pick', 'miss', 'hand'];   // a card that still waits for him
  const H = root.AdamHost || null;   // Adam's app: say(n, text) → host('said', n, all of it?) · listen(n, kind) → host('heard', n, his words) · deaf() · hush() · show(text) · over()
  let sayN = 0, sayOk = null, earN = 0, queued = '', watched = null;
  const gone = () => !H && document.hidden;   // the app's page is never on a screen, and is never away
  // phase: say | hear | yes | pick | think | pause; card = the one he is being asked about; asked = what was read of it; round = a newer step makes the older one stop
  let on = false, phase = '', card = null, asked = null, round = 0, silent = 0, soft = 0, quick = 0, began = 0, hand = 0, still = 0, ears = 0, spins = 0, slow = [], wake = null, uttered = 0, held = null, whole = false, ready, draft = '';
  const box = () => $('akInput');

  function show(p, head, sub) {
    phase = p;
    const b = $('akTalkBar');
    if (!b) return;
    b.dataset.phase = p;
    $('akTalkT').textContent = head || { hear: T.hear, yes: T.hear, pick: T.hear, think: T.think, say: T.say, pause: T.pause }[p] || '';
    $('akTalkS').textContent = sub || { hear: T.hearSub, yes: T.yesSub, pick: T.pickSub, think: T.thinkSub, say: T.saySub, pause: T.pauseSub }[p] || '';
    $('akTalkS').classList.remove('notr');
    if (H) H.state(head === T.doing ? 'do' : p);   // do = his «أيوه» is being carried out: the app says so if the page is lost just then
  }
  // only its own sentence is cut: a notice of the system that is being spoken is never lost
  const mute = () => { const mine = held, h = sayOk; uttered++; held = sayOk = null; if (h) { H.hush(); h(false); return; } if (mine) try { root.speechSynthesis?.cancel(); } catch (e) { /* no voice here */ } };
  // said with the phone's own voice; resolves when it ends, is cut, or never answers → true when all of it was really said (a part cut by him, refused by the phone, or never begun = false)
  async function utter(text) {
    mute();
    let all = true;
    if (H) {
      const mine = uttered;
      for (const part of partsOf(text, 420)) {
        if (mine !== uttered) return false;
        all = (await new Promise((ok) => { sayOk = ok; H.say(++sayN, aloud(part)); })) && all;
      }
      return all && mine === uttered;
    }
    const me = uttered, s = root.speechSynthesis, U = root.SpeechSynthesisUtterance;
    for (let n = 0; s && s.speaking && n < 60; n++) { await sleep(250); if (me !== uttered) return false; }   // a notice of the system first, to its end
    for (const part of partsOf(text)) {
      if (me !== uttered) return false;
      if (!s || !U) { await sleep(Math.min(4000, 600 + part.length * 35)); continue; }   // no voice on this machine: the time to read it
      await new Promise((ok) => {
        const u = held = new U(aloud(part)), v = (s.getVoices() || []), a = v.find((x) => /^ar[-_]EG/i.test(x.lang)) || v.find((x) => /^ar/i.test(x.lang));
        u.lang = a ? a.lang : 'ar-EG'; if (a) u.voice = a; u.rate = 1;
        let begun = false;
        const over = (said) => { clearTimeout(t); if (held === u) held = null; all = all && said; ok(); }, t = setTimeout(() => over(begun), 3000 + part.length * 140);
        u.onstart = () => { begun = true; }; u.onend = () => over(true); u.onerror = () => over(false);
        try { s.speak(u); } catch (e) { over(false); }
      });
    }
    return all && me === uttered;
  }
  const ear = (off) => { clearInterval(ears); clearTimeout(still); if (!off) return; if (H) { earN++; H.deaf(); } else V()?.cancel?.(); };
  const calm = () => { slow.forEach(clearTimeout); slow = []; };
  // → true when nothing newer came while it spoke
  async function tell(text, c) {
    const r = ++round;
    ear(true); calm(); show('say'); A().loud(text, c || null);
    whole = await utter(text);
    return on && r === round;
  }
  function pause(head) {
    if (H) { stop(card && WAITS.includes(O().spoken(card).s) ? S.bye : ''); return; }   // with Adam there is no microphone to tap: the talk is over until he is called
    round++; ear(true); calm(); mute(); if (ready === undefined) show('pause', head); else show('pause', T.ready, T.readySub); }

  function listen(kind, tries) {
    const r = ++round, s = root.speechSynthesis, n = tries || 0;
    ear(true); show(kind);
    if (H) { H.listen(++earN, kind); return; }
    setTimeout(() => {
      if (!on || r !== round) return;
      if (gone()) { pause(); return; }
      if (s && s.speaking) { if (n < 60) listen(kind, n + 1); else pause(); return; }   // a notice of the system is being spoken: that is not his voice
      const t = box();
      t.value = ''; began = Date.now();
      document.querySelector('#akMic [data-voice]')?.click();
      if (!V()?.listening()) { pause(T.noMic); return; }
      ears = setInterval(() => {
        if (!on || r !== round) { clearInterval(ears); return; }
        if (s && s.speaking) listen(kind, n + 1);
      }, 250);
    }, 350);
  }
  // the words as they come: on the bar, and a whole «أيوه» or «لا» is not made to wait for the long silence. A second word said after it is heard first
  function words() {
    if (!on || !['hear', 'yes', 'pick'].includes(phase)) return;
    const t = clean(box().value), s = $('akTalkS');
    if (t) { s.textContent = t; s.classList.add('notr'); }
    clearTimeout(still);
    if (phase === 'yes' && ['yes', 'no', 'soft'].includes(answerOf(t))) { const r = round; still = setTimeout(() => { if (on && r === round && V()?.listening()) V().stop(); }, 1200); }
  }
  // the listening is over (ar/voice.js tells the box)
  function heard() {
    if (!on || !['hear', 'yes', 'pick'].includes(phase)) return;
    const text = clean(box().value), kind = phase, r = ++round;
    ear(false);
    setTimeout(() => {
      if (!on || r !== round) return;
      const t = box(); t.value = ''; t.blur();
      // it ended because he pressed something himself: that press is his word, not what was heard
      if (Date.now() - hand < 900) { show('think'); setTimeout(() => { if (on && r === round) next(); }, 600); return; }
      route(text, kind);
    }, 0);
  }
  async function route(text, kind) {
    if (!text) {
      if (H && card && !asked && WAITS.includes(O().spoken(card).s)) { next(); return; }   // he cut what came before the card, and said nothing: now it is read
      quick = !H && Date.now() - began < 1200 ? quick + 1 : 0;
      if (quick > 1) { quick = 0; pause(T.micShut); return; }
      if (++silent > 1) { pause(); return; }
      if (kind === 'yes' && !(await tell(S.still))) return;
      listen(kind); return;
    }
    silent = quick = 0;
    const w = answerOf(text), sp = card ? asked : null;
    if (sp) {
      if (w === 'no') { await leave(); return; }
      if (w === 'end') { stop(S.bye); return; }
      if (w === 'yes' || w === 'soft') {
        if (sp.s === 'ask' || sp.s === 'go') {
          if (!sp.heard) { asked = null; next(); return; }   // he cut it, or the phone did not say it whole: read again, a yes is only to what was heard
          if (w === 'soft') { if (++soft > 2) { pause(); return; } if (await tell(S.needYes)) listen('yes'); return; }
          soft = 0;
          if (sp.s === 'ask') { if (!O().agree(card, sp.k, sp.read)) asked = null; next(); return; }
          doIt(); return;
        }
        asked = null; next(); return;   // a name or a number is missing, or it is his hand's: said again
      }
      if (sp.s === 'pick') { const p = pickOf(text, sp.names); if (p) { const r = ++round; show('think'); await O().pick(card, p.id); asked = null; if (on && r === round) next(); return; } }
      if (/^لا /.test(norm(text))) { const c = card; card = asked = null; await O().drop(c); if (!on) return; }   // «لا، خليها ٤٠٠»: this one is not wanted
    } else if (w === 'end') { stop(); return; } else if (H && card && w && WAITS.includes(O().spoken(card).s)) { if (w === 'no') await leave(); else next(); return; }   // called again, and «أيوه» to a card that still waits: it is read again first
    if (H && A().busy()) { queued = queued ? `${queued}، ${text}` : text; think(); return; }   // his last question is still on its way: this one goes right after it
    A().send(text);
  }
  async function leave() {
    const c = card, r = ++round;
    card = asked = null; show('think');
    await O().drop(c);
    if (!on || r !== round) return;
    const off = O().spoken(c).s === 'off';
    if (await tell(!off ? S.notLeft : c.part || c.unsure || (c.stale || []).length ? S.leftPart : S.left)) listen('hear');
  }
  // his «أيوه» to what was read to him
  async function doIt() {
    const c = card, r = ++round;
    show('think', T.doing);
    const res = await O().press(c, asked.read);
    if (H && !on) { late(c); return; }
    if (!on || r !== round) return;
    if (res.s === 'changed') { asked = null; if (await tell(S.changed)) next(); return; }
    if (res.s === 'fail' && res.again) { asked = null; if (await tell(res.say)) next(); return; }   // its answer was lost: asked about again on the SAME card, which cannot be done twice
    if (res.s === 'fail') { card = asked = null; if (await tell(`${res.say} ${S.stays}`)) listen('hear'); return; }
    next();
  }
  // he said «وقف» after his «أيوه»: what became of it is on the phone's screen, without a sound
  async function late(c) {
    if (!H || watched === c) return;
    watched = c;
    for (let n = 0; n < 200 && !on; n++) {
      const sp = O().spoken(c);
      if (!['wait', 'lost'].includes(sp.s)) { if (sp.say) H.show(sp.say); return; }
      await sleep(1500);
    }
    watched = null;
  }
  // what comes now: the card that waits is read and asked about, else he is listened to
  async function next() {
    if (!on) return;
    const r = ++round;
    if (A().busy()) { think(); return; }
    const c = card;
    if (!c) { listen('hear'); return; }
    const sp = O().spoken(c);
    if (sp.s === 'wait' || sp.s === 'lost') {
      if (sp.s === 'lost' && !(asked && asked.s === 'lost')) { asked = sp; spins = 0; if (!(await tell(sp.say))) return; } else show('think', c.st === 'load' ? T.think : T.doing);
      if (++spins > (sp.s === 'lost' ? 15 : 130)) { spins = 0; asked = null; pause(); return; }   // the net is off: the card goes on by itself
      const now = round; await sleep(sp.s === 'lost' ? 1500 : 300);
      if (on && now === round) next();
      return;
    }
    spins = 0;
    if (!WAITS.includes(sp.s)) { card = asked = null; if (sp.say) { const go = await tell(sp.say); if (H && !whole) H.show(sp.say); if (!go) return; } listen('hear'); return; }   // what became of it is never lost: not heard whole = on the phone's screen
    if (!asked || asked.s !== sp.s || asked.k !== sp.k || asked.read !== sp.read || asked.say !== sp.say) {
      const short = !!asked && asked.s === 'ask' && !!sp.read && asked.read === sp.read;
      asked = sp; soft = 0;
      if (!(await tell(lineOf(sp, short), c))) return;
      sp.heard = whole;
      if (O().spoken(c).s !== sp.s) { next(); return; }   // he pressed it himself while it was being read
    }
    if (r <= round) listen(sp.s === 'go' || sp.s === 'ask' ? 'yes' : sp.s === 'pick' ? 'pick' : 'hear');
  }
  function think() {
    const r = ++round;
    ear(true); calm(); show('think');
    const say = (t, ms) => slow.push(setTimeout(() => { if (on && r === round && phase === 'think') utter(t); }, ms));
    say(S.wait, H ? 1500 : 5000); say(S.wait2, 35000);
  }
  // ---------- told by ar/ask.js ----------
  const sent = () => { ready = undefined; if (on) think(); };
  const inCard = () => { const e = document.activeElement; return !!(e && e.closest && e.closest('.ak-op') && /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)); };
  async function answered(m, tapped) {
    if (H && m && !m.err) H.show(clean(m.text || (m.a && m.a.text)).slice(0, 600));   // on the phone's screen too, whole, as a notification
    if (queued && on) { const q = queued; queued = ''; if (m && m.op) { card = m.op; asked = null; } A().send(q); return; }
    if (!on) return;
    if (!tapped && (gone() || phase === 'pause' || inCard())) { ready = m; pause(); return; }   // he is not here, or he stopped it to write in a card: nothing is said before he asks for it
    ready = undefined;
    const r = ++round;
    calm();
    if (!m) { asked = null; if (await tell(S.failed)) pause(); return; }
    if (m.op && !m.noCard) {
      let pre = '';
      const old = card;
      card = m.op; asked = null;
      if (old && old !== m.op && WAITS.includes(O().spoken(old).s)) {
        if (O().same(old, m.op)) { await O().drop(old); pre = S.instead; } else pre = S.other;
        if (!on || r !== round) return;
      }
      const own = clean(m.a && m.a.say), t = [pre, own === S.onScreen ? '' : own].filter(Boolean).join('. ');
      if (t && !(await tell(t))) return;
      next(); return;
    }
    asked = null;   // a card that waited before this question is read again, also when he cuts the answer: an «أيوه» over it is not for the card
    if (!(await tell(sayOf(m)))) return;
    next();
  }
  function cleared() { card = asked = null; ready = undefined; if (on) { mute(); listen('hear'); } }

  const lock = async (want) => { if (H) return; try { if (want && !wake && root.navigator.wakeLock) { wake = await root.navigator.wakeLock.request('screen'); wake.addEventListener?.('release', () => { wake = null; }); if (!on) lock(false); } else if (!want && wake) { const w = wake; wake = null; await w.release(); } } catch (e) { wake = null; } };
  function face() {
    $('askPanel')?.classList.toggle('ak-talking', on);
    document.documentElement.classList.toggle('ak-talk-on', on);
    const b = $('akTalkBar'), t = box();
    if (b) b.hidden = !on;
    if (t) { t.readOnly = on; if (on) t.setAttribute('inputmode', 'none'); else t.removeAttribute('inputmode'); }
    try { if (root.AskerMusic) on ? root.AskerMusic.hold('talk') : root.AskerMusic.release('talk'); } catch (e) { /* no music */ }
    lock(on); A().fit();
  }
  async function start(first) {
    const words1 = H && typeof first === 'string' ? clean(first) : '';
    if (on) { if (words1) { round++; ear(true); mute(); calm(); await route(words1, 'hear'); } return; }
    on = true; silent = soft = quick = spins = 0; asked = null; ready = undefined; card = A().pending(); draft = box().value;
    face();
    if (H) { if (words1) { round++; await route(words1, 'hear'); } else if (A().busy()) think(); else next(); return; }
    if (!(root.SpeechRecognition || root.webkitSpeechRecognition)) { pause(T.noMic); return; }
    if (A().busy()) { utter(S.hi); think(); return; }
    if (await tell(S.hi)) next();
  }
  function stop(say) {
    if (!on) return;
    const going = card;
    on = false; round++; phase = ''; card = asked = null;
    if (going && ['wait', 'lost'].includes(O().spoken(going).s)) late(going);
    ear(true); calm(); mute(); A().loud('', null); ready = undefined;
    face();
    const t = box(); t.value = draft; draft = ''; t.dispatchEvent(new Event('input', { bubbles: true }));   // what he was writing before
    queued = '';
    if (H) { Promise.resolve(say ? utter(say) : 0).then(() => { if (!on) { show(''); H.over(); } }); return; }
    if (say) utter(say);
  }
  function press() {
    if (!on) return;
    if (inCard()) document.activeElement.blur();
    if (phase === 'say') { round++; mute(); next(); } else if (phase === 'pause' && ready !== undefined) answered(ready, true); else if (phase === 'pause') { silent = soft = quick = 0; asked = null; next(); }   // while it listens, ar/voice.js ends on this same tap
  }
  function bind() {
    const b = $('akTalk'), t = box();
    if (!b || b.dataset.bound) return;
    b.dataset.bound = '1';
    b.addEventListener('click', start);
    $('akTalkMic').addEventListener('click', press);
    $('akTalkOff').addEventListener('click', () => stop());
    t.addEventListener('voice-text', words);
    t.addEventListener('change', (e) => { if (!e.isTrusted) heard(); });
    document.addEventListener('click', (e) => { if (on && e.isTrusted && e.target.closest?.('button, a, summary, [role="button"], input[type="submit"]') && !e.target.closest('#akTalkBar')) hand = Date.now(); }, true);
    $('askPanel').addEventListener('focusin', (e) => { if (on && phase !== 'pause' && e.target.closest('.ak-op') && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) pause(); });   // he writes in the card himself
    // what was missing is chosen from a list: it goes on by itself
    $('askPanel').addEventListener('change', (e) => { if (on && phase === 'pause' && ready === undefined && e.target.matches('.ak-op select')) setTimeout(() => { if (on && phase === 'pause' && ready === undefined) next(); }, 400); });
    document.addEventListener('visibilitychange', () => { if (!on || H) return; if (document.hidden) pause(); else { lock(true); if (phase === 'pause' && A().busy()) think(); } });
  }
  // ---------- told by Adam's app ----------
  // over = he said it over Adam's voice: it is never the yes to a card, which is read again first
  function host(what, a, b, over) {
    if (!H) return;
    if (what === 'said') { if (a === sayN && sayOk) { const f = sayOk; sayOk = null; f(b === true); } return; }
    if (what === 'heard') {
      if (a > earN) return false;   // it asked before the page was opened again: it knows nothing of it
      if (!on || a !== earN || !['hear', 'yes', 'pick'].includes(phase)) return;
      const kind = phase;
      earN++; round++;
      if (over === true && asked) asked.heard = false;
      route(clean(b), kind); return;
    }
    if (what === 'start') { start(a); return; }
    // he talked over Adam: quiet, and his words first. The card he was being asked about still waits for its answer; one that was not read yet is read after them
    if (what === 'cut') { if (!on) mute(); else if (phase === 'say') { round++; mute(); if (card && asked) next(); else listen('hear'); } return; }
    if (what === 'stop') { queued = ''; if (on) stop(); return; }   // «وقف»: nothing that waited is done; the card stays on the screen
    if (what === 'aside') A().aside(clean(a), clean(b));   // what Adam answered by himself at once (a price): it belongs to the conversation
  }
  if (H) document.documentElement.classList.add('adam-host');
  root.AskerAskTalk = { bind, start: (e) => start(typeof e === 'string' ? e : ''), stop, sent, answered, cleared, host, on: () => on, phase: () => phase };
})(typeof window === 'undefined' ? globalThis : window);
