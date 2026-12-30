/* «دفعة لخزنة» (owner 2026-12-30: «عاوزك تضيفلى فى حساب عميل لما انزل من حسابه مبلغ تخيرنى بين خزنه النفديه و خزنه فودافون و خزنه انستا … لو اخترت انستا او فودافون
   الروبوت يبقا يحولها بعد مينفذ الدفعه و عاوز الموافقه للربوت تبقى من نفس المكان», then «متخليهوش ينتظر التحديث عشان يكمل التحويل»; mockup payment_box_2026-12-30).
   The box a customer's payment ends in, and where the payment and its transfer got to, followed in the customer's account itself. PharmaFly takes every payment into the
   cash drawer; the database makes the transfer the moment the robot saved the payment (migration 202612301100) and the robot does it at once. Nothing is written to
   PharmaFly from here. Used by ar/customers.js (his account), ar/ask-ops.js (the payment card of «اسأل السيستم») and ar/tempsale.js (the tag on the list). */
(function (root) {
  'use strict';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const money = (n) => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
  // k = how the page and the brain name it, id = PharmaFly's own box (null = the drawer: nothing to move). Every sentence is whole, so the English page has it too
  const BOXES = [
    { k: 'cash', id: null, icon: '💵', name: 'النقدية' },
    { k: 'vodafone', id: 3, icon: '📱', name: 'فودافون', then: 'بعد ما الدفعة تدخل، الروبوت يحوّلها من الدرج لمحفظة فودافون', will: 'هيحوّلها لمحفظة فودافون', now: 'بيحوّلها لمحفظة فودافون', did: 'دخلت فارمافلاي، واتحوّلت لفودافون' },
    { k: 'insta', id: 11, icon: '🏦', name: 'انستا', then: 'بعد ما الدفعة تدخل، الروبوت يحوّلها من الدرج لمحفظة انستا', will: 'هيحوّلها لمحفظة انستا', now: 'بيحوّلها لمحفظة انستا', did: 'دخلت فارمافلاي، واتحوّلت لانستا' },
  ];
  const T = {
    where: 'دفعهم فين؟', go: '🤖 سجّل ونفّذ دلوقتي', pay: 'دفعة',
    phone: 'متسجّلة على الموبايل', phoneSub: 'هتتبعت أول ما النت يرجع', sent: 'اتسجّلت', agreed: 'اتسجّلت ووافقت عليها', enterSoon: 'مستنية تدخل فارمافلاي',
    asked: 'الروبوت هياخدها في أقل من دقيقة', askedSub: 'لازم اللاب يكون شغال وفارمافلاي مفتوح', typing: 'الروبوت بيكتبها في فارمافلاي', stopped: 'الروبوت وقف', noWhy: 'سؤاله في «البيع المؤقت»',
    entered: 'دخلت فارمافلاي', safe: 'الدفعة نفسها تمام، مش هتتكرر', from: 'من درج النقدية', xWait: 'التحويل مستني موافقتك', xSure: 'داس «حفظ» ومستني تحديث الداتا عشان يتأكد', xStop: 'التحويل وقف', left: 'الفلوس فضلت في الدرج', by: 'سجّلها:', notSeen: 'التحويل محتاج مراجعة',
    ask: '🤖 نفّذها دلوقتي', undo: 'الغيها', undoSure: 'متأكد؟ الغيها', resume: 'كمّل التحويل', yes: '🤖 نفّذها دلوقتي', leave: 'سيب الفلوس في الدرج', open: 'افتح البيع المؤقت', busy: 'ثانية واحدة…',
    again: 'اتسجّلت له دفعة بنفس المبلغ من يوم أو أقل. دوس تاني لو دي دفعة جديدة.', fail: 'ما اتبعتتش. جرّب تاني.',
  };
  const ERR = { closed: 'اتقفلت قبل كده.', running: 'الروبوت بيكتبها دلوقتي.', not_stopped: 'التحويل ماشي أصلًا.', state: 'السؤال ده اترد عليه قبل كده.' };
  const KEEP = 3 * 36e5;   // a finished one stays in sight three hours
  const boxOf = (v) => BOXES.find((b) => (v == null || v === '' ? b.k === 'cash' : b.k === v || (b.id != null && b.id === Number(v)))) || null;
  const chips = (k, attr, off) => `<div class="pb-chips" role="group" aria-label="${T.where}">` + BOXES.map((b) => `<button type="button" class="pb-chip${b.k === k ? ' on' : ''}" ${attr}="${b.k}" aria-pressed="${b.k === k}"${off ? ' disabled' : ''}><span aria-hidden="true">${b.icon}</span> <span>${b.name}</span></button>`).join('') + '</div>';
  function clock(iso) {
    const d = new Date(iso);
    if (!iso || isNaN(d)) return '';
    const p = {};
    for (const x of new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(d)) p[x.type] = x.value;
    return `${Number(p.hour)}:${p.minute} ${/p/i.test(p.dayPeriod || '') ? 'م' : 'ص'}`;
  }
  // where one payment got to. p = { sale, queued, xfer, asks (the robot's open questions about it), owner, by }; now = ms
  //   → { lines: [{ s: 'ok' | 'wait' | 'bad', t, sub }], acts: [{ a, id, key, t, main }], moving, final, at }
  function view(p, now) {
    const s = p.sale, box = boxOf(s.pay_box) || BOXES[0], x = p.xfer || null, lines = [], acts = [];
    const line = (st, t, sub, notr) => lines.push({ s: st, t, sub: sub || '', notr: !!notr });
    const by = p.by ? { by: p.by } : null;
    const done = (at, o) => ({ lines, acts, moving: false, final: true, at: at || s.sold_at, ...o });
    const wait = (moving) => ({ lines, acts, moving: !!moving, final: false, at: null });
    const seen = (p.asks || []).find((q) => q.job === 'transfer_check');
    // the pharmacy's copy came and the transfer is not in it as it should be: he is told, nothing is repeated
    const check = () => {
      line('bad', T.notSeen, [seen.title, seen.details].filter(Boolean).join('. '), true);
      if (p.owner) for (const o of (Array.isArray(seen.options) ? seen.options : []).slice(0, 1)) acts.push({ a: 'answer', id: seen.id, key: o.key, t: o.label, main: true, notr: true });
      return wait(false);
    };
    if (p.queued) { line('wait', T.phone, T.phoneSub); return wait(true); }
    if (s.status === 'cancelled') return { lines, acts, moving: false, final: true, gone: true, at: s.sold_at };
    if (s.status !== 'entered') {
      const q = (p.asks || []).find((r) => r.job === 'sales'), fresh = s.robot_state_at && now - new Date(s.robot_state_at).getTime() < 6e5;
      if (s.robot_state === 'typing' && fresh) { line('ok', T.agreed); line('wait', T.typing); return wait(true); }
      if (s.robot_state === 'stopped' || (q && !s.robot_ask_at)) {
        line('bad', T.stopped, q ? [q.title, q.details].filter(Boolean).join('. ') : p.owner ? T.noWhy : '', !!q);
        if (p.owner && q) for (const [i, o] of (Array.isArray(q.options) ? q.options : []).filter((r) => r && r.key && r.label).slice(0, 4).entries()) acts.push({ a: 'answer', id: q.id, key: o.key, t: o.label, main: i === 0, notr: true });
        if (p.owner) acts.push({ a: 'open', t: T.open });
        return wait(false);
      }
      // before the robot starts it can still be taken back (a wrong amount): the second press within five seconds does it
      const undo = () => { if (p.owner) acts.push({ a: 'undo', t: p.sure ? T.undoSure : T.undo }); };
      if (s.robot_ask_at) { line('ok', T.agreed); line('wait', T.asked, T.askedSub); undo(); return wait(true); }
      line('ok', T.sent, '', false); if (by) lines[0].by = p.by;
      line('wait', T.enterSoon);
      if (p.owner) acts.push({ a: 'ask', t: T.ask, main: true });
      undo();
      return wait(false);
    }
    if (box.id == null || !x) { line('ok', T.entered, clock(s.entered_at)); return done(s.entered_at); }
    if (x.status === 'done') {
      line('ok', box.did, clock(x.closed_at));
      return seen ? check() : done(x.closed_at);
    }
    if (x.status === 'cancelled' || x.status === 'expired') { line('ok', T.entered, clock(s.entered_at)); if (seen) return check(); line('ok', T.left); return done(x.closed_at || s.entered_at); }
    if (x.status === 'requested' || x.status === 'running') {
      const typed = x.status === 'running' && x.typed;
      line('ok', T.agreed); line('ok', T.entered, clock(s.entered_at));
      // «حفظ» was pressed and the robot did not read the answer: it waits for the pharmacy's copy, it never presses again by itself
      if (typed && now - new Date(s.entered_at).getTime() > 3e5) line('wait', T.xSure); else line('wait', x.status === 'running' ? box.now : box.will, T.from);
      if (p.owner && !typed) acts.push({ a: 'leave', id: x.id, t: T.leave });
      return wait(true);
    }
    line('ok', T.entered, T.safe);
    if (x.status === 'waiting') { line('wait', T.xWait, ''); if (by) lines[1].by = p.by; if (p.owner) acts.push({ a: 'resume', id: x.id, t: T.yes, main: true }); }
    else { line('bad', T.xStop, x.why, true); if (p.owner) acts.push({ a: 'resume', id: x.id, t: T.resume, main: true }); }
    if (p.owner) acts.push({ a: 'leave', id: x.id, t: T.leave });
    return wait(false);
  }
  const MARK = { ok: '✓', wait: '…', bad: '!' };
  function cardHtml(p, now, busy, msg) {
    const v = view(p, now), s = p.sale, box = boxOf(s.pay_box) || BOXES[0];
    if (v.gone) return '';
    return `<div class="pb-card" data-pb="${esc(s.id)}"><div class="pb-head"><b><span>${T.pay}</span> <span dir="ltr">${esc(money(s.paid))}</span> <span>ج</span> · <span>${box.name}</span></b><small>${esc(clock(s.sold_at))}</small></div>` +
      v.lines.map((l) => `<div class="pb-line ${l.s}"><i aria-hidden="true">${MARK[l.s]}</i><div><b>${esc(l.t)}</b>${l.sub ? `<small${l.notr ? ' class="notr"' : ''}>${esc(l.sub)}</small>` : ''}${l.by ? `<small><span>${T.by}</span> <span class="notr">${esc(l.by)}</span></small>` : ''}</div></div>`).join('') +
      v.acts.map((a) => `<button type="button" class="${a.main ? 'pb-go' : 'pb-no'}${a.notr ? ' notr' : ''}" data-pb-act="${esc(a.a)}"${a.id != null ? ` data-pb-id="${esc(a.id)}"` : ''}${a.key ? ` data-pb-key="${esc(a.key)}"` : ''}${busy ? ' disabled' : ''}>${esc(a.t)}</button>`).join('') +
      (busy ? `<p class="pb-msg">${T.busy}</p>` : msg ? `<p class="pb-msg bad">${esc(msg)}</p>` : '') + '</div>';
  }
  const api = { BOXES, T, ERR, boxOf, chips, view, cardHtml, clock, KEEP };
  root.AskerPayBoxLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const db = () => root.AskerApp && root.AskerApp.client;
  const ask = async (p) => { const r = await p; if (r.error) throw r.error; return r.data; };
  // his yes / his answer, on whatever screen it is pressed
  async function press(a, saleId, id, key) {
    if (a === 'ask') { await ask(db().from('ar_temp_sales').update({ robot_ask_at: new Date().toISOString(), robot_state: null, robot_state_at: null }).eq('id', saleId).eq('status', 'pending')); return; }
    if (a === 'undo') {
      const get = async () => ((await ask(db().from('ar_temp_sales').select('id,status,robot_state,robot_state_at').eq('id', saleId).limit(1))) || [])[0];
      const r = await get();
      const typing = (x) => x && x.status === 'pending' && x.robot_state === 'typing' && Date.now() - new Date(x.robot_state_at).getTime() < 6e5;
      if (typing(r)) throw Object.assign(new Error('refused'), { why: ERR.running });
      let err = null;
      if (r && r.status === 'pending') await ask(db().from('ar_temp_sales').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', saleId).eq('status', 'pending')).catch((e) => { err = e; });
      // read back: the robot may have started it, or entered it, just now (the server refuses then)
      const n = await get();
      if (!n || n.status !== 'cancelled') throw Object.assign(new Error('refused'), { why: typing(n) ? ERR.running : err && n && n.status === 'pending' ? T.fail : ERR.closed });
      return;
    }
    const r = a === 'answer' ? await ask(db().rpc('ar_robot_answer', { p_id: Number(id), p_key: key, p_text: null })) : await ask(db().rpc('ar_transfer_act', { p_id: Number(id), p_action: a === 'leave' ? 'cancel' : 'resume' }));
    if (!r || !r.ok) throw Object.assign(new Error('refused'), { why: ERR[r && r.error] || T.fail });
    // «جرّب تاني» = now, also while somebody is on the laptop: the same as his «ادخلها دلوقتي»
    if (a === 'answer' && key === 'retry') await press('ask', saleId);
  }
  // the payments of one customer that are on their way (or finished a moment ago). el() = where they are drawn, null = the account is closed
  function follow({ customer, owner, nameOf, queued, el }) {
    let rows = null, xfers = [], asks = [], busy = '', msg = {}, sure = '', sureT = null, timer = null, turn = 0;
    const all = () => { const q = (queued ? queued() : []), have = new Set(q.map((r) => r.id)); return [...q.map((r) => ({ sale: r, queued: true })), ...(rows || []).filter((r) => !have.has(r.id)).map((r) => ({ sale: r }))]; };
    const full = (p) => { const x = xfers.find((t) => t.sale_id === p.sale.id) || null; return { ...p, xfer: x, owner, sure: sure === p.sale.id, by: nameOf ? nameOf(p.sale.created_by) : '', asks: asks.filter((q) => (q.job === 'sales' ? q.ref_id === p.sale.id : x && q.ref_id === String(x.id))) }; };
    function shown() {
      const now = Date.now();
      return all().map(full).map((p) => ({ p, v: view(p, now) })).filter((o) => !o.v.gone && (!o.v.final || now - new Date(o.v.at).getTime() < KEEP)).slice(0, 6);
    }
    const html = () => { const now = Date.now(); return shown().map((o) => cardHtml(o.p, now, busy === o.p.sale.id, msg[o.p.sale.id])).join(''); };
    function paint() { const n = el(); if (n) n.innerHTML = html(); }
    async function load() {
      const mine = ++turn;
      clearTimeout(timer); timer = null;
      try {
        const got = (await ask(db().from('ar_temp_sales').select('id,no,sold_at,paid,status,pay_box,robot_ask_at,robot_state,robot_state_at,entered_at,created_by').eq('customer_id', Number(customer)).eq('kind', 'payment').gte('sold_at', new Date(Date.now() - 14 * 864e5).toISOString()).order('sold_at', { ascending: false }).limit(20))) || [];
        const ids = got.map((r) => r.id);
        let x = [], q = [];
        if (owner && ids.length) {
          x = (await ask(db().from('ar_transfers').select('id,sale_id,status,typed,why,closed_at').in('sale_id', ids))) || [];
          q = (await ask(db().from('ar_robot_reports').select('id,job,ref_id,title,details,options').eq('status', 'open').in('ref_id', [...ids, ...x.map((t) => String(t.id))]))) || [];
        }
        if (mine !== turn) return;
        rows = got; xfers = x; asks = q;
      } catch (e) { if (mine !== turn) return; }   // the net is off, or the server part is not there: what was on the screen stays
      paint(); next();
    }
    // looked at again every five seconds while something moves and the account is on the screen
    function next() {
      clearTimeout(timer); timer = null;
      if (!el() || !shown().some((o) => o.v.moving)) return;
      timer = setTimeout(() => { if (!el()) return; if (document.hidden || busy) return next(); if (queued && queued().length && root.AskerTempSale) root.AskerTempSale.flush(); load(); }, 5000);
    }
    // the same amount for him within the day (a second press, or somebody else took it): asked once more before it goes
    const paidLately = (amount) => all().some((p) => p.sale.status !== 'cancelled' && Date.now() - new Date(p.sale.sold_at).getTime() < 864e5 && Math.abs(Number(p.sale.paid) - amount) < 0.01);
    async function click(b) {
      const card = b.closest('[data-pb]'), a = b.dataset.pbAct, id = card && card.dataset.pb;
      if (!a || !id || busy) return;
      if (a === 'open') { root.AskerApp?.showTab?.('tempsale'); return; }
      if (a === 'undo' && sure !== id) { sure = id; msg = {}; paint(); clearTimeout(sureT); sureT = setTimeout(() => { sure = ''; paint(); }, 5000); return; }
      sure = ''; clearTimeout(sureT);
      busy = id; msg = {}; paint();
      try { await press(a, id, b.dataset.pbId, b.dataset.pbKey); } catch (e) { msg[id] = (e && e.why) || T.fail; }
      busy = '';
      await load();
      root.AskerNotify?.tick?.();
    }
    return { load, html, click, paidLately, stop: () => { turn++; clearTimeout(timer); clearTimeout(sureT); timer = null; } };
  }
  root.AskerPayBox = { ...api, follow, press };
})(typeof window === 'undefined' ? globalThis : window);
