/* «تصحيح حركة الخزنة» (owner 2026-12-30: «السيستم بتاعنا بيفهم المفروض انما فارما فلاى مبيفهمش عاوزين نعدلها هنا و نعمل اساس ليها كمان عشان لو اتعملت
   تانى»; mockups cash_fix_2026-12-30 + cash_fix_wide_2026-12-30, «أيوه، ابنيه»). PharmaFly cannot take back a wrong withdrawal or expense: the money returns
   to the box as «دعم من صاحب المنشأة» (op 50), and the first amount keeps showing. Here:
   1) «المدفوعات» (ar/pay.js) asks about each one that looks like a correction: a «دعم» with no note, in the same box, within 10 minutes (ar_cash_fix_asks).
      «أيوه، تصحيح» / «لأ، فلوس تانية» (ar_cash_fix_set). Nothing is taken off without his yes, and every answer can be undone.
   2) «الخزن» (ar/cash.js): a «دعم» that was not caught is tied by hand to the move it corrects: «دي تصحيح لحركة…».
   3) what is counted is the net, on the day of the first move: «المدفوعات», «الربح والهامش» (both from the view ar_cash_spend), and the day file
      (Hub\day\BUILD_DAY.ps1) for «اليوم», «تقفيل اليوم» and «فلوسك». The boxes' balances and their statements never change; nothing is written to PharmaFly.
   OWNER only (the database refuses everyone else). Migration 202612301700. */
