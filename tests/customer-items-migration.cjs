// «الأصناف» in a customer's account (owner 2026-12-30): migration 202612300900 on an in-memory Postgres. What passed through one account: packs and units,
// returns taken off, the bill's discount shared by its lines, the last time, the section by the PharmaFly name; the times of one item; and who may read it:
// a link's own customer only, the owner, staff with «العملاء», nobody else. Made-up customers, items and numbers.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','202612300900_ar_customer_items.sql'),'utf8');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',STAFF='11111111-1111-1111-1111-111111111111',OTHER='22222222-2222-2222-2222-222222222222';
(async()=>{
 const db=new PGlite(),KEY='a'.repeat(64),T1='1'.repeat(64),T2='2'.repeat(64),M1='3'.repeat(64);
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated;
 CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
 CREATE FUNCTION public.ar_staff_can(ps text[]) RETURNS boolean LANGUAGE sql STABLE AS $$ select auth.uid()='${STAFF}'::uuid and ps && array['customers'] $$;
 CREATE TABLE public.ar_sync_keys(key_hash text PRIMARY KEY, last_used_at timestamptz);
 INSERT INTO public.ar_sync_keys(key_hash) VALUES (encode(sha256(convert_to('${KEY}','UTF8')),'hex'));
 CREATE TABLE public.links(customer_id bigint, member_id bigint, token text);
 INSERT INTO public.links VALUES (101,null,'${T1}'),(102,null,'${T2}'),(101,9,'${M1}');
 CREATE FUNCTION public.ar_member_resolve(p_token text) RETURNS TABLE(customer_id bigint, member_id bigint, member_name text, show_balance boolean, on_account boolean) LANGUAGE sql STABLE AS $$ select customer_id, member_id, null::text, member_id is null, true from public.links where token=p_token $$;
 CREATE TABLE public.ar_customer_moves(id bigint primary key, customer_id bigint, at timestamp, kind text, total numeric, paid numeric, balance numeric, items jsonb);
 CREATE TABLE public.ar_store_items(id bigint primary key, name text, arabic_name text, is_listed boolean not null default true, hidden boolean not null default false);
 CREATE TABLE public.ar_store_edits(item_id bigint primary key, img text, img_off boolean not null default false);
 INSERT INTO public.ar_store_items VALUES (11,'TAB ONE','أقراص واحد',true,false),(12,'SYRUP TWO','  ',true,true),(13,'OLD ONE','قديم',false,false),(21,'SAME NAME','الجديد',true,false),(29,'SAME NAME',null,false,false),(30,'SAME NAME','مخفي',true,true);
 INSERT INTO public.ar_store_edits VALUES (11,'11_a.jpg',false),(12,'12_a.jpg',true);`);
 await db.exec(sql);await db.exec(sql);   // applied twice: safe
 const q=async(t,p)=>(await db.query(t,p)).rows;
 const as=(u)=>db.query(`select set_config('test.uid',$1,false)`,[u||'']);
 const now=(await q(`select (now() at time zone 'Africa/Cairo') t`))[0].t;
 const at=(days)=>new Date(now.getTime()-days*864e5).toISOString().slice(0,19).replace('T',' ');
 let n=0;const L=(name,p,u,k,s,d=0)=>({n:name,p,u,k,s,d});
 const move=(c,days,kind,total,items)=>db.query(`insert into public.ar_customer_moves values ($1,$2,$3,$4,$5,0,0,$6::jsonb)`,[++n,c,at(days),kind,total,items&&JSON.stringify(items)]);
 const list=async(a={})=>(await q(`select public.ar_customer_items($1,$2,$3,$4) r`,[a.token??null,a.id??null,a.months===undefined?12:a.months,a.item??null]))[0].r;
 const by=(r)=>Object.fromEntries(r.items.map((x)=>[x.n,x]));

 // ---------- the sections from the laptop ----------
 const sync=async(rows,key=KEY)=>(await q(`select public.ar_item_secs_sync($1,$2::jsonb) r`,[key,JSON.stringify(rows)]))[0].r;
 for(const bad of ['b'.repeat(64),'short',null])await assert.rejects(()=>sync([{i:11,n:'TAB ONE',s:3}],bad),/bad key/);
 assert.deepEqual(await sync([{i:11,n:' TAB ONE ',s:3},{i:12,n:'SYRUP TWO',s:8},{i:13,n:'OLD ONE',s:8},{i:21,n:'SAME NAME',s:3},{i:29,n:'SAME NAME',s:109},{i:30,n:'SAME NAME',s:109},{i:'x',n:'BAD',s:1},{i:40,n:'',s:1}]),{ok:true,sent:8,changed:6,rows:6});
 assert.equal((await sync([{i:11,n:'TAB ONE',s:3}])).changed,0,'the same row again changes nothing');
 assert.equal((await sync([{i:13,n:'OLD ONE ملغى',s:33}])).changed,1,'a renamed card');
 assert.deepEqual(await q(`select name, sec from public.ar_item_secs where item_id=13 order by name`),[{name:'OLD ONE',sec:33},{name:'OLD ONE ملغى',sec:33}],'the old name stays, in the new section');
 await assert.rejects(()=>sync(Array.from({length:6001},(_,i)=>({i,n:'A',s:1}))),/too big/);

 // ---------- one account ----------
 await move(101,400,'sale',50,[L('TAB ONE',1,0,3,50)]);                                    // before the year
 await move(101,100,'sale',180,[L('TAB ONE',2,0,3,50),L('SYRUP TWO',4,0,1,25)]);           // 200 on the lines, 180 charged: 10% off each
 await move(101,20,'sale',50,[L('TAB ONE',0,2,3,60),L('OLD ONE',1,0,1,10)]);           // two strips of three
 await move(101,10,'return',-20,[L('TAB ONE',0,-1,3,60)]);
 await move(101,9,'return',-25,[L('SYRUP TWO',-1,0,1,25)]);
 await move(101,8,'payment',0,null);
 await move(101,7,'sale',30,[L('SAME NAME',1,0,1,10),L('SAME NAME',1,0,1,10),L('NOT SENT YET',1,0,1,10)]);
 await move(102,5,'sale',999,[L('SECRET OF 102',1,0,1,999)]);
 await as(OWNER);
 let r=await list({id:101});assert.equal(r.ok,true);let b=by(r);
 assert.deepEqual(Object.keys(b).sort(),['NOT SENT YET','OLD ONE','SAME NAME','SYRUP TWO','TAB ONE']);
 assert.deepEqual([b['TAB ONE'].q,b['TAB ONE'].r,b['TAB ONE'].k,b['TAB ONE'].c],[2.3333,0.3333,3,2],'2 packs + 2 strips − 1 strip; two purchases');
 assert.equal(b['TAB ONE'].v,110,'90 after the discount + 40 − 20');assert.equal(b['TAB ONE'].at.slice(0,10),at(20).slice(0,10),'the last PURCHASE, not the return');
 assert.deepEqual([b['TAB ONE'].i,b['TAB ONE'].s,b['TAB ONE'].ar,b['TAB ONE'].l,b['TAB ONE'].img],[11,3,'أقراص واحد',1,'11_a.jpg']);
 assert.deepEqual([b['SYRUP TWO'].q,b['SYRUP TWO'].v,b['SYRUP TWO'].s],[3,65,8]);assert.equal(b['SYRUP TWO'].l,undefined,'hidden in the store: no order button');assert.equal(b['SYRUP TWO'].off,1);assert.equal(b['SYRUP TWO'].img,undefined);assert.equal(b['SYRUP TWO'].ar,undefined);
 assert.deepEqual([b['OLD ONE'].i,b['OLD ONE'].s,b['OLD ONE'].l],[13,33,undefined],'sold under the name before the rename');
 assert.deepEqual([b['SAME NAME'].i,b['SAME NAME'].s,b['SAME NAME'].c,b['SAME NAME'].q],[21,3,1,2],'the card the store shows, not a newer hidden one; two lines of one bill are one time');
 assert.equal(b['NOT SENT YET'].s,undefined);assert.equal(b['NOT SENT YET'].q,1,'an item the laptop did not send yet still shows');
 assert.equal(r.items[0].n,'TAB ONE','the most bought first');
 const sum=(x)=>Math.round(x.items.reduce((s,y)=>s+y.v,0)*100)/100;
 assert.equal(sum(r),180+50-20-25+30,'the items add up to the bills');
 r=await list({id:101,months:null});assert.equal(by(r)['TAB ONE'].c,3);assert.equal(sum(r),265);
 r=await list({id:101,months:3});assert.equal(by(r)['TAB ONE'].c,1,'three months');
 b=by(r)['SYRUP TWO'];assert.deepEqual([b.q,b.r,b.c,b.v],[-1,1,0,-25],'bought before the period, a part came back inside it');

 // ---------- the times of one item ----------
 r=await list({id:101,item:'TAB ONE'});assert.deepEqual(r.rows.map((x)=>[x.kind,x.p,x.u,x.k,x.v]),[['return',0,-1,3,-20],['sale',0,2,3,40],['sale',2,0,3,90]]);
 assert.equal((await list({id:101,item:'TAB ONE',months:null})).rows.length,4);assert.equal((await list({id:101,item:'NOPE'})).rows.length,0);
 assert.deepEqual((await list({id:101,item:'SAME NAME'})).rows.map((x)=>[x.p,x.v]),[[2,20]],'one row per bill');

 // ---------- who may read ----------
 await as(null);
 await assert.rejects(()=>list({id:101}),/not allowed/);await as(OTHER);await assert.rejects(()=>list({id:101}),/not allowed/);
 await as(STAFF);assert.equal((await list({id:101})).items.length,5);await as(null);
 r=await list({token:T1});assert.equal(r.items.length,5,'his own link');
 r=await list({token:T1,id:102});assert.ok(!JSON.stringify(r).includes('SECRET'),'a link never opens another account');
 assert.equal((await list({token:T1,id:102,item:'SECRET OF 102'})).rows.length,0);
 assert.equal((await list({token:M1})).items.length,5,'a person of the house');
 for(const bad of ['4'.repeat(64),'short',''])assert.deepEqual(await list({token:bad,id:101}),{ok:false,error:'link'});
 await as(OWNER);assert.deepEqual(await list({token:'4'.repeat(64),id:101}),{ok:false,error:'link'},'a bad link is refused whoever asks');
 assert.deepEqual((await list({id:null})).items,[]);
 // the table itself is closed, the functions are open to the page
 const g=(await q(`select has_table_privilege('anon','public.ar_item_secs','select') a, has_table_privilege('authenticated','public.ar_item_secs','select') b, has_function_privilege('anon','public.ar_customer_items(text,bigint,int,text)','execute') c, (select relrowsecurity from pg_class where relname='ar_item_secs') d`))[0];
 assert.deepEqual(g,{a:false,b:false,c:true,d:true});
 console.log('customer-items-migration: ok');
})().catch((e)=>{console.error(e);process.exit(1)});
