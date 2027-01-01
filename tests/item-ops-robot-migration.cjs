// The operations «اسأل السيستم» sends to the laptop's robot (owner 2026-12-31 «أيوه، ابنيهم»): migrations 202612312130, 202701010300 and 202701010430 on an in-memory Postgres, after the table they build on.
// Only his own signed-in account makes, cancels or sends one again; the same card twice is one operation; a line of an invoice is checked against the system before it
// waits; the laptop's key can only take one and report on it. Made-up items, suppliers and numbers only.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const dir=path.join(__dirname,'..','supabase','migrations'),read=(f)=>fs.readFileSync(path.join(dir,f),'utf8');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',STAFF='11111111-1111-1111-1111-111111111111',KEY='ab'.repeat(32),BAD='cd'.repeat(32);
const cid=(n)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
 CREATE TABLE public.ar_sync_keys(key_hash text PRIMARY KEY, last_used_at timestamptz);
 CREATE TABLE public.ar_vendor_moves(id bigint primary key, vendor_id bigint, kind text, code text, total numeric, lines jsonb);
 CREATE TABLE public.ar_return_marks(id bigint primary key, move_id bigint, item_id bigint, expiry date, status text, cancelled_at timestamptz);`);
 await db.exec(read('202611202100_ar_item_ops.sql'));
 await db.exec(`insert into public.ar_item_ops(kind,item_id,qty,status) values ('barcode',1,3,'cancelled')`);
 await db.exec(read('202612312130_ar_item_ops_robot.sql'));await db.exec(read('202612312130_ar_item_ops_robot.sql')); // applied twice: safe
 await db.exec(read('202701010300_ar_item_ops_short.sql'));await db.exec(read('202701010300_ar_item_ops_short.sql'));
 await db.exec(read('202701010430_ar_item_ops_fix_line.sql'));await db.exec(read('202701010430_ar_item_ops_fix_line.sql'));
 await db.exec(`GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;`);
 await db.query(`insert into public.ar_sync_keys values ($1,null)`,[crypto.createHash('sha256').update(KEY).digest('hex')]);
 const L=(o)=>({p:1,u:0,b:0,k:1,c:10,x:'2029-05-28',...o});
 for(const [id,v,kind,code,total,lines] of [
  [900,31,'purchase','11/26/500',70,[L({i:5,p:3}),L({i:6,p:4})]],
  [901,31,'purchase','11/26/501',90,[L({i:5,p:3}),L({i:5,p:6,x:'2030-01-28'}),L({i:7,p:2,b:1}),L({i:8,p:2,k:3})]],
  [902,31,'return','~11/26/501',20,[L({i:8,p:2,k:3})]],
  [903,32,'return','~11/26/500',20,[L({i:5,p:3})]],          // another supplier's return with the same number
  [904,31,'purchase','11/26/504',5,null],
  [905,31,'purchase','11/26/505',90,[L({i:5,p:3,t:21.35}),L({i:6,p:4,t:20,x:null}),L({i:7,p:2,b:1,t:20}),L({i:8,p:1})]]])
  await db.query(`insert into public.ar_vendor_moves values ($1,$2,$3,$4,$5,$6)`,[id,v,kind,code,total,lines&&JSON.stringify(lines)]);
 const as=async(role,uid,q,p=[])=>{await db.exec(`set role ${role}; select set_config('test.uid','${uid}',false)`);try{return (await db.query(q,p)).rows[0]}finally{await db.exec(`reset role`)}};
 const ask=(c,kind,item,args={},qty=1,uid=OWNER)=>as('authenticated',uid,`select public.ar_item_op_request($1,$2,$3,'ITEM',$4,$5) r`,[c,kind,item,qty,JSON.stringify(args)]).then(x=>x.r);
 const act=(id,a,uid=OWNER)=>as('authenticated',uid,`select public.ar_item_op_act($1,$2) r`,[id,a]).then(x=>x.r);
 const claim=(k=KEY)=>as('anon','',`select public.ar_item_op_claim($1) r`,[k]).then(x=>x.r);
 const report=(id,s,why=null,res=null,k=KEY)=>as('anon','',`select public.ar_item_op_report($1,$2,$3,$4,$5) r`,[k,id,s,why,res&&JSON.stringify(res)]).then(x=>x.r);
 const row=async(id)=>(await db.query(`select kind,item_id::int i,qty,args,status,why,result,done_at is not null as fin from public.ar_item_ops where id=$1`,[id])).rows[0];
 const count=async()=>(await db.query(`select count(*)::int n from public.ar_item_ops`)).rows[0].n;

 // ---------- the stickers and the shortages ----------
 const b=await ask(cid(1),'barcode',5,{x:'2029-05',junk:'y'},12);
 assert.equal(b.ok,true);assert.deepEqual(await row(b.id),{kind:'barcode',i:5,qty:12,args:{x:'2029-05'},status:'pending',why:null,result:null,fin:false},'only what is known is kept');
 assert.deepEqual([(await ask(cid(1),'barcode',5,{},9)).id,await count()],[b.id,2],'the same card twice is one operation');
 assert.equal((await ask(cid(2),'barcode',5,{},0)).error,'labels');assert.equal((await ask(cid(2),'barcode',5,{},501)).error,'labels');assert.equal((await ask(cid(2),'barcode',5,{x:'05/2029'})).error,'expiry');
 assert.equal((await ask(cid(2),'count',5)).error,'kind');assert.equal((await ask(null,'barcode',5)).error,'item');assert.equal((await ask(cid(2),'barcode',0)).error,'item');
 const s=await ask(cid(3),'unshort',6);assert.equal(s.ok,true);
 assert.deepEqual([(await ask(cid(4),'unshort',6)).id,await count()],[s.id,3],'one that already waits is not made again');

 // on a list: the one he chose, one at a time for an item
 const shortTest=async()=>{const at=await count();
  for(const to of [undefined,'','2x','all','0','-1'])assert.equal((await ask(cid(20),'short',6,{to})).error,'to',String(to));
  const k=await ask(cid(21),'short',6,{to:'pv',junk:1});assert.deepEqual([k.ok,(await row(k.id)).args,(await row(k.id)).qty],[true,{to:'pv'},1]);
  assert.deepEqual([(await ask(cid(21),'short',6,{to:'pv'})).id,(await ask(cid(22),'short',6,{to:'pv'})).id,(await ask(cid(23),'short',6,{to:'gs'})).error,await count()],[k.id,k.id,'open',at+1]);
  const g=await ask(cid(24),'short',7,{to:'gs'}),v=await ask(cid(25),'short',8,{to:'31'});assert.deepEqual([(await row(g.id)).args,(await row(v.id)).args],[{to:'gs'},{to:'31'}]);
  for(const uid of [STAFF,''])await assert.rejects(()=>ask(cid(26),'short',5,{to:'pv'},1,uid),/owner only/);
  for(const x of [k,g,v])assert.equal((await act(x.id,'cancel')).ok,true);
  await db.query('delete from public.ar_item_ops where id = any($1)',[[k.id,g.id,v.id]])};
 await shortTest();

 // ---------- a line of a saved invoice ----------
 const q=await ask(cid(5),'invqty',5,{move:900,x:'2029-05',from:3,to:10});
 assert.deepEqual((await row(q.id)).args,{move:900,x:'2029-05',from:3,to:10,total_from:70,total_to:140});
 assert.equal((await ask(cid(6),'invqty',6,{move:900,from:4,to:1})).error,'open','one correction of an invoice at a time');
 for(const [item,args,why] of [[5,{move:'x',from:3,to:1},'move'],[5,{move:902,from:3,to:1},'move'],[5,{move:999,from:3,to:1},'move'],[9,{move:901,from:3,to:1},'line'],[5,{move:901,from:3,to:1},'two_lines'],[5,{move:901,x:'2030-01',from:3,to:1},'changed'],
  [5,{move:901,x:'2030-01',from:6,to:6},'same'],[5,{move:901,x:'2030-01',from:6,to:0},'qty'],[5,{move:901,x:'2030-01',from:6,to:'2.5'},'qty'],[7,{move:901,from:2,to:3},'bonus'],[5,{move:904,from:1,to:2},'line']])
  assert.equal((await ask(cid(7),'invqty',item,args)).error,why,JSON.stringify(args));
 assert.equal((await ask(cid(7),'unreturn',5,{move:901,x:'2030-01'})).error,'no_return','no return of this line');
 const u=await ask(cid(8),'unreturn',8,{move:901,x:'2029-05'});assert.deepEqual((await row(u.id)).args,{move:901,x:'2029-05',units:6});

 // the discount, or the expiry, of a line (2027-01-01)
 const lineTest=async()=>{const at=await count();
  for(const [kind,item,args,why] of [['invdisc',5,{from:21.35,to:101},'disc'],['invdisc',5,{from:21.35,to:'-1'},'disc'],['invdisc',5,{from:21.35},'disc'],['invdisc',5,{to:20},'disc'],['invdisc',5,{from:21.3,to:20},'changed'],['invdisc',5,{from:21.35,to:21.35},'same'],['invdisc',7,{from:20,to:25},'bonus'],['invdisc',8,{from:0,to:25},'changed'],['invdisc',9,{from:0,to:25},'line'],
   ['invexp',5,{to:'2029-09'},'noexp'],['invexp',5,{x:'2029-05'},'expiry'],['invexp',5,{x:'2029-05',to:'09/2029'},'expiry'],['invexp',5,{x:'2029-05',to:'2029-13'},'expiry'],['invexp',5,{x:'2029-05',to:'2029-05'},'same'],['invexp',5,{x:'2029-06',to:'2029-09'},'line'],['invexp',6,{x:'2029-05',to:'2029-09'},'line'],['invexp',7,{x:'2029-05',to:'2029-09'},'bonus']])
   assert.equal((await ask(cid(30),kind,item,{move:905,...args})).error,why,kind+JSON.stringify(args));
  assert.equal(await count(),at);
  const d=await ask(cid(31),'invdisc',5,{move:905,x:'2029-05',from:21.35,to:21.3457,junk:1});assert.equal(d.ok,true);
  assert.deepEqual((await row(d.id)).args,{move:905,x:'2029-05',from:21.35,to:21.3457,total_from:90});
  assert.equal((await ask(cid(32),'invexp',5,{move:905,x:'2029-05',to:'2029-09'})).error,'open','one correction of an invoice at a time');
  assert.equal((await ask(cid(32),'invqty',5,{move:905,from:3,to:4})).error,'open');assert.equal((await act(d.id,'cancel')).ok,true);
  const z=await ask(cid(33),'invdisc',5,{move:905,from:21.35,to:0});assert.deepEqual((await row(z.id)).args,{move:905,from:21.35,to:0,total_from:90});await act(z.id,'cancel');
  // his «↩️» that the robot did not enter yet is found by the line's expiry
  await db.query("insert into public.ar_return_marks values (90,905,5,'2029-05-01','marked')");
  assert.equal((await ask(cid(34),'invexp',5,{move:905,x:'2029-05',to:'2029-09'})).error,'marked');
  await db.query("update public.ar_return_marks set status='cancelled' where id=90");
  const e=await ask(cid(34),'invexp',5,{move:905,x:'2029-05',to:'2029-09'});assert.deepEqual([(await row(e.id)).kind,(await row(e.id)).args],['invexp',{move:905,x:'2029-05',to:'2029-09'}]);
  for(const k of ['invdisc','invexp'])await assert.rejects(()=>ask(cid(35),k,5,{move:905,x:'2029-05',from:21.35,to:20},1,STAFF),/owner only/);
  await act(e.id,'cancel');await db.query('delete from public.ar_item_ops where id = any($1)',[[d.id,z.id,e.id]]);await db.query('delete from public.ar_return_marks where id=90')};
 await lineTest();

 // ---------- nobody else ----------
 for(const uid of [STAFF,''])await assert.rejects(()=>ask(cid(9),'unshort',5,{},1,uid),/owner only/);
 await assert.rejects(()=>act(b.id,'cancel',STAFF),/owner only/);
 await assert.rejects(()=>as('anon','',`select public.ar_item_op_request($1,'unshort',5)`,[cid(9)]),/permission denied/);
 await assert.rejects(()=>claim(BAD),/bad key/);await assert.rejects(()=>claim('x'),/bad key/);await assert.rejects(()=>report(b.id,'done',null,null,BAD),/bad key/);

 // ---------- the laptop takes them one at a time, the oldest first ----------
 let c=await claim();assert.deepEqual([c.row.id,c.row.was,(await row(b.id)).status],[b.id,'pending','running']);
 c=await claim();assert.deepEqual([c.row.id,c.row.was],[b.id,'running'],'one that ended half way comes back first, and says so');
 assert.equal((await act(b.id,'cancel')).error,'running','not while the robot is on it');
 assert.equal((await report(b.id,'maybe')).error,'status');assert.equal((await report(999,'done')).error,'no_request');
 assert.equal((await report(b.id,'pending')).ok,true);assert.equal((await row(b.id)).status,'pending','PharmaFly was busy: it waits again');
 await claim();assert.equal((await report(b.id,'done',null,{at:'x'})).ok,true);assert.deepEqual([(await row(b.id)).status,(await row(b.id)).fin,(await row(b.id)).result],['done',true,{at:'x'}]);
 assert.equal((await act(b.id,'cancel')).error,'entered');assert.equal((await report(b.id,'failed','late')).error,'closed','a finished one stays finished');
 // it stopped: the reason is his to read; he sends it again or cancels it
 c=await claim();assert.equal(c.row.id,s.id);await report(s.id,'failed','وقف عشان تجربة');
 assert.deepEqual([(await row(s.id)).status,(await row(s.id)).why],['failed','وقف عشان تجربة']);
 assert.equal((await act(s.id,'retry')).status,'pending');assert.equal((await row(s.id)).why,null);assert.equal((await act(s.id,'cancel')).status,'cancelled');
 assert.equal((await act(s.id,'retry')).error,'closed');assert.equal((await act(s.id,'cancel')).ok,true,'cancelled twice says cancelled');assert.equal((await act(s.id,'boom')).error,'action');assert.equal((await act(999,'cancel')).error,'no_request');
 // three days old: not carried out by surprise
 await db.query(`update public.ar_item_ops set created_at=now()-interval '4 days' where id=$1`,[q.id]);
 c=await claim();assert.equal(c.row.id,u.id);assert.match((await row(q.id)).why,/3 أيام/);
 // his «↩️» on that line is closed with the return; a mark of another line, and one not returned yet, stay
 await db.query("insert into public.ar_return_marks values (1,901,8,'2029-05-01','returned'),(2,901,8,'2030-01-01','returned'),(3,901,8,'2029-05-01','marked'),(4,900,8,'2029-05-01','returned')");
 await report(u.id,'done');
 assert.deepEqual((await db.query("select id,status,cancelled_at is not null as at from public.ar_return_marks order by id")).rows.map((r)=>[r.id,r.status,r.at]),[[1,'cancelled',true],[2,'returned',false],[3,'marked',false],[4,'returned',false]]);
 assert.equal((await act(q.id,'retry')).status,'pending');c=await claim();assert.equal(c.row.id,q.id);await report(q.id,'done');
 assert.equal((await claim()).row,null);
 console.log('item-ops-robot-migration ok');
})().catch((e)=>{console.error(e);process.exit(1)});
