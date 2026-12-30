// كود الرد في الاختبار: مفتاح متألّف بيتكتب في دفتر التجربة بس (auth.config.lic_pub)، والرد بيتحسب هنا زي ما السيرفر بيحسبه.
//   node lic.cjs open   يفتح النسخة اللي في ROOT لو محتاجة كود، ويطبع حالتها.   require: key(sql), reply(code, tag), open(sql)
const c = require('crypto'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const B = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', P = 2n ** 160n - 2n ** 31n - 1n, FILE = process.env.LIC_KEY || path.join(require('os').tmpdir(), 'agza-test-key.txt');
const pow = (b, e) => { let r = 1n; b %= P; while (e > 0n) { if (e & 1n) r = r * b % P; b = b * b % P; e >>= 1n; } return r; };
function secret() { const e = c.createECDH('secp160r1'); if (!fs.existsSync(FILE)) { e.generateKeys(); fs.writeFileSync(FILE, e.getPrivateKey('hex').padStart(42, '0')); } e.setPrivateKey(fs.readFileSync(FILE, 'utf8').trim(), 'hex'); return e; }
exports.pub = () => secret().getPublicKey('hex').slice(2);
exports.key = (sql) => sql("insert into auth.config values ('lic_pub', '" + exports.pub() + "') on conflict (key) do update set value = excluded.value; select auth.lic_recode(id) from auth.lic_asks where done_at is null");
exports.reply = (code, tag) => {
  const x = [...code.slice(0, 32)].reduce((a, k) => a * 32n + BigInt(B.indexOf(k)), 0n), y2 = (x * x * x - 3n * x + 0x1C97BEFC54BD7A8B65ACF89F81D4D4ADC565FA45n) % P, y = pow(y2, (P + 1n) / 4n);
  const h = (v) => v.toString(16).padStart(40, '0'), s = secret().computeSecret(Buffer.from('04' + h(x) + h(y), 'hex')).toString('hex').padStart(40, '0').slice(-40);
  return (BigInt('0x' + c.createHash('sha256').update(s + '|' + code + '|' + tag).digest('hex').slice(0, 15)) % 10000000000n).toString().padStart(10, '0');
};
exports.book = (root) => {
  const g = JSON.parse(fs.readFileSync(path.join(root, 'product.json'), 'utf8'));
  return (q) => execFileSync(path.join(root, 'bin/pg/pgsql/bin/psql.exe'), ['-h', '127.0.0.1', '-p', String(g.pgPort), '-U', 'postgres', '-d', g.db, '-XqAt', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { input: q, env: { ...process.env, PGCLIENTENCODING: 'UTF8', PGPASSWORD: fs.readFileSync(path.join(root, 'secrets/postgres.txt'), 'utf8').trim() }, encoding: 'utf8' }).trim();
};
exports.open = (sql, tag) => { exports.key(sql); const code = sql("select code from auth.lic_asks where purpose = 'open' and done_at is null"); return code ? sql("select ph.lic_activate('" + exports.reply(code, tag || 'S') + "')") : ''; };
if (require.main === module) { const sql = exports.book(process.env.ROOT); if (process.argv[2] === 'open') exports.open(sql, process.argv[3]); console.log(sql('select ph.lic_status()')); }
