/* «🔁 مراجعة البدائل» (owner only, 2026-12-15): the groups of substitutes that the system is not sure of, one group at a time, with a yes or a no for every suggested item.
   The data is the table the search card's «🔁 بدائل» already reads (ar_store_generic, held by ar/home.js): one line per item = its form + active ingredients with their strengths + gkey
   (the same gkey = substitutes of each other); a line with confident=false is a suggestion («مقترح»). A group needs his look when it has a suggested member AND a member in stock AND a member
   with no stock (the in-stock one is what the cashier offers for the missing one, so a wrong suggestion there reaches a customer). The queue is built live in the page, biggest sales first
   (the last 12 months of the members with no stock, ar_item_sales_monthly). Nothing new on the server: he already reads and writes ar_store_generic (his own policy).
   ✓ صح = confident=true for that item; ✕ مش نفس الصنف = the item's line is deleted (it is not that ingredient / strength / form); ✓ كلهم صح = every suggested member at once;
   بعدين = skip this group for this visit only (not saved). The note «فيه N مجموعة بدائل محتاجة مراجعتك» is under the search, next to «الملغى»; the panel opens from it (tab «subsreview»), and from «المخزون ← البدائل» (2026-12-29).
   Note: the form code «eye» covers both drops and ointment, so the card shows the names plainly and he decides. */
