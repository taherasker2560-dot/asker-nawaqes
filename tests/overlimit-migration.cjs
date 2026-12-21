// Migration 202612212300 (owner 2026-12-21: a voice alert on the phone when an account over its limit moves, «من غير اسم»). RUNS the real trigger on an
// in-memory Postgres with just the tables it touches: a new movement of an over-limit credit account makes one notification (name, no money) and one spoken
// line (no name, no money); limit 0, under the limit, delivery customers, edited or old movements say nothing; several accounts in one sync = one of each;
// and a failure in the alert never breaks the sync. Made-up data only.
const { PGlite } = require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const OWNER = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c';
const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '202612212300_ar_overlimit_alerts.sql'), 'utf8');
const code = sql.replace(/--.*$/gm, '');
assert.doesNotMatch(code, /drop table|truncate|drop function|drop column/i, 'nothing existing is dropped');
assert.doesNotMatch(sql, /البوت/, '«السيستم», never the old word');
assert.equal((code.match(/security definer\s+set search_path to ''/g) || []).length, 2);
assert.match(code, /revoke all on function public\.ar_work_what\(text\) from public, anon, authenticated;/);
assert.match(code, /revoke all on function public\.ar_overlimit_moves\(\) from public, anon, authenticated;/);
assert.match(code, /exception when others then/, 'the alert can never break the sync');

