/* The alerts (owner 2026-11-12: «جهز مكان مناسب للتنبيهات بتاعة الاكسبير والصلاحيات المتلخبطة بسبب البيع وحدود العملا …
   اعملها كل حاجة في القسم الأنسب ليها»). The laptop (Hub\alerts\BUILD_ALERTS.ps1, read only on PharmaFly) writes
   asker-private/alerts/alerts.json every hour; this file only READS it (owner's login).
     «المشتريات ← مخزون ← الصلاحيات»: today's PharmaFly tasks (a sale took the wrong expiry = the batches' dates are mixed up;
        sold with no stock; sold expired), expired stock still on the system (outside the damaged store), and what expires
        within 3 months. Each item with its batches now, so it can be fixed in PharmaFly by hand (nothing is changed here).
     «الحسابات ← العملاء»: customers above their credit limit and close to it (balance by the verified rule).
     «الرئيسية»: the «محتاج شغل» card (ar/notify.js adds the incoming, the invoices and the store orders to it).
     «المشتريات ← نواقص ← الحقائب» (owner 2026-11-15, VISION A «one line per forgotten bag»): the shortages of every bag
        except «نواقص يوميه» (PharmaFly's own bag rule, without the general shortages and the postponed, only what sold in
        the last month or has a minimum). One home line per bag; an item short more than 7 days in a row makes it late. */
