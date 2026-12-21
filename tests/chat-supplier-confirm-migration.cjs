// A warehouse's number typed on the messages page waits for the owner's word (review 2026-12-21, his «أيوه، خلي الشات يطلب تأكيد الأول»):
// migration 202612212330 on an in-memory Postgres. The page is not told whose number it is, the list is kept, only the owner answers, each
// phone is asked about on its own; a chat already open as a
// warehouse's stays one. Made-up names and numbers only. Run with PGLITE_MODULE pointing to an installed @electric-sql/pglite package.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',STAFF='00000000-0000-4000-8000-000000000001',NOBODY='00000000-0000-4000-8000-000000000002';
(async()=>{
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
 CREATE SCHEMA storage; CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid(), bucket_id text, name text, created_at timestamptz DEFAULT now());
 CREATE FUNCTION public.ar_staff_can(p text[]) RETURNS boolean LANGUAGE sql STABLE AS $$ select auth.uid() = '${STAFF}' and 'suppliers' = any(p) $$;
 CREATE TABLE public.ar_customers(id bigint PRIMARY KEY, name text);
 CREATE TABLE public.ar_customer_phones(customer_id bigint, phone text, updated_at timestamptz DEFAULT now());
 CREATE FUNCTION public.ar_member_resolve(p_token text) RETURNS TABLE(customer_id bigint, member_id bigint, member_name text) LANGUAGE sql STABLE AS $$ select 7::bigint, null::bigint, null::text where p_token = repeat('d', 64) $$;
 CREATE TABLE public.ar_suppliers(name text PRIMARY KEY, phone text, updated_at timestamptz NOT NULL DEFAULT now());
 CREATE TABLE public.ar_supplier_phones(phone text PRIMARY KEY, supplier text NOT NULL REFERENCES public.ar_suppliers(name) ON UPDATE CASCADE ON DELETE CASCADE, added_at timestamptz NOT NULL DEFAULT now());
 CREATE FUNCTION public.ar_supplier_of(p_phone text) RETURNS text LANGUAGE sql STABLE AS $$ select coalesce((select s.name from public.ar_suppliers s where s.phone = '2' || p_phone order by (s.name ~ '\\(.+\\)') desc, s.name limit 1), (select p.supplier from public.ar_supplier_phones p where p.phone = '2' || p_phone)) $$;
 CREATE TABLE public.ar_chats(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), secret text NOT NULL UNIQUE CHECK (secret ~ '^[0-9a-f]{64}$'), customer_id bigint, name text NOT NULL CHECK (char_length(name) between 1 and 120),
  phone text CHECK (phone is null or phone ~ '^01[0-9]{9}$'), created_at timestamptz NOT NULL DEFAULT now(), last_at timestamptz NOT NULL DEFAULT now(), last_from text NOT NULL DEFAULT 'customer', waiting int NOT NULL DEFAULT 0, last_text text,
  supplier text REFERENCES public.ar_suppliers(name) ON UPDATE CASCADE ON DELETE SET NULL, member_id bigint);
 CREATE TABLE public.ar_chat_messages(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, chat_id uuid NOT NULL REFERENCES public.ar_chats(id) ON DELETE CASCADE, at timestamptz NOT NULL DEFAULT now(), sender text NOT NULL, kind text NOT NULL, body text, media text, seconds int);
 INSERT INTO public.ar_customers VALUES (7,'عميل تجربة');
 INSERT INTO public.ar_suppliers(name,phone) VALUES ('مخزن تجربة (حسن)','201001110001'),('مخزن النور جروب','201001110002'),('مخزن النور (سعيد)','201001110002'),('شركة بلا رقم',null),('شركة أرضي','20225550000');
 INSERT INTO public.ar_chats(secret,name,phone,supplier) VALUES (repeat('1',64),'مخزن النور (سعيد)','01001110002','مخزن النور (سعيد)');`);
 const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','202612212330_ar_chat_supplier_confirm.sql'),'utf8');
 await db.exec(sql);await db.exec(sql); // applied twice: safe
 const one=async(q,p=[])=>(await db.query(q,p)).rows[0];
 const as=(uid)=>db.query(`select set_config('test.uid',$1,false)`,[uid||'']);
 const open=(a)=>one(`select public.ar_chat_open(p_secret=>$1,p_token=>$2,p_name=>$3,p_phone=>$4) r`,[a.secret||null,a.token||null,a.name||null,a.phone||null]).then(x=>x.r);
 const read=(s)=>one(`select public.ar_chat_read($1,0) r`,[s]).then(x=>x.r);
 const send=(s,kind,body,media)=>one(`select public.ar_chat_send($1,$2,$3,$4,null) r`,[s,kind,body||null,media||null]).then(x=>x.r);
 const chat=(s)=>one(`select id,name,supplier,supplier_claim,waiting from public.ar_chats where secret=$1`,[s]);
 const yes=(id,sup)=>one(`select public.ar_chat_make_supplier($1,$2,null) r`,[id,sup]).then(x=>x.r);
 const no=(id)=>one(`select public.ar_chat_not_supplier($1) r`,[id]).then(x=>x.r);

 // a chat already open as a warehouse's stays one
 let r=await read('1'.repeat(64));assert.deepEqual([r.supplier,r.pending,r.name],['مخزن النور (سعيد)',false,'مخزن النور (سعيد)']);

 // the number alone: a chat that waits, and the answer says nothing about whose number it is
 r=await open({phone:'0100 111 0001'});
 assert.deepEqual([r.ok,r.supplier,r.name,r.pending],[true,null,null,true]);assert.doesNotMatch(JSON.stringify(r),/مخزن/);
 const s1=r.secret;let c=await chat(s1);assert.deepEqual([c.supplier,c.supplier_claim,c.name],[null,'مخزن تجربة (حسن)','مخزن تجربة (حسن) (لسه ما اتأكدش)']);
 r=await open({secret:s1});assert.deepEqual([r.supplier,r.name,r.pending],[null,null,true]);
 assert.doesNotMatch(JSON.stringify(await read(s1)),/مخزن/);
 // two names with one number: the one naming a person
 r=await open({phone:'201001110002'});assert.equal((await chat(r.secret)).supplier_claim,'مخزن النور (سعيد)');
 // it may send its list, a PDF too; it waits in «الرسايل»
 const pdf='c/2026-12-21/'+crypto.randomUUID()+'.pdf',pdf2='c/2026-12-21/'+crypto.randomUUID()+'.pdf';
 await db.query(`INSERT INTO storage.objects(bucket_id,name) VALUES ('ar-chat',$1),('ar-chat',$2)`,[pdf,pdf2]);
 assert.equal((await send(s1,'text','متاح صنف تجربة')).ok,true);assert.equal((await send(s1,'file','list.pdf',pdf)).ok,true);
 assert.equal((await chat(s1)).waiting,2);
 // anyone else as before: his name is asked, and no files
 assert.equal((await open({phone:'01099990000'})).error,'need_name');
 r=await open({phone:'01099990000',name:'سامية'});assert.deepEqual([r.name,r.supplier,r.pending],['سامية',null,false]);
 const cust=r.secret;assert.equal((await send(cust,'file','x.pdf',pdf2)).error,'bad_kind');
 r=await open({token:'d'.repeat(64)});assert.deepEqual([r.ok,r.linked,r.name],[true,true,'عميل تجربة']);
 assert.equal((await open({token:'e'.repeat(64)})).error,'link');

 // only the owner answers; yes is for that phone only
 r=await open({phone:'01001110001'});const s2=r.secret;
 const id1=(await chat(s1)).id,id2=(await chat(s2)).id;
 for(const u of ['',STAFF,NOBODY]){await as(u);await assert.rejects(()=>yes(id1,'مخزن تجربة (حسن)'),/owner only/);await assert.rejects(()=>no(id1),/owner only/);}
 await as(OWNER);
 r=await yes(id1,'مخزن تجربة (حسن)');assert.deepEqual(r,{ok:true,supplier:'مخزن تجربة (حسن)',secret:s1});
 c=await chat(s1);assert.deepEqual([c.supplier,c.supplier_claim,c.name,c.waiting],['مخزن تجربة (حسن)',null,'مخزن تجربة (حسن)',0]);
 c=await chat(s2);assert.deepEqual([c.supplier,c.supplier_claim],[null,'مخزن تجربة (حسن)']);
 assert.equal((await one(`select count(*)::int n from public.ar_supplier_phones`)).n,0,'the number was saved already');
 // no: a customer's chat like any other, and no second answer
 assert.deepEqual(await no(id2),{ok:true});c=await chat(s2);assert.deepEqual([c.supplier,c.supplier_claim,c.name],[null,null,'من رقم 01001110001']);
 assert.deepEqual(await no(id2),{ok:false});assert.deepEqual(await no(id1),{ok:false},'a confirmed warehouse is not undone by it');
 // «ده مندوب مخزن؟» as before, for a rep whose number is new; next time his number waits like the others
 const idc=(await chat(cust)).id;assert.equal((await yes(idc,'مخزن تجربة (حسن)')).ok,true);
 c=await chat(cust);assert.deepEqual([c.supplier,c.name],['مخزن تجربة (حسن)','سامية']);
 assert.equal((await open({phone:'01099990000'})).pending,true);

 const can=async(role,f)=>(await one('select has_function_privilege($1,$2,$3) h',[role,f,'execute'])).h;
 assert.equal(await can('anon','public.ar_chat_not_supplier(uuid)'),false);assert.equal(await can('authenticated','public.ar_chat_not_supplier(uuid)'),true);
 // the rules of the house
 const code=sql.replace(/--.*$/gm,'');
 assert.doesNotMatch(code,/drop table|truncate|drop column|using \(auth\.uid/i);
 assert.equal((code.match(/security definer\s+set search_path to ''/gi)||[]).length,(code.match(/create or replace function/gi)||[]).length);
 console.log('PASS: a typed warehouse number waits for the owner, per phone, names nobody, keeps the list; yes / no are the owner\'s only');
})().catch(e=>{console.error(e);process.exit(1)});