(async () => {
  const db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE public.ar_customers(id bigint PRIMARY KEY, name text, credit_limit numeric, balance numeric, kind text);
    CREATE TABLE public.ar_customer_moves(id bigint PRIMARY KEY, customer_id bigint, at timestamp, kind text, balance numeric);
    CREATE TABLE public.ar_laptop_news(id bigint generated always as identity PRIMARY KEY, at timestamptz default now(), kind text, body text, said_at timestamptz);
    CREATE TABLE public.ar_work_alerts(id bigint generated always as identity PRIMARY KEY, kind text NOT NULL CONSTRAINT ar_work_alerts_kind_check CHECK (kind in ('photos','expiry','prepared')),
      for_owner boolean NOT NULL default false, perms text[] NOT NULL default '{}', title text NOT NULL, body text NOT NULL, say text NOT NULL default '', tab text NOT NULL default '',
      dedupe text unique, created_at timestamptz NOT NULL default now(), pushed_at timestamptz);
    CREATE TABLE public.ar_chat_staff_push(endpoint text PRIMARY KEY, user_id uuid);
    CREATE TABLE public.ar_staff(user_id uuid PRIMARY KEY, active boolean, perms text[]);`);
  await db.exec(sql);
  await db.exec(sql); // applied twice: safe
  await db.exec(`INSERT INTO public.ar_customers VALUES
    (1,'سامي التجربة',1000,1200,null),(2,'هدى التجربة',500,900,'credit'),(3,'بلا حد',0,9000,null),(4,'توصيل التجربة',100,500,'pickup'),
    (5,'تحت الحد',1000,400,null),(6,'رابع',100,200,null),(7,'خامس',100,200,null);`);
  const at = (hoursAgo) => `(now() at time zone 'Africa/Cairo') - interval '${hoursAgo} hours'`;
  const move = (id, cust, kind, balance, hoursAgo = 0.2) => `(${id},${cust},${at(hoursAgo)},'${kind}',${balance})`;
  const ins = (...rows) => db.exec(`INSERT INTO public.ar_customer_moves VALUES ${rows.join(',')}
    ON CONFLICT (id) DO UPDATE SET balance = excluded.balance, kind = excluded.kind;`);
  const alerts = async () => (await db.query(`select kind,for_owner,title,body,say,tab,open_view from public.ar_work_alerts order by id`)).rows;
  const news = async () => (await db.query(`select body from public.ar_laptop_news where kind='overlimit' order by id`)).rows.map((r) => r.body);
  const said = () => db.exec(`update public.ar_laptop_news set said_at = now() where said_at is null`);

  // nothing for: no limit, under the limit, a delivery customer, a movement older than a day
  await ins(move(101, 3, 'sale', 9000), move(102, 5, 'sale', 400), move(103, 4, 'sale', 500), move(104, 1, 'sale', 1200, 30));
  assert.deepEqual(await alerts(), []);
  assert.deepEqual(await news(), []);
  // exactly at the limit is not over it
  await ins(move(105, 1, 'payment', 1000));
  assert.deepEqual(await alerts(), []);

  // one new sale over the limit: the notification names him, the voice does not
  await ins(move(110, 1, 'sale', 1200));
  assert.deepEqual(await alerts(), [{ kind: 'overlimit', for_owner: true, title: 'حساب معدّي الحد اتحرك', body: 'سامي التجربة: فاتورة بيع', say: '', tab: 'customers', open_view: '1' }]);
  assert.deepEqual(await news(), ['حساب معدّي الحد اتحرك']);
  for (const line of await news()) assert.doesNotMatch(line, /سامي|[0-9٠-٩]|جنيه/, 'the spoken line has no name and no number');

  // an edited movement (the same id again) is not new
  await ins(move(110, 1, 'sale', 1300));
  assert.equal((await alerts()).length, 1);
  // a payment that leaves him over the limit is a movement too; the spoken line already waiting is not added twice
  await ins(move(111, 1, 'payment', 1100));
  assert.equal((await alerts()).length, 2);
  assert.equal((await alerts())[1].body, 'سامي التجربة: دفعة');
  assert.deepEqual(await news(), ['حساب معدّي الحد اتحرك'], 'one waiting sentence is enough');
  await said();
  await ins(move(112, 2, 'return', 900));
  assert.equal((await alerts())[2].body, 'هدى التجربة: مرتجع');
  assert.equal((await news()).length, 2, 'said once, the next movement says it again');

  // two movements of one account in one sync
  await said();
  await ins(move(120, 1, 'sale', 1150, 0.5), move(121, 1, 'sale', 1250, 0.1));
  assert.equal((await alerts())[3].body, 'سامي التجربة: 2 حركات');
  assert.equal((await alerts())[3].open_view, '1');

  // several accounts in one sync: one notification and one sentence, the tap opens «عدّوا الحد»
  await said();
  await ins(move(130, 1, 'sale', 1250, 0.4), move(131, 2, 'sale', 900, 0.3), move(132, 6, 'sale', 200, 0.2), move(133, 7, 'sale', 200, 0.1));
  const many = (await alerts())[4];
  assert.equal(many.title, 'حسابات معدّية الحد اتحركت');
  assert.equal(many.body, 'خامس، رابع، هدى التجربة وكمان 1', 'the latest three by name, the rest counted');
  assert.equal(many.open_view, 'over');
  assert.equal((await news()).at(-1), 'حسابات معدّية الحد اتحركت');

  // the same movements deleted and sent again are not told again
  const before = (await alerts()).length;
  await db.exec(`delete from public.ar_customer_moves where id in (130,131,132,133)`);
  await ins(move(130, 1, 'sale', 1250, 0.4), move(131, 2, 'sale', 900, 0.3), move(132, 6, 'sale', 200, 0.2), move(133, 7, 'sale', 200, 0.1));
  assert.equal((await alerts()).length, before);

  // the push asks what it was about: the owner's phone gets the words and where to go
  await db.exec(`insert into public.ar_chat_staff_push values ('https://push.example/owner','${OWNER}');
    update public.ar_work_alerts set pushed_at = now() where id = (select max(id) from public.ar_work_alerts);`);
  const what = (await db.query(`select public.ar_work_what('https://push.example/owner') r`)).rows[0].r;
  assert.equal(what.tab, 'customers');
  assert.equal(what.view, 'over');
  assert.equal(what.title, 'حسابات معدّية الحد اتحركت');

  // a broken alert table never stops the laptop's sync
  await db.exec(`drop table public.ar_laptop_news`);
  await ins(move(200, 1, 'sale', 1400));
  assert.equal((await db.query(`select count(*)::int n from public.ar_customer_moves where id = 200`)).rows[0].n, 1);
  console.log('overlimit migration ok');
})().catch((e) => { console.error(e); process.exit(1); });
