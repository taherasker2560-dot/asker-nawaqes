/* «⬇ تنزيل من الحساب» (owner 2026-12-05: «تجهز لي في حسابه لما اخش على حسابه من هنا مكان لما اكتب فيه المبلغ واختار الخزنة … تقوم جاي منفذ نفس
   العملية دي», «انت هتعلم الروبوت بتاعي ان انا لما ادوس على الزرار يعمل العملية دي كلها كاملة»): a card on the Pharma Mall statement, the owner only.
   He writes the amount, picks the box and presses (asked once more before it goes). The card only SENDS the request (ar_drawdowns, migration
   202612051300); his robot on the laptop does the three steps in PharmaFly's own screens and reports each one back:
   the purchase by value on Pharma Mall, the cash sale of the same, the transfer from the cash drawer to the box he picked.
   One open request at a time. A stopped one goes on only by his «كمّل». */
(function (root) {
  'use strict';
  const VENDOR = 2274;   // «فارما مول» (PMM), the account the drawdown is on
  const MAX = 500000;
  const DEFAULT_BOX = 4; // «احتياطى»
  const STEPS = [['purchase', 'فاتورة على فارما مول'], ['sale', 'البيعة النقدي'], ['transfer', 'التحويل من الدرج للخزنة']];
  const ERRORS = {
    amount: 'المبلغ مش مظبوط.', account: 'الخزنة دي مش موجودة.', open: 'فيه طلب تنزيل لسه مفتوح.', closed: 'الطلب ده اتقفل قبل كده.',
    running: 'الروبوت بيكتبه دلوقتي: مينفعش يتلغي.', not_stopped: 'الطلب ده مبقاش واقف.', no_request: 'الطلب ده مش موجود.'
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const money = (n) => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
  // what he typed → whole pounds, or null (Arabic and Persian digits too)
  function readAmount(text) {
    const t = String(text ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[,٬\s]/g, '');
    if (!/^[0-9]{1,7}$/.test(t)) return null;
    const n = Number(t);
    return n >= 1 && n <= MAX ? n : null;
  }
  const isOpen = (r) => !!r && ['requested', 'running', 'stopped'].includes(r.status);
  const stepState = (r, k) => (r && r.steps && r.steps[k] && r.steps[k].state) || '';
  const canCancel = (r) => !!r && (r.status === 'requested' || r.status === 'stopped' || (r.status === 'running' && !Object.keys(r.steps || {}).length));
  function whenText(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const p = {};
    for (const x of new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(d)) p[x.type] = x.value;
    return `${Number(p.day)}/${Number(p.month)} ${Number(p.hour)}:${p.minute} ${/p/i.test(p.dayPeriod || '') ? 'م' : 'ص'}`;
  }
  const STATE_TEXT = {
    requested: 'مستني اللاب (لازم يكون شغال وفارمافلاي مفتوح)', running: 'الروبوت شغال عليه', stopped: 'وقف',
    done: 'خلص ✓', cancelled: 'اتلغى', expired: 'عدّى وقته من غير ما يتنفذ'
  };
  const lineOf = (r) => `<b dir="ltr">${esc(money(r.amount))}</b> <span>ج</span> ← <span class="notr">${esc(r.account_name)}</span>`;

  // ---------- what the card shows (no page needed: the test reads it) ----------
  function cardHtml(s) {
    const open = (s.rows || []).find(isOpen);
    let h = '<h3>⬇ تنزيل من الحساب</h3>';
    if (s.msg) h += `<p class="status ${s.msgBad ? 'bad' : ''}">${esc(s.msg)}</p>`;
    if (s.rows === null) return h + (s.msg ? '' : '<p class="status">بيجيب…</p>');
    if (open) {
      h += `<p class="dd-line">${lineOf(open)}</p><p class="dd-state${open.status === 'stopped' ? ' dd-bad' : ''}"><span>${esc(STATE_TEXT[open.status])}</span> · <small dir="ltr">${esc(whenText(open.created_at))}</small></p>`;
      if (open.why) h += `<p class="dd-why">${esc(open.why)}</p>`;
      h += '<ol class="dd-steps">' + STEPS.map(([k, label]) => {
        const st = stepState(open, k);
        const mark = st === 'done' ? '✓' : st === 'stopped' ? '✗' : st === 'typing' ? '⏳' : '•';
        const doc = open.steps && open.steps[k] && open.steps[k].doc;
        return `<li class="${st === 'done' ? 'dd-ok' : st === 'stopped' ? 'dd-bad' : ''}"><span class="dd-mark">${mark}</span> <span>${esc(label)}</span>${doc ? ` <small dir="ltr">${esc(doc)}</small>` : ''}</li>`;
      }).join('') + '</ol>';
      h += '<div class="dd-acts">';
      if (open.status === 'stopped') h += `<button type="button" class="dd-go" data-dd-resume="${esc(open.id)}"${s.busy ? ' disabled' : ''}>كمّل</button>`;
      if (canCancel(open)) {
        h += `<button type="button" class="secondary small" data-dd-cancel="${esc(open.id)}"${s.busy ? ' disabled' : ''}>${s.sure ? 'متأكد؟ الغيه' : 'الغي الطلب'}</button>`;
        if (s.sure && Object.keys(open.steps || {}).length) h += '<p class="hint">اللي اتسجل في فارمافلاي بيفضل زي ما هو.</p>';
      }
      h += '</div>';
    } else {
      h += '<p class="hint">الروبوت على اللاب بيعمل التلات خطوات في فارمافلاي: فاتورة على فارما مول، وبيعة نقدي بنفس المبلغ، وتحويل من درج النقدية للخزنة اللي تختارها.</p>';
      h += `<label class="dd-lab" for="ddAmount">المبلغ</label><input id="ddAmount" class="dd-amount" type="text" inputmode="numeric" autocomplete="off" placeholder="0" value="${esc(s.amount || '')}"${s.confirm ? ' readonly' : ''} />`;
      h += '<p class="dd-lab">في الآخر يتحوّل من الدرج لخزنة</p><div class="chips dd-boxes" role="group" aria-label="الخزنة">' +
        (s.boxes || []).map((b) => `<button type="button" class="chip notr${Number(b.id) === Number(s.box) ? ' on' : ''}" data-dd-box="${esc(b.id)}"${s.confirm ? ' disabled' : ''}>${esc(b.name)}</button>`).join('') + '</div>';
      if (s.confirm) {
        const b = (s.boxes || []).find((x) => Number(x.id) === Number(s.box));
        h += `<div class="dd-confirm"><p>${s.confirm === 'again' ? '<span>عملت تنزيل بنفس المبلغ ده النهارده. تعمل واحد تاني؟</span><br>' : ''}<span>تنزيل</span> <b dir="ltr">${esc(money(readAmount(s.amount)))}</b> <span>ج، وتحويلهم من الدرج لخزنة</span> <b class="notr">${esc(b ? b.name : '')}</b></p>` +
          `<button type="button" class="dd-go" data-dd-yes${s.busy ? ' disabled' : ''}>${s.confirm === 'again' ? 'أيوه، واحد تاني' : 'أيوه، نفّذ'}</button><button type="button" class="secondary small" data-dd-no>لا</button></div>`;
      } else h += `<button type="button" class="dd-go" data-dd-start${s.busy ? ' disabled' : ''}>نفّذ التنزيل</button>`;
    }
    const past = (s.rows || []).filter((r) => !isOpen(r)).slice(0, 3);
    if (past.length) h += '<p class="dd-lab">آخر التنزيلات</p><ul class="dd-past">' + past.map((r) => `<li><small dir="ltr">${esc(whenText(r.created_at))}</small> · ${lineOf(r)} · <span>${esc(STATE_TEXT[r.status] || r.status)}</span></li>`).join('') + '</ul>';
    return h;
  }

  const api = { VENDOR, readAmount, canCancel, cardHtml, whenText };
  root.AskerDrawdownLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const db = () => root.AskerApp && root.AskerApp.client;
  const ownerHere = () => !(root.AskerStaff && root.AskerStaff.isStaff && root.AskerStaff.isStaff());
  let s = null, seq = 0, timer = null, bound = false;
  const box = () => $('veDraw');
  function draw() {
    const el = box();
    if (!el || !s) return;
    el.innerHTML = cardHtml(s);
    el.classList.remove('hidden');
  }
  function hide() {
    seq++; s = null; clearTimeout(timer); timer = null;
    const el = box();
    if (el) { el.classList.add('hidden'); el.innerHTML = ''; }
  }
  const say = (msg, bad) => { if (s) { s.msg = msg; s.msgBad = !!bad; } };
  async function load(mine) {
    const [rows, boxes] = await Promise.all([
      db().from('ar_drawdowns').select('id,amount,account_id,account_name,status,steps,why,created_at,closed_at').order('id', { ascending: false }).limit(5),
      s.boxes ? Promise.resolve({ data: s.boxes }) : db().from('ar_cash_accounts').select('id,name').neq('id', 1).order('id')
    ]);
    if (mine !== seq || !s) return;
    if (rows.error) {
      // the server part is not switched on: no card at all
      if (/schema cache|does not exist|Could not find/i.test(String(rows.error.message || rows.error))) { hide(); return; }
      say('مقدرتش أجيب طلبات التنزيل.', true); draw(); next(mine); return;
    }
    s.rows = rows.data || [];
    if (!boxes.error && (boxes.data || []).length) s.boxes = boxes.data;
    draw();
    next(mine);
  }
  // an open request is watched while the card is on the screen
  function next(mine) {
    clearTimeout(timer); timer = null;
    if (mine !== seq || !s || !(s.rows || []).some(isOpen)) return;
    timer = setTimeout(() => {
      if (mine !== seq || !s) return;
      if (document.hidden || $('vendorsPanel')?.classList.contains('hidden')) { next(mine); return; }
      load(mine).catch(() => next(mine));
    }, 10000);
  }
  async function send(again) {
    const amount = readAmount(s.amount), mine = seq;
    if (!amount || !s.box) return;
    s.busy = true; say(''); draw();
    let r;
    try { r = await db().rpc('ar_drawdown_request', { p_amount: amount, p_account: Number(s.box), p_again: !!again }); }
    catch (e) { r = { error: e }; }
    if (mine !== seq || !s) return;
    s.busy = false;
    if (r.error) { s.confirm = ''; say('مقدرتش أبعت الطلب. جرّب تاني.', true); }
    else if (r.data && r.data.ok) { s.confirm = ''; s.amount = ''; say('اتبعت للروبوت ✓'); }
    else if (r.data && r.data.error === 'same_today') { s.confirm = 'again'; draw(); return; }
    else { s.confirm = ''; say(ERRORS[r.data && r.data.error] || 'مقدرتش أبعت الطلب. جرّب تاني.', true); }
    draw();
    await load(mine).catch(() => {});
  }
  async function act(id, action) {
    const mine = seq;
    s.busy = true; say(''); draw();
    let r;
    try { r = await db().rpc('ar_drawdown_act', { p_id: Number(id), p_action: action }); }
    catch (e) { r = { error: e }; }
    if (mine !== seq || !s) return;
    s.busy = false; s.sure = false;
    if (r.error) say('مقدرتش أبعت الطلب. جرّب تاني.', true);
    else if (!(r.data && r.data.ok)) say(ERRORS[r.data && r.data.error] || 'مقدرتش أبعت الطلب. جرّب تاني.', true);
    draw();
    await load(mine).catch(() => {});
  }
  function bind() {
    const el = box();
    if (!el || bound) return;
    bound = true;
    el.addEventListener('input', (e) => { if (s && e.target.id === 'ddAmount') s.amount = e.target.value; });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'ddAmount') { e.preventDefault(); el.querySelector('[data-dd-start]')?.click(); } });
    el.addEventListener('click', (e) => {
      if (!s) return;
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.dataset.ddBox) { s.box = Number(t.dataset.ddBox); try { localStorage.setItem('dd-box', String(s.box)); } catch (err) {} draw(); return; }
      if (t.hasAttribute('data-dd-start')) {
        if (!readAmount(s.amount)) { say('اكتب المبلغ جنيهات صحيحة من غير قروش.', true); draw(); $('ddAmount')?.focus(); return; }
        if (!(s.boxes || []).some((b) => Number(b.id) === Number(s.box))) { say('اختار الخزنة.', true); draw(); return; }
        say(''); s.confirm = 'yes'; draw(); return;
      }
      if (t.hasAttribute('data-dd-no')) { s.confirm = ''; draw(); return; }
      if (t.hasAttribute('data-dd-yes')) { send(s.confirm === 'again'); return; }
      if (t.dataset.ddResume) { act(t.dataset.ddResume, 'resume'); return; }
      if (t.dataset.ddCancel) { if (!s.sure) { s.sure = true; draw(); return; } act(t.dataset.ddCancel, 'cancel'); }
    });
  }
  // called by ar/vendors.js when a statement opens: only the Pharma Mall account, only the owner
  function show(v) {
    hide();
    if (!v || Number(v.id) !== VENDOR || !ownerHere() || !db() || !box()) return;
    bind();
    let last = DEFAULT_BOX;
    try { last = Number(localStorage.getItem('dd-box')) || DEFAULT_BOX; } catch (e) {}
    s = { rows: null, boxes: null, box: last, amount: '', confirm: '', sure: false, busy: false, msg: '', msgBad: false };
    const mine = seq;
    load(mine).catch(() => { if (mine === seq) hide(); });
  }
  root.AskerDrawdown = { show, hide };
})(typeof window === 'undefined' ? globalThis : window);
