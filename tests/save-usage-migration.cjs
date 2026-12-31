// Less use of the free server (owner 2026-12-31): migration 202612311400 on an in-memory Postgres.
// The laptop's one waiting question, the date that moves with every change the page shows, and the open page's look of every minute in one answer. Made-up data only.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const read=(n)=>fs.readFileSync(path.join(__dirname,'..','supabase','migrations',n+'.sql'),'utf8');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',STAFF='00000000-0000-4000-8000-0000000000f1';
const sha=(k)=>crypto.createHash('sha256').update(k).digest('hex');
const PHONE='c'.repeat(64),LAPTOP='d'.repeat(64),BAD='b'.repeat(64);
(async()=>{
 const db=new PGlite();
 const own=(t)=>`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY; CREATE POLICY own ON ${t} FOR SELECT TO authenticated USING ((SELECT auth.uid()) = '${OWNER}'::uuid);`;
 const TABLES={ar_customers:'id bigint primary key, balance numeric(14,2) not null default 0, last_at timestamp, kind text not null default \'credit\'',
  ar_documents:'id bigint primary key, status text',ar_store_orders:'id bigint primary key, status text',ar_chats:'id bigint primary key, waiting int not null default 0',
  ar_invoice_reviews:'id bigint primary key, status text',ar_robot_reports:'id bigint primary key, job text, status text',
  ar_pay_orders:'id bigint primary key, status text, approved_at timestamptz, robot text, amount numeric',ar_waitlist:'id bigint primary key, status text',
  ar_notes:'id bigint primary key, text text, place text, status text, created_at timestamptz default now(), done_at timestamptz',
  ar_presence:'id int primary key, at_pharmacy boolean, since timestamptz, checked_at timestamptz',
  ar_sync_log:'id bigint generated always as identity, at timestamptz, data_at text, status text, dry_run boolean',
  ar_inbox:'id bigint primary key, received_at timestamptz, sender text, supplier text, kind text, file_path text, status text, error text, rows jsonb, sure int, review int, maybe text[], hidden_at timestamptz, via text'};
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
 CREATE SCHEMA storage; GRANT USAGE ON SCHEMA public, auth, storage TO anon, authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
 CREATE TABLE storage.objects(bucket_id text, name text, metadata jsonb, updated_at timestamptz default now()); GRANT SELECT ON storage.objects TO authenticated; ${own('storage.objects')}
 CREATE TABLE public.ar_stock(item_id bigint primary key, name text not null, arabic_name text, price numeric, packs numeric not null default 0, units numeric not null default 0, parts int, exp_near date, other jsonb not null default '[]', seen_run text, updated_at timestamptz not null default now());
 CREATE TABLE public.ar_store_items(id bigint primary key, name text not null, arabic_name text, price numeric, popular_rank int, updated_at timestamptz not null default now());
 CREATE TABLE public.ar_store_generic(item_id bigint primary key, gkey text not null, confident boolean not null default true, ingredients text not null, form text not null, updated_at timestamptz not null default now());
 CREATE TABLE public.ar_names(name_key text primary key, english_name text not null, arabic_name text not null, status text not null default 'suggested', updated_at timestamptz not null default now(), spoken_name text);
 CREATE TABLE public.ar_item_cancel_sets(kind text primary key, ids text not null, n int not null, updated_at timestamptz not null default now());
 CREATE FUNCTION public.ar_cash_fix_asks() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER AS $$ select case when auth.uid() = '${OWNER}'::uuid then '[{"out":1},{"out":2}]'::jsonb else '[]'::jsonb end $$;`);
 for(const [t,cols] of Object.entries(TABLES)) await db.exec(`CREATE TABLE public.${t}(${cols}); GRANT SELECT ON public.${t} TO authenticated; ${own('public.'+t)}`);
 await db.exec(read('202611150100_ar_adam'));
 await db.exec(`INSERT INTO public.ar_adam_keys(key_hash,role) VALUES ('${sha(PHONE)}','phone'),('${sha(LAPTOP)}','laptop')`);
 const sql=read('202612311400_ar_save_usage');await db.exec(sql);await db.exec(sql); // applied twice: safe
 const one=async(q,p=[])=>(await db.query(q,p)).rows[0];
 const as=async(who,q,p=[])=>{await db.exec(`SELECT set_config('test.uid','${who==='owner'?OWNER:who==='staff'?STAFF:''}',false); SET ROLE ${who==='anon'?'anon':'authenticated'}`);try{return (await db.query(q,p)).rows[0]}finally{await db.exec('RESET ROLE')}};

 // ---- the laptop waits
 const wait=async(key,s)=>{const t=Date.now();const r=(await as('anon','SELECT public.ar_adam_wait($1,$2) r',[key,s])).r;return {r,ms:Date.now()-t}};
 for(const k of [BAD,PHONE]){const w=await wait(k,5);assert.deepEqual(w.r,{ok:false,error:'key'});assert.ok(w.ms<1500,'a wrong key does not wait')}
 let w=await wait(LAPTOP,1);assert.equal(w.r,null,'nothing was asked');assert.ok(w.ms>=900,'it waited: '+w.ms);
 assert.equal((await one(`SELECT laptop_seen_at > now() - interval '30 seconds' AS here FROM public.ar_adam_state`)).here,true,'the laptop is seen');
 const id=(await as('anon','SELECT public.ar_adam_ask($1,$2,$3) r',[PHONE,'t1','سؤال تجربة'])).r.id;
 w=await wait(LAPTOP,20);assert.equal(w.r.id,id);assert.equal(w.r.body,'سؤال تجربة');assert.ok(w.ms<1500,'a request that is there is taken at once: '+w.ms);
 w=await wait(LAPTOP,0);assert.equal(w.r,null,'taken once');

 // ---- the date moves with what the page shows, and only then
 const OLD='2026-01-01 00:00:00+00';
 await db.exec(`INSERT INTO public.ar_stock(item_id,name,packs,updated_at) VALUES (1,'ALFA 10MG',2,'${OLD}'); INSERT INTO public.ar_store_items(id,name,price,updated_at) VALUES (1,'ALFA 10MG',5,'${OLD}'); INSERT INTO public.ar_store_generic VALUES (1,'g1',true,'alfa 10','tab','${OLD}');`);
 const moved=async(t,set)=>{const k=t==='ar_store_items'?'id':'item_id';await db.exec(`UPDATE public.${t} SET updated_at='${OLD}'`);await db.exec(`UPDATE public.${t} SET ${set} WHERE ${k}=1`);return (await one(`SELECT updated_at > '2026-06-01' AS m FROM public.${t}`)).m};
 for(const s of ["arabic_name='ألفا'",'price=6','packs=3','units=1','parts=2',"exp_near='2027-05-01'","other='[{\"store\":\"x\"}]'","name='ALFA 10MG TAB'"]) assert.equal(await moved('ar_stock',s),true,'ar_stock '+s);
 for(const s of ["seen_run='r2'",'packs=3',"arabic_name='ألفا'"]) assert.equal(await moved('ar_stock',s),false,'ar_stock unchanged '+s);
 for(const s of ["arabic_name='ألفا'",'price=6',"name='ALFA 10MG TAB'"]) assert.equal(await moved('ar_store_items',s),true,'ar_store_items '+s);
 assert.equal(await moved('ar_store_items','popular_rank=4'),false,'a rank is not on the page');

 for(const s of ["gkey='g2'",'confident=false',"ingredients='alfa 20'","form='cap'"]) assert.equal(await moved('ar_store_generic',s),true,'ar_store_generic '+s);
 // a name written by a phone with a wrong clock carries the server's date; a list sent again the same keeps its own
 await db.exec(`INSERT INTO public.ar_names VALUES ('ALFA','ALFA','ألفا','approved','${OLD}',null)`);const nm=async()=>(await one(`SELECT updated_at > now() - interval '1 minute' AS now, updated_at::text AS t FROM public.ar_names`));
 assert.equal((await nm()).now,true);await db.exec(`UPDATE public.ar_names SET arabic_name='ألفا ١', updated_at='${OLD}'`);assert.equal((await nm()).now,true);
 await db.exec(`UPDATE public.ar_names SET updated_at='${OLD}'`);assert.equal((await nm()).now,false,'nothing of the name changed');
 await db.exec(`INSERT INTO public.ar_item_cancel_sets VALUES ('idle','1,2',2,'${OLD}')`);const cs=async(ids)=>{await db.exec(`INSERT INTO public.ar_item_cancel_sets AS s VALUES ('idle','${ids}',2,now()) ON CONFLICT (kind) DO UPDATE SET ids=excluded.ids, n=excluded.n, updated_at=now()`);return (await one(`SELECT updated_at > '2026-06-01' AS m FROM public.ar_item_cancel_sets`)).m};
 assert.equal(await cs('1,2'),false,'the same list keeps its date');assert.equal(await cs('1,3'),true);

 // ---- the page's look of every minute
 await db.exec(`INSERT INTO public.ar_customers VALUES (1,100,'2026-01-05 10:00','credit'),(2,50.5,'2026-01-06 10:00','credit'),(3,70,now(),'credit'),(4,0.2,'2026-01-05 10:00','credit'),(5,90,'2026-01-05 10:00','pickup');
  INSERT INTO public.ar_documents VALUES (1,'new'),(2,'done'); INSERT INTO public.ar_store_orders VALUES (1,'new'),(2,'new'),(3,'done'); INSERT INTO public.ar_chats VALUES (1,2),(2,0);
  INSERT INTO public.ar_invoice_reviews VALUES (1,'ready'),(2,'done'); INSERT INTO public.ar_robot_reports VALUES (1,'sales','open'),(2,'purchases','open'),(3,'purchases_reject','open'),(4,'sales','done');
  INSERT INTO public.ar_pay_orders VALUES (1,'waiting',null,null,5),(2,'matched',now(),null,6),(3,'approved',now(),'asked',7);
  INSERT INTO public.ar_notes VALUES (1,'ملاحظة','any','open',now(),null),(2,'خلصت','any','done',now(),now()),(3,'قديمة','any','done',now()-interval '9 days',now()-interval '8 days'),(4,'اتشالت','any','cancelled',now(),null);
  INSERT INTO public.ar_presence VALUES (1,true,now(),now());
  INSERT INTO public.ar_sync_log(at,data_at,status,dry_run) VALUES (now()-interval '3 hours','A','ok',false),(now()-interval '1 hour','B','STORE_OK',false),(now(),'C','ok',true);
  INSERT INTO storage.objects VALUES ('asker-private','alerts/alerts.json','{"eTag":"e1"}'),('other','alerts/alerts.json','{"eTag":"no"}'),('asker-private','robot/stop_1.json','{"eTag":"r"}'); INSERT INTO storage.objects VALUES ('asker-private','day/old.json','{"eTag":"o"}',now()-interval '9 days');
  INSERT INTO public.ar_inbox(id,received_at,sender,status,rows,sure) VALUES (1,now(),'مخزن','new','[{"a":1}]',1),(2,now()-interval '9 days','مخزن','seen','[]',1);`);
 const pulse=async(who='owner',cut='2026-06-01T00:00:00')=>(await as(who,'SELECT public.ar_page_pulse($1) r',[cut])).r;
 const p=await pulse();
 assert.equal(p.ok,true);assert.deepEqual([p.docs,p.store,p.care,p.review,p.fix,p.wait],[1,2,1,1,2,false]);
 assert.deepEqual(p.old,{n:2,amount:150.5});assert.deepEqual(p.jobs.sort(),['purchases','purchases_reject','sales']);
 assert.deepEqual(p.pay.map(x=>x.status).sort(),['approved','waiting']);assert.ok(!('amount' in p.pay[0]),'no money where it is not needed');
 assert.deepEqual(p.notes.map(n=>n.id).sort(),[1,2]);assert.equal(p.presence.at_pharmacy,true);
 assert.equal(p.sync.n,2);assert.equal(p.sync.row.data_at,'B');assert.equal(p.sync.list.data_at,'A');assert.deepEqual(Object.keys(p.files),['alerts/alerts.json']);const f0=p.files['alerts/alerts.json'];assert.match(f0,/^[0-9a-f]{10}$/);assert.equal((await pulse()).files['alerts/alerts.json'],f0);
 await db.exec(`UPDATE storage.objects SET metadata='{"eTag":"e2"}' WHERE bucket_id='asker-private' AND name='alerts/alerts.json'`);assert.notEqual((await pulse()).files['alerts/alerts.json'],f0,'another copy = another word');
 // the word of «الوارد» changes with what the list shows, not with the rest
 const word=async()=>(await pulse()).inbox;const w0=await word();assert.match(w0,/^[0-9a-f]{32}$/);assert.equal(await word(),w0);
 await db.exec(`UPDATE public.ar_inbox SET status='x' WHERE id=2`);assert.equal(await word(),w0,'an old message is not on the list');
 for(const s of ["status='seen'","rows='[{\"a\":2}]'","supplier='مخزن تاني'","maybe='{a,b}'","error='x'",'review=3']){const b=await word();await db.exec(`UPDATE public.ar_inbox SET ${s} WHERE id=1`);assert.notEqual(await word(),b,s)}
 {const b=await word();await db.exec(`INSERT INTO public.ar_inbox(id,received_at,sender,status) VALUES (3,now(),'مخزن','new')`);const c=await word();assert.notEqual(c,b);await db.exec(`UPDATE public.ar_inbox SET hidden_at=now() WHERE id=3`);assert.equal(await word(),b)}
 await db.exec(`INSERT INTO public.ar_waitlist VALUES (1,'arrived')`);assert.equal((await pulse()).wait,true);
 assert.equal((await pulse('owner',null)).ok,true,'with no date: 60 days');
 // row level security stays: somebody else sees nothing, a stranger cannot call it
 const s=await pulse('staff');assert.deepEqual([s.docs,s.store,s.care,s.review,s.fix,s.wait,s.old.n,s.jobs.length,s.pay.length,s.notes.length,s.presence,s.sync.n,s.sync.row],[0,0,0,0,0,false,0,0,0,0,null,0,null]);assert.deepEqual(s.files,{});
 await assert.rejects(as('anon','SELECT public.ar_page_pulse(null) r'),/permission denied/);
 console.log('save-usage-migration: ok');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