(function (root) {
  'use strict';

  // ---------- pure helpers (also used by tests/cashfix.cjs) ----------
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  const r2 = (x) => Math.round((num(x) + Number.EPSILON) * 100) / 100;
  function money(n) {
    const v = Math.abs(num(n)) < 0.005 ? 0 : num(n);
    return v.toLocaleString('en-US', { minimumFractionDigits: Math.abs(v % 1) > 0.005 ? 2 : 0, maximumFractionDigits: 2 });
  }
  // PharmaFly's local time as text: «9:14 م», «10/12 · 9:14 م»
  const parts = (at) => /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(at || ''));
  const clock = (at) => { const m = parts(at); if (!m) return ''; const h = Number(m[4]); return `${h % 12 || 12}:${m[5]} ${h < 12 ? 'ص' : 'م'}`; };
  const when = (at) => { const m = parts(at); return m ? `${m[3]}/${m[2]} · ${clock(at)}` : ''; };
  // how long after the move the money came back, on the clock: «في نفس الدقيقة», «بعدها بدقيقة», «بعدها بـ 3 دقايق»; and in how many parts
  function gap(out, ins) {
    const min = (at) => { const m = parts(at); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 6e4 : NaN; };
    const n = ins && ins.length ? min(ins[0].at) - min(out.at) : NaN;
    if (!Number.isFinite(n) || n < 0) return '';
    return n < 1 ? 'في نفس الدقيقة' : n === 1 ? 'بعدها بدقيقة' : n === 2 ? 'بعدها بدقيقتين' : n <= 10 ? `بعدها بـ ${n} دقايق` : `بعدها بـ ${n} دقيقة`;
  }
  const times = (ins) => { const n = (ins || []).length; return n < 2 ? '' : n === 2 ? 'على مرتين' : `على ${n} مرات`; };
  // what the move is counted at if this money is its correction
  const after = (ask) => r2(num(ask.out.net != null ? ask.out.net : -num(ask.out.amount)) - num(ask.back));
  const ERR = {
    too_big: 'المبلغ اللي رجع أكبر من اللي فاضل من الحركة دي.', before: 'الفلوس دي رجعت قبل الحركة دي، فمش تصحيح ليها.', answered: 'الفلوس دي مربوطة بحركة تانية. رجّعها زي ما كانت الأول.',
    order: 'الفلوس دي اتقفل بيها أمر دفع لحركة تانية.', no_move: 'الحركة دي مبقتش موجودة. دوس تحديث.', no_out: 'الحركة دي مبقتش موجودة. دوس تحديث.',
  };
  const errText = (c) => ERR[c] || 'مقدرتش أسجّلها. جرّب تاني.';
  // every fixed word drawn here (the English lines are checked against this list in tests/cashfix.cjs)
  const WORDS = ['فلوس رجعت للخزنة: تصحيح؟', 'رجعت لنفس الخزنة', 'لو تصحيح، تتحسب', 'أيوه، تصحيح', 'لأ، فلوس تانية', 'اعرض الباقي (9)', 'الوقت والخزنة', 'خرجت لمين', 'خرج', 'رجع', 'لو تصحيح', 'تصحيح ولا فلوس تانية؟',
    'رجّعها زي ما كانت', 'رجّع السؤال', 'صفحة «اليوم» بتتظبط مع تحديث اللاب الجاي.', 'تصحيحات الخزنة ما اتحمّلتش، فالمبالغ ممكن تكون قبل الخصم. دوس تحديث.', 'اتسجّلت إنها فلوس تانية، ومش هتتخصم.', 'اتحسبت 500 ج بدل 2,000 ج.', 'خرج 2,000 ورجع 1,500 · تصحيح أكّدته إنت', 'دي تصحيح لحركة…', 'رجعت من أنهي حركة؟', 'تتحسب 75 ج بدل 260 ج',
    'اربطهم', 'إلغاء', 'اعرض أكتر', 'مفيش حركة قبلها تكفّي المبلغ ده في آخر سنة.', 'ثانية واحدة…', 'تصحيح أكّدته إنت', 'رجع منها 1,500 ج', 'فلوس تانية، مش تصحيح', 'مقدرتش أجيب الحركات. جرّب تاني.',
    'في نفس الدقيقة', 'بعدها بدقيقة', 'بعدها بدقيقتين', 'بعدها بـ 3 دقايق', 'بعدها بـ 40 دقيقة', 'على مرتين', 'على 3 مرات', 'لصاحب المنشأة', 'مصروف', 'اتربطت، وبتتحسب 75 ج.', '9:14 م', ...Object.values(ERR), 'مقدرتش أسجّلها. جرّب تاني.'];
  const api = { money, clock, when, gap, times, after, errText, WORDS };
  root.AskerCashFixLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the database ----------
  const db = () => root.AskerApp && root.AskerApp.client;
  // {asks: [{out, back, ins}], out: {move id: its row of ar_cash_spend with what came back}, said: {«دعم» id: {answer, out_id}}}; an error is the caller's to show
  async function load() {
    const [a, s, f] = await Promise.all([
      db().rpc('ar_cash_fix_asks', {}),
      db().from('ar_cash_spend').select('id,account_id,at,kind,amount,who,memo,back,net,fixes').gt('back', 0).limit(1000),
      db().from('ar_cash_fixes').select('in_id,out_id,answer,at').limit(1000),
    ]);
    if (a.error) throw a.error;
    if (s.error) throw s.error;
    if (f.error) throw f.error;
    const out = {}, said = {};
    for (const x of s.data || []) out[String(x.id)] = x;
    for (const x of f.data || []) said[String(x.in_id)] = x;
    return { asks: Array.isArray(a.data) ? a.data : [], out, said };
  }
  // how many wait for his answer (the row on the home, ar/notify.js); null = not known
  async function count(c) {
    try { const { data, error } = await c.rpc('ar_cash_fix_asks', {}); return error || !Array.isArray(data) ? null : data.length; } catch (e) { return null; }
  }
  // → '' when it was recorded, else the sentence to show
  async function set(ins, out, answer) {
    try {
      const { data, error } = await db().rpc('ar_cash_fix_set', { p_in: ins.map(Number), p_out: out == null ? null : Number(out), p_answer: answer });
      if (error || !data) return errText('');
      if (!data.ok) return errText(data.error);
      root.dispatchEvent(new CustomEvent('asker-cashfix'));   // «الربح والهامش» reads its moves again
      return '';
    } catch (e) { return errText(''); }
  }
  // the moves before this «دعم» that still hold its amount, any box, newest first
  async function choices(m) {
    const { data, error } = await db().from('ar_cash_spend').select('id,account_id,at,kind,amount,who,memo,back,net').lte('at', m.at).gte('net', num(m.amount)).lt('amount', 0).order('at', { ascending: false }).order('id', { ascending: false }).limit(60);
    if (error) throw error;
    return data || [];
  }

  // ---------- what the two pages draw ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const whenHtml = (at) => { const m = parts(at); return m ? `<bdi>${m[3]}/${m[2]}</bdi> · <span>${esc(clock(at))}</span>` : ''; };
  // «لصاحب المنشأة · أحمد», «مصروف · نور · الفرع»
  const nameHtml = (m) => (m.kind === 'owner' ? '<span>لصاحب المنشأة</span>' : `<span>مصروف</span> · <bdi class="notr">${esc(m.who || '')}</bdi>`) + (m.memo ? ` · <bdi class="notr">${esc(m.memo)}</bdi>` : '');
  function askHtml(q, acct, busy) {
    const ids = q.ins.map((i) => i.id).join(','), g = gap(q.out, q.ins), t = times(q.ins), dis = busy ? ' disabled' : '';
    return `<div class="fx-row" data-fx-ask="${esc(q.out.id)}"><div class="fx-when">${whenHtml(q.out.at)}<i> · </i><bdi class="notr fx-box">${esc(acct(q.out.account_id))}</bdi></div>` +
      `<div class="fx-who">${nameHtml(q.out)}</div><b class="fx-o" dir="ltr">−${esc(money(-num(q.out.amount)))}</b>` +
      `<div class="fx-bl"><span>رجعت لنفس الخزنة</span><small><span>${esc(g)}</span>${t ? `${g ? '، ' : ''}<span>${esc(t)}</span>` : ''}</small></div><b class="fx-b" dir="ltr">+${esc(money(q.back))}</b>` +
      `<div class="fx-nl">لو تصحيح، تتحسب</div><b class="fx-n">${esc(money(after(q)))} ج</b>` +
      `<div class="fx-acts"><button type="button" class="secondary" data-fx-yes="${esc(ids)}" data-fx-out="${esc(q.out.id)}"${dis}>أيوه، تصحيح</button><button type="button" class="secondary" data-fx-no="${esc(ids)}" data-fx-out="${esc(q.out.id)}"${dis}>لأ، فلوس تانية</button></div></div>`;
  }
  // the questions on top of «المدفوعات»; last = what he has just answered ({text, ins}), so a wrong press is taken back at once
  function asksHtml(o) {
    const list = o.asks || [], n = o.all ? list.length : Math.min(list.length, o.few || 2);
    const said = o.last ? `<div class="fx-said"><span>${esc(o.last.text)}</span> <button type="button" class="fx-link" data-fx-undo="${esc(o.last.ins.join(','))}"${o.busy ? ' disabled' : ''}>${o.last.no ? 'رجّع السؤال' : 'رجّعها زي ما كانت'}</button>${o.last.no ? '' : DAY_NOTE}</div>` : '';
    if (!list.length && !said) return '';
    return (list.length ? `<h3 class="py-h">فلوس رجعت للخزنة: تصحيح؟ <span class="py-num">${esc(list.length)}</span></h3>` : '') + said +
      (list.length ? `<div class="fx-list"><div class="fx-row fx-top" aria-hidden="true"><span>الوقت والخزنة</span><span>خرجت لمين</span><span>خرج</span><span>رجع</span><span>لو تصحيح</span><span>تصحيح ولا فلوس تانية؟</span></div>${list.slice(0, n).map((q) => askHtml(q, o.acct, o.busy)).join('')}</div>` : '') +
      (list.length > n ? `<button type="button" class="fx-link fx-more" data-fx-all>اعرض الباقي (${esc(list.length - n)})</button>` : '');
  }
  // «اليوم», «تقفيل اليوم» and «فلوسك» read the laptop's day file, so they follow with its next run
  const DAY_NOTE = '<small>صفحة «اليوم» بتتظبط مع تحديث اللاب الجاي.</small>';
  // under a move that was corrected: «خرج 2,000 ورجع 1,500 · تصحيح أكّدته إنت» and the way back
  function lineHtml(x, busy) {
    return `<div class="py-fix fx-line"><span>خرج</span> ${esc(money(-num(x.amount)))} <span>ورجع</span> ${esc(money(x.back))} · <span>تصحيح أكّدته إنت</span></div>` +
      `<button type="button" class="fx-link" data-fx-undo="${esc((x.fixes || []).map((i) => i.id).join(','))}"${busy ? ' disabled' : ''}>رجّعها زي ما كانت</button>`;
  }
  root.AskerCashFix = { load, count, set, choices, asksHtml, lineHtml, nameHtml, whenHtml, DAY_NOTE };
})(typeof window === 'undefined' ? globalThis : window);
