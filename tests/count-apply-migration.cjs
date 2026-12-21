// «ظبط الفروقات» (owner 2026-12-05): migration 202612051500 on an in-memory Postgres, after the count it builds on. Only his own signed-in account sends
// the differences or takes them back; a staff counter cannot; the laptop's key can only take one and report on it. «done» applies the count entry.
// Made-up items and people only.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const dir=path.join(__dirname,'..','supabase','migrations');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',CNT='00000000-0000-4000-8000-0000000000d1';
const A='00000000-0000-4000-8000-000000000401',B='00000000-0000-4000-8000-000000000402',C='00000000-0000-4000-8000-000000000403',D='00000000-0000-4000-8000-000000000404';
(async()=>{
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA IF NOT EXISTS auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
 GRANT USAGE ON SCHEMA auth TO anon, authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
 CREATE SCHEMA IF NOT EXISTS storage; CREATE TABLE storage.objects(bucket_id text, name text); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
 CREATE TABLE public.ar_sync_keys(key_hash text PRIMARY KEY, last_used_at timestamptz);
 CREATE TABLE public.ar_store_settings(id int); CREATE TABLE public.ar_store_orders(id bigserial, created_at timestamptz, phone text);`);
 for(const f of ['202611122330_ar_temp_sales.sql','202611130030_ar_temp_sales_kind.sql','202611130200_ar_staff.sql','202611130400_ar_count.sql'])await db.exec(fs.readFileSync(path.join(dir,f),'utf8'));
 const sql=fs.readFileSync(path.join(dir,'202612051500_ar_count_apply.sql'),'utf8');
 await db.exec(sql);await db.exec(sql); // applied twice: safe
 // the guard of 202612212000 only (its other two functions have their own tests)
 const fix=fs.readFileSync(path.join(dir,'202612212000_ar_audit_fixes.sql'),'utf8').replace(/\r\n/g,'\n'),guard=fix.slice(0,fix.indexOf('create or replace function public.ar_invoice_review_publish('));
 await db.exec(guard);await db.exec(guard);
 await db.exec(`GRANT USAGE ON SCHEMA public TO anon, authenticated; GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
  INSERT INTO public.ar_staff(user_id,name,email,perms) VALUES ('${CNT}','جارد تجربة','c1@staff.test','{count}');`); // as Supabase grants: the row rules alone must stop a write
 const KEY='ab'.repeat(32),BAD='cd'.repeat(32);
 await db.query(`insert into public.ar_sync_keys values ($1,null)`,[crypto.createHash('sha256').update(KEY).digest('hex')]);
 const one=async(q,p=[])=>(await db.query(q,p)).rows[0];
 const as=async(role,uid,q,p=[])=>{await db.exec(`set role ${role}; select set_config('test.uid','${uid}',false)`);try{return await one(q,p)}finally{await db.exec(`reset role`)}};
 const add=(id,result,diffs,status='pending')=>db.query(`insert into public.ar_count_entries(id,item_id,item_name,counted_at,created_by,result,diffs,parts,status) values ($1,63476,'ITEM ONE',now(),$2,$3,$4,1,$5)`,[id,CNT,result,JSON.stringify(diffs),status]);
 await add(A,'diff',[{x:'2029-07',d:1}]);
 await add(B,'diff',[{x:'2029-07',d:-1},{x:'2029-08',d:1}]);
 await add(C,'diff',[]);            // a section only: nothing to type
 await add(D,'ok',[]);
 const request=(uid,ids)=>as('authenticated',uid,`select public.ar_count_apply_request($1::uuid[]) r`,[ids]).then(x=>x.r);
 const cancel=(uid,id)=>as('authenticated',uid,`select public.ar_count_apply_cancel($1) r`,[id]).then(x=>x.r);
 const claim=(key=KEY)=>as('anon','',`select public.ar_count_apply_claim($1) r`,[key]).then(x=>x.r);
 const report=(id,status,why=null,key=KEY)=>as('anon','',`select public.ar_count_apply_report($1,$2,$3,$4) r`,[key,id,status,why]).then(x=>x.r);
 const row=(id)=>one(`select status, why, diffs, done_at from public.ar_count_apply where entry_id=$1`,[id]);
 const entry=(id)=>one(`select status, applied_at from public.ar_count_entries where id=$1`,[id]);

 // nobody but him sends: not the counter, not a visitor, not the laptop; no direct writes either
 await assert.rejects(()=>request(CNT,[A]),/owner only/);
 await assert.rejects(()=>request('',[A]),/owner only/);
 await assert.rejects(()=>as('anon','',`select public.ar_count_apply_request(array['${A}']::uuid[]) r`),/permission denied/);
 await assert.rejects(()=>as('authenticated',CNT,`insert into public.ar_count_apply(entry_id,item_id,diffs) values ('${A}',63476,'[{"x":"2029-07","d":5}]')`),/row-level security/);
 await assert.rejects(()=>as('authenticated',OWNER,`insert into public.ar_count_apply(entry_id,item_id,diffs) values ('${A}',63476,'[{"x":"2029-07","d":5}]')`),/row-level security/);
 assert.equal((await as('authenticated',CNT,`select count(*)::int n from public.ar_count_apply`)).n,0,'the counter reads nothing of it');
 // his press: only real differences go; the section-only and the «ok» ones do not
 assert.deepEqual(await request(OWNER,[A,B,C,D]),{ok:true,n:2});
 assert.equal((await row(A)).status,'requested');assert.deepEqual((await row(B)).diffs,[{x:'2029-07',d:-1},{x:'2029-08',d:1}]);
 assert.equal(await row(C),undefined);assert.equal(await row(D),undefined);
 assert.deepEqual(await request(OWNER,[A]),{ok:true,n:0},'already sent: left as it is');
 // the laptop: a bad key gets nothing; the oldest press first, then the next
 await assert.rejects(()=>claim(BAD),/bad key/);
 await assert.rejects(()=>report(A,'done',null,BAD),/bad key/);
 const c1=await claim();assert.equal(c1.row.entry_id,A);assert.equal(c1.row.status,'running');assert.equal(c1.row.entry_status,'pending');
 assert.deepEqual(await cancel(OWNER,A),{ok:false,error:'not_open'},'taken by the laptop: not taken back');
 const c2=await claim();assert.equal(c2.row.entry_id,A,'a running one is looked at again first');
 // the laptop is typing it: no new differences (the robot types the old ones); the rest of the entry (a note) is still his
 await assert.rejects(()=>db.query(`update public.ar_count_entries set diffs='[{"x":"2029-07","d":3}]' where id=$1`,[A]),/count_typed/);
 await db.query(`update public.ar_count_entries set note='x', diffs=diffs where id=$1`,[A]);
 assert.deepEqual(await report(A,'maybe'),{ok:false,error:'status'});
 assert.deepEqual(await report(A,'done'),{ok:true,status:'done'});
 assert.equal((await row(A)).status,'done');assert.ok((await row(A)).done_at);
 const ea=await entry(A);assert.equal(ea.status,'applied');assert.ok(ea.applied_at,'the count entry is applied with it');
 await assert.rejects(()=>db.query(`update public.ar_count_entries set diffs='[]' where id=$1`,[A]),/count_typed/,'typed already: counted again as a new entry');
 assert.deepEqual(await report(A,'stopped','x'),{ok:false,error:'closed',status:'done'},'a saved one never goes back');
 // the next one stops: the reason is kept, only his «جرّب تاني» sends it again
 const c3=await claim();assert.equal(c3.row.entry_id,B);
 assert.deepEqual(await report(B,'stopped','شاشة مش متوقعة'),{ok:true,status:'stopped'});
 assert.equal((await row(B)).why,'شاشة مش متوقعة');
 assert.equal((await claim()).row,null,'a stopped one is not taken by itself');
 assert.deepEqual(await request(OWNER,[B]),{ok:true,n:1});assert.equal((await row(B)).status,'requested');assert.equal((await row(B)).why,null);
 // taken back before the laptop took it
 assert.deepEqual(await cancel(OWNER,B),{ok:true});assert.equal((await row(B)).status,'cancelled');
 await assert.rejects(()=>cancel(CNT,B),/owner only/);
 // changed after the press: stops for his look, never typed with the old numbers
 assert.deepEqual(await request(OWNER,[B]),{ok:true,n:1});
 await db.query(`update public.ar_count_entries set diffs='[{"x":"2029-07","d":-2}]' where id=$1`,[B]);
 assert.equal((await claim()).row,null);
 assert.equal((await row(B)).status,'stopped');assert.match((await row(B)).why,/اتعدّل/);
 // closed by hand meanwhile: cancelled, never typed
 assert.deepEqual(await request(OWNER,[B]),{ok:true,n:1});
 await db.query(`update public.ar_count_entries set status='applied' where id=$1`,[B]);
 assert.equal((await claim()).row,null);assert.equal((await row(B)).status,'cancelled');
 assert.deepEqual(await request(OWNER,[B]),{ok:true,n:0},'an applied entry is not sent again');
 console.log('count-apply-migration ok');
})().catch(e=>{console.error(e);process.exit(1)});
