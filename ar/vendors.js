/* «الحسابات ← الموردين» (owner 2026-11-14: «حسابات الموردين وحركة الحساب والقدرة على ان انا اعرف في صنف معين جاي من مين امتى
   وامتى وامتى … بتاريخ ايه وصلاحية ايه … المرتجعات لكل مورد من تاريخ معين»; mockup mockups\suppliers_2026-11-14.png).
   Three places:
   - the suppliers: what we owe all of them, and each one's balance, last invoice and last payment;
   - a supplier's statement from a date to a date: all / invoices / returns / payments, the balance after each move, a tap
     opens an invoice's items, the returns show their items with the expiry;
   - «الصنف ده جه من مين؟»: every purchase of one item since 2018 (supplier, quantity + bonus, discount, expiry), its last
     year and its best buy.
   Data: ar_vendors / ar_vendor_moves (migration 202611142000), sent by the laptop (Store\SYNC_VENDORS.ps1, read only on
   PharmaFly). Balance = Σ AmountAdjustment + Σ payments (checked against PharmaFly's screen: AMG 96,422.75). Nothing is
   written to PharmaFly from here. The owner keeps up to three numbers per company (telesales: orders and «طلب مش موجود»; distributor: the returns statement; accountant: the
   account statement) in ar_vendor_contacts, picked from his number book (2026-11-20, migration 202611201700); WhatsApp opens on the number, he presses send. */
