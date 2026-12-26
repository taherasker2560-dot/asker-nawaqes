// كل أشكال النسخ على نسخة متسطبة بجد: رفع ← فهم ← نقل ← مراجعة، والأرقام لازم تطلع زي العينة.  BASE, SAMPLES, [ONLY=a,b]
const fs = require('fs'), http = require('http'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:48090', DIR = path.resolve(process.env.SAMPLES || 'samples'), E = JSON.parse(fs.readFileSync(path.join(DIR, 'expect.json'), 'utf8'));
const USER = 'owner1', PASS = process.env.PASS || 'test-' + Math.random().toString(36).slice(2, 12); let token = '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(p, body, raw) {
  const r = await fetch(BASE + '/setup/api/' + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-Agza': '1', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(p + ' ' + r.status + ' ' + (j.error || '')); return j;
}
async function job() { for (let i = 0, lost = 0; i < 2400; i++) { let j; try { j = await api('job'); lost = 0; } catch (e) { if (++lost > 120) throw e; await wait(500); continue; } if (j.state !== 'running') return j; await wait(500); } throw new Error('job طوّل'); }
const up = async (files) => { for (let i = 0; i < files.length; i++) await api('upload?name=' + encodeURIComponent(path.basename(files[i])) + '&i=' + i + '&n=' + files.length, fs.readFileSync(files[i]), true); };
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.011;

const S = (n) => path.join(DIR, n), all = { items: E.items, qty: E.stockQty, cust: E.cust, cbal: E.cbal, supp: E.supp, sbal: E.sbal }, some = (...k) => Object.fromEntries(k.map((x) => [x, all[x]]));
const LABEL = { items: 'الأصناف', qty: 'إجمالي الرصيد', cust: 'العملاء', cbal: 'حسابات العملاء', supp: 'الموردين', sbal: 'حسابات الموردين' };
const CASES = {
  zip: { files: ['backup.zip'], want: all }, script: { files: ['mssql_script.sql'], want: some('items', 'qty', 'cust', 'cbal') }, csv: { files: ['items_ar.csv'], want: some('items', 'qty') }, xlsx: { files: ['jard.xlsx'], want: some('items', 'qty') },
  sqlite: { files: ['pharm.db.gz'], want: all }, tar: { files: ['pharm.tar.gz'], want: all }, mdb: { files: ['old.mdb'], want: some('items', 'qty', 'cust', 'cbal') }, xls: { files: ['old.xls'], want: { items: 80 } }, seven: { files: ['mdb.7z'], want: some('items', 'qty', 'cust', 'cbal') },
  dbf: { files: ['dbf/ITEMS.DBF', 'dbf/CUSTOMER.DBF'], want: some('items', 'qty', 'cust', 'cbal') }, place: { place: 'jard.xlsx', want: some('items', 'qty') }, link: { link: 'backup.zip', want: all },
  locked: { files: ['pw.mdb'], kind: 'locked' }, unknown: { files: ['locked.bin'], kind: 'bad' }, pharmafly: { files: ['pharmafly.bak.gz'], pf: true },
};
(async () => {
  let bad = 0; const st = await api('status');
  if (!st.owner) await api('owner', { pharmacy: 'صيدلية التجربة', phone: '01000000000', address: '', name: 'مالك التجربة', username: USER, password: PASS });
  const l = await (await fetch(BASE + '/rest/v1/rpc/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, password: PASS }) })).json(); if (!l.token) throw new Error('login ' + JSON.stringify(l)); token = l.token;
  const web = http.createServer((q, r) => { const f = path.join(DIR, path.basename(decodeURIComponent(q.url.split('?')[0]))); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Disposition', 'attachment; filename="' + path.basename(f) + '"'); fs.createReadStream(f).pipe(r); });
  await new Promise((r) => web.listen(0, '127.0.0.1', r));
  for (const n of (process.env.ONLY || Object.keys(CASES).join(',')).split(',')) {
    const c = CASES[n], t0 = Date.now(), why = [];
    if ((c.files || []).some((f) => !fs.existsSync(S(f)))) { console.log('SKIP ' + n + ' (العينة مش موجودة)'); if (process.env.STRICT) bad++; continue; }
    try {
      if (c.files) await up(c.files.map(S)); else await api('link', { url: c.place ? S(c.place) : 'http://127.0.0.1:' + web.address().port + '/' + c.link });
      let j = await job(); if (j.state !== 'done') throw new Error('analyse: ' + j.error);
      const f = await api('found'), kind = c.pf ? 'pharmafly' : c.kind || 'other'; if (f.kind !== kind) throw new Error('kind ' + f.kind + ' ' + (f.why || ''));
      if (!c.kind) {
        let body = {}; if (!c.pf) { const g = await api('guess'), m = { qtyUnit: g.map.qtyUnit || 'pack' }; for (const s of ['items', 'customers', 'suppliers']) if (g.map[s] && g.map[s].fields && g.map[s].fields.name) m[s] = g.map[s]; body = { map: m }; }
        await api('run', body); j = await job(); if (j.state !== 'done') throw new Error('run: ' + j.error);
        const rows = Object.fromEntries(j.result.rows.map((r) => [r[0], [r[1], r[2]]]));
        for (const [k, v] of Object.entries(rows)) if (!near(v[0] || 0, v[1] || 0)) why.push(k + ': ' + v[0] + ' ≠ ' + v[1]);
        for (const [k, v] of Object.entries(c.want || {})) { const r = rows[LABEL[k]]; if (!r || !near(r[1], v)) why.push(LABEL[k] + ' المفروض ' + v + ' وطلع ' + (r ? r[1] : '—')); }
        if (c.pf && !(Number((rows['الأصناف'] || [])[1]) > 0)) why.push('مفيش أصناف: ' + JSON.stringify(rows));
      }
    } catch (e) { why.push(e.message); }
    if (why.length) bad++; console.log((why.length ? 'FAIL ' : 'PASS ') + n + ' ' + Math.round((Date.now() - t0) / 1000) + 's' + (why.length ? '\n   ' + why.join('\n   ') : ''));
  }
  web.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + e.message); process.exit(1); });
