/* «الحسابات ← الخزن» (owner 2026-11-15: «عايز اعمل مكان للخزن، نفس الخزن اللي عندي في السيستم بتاعي في فارما فلاي»).
   PharmaFly's cash boxes with the balance now, today's in and out, and each box's statement (newest first, by day, with the balance
   after every move). The numbers come from the laptop's hub (Store\SYNC_CASH.ps1 → ar_cash_accounts / ar_cash_moves, migration
   202611151900, the last 365 days); the drawer's cash sales are ONE row a day. Read by the OWNER only (money): the database
   refuses everyone else. The only thing written from here is his word about a «دعم من صاحب المنشأة» (owner 2026-12-30, ar/cashfix.js): which move it corrects;
   the boxes, their balances and the moves stay as PharmaFly has them. */
(function (root) {
  'use strict';

  // ---------- pure helpers (also used by tests/cash.cjs) ----------
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  function money(n) {
    const v = Math.abs(num(n)) < 0.005 ? 0 : num(n);
    const frac = Math.abs(v % 1) > 0.005;
    return v.toLocaleString('en-US', { minimumFractionDigits: frac ? 2 : 0, maximumFractionDigits: 2 });
  }
  // +1,250 / −300 (the minus is a real minus sign so a number never reads as a dash)
  const signed = (n) => (num(n) > 0.004 ? '+' : num(n) < -0.004 ? '−' : '') + money(Math.abs(num(n)));
  // what a move is, in words: {text, who, small}
  const WORD = {
    sales: 'مبيعات نقدي', customer: 'تحصيل من عميل', vendor: 'دفعة لمورد', drawer_out: 'تسليم الدرج للخزينة', drawer_in: 'استلام من الدرج',
    transfer_out: 'تحويل لخزنة', transfer_in: 'تحويل من خزنة', expense: 'مصروف', other_in: 'حركة داخلة', other_out: 'حركة خارجة',
    // PharmaFly's op 51 = money the owner takes out (owner 2026-11-19: «الدفع لصاحب المنشاه»; the notes say «طاهر», «ام طاهر»…)
    owner: 'لصاحب المنشأة',
  };
  // an «other» move whose PharmaFly operation he named (it keeps its kind; only its words change)
  const OP = {
    // op 50 (owner 2026-11-19): «اسمها دعم من صاحب المنشاه، ساعات بستخدمها للتصحيح عشان لما بيحصل اخطاء دفع مبتتصلحش عالسيستم»
    50: 'دعم من صاحب المنشأة',
    // op 8 (decoded 2026-11-26): PharmaFly corrects a drawer hand-over on the main safe in two rows at the same second (minus the first amount, plus the counted one)
    8: 'تصحيح تسليم الدرج',
  };
  function label(m) {
    const other = m.kind === 'other_in' || m.kind === 'other_out';
    const word = (other && OP[m.op]) || WORD[m.kind] || 'حركة';
    const small = [];
    if (m.kind === 'sales' && m.n) small.push(`${m.n} بيعة`);
    if (m.memo) small.push(m.memo);
    if (other && m.op && !OP[m.op]) small.push(`رقم ${m.op}`);
    return { word, who: m.who || '', small: small.join(' · ') };
  }
  const isTransfer = (k) => k === 'transfer_in' || k === 'transfer_out' || k === 'drawer_in' || k === 'drawer_out';
  const FILTERS = [['all', 'الكل'], ['in', 'داخل'], ['out', 'خارج'], ['sales', 'مبيعات'], ['transfer', 'تحويلات'], ['expense', 'مصاريف']];
  function keep(m, f) {
    if (f === 'in') return num(m.amount) > 0;
    if (f === 'out') return num(m.amount) < 0;
    if (f === 'sales') return m.kind === 'sales';
    if (f === 'transfer') return isTransfer(m.kind);
    if (f === 'expense') return m.kind === 'expense';
    return true;
  }
  const byNewest = (a, b) => String(b.at).localeCompare(String(a.at)) || num(b.id) - num(a.id);
  // the box's moves newest first, each with «after»: the balance after it (counted back from the balance now; only valid when
  // the list holds the newest moves, which is how it is loaded)
  function withBalance(moves, balanceNow) {
    let bal = num(balanceNow);
    return [...(moves || [])].sort(byNewest).map((m) => {
      const out = { ...m, after: Math.round(bal * 100) / 100 };
      bal -= num(m.amount);
      return out;
    });
  }
  const dayOf = (at) => String(at || '').slice(0, 10);
  // moves grouped by day (newest first): [{day, net, moves}]
  function byDay(moves) {
    const out = [];
    for (const m of moves) {
      const d = dayOf(m.at);
      let g = out[out.length - 1];
      if (!g || g.day !== d) { g = { day: d, net: 0, moves: [] }; out.push(g); }
      g.net += num(m.amount);
      g.moves.push(m);
    }
    return out;
  }
  // today's in and out of every box: {accountId: {in, out}}
  function todayTotals(moves) {
    const t = {};
    for (const m of moves || []) {
      const x = (t[m.account_id] = t[m.account_id] || { in: 0, out: 0 });
      if (num(m.amount) >= 0) x.in += num(m.amount); else x.out += -num(m.amount);
    }
    return t;
  }
  const sumBalance = (accounts) => (accounts || []).reduce((s, a) => s + num(a.balance), 0);
  const pad = (n) => String(n).padStart(2, '0');
  // «اليوم» / «امبارح» / «12/11» for a day title (yyyy-mm-dd), counted on the phone's own calendar
  function dayTitle(day, now) {
    const d = new Date(now || Date.now());
    const mk = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
    if (day === mk(d)) return 'النهارده';
    d.setDate(d.getDate() - 1);
    if (day === mk(d)) return 'امبارح';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day || '');
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(day || '');
  }
  // «2:07 م», as on the rest of the system's pages
  const clock = (at) => { const m = /T(\d{2}):(\d{2})/.exec(String(at || '')); return m ? `${Number(m[1]) % 12 || 12}:${m[2]} ${Number(m[1]) < 12 ? 'ص' : 'م'}` : ''; };
  const api = { money, signed, label, keep, withBalance, byDay, todayTotals, sumBalance, dayTitle, clock, isTransfer, FILTERS, WORD };
  root.AskerCashLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the screen ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const db = () => root.AskerApp && root.AskerApp.client;
  let accounts = [], today = [], open = null, moves = [], filter = 'all', loading = false, note = '';
  // «تصحيح حركة الخزنة»: fx = his answers; link = the «دعم» he is tying by hand: {m, rows: null while it loads, out, all, err, busy}; said = the sentence after it
  let fx = { out: {}, said: {} }, link = null, said = null;
  const F = () => root.AskerCashFix, FL = () => root.AskerCashFixLib;
  const acctName = (id) => (accounts.find((a) => String(a.id) === String(id)) || {}).name || '';
  const isSupport = (m) => Number(m.op) === 50 && num(m.amount) > 0;
  // what is known of a move: a «دعم» (whose correction it is, other money, or not said yet) and a move that was corrected
  function fixHtml(m) {
    if (!F()) return '';
    const x = fx.out[String(m.id)];
    if (x) return `<small class="fx-line"><span>رجع منها ${esc(money(x.back))} ج</span> · <span>تصحيح أكّدته إنت</span></small>`;
    if (!isSupport(m)) return '';
    const s = fx.said[String(m.id)], dis = busyFx() ? ' disabled' : '', undo = (t) => `<button type="button" class="fx-link" data-fx-undo="${esc(m.id)}"${dis}>${t}</button>`;
    if (s && s.answer === 'yes') { const o = fx.out[String(s.out_id)]; return `<small class="fx-line"><span>تصحيح أكّدته إنت</span>${o ? ' · ' + F().nameHtml(o) + ' · ' + F().whenHtml(o.at) : ''}</small>${undo('رجّعها زي ما كانت')}`; }
    if (link && String(link.m.id) === String(m.id)) return '';
    return (s ? `<small class="fx-line"><span>فلوس تانية، مش تصحيح</span></small>` : '') + `<button type="button" class="fx-link" data-fx-link="${esc(m.id)}"${dis}>دي تصحيح لحركة…</button>`;
  }
  const busyFx = () => !!(link && link.busy);
  function linkHtml(m) {
    if (!link || String(link.m.id) !== String(m.id)) return '';
    const L = FL(), rows = link.rows, o = rows && rows.find((x) => String(x.id) === String(link.out)), n = link.all ? 60 : 5, dis = link.busy ? ' disabled' : '';
    const list = !rows ? `<p class="hint">${link.err ? 'مقدرتش أجيب الحركات. جرّب تاني.' : 'ثانية واحدة…'}</p>` : !rows.length ? '<p class="hint">مفيش حركة قبلها تكفّي المبلغ ده في آخر سنة.</p>'
      : rows.slice(0, n).map((x) => `<button type="button" class="fx-pick${o === x ? ' on' : ''}" data-fx-pick="${esc(x.id)}" aria-pressed="${o === x}"${dis}><span><b>${F().nameHtml(x)}</b><small>${F().whenHtml(x.at)} · <bdi class="notr">${esc(acctName(x.account_id))}</bdi></small></span><b>${esc(money(x.net))} ج</b></button>`).join('') +
        (rows.length > n ? '<button type="button" class="fx-link" data-fx-more>اعرض أكتر</button>' : '');
    return `<div class="fx-pickbox"><p class="fx-q">رجعت من أنهي حركة؟</p>${list}` + (o ? `<div class="fx-sum">تتحسب ${esc(L.money(num(o.net) - num(m.amount)))} ج بدل ${esc(money(o.net))} ج</div>` : '') +
      (link.msg ? `<p class="status bad">${esc(link.msg)}</p>` : '') +
      (rows && rows.length ? `<button type="button" class="secondary fx-ok" data-fx-ok${o && !link.busy ? '' : ' disabled'}>اربطهم</button>` : '') + `<button type="button" class="secondary" data-fx-cancel${dis}>إلغاء</button></div>`;
  }
  async function startLink(id) {
    const m = moves.find((x) => String(x.id) === String(id));
    if (!m) return;
    const me = link = { m, rows: null, out: null, all: false, err: false, busy: false, msg: '' };
    said = null; draw();
    try { me.rows = await F().choices(m); } catch (e) { me.err = true; }
    if (link === me) draw();
  }
  async function saveLink() {
    const me = link, o = me && me.rows && me.rows.find((x) => String(x.id) === String(me.out));
    if (!o || me.busy) return;
    me.busy = true; me.msg = ''; draw();
    const bad = await F().set([me.m.id], o.id, 'yes');
    if (link !== me) return;
    if (bad) { me.busy = false; me.msg = bad; return draw(); }
    link = null; said = `اتربطت، وبتتحسب ${FL().money(num(o.net) - num(me.m.amount))} ج.`;
    await refix();
  }
  async function undoFix(id) {
    if (busyFx()) return;
    const bad = await F().set([id], null, 'undo');
    link = null; said = null; note = bad;
    await refix();
  }
  async function refix() { try { fx = await F().load(); } catch (e) { /* the marks he had stay; the next «تحديث» reads them */ } draw(); }
  const startOfToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T00:00:00`; };
  const cls = (n) => (num(n) < -0.004 ? 'neg' : 'pos');

  function lastText(at) {
    if (!at) return 'مفيش حركات';
    return `آخر حركة ${dayTitle(dayOf(at))} ${clock(at)}`.trim();
  }
  function drawList() {
    const box = $('csList');
    if (!box) return;
    if (!accounts.length) { box.innerHTML = note ? '' : '<p class="hint">مفيش خزن لسه. اللاب بيبعتها كل شوية.</p>'; return; }
    const tt = todayTotals(today);
    box.innerHTML = `<div class="cs-total"><span>مجموع الأرصدة</span><b class="${cls(sumBalance(accounts))}">${esc(money(sumBalance(accounts)))} ج</b></div>` +
      accounts.map((a) => {
        const x = tt[a.id];
        return `<button type="button" class="cs-box" data-cs-open="${esc(a.id)}"><span class="cs-main"><strong class="notr">${esc(a.name)}</strong>` +
          `<small>${esc(lastText(a.last_at))}</small>` +
          (x && (x.in || x.out) ? `<small class="cs-today">النهارده: داخل ${esc(money(x.in))} · خارج ${esc(money(x.out))}</small>` : '') + '</span>' +
          `<span class="cs-amt ${cls(a.balance)}">${esc(money(a.balance))} ج</span></button>`;
      }).join('');
  }
  function drawStatement() {
    const box = $('csStatement');
    if (!box) return;
    const a = accounts.find((x) => String(x.id) === String(open));
    if (!a) { box.innerHTML = ''; return; }
    const all = withBalance(moves, a.balance);
    const shown = all.filter((m) => keep(m, filter));
    const td = startOfToday().slice(0, 10);
    const tin = all.filter((m) => dayOf(m.at) === td && num(m.amount) > 0).reduce((s, m) => s + num(m.amount), 0);
    const tout = all.filter((m) => dayOf(m.at) === td && num(m.amount) < 0).reduce((s, m) => s - num(m.amount), 0);
    box.innerHTML = `<div class="cs-head"><button type="button" class="secondary small" data-cs-back>رجوع</button><strong class="notr">${esc(a.name)}</strong></div>` +
      `<div class="cs-now"><span>الرصيد دلوقتي</span><b class="${cls(a.balance)}">${esc(money(a.balance))} ج</b></div>` +
      `<div class="cs-sum"><span>النهارده داخل <b class="pos">${esc(money(tin))}</b></span><span>خارج <b class="neg">${esc(money(tout))}</b></span></div>` +
      `<div class="chips cs-filters" role="group" aria-label="نوع الحركة">${FILTERS.map(([k, t]) => `<button type="button" class="chip${filter === k ? ' on' : ''}" data-cs-filter="${k}">${esc(t)}</button>`).join('')}</div>` +
      (said ? `<p class="fx-said"><span>${esc(said)}</span> ${F().DAY_NOTE}</p>` : '') +
      (shown.length ? byDay(shown).map((g) => `<div class="cs-day"><h4>${esc(dayTitle(g.day))} <small class="${cls(g.net)}"><bdi dir="ltr">${esc(signed(g.net))}</bdi></small></h4>` +
        g.moves.map((m) => {
          const l = label(m);
          return `<div class="cs-move"><span class="cs-t">${esc(clock(m.at))}</span><span class="cs-w"><b>${esc(l.word)}${l.who ? ' <bdi class="notr">' + esc(l.who) + '</bdi>' : ''}</b>` +
            (l.small ? `<small>${m.memo ? '<bdi class="notr">' + esc(l.small) + '</bdi>' : esc(l.small)}</small>` : '') + fixHtml(m) + '</span>' +
            `<span class="cs-a"><b class="${cls(m.amount)}"><bdi dir="ltr">${esc(signed(m.amount))}</bdi></b><small>${esc(money(m.after))}</small></span></div>` + linkHtml(m);
        }).join('') + '</div>').join('') : '<p class="hint">مفيش حركات بالنوع ده في آخر حركات الخزنة.</p>') +
      (moves.length >= 400 ? '<p class="hint">ده آخر 400 حركة بس.</p>' : '');
  }
  function draw() {
    const st = $('csStatus');
    if (st) { st.textContent = note; st.className = note ? 'status bad' : 'status'; }
    $('csList')?.classList.toggle('hidden', open != null);
    $('csStatement')?.classList.toggle('hidden', open == null);
    if (open == null) drawList(); else drawStatement();
  }
  const unavailable = (e) => /schema cache|does not exist|Could not find|relation/i.test(String(e && (e.message || e)));
  async function load() {
    if (loading || !db()) return;
    loading = true;
    try {
      const [a, t, f] = await Promise.all([
        db().from('ar_cash_accounts').select('id,name,type,balance,last_at').order('id'),
        db().from('ar_cash_moves').select('id,account_id,at,amount').gte('at', startOfToday()).limit(2000),
        F() ? F().load().catch(() => null) : null,   // (the marks only: the boxes show without them)
      ]);
      if (a.error) throw a.error;
      if (t.error) throw t.error;
      accounts = a.data || []; today = t.data || []; note = ''; if (f) fx = f;
      if (open != null) await loadMoves();
    } catch (e) {
      accounts = []; today = [];
      note = unavailable(e) ? 'الخزن لسه مش متاحة: محتاجة تفعيل على السيرفر الأول.' : 'مقدرتش أجيب الخزن: ' + (e && e.message);
    } finally { loading = false; draw(); }
  }
  async function loadMoves() {
    const { data, error } = await db().from('ar_cash_moves').select('id,account_id,at,op,kind,amount,who,memo,n').eq('account_id', open).order('at', { ascending: false }).order('id', { ascending: false }).limit(400);
    if (error) { note = 'مقدرتش أجيب الحركات: ' + error.message; moves = []; return; }
    moves = data || []; note = '';
  }
  async function openBox(id) {
    open = Number(id); filter = 'all'; moves = []; link = null; said = null; root.AskerTransfer?.hide(); draw();
    try { await loadMoves(); } catch (e) { note = 'مقدرتش أجيب الحركات: ' + (e && e.message); }
    draw();
    root.scrollTo && root.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function bind() {
    $('cashPanel')?.addEventListener('click', (e) => {
      const o = e.target.closest('[data-cs-open]'); if (o) return openBox(o.dataset.csOpen);
      if (e.target.closest('[data-cs-back]')) { open = null; root.AskerTransfer?.show(); draw(); return; }
      const at = (k) => e.target.closest('[data-fx-' + k + ']');
      if (at('link')) return startLink(at('link').dataset.fxLink);
      if (at('undo')) return undoFix(at('undo').dataset.fxUndo);
      if (link && !link.busy) {
        if (at('pick')) { link.out = at('pick').dataset.fxPick; link.msg = ''; return draw(); }
        if (at('more')) { link.all = true; return draw(); }
        if (at('ok')) return saveLink();
        if (at('cancel')) { link = null; return draw(); }
      }
      const f = e.target.closest('[data-cs-filter]'); if (f) { filter = f.dataset.csFilter; draw(); }
    });
    $('csRefresh')?.addEventListener('click', load);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();
  // opening the tab always starts on the list (and reads the latest)
  root.AskerCash = { open: () => { open = null; root.AskerTransfer?.show(); load(); draw(); }, list: () => accounts };   // «🔁 تحويل بين الخزن» (ar/transfer.js) sits above the list
})(typeof window === 'undefined' ? globalThis : window);
