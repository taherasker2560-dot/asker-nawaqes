/* «رضا ردّ على طلبيتك» (owner 2026-12-03, «ا» on the mockup): the rep answers the order with a picture of his invoice. The laptop compares it with
   what was sent (Hub\orders\REP_REPLY.ps1 writes item.reply on the purchase-order line: ok / short / missing / unsure, and item.tried), and the
   next build puts a missing or short item in the next supplier's order. This card, at the top of «الطلبيات», shows it: what came, what went where,
   the one he has to say («هو ده، موجود» / «لا، ناقص»), and a button per supplier that now has something to receive. Nothing is sent by itself. */
(function (root) {
  'use strict';
  const D = typeof module !== 'undefined' ? require('./order-drafts.js') : root.AskerOrderDraftsLib;
  const label = (code) => D.LABELS[code] || D.COS_LABELS[code] || String(code || '');
  const num = (x) => String(Math.round((Number(x) || 0) * 100) / 100);

  // ---------- pure helpers (also used by tests/rep-reply.cjs) ----------
  // the lines a rep's paper answered in this pharmacy day (from 6:00). The next day is a new order: the laptop forgets who did not have it
  function answered(rows, now = new Date()) {
    const from = D.businessDayStart(now);
    return (rows || []).filter((r) => {
      const a = r && r.item && r.item.reply;
      return a && a.s && a.r && r.item.sent && new Date(a.at) >= from;
    });
  }
  // where a line is now: sent again, arrived, waiting in the next supplier's order, nobody left, or not built yet
  function whereNow(r, base) {
    const a = r.item.reply, sent = r.item.sent;
    if (sent.at !== a.sat) return { sent: label(sent.s) };
    if (r.status !== 'open') return { done: true };
    const moved = (i) => Number(i.item_id) === Number(r.item_id) && Array.isArray(i.bounced) && i.bounced.indexOf(a.s) >= 0;
    for (const s of (base && base.suppliers) || []) {
      const i = s.items.find(moved);
      if (i) return { to: s.id, label: s.label, discount: i.source === 'none' ? null : i.discount };
    }
    if (((base && base.noOffer) || []).some(moved)) return { none: true };
    return { wait: true };
  }
  // one group per supplier that answered, the newest first
  function groups(rows, base, now = new Date()) {
    const by = new Map();
    for (const r of answered(rows, now)) {
      const a = r.item.reply;
      if (!by.has(a.s)) by.set(a.s, { s: a.s, label: label(a.s), at: '', ok: [], gone: [], unsure: [] });
      const g = by.get(a.s);
      if (String(a.at) > g.at) g.at = String(a.at);
      const e = { id: r.id, itemId: Number(r.item_id), name: String(r.item_name || r.item_id), r: a.r, q: Number(a.q) || 0, got: Number(a.got) || 0, line: a.line || '', why: a.why || '' };
      if (a.r === 'ok') g.ok.push(e);
      else if (a.r === 'unsure') g.unsure.push(e);
      else g.gone.push({ ...e, where: whereNow(r, base) });
    }
    return [...by.values()].sort((x, y) => y.at.localeCompare(x.at));
  }
  // something for him to see or do: a question, or a moved line that has not been sent again
  const open = (g) => g.unsure.length > 0 || g.gone.some((x) => !x.where.sent && !x.where.done);
  // the suppliers that now have moved lines to receive: how many lines their order shows, and whether one was already sent to them today
  function targets(list, shown, ordered) {
    const out = new Map();
    for (const g of list) {
      for (const x of g.gone) {
        if (!x.where.to || out.has(x.where.to)) continue;
        const sup = ((shown && shown.suppliers) || []).find((s) => s.id === x.where.to);
        if (!sup || !sup.items.length) continue;
        out.set(sup.id, { id: sup.id, label: sup.label, count: sup.items.length, sentBefore: (ordered || []).some((o) => o.supplier === sup.label) });
      }
    }
    return [...out.values()];
  }
  // his own tap on a line the system was not sure of
  function decided(item, present) {
    const a = item.reply, next = { ...item, reply: { ...a, r: present ? 'ok' : 'missing', by: 'owner' } };
    next.tried = (item.tried || []).filter((c) => c !== a.s);
    delete next.left;
    if (present) next.reply.got = a.q;
    else { next.reply.got = 0; next.tried.push(a.s); next.left = a.q; }
    delete next.reply.line;
    delete next.reply.why;
    return next;
  }
  // why the system asks instead of moving (reply.why, orders\rep_reply.cjs)
  function whyText(x) {
    if (x.why === 'few') return 'فاتورته فيها أقل من نص طلبيتك، فما اتنقلش لوحده';
    if (x.why === 'unread') return 'في فاتورته سطور ما اتعرفتش، فما اتنقلش لوحده';
    if (x.why === 'pages') return 'الفاتورة أكتر من صفحة ولسه ما وصلتش كلها';
    return `مش متأكد إن سطر «${x.line}» في ورقته هو ده، فما نقلتوش`;
  }
  // what the one line of a finished group says: «sent elsewhere» only when every missing line really was
  function doneText(g) {
    if (!g.gone.length) return `${g.label} ردّ: الأصناف كلها موجودة ✓`;
    return g.gone.every((x) => x.where.sent) ? `${g.label} ردّ: الناقص اتبعت لغيره ✓` : `${g.label} ردّ: مفيش حاجة تانية تتبعت`;
  }
  const api = { answered, whereNow, groups, open, targets, decided, whyText, doneText };
  root.AskerRepReplyLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the card ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const db = () => root.AskerApp && root.AskerApp.client;
  let rows = [], fail = '', timer = null, tries = 0;

  const name = (x) => `<strong class="notr" dir="ltr">${esc(x.name)}</strong>`;
  function whereText(w) {
    if (w.sent) return `اتبعت لـ ${w.sent}`;
    if (w.done) return 'وصل';
    if (w.none) return 'مالوش مورد تاني: فاضل في الحقيبة';
    if (w.wait) return 'الطلبية بتتجهز، دقيقة';
    return w.discount == null ? `← ${w.label} · مالوش خصم معروف` : `← ${w.label} · خصم ${num(w.discount)}%`;
  }
  function goneHtml(x) {
    const why = x.r === 'short' ? `طلبت ${num(x.q)} · جه ${num(x.got)} بس` : `طلبت ${num(x.q)} · مش في الفاتورة`;
    return `<div class="rr-it">${name(x)}<span class="rr-why">${esc(why)}</span><span class="rr-to">${esc(whereText(x.where))}</span></div>`;
  }
  function unsureHtml(x) {
    return `<div class="rr-it">${name(x)}<span class="hint">${esc(whyText(x))}</span>` +
      `<div class="rr-btns"><button type="button" class="small" data-rr-yes="${esc(x.id)}">هو ده، موجود</button><button type="button" class="small secondary" data-rr-no="${esc(x.id)}">لا، ناقص</button></div></div>`;
  }
  function groupHtml(g) {
    if (!open(g)) return `<section class="rr-card"><p class="rr-done">📄 <span>${esc(doneText(g))}</span></p></section>`;
    const chips = [g.ok.length ? ['good', `${g.ok.length} موجود`] : null, g.gone.length ? ['warn', `${g.gone.length} ناقص`] : null, g.unsure.length ? ['', `${g.unsure.length} مش متأكد`] : null].filter(Boolean);
    return `<section class="rr-card" data-rr-sup="${esc(g.s)}"><h3>📄 <span>${esc(`${g.label} ردّ على طلبيتك`)}</span></h3>` +
      `<p class="hint">${esc(`الرد وصل ${D.age(g.at).text}`)}</p>` +
      `<div class="rep-chips">${chips.map(([t, w]) => `<span class="rep-chip ${t}">${esc(w)}</span>`).join('')}</div>` +
      g.gone.map(goneHtml).join('') + g.unsure.map(unsureHtml).join('') +
      (g.unsure.length > 1 ? `<div class="rr-it"><button type="button" class="secondary" data-rr-all="${esc(g.s)}">${esc(`الـ${g.unsure.length} كلهم ناقصين`)}</button></div>` : '') +
      (g.ok.length ? `<details class="rr-ok"><summary>${esc(`الموجودين (${g.ok.length})`)}</summary>${g.ok.map((x) => `<div class="rr-it">${name(x)}</div>`).join('')}</details>` : '') +
      '</section>';
  }
  function targetsHtml(list) {
    if (!list.length) return '';
    return '<section class="rr-card"><h3>الناقص اتنقل للي بعده</h3>' + list.map((t) =>
      `<div class="rr-it"><b class="notr" dir="auto">${esc(t.label)}</b>` +
      `<span class="hint">${t.sentBefore ? 'بعتها قبل كده: رسالة تكميلية' : 'لسه ما بعتهاش: الناقص انضم لطلبيتها'}</span>` +
      `<button type="button"${t.sentBefore ? ' class="secondary"' : ''} data-rr-send="${esc(t.id)}">${esc(t.sentBefore ? `ابعت التكميلة (${t.count})` : `ابعت طلبية ${t.label} (${t.count})`)}</button></div>`).join('') + '</section>';
  }
  function draw() {
    const box = $('odReply'), O = root.AskerOrderDrafts;
    if (!box || !O) return;
    const list = groups(rows, O.base());
    box.classList.toggle('hidden', !list.length && !fail);
    box.innerHTML = (fail ? `<p class="status bad">${esc(fail)}</p>` : '') + list.map(groupHtml).join('') + targetsHtml(targets(list, O.shown(), O.ordered()));
    // a moved line the drafts do not carry yet: the laptop builds them within a minute or two
    clearTimeout(timer);
    if (list.some((g) => g.gone.some((x) => x.where.wait)) && tries < 4) timer = setTimeout(() => { tries++; O.open(); }, 45000);
    else if (!list.some((g) => g.gone.some((x) => x.where.wait))) tries = 0;
  }
  async function load() {
    if (!db()) return;
    const since = D.businessDayStart().toISOString();   // the line was last written when it was answered, or later
    try {
      const { data, error } = await db().from('ar_po_items').select('id,item_id,item_name,status,item,updated_at').in('status', ['open', 'received']).gte('updated_at', since).limit(1000);
      if (error) throw error;
      rows = data || [];
      fail = '';
    } catch (e) {
      fail = answered(rows).length ? 'مفيش نت: رد المندوب اللي باين ممكن يكون قديم' : '';
    }
    draw();
  }
  async function say(id, present) {
    const r = rows.find((x) => String(x.id) === String(id));
    if (!r || !r.item || !r.item.reply) return;
    const item = decided(r.item, present);
    const { error } = await db().from('ar_po_items').update({ item, updated_at: new Date().toISOString() }).eq('id', r.id);
    if (error) { fail = 'ماتسجلش، دوس تاني: ' + error.message; draw(); return; }
    r.item = item;
    fail = '';
    tries = 0;
    draw();
  }
  async function allMissing(s) {
    for (const r of answered(rows).filter((x) => x.item.reply.s === s && x.item.reply.r === 'unsure')) await say(r.id, false);
  }
  $('odReply')?.addEventListener('click', (e) => {
    const yes = e.target.closest('[data-rr-yes]'), no = e.target.closest('[data-rr-no]'), all = e.target.closest('[data-rr-all]'), send = e.target.closest('[data-rr-send]');
    if (yes) say(yes.dataset.rrYes, true);
    else if (no) say(no.dataset.rrNo, false);
    else if (all) allMissing(all.dataset.rrAll);
    else if (send) root.AskerOrderDrafts.send(send.dataset.rrSend);
  });
  // the rep answers within minutes (owner 2026-12-03: «في يومها على طول»): while something sent today has no answer and the tab is in front,
  // look again every minute, and at once when he comes back from WhatsApp
  const inFront = () => !document.hidden && !!$('draftsPanel') && !$('draftsPanel').classList.contains('hidden');
  const waiting = () => rows.some((r) => r.status === 'open' && r.item && r.item.sent && new Date(r.item.sent.at) >= D.businessDayStart() && (!r.item.reply || r.item.reply.sat !== r.item.sent.at));
  setInterval(() => { if (inFront() && waiting()) load(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (inFront()) load(); });
  root.AskerRepReply = { load, draw };
})(typeof window === 'undefined' ? globalThis : window);
