/* «لما يكون قسم محتاج شغل يظهر إشعار ونخصصله صوت زي أصوات الواتس» (owner 2026-11-12).
   Every minute while the bot is open (and when it comes back to the front) it counts what needs work:
     الوارد (new messages from the warehouses), الفواتير (photos waiting), طلبات الموقع (new orders), الصلاحيات (today's
     mix-ups from sales, sold with no stock, sold expired: from the alerts file), العملاء (customers above their limit).
   Then: a red number on the section in the bottom bar and on its small tab, the «محتاج شغل» card on «الرئيسية», and when a
   number goes UP: a phone notification (tap = opens that section) and the section's own sound. The sounds are made here
   (no files): «واتس» (a soft pop), «دينج», «جرس», «نقرتين», «تنبيه», or none; chosen per section in ⚙️ and kept on the phone.
   Limits (Android/Chrome, not ours): with the bot closed nothing runs (the phone's Tasker voice still does), and the sound of
   the phone notification itself is the one set for the app in the phone's settings; our sound plays with the bot open. */
(function (root) {
  'use strict';
  // ---------- the sounds (pure data, also used by tests) ----------
  // each note: [frequency Hz, start s, length s, volume 0..1, wave]
  const SOUNDS = {
    pop: { name: 'واتس', notes: [[880, 0, 0.07, 0.5, 'sine'], [1320, 0.05, 0.09, 0.35, 'sine']] },
    ding: { name: 'دينج', notes: [[1046, 0, 0.5, 0.45, 'triangle']] },
    bell: { name: 'جرس', notes: [[784, 0, 0.6, 0.4, 'sine'], [1175, 0, 0.6, 0.2, 'sine'], [1568, 0.02, 0.45, 0.1, 'sine']] },
    double: { name: 'نقرتين', notes: [[988, 0, 0.09, 0.45, 'square'], [988, 0.16, 0.09, 0.45, 'square']] },
    alert: { name: 'تنبيه', notes: [[660, 0, 0.12, 0.45, 'sawtooth'], [880, 0.15, 0.12, 0.45, 'sawtooth'], [660, 0.3, 0.12, 0.45, 'sawtooth']] },
    none: { name: 'من غير صوت', notes: [] },
  };
  // the sections that can ask for work, their tab, the default sound, and the notification's words
  const KINDS = [
    { key: 'incoming', group: 'purchases', tab: 'read', sound: 'pop', title: 'وارد جديد من المخازن', body: (n) => `${n} جديد في الوارد` },
    { key: 'docs', group: 'purchases', tab: 'docs', sound: 'ding', title: 'فاتورة جديدة مستنية', body: (n) => `${n} صورة مستنية في الفواتير` },
    // «🧾 مراجعة الفواتير» (ar/invoice-review.js, owner 2026-11-21): invoices Claude prepared and is waiting for his yes before entering them
    { key: 'review', group: 'purchases', tab: 'docs', sound: 'ding', title: 'فاتورة جاهزة مستنية موافقتك', body: (n) => `${n} فاتورة متجهزة مستنية موافقتك قبل ما تتدخل` },
    { key: 'expiry', group: 'stock', tab: 'expiry', sound: 'double', title: 'صلاحيات محتاجة شغل', body: (n) => `${n} صنف النهارده: صلاحيات اتلخبطت من البيع أو بيع بالسالب` },
    { key: 'customers', group: 'accounts', tab: 'customers', sound: 'alert', title: 'عميل عدّى الحد', body: (n) => `${n} عميل عدّوا حدهم` },
    { key: 'store', group: 'sales', tab: 'storeorders', sound: 'bell', title: 'طلب جديد من الموقع', body: (n) => `${n} طلب جديد من الموقع` },
    // «الرسايل» (ar/chat.js, owner 2026-11-13): customers waiting for an answer on our messages page
    { key: 'care', group: 'sales', tab: 'care', sound: 'pop', title: 'رسالة جديدة من عميل', body: (n) => `${n} عميل مستني رد في الرسايل` },
    // «الحقائب» (ar/alerts.js, owner 2026-11-15): rings when an item of the other bags passes 7 days short in a row
    { key: 'bags', group: 'purchases', tab: 'bags', sound: 'ding', title: 'صنف ناقص من أكتر من 7 أيام', body: (n) => `${n} صنف في الحقائب التانية ناقصين من أكتر من 7 أيام` },
    // «💸 المدفوعات» (ar/pay.js, owner 2026-11-19): an order whose PharmaFly move differs, or approved and not there after 2 hours
    { key: 'pay', group: 'accounts', tab: 'pay', sound: 'alert', title: 'أمر دفع محتاج نظرة', body: (n) => `${n} أمر دفع فيه فرق أو لسه ما ظهرش في فارمافلاي` },
    // «🤖 الروبوت محتاج رأيك» (ar/robot.js, owner 2026-11-22: «الاشعار ان الريموت عايز مني حاجه، ده يبقى اشعار صوتي في الموبايل»): the sentence is also SAID out loud
    { key: 'robot', group: 'sales', tab: 'tempsale', sound: 'alert', title: 'الروبوت محتاج رأيك', body: (n) => `${n} سؤال من الروبوت مستني ردّك`, say: 'الروبوت محتاج رأيك' },
    // «🤖 الروبوت وقف عند فاتورة» (owner 2026-11-25: «نظام في السيستم يقول لي الحاجات اللي هو واقف عندها مع الفواتير، وإشعار صوتي»): the PURCHASE robot stopped in the middle of an invoice, or typed it all
    // and waits for the check (ar_robot_reports, job «purchases»; shown at the top of «مراجعة الفواتير»). A card it will not type at all (job «purchases_wait») is shown there but never rings.
    { key: 'robotbuy', group: 'purchases', tab: 'docs', sound: 'alert', title: 'الروبوت وقف عند فاتورة', body: (n) => `${n} فاتورة الروبوت واقف عندها`, say: 'الروبوت وقف عند فاتورة' },
    // a paper made out to another pharmacy (owner 2026-12-11: «ترفضها وتنبهني جوه السيستم»): the laptop rejects it before it is prepared (ar_robot_reports, job «purchases_reject»; shown at the top of «مراجعة الفواتير»)
    { key: 'notours', group: 'purchases', tab: 'docs', sound: 'alert', title: 'ورقة مش بتاعتنا اترفضت', body: (n) => `${n} ورقة باسم صيدلية تانية اترفضت`, say: 'فيه ورقة مش بتاعتنا، اترفضت' },
  ];
  // which numbers went up since the last time they were seen (the first time only remembers, it does not ring)
  function rises(prev, now) {
    const out = [];
    for (const k of Object.keys(now)) {
      const a = prev && prev[k], b = now[k];
      if (a == null) continue;
      if (b > a) out.push(k);
    }
    return out;
  }
  // per bottom-bar section: the sum of its kinds
  function groupCounts(counts) {
    const g = {};
    for (const k of KINDS) g[k.group] = (g[k.group] || 0) + (counts[k.key] || 0);
    return g;
  }
  const api = { SOUNDS, KINDS, rises, groupCounts };
  root.AskerNotifyLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const db = () => root.AskerApp && root.AskerApp.client;
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const SEEN = 'asker-notify-seen', PICK = 'asker-notify-sounds', ON = 'asker-notify-on';
  const LABEL = { incoming: 'الوارد', docs: 'الفواتير', review: 'مراجعة الفواتير', expiry: 'الصلاحيات', customers: 'العملاء', store: 'طلبات الموقع', care: 'رسايل العملاء', bags: 'الحقائب', pay: 'المدفوعات', robot: 'أسئلة الروبوت', robotbuy: 'وقفات روبوت المشتريات', notours: 'ورق مش بتاعنا' };
  // a kind with a sentence: the phone's own voice says it (Arabic when the phone has it)
  function speak(text) {
    try {
      const s = root.speechSynthesis, U = root.SpeechSynthesisUtterance;
      if (!s || !U || !text) return false;
      const u = new U(text), v = (s.getVoices() || []).find((x) => /^ar/i.test(x.lang));
      u.lang = v ? v.lang : 'ar-EG'; if (v) u.voice = v; u.rate = 0.9;
      s.speak(u);
      return true;
    } catch (e) { return false; }
  }
  let counts = {}, timer = null, ctx = null, busy = false;

  const picks = () => { try { return JSON.parse(read(PICK, '{}')) || {}; } catch (e) { return {}; } };
  const soundOf = (key) => { const p = picks()[key]; return SOUNDS[p] ? p : (KINDS.find((k) => k.key === key) || {}).sound || 'pop'; };
  // the browser lets a page make sound only after a tap: the first tap anywhere opens the sound
  function audio() {
    try {
      if (!ctx) { const A = root.AudioContext || root.webkitAudioContext; if (!A) return null; ctx = new A(); }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch (e) { return null; }
  }
  function play(id) {
    const s = SOUNDS[id];
    const c = s && s.notes.length ? audio() : null;
    if (!c) return false;
    const t0 = c.currentTime + 0.02;
    for (const [f, at, len, vol, wave] of s.notes) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = wave; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
      o.connect(g); g.connect(c.destination);
      o.start(t0 + at); o.stop(t0 + at + len + 0.05);
    }
    return true;
  }
  async function count(q) {
    try { const { data, error } = await q.limit(500); return error ? null : (data || []).length; } catch (e) { return null; }
  }
  // the robots' open questions, split by who asks: the sales robot's (tab «البيع المؤقت»), the purchase robot's stops (job «purchases», rung) and the rejected papers (job «purchases_reject», rung); «purchases_wait» ones are the helper's, not counted
  async function robotCounts(c) {
    try {
      const { data, error } = await c.from('ar_robot_reports').select('id,job').eq('status', 'open').limit(500);
      if (error) return null;
      return byJob((data || []).map((r) => r.job));
    } catch (e) { return null; }
  }
  const byJob = (jobs) => ({ sales: jobs.filter((j) => !String(j || '').startsWith('purchases')).length, buy: jobs.filter((j) => j === 'purchases').length, notours: jobs.filter((j) => j === 'purchases_reject').length });
  // the incoming: the number the bot itself already shows on «الوارد ← النهارده» (companies with something new); it is
  // read by ar/app.js when the bot opens (read once: tests/e2e/fast-load), and asked again here once a minute after that.
  // Empty = not loaded yet (unknown: it neither rings nor is remembered).
  const incomingNow = () => { const b = $('subBadge'); const t = b ? b.textContent.trim() : ''; return t === '' ? undefined : Number(t) || 0; };
  // «ديون قديمة» (owner 2026-11-16): customers who owe and nothing moved for N days (the N chosen in «العملاء», 60 unless changed);
  // for the home card only (it neither rings nor counts on a badge)
  const cutOf = (days) => { const t = new Date(Date.now() - days * 864e5), p = (n) => String(n).padStart(2, '0'); return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}T${p(t.getHours())}:${p(t.getMinutes())}:00`; };
  const oldDays = () => { try { const v = Number(localStorage.getItem('asker-cu-old-days')); return [30, 60, 90].includes(v) ? v : 60; } catch (e) { return 60; } };
  async function oldDebts(c, days) {
    const cut = cutOf(days);
    try {
      const { data, error } = await c.from('ar_customers').select('balance').gt('balance', 0.5).lt('last_at', cut).neq('kind', 'pickup').limit(2000);
      return error ? null : { n: (data || []).length, amount: (data || []).reduce((s, r) => s + (Number(r.balance) || 0), 0), days };
    } catch (e) { return null; }
  }
  // the open payment orders (owner only: anyone else reads none, so nothing shows)
  async function payOrders(c) {
    try {
      const { data, error } = await c.from('ar_pay_orders').select('status,approved_at,robot').in('status', ['waiting', 'approved', 'mismatch']).limit(500);
      if (error || !root.AskerPayLib) return null;
      return root.AskerPayLib.needs(data || []);
    } catch (e) { return null; }
  }
  // «تصحيح حركة الخزنة» (ar/cashfix.js, owner 2026-12-30): money that came back to a box and waits for his word; a home row only
  const cashFixes = (c) => (root.AskerCashFix && !(root.AskerStaff && root.AskerStaff.isStaff && root.AskerStaff.isStaff()) ? root.AskerCashFix.count(c) : Promise.resolve(null));
  // «📝 الانتظار» (ar/waitlist.js, owner 2026-11-19): what arrived for waiting customers and what is near its return day (this also lets the server mark arrivals)
  async function waitCounts() {
    try { return root.AskerWait && root.AskerWait.counts ? await root.AskerWait.counts() : null; } catch (e) { return null; }
  }
  // the whole look of the minute in ONE answer (owner 2026-12-31, the free server used as little as possible; migration 202612311400), where it was about 17 requests a minute from every open
  // page. The other files that looked by themselves (the notes, the age of the data, the alerts file) take theirs from the event «asker-pulse». undefined = the function is not on the server
  // (everything is asked the old way), null = no answer this time (nothing is known, nothing rings, and nothing else is asked over a bad line)
  let pulseOff = false, pulseAt = 0;
  async function pulse(c) {
    if (pulseOff) return undefined;
    const asked = Date.now();
    try {
      const { data, error } = await c.rpc('ar_page_pulse', { p_cut: cutOf(oldDays()) });
      if (error && !/PGRST202|schema cache|could not find|does not exist/i.test(String(error.code || '') + ' ' + String(error.message || ''))) return null;
      if (error || !data || !data.ok) { pulseOff = true; return undefined; }
      pulseAt = Date.now();
      root.dispatchEvent(new CustomEvent('asker-pulse', { detail: { ...data, asked } }));
      return data;
    } catch (e) { return null; }
  }
  const staffHere = () => !!(root.AskerStaff && root.AskerStaff.isStaff && root.AskerStaff.isStaff());
  const fromPulse = async (p) => [p.docs, p.store, p.care, { n: p.old.n, amount: Number(p.old.amount) || 0, days: oldDays() }, root.AskerPayLib ? root.AskerPayLib.needs(p.pay || []) : null,
    // nobody is waiting = nothing to ask; else the overview, which also marks what the stock list shows as arrived
    p.wait || staffHere() ? await waitCounts() : root.AskerWait ? { call: 0, near: 0 } : null,
    p.review, staffHere() ? null : byJob(p.jobs || []), staffHere() || !root.AskerCashFix ? null : p.fix];
  // «الوارد»: read again only when something in it changed (its word in the answer), or when the day turned («النهارده» becomes «امبارح»). The first look after opening reads it once
  let inboxWord = null, ticks = 0;
  async function measure(p) {
    const c = db();
    if (!c) return null;
    const word = p ? p.inbox + '|' + new Date().toDateString() : null;
    if (ticks++ > 0 && $('inboxRefresh') && (p === undefined || (p && word !== inboxWord))) { inboxWord = word; $('inboxRefresh').click(); await new Promise((r) => setTimeout(r, 1200)); }
    const [docs, store, care, od, pay, wait, review, robot, fixes] = p ? await fromPulse(p) : p === null ? [] : await Promise.all([
      count(c.from('ar_documents').select('id').eq('status', 'new')),
      count(c.from('ar_store_orders').select('id').eq('status', 'new')),
      count(c.from('ar_chats').select('id').gte('waiting', 1)),
      oldDebts(c, oldDays()),
      payOrders(c),
      waitCounts(),
      count(c.from('ar_invoice_reviews').select('id').eq('status', 'ready')),
      // the robot's open questions (owner only; the table may not be on the server yet: unknown, nothing rings)
      root.AskerStaff && root.AskerStaff.isStaff && root.AskerStaff.isStaff() ? Promise.resolve(null) : robotCounts(c),
      cashFixes(c),
    ]);
    const a = root.AskerAlerts && root.AskerAlerts.data();
    const today = (l) => (l || []).filter((x) => Number(x.today) > 0).length;
    const out = {};
    const inc = incomingNow();
    if (inc !== undefined) out.incoming = inc;
    if (docs != null) out.docs = docs;
    if (review != null) out.review = review;
    if (store != null) out.store = store;
    if (care != null) out.care = care;
    if (robot != null) { out.robot = robot.sales; out.robotbuy = robot.buy; out.notours = robot.notours; }
    // «💸 المدفوعات» (owner 2026-11-19): a difference or late = the red number and the ring; waiting for his yes = a home row only
    if (pay) { out.pay = pay.look; out.payWait = pay.wait; }
    if (fixes != null) out.payFix = fixes;
    if (wait) { out.waitCall = wait.call; out.waitNear = wait.near; }
    if (od) { out.oldN = od.n; out.oldAmt = Math.round(od.amount); out.oldDays = od.days; }
    // «قبل الموسم» (owner 2026-11-16): the seasonal items that repeated in both years and are short now (the card itself lists them all)
    if (root.AskerSeason) { try { await root.AskerSeason.load(false); out.seasonN = root.AskerSeason.count(); } catch (e) { /* no seasonal file yet */ } }
    // «فواتير المندوبين» (owner 2026-11-16): the rep invoices of the last two days that need a look (the report «فواتير المندوبين»)
    if (root.AskerRepInvoices) { try { await root.AskerRepInvoices.load(false); out.repN = root.AskerRepInvoices.count(); } catch (e) { /* no invoices file yet */ } }
    // «↩️ المرتجعات» (owner 2026-11-16): returns booked in PharmaFly that the companies have no notice for yet (the report «كشف المرتجعات»)
    if (root.AskerReturns) { try { await root.AskerReturns.load(false); out.returnsN = root.AskerReturns.count().n; out.returnsAmt = Math.round(root.AskerReturns.count().amount); } catch (e) { /* no returns file yet */ } }
    // «💊 مزمن» (owner 2026-11-16): the customers whose regular medicine is late (the list is in «العملاء»)
    if (root.AskerChronic) { try { await root.AskerChronic.load(false); out.chronicN = root.AskerChronic.count(); } catch (e) { /* no chronic file yet */ } }
    if (a) { out.expiry = today(a.mix) + today(a.negative) + today(a.expiredSold); out.customers = a.customers && a.customers.over ? a.customers.over.length : 0; }   // an alerts object with no customers part (an old file, or a test's partial one) must not stop the home
    // the other bags: only the late items count here (the home card shows every bag's shortages anyway)
    if (a && a.bags) out.bags = root.AskerAlertsLib ? root.AskerAlertsLib.lateBags(a) : 0;
    return out;
  }
  // the red numbers: bottom bar sections and their small tabs
  function drawBadges() {
    const g = groupCounts(counts);
    document.querySelectorAll('.bottomnav [data-group]').forEach((b) => {
      const n = g[b.dataset.group] || 0;
      if (n) b.dataset.badge = n > 99 ? '99+' : String(n); else delete b.dataset.badge;
    });
    // two kinds can sit on one small tab (the invoice photos and the prepared invoices, both on «الفواتير»): their numbers add up
    const byTab = {};
    for (const k of KINDS) byTab[k.tab] = (byTab[k.tab] || 0) + (counts[k.key] || 0);
    for (const tab of Object.keys(byTab)) {
      const chip = document.querySelector(`.subbar [data-tab="${tab}"]`);
      if (!chip) continue;
      const n = byTab[tab];
      if (n) chip.dataset.badge = n > 99 ? '99+' : String(n); else delete chip.dataset.badge;
    }
  }
  // «محتاج شغل» on «الرئيسية»
  function drawTodo() {
    const box = $('todoList');
    if (!box) return;
    const rows = [];
    if (counts.notours) rows.push({ tab: 'review', n: counts.notours, text: '🚫 ورقة مش بتاعتنا اترفضت' });
    if (counts.robot) rows.push({ tab: 'tempsale', n: counts.robot, text: '🤖 الروبوت محتاج رأيك' });   // first: the robot is waiting on him
    if (counts.robotbuy) rows.push({ tab: 'review', n: counts.robotbuy, text: '🤖 الروبوت وقف عند فاتورة' });
    if (counts.incoming) rows.push({ tab: 'read', n: counts.incoming, text: 'جديد في الوارد' });
    if (counts.review) rows.push({ tab: 'review', n: counts.review, text: 'فاتورة متجهزة مستنية موافقتك' });
    if (counts.docs) rows.push({ tab: 'docs', n: counts.docs, text: 'صورة مستنية في الفواتير' });
    if (counts.store) rows.push({ tab: 'storeorders', n: counts.store, text: 'طلب جديد من الموقع' });
    for (const t of (root.AskerAlerts && root.AskerAlerts.todo()) || []) rows.push(t);
    // the old debts: N customers, the total after the sentence (not translated: digits), a tap opens «العملاء» on that list
    if (counts.oldN) rows.push({ tab: 'customers', view: 'old', n: counts.oldN, text: `عميل عليهم فلوس من أكتر من ${counts.oldDays || 60} يوم`, name: `${Number(counts.oldAmt || 0).toLocaleString('en-US')} ج` });
    if (counts.returnsN) rows.push({ tab: 'retlist', n: counts.returnsN, text: 'مرتجع لسه ما راحش للشركات', name: `${Number(counts.returnsAmt || 0).toLocaleString('en-US')} ج` });
    if (counts.pay) rows.push({ tab: 'pay', n: counts.pay, text: 'أمر دفع فيه فرق أو لسه ما ظهرش في فارمافلاي' });
    if (counts.payWait) rows.push({ tab: 'pay', n: counts.payWait, text: 'أمر دفع مستني موافقتك' });
    if (counts.payFix) rows.push({ tab: 'pay', n: counts.payFix, text: 'فلوس رجعت للخزنة: تصحيح ولا فلوس تانية؟' });
    if (counts.waitCall) rows.push({ tab: 'wait', n: counts.waitCall, text: 'دوا وصل لعملاء مستنيينه: كلّمهم' });
    if (counts.waitNear) rows.push({ tab: 'wait', n: counts.waitNear, text: 'دوا ميعاد رجوعه للمورد قرب (يومين أو أقل)' });
    if (counts.repN) rows.push({ tab: 'repinv', n: counts.repN, text: 'فاتورة مندوب فيها تنبيهات' });
    if (counts.chronicN) rows.push({ tab: 'customers', view: 'chronic', n: counts.chronicN, text: 'عميل ميعاد أدويتهم الدايمة عدّى' });
    if (counts.seasonN) rows.push({ tab: 'season', n: counts.seasonN, text: 'صنف موسمي رصيده أقل من اللي هيتباع الشهر الجاي' });
    $('todoCard')?.classList.toggle('hidden', !rows.length);
    // a bag's line: its name as written in PharmaFly (never translated), and its late note under it
    box.innerHTML = rows.map((r) => `<button type="button" class="todo-row${r.late ? ' late' : ''}" data-go="${esc(r.tab)}"${r.view ? ` data-view="${esc(r.view)}"` : ''}><b>${esc(r.n)}</b>` +
      `<span>${r.name ? `<span>${esc(r.text)}</span> <bdi class="notr">${esc(r.name)}</bdi>${r.note ? ` <small class="todo-note">${esc(r.note)}</small>` : ''}` : esc(r.text)}</span></button>`).join('');
  }
  async function notify(key) {
    const k = KINDS.find((x) => x.key === key);
    if (!k || read(ON, '1') !== '1') return;
    play(soundOf(key));
    if (k.say) setTimeout(() => speak(k.say), 900);   // after the ring, the sentence out loud
    if (key === 'robot' && root.AskerRobot) root.AskerRobot.load();   // the box at the top of «البيع المؤقت» shows the new question
    if ((key === 'robotbuy' || key === 'notours') && root.AskerInvReview && root.AskerInvReview.load) root.AskerInvReview.load();   // the box at the top of «مراجعة الفواتير» shows the new stop
    try {
      if (!('Notification' in root) || Notification.permission !== 'granted' || !navigator.serviceWorker) return;
      const reg = (await navigator.serviceWorker.getRegistration('ar/')) || (await navigator.serviceWorker.register('ar/sw.js', { scope: 'ar/' }));
      await reg.showNotification(k.title, {
        body: k.body(counts[key]), icon: 'icons/arabic-192.png?v=logo2', badge: 'icons/arabic-192.png?v=logo2',
        tag: 'asker-' + key, renotify: true, data: { url: '../asker-nawaqes-arabic.html?tab=' + k.tab },
      });
    } catch (e) {}
  }
  async function tick() {
    if (busy || root.AdamHost || $('app')?.classList.contains('hidden')) return;   // (inside «آدم» the page is only the conversation)
    busy = true;
    try {
      const p = db() ? await pulse(db()) : undefined;   // first: it also says whether the alerts file changed
      if (root.AskerAlerts) await root.AskerAlerts.load(false);
      root.AskerAlerts?.refreshPrepared?.();
      root.AskerWorkAlerts?.check();
      const now = await measure(p);
      if (!now) return;
      counts = { ...counts, ...now };
      let seen = {};
      try { seen = JSON.parse(read(SEEN, '{}')) || {}; } catch (e) {}
      const up = rises(seen, now);
      write(SEEN, JSON.stringify({ ...seen, ...now })); // what is still unknown keeps its last seen number
      drawBadges(); drawTodo();
      for (const key of up) await notify(key);
    } finally { busy = false; }
  }
  // ---------- ⚙️: notifications on/off, the permission, a sound per section ----------
  function drawSettings() {
    const box = $('notifySounds');
    if (!box) return;
    const on = read(ON, '1') === '1';
    if ($('notifyOn')) $('notifyOn').checked = on;
    const perm = 'Notification' in root ? Notification.permission : 'unsupported';
    if ($('notifyPerm')) {
      $('notifyPerm').classList.toggle('hidden', perm !== 'default');
      $('notifyPermNote').textContent = perm === 'granted' ? 'إشعارات الموبايل شغالة.' : perm === 'denied' ? 'الموبايل قافل الإشعارات للسيستم: افتحها من إعدادات الموبايل ← التطبيقات ← السيستم ← الإشعارات.' : perm === 'unsupported' ? 'الموبايل ده مابيدعمش إشعارات السيستم.' : '';
    }
    box.innerHTML = KINDS.map((k) => `<label class="ns-row"><span>${esc(LABEL[k.key])}</span><select data-sound="${esc(k.key)}">${Object.keys(SOUNDS).map((s) => `<option value="${s}"${s === soundOf(k.key) ? ' selected' : ''}>${esc(SOUNDS[s].name)}</option>`).join('')}</select><button type="button" class="small secondary" data-try="${esc(k.key)}" aria-label="جرّب الصوت">▶</button></label>`).join('');
  }
  function bind() {
    // the first tap opens the sound (a browser rule)
    document.addEventListener('pointerdown', () => audio(), { once: true, capture: true });
    $('notifySounds')?.addEventListener('change', (e) => {
      const s = e.target.closest('[data-sound]');
      if (!s) return;
      const p = picks(); p[s.dataset.sound] = s.value; write(PICK, JSON.stringify(p));
      play(s.value);
    });
    $('notifySounds')?.addEventListener('click', (e) => { const b = e.target.closest('[data-try]'); if (b) play(soundOf(b.dataset.try)); });
    $('notifyOn')?.addEventListener('change', (e) => write(ON, e.target.checked ? '1' : '0'));
    $('notifyPerm')?.addEventListener('click', async () => { try { await Notification.requestPermission(); } catch (e) {} drawSettings(); });
    $('settingsBtn')?.addEventListener('click', () => setTimeout(drawSettings, 0));
    // a home row opens its view of «الصلاحيات»
    document.addEventListener('click', (e) => { const r = e.target.closest('.todo-row[data-view]'); if (r) setTimeout(() => root.AskerAlerts?.show(r.dataset.view), 0); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
    // the app shows after the sign-in: start then
    const app = $('app');
    if (app) new MutationObserver(() => { if (!app.classList.contains('hidden')) tick(); }).observe(app, { attributes: true, attributeFilter: ['class'] });
    timer = setInterval(tick, 60e3);
    // a tap on a notification while the bot is open: the worker says which section
    const openAt = (t, view) => {
      if (t === 'short' && view === 'season') t = 'season';   // the report's place until 2026-12-29
      root.AskerApp?.showTab?.(t);
      setTimeout(() => root.AskerLook?.where?.(), 0);   // the name of the place on top follows (no button was pressed)
      if (t === 'expiry' && view && /^[a-z]+$/.test(view)) setTimeout(() => root.AskerAlerts?.show(view), 0);
      // «حساب معدّي الحد اتحرك» (owner 2026-12-21): one account = its statement with the last movement; several = «عدّوا الحد»
      if (t === 'customers' && /^\d{1,12}$/.test(view || '')) root.AskerCustomers?.openFromAlert?.(Number(view));
      else if (t === 'customers' && view === 'over') root.AskerCustomers?.openFromAlert?.('over');
    };
    try {
      navigator.serviceWorker?.addEventListener('message', (e) => {
        const d = e.data || {};
        if (d.work) root.AskerWorkAlerts?.check();
        if (d.tab && /^[a-z]+$/.test(d.tab)) openAt(d.tab, d.view);
      });
    } catch (e) {}
    // opened from a notification: ?tab=…
    const query = new URLSearchParams(location.search), tab = query.get('tab');
    if (tab && /^[a-z]+$/.test(tab)) setTimeout(() => { openAt(tab, query.get('view')); history.replaceState(null, '', location.pathname); }, 600);
    drawSettings();
    tick();
  }
  root.AskerNotify = { tick, refresh: () => { drawBadges(); drawTodo(); }, play, counts: () => counts,
    // the one answer of the minute came a moment ago: what is taken from it need not ask by itself
    pulsed: () => !pulseOff && Date.now() - pulseAt < 90e3 };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})(typeof window === 'undefined' ? globalThis : window);
