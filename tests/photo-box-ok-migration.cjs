// Migration 202611301400 «a new item's box waits for him from the moment it arrives» (owner 2026-11-30): his answer is kept on the reading (owner_ok); only he writes it (a user can neither call the
// function nor write the column); a reading already used or replaced takes no answer; the cleaning no longer keeps a finished card only for a photo he refused.
// In-memory Postgres, row level security on. Made-up people, suppliers and items only.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',SHOOT='00000000-0000-4000-8000-0000000000b1';
(async()=>{
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA IF NOT EXISTS auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
 GRANT USAGE ON SCHEMA auth TO authenticated, anon; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, anon;
 CREATE SCHEMA IF NOT EXISTS storage; CREATE TABLE storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
 CREATE TABLE storage.objects(bucket_id text, name text); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
 CREATE SCHEMA cron; CREATE FUNCTION cron.schedule(text,text,text) RETURNS bigint LANGUAGE sql AS $$ select 1::bigint $$; CREATE FUNCTION cron.unschedule(bigint) RETURNS boolean LANGUAGE sql AS $$ select true $$; CREATE TABLE cron.job(jobid bigint, jobname text);
 CREATE TABLE public.ar_temp_sales(id bigint primary key, kind text, status text, customer_id bigint);
 CREATE TABLE public.ar_names(name_key text primary key, english_name text, arabic_name text, status text, updated_at timestamptz); ALTER TABLE public.ar_names ENABLE ROW LEVEL SECURITY;
 CREATE TABLE public.ar_store_items(id bigint primary key, name text, arabic_name text, price numeric); ALTER TABLE public.ar_store_items ENABLE ROW LEVEL SECURITY;
 CREATE TABLE public.ar_store_arabic(item_id bigint primary key, arabic_name text, confident boolean, source text, updated_at timestamptz); ALTER TABLE public.ar_store_arabic ENABLE ROW LEVEL SECURITY;
 CREATE FUNCTION public.ar_store_fill_arabic() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ select 1 $$;
 CREATE TABLE public.ar_sync_keys(key_hash text PRIMARY KEY, last_used_at timestamptz);`);
 const mig=(f)=>fs.readFileSync('supabase/migrations/'+f,'utf8');
 for(const f of ['202611130200_ar_staff.sql','202611141600_ar_store_edits.sql','202611210200_ar_store_edits_active.sql','202611210300_ar_item_reads.sql','202611211500_ar_staff_item_edit.sql','202611212000_ar_invoice_reviews.sql','202611221800_ar_item_reads_new_item.sql','202611231500_ar_invoice_reviews_clean.sql','202611271700_ar_photo_new.sql'])await db.exec(mig(f));
 await db.exec(`GRANT USAGE ON SCHEMA public TO authenticated, anon;
 INSERT INTO public.ar_staff(user_id,name,email,perms,active) VALUES ('${SHOOT}','مصوّر','b1@staff.test','{photos}',true);`);
 const sql=mig('202611301400_ar_photo_box_ok.sql');await db.exec(sql);await db.exec(sql); // applied twice: safe
 const as=async(uid,q,p=[])=>{await db.exec(`RESET ROLE; SELECT set_config('test.uid','${uid}',false); SET ROLE authenticated;`);try{return (await db.query(q,p)).rows}finally{await db.exec('RESET ROLE')}};
 const denied=(uid,q,p,re=/row-level security|permission denied|owner only/)=>assert.rejects(()=>as(uid,q,p),re);
 const one=async(id)=>(await db.query('select status,owner_ok from public.ar_item_reads where id=$1',[id])).rows[0];
 const put=async(n,lines)=>(await db.query(`insert into public.ar_invoice_reviews(batch,supplier,doc_no,total,lines,status) values ('2026-11-30','مورد مثال',$1,100,$2::jsonb,'ready') returning id`,[String(n),JSON.stringify(lines)])).rows[0].id;
 const A=await put(1,[{n:1,id:0,name:'',paper:'صنف جديد مثال'}]);
 const ask=async()=>(await as(SHOOT,`insert into public.ar_item_reads(kind,review_id,line_n,item_name,img_b64) values ('new_item',$1,'1','x','AAAA') returning id`,[A]))[0].id;
 const decide=async(uid,id,ok)=>(await as(uid,'select public.ar_photo_box_decide($1,$2) r',[id,ok]))[0].r;
 const r1=await ask();
 assert.deepEqual(await one(r1),{status:'pending',owner_ok:null},'nobody answered yet');
 // only he answers: a user can neither call it nor write the column, and cannot send one already answered
 await denied(SHOOT,'select public.ar_photo_box_decide($1,true)',[r1]);
 await denied(SHOOT,`update public.ar_item_reads set owner_ok=true, status='cancelled' where id=$1`,[r1]);
 await denied(OWNER,`update public.ar_item_reads set owner_ok=true, status='cancelled' where id=$1`,[r1]);
 await denied(SHOOT,`insert into public.ar_item_reads(kind,review_id,line_n,item_name,img_b64,owner_ok) values ('new_item',$1,'1','x','AAAA',true)`,[A]);
 await db.exec('SET ROLE anon');await assert.rejects(()=>db.query('select public.ar_photo_box_decide(1,true)'),/permission denied/);await db.exec('RESET ROLE');
 // while it is still being read he may answer, and take the answer back
 assert.deepEqual(await decide(OWNER,r1,true),{ok:true});
 assert.deepEqual(await one(r1),{status:'pending',owner_ok:true},'the reading goes on: only his answer is written');
 assert.deepEqual(await decide(OWNER,r1,false),{ok:true});
 assert.equal((await decide(OWNER,r1,null)).ok,false);
 // used or replaced: no answer any more
 for(const st of ['applied','cancelled']){
  const x=await ask();await db.query('update public.ar_item_reads set status=$2 where id=$1',[x,st]);
  assert.deepEqual(await decide(OWNER,x,true),{ok:false,error:'gone'},st);
  assert.equal((await one(x)).owner_ok,null);
 }
 assert.deepEqual(await decide(OWNER,999999,true),{ok:false,error:'gone'});
 // the cleaning: a refused photo alone keeps nothing, once the line is off his list; an unanswered or approved one still waits for its card
 await db.query(`update public.ar_item_reads set status='done' where id=$1`,[r1]);
 await db.query(`delete from public.ar_item_reads where id<>$1`,[r1]);
 await db.query(`update public.ar_invoice_reviews set status='entered', done_at=now()-interval '2 days' where id=$1`,[A]);
 const clean=async()=>(await db.query('select public.ar_invoice_reviews_clean() n')).rows[0].n;
 assert.equal(await clean(),0,'refused, but a new photo is still wanted');
 await db.query(`update public.ar_photo_new set removed_at=now() where review_id=$1`,[A]);
 await db.query(`update public.ar_item_reads set owner_ok=true where id=$1`,[r1]);
 assert.equal(await clean(),0,'approved and not on its card yet: kept');
 await db.query(`update public.ar_item_reads set owner_ok=null where id=$1`,[r1]);
 assert.equal(await clean(),0,'unanswered: kept');
 await db.query(`update public.ar_item_reads set owner_ok=false where id=$1`,[r1]);
 assert.equal(await clean(),1,'refused and off the list: the card goes');
 console.log('PASS: his answer on a new item\'s box is kept on the reading; only he writes it; used or replaced readings take none; a refused photo keeps no finished card');
})().catch((e)=>{console.error(e);process.exit(1)});
