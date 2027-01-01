/* Customers' accounts (owner 2026-11-12, «ا»: «مكان العدد اللي هو 781 يبقى زرار هدوس عليه يفتح حسابات العملاء، فيهم بحث بالاسم،
   وجوه كل اسم لو دوست عليه يفتح لي بيان تفصيلي لحركة المبيعات وحركة المدفوعات»).
   «الحسابات ← العملاء»: the numbers on top are buttons (عدّوا الحد / عليهم فلوس / ليهم فلوس), a search by name or code, and every
   customer; a tap on a name opens the statement: balance, limit, what was bought and paid this month, and every movement
   newest first (sale with its items, return, payment) with the balance after it, back to 2018.
   Data: ar_customers + ar_customer_moves (migration 202611121000), filled every hour by the laptop (Store\SYNC_CUSTOMERS.ps1,
   read only on PharmaFly). Owner-only read. Nothing is written from here. Until the tables have data the panel keeps the
   alerts' list (ar/alerts.js). */
(function (root) {
  'use strict';
  const PAGE = 1000;        // the server gives at most 1000 rows a call
  const MOVES_PAGE = 100;
  const SHOW = 80;          // rows drawn at first in the list
  const CRUMB = 0.5;        // under half a pound either way = settled (rounding leftovers)

  // ---------- pure helpers (also used by tests/customers.cjs) ----------
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  // «1234.5» -> «1,234.50», «1234» -> «1,234»
  function money(n) {
    const v = Math.abs(num(n)) < 0.005 ? 0 : num(n);
    const frac = Math.abs(v % 1) > 0.005;
    return v.toLocaleString('en-US', { minimumFractionDigits: frac ? 2 : 0, maximumFractionDigits: 2 });
  }
  const owes = (c) => num(c.balance) > CRUMB;
  const prepaid = (c) => num(c.balance) < -CRUMB;
  // «عملاء التوصيل» (owner 2026-11-19; PharmaFly's «عميل توصيل» cards, ar_customers.kind = 'pickup'): they phone, someone of theirs collects the order. Same account, same page, but APART:
  // never in «عدّوا الحد», «صافي الدين», «ديون قديمة» or the old-debts badge; their own chip and totals; a name search from «الكل» finds them too
  const isPickup = (c) => !!c && c.kind === 'pickup';
  const creditOnly = (list) => (list || []).filter((c) => !isPickup(c));
  const limitOf = (c) => (num(c.credit_limit) > 0 ? num(c.credit_limit) : 0);
  const isOver = (c) => limitOf(c) > 0 && num(c.balance) > limitOf(c);
  const isNear = (c) => limitOf(c) > 0 && !isOver(c) && num(c.balance) >= 0.9 * limitOf(c);
  // «عليه 7,174 ج» / «ليه 200 ج» / «خالص»
  function balanceText(b) {
    const v = num(b);
    if (v > CRUMB) return { cls: 'owe', text: `عليه ${money(v)} ج` };
    if (v < -CRUMB) return { cls: 'paid', text: `ليه ${money(-v)} ج` };
    return { cls: 'zero', text: 'خالص' };
  }
  // Arabic letters that are written more than one way, Arabic digits, no diacritics
  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[ً-ْـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/\s+/g, ' ').trim();
  }
  // net (owner 2026-11-13 «الصافي بتاع الدين»): what the customers owe minus what the pharmacy owes the ones who paid ahead
  function counts(list) {
    let over = 0, near = 0, owing = 0, pre = 0, owed = 0, credit = 0;
    for (const c of list) {
      if (isOver(c)) over++; else if (isNear(c)) near++;
      if (owes(c)) { owing++; owed += num(c.balance); } else if (prepaid(c)) { pre++; credit -= num(c.balance); }
    }
    owed = Math.round(owed * 100) / 100; credit = Math.round(credit * 100) / 100;
    return { over, near, owing, prepaid: pre, all: list.length, owed, credit, net: Math.round((owed - credit) * 100) / 100 };
  }
  // «ديون قديمة» (owner 2026-11-16, picked from the ideas): he owes us and NOTHING has moved on his account for 30 / 60 / 90 days
  // (60 unless changed); most owed first. A customer with no movement date at all is not counted (nothing to measure from).
  const OLD_DAYS = [30, 60, 90], OLD_DEFAULT = 60;
  function daysSince(c, now) {
    const t = parseAt(c && c.last_at);
    return t ? Math.floor(((now || new Date()) - t) / 864e5) : null;
  }
  function isOld(c, days, now) {
    if (!owes(c)) return false;
    const d = daysSince(c, now);
    return d != null && d >= (days || OLD_DEFAULT);
  }
  function oldCounts(list, days, now) {
    let n = 0, amount = 0;
    for (const c of list) if (isOld(c, days, now)) { n++; amount += num(c.balance); }
    return { n, amount: Math.round(amount * 100) / 100 };
  }
  // the reminder he sends himself (a phone number is not always saved): the amount and the day of the last movement, polite
  function reminderMessage(name, amount, lastAt) {
    const t = parseAt(lastAt);
    return [
      'أهلًا بحضرتك 🌿',
      `بنفكّر حضرتك يا ${String(name || '').trim()} إن على حسابك في صيدلية عسكر مبلغ ${money(amount)} ج${t ? ` (آخر حركة على الحساب يوم ${dateText(t)})` : ''}.`,
      'لو سمحت تعدّي علينا في أقرب وقت، ولو سددت خلاص تجاهل الرسالة دي.',
      'شكرًا لحضرتك.',
    ].join('\n');
  }
  // the list for a view and a search; searching from «عدّوا الحد» looks in everyone
  function pick(list, view, q, days) {
    const words = norm(q).split(' ').filter(Boolean);
    let v = view;
    if (words.length && v === 'over') v = 'all';
    // the delivery customers are apart: only in their own chip, in «💊 مزمن» (their late medicines count like anyone's) and in a name search from «الكل»
    const withPickup = v === 'chronic' || (v === 'all' && words.length > 0);
    list = v === 'pickup' ? (list || []).filter(isPickup) : withPickup ? (list || []) : creditOnly(list);
    let out = list.filter((c) => (v === 'over' ? isOver(c) || isNear(c) : v === 'owing' ? owes(c) : v === 'old' ? isOld(c, days) : v === 'prepaid' ? prepaid(c) : true));
    if (words.length) {
      out = out.filter((c) => {
        const n = norm(c.name), id = String(c.id);
        return words.every((w) => n.includes(w) || id === w || (/^\d+$/.test(w) && w.length >= 3 && id.startsWith(w)));
      });
    }
    const by = {
      over: (a, b) => (isOver(b) - isOver(a)) || (num(b.balance) - limitOf(b)) - (num(a.balance) - limitOf(a)),
      owing: (a, b) => num(b.balance) - num(a.balance),
      old: (a, b) => num(b.balance) - num(a.balance),
      prepaid: (a, b) => num(a.balance) - num(b.balance),
      pickup: (a, b) => (num(b.balance) - num(a.balance)) || String(a.name).localeCompare(String(b.name), 'ar'),
      all: (a, b) => String(a.name).localeCompare(String(b.name), 'ar'),
    }[v] || ((a, b) => num(b.balance) - num(a.balance));
    return { view: v, rows: out.sort(by) };
  }
  // «2026-11-11T22:33:10» -> a Date in the phone's own time (the pharmacy's clock, no zone)
  function parseAt(s) {
    const m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d))?/.exec(String(s || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : null;
  }
  const pad = (n) => String(n).padStart(2, '0');
  const clock = (t) => { const h = t.getHours(); return `${h % 12 || 12}:${pad(t.getMinutes())} ${h < 12 ? 'ص' : 'م'}`; };
  const dayKey = (t) => `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
  const dateText = (t) => (t ? `${pad(t.getDate())}/${pad(t.getMonth() + 1)}/${t.getFullYear()}` : '');
  // a day's title: «النهارده», «امبارح», «05/11/2026»
  function dayLabel(t, now) {
    if (!t) return '';
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    const diff = Math.round((today - d) / 864e5);
    if (diff === 0) return 'النهارده';
    if (diff === 1) return 'امبارح';
    return dateText(t);
  }
  // when the last movement was: «النهارده 4:32 م», «امبارح 9:10 ص», «08/11/2026»
  function whenText(s, now) {
    const t = parseAt(s);
    if (!t) return '';
    const day = dayLabel(t, now);
    return day === 'النهارده' || day === 'امبارح' ? `${day} ${clock(t)}` : day;
  }
  const KIND_WORD = { sale: 'بيع', return: 'مرتجع', payment: 'دفع', refund: 'رجّعناله فلوس' };
  // the movement's title: «فاتورة بيع 166.70 ج», «مرتجع 54 ج», «دفعة 8,000 ج», «رجّعناله 200 ج»
  function moveTitle(m) {
    const t = num(m.total), p = num(m.paid);
    if (m.kind === 'sale') return { cls: 's', text: `فاتورة بيع ${money(t)} ج` };
    if (m.kind === 'return') return { cls: 'r', text: `مرتجع ${money(Math.abs(t))} ج` };
    if (m.kind === 'refund') return { cls: 'f', text: `رجّعناله ${money(Math.abs(p))} ج` };
    return { cls: 'p', text: `دفعة ${money(p)} ج` };
  }
  function afterText(b) {
    const v = num(b);
    if (v > CRUMB) return `بعدها: عليه ${money(v)} ج`;
    if (v < -CRUMB) return `بعدها: ليه ${money(-v)} ج`;
    return 'بعدها: خالص';
  }
  function itemsWord(n) {
    if (n === 1) return 'صنف واحد';
    if (n === 2) return 'صنفين';
    if (n >= 3 && n <= 10) return `${n} أصناف`;
    return `${n} صنف`;
  }
  // a line's value: price of a pack × (packs + strips / strips in a pack) − its discount
  function lineValue(l) {
    const k = num(l.k) > 0 ? num(l.k) : 1;
    return num(l.s) * (num(l.p) + num(l.u) / k) - num(l.d);
  }
  // the customer's discount on a sale or a return: the items' value minus what was charged (the laptop sends the charged
  // amount: PharmaFly's Total minus the ticket's Discount, e.g. 374 − 9.9% = 336.97). 0 when there is none.
  function discountOf(m) {
    if ((m.kind !== 'sale' && m.kind !== 'return') || !Array.isArray(m.items) || !m.items.length) return 0;
    const gross = m.items.reduce((s, l) => s + lineValue(l), 0);
    const d = Math.abs(gross) - Math.abs(num(m.total));
    return d > 0.5 ? Math.round(d * 100) / 100 : 0;
  }
  // this month: what was bought (sales minus returns) and paid (payments and what was paid on a sale, minus refunds)
  function monthSums(moves, now) {
    const y = now.getFullYear(), mo = now.getMonth();
    let bought = 0, paid = 0;
    for (const m of moves) {
      const t = parseAt(m.at);
      if (!t || t.getFullYear() !== y || t.getMonth() !== mo) continue;
      if (m.kind === 'sale' || m.kind === 'return') bought += num(m.total);
      paid += num(m.paid);
    }
    return { bought, paid };
  }
  // the statement's filter: «المبيعات» = sales and returns, «المدفوعات» = anything with money paid or given back
  function movesFor(moves, filter) {
    if (filter === 'sales') return moves.filter((m) => m.kind === 'sale' || m.kind === 'return');
    if (filter === 'payments') return moves.filter((m) => m.kind === 'payment' || m.kind === 'refund' || num(m.paid) !== 0);
    return moves;
  }
  const sortMoves = (list) => list.sort((a, b) => String(b.at).localeCompare(String(a.at)) || num(b.id) - num(a.id));
  // the accounts whose last movement is today, the newest first («اتحركوا النهارده» on «عدّوا الحد», owner 2026-12-21: «افتح الاقى الحساب المتعامل و اخر عمليه»)
  function movedToday(list, now) {
    const today = dayKey(now || new Date());
    return (list || []).filter((c) => { const t = parseAt(c && c.last_at); return !!t && dayKey(t) === today; })
      .sort((a, b) => String(b.last_at).localeCompare(String(a.last_at)));
  }
  // a WhatsApp number as it is kept: digits with the country code (Egyptian 01xxxxxxxxx -> 201xxxxxxxxx); '' if it is not one
  function intlPhone(s) {
    let d = String(s || '').replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[^\d+]/g, '');
    if (d.startsWith('+')) d = d.slice(1);
    if (d.startsWith('00')) d = d.slice(2);
    if (/^0[1-9]\d{7,9}$/.test(d)) d = '20' + d.slice(1); // an Egyptian number written the local way (01…, 02…)
    else if (/^1\d{9}$/.test(d)) d = '20' + d;
    return /^\d{8,15}$/.test(d) ? d : '';
  }
  // the numbers in what a phone's contacts app shares: a contact card (vCard: TEL lines, the name from FN, Arabic names often
  // quoted-printable) or plain text (the first line without digits is the name); each number once
  function numbersIn(text) {
    let s = String(text || '').replace(/\r?\n[ \t]/g, '');
    const out = [], seen = new Set();
    const add = (raw, name) => { const p = intlPhone(raw); if (p && !seen.has(p)) { seen.add(p); out.push({ p, name: String(name || '').trim().slice(0, 120) }); } };
    const qp = (v) => {
      try {
        const b = [];
        for (let i = 0; i < v.length; i++) {
          if (v[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(v.substr(i + 1, 2))) { b.push(parseInt(v.substr(i + 1, 2), 16)); i += 2; } else b.push(v.charCodeAt(i) & 255);
        }
        return new TextDecoder().decode(new Uint8Array(b));
      } catch (e) { return v; }
    };
    if (/BEGIN:VCARD/i.test(s)) {
      s = s.replace(/=\r?\n/g, '');
      for (const card of s.split(/BEGIN:VCARD/i).slice(1)) {
        const fn = /^FN([^:]*):(.*)$/im.exec(card);
        const name = fn ? (/QUOTED-PRINTABLE/i.test(fn[1]) ? qp(fn[2]) : fn[2]).replace(/\\,/g, ',') : '';
        for (const m of card.matchAll(/^(?:item\d+\.)?TEL[^:]*:(.*)$/gim)) add(m[1], name);
      }
      return out;
    }
    const lines = s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    const name = lines.find((l) => !/[\d٠-٩]/.test(l)) || '';
    // a number never runs over a line break (one number a line)
    for (const m of s.matchAll(/(?:\+|00)?[\d٠-٩][\d٠-٩ \t\-().]{6,}[\d٠-٩]/g)) add(m[0], name);
    return out;
  }
  // as people read it: 201012345678 -> «0101 234 5678»
  function showPhone(p) {
    const d = String(p || '');
    if (/^20\d{10}$/.test(d)) { const l = '0' + d.slice(2); return `${l.slice(0, 4)} ${l.slice(4, 7)} ${l.slice(7)}`; }
    return d ? '+' + d : '';
  }
  // a number as the phone's dialer wants it (owner 2026-11-22: «عايزين اوبشن اتصال من داخل السيستم بالعملاء»): an Egyptian number saved as 201012345678 → tel:+201012345678, another country's
  // → tel:+<digits>, a number written the local way (01…, a landline 0…) as it is; '' when it is not a number
  function telHref(p) {
    const d = String(p == null ? '' : p).replace(/\D/g, '');
    if (/^20\d{10}$/.test(d)) return 'tel:+' + d;
    if (/^0\d{7,14}$/.test(d)) return 'tel:' + d;
    return /^[1-9]\d{7,14}$/.test(d) ? 'tel:+' + d : '';
  }
  // the customer's personal link (owner 2026-11-13, IDEAS row 1): his own account on the store site, store.html#me=<secret>
  // 2026-11-22 (owner: «عميل بعت له رابط حسابه، لما بيدوسه بيوديه على الموقع»): the links sent that day were never opened on an account (seen 0) although the
  // server answered them; the part after «#» can be dropped on the way (an installed pharmacy app, a browser hand-off). The secret now rides in «?me=», which
  // store/account.js already takes and removes from the address at once (it never goes to another site: cross-site requests carry only the origin)
  function linkUrl(base, token) {
    return new URL('store.html?me=' + token, String(base || '').replace(/[?#].*$/, '')).href;
  }
  function linkMessage(name, url) {
    return [
      'أهلًا بحضرتك 🌿',
      `ده رابط حسابك في صيدلية عسكر يا ${String(name || '').trim()}:`,
      'تشوف منه رصيدك وكشف حسابك بالأصناف، وتطلب مننا على طول.',
      url,
      'الرابط ده ليك انت بس، ما تبعتهوش لحد.',
    ].join('\n');
  }
  // the letter in the round mark before a customer's name (the new look, owner 2026-11-16): the first letter of the name, after a title like «د/» «م.» and
  // after digits and signs; «•» when the name has no letter at all
  function initialOf(name) {
    const full = String(name == null ? '' : name);
    const bare = full.replace(/^[^\p{L}]+/u, '').replace(/^\p{L}{1,3}\s*[/.]\s*/u, '');
    const m = /\p{L}/u.exec(bare) || /\p{L}/u.exec(full);
    return m ? m[0].toUpperCase() : '•';
  }
  const api = { isPickup, creditOnly, OLD_DAYS, OLD_DEFAULT, daysSince, isOld, oldCounts, reminderMessage, money, balanceText, norm, counts, pick, parseAt, dayLabel, whenText, moveTitle, afterText, itemsWord, lineValue, discountOf, monthSums, movesFor, sortMoves, movedToday, isOver, isNear, KIND_WORD, intlPhone, showPhone, telHref, numbersIn, linkUrl, linkMessage, initialOf };
  root.AskerCustomersLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const db = () => root.AskerApp && root.AskerApp.client;
  const qtyText = (l) => {
    const f = root.AskerStockLib && root.AskerStockLib.qtyText;
    return f ? f(l.p, l.u, l.k) : `${num(l.p)} علبة` + (num(l.u) ? ` و${num(l.u)} وحدة` : '');
  };
  let list = null, loading = null, loadedAt = 0, failed = '';
  let view = null, query = '', shown = SHOW, chronAsked = false, chronMode = 'late';   // «💊 مزمن»: 'late' (refill late) or 'all' (everything he is used to taking)
  // «ديون قديمة»: how many days of no movement (30 / 60 / 90), kept on this phone; ar/notify.js reads the same key for the home card
  const DAYS_KEY = 'asker-cu-old-days';
  let oldDays = (() => { try { const v = Number(localStorage.getItem(DAYS_KEY)); return OLD_DAYS.includes(v) ? v : OLD_DEFAULT; } catch (e) { return OLD_DEFAULT; } })();
  const note = (t) => { const el = $('cuNote'); if (el) el.textContent = t || ''; };
  // the phone handset of the call buttons: one line drawing in the text color (the emoji is a red handset, which is not the system's one color)
  const PHONE_ICON = '<svg class="cu-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>';
  // the customers' WhatsApp numbers (ar_customer_phones, owner 2026-11-12); null = not there (the send part stays hidden)
  let phones = null;
  // who is stopped (ar_customer_stops, owner 2026-11-13 «وقّف الآجل»): Map id -> row; null = the table is not there yet
  let stops = null;
  // the open statement
  let st = null;   // { c, moves, done, filter, open: Set, busy, error, phoneEdit, tels, send }
  const S = () => root.AskerStatementLib;

  async function loadPhones() {
    try {
      const { data, error } = await db().from('ar_customer_phones').select('customer_id,phone,contact_name,last_sent_at,last_sent_from,updated_at').range(0, 4999);
      if (error) throw new Error(error.message || String(error));
      // several numbers a customer (owner 2026-11-12: «رقم و2 و3»), the first saved first
      const m = new Map();
      [...(data || [])].sort((a, b) => String(a.updated_at || '').localeCompare(String(b.updated_at || '')))
        .forEach((r) => { const k = String(r.customer_id); if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
      phones = m;
    } catch (e) {
      phones = null;
    }
  }
  async function loadStops() {
    try {
      const { data, error } = await db().from('ar_customer_stops').select('customer_id,stopped_at').range(0, 4999);
      if (error) throw new Error(error.message || String(error));
      stops = new Map((data || []).map((r) => [String(r.customer_id), r]));
    } catch (e) {
      stops = null;
    }
  }
  const isStopped = (id) => !!(stops && stops.has(String(id)));

  async function loadList(force) {
    if (!db()) return list;
    if (loading) return loading;
    if (list && !force && Date.now() - loadedAt < 5 * 60e3) return list;
    loading = (async () => {
      try {
        const rows = [];
        for (let from = 0; from < 20000; from += PAGE) {
          const { data, error } = await db().from('ar_customers').select('id,name,credit_limit,balance,last_at,last_kind,moves,kind').order('id').range(from, from + PAGE - 1);
          if (error) throw new Error(error.message || String(error));
          rows.push(...(data || []));
          if (!data || data.length < PAGE) break;
        }
        list = rows; if (failed) note(''); failed = ''; loadedAt = Date.now();
        await Promise.all([loadPhones(), loadStops()]);
        // a contact shared from the phone's contacts app for a customer (takeContactShare)
        if (shared) { applyShared(); return list; }
      } catch (e) {
        failed = (e && e.message) || String(e);
        note('العملاء ماتحدّثوش: ' + failed);   // the older list stays on the screen: said, not hidden
      } finally {
        loading = null;
        draw();
      }
      return list;
    })();
    return loading;
  }

  function rowHtml(c) {
    const b = balanceText(c.balance), lim = limitOf(c);
    const pct = lim ? Math.max(0, Math.min(100, Math.round(100 * num(c.balance) / lim))) : 0;
    const last = c.last_at ? `<small>آخر حركة ${esc(whenText(c.last_at, new Date()))} (${esc(KIND_WORD[c.last_kind] || 'بيع')})</small>` : '<small>مفيش حركات</small>';
    const row = `<button type="button" class="cu-row${isOver(c) ? ' warn' : ''}${isPickup(c) ? ' cu-pick' : ''}" data-cu="${esc(c.id)}" data-ini="${esc(initialOf(c.name))}">` +
      `<span class="cu-main"><strong class="notr">${esc(c.name)}${phones && phones.has(String(c.id)) ? ' 📱' : ''}${isStopped(c.id) ? ' ⛔' : ''}</strong>${isPickup(c) ? '<i class="cu-kind">توصيل</i>' : ''}${last}` +
      (lim && owes(c) ? `<i class="cu-bar"><b class="${isOver(c) ? 'r' : ''}" style="width:${pct}%"></b></i>` : '') + '</span>' +
      `<span class="cu-amt ${b.cls}">${esc(b.text)}${lim ? `<small>الحد ${esc(money(lim))}</small>` : ''}</span></button>`;
    // «📞» beside the row (not inside it: a link inside a button does not work): one tap opens the dialer on his number (the one a statement was last sent to, else the first)
    const tel = telHref(linkNumber(c.id));
    return tel ? `<div class="cu-rowc">${row}<a class="cu-call" href="${esc(tel)}" aria-label="اتصل" title="اتصل">${PHONE_ICON}</a></div>` : row;
  }
  // an old debt: the customer's row, how long nothing moved, and the reminder (WhatsApp when his number is saved, else copied)
  function oldRowHtml(c) {
    const d = daysSince(c, new Date());
    return `<div class="cu-oldrow">${rowHtml(c)}<div class="cu-oldact"><small>${d == null ? 'من غير حركات' : `بقاله ${d} يوم من غير حركة`}</small>` +
      `<button type="button" class="small" data-cu-remind="${esc(c.id)}"><span>رسالة تذكير</span>${linkNumber(c.id) ? ' 📱' : ''}</button></div></div>`;
  }
  // a message he sends himself: WhatsApp when the customer's number is saved, else it is copied (nothing is sent from here)
  function deliver(c, msg, sentNote) {
    const phone = linkNumber(c.id);
    if (phone) {
      if (root.AskerApp && root.AskerApp.openWhatsApp) root.AskerApp.openWhatsApp(msg, phone);
      else root.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(msg), '_blank');
      return note(sentNote);
    }
    const fail = () => note('مقدرتش أنسخ لوحدي: ' + msg.replace(/\n/g, ' | '));
    try { navigator.clipboard.writeText(msg).then(() => note('مفيش رقم محفوظ للعميل ده، فالرسالة اتنسخت: الزقها في محادثته.'), fail); } catch (e) { fail(); }
  }
  function remind(id) {
    const c = (list || []).find((x) => String(x.id) === String(id));
    if (!c) return;
    deliver(c, reminderMessage(c.name, c.balance, c.last_at), 'اتفتح واتساب برسالة التذكير: ابعتها بإيدك.');
  }
  // «💊 مزمن» (ar/chronic.js): the refill message for a customer's late medicines
  function chronRemind(id) {
    const c = (list || []).find((x) => String(x.id) === String(id));
    if (!c || !root.AskerChronic) return;
    deliver(c, root.AskerChronic.messageFor(c.name, c.id), 'اتفتح واتساب برسالة الدوا: ابعتها بإيدك.');
  }
  function drawList() {
    const box = $('cuBox');
    if (!box) return;
    const have = Array.isArray(list) && list.length > 0;
    box.classList.toggle('hidden', !have);
    $('alCustomers')?.classList.toggle('hidden', have);
    if (!have) return;
    const credit = creditOnly(list), n = counts(credit), pickups = list.filter(isPickup), pn = counts(pickups);
    if (!view) view = n.over ? 'over' : 'owing';
    const stat = (v, x, label) => `<button type="button" class="stat cu-stat${view === v ? ' on' : ''}" data-cu-view="${v}"><strong>${x}</strong>${label}</button>`;
    $('cuStats').innerHTML = stat('over', n.over, 'عدّوا الحد') + stat('owing', n.owing, 'عليهم فلوس') + stat('prepaid', n.prepaid, 'ليهم فلوس');
    if ($('cuNet')) $('cuNet').innerHTML = `<span>صافي الدين</span><b>${money(n.net)} ج</b><small>عليهم ${money(n.owed)} − ليهم ${money(n.credit)}</small>`;
    const r = pick(list, view, query, oldDays);
    const od = oldCounts(credit, oldDays);
    const chip = (v, label, x) => `<button type="button" class="chip${r.view === v ? ' on' : ''}" data-cu-view="${v}">${label} <b>${x}</b></button>`;
    // «💊 مزمن» (owner 2026-11-16): the file comes from the laptop; ask for it once, then draw again
    const AC = root.AskerChronic;
    if (AC && !chronAsked) { chronAsked = true; AC.load(false).then(() => drawList()); }
    $('cuChips').innerHTML = chip('over', 'عدّوا الحد', n.over) + chip('owing', 'عليهم', n.owing) + chip('old', 'ديون قديمة', od.n) + (AC && AC.loaded() ? chip('chronic', '💊 مزمن', AC.count()) : '') + chip('prepaid', 'ليهم', n.prepaid) + chip('all', 'الكل', n.all) + (pickups.length ? chip('pickup', 'عملاء التوصيل', pickups.length) : '') +
      (r.view === 'old' ? '<span class="cu-days" role="group" aria-label="مدة من غير حركة">' + OLD_DAYS.map((d) => `<button type="button" class="chip small${oldDays === d ? ' on' : ''}" data-cu-days="${d}">${d} يوم</button>`).join('') + '</span>' : '');
    // the chosen chip stays in sight when the row is wider than the screen (the «💊 مزمن» one sits near the far end; the pin button covers the very end)
    const chipsEl = $('cuChips'), onChip = chipsEl.querySelector('.chip.on');
    if (onChip && chipsEl.scrollWidth > chipsEl.clientWidth) {
      const a = chipsEl.getBoundingClientRect(), b = onChip.getBoundingClientRect();
      if (b.left < a.left + 56 || b.right > a.right) chipsEl.scrollLeft += (b.left + b.right) / 2 - (a.left + a.right) / 2;
    }
    $('cuClear')?.classList.toggle('hidden', !query);
    let html = '';
    if (r.view === 'over') {
      const over = r.rows.filter(isOver), near = r.rows.filter(isNear);
      const moved = movedToday(over, new Date()), rest = over.filter((c) => !moved.includes(c));
      const all = !moved.length ? over.map(rowHtml).join('') : `<h3 class="al-h">اتحركوا النهارده <b class="al-n">${moved.length}</b></h3>` + moved.map(rowHtml).join('') +
        (rest.length ? `<h3 class="al-h">باقي اللي عدّوا الحد <b class="al-n">${rest.length}</b></h3>` + rest.map(rowHtml).join('') : '');
      html = (over.length ? all : '<p class="hint">مفيش عميل عدّى حده.</p>') +
        (near.length ? `<h3 class="al-h">قربوا من الحد (90% أو أكتر) <b class="al-n">${near.length}</b></h3>` + near.map(rowHtml).join('') : '');
      $('cuCount').textContent = '';
    } else if (r.view === 'chronic') {
      const helpers = { money, hasPhone: (id) => !!(phones && phones.has(String(id))), isStopped };
      const all = chronMode === 'all';
      const ch = !AC ? { html: '', n: 0 } : all ? AC.listAllHtml(r.rows, helpers) : AC.listHtml(r.rows, helpers);
      // two lists (owner 2026-11-16): the ones whose refill is late, and every item each customer is used to taking
      const mode = (m, label, n) => `<button type="button" class="chip small${chronMode === m ? ' on' : ''}" data-cu-chron-mode="${m}">${label} <b>${n}</b></button>`;
      html = `<div class="chips cu-chronmode" role="group">${mode('late', 'متأخرين', AC ? AC.count() : 0)}${mode('all', 'كل المعتادين', AC ? AC.allCount() : 0)}</div>` +
        (all ? '<p class="hint">الأصناف اللي كل عميل متعود ياخدها بانتظام (آخر 6 شهور، 4 مرات أو أكتر)، ومعاها ميعاد الجاي.</p>'
          : '<p class="hint">عملاء بياخدوا نفس الدوا بانتظام (كل شهر تقريبًا) وميعاده عدّى. دوس «رسالة» وهتتجهز لك، وإنت اللي تبعتها.</p>') +
        (ch.html || `<p class="hint">${query ? 'مفيش عميل بالاسم ده.' : all ? 'مفيش أصناف معتادة' : 'مفيش ميعاد دوا متأخر ✅'}</p>`);
      $('cuCount').textContent = ch.n ? `${ch.n} عميل` : '';
      note('');
    } else {
      const one = r.view === 'old' ? oldRowHtml : rowHtml;
      html = r.rows.slice(0, shown).map(one).join('') || `<p class="hint">${r.view === 'old' && !query ? 'مفيش ديون قديمة بالمدة دي ✅' : 'مفيش عميل بالاسم ده.'}</p>`;
      if (r.rows.length > shown) html += `<button type="button" class="secondary cu-more" data-cu-more>اعرض ${Math.min(SHOW, r.rows.length - shown)} كمان</button>`;
      if (r.view === 'pickup' && !query) html = `<p class="hint">${esc('عملاء بيطلبوا بالتليفون وحد منهم بيستلم. حسابهم لوحده: مش داخل في «عدّوا الحد» ولا «صافي الدين».')}</p>` + html;
      $('cuCount').textContent = query ? `${r.rows.length} عميل` : r.view === 'owing' ? `${r.rows.length} عميل عليهم ${money(n.owed)} ج` : r.view === 'old' ? `${r.rows.length} عميل عليهم ${money(od.amount)} ج` : r.view === 'pickup' ? `${r.rows.length} عميل عليهم ${money(pn.owed)} ج` : `${r.rows.length} عميل`;
    }
    if (r.view !== 'old' && r.view !== 'chronic') note('');
    $('cuRows').innerHTML = html;
  }

  // ---------- the statement ----------
  const payCount = (s) => s.moves.filter((m) => m.kind === 'payment').length;
  // needPays: keep loading until that many payments are there (the send box offers them), else the usual pages
  async function loadMoves(needPays) {
    if (!st || st.busy || st.done) return;
    st.busy = true; st.error = '';
    drawStatement(true);
    const me = st, wasMonthDone = me.monthDone;
    try {
      const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      // the first time: pages until this month is complete (for its sums), then 100 more each tap on «اعرض أقدم»
      for (let i = 0; i < 20; i++) {
        const from = me.moves.length;
        const { data, error } = await db().from('ar_customer_moves').select('id,at,kind,total,paid,balance,items')
          .eq('customer_id', me.c.id).order('at', { ascending: false }).order('id', { ascending: false }).range(from, from + MOVES_PAGE - 1);
        if (error) throw new Error(error.message || String(error));
        const seen = new Set(me.moves.map((m) => m.id));
        me.moves.push(...(data || []).filter((m) => !seen.has(m.id)));
        sortMoves(me.moves);
        if (!data || data.length < MOVES_PAGE) { me.done = true; break; }
        const oldest = parseAt(me.moves[me.moves.length - 1].at);
        if (!oldest || oldest < monthStart) me.monthDone = true;
        if (needPays) { if (payCount(me) >= needPays && me.monthDone) break; continue; }
        if (wasMonthDone || me.monthDone) break;
      }
      if (me.done) me.monthDone = true;
    } catch (e) {
      me.error = (e && e.message) || String(e);
    } finally {
      me.busy = false;
      if (st === me) drawStatement(true);
    }
  }
  // the items' pictures on the owner's own statement screen (owner 2026-11-16: «يعني انا لما افتح كشف حساب العميل انا بنفسي دلوقتي هلاقي الصور»): when an invoice's items
  // are opened, the store's picture of each (ar/item-photos.js, by exact name); a tap opens the item's page in the store; no picture = the line as before
  const pics = new Map(), picAsked = new Set();
  const picKey = (l) => String((l && l.n) || '').trim();
  async function loadPics(items) {
    const P = root.AskerItemPhotos, me = st;
    const want = [...new Set(items.map(picKey).filter((n) => n && !picAsked.has(n)))];
    if (!P || !db() || !want.length) return;
    want.forEach((n) => picAsked.add(n));
    try {
      const got = await P.forNames(db(), want);
      got.forEach((v, k) => pics.set(k, v));
      if (got.size && st === me) drawStatement(true);
    } catch (e) { /* no pictures: the lines stay as they are */ }
  }
  function itemLineHtml(l) {
    const ph = pics.get(picKey(l));
    return `<div${ph ? ' class="has-pic"' : ''}>` + (ph ? (ph.url ? `<a class="cu-pic" href="${esc(ph.url)}" target="_blank" rel="noopener"><img src="${esc(ph.img.src)}" alt=""></a>` : `<span class="cu-pic"><img src="${esc(ph.img.src)}" alt=""></span>`) : '') +
      `<span class="notr" dir="ltr">${esc(l.n)}</span><span>${esc(qtyText(l))} · ${esc(money(lineValue(l)))} ج</span></div>`;
  }
  function moveHtml(m) {
    const t = moveTitle(m), at = parseAt(m.at);
    // only a sale or a return has items (a payment ticket in PharmaFly carries a placeholder line «أصناف متنوعة» at 0)
    const items = (m.kind === 'sale' || m.kind === 'return') && Array.isArray(m.items) ? m.items : [];
    const open = st.open.has(m.id);
    const bits = [at ? clock(at) : ''];
    if (items.length) bits.push(`<button type="button" class="linklike" data-cu-items="${esc(m.id)}">${esc(itemsWord(items.length))} ${open ? '▾' : '▸'}</button>`);
    const disc = discountOf(m);
    if (disc) bits.push(`<span>خصم ${esc(money(disc))} ج</span>`);
    if (m.kind === 'sale' && num(m.paid) > 0) bits.push(`<span>دفع منها ${esc(money(m.paid))} ج</span>`);
    const lines = open && items.length
      ? '<div class="cu-items">' + items.map(itemLineHtml).join('') + '</div>'
      : '';
    return `<div class="cu-mv k-${t.cls}"><div class="cu-mv-l"><span class="cu-k">${esc(t.text)}</span><span class="cu-after">${esc(afterText(m.balance))}</span></div>` +
      `<div class="cu-mv-d">${bits.filter(Boolean).join(' · ')}</div>${lines}</div>`;
  }
  // ---------- the customer's WhatsApp number and sending the statement (owner 2026-11-12) ----------
  const localIso = (d) => { const t = new Date(d); return isNaN(t) ? '' : `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}T${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}:00`; };
  const errText = (e) => (e && e.message) || String(e);
  const MAX_NUMBERS = 5;
  const numbersOf = (id) => (phones && phones.get(String(id))) || [];
  // a text for a browser dialog (confirm) in the bot's language
  const tr = (s) => (root.AskerI18n && root.AskerI18n.lang && root.AskerI18n.lang() === 'en' ? root.AskerI18n.translate(s) : s);
  // «📞 اتصل» (owner 2026-11-22): one number = one link that opens the dialer on it; several = a button that opens the list of his numbers, each one a link (the dialer needs one more tap: a page cannot dial by itself)
  function callHtml(list) {
    const ok = list.filter((p) => telHref(p.phone));
    if (!ok.length) return '';
    const label = PHONE_ICON + ' <span>اتصل</span>';
    if (ok.length === 1) return `<a class="cu-callbtn" href="${esc(telHref(ok[0].phone))}">${label}</a>`;
    const open = !!st.callOpen;
    return `<button type="button" class="cu-callbtn${open ? ' on' : ''}" data-cu-call aria-expanded="${open}">${label}</button>` +
      (open ? '<div class="cu-callsheet"><p class="hint">اتصل على أنهي رقم؟</p>' +
        ok.map((p) => `<a class="cu-callnum" href="${esc(telHref(p.phone))}"><span><b dir="ltr" class="notr">${esc(showPhone(p.phone))}</b>${p.contact_name ? `<small class="notr">${esc(p.contact_name)}</small>` : ''}</span>${PHONE_ICON}</a>`).join('') + '</div>' : '');
  }
  function phoneHtml() {
    if (!phones) return ''; // the numbers' table is not on the server (yet)
    const list = numbersOf(st.c.id);
    const note = st.phoneMsg ? `<p class="status cu-note ${st.phoneBad ? 'bad' : 'good'}">${esc(st.phoneMsg)}</p>` : '';
    const rows = list.map((p) => `<div class="cu-phone"><span>📱 واتس: <b dir="ltr">${esc(showPhone(p.phone))}</b>` +
      (p.contact_name ? `<small><span class="notr">${esc(p.contact_name)}</span> في الموبايل</small>` : '') +
      (p.last_sent_at ? `<small>آخر كشف اتبعت ${esc(whenText(localIso(p.last_sent_at), new Date()))}</small>` : '') + '</span>' +
      `<button type="button" class="linklike" data-cu-phone-del="${esc(p.phone)}">شيله</button></div>`).join('');
    if (list.length && !st.phoneEdit) {
      return callHtml(list) + rows +
        (list.length < MAX_NUMBERS ? '<button type="button" class="linklike cu-add" data-cu-phone-edit>+ ضيف رقم تاني</button>' : '') +
        (st.send ? '' : '<button type="button" class="cu-send" data-cu-send>ابعت كشف الحساب على الواتس</button>') + note;
    }
    // the numbers that came from the contacts list ({ p, name }), when more than one
    const tels = st.tels && st.tels.length > 1
      ? '<p class="hint">جه أكتر من رقم، اختار اللي هتضيفه:</p><div class="cu-tels">' +
        st.tels.map((t, i) => `<button type="button" class="secondary small" data-cu-tel="${i}"><b dir="ltr">${esc(showPhone(t.p))}</b>${t.name ? ` <small class="notr">${esc(t.name)}</small>` : ''}</button>`).join('') +
        '<button type="button" class="small" data-cu-tel="all">ضيفهم كلهم</button></div>'
      : '';
    return rows + `<div class="cu-phone"><span>${list.length ? '📱 رقم واتس جديد' : '📱 مالوش رقم واتس'}</span>` +
      (list.length ? '<button type="button" class="linklike" data-cu-phone-cancel>لغي</button>' : '') + '</div>' +
      // from the phone's contacts app by «مشاركة» → «نواقص عربي» (Chrome's own contacts list answered empty on the owner's phone)
      '<button type="button" class="secondary cu-pick" data-cu-share-pick>هات رقمه من أسامي الموبايل</button>' +
      (canPaste() ? '<button type="button" class="secondary cu-pick" data-cu-paste>الصق الرقم اللي نسخته</button>' : '') + tels +
      `<div class="cu-phone-in"><input id="cuPhoneIn" type="tel" inputmode="tel" autocomplete="off" placeholder="أو اكتب رقمه: 01xxxxxxxxx" value="${esc(st.phoneDraft || '')}" />` +
      '<button type="button" class="small" data-cu-phone-save>احفظ</button></div>' + note;
  }
  // add a number (a number already there only gets its name updated)
  let phoneBusy = false;   // «احفظ» twice: one row on the server, two on the screen
  async function savePhone(phone, name, quiet) {
    if (phoneBusy) return false;
    phoneBusy = true;
    try { return await writePhone(phone, name, quiet); } finally { phoneBusy = false; }
  }
  async function writePhone(phone, name, quiet) {
    const me = st, p = intlPhone(phone);
    if (!p) { me.phoneMsg = 'الرقم ده مش مظبوط. اكتبه زي 01012345678.'; me.phoneBad = true; drawStatement(); return false; }
    const list = numbersOf(me.c.id), had = list.find((x) => x.phone === p);
    if (!had && list.length >= MAX_NUMBERS) { me.phoneMsg = 'العميل ده عليه 5 أرقام، شيل واحد الأول.'; me.phoneBad = true; drawStatement(); return false; }
    const row = { customer_id: me.c.id, phone: p, contact_name: name ? String(name).trim().slice(0, 120) : (had && had.contact_name) || null, updated_at: new Date().toISOString() };
    const { error } = await db().from('ar_customer_phones').upsert(row, { onConflict: 'customer_id,phone' });
    if (error) { me.phoneMsg = 'مقدرتش أحفظ الرقم: ' + errText(error); me.phoneBad = true; if (st === me) drawStatement(); return false; }
    if (had) Object.assign(had, row);
    else { if (!phones.has(String(me.c.id))) phones.set(String(me.c.id), []); phones.get(String(me.c.id)).push(row); }
    if (!quiet) {
      Object.assign(me, { phoneEdit: false, tels: null, phoneDraft: '', phoneMsg: had ? 'الرقم ده كان متسجل، اتحدّث.' : 'اتحفظ الرقم.', phoneBad: false });
      if (st === me) drawStatement();
    }
    return true;
  }
  async function saveAll(tels) {
    const me = st;
    let n = 0;
    me.phoneBad = false;
    for (const t of tels) { if (await savePhone(t.p, t.name, true)) n++; if (st !== me) return; if (me.phoneBad) break; }
    if (!me.phoneBad) Object.assign(me, { phoneEdit: false, tels: null, phoneDraft: '', phoneMsg: `اتحفظ ${n} رقم.`, phoneBad: false });
    if (st === me) drawStatement();
  }
  async function deletePhone(phone) {
    const me = st;
    if (!root.confirm(tr('تشيل الرقم ده من العميل؟') + ' ' + showPhone(phone))) return;
    const { error } = await db().from('ar_customer_phones').delete().eq('customer_id', me.c.id).eq('phone', phone);
    if (error) { me.phoneMsg = 'مقدرتش أشيل الرقم: ' + errText(error); me.phoneBad = true; if (st === me) drawStatement(); return; }
    const list = numbersOf(me.c.id), i = list.findIndex((x) => x.phone === phone);
    if (i >= 0) list.splice(i, 1);
    if (!list.length) phones.delete(String(me.c.id));
    if (me.send && me.send.to === phone) me.send.to = null;
    Object.assign(me, { phoneMsg: 'اتشال الرقم.', phoneBad: false });
    if (st === me) drawStatement();
  }
  // the phone's contacts list (owner 2026-11-12: «باختار الرقم وبدوس تم … ما بلاقيش الرقم اتسحب»): every outcome now says
  // something, and if the phone closes and reopens the bot while the list is open (the pick is lost), the bot comes back to
  // that customer and says so
  // the contact shared from the phone's contacts app (owner 2026-11-12: Chrome's contacts list came back empty on his phone
  // every time): «هات رقمه من أسامي الموبايل» remembers the customer for 30 minutes; the contacts app → «مشاركة» → «نواقص عربي»
  // opens the bot with what was shared (ar/app.js takeShare), and its numbers are saved on that customer
  const SHARE_KEY = 'asker-cu-share';
  let shared = null; // { id, tels: [{ p, name }] }
  function rememberShare(id) { try { localStorage.setItem(SHARE_KEY, JSON.stringify({ id, at: Date.now() })); } catch (e) {} }
  function forgetShare() { try { localStorage.removeItem(SHARE_KEY); } catch (e) {} }
  function waitingShare() {
    try { const x = JSON.parse(localStorage.getItem(SHARE_KEY) || 'null'); return x && x.id != null && Date.now() - x.at < 30 * 60e3 ? x : null; } catch (e) { return null; }
  }
  async function takeContactShare(text, files) {
    const w = waitingShare();
    if (!w) return false;
    forgetShare();
    let body = String(text || '');
    for (const f of files || []) {
      if (/vcard|vcf/i.test(String(f.type || '') + ' ' + String(f.name || ''))) { try { body += '\n' + (await f.text()); } catch (e) {} }
    }
    shared = { id: w.id, tels: numbersIn(body) };
    if (root.AskerApp && root.AskerApp.showTab) root.AskerApp.showTab('customers');
    if (list && phones) applyShared(); else loadList(true);
    return true;
  }
  function applyShared() {
    if (!shared || !list || !phones) return;
    const sh = shared;
    shared = null;
    if (!list.some((x) => String(x.id) === String(sh.id))) return;
    if (!st || String(st.c.id) !== String(sh.id)) openStatement(sh.id);
    st.phoneEdit = true;
    if (!sh.tels.length) {
      Object.assign(st, { phoneMsg: 'اللي اتشارك من الأسامي مافيهوش رقم موبايل. شارك الاسم تاني (واختار «نص» لو سألك)، أو انسخ الرقم ودوس «الصق الرقم».', phoneBad: true });
      drawStatement();
      return;
    }
    if (sh.tels.length === 1) { savePhone(sh.tels[0].p, sh.tels[0].name); return; }
    Object.assign(st, { tels: sh.tels, phoneMsg: '', phoneBad: false });
    drawStatement();
  }
  // the number copied on the phone (from the contacts app or a WhatsApp chat): one tap
  const canPaste = () => !!(navigator.clipboard && navigator.clipboard.readText);
  async function pastePhone() {
    const me = st;
    let t = '';
    try {
      t = await navigator.clipboard.readText();
    } catch (e) {
      Object.assign(me, { phoneMsg: 'مقدرتش أقرا اللي متنسخ. الصقه في الخانة ودوس «احفظ».', phoneBad: true });
      if (st === me) drawStatement();
      return;
    }
    const p = intlPhone(t);
    if (!p) {
      Object.assign(me, { phoneDraft: String(t || '').trim().slice(0, 40), phoneMsg: 'اللي متنسخ مش رقم تليفون. انسخ الرقم نفسه وجرّب تاني.', phoneBad: true });
      if (st === me) drawStatement();
      return;
    }
    await savePhone(p, '');
  }
  function sendHtml() {
    const s = st.send, L2 = S();
    if (!s || !L2 || !phones) return '';
    const pays = L2.paymentChoices(st.moves);
    const monthId = L2.monthStartId(st.moves, new Date());
    if (s.from == null) s.from = pays.length ? pays[0].id : monthId;
    const opt = (id, title, sub) => `<button type="button" class="cu-opt${String(s.from) === String(id) ? ' on' : ''}" data-cu-from="${esc(id)}"><span>${esc(title)}<small>${esc(sub)}</small></span><i></i></button>`;
    const after = (p) => `${dateText(parseAt(p.at))} · بعدها ${p.sales} فاتورة` + (p.returns ? ` و${p.returns} مرتجع` : '');
    // which number (when there are several): the last one a statement went to, else the first
    const nums = numbersOf(st.c.id);
    if (!s.to || !nums.some((x) => x.phone === s.to)) {
      const last = [...nums].filter((x) => x.last_sent_at).sort((a, b) => String(b.last_sent_at).localeCompare(String(a.last_sent_at)))[0];
      s.to = (last || nums[0] || {}).phone || null;
    }
    let html = '<div class="cu-sendbox">';
    if (nums.length > 1) {
      html += '<h3>ابعت على:</h3><div class="chips cu-to">' + nums.map((x) => `<button type="button" class="chip${x.phone === s.to ? ' on' : ''}" data-cu-to="${esc(x.phone)}" dir="ltr">${esc(showPhone(x.phone))}</button>`).join('') + '</div>';
    }
    html += '<h3>الكشف يبدأ من:</h3>';
    html += pays.slice(0, s.showAll ? 60 : 4).map((p, i) => opt(p.id, i === 0 ? `آخر دفعة: ${money(p.paid)} ج` : i === 1 ? `الدفعة اللي قبلها: ${money(p.paid)} ج` : `دفعة ${money(p.paid)} ج`, after(p))).join('');
    if (!pays.length && !st.busy) html += '<p class="hint">مفيش دفعات في حسابه.</p>';
    if (!st.busy && ((pays.length > 4 && !s.showAll) || !st.done)) html += '<button type="button" class="secondary small cu-more" data-cu-more-pays>دفعات أقدم</button>';
    if (monthId != null && !pays.some((p) => String(p.id) === String(monthId))) {
      const n = st.moves.filter((m) => String(m.at) >= String(st.moves.find((x) => String(x.id) === String(monthId)).at)).length;
      html += opt(monthId, 'من أول الشهر ده', `${n} حركة`);
    }
    if (st.busy) html += '<p class="status">بيجيب الحركات…</p>';
    if (s.busy) html += '<p class="status">بيعمل الكشف…</p>';
    if (s.error) html += `<p class="status bad">مقدرتش أعمل الكشف: ${esc(s.error)}</p>`;
    if (!s.msg) {
      html += (s.from != null && !s.busy ? '<button type="button" class="cu-send" data-cu-make>جهّز الكشف والرسالة</button>' : '') +
        '<button type="button" class="secondary cu-more" data-cu-send-close>لغي</button>';
    } else {
      html += `<p class="status good">الكشف جاهز: ${s.pages} صفحة. <button type="button" class="linklike" data-cu-pdf>اتفرّج عليه</button></p>` +
        `<textarea id="cuMsg" rows="7">${esc(s.msg)}</textarea>` +
        '<button type="button" class="cu-send" data-cu-wa>افتح محادثته في الواتس وابعت</button>' +
        (s.sent ? '<p class="status good">اتفتحت محادثته في الواتس: دوس إرسال هناك.</p>' : '') +
        '<button type="button" class="secondary cu-more" data-cu-send-close>لغي</button>';
    }
    return html + '</div>';
  }
  async function openSend() {
    st.send = { from: null };
    drawStatement();
    // enough history for a few payments to choose from
    const me = st;
    for (let i = 0; me.busy && i < 100; i++) await new Promise((r) => setTimeout(r, 150));   // his page is still loading: wait for it, then ask for the rest
    if (st === me && !st.done && payCount(st) < 4) await loadMoves(4);
  }
  async function makeStatement() {
    const me = st, s = me && me.send, L2 = S();
    if (!s || s.busy || !L2 || !root.AskerStatement) return;
    const stmt = L2.statementFrom(me.moves, s.from);
    if (!stmt) return;
    s.busy = true; s.error = ''; drawStatement();
    try {
      const now = new Date();
      // the items' pictures from the store (owner 2026-11-16); no picture / any trouble = the statement as before
      let photos = null;
      try { const P = root.AskerItemPhotos; if (P) { const m = await P.forNames(db(), P.namesOf(stmt)); if (m.size) photos = m; } } catch (e) { photos = null; }
      const pdf = await root.AskerStatement.makePdf(stmt, { name: me.c.name, id: me.c.id, now, photos });
      const rand = (root.crypto && root.crypto.randomUUID && root.crypto.randomUUID()) || Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
      const key = L2.fileKey(now, rand);
      const up = await db().storage.from('ar-statements').upload(key, pdf.blob, { contentType: 'application/pdf', upsert: false });
      if (up && up.error) throw new Error(up.error.message || String(up.error));
      const sg = await db().storage.from('ar-statements').createSignedUrls([key], 30 * 86400);
      const link = sg && !sg.error && sg.data && sg.data[0] && sg.data[0].signedUrl;
      if (!link) throw new Error((sg && sg.error && sg.error.message) || 'مفيش لينك');
      if (s.pdfUrl) URL.revokeObjectURL(s.pdfUrl);
      Object.assign(s, { stmt, link, pages: pdf.pages, pdfUrl: URL.createObjectURL(pdf.blob), sent: false });
      s.msg = L2.messageText({ name: me.c.name, from: stmt.from, balance: stmt.closing, link, photos: !!photos });
    } catch (e) {
      s.error = errText(e);
    } finally {
      s.busy = false;
      if (st === me) drawStatement();
    }
  }
  function openWa() {
    const me = st, s = me.send, p = s && numbersOf(me.c.id).find((x) => x.phone === s.to);
    if (!s || !s.msg || !p) return;
    const t = String(($('cuMsg') && $('cuMsg').value) || s.msg).trim();
    if (root.AskerApp && root.AskerApp.openWhatsApp) root.AskerApp.openWhatsApp(t, p.phone);
    else root.open('https://wa.me/' + p.phone + '?text=' + encodeURIComponent(t), '_blank');
    s.sent = true;
    const at = new Date().toISOString();
    db().from('ar_customer_phones').update({ last_sent_at: at, last_sent_from: s.stmt.from }).eq('customer_id', me.c.id).eq('phone', p.phone)
      .then(({ error }) => { if (!error) Object.assign(p, { last_sent_at: at, last_sent_from: s.stmt.from }); });
    drawStatement();
  }
  // ---------- the customer's personal link and «وقّف الآجل» (owner 2026-11-13, IDEAS row 1; owner only) ----------
  const ownerHere = () => !(root.AskerStaff && root.AskerStaff.isStaff && root.AskerStaff.isStaff());
  async function loadLink(me) {
    try {
      const { data, error } = await db().from('ar_customer_links').select('token,created_at,last_seen_at,seen_count').eq('customer_id', me.c.id).maybeSingle();
      if (error) throw new Error(error.message || String(error));
      me.link = data || null; me.linkOff = false;
    } catch (e) {
      me.link = null; me.linkOff = true; // the table is not on the server (yet)
    }
    if (st === me) drawStatement(true);
  }
  // the number to send to: the last one a statement went to, else the first
  function linkNumber(id) {
    const nums = numbersOf(id);
    const last = [...nums].filter((x) => x.last_sent_at).sort((a, b) => String(b.last_sent_at).localeCompare(String(a.last_sent_at)))[0];
    return (last || nums[0] || {}).phone || null;
  }
  function openLinkChat(me, token, phone) {
    const t = linkMessage(me.c.name, linkUrl(location.href, token));
    if (root.AskerApp && root.AskerApp.openWhatsApp) root.AskerApp.openWhatsApp(t, phone);
    else root.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(t), '_blank');
  }
  async function sendLink(fresh) {
    const me = st;
    if (!me || me.linkBusy) return;
    const phone = linkNumber(me.c.id);
    if (!phone) { Object.assign(me, { linkMsg: 'ضيف رقم الواتس بتاعه الأول، وبعدين ابعتله الرابط.', linkBad: true }); drawStatement(); return; }
    if (fresh && me.link && !root.confirm(tr('الرابط القديم هيبطل على طول، وهيتبعتله رابط جديد. أكمّل؟'))) return;
    // the same link again: WhatsApp opens at once
    if (!fresh && me.link && me.link.token) {
      openLinkChat(me, me.link.token, phone);
      Object.assign(me, { linkMsg: 'اتفتحت محادثته في الواتس ومعاها رابطه: دوس إرسال هناك.', linkBad: false });
      drawStatement();
      return;
    }
    me.linkBusy = true; me.linkMsg = ''; drawStatement();
    try {
      const { data, error } = await db().rpc('ar_customer_link', { p_customer: me.c.id, p_new: !!fresh });
      if (error) throw new Error(error.message || String(error));
      if (!data || !data.ok || !data.token) throw new Error((data && data.error) || 'مفيش رابط');
      me.link = fresh || !me.link ? { token: data.token, created_at: new Date().toISOString(), last_seen_at: null, seen_count: 0 } : Object.assign(me.link, { token: data.token });
      openLinkChat(me, data.token, phone);
      Object.assign(me, { linkMsg: 'اتفتحت محادثته في الواتس ومعاها رابطه: دوس إرسال هناك.', linkBad: false });
    } catch (e) {
      Object.assign(me, { linkMsg: 'الرابط ما اتعملش: ' + errText(e), linkBad: true });
    } finally {
      me.linkBusy = false;
      if (st === me) drawStatement();
    }
  }
  // «👁 شوف صفحته» (owner 2026-11-17: «فتحي رابطه بيبعت رسالة على الواتس بتاعه … اعملها زرار احسن … يفتح لي صفحة العميل زي ما هو بيشوفها»): his page, as he sees it,
  // opens in a new tab here on the owner's phone: nothing is sent to him, and the look is not counted as him opening his link (store.js tells the server it is a look).
  // The tab is opened inside the tap (a phone's pop-up blocker lets it) and gets its address a moment later; a customer with no link yet gets one made (not sent).
  async function viewPage() {
    const me = st;
    if (!me || me.linkBusy) return;
    const go = (w, token) => { const url = linkUrl(location.href, token); if (w && !w.closed) w.location.href = url; else root.open(url, '_blank'); };
    const w = root.open('', '_blank');
    if (me.link && me.link.token) { go(w, me.link.token); return; }
    me.linkBusy = true; me.linkMsg = ''; drawStatement();
    try {
      const { data, error } = await db().rpc('ar_customer_link', { p_customer: me.c.id, p_new: false });
      if (error) throw new Error(error.message || String(error));
      if (!data || !data.ok || !data.token) throw new Error((data && data.error) || 'مفيش رابط');
      me.link = { token: data.token, created_at: new Date().toISOString(), last_seen_at: null, seen_count: 0 };
      go(w, data.token);
    } catch (e) {
      if (w && !w.closed) w.close();
      Object.assign(me, { linkMsg: 'الصفحة ما اتفتحتش: ' + errText(e), linkBad: true });
    } finally {
      me.linkBusy = false;
      if (st === me) drawStatement();
    }
  }
  // «📱 QR لحسابه» (owner 2026-11-23: «زباينى ناس على قدها فى التكنولوجيا محتاجين نبسط الامور عليهم» … «هعمل ٢ كيو ار واحد للعملا و واحد لمستخدمين الموقع»;
  // mockup customer_qr_2026-11-23, «ا موافق»): his own link as a big code ON THE SCREEN (never printed: it opens his account) for him to photograph with his phone
  // at the counter. The same secret as the WhatsApp link (one is made, not sent, when he has none); «from=qr» makes his page put «ثبّت التطبيق» first.
  // The code for everybody else (the site) is the printed one of «رابط الموقع» (ar/store-link.js), same library.
  const QR_LIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
  let qrLoading = null;
  function loadQr() {
    if (root.qrcode) return Promise.resolve(root.qrcode);
    if (!qrLoading) qrLoading = new Promise((ok, bad) => {
      const s = document.createElement('script');
      s.src = QR_LIB; s.onload = () => (root.qrcode ? ok(root.qrcode) : bad(new Error('lib'))); s.onerror = () => { qrLoading = null; bad(new Error('lib')); };
      document.head.append(s);
    });
    return qrLoading;
  }
  const qrUrl = (base, token) => linkUrl(base, token) + '&from=qr';
  function closeQr() { const d = document.getElementById('cuQr'); if (d) d.remove(); }
  function drawQr(name, url, svg) {
    closeQr();
    const d = document.createElement('div');
    d.id = 'cuQr'; d.className = 'cu-qr';
    d.innerHTML = `<div class="cu-qr-card" role="dialog" aria-modal="true" data-url="${esc(url)}">` +
      `<b class="cu-qr-name">${esc(tr('حساب'))} ${esc(name)}</b><p class="hint">${esc(tr('خلّيه يفتح الكاميرا ويصوّر الكود'))}</p>` +
      `<div class="cu-qr-img">${svg}</div>` +
      `<ol class="cu-qr-steps"><li>${esc(tr('يفتح الكاميرا ويصوّر الكود'))}</li><li>${esc(tr('يدوس اللينك اللي يظهر: يفتح حسابه'))}</li><li>${esc(tr('يدوس «📲 ثبّت التطبيق»: الأيقونة على شاشته'))}</li></ol>` +
      `<p class="hint cu-qr-ios">${esc(tr('آيفون: زرار المشاركة ⬆ ← «إضافة إلى الشاشة الرئيسية»'))}</p>` +
      `<button type="button" class="secondary cu-qr-close" data-cu-qr-close>${esc(tr('خلاص، اقفل'))}</button></div>`;
    document.body.appendChild(d);
  }
  async function showQr() {
    const me = st;
    if (!me || me.linkBusy) return;
    me.linkBusy = true; me.linkMsg = ''; drawStatement();
    try {
      let token = me.link && me.link.token;
      if (!token) {
        const { data, error } = await db().rpc('ar_customer_link', { p_customer: me.c.id, p_new: false });
        if (error) throw new Error(error.message || String(error));
        if (!data || !data.ok || !data.token) throw new Error((data && data.error) || 'مفيش رابط');
        me.link = { token: data.token, created_at: new Date().toISOString(), last_seen_at: null, seen_count: 0 };
        token = data.token;
      }
      const qr = await loadQr(), url = qrUrl(location.href, token);
      const q = qr(0, 'M'); q.addData(url); q.make();
      drawQr(me.c.name, url, q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }));
    } catch (e) {
      Object.assign(me, { linkMsg: 'الكود ما اتعملش: ' + errText(e), linkBad: true });
    } finally {
      me.linkBusy = false;
      if (st === me) drawStatement();
    }
  }
  async function setStop(on) {
    const me = st;
    if (!me || me.stopBusy || !stops) return;
    me.stopBusy = true; drawStatement();
    try {
      const t = db().from('ar_customer_stops');
      const { error } = on ? await t.upsert({ customer_id: me.c.id }, { onConflict: 'customer_id' }) : await t.delete().eq('customer_id', me.c.id);
      if (error) throw new Error(error.message || String(error));
      if (on) stops.set(String(me.c.id), { customer_id: me.c.id, stopped_at: new Date().toISOString() });
      else stops.delete(String(me.c.id));
      Object.assign(me, { linkBad: false, linkMsg: on ? 'اتوقف الآجل: رابطه بيقوله «حسابك موقوف»، وطلباته من الموقع كاش بس.' : 'رجع الآجل: يقدر يطلب على حسابه تاني.' });
    } catch (e) {
      Object.assign(me, { linkMsg: 'ما اتغيرش: ' + errText(e), linkBad: true });
    } finally {
      me.stopBusy = false;
      if (st === me) drawStatement();
    }
  }
  function linkHtml() {
    if (!ownerHere() || !stops || st.linkOff || st.link === undefined) return '';
    const stop = stops.get(String(st.c.id));
    const l = st.link;
    const seen = !l ? 'لسه ما اتبعتلوش رابط' : l.last_seen_at ? `فتح رابطه: ${whenText(localIso(l.last_seen_at), new Date())}` : 'لسه ما فتحش رابطه';
    return '<div class="cu-link">' +
      (stop ? `<p class="cu-stopped">⛔ موقوف من ${esc(whenText(localIso(stop.stopped_at), new Date()))}: رابطه بيقوله «حسابك موقوف»، وطلباته كاش بس</p>` : '') +
      `<button type="button" class="cu-send" data-cu-link-send${st.linkBusy ? ' disabled' : ''}>🔗 ابعتله رابط حسابه على الواتس</button>` +
      `<button type="button" class="cu-qrbtn" data-cu-link-qr${st.linkBusy ? ' disabled' : ''}>📱 QR لحسابه: صوّره من موبايله</button>` +
      `<button type="button" class="secondary cu-view" data-cu-link-view${st.linkBusy ? ' disabled' : ''}>👁 شوف صفحته</button>` +
      (stop
        ? `<button type="button" class="secondary cu-unstop" data-cu-unstop${st.stopBusy ? ' disabled' : ''}>✅ رجّع الآجل</button>`
        : `<button type="button" class="cu-stop" data-cu-stop${st.stopBusy ? ' disabled' : ''}>⛔ وقّف الآجل</button>`) +
      `<div class="cu-link-seen"><span>${esc(seen)}</span>${l ? '<button type="button" class="linklike" data-cu-link-new>🔄 رابط جديد</button>' : ''}</div>` +
      (st.linkMsg ? `<p class="status cu-note ${st.linkBad ? 'bad' : 'good'}">${esc(st.linkMsg)}</p>` : '') +
      '</div>';
  }
  // «💵 دفعة» (owner 2026-11-22/23: «ا، الدفعات» then «بعد 12.3»; mockup customer_payment_2026-11-22): the amount (the number ready, a tap replaces it), his balance
  // before and after, who took it (the one signed in), an optional note; «سجّل الدفعة» puts it in «البيع المؤقت» as a waiting payment (AskerTempSale.queuePayment)
  // and the robot enters it in PharmaFly his way. The owner, and staff who may use «البيع المؤقت» (the same table and rule as a bill).
  // Since 2026-12-30 (mockup payment_box_2026-12-30): the box it ends in (cash / Vodafone / Insta), the owner's button is also his yes to the robot, and where the payment
  // and its transfer got to is followed here (ar/paybox.js).
  const payAllowed = () => !!(root.AskerTempSale && root.AskerTempSale.queuePayment) && (ownerHere() || !!(root.AskerStaff && root.AskerStaff.can && root.AskerStaff.can('tempsale')));
  function payHtml() {
    if (!st || !payAllowed()) return '';
    const p = st.pay || {}, live = `<div id="cuPayLive">${st.payLive ? st.payLive.html() : ''}</div>`;
    if (!p.open) return live + `<button type="button" class="cu-paybtn" data-cu-pay>💵 دفعة</button>` + (p.msg ? `<p class="status ${p.bad ? 'bad' : 'good'}">${esc(p.msg)}</p>` : '');
    const amt = parseFloat(String(p.amount || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫,]/g, '.')) || 0;
    return live + `<div class="cu-paybox"><label class="cu-paylbl" for="cuPayAmt">دفع كام؟</label>` +
      `<input id="cuPayAmt" type="number" inputmode="decimal" min="0" step="0.5" dir="ltr" value="${esc(p.amount || '')}" placeholder="0" aria-label="المبلغ" />` +
      (PB() ? `<div class="cu-paylbl">${PB().T.where}</div>` + PB().chips(p.box || 'cash', 'data-cu-paybox', p.busy) : '') +
      `<div class="cu-payafter" id="cuPayAfter">${payAfter(amt)}</div>` +
      `<div class="vo-row"><input id="cuPayNote" type="text" maxlength="300" placeholder="ملاحظة (اختياري)" value="${esc(p.note || '')}" aria-label="ملاحظة" />${root.AskerVoice ? root.AskerVoice.button('#cuPayNote', 'قول الملاحظة') : ''}</div>` +
      `<button type="button" class="cu-paygo" data-cu-paygo${amt > 0 && !p.busy ? '' : ' disabled'}>${ownerHere() && PB() ? PB().T.go : '💵 سجّل الدفعة'}</button>` +
      `<button type="button" class="secondary small" data-cu-paycancel>إلغاء</button>` +
      (p.msg ? `<p class="status ${p.bad ? 'bad' : 'good'}">${esc(p.msg)}</p>` : '') + '</div>';
  }
  const PB = () => root.AskerPayBox || null;
  // his balance before and after, what happens to the money, and who took it when it is a staff member
  function payAfter(amt) {
    const now = num(st.c.balance), after = Math.round((now - amt) * 100) / 100, box = PB() && PB().boxOf((st.pay || {}).box || 'cash');
    const who = ownerHere() ? '' : (root.AskerStaff && root.AskerStaff.myId && root.AskerStaff.nameOf ? root.AskerStaff.nameOf(root.AskerStaff.myId()) : '') || 'انت';
    return `<span>رصيده دلوقتي</span> <b>${esc(balanceText(now).text)}</b>` + (amt > 0 ? ` <span>← بعد الدفعة</span> <b>${esc(balanceText(after).text)}</b>` : '') +
      (box && box.id ? `<br><span>${box.then}</span>` : '') + (who ? `<br><span>استلمها:</span> <b class="notr">${esc(who)}</b>` : '');
  }
  // the payments of this account that are on their way (ar/paybox.js), looked at while the account is open
  function followPays(me) {
    if (!PB() || !payAllowed()) return;
    me.payLive = PB().follow({ customer: me.c.id, owner: ownerHere(), nameOf: (id) => (ownerHere() && id && root.AskerStaff && root.AskerStaff.nameOf ? root.AskerStaff.nameOf(id) : ''),
      queued: () => (root.AskerTempSale.waiting ? root.AskerTempSale.waiting(me.c.id) : []), el: () => (st === me ? $('cuPayLive') : null) });
    me.payLive.load();
  }
  async function payGo() {
    const me = st;
    if (!me || !me.pay || me.pay.busy) return;
    const amt = parseFloat(String(me.pay.amount || '').replace(/[٫,]/g, '.')) || 0;
    if (!(amt > 0)) return;
    // the same amount for him since yesterday: it goes in at once now, so a second one is asked about first
    const day = Date.now() - 864e5;
    if (PB() && me.pay.again !== amt && ((me.payLive && me.payLive.paidLately(amt)) || me.moves.some((m) => m.kind === 'payment' && Math.abs(num(m.paid) - amt) < 0.01 && +(parseAt(m.at) || 0) > day))) {
      me.pay.again = amt; me.pay.msg = PB().T.again; me.pay.bad = true; drawStatement(); return;
    }
    me.pay.busy = true; me.pay.msg = ''; drawStatement();
    try {
      const rec = await root.AskerTempSale.queuePayment({ customer: me.c, amount: amt, note: me.pay.note || '', box: me.pay.box, ask: ownerHere() });
      if (!rec) throw new Error('bad');
      // from here the card above the button says where it got to
      me.pay = { open: false, msg: PB() ? '' : `اتسجّلت دفعة ${money(amt)} ج: مستنية تدخل فارمافلاي (في «البيع المؤقت»).`, bad: false };
      if (me.payLive) me.payLive.load();
    } catch (e) { me.pay.busy = false; me.pay.msg = 'ما اتسجّلتش، جرّب تاني.'; me.pay.bad = true; }
    if (st === me) drawStatement();
  }
  // soft = something arrived from the server, not a tap of his: the box he is typing in (a payment, a number, the message) is left alone
  function drawStatement(soft) {
    const box = $('cuSt');
    if (!box) return;
    $('cuListView')?.classList.toggle('hidden', !!st);
    box.classList.toggle('hidden', !st);
    if (!st) { box.innerHTML = ''; return; }
    const c = st.c, b = balanceText(c.balance), lim = limitOf(c), now = new Date();
    const limLine = lim
      ? (isOver(c) ? `الحد ${money(lim)} ج · زيادة ${money(num(c.balance) - lim)} ج` : `الحد ${money(lim)} ج · ${Math.max(0, Math.round(100 * num(c.balance) / lim))}% من الحد`)
      : 'مالوش حد في كارته';
    const sums = monthSums(st.moves, now);
    const shownMoves = movesFor(st.moves, st.filter);
    let body = '', lastDay = '';
    for (const m of shownMoves) {
      const t = parseAt(m.at), k = t ? dayKey(t) : '';
      if (k !== lastDay) { body += `<h3 class="cu-day">${esc(dayLabel(t, now))}</h3>`; lastDay = k; }
      body += moveHtml(m);
    }
    const items = st.filter === 'items' && !!root.AskerAcctItems;   // «🧾 الأصناف»: what passed through the account, with pictures (ar/account-items.js)
    if (!shownMoves.length && !st.busy && !st.error) body = `<p class="hint">${st.moves.length ? 'مفيش حركات من النوع ده في اللي ظاهر.' : 'مفيش حركات للعميل ده.'}</p>`;
    const chip = (f, label) => `<button type="button" class="chip${st.filter === f ? ' on' : ''}" data-cu-filter="${f}">${label}</button>`;
    const html =
      `<button type="button" class="secondary small cu-back" data-cu-back>→ رجوع للعملاء</button>` +
      `<div class="cu-head"><div class="cu-name"><strong class="notr">${esc(c.name)}</strong> <span class="hint">كود ${esc(c.id)}</span></div>` +
      `<div class="cu-bal ${b.cls}">${esc(b.text)}</div><div class="hint">${esc(limLine)}</div>` + lastOpHtml() + othersHtml() + limHtml() +
      (st.monthDone ? `<div class="cu-sum"><div>اشترى الشهر ده<b>${esc(money(sums.bought))} ج</b></div><div>دفع الشهر ده<b class="paid">${esc(money(sums.paid))} ج</b></div></div>` : '') +
      payHtml() + phoneHtml() + linkHtml() +
      '</div>' +
      sendHtml() +
      `<div class="chips cu-filter" role="group" aria-label="نوع الحركة">${chip('all', 'الكل')}${chip('sales', 'المبيعات')}${chip('payments', 'المدفوعات')}${root.AskerAcctItems ? chip('items', '🧾 الأصناف') : ''}</div>` +
      (items ? '<div id="cuItems"></div>' : `<div id="cuMoves">${body}</div>`) +
      (items ? '' : st.error ? `<p class="status bad">مقدرتش أجيب الحركات: ${esc(st.error)}</p>` : '') +
      (st.busy && !items ? '<p class="status">بيجيب الحركات…</p>' : '') +
      (!st.done && !st.busy && !items ? '<button type="button" class="secondary cu-more" data-cu-older>اعرض أقدم</button>' : '') +
      (st.done && st.moves.length && !items ? `<p class="hint">ده كل حسابه: ${st.moves.length} حركة من أول ${esc(dateText(parseAt(st.moves[st.moves.length - 1].at)))}.</p>` : '');
    const typing = !!st.items && st.items.typing();
    if (soft && root.AskerBoxes) root.AskerBoxes.swapAround(box, html); else box.innerHTML = html;
    if (items) itemsOf(st).place($('cuItems'), typing);
  }
  // the items of this account, made the first time he opens the tab and kept while the statement is open
  function itemsOf(me) {
    if (!me.items) {
      const base = String(db().supabaseUrl || '').replace(/\/$/, '') + '/storage/v1/object/public/ar-store-img/';
      me.items = root.AskerAcctItems.create({ own: true, imgBase: base, call: async (args) => {
        const { data, error } = await db().rpc('ar_customer_items', { p_customer_id: me.c.id, ...args });
        if (error) throw error;
        return data;
      } });
    }
    return me.items;
  }
  // an account over its limit that moved today (or opened from its notification): the last movement comes first, before the rest of the account
  function lastOpHtml() {
    if (!st.last || !st.moves.length) return '';
    const m = st.moves[0], t = parseAt(m.at);
    return `<div class="cu-last"><span class="cu-last-tag">آخر عملية${t ? ' · ' + esc(dayLabel(t, new Date())) : ''}</span>${moveHtml(m)}</div>`;
  }
  // the other accounts over their limit that moved today, under that movement (owner 2026-12-29: «بيظهرلى اخر حساب معدى فقط … لو فى التحديثه 2 او تلاته مش بشوفهم»):
  // each notification opens one account, so the ones before it are a tap away here
  function othersHtml() {
    if (!st.last) return '';
    const more = movedToday(creditOnly(list || []).filter((c) => isOver(c) && String(c.id) !== String(st.c.id)), new Date());
    return more.length ? `<div class="cu-others"><h3 class="al-h">معدّيين الحد واتحركوا النهارده كمان <b class="al-n">${more.length}</b></h3>${more.map(rowHtml).join('')}</div>` : '';
  }
  let pushed = 0;
  function openStatement(id, last) {
    const c = (list || []).find((x) => String(x.id) === String(id));
    if (!c) return;
    st = { c, moves: [], done: false, monthDone: false, filter: 'all', open: new Set(), busy: false, error: '', link: undefined, last: !!last || (isOver(c) && movedToday([c], new Date()).length > 0) };
    try { history.pushState({ cuSt: ++pushed }, ''); } catch (e) {}
    drawStatement();
    window.scrollTo?.(0, 0);
    loadMoves();
    if (ownerHere() && stops) loadLink(st);
    if (ownerHere()) loadLimit(st);
    followPays(st);
  }
  // ---------- «✏️ تعديل الحد» (owner 2026-11-22: «اعمل لي اوبشن ان انا اعدل الحدود دي في السيستم من العملاء … وانا هعلمك تعديل الحد … عشان لو انا عدلت الحد اديلك الامر ان انت تخش تعدله»).
  // Since 2027-01-01 his press is the robot's order: one climit row of ar_item_ops per customer (migration 202701012000, Hub\purchase_entry\CUST_LIMIT.ps1), followed here until it ends.
  // Typed by hand in PharmaFly meanwhile = the customers' sync closes it. The owner only. ----------
  // the rest of his card in PharmaFly (ar/card-edit.js, 2027-01-01)
  const cardBtn = () => (root.AskerCardEdit ? ' <button type="button" class="secondary small cu-lim-btn" data-cu-card>✏️ تعديل الكارت</button>' : '');
  const LIM = { pending: 'مستني الروبوت', running: 'الروبوت بيكتبه دلوقتي', failed: 'الروبوت وقف' };
  async function loadLimit(me, quiet) {
    clearTimeout(me.limTimer);
    try {
      me.lim = await root.AskerOpsLib.readLimit(db(), me.c.id);
      me.c.credit_limit = me.lim.card;   // the list may be some minutes old
    } catch (e) { if (!me.lim) me.lim = null; }   // no internet: what was shown stays, and with nothing shown yet the button does not come
    if (st !== me) return;
    // looked at again while the robot has it; never while he types
    if (me.lim && me.lim.open && me.lim.open.status !== 'failed') me.limTimer = setTimeout(() => { if (st === me) { if (root.document.hidden || me.limEdit || me.limBusy) me.limTimer = setTimeout(() => st === me && loadLimit(me), 8000); else loadLimit(me); } }, 8000);
    const now = JSON.stringify([me.lim, me.limMsg]);
    if (!quiet && now !== me.limSeen) { me.limSeen = now; if (!me.limEdit) drawStatement(true); }
  }
  const limMoney = (v) => (num(v) > 0 ? `${money(v)} ج` : 'من غير حد');
  function limHtml() {
    if (!st || !ownerHere() || !st.lim) return '';
    const msg = st.limMsg ? `<p class="status cu-note ${st.limBad ? 'bad' : 'good'}">${esc(st.limMsg)}</p>` : '', x = st.lim.open;
    if (st.limEdit) {
      const v = x ? x.args.to : st.lim.now || '';
      return `<div class="cu-lim"><label class="hint" for="cuLimIn">الحد الجديد</label><input id="cuLimIn" type="number" inputmode="decimal" min="0" step="100" dir="ltr" value="${esc(v)}" />` +
        `<div class="cu-lim-acts"><button type="button" class="cu-lim-ok" data-cu-lim-save${st.limBusy ? ' disabled' : ''}>غيّره في فارمافلاي</button><button type="button" class="secondary" data-cu-lim-cancel>إلغاء</button></div></div>` + msg;
    }
    if (x) {
      const b = (k, t) => `<button type="button" class="linklike" data-cu-lim-${k}>${t}</button>`;
      return `<div class="cu-lim cu-lim-wait${x.status === 'failed' ? ' cu-lim-stop' : ''}"><span><b>الحد الجديد ${esc(limMoney(x.args.to))}</b> <span class="cu-lim-tag">${LIM[x.status]}</span></span>` +
        (x.status === 'running' ? '' : `<span class="cu-lim-acts">${x.status === 'failed' ? b('again', 'جرّب تاني') : ''}${b('edit', 'غيّره')}${b('drop', 'الغيه')}</span>`) +
        (x.status === 'failed' && x.why ? `<small class="cu-lim-why">${esc(x.why)}</small>` : '') + '</div>' + cardBtn() + msg;   // the rest of his card never waits for his limit
    }
    const d = st.lim.done && st.lim.now !== limitOf(st.c) ? `<p class="status cu-note good">${esc(`اتغيّر في فارمافلاي ✓ حده دلوقتي ${limMoney(st.lim.now)}`)}</p>` : '';
    return '<button type="button" class="secondary small cu-lim-btn" data-cu-lim-edit>✏️ تعديل الحد</button>' + cardBtn() + (msg || d);
  }
  const LIM_ERR = { limit_changed: 'حده كان اتغيّر من ساعة ما الصفحة اتفتحت. راجعه وجرّب تاني.', limit_same: 'ده نفس الحد اللي في كارته دلوقتي.', limit_running: 'الروبوت بيكتبه دلوقتي. استنى دقيقة.', running: 'الروبوت بيكتبه دلوقتي. استنى دقيقة.', customer: 'العميل ده مش في كروت الآجل.', limit: 'اكتب الحد بالأرقام، صفر أو أكتر.', closed: 'اتقفل قبل كده.' };
  async function limDo(me, fn, args, good) {
    me.limBusy = true; me.limMsg = ''; drawStatement();
    try {
      const { data, error } = await db().rpc(fn, args);
      if (error) throw error;
      if (!data || !data.ok) { me.limMsg = LIM_ERR[(data || {}).error] || 'ما اتنفذتش. جرّب تاني.'; me.limBad = true; } else { me.limEdit = false; me.limId = ''; me.limMsg = good; me.limBad = false; }
    } catch (e) { me.limMsg = 'ما اتنفذتش: ' + errText(e); me.limBad = true; }
    try { await loadLimit(me, true); } finally { me.limBusy = false; }   // only now is a second tap a change of this one, not a second request
    if (st === me) drawStatement();
  }
  function saveLimit() {
    const me = st, inp = $('cuLimIn');
    if (!me || me.limBusy || !inp) return;
    const raw = String(inp.value).trim(), v = Math.round(Number(raw) * 100) / 100;
    const bad = (m) => { me.limMsg = m; me.limBad = true; drawStatement(); };
    if (raw === '' || !Number.isFinite(v) || v < 0 || v > 100000000) return bad(LIM_ERR.limit);
    if (v === me.lim.now) return bad(LIM_ERR.limit_same);
    // the same number sent twice (the net dropped after the first) is one order
    if (me.limFor !== v || !me.limId) { me.limFor = v; me.limId = crypto.randomUUID(); }
    return limDo(me, 'ar_item_op_request', { p_client: me.limId, p_kind: 'climit', p_item: Number(me.c.id), p_name: String(me.c.name || '').slice(0, 200), p_qty: 1, p_args: { from: me.lim.now, to: v } }, '');
  }
  function actLimit(action) {
    const me = st, x = me && me.lim && me.lim.open;
    if (!x || me.limBusy) return;
    if (action === 'cancel' && !root.confirm(tr('تلغي طلب الحد الجديد؟'))) return;
    return limDo(me, 'ar_item_op_act', { p_id: x.id, p_action: action }, action === 'cancel' ? 'اتلغى.' : '');
  }
  function closeStatement() {
    st = null;
    drawStatement();
    drawList();
  }

  function draw() {
    drawList();
    if (st) drawStatement();
  }
  // the list on a chosen filter, from outside the screen (the home's «محتاج شغل», a card of «📊 التقارير»): the search emptied, an open statement closed
  function presetView(v) {
    view = v; if (view === 'chronic') chronMode = 'late'; shown = SHOW; query = ''; if ($('cuQ')) $('cuQ').value = '';
    // drawn here too: a list loaded in the last five minutes is not drawn again when the screen opens
    if (st) closeStatement(); else drawList();
  }
  function bind() {
    const panel = $('customersPanel');
    if (!panel) return;
    // «محتاج شغل» on the home: its «ديون قديمة» row opens this list on that view (before the tab opens)
    document.addEventListener('click', (e) => {
      const b = e.target.closest('.todo-row[data-go="customers"][data-view]');
      if (b) presetView(b.dataset.view);
    }, true);
    panel.addEventListener('click', (e) => {
      const v = e.target.closest('[data-cu-view]');
      if (v) { view = v.dataset.cuView; shown = SHOW; if (query && view === 'over') { query = ''; $('cuQ').value = ''; } drawList(); return; }
      // «ديون قديمة»: the days with no movement, and the reminder
      const dd = e.target.closest('[data-cu-days]');
      if (dd) { oldDays = Number(dd.dataset.cuDays); try { localStorage.setItem(DAYS_KEY, String(oldDays)); } catch (e2) { /* private window */ } shown = SHOW; note(''); drawList(); return; }
      const rm = e.target.closest('[data-cu-remind]');
      if (rm) { remind(rm.dataset.cuRemind); return; }
      // «💊 مزمن»: the refill message, and «✓ خلصنا» (hidden on this phone until he buys again or 14 days)
      const cm = e.target.closest('[data-cu-chron-mode]');
      if (cm) { chronMode = cm.dataset.cuChronMode === 'all' ? 'all' : 'late'; drawList(); return; }
      const cr = e.target.closest('[data-cu-chron]');
      if (cr) { chronRemind(cr.dataset.cuChron); return; }
      const cd = e.target.closest('[data-cu-chron-done]');
      if (cd) { if (root.AskerChronic) root.AskerChronic.snooze(cd.dataset.cuChronDone); drawList(); return; }
      const row = e.target.closest('[data-cu]');
      if (row) { openStatement(row.dataset.cu); return; }
      if (e.target.closest('[data-cu-more]')) { shown += SHOW; drawList(); return; }
      if (e.target.closest('[data-cu-back]')) {
        if (history.state && history.state.cuSt) history.back(); else closeStatement();
        return;
      }
      const f = e.target.closest('[data-cu-filter]');
      if (f && st) { st.filter = f.dataset.cuFilter; drawStatement(); return; }
      const it = e.target.closest('[data-cu-items]');
      if (it && st) {
        const mv = st.moves.find((m) => String(m.id) === it.dataset.cuItems), id = mv?.id;
        if (id != null) { if (st.open.has(id)) st.open.delete(id); else { st.open.add(id); loadPics(Array.isArray(mv.items) ? mv.items : []); } drawStatement(); }
        return;
      }
      if (e.target.closest('[data-cu-older]')) { loadMoves(); return; }
      // the customer's WhatsApp number
      if (!st) return;
      if (e.target.closest('[data-cu-call]')) { st.callOpen = !st.callOpen; drawStatement(); return; }
      if (e.target.closest('[data-cu-card]')) { root.AskerCardEdit.open('cust', st.c.id, st.c.name); return; }
      if (e.target.closest('[data-cu-lim-edit]')) { st.limEdit = true; st.limMsg = ''; drawStatement(); const i = $('cuLimIn'); if (i) { i.focus(); i.select(); } return; }
      if (e.target.closest('[data-cu-lim-cancel]')) { st.limEdit = false; st.limMsg = ''; drawStatement(); return; }
      if (e.target.closest('[data-cu-lim-save]')) { saveLimit(); return; }
      if (e.target.closest('[data-cu-lim-again]')) { actLimit('retry'); return; }
      if (e.target.closest('[data-cu-lim-drop]')) { actLimit('cancel'); return; }
      const keepDraft = () => { const i = $('cuPhoneIn'); if (i) st.phoneDraft = i.value; };
      if (e.target.closest('[data-cu-phone-edit]')) { Object.assign(st, { phoneEdit: true, phoneMsg: '', tels: null }); drawStatement(); return; }
      if (e.target.closest('[data-cu-phone-cancel]')) { Object.assign(st, { phoneEdit: false, phoneMsg: '', tels: null, phoneDraft: '' }); drawStatement(); return; }
      if (e.target.closest('[data-cu-share-pick]')) {
        keepDraft();
        rememberShare(st.c.id);
        Object.assign(st, { phoneBad: false, tels: null,
          phoneMsg: 'دلوقتي من الموبايل:\n1) افتح «الأسماء» وافتح اسم العميل.\n2) دوس «مشاركة» (ولو سألك اختار «نص»).\n3) اختار «نواقص عربي».\nالسيستم هيفتح هنا والرقم متسجل.' });
        drawStatement();
        return;
      }
      if (e.target.closest('[data-cu-paste]')) { keepDraft(); pastePhone(); return; }
      const tel = e.target.closest('[data-cu-tel]');
      if (tel && st.tels) { if (tel.dataset.cuTel === 'all') saveAll(st.tels); else { const t = st.tels[+tel.dataset.cuTel]; if (t) savePhone(t.p, t.name); } return; }
      if (e.target.closest('[data-cu-phone-save]')) { keepDraft(); savePhone(st.phoneDraft, ''); return; }
      const del = e.target.closest('[data-cu-phone-del]');
      if (del) { deletePhone(del.dataset.cuPhoneDel); return; }
      const to = e.target.closest('[data-cu-to]');
      if (to && st.send) { st.send.to = to.dataset.cuTo; st.send.sent = false; drawStatement(); return; }
      // sending the statement
      if (e.target.closest('[data-cu-send]')) { openSend(); return; }
      if (e.target.closest('[data-cu-send-close]')) { if (st.send && st.send.pdfUrl) URL.revokeObjectURL(st.send.pdfUrl); st.send = null; drawStatement(); return; }
      const fr = e.target.closest('[data-cu-from]');
      if (fr && st.send) { if (String(st.send.from) !== fr.dataset.cuFrom) Object.assign(st.send, { from: fr.dataset.cuFrom, msg: '', link: '', sent: false, error: '' }); drawStatement(); return; }
      if (e.target.closest('[data-cu-more-pays]') && st.send) { st.send.showAll = true; drawStatement(); if (!st.done) loadMoves(payCount(st) + 6); return; }
      if (e.target.closest('[data-cu-make]')) { makeStatement(); return; }
      if (e.target.closest('[data-cu-pdf]') && st.send && st.send.pdfUrl) { root.open(st.send.pdfUrl, '_blank'); return; }
      if (e.target.closest('[data-cu-wa]')) { openWa(); return; }
      // his personal link and «وقّف الآجل»
      if (e.target.closest('[data-cu-link-send]')) { sendLink(false); return; }
      if (e.target.closest('[data-cu-link-view]')) { viewPage(); return; }
      if (e.target.closest('[data-cu-link-qr]')) { showQr(); return; }
      const pb = e.target.closest('#cuPayLive button');
      if (pb && st.payLive) { st.payLive.click(pb); return; }
      const bx = e.target.closest('[data-cu-paybox]');
      if (bx && st.pay) { if (!st.pay.busy) { st.pay.box = bx.dataset.cuPaybox; drawStatement(); } return; }
      if (e.target.closest('[data-cu-pay]')) { st.pay = { open: true }; drawStatement(); const a = $('cuPayAmt'); if (a) a.focus(); return; }
      if (e.target.closest('[data-cu-paycancel]')) { st.pay = { open: false }; drawStatement(); return; }
      if (e.target.closest('[data-cu-paygo]')) { payGo(); return; }
      if (e.target.closest('[data-cu-link-new]')) { sendLink(true); return; }
      if (e.target.closest('[data-cu-stop]')) { setStop(true); return; }
      if (e.target.closest('[data-cu-unstop]')) { setStop(false); return; }
    });
    // the QR card sits on the page (outside the panel): its button or a tap beside the card closes it
    document.addEventListener('click', (e) => {
      const d = document.getElementById('cuQr');
      if (d && (e.target.closest('[data-cu-qr-close]') || e.target === d)) closeQr();
    });
    // the message can be changed before sending; a redraw keeps the change
    panel.addEventListener('input', (e) => {
      if (e.target.id === 'cuMsg' && st && st.send) st.send.msg = e.target.value;
      // the payment's amount: only its own line and button follow (the box he types in is never drawn again under his fingers)
      if (e.target.id === 'cuPayAmt' && st && st.pay) {
        st.pay.amount = e.target.value;
        const amt = parseFloat(String(e.target.value || '').replace(/[٫,]/g, '.')) || 0;
        const box = $('cuPayAfter'), go = document.querySelector('[data-cu-paygo]');
        if (box) box.innerHTML = payAfter(amt);
        if (go) go.disabled = !(amt > 0) || !!st.pay.busy;
      }
      if (e.target.id === 'cuPayNote' && st && st.pay) st.pay.note = e.target.value;
    });
    $('cuQ')?.addEventListener('input', (e) => { query = e.target.value; shown = SHOW; drawList(); });
    $('cuClear')?.addEventListener('click', () => { query = ''; $('cuQ').value = ''; drawList(); $('cuQ').focus(); });
    // the phone's back button closes the statement
    window.addEventListener('popstate', (e) => { if (st && !(e.state && e.state.cuSt === pushed)) closeStatement(); });   // the suppliers' statement keeps its own page
  }
  // under the top bar, so what the notification was about is in sight on a phone
  function toTop(id) {
    const el = $(id);
    if (el && el.scrollIntoView) { el.style.scrollMarginTop = '76px'; el.scrollIntoView({ block: 'start' }); }
  }
  // a tap on «حساب معدّي الحد اتحرك» (owner 2026-12-21): his account, read fresh, with the last movement on top. The system may still be opening
  // (sign-in, the list), so it is tried for a few seconds
  // several accounts in one update ('over'): the list «عدّوا الحد» starts under the totals and the search, below the edge of a phone, so it is brought into sight
  async function openFromAlert(id) {
    for (let i = 0; i < 20; i++) {
      if (db()) {
        if (id === 'over') presetView('over');
        await loadList(true);
        if (id === 'over' && list && list.length) {
          if (!st) toTop('cuRows');
          return true;
        }
        if ((list || []).some((c) => String(c.id) === String(id))) { openStatement(id, true); toTop('cuSt'); return true; }
        if (list && list.length) return false;
      }
      await new Promise((ok) => setTimeout(ok, 500));
    }
    return false;
  }
  root.AskerCustomers = {
    open: () => loadList(false),
    load: loadList,
    list: () => list,
    preset: presetView,
    statement: (id) => openStatement(id),
    openFromAlert,
    // ar/app.js takeShare: a contact shared for a customer's number (true = taken here)
    takeContactShare,
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})(typeof window === 'undefined' ? globalThis : window);
