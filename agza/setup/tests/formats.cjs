// كل أشكال النسخ على نسخة متسطبة بجد: رفع ← فهم ← نقل ← مراجعة، والأرقام لازم تطلع زي العينة.  BASE, SAMPLES, ROOT=<فولدر أجزا>, [ONLY=a,b]
const fs = require('fs'), http = require('http'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://127.0.0.1:48090', DIR = path.resolve(process.env.SAMPLES || 'samples'), E = JSON.parse(fs.readFileSync(path.join(DIR, 'expect.json'), 'utf8'));
const USER = 'fix1', PASS = process.env.PASS || 'test-' + Math.random().toString(36).slice(2, 12); let token = '', replace = false;
const ROOT = process.env.ROOT || '', cfg = ROOT ? JSON.parse(fs.readFileSync(path.join(ROOT, 'product.json'), 'utf8')) : {};
const sql = (q) => execFileSync(path.join(ROOT, 'bin/pg/pgsql/bin/psql.exe'), ['-h', '127.0.0.1', '-p', String(cfg.pgPort), '-U', 'postgres', '-d', cfg.db, '-XqAt', '-f', '-'], { input: q, env: { ...process.env, PGCLIENTENCODING: 'UTF8', PGPASSWORD: fs.readFileSync(path.join(ROOT, 'secrets/postgres.txt'), 'utf8').trim() }, encoding: 'utf8' }).trim();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(p, body, raw) {
  const r = await fetch(BASE + '/setup/api/' + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-Agza': '1', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(replace ? { 'X-Agza-Replace': '1' } : {}) }, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(p + ' ' + r.status + ' ' + (j.error || '')); return j;
}
async function job() { for (let i = 0, lost = 0; i < 2400; i++) { let j; try { j = await api('job'); lost = 0; } catch (e) { if (++lost > 120) throw e; await wait(500); continue; } if (j.state !== 'running') return j; await wait(500); } throw new Error('job طوّل'); }
const up = async (files) => { for (let i = 0; i < files.length; i++) await api('upload?name=' + encodeURIComponent(path.basename(files[i])) + '&i=' + i + '&n=' + files.length + '&t=' + Math.round(fs.statSync(files[i]).mtimeMs), fs.readFileSync(files[i]), true); };
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.011;

const S = (n) => path.join(DIR, n), all = { items: E.items, qty: E.stockQty, cust: E.cust, cbal: E.cbal, supp: E.supp, sbal: E.sbal }, some = (...k) => Object.fromEntries(k.map((x) => [x, all[x]]));
const net = { ...all, qty: E.stockNet }, LABEL = { items: 'الأصناف', stocked: 'أصناف ليها رصيد', qty: 'إجمالي الرصيد', cust: 'العملاء', cbal: 'حسابات العملاء', supp: 'الموردين', sbal: 'حسابات الموردين' };
const CASES = {
  zip: { files: ['backup.zip'], want: net }, script: { files: ['mssql_script.sql'], want: some('items', 'qty', 'cust', 'cbal') }, csv: { files: ['items_ar.csv'], want: some('items', 'qty') }, xlsx: { files: ['jard.xlsx'], want: some('items', 'qty') },
  sqlite: { files: ['pharm.db.gz'], want: net, db: [["select count(*) filter (where phones[1] ~ '^02[0-9]{8}$') from ph.suppliers where legacy_id is not null", '12']] }, tar: { files: ['pharm.tar.gz'], want: net }, mdb: { files: ['old.mdb'], want: some('items', 'qty', 'cust', 'cbal') }, xls: { files: ['old.xls'], want: { items: 80 } }, rar: { files: ['items.rar'], want: some('items', 'qty') }, seven: { files: ['mdb.7z'], want: some('items', 'qty', 'cust', 'cbal') },
  dbf: { files: ['dbf/ITEMS.DBF', 'dbf/CUSTOMER.DBF'], want: some('items', 'qty', 'cust', 'cbal') }, place: { place: 'jard.xlsx', want: some('items', 'qty') }, slash: { place: 'jard.xlsx', slash: true, want: some('items', 'qty') }, link: { link: 'backup.zip', want: net },
  years: { files: ['years.zip'], want: some('items', 'qty') }, many: { files: ['many.zip'], want: net, of: 2 }, mixed: { files: ['mixed.zip'], want: net, of: 3 },
  messy: { files: ['messy.csv'], rows: { items: [30, 30], stocked: [29, 28], qty: [145, 138] }, sum: { negatives: 1, badQty: 1, unnamed: 1, unlinked: 0, totals: 3 } },
  cards: { files: ['cards.db'], sum: { badDates: 0, totals: 0 }, db: [
    ["select count(*) || '|' || count(*) filter (where extract(day from expiry) = 1) || '|' || count(distinct extract(month from expiry)) from ph.batches", '36|36|12'],
    ["select string_agg(array_to_string(array_remove(array[phone] || other_phones, null), ' '), ';' order by name) from ph.customers where name like 'عميل كارت%'", '201012345678;201001234567;201012345678;201001234568;0223456789;201001234569 201112345670;201001234571;201001234572']] },
  orphan: { files: ['orphan.db'], want: some('items', 'cust', 'cbal', 'supp', 'sbal'), rows: { stocked: [null, null], qty: [E.stockNet + 12, E.stockNet] }, sum: { unlinked: 1, unnamed: 0 } },
  locked: { files: ['pw.mdb'], kind: 'locked' }, unknown: { files: ['locked.bin'], kind: 'bad' }, pw7z: { files: ['pw.7z'], kind: 'bad' }, pw7z2: { files: ['pw2.7z'], kind: 'bad' }, pharmafly: { files: ['pharmafly.bak.gz'], pf: true }, agza: { run: agza }, stop: { run: stop }, guard: { run: guard }, disk: { run: disk },
};
async function login() {
  const l = await (await fetch(BASE + '/rest/v1/rpc/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: USER, password: PASS }) })).json(); if (!l.token) throw new Error('login ' + JSON.stringify(l)); token = l.token;
}
async function map() { const g = await api('guess'), m = { qtyUnit: g.map.qtyUnit || 'pack' }; for (const s of ['items', 'customers', 'suppliers']) if (g.map[s] && g.map[s].fields && g.map[s].fields.name) m[s] = g.map[s]; return { map: m }; }
// نسخة احتياطية من أجزا نفسه (بالسكريبت اللي بيعملها كل كام ساعة)، باسم عربي: ترجع بكل اللي فيها
async function agza(why) {
  if (!ROOT) throw new Error('ROOT');
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(ROOT, 'web/agza/install/backup-books.ps1')]);
  const d = path.join(ROOT, 'backups'), last = fs.readdirSync(d).filter((f) => /^Agza_.*\.dump$/.test(f)).sort().pop(), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'agza-')), 'نسخة أجزا القديمة.dump'); fs.copyFileSync(path.join(d, last), f);
  const q = "select (select count(*) from ph.items) || '|' || (select count(*) from ph.customers) || '|' || (select coalesce(sum(qty_units), 0) from ph.stock_balances) || '|' || (select count(*) from auth.users)", was = sql(q);
  await up([f]); let j = await job(); if (j.state !== 'done') throw new Error('analyse: ' + j.error); const k = await api('found'); if (k.kind !== 'agza' || !/^\d{4}-/.test(k.date || '')) throw new Error('found ' + JSON.stringify(k));
  await api('run', {}); j = await job(); if (j.state !== 'done') throw new Error('run: ' + j.error);
  if (j.result.source !== 'agza') why.push(JSON.stringify(j.result)); if (sql(q) !== was) why.push(was + ' ≠ ' + sql(q)); await login(); if ((await api('work')).what) why.push('الدفتر اللي رجع متعلّم إن فيه شغل');
}
// «وقّف النقل» في نص الفهم وفي نص النقل: الدفتر الحالي زي ما هو، ومايفضلش دفتر نص منقول ولا ملفات، والنقل اللي بعدها بيكمّل
async function stop(why) {
  if (!ROOT) throw new Error('ROOT');
  const q = "select (select count(*) from ph.items) || '|' || (select coalesce(sum(qty_units), 0) from ph.stock_balances) || '|' || (select count(*) from auth.users)", was = sql(q), cuts = [];
  const no = await api('stop', {}).then(() => 'وقف وهو مفيش', (e) => e.message); if (!/stop 409/.test(no)) why.push(no);
  const cut = async (name, from) => {
    let j; for (;;) { j = await api('job'); if (j.state !== 'running') throw new Error(name + ': خلص قبل ما يتوقف (' + j.state + ' ' + (j.error || '') + ')'); if (j.pct >= from) break; await wait(20); }
    await api('stop', {}); cuts.push(name + ' ' + j.pct); const e = await job(); if (e.kind !== 'clean' || e.state !== 'done') why.push(name + ': ' + JSON.stringify(e));
    const db = sql("select string_agg(datname, ',') from pg_database where datname ~ '_(next|run)$'"), up = path.join(ROOT, 'uploads'), left = ['in', 'work', 'sql'].filter((d) => fs.existsSync(path.join(up, d))).concat(fs.readdirSync(path.join(ROOT, 'backups')).filter((f) => /\.part$/.test(f)));
    if (db || left.length) why.push(name + ': فضل ' + db + ' ' + left); if (sql(q) !== was) why.push(name + ': الدفتر اتغيّر ' + was + ' ≠ ' + sql(q)); if ((await api('found')).kind) why.push(name + ': النسخة لسه مفتوحة');
  };
  if (process.env.STRICT) {
    await up([S('pharmafly.bak.gz')]); await cut('فهم فارما', 12);
    await up([S('pharmafly.bak.gz')]); let j = await job(); if (j.state !== 'done') throw new Error('analyse: ' + j.error); await api('run', {}); await cut('نقل فارما', 6);
  }
  await up([S('pharm.db.gz')]); let j = await job(); if (j.state !== 'done') throw new Error('analyse: ' + j.error); const body = await map(); await api('run', body); await cut('نقل', process.env.STRICT ? 1 : 38);
  await up([S('items_ar.csv')]); j = await job(); if (j.state !== 'done') throw new Error('analyse: ' + j.error); await api('run', await map());
  // «آخر خطوة»: الدفتر بيتبدّل، فالوقف لازم يترفض والنقل يكمّل
  for (;;) { j = await api('job').catch(() => ({ state: 'running', pct: 0 })); if (j.state !== 'running' || j.pct >= 94) break; await wait(20); }
  if (j.state === 'running') { const x = await api('stop', {}).then(() => 'وقف في آخر خطوة', (e) => e.message); cuts.push('آخر خطوة: اترفض'); if (!/ (409|503|fetch failed)/.test(' ' + x)) why.push(x); } else cuts.push('آخر خطوة: مالحقهاش');
  j = await job(); if (j.state !== 'done') why.push('اللي بعدها: ' + j.error);
  console.log('   اتوقف عند: ' + cuts.join('، '));
}
// شغل اتكتب على أجزا: النقل مابيبدأش من غير موافقة، ولو اتكتب والنقل شغال النقل يقف، والشغل بيتحفظ قبل ما يتشال
async function guard(why) {
  if (!ROOT) throw new Error('ROOT');
  const note = () => sql("insert into ph.notes (kind, body) values ('shift', 'demo note')"), notes = () => Number(sql('select count(*) from ph.notes')), url = { url: S('jard.xlsx') }, n0 = notes(); note();
  try { await api('link', url); why.push('النقل بدأ من غير موافقة'); await job(); } catch (e) { if (!/link 409/.test(e.message)) throw e; }
  // تعديل على صنف موجود شغل برضه، حتى لو مفيش صف جديد
  sql("delete from ph.notes where body = 'demo note'"); await wait(100); sql("update ph.items set name_ar = 'demo edit' where id = (select min(id) from ph.items)");
  if (!/أصناف/.test((await api('work')).what || '')) why.push('تعديل الصنف مااتعرفش: ' + (await api('work')).what); note();
  replace = true; await api('link', url); let j = await job(); if (j.state !== 'done') throw new Error('analyse: ' + j.error); const body = await map(); await api('run', body);
  for (;;) { j = await api('job'); if (j.state !== 'running') { why.push('النقل خلص قبل الملاحظة'); break; } if (j.pct >= 38) { note(); break; } await wait(100); }
  j = await job(); if (j.state !== 'failed' || !/فيه شغل اتعمل/.test(j.error)) why.push('المفروض يقف: ' + j.state + ' ' + j.error); if (notes() !== n0 + 2) why.push('الملاحظات: ' + notes());
  await api('run', body); j = await job(); if (j.state !== 'done') throw new Error('run: ' + j.error); if (!/^Before_.*\.dump$/.test(j.result.saved || '') || !fs.existsSync(path.join(ROOT, 'backups', j.result.saved))) why.push('الشغل القديم مااتحفظش: ' + j.result.saved);
  if (notes() !== 0) why.push('الدفتر الجديد فيه شغل القديم'); if ((await api('work')).what) why.push('الدفتر الجديد متعلّم إن فيه شغل'); replace = false;
}
// ضبط الويندوز للهاردات الجديدة: على ماكينة الاختبار بس، وبيتشال بعدها
async function disk(why) {
  if (!process.env.STRICT) return why.push('على GitHub بس');
  await api('disk', {}); const k = 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\stornvme\\Parameters\\Device', v = 'ForcedPhysicalSectorSizeInBytes', o = execFileSync('reg.exe', ['query', k, '/v', v], { encoding: 'utf8' });
  if (!/REG_MULTI_SZ\s+\* 4095\s*$/m.test(o)) why.push(o); execFileSync('reg.exe', ['delete', k, '/v', v, '/f']);
}
(async () => {
  let bad = 0; const st = await api('status');
  // يوزر الصيانة هو اللي بيجهّز الجهاز. من غير مفتاحه مفيش حاجة بتتفتح، والمالك مابينقلش
  if (!st.maint) await api('maint', { name: 'صيانة التجربة', username: USER, password: PASS });
  await login(); const own = { pharmacy: 'صيدلية التجربة', phone: '01000000000', address: '', name: 'مالك التجربة', mobile: '01000000123', username: 'owner1', password: PASS };
  if (!st.owner) { await api('link', { url: 'x' }).then(() => { throw new Error('نقل قبل المالك'); }, (e) => { if (!/ 409 /.test(e.message)) throw e; }); await api('owner', own); }
  for (const [w, t] of [['من غير دخول', ''], ['المالك', (await (await fetch(BASE + '/rest/v1/rpc/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'owner1', password: PASS }) })).json()).token]]) {
    const keep = token; token = t; const e = await api('work').then(() => 'اتفتح', (x) => x.message); token = keep; if (!/ (401|403) /.test(e)) { console.log('FAIL ' + w + ': ' + e); bad++; } else console.log('PASS ' + w + ': مقفول');
  }
  const web = http.createServer((q, r) => { const f = path.join(DIR, path.basename(decodeURIComponent(q.url.split('?')[0]))); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Disposition', 'attachment; filename="' + path.basename(f) + '"'); fs.createReadStream(f).pipe(r); });
  await new Promise((r) => web.listen(0, '127.0.0.1', r));
  for (const n of (process.env.ONLY || Object.keys(CASES).join(',')).split(',')) {
    const c = CASES[n], t0 = Date.now(), why = [];
    if ((c.files || []).some((f) => !fs.existsSync(S(f)))) { console.log('SKIP ' + n + ' (العينة مش موجودة)'); if (process.env.STRICT) bad++; continue; }
    if (c.run) { try { await c.run(why); } catch (e) { why.push(e.message); } replace = false; }
    else try {
      if (c.files) await up(c.files.map(S)); else await api('link', { url: c.place ? (c.slash ? S(c.place).replace(/\\/g, '/') : S(c.place)) : 'http://127.0.0.1:' + web.address().port + '/' + c.link });
      let j = await job(); if (j.state !== 'done') throw new Error('analyse: ' + j.error);
      const f = await api('found'), kind = c.pf ? 'pharmafly' : c.kind || 'other'; if (f.kind !== kind) throw new Error('kind ' + f.kind + ' ' + (f.why || '')); if (c.of && (f.of !== c.of || !f.date)) why.push('عدد النسخ: ' + JSON.stringify(f));
      if (!c.kind) {
        let body = {}; if (!c.pf) body = await map();
        await api('run', body); j = await job(); if (j.state !== 'done') throw new Error('run: ' + j.error);
        const rows = Object.fromEntries(j.result.rows.map((r) => [r[0], [r[1], r[2]]]));
        const own = Object.fromEntries(Object.entries(c.rows || {}).map(([k, v]) => [LABEL[k], v]));
        for (const [k, v] of Object.entries(own)) if (v[0] !== null && !(near(rows[k][0], v[0]) && near(rows[k][1], v[1]))) why.push(k + ' المفروض ' + v + ' وطلع ' + rows[k]);
        for (const [k, v] of Object.entries(c.sum || {})) if (Number(j.result.summary[k]) !== v) why.push(k + ' المفروض ' + v + ' وطلع ' + j.result.summary[k]);
        for (const [k, v] of Object.entries(rows)) if (!own[k] && !near(v[0] || 0, v[1] || 0)) why.push(k + ': ' + v[0] + ' ≠ ' + v[1]);
        for (const [k, v] of Object.entries(c.want || {})) { const r = rows[LABEL[k]]; if (!r || !near(r[1], v)) why.push(LABEL[k] + ' المفروض ' + v + ' وطلع ' + (r ? r[1] : '—')); }
        if (ROOT) for (const [q, v] of c.db || []) { const g = sql(q); if (g !== v) why.push(q.slice(0, 60) + '… المفروض ' + v + ' وطلع ' + g); }
        if (c.pf && !(Number((rows['الأصناف'] || [])[1]) > 0)) why.push('مفيش أصناف: ' + JSON.stringify(rows));
      }
    } catch (e) { why.push(e.message); }
    if (why.length) bad++; console.log((why.length ? 'FAIL ' : 'PASS ') + n + ' ' + Math.round((Date.now() - t0) / 1000) + 's' + (why.length ? '\n   ' + why.join('\n   ') : ''));
  }
  web.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + e.message); process.exit(1); });
