/* «الحسابات ← العمليات» (owner 2026-11-15: «عايز آدم ينفذ كل العمليات … بالصوت … وبعد كده تتنفذ أوتوماتيك على اللاب»).
   What Adam recorded by voice after the owner's spoken yes, and where each one stands:
   - a customer's payment / a supplier's payment / a purchase order (ar_ops), a sale / a return (ar_temp_sales, the «البيع المؤقت»
     list), newest first (Adam's bag changes are in «الحقائب», table ar_bag_moves);
   - status: waiting (مستنية: the laptop enters it in PharmaFly later, on PharmaFly's own screens), done, failed, cancelled;
   - a waiting one can be cancelled here (the owner's own sign-in; the database refuses everything else).
   Migration 202611150400. Nothing here writes to PharmaFly. */
(function (root) {
  'use strict';

  // ---------- pure helpers (also used by tests/ops.cjs) ----------
  const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  function money(n) {
    const v = Math.abs(num(n)) < 0.005 ? 0 : num(n);
    const frac = Math.abs(v % 1) > 0.005;
    return v.toLocaleString('en-US', { minimumFractionDigits: frac ? 2 : 0, maximumFractionDigits: 2 });
  }
  const STATUS = { pending: 'مستنية', running: 'بتتنفذ', done: 'اتنفذت', failed: 'فشلت', cancelled: 'اتلغت', entered: 'اتنفذت' };
  const statusText = (s) => STATUS[s] || String(s || '');
  // one list from the two tables: [{key, table, id, at, status, text}] newest first
  function merge(ops, sales, itemOps) {
    const out = [];
    for (const o of ops || []) {
      const who = o.party_name || '#' + o.party_id, n = Array.isArray(o.items) ? o.items.length : 0;
      // a purchase order chosen item by item (owner 2026-11-15); bag changes live in ar_bag_moves («الحقائب»)
      const text = o.kind === 'purchase_order' ? `أمر شرا لـ ${who}: ${n} صنف`
        : `${o.kind === 'customer_payment' ? 'دفعة من عميل' : 'دفعة لمورد'}: ${who} · ${money(o.amount)} ج`;
      out.push({ key: 'op' + o.id, table: 'ar_ops', id: o.id, at: o.created_at, status: o.status, text });
    }
    for (const s of sales || []) {
      const n = Array.isArray(s.items) ? s.items.length : 0;
      out.push({
        key: 'sale' + s.no, table: 'ar_temp_sales', id: s.no, at: s.created_at, status: s.status,
        text: `${s.kind === 'return' ? 'مرتجع' : 'بيعة'} رقم ${s.no}: ${s.customer_name || 'نقدي'} · ${n} صنف · ${money(s.total)} ج`,
      });
    }
    // an operation chosen on an item from the search card (owner 2026-11-20, migration 202611202100): a barcode print waits until the laptop carries it out
    for (const o of itemOps || []) {
      out.push({ key: 'item' + o.id, table: 'ar_item_ops', id: o.id, at: o.created_at, status: o.status, text: `${{ short: 'ضيف للنواقص', unshort: 'شيل من النواقص', invqty: 'تصليح كمية في فاتورة شراء', invdisc: 'تصليح خصم في فاتورة شراء', invexp: 'تصليح صلاحية في فاتورة شراء', unreturn: 'شيل علامة مرتجع من فاتورة شراء', card: `تعديل كارت ${{ cust: 'عميل', vendor: 'مورد', item: 'صنف' }[(o.args || {}).who] || ''}`, climit: `حد آجل جديد (${num((o.args || {}).to) > 0 ? money((o.args || {}).to) + ' ج' : 'من غير حد'})` }[o.kind] || `طباعة ${num(o.qty)} ملصق باركود`}: ${o.item_name || '#' + o.item_id}` });
    }
    return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }
  // a customer's limit as the robot changes it (the climit rows of ar_item_ops, newest first; 2027-01-01): what it is now, and the change that did not end yet.
  // What the robot typed is on the customers' list only with a copy of the pharmacy taken after it: until the sync went through half an hour after it, it is the limit, unless the
  // card says one that is none of theirs (changed by hand since). The server counts the same way (ar_climit_now)
  function limitState(rows, card, synced) {
    const l = rows || [], t = Date.parse(synced || '') || 0, c = num(card), mine = l.filter((r) => r.status === 'done' && r.done_at && (r.result || {}).by !== 'hand' && Date.parse(r.done_at) > t - 18e5)
      .sort((a, b) => Date.parse(b.done_at) - Date.parse(a.done_at) || b.id - a.id), on = mine.some((r) => c === num(r.args.from) || c === num(r.args.to));
    return { now: on ? num(mine[0].args.to) : c, done: on ? mine[0] : null, open: l.find((r) => ['pending', 'running', 'failed'].includes(r.status)) || null };
  }
  // read whole: the card's limit, the changes, the last sync
  async function readLimit(client, id) {
    const [c, o, s] = await Promise.all([client.from('ar_customers').select('id,credit_limit').eq('id', id).limit(1),
      client.from('ar_item_ops').select('id,status,args,why,done_at,result').eq('kind', 'climit').eq('item_id', id).order('id', { ascending: false }).limit(8), client.from('ar_customers_sync_state').select('synced_at').eq('id', 1).limit(1)]);
    for (const r of [c, o, s]) if (r.error) throw r.error;
    const card = num(((c.data || [])[0] || {}).credit_limit);
    return { card, ...limitState(o.data, card, ((s.data || [])[0] || {}).synced_at) };
  }
  const api = { money, statusText, merge, STATUS, limitState, readLimit };
  root.AskerOpsLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the screen ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const db = () => root.AskerApp && root.AskerApp.client;
  let rows = [], loading = false;

  function clock(s) {
    const d = new Date(s);
    if (isNaN(d)) return '';
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function draw(msg) {
    const el = $('opRows'), st = $('opStatus');
    if (!el) return;
    st.textContent = msg || '';
    st.className = msg ? 'status bad' : 'status';
    if (!rows.length) { el.innerHTML = msg ? '' : '<p class="hint">مفيش عمليات لسه. قول لآدم «سجّل دفعة …» أو «سجّل بيعة …».</p>'; return; }
    el.innerHTML = rows.map((r) => `<div class="op-row" data-op-row="${esc(r.key)}"><div class="op-t"><b>${esc(r.text)}</b><small>${esc(clock(r.at))}</small></div>` +
      `<span class="op-s op-${esc(r.status)}">${esc(statusText(r.status))}</span>` +
      (r.status === 'pending' ? `<button type="button" class="secondary small" data-op-cancel="${esc(r.key)}">إلغاء</button>` : '') + '</div>').join('');
  }
  async function load() {
    if (loading || !db()) return;
    loading = true;
    try {
      const [o, s, io] = await Promise.all([
        db().from('ar_ops').select('id,kind,party_id,party_name,amount,items,status,created_at').order('created_at', { ascending: false }).limit(40),
        db().from('ar_temp_sales').select('no,kind,customer_name,items,total,status,created_at').not('adam_request', 'is', null).order('created_at', { ascending: false }).limit(40),
        db().from('ar_item_ops').select('id,kind,item_id,item_name,qty,args,status,created_at').order('created_at', { ascending: false }).limit(40),   // before the migration this one is simply empty
      ]);
      if (o.error) throw o.error;
      if (s.error) throw s.error;
      rows = merge(o.data, s.data, io.error ? [] : io.data).slice(0, 60);
      draw('');
    } catch (e) {
      rows = [];
      draw(/schema cache|does not exist|Could not find/i.test(String(e && (e.message || e))) ? 'العمليات لسه مش متاحة: محتاجة تفعيل على السيرفر الأول.' : 'مقدرتش أجيب العمليات: ' + (e && e.message));
    } finally { loading = false; }
  }
  async function cancel(key) {
    const r = rows.find((x) => x.key === key);
    if (!r || r.status !== 'pending') return;
    const patch = { status: 'cancelled', updated_at: new Date().toISOString() };
    const q = r.table === 'ar_ops' ? db().from('ar_ops').update(patch).eq('id', r.id).eq('status', 'pending') : r.table === 'ar_item_ops' ? db().from('ar_item_ops').update(patch).eq('id', r.id).eq('status', 'pending') : db().from('ar_temp_sales').update(patch).eq('no', r.id).eq('status', 'pending');
    const { error } = await q;
    if (error) { draw('مقدرتش ألغي: ' + error.message); return; }
    await load();
  }
  function bind() {
    $('opRows')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-op-cancel]');
      if (b) cancel(b.dataset.opCancel);
    });
    $('opRefresh')?.addEventListener('click', load);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();
  root.AskerOps = { open: load };
})(typeof window === 'undefined' ? globalThis : window);
