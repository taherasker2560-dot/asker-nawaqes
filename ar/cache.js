/* A copy kept on this phone (IndexedDB) of the big read-only lists the search uses: the warehouses' lines, every item of
   the system, the last purchases (owner 2026-11-13: «قوايم المخازن بتغيب على ما تحمّل … مش مفيد للشغل»).
   The server stays the source: the search shows the kept copy at once, then the copy is checked and replaced in the
   background when it changed. Nothing here is ever written to the server. Cleared on «خروج». */
(function (root) {
  'use strict';
  const DB = 'asker-cache', STORE = 'kv';
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((ok, no) => {
      if (!root.indexedDB) return no(new Error('no IndexedDB'));
      const r = root.indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
      r.onblocked = () => no(new Error('blocked'));
    });
    dbp.catch(() => { dbp = null; });
    return dbp;
  }
  // the phone's storage must answer within a moment (2026-11-13: on his phone it never answered and the search waited
  // a quarter of an hour): otherwise the copy is skipped for this opening and everything is read from the server
  const WAIT_MS = 2500;
  let broken = false;
  function req(mode, fn, always) {
    if (broken && !always) return Promise.resolve(null);
    const work = open().then((d) => new Promise((ok) => {
      let out = null;
      const tx = d.transaction(STORE, mode), r = fn(tx.objectStore(STORE));
      if (r) r.onsuccess = () => { out = r.result === undefined ? null : r.result; };
      tx.oncomplete = () => ok(out);
      tx.onerror = tx.onabort = () => ok(null);
    })).catch(() => null);
    // a write may take its time in the background; a read is what the search waits for
    if (mode !== 'readonly') return work;
    // the storage is «broken» only when THIS read did not answer in time. The timer is stopped as soon as the read answers
    // (2026-11-21: it used to fire 2.5 s after every read, even a quick one, so every write after that, like the fresh copy
    // saved once a slow server read ended, was skipped and the phone kept an old copy)
    let timer = null;
    const late = new Promise((ok) => { timer = setTimeout(() => { broken = true; ok(null); }, WAIT_MS); });
    return Promise.race([work.then((v) => { clearTimeout(timer); return v; }), late]);
  }
  const get = (k) => req('readonly', (s) => s.get(k));
  const set = (k, v) => req('readwrite', (s) => { s.put(v, k); });
  const del = (k) => req('readwrite', (s) => { s.delete(k); });
  let forget = () => {};   // the ready files held in memory (below)
  const clear = () => { forget(); return req('readwrite', (s) => { s.clear(); }, true); };   // «خروج» empties it even when the storage was slow today
  // a server read that never answers (a weak line) must not hold the search forever: each page gets a time limit and
  // one more try (supabase-js: .abortSignal)
  function limited(build, ms) {
    const once = () => {
      const q = build();
      if (!q || !q.abortSignal || !root.AbortController) return q;
      const c = new root.AbortController(), t = setTimeout(() => c.abort(), ms || 30000);
      return Promise.resolve(q.abortSignal(c.signal)).finally(() => clearTimeout(t));
    };
    return Promise.resolve(once()).then((r) => (r && r.error && /abort/i.test(String(r.error.message || r.error.name || '')) ? once() : r));
  }
  // ---------- a whole list kept here, and after that only what changed (owner 2026-12-31: «اقلل التكلفه … قد ما اقدر»: the whole list of items came down again every half hour) ----------
  // Every table used here dates each change (updated_at; migration 202612311400 dates the Arabic name and the price too). `since` = the newest date seen, on the SERVER's clock; asked again from
  // 10 minutes before it (a write that began earlier and ended later). Read whole again: the first time, once a week, when a thousand rows or more changed, or when the numbers do not add up.
  // o = { key, table, cols, keys, client(), whole(cols), gone, dated, guard() }: whole = the reading of every row; dated = the whole reading brings the dates itself (a short list: one question less); gone = rows are also deleted there (the stock), so the count is compared each time;
  // guard = a number that moves when he fixes a row by hand here: an answer that was on its way meanwhile is dropped
  const WHOLE_MS = 7 * 864e5, BACK_MS = 10 * 60e3, PART = 1000;
  const sameRow = (a, b) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every((x) => a[x] === b[x] || (typeof a[x] === 'object' && JSON.stringify(a[x]) === JSON.stringify(b[x]))); };
  // the changed rows put over the held ones, by their key; the very same array when nothing is different (so nothing is drawn or kept again)
  function merge(rows, changed, keys) {
    const k = (r) => keys.map((x) => r[x]).join('|');
    const got = new Map(changed.map((r) => [k(r), r]));
    let same = true;
    const out = rows.map((r) => { const id = k(r), n = got.get(id); if (!n) return r; got.delete(id); if (sameRow(r, n)) return r; same = false; return n; });
    if (got.size) {
      same = false; out.push(...got.values());
      out.sort((a, b) => { for (const x of keys) { const d = typeof a[x] === 'number' && typeof b[x] === 'number' ? a[x] - b[x] : String(a[x]) < String(b[x]) ? -1 : String(a[x]) > String(b[x]) ? 1 : 0; if (d) return d; } return 0; });
    }
    return same ? rows : out;
  }
  function list(o) {
    let mark = null, blob = 0;   // mark = { since, whole } of the rows held now; blob = the kept copy they are in
    const t = () => o.client().from(o.table);
    const ask = async (build) => { const r = await limited(build, 30000); return r || {}; };
    async function open() {   // the copy kept here ({ rows, at }), or null
      const c = await get(o.key);
      if (!c || !Array.isArray(c.rows) || !c.rows.length || (c.cols && c.cols !== o.cols)) return null;
      const m = c.since ? await get(o.key + ':seen') : null, on = m && m.of === c.at;
      blob = c.at || 0;
      mark = c.since ? { since: on ? m.since : c.since, whole: (on ? m.whole : c.whole) || 0 } : null;
      return { rows: c.rows, at: on ? m.at : c.at || 0 };
    }
    // keep these rows here as they are (he fixed one by hand); what is known of the server does not move
    function save(rows) { blob = Date.now(); return set(o.key, { at: blob, rows, cols: o.cols, ...(mark || {}) }); }
    // an answer of read() taken in: the rows are written only when they are different, else just «looked at now»
    function keep(res, held) {
      mark = res.mark;
      if (res.rows !== held || !blob) return save(res.rows);
      if (mark) return set(o.key + ':seen', { of: blob, at: Date.now(), ...mark });
      return Promise.resolve(null);
    }
    async function newest() {
      const r = await ask(() => t().select('updated_at').order('updated_at', { ascending: false }).limit(1));
      return (!r.error && r.data && r.data[0] && r.data[0].updated_at) || null;
    }
    // what changed since the mark, over the rows held; null = read everything
    async function part(held) {
      const since0 = (s) => ask(() => t().select(o.cols + ',updated_at').gte('updated_at', new Date(Date.parse(s) - BACK_MS).toISOString()).order('updated_at', { ascending: false }).limit(PART));
      let r = await since0(mark.since);
      // the newest row was deleted (a stock that ended) and nothing changed after it: from the newest there is now
      if (!r.error && !(r.data || []).length && o.gone) { const n = await newest(); if (n) r = await since0(n); }
      if (r.error) { if (r.error.code) return null; throw r.error; }   // no code = the line is down: asked again later, never the whole list over a bad line
      const got = r.data || [];
      if (got.length >= PART) return null;
      if (!got.length) throw new Error('empty');   // the newest row itself is always there: nothing at all = a login that ended
      let since = mark.since;
      const changed = got.map(({ updated_at, ...row }) => { if (Date.parse(updated_at) > Date.parse(since)) since = updated_at; return row; });
      let rows = merge(held, changed, o.keys);
      if (o.gone) {
        const id = o.keys[0], c = await ask(() => t().select(id, { count: 'exact', head: true }));
        if (c.error) { if (c.error.code) return null; throw c.error; }
        if (c.count == null || rows.length < c.count) return null;
        if (!c.count) throw new Error('empty');
        if (rows.length > c.count) {
          const on = new Set((await o.whole(id)).map((x) => x[id]));
          rows = rows.filter((x) => on.has(x[id]));
          if (rows.length !== on.size) return null;
        }
      }
      return { rows, mark: { since, whole: mark.whole } };
    }
    // → { rows, mark }: hand it to keep() when it is taken
    async function read(held) {
      const g = o.guard ? o.guard() : 0;
      let res = null;
      if (held && held.length && mark && Math.abs(Date.now() - mark.whole) < WHOLE_MS) res = await part(held);
      if (!res) {
        // together: a row that changes while they come is inside the 10 minutes asked for again next time
        let since = null, rows;
        if (o.dated) rows = (await o.whole(o.cols + ',updated_at')).map(({ updated_at, ...row }) => { if (updated_at && !(Date.parse(updated_at) <= Date.parse(since))) since = updated_at; return row; });
        else [since, rows] = await Promise.all([newest(), o.whole(o.cols)]);
        res = { rows, mark: since && rows.length ? { since, whole: Date.now() } : null };
      }
      if (o.guard && o.guard() !== g) throw new Error('a row was fixed meanwhile');
      return res;
    }
    return { open, read, keep, save };
  }
  // ---------- the laptop's ready files (alerts, day, returns …): the copy we hold is not downloaded again while the server still has the same one ----------
  // Which copy the server has comes with the look of every minute (ar/notify.js, event «asker-pulse»); a file it does not name, or a look that is not from the last minute and a half = a plain download
  // The file server goes on giving the copy BEFORE a new one for some seconds after the laptop sends it (seen 2026-12-31: 11 s after, also past the browser's own cache). Kept under the new
  // mark, that older copy stayed on the page until the next change. So the mark goes in the address (cacheNonce): a new copy is a new address. «file2:» = the copies kept before this are left.
  let tags = null, tagsAt = 0;
  root.addEventListener && root.addEventListener('asker-pulse', (e) => { tags = (e.detail && e.detail.files) || null; tagsAt = Date.now(); });
  function files(client, bucket) {
    const st = client.storage, from = st.from.bind(st), held = new Map();
    forget = () => { held.clear(); tags = null; };   // «خروج»: nothing of his is left for who signs in next
    st.from = (b) => {
      const f = from(b);
      if (b !== bucket || !f || !f.download) return f;
      const plain = f.download.bind(f);
      f.download = (path, ...more) => {
        const tag = !more.length && tags && Date.now() - tagsAt < 90e3 ? tags[path] : null;   // known before the download
        if (!tag) return plain(path, ...more);
        return (async () => {
          const h = held.get(path) || (await get('file2:' + path));
          if (h && h.tag === tag && h.text != null) { held.set(path, h); return { data: new Blob([h.text], { type: 'application/json' }), error: null }; }
          const r = await plain(path, { cacheNonce: tag });
          if (r && r.data && !r.error) { const n = { tag, text: await r.data.text() }; held.set(path, n); set('file2:' + path, n); del('file:' + path); }
          return r;
        })();
      };
      return f;
    };
  }
  root.AskerCache = { get, set, del, clear, limited, list, merge, files };
})(typeof window === 'undefined' ? globalThis : window);
