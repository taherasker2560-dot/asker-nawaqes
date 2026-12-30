/* «💸 ادفعله» in a supplier's account (owner 2026-12-30: his «ايوة» to teaching the robot suppliers' payments, «أيوه، ابدأ» on the mockup supplier_payment_2026-12-30, then
   «خد بالك بس عشان متعملش عمليات وهميه»). He writes the amount, picks the box, sees the debt and the box before and after, and his press is the approval: the robot on the laptop
   types it in PharmaFly («سداد مشتريات»), and the server closes it when the payment shows in the pharmacy's data. It is the same order «💸 المدفوعات» keeps (ar_pay_orders,
   ar_pay_order_save / ar_pay_order_act, migration 202612301400). The same supplier + the same amount on the same day is asked about before a second one is recorded.
   An expense or his own withdrawal goes the same road from there (migration 202612302200), in its own words (words()). Nothing here writes to PharmaFly. OWNER only (the database refuses everyone else). view() is also what «المدفوعات» and «اسأل السيستم» show about such an order. */
(function (root) {
  'use strict';
  const need = (name, file) => root[name] || (typeof require === 'function' ? require(file) : null);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  const money = (n) => { const v = Math.abs(num(n)) < 0.005 ? 0 : num(n); return v.toLocaleString('en-US', { maximumFractionDigits: 2 }); };
  const parseAmount = (s) => need('AskerPayLib', './pay.js').parseAmount(s);
  const clock = (iso) => need('AskerPayBoxLib', './paybox.js').clock(iso);
  const T = {
    btn: '💸 ادفعله', amount: 'هتدفع كام؟', box: 'من أنهي خزنة؟', other: 'خزنة تانية…', memo: 'ملاحظة (اختياري)', owe: 'علينا له', after: 'بعد الدفعة', from: 'من',
    go: '🤖 ادفع ونفّذ دلوقتي', later: 'سجّلها وأوافق بعدين', close: 'إلغاء',
    pay: 'دفعة', low: 'المبلغ أكبر من رصيد الخزنة', much: 'المبلغ أكبر من اللي علينا له', needAmount: 'اكتب المبلغ.', needBox: 'اختار الخزنة.', noBoxes: 'مقدرتش أجيب الخزن. جرّب تاني.',
    dup: 'فيه دفعة زيها النهارده', dupOld: 'فيه دفعة زيها يوم', dupAny: 'فيه دفعة زيها', dupSub: 'نفس المورد ونفس المبلغ', dupGo: 'دي دفعة تانية، نفّذها', dupLater: 'دي دفعة تانية، سجّلها', dupNo: 'لأ، الغيها',
    saved: 'اتسجّلت', wait: 'مستنية موافقتك', agreed: 'اتسجّلت ووافقت عليها', enter: 'دخّلها في فارمافلاي', enterSub: 'من «سداد مشتريات»، وهتتقفل هنا لوحدها لما تظهر', late: 'لسه ما ظهرتش في فارمافلاي', lateSub: 'عدّى عليها أكتر من ساعتين',
    asked: 'الروبوت هياخدها في أقل من دقيقة', askedSub: 'لازم اللاب يكون شغال', askedLate: 'الروبوت لسه ما خدهاش', waits: 'الروبوت مستني فارمافلاي يفضى على اللاب', waitsSub: 'هيكتبها لوحده أول ما يفضى', typing: 'الروبوت بيكتبها في فارمافلاي', typingSub: 'من «سداد مشتريات»', xSure: 'داس «حفظ» ومستني تحديث الداتا عشان يتأكد', willSure: 'هيتأكد منها بعد التحديث',
    ready: 'مستنية «حفظ» منك على اللاب', stopped: 'وقف قبل الحفظ', check: 'الدفعة محتاجة مراجعة', robotAgain: 'جرّب تاني', look: 'شوف تاني في الداتا',
    entered: 'دخلت فارمافلاي', sure: 'اتأكد منها في الداتا', sureSub: 'المورد والخزنة والمبلغ مظبوطين', fixed: 'اتصلّحت بدعم من صاحب المنشأة', accepted: 'قفلتها بالدفعة اللي ظهرت', diff: 'فيه فرق', seen: 'اللي ظهر في فارمافلاي:',
    accept: 'هي دي، اقفلها', skip: 'مش هي', undo: 'الغيها', undoSure: 'متأكد؟ الغيها', busy: 'ثانية واحدة…', fail: 'مقدرتش أسجّلها. بص على الدفعات هنا قبل ما تدوس تاني.', failAct: 'مقدرتش أكمّل. جرّب تاني.',
  };
  // an expense and his own withdrawal (owner 2026-12-30: «ابدأ في تعليم الروبوت يدخّل المصروفات ومسحوباتي»): the same steps, typed on «صرف نقدية متنوعة» of PharmaFly
  const MISC = { go: '🤖 سجّل ونفّذ دلوقتي', dup: 'فيه عملية زيها النهارده', dupOld: 'فيه عملية زيها يوم', dupAny: 'فيه عملية زيها', dupGo: 'دي عملية تانية، نفّذها', dupLater: 'دي عملية تانية، سجّلها',
    typingSub: 'من «صرف نقدية متنوعة»', check: 'العملية محتاجة مراجعة' };
  const EXPENSE = { ...T, ...MISC, dupSub: 'نفس نوع المصروف ونفس المبلغ', sureSub: 'النوع والخزنة والمبلغ مظبوطين' };
  const OWNER = { ...T, ...MISC, dupSub: 'مسحوب بنفس المبلغ', sureSub: 'الخزنة والمبلغ مظبوطين' };
  const words = (kind) => (kind === 'expense' ? EXPENSE : kind === 'owner' ? OWNER : T);
  const ERR = { amount: 'المبلغ مش مظبوط.', account: 'الخزنة دي مش موجودة.', party: 'المورد ده مش موجود.', not_waiting: 'الدفعة دي اتوافق عليها أو اتقفلت قبل كده.', closed: 'الدفعة دي اتقفلت قبل كده.', taken: 'الدفعة اللي ظهرت اتقفل بيها أمر تاني.', not_mismatch: 'الدفعة دي مبقاش فيها فرق.', no_order: 'الدفعة دي مش موجودة.',
    running: 'الروبوت بيكتبها دلوقتي.', entered: 'الروبوت سجّلها في فارمافلاي خلاص.', mismatch: 'ظهرت دفعة تانية للمورد ده في الداتا. بص عليها الأول.', by_hand: 'اتوافق عليها إنك تدخّلها بإيدك. الغيها واعمل واحدة جديدة.', same_today: 'فيه دفعة زيها النهارده.' };
  const KEEP = 3 * 36e5, LATE = 2 * 36e5, SLOW = 6e5;   // a finished one stays in sight three hours; one he types himself is late after two (as in «المدفوعات»); ten minutes with no laptop is said

  // ---------- the boxes: the usual ones as buttons, the rest behind «خزنة تانية…» ----------
  const USUAL = [1, 4, 3, 11, 7];
  // the short name only while PharmaFly still calls that box so
  const SHORT = { 1: ['درج', '💵 الدرج'], 3: ['فودافون', '📱 فودافون'], 11: ['انست', '🏦 انستا'] };
  const boxName = (a) => { const s = a && SHORT[a.id]; return !a ? '' : s && String(a.name || '').includes(s[0]) ? s[1] : String(a.name || '#' + a.id); };
  const boxPlain = (a) => boxName(a).replace(/^[^\p{L}\p{N}#]+/u, '');
  function splitBoxes(accounts) {
    const all = accounts || [], main = USUAL.map((id) => all.find((a) => Number(a.id) === id)).filter(Boolean);
    return { main, rest: all.filter((a) => !main.includes(a)) };
  }
  // PharmaFly's times are the pharmacy's own clock with no zone
  function pfClock(at) {
    const m = /T(\d{2}):(\d{2})/.exec(String(at || '').replace(' ', 'T'));
    return m ? `${Number(m[1]) % 12 || 12}:${m[2]} ${Number(m[1]) >= 12 ? 'م' : 'ص'}` : '';
  }
  // when the same one was paid: «2:05 م» today, «28/12 2:05 م» on an earlier day (an order written down before and paid by hand since)
  function sameAt(at, now) {
    const d = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(at || '')), c = pfClock(at);
    if (!d || !c) return c;
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now == null ? new Date() : new Date(now));
    return d[0] === today ? c : `${Number(d[3])}/${Number(d[2])} ${c}`;
  }
  const dupWord = (when, kind) => (/\//.test(when || '') ? words(kind).dupOld : words(kind).dup);
  // ---------- one order in words → { lines: [{ s: 'ok' | 'wait' | 'bad', t, sub }], acts: [{ a, t, main }], open, moving (the robot has it now), final, at } ----------
  function view(o, now, { sure, dup, nameOf } = {}) {
    const T = words(o.kind);
    const lines = [], acts = [], line = (s, t, sub, notr) => lines.push({ s, t, sub: sub || '', notr: !!notr });
    const undo = () => acts.push({ a: 'cancel', t: sure ? T.undoSure : T.undo });
    const twice = (at) => { line('bad', at ? dupWord(at, o.kind) : o.robot_why ? T.dupAny : T.dup, at ? T.dupSub : o.robot_why || T.dupSub, !at && !!o.robot_why); lines[lines.length - 1].at = at || ''; acts.push({ a: 'robot_again', t: T.dupGo, main: true }, { a: 'cancel', t: sure ? T.undoSure : T.dupNo }); };
    if (o.status === 'waiting') {
      line('ok', T.saved);
      if (dup != null) { twice(dup); return { lines, acts, open: true }; }
      line('wait', T.wait); acts.push({ a: 'robot', t: T.go, main: true }); undo(); return { lines, acts, open: true };
    }
    if (o.status === 'approved') {
      const old = now - new Date(o.robot_at || o.approved_at || o.created_at).getTime();
      line('ok', T.agreed);
      if (!o.robot) { if (old > LATE) line('bad', T.late, T.lateSub); else line('wait', T.enter, T.enterSub); undo(); return { lines, acts, open: true }; }
      if (o.robot === 'asked') { if (old > SLOW) line('wait', T.askedLate, T.askedSub); else line('wait', T.asked, T.askedSub); undo(); return { lines, acts, open: true, moving: true }; }
      if (o.robot === 'running') {
        // «حفظ» was pressed and the robot did not read the answer: it waits for the pharmacy's copy, it never presses again by itself
        if (o.robot_typed && now - new Date(o.updated_at || o.robot_at).getTime() > 12e4) line('wait', T.xSure); else if (o.robot_code === 'busy' && !o.robot_typed) line('wait', T.waits, T.waitsSub); else line('wait', T.typing, T.typingSub);
        if (!o.robot_typed) undo();
        return { lines, acts, open: true, moving: true };
      }
      if (o.robot === 'saved') { line('ok', T.entered, clock(o.robot_saved_at)); line('wait', T.willSure); return { lines, acts, open: true }; }
      if (o.robot_code === 'same' || dup != null) { twice(dup); return { lines, acts, open: true, stopped: true }; }
      line(o.robot_code === 'ready' ? 'wait' : 'bad', o.robot_code === 'ready' ? T.ready : o.robot_typed ? T.check : T.stopped, o.robot_why, true);
      if (o.robot_code !== 'ready') acts.push({ a: 'robot', t: o.robot_typed ? T.look : T.robotAgain, main: true });
      undo(); return { lines, acts, open: true, stopped: true };
    }
    const m = o.move || {}, seen = () => `${money(-num(m.amount))} ج · ${nameOf ? nameOf(m.account_id) : m.account_id} · ${pfClock(m.at)}`;
    if (o.status === 'mismatch') {
      line('ok', T.agreed); line('bad', T.diff, seen(), true);
      acts.push({ a: 'accept', t: T.accept, main: true }, { a: 'skip', t: T.skip }); undo();
      return { lines, acts, open: true };
    }
    if (o.status === 'matched') {
      line('ok', T.entered, pfClock(m.at));
      if (num(m.fix) > 0) line('ok', T.fixed);
      else if (Math.abs(-num(m.amount) - num(o.amount)) < 0.005 && String(m.account_id) === String(o.account_id)) line('ok', T.sure, T.sureSub);
      else line('ok', T.accepted, seen(), true);
      return { lines, acts, final: true, at: o.closed_at || o.created_at };
    }
    return { lines, acts, gone: true };
  }
  const shown = (o, now) => o.status !== 'cancelled' && (o.status !== 'matched' || now - new Date(o.closed_at || o.created_at).getTime() < KEEP);
  const MARK = { ok: '✓', wait: '…', bad: '!' };
  const head = (amount, name, at) => `<div class="pb-head"><b><span>${T.pay}</span> <span dir="ltr">${esc(money(amount))}</span> <span>ج</span> · <span>${T.from}</span> <span class="notr">${esc(name)}</span></b><small>${esc(at)}</small></div>`;
  const lineHtml = (l) => `<div class="pb-line ${l.s}"><i aria-hidden="true">${MARK[l.s]}</i><div><b>${l.at ? `<span>${esc(l.t)}</span> <span>${esc(l.at)}</span>` : esc(l.t)}</b>${l.sub ? `<small${l.notr ? ' class="notr" dir="auto"' : ''}>${esc(l.sub)}</small>` : ''}</div></div>`;
  function cardHtml(o, now, { sure, dup, busy, msg, nameOf } = {}) {
    const v = view(o, now, { sure, dup, nameOf });
    if (v.gone) return '';
    return `<div class="pb-card" data-vp-order="${esc(o.id)}">` + head(o.amount, nameOf ? nameOf(o.account_id) : o.account_name, clock(o.created_at)) + v.lines.map(lineHtml).join('') +
      (o.memo ? `<small class="notr">${esc(o.memo)}</small>` : '') +
      v.acts.map((a) => `<button type="button" class="${a.main ? 'pb-go' : 'pb-no'}" data-vp-act="${a.a}"${busy ? ' disabled' : ''}>${esc(a.t)}</button>`).join('') +
      (busy ? `<p class="pb-msg">${T.busy}</p>` : msg ? `<p class="pb-msg bad">${esc(msg)}</p>` : '') + '</div>';
  }
  // the debt and the box, before and after
  function afterHtml(balance, box, amount) {
    if (!Number.isFinite(amount) || amount <= 0) return '';
    const pair = (a) => `<b dir="ltr">${esc(money(a))}</b> ←`;
    let h = `<p><span>${T.owe}</span> ${pair(balance)} <span>${T.after}</span> <b dir="ltr">${esc(money(num(balance) - amount))}</b></p>`;
    if (box) h += `<p><span class="notr">${esc(boxPlain(box))}</span> ${pair(box.balance)} <b dir="ltr">${esc(money(num(box.balance) - amount))}</b></p>`;
    if (box && num(box.balance) < amount) h += `<p class="vp-warn">${T.low}</p>`;
    if (num(balance) < amount) h += `<p class="vp-warn">${T.much}</p>`;
    return h;
  }
  const api = { T, ERR, words, USUAL, COLS: 'id,kind,vendor_id,account_id,account_name,amount,memo,status,created_at,approved_at,closed_at,updated_at,move,robot,robot_at,robot_typed,robot_code,robot_why,robot_saved_at', boxName, boxPlain, splitBoxes, pfClock, sameAt, dupWord, view, shown, cardHtml, afterHtml, money, KEEP, LATE, SLOW };
  root.AskerVendorPayLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the place: right under the supplier's balance ----------
  const $ = (id) => document.getElementById(id);
  const db = () => root.AskerApp && root.AskerApp.client;
  const ownerHere = () => !(root.AskerStaff && root.AskerStaff.isStaff && root.AskerStaff.isStaff());
  let s = null;        // the supplier on the screen: { v, onPaid, accounts, orders, form, sure, dup: { an order: the time of the same one }, busy, msg, timer }
  const nameOf = (id) => { const a = ((s && s.accounts) || []).find((x) => String(x.id) === String(id)); if (a) return boxPlain(a); const o = ((s && s.orders) || []).find((x) => String(x.account_id) === String(id)); return (o && o.account_name) || '#' + id; };
  const boxOf = (id) => ((s && s.accounts) || []).find((a) => String(a.id) === String(id));
  const ask = async (p) => { const r = await p; if (r.error) throw r.error; return r.data || []; };

  function formHtml() {
    const f = s.form;
    if (!f) return `<button type="button" class="cu-paybtn" data-vp-open>${T.btn}</button>`;
    if (f.dup) return '<div class="pb-card">' + head(parseAmount(f.amount), nameOf(f.box), '') + `<div class="pb-line bad"><i aria-hidden="true">!</i><div><b><span>${dupWord(f.dup)}</span> <span>${esc(f.dup)}</span></b><small>${T.dupSub}</small></div></div>` +
      `<button type="button" class="pb-go" data-vp-again${f.busy ? ' disabled' : ''}>${f.approve ? T.dupGo : T.dupLater}</button><button type="button" class="pb-no" data-vp-close${f.busy ? ' disabled' : ''}>${T.dupNo}</button></div>`;
    const { main, rest } = splitBoxes(s.accounts), other = rest.some((a) => String(a.id) === String(f.box));
    const chip = (a) => `<button type="button" class="pb-chip notr${String(a.id) === String(f.box) ? ' on' : ''}" data-vp-box="${esc(a.id)}" aria-pressed="${String(a.id) === String(f.box)}">${esc(boxName(a))}</button>`;
    return `<div class="cu-paybox vp-box"><label class="cu-paylbl" for="vpAmount">${T.amount}</label><input id="vpAmount" inputmode="decimal" autocomplete="off" dir="ltr" value="${esc(f.amount)}" />` +
      `<span class="cu-paylbl">${T.box}</span>` + (s.accounts && s.accounts.length ? `<div class="pb-chips vp-chips" role="group" aria-label="${T.box}">${main.map(chip).join('')}` +
        (rest.length ? `<select id="vpOther" class="${other ? 'on' : ''}" aria-label="${T.other}"><option value="">${T.other}</option>${rest.map((a) => `<option class="notr" value="${esc(a.id)}"${String(a.id) === String(f.box) ? ' selected' : ''}>${esc(boxName(a))}</option>`).join('')}</select>` : '') + '</div>'
        : `<p class="pb-msg">${s.accounts ? T.noBoxes : T.busy}</p>`) +
      `<div id="vpAfter" class="cu-payafter${f.after ? '' : ' hidden'}">${f.after || ''}</div><input id="vpMemo" maxlength="200" autocomplete="off" placeholder="${T.memo}" aria-label="${T.memo}" value="${esc(f.memo)}" />` +
      `<button type="button" class="pb-go" data-vp-save="1"${f.busy ? ' disabled' : ''}>${T.go}</button><div class="vp-two"><button type="button" class="pb-no" data-vp-save=""${f.busy ? ' disabled' : ''}>${T.later}</button><button type="button" class="pb-no" data-vp-close${f.busy ? ' disabled' : ''}>${T.close}</button></div>` +
      (f.busy ? `<p class="pb-msg">${T.busy}</p>` : f.msg ? `<p class="pb-msg bad">${esc(f.msg)}</p>` : '') + '</div>';
  }
  const setAfter = () => { const f = s.form; if (f) f.after = afterHtml(s.v.balance, boxOf(f.box), parseAmount(f.amount)); };
  function drawForm() { const el = $('vpForm'); if (!el || !s) return; setAfter(); el.innerHTML = formHtml(); }
  function drawCards() {
    const el = $('vpCards'); if (!el || !s) return;
    const now = Date.now();
    el.innerHTML = (s.orders || []).filter((o) => shown(o, now)).slice(0, 6).map((o) => cardHtml(o, now, { sure: s.sure === String(o.id), dup: s.dup[o.id], busy: s.busy === String(o.id), msg: s.msg[o.id], nameOf })).join('');
  }
  async function loadOrders(me) {
    const from = new Date(Date.now() - 60 * 864e5).toISOString();
    const got = await ask(db().from('ar_pay_orders').select(api.COLS).eq('kind', 'vendor').eq('vendor_id', Number(me.v.id)).gte('created_at', from).order('created_at', { ascending: false }).limit(50));
    if (s !== me) return;
    const was = me.orders; me.orders = got; drawCards();
    // one that has just shown in the pharmacy's data: the balance and the movement under it are read again
    if (was && got.some((o) => o.status === 'matched' && was.some((w) => String(w.id) === String(o.id) && w.status !== 'matched')) && me.onPaid) me.onPaid();
    next(me);
  }
  // looked at again every five seconds while the robot has one, every minute while one waits for the pharmacy's data (it comes every ten)
  function next(me) {
    clearTimeout(me.timer);
    const now = Date.now(), views = (me.orders || []).map((o) => view(o, now));
    if (s !== me || !views.some((v) => v.open)) return;
    me.timer = setTimeout(() => { if (s !== me) return; if (document.hidden || me.busy) return next(me); loadOrders(me).catch(() => next(me)); }, views.some((v) => v.moving) ? 5000 : 60000);
  }
  function show(v, onPaid) {
    hide();
    const el = $('veStPay');
    if (!el || !v || !ownerHere() || !db()) return;
    s = { v, onPaid, accounts: null, orders: null, form: null, sure: '', dup: {}, busy: '', msg: {}, timer: null };
    const me = s;
    el.innerHTML = '<div id="vpForm"></div><div id="vpCards"></div>'; el.classList.remove('hidden');
    drawForm();
    loadOrders(me).catch(() => {});
    ask(db().from('ar_cash_accounts').select('id,name,balance').order('id')).then((a) => { me.accounts = a.slice().sort((x, y) => num(x.id) - num(y.id)); }, () => { me.accounts = []; }).then(() => { if (s === me) { drawCards(); if (me.form && !me.form.dup) keepTyping(drawForm); } });
  }
  function hide() { if (s) { clearTimeout(s.timer); clearTimeout(s.sureT); } s = null; const el = $('veStPay'); if (el) { el.innerHTML = ''; el.classList.add('hidden'); } }
  // the supplier was read again (his new balance)
  function update(v) { if (!s || !v || String(v.id) !== String(s.v.id)) return; s.v = v; if (s.form && !s.form.dup) { setAfter(); paintAfter(); } }
  function paintAfter() { const a = $('vpAfter'); if (a) { a.innerHTML = s.form.after || ''; a.classList.toggle('hidden', !s.form.after); } }
  // a redraw that comes by itself leaves the cursor where he is typing
  function keepTyping(fn) {
    const a = document.activeElement, id = a && (a.id === 'vpAmount' || a.id === 'vpMemo') ? a.id : '', at = id ? a.selectionStart : 0;
    fn();
    const n = id && $(id); if (n) { n.focus(); try { n.setSelectionRange(at, at); } catch (e) { /* not a text box */ } }
  }
  async function save(approve, again) {
    const me = s, f = me && me.form;
    if (!f || f.busy) return;
    const amount = parseAmount(f.amount);
    f.msg = !Number.isFinite(amount) || amount <= 0 ? T.needAmount : !boxOf(f.box) ? T.needBox : '';
    if (f.msg) { drawForm(); return; }
    f.busy = true; f.approve = approve; drawForm();
    let msg = '';
    try {
      // the server looks at the same moment for the same payment today (recorded here, or in PharmaFly already) and answers with its time
      const r = await db().rpc('ar_pay_order_save', { p_id: null, p_kind: 'vendor', p_account: Number(f.box), p_party: Number(me.v.id), p_amount: amount, p_memo: f.memo.trim() || null, p_approve: !!approve, p_robot: !!approve, p_again: !!again });
      if (r.error) throw r.error;
      if (r.data && r.data.error === 'same_today') { f.busy = false; f.dup = sameAt(r.data.at) || ' '; if (s === me) drawForm(); return; }
      if (!r.data || !r.data.ok) msg = ERR[r.data && r.data.error] || T.fail;
    } catch (e) { msg = T.fail; }
    f.busy = false;
    if (msg) { f.dup = null; f.msg = msg; } else me.form = null;
    if (s !== me) return;
    drawForm();
    await loadOrders(me).catch(() => {});
    root.AskerNotify?.tick?.();
  }
  async function act(id, a) {
    const me = s;
    if (!me || me.busy) return;
    clearTimeout(me.sureT);
    if (a === 'cancel' && me.sure !== id) { me.sure = id; drawCards(); me.sureT = setTimeout(() => { me.sure = ''; if (s === me) drawCards(); }, 5000); return; }
    me.sure = ''; me.busy = id; me.msg = {}; drawCards();
    try { const r = await db().rpc('ar_pay_order_act', { p_id: Number(id), p_action: a }); if (r.error) throw r.error; const d = r.data || {}; delete me.dup[id]; if (d.error === 'same_today') me.dup[id] = sameAt(d.at); else if (!d.ok) me.msg[id] = ERR[d.error] || T.failAct; } catch (e) { me.msg[id] = T.failAct; }
    me.busy = '';
    if (s !== me) return;
    await loadOrders(me).catch(() => drawCards());
    root.AskerNotify?.tick?.();
  }
  function bind() {
    const el = $('veStPay'); if (!el) return;
    el.addEventListener('click', (e) => {
      if (!s) return;
      const q = (sel) => e.target.closest(sel), f = s.form;
      if (q('[data-vp-open]')) { s.form = { amount: '', box: '', memo: '', msg: '', dup: null, busy: false }; drawForm(); $('vpAmount')?.focus(); return; }
      if (q('[data-vp-close]')) { s.form = null; drawForm(); return; }
      const b = q('[data-vp-box]'); if (b && f) { f.box = b.dataset.vpBox; f.msg = ''; drawForm(); return; }
      if (q('[data-vp-again]') && f) { save(f.approve, true); return; }
      const g = q('[data-vp-save]'); if (g) { save(!!g.dataset.vpSave, false); return; }
      const a = q('[data-vp-act]'); if (a) act(a.closest('[data-vp-order]').dataset.vpOrder, a.dataset.vpAct);
    });
    el.addEventListener('input', (e) => { const f = s && s.form; if (!f) return; if (e.target.id === 'vpAmount') { f.amount = e.target.value; setAfter(); paintAfter(); } else if (e.target.id === 'vpMemo') f.memo = e.target.value; });
    el.addEventListener('change', (e) => { if (e.target.id === 'vpOther' && s && s.form) { s.form.box = e.target.value; s.form.msg = ''; drawForm(); } });
  }
  root.AskerVendorPay = { show, hide, update };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();
})(typeof window === 'undefined' ? globalThis : window);