(function (root) {
  'use strict';

  // ---------- every fixed text (the English lines are in ar/i18n-en.js, checked in tests/subs-review.cjs) ----------
  const T = {
    title: '🔁 مراجعة البدائل',
    back: '‹ رجوع',
    intro: 'السيستم رشّح الأصناف دي كبدايل لبعض ومش متأكد منها. قول على كل صنف: صح ولا مش نفس الصنف.',
    note: '🔁 فيه {0} مجموعة بدائل محتاجة مراجعتك · راجعها',
    pos: 'مجموعة {0} من {1}',
    left: 'فاضل {0} مجموعة',
    skipped: 'أجّلت {0}',
    why: 'السيستم شايفهم نفس المادة والتركيز والشكل:',
    inStock: 'في رصيدك',
    noStock: 'ملوش رصيد',
    sure: 'مؤكد',
    guess: 'مقترح',
    yes: '✓ صح',
    no: '✕ مش نفس الصنف',
    all: '✓ كلهم صح',
    later: 'بعدين',
    empty: 'مفيش مجموعات محتاجة مراجعتك دلوقتي.',
    onlySkipped: 'باقي {0} مجموعة أجّلتها.',
    again: 'راجعها دلوقتي',
    loading: 'بحمّل الأصناف والرصيد…',
    notReady: 'الأصناف أو الرصيد لسه ماتحمّلوش. افتح الصفحة تاني بعد شوية.',
    noRows: 'قايمة المواد الفعالة لسه ما اتحمّلتش. افتح الصفحة تاني بعد شوية.',
    saving: 'بيحفظ…',
    fail: 'ما اتحفظش: {0}',
    nothing: 'مفيش حاجة اتغيّرت: الصنف مش موجود أو مفيش صلاحية.',
    noName: 'صنف رقم {0}',
  };
  // the form codes of the ingredient file (Store\generic\INGREDIENT.md) in words; a code that is not here shows as it is
  const FORM_AR = {
    tab: 'قرص', tab_mr: 'قرص ممتد المفعول', cap: 'كبسولة', eff: 'فوار', sach: 'أكياس', syrup: 'شراب', susp: 'معلق', oral_drops: 'نقط فم', eye: 'نقط أو مرهم عين', ear: 'نقط ودن',
    nasal: 'للأنف', cream: 'كريم', oint: 'مرهم', gel: 'جل', lotion: 'لوشن', spray_skin: 'سبراي للجلد', inhaler: 'بخاخ صدر', inj: 'حقن', supp: 'لبوس', vaginal: 'مهبلي', patch: 'لزقة', mouth: 'للفم', other: '',
  };
  // every word of the page the dictionary has to know (the form words are texts of their own)
  const WORDS = Object.values(T).concat(Object.values(FORM_AR).filter(Boolean));
  const TABLE = 'ar_store_generic';

  // ---------- pure helpers (tests/subs-review.cjs) ----------
  const num = (x) => { const n = Number(x); return Number.isFinite(n) ? n : null; };
  const tpl = (s, ...a) => String(s).replace(/\{(\d+)\}/g, (_, i) => (a[+i] == null ? '' : a[+i]));
  // the same text as the table's own key: lower(form) || '|' || lower(btrim(regexp_replace(ingredients, '\s+', ' ', 'g'))); null when one part is missing (as in SQL)
  const gkeyOf = (form, ingredients) => (form == null || ingredients == null ? null : String(form).toLowerCase() + '|' + String(ingredients).replace(/\s+/g, ' ').trim().toLowerCase());
  const formLabel = (code) => (Object.prototype.hasOwnProperty.call(FORM_AR, code) ? FORM_AR[code] : String(code == null ? '' : code));
  // the lines → the groups, in the order the first line of each was met: { gkey, ing, form, members: [{ id (as the table has it), key (text), sure }] }
  function groupsOf(rows) {
    const by = new Map();
    for (const r of rows || []) {
      if (!r || r.item_id == null) continue;
      const k = r.gkey || gkeyOf(r.form, r.ingredients);
      if (!k) continue;
      if (!by.has(k)) by.set(k, { gkey: k, ing: String(r.ingredients || ''), form: String(r.form || ''), members: [] });
      by.get(k).members.push({ id: r.item_id, key: String(r.item_id), sure: !!r.confident });
    }
    return [...by.values()];
  }
  // what the pharmacy holds of an item: packs + units, from the stock rows (ar_stock) → Map(item key → quantity)
  function stockMap(stockRows) {
    const m = new Map();
    for (const r of stockRows || []) if (r && r.item_id != null) m.set(String(r.item_id), (num(r.packs) || 0) + (num(r.units) || 0));
    return m;
  }
  const hasStock = (map) => (key) => (map.get(String(key)) || 0) > 0;
  // a group needs his look: at least one suggested member, one in stock and one with no stock. inStock(key) → true / false
  const needsReview = (g, inStock) => !!g && g.members.some((m) => !m.sure) && g.members.some((m) => inStock(m.key)) && g.members.some((m) => !inStock(m.key));
  const queueOf = (rows, inStock) => groupsOf(rows).filter((g) => needsReview(g, inStock));
  const monthKey = (now, back) => { const d = new Date(now.getFullYear(), now.getMonth() + back, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  // packs sold minus packs returned in the last 12 months (this month and the 11 before), from the item's months {"2026-11": [sold, returned, value, invoices], …}; null = no months to read.
  // Only the packs are used: no money anywhere on this page
  function salesNet12(months, now) {
    if (!months || typeof months !== 'object') return null;
    const from = monthKey(now || new Date(), -11), to = monthKey(now || new Date(), 0);
    let n = 0;
    for (const [k, v] of Object.entries(months)) if (k >= from && k <= to && Array.isArray(v)) n += (num(v[0]) || 0) - (num(v[1]) || 0);
    return n;
  }
  // how much the members with no stock sold (netOf(key) → packs or undefined/null when unknown); null when none of them has a number
  function groupScore(g, inStock, netOf) {
    const v = g.members.filter((m) => !inStock(m.key)).map((m) => netOf(m.key)).filter((x) => x != null);
    return v.length ? Math.max(0, v.reduce((a, b) => a + b, 0)) : null;
  }
  // the biggest sales first; the ones with no sales (or no numbers at all) after them, by name
  function orderQueue(groups, inStock, netOf) {
    const withScore = groups.map((g) => ({ g, score: groupScore(g, inStock, netOf) || 0 }));
    withScore.sort((a, b) => b.score - a.score || a.g.ing.localeCompare(b.g.ing, 'en') || a.g.gkey.localeCompare(b.g.gkey, 'en'));
    return withScore.map((x) => x.g);
  }
  // the suggested ones first (they wait for him), then the rest; in a class the ones with no stock first, then by the name nameOf(key)
  function memberOrder(g, inStock, nameOf) {
    return g.members.slice().sort((a, b) => (a.sure - b.sure) || (inStock(a.key) - inStock(b.key)) || String(nameOf(a.key)).localeCompare(String(nameOf(b.key)), 'ar') || a.key.localeCompare(b.key, 'en', { numeric: true }));
  }
  // his decision on the lines held: 'confirm' = confident true for those items, 'remove' = their lines gone. A new list; the old one is not touched
  function applyDecision(rows, kind, ids) {
    const set = new Set((ids || []).map(String));
    if (kind === 'confirm') return (rows || []).map((r) => (set.has(String(r.item_id)) ? Object.assign({}, r, { confident: true }) : r));
    if (kind === 'remove') return (rows || []).filter((r) => !set.has(String(r.item_id)));
    return rows;
  }

  const api = { T, WORDS, FORM_AR, TABLE, tpl, gkeyOf, formLabel, groupsOf, stockMap, hasStock, needsReview, queueOf, monthKey, salesNet12, groupScore, orderQueue, memberOrder, applyDecision };
  root.AskerSubsReviewLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const db = () => root.AskerApp && root.AskerApp.client;
  const home = () => root.AskerHome;
  // the owner only (a staff member never has this: the tab itself is refused for him in ar/staff.js, and the server's own policy)
  const isOwner = () => !(root.AskerStaff && root.AskerStaff.isStaff && root.AskerStaff.isStaff());
  const stockRows = () => (root.AskerStock && root.AskerStock.rows ? root.AskerStock.rows() : []) || [];
  const review = () => (home() && home().review ? home().review() : null);

  // the stock of the pharmacy, as a Map, rebuilt only when the rows are a new list
  let stockOf = { rows: null, map: new Map() };
  function inStockFn() {
    const rows = stockRows();
    if (stockOf.rows !== rows) stockOf = { rows, map: stockMap(rows) };
    return hasStock(stockOf.map);
  }
  // ---- the note under the search (ar/home.js calls note() after every drawing of the search) ----
  let counted = { rows: null, stock: null, n: 0 };
  function pendingCount() {
    const d = review(), sr = stockRows();
    if (!d || !d.rows || !d.rows.length || !sr.length) return 0;
    if (counted.rows === d.rows && counted.stock === sr) return counted.n;
    counted = { rows: d.rows, stock: sr, n: queueOf(d.rows, inStockFn()).length };
    return counted.n;
  }
  function note() {
    const el = $('hsSubsRev');
    if (!el) return;
    const n = isOwner() ? pendingCount() : 0;
    if (String(n) === el.dataset.n) return;
    el.dataset.n = String(n);
    el.classList.toggle('hidden', !n);
    el.textContent = n ? tpl(T.note, n) : '';
  }

  // ---- the monthly sales of the members with no stock: kept in memory for the visits of this page ----
  const SALES_FRESH_MS = 30 * 60 * 1000;
  let sales = new Map(), salesAt = 0; // item key → packs net in the last 12 months
  const ask = (fn) => (root.AskerCache && root.AskerCache.limited ? root.AskerCache.limited(fn, 20000) : fn());
  async function readSales(ids) {
    if (Date.now() - salesAt > SALES_FRESH_MS) { sales = new Map(); salesAt = Date.now(); }
    const todo = ids.filter((id) => !sales.has(String(id)));
    const chunks = [];
    for (let i = 0; i < todo.length; i += 150) chunks.push(todo.slice(i, i + 150));
    const now = new Date();
    let next = 0;
    const worker = async () => {
      while (next < chunks.length) {
        const part = chunks[next++];
        try {
          const { data, error } = await ask(() => db().from('ar_item_sales_monthly').select('item_id,months').in('item_id', part));
          if (error) continue; // unreadable: these items have no number, their groups go last
          const seen = new Set();
          for (const r of data || []) { const v = salesNet12(r.months, now); if (v != null) sales.set(String(r.item_id), v); seen.add(String(r.item_id)); }
          for (const id of part) if (!seen.has(String(id))) sales.set(String(id), 0); // no row = no sale at all
        } catch (e) { /* the same: no number */ }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  }

  // ---- the visit ----
  let from = 'stock'; // where «‹ رجوع» goes: the search when the note under it opened the page, «المخزون» when its small tab «البدائل» did (2026-12-29)
  let opened = false, visits = 0;
  const fresh = () => ({ gen: ++visits, order: [], skipped: new Set(), ready: false, msg: '', msgKind: '', busy: false, err: '' }); // gen: a read that belongs to an older visit is dropped
  let S = fresh();
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function prepare(gen) {
    try { if (root.AskerStock && root.AskerStock.ensure) await root.AskerStock.ensure(); } catch (e) { /* the rows below say it */ }
    let d = null;
    for (let i = 0; i < 80 && gen === S.gen; i++) {
      d = review();
      if (d && d.ready && stockRows().length) break;
      d = null;
      await sleep(700);
    }
    if (gen !== S.gen) return;
    if (!d) { S.msg = T.notReady; S.msgKind = 'bad'; return render(); }
    if (!d.rows.length) { S.msg = T.noRows; S.msgKind = 'bad'; return render(); }
    const inStock = inStockFn(), queue = queueOf(d.rows, inStock);
    const ids = [...new Set(queue.flatMap((g) => g.members.filter((m) => !inStock(m.key)).map((m) => m.id)))];
    if (ids.length) await readSales(ids);
    if (gen !== S.gen) return;
    S.order = orderQueue(queue, inStock, (k) => (sales.has(k) ? sales.get(k) : null)).map((g) => g.gkey);
    S.ready = true;
    S.msg = '';
    render();
  }
  function open() {
    if (!isOwner()) return;
    opened = true;
    S = fresh();
    S.msg = T.loading;
    render();
    prepare(S.gen).catch((e) => { S.msg = tpl(T.fail, (e && e.message) || e); S.msgKind = 'bad'; render(); });
  }
  function close() { opened = false; from = 'stock'; S = fresh(); }

  // ---- drawing ----
  const itemName = (d, m) => {
    const it = d.item ? d.item(m.id) : null;
    const ar = it && String(it.ar || '').trim(), en = it && String(it.en || '').trim();
    return { main: ar || en || tpl(T.noName, m.key), en: ar && en ? en : '' };
  };
  function memberHtml(d, m, inStock) {
    const nm = itemName(d, m), media = root.AskerItemMedia;
    const pic = media && media.thumb ? media.thumb(m.id, nm.en || nm.main, nm.main) : '<span class="im-th im-none"></span>';
    const act = m.sure ? '' : `<div class="sr-btns"><button type="button" class="sr-btn yes" data-sr="ok" data-id="${esc(m.key)}">${T.yes}</button><button type="button" class="sr-btn no" data-sr="no" data-id="${esc(m.key)}">${T.no}</button></div>`;
    return `<div class="sr-m${m.sure ? '' : ' sug'}" data-id="${esc(m.key)}">${pic}<div class="sr-mb">` +
      `<div class="sr-nm" translate="no">${esc(nm.main)}</div>${nm.en ? `<div class="sr-en" dir="ltr" translate="no">${esc(nm.en)}</div>` : ''}` +
      `<div class="sr-tags"><span class="tag ${inStock(m.key) ? 'good' : 'bad'}">${inStock(m.key) ? T.inStock : T.noStock}</span><span class="tag ${m.sure ? 'none' : 'warn'}">${m.sure ? T.sure : T.guess}</span></div>${act}</div></div>`;
  }
  function render() {
    const box = $('srMain');
    if (!box || !opened) return;
    if (S.msg) { box.innerHTML = `<p class="status${S.msgKind ? ' ' + S.msgKind : ''}">${esc(S.msg)}</p>`; return; }
    const d = review();
    if (!d || !d.rows) return;
    const inStock = inStockFn(), by = new Map(groupsOf(d.rows).map((g) => [g.gkey, g]));
    const alive = S.order.filter((k) => by.has(k) && needsReview(by.get(k), inStock));
    const pending = alive.filter((k) => !S.skipped.has(k));
    if (!alive.length) { box.innerHTML = `<p class="status good">${T.empty}</p>`; return; }
    if (!pending.length) {
      box.innerHTML = `<p class="status">${esc(tpl(T.onlySkipped, alive.length))}</p><div class="sr-actions"><button type="button" class="sr-btn yes" data-sr="again">${T.again}</button></div>`;
      return;
    }
    const k = pending[0], g = by.get(k), mem = memberOrder(g, inStock, (key) => itemName(d, { id: key, key }).main);
    const sug = g.members.filter((m) => !m.sure);
    const prog = `<span class="sr-left">${esc(tpl(T.left, pending.length))}</span>` + (alive.length > pending.length ? `<span class="sr-sk">${esc(tpl(T.skipped, alive.length - pending.length))}</span>` : '');
    box.innerHTML = `<p class="hint">${T.intro}</p><div class="sr-prog">${prog}</div>` +
      `<div class="sr-group" data-gkey="${esc(k)}"><div class="sr-pos">${esc(tpl(T.pos, S.order.indexOf(k) + 1, S.order.length))}</div>` +
      `<p class="sr-why">${T.why} <b dir="ltr" translate="no">${esc(g.ing)}</b> · <span>${esc(formLabel(g.form))}</span></p>` +
      `<div class="sr-members">${mem.map((m) => memberHtml(d, m, inStock)).join('')}</div>` +
      `<div class="sr-actions"><button type="button" class="sr-btn yes" data-sr="all"${sug.length ? '' : ' hidden'}>${T.all}</button><button type="button" class="sr-btn later" data-sr="later">${T.later}</button></div>` +
      `<p class="status${S.err ? ' bad' : ''}" role="alert" id="srErr">${esc(S.err)}</p></div>`;
    if (S.busy) box.querySelectorAll('button[data-sr]').forEach((b) => { b.disabled = true; });
  }

  // ---- a decision: one write through the page's own client, then the lines held by ar/home.js follow ----
  async function decide(kind, ids) {
    if (S.busy || !ids.length) return;
    S.busy = true; S.err = '';
    render();
    const err = $('srErr');
    if (err) { err.className = 'status'; err.textContent = T.saving; }
    try {
      let q = db().from(TABLE);
      q = kind === 'confirm' ? q.update({ confident: true, updated_at: new Date().toISOString() }) : q.delete();
      q = ids.length === 1 ? q.eq('item_id', ids[0]) : q.in('item_id', ids);
      const { data, error } = await q.select('item_id');
      if (error) throw error;
      // a policy that refuses answers «no error, no row»: say it, never a silent yes
      if (Array.isArray(data) && !data.length) throw new Error(T.nothing);
      const done = Array.isArray(data) ? data.map((r) => r.item_id) : ids;
      const d = review();
      if (d && d.rows && home().setSubsRows) home().setSubsRows(applyDecision(d.rows, kind, done));
    } catch (e) {
      S.err = tpl(T.fail, (e && e.message) || e);
    }
    S.busy = false;
    render();
  }
  function onClick(e) {
    const b = e.target.closest ? e.target.closest('button[data-sr]') : null;
    if (!b || b.disabled) return;
    const what = b.dataset.sr;
    if (what === 'back') { const to = from; if (root.AskerApp && root.AskerApp.showTab) root.AskerApp.showTab(to); return; }
    if (what === 'again') { S.skipped.clear(); render(); return; }
    const gEl = b.closest('[data-gkey]'), gk = gEl ? gEl.dataset.gkey : '';
    if (what === 'later') { if (gk) S.skipped.add(gk); S.err = ''; render(); return; }
    const d = review(), g = d && d.rows ? groupsOf(d.rows).find((x) => x.gkey === gk) : null;
    if (!g) return;
    if (what === 'all') return decide('confirm', g.members.filter((m) => !m.sure).map((m) => m.id));
    const m = g.members.find((x) => x.key === b.dataset.id);
    if (!m) return;
    if (what === 'ok') return decide('confirm', [m.id]);
    if (what === 'no') return decide('remove', [m.id]);
  }
  const panel = $('subsReviewPanel');
  if (panel) panel.addEventListener('click', onClick);
  $('hsSubsRev')?.addEventListener('click', () => { from = 'home'; if (root.AskerApp && root.AskerApp.showTab) { root.AskerApp.showTab('subsreview'); root.scrollTo && root.scrollTo({ top: 0 }); } });
  // the lines held changed (the list arrived, or was read again), a name was fixed on the item sheet: the card follows
  root.addEventListener && root.addEventListener('asker-subs', () => { if (opened && S.ready && !S.busy) render(); });
  root.addEventListener && root.addEventListener('asker-item-name', () => { if (opened && S.ready && !S.busy) render(); });
  root.AskerSubsReview = { open, close, note };
})(typeof window === 'undefined' ? globalThis : window);
