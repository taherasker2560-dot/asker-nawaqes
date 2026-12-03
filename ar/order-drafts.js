/* «الطلبيات» tab (asker-nawaqes-arabic.html): the order advisor (owner's decisions of 2026-11-09).
   The laptop (Hub\orders\BUILD_ORDER_DRAFTS.ps1, read only) builds, for every supplier, the items whose discount is best there
   and keeps them in the private bucket asker-private/orders/drafts.json. This tab only READS that file.
   The order of a supplier = the items the owner leaves ticked, each with the quantity he types (under «تعديل»: photo, tick,
   monthly average, last discount, quantity). An item that is not ticked is not in the order.
   Nothing is ever sent by itself: «انسخ الرسالة وافتح واتساب» copies the message and opens that supplier's chat (the number saved
   under «الوارد» ← «الشركات»), he sends it himself, then «علّمها اتطلب» writes the ticked items to ar_orders (owner only). */
(function (root) {
  'use strict';

  // ---------- pure helpers (also used by tests/order-drafts.cjs) ----------
  const PATH = 'orders/drafts.json';
  // the laptop prepares the orders every 2 hours with the stock (task PharmaYaqez_Orders_Evening: 10:40 .. 22:40) and a last
  // time an hour before closing (PharmaYaqez_Orders_Daily); older than a day and a half = say so
  const OLD_HOURS = 36;
  // the pharmacy's day: 9:00 to 2:00 (after midnight is still the same night), so a working day starts at 6:00
  const DAY_STARTS_AT = 6;
  const MAX_URL_TEXT = 3000; // longer messages cannot ride in a wa.me link: the chat opens empty and the owner pastes (it is already copied)
  const MAX_QTY = 9999;
  const DIST = ['PHARMA', 'IBNSINA']; // their lines use the PharmaFly name only
  const key = (s) => String(s || '').toUpperCase().replace(/\s+/g, ' ').trim();
  const nk = (s) => key(s).slice(0, 250); // same key as ar/app.js, the function and the database
  const pad = (n) => String(n).padStart(2, '0');
  // «2026-11-08» -> «08/11»
  function dm(d) {
    const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(d || ''));
    return m ? `${m[3]}/${m[2]}` : '';
  }
  function pct(x) {
    const n = Math.round(Number(x) * 10) / 10;
    return Number.isFinite(n) ? String(n).replace(/\.0$/, '') : '';
  }
  function money(n) {
    return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  // the file must look like what the laptop writes; anything else is treated as «no drafts yet»
  function parseDrafts(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.suppliers)) return null;
    const suppliers = o.suppliers.filter((s) => s && s.id && Array.isArray(s.items) && s.items.length);
    return { generatedAt: o.generated_at || '', suppliers, noOffer: Array.isArray(o.no_offer) ? o.no_offer : [], summary: o.summary || {} };
  }
  // the start of the pharmacy's working day (6:00); at 1:00 at night it is still yesterday's 6:00
  function businessDayStart(now = new Date()) {
    const d = new Date(now);
    if (d.getHours() < DAY_STARTS_AT) d.setDate(d.getDate() - 1);
    d.setHours(DAY_STARTS_AT, 0, 0, 0);
    return d;
  }
  // the owner's rule (2026-11-10): what he picked and marked «اتطلب» today does not come back in the next suggestions
  // the same day (they are refreshed every 2 hours in the evening), so he does not order it twice. Only today's ORDERS
  // hide it («تمنع ظهوره فى طلبيه اليوم مش ظهورة فى النواقص»): the shortages list is not touched. Tomorrow it shows
  // again if it is still needed (ordered and not arrived). hiddenBySup keeps, per supplier, the items hidden from its
  // order, so the owner can still send them to another supplier («اللي اتطلب قبل كده + الجديد»); an order whose items
  // were all ordered stays, empty, for that reason.
  // 2026-12-03: an item a supplier did not bring (i.bounced = who did not, the laptop writes it from the rep's paper) is NOT hidden by the
  // mark of that supplier: it shows in the next supplier's order. A mark under any other supplier hides it as before.
  function hideOrdered(d, orderedRows) {
    if (!d) return { drafts: d, hidden: 0, hiddenBySup: {} };
    const done = new Map();
    for (const o of orderedRows || []) {
      if (!o || !o.name_key) continue;
      if (!done.has(o.name_key)) done.set(o.name_key, []);
      done.get(o.name_key).push(o.supplier || '');
    }
    if (!done.size) return { drafts: d, hidden: 0, hiddenBySup: {} };
    const gone = new Set(), hiddenBySup = {};
    const isDone = (i) => {
      const by = done.get(nk(i && i.name_pf));
      if (!by) return false;
      const not = bouncedLabels(i);
      return by.some((s) => not.indexOf(s) < 0);
    };
    const suppliers = d.suppliers.map((s) => {
      const out = s.items.filter(isDone);
      out.forEach((i) => gone.add(nk(i.name_pf)));
      if (out.length) hiddenBySup[s.id] = out;
      const items = s.items.filter((i) => !isDone(i));
      return { ...s, items, count: items.length };
    });
    const noOffer = (d.noOffer || []).filter((i) => { if (isDone(i)) { gone.add(nk(i.name_pf)); return false; } return true; });
    return { drafts: { ...d, suppliers, noOffer }, hidden: gone.size, hiddenBySup };
  }
  // the items an order really has: sent to another supplier with «اللي اتطلب قبل كده + الجديد», the ones already
  // ordered from it today come first
  function orderItems(sup, hiddenItems, toId, carry) {
    if (!sup) return [];
    if (toId && toId !== sup.id && carry === 'both' && (hiddenItems || []).length) return [...hiddenItems, ...sup.items];
    return sup.items;
  }
  // how old the numbers are, in words
  function age(iso, now = new Date()) {
    const t = new Date(iso);
    if (isNaN(t)) return { text: '', old: true };
    const h = (now - t) / 36e5;
    const day = (x) => x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const hh = t.getHours(), clock = (hh % 12 || 12) + ':' + pad(t.getMinutes()) + (hh < 12 ? ' ص' : ' م');
    const text = day(t) === day(now) ? 'النهارده ' + clock : day(t) === day(y) ? 'امبارح ' + clock : pad(t.getDate()) + '/' + pad(t.getMonth() + 1) + ' ' + clock;
    return { text, old: h > OLD_HOURS };
  }
  // the last discount of the item at this supplier, where it came from, and anything the owner should look at
  function sourceNote(i) {
    if (i.source === 'none') return 'مالوش خصم معروف عندهم';
    const parts = [`آخر خصم ${pct(i.discount)}%`];
    parts.push(i.source === 'list' ? `قايمة ${dm(i.source_date)}` : `آخر شرا ${dm(i.source_date)}`);
    if (i.bonus > 0) parts.push('فيه بونص');
    if (i.stale) parts.push('قديم، راجعه');
    return parts.join(' · ');
  }
  // the list and the last real purchase disagree by more than 3 points: say both, so the owner can judge
  function mismatchNote(i) {
    return i.mismatch && i.list && i.buy ? `القايمة ${pct(i.list.discount)}% وآخر شرا ${pct(i.buy.discount)}% (${dm(i.buy.date)})` : '';
  }
  function fallbackNote(i) {
    const f = i.fallback;
    if (!f) return '';
    return `لو مش متاح: ${f.label} ${pct(f.discount)}% (${f.source === 'list' ? 'قايمة' : 'آخر شرا'} ${dm(f.date)})`;
  }
  const num = (x) => (x == null || x === '' || !Number.isFinite(Number(x)) ? '' : String(Math.round(Number(x) * 10) / 10).replace(/\.0$/, ''));
  // «المتوسط الشهري 84 · الرصيد 19» (the laptop's avg30 = average sales of the last 30 days; have = stock now)
  function avgNote(i) {
    const a = num(i.avg30), h = num(i.have);
    return [a !== '' ? `المتوسط الشهري ${a}` : '', h !== '' ? `الرصيد ${h}` : ''].filter(Boolean).join(' · ');
  }
  // a quantity typed by the owner: whole packs, 0 (or anything not a positive number) = not ordered
  function qtyOf(v) {
    const n = Number(String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace('٫', '.').replace(',', '.').trim());
    return Number.isFinite(n) && n >= 1 ? Math.min(MAX_QTY, Math.floor(n)) : 0;
  }
  const nameFor = (supId, i) => (DIST.indexOf(supId) < 0 && i.name_supplier ? `${i.name_supplier} (${i.name_pf})` : i.name_pf);
  // what is ticked and how many of it, per item: starts with everything ticked at the laptop's suggested quantity
  function defaultSel(sup) {
    const st = {};
    for (const i of sup.items || []) st[String(i.item_id)] = { on: true, qty: String(i.qty) };
    return st;
  }
  // the items that go in the order: ticked, with a quantity of 1 or more
  function picked(sup, st) {
    const out = [];
    for (const i of sup.items || []) {
      const s = (st || {})[String(i.item_id)];
      const q = s && s.on ? qtyOf(s.qty) : 0;
      if (q) out.push({ item: i, qty: q });
    }
    return out;
  }
  function buildMessage(sup, st) {
    const p = picked(sup, st);
    if (!p.length) return '';
    return ['السلام عليكم', 'محتاج الأصناف دي:', ...p.map((x) => `• ${nameFor(sup.id, x.item)} × ${x.qty}`), 'شكرًا'].join('\n');
  }
  const unitCost = (i) => {
    const p = Number(i.public_price) || 0, d = Number(i.discount) || 0;
    return p > 0 ? p * (1 - d / 100) : (Number(i.est_cost) || 0) / (Number(i.qty) || 1);
  };
  const totalOf = (p) => p.reduce((s, x) => s + unitCost(x.item) * x.qty, 0);
  // An order sent to ANOTHER supplier is priced with that supplier's own discount (owner 2026-11-12, choice «أ»): the laptop
  // writes every supplier's discount per item (offers, same rule as the order: the list while it is fresh, or the last real
  // purchase when newer). A supplier with nothing known for the item = the public price, and the item is marked.
  // own = the supplier the order was made for (its discount is the item's own).
  function offerAt(i, supId, own) {
    if (!supId || supId === own) return { discount: Number(i.discount) || 0, source: i.source, date: i.source_date, stale: !!i.stale, bonus: Number(i.bonus) || 0, name_supplier: i.name_supplier || null };
    const o = i.offers && i.offers[supId];
    return o && Number.isFinite(Number(o.discount)) ? { ...o, discount: Number(o.discount) } : null;
  }
  // the file knows the other suppliers' discounts (files written before 2026-11-12 do not)
  const knowsOffers = (sup) => ((sup && sup.items) || []).some((i) => i && i.offers && typeof i.offers === 'object');
  function unitCostAt(i, supId, own) {
    const p = Number(i.public_price) || 0, o = offerAt(i, supId, own);
    if (p > 0) return p * (1 - (o ? o.discount : 0) / 100);
    return unitCost(i); // no public price: the laptop's own estimate
  }
  const totalAt = (p, supId, own) => p.reduce((s, x) => s + unitCostAt(x.item, supId, own) * x.qty, 0);
  const unknownAt = (p, supId, own) => p.filter((x) => !offerAt(x.item, supId, own)).length;
  // «أغلى بـ 200 ج» / «أرخص بـ 150 ج» / «نفس السعر»
  function diffWords(d) {
    const r = Math.round(d);
    return r > 0 ? `أغلى بـ ${money(r)} ج` : r < 0 ? `أرخص بـ ${money(-r)} ج` : 'نفس السعر';
  }
  // «عند AMG: 19% (قايمة 10/11)» under each item when the order goes to another supplier
  function atNote(i, supId, own, label) {
    const o = offerAt(i, supId, own);
    if (!o) return `عند ${label}: مالوش خصم معروف، محسوب بسعر الجمهور`;
    return `عند ${label}: ${pct(o.discount)}% (${o.source === 'list' ? 'قايمة' : 'آخر شرا'} ${dm(o.date)}${o.bonus > 0 ? '، فيه بونص' : ''}${o.stale ? '، قديم' : ''})`;
  }
  // WhatsApp link: with the number (opens that supplier's chat) and the text when it fits, otherwise without the text (it is on the clipboard)
  const urlText = (t) => (encodeURIComponent(t).length <= MAX_URL_TEXT ? t : '');
  // Egyptian mobile written 01xxxxxxxxx -> 201xxxxxxxxx (WhatsApp needs the country code); same as ar/app.js
  function waPhone(s) {
    let d = String(s || '').replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '');
    if (/^01\d{9}$/.test(d)) d = '2' + d;
    else if (/^00\d+/.test(d)) d = d.slice(2);
    return /^\d{8,15}$/.test(d) ? d : '';
  }
  const waLink = (t, phone) => 'https://wa.me/' + waPhone(phone) + (t ? '?text=' + encodeURIComponent(t) : '');
  // which saved companies (the ones under «الوارد» ← «الشركات», several people per supplier) belong to which supplier
  const fold = (s) => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\s()\-_.]+/g, '');
  const KEYS = { NEWCITY: ['نيوسيتي'], AMG: ['ايهامجروب', 'amgroup', 'amg'], REDA: ['رضاعطيه'], ELFATH: ['الفتح'], PHARMA: ['فارما'], IBNSINA: ['ابنسينا'],
    COS_FATHY: ['احمدفتحي', 'مكتبفتحي'], COS_DOCTOR: ['الدكتور'], COS_SARHAN: ['سرحان'], COS_SINA: ['سيناللمستلزمات', 'عامر'] };
  // the six suppliers an order can be sent to; the file's own label wins when that supplier has an order today
  const LABELS = { NEWCITY: 'نيو سيتي', AMG: 'AMG', REDA: 'رضا عطية', ELFATH: 'الفتح', PHARMA: 'فارما', IBNSINA: 'ابن سينا' };
  // the cosmetics and supplies companies (owner 2026-11-15): their orders are their own door, «طلبيات المستحضرات»
  const COS_LABELS = { COS_FATHY: 'مكتب أحمد فتحي', COS_DOCTOR: 'الدكتور', COS_SARHAN: 'محمد سرحان', COS_SINA: 'سينا للمستلزمات' };
  const isCos = (id) => /^COS_/.test(String(id || ''));
  // the names of the suppliers that did not bring this item (i.bounced holds their codes)
  function bouncedLabels(i) { return ((i && i.bounced) || []).map((c) => LABELS[c] || COS_LABELS[c] || c); }
  // what is kept on the purchase-order line when it is sent: who, how many, when, the name that supplier knows it by and the public
  // price (the rep's paper is read against these)
  function sentMark(i, qty, to, own, at) {
    const o = offerAt(i, to, own);
    return { s: to, q: qty, at, n: String((o && o.name_supplier) || i.name_pf || '').slice(0, 60), p: Number(i.public_price) || 0 };
  }
  // where an order can go: the six medicine suppliers, or (for a cosmetics order) the four cosmetics companies
  function sendOptions(d, forId) {
    const own = new Map(((d && d.suppliers) || []).map((s) => [s.id, s.label]));
    const L = isCos(forId) ? COS_LABELS : LABELS;
    return Object.keys(L).map((id) => ({ id, label: own.get(id) || L[id] }));
  }
  // the two doors of «الطلبيات»: medicines and cosmetics, each with its own suppliers and items without an offer
  const ofDoor = (door, id) => (door === 'cos') === isCos(id);
  // the message of an order sent to another supplier: that warehouse's own name from its list when known (+ PharmaFly name),
  // else the PharmaFly name only (the first warehouse's names do not fit the other one)
  function buildMessageTo(sup, st, toId) {
    if (!toId || toId === sup.id) return buildMessage(sup, st);
    const p = picked(sup, st);
    if (!p.length) return '';
    const nameTo = (i) => {
      const o = offerAt(i, toId, sup.id);
      return DIST.indexOf(toId) < 0 && o && o.name_supplier ? `${o.name_supplier} (${i.name_pf})` : i.name_pf;
    };
    return ['السلام عليكم', 'محتاج الأصناف دي:', ...p.map((x) => `• ${nameTo(x.item)} × ${x.qty}`), 'شكرًا'].join('\n');
  }
  function contactsFor(supId, saved) {
    const keys = KEYS[supId] || [];
    return (saved || []).filter((c) => {
      const n = fold(c && c.name);
      if (supId === 'PHARMA' && n.includes('نيوسيتي')) return false; // «مخزن نيو سيتى فارما» is a New City contact
      if (supId === 'COS_SINA' && n.includes('ابنسينا')) return false; // Ibn Sina is a medicine distributor
      return keys.some((k) => n.includes(k));
    });
  }
  // the remembered contact if it is still there, else the first one that has a number
  function chooseContact(list, remembered) {
    return (list || []).find((c) => c.name === remembered) || (list || []).find((c) => waPhone(c.phone)) || (list || [])[0] || null;
  }
  // the shape shown when an item has no approved photo (same shapes as the store)
  function shapeOf(name) {
    const n = ' ' + String(name || '').toUpperCase() + ' ';
    if (/\b(SYR|SYRUP|SUSP|SUSPENSION|ELIXIR|SOLUTION|ORAL SOL)\b|\d+\s*(ML|CC)\b.*\b(SYR|SUSP)|شراب/.test(n)) return 'bottle';
    if (/\b(AMP|AMPOULE|VIAL|VL|INJ|INJECTION|I\.?M\.?|I\.?V\.?|PEN|SYRINGE|UNIT\/ML)\b|حقن|امبول/.test(n)) return 'injection';
    if (/\b(DROP|DROPS|E\.?D\.?|EYE|EAR|NASAL|NSE)\b|نقط|قطرة/.test(n)) return 'drops';
    if (/\b(CREAM|CREA|CR|OINT|OINTMENT|GEL|LOTION|LOT|PASTE)\b|كريم|مرهم|جل/.test(n)) return 'tube';
    if (/\b(SPRAY|INH|INHALER|AEROSOL|FOAM)\b|بخاخ|سبراي/.test(n)) return 'spray';
    if (/\b(MILK|FORMULA)\b|\d+\s*(G|GM|GR)\b/.test(n)) return 'can';
    if (/\b(TAB|TABS|TABLET|TABLETS|T|CAP|CAPS|CAPSULE|CAPSULES|EFF|SACH|SACHETS)\b|\d+\s*(T|TAB|CAP)\b|قرص|كبسول|اكياس/.test(n)) return 'pills';
    return 'box';
  }
  const api = { PATH, OLD_HOURS, DAY_STARTS_AT, MAX_URL_TEXT, MAX_QTY, key, nk, dm, pct, money, parseDrafts, businessDayStart, hideOrdered, orderItems, age, sourceNote, mismatchNote, fallbackNote, avgNote, qtyOf, nameFor, defaultSel, picked, buildMessage, unitCost, totalOf, offerAt, knowsOffers, unitCostAt, totalAt, unknownAt, diffWords, atNote, urlText, waPhone, waLink, fold, contactsFor, chooseContact, shapeOf, LABELS, COS_LABELS, isCos, ofDoor, sendOptions, buildMessageTo, bouncedLabels, sentMark };
  root.AskerOrderDraftsLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the tab ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const db = () => root.AskerApp && root.AskerApp.client;
  const dayStart = () => businessDayStart().toISOString();
  const ICONS = {
    pills: '<rect x="3" y="9" width="18" height="6" rx="3"/><path d="M12 9v6"/>',
    bottle: '<path d="M9 3h6v3l2 3v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9l2-3z"/><path d="M7 12h10"/>',
    injection: '<path d="M18 2l4 4M17 7l-9 9-3 1 1-3 9-9zM14 4l6 6M3 21l3-3"/>',
    drops: '<path d="M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11z"/>',
    tube: '<path d="M8 3h8l-1 4H9zM9 7h6v12a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z"/>',
    spray: '<path d="M9 8h6v13H9zM10 8V5h4v3M14 5h3M18 3v1M19 6h1"/>',
    can: '<ellipse cx="12" cy="5" rx="7" ry="2"/><path d="M5 5v14c0 1.1 3.1 2 7 2s7-.9 7-2V5"/>',
    box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',
  };
  const CHOICE = 'ar-draft-contact'; // the contact picked for each supplier, remembered on this phone
  let drafts = null, current = '', sel = {}, ordered = [], saved = [], pics = {}, busy = false, editing = false, choice = {};
  // which supplier each order is sent to (the owner may send it to another one); not kept on the phone.
  // carry: sent to another supplier, 'new' = only the items not ordered yet today, 'both' = also the ones already ordered.
  // base = the file as the laptop wrote it; hiddenBy = per supplier, the items already ordered today (hidden from it)
  let sendTo = {}, carry = {}, base = null, hiddenBy = {};
  // the door shown: 'drug' (الأدوية) or 'cos' (المستحضرات), owner 2026-11-15 «ده في باب وده في باب»
  let door = 'drug';
  const doorSuppliers = () => (drafts ? drafts.suppliers.filter((s) => ofDoor(door, s.id)) : []);
  try {
    const c = JSON.parse(localStorage.getItem(CHOICE) || '{}');
    if (c && typeof c === 'object') choice = c;
  } catch (e) {}

  function say(text, kind) {
    const el = $('odStatus');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'status' + (kind ? ' ' + kind : '');
  }
  const supplier = (id) => (drafts ? drafts.suppliers.find((s) => s.id === id) : null);
  const toId = () => sendTo[current] || current;
  // the order as it will be sent: its items (plus the ones already ordered, when chosen) with the same supplier details
  const effective = (id) => {
    const s = supplier(id);
    if (!s) return null;
    const items = orderItems(s, hiddenBy[id], sendTo[id] || id, carry[id]);
    return items === s.items ? s : { ...s, items };
  };
  // ticks and quantities: every item of the order starts ticked at the laptop's quantity (also the carried ones), or at the number he
  // chose last time, highlighted (soft orange; blue until 2026-11-17) (owner 2026-11-15: «تتعلم منها … تحط الارقام اللي انا بطلبها على طول»)
  let learned = {};
  // a moved line keeps the laptop's number (what is still needed), not the number he chose another night
  const start = (i) => (learned[String(i.item_id)] && !(i.bounced || []).length ? { on: true, qty: String(learned[String(i.item_id)]), mine: true } : { on: true, qty: String(i.qty) });
  const state = (id) => {
    const st = sel[id] || (sel[id] = {}), s = effective(id);
    for (const i of (s && s.items) || []) if (!st[String(i.item_id)]) st[String(i.item_id)] = start(i);
    return st;
  };
  // hide what is already ordered today, from the file as the laptop wrote it
  function reapply() {
    const h = hideOrdered(base, ordered);
    drafts = h.drafts;
    hiddenBy = h.hiddenBySup || {};
    return h.hidden;
  }
  // marked «اتطلب» today (from any supplier) for this PharmaFly name
  const orderedFrom = (i) => ordered.filter((o) => o.name_key === nk(i.name_pf)).map((o) => o.supplier || '');
  const labelOf = (id) => (sendOptions(drafts, current).find((x) => x.id === id) || { label: id }).label;
  const target = () => chooseContact(contactsFor(toId(), saved), choice[toId()]);

  function thumb(i) {
    // the shared small photo (ar/item-media.js, owner 2026-11-21): a tap opens «تعديل الصنف»; the older plain one stays when that file is not there
    if (root.AskerItemMedia && i.item_id != null) return root.AskerItemMedia.thumb(i.item_id, i.name_pf, i.name_pf);
    const f = pics[String(i.item_id)];
    if (f) return `<span class="od-thumb"><img src="store/img/${esc(f)}" alt="" loading="lazy"></span>`;
    return `<span class="od-thumb icon" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONS[shapeOf(i.name_pf)]}</svg></span>`;
  }
  function row(i, st) {
    const from = orderedFrom(i).filter(Boolean);
    // sent to another supplier: its own discount for this item right under the name (or «مالوش خصم معروف»)
    const own = supplier(current), to = toId(), other = own && to !== own.id && knowsOffers(own);
    const at = other ? atNote(i, to, own.id, labelOf(to)) : '';
    const lines = [
      `<strong dir="ltr">${esc(i.name_pf)}</strong>`,
      at ? `<span class="${offerAt(i, to, own.id) ? 'od-at' : 'od-warn'}">${esc(at)}</span>` : '',
      bouncedLabels(i).length ? `<span class="od-warn">${esc(`ناقص عند ${bouncedLabels(i).join(' و')}`)}</span>` : '',
      avgNote(i) ? `<span class="od-avg">${esc(avgNote(i))}</span>` : '',
      `<span class="hint">${esc((other ? own.label + ': ' : '') + sourceNote(i))}</span>`,
      mismatchNote(i) ? `<span class="od-warn">${esc(mismatchNote(i))}</span>` : '',
      fallbackNote(i) ? `<span class="hint">${esc(fallbackNote(i))}</span>` : '',
      from.length ? `<span class="od-badge">اتطلب النهارده من ${esc([...new Set(from)].join(' و'))}</span>` : '',
    ].filter(Boolean).join(' ');
    return `<div class="od-item${st.on ? '' : ' off'}" data-k="${esc(String(i.item_id))}">` +
      `<label class="od-check"><input type="checkbox" data-on${st.on ? ' checked' : ''} aria-label="هطلب ${esc(i.name_pf)}"></label>` +
      thumb(i) + `<div class="od-info">${lines}</div>` +
      `<label class="od-qty${st.mine ? ' mine' : ''}"${st.mine ? ' title="الرقم اللي اخترته"' : ''}><span>الكمية</span><input type="number" inputmode="numeric" enterkeyhint="next" autocomplete="off" min="0" max="${MAX_QTY}" step="1" data-qty value="${esc(st.qty)}" title="المقترح: ${esc(String(i.qty))}"></label></div>`;
  }
  function drawChips() {
    $('odChips').innerHTML = doorSuppliers()
      .map((s) => `<button type="button" class="chip${s.id === current ? ' on' : ''}" data-sup="${esc(s.id)}">${esc(s.label)} · ${esc(s.items.length || 'اتطلبت')}</button>`)
      .join('');
  }
  // «هتتفتح محادثة: …» and, when the supplier has several saved people, a button for each
  // «ابعت الطلبية دي لـ»: the six suppliers, this order's own supplier first chosen; another one = a note that the
  // discounts and prices shown are the first supplier's
  // what is ticked in this order now, and its cost at the supplier it was made for
  function compare(id) {
    const s = effective(id);
    if (!s) return null;
    const p = picked(s, state(id));
    return { p, base: totalAt(p, s.id, s.id) };
  }
  // each supplier in the list says how much the ticked items would cost there compared with the suggested one
  // (owner 2026-11-12: «فرق 100 جنيه، تبقى فرق 200 جنيه»)
  function optionText(o, s, c) {
    if (o.id === s.id) return `${o.label} (المقترح)`;
    if (!c || !c.p.length || !knowsOffers(s)) return o.label;
    const u = unknownAt(c.p, o.id, s.id);
    return `${o.label} · ${diffWords(totalAt(c.p, o.id, s.id) - c.base)}${u ? ` · ${u} من غير خصم معروف` : ''}`;
  }
  // the list's words and the note follow the ticks and the quantities
  function drawSendLabels() {
    const s = supplier(current), box = $('odSendTo');
    if (!s || !box) return;
    const c = compare(current), opts = sendOptions(drafts, current);
    for (const opt of box.options) {
      const o = opts.find((x) => x.id === opt.value);
      if (o) opt.textContent = optionText(o, s, c);
    }
    const other = toId() !== s.id, lab = labelOf(toId());
    let note = '';
    if (other && knowsOffers(s)) {
      const t = c ? totalAt(c.p, toId(), s.id) : 0, u = c ? unknownAt(c.p, toId(), s.id) : 0;
      note = c && c.p.length
        ? `محسوبة بخصومات ${lab}: حوالي ${money(t)} ج بدل ${money(c.base)} ج عند ${s.label}، يعني ${diffWords(t - c.base)}.` +
          (u ? ` ${u} صنف مالهمش خصم معروف عند ${lab}، اتحسبوا بسعر الجمهور (متعلّم عليهم في «تعديل الأصناف»).` : '') +
          ` الأصناف بتتكتب بأسامي ${lab} لو موجودة في قايمته، وإلا بأسامي فارمافلاي.`
        : `الحساب بيبقى بخصومات ${lab}.`;
    } else if (other) {
      note = `الطلبية دي اتعملت لـ ${s.label}: الخصم والأسعار اللي فيها بتاعته، مش بتاعة ${lab}. الأصناف هتتكتب بأسامي فارمافلاي.`;
    }
    $('odSendNote').classList.toggle('hidden', !other);
    $('odSendNote').textContent = note;
  }
  function drawSendTo() {
    const s = supplier(current), box = $('odSendTo');
    if (!s || !box) return;
    box.innerHTML = sendOptions(drafts, current).map((o) => `<option value="${esc(o.id)}"${o.id === toId() ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
    const other = toId() !== s.id;
    drawSendLabels();
    // sent to another supplier after some of it was already ordered today: the owner chooses (2026-11-10: «تخيرني ابعت
    // اللي احنا مختارينه والجديد ولا ابعت الجديد بس»)
    const old = (hiddenBy[current] || []).length, box2 = $('odCarry');
    if (!box2) return;
    box2.classList.toggle('hidden', !(other && old));
    if (other && old) {
      const mode = carry[current] === 'both' ? 'both' : 'new';
      box2.querySelectorAll('input[name="odCarry"]').forEach((r) => { r.checked = r.value === mode; });
      $('odCarryNew').textContent = `${s.items.length} صنف`;
      $('odCarryBoth').textContent = `${old} اتطلب قبل كده + ${s.items.length} جديد`;
    }
  }
  function drawTarget() {
    const list = contactsFor(toId(), saved), c = target();
    if (!list.length) {
      $('odTo').textContent = 'مفيش رقم محفوظ للمورد ده، فالواتس هيتفتح من غير محادثة. ضيف رقمه من «الوارد» ← «الشركات».';
      $('odPick').innerHTML = '';
      return;
    }
    $('odTo').textContent = waPhone(c.phone) ? `هتتفتح محادثة: ${c.name}` : `${c.name} ملوش رقم محفوظ، فالواتس هيتفتح من غير محادثة.`;
    $('odPick').innerHTML = list.length > 1
      ? list.map((x) => `<button type="button" class="small${x.name === c.name ? '' : ' secondary'}" data-contact="${esc(x.name)}">${esc(x.name)}</button>`).join(' ')
      : '';
  }
  // the message and the total follow the ticks and quantities; the rows themselves are not redrawn (typing keeps its place)
  function drawOrder() {
    const s = effective(current);
    if (!s) return;
    const p = picked(s, state(current)), to = toId(), priced = to !== s.id && knowsOffers(s);
    $('odMsg').value = buildMessageTo(s, state(current), to);
    // the supplier's own app on the phone (owner 2026-11-19, ar/work-apps.js): the order is copied and ابن سينا / فارما opens (Android only)
    const W = root.AskerWorkApps, app = W && W.ORDER_APP[to], ab = $('odApp');
    if (ab) {
      const on = !!(app && W.android() && p.length);
      ab.classList.toggle('hidden', !on);
      if (on) { ab.dataset.app = app; ab.dataset.copy = $('odMsg').value; ab.textContent = app === 'ibnsina' ? '📋 انسخ وافتح تطبيق ابن سينا' : '📋 انسخ وافتح تطبيق فارما'; }
      else delete ab.dataset.app;
    }
    $('odTotal').textContent = p.length
      ? `${p.length} من ${s.items.length} صنف في الطلب، حوالي ${money(priced ? totalAt(p, to, s.id) : totalOf(p))} ج ${priced ? 'بخصومات ' + labelOf(to) : 'بعد الخصم'}`
      : !s.items.length && (hiddenBy[current] || []).length ? 'كل أصناف الطلبية دي اتطلبت النهارده' : 'مفيش أصناف معلّم عليها في الطلب';
    drawSendLabels();
    $('odCopy').disabled = !p.length;
    $('odMark').disabled = busy || !p.length;
    $('odEditCount').textContent = `هتطلب ${p.length} من ${s.items.length}`;
  }
  function drawRows() {
    const s = effective(current);
    $('odEditBox').classList.toggle('hidden', !editing);
    $('odEdit').textContent = editing ? 'اقفل التعديل' : 'تعديل الأصناف';
    $('odEdit').setAttribute('aria-expanded', editing ? 'true' : 'false');
    $('odItems').innerHTML = editing && s ? s.items.map((i) => row(i, state(current)[String(i.item_id)])).join('') : '';
  }
  function drawSupplier() {
    if (!supplier(current)) return;
    drawChips();
    drawSendTo();
    drawTarget();
    drawOrder();
    drawRows();
  }
  // «💊 طلبيات الأدوية» / «🧴 طلبيات المستحضرات», each with how many items it has
  const noOfDoor = (d) => ((drafts && drafts.noOffer) || []).filter((i) => (d === 'cos') === (i.kind === 'cos'));
  function drawDoors() {
    const n = (d) => drafts.suppliers.filter((s) => ofDoor(d, s.id)).reduce((x, s) => x + s.items.length, 0) + noOfDoor(d).length;
    $('odDoors').innerHTML = [['drug', '💊 طلبيات الأدوية'], ['cos', '🧴 طلبيات المستحضرات']]
      .map(([d, t]) => `<button type="button" data-door="${d}"${door === d ? '' : ' class="secondary"'}><span>${t}</span> <b>${n(d)}</b></button>`).join('');
  }
  function draw() {
    const none = !drafts || (!drafts.suppliers.length && !drafts.noOffer.length);
    $('odBody').classList.toggle('hidden', none);
    if (none) return;
    drawDoors();
    const list = doorSuppliers();
    if (!list.some((s) => s.id === current)) current = list.length ? list[0].id : '';
    const a = age(drafts.generatedAt);
    $('odInfo').textContent = `اتجهزت ${a.text}${a.old ? ' — قديمة، اللاب لسه ما حدّثهاش' : ''}`;
    $('odInfo').className = 'status' + (a.old ? ' bad' : '');
    $('odSupBox').classList.toggle('hidden', !list.length);
    $('odDoorEmpty').classList.toggle('hidden', !!list.length);
    $('odDoorEmpty').textContent = door === 'cos' ? 'مفيش أصناف مستحضرات في أمر الشرا دلوقتي.' : 'مفيش أصناف أدوية في أمر الشرا دلوقتي.';
    if (list.length) drawSupplier(); else $('odChips').innerHTML = '';
    const no = noOfDoor(door);
    $('odNoBox').classList.toggle('hidden', !no.length);
    $('odNoTitle').textContent = `مفيش عليهم عرض (${no.length})`;
    $('odNo').innerHTML = no.map((i) => `<div class="od-row">${root.AskerItemMedia ? root.AskerItemMedia.row(i.item_id, i.name_pf, i.name_pf, `<strong dir="ltr">${esc(i.name_pf)}</strong> <span>× ${esc(i.qty)}</span>`) : `<strong dir="ltr">${esc(i.name_pf)}</strong> <span>× ${esc(i.qty)}</span>`}</div>`).join('');
  }
  async function soft(p, d) {
    try {
      return await p;
    } catch (e) {
      return d;
    }
  }
  async function loadOrdered() {
    const { data, error } = await db().from('ar_orders').select('id,name_key,product_name,supplier,ordered_at').gte('ordered_at', dayStart()).order('ordered_at', { ascending: true }).limit(2000);
    if (error) throw error;
    return data || [];
  }
  // the last number he chose for each item (ar_order_qty, migration 202611152300); no table yet = nothing learned
  async function loadLearned() {
    const { data, error } = await db().from('ar_order_qty').select('item_id,qty').range(0, 4999);
    if (error) throw error;
    const m = {};
    for (const r of data || []) if (Number(r.qty) > 0) m[String(r.item_id)] = Number(r.qty);
    return m;
  }
  async function loadSaved() {
    const { data, error } = await db().from('ar_suppliers').select('name,phone').order('name');
    if (error) throw error;
    return data || [];
  }
  // photos the owner approved for the store (store/img/index.json = {item id: file}); the rest get a shape
  async function loadPics() {
    const r = await fetch('store/img/index.json', { cache: 'no-cache' });
    return r.ok ? await r.json() : {};
  }
  // «أصناف جديدة في أمر الشراء» (owner 2026-11-15: «لما أدوس موافق ينضاف لأمر الشراء»): the new products (not in PharmaFly yet) he approved in
  // «النواقص ← أصناف جديدة». 2026-11-16 («انت بنسبة كبيرة هتلاقيه في القوائم بتاعت الموردين»): the laptop looks each one up in the warehouses'
  // newest lists (Hub\orders\NEW_ITEM_OFFERS.ps1, the «new_items» block of drafts.json) and the proposed warehouse is the best discount among the
  // sure lines, the way the advisor ranks every other item. They are grouped by that warehouse, each group with its own message to copy (the
  // warehouse's own name for the item + the English name in brackets) and its own «علّمهم اتطلبوا». Not found in any list = the plain group:
  // a plain message, he sends it to whoever he chooses.
  let newItems = [], newAr = new Map(), newOffers = [];
  async function refreshNew() {
    if (!$('odNewBox') || !db()) return;
    try {
      const { data, error } = await db().from('ar_new_items').select('id,name_key,name_en,price,qty,form,status').eq('status', 'approved').order('created_at', { ascending: true }).limit(200);
      if (error) throw error;
      newItems = data || [];
      newAr = new Map();
      if (newItems.length) {
        const r = await db().from('ar_names').select('name_key,arabic_name').in('name_key', newItems.map((x) => x.name_key));
        for (const n of r.data || []) newAr.set(n.name_key, n.arabic_name);
      }
    } catch (e) { newItems = []; }
    drawNew();
  }
  // the offers part of drafts.json: where each approved product is listed (anything odd = none, the plain group)
  const parseNewOffers = (o) => (o && Array.isArray(o.new_items) ? o.new_items.filter((x) => x && x.key && Array.isArray(x.offers)) : []);
  function newGroups() {
    const g = new Map();
    for (const x of newItems) {
      const o = newOffers.find((f) => f.key === x.name_key) || null;
      const sup = o && o.best ? o.offers.find((f) => f.supplier === o.best) || null : null;
      const k = sup ? sup.supplier : '';
      if (!g.has(k)) g.set(k, { id: k, label: sup ? sup.label : '', rows: [] });
      g.get(k).rows.push({ x, o, sup });
    }
    return [...g.values()].sort((a, b) => (a.id === '') - (b.id === '') || String(a.label).localeCompare(String(b.label), 'ar'));
  }
  const newMessage = (rows) => ['السلام عليكم', 'محتاج الأصناف دي:', ...rows.map(({ x, sup }) => `• ${sup ? `${sup.name} (${x.name_en})` : x.name_en} × ${x.qty || 1}`), 'شكرًا'].join('\n');
  function newRow({ x, o, sup }) {
    const others = o ? o.offers.filter((f) => !sup || f.supplier !== sup.supplier) : [];
    return `<div class="od-row"><strong dir="ltr" class="notr">${esc(x.name_en)}</strong>${newAr.get(x.name_key) ? ` <span class="notr" dir="auto">${esc(newAr.get(x.name_key))}</span>` : ''}${x.form ? ` <span class="pill">${esc(x.form)}</span>` : ''} <span>× ${esc(x.qty || 1)}</span>${x.price != null ? ` <small>≈ ${esc(money(x.price))} ج</small>` : ''}` +
      (sup ? `<div class="od-new-offer"><small>في قايمتهم:</small> <bdi class="notr" dir="auto">${esc(sup.name)}</bdi> <small>${esc(pct(sup.price))} ج</small> <small>${esc(`خصم ${pct(sup.discount)}%`)}</small>${others.length ? ` <small>وكمان عند:</small> ${others.map((f) => `<small class="notr">${esc(f.label)} ${esc(pct(f.discount))}%</small>`).join(' ')}` : ''}</div>`
        : `<div class="od-new-offer"><small>مش لاقيه في قوايم المخازن: ابعته للمورد اللي تختاره.</small></div>`) + '</div>';
  }
  function drawNew() {
    const box = $('odNewBox');
    if (!box) return;
    box.classList.toggle('hidden', !newItems.length);
    if (!newItems.length) return;
    $('odNewTitle').textContent = `أصناف جديدة في أمر الشراء (${newItems.length})`;
    $('odNewList').innerHTML = newGroups().map((g) => `<div class="od-new-group" data-new-group="${esc(g.id)}">${g.id ? `<h4 class="notr">${esc(g.label)}</h4>` : ''}${g.rows.map(newRow).join('')}` +
      `<div class="od-new-btns"><button type="button" data-new-copy="${esc(g.id)}">${g.id ? `<span>انسخ رسالة</span> <bdi class="notr">${esc(g.label)}</bdi>` : '<span>انسخ الرسالة</span>'}</button><button type="button" class="secondary" data-new-mark="${esc(g.id)}">علّمهم اتطلبوا</button></div></div>`).join('');
  }
  const newGroup = (id) => newGroups().find((g) => g.id === id);
  async function newCopy(id) {
    const g = newGroup(id);
    if (!g) return;
    const msg = newMessage(g.rows);
    try { await navigator.clipboard.writeText(msg); say(g.label ? `رسالة الأصناف الجديدة اتنسخت: الزقها في محادثة ${g.label}.` : 'رسالة الأصناف الجديدة اتنسخت: الزقها في محادثة المورد اللي تختاره.', 'good'); }
    catch (e) { say('مقدرتش أنسخ لوحدي: ' + msg.replace(/\n/g, ' | '), 'bad'); }
  }
  async function newMark(id) {
    const g = newGroup(id);
    if (!g) return;
    const { error } = await db().from('ar_new_items').update({ status: 'ordered', updated_at: new Date().toISOString() }).in('id', g.rows.map((r) => r.x.id));
    if (error) return say('ماتعلّمتش: ' + error.message, 'bad');
    // marked under the warehouse it was ordered from, like every other order (ar_orders): the laptop's organized invoice (RENDER_INVOICES.ps1)
    // then writes «لم يصل» for what that warehouse's invoice does not carry. The plain group has no warehouse: nothing to record.
    let warn = '';
    if (g.id) {
      const at = new Date().toISOString();
      const r = await db().from('ar_orders').insert(g.rows.map(({ x }) => ({ name_key: x.name_key, product_name: x.name_en, supplier: g.label, ordered_at: at })));
      if (r.error) warn = r.error.message || String(r.error);
    }
    if (warn) say('الأصناف اتعلّمت، بس ما اتسجلش اتطلبت من مين: ' + warn, 'bad'); else say('الأصناف الجديدة اتعلّمت اتطلبت.', 'good');
    await refreshNew();
  }
  $('odNewList')?.addEventListener('click', (e) => {
    const c = e.target.closest('[data-new-copy]'), m = e.target.closest('[data-new-mark]');
    if (c) newCopy(c.dataset.newCopy);
    else if (m) newMark(m.dataset.newMark);
  });
  async function open() {
    await Promise.all([refreshNew(), openDrafts()]);
    await root.AskerRepReply?.load();   // «ردّ على طلبيتك» (ar/rep-reply.js) says where the moved lines are from the drafts just loaded
  }
  async function openDrafts() {
    if (!db()) return;
    try {
      const { data: blob, error } = await db().storage.from('asker-private').download(PATH);
      if (error || !blob) {
        drafts = null; newOffers = []; drawNew();
        draw();
        return say('لسه مفيش طلبيات مقترحة: اللاب بيجهزها مع كل تحديث، كل ساعة.');
      }
      const fileJson = JSON.parse(await blob.text());
      newOffers = parseNewOffers(fileJson); drawNew();
      base = drafts = parseDrafts(fileJson);
      if (!drafts) {
        draw();
        return say('ملف الطلبيات شكله مش مظبوط، استنى التحديث الجاي.', 'bad');
      }
      // since 2026-11-15 the advisor builds only from his purchase order («أمر شراء» in «الحقائب»): empty order = nothing here
      if (!drafts.suppliers.length && !drafts.noOffer.length) {
        draw();
        return say('أمر الشرا فاضي: علّم الأصناف اللي عايز تشتريها في «الحقائب» ودوس «🛒 أمر شراء»، والطلبيات هتتجهز في خلال دقيقة أو اتنين.');
      }
      // the «اتطلب» marks: a failed read keeps the marks he already had and says so (review 2026-11-23 errors-3): an empty list here put
      // items already sent to another warehouse today back in this warehouse's draft
      let orderedOk = true;
      const lo = loadOrdered().catch(() => { orderedOk = false; return ordered; });
      [ordered, saved, pics, learned] = await Promise.all([lo, soft(loadSaved(), []), soft(loadPics(), {}), soft(loadLearned(), {})]);
      const hidden = reapply();
      if (!orderedOk) say('مفيش نت: مش متأكد إيه اللي اتطلب النهارده، جرّب تاني', 'bad');
      else say(hidden ? `${hidden} صنف اتطلبوا النهارده، فمش هيظهروا تاني في طلبيات النهارده (النواقص زي ما هي).` : '');
      draw();
    } catch (e) {
      say('مقدرتش أجيب الطلبيات: ' + (e.message || e), 'bad');
    }
  }
  function pick(id) {
    current = id;
    say('');
    drawSupplier();
  }
  async function copyAndOpen() {
    const t = $('odMsg').value.trim();
    if (!t) return;
    let copied = false;
    try {
      await navigator.clipboard.writeText(t);
      copied = true;
    } catch (e) {
      $('odMsg').select();
    }
    const c = target(), phone = c && waPhone(c.phone) ? c.phone : '', link = urlText(t);
    if (root.AskerApp && root.AskerApp.openWhatsApp) root.AskerApp.openWhatsApp(link, phone);
    else root.open(waLink(link, phone), '_blank');
    say(
      (copied ? 'الرسالة اتنسخت. ' : 'انسخ الرسالة بإيدك. ') +
        (phone ? `اتفتحت محادثة ${c.name}. ` : 'الواتس اتفتح من غير محادثة، اختار المورد. ') +
        (link ? 'اضغط إرسال هناك.' : 'الرسالة طويلة: الزقها في المحادثة وابعت.') +
        ' بعد ما تبعت ارجع هنا ودوس «علّمها اتطلب».',
      'good',
    );
  }
  // the open purchase-order line of each item just sent gets item.sent (its other numbers stay); a supplier that had not brought it
  // and is sent it again leaves «tried»
  async function keepSent(chosen, to, own) {
    const ids = chosen.map((x) => Number(x.item.item_id)).filter((n) => n > 0);
    if (!ids.length) return;
    const { data, error } = await db().from('ar_po_items').select('id,item_id,item').eq('status', 'open').in('item_id', ids);
    if (error) throw error;
    const at = new Date().toISOString();
    const done = await Promise.all((data || []).map((r) => {
      const x = chosen.find((c) => Number(c.item.item_id) === Number(r.item_id));
      const item = { ...(r.item || {}), sent: sentMark(x.item, x.qty, to, own, at) };
      if (item.tried) item.tried = item.tried.filter((c) => c !== to);
      return db().from('ar_po_items').update({ item, updated_at: at }).eq('id', r.id);
    }));
    const bad = done.find((d) => d && d.error);
    if (bad) throw bad.error;
  }
  async function mark() {
    if (busy) return;
    const s = effective(current);
    if (!s) return;
    const chosen = picked(s, state(current)), items = chosen.map((x) => x.item), toCode = toId(), own = current;
    if (!items.length) return say('مفيش أصناف معلّم عليها تتعلّم.', 'bad');
    // marked under the supplier it was really sent to (the owner may have changed it)
    const to = labelOf(toId());
    const rows = items
      .filter((i) => !ordered.some((o) => o.name_key === nk(i.name_pf) && (o.supplier || null) === to))
      .map((i) => ({ name_key: nk(i.name_pf), product_name: i.name_pf, supplier: to, ordered_at: new Date().toISOString() }));
    busy = true;
    drawOrder();
    try {
      // all of them marked before = no new mark, but this is a new sending all the same (sent again to a supplier that had not brought them)
      if (rows.length) {
        const { error } = await db().from('ar_orders').insert(rows);
        if (error) throw error;
        ordered = await soft(loadOrdered(), ordered.concat(rows));   // written: the marks hold even if the re-read fails
      }
      // who, how many and when, on the purchase-order line: the rep's paper is compared with this (2026-12-03)
      let kept = '';
      try { await keepSent(chosen, toCode, own); } catch (e) { kept = e.message || String(e); }
      // sent to a supplier that had not brought it before: its mark hides it again
      const marked = new Set(items.map((i) => i.item_id));
      for (const sup of (base && base.suppliers) || []) for (const i of sup.items) if (i.bounced && marked.has(i.item_id)) i.bounced = i.bounced.filter((c) => c !== toCode);
      // what was just marked leaves the order right away (owner: «ما يظهرش تاني لما اجي اطلب تعديل»)
      reapply();
      carry[current] = 'new';
      drawSupplier();
      if (kept) say(`اتعلّم «اتطلب»، بس الكميات ما اتحفظتش للمقارنة بفاتورة المندوب: ${kept}`, 'bad');
      else if (!rows.length) say('الأصناف دي متعلّمة «اتطلب» من ' + to + ' قبل كده.', 'good');
      else say(`اتعلّم ${rows.length} صنف «اتطلب» من ${to}، ومش هيظهروا تاني في طلبيات النهارده.`, 'good');
      await root.AskerRepReply?.load();
    } catch (e) {
      say('ماتسجلش «اتطلب»، دوس تاني: ' + (e.message || e), 'bad');
    } finally {
      busy = false;
      drawOrder();
    }
  }
  $('odChips')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sup]');
    if (b) { pick(b.dataset.sup); if (editing) root.AskerQty?.ready($('odItems')); }
  });
  $('odDoors')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-door]');
    if (!b || b.dataset.door === door) return;
    door = b.dataset.door === 'cos' ? 'cos' : 'drug';
    current = '';
    say('');
    draw();
  });
  $('odPick')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-contact]');
    if (!b) return;
    choice[toId()] = b.dataset.contact;
    try {
      localStorage.setItem(CHOICE, JSON.stringify(choice));
    } catch (err) {}
    drawTarget();
  });
  $('odSendTo')?.addEventListener('change', (e) => {
    sendTo[current] = e.target.value === current ? '' : e.target.value;
    say('');
    drawSendTo();
    drawTarget();
    drawOrder();
    drawRows();
  });
  // «ابعت الجديد بس» / «اللي اتطلب قبل كده + الجديد»
  $('odCarry')?.addEventListener('change', (e) => {
    if (!e.target.matches('input[name="odCarry"]')) return;
    carry[current] = e.target.value === 'both' ? 'both' : 'new';
    drawOrder();
    drawRows();
  });
  $('odEdit')?.addEventListener('click', () => {
    editing = !editing;
    drawRows();
    if (editing) root.AskerQty?.ready($('odItems')); // the first quantity is ready: type a number, or Enter for the next one
  });
  // ticks and quantities (delegated: one listener for all the rows)
  async function learn(k, raw) {
    const q = qtyOf(raw), s = effective(current), it = s && s.items.find((x) => String(x.item_id) === k);
    if (!q || !it || !db()) return;
    if (learned[k] === q) return;
    const { error } = await db().from('ar_order_qty').upsert({ item_id: Number(k), item_name: String(it.name_pf || '').slice(0, 250), qty: q, suggested: Math.max(0, Math.round(Number(it.qty) || 0)), supplier: String(current || '').slice(0, 40), updated_at: new Date().toISOString() }, { onConflict: 'item_id' });
    if (!error) learned[k] = q;
  }
  $('odItems')?.addEventListener('change', (e) => {
    const r = e.target.closest('[data-k]');
    if (r && e.target.matches('[data-qty]')) { learn(r.dataset.k, e.target.value); return; }
    if (!r || !e.target.matches('[data-on]')) return;
    state(current)[r.dataset.k].on = e.target.checked;
    r.classList.toggle('off', !e.target.checked);
    drawOrder();
  });
  $('odItems')?.addEventListener('input', (e) => {
    const r = e.target.closest('[data-k]');
    if (!r || !e.target.matches('[data-qty]')) return;
    const sq = state(current)[r.dataset.k];
    sq.qty = e.target.value;
    sq.mine = true; // a number he typed: the box is filled soft orange (owner 2026-11-15; blue then, the calm orange since 2026-11-17)
    e.target.closest('.od-qty')?.classList.add('mine');
    drawOrder();
  });
  const setAll = (on) => {
    const st = state(current);
    for (const k of Object.keys(st)) st[k].on = on;
    drawRows();
    drawOrder();
  };
  $('odAll')?.addEventListener('click', () => setAll(true));
  $('odNone')?.addEventListener('click', () => setAll(false));
  $('odCopy')?.addEventListener('click', copyAndOpen);
  $('odMark')?.addEventListener('click', mark);
  $('odRefresh')?.addEventListener('click', () => {
    sel = {}; // a fresh file means fresh quantities
    open();
  });
  // for ar/rep-reply.js: «send this supplier's order» (its button), the file as the laptop wrote it, what is shown now, today's marks
  function send(id) {
    if (!supplier(id)) return;
    door = isCos(id) ? 'cos' : 'drug';
    current = id;
    sendTo[id] = '';
    say('');
    draw();
    copyAndOpen();   // still inside his tap: the clipboard and WhatsApp need it
    $('odMsg')?.scrollIntoView?.({ block: 'center' });
  }
  root.AskerOrderDrafts = { open, send, base: () => base, shown: () => drafts, ordered: () => ordered };
})(typeof window === 'undefined' ? globalThis : window);
