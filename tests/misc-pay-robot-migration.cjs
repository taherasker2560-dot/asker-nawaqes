// The robot types an expense and the owner's own withdrawal too (owner 2026-12-30): migration 202612302200 over the suppliers' payments, on an in-memory Postgres.
// His press or his spoken yes makes one; the same kind and amount in one day is asked about; a withdrawal has no party, so another one of that day is never taken for this one;
// a stop asks him with buttons; the pharmacy's data closes it. Made-up keys, kinds and boxes only.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const read=(n)=>fs.readFileSync(path.join(__dirname,'..','supabase','migrations',n+'.sql'),'utf8');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',STAFF='00000000-0000-4000-8000-0000000000f1';
const sha=(k)=>crypto.createHash('sha256').update(k).digest('hex');
const KEY='a'.repeat(64),BAD='b'.repeat(64),PHONE='c'.repeat(64),LAPTOP='d'.repeat(64);
(async()=>{
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
 GRANT USAGE ON SCHEMA public, auth TO anon, authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
 CREATE TABLE public.ar_sync_keys(key_hash text PRIMARY KEY, last_used_at timestamptz); INSERT INTO public.ar_sync_keys(key_hash) VALUES ('${sha(KEY)}');
 CREATE FUNCTION public.ar_invoice_review_auth(p_key text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
 BEGIN IF p_key IS NULL OR NOT EXISTS (SELECT 1 FROM public.ar_sync_keys k WHERE k.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')) THEN RAISE EXCEPTION 'bad key' USING errcode = '28000'; END IF; END $f$;
 CREATE TABLE public.ar_customers(id bigint primary key, name text, credit_limit numeric(14,2), balance numeric(14,2) default 0);
 CREATE TABLE public.ar_vendors(id bigint primary key, name text, short text, balance numeric(14,2));
 CREATE TABLE public.ar_customer_stops(customer_id bigint primary key, stopped_at timestamptz not null default now(), stopped_by uuid default auth.uid());
 CREATE TABLE public.ar_stock(item_id bigint primary key, name text not null, price numeric(12,2), packs numeric(12,2) not null default 0, units numeric(12,2) not null default 0, parts integer);
 INSERT INTO public.ar_customers VALUES (7,'عميل تجربة',5000,1200);
 INSERT INTO public.ar_vendors VALUES (50,'مخزن تجربة','TST',45000),(51,'مخزن تاني','TS2',900);`);
 for(const f of ['202611122330_ar_temp_sales','202611130030_ar_temp_sales_kind','202611130600_ar_temp_sales_adjust','202611150100_ar_adam','202611150400_ar_adam_ops','202611151900_ar_cash']) await db.exec(read(f));
 await db.exec(`ALTER TABLE public.ar_temp_sales ADD COLUMN created_by uuid DEFAULT auth.uid();`);   // 202611130200
 for(const f of ['202611190300_ar_pay_orders','202611190400_ar_pay_owner','202611190930_ar_pay_fix','202611220100_ar_robot_limits','202611220300_ar_robot_laptop','202611221500_ar_robot_ask','202611230100_ar_temp_sales_payment','202612131500_ar_transfers','202612301100_ar_payment_box']) await db.exec(read(f));
 await db.exec(`INSERT INTO public.ar_cash_accounts(id,name,type,balance) VALUES (1,'درج تجربة',0,900),(3,'محفظة فودافون تجربة',0,10),(4,'احتياطي تجربة',1,9000); INSERT INTO public.ar_cash_cats(id,name) VALUES (5,'بوفيه تجربة');
  SELECT set_config('test.uid','${OWNER}',false);`);
 await db.exec(read('202612301400_ar_vendor_pay_robot'));
 // written down before the change: one of each, by hand
 await db.exec(`SET ROLE authenticated`);
 const olds=[];for(const [k,p] of [['expense',5],['owner',null]]) olds.push((await db.query(`SELECT public.ar_pay_order_save(null,$1,1,$2,61,null,true) r`,[k,p])).rows[0].r.id);
 await db.exec(`RESET ROLE`);
 const sql=read('202612302200_ar_misc_pay_robot');await db.exec(sql);await db.exec(sql); // applied twice: safe
 await db.exec(`INSERT INTO public.ar_cash_cats(id,name) VALUES (12,'انتقالات تجربة') ON CONFLICT DO NOTHING; GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated; INSERT INTO public.ar_adam_keys(key_hash,role,label) VALUES ('${sha(PHONE)}','phone','p'),('${sha(LAPTOP)}','laptop','l');`);
 const one=async(q,p=[])=>(await db.query(q,p)).rows[0];
 const as=async(who,q,p=[])=>{await db.exec(`RESET ROLE; SELECT set_config('test.uid','${who==='owner'?OWNER:who==='staff'?STAFF:''}',false); SET ROLE ${who==='laptop'?'anon':'authenticated'}`);try{return (await db.query(q,p)).rows}finally{await db.exec('RESET ROLE')}};
 const rpc=async(who,name,args)=>(await as(who,`SELECT public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) r`,args))[0].r;
 const save=(o={},who='owner')=>rpc(who,'ar_pay_order_save',[o.id??null,o.kind??'expense',o.box??1,o.party===undefined?(o.kind==='owner'?null:5):o.party,o.amount??500,o.memo??null,o.approve??false,o.robot??true,o.again===undefined?false:o.again]);
 const act=(id,a,who='owner')=>rpc(who,'ar_pay_order_act',[id,a]);
 const claim=()=>rpc('laptop','ar_pay_robot_claim',[KEY]).then((r)=>r.row);
 const report=(id,o={})=>rpc('laptop','ar_pay_robot_report',[KEY,id,o.typing??null,o.state??null,o.code??null,o.why??null]);
 const row=(id)=>one(`SELECT status,robot,robot_typed typed,robot_code code,robot_why why,again_at is not null again,skip,move_id FROM public.ar_pay_orders WHERE id=$1`,[id]);
 const asks=async()=>(await db.query(`SELECT id,ref_id,title,details,options,status FROM public.ar_robot_reports WHERE job='vendor_pay' AND status='open' ORDER BY id`)).rows;
 const pays=()=>rpc('laptop','ar_robot_sales_poll',[KEY]).then((r)=>r.pays);
 let mid=1000;
 // a move in PharmaFly's data (its own clock), ago minutes back
 const move=async(amount,{op=1005,box=1,ago=0}={})=>{const id=++mid;await db.query(`INSERT INTO public.ar_cash_moves(id,account_id,at,op,kind,amount,who,dealer_id) VALUES ($1,$2,(now() at time zone 'Africa/Cairo') - make_interval(mins => $3::int),$4,$5,$6,'x',case when $4::int=9 then 50 end)`,[id,box,ago,op,op===51?'owner':op===9?'vendor':op>1000?'expense':'sales',-amount]);await db.exec('SELECT public.ar_pay_match()');return id};
 const done=async(id)=>{await claim();await report(id,{typing:true});await report(id,{state:'saved'})};
 // what is behind us: yesterday's, so that one test's orders are not another's «same one today»
 const yesterday=()=>db.exec(`UPDATE public.ar_cash_moves SET at=at-interval '2 days'; UPDATE public.ar_pay_orders SET created_at=created_at-interval '2 days', approved_at=approved_at-interval '2 days', robot_at=robot_at-interval '2 days', robot_saved_at=robot_saved_at-interval '2 days', closed_at=closed_at-interval '2 days', again_at=again_at-interval '2 days'`);
 for(const id of olds){const r=await row(id);assert.deepEqual([r.status,r.robot],['approved',null],'by hand, as it was');assert.equal((await act(id,'robot')).error,'by_hand','he said he types it himself');assert.equal((await act(id,'cancel')).ok,true)}

 // ---------- who may ----------
 await assert.rejects(()=>save({},'staff'),/owner only/);await assert.rejects(()=>rpc('laptop','ar_pay_order_save',[null,'owner',1,null,5,null,true,true,true]),/permission denied/);
 await assert.rejects(()=>rpc('owner','ar_pay_same_today',['owner',null,5,null]),/permission denied/);await assert.rejects(()=>rpc('owner','ar_pay_op',['owner',null]),/permission denied/);
 assert.equal((await save({party:99})).error,'party');assert.equal((await save({box:99})).error,'account');assert.equal((await save({amount:0})).error,'amount');

 // ---------- both kinds: his press → the laptop → «حفظ» → the pharmacy's data ----------
 for(const [kind,op,other] of [['expense',1005,1012],['owner',51,1005]]){
  const o=await save({kind,amount:150.25,memo:'بنزين'});assert.equal(o.ok,true,kind);assert.equal(await pays(),1);
  const c=await claim();assert.deepEqual([Number(c.id),c.kind,c.cat_id,Number(c.amount),c.account_id,c.memo,c.robot,c.vendor_name],[Number(o.id),kind,kind==='expense'?5:null,150.25,1,'بنزين','running',null]);
  assert.equal((await rpc('laptop','ar_pay_robot_get',[KEY,o.id])).row.kind,kind);
  assert.equal((await save({kind,amount:150.25})).error,'same_today');
  if(kind==='expense')assert.equal((await save({party:12,amount:150.25,robot:false})).ok,true,'another kind of expense is another one');
  // others of that day are not this one
  await move(70,{op});await move(150.25,{op:other});assert.equal((await row(o.id)).status,'approved');
  assert.equal((await report(o.id,{typing:true})).ok,true);assert.equal((await act(o.id,'cancel')).error,'running');
  assert.equal((await report(o.id,{state:'saved'})).ok,true);assert.equal((await act(o.id,'cancel')).error,'entered');assert.equal(await pays(),0);
  const m=await move(150.25,{op});const r=await row(o.id);assert.deepEqual([r.status,Number(r.move_id)],['matched',m]);assert.deepEqual(await asks(),[]);
  // a second one like it, and he says so
  assert.equal((await save({kind,amount:150.25})).error,'same_today');const b=await save({kind,amount:150.25,again:true});assert.equal((await row(b.id)).robot,'asked');assert.ok((await row(b.id)).skip.map(Number).includes(m));
  await done(b.id);const m2=await move(150.25,{op});assert.equal(Number((await row(b.id)).move_id),m2);await db.exec('SELECT public.ar_pay_match()');assert.deepEqual(await asks(),[],'two that he asked for are not «two alike»');
  await yesterday();
 }

 // ---------- a stop: what it is, no name and no amount in the title ----------
 for(const [kind,op,w] of [['expense',1005,'مصروف'],['owner',51,'مسحوب']]){
  const o=await save({kind,amount:820,memo:'لفلان'});await claim();await report(o.id,{state:'stopped',code:'ready',why:'الشاشة متملية'});
  let q=await asks();assert.equal(q.length,1);assert.equal(q[0].title,w+': أول مرة، مستني «حفظ» منك');assert.match(q[0].details,/ · لفلان · 820 ج من درج تجربة\. الشاشة/);assert.deepEqual(q[0].options.map((x)=>x.key),['seen','cancel']);
  await report(o.id,{state:'stopped',code:'same',why:'x'});q=await asks();assert.deepEqual([q.length,q[0].title,q[0].options[0].label],[1,w+': فيه واحد زيه','دي عملية تانية، نفّذها']);
  assert.equal((await rpc('owner','ar_robot_answer',[q[0].id,'robot_again',null])).ok,true);assert.equal((await row(o.id)).robot,'asked');
  await claim();await report(o.id,{state:'stopped',code:'screen',why:'x'});q=await asks();assert.equal(q[0].title,w+': الروبوت وقف');assert.doesNotMatch(q[0].title,/820|فلان/);
  // others of the same kind, that day, while it waits: another amount is another one; the same amount from another box is asked about
  await move(33,{op});assert.equal((await row(o.id)).status,'approved');
  const m=await move(820,{op,box:3});let r=await row(o.id);assert.deepEqual([r.status,Number(r.move_id)],['mismatch',m]);assert.equal((await act(o.id,'skip')).status,'approved');
  assert.equal((await act(o.id,'robot')).ok,true);
  // his own hand from the same box closes it
  await claim();await report(o.id,{state:'stopped',code:'screen',why:'x'});const h=await move(820,{op});r=await row(o.id);assert.deepEqual([r.status,Number(r.move_id),(await asks()).length],['matched',h,0]);
  // one like it is there when he presses it: the question becomes that one
  const p=await save({kind,amount:821});await claim();await report(p.id,{state:'stopped',code:'screen',why:'x'});await save({kind,amount:821,robot:false,again:true});
  assert.equal((await act(p.id,'robot')).error,'same_today');assert.match((await row(p.id)).why,kind==='expense'?/^فيه مصروف من نفس النوع بنفس المبلغ النهارده/:/^فيه مسحوب بنفس المبلغ النهارده/);
  await act(p.id,'cancel');await yesterday();
 }

 // ---------- one the robot has not typed is never closed by a payment made before he sent it (review 12-30) ----------
 const put=async(amount,{op=51,box=1,ago=0,sign=-1}={})=>{const id=++mid;await db.query(`INSERT INTO public.ar_cash_moves(id,account_id,at,op,kind,amount,who,dealer_id) VALUES ($1,$2,(now() at time zone 'Africa/Cairo') - make_interval(mins => $3::int),$4,$5,$6,'x',case when $4::int=9 then 50 end)`,[id,box,ago,op,op===51?'owner':op===50?'other_in':op===9?'vendor':'expense',sign*amount]);return id};
 for(const [kind,op,party] of [['expense',1005,5],['owner',51,null],['vendor',9,50]]){
  // by hand 20 minutes ago, and the data comes after his press: the robot still takes the new one, finds that one and asks him
  let o=await save({kind,party,amount:510});await put(510,{op,ago:20});await db.exec('SELECT public.ar_pay_match()');assert.deepEqual([(await row(o.id)).status,(await row(o.id)).robot],['approved','asked']);
  assert.equal((await claim()).id,o.id);await report(o.id,{state:'stopped',code:'same',why:'x'});await db.exec('SELECT public.ar_pay_match()');
  let q=await asks();assert.equal((await row(o.id)).status,'approved');assert.deepEqual([q.length,q[0].options[0].key],[1,'robot_again'],'his question stays');
  // «another one»: it is typed, and its own payment closes it
  assert.equal((await rpc('owner','ar_robot_answer',[q[0].id,'robot_again',null])).ok,true);await db.exec('SELECT public.ar_pay_match()');assert.equal((await row(o.id)).robot,'asked');
  await done(o.id);const mine=await move(510,{op});assert.deepEqual([(await row(o.id)).status,Number((await row(o.id)).move_id),(await asks()).length],['matched',mine,0]);await yesterday();
  // «another one» said before the data has the first: the first does not close it when it comes
  o=await save({kind,party,amount:520});await claim();await report(o.id,{state:'stopped',code:'same',why:'x'});await rpc('owner','ar_robot_answer',[(await asks())[0].id,'robot_again',null]);
  await put(520,{op,ago:20});await db.exec('SELECT public.ar_pay_match()');assert.deepEqual([(await row(o.id)).status,(await row(o.id)).robot],['approved','asked']);await act(o.id,'cancel');await yesterday();
  // a bigger one and a «دعم» for the difference: not this one's, before it is typed and after
  o=await save({kind,party,amount:300});await put(1000,{op,ago:5});await put(700,{op:50,sign:1,ago:3});await db.exec('SELECT public.ar_pay_match()');assert.equal((await row(o.id)).status,'approved');
  await done(o.id);assert.equal((await row(o.id)).status,'approved');const own=await move(300,{op});assert.deepEqual([(await row(o.id)).status,Number((await row(o.id)).move_id),(await asks()).length],['matched',own,0]);await yesterday();
  // the first time: filled and left for his «حفظ», which comes after his press
  o=await save({kind,party,amount:330});await claim();await report(o.id,{state:'stopped',code:'ready',why:'x'});q=await asks();assert.match(q[0].options[1].label,/خروج/);const hand=await move(330,{op});assert.deepEqual([(await row(o.id)).status,Number((await row(o.id)).move_id),(await asks()).length],['matched',hand,0]);await yesterday();
  // «حفظ» pressed, an answer it does not know, nothing saved; the data brings only the one made by hand before: it is not this one, and «شوف تاني» does not make it so
  o=await save({kind,party,amount:340});await claim();await report(o.id,{typing:true});await put(340,{op,ago:5});await db.exec('SELECT public.ar_pay_match()');assert.equal((await row(o.id)).status,'approved');
  await report(o.id,{state:'stopped',code:'missing',why:'x'});await db.exec('SELECT public.ar_pay_match()');assert.notEqual((await row(o.id)).status,'matched');
  await db.query("UPDATE public.ar_pay_orders SET robot_at=now()-interval '3 minutes', created_at=now()-interval '3 minutes', status='approved', move_id=null, move=null, robot='stopped' WHERE id=$1",[o.id]);
  await act(o.id,'robot');const late=await put(340,{op,ago:2});await db.exec('SELECT public.ar_pay_match()');assert.deepEqual([(await row(o.id)).status,Number((await row(o.id)).move_id)],['matched',late],'looked for again: its own, two minutes old');await yesterday();await db.exec("UPDATE public.ar_robot_reports SET status='done' WHERE status='open'");
  // the pharmacy's clock five minutes behind: a confirmed save is still found; and the nearest one is it, not the older one by hand
  o=await save({kind,party,amount:350});await done(o.id);const own5=mid+2;mid+=2;
  await db.query(`INSERT INTO public.ar_cash_moves(id,account_id,at,op,kind,amount,who,dealer_id) SELECT v.id,1,(now() at time zone 'Africa/Cairo') - make_interval(mins => v.ago),$3::int,$4,-350,'x',$5::bigint FROM (VALUES ($1::bigint,9),($2::bigint,5)) v(id,ago)`,[own5-1,own5,op,op===51?'owner':op===9?'vendor':'expense',party]);await db.exec('SELECT public.ar_pay_match()');assert.deepEqual([(await row(o.id)).status,Number((await row(o.id)).move_id)],['matched',own5]);await yesterday();await db.exec("UPDATE public.ar_robot_reports SET status='done' WHERE status='open'");
  // he pays by hand while it still waits for a free PharmaFly: the server closes nothing, the laptop asks him
  o=await save({kind,party,amount:360});const meanwhile=await move(360,{op});assert.equal((await row(o.id)).status,'approved');assert.equal((await claim()).id,o.id);
  await report(o.id,{state:'stopped',code:'same',why:'x'});await db.exec('SELECT public.ar_pay_match()');assert.deepEqual([(await row(o.id)).status,Number((await row(o.id)).move_id)],['matched',meanwhile],'made after he sent it: it is this one');await yesterday();
 }

 // ---------- by hand, as before: another withdrawal of that day is shown to him as a difference ----------
 const h1=await save({kind:'owner',amount:300,robot:false,approve:true});await move(45,{op:51});assert.equal((await row(h1.id)).status,'mismatch');await act(h1.id,'cancel');await yesterday();

 // ---------- «حفظ» pressed and newer data does not have it ----------
 const e=await save({kind:'owner',amount:333});await done(e.id);
 await db.query(`UPDATE public.ar_pay_orders SET robot_saved_at=now()-interval '30 minutes', created_at=now()-interval '31 minutes' WHERE id=$1`,[e.id]);
 await move(16,{op:1,ago:2});let r=await row(e.id);assert.deepEqual([r.status,r.robot,r.code],['approved','stopped','missing']);assert.match(r.why,/والعملية مش باينة/);
 let q=await asks();assert.equal(q[0].title,'مسحوب محتاج مراجعة');await move(333,{op:51});assert.deepEqual([(await row(e.id)).status,(await asks()).length],['matched',0]);await yesterday();

 // ---------- he had typed one by hand minutes before and the copy came after the robot's: told once ----------
 for(const [kind,op,title] of [['expense',1005,'مصروفين زي بعض في يوم واحد'],['owner',51,'مسحوبين زي بعض في يوم واحد']]){
  const u=await save({kind,amount:906});await done(u.id);const i=mid+1;mid+=2;
  await db.query(`INSERT INTO public.ar_cash_moves(id,account_id,at,op,kind,amount,who) VALUES ($1,3,(now() at time zone 'Africa/Cairo') - interval '1 second',$3,$4,-906,'x'),($2,1,now() at time zone 'Africa/Cairo',$3,$4,-906,'x')`,[i,i+1,op,kind]);
  await db.exec('SELECT public.ar_pay_match(); SELECT public.ar_pay_match();');assert.equal(Number((await row(u.id)).move_id),i+1);
  q=await asks();assert.deepEqual([q.length,q[0].title,q[0].options[0].key],[1,title,'seen']);assert.equal((await rpc('owner','ar_robot_answer',[q[0].id,'seen',null])).ok,true);
 }
 await yesterday();

 // ---------- «آدم» ----------
 const req=async()=>(await one(`WITH a AS (INSERT INTO public.ar_adam_requests(convo,body,status) VALUES ('t','x','done') RETURNING id) INSERT INTO public.ar_adam_requests(convo,body,status,answer,confirmed_at,confirm_of) SELECT 't','x','working','yes',now(),a.id FROM a RETURNING id`)).id;
 const adam=(q,o)=>rpc('laptop','ar_adam_do',[LAPTOP,q,o.action??'record_payment',JSON.stringify(o)]);
 const q1=await req();let z=await adam(q1,{party:'expense',id:12,amount:150,box:1,note:' بنزين  للعربية ',seq:1});assert.deepEqual([z.ok,z.name,z.box_name],[true,'انتقالات تجربة','درج تجربة']);
 r=await one('SELECT kind,cat_id,memo,status,robot FROM public.ar_pay_orders WHERE id=$1',[z.pay_id]);assert.deepEqual([r.kind,r.cat_id,r.memo,r.status,r.robot],['expense',12,'بنزين للعربية','approved','asked'],'his words, with nothing added: they go to PharmaFly');
 assert.equal((await adam(q1,{party:'expense',id:12,amount:150,box:1,seq:1})).error,'duplicate');
 z=await adam(q1,{party:'owner',amount:500,box:3,seq:2});assert.equal(z.name,'صاحب المنشأة');const own=z.pay_id;
 z=await adam(q1,{party:'owner',id:7,amount:500,box:1,seq:3});assert.equal(z.error,'same_today','the same withdrawal today');assert.match(z.at,/^\d\d:\d\d$/);
 for(const bad of [{party:'owner',amount:9,seq:4},{party:'expense',id:12,amount:9,box:99,seq:4},{party:'expense',amount:9,box:1,seq:4},{party:'owner',amount:0,box:1,seq:4},{party:'gift',id:1,amount:9,box:1,seq:4},{id:1,amount:9,box:1,seq:4}]) assert.equal((await adam(q1,bad)).error,'args',JSON.stringify(bad));
 assert.equal((await adam(q1,{party:'expense',id:99,amount:9,box:1,seq:4})).error,'no_kind');
 const q2=await req();assert.equal((await adam(q2,{action:'cancel_op',target:'pay',id:own})).ok,true);assert.equal((await row(own)).status,'cancelled');
 console.log('misc-pay-robot-migration: ok');
})().catch((e)=>{console.error(e);process.exit(1)});
