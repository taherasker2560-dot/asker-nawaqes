// Migration 202612300400 (owner 2026-12-30): the spoken sentence about customers' messages names the screen as it is called now, «رسايل العملاء».
// RUNS the real function on an in-memory Postgres: one customer = the sentence as before, two or more = the new name, nothing else changed.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const dir=path.join(__dirname,'..','supabase','migrations');
const read=f=>fs.readFileSync(path.join(dir,f),'utf8').replace(/\r/g,'');
const sql=read('202612300400_ar_sync_news_care_name.sql');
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
 // without the live function's sentence the migration stops and changes nothing
 await db.exec(`CREATE FUNCTION public.ar_sync_news(p_key text, p_peek boolean DEFAULT false) RETURNS public."text/plain" LANGUAGE sql AS $$ select ''::public."text/plain" $$;`);
 await assert.rejects(()=>db.exec(sql),/stop and look/);
 await db.exec('DROP FUNCTION public.ar_sync_news(text, boolean)');
 await db.exec(base);await db.exec(read('202612300100_ar_laptop_silent_night.sql'));
 const def=async()=>(await db.query(`select pg_get_functiondef('public.ar_sync_news(text, boolean)'::regprocedure) d`)).rows[0].d;
 const say=async names=>{
  await db.exec('DELETE FROM public.ar_chats');
  for(const [i,n] of names.entries())await db.query(`insert into public.ar_chats(id,name,waiting,last_from,last_at) values ($1,$2,1,'customer',now())`,['00000000-0000-4000-8000-00000000000'+i,n]);
  return (await db.query(`select public.ar_sync_news($1,false) r`,[PHONE])).rows[0].r;
 };
 const before=await def(),one=await say(['سامية']);
 assert.match(one,/رسالة جديدة من عميل في الرسايل، من سامية/);assert.match(await say(['سامية','هدى']),/2 عملاء كتبولك في الرسايل، شوف خدمة العملاء/);
 await db.exec(sql);const after=await def();await db.exec(sql);assert.equal(await def(),after,'applied twice: the same');
 assert.notEqual(after,before);assert.equal(after.replace(' عملاء كتبولك، شوف رسايل العملاء',' عملاء كتبولك في الرسايل، شوف خدمة العملاء'),before,'nothing else of the function changed');
 assert.equal(await say(['سامية']),one,'one customer: as before');
 const two=await say(['سامية','هدى']);assert.match(two,/2 عملاء كتبولك، شوف رسايل العملاء/);assert.doesNotMatch(two,/خدمة العملاء/);
 console.log('sync-news-care-name ok');
})().catch(e=>{console.error(e);process.exit(1)});
