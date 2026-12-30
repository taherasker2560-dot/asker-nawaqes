// Migration 202612300100 (owner 2026-12-30: «وقف طلب التحديث بعد ١٢ فى الشتا و بعد ٢ فى الصيف», then «عدله»): the phone no longer says
// «اللاب ما بعتش حاجة» about a laptop that is alive and only quiet at night. RUNS the real function on an in-memory Postgres with a
// pretend clock: alive at 9:00 = silence, dead = said as before, alive but nothing since the opening for 6 hours = said, winter and summer.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const dir=path.join(__dirname,'..','supabase','migrations');
const read=f=>fs.readFileSync(path.join(dir,f),'utf8').replace(/\r/g,'');
const sql=read('202612300100_ar_laptop_silent_night.sql');
const base=read('202612021500_ar_sync_news_no_amount.sql').replace(/^[\s\S]*?(?=CREATE OR REPLACE FUNCTION public\.ar_sync_news)/i,'');
const PHONE='cd'.repeat(32),HASH=crypto.createHash('sha256').update(PHONE).digest('hex');
(async()=>{
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated;
 CREATE DOMAIN public."text/plain" AS text;
 CREATE TABLE public.ar_inbox_keys(key_hash text PRIMARY KEY);
 CREATE TABLE public.ar_sync_keys(key_hash text PRIMARY KEY, last_used_at timestamptz);
 CREATE TABLE public.ar_hub_watch(id int PRIMARY KEY, at timestamptz, open boolean, stuck_since timestamptz, stuck_seen timestamptz);
 CREATE TABLE public.ar_sync_alerts(kind text PRIMARY KEY, said_at timestamptz);
 CREATE TABLE public.ar_laptop_news(id bigint generated always as identity PRIMARY KEY, kind text, body text, said_at timestamptz);
 CREATE TABLE public.ar_laptop_beat(kind text PRIMARY KEY, at timestamptz);
 CREATE TABLE public.ar_sync_log(id bigint generated always as identity PRIMARY KEY, at timestamptz, dry_run boolean, status text, announced_at timestamptz, data_at text);
 CREATE TABLE public.ar_store_orders(id bigint PRIMARY KEY, announced_at timestamptz, status text, items jsonb, customer_name text, total numeric, rx_paths text[]);
 CREATE TABLE public.ar_chats(id uuid PRIMARY KEY, name text, waiting int, last_from text, last_at timestamptz, announced_at timestamptz);
 CREATE TABLE public.ar_inbox(id uuid PRIMARY KEY, via text, announced_at timestamptz, received_at timestamptz, supplier text, sure int);
 CREATE TABLE public.ar_stock(data_at text);
 CREATE TABLE public.ar_presence(id int PRIMARY KEY, at_pharmacy boolean, since timestamptz, checked_at timestamptz);
 CREATE TABLE public.ar_notes(id bigint generated always as identity PRIMARY KEY, text text, place text, status text, created_at timestamptz);
 INSERT INTO public.ar_inbox_keys VALUES ('${HASH}');`);
 // without the live function's line the migration stops and changes nothing
 await db.exec(`CREATE FUNCTION public.ar_sync_news(p_key text, p_peek boolean DEFAULT false) RETURNS public."text/plain" LANGUAGE sql AS $$ select ''::public."text/plain" $$;`);
 await assert.rejects(()=>db.exec(sql),/stop and look/);
 await db.exec('DROP FUNCTION public.ar_sync_news(text, boolean)');
 await db.exec(base);
 const def=async()=>(await db.query(`select pg_get_functiondef('public.ar_sync_news(text, boolean)'::regprocedure) d`)).rows[0].d;
 const before=await def();
 // the pretend clock: the function's now() becomes test_now() (the test's copy only)
 await db.exec(`CREATE TABLE public.clock(t timestamptz); INSERT INTO public.clock VALUES (now());
 CREATE FUNCTION public.test_now() RETURNS timestamptz LANGUAGE sql STABLE AS $$ select t from public.clock $$;`);
 const pretend=async()=>db.exec((await def()).replaceAll('now()','public.test_now()'));
 // at: Cairo clock of the phone's question; beat / sent: hours before it of the laptop's last heartbeat and last send
 const ask=async(at,beat,sent)=>{
  await db.exec(`DELETE FROM public.ar_sync_log; DELETE FROM public.ar_sync_alerts; DELETE FROM public.ar_hub_watch;
   UPDATE public.clock SET t = timestamp '${at}' at time zone 'Africa/Cairo';
   INSERT INTO public.ar_sync_alerts SELECT 'data', t FROM public.clock;
   INSERT INTO public.ar_sync_log(at,dry_run,status,announced_at) SELECT t - interval '${sent} hours', false, s, t FROM public.clock, unnest(array['ok','STORE_OK']) s;`);
  if(beat!==null)await db.exec(`INSERT INTO public.ar_hub_watch SELECT 1, t - interval '${beat} hours', false, null, null FROM public.clock`);
  return (await db.query(`select public.ar_sync_news($1,false) r`,[PHONE])).rows[0].r;
 };
 const SAID=h=>`تنبيه: اللاب ما بعتش حاجة من ${h} ساعة، شوف اللابتوب`;
 // BEFORE: the false warning at nine in the morning
 await pretend();
 assert.equal(await ask('2027-01-05 09:00',0.05,9.1),SAID(9),'the old function warns about a healthy laptop');
 // AFTER, applied twice
 await db.exec(before);await db.exec(sql);const after=await def();await db.exec(sql);assert.equal(await def(),after,'applied twice: the same');
 const plain=s=>s.replace(/interval '6 hours'\n\s+-- a laptop that is alive[\s\S]*?at time zone 'Africa\/Cairo'\) then/,"interval '6 hours' then");
 assert.notEqual(after,before);assert.equal(plain(after),before,'nothing else of the function changed');
 await pretend();
 for(const [at,beat,sent,want,why] of [
  ['2027-01-05 09:00',0.05,9.1,'','winter morning, alive: silence'],
  ['2027-01-05 06:10',0.05,6.2,'','winter night, alive'],
  ['2027-07-06 09:00',0.05,7.0,'','summer morning, alive'],
  ['2027-01-05 14:59',0.05,15,'','alive, not 6 hours since the opening yet'],
  ['2027-01-05 15:00',0.05,15,SAID(15),'alive but nothing since the opening for 6 hours'],
  ['2027-07-06 15:00',0.05,13,SAID(13),'the same in summer time'],
  ['2027-01-05 20:00',0.05,6.5,SAID(6),'alive, stopped in the working day'],
  ['2027-01-08 15:00',0.05,15.2,'','Friday opens at 15:00: silence'],
  ['2027-01-08 21:00',0.05,21.2,SAID(21),'Friday, 6 hours after the opening'],
  ['2027-01-05 09:00',4,9.1,SAID(9),'the laptop itself is off since the night: said as before'],
  ['2027-01-05 09:00',0.6,9.1,SAID(9),'silent for over 30 minutes'],
  ['2027-01-05 09:00',null,9.1,SAID(9),'no heartbeat row at all'],
  ['2027-01-05 12:00',4,5.5,'','under 6 hours: silence, as before'],
 ])assert.equal(await ask(at,beat,sent),want,`${at} beat ${beat} sent ${sent}: ${why}`);
 // said once, then not again within 6 hours
 await ask('2027-01-05 09:00',4,9.1);
 assert.equal((await db.query(`select public.ar_sync_news($1,false) r`,[PHONE])).rows[0].r,'','not repeated');
 await assert.rejects(()=>db.query(`select public.ar_sync_news($1,false)`,['ef'.repeat(32)]),/bad key/);
 console.log('sync-news-night-stop ok');
})().catch(e=>{console.error(e);process.exit(1)});
