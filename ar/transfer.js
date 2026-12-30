/* «🔁 تحويل بين الخزن» (owner 2026-12-13: «تعملى اوبشن التحويل بين الخزن فى السيستم»): a card on «الحسابات ← الخزن», the owner only.
   He picks the box the money leaves, the box it goes to, writes the amount and presses (asked once more before it goes). The card only SENDS the
   request (ar_transfers, migration 202612131500); his robot on the laptop does the transfer on PharmaFly's own screen («معاملات النقدية ←
   تحويل نقدية بين الحسابات»), saves it, and reports back. Any box to any box. One open request at a time. A stopped one goes on only by his «كمّل». */
(function (root) {
  'use strict';
  const MAX = 500000;
  const DRAWER = 1;   // «درج خزينة النقدية»: a transfer on it is asked about twice (it shows in the day's closing)
  const ERRORS = {
    amount: 'المبلغ مش مظبوط.', account: 'الخزنة دي مش موجودة.', same_box: 'اختار خزنتين مختلفتين.', open: 'فيه طلب تحويل لسه مفتوح.',
    closed: 'الطلب ده اتقفل قبل كده.', running: 'الروبوت بيكتبه دلوقتي: مينفعش يتلغي.', not_stopped: 'الطلب ده مبقاش واقف.', no_request: 'الطلب ده مش موجود.'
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
  // a customer's payment has its own transfer (sale_id, ar/paybox.js): it is followed in his account and never holds this card; done ones show among the last
  const isOpen = (r) => !!r && !r.sale_id && ['requested', 'running', 'stopped'].includes(r.status);
  const isPast = (r) => !!r && ['done', 'cancelled', 'expired'].includes(r.status);
  const canCancel = (r) => !!r && (r.status === 'requested' || r.status === 'stopped' || (r.status === 'running' && !r.typed));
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
  const lineOf = (r) => `<b dir="ltr">${esc(money(r.amount))}</b> <span>ج</span> · <span class="notr">${esc(r.from_name)}</span> ← <span class="notr">${esc(r.to_name)}</span>`;
  const boxOf = (s, id) => (s.boxes || []).find((b) => Number(b.id) === Number(id));
  const chip = (s, kind, b) => {
    const on = Number(kind === 'from' ? s.from : s.to) === Number(b.id);
    const off = s.confirm || (kind === 'to' && Number(s.from) === Number(b.id));
    return `<button type="button" class="chip notr${on ? ' on' : ''}" data-tx-${kind}="${esc(b.id)}"${off ? ' disabled' : ''}>${esc(b.name)}` +
      (kind === 'from' && b.balance != null ? ` <small dir="ltr">${esc(money(b.balance))}</small>` : '') + '</button>';
  };

  // ---------- what the card shows (no page needed: the test reads it) ----------
  function cardHtml(s) {
    const open = (s.rows || []).find(isOpen);
    let h = '<h3>🔁 تحويل بين الخزن</h3>';
    if (s.msg) h += `<p class="status ${s.msgBad ? 'bad' : ''}">${esc(s.msg)}</p>`;
    if (s.rows === null) return h + (s.msg ? '' : '<p class="status">بيجيب…</p>');
    if (open) {
      h += `<p class="dd-line">${lineOf(open)}</p><p class="dd-state${open.status === 'stopped' ? ' dd-bad' : ''}"><span>${esc(STATE_TEXT[open.status])}</span> · <small dir="ltr">${esc(whenText(open.created_at))}</small></p>`;
      if (open.why) h += `<p class="dd-why">${esc(open.why)}</p>`;
      h += '<div class="dd-acts">';
      if (open.status === 'stopped') h += `<button type="button" class="dd-go" data-tx-resume="${esc(open.id)}"${s.busy ? ' disabled' : ''}>كمّل</button>`;
      if (canCancel(open)) {
        h += `<button type="button" class="secondary small" data-tx-cancel="${esc(open.id)}"${s.busy ? ' disabled' : ''}>${s.sure ? 'متأكد؟ الغيه' : 'الغي الطلب'}</button>`;
        if (s.sure && open.typed) h += '<p class="hint">اللي اتسجل في فارمافلاي بيفضل زي ما هو.</p>';
      }
      h += '</div>';
    } else {
      h += '<p class="hint">الروبوت على اللاب بيعمل التحويل في شاشة فارمافلاي ويحفظه لوحده. اختار الخزنة اللي الفلوس بتخرج منها واللي بتروحلها، واكتب المبلغ.</p>';
      h += '<p class="dd-lab">من خزنة (الرصيد جنبها)</p><div class="chips dd-boxes" role="group" aria-label="من خزنة">' + (s.boxes || []).map((b) => chip(s, 'from', b)).join('') + '</div>';
      h += '<p class="dd-lab">إلى خزنة</p><div class="chips dd-boxes" role="group" aria-label="إلى خزنة">' + (s.boxes || []).map((b) => chip(s, 'to', b)).join('') + '</div>';
      h += `<label class="dd-lab" for="txAmount">المبلغ</label><input id="txAmount" class="dd-amount" type="text" inputmode="numeric" autocomplete="off" placeholder="0" value="${esc(s.amount || '')}"${s.confirm ? ' disabled' : ''}>`;
      if (s.confirm) {
        const f = boxOf(s, s.from), t = boxOf(s, s.to);
        const note = s.confirm === 'again' ? '<span>عملت التحويل ده نفسه من أقل من ساعة. تعمل واحد تاني؟</span><br>' : s.confirm === 'drawer' ? '<span>ده تحويل على درج الكاشير، وهيظهر في تقفيل اليوم.</span><br>' : '';
        h += `<div class="dd-confirm"><p>${note}<span>تحويل</span> <b dir="ltr">${esc(money(readAmount(s.amount)))}</b> <span>ج</span> <span>من</span> <span class="notr">${esc(f ? f.name : '')}</span> <span>إلى</span> <span class="notr">${esc(t ? t.name : '')}</span></p>` +
          (s.confirm === 'drawer'
            ? `<button type="button" class="dd-go" data-tx-drawer${s.busy ? ' disabled' : ''}>فاهم، كمّل</button>`
            : `<button type="button" class="dd-go" data-tx-yes${s.busy ? ' disabled' : ''}>${s.confirm === 'again' ? 'أيوه، واحد تاني' : 'أيوه، نفّذ'}</button>`) +
          `<button type="button" class="secondary small" data-tx-no${s.busy ? ' disabled' : ''}>رجوع</button></div>`;
      } else h += `<button type="button" class="dd-go" data-tx-start${s.busy ? ' disabled' : ''}>نفّذ التحويل</button>`;
    }
    const past = (s.rows || []).filter(isPast).slice(0, 3);
    if (past.length) h += '<p class="dd-lab">آخر التحويلات</p><ul class="dd-past">' + past.map((r) => `<li><small dir="ltr">${esc(whenText(r.created_at))}</small> · ${lineOf(r)} · <span>${esc(STATE_TEXT[r.status] || '')}</span></li>`).join('') + '</ul>';
    return h;
  }

  const api = { readAmount, canCancel, cardHtml, whenText, DRAWER, isOpen, isPast };
  root.AskerTransferLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const db = () => root.AskerApp && root.AskerApp.client;
  const ownerHere = () => !(root.AskerStaff && root.AskerStaff.isStaff && root.AskerStaff.isStaff());
  let s = null, seq = 0, timer = null, bound = false;
  const el = () => $('csXfer');
  function draw() {
    const e = el();
    if (!e || !s) return;
    e.innerHTML = cardHtml(s);
    e.classList.remove('hidden');
  }
  function hide() {
    seq++; s = null; clearTimeout(timer); timer = null;
    const e = el();
    if (e) { e.classList.add('hidden'); e.innerHTML = ''; }
  }
  const say = (msg, bad) => { if (s) { s.msg = msg; s.msgBad = !!bad; } };
  async function load(mine) {
    const [rows, boxes] = await Promise.all([
      db().from('ar_transfers').select('id,amount,from_id,from_name,to_id,to_name,status,typed,why,created_at,closed_at,sale_id').order('id', { ascending: false }).limit(30),
      db().from('ar_cash_accounts').select('id,name,balance').order('id')
    ]);
    if (mine !== seq || !s) return;
    if (rows.error) {
      // the server part is not switched on: no card at all
      if (/schema cache|does not exist|Could not find/i.test(String(rows.error.message || rows.error))) { hide(); return; }
      say('مقدرتش أجيب طلبات التحويل.', true); draw(); next(mine); return;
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
      if (document.hidden || $('cashPanel')?.classList.contains('hidden')) { next(mine); return; }
      load(mine).catch(() => next(mine));
    }, 10000);
  }
  async function send(again) {
    const amount = readAmount(s.amount), mine = seq;
    if (!amount || !s.from || !s.to) return;
    s.busy = true; say(''); draw();
    let r;
    try { r = await db().rpc('ar_transfer_request', { p_amount: amount, p_from: Number(s.from), p_to: Number(s.to), p_again: !!again }); }
    catch (e) { r = { error: e }; }
    if (mine !== seq || !s) return;
    s.busy = false;
    if (r.error) { s.confirm = ''; say('مقدرتش أبعت الطلب. جرّب تاني.', true); }
    else if (r.data && r.data.ok) { s.confirm = ''; s.amount = ''; say('اتبعت للروبوت ✓'); }
    else if (r.data && r.data.error === 'same_recent') { s.confirm = 'again'; draw(); return; }
    else { s.confirm = ''; say(ERRORS[r.data && r.data.error] || 'مقدرتش أبعت الطلب. جرّب تاني.', true); }
    draw();
    await load(mine).catch(() => {});
  }
  async function act(id, action) {
    const mine = seq;
    s.busy = true; say(''); draw();
    let r;
    try { r = await db().rpc('ar_transfer_act', { p_id: Number(id), p_action: action }); }
    catch (e) { r = { error: e }; }
    if (mine !== seq || !s) return;
    s.busy = false; s.sure = false;
    if (r.error) say('مقدرتش أبعت الطلب. جرّب تاني.', true);
    else if (!(r.data && r.data.ok)) say(ERRORS[r.data && r.data.error] || 'مقدرتش أبعت الطلب. جرّب تاني.', true);
    draw();
    await load(mine).catch(() => {});
  }
  const remember = () => { try { localStorage.setItem('tx-from', String(s.from || '')); localStorage.setItem('tx-to', String(s.to || '')); } catch (err) {} };
  function bind() {
    const e = el();
    if (!e || bound) return;
    bound = true;
    e.addEventListener('input', (ev) => { if (s && ev.target.id === 'txAmount') s.amount = ev.target.value; });
    e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.id === 'txAmount') { ev.preventDefault(); e.querySelector('[data-tx-start]')?.click(); } });
    e.addEventListener('click', (ev) => {
      if (!s) return;
      const t = ev.target.closest('button');
      if (!t || t.disabled) return;
      if (t.dataset.txFrom) { s.from = Number(t.dataset.txFrom); if (Number(s.to) === s.from) s.to = 0; remember(); draw(); return; }
      if (t.dataset.txTo) { s.to = Number(t.dataset.txTo); remember(); draw(); return; }
      if (t.hasAttribute('data-tx-start')) {
        const amount = readAmount(s.amount), f = boxOf(s, s.from);
        if (!amount) { say('اكتب المبلغ جنيهات صحيحة من غير قروش.', true); draw(); $('txAmount')?.focus(); return; }
        if (!f || !boxOf(s, s.to)) { say('اختار الخزنة اللي بتحوّل منها واللي بتحوّل لها.', true); draw(); return; }
        if (f.balance != null && Number(f.balance) < amount) { say('الرصيد في الخزنة اللي بتحوّل منها أقل من المبلغ.', true); draw(); return; }
        say(''); s.confirm = Number(s.from) === DRAWER || Number(s.to) === DRAWER ? 'drawer' : 'yes'; draw(); return;
      }
      if (t.hasAttribute('data-tx-drawer')) { s.confirm = 'yes'; draw(); return; }
      if (t.hasAttribute('data-tx-no')) { s.confirm = ''; draw(); return; }
      if (t.hasAttribute('data-tx-yes')) { send(s.confirm === 'again'); return; }
      if (t.dataset.txResume) { act(t.dataset.txResume, 'resume'); return; }
      if (t.dataset.txCancel) { if (!s.sure) { s.sure = true; draw(); return; } act(t.dataset.txCancel, 'cancel'); }
    });
  }
  // called by ar/cash.js when the list of boxes is on the screen: the owner only. Called again while it is already on, it changes nothing
  function show() {
    if (s) return;
    if (!ownerHere() || !db() || !el()) return;
    bind();
    let from = 0, to = 0;
    try { from = Number(localStorage.getItem('tx-from')) || 0; to = Number(localStorage.getItem('tx-to')) || 0; } catch (err) {}
    if (from && from === to) to = 0;
    s = { rows: null, boxes: null, from, to, amount: '', confirm: '', sure: false, busy: false, msg: '', msgBad: false };
    const mine = seq;
    load(mine).catch(() => { if (mine === seq) hide(); });
  }
  root.AskerTransfer = { show, hide };
})(typeof window === 'undefined' ? globalThis : window);
