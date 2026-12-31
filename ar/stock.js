/* «المخزون» (asker-nawaqes-arabic.html): the pharmacy's actual stock, to answer a customer quickly (owner's request
   2026-11-09 «رصيد الصيدلية الفعلي، عبوات ووحدات بس»; layout (أ): one search box and one card per item).
   Table ar_stock (migration 202611092230, owner only), filled by the laptop's hub every 2 hours from PharmaFly:
   packs/units = the main store; `other` = the same item in other stores (the «انتظار» stores), shown apart because the
   owner has not decided yet whether they count. */
(function (root) {
  'use strict';

  // ---------- pure helpers (also used by tests/stock.cjs) ----------
  const num = (x) => {
    const n = Number(x);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
  };
  // Arabic counting with western digits: 1 علبة، 3 علب، 11 علبة
  const word = (n, one, few) => (n >= 3 && n <= 10 ? few : one);
  // a balance below zero is said as «سالب», never as «مفيش» (owner 2026-12-05: «سالب واحدة مش معناه إن مفيش»: it is a wrong balance to fix)
  function qtyText(packs, units, parts) {
    const signed = (x) => (Number.isFinite(Number(x)) ? Math.round(Number(x) * 100) / 100 : 0);
    let p = signed(packs), u = signed(units);
    const split = Number(parts) > 1;
    // PharmaFly keeps «1 box and -1 unit» for one strip left (2026-12-05, a strip deducted from a whole box): opposite signs are netted into units first
    if (split && p * u < 0) { const total = Math.round(p * Number(parts) + u); p = Math.trunc(total / Number(parts)); u = total - p * Number(parts); }
    const say = (n, one, few) => `${n < 0 ? 'سالب ' : ''}${Math.abs(n)} ${word(Math.abs(n), one, few)}`;
    const bits = [];
    if (p) bits.push(say(p, 'علبة', 'علب'));
    if (u && split) bits.push(say(u, 'وحدة', 'وحدات'));
    else if (u && !p) bits.push(say(u, 'علبة', 'علب'));
    return bits.length ? bits.join(' + ') : 'مفيش';
  }
  function expText(d) {
    const m = String(d || '').match(/^(\d{4})-(\d{2})-\d{2}/);
    return m ? `أقرب صلاحية ${m[2]}/${m[1]}` : 'من غير صلاحية متسجّلة';
  }
  // the same item in the other stores: «+ 2 علبة في مخزن انتظار ابن سينا»
  function otherText(other, parts) {
    if (!Array.isArray(other)) return [];
    return other
      .filter((o) => o && (num(o.packs) || num(o.units)))
      .map((o) => `+ ${qtyText(o.packs, o.units, parts)} في ${String(o.store || 'مخزن تاني').slice(0, 60)}`);
  }
  // "2026-11-09 20:00:00" -> «آخر رصيد: النهارده 8:00 م» (the time of the data, not of the upload)
  function ageText(dataAt, now) {
    const m = String(dataAt || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (!m) return '';
    const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), n = now || new Date();
    const h = d.getHours() % 12 || 12, t = `${h}:${m[5]} ${d.getHours() < 12 ? 'ص' : 'م'}`;
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(n) - day(d)) / 864e5);
    return 'آخر رصيد: ' + (diff === 0 ? 'النهارده ' : diff === 1 ? 'امبارح ' : `${m[3]}/${m[2]} `) + t;
  }
  // an Arabic query (typed or SAID, owner 2026-11-22 «عايز الصنف كونجستال بدل ما اكتبه اقوله») also meets the English name written in Arabic letters (AskerFuzzy.arabize)
  const arOf = new WeakMap();
  function search(q, rows, limit) {
    const F = root.AskerFuzzy;
    if (!F) return [];
    const ar = /[؀-ۿ]/.test(String(q || '')) && F.arabize, max = limit || 30;
    const sounds = (it) => { if (!it || typeof it !== 'object') return ''; let v = arOf.get(it); if (v == null) { v = F.fold(F.arabize(it.name)); arOf.set(it, v); } return v; };
    const hits = F.rank(q, rows, (it) => [F.fold(it.arabic_name), F.fold(it.name)], max);
    if (!ar || hits.length >= max) return hits;
    // after the usual hits, and strict (inside one word of the sound, no letter forgiven): a short word does not catch letters spread over a long name
    return hits.concat(F.rank(q, (rows || []).filter((it) => !hits.includes(it)), (it) => [sounds(it)], max - hits.length, { strict: true }));
  }
  const api = { qtyText, expText, otherText, ageText, search };
  root.AskerStockLib = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------- the place ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const db = () => root.AskerApp && root.AskerApp.client;
  const FRESH_MS = 10 * 60 * 1000;
  let rows = [], loadedAt = 0, loading = null;

  function say(text, kind) {
    const el = $('stStatus');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'status' + (kind ? ' ' + kind : '');
  }
  // all rows, 1000 at a time (the server's page size)
  const COLS = 'item_id,name,arabic_name,price,packs,units,parts,exp_near,other,data_at';
  async function whole(cols) {
    const out = [];
    for (let from = 0; from < 20000; from += 1000) {
      const { data, error } = await db().from('ar_stock').select(cols).order('item_id').range(from, from + 999);
      if (error) throw error;
      out.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    return out;
  }
  // the copy kept on this phone and only what changed over it (ar/cache.js «list», 2026-12-31). The copy alone is never shown: a quantity on the screen always comes after the server's answer
  const kept = root.AskerCache.list({ key: 'st-rows-v1', table: 'ar_stock', cols: COLS, keys: ['item_id'], client: db, whole, gone: true, guard: () => fixes });
  let fixes = 0;
  async function load() {
    let held = rows;
    if (!held.length) { const c = await kept.open(); held = c ? c.rows : []; }
    // a name fixed on the item sheet while the answer was on its way: asked once more
    const res = await kept.read(held).catch((e) => { if (/fixed meanwhile/.test(String(e && e.message))) return kept.read(held); throw e; });
    kept.keep(res, held);
    return res.rows;
  }
  function card(it) {
    const ar = String(it.arabic_name || '').trim();
    const others = otherText(it.other, it.parts).map((t) => `<div class="st-other">${esc(t)}</div>`).join('');
    // the item's photo on the side (ar/item-media.js, owner 2026-11-14); tapping it shows the photo big and the description
    const pic = root.AskerItemMedia && it.item_id != null ? root.AskerItemMedia.thumb(it.item_id, it.name, ar || it.name) : '';
    // the active ingredient he wrote in the item sheet (owner 2026-11-21), under the name
    const act = root.AskerItemMedia && it.item_id != null ? root.AskerItemMedia.active(it.item_id) : '';
    return `<div class="st-item${pic ? ' im-row' : ''}">${pic}<div class="im-main">
      <strong>${esc(ar || it.name)}</strong>
      ${ar ? `<div class="st-en" dir="ltr">${esc(it.name)}</div>` : ''}
      ${act ? `<div class="hs-act" translate="no">💊 ${esc(act)}</div>` : ''}
      <div class="st-qty">${esc(qtyText(it.packs, it.units, it.parts))}</div>
      ${others}
      <div class="hint">${esc(expText(it.exp_near))}${num(it.price) ? ' · ' + esc(num(it.price)) + ' ج' : ''}</div>
    </div></div>`;
  }
  function draw() {
    if (!$('stQ')) return;
    const q = $('stQ').value.trim();
    if (!rows.length) { $('stItems').innerHTML = ''; return; }
    if (q.length < 2) {
      $('stItems').innerHTML = '';
      return say(`${rows.length} صنف عليهم رصيد. اكتب حرفين من اسم الصنف.`);
    }
    const hits = search(q, rows, 30);
    say(hits.length ? '' : 'مفيش صنف عليه رصيد بالاسم ده');
    $('stItems').innerHTML = hits.map(card).join('');
  }
  // the search on top of every screen: typing shows the cards there and hides the section below; clearing brings it back
  function sayTop(text, kind) {
    const el = $('gsStatus');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'status' + (kind ? ' ' + kind : '');
  }
  let failText = '';
  function drawTop() {
    const box = $('gsQ');
    if (!box) return;
    const q = box.value.trim(), on = q.length >= 2;
    $('gsClear')?.classList.toggle('hidden', !box.value);
    $('gsOut').classList.toggle('hidden', !on);
    // the section below hides while either top search (stock, or the warehouses' lists) shows results
    $('app')?.classList.toggle('searching', on || ($('gwQ') ? $('gwQ').value.trim().length >= 2 : false));
    if (!on) { $('gsItems').innerHTML = ''; return sayTop(''); }
    // never an empty box under the search: loading, the error, or «nothing recorded yet»
    if (!rows.length) { $('gsItems').innerHTML = ''; return sayTop(loading ? 'بيحمّل الرصيد…' : failText || 'مفيش رصيد متسجّل لسه.', failText ? 'bad' : ''); }
    const hits = search(q, rows, 20);
    sayTop(hits.length ? $('stAge').textContent : 'مفيش صنف عليه رصيد بالاسم ده');
    $('gsItems').innerHTML = hits.map(card).join('');
  }
  // choosing a section leaves both top searches (the stock one and the warehouses' lists one)
  function closeSearch() {
    if ($('gwQ') && $('gwQ').value) {
      $('gwQ').value = '';
      $('gwOut')?.classList.add('hidden');
      $('gwClear')?.classList.add('hidden');
      if ($('gwItems')) $('gwItems').innerHTML = '';
    }
    if ($('gsQ') && $('gsQ').value) $('gsQ').value = '';
    if ($('gsQ')) drawTop();
  }
  async function open(force) {
    if (!db()) return;
    if (!force && rows.length && Date.now() - loadedAt < FRESH_MS) { draw(); drawTop(); return; }
    if (loading) return loading;
    say('بيحمّل الرصيد…');
    loading = (async () => {
      try {
        rows = await load();
        loadedAt = Date.now();
        failText = '';
        const newest = rows.reduce((a, r) => (String(r.data_at || '') > a ? String(r.data_at) : a), '');
        if ($('stAge')) $('stAge').textContent = ageText(newest);
      } catch (e) {
        rows = [];
        const missing = /ar_stock|relation|schema cache|does not exist/i.test(String(e && e.message));
        failText = missing ? 'الرصيد لسه مش متاح: محتاج تفعيل على السيرفر الأول.' : 'مقدرتش أجيب الرصيد: ' + (e && e.message);
        say(failText, 'bad');
      } finally {
        loading = null;
        draw();
        drawTop();
      }
    })();
    return loading;
  }
  $('stQ')?.addEventListener('input', draw);
  $('gsQ')?.addEventListener('input', () => {
    // start loading first, so the box says «بيحمّل الرصيد…» right away
    if ($('gsQ').value.trim().length >= 2 && !rows.length && !loading) open();
    drawTop();
  });
  $('gsClear')?.addEventListener('click', () => { closeSearch(); $('gsQ').focus(); });
  // the item sheet fixed a name or wrote an active ingredient (ar/item-media.js): the rows on screen follow
  root.addEventListener && root.addEventListener('asker-item-name', (e) => {
    fixes++;
    const d = e.detail || {}, r = rows.find((x) => String(x.item_id) === String(d.id));
    if (r) r.arabic_name = d.ar || '';
    draw(); drawTop();
  });
  if (root.AskerItemMedia && root.AskerItemMedia.onChange) root.AskerItemMedia.onChange(() => { draw(); drawTop(); });
  // «الرئيسية» (ar/home.js): the stock rows, loaded once (and again after 10 minutes)
  async function ensure() {
    if (!rows.length || Date.now() - loadedAt >= FRESH_MS) await open();
    else if (loading) await loading;
    return rows;
  }
  // what the rows say: 'ready', 'loading' (nothing arrived yet) or 'failed'. An empty list that has not arrived is not «no stock» (2026-12-31)
  const state = () => (failText ? 'failed' : loadedAt ? 'ready' : 'loading');
  root.AskerStock = { open, closeSearch, ensure, rows: () => rows, state, age: () => ($('stAge') ? $('stAge').textContent : '') };
})(typeof window === 'undefined' ? globalThis : window);
