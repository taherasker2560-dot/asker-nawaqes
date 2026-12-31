// «تحديث البرنامج» على نسخة متسطبة بجد: سيرفر على الجهاز نفسه بيقدّم إصدار متألّف أحدث، والزرار بيعمل كل حاجة لوحده.
//   BASE, ROOT=<فولدر أجزا>, PASS (يوزر الصيانة fix1), PARTS=<فولدر update اللي البناء طلّعه> أو SRC=<فولدر فيه web والـ exe>, [ONLY=a,b], [OUT=<صور>], [SCREEN=1: من الشاشة بمتصفح]
const fs = require('fs'), http = require('http'), path = require('path'), os = require('os'), crypto = require('crypto'), { execFileSync } = require('child_process');
const { BASE, ROOT, PASS, PARTS, OUT } = process.env, cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'product.json'), 'utf8')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'agza-upd-')), PUB = path.join(T, 'pub'), TAR = path.join(process.env.WINDIR || 'C:/Windows', 'System32/tar.exe'), had = fs.readFileSync(path.join(ROOT, 'product.json'), 'utf8'); fs.mkdirSync(PUB);
const sql = (q, db) => execFileSync(path.join(ROOT, 'bin/pg/pgsql/bin/psql.exe'), ['-h', '127.0.0.1', '-p', String(cfg.pgPort), '-U', 'postgres', '-d', db || cfg.db, '-XqAt', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { input: q, env: { ...process.env, PGCLIENTENCODING: 'UTF8', PGPASSWORD: fs.readFileSync(path.join(ROOT, 'secrets/postgres.txt'), 'utf8').trim() }, encoding: 'utf8' }).trim();
let token = '', bad = 0;
const ok = (c, t) => { console.log((c ? 'OK   ' : 'FAIL ') + t); if (!c) bad++; };
async function api(p, body) {
  const r = await fetch(BASE + '/setup/api/' + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-Agza': '1', Authorization: 'Bearer ' + token }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(p + ' ' + r.status + ' ' + (j.error || '')), { code: r.status }); return j;
}
async function login(u) { const r = await fetch(BASE + '/rest/v1/rpc/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u || 'fix1', password: PASS }) }), l = await r.json(); if (!l.token) throw new Error('login ' + r.status + ' ' + JSON.stringify(l)); if (!u) token = l.token; return l; }
async function press() { await login(); await api('update', {}); const steps = []; for (let i = 0; i < 1500; i++) { await wait(400); let j; try { j = await api('job'); } catch (e) { if (e.code === 401) throw e; continue; } if (j.step && steps[steps.length - 1] !== j.step) steps.push(j.step); if (j.state !== 'running') return { ...j, steps }; } throw new Error('التحديث طوّل'); }
const installed = () => fs.readFileSync(path.join(ROOT, 'web/version.txt'), 'utf8').trim(), idOf = (d) => { try { return fs.readFileSync(path.join(ROOT, d, 'id.txt'), 'utf8').trim(); } catch (e) { return ''; } };
const next = (v, n) => { const p = v.split('.').map(Number); p[2] += n; return p.join('.'); };
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const work = () => sql("select (select count(*) || '|' || coalesce(sum(total), 0) from ph.sales) || '|' || (select count(*) from ph.items) || '|' || (select count(*) from ph.schema_migrations) || '|' || (select count(*) from auth.users)");
const dbs = () => sql("select string_agg(datname, ',' order by datname) from pg_database where datname like '" + cfg.db + "%'", 'postgres');
const left = () => ['new', 'old', 'uploads/update'].filter((d) => fs.existsSync(path.join(ROOT, d)));
// ويندوز ساعات مابيردش على سؤال البورتات وهو مشغول: يسأل تاني
const pid = () => { for (let i = 0; ; i++) try { return execFileSync('powershell.exe', ['-NoProfile', '-Command', "(Get-NetTCPConnection -State Listen -LocalPort " + cfg.helperPort + ',' + cfg.webPort + ',' + cfg.pgPort + " | Sort-Object LocalPort).OwningProcess -join ','"], { encoding: 'utf8' }).trim(); } catch (e) { if (i > 4) throw e; } };

// الإصدار المتألّف = ملفات النسخة نفسها برقم جديد وتعديلات دفتر زيادة، ومن غير سيرفر الأكواد الحقيقي
const tree = path.join(T, 'tree');
function forge(version, sqls) {
  fs.rmSync(tree, { recursive: true, force: true }); fs.mkdirSync(tree);
  if (PARTS) execFileSync(TAR, ['-xf', path.join(PARTS, JSON.parse(fs.readFileSync(path.join(PARTS, 'version.json'), 'utf8')).app.file), '-C', tree]);
  else { fs.cpSync(path.join(process.env.SRC, 'web'), path.join(tree, 'web'), { recursive: true, filter: (f) => !/store[\\/]img/.test(f) }); for (const e of ['Agza.exe', 'Agza32.exe']) fs.copyFileSync(path.join(process.env.SRC, e), path.join(tree, e)); }
  const ed = path.join(tree, 'web/agza/edition.js'), mg = path.join(tree, 'web/agza/db/migrations'), was = fs.readFileSync(path.join(tree, 'web/version.txt'), 'utf8').trim();
  fs.writeFileSync(path.join(tree, 'web/version.txt'), version + '\n'); fs.writeFileSync(ed, fs.readFileSync(ed, 'utf8').replace("'" + was + "'", "'" + version + "'")); fs.writeFileSync(path.join(tree, 'web/agza/setup/server.json'), '{"url":"http://127.0.0.1:9/hello","key":"test","update":""}');
  const on = path.join(ROOT, 'web/agza/db/migrations'); for (const f of fs.readdirSync(on)) fs.copyFileSync(path.join(on, f), path.join(mg, f));
  sqls.forEach((q, i) => fs.writeFileSync(path.join(mg, '29990101000' + i + '_test.sql'), q));
  const day = new Date('2026-01-01'); (function same(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) same(p); else fs.utimesSync(p, day, day); } })(tree);          // زي ملف البناء: كل التواريخ واحدة
  const f = 'update-app-' + version + '.zip'; execFileSync(TAR, ['-a', '-cf', path.join(PUB, f), '-C', tree, 'web', 'Agza.exe', 'Agza32.exe']);
  return { file: f, size: fs.statSync(path.join(PUB, f)).size, sha256: sha(path.join(PUB, f)) };
}
const none = (id) => ({ id, file: 'update-none.zip', size: 1, sha256: '0'.repeat(64) });
const publish = (version, app, more) => fs.writeFileSync(path.join(PUB, 'version.json'), JSON.stringify({ version, app, engines: none(idOf('bin')), photos: none(idOf('web/store/img')), ...more }));
const PROBE = 'create table ph.upd_probe (id int);\ninsert into ph.upd_probe values (1);\n', probe = () => sql("select to_regclass('ph.upd_probe') is not null") === 't';

const CASES = {
  async same() {
    const p = pid(); publish(installed(), none('')); const j = await press(); ok(j.state === 'done' && j.result.same && j.result.version === installed(), 'نفس الإصدار: عندك آخر إصدار'); ok(pid() === p, 'ومفيش حاجة وقفت');
    fs.rmSync(path.join(PUB, 'version.json')); const k = await press(); ok(k.state === 'failed' && /مش موجود/.test(k.error) && pid() === p, 'ملف الإصدار مش موجود: ' + k.error);
  },
  async hash() {
    const p = pid(), v = next(installed(), 1), a = forge(v, []); publish(v, { ...a, sha256: 'a'.repeat(64) }); const j = await press();
    ok(j.state === 'failed' && /ناقص/.test(j.error), 'ملف اتغيّر في السكة: ' + j.error); ok(pid() === p && installed() !== v && !left().length, 'ومفيش حاجة وقفت ولا فضلت ' + left());
  },
  async guard() {
    await login(); const m = token; token = 'x'; const c = await api('update', {}).then(() => 200, (e) => e.code); ok(c === 401, 'من غير دخول: ' + c);
    if (process.env.OWNER) { token = (await login(process.env.OWNER)).token; const o = await api('update', {}).then(() => 200, (e) => e.code); ok(o === 403, 'المالك: ' + o); } token = m;
  },
  // التعديل الأول بيدخل والتاني بيقع: كل حاجة ترجع زي ما كانت، والدفتر كمان
  async broken() {
    const was = work(), v0 = installed(), d = dbs(), v = next(v0, 1); publish(v, forge(v, [PROBE, 'select 1 / 0;\n'])); const j = await press(), l = await login().then(() => true, () => false);
    ok(j.state === 'failed' && /رجع للإصدار/.test(j.error), 'إصدار بيقع: ' + j.error); ok(installed() === v0 && (await api('status')).version === v0, 'رجع لـ ' + installed()); ok(!probe() && work() === was, 'والدفتر زي ما كان ' + work());
    ok(l && !left().length && dbs() === d, 'والدخول شغال، ومفيش حاجة فضلت ' + left() + ' ' + dbs()); console.log('     ' + j.steps.join(' ← '));
  },
  // النور قطع والجديد بيغيّر الدفتر، والجديد نفسه مابيقومش: الأيقونة بترجّع اللي كان شغال (LAUNCH=1: من Agza.exe نفسه)
  async cut() {
    const was = work(), v0 = installed(), d = dbs(), v = next(v0, 1), jobF = path.join(ROOT, 'logs/job.json'), job = () => { try { return JSON.parse(fs.readFileSync(jobF, 'utf8')); } catch (e) { return {}; } };
    publish(v, forge(v, [PROBE, 'select pg_sleep(15);\nselect 1 / 0;\n'])); await login(); await api('update', {});
    for (let i = 0; i < 400 && !(/بيحدّث الدفتر/.test(job().step || '') && (() => { try { return probe(); } catch (e) { if (process.env.DBG) console.log(String(e).slice(0, 300)); return false; } })()); i++) await wait(300);
    execFileSync('taskkill.exe', ['/PID', String(job().pid), '/T', '/F']); execFileSync(path.join(ROOT, 'bin/pg/pgsql/bin/pg_ctl.exe'), ['-D', path.join(ROOT, 'pgdata'), '-m', 'immediate', '-w', 'stop']);
    ok(installed() === v && fs.existsSync(path.join(ROOT, 'old/web/version.txt')), 'النور قطع والجديد في نص تعديلات الدفتر');
    const env = { ...process.env, AGZA_NO_WINDOW: '1' }; delete env.PSModulePath;
    if (process.env.LAUNCH) execFileSync(path.join(ROOT, 'Agza.exe'), [], { env }); else execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(ROOT, 'web/agza/setup/update.ps1'), '-Undo'], { env, stdio: 'ignore' });
    for (let i = 0; i < 300 && !(job().state === 'failed' && installed() === v0); i++) await wait(400); const l = await login().then(() => true, (e) => String(e));
    ok(installed() === v0 && l === true && (await api('status')).version === v0, 'رجع لـ ' + installed() + ' ' + l + ' ' + job().error); ok(!probe() && work() === was, 'والدفتر زي ما كان ' + work()); ok(!left().length && dbs() === d, 'ومفيش حاجة فضلت ' + left() + ' ' + dbs());
  },
  // إصدار ملفاته ناقصة: مايوقفش البرنامج أصلًا
  async torn() {
    const p = pid(), v = next(installed(), 1), f = 'update-app-' + v + '.zip'; forge(v, []); fs.rmSync(path.join(tree, 'web/agza/setup/start.ps1')); fs.rmSync(path.join(PUB, f)); execFileSync(TAR, ['-a', '-cf', path.join(PUB, f), '-C', tree, 'web', 'Agza.exe', 'Agza32.exe']);
    publish(v, { file: f, size: fs.statSync(path.join(PUB, f)).size, sha256: sha(path.join(PUB, f)) }); const j = await press(); ok(j.state === 'failed' && /ناقص/.test(j.error) && pid() === p, 'ملفات ناقصة: ' + j.error + ' ' + left()); ok(!left().length, 'ومفيش حاجة فضلت');
  },
  async good() {
    const v0 = installed(), v = next(v0, 1), d = dbs(), was = work().split('|'), t = Date.now(); publish(v, forge(v, [PROBE])); const ed = path.join(ROOT, 'web/agza/edition.js'), tag = fs.statSync(ed), et = (await fetch(BASE + '/agza/edition.js')).headers.get('etag'), lics = sql("select count(*) from ph.maint_log where what like 'تحديث البرنامج%'");
    let steps = '';
    if (process.env.SCREEN) steps = await screen(v0, v); else { const j = await press(); ok(j.state === 'done' && j.result.version === v, 'التحديث: ' + (j.error || j.result.version)); steps = j.steps.join(' ← '); }
    console.log('     ' + steps + ' (' + Math.round((Date.now() - t) / 1000) + ' ثانية)'); await login(); const s = await api('status'), now = work().split('|');
    ok(installed() === v && s.version === v && fs.readFileSync(path.join(ROOT, 'conf/version.txt'), 'utf8').trim() === v, 'الإصدار ' + s.version); ok(probe() && Number(now[3]) === Number(was[3]) + 1, 'تعديلات الدفتر دخلت'); ok(now.slice(0, 3).join() === was.slice(0, 3).join() && now[4] === was[4], 'والشغل زي ما هو ' + now.join('|'));
    ok(!left().length && dbs() === d, 'ومفيش حاجة فضلت ' + left() + ' ' + dbs()); ok(Number(sql("select count(*) from ph.maint_log where what like 'تحديث البرنامج%'")) === Number(lics) + 1, 'واتكتب في سجل الصيانة');
    const e2 = await fetch(BASE + '/agza/edition.js', { headers: { 'If-None-Match': et } }); ok(e2.status === 200 && (await e2.text()).includes(v), 'والمتصفح بياخد الصفحات الجديدة (الحجم ' + tag.size + ' ← ' + fs.statSync(ed).size + ')');
    ok((await fetch(BASE + '/store/img/' + (fs.readdirSync(path.join(ROOT, 'web/store/img')).find((x) => x !== 'id.txt') || 'none'))).status === 200, 'وصور الأصناف مكانها');
  },
  // المحركات والصور اتغيّروا (فولدرين كبار): الملفات اللي البناء طلّعها بجد
  async parts() {
    if (!PARTS) return; const V = JSON.parse(fs.readFileSync(path.join(PARTS, 'version.json'), 'utf8')), v = next(installed(), 1), was = work(), n = fs.readdirSync(path.join(ROOT, 'web/store/img')).length;
    for (const k of ['engines', 'photos']) fs.copyFileSync(path.join(PARTS, V[k].file), path.join(PUB, V[k].file)); for (const d of ['bin', 'web/store/img']) fs.writeFileSync(path.join(ROOT, d, 'id.txt'), 'old');
    publish(v, forge(v, [PROBE]), { engines: V.engines, photos: V.photos }); const j = await press(); ok(j.state === 'done', 'المحركات والصور: ' + (j.error || 'تمام')); console.log('     ' + j.steps.filter((x) => !/ميجا/.test(x)).join(' ← '));
    ok(idOf('bin') === V.engines.id && idOf('web/store/img') === V.photos.id, 'البصمتين الجداد مكانهم'); await login(); const w0 = was.split('|'), w1 = work().split('|'), m = fs.readdirSync(path.join(ROOT, 'web/store/img')).length; ok(w1.slice(0, 3).join() === w0.slice(0, 3).join() && w1[4] === w0[4] && Number(w1[3]) === Number(w0[3]) + 1, 'والشغل زي ما هو وتعديل الدفتر دخل: ' + was + ' ← ' + w1.join('|')); ok(m === n && !left().length, 'والصور كلها مكانها: ' + n + ' ← ' + m + ' ' + left());
  },
};
async function screen(v0, v) {
  const { chromium } = require('playwright'), b = await chromium.launch({ channel: process.env.CHANNEL || 'chrome' }), p = await (await b.newContext({ viewport: { width: 1366, height: 700 } })).newPage(), seen = [], errs = []; p.on('pageerror', (e) => errs.push(e.message)); const shot = (n) => OUT ? p.screenshot({ path: path.join(OUT, 'update-' + n + '.png') }) : 0;
  await p.goto(BASE + '/agza.html'); await p.fill('#loginUser', 'fix1'); await p.fill('#loginPass', PASS); await p.press('#loginPass', 'Enter'); await p.waitForSelector('.lk-tiles'); await shot('0'); await p.keyboard.press('4'); await p.waitForSelector('.lk-prog');
  let n = 0; for (let i = 0; i < 1500; i++) { const t = await p.evaluate(() => { const e = document.querySelector('.lk-prog ~ .lk-note'), h = document.querySelector('.lk h1'); return e ? e.textContent : 'شاشة: ' + (h ? h.textContent : document.title); }).catch(() => ''); if (t && seen[seen.length - 1] !== t) { seen.push(t); if (n < 6) await shot(++n); } if (/^شاشة/.test(t)) break; await wait(250); }
  await p.waitForSelector('.lk-tiles', { timeout: 30000 }).catch(() => 0); await shot('end'); const note = await p.$eval('.lk .lk-note.ok', (e) => e.textContent).catch(() => '');
  ok(note.includes(v) && await p.evaluate(() => window.AGZA_EDITION.version) === v, 'الشاشة رجعت لوحدها: ' + note); ok(!errs.length, 'من غير غلط في الصفحة ' + errs.join(' | '));
  publish(v, none('')); await p.keyboard.press('4'); await p.waitForSelector('text=عندك آخر إصدار', { timeout: 30000 }); await shot('same'); await p.keyboard.press('Enter'); await p.waitForSelector('.lk-tiles'); ok(!(await p.$('.lk .lk-note.ok')), 'ودوسة تانية: عندك آخر إصدار'); await b.close(); return seen.join(' ← ');
}
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(PUB, path.basename(q.url)); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(r); }); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  fs.writeFileSync(path.join(ROOT, 'product.json'), JSON.stringify({ ...JSON.parse(had), update: 'http://127.0.0.1:' + srv.address().port + '/version.json' }, null, 2));
  try { for (const k of (process.env.ONLY || Object.keys(CASES).join(',')).split(',')) { console.log('== ' + k); if (k === 'parts' || k === 'good') sql('drop table if exists ph.upd_probe; delete from ph.schema_migrations where version like \'2999%\''); try { await CASES[k](); } catch (e) { ok(false, k + ': ' + (e.stack || e)); } } }
  finally { fs.writeFileSync(path.join(ROOT, 'product.json'), had); sql("drop table if exists ph.upd_probe; delete from ph.schema_migrations where version like '2999%'"); srv.close(); fs.rmSync(T, { recursive: true, force: true }); }
  console.log(bad ? bad + ' FAIL' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