(function (root) {
  'use strict';
  const PATH = 'alerts/alerts.json';
  const OLD_HOURS = 30;

  // ---------- pure helpers (also used by tests/alerts.cjs) ----------
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  const money = (n) => String(Math.round(num(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  // «2026-06-28» -> «06/2026»
  const monthOf = (d) => { const m = /^(\d{4})-(\d\d)/.exec(String(d || '')); return m ? `${m[2]}/${m[1]}` : 'من غير صلاحية'; };
  // «2026-11-11T22:34:52» -> «10:34 م» today, «امبارح 10:34 م», «10/11 10:34 م»
  function when(iso, dayStartIso) {
    const t = new Date(iso);
    if (isNaN(t)) return '';
    const h = t.getHours(), clock = (h % 12 || 12) + ':' + String(t.getMinutes()).padStart(2, '0') + (h < 12 ? ' ص' : ' م');
    const start = new Date(dayStartIso);
    if (!isNaN(start) && t >= start) return clock;
    if (!isNaN(start) && t >= new Date(start.getTime() - 864e5)) return 'امبارح ' + clock;
    return `${String(t.getDate()).padStart(2, '0')}/${String(t.getMonth() + 1).padStart(2, '0')} ${clock}`;
  }
  // a batch: «07/2028: 2 علبة» (+ the store when it is not the main one)
  function batchText(b, qtyText, parts) {
    const q = qtyText ? qtyText(b.packs, b.units, parts) : `${num(b.packs)} علبة` + (num(b.units) ? ` و${num(b.units)} شريط` : '');
    const store = b.store && b.store !== 1 ? ` (${String(b.store_name || 'مخزن ' + b.store).replace(/^مخزن\s*/, '')})` : '';
    return `${monthOf(b.exp)}: ${q}${store}`;
  }
  // «2026-10-25» -> «25/10» in the year of `ref`, else «02/11/2025»
  function dayText(d, ref) {
    const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(d || ''));
    if (!m) return '';
    return `${m[3]}/${m[2]}` + (String(ref || '').slice(0, 4) === m[1] ? '' : `/${m[1]}`);
  }
  // the bags (absent in a file from before 2026-11-15: null = not counted yet). Since the afternoon of 2026-11-15 the file has
  // every bag, «نواقص يوميه» (2428) and «نواقص كل الشركات» ('pv') included, with all their short items; `home` = a bag that gets a
  // home line, counting only what sold in the month or has a minimum (older files: every bag, already counted so)
  const sells = (i) => num(i.sold30) > 0 || num(i.min) > 0;
  function parseBags(b) {
    if (!b || typeof b !== 'object' || !Array.isArray(b.list)) return null;
    const lateDays = num(b.late_days) || 7;
    const list = b.list.filter((x) => x && x.id != null).map((x) => {
      const id = String(x.id), items = (Array.isArray(x.items) ? x.items : []).filter((i) => i && i.id != null);
      const home = x.home !== false && id !== '2428' && id !== 'pv';
      const homeItems = home ? items.filter(sells) : [];
      return { id, name: String(x.name || '#' + x.id), items, n: items.length, home, homeN: homeItems.length, late: homeItems.filter((i) => num(i.days) > lateDays).length };
    }).filter((x) => x.n > 0);
    const all = (Array.isArray(b.all) && b.all.length ? b.all : list).filter((x) => x && x.id != null).map((x) => ({ id: String(x.id), name: String(x.name || '#' + x.id) }));
    // the general shortages' ids ('gs' = «النواقص العامة»): their items are not listed here, only known to close a move there
    return { since: b.since || '', lateDays, list, all, gs: Array.isArray(b.gs) ? b.gs.map(String) : [] };
  }
  // the bags as the owner sees them: the laptop's file with his moves not yet made in PharmaFly (ar_bag_moves, status pending).
  // An item moved goes to its new bag at once, marked pending (from = where PharmaFly has it); a move whose item the file already
  // shows in the new bag is done (returned in `done`, the page closes it). An item no longer short keeps the numbers it had.
  function applyMoves(bags, moves) {
    if (!bags) return { list: [], done: [] };
    const where = new Map();
    const list = bags.list.map((b) => ({ ...b, items: b.items.map((i) => ({ ...i })) }));
    for (const b of list) for (const i of b.items) where.set(String(i.id), b.id);
    for (const id of bags.gs || []) if (!where.has(id)) where.set(id, 'gs');
    const done = [], moved = new Map();
    for (const m of moves || []) {
      if (!m || m.status !== 'pending') continue;
      const k = String(m.item_id), now = where.get(k);
      if (now === String(m.to_bag)) { done.push(m.id); continue; }
      moved.set(k, m);
    }
    const out = new Map(list.map((b) => [b.id, b]));
    const nameOf = (id) => (bags.all.find((x) => x.id === id) || list.find((x) => x.id === id) || { name: '#' + id }).name;
    for (const [k, m] of moved) {
      let item = null;
      const fromB = out.get(where.get(k));
      if (fromB) { const at = fromB.items.findIndex((i) => String(i.id) === k); if (at >= 0) item = fromB.items.splice(at, 1)[0]; }
      if (!item) item = { id: Number(m.item_id), name: m.item_name || '#' + k, ...(m.item || {}) };
      const to = String(m.to_bag);
      if (!out.has(to)) { const nb = { id: to, name: nameOf(to), items: [], home: false, homeN: 0, late: 0 }; out.set(to, nb); list.push(nb); }
      out.get(to).items.push({ ...item, pending: true, from: String(m.from_bag), fromName: nameOf(String(m.from_bag)), move: m.id });
    }
    for (const b of list) b.n = b.items.length;
    return { list: list.filter((b) => b.n > 0), done };
  }
  // the items of a bag in the order he chose: a number column, largest first (dir -1) or smallest first (dir 1), like PharmaFly
  function sortItems(items, key, dir) {
    const k = ['need', 'have', 'sold30'].includes(key) ? key : 'need', d = dir === 1 ? 1 : -1;
    return [...items].sort((x, y) => d * (num(x[k]) - num(y[k])) || String(x.name).localeCompare(String(y.name)));
  }
  // ---------- «شهر الإكسباير» (owner 2026-11-28: «في كل شهر 11 الم شهر 11 بسهوله … الأقراص تحت بعضها والكريمات تحت بعضها والمراهم
  // تحت بعضها»; the waiting stores «انتظار ابن سينا / فارما / سوفيكو» are returns held for the company: never on the month's list, only
  // the default store). The laptop (BUILD_ALERTS.ps1) sends the default store's batches and each item's shelf group g (his PharmaFly
  // section, ointments split out of the creams by name); the page cuts them by month and groups them like the shelves.
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  // [group, icon, name]: the order the one collecting walks the shelves; «accesories» (109, PharmaFly's catch-all) last
  const SHELVES = [['3', '💊', 'أقراص وكبسول'], ['8', '🧴', 'شراب ومعلّق'], ['13', '✉️', 'أكياس وفوار'], ['33', '🧪', 'كريمات وجل'], ['oint', '🩹', 'مراهم'],
    ['84', '💧', 'نقط وسبراي'], ['15', '💊', 'لبوس'], ['2', '💉', 'فيال'], ['129', '💉', 'أمبولات'], ['122', '❄️', 'التلاجة'], ['123', '🗄️', 'درج المستورد'], ['124', '🗄️', 'الدولاب']];
  const ymOf = (d) => (/^\d{4}-\d\d/.test(String(d || '')) ? String(d).slice(0, 7) : '');
  const monthName = (ym) => { const m = /^\d{4}-(\d\d)$/.exec(String(ym || '')); return m ? MONTHS[Number(m[1]) - 1] || ym : String(ym || ''); };
  const addMonths = (ym, k) => { const [y, m] = String(ym).split('-').map(Number); const d = new Date(y, m - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  // every batch of the default store, one line per item and month (two batches of one month add up; an item with batches in two months shows in both)
  function monthLines(a) {
    const main = num(a && a.store) || 1, by = new Map();
    for (const x of [...((a && a.expired) || []), ...((a && a.soon) || [])]) {
      for (const b of (x && x.batches) || []) {
        const ym = ymOf(b && b.exp);
        if (!ym || (b.store != null && num(b.store) !== main)) continue;
        if (!by.has(ym)) by.set(ym, new Map());
        const m = by.get(ym), k = String(x.id);
        const e = m.get(k) || { id: x.id, name: String(x.name || '#' + x.id), g: x.g != null ? String(x.g) : '', parts: num(x.parts) || 1, packs: 0, units: 0, ym };
        e.packs += num(b.packs); e.units += num(b.units); m.set(k, e);
      }
    }
    const out = {};
    for (const [ym, m] of by) out[ym] = [...m.values()].filter((e) => e.packs > 0 || e.units > 0);
    return out;
  }
  // the month of the pharmacy's data and the two after it (always three buttons), and what is older still on the system
  function monthsOf(a) {
    const cur = ymOf(a && a.dataAt) || ymOf(new Date().toISOString());
    const lines = monthLines(a);
    return {
      cur,
      months: [0, 1, 2].map((k) => { const ym = addMonths(cur, k); return { ym, items: lines[ym] || [] }; }),
      older: Object.keys(lines).filter((ym) => ym < cur).sort().flatMap((ym) => lines[ym]),
    };
  }
  function shelfOf(g, forms) {
    const i = SHELVES.findIndex((s) => s[0] === g);
    if (i >= 0) return { k: g, label: `${SHELVES[i][1]} ${SHELVES[i][2]}`, plain: SHELVES[i][2], i, raw: false };
    if (g === '109') return { k: g, label: '🧰 مستلزمات', plain: 'مستلزمات', i: 999, raw: false };
    const name = forms && g && forms[g] ? String(forms[g]).trim() : '';
    return name ? { k: g, label: name, plain: name, i: 500, raw: true } : { k: '?', label: '📦 تانية', plain: 'تانية', i: 900, raw: false };
  }
  // the lines grouped like the shelves, each group by name
  function shelfGroups(items, forms) {
    const by = new Map();
    for (const e of items || []) { const s = shelfOf(e.g, forms); if (!by.has(s.k)) by.set(s.k, { ...s, items: [] }); by.get(s.k).items.push(e); }
    return [...by.values()].sort((x, y) => x.i - y.i || x.plain.localeCompare(y.plain))
      .map((s) => ({ ...s, items: s.items.slice().sort((p, q) => String(p.name).localeCompare(String(q.name))) }));
  }
  // the text for the one who collects (copy / WhatsApp), in the shelves' order
  function monthStatement(ym, groups, qty) {
    const [y, m] = String(ym).split('-');
    const out = [`إكسباير شهر ${Number(m)}/${y} (من المخزن الافتراضي):`];
    let n = 0;
    for (const g of groups) { out.push('', g.plain + ':'); g.items.forEach((e, i) => { n++; out.push(`${i + 1}) ${e.name} | ${qty(e)}`); }); }
    out.push('', `الإجمالي: ${n} صنف`);
    return out.join('\n');
  }
  function parse(o) {
    if (!o || typeof o !== 'object' || !o.tasks || !o.expiry || !o.customers) return null;
    const arr = (x) => (Array.isArray(x) ? x : []);
    return {
      bags: parseBags(o.bags),
      generatedAt: o.generated_at || '', dataAt: o.data_at || '', dayStart: o.day_start || '', soonUntil: o.soon_until || '',
      mix: arr(o.tasks.expiry_mix), negative: arr(o.tasks.negative), expiredSold: arr(o.tasks.expired_sold),
      expired: arr(o.expiry.expired), soon: arr(o.expiry.soon),
      store: num(o.expiry.store) || 1, forms: o.expiry.forms && typeof o.expiry.forms === 'object' ? o.expiry.forms : {},
      customers: { owing: num(o.customers.owing), owed: num(o.customers.owed), prepaid: num(o.customers.prepaid), over: arr(o.customers.over), near: arr(o.customers.near) },
      counts: o.counts || {},
    };
  }
  // what needs work today, for the home card and the badges
  function todo(a) {
    if (!a) return [];
    const today = (l) => l.filter((x) => num(x.today) > 0).length;
    return [
      { key: 'mix', tab: 'expiry', view: 'today', n: today(a.mix), text: 'صنف صلاحياته اتلخبطت من البيع النهارده' },
      { key: 'negative', tab: 'expiry', view: 'today', n: today(a.negative), text: 'صنف اتباع بالسالب النهارده' },
      { key: 'expiredSold', tab: 'expiry', view: 'today', n: today(a.expiredSold), text: 'صنف منتهي اتباع النهارده' },
      { key: 'expired', tab: 'expiry', view: 'expired', n: a.expired.length, text: 'صنف منتهي الصلاحية وليه رصيد' },
      { key: 'over', tab: 'customers', view: '', n: a.customers.over.length, text: 'عميل عدّى الحد' },
      // one line per bag (not the daily one, not «كل الشركات»), the late ones first (the laptop already sorts them so)
      ...((a.bags && a.bags.list) || []).filter((b) => b.home).map((b) => ({
        key: 'bag', tab: 'bags', view: 'bag:' + b.id, n: b.homeN, text: 'ناقص في حقيبة', name: b.name, late: b.late,
        note: b.late ? `منهم ${b.late} بقالهم أكتر من ${a.bags.lateDays} أيام` : '',
      })),
    ].filter((x) => x.n > 0);
  }
  // the items short for more than 7 days in a row, all bags together (the notification and the small tab's number)
  const lateBags = (a) => ((a && a.bags && a.bags.list) || []).reduce((s, b) => s + b.late, 0);
  const value = (list) => list.reduce((s, x) => s + num(x.value), 0);
  const api = { PATH, parse, todo, when, monthOf, batchText, money, value, dayText, lateBags, applyMoves, sortItems, monthName, monthLines, monthsOf, shelfGroups, monthStatement };
  root.AskerAlertsLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const db = () => root.AskerApp && root.AskerApp.client;
  const qtyText = () => (root.AskerStockLib && root.AskerStockLib.qtyText) || null;
  let data = null, loading = null, loadedAt = 0, view = 'today', failed = '', bagSel = '';
  let monthSel = '', stmtOpen = '';   // «شهر الإكسباير»: the month shown, and the month whose statement box is open
  // «✅ تم التحضير» under each line of the month (owner 2026-12-01, ar_expiry_done): one line = one item in one month. Until the list of what is prepared was read
  // (an older server, no right to it) no button shows
  let prepared = null, preparedAt = 0, preparedLoading = false, prepBusy = '', prepErr = '';
  const prepKey = (id, ym) => `${id}|${ym}`;
  async function loadPrepared() {
    if (!db() || preparedLoading) return;
    preparedLoading = true;
    try {
      const { data: rows, error } = await db().from('ar_expiry_done').select('item_id,ym,done_by,done_by_name,done_at').order('done_at', { ascending: false }).limit(1000);
      if (!error) {
        const next = new Map((rows || []).map((r) => [prepKey(r.item_id, r.ym), r]));
        const changed = !prepared || JSON.stringify([...next]) !== JSON.stringify([...prepared]);
        prepared = next; preparedAt = Date.now();
        if (changed && view === 'expired') drawExpiry();
      } else preparedAt = Date.now();
    } catch (e) { preparedAt = Date.now(); } finally { preparedLoading = false; }
  }
  // «تراجع» is for the one who marked it, and for the owner
  function mayUndo(r) {
    const st = root.AskerStaff;
    return !(st && st.isStaff && st.isStaff()) || (st.myId && st.myId() === r.done_by);
  }
  function prepHtml(e) {
    if (!prepared) return '';
    const k = prepKey(e.id, e.ym), r = prepared.get(k), busy = prepBusy === k ? ' disabled' : '';
    const err = prepErr && prepErr.k === k ? `<p class="status bad">${esc(prepErr.text)}</p>` : '';
    if (!r) return `<div class="al-prep"><button type="button" class="al-go" data-al-done="${esc(k)}"${busy}>✅ تم التحضير</button>${err}</div>`;
    return `<div class="al-prep"><div class="al-done"><span><span>✓ تم التحضير</span> · <bdi class="notr">${esc(r.done_by_name)}</bdi> · <span>${esc(prepWhen(r.done_at))}</span></span>` +
      (mayUndo(r) ? `<button type="button" class="al-undo" data-al-undo="${esc(k)}"${busy}>تراجع</button>` : '') + `</div>${err}</div>`;
  }
  const prepWhen = (iso) => { const t = new Date(), p = (n) => String(n).padStart(2, '0'); return when(iso, `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}T00:00:00`); };
  async function markPrepared(k, on) {
    if (!db() || prepBusy || !data) return;
    const [id, ym] = k.split('|');
    const line = (monthLines(data)[ym] || []).find((e) => String(e.id) === id);
    const name = line ? line.name : (prepared && prepared.get(k) ? '#' + id : '');
    if (!name) return;
    prepBusy = k; prepErr = ''; drawExpiry();
    try {
      const { data: x, error } = await db().rpc('ar_expiry_mark', { p_item: Number(id), p_ym: ym, p_name: name, p_on: on });
      if (error || !x || !x.ok) throw new Error((error && error.message) || 'save');
      if (x.done) prepared.set(k, { item_id: Number(id), ym, done_by: x.by_id, done_by_name: x.by, done_at: x.at });
      else prepared.delete(k);
    } catch (e) { prepErr = { k, text: 'ما اتسجلش، جرّب تاني.' }; }
    prepBusy = ''; drawExpiry();
  }  // «الحقائب»: his open moves (ar_bag_moves), the order he chose, the ticked items, the bag picked in «حوّل», the last moves (undo)
  // the order: by the real stock only (owner 11-15: «من رصيد الاصناف، الرصيد الموجود الفعلي … الكميات اللي مفيش منها فوق»),
  // smallest first when a bag opens, a tap turns it to largest first and back
  let moves = [], movesErr = '', sortKey = 'have', sortDir = 1, sheetTo = '', lastMoved = null, bagMsg = '';
  // «أمر الشرا» (owner 11-15): the open lines of ar_po_items; the order advisor («الطلبيات») builds from them only
  let po = [], poOk = '';
  // the lines an invoice closed in the last 3 days (migration 202611160000, laptop Hub\orders\PO_CLOSE.ps1): «وصل من أمر الشرا»
  let poDone = [];
  // what is in the purchase order leaves the bags (owner 11-15: «طالما راحت أمر شراء يبقى ما تظهرش في الحقائب عشان ما تعمليش
  // دوشة»); «اعرضهم» shows them again, to take one out of the order
  let showPo = false;
  // his answers to «⚠️ ممكن نفس الصنف» (ar_item_dups, owner 11-15 «الحل فين؟»): 'same' = a duplicate card, it leaves the bags and
  // waits in «مكررات تتشال من نواقص فارمافلاي»; 'different' = the warning goes away for that card. dupOk = the last answer (undo)
  let dups = [], dupOk = null;
  const dupOf = (id) => dups.find((d) => String(d.item_id) === String(id));
  const picked = new Set();

  async function load(force) {
    if (!db()) return null;
    if (loading) return loading;
    if (data && !force && Date.now() - loadedAt < 5 * 60e3) return data;
    loading = (async () => {
      try {
        // a staff member with «الصلاحيات» but not «العملاء» reads the same alerts without the customers (owner 2026-11-13)
        const st = root.AskerStaff, path = st && st.isStaff() && !st.can('customers') ? 'alerts/expiry.json' : PATH;
        const { data: blob, error } = await db().storage.from('asker-private').download(path);
        if (error || !blob) { failed = 'لسه مفيش تنبيهات: اللاب بيجهزها مع كل تحديث، كل ساعة.'; return data; }
        const p = parse(JSON.parse(await blob.text()));
        if (!p) { failed = 'ملف التنبيهات شكله مش مظبوط، استنى التحديث الجاي.'; return data; }
        data = p; failed = ''; loadedAt = Date.now();
        return data;
      } catch (e) {
        failed = 'مقدرتش أجيب التنبيهات: ' + ((e && e.message) || e);
        return data;
      } finally {
        loading = null;
        drawAll();
      }
    })();
    return loading;
  }
  function ageText(a) {
    const t = new Date(a.dataAt);
    if (isNaN(t)) return '';
    const old = (Date.now() - new Date(a.generatedAt)) / 36e5 > OLD_HOURS;
    return `حسب داتا الصيدلية ${when(a.dataAt, a.dayStart) || ''} ${old ? '· قديمة، اللاب لسه ما حدّثهاش' : ''}`.trim();
  }
  function itemCard(x, line, warn) {
    const q = qtyText();
    const bs = (x.batches || []).map((b) => `<span class="al-batch">${esc(batchText(b, q, x.parts))}</span>`).join('');
    // the small photo beside the name and the line; the batches stay full width below (owner 2026-11-21: a tap on it opens «تعديل الصنف»)
    const head = `<strong dir="ltr">${esc(x.name)}</strong>` + (line ? `<div class="al-line">${esc(line)}</div>` : '');
    return `<div class="al-item${warn ? ' warn' : ''}">${root.AskerItemMedia ? root.AskerItemMedia.row(x.id, x.name, x.name, head) : head}` +
      (bs ? `<div class="al-batches">${bs}</div>` : '<div class="hint">مفيش رصيد على أي تشغيلة دلوقتي</div>') + '</div>';
  }
  // the month's statement: read-only text, copy, WhatsApp (the same box as the returns' statement)
  function stmtBox(text) {
    return `<div class="rm-statement"><textarea readonly dir="rtl" rows="${Math.min(16, text.split('\n').length + 1)}" data-al-text>${esc(text)}</textarea>` +
      `<div class="rm-actions"><button type="button" data-al-copy>📋 انسخ البيان</button>` +
      `<a class="btn secondary" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">💬 ابعته واتساب</a></div></div>`;
  }
  function list(title, items, line, empty, warn) {
    return `<h3 class="al-h">${esc(title)} <b class="al-n">${items.length}</b></h3>` +
      (items.length ? items.map((x) => itemCard(x, line(x), warn)).join('') : `<p class="hint">${esc(empty)}</p>`);
  }
  function drawExpiry() {
    const box = $('alExpiry');
    if (!box) return;
    const a = data;
    // the views this person may open: the owner all of them; a staff member «الصلاحيات» (3 views) and/or «returns» (↩️ مرتجعات); «فواتير» reads the vendors' tables: owner only
    const st = root.AskerStaff, staff = !!(st && st.isStaff && st.isStaff());
    const okViews = staff ? [...(st.can('expiry') ? ['today', 'expired', 'soon'] : []), ...(st.can('returns') ? ['returns'] : [])] : ['today', 'expired', 'soon', 'short', 'returns'];
    document.querySelectorAll('#alViews [data-al-view]').forEach((b) => b.classList.toggle('hidden', !okViews.includes(b.dataset.alView)));
    if (okViews.length && !okViews.includes(view)) view = okViews[0];
    $('alAge').textContent = a ? ageText(a) : failed;
    $('alAge').className = 'status' + (failed && !a ? ' bad' : '');
    document.querySelectorAll('#alViews [data-al-view]').forEach((b) => b.classList.toggle('secondary', b.dataset.alView !== view));
    // «↩️ مرتجعات» (owner 2026-11-19, ar/return-marks.js): what was marked «return it to the supplier», the statement, the tick «اتجهّز»
    if (view === 'returns') { $('alAge').textContent = ''; $('alAge').className = 'status'; root.AskerReturnMarks?.show(box); return; }
    // «اتقبلت قصيرة» (owner 2026-11-15, ar/short-dated.js): the purchase invoices' short-dated items; it reads the vendors' tables, not the alerts file
    if (view === 'short') { alAge.textContent = ''; root.AskerShortDated?.show(box); return; }
    if (!a) { box.innerHTML = ''; return; }
    const tn = (l) => l.filter((x) => num(x.today) > 0).length;
    const setBadge = (id, n) => { const el = $(id); if (el) { el.textContent = n; el.classList.toggle('hidden', !n); } };
    setBadge('alTodayN', tn(a.mix) + tn(a.negative) + tn(a.expiredSold));
    const mo = monthsOf(a);
    setBadge('alExpiredN', mo.months[0].items.length);   // «شهر الإكسباير»: this month's items in the default store
    setBadge('alSoonN', a.soon.length);
    const times = (x) => `${num(x.today) ? `النهارده ${num(x.today)} مرة` : 'مش النهارده'} · ${num(x.n7)} في 7 أيام · آخر مرة ${when(x.last, a.dayStart)}`;
    if (view === 'today') {
      const today = (l) => l.filter((x) => num(x.today) > 0), week = (l) => l.filter((x) => !num(x.today));
      box.innerHTML =
        '<p class="hint">من شاشة المهام في فارمافلاي. صحّح التشغيلات من فارمافلاي نفسه: السيستم مابيغيّرش حاجة.</p>' +
        list('صلاحيات اتلخبطت من البيع', today(a.mix), times, 'مفيش النهارده.', true) +
        list('بيع بالسالب', today(a.negative), times, 'مفيش النهارده.', true) +
        list('اتباع منتهي الصلاحية', today(a.expiredSold), times, 'مفيش النهارده.', true) +
        (week(a.mix).length + week(a.negative).length + week(a.expiredSold).length
          ? `<details class="al-week"><summary>آخر 7 أيام (قبل النهارده): ${week(a.mix).length + week(a.negative).length + week(a.expiredSold).length} صنف</summary>` +
            [...week(a.mix), ...week(a.negative), ...week(a.expiredSold)].map((x) => itemCard(x, times(x))).join('') + '</details>'
          : '');
    } else if (view === 'expired') {
      // «شهر الإكسباير»: a button per month (this one and the next two), the month's lines grouped like the shelves, the statement for
      // the one collecting; what is moved to «مخزن الهالك» in PharmaFly leaves by itself at the laptop's next update
      if (!mo.months.some((m) => m.ym === monthSel)) monthSel = mo.cur;
      const sel = mo.months.find((m) => m.ym === monthSel);
      const q = qtyText();
      const qty = (e) => (q ? q(e.packs, e.units, e.parts) : `${num(e.packs)} علبة` + (num(e.units) ? ` و${num(e.units)} شريط` : ''));
      const groups = shelfGroups(sel.items, a.forms);
      const chip = (m) => `<button type="button" class="${m.ym === monthSel ? '' : 'secondary'}" data-al-month="${esc(m.ym)}"><span>${esc(monthName(m.ym))}</span> <bdi>${Number(m.ym.slice(5))}</bdi> <b class="al-n">${m.items.length}</b></button>`;
      const row = (e, line) => { const head = `<strong dir="ltr">${esc(e.name)}</strong><div class="al-line">${line}</div>`; return `<div class="al-item al-mrow${prepared && prepared.has(prepKey(e.id, e.ym)) ? ' al-ok' : ''}">${root.AskerItemMedia ? root.AskerItemMedia.row(e.id, e.name, e.name, head) : head}${prepHtml(e)}</div>`; };
      if (Date.now() - preparedAt > 20e3) loadPrepared();
      const groupHtml = (gs, line) => gs.map((g) => `<h3 class="al-h"><span${g.raw ? ' class="notr"' : ''}>${esc(g.label)}</span> <b class="al-n">${g.items.length}</b></h3>` + g.items.map((e) => row(e, line(e))).join('')).join('');
      const older = monthSel === mo.cur ? mo.older : [];
      box.innerHTML = `<div class="al-months">${mo.months.map(chip).join('')}</div>` +
        '<p class="hint">اللي صلاحيته في الشهر ده، من المخزن الافتراضي بس: اللي في مخازن الانتظار مش هنا. مترتّب زي الرفوف، وأي صنف تنقله لمخزن الهالك في فارمافلاي بيختفي من هنا لوحده.</p>' +
        (prepared && sel.items.length ? `<p class="al-count">اتحضّر ${sel.items.filter((e) => prepared.has(prepKey(e.id, e.ym))).length} من ${sel.items.length}</p>` : '') +
        (groups.length
          ? `<button type="button" class="secondary al-stmt-btn" data-al-stmt>📋 البيان للي هيلم (واتساب)</button>` + (stmtOpen === monthSel ? stmtBox(monthStatement(monthSel, groups, qty)) : '') +
            groupHtml(groups, (e) => esc(qty(e)))
          : '<p class="hint">مفيش حاجة صلاحيتها في الشهر ده في المخزن الافتراضي ✅</p>') +
        (older.length
          ? `<details class="al-week"><summary>${esc(`أقدم من الشهر ده ولسه على السيستم في الافتراضي: ${older.length} صنف`)}</summary>` +
            groupHtml(shelfGroups(older, a.forms), (e) => `<bdi>${esc(monthOf(e.ym))}</bdi> · ${esc(qty(e))}`) + '</details>'
          : '');
    } else {
      box.innerHTML = `<p class="hint">هتخلص قبل ${monthOf(a.soonUntil)}: ارجعها للمورد أو بيعها الأول. قيمتهم حوالي ${money(value(a.soon))} ج.</p>` +
        list('هتخلص خلال 3 شهور', a.soon, (x) => `${monthOf(x.exp)} · ${num(x.packs)} علبة · حوالي ${money(x.value)} ج`, 'مفيش.');
    }
  }
  function customerRow(c, a) {
    return `<div class="al-item${c.over > 0 ? ' warn' : ''}"><strong>${esc(c.name)}</strong>` +
      `<div class="al-line">عليه ${money(c.balance)} ج · الحد ${money(c.limit)} ج${c.over > 0 ? ` · زيادة ${money(c.over)} ج` : ` · ${num(c.pct)}% من الحد`}</div>` +
      `<div class="hint">آخر حركة ${esc(when(c.last_at, a.dayStart))} (${c.last_kind === 'payment' ? 'دفع' : 'بيع'}) · كود ${esc(c.id)}</div></div>`;
  }
  function drawCustomers() {
    const box = $('alCustomers');
    if (!box) return;
    const a = data;
    $('alCustAge').textContent = a ? ageText(a) : failed;
    if (!a) { box.innerHTML = ''; return; }
    const c = a.customers;
    box.innerHTML =
      `<div class="grid"><div class="stat"><strong>${c.over.length}</strong>عدّوا الحد</div><div class="stat"><strong>${c.owing}</strong>عليهم فلوس</div><div class="stat"><strong>${money(c.owed)}</strong>ج إجمالي</div></div>` +
      `<h3 class="al-h">عدّوا الحد <b class="al-n">${c.over.length}</b></h3>` + (c.over.length ? c.over.map((x) => customerRow(x, a)).join('') : '<p class="hint">مفيش عميل عدّى حده.</p>') +
      (c.near.length ? `<h3 class="al-h">قربوا من الحد (90% أو أكتر) <b class="al-n">${c.near.length}</b></h3>` + c.near.map((x) => customerRow(x, a)).join('') : '') +
      `<p class="hint">الرصيد = آخر حركة للعميل في فارمافلاي (بيع أو دفع)، والحد من كارت العميل. ${c.prepaid} عميل دافعين مقدّم.</p>`;
  }
  // «الحقائب» (owner 2026-11-15): every bag with what PharmaFly shows short today, «نواقص كل الشركات» as one more bag. He ticks
  // items and «حوّل» moves them to any bag: the move is recorded in ar_bag_moves and the item shows in its new bag at once
  // («⏳ لسه في فارمافلاي»); PharmaFly itself is not touched here. The arrows order a bag by a number, largest or smallest first.
  function bagItem(x, lateDays, ref) {
    const late = num(x.days) > lateDays;
    const line = num(x.min) > 0
      ? `عندك ${num(x.have)} · الحد الأدنى ${num(x.min)} · اتباع في شهر ${num(x.sold30)} · المطلوب ${num(x.need)}`
      : `عندك ${num(x.have)} · اتباع في شهر ${num(x.sold30)} · المطلوب ${num(x.need)}`;
    const since = num(x.days) > 1 ? `ناقص بقاله ${num(x.days)} يوم` : 'ناقص من النهارده';
    const k = String(x.id), inPo = po.some((p) => String(p.item_id) === k);
    // the item's small photo between the tick and the name (ar/item-media.js, owner 2026-11-21); a tap on it opens «تعديل الصنف» and does not tick the item
    return `<label class="al-item bg-it${late ? ' late' : ''}${picked.has(k) ? ' on' : ''}"><input type="checkbox" data-pick="${esc(k)}"${picked.has(k) ? ' checked' : ''} />` +
      (root.AskerItemMedia ? root.AskerItemMedia.thumb(x.id, x.name, x.name) : '') +
      `<div><strong dir="auto" class="notr">${esc(x.name)}</strong>` +
      (x.pending ? ` <span class="bg-pend">⏳ لسه في فارمافلاي</span>` : '') +
      (inPo ? ` <span class="bg-po-tag">🛒 في أمر الشرا</span>` : '') +
      `<div class="bg-line">${esc(line)}</div>` +
      `<div class="hint">${x.last_buy ? `<span>${esc('آخر شرا ' + dayText(x.last_buy, ref))}</span>` : '<span>ما اتشراش قبل كده</span>'} · <span class="${late ? 'al-late' : ''}">${esc(since)}</span>` +
      (x.pending ? ` · <span>جاي من</span> <bdi class="notr">${esc(x.fromName)}</bdi>` : '') + '</div>' +
      // a card with nearly the same name that HAS stock (the laptop finds it, owner 11-15: «لازم تشاورني فيها الأول»), with his two
      // answers; answered «صنف تاني» = no warning any more
      (x.dup && x.dup.name && !dupOf(x.id)
        ? `<div class="bg-dup">⚠️ <span>ممكن نفس الصنف:</span> <bdi class="notr" dir="auto">${esc(x.dup.name)}</bdi> <span>${esc(`عندك منه ${num(x.dup.have)}`)}</span>` +
          `<span class="bg-dup-btns"><button type="button" class="small bg-dup-same" data-dup-same="${esc(k)}">✔ نفس الصنف</button><button type="button" class="small secondary" data-dup-diff="${esc(k)}">✖ صنف تاني</button></span></div>`
        : '') +
      '</div></label>';
  }
  const bagView = () => applyMoves(data && data.bags, moves);
  // the bags as drawn: without what is in the purchase order, unless «اعرضهم»
  function visibleBags() {
    const poIds = new Set(po.map((p) => String(p.item_id)));
    // a card answered «نفس الصنف» is a duplicate: never shown in the bags
    const same = new Set(dups.filter((d) => d.decision === 'same').map((d) => String(d.item_id)));
    return bagView().list.map((b) => {
      if ((showPo || !poIds.size) && !same.size) return b;
      const items = b.items.filter((i) => !same.has(String(i.id)) && (showPo || !poIds.has(String(i.id))));
      return { ...b, items, n: items.length };
    });
  }
  // the two orders (owner 11-15): the real stock (smallest first when chosen) and the item's monthly average, «اتباع في شهر»
  // (largest first when chosen, «عايزين نعمل واحد للمتوسط بتاع الصنف»); a tap on the chosen one turns it around
  const SORT_FIRST = { have: 1, sold30: -1 };
  function sortBtn(k) {
    const on = sortKey === k, dir = on ? sortDir : SORT_FIRST[k];
    const t = k === 'have' ? (dir === 1 ? 'الرصيد: الأقل فوق' : 'الرصيد: الأكتر فوق') : (dir === -1 ? 'المتوسط: الأكتر فوق' : 'المتوسط: الأقل فوق');
    return `<button type="button" data-sort="${k}"${on ? '' : ' class="secondary"'}><span>${t}</span>${on ? (dir === 1 ? ' ▲' : ' ▼') : ''}</button>`;
  }
  function drawBags() {
    const box = $('bgList');
    if (!box) return;
    const a = data;
    $('bgAge').textContent = a ? ageText(a) : failed;
    $('bgAge').className = 'status' + (failed && !a ? ' bad' : '');
    const chips = $('bgChips'), bar = $('bgBar');
    if (!a || !a.bags) {
      chips.innerHTML = ''; $('bgSort').innerHTML = ''; bar.classList.add('hidden');
      box.innerHTML = a ? '<p class="hint">الحقائب لسه ما اتحسبتش: هتظهر مع تحديث اللاب الجاي.</p>' : '';
      return;
    }
    const L = visibleBags();
    // every bag, even an empty one (owner 11-15: «ما عملتش حقيبة ابن سينا … حقيبة الكاش … عايزة تبقى موجودة هنا»); «النواقص
    // العامة» only while something is on its way there
    const count = (id) => (L.find((x) => x.id === id) || { n: 0 }).n;
    const tabs = a.bags.all.filter((x) => x.id !== 'gs' || count('gs') > 0);
    for (const x of L) if (!tabs.some((t) => t.id === x.id)) tabs.push({ id: x.id, name: x.name });
    // the bags one under the other, each on its own line with its whole name; a tap opens it (and closes the one open), a
    // second tap closes it (owner 11-15: «الحقائب كلها تحت بعضها، كل واحد ادوس عليه يفتح لي اللي جواه … اسم الحقيبة … ظاهر كامل»)
    if (bagSel && !tabs.some((t) => t.id === bagSel)) { bagSel = ''; picked.clear(); }
    chips.innerHTML = ''; chips.classList.add('hidden'); $('bgSort').innerHTML = '';
    const b = bagSel ? L.find((x) => x.id === bagSel) || { id: bagSel, name: (tabs.find((t) => t.id === bagSel) || { name: bagSel }).name, items: [], n: 0 } : null;
    const items = b ? sortItems(b.items, sortKey, sortDir) : [];
    for (const k of [...picked]) if (!items.some((i) => String(i.id) === k)) picked.delete(k);
    const body = () =>
      items.length
        ? `<div class="bg-sort"><span>رتّب:</span>${sortBtn('have')}${sortBtn('sold30')}</div>` +
          `<label class="bg-all"><input type="checkbox" id="bgAllBox"${picked.size === items.length ? ' checked' : ''} /> <span>علّم الكل</span></label>` +
          items.map((x) => bagItem(x, a.bags.lateDays, a.dataAt)).join('')
        : '<p class="hint">مفيش أصناف ناقصة في الحقيبة دي.</p>';
    box.innerHTML =
      '<p class="hint">الأصناف اللي ظاهرة ناقصة النهارده في فارمافلاي، بنفس قاعدته. علّم الأصناف ودوس «حوّل» عشان تنقلها لحقيبة تانية: التحويل بيتسجل هنا، وفارمافلاي ما بيتلمسش.</p>' +
      (movesErr ? `<p class="status bad">${esc(movesErr)}</p>` : '') +
      (lastMoved ? `<div class="bg-toast">✅ <span>${esc(`اتحوّل ${lastMoved.n} صنف لـ`)}</span> <bdi class="notr">${esc(lastMoved.name)}</bdi> <button type="button" class="small secondary" data-undo>تراجع</button></div>` : '') +
      (bagMsg ? `<p class="status bad">${esc(bagMsg)}</p>` : '') +
      (poOk ? `<div class="bg-toast">${esc(poOk)}</div>` : '') +
      (dupOk ? `<div class="bg-toast">✅ <bdi class="notr" dir="auto">${esc(dupOk.name)}</bdi> <span>${dupOk.decision === 'same' ? 'اتعلّم مكرر: اتشال من الحقائب وأمر الشرا' : 'صنف تاني: التحذير اتشال، وبيدخل أمر الشرا لو رصيده صفر'}</span> <button type="button" class="small secondary" data-dup-undo="${esc(dupOk.id)}">تراجع</button></div>` : '') +
      dupsList() +
      (po.length ? `<div class="bg-po"><span>${esc(`🛒 في أمر الشرا: ${po.length} صنف`)}</span> <span>${showPo ? 'ظاهرين في الحقائب.' : 'مش ظاهرين في الحقائب.'}</span> <span>مستشار الطلبيات بيقسّمهم على المخازن في خلال دقيقة أو اتنين.</span> <button type="button" class="small secondary" data-open-drafts>افتح الطلبيات</button> <button type="button" class="small secondary" data-show-po>${showPo ? 'خبّيهم' : 'اعرضهم'}</button></div>` : '') +
      poDoneBox() +
      (tabs.length
        ? tabs.map((t) => `<div class="bg-bag${t.id === bagSel ? ' open' : ''}"><button type="button" class="bg-bag-h" data-bag="${esc(t.id)}" aria-expanded="${t.id === bagSel}">` +
            `<span class="bg-bag-name notr">${esc(t.name)}</span> <b class="bg-bag-n">${count(t.id)}</b></button>` +
            (t.id === bagSel ? `<div class="bg-bag-body">${body()}</div>` : '') + '</div>').join('')
        : '<p class="hint">مفيش أصناف ناقصة في الحقائب.</p>');
    bar.classList.toggle('hidden', !picked.size);
    // «حوّل» (any bag), and his two quick ones (owner 11-15): «للنواقص العامة» (not found in the market) and «أجّل» («نواقص كل الشركات»)
    // «🛒 أمر شراء» for the ticked items not in the order yet; «✖ شيل من أمر الشرا» for the ticked ones already in it
    const inPo = (k) => po.some((p) => String(p.item_id) === k);
    const toAdd = [...picked].filter((k) => !inPo(k)).length, toDrop = picked.size - toAdd;
    bar.innerHTML = picked.size
      ? (toAdd ? `<button type="button" class="bg-buy" id="bgPoBtn">${esc(`🛒 أمر شراء (${toAdd})`)}</button>` : '') +
        (toDrop ? `<button type="button" class="secondary" id="bgPoDrop">${esc(`✖ شيل من أمر الشرا (${toDrop})`)}</button>` : '') +
        `<button type="button" id="bgMoveBtn">${esc(`⇄ حوّل (${picked.size})`)}</button>` +
        (bagSel !== 'gs' ? '<button type="button" class="secondary" data-quick="gs">للنواقص العامة</button>' : '') +
        (bagSel !== 'pv' ? '<button type="button" class="secondary" data-quick="pv">أجّل</button>' : '') +
        '<button type="button" class="secondary" id="bgClear">إلغاء</button>'
      : '';
    drawSheet();
  }
  // «حوّل لـ…»: every bag (even an empty one), the one they are in now greyed; a tap picks, the button under moves
  function drawSheet() {
    const sh = $('bgSheet');
    if (!sh) return;
    // on the page itself, not inside the bags card: the card's opening animation made the sheet open at the very bottom of the
    // list, off the screen (owner 11-15: «بيعمل ضباب على الشاشة … وما بيخيرنيش»)
    if (sh.parentElement !== document.body) document.body.appendChild(sh);
    if (!sheetTo && !sh.dataset.open) { sh.classList.add('hidden'); sh.innerHTML = ''; return; }
    const L = bagView().list, count = (id) => (L.find((x) => x.id === id) || { n: 0 }).n;
    const pick = (data.bags.all.find((x) => x.id === sheetTo) || {}).name;
    sh.classList.remove('hidden');
    sh.innerHTML = `<div class="bg-sheet-in" role="dialog" aria-label="حوّل لحقيبة تانية"><h3>${esc(`حوّل ${picked.size} صنف لـ…`)}</h3>` +
      data.bags.all.map((x) => x.id === bagSel
        ? `<div class="bg-dest cur"><bdi class="notr">${esc(x.name)}</bdi> <small>هنا دلوقتي</small></div>`
        : `<button type="button" class="bg-dest${sheetTo === x.id ? ' pick' : ''}" data-to="${esc(x.id)}"><bdi class="notr">${esc(x.name)}</bdi> <small>${count(x.id)}</small></button>`).join('') +
      `<div class="bg-sheet-btns">${sheetTo ? `<button type="button" id="bgGo"><span>حوّل لـ</span> <bdi class="notr">${esc(pick)}</bdi></button>` : ''}<button type="button" class="secondary" id="bgBack">رجوع</button></div></div>`;
  }
  // his open moves; a move PharmaFly already shows is closed here
  async function loadMoves() {
    if (!db()) return;
    try {
      const { data: rows, error } = await db().from('ar_bag_moves').select('id,item_id,item_name,from_bag,to_bag,item,status,created_at').eq('status', 'pending').order('created_at');
      if (error) { movesErr = 'التحويلات مش متاحة دلوقتي: ' + (error.message || error); return; }
      moves = rows || []; movesErr = '';
      const done = applyMoves(data && data.bags, moves).done;
      if (done.length) {
        await db().from('ar_bag_moves').update({ status: 'done', done_at: new Date().toISOString(), updated_at: new Date().toISOString() }).in('id', done);
        moves = moves.filter((m) => !done.includes(m.id));
      }
    } catch (e) { movesErr = 'التحويلات مش متاحة دلوقتي: ' + ((e && e.message) || e); }
  }
  // «🗂 مكررات تتشال من نواقص فارمافلاي»: the cards he answered «نفس الصنف», until the copy shows them out of the shortages
  function dupsList() {
    const same = dups.filter((d) => d.decision === 'same');
    if (!same.length) return '';
    const bagName = (id) => ((data && data.bags && data.bags.all) || []).find((b) => b.id === String(id || '')) || null;
    return `<details class="bg-dups" open><summary>${esc(`🗂 مكررات تتشال من نواقص فارمافلاي (${same.length})`)}</summary>` +
      same.map((d) => {
        const inner = `<strong class="notr" dir="auto">${esc(d.item_name || '#' + d.item_id)}</strong>` +
          (bagName(d.bag) ? ` <small>(<bdi class="notr">${esc(bagName(d.bag).name)}</bdi>)</small>` : '') +
          `<div><span>نفس:</span> <bdi class="notr" dir="auto">${esc(d.other_name || '#' + d.other_id)}</bdi> · <span class="bg-pend">⏳ لسه في فارمافلاي</span> ` +
          `<button type="button" class="small secondary" data-dup-undo="${esc(d.id)}">تراجع</button></div>`;
        return `<div class="bg-dups-row">${root.AskerItemMedia ? root.AskerItemMedia.row(d.item_id, d.item_name, d.item_name, inner) : inner}</div>`;
      }).join('') + '</details>';
  }
  // his answers; a «نفس الصنف» card the laptop's copy no longer shows short anywhere is done (he took it out in PharmaFly)
  async function loadDups() {
    if (!db()) return;
    try {
      const { data: rows, error } = await db().from('ar_item_dups').select('id,item_id,item_name,other_id,other_name,bag,decision,status').eq('status', 'open').order('created_at');
      dups = error ? [] : rows || [];
      const shortNow = new Set();
      for (const b of (data && data.bags && data.bags.list) || []) for (const i of b.items) shortNow.add(String(i.id));
      const gone = data && data.bags ? dups.filter((d) => d.decision === 'same' && !shortNow.has(String(d.item_id))).map((d) => d.id) : [];
      if (gone.length) {
        await db().from('ar_item_dups').update({ status: 'done', done_at: new Date().toISOString(), updated_at: new Date().toISOString() }).in('id', gone);
        dups = dups.filter((d) => !gone.includes(d.id));
      }
    } catch (e) { dups = []; }
  }
  // «✔ نفس الصنف» / «✖ صنف تاني» on a card's warning; «نفس الصنف» also takes it out of the purchase order
  async function answerDup(itemId, decision) {
    let item = null, bag = '';
    for (const b of bagView().list) { const i = b.items.find((x) => String(x.id) === String(itemId)); if (i) { item = i; bag = b.id; break; } }
    if (!item || !item.dup) return;
    bagMsg = ''; poOk = ''; lastMoved = null;
    const row = { item_id: Number(item.id), item_name: String(item.name || '').slice(0, 200), other_id: Number(item.dup.id), other_name: String(item.dup.name || '').slice(0, 200), bag: /^(pv|gs|\d{1,12})$/.test(bag) ? bag : null, decision, status: 'open' };
    const r = await db().from('ar_item_dups').insert(row).select('id');
    if (r.error) { bagMsg = 'القرار ما اتسجلش: ' + (r.error.message || r.error); drawBags(); return; }
    dupOk = { id: ((r.data || [])[0] || {}).id, name: row.item_name, decision, po: [] };
    if (decision === 'same') {
      const inPo = po.filter((p) => String(p.item_id) === String(itemId)).map((p) => p.id);
      if (inPo.length) {
        const c = await db().from('ar_po_items').update({ status: 'cancelled', updated_at: new Date().toISOString() }).in('id', inPo);
        if (c.error) bagMsg = 'ما اتشالوش من أمر الشرا: ' + (c.error.message || c.error); else dupOk.po = inPo;   // «تراجع» puts these back in the order
      }
    }
    picked.delete(String(itemId));
    await loadDups(); await loadPo(); drawBags();
  }
  async function undoDup(id) {
    bagMsg = '';
    if (id) {
      const r = await db().from('ar_item_dups').update({ status: 'cancelled', updated_at: new Date().toISOString() }).in('id', [Number(id) || id]);
      if (r.error) { bagMsg = 'ما اترجّعش: ' + (r.error.message || r.error); drawBags(); return; }
    }
    const back = (dupOk && dupOk.po) || [];
    dupOk = null;
    // the order's lines it took out come back; one that has another open line by now is left (one open line per item)
    if (back.length) {
      const r = await db().from('ar_po_items').update({ status: 'open', updated_at: new Date().toISOString() }).in('id', back);
      if (r.error && !isClash(r.error)) bagMsg = 'ما رجعش لأمر الشرا: ' + (r.error.message || r.error);
      await loadPo();
    }
    await loadDups(); drawBags();
  }
  const isClash = (e) => e.code === '23505' || /duplicate key|_one_open/i.test(String(e.message || ''));
  // one tap at a time on the bags: the buttons stay on the screen until the server answers, and a second tap sent the same thing again
  let bagBusy = false;
  const once = (fn) => async (...a) => { if (bagBusy) return; bagBusy = true; try { return await fn(...a); } finally { bagBusy = false; } };
  // his purchase order: the open lines
  async function loadPo() {
    if (!db()) return;
    try {
      const { data: rows, error } = await db().from('ar_po_items').select('id,item_id,item_name,qty,status').eq('status', 'open').order('created_at');
      po = error ? [] : rows || [];
    } catch (e) { po = []; }
    // what the invoices closed (no migration yet / any error = nothing to show)
    try {
      const since = new Date(Date.now() - 3 * 864e5).toISOString();
      const r = await db().from('ar_po_items').select('id,item_id,item_name,qty,received_qty,inv_code,vendor,received_at').eq('status', 'received').gte('received_at', since).order('received_at', { ascending: false }).limit(100);
      poDone = r.error ? [] : r.data || [];
    } catch (e) { poDone = []; }
  }
  // «✅ وصل من أمر الشرا»: one line per item an invoice closed: what came (and of how many he ordered, when less), the invoice, the supplier
  function poDoneBox() {
    if (!poDone.length) return '';
    const n = (v) => String(Math.round((Number(v) || 0) * 100) / 100);
    const rows = poDone.map((p) => {
      const q = Number(p.qty) || 0, r = Number(p.received_qty) || 0;
      const less = q > 0 && r < q - 0.001;
      const inner = `<bdi class="notr" dir="auto">${esc(p.item_name || p.item_id)}</bdi> <b>${esc(less ? `وصل ${n(r)} من ${n(q)}` : `وصل ${n(r)}`)}</b> <span>الفاتورة:</span> <bdi class="notr">${esc(p.inv_code || '')}</bdi> <bdi class="notr">${esc(p.vendor || '')}</bdi>`;
      return `<li>${root.AskerItemMedia ? root.AskerItemMedia.row(p.item_id, p.item_name, p.item_name, inner) : inner}</li>`;
    }).join('');
    return `<details class="bg-po-done"><summary>${esc(`✅ وصل من أمر الشرا (آخر 3 أيام): ${poDone.length} صنف`)}</summary><ul>${rows}</ul></details>`;
  }
  async function openBags() { await load(false); await loadMoves(); await loadPo(); await loadDups(); drawBags(); }
  // «🛒 أمر شراء»: the ticked items not in the order yet go in, each with what PharmaFly says is needed (at least 1)
  async function addPo() {
    const L = bagView().list, b = L.find((x) => x.id === bagSel);
    if (!b) return;
    const real = new Map();
    for (const bb of data.bags.list) for (const i of bb.items) real.set(String(i.id), bb.id);
    const rows = b.items.filter((i) => picked.has(String(i.id)) && !po.some((p) => String(p.item_id) === String(i.id))).map((i) => ({
      item_id: Number(i.id), item_name: String(i.name || '').slice(0, 200), bag: real.get(String(i.id)) || bagSel, qty: Math.max(1, Math.ceil(num(i.need) - 1e-9)), status: 'open',
      item: { have: num(i.have), sold30: num(i.sold30), min: num(i.min), need: num(i.need), last_buy: i.last_buy || null },
    }));
    bagMsg = ''; poOk = ''; lastMoved = null;
    if (rows.length) {
      let r = await db().from('ar_po_items').insert(rows).select('id');
      // one open line per item (ar_po_items_one_open): the laptop's automatic order may have put some of the ticked items in after this page was read, and one clash fails the
      // whole insert. Read the order again and add only the rest: an item that is already in the order is where he wanted it (owner 2026-11-17: «الأصناف ما بتروحش أمر الشرا»)
      if (r.error && isClash(r.error)) {
        await loadPo();
        const rest = rows.filter((x) => !po.some((p) => String(p.item_id) === String(x.item_id)));
        r = rest.length ? await db().from('ar_po_items').insert(rest).select('id') : { error: null };
      }
      if (r.error) bagMsg = 'أمر الشرا ما اتسجلش: ' + (r.error.message || r.error);
      else poOk = `✅ اتضاف ${rows.length} صنف لأمر الشرا`;
    }
    picked.clear();
    await loadPo(); drawBags();
  }
  async function dropPo() {
    const ids = po.filter((p) => picked.has(String(p.item_id))).map((p) => p.id);
    bagMsg = ''; poOk = ''; lastMoved = null;
    if (ids.length) {
      const r = await db().from('ar_po_items').update({ status: 'cancelled', updated_at: new Date().toISOString() }).in('id', ids);
      if (r.error) bagMsg = 'ما اتشالوش من أمر الشرا: ' + (r.error.message || r.error);
      else poOk = `✅ اتشال ${ids.length} صنف من أمر الشرا`;
    }
    picked.clear();
    await loadPo(); drawBags();
  }
  // move the ticked items: an item already moved has that move closed first; back to where PharmaFly has it = nothing to record
  async function doMove(to) {
    const L = bagView().list, b = L.find((x) => x.id === bagSel);
    if (!b || !to) return;
    const real = new Map();
    for (const bb of data.bags.list) for (const i of bb.items) real.set(String(i.id), bb.id);
    const chosen = b.items.filter((i) => picked.has(String(i.id)));
    const close = chosen.filter((i) => i.move).map((i) => i.move);
    const rows = chosen.map((i) => ({ i, from: real.get(String(i.id)) || i.from || bagSel })).filter((x) => x.from !== to).map(({ i, from }) => ({
      item_id: Number(i.id), item_name: String(i.name || '').slice(0, 200), from_bag: from, to_bag: to, status: 'pending',
      item: { have: num(i.have), sold30: num(i.sold30), min: num(i.min), need: num(i.need), last_buy: i.last_buy || null, days: num(i.days) },
    }));
    bagMsg = '';
    try {
      if (close.length) {
        const r = await db().from('ar_bag_moves').update({ status: 'cancelled', updated_at: new Date().toISOString() }).in('id', close);
        if (r.error) throw r.error;
      }
      let ids = [];
      if (rows.length) {
        const r = await db().from('ar_bag_moves').insert(rows).select('id');
        if (r.error) throw r.error;
        ids = (r.data || []).map((x) => x.id);
      }
      lastMoved = { n: chosen.length, ids, closed: close, name: (data.bags.all.find((x) => x.id === to) || { name: to }).name };
    } catch (e) { bagMsg = 'التحويل ما اتسجلش: ' + ((e && e.message) || e); }
    picked.clear(); sheetTo = ''; delete $('bgSheet').dataset.open;
    await loadMoves(); drawBags();
  }
  async function undoMove() {
    if (!lastMoved) return;
    const { ids, closed } = lastMoved, at = new Date().toISOString();
    bagMsg = '';
    let r = ids.length ? await db().from('ar_bag_moves').update({ status: 'cancelled', updated_at: at }).in('id', ids) : {};
    // the move it replaced comes back: the item returns to the bag it was in, not to PharmaFly's
    if (!r.error && closed.length) r = await db().from('ar_bag_moves').update({ status: 'pending', updated_at: at }).in('id', closed);
    if (r.error) bagMsg = 'ما اترجّعش: ' + (r.error.message || r.error); else lastMoved = null;
    await loadMoves(); drawBags();
  }
  function drawAll() {
    drawExpiry();
    drawCustomers();
    drawBags();
    root.AskerNotify?.refresh?.();
  }
  function bind() {
    $('alViews')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-al-view]');
      if (!b) return;
      view = b.dataset.alView;
      drawExpiry();
    });
    // «شهر الإكسباير»: a month's button, the statement box, its copy (the returns' view has its own clicks on the same box)
    $('alExpiry')?.addEventListener('click', async (e) => {
      if (view !== 'expired') return;
      const t = e.target, m = t.closest('[data-al-month]');
      if (m) { monthSel = m.dataset.alMonth; stmtOpen = ''; prepErr = ''; drawExpiry(); return; }
      const done = t.closest('[data-al-done]'), undo = t.closest('[data-al-undo]');
      if (done || undo) { e.preventDefault(); markPrepared(done ? done.dataset.alDone : undo.dataset.alUndo, !!done); return; }
      if (t.closest('[data-al-stmt]')) { stmtOpen = stmtOpen === monthSel ? '' : monthSel; drawExpiry(); return; }
      if (t.closest('[data-al-copy]')) {
        const ta = $('alExpiry').querySelector('[data-al-text]');
        try { await navigator.clipboard.writeText(ta ? ta.value : ''); t.closest('[data-al-copy]').textContent = '✓ اتنسخ'; } catch (err) { ta?.select(); }
      }
    });
    const panel = $('bagsPanel');
    panel?.addEventListener('click', (e) => {
      const t = e.target;
      const chip = t.closest('[data-bag]'), sort = t.closest('[data-sort]');
      if (chip) {
        const id = chip.dataset.bag;
        bagSel = bagSel === id ? '' : id; picked.clear(); lastMoved = null; poOk = ''; drawBags();
        if (bagSel) $('bgList')?.querySelector(`.bg-bag.open`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        return;
      }
      if (sort) { const k = sort.dataset.sort === 'sold30' ? 'sold30' : 'have'; if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = SORT_FIRST[k]; } drawBags(); return; }
      if (t.closest('#bgMoveBtn')) { sheetTo = ''; $('bgSheet').dataset.open = '1'; drawSheet(); return; }
      if (t.closest('#bgClear')) { picked.clear(); drawBags(); return; }
    });
    // the sheet lives on the page (see drawSheet): its own clicks; a tap on the dark part closes it
    $('bgSheet')?.addEventListener('click', (e) => {
      const t = e.target, dest = t.closest('[data-to]');
      if (dest) { sheetTo = dest.dataset.to; drawSheet(); return; }
      if (t.closest('#bgGo')) { once(doMove)(sheetTo); return; }
      if (t.closest('#bgBack') || t === $('bgSheet')) { sheetTo = ''; delete $('bgSheet').dataset.open; drawSheet(); }
    });
    panel?.addEventListener('click', (e) => {
      const t = e.target;
      const quick = t.closest('[data-quick]');
      if (quick) { once(doMove)(quick.dataset.quick); return; }
      if (t.closest('#bgPoBtn')) { once(addPo)(); return; }
      if (t.closest('#bgPoDrop')) { once(dropPo)(); return; }
      if (t.closest('[data-open-drafts]')) { root.AskerApp?.showTab?.('drafts'); return; }
      if (t.closest('[data-show-po]')) { showPo = !showPo; picked.clear(); drawBags(); return; }
      const same = t.closest('[data-dup-same]'), diff = t.closest('[data-dup-diff]'), undo = t.closest('[data-dup-undo]');
      if (same || diff || undo) e.preventDefault(); // the buttons sit inside the item's label: never tick it
      if (same) { once(answerDup)(same.dataset.dupSame, 'same'); return; }
      if (diff) { once(answerDup)(diff.dataset.dupDiff, 'different'); return; }
      if (undo) { once(undoDup)(undo.dataset.dupUndo); return; }
      if (t.closest('[data-undo]')) { once(undoMove)(); }
    });
    panel?.addEventListener('change', (e) => {
      const box = e.target.closest('[data-pick]');
      if (box) { if (box.checked) picked.add(box.dataset.pick); else picked.delete(box.dataset.pick); drawBags(); return; }
      if (e.target.id === 'bgAllBox') {
        const b = visibleBags().find((x) => x.id === bagSel);
        picked.clear();
        if (e.target.checked && b) for (const i of b.items) picked.add(String(i.id));
        drawBags();
      }
    });
  }
  // open a view from the home card or a notification: «bag:<id>» = that bag in «الحقائب», else a view of «الصلاحيات»
  function show(v) {
    if (v && /^bag:/.test(v)) { bagSel = v.slice(4); picked.clear(); drawBags(); return; }
    if (v) view = v;
    drawExpiry();
  }
  // what others marked «تم التحضير» shows up while the month is open (ar/notify.js asks once a minute)
  const refreshPrepared = () => { if (view === 'expired' && $('alExpiry') && $('alExpiry').offsetParent) loadPrepared(); };
  root.AskerAlerts = { open: () => load(false), load, show, bags: openBags, data: () => data, todo: () => todo(data), refreshPrepared };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})(typeof window === 'undefined' ? globalThis : window);
