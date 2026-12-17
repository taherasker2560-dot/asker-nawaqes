// Migration 202612171700 «a new item that gets its card leaves صور مطلوبة» (owner 2026-12-17): a line listed as a NEW item (no card) goes off the list when the invoice is published
// again with a card id on that line, or when the line is no longer in the invoice; it comes back if the card is taken off; his ✕ stays; rejected / cancelled work as before; the rows
// left behind by the old function are cleaned by the migration itself. In-memory Postgres. Made-up people, suppliers and items only.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c';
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
 await db.exec(`GRANT USAGE ON SCHEMA public TO authenticated, anon;`);
 const as=async(uid,q,p=[])=>{await db.exec(`RESET ROLE; SELECT set_config('test.uid','${uid}',false); SET ROLE authenticated;`);try{return (await db.query(q,p)).rows}finally{await db.exec('RESET ROLE')}};
 const put=async(no,lines,status='ready')=>(await db.query(`insert into public.ar_invoice_reviews(batch,supplier,doc_no,total,lines,status) values ('2026-12-17','مورد مثال',$1,100,$2::jsonb,$3) returning id`,[String(no),JSON.stringify(lines),status])).rows[0].id;
 const setLines=(rev,lines)=>db.query(`update public.ar_invoice_reviews set lines=$2::jsonb where id=$1`,[rev,JSON.stringify(lines)]);
 const listed=async(rev)=>(await db.query(`select line_n,gone,removed_at is not null as removed from public.ar_photo_new where review_id=$1 order by line_n::int`,[rev])).rows;
 const gone=async(rev,n)=>(await listed(rev)).find((r)=>r.line_n===String(n)).gone;
 const L=(n,id,paper)=>({n,id,name:id?'EXAMPLE '+n:'',paper,qty:1,total:10});

 // BEFORE the migration (the old function): the bug. A line gets its card, the row stays on the list.
 const OLD=await put(1,[L(1,0,'صنف أ'),L(2,0,'صنف ب'),L(3,0,'صنف ج')]);
 assert.deepEqual((await listed(OLD)).map((r)=>r.gone),[false,false,false],'three new items listed');
 await setLines(OLD,[L(1,501,'صنف أ'),L(2,502,'صنف ب'),L(3,0,'صنف ج')]);
 assert.deepEqual((await listed(OLD)).map((r)=>r.gone),[false,false,false],'old function: linked lines stay on the list (the bug this migration fixes)');

 // THE MIGRATION: it cleans the rows left behind, by itself; applied twice is safe
 const sql=mig('202612171700_ar_photo_new_linked.sql');await db.exec(sql);await db.exec(sql);
 assert.deepEqual((await listed(OLD)).map((r)=>r.gone),[true,true,false],'rows of linked lines go off; the line with no card stays');

 // from now on: linked → gone, card taken off → back, line removed → gone
 const A=await put(2,[L(1,0,'شامبو مثال'),L(2,0,'كريم مثال'),L(3,0,'غسول مثال'),L(4,77,'له كارت')]);
 assert.deepEqual((await listed(A)).map((r)=>r.line_n+':'+r.gone),['1:false','2:false','3:false'],'new lines listed, the one with a card is not');
 await setLines(A,[L(1,601,'شامبو مثال'),L(2,0,'كريم مثال'),L(3,0,'غسول مثال'),L(4,77,'له كارت')]);
 assert.equal(await gone(A,1),true,'linked to a card: off the list');
 assert.equal(await gone(A,2),false,'the others stay');
 await setLines(A,[L(1,0,'شامبو مثال'),L(2,0,'كريم مثال'),L(3,0,'غسول مثال'),L(4,77,'له كارت')]);
 assert.equal(await gone(A,1),false,'card taken off again: back on the list');
 await setLines(A,[L(1,0,'شامبو مثال'),L(2,0,'كريم مثال'),L(4,77,'له كارت')]);
 assert.equal(await gone(A,3),true,'a line no longer in the invoice: off the list');
 assert.equal(await gone(A,1),false);
 // ids written as text / zero / junk
 await setLines(A,[{...L(1,0,'شامبو مثال'),id:'888'},{...L(2,0,'كريم مثال'),id:'0'},L(4,77,'له كارت')]);
 assert.equal(await gone(A,1),true,'a card id written as text counts');
 assert.equal(await gone(A,2),false,'id 0 is still a new item');

 // his ✕ is never touched; rejected / cancelled as before
 const B=await put(3,[L(1,0,'صنف س'),L(2,0,'صنف ص'),L(3,0,'صنف ع')]);
 await as(OWNER,`update public.ar_photo_new set removed_at=now() where review_id=$1 and line_n='1'`,[B]);
 await setLines(B,[L(1,0,'صنف س'),L(2,0,'صنف ص'),L(3,0,'صنف ع')]);
 assert.equal((await listed(B)).find((r)=>r.line_n==='1').removed,true,'his ✕ stays');
 await db.query(`update public.ar_invoice_reviews set answers='{"R2":{"v":"reject"}}' where id=$1`,[B]);
 assert.equal(await gone(B,2),true,'rejected: off');
 await db.query(`update public.ar_invoice_reviews set answers='{}' where id=$1`,[B]);
 assert.equal(await gone(B,2),false,'taken back: on again');
 await db.query(`update public.ar_invoice_reviews set status='cancelled' where id=$1`,[B]);
 assert.deepEqual((await listed(B)).map((r)=>r.gone),[true,true,true],'cancelled: all off');

 // an invoice with no lines array does not fail
 const E=await put(4,[]);await db.query(`update public.ar_invoice_reviews set lines='[]'::jsonb where id=$1`,[E]);
 assert.equal((await listed(E)).length,0);
 console.log('PASS: a new item that gets its card (or leaves the invoice) goes off «صور مطلوبة»; it returns if the card is taken off; his ✕, rejected and cancelled work as before; old rows cleaned by the migration');
})().catch((e)=>{console.error(e);process.exit(1)});