(function (root) {
  'use strict';

  // ---------- pure helpers (also used by tests/vendors.cjs) ----------
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  function money(n) {
    const v = Math.abs(num(n)) < 0.005 ? 0 : num(n);
    const frac = Math.abs(v % 1) > 0.005;
    return v.toLocaleString('en-US', { minimumFractionDigits: frac ? 2 : 0, maximumFractionDigits: 2 });
  }
  const pad = (n) => String(n).padStart(2, '0');
  function parseAt(s) {
    const m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d))?/.exec(String(s || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : null;
  }
  const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dateOnly = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function dayText(s, now) {
    const t = parseAt(s);
    if (!t) return '';
    const diff = Math.round((dayStart(now || new Date()) - dayStart(t)) / 864e5);
    if (diff === 0) return 'النهارده';
    if (diff === 1) return 'امبارح';
    return `${pad(t.getDate())}/${pad(t.getMonth() + 1)}/${t.getFullYear()}`;
  }
  const expText = (x) => { const m = /^(\d{4})-(\d\d)/.exec(String(x || '')); return m ? `${m[2]}/${m[1]}` : '—'; };
  // the balance: what we owe him, or what he owes us
  function balanceText(b) {
    const v = num(b);
    if (v > 0.5) return { cls: 'owe', text: money(v) };
    if (v < -0.5) return { cls: 'ok', text: 'لينا ' + money(-v) };
    return { cls: 'zero', text: 'خالص' };
  }
  // the default statement range: from the first of last month to today
  function defaultRange(now) {
    const t = dayStart(now || new Date());
    return { from: dateOnly(new Date(t.getFullYear(), t.getMonth() - 1, 1)), to: dateOnly(t) };
  }
  // The dates he chose are kept on his phone (owner 2026-11-14). An «until» that was TODAY when he chose is kept as «until today»: stored as a fixed
  // day it froze there and hid every invoice after it (2026-11-19: the 3,500 invoice of 15/11 of صيدليه دكتور احمد رمضان was in the database and in the
  // balance but not in its statement). A past day he picked on purpose stays; a save from before this has no mark and is read as «until today».
  function saveRange(r, now) { return { from: r.from, to: r.to, open: String(r.to) >= dateOnly(dayStart(now || new Date())) }; }
  function restoreRange(raw, now) {
    if (!raw || !raw.from || !raw.to) return null;
    return raw.open === false ? { from: raw.from, to: raw.to } : { from: raw.from, to: dateOnly(dayStart(now || new Date())) };
  }
  // the day of the supplier's last invoice when it is AFTER the dates shown (the statement cannot show it), else null
  function lateInvoice(v, r) {
    const d = parseAt(v && v.last_invoice_at), a = parseAt(r && r.from), b = parseAt(r && r.to);
    if (!d || !a || !b) return null;
    const hi = a <= b ? b : a;
    return dayStart(d) > dayStart(hi) ? dateOnly(dayStart(d)) : null;
  }
  // dates of the inputs → [from, to) as the server's times
  function rangeArgs(r) {
    const a = parseAt(r && r.from), b = parseAt(r && r.to);
    if (!a || !b) return null;
    const lo = a <= b ? a : b, hi = a <= b ? b : a;
    const next = new Date(hi.getFullYear(), hi.getMonth(), hi.getDate() + 1);
    return { from: dateOnly(lo) + 'T00:00:00', to: dateOnly(next) + 'T00:00:00' };
  }
  // a purchase line in words: «10 + 1 بونص», «2 وحدة»
  function qtyText(l) {
    const p = Math.round(num(l.p) * 100) / 100, u = Math.round(num(l.u) * 100) / 100, b = Math.round(num(l.b) * 100) / 100;
    const bits = [];
    if (p) bits.push(String(p));
    if (u) bits.push(`${u} وحدة`);
    let s = bits.join(' + ') || '0';
    if (b) s += ` + ${b} بونص`;
    return s;
  }
  // a line's value at cost: (packs + units / units in a pack) × cost of a pack
  const lineValue = (l) => (num(l.p) + num(l.u) / (num(l.k) > 0 ? num(l.k) : 1)) * num(l.c);
  // the suppliers' list: this year's (a move in the last 365 days, or a balance) or all; biggest balance first
  function pickVendors(list, view, now) {
    const cut = new Date((now || new Date()).getTime() - 365 * 864e5);
    const recent = (v) => Math.abs(num(v.balance)) > 0.5 || [v.last_invoice_at, v.last_payment_at].some((x) => { const t = parseAt(x); return t && t >= cut; });
    const rows = (list || []).filter((v) => view === 'all' || recent(v));
    return rows.sort((a, b) => num(b.balance) - num(a.balance) || String(a.name).localeCompare(String(b.name)));
  }
  function totals(list, now) {
    const cut = new Date((now || new Date()).getTime() - 365 * 864e5);
    let owed = 0, n = 0;
    for (const v of list || []) {
      if (num(v.balance) > 0.5) owed += num(v.balance);
      const t = parseAt(v.last_invoice_at);
      if (t && t >= cut) n++;
    }
    return { owed: Math.round(owed * 100) / 100, year: n };
  }
  const KIND = { purchase: 'فاتورة شرا', return: 'مرتجع', payment: 'دفعة' };
  // the supplier's personal link (owner 2026-11-19): his own statement page, supplier.html#v=<secret> (migration 202611192000); the owner sends it on WhatsApp
  function linkUrl(base, token) { return new URL('supplier.html#v=' + token, String(base || '').replace(/#.*$/, '')).href; }
  function linkMessage(name, url) {
    return [
      'أهلًا بحضرتكم 🌿',
      `ده رابط كشف حساب شركة ${String(name || '').trim()} عند صيدلية عسكر من أول تعامل:`,
      'فيه الفواتير والأصناف (بصورها وأسعارها وخصوماتها وصلاحياتها) والمرتجعات والمدفوعات.',
      url,
      'ثبّتوه على الموبايل وراجعوه، وأي فرق عن دفاترنا قولوا لنا عليه.',
      'الرابط ده للشركة بس، ما تبعتوهوش لحد.',
    ].join('\n');
  }
  // ---- the company's three numbers (owner 2026-11-20: «تليسيلز هنطلب منه، موزع هنبعتله بيان مرتجعات، محاسب نبعتله كشف حساب ونحدث منه قايمة المخزن»; migration 202611201700) ----
  // [role, label, what it is for]; the numbers are picked from his number book (ar_contacts), owner only
  const VN_ROLES = [['telesales', 'التليسيلز', 'الطلبات و«طلب مش موجود»'], ['distributor', 'الموزع', 'بيان المرتجعات'], ['accountant', 'المحاسب', 'كشف الحساب وقايمة المخزن']];
  const WL = () => root.AskerWaitLib || null;   // the number book's helpers (ar/waitlist.js)
  const keyOf = (s) => (WL() ? WL().nameKey(s) : String(s || '').toLowerCase());
  // words that do not tell one company from another (written the way keyOf writes them)
  const VN_STOP = ['pharma', 'pharm', 'pharmacy', 'co', 'company', 'for', 'drug', 'drugs', 'medical', 'شركة', 'شركه', 'مخزن', 'صيدلية', 'صيدليه', 'الدكتور', 'دكتور', 'مستحضرات', 'للمستحضرات', 'للادوية', 'الادوية', 'ادوية', 'فارما', 'مكتب', 'موزع', 'للتجارة', 'التجارة', 'للتوزيع', 'والتوزيع', 'مصر'];
  let stopSet = null;
  const stops = () => stopSet || (stopSet = new Set(VN_STOP.map(keyOf)));
  // the words of a company's name that point to it («رضا عطية» → رضا، عطيه; «IBN SINA 1» → ibn، sina): no short words, no numbers, no «شركة / صيدلية …»
  function vendorTokens(v) {
    return [...new Set(keyOf(v && v.name).split(' ').filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !stops().has(w)))];
  }
  // the contacts in the book that fit a company by name: every word of a one- or two-word name, two words of a longer one (or its short code as a whole word); the best fit first
  function suggestFor(book, v, limit) {
    const toks = vendorTokens(v), short = keyOf(v && v.short), need = Math.min(2, toks.length);
    if (!book || (!toks.length && short.length < 4)) return [];
    const scored = [];
    for (const c of book.list) {
      const n = toks.filter((t) => c.key.includes(t)).length;
      if ((toks.length && n >= need) || (short.length >= 4 && (' ' + c.key + ' ').includes(' ' + short + ' '))) scored.push({ c, n });
    }
    scored.sort((a, b) => b.n - a.n || a.c.name.length - b.c.name.length);
    return scored.slice(0, limit || 10).map((x) => x.c);
  }
  // the job a contact's name points to (accountant, telesales, distributor); null when the name does not say
  function guessRole(name) {
    const k = keyOf(name);
    if (/محاسب|حسابات|mhasb|mhasp|accountant|accounts?\b/.test(k)) return 'accountant';
    if (/تليسيلز|تلي سيلز|تيلي سيلز|telesales|tele sales|telesale/.test(k)) return 'telesales';
    if (/موزع|مندوب|مخزن|mwz3|mwaz3|\brep\b|delivery/.test(k)) return 'distributor';
    return null;
  }
  // the contacts that fit what he typed (every word in the name, or digits in the number), by name
  const findInBook = (book, q, limit) => (WL() && book ? WL().bookView(book, 'all', q).slice(0, limit || 10) : []);
  // the people saved in «الوارد ← الشركات» (ar_suppliers; owner 2026-11-20: «الطبيعي ان السيلز هو اللي هيبعت الوارد وينفذ الطلبيات مش الشركة نفسها»): each is a sales person with his number.
  // A number as the book writes it (201xxxxxxxxx → 01xxxxxxxxx); the ones that fit the company's name first, the rest by name
  const normBook = (p) => { const d = String(p || '').replace(/\D/g, ''); return /^201\d{9}$/.test(d) ? d.slice(1) : /^\d{8,15}$/.test(d) ? d : ''; };
  function inboxPeople(rows, v) {
    const toks = vendorTokens(v), short = keyOf(v && v.short), out = [];
    for (const r of rows || []) {
      const phone = normBook(r && r.phone), key = keyOf(r && r.name);
      if (!phone || !key) continue;
      const fit = toks.filter((t) => key.includes(t)).length + (short.length >= 4 && (' ' + key + ' ').includes(' ' + short + ' ') ? 1 : 0);
      out.push({ phone, name: String(r.name), key, kind: 'other', private: false, fit });
    }
    return out.sort((a, b) => b.fit - a.fit || a.name.localeCompare(b.name, 'ar'));
  }
  // a number as WhatsApp wants it (a mobile 01… gets 20 in front)
  const waDigits = (p) => { const d = String(p || '').replace(/\D/g, ''); return /^01\d{9}$/.test(d) ? '2' + d : /^\d{8,15}$/.test(d) ? d : ''; };
  // a number he TYPES (owner 2026-11-21: «مش عارف اضيف رقم المخزن … مش عارف اضيف رقم واحد منهم»: the picker only offered people already in «الوارد» or in his phone's book):
  // Arabic digits, spaces, dashes, brackets, +20 and 0020 are fine; the phone comes back as the book writes it (01xxxxxxxxx) and a name (may be empty); null when it is not a number (8 to 15 digits)
  function typedPerson(phoneText, nameText) {
    const AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹';
    const digits = String(phoneText || '').replace(/[٠-٩۰-۹]/g, (c) => String(AR.includes(c) ? AR.indexOf(c) : FA.indexOf(c))).replace(/[\s\-().]/g, '').replace(/^\+/, '').replace(/^00/, '');
    const phone = /^\d+$/.test(digits) ? normBook(digits) : '';
    if (!phone) return null;
    return { phone, name: String(nameText || '').replace(/\s+/g, ' ').trim().slice(0, 120) };
  }
  // what the number picker shows for a company (one place for the company's card and the missing-item form): the people saved in «الوارد» (the company's own first; a search covers them)
  // and the contacts of the book (a suggestion from the name, or a search); book = null when the book is not loaded; nIn / nBk cap the two lists
  function pickList(inbox, book, v, q, nIn, nBk) {
    const s = String(q || '').trim(), search = s.length >= 2, ib = inbox || [];
    const inRows = search && WL() ? WL().bookView({ list: ib }, 'all', s).slice(0, nIn || 10) : ib.slice(0, nIn || 13);
    const inPhones = new Set(ib.map((c) => c.phone));
    const bk = book ? (search ? findInBook(book, s, nBk || 10) : suggestFor(book, v, nBk || 10)).filter((c) => !inPhones.has(c.phone)) : null;
    return { inbox: inRows, book: bk, search };
  }
  const api = { money, parseAt, dayText, expText, balanceText, defaultRange, saveRange, restoreRange, lateInvoice, rangeArgs, qtyText, lineValue, pickVendors, totals, linkUrl, linkMessage, KIND,
    VN_ROLES, vendorTokens, suggestFor, guessRole, findInBook, waDigits, normBook, inboxPeople, typedPerson, pickList };
  root.AskerVendorsLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the place ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const db = () => root.AskerApp && root.AskerApp.client;
  const PAGE = 100, FRESH_MS = 5 * 60 * 1000;
  let list = null, loadedAt = 0, loading = null, view = 'year', failText = '';
  let st = null;       // the open statement: { v, range, kind, rows, done, busy, sum, open:Set, seq }
  // the dates he chose stay (owner 2026-11-14: «اما باجي اغير التاريخ … ما بيثبت … بيرجع تاني على اللي انت حاطه»): for the
  // next supplier too and after the page opens again (kept on this phone only)
  const RANGE_KEY = 've-range';
  let lastRange = null;
  try { const r = restoreRange(JSON.parse(localStorage.getItem(RANGE_KEY) || 'null')); if (r && rangeArgs(r)) lastRange = r; } catch (e) {}
  let it = null;       // the item history: { item, kind, rows, done, busy, sum }
  const names = new Map(), findState = { seq: 0, timer: null, hits: [] };
  const missing = (e) => /schema cache|does not exist|Could not find/i.test(String(e && (e.message || e)));
  const vendorOf = (id) => (list || []).find((v) => String(v.id) === String(id));
  const vendorName = (id) => { const v = vendorOf(id); return v ? (v.short || v.name) : '#' + id; };

  function show(which) {
    $('veListView')?.classList.toggle('hidden', which !== 'list');
    $('veSt')?.classList.toggle('hidden', which !== 'st');
    $('veItem')?.classList.toggle('hidden', which !== 'item');
  }
  // ---------- the suppliers ----------
  async function loadList() {
    const { data, error } = await db().from('ar_vendors').select('id,name,short,active,balance,invoices,last_invoice_at,last_payment_at,last_payment').order('id').range(0, 4999);
    if (error) throw error;
    return data || [];
  }
  async function open(force) {
    bind();
    if (!db()) return;
    if (!force && list && Date.now() - loadedAt < FRESH_MS) { drawList(); return; }
    if (loading) return loading;
    loading = (async () => {
      if (!list) drawList();
      try { list = await loadList(); loadedAt = Date.now(); failText = ''; }
      catch (e) { list = null; failText = missing(e) ? 'الموردين لسه مش متاحين: محتاج تفعيل على السيرفر الأول.' : 'مقدرتش أجيب الموردين: ' + (e && e.message); }
      finally { loading = null; drawList(); }
    })();
    return loading;
  }
  function drawList() {
    const el = $('veRows');
    if (!el) return;
    if (!st && !it) show('list');
    const stEl = $('veStatus');
    if (failText) { stEl.textContent = failText; stEl.className = 'status bad'; el.innerHTML = ''; $('veTotal').innerHTML = ''; return; }
    if (!list) { stEl.textContent = 'بيجيب الموردين…'; stEl.className = 'status'; el.innerHTML = ''; return; }
    stEl.textContent = ''; stEl.className = 'status';
    const t = totals(list);
    $('veTotal').innerHTML = `<div class="ve-total"><span>علينا للموردين كلهم:</span> <b dir="ltr">${esc(money(t.owed))}</b> <span>ج</span><small><span>${esc(t.year)}</span> <span>مورد اتعاملنا معاهم السنة دي</span></small></div>`;
    document.querySelectorAll('[data-ve-view]').forEach((b) => b.classList.toggle('on', b.dataset.veView === view));
    // «🎤 دوّر على مورد» (owner 2026-11-23: «وعاوز مايك للعملا و مايك للموردين»): a name typed or said looks in ALL the suppliers, the closest first
    const qBox = $('veNameQ'), q = qBox ? qBox.value.trim() : '', F = root.AskerFuzzy;
    const rows = q.length >= 2 && F ? F.rank(q, pickVendors(list, 'all'), (v) => [F.fold(v.name), F.fold(v.short || ''), F.arabize ? F.fold(F.arabize(v.name)) : ''], 60) : pickVendors(list, view);
    if (q.length >= 2 && !rows.length) { el.innerHTML = '<p class="status">مفيش مورد بالاسم ده.</p>'; return; }
    el.innerHTML = rows.length ? rows.map((v) => {
      const b = balanceText(v.balance);
      const pay = v.last_payment_at ? `<span>آخر دفعة</span> <span>${esc(dayText(v.last_payment_at))}</span>${num(v.last_payment) ? ` (<span dir="ltr">${esc(money(v.last_payment))}</span>)` : ''}` : '<span>مفيش دفعات</span>';
      return `<button type="button" class="ve-row" data-ve-open="${esc(v.id)}"><span class="ve-r1"><span class="notr">${esc(v.name)}</span>${v.short ? ` <small dir="ltr">(${esc(v.short)})</small>` : ''}<b class="ve-bal ${b.cls}" dir="auto">${esc(b.text)}</b></span>` +
        `<span class="ve-r2">${v.last_invoice_at ? `<span>آخر فاتورة</span> <span>${esc(dayText(v.last_invoice_at))}</span>` : '<span>مفيش فواتير</span>'} · ${pay}</span></button>`;
    }).join('') : '<p class="status">مفيش موردين اتعاملنا معاهم السنة دي.</p>';
  }

  // ---------- a supplier's statement ----------
  async function itemNames(ids) {
    const need = [...new Set(ids)].filter((i) => !names.has(String(i)));
    for (let i = 0; i < need.length; i += 200) {
      const part = need.slice(i, i + 200);
      const { data } = await db().from('ar_store_items').select('id,name,arabic_name').in('id', part);
      for (const r of data || []) names.set(String(r.id), r);
      for (const x of part) if (!names.has(String(x))) names.set(String(x), { id: x, name: '#' + x });
    }
  }
  async function loadMoves(more) {
    const me = st;
    if (!me || (more && (me.busy || me.done))) return;
    const r = rangeArgs(me.range);
    if (!r) return;
    // a new range or kind replaces a load still on its way (its answer is dropped)
    const token = (me.seq = (me.seq || 0) + 1);
    me.busy = true; me.error = ''; drawSt(true);
    try {
      let q = db().from('ar_vendor_moves').select('id,at,kind,code,inv_date,amount,total,balance,lines')
        .eq('vendor_id', me.v.id).gte('at', r.from).lt('at', r.to);
      if (me.kind) q = q.eq('kind', me.kind);
      const from = more ? me.rows.length : 0;
      const tasks = [q.order('at', { ascending: false }).order('id', { ascending: false }).range(from, from + PAGE - 1)];
      if (!more) tasks.push(db().rpc('ar_vendor_period', { p_vendor: me.v.id, p_from: r.from, p_to: r.to }));
      const [res, sum] = await Promise.all(tasks);
      if (res.error) throw res.error;
      if (st !== me || me.seq !== token) return;
      const got = res.data || [], had = new Set(me.rows.map((m) => m.id));
      me.rows = more ? me.rows.concat(got.filter((m) => !had.has(m.id))) : got;   // a move that arrived meanwhile pushes the pages by one
      me.done = got.length < PAGE;
      if (!more) me.sum = sum && !sum.error ? sum.data : null;
      // the returns show their items at once; the names of every line shown
      await itemNames(me.rows.flatMap((m) => (m.lines || []).map((l) => l.i)));
    } catch (e) {
      if (st === me && me.seq === token) me.error = missing(e) ? 'الموردين لسه مش متاحين: محتاج تفعيل على السيرفر الأول.' : 'مقدرتش أجيب الحركة: ' + (e && e.message);
    } finally {
      if (st === me && me.seq === token) { me.busy = false; drawSt(true); }
    }
  }
  // a payment of his has just shown in the pharmacy's data: the balance and the movement are read again, what he is typing stays
  async function paidNow() {
    const me = st;
    try { list = await loadList(); loadedAt = Date.now(); } catch (e) { return; }
    if (!me || st !== me) return;
    st.v = vendorOf(me.v.id) || me.v;
    root.AskerVendorPay?.update(st.v);
    drawSt(true); loadMoves(false);
  }
  function openStatement(id) {
    const v = vendorOf(id);
    if (!v) return;
    st = { v, range: lastRange ? { from: lastRange.from, to: lastRange.to } : defaultRange(), kind: null, rows: [], done: false, busy: false, sum: null, open: new Set(), seq: 0, link: undefined,
      nums: null, numsOff: false, pick: false, pq: '', book: null, numsBusy: false, numsMsg: '' };
    it = null;
    show('st');
    $('veFrom').value = st.range.from; $('veTo').value = st.range.to;
    drawSt();
    root.AskerDrawdown?.show(v);   // «⬇ تنزيل من الحساب» (ar/drawdown.js): shows on the Pharma Mall account only
    root.AskerVendorPay?.show(v, paidNow);   // «💸 ادفعله» (ar/vendorpay.js)
    loadMoves(false);
    loadLink(st);
    loadNums(st);
    try { history.pushState({ ve: ++pushed }, ''); } catch (e) {}
  }
  // ---------- the supplier's personal link (owner 2026-11-19: «ابعت لهم رابط للصفحة زيهم زي العملاء»; owner only) ----------
  const ownerHere = () => !(root.AskerStaff && root.AskerStaff.isStaff && root.AskerStaff.isStaff());
  const tr = (s) => (root.AskerI18n && root.AskerI18n.lang && root.AskerI18n.lang() === 'en' ? root.AskerI18n.translate(s) : s);
  const errText = (e) => (e && e.message) || String(e);
  function whenText(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return `${dayText(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  async function loadLink(me) {
    try {
      const { data, error } = await db().from('ar_vendor_links').select('token,created_at,last_seen_at,seen_count').eq('vendor_id', me.v.id).maybeSingle();
      if (error) throw new Error(error.message || String(error));
      me.link = data || null; me.linkOff = false;
    } catch (e) {
      me.link = null; me.linkOff = true; // the table is not on the server (yet)
    }
    if (st === me) drawSt();
  }
  // the company's accountant gets his statement (owner 2026-11-20): WhatsApp opens on his number with the message ready; with no number saved the chat list opens and he picks the chat
  function openLinkChat(me, token) {
    const t = linkMessage(me.v.name, linkUrl(location.href, token));
    const to = me.nums && me.nums.accountant ? me.nums.accountant.phone : '';
    if (root.AskerApp && root.AskerApp.openWhatsApp) root.AskerApp.openWhatsApp(t, to);
    else root.open('https://wa.me/' + waDigits(to) + '?text=' + encodeURIComponent(t), '_blank');
  }
  // ---------- the company's three numbers (owner only; migration 202611201700) ----------
  async function loadNums(me) {
    if (!ownerHere() || !db()) return;
    try {
      const { data, error } = await db().from('ar_vendor_contacts').select('role,phone,name').eq('vendor_id', me.v.id);
      if (error) throw error;
      me.nums = {};
      for (const r of data || []) me.nums[r.role] = { phone: String(r.phone), name: r.name || '' };
      me.numsOff = false;
    } catch (e) {
      me.nums = null; me.numsOff = true; // the table is not on the server (yet)
    }
    if (st === me) drawSt();
  }
  // one person with the three jobs to tap; the job his name says (an inbox person: telesales unless his name says otherwise) is highlighted
  const sgRow = (me, c, inboxPerson) => {
    // an inbox person is a sales person even when his name starts with «مخزن» («مخزن رضا عطيه (احمد)»): only «محاسب» in his name says otherwise
    const g = inboxPerson ? (guessRole(c.name) === 'accountant' ? 'accountant' : 'telesales') : guessRole(c.name);
    return `<div class="vn-sg"><div class="vn-who"><b class="notr">${esc(c.name)}</b><small dir="ltr"><bdi class="notr">${esc(c.phone)}</bdi></small></div>` +
      VN_ROLES.map(([k, label]) => `<button type="button" class="vn-pk${g === k ? ' guess' : ''}${me.nums[k] && me.nums[k].phone === c.phone ? ' on' : ''}" data-vn-set="${k}" data-phone="${esc(c.phone)}">${esc(label)}</button>`).join('') + '</div>';
  };
  // the picker: first the people saved in «الوارد» (the sales people, the company's name first), then the number book
  function pickRows() {
    const me = st, q = me.pq.trim(), L = pickList(me.inbox || [], me.book, me.v, q);
    let html = '';
    if (L.inbox.length) html += `<p class="vn-h">مسجلين في «الوارد»: بيبعتوا القوايم وبينفذوا الطلبيات</p>` + L.inbox.map((c) => sgRow(me, c, true)).join('');
    if (!L.book) return html + `<p class="hint">${esc(me.bookFail ? 'دفتر الأرقام مش متاح دلوقتي.' : 'بحمّل دفترك…')}</p>`;
    if (L.book.length) return html + (L.inbox.length ? '<p class="vn-h">من دفترك</p>' : '') + L.book.map((c) => sgRow(me, c)).join('');
    return html + (L.inbox.length ? '' : `<p class="hint">${esc(L.search ? 'مفيش حد بالاسم ده في دفترك.' : 'مالقيتش حد بالاسم ده في دفترك: دوّر بالاسم أو الرقم.')}</p>`);
  }
  // «أو اكتب الرقم»: a number that is not in his phone or in «الوارد»; the name is optional, one tap on the job saves it (the typed text stays in the state, the card is redrawn)
  const typedHtml = () => '<p class="vn-h">أو اكتب الرقم</p>' +
    `<div class="vn-typed"><input id="vnTP" type="tel" dir="ltr" inputmode="tel" placeholder="01xxxxxxxxx" aria-label="رقم الموبايل" value="${esc(st.tp || '')}" autocomplete="off" />` +
    `<input id="vnTN" type="text" maxlength="80" placeholder="الاسم (اختياري)" aria-label="الاسم" value="${esc(st.tn || '')}" autocomplete="off" /></div>` +
    '<div class="vn-sg"><span class="hint">دوس على وظيفته:</span>' + VN_ROLES.map(([k, label]) => `<button type="button" class="vn-pk" data-vn-typed="${k}">${esc(label)}</button>`).join('') + '</div>';
  const pickHtml = () => '<div class="vn-pick"><p class="hint">دوس على وظيفة الرقم. المقترح من الاسم بلون مميز، والقرار ليك.</p>' +
    `<input id="vnQ" type="search" placeholder="دوّر في دفترك بالاسم أو الرقم" aria-label="دوّر في دفترك بالاسم أو الرقم" value="${esc(st.pq)}" autocomplete="off" /><div id="vnRows">${pickRows()}</div>` +
    typedHtml() + '<button type="button" class="linklike" data-vn-pick-close>قفل</button></div>';
  function numsHtml() {
    if (!st || !ownerHere() || st.numsOff || !st.nums) return '';
    const slots = VN_ROLES.map(([k, label, use]) => {
      const n = st.nums[k];
      return `<div class="vn-slot${n ? ' set' : ''}"><div class="vn-lab"><b>${esc(label)}</b> <small>${esc(use)}</small></div>` +
        (n ? `<div class="vn-val"><span class="notr">${esc(n.name || '')}</span><span class="vn-num" dir="ltr"><bdi class="notr">${esc(n.phone)}</bdi></span><button type="button" class="linklike" data-vn-clear="${k}">شيله</button></div>` : '<div class="vn-val vn-none">لسه ما اتحددش</div>') + '</div>';
    }).join('');
    return `<div class="vn-card"><h3>📇 أرقام الشركة</h3>${slots}` + (st.pick ? pickHtml() : '<button type="button" class="secondary small" data-vn-pick>+ ضيف رقم</button>') +
      (st.numsMsg ? `<p class="status bad">${esc(st.numsMsg)}</p>` : '') + '</div>';
  }
  async function openPick() {
    const me = st;
    if (!me || !me.nums) return;
    me.pick = true; me.pq = ''; drawSt();
    // the people saved in «الوارد» (a few rows) and the number book (a few thousand), both read when the picker opens
    const loadInbox = async () => {
      try {
        const { data, error } = await db().from('ar_suppliers').select('name,phone').order('name');
        me.inbox = error ? [] : inboxPeople(data, me.v);
      } catch (e) { me.inbox = []; }
    };
    const loadBook = async () => {
      if (me.book) return;
      try { me.book = (root.AskerWait && root.AskerWait.book ? await root.AskerWait.book() : null); me.bookFail = !me.book; }
      catch (e) { me.book = null; me.bookFail = true; }
    };
    if (!me.inbox) await loadInbox();
    if (st === me) drawSt(true);
    await loadBook();
    if (st === me) drawSt(true);
  }
  function setNum(role, phone) {
    // the person: an inbox person (his name as saved there) or a contact of the book
    const me = st, c = me ? (me.inbox || []).find((x) => x.phone === phone) || (me.book ? me.book.byPhone.get(phone) : null) : null;
    return savePerson(role, c);
  }
  // a number he typed: the phone must be a number (8 to 15 digits), the name may stay empty
  function setTyped(role) {
    const me = st;
    if (!me || me.numsBusy) return;
    const c = typedPerson(me.tp, me.tn);
    if (!c) { me.numsMsg = 'الرقم لازم يكون أرقام بس، من 8 لـ 15 رقم.'; drawSt(); return; }
    return savePerson(role, c, true);
  }
  async function savePerson(role, c, typed) {
    const me = st;
    if (!me || !c || me.numsBusy || !VN_ROLES.some((r) => r[0] === role)) return;
    me.numsBusy = true; me.numsMsg = '';
    try {
      const { error } = await db().from('ar_vendor_contacts').upsert({ vendor_id: me.v.id, role, phone: c.phone, name: c.name ? c.name.slice(0, 120) : null, updated_at: new Date().toISOString() }, { onConflict: 'vendor_id,role' });
      if (error) throw error;
      me.nums[role] = { phone: c.phone, name: c.name };
      if (typed) { me.tp = ''; me.tn = ''; }   // saved: the boxes are empty for the next one
    } catch (e) { me.numsMsg = 'ماتحفظش: ' + errText(e); }
    me.numsBusy = false;
    if (st === me) drawSt();
  }
  async function clearNum(role) {
    const me = st;
    if (!me || !me.nums || me.numsBusy || !me.nums[role]) return;
    me.numsBusy = true; me.numsMsg = '';
    try {
      const { error } = await db().from('ar_vendor_contacts').delete().eq('vendor_id', me.v.id).eq('role', role);
      if (error) throw error;
      delete me.nums[role];
    } catch (e) { me.numsMsg = 'ماتشالش: ' + errText(e); }
    me.numsBusy = false;
    if (st === me) drawSt();
  }
  async function makeLink(me, fresh) {
    const { data, error } = await db().rpc('ar_vendor_link', { p_vendor: me.v.id, p_new: !!fresh });
    if (error) throw new Error(error.message || String(error));
    if (!data || !data.ok || !data.token) throw new Error((data && data.error) || 'مفيش رابط');
    me.link = fresh || !me.link ? { token: data.token, created_at: new Date().toISOString(), last_seen_at: null, seen_count: 0 } : Object.assign(me.link, { token: data.token });
    return data.token;
  }
  async function sendLink(fresh) {
    const me = st;
    if (!me || me.linkBusy) return;
    if (fresh && me.link && !root.confirm(tr('الرابط القديم هيبطل على طول، وهيتبعتله رابط جديد. أكمّل؟'))) return;
    // the same link again: WhatsApp opens at once
    if (!fresh && me.link && me.link.token) {
      openLinkChat(me, me.link.token);
      Object.assign(me, { linkMsg: 'اتفتحت محادثته في الواتس ومعاها رابطه: دوس إرسال هناك.', linkBad: false });
      drawSt();
      return;
    }
    me.linkBusy = true; me.linkMsg = ''; drawSt();
    try {
      const token = await makeLink(me, fresh);
      openLinkChat(me, token);
      Object.assign(me, { linkMsg: 'اتفتحت محادثته في الواتس ومعاها رابطه: دوس إرسال هناك.', linkBad: false });
    } catch (e) {
      Object.assign(me, { linkMsg: 'الرابط ما اتعملش: ' + errText(e), linkBad: true });
    } finally {
      me.linkBusy = false;
      if (st === me) drawSt();
    }
  }
  // «👁 شوف صفحته»: his page as he sees it, in a new tab; nothing is sent to him, and the server is told it is a look (the pharmacy's phone is signed in)
  async function viewPage() {
    const me = st;
    if (!me || me.linkBusy) return;
    const go = (w, token) => { const url = linkUrl(location.href, token); if (w && !w.closed) w.location.href = url; else root.open(url, '_blank'); };
    const w = root.open('', '_blank');
    if (me.link && me.link.token) { go(w, me.link.token); return; }
    me.linkBusy = true; me.linkMsg = ''; drawSt();
    try {
      go(w, await makeLink(me, false));
    } catch (e) {
      if (w && !w.closed) w.close();
      Object.assign(me, { linkMsg: 'الصفحة ما اتفتحتش: ' + errText(e), linkBad: true });
    } finally {
      me.linkBusy = false;
      if (st === me) drawSt();
    }
  }
  function linkHtml() {
    if (!st || !ownerHere() || st.linkOff || st.link === undefined) return '';
    const l = st.link;
    const seen = !l ? 'لسه ما اتبعتلوش رابط' : l.last_seen_at ? `فتح رابطه: ${whenText(l.last_seen_at)}` : 'لسه ما فتحش رابطه';
    return '<div class="cu-link">' +
      `<button type="button" class="cu-send" data-ve-link-send${st.linkBusy ? ' disabled' : ''}>🔗 ابعتله رابط حسابه على الواتس</button>` +
      `<button type="button" class="secondary cu-view" data-ve-link-view${st.linkBusy ? ' disabled' : ''}>👁 شوف صفحته</button>` +
      (st.nums && st.nums.accountant ? `<div class="cu-link-seen"><span>هيروح للمحاسب:</span> <b class="notr">${esc(st.nums.accountant.name || st.nums.accountant.phone)}</b></div>` : '') +
      `<div class="cu-link-seen"><span>${esc(seen)}</span>${l ? '<button type="button" class="linklike" data-ve-link-new>🔄 رابط جديد</button>' : ''}</div>` +
      (st.linkMsg ? `<p class="status cu-note ${st.linkBad ? 'bad' : 'good'}">${esc(st.linkMsg)}</p>` : '') +
      '</div>';
  }
  function linesHtml(m) {
    const ls = Array.isArray(m.lines) ? m.lines : [];
    if (!ls.length) return '<p class="hint">الأصناف مش متسجلة.</p>';
    return '<table class="ve-lines"><tr><th>الصنف</th><th>الكمية</th><th>الصلاحية</th><th>القيمة</th></tr>' + ls.map((l) => {
      const n = names.get(String(l.i)) || { name: '#' + l.i };
      return `<tr><td><span class="notr" dir="ltr">${esc(n.name)}</span>${n.arabic_name ? `<small class="notr">${esc(n.arabic_name)}</small>` : ''}</td><td>${esc(qtyText(l))}</td><td class="exp">${esc(expText(l.x))}</td><td class="n" dir="ltr">${esc(money(lineValue(l)))}</td></tr>`;
    }).join('') + '</table>';
  }
  // soft = something arrived from the server, not a tap of his: the box he is typing in is left alone
  function drawSt(soft) {
    if (!st || !$('veSt')) return;
    const b = balanceText(st.v.balance);
    // two parts with the «تنزيل من الحساب» card (ar/drawdown.js) between them: a redraw never touches what he is typing there
    $('veStTop').innerHTML = `<h2 class="notr">${esc(st.v.name)}</h2><p><span>الرصيد</span> <b class="ve-bal ${b.cls}" dir="auto">${esc(b.text)}</b></p>` +
      (ownerHere() && root.AskerCardEdit ? '<button type="button" class="secondary small" data-ve-card>✏️ تعديل الكارت</button>' : '');   // his card in PharmaFly (ar/card-edit.js)
    const more = linkHtml() + numsHtml();
    if (soft && root.AskerBoxes) {
      root.AskerBoxes.swapAround($('veStMore'), more);
      const r = $('vnRows'); if (r && document.activeElement && document.activeElement.id === 'vnQ') r.innerHTML = pickRows();   // the people under the box he is typing in
    } else $('veStMore').innerHTML = more;
    document.querySelectorAll('[data-ve-kind]').forEach((x) => x.classList.toggle('on', (x.dataset.veKind || '') === (st.kind || '')));
    let sumHtml = '';
    const s = st.sum;
    if (s) {
      if (st.kind === 'return') sumHtml = `<div class="ve-sum"><span>المرتجعات اللي راحت له في الفترة دي:</span> <b>${esc(num(s.returns_n))}</b> <span>مرتجع</span> · <b dir="ltr">${esc(money(-num(s.returns)))}</b> <span>ج</span></div>`;
      else {
        sumHtml = `<div class="ve-sum"><span><span>فواتير</span> <b dir="ltr">${esc(money(s.purchases))}</b> (${esc(num(s.purchases_n))})</span> · <span><span>مرتجع</span> <b dir="ltr">${esc(money(-num(s.returns)))}</b> (${esc(num(s.returns_n))})</span> · <span><span>دفعات</span> <b dir="ltr">${esc(money(-num(s.payments)))}</b> (${esc(num(s.payments_n))})</span>`;
        if (s.opening != null && s.closing != null) sumHtml += `<small><span>رصيد أول الفترة</span> <span dir="ltr">${esc(money(s.opening))}</span> · <span>آخر الفترة</span> <span dir="ltr">${esc(money(s.closing))}</span></small>`;
        sumHtml += '</div>';
      }
    }
    // an invoice of his that the dates cannot show: said at once, with the one tap that fixes it
    const late = lateInvoice(st.v, st.range);
    if (late) sumHtml += `<p class="status bad ve-late"><span>آخر فاتورة للمورد ده بعد الفترة المختارة:</span> <b dir="ltr">${esc(dayText(late))}</b> <button type="button" data-ve-today>لحد النهارده</button></p>`;
    $('veStSum').innerHTML = sumHtml;
    const status = $('veStStatus');
    if (st.error) { status.textContent = st.error; status.className = 'status bad'; }
    else if (st.busy && !st.rows.length) { status.textContent = 'بيجيب الحركة…'; status.className = 'status'; }
    else if (!st.rows.length) { status.textContent = 'مفيش حركة في الفترة دي.'; status.className = 'status'; }
    else { status.textContent = ''; status.className = 'status'; }
    $('veMoves').innerHTML = st.rows.map((m) => {
      const isOpen = m.kind === 'return' || st.open.has(String(m.id));
      const tagCls = m.kind === 'payment' ? 'pay' : m.kind === 'return' ? 'ret' : 'inv';
      const amt = m.kind === 'purchase' ? num(m.amount) : -num(m.amount);
      return `<div class="ve-move${isOpen ? ' open' : ''}"${m.kind === 'purchase' ? ` data-ve-move="${esc(m.id)}" role="button" tabindex="0"` : ''}>` +
        `<div class="ve-m1"><span><span class="ve-tag ${tagCls}">${esc(KIND[m.kind])}</span>${m.code ? ` <span class="ve-code" dir="ltr">${esc(m.code)}</span>` : ''}</span><b dir="ltr">${m.kind === 'purchase' ? '+' : '−'}${esc(money(amt))}</b></div>` +
        `<div class="ve-m2"><span>${esc(dayText(m.at))}</span> · <span>الرصيد بعدها</span> <span dir="ltr">${esc(money(m.balance))}</span></div>` +
        (isOpen && m.kind !== 'payment' ? linesHtml(m) : '') + '</div>';
    }).join('');
    $('veMore')?.classList.toggle('hidden', st.done || !st.rows.length);
  }
  let pushed = 0;
  function closeStatement() { st = null; it = null; root.AskerDrawdown?.hide(); root.AskerVendorPay?.hide(); show('list'); drawList(); }

  // ---------- an item's purchases ----------
  function openItem() {
    st = null;
    it = { item: null, kind: 'purchase', rows: [], done: false, busy: false, sum: null };
    show('item');
    $('veQ').value = '';
    drawItem();
    $('veQ').focus();
    try { history.pushState({ ve: ++pushed }, ''); } catch (e) {}
  }
  function find(q) {
    clearTimeout(findState.timer);
    q = String(q || '').trim();
    const el = $('veFind');
    ++findState.seq;   // an answer still on its way is for the older words
    if (q.length < 2) { el.innerHTML = ''; return; }
    el.innerHTML = '<p class="status">بيدوّر…</p>';
    findState.timer = setTimeout(async () => {
      const me = ++findState.seq;
      const { data, error } = await db().rpc('ar_vendor_find_items', { p_q: q, p_limit: 10 });
      if (me !== findState.seq) return;
      if (error) { el.innerHTML = `<p class="status bad">${esc(missing(error) ? 'الموردين لسه مش متاحين: محتاج تفعيل على السيرفر الأول.' : 'مقدرتش أدوّر: ' + error.message)}</p>`; return; }
      findState.hits = Array.isArray(data) ? data : [];
      el.innerHTML = findState.hits.length ? '<div class="sa-hits">' + findState.hits.map((x) =>
        `<button type="button" class="sa-hit" data-ve-item="${esc(x.id)}"><span class="notr" dir="ltr">${esc(x.name)}</span>${x.arabic_name ? `<small class="notr">${esc(x.arabic_name)}</small>` : ''}<em>${esc(num(x.buys))} <span>مرة اتشرى</span></em></button>`).join('') + '</div>'
        : '<p class="status">مفيش صنف بالاسم ده.</p>';
    }, 350);
  }
  async function loadItem(more) {
    const me = it;
    if (!me || !me.item || (more && (me.busy || me.done))) return;
    const token = (me.seq = (me.seq || 0) + 1);   // another item or «المرتجعات» while it loads: the older answer is dropped
    me.busy = true; me.error = ''; drawItem();
    try {
      const tasks = [db().rpc('ar_vendor_item_moves', { p_item: me.item.id, p_kind: me.kind, p_before: more && me.rows.length ? me.rows[me.rows.length - 1].id : null, p_limit: PAGE })];
      if (!more) tasks.push(db().rpc('ar_vendor_item_summary', { p_item: me.item.id }));
      const [res, sum] = await Promise.all(tasks);
      if (res.error) throw res.error;
      if (it !== me || me.seq !== token) return;
      const got = Array.isArray(res.data) ? res.data : [];
      me.rows = more ? me.rows.concat(got) : got;
      me.done = got.length < PAGE;
      if (sum && !sum.error) me.sum = sum.data;
    } catch (e) {
      if (it === me && me.seq === token) me.error = missing(e) ? 'الموردين لسه مش متاحين: محتاج تفعيل على السيرفر الأول.' : 'مقدرتش أجيب مشتريات الصنف: ' + (e && e.message);
    } finally {
      if (it === me && me.seq === token) { me.busy = false; drawItem(); }
    }
  }
  function drawItem() {
    if (!it || !$('veItem')) return;
    $('veFindBox')?.classList.toggle('hidden', !!it.item);
    let head = '';
    if (it.item) {
      head = `<div class="sa-item"><div class="sa-item-n"><span class="notr" dir="ltr">${esc(it.item.name)}</span>${it.item.arabic_name ? `<small class="notr">${esc(it.item.arabic_name)}</small>` : ''}</div>`;
      const s = it.sum;
      if (s && num(s.buys)) {
        head += `<p><span>آخر سنة:</span> <b>${esc(money(s.packs))}</b> <span>علبة</span>${num(s.bonus) ? ` + <b>${esc(money(s.bonus))}</b> <span>بونص</span>` : ''} <span>من</span> <b>${esc(num(s.vendors))}</b> <span>موردين</span></p>`;
        if (s.best) head += `<p class="hint"><span>أحسن شرا:</span> <span>${esc(vendorName(s.best.vendor_id))}</span>${s.best.t != null ? ` <span>بخصم</span> <span dir="ltr">${esc(money(s.best.t))}%</span>` : ''} (<span>${esc(dayText(s.best.at))}</span>)</p>`;
      } else if (s) head += '<p class="hint">ما اتشراش في آخر سنة.</p>';
      head += '<button type="button" class="linklike" data-ve-item-clear>غيّر الصنف</button></div>';
    }
    $('veItemHead').innerHTML = head;
    $('veItemKinds')?.classList.toggle('hidden', !it.item);
    document.querySelectorAll('[data-ve-ikind]').forEach((x) => x.classList.toggle('on', x.dataset.veIkind === it.kind));
    const status = $('veItemStatus');
    if (it.error) { status.textContent = it.error; status.className = 'status bad'; }
    else if (it.item && it.busy && !it.rows.length) { status.textContent = 'بيجيب مشتريات الصنف…'; status.className = 'status'; }
    else if (it.item && !it.rows.length) { status.textContent = it.kind === 'return' ? 'ما اترجعش لأي مورد.' : 'ما اتشراش قبل كده.'; status.className = 'status'; }
    else { status.textContent = ''; status.className = 'status'; }
    $('veItemRows').innerHTML = it.item && it.rows.length
      ? '<table class="ve-lines ve-ih"><tr><th>التاريخ</th><th>المورد</th><th>الكمية</th><th>الخصم</th><th>الصلاحية</th></tr>' + it.rows.map((r) => {
        const l = r.line || {};
        return `<tr><td>${esc(dayText(r.at))}<small class="ve-code" dir="ltr">${esc(r.code || '')}</small></td><td>${esc(vendorName(r.vendor_id))}</td><td>${esc(qtyText(l))}</td><td class="n" dir="ltr">${l.t != null ? esc(money(l.t)) + '%' : '—'}</td><td class="exp">${esc(expText(l.x))}</td></tr>`;
      }).join('') + '</table>'
      : '';
    $('veItemMore')?.classList.toggle('hidden', !it.item || it.done || !it.rows.length);
  }

  // ---------- what the buttons do ----------
  let bound = false;
  function bind() {
    const panel = $('vendorsPanel');
    if (!panel || bound) return;
    bound = true;
    // the supplier name box (typed or said): the list follows
    panel.addEventListener('input', (e) => { if (e.target && e.target.id === 'veNameQ') drawList(); });
    panel.addEventListener('click', (e) => {
      const vv = e.target.closest('[data-ve-view]');
      if (vv) { view = vv.dataset.veView; drawList(); return; }
      const o = e.target.closest('[data-ve-open]');
      if (o) { openStatement(o.dataset.veOpen); return; }
      if (e.target.closest('[data-ve-back]')) { if (history.state && history.state.ve) history.back(); else closeStatement(); return; }
      // «لحد النهارده»: the supplier has an invoice after the dates shown; one tap moves the end to today (and it stays «until today»)
      if (e.target.closest('[data-ve-today]') && st) {
        const r = { from: st.range.from, to: dateOnly(dayStart(new Date())) };
        $('veTo').value = r.to; st.range = r; lastRange = r;
        try { localStorage.setItem(RANGE_KEY, JSON.stringify(saveRange(r))); } catch (err) {}
        st.rows = []; st.done = false; st.open.clear(); loadMoves(false);
        return;
      }
      if (e.target.closest('[data-vn-pick]')) { openPick(); return; }
      if (e.target.closest('[data-vn-pick-close]') && st) { st.pick = false; drawSt(); return; }
      const vs = e.target.closest('[data-vn-set]');
      if (vs) { setNum(vs.dataset.vnSet, vs.dataset.phone); return; }
      const vt = e.target.closest('[data-vn-typed]');
      if (vt) { setTyped(vt.dataset.vnTyped); return; }
      const vc = e.target.closest('[data-vn-clear]');
      if (vc) { clearNum(vc.dataset.vnClear); return; }
      if (e.target.closest('[data-ve-card]') && st) { root.AskerCardEdit.open('vendor', st.v.id, st.v.name); return; }
      if (e.target.closest('[data-ve-link-send]')) { sendLink(false); return; }
      if (e.target.closest('[data-ve-link-view]')) { viewPage(); return; }
      if (e.target.closest('[data-ve-link-new]')) { sendLink(true); return; }
      if (e.target.closest('#veItemBtn')) { openItem(); return; }
      const k = e.target.closest('[data-ve-kind]');
      if (k && st) { st.kind = k.dataset.veKind || null; st.rows = []; st.done = false; st.open.clear(); loadMoves(false); return; }
      if (e.target.closest('#veMore')) { loadMoves(true); return; }
      const mv = e.target.closest('[data-ve-move]');
      if (mv && st) { const id = mv.dataset.veMove; if (st.open.has(id)) st.open.delete(id); else st.open.add(id); drawSt(); return; }
      const hit = e.target.closest('[data-ve-item]');
      if (hit && it) {
        const x = findState.hits.find((h) => String(h.id) === hit.dataset.veItem);
        if (x) { it.item = { id: Number(x.id), name: x.name, arabic_name: x.arabic_name }; it.rows = []; it.sum = null; it.done = false; $('veFind').innerHTML = ''; loadItem(false); }
        return;
      }
      if (e.target.closest('[data-ve-item-clear]') && it) { it.seq = (it.seq || 0) + 1; it.busy = false; it.item = null; it.rows = []; it.sum = null; drawItem(); $('veQ').value = ''; $('veQ').focus(); return; }
      const ik = e.target.closest('[data-ve-ikind]');
      if (ik && it && it.item) { it.kind = ik.dataset.veIkind; it.rows = []; it.done = false; loadItem(false); return; }
      if (e.target.closest('#veItemMore')) { loadItem(true); return; }
    });
    // what he types in the number picker: only the list under it is redrawn (the box keeps its focus)
    panel.addEventListener('input', (e) => {
      if (e.target.id === 'vnQ' && st) { st.pq = e.target.value; const r = $('vnRows'); if (r) r.innerHTML = pickRows(); }
      else if (e.target.id === 'vnTP' && st) st.tp = e.target.value;
      else if (e.target.id === 'vnTN' && st) st.tn = e.target.value;
    });
    panel.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-ve-move]')) { e.preventDefault(); e.target.click(); } });
    const range = () => {
      if (!st) return;
      const r = { from: $('veFrom').value, to: $('veTo').value };
      if (!rangeArgs(r)) return;   // a field emptied while choosing: keep what is shown
      st.range = r; lastRange = r;
      try { localStorage.setItem(RANGE_KEY, JSON.stringify(saveRange(r))); } catch (e) {}
      st.rows = []; st.done = false; st.open.clear(); loadMoves(false);
    };
    // the phone's date picker may only send «input»: both are listened to
    for (const ev of ['change', 'input']) { $('veFrom')?.addEventListener(ev, range); $('veTo')?.addEventListener(ev, range); }
    $('veQ')?.addEventListener('input', (e) => find(e.target.value));
    // only when the page he goes back from is this one: the customers' statement keeps its own
    window.addEventListener('popstate', (e) => { if ((st || it) && !(e.state && e.state.ve === pushed)) closeStatement(); });
  }
  // from outside the screen («📊 التقارير», a home button): home = back to the suppliers list; findItem = «🔎 الصنف ده جه من مين؟» (its box is hidden until this runs)
  const home = () => { if (st || it) closeStatement(); };
  const findItem = () => { bind(); openItem(); };
  root.AskerVendors = { open, list: () => list, statement: (id) => openStatement(id), home, findItem };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})(typeof window === 'undefined' ? globalThis : window);
