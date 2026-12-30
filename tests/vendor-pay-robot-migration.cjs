// «💸 ادفعله» and the robot (owner 2026-12-30): migration 202612301400 on an in-memory Postgres, over the migrations it builds on.
// A supplier's payment is typed by the robot only from his signed-in press or his spoken yes; the same payment twice in one day is asked about; what is being saved
// cannot be cancelled; a stop asks him with buttons; the pharmacy's data closes it. Made-up keys, suppliers and boxes only.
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
 // an order of the old page from before the change
 await db.exec(`SET ROLE authenticated`);const old=(await db.query(`SELECT public.ar_pay_order_save(null,'vendor',4,51,120,null,true) r`)).rows[0].r;assert.equal(old.status,'approved');await db.exec(`RESET ROLE`);
 const sql=read('202612301400_ar_vendor_pay_robot');
 await db.exec(sql);await db.exec(sql); // applied twice: safe
 const misc=read('202612302200_ar_misc_pay_robot');await db.exec(misc);await db.exec(misc); // the expenses and the owner's withdrawals (tests/misc-pay-robot-migration.cjs): suppliers' payments stay as they were
 await db.exec(`GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated; INSERT INTO public.ar_adam_keys(key_hash,role,label) VALUES ('${sha(PHONE)}','phone','p'),('${sha(LAPTOP)}','laptop','l');`);
 const one=async(q,p=[])=>(await db.query(q,p)).rows[0];
 const as=async(who,q,p=[])=>{await db.exec(`RESET ROLE; SELECT set_config('test.uid','${who==='owner'?OWNER:who==='staff'?STAFF:''}',false); SET ROLE ${who==='laptop'?'anon':'authenticated'}`);try{return (await db.query(q,p)).rows}finally{await db.exec('RESET ROLE')}};
 const rpc=async(who,name,args)=>(await as(who,`SELECT public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) r`,args))[0].r;
 const save=(o={},who='owner')=>rpc(who,'ar_pay_order_save',[o.id??null,o.kind??'vendor',o.box??4,o.party===undefined?50:o.party,o.amount??500,o.memo??null,o.approve??false,o.robot??true,o.again===undefined?false:o.again]);
 const act=(id,a,who='owner')=>rpc(who,'ar_pay_order_act',[id,a]);
 const claim=()=>rpc('laptop','ar_pay_robot_claim',[KEY]).then((r)=>r.row);
 const report=(id,o={})=>rpc('laptop','ar_pay_robot_report',[KEY,id,o.typing??null,o.state??null,o.code??null,o.why??null]);
 const row=(id)=>one(`SELECT status,robot,robot_typed typed,robot_code code,robot_why why,again_at is not null again,skip,move_id FROM public.ar_pay_orders WHERE id=$1`,[id]);
 const asks=async()=>(await db.query(`SELECT id,ref_id,title,details,options,status FROM public.ar_robot_reports WHERE job='vendor_pay' AND status='open' ORDER BY id`)).rows;
 const pays=()=>rpc('laptop','ar_robot_sales_poll',[KEY]).then((r)=>r.pays);
 let mid=1000;
 // a payment in PharmaFly's data (its own clock), $1 minutes ago
 const move=async(amount,{party=50,box=4,ago=0,op=9}={})=>{const id=++mid;await db.query(`INSERT INTO public.ar_cash_moves(id,account_id,at,op,kind,amount,who,dealer_id) VALUES ($1,$2,(now() at time zone 'Africa/Cairo') - make_interval(mins => $3::int),$4,$5,$6,'x',$7)`,[id,box,ago,op,op===9?'vendor':'sales',op===9?-amount:amount,op===9?party:null]);return id};
 // (a test that runs in the first hour of the day would look at yesterday's moves: the minutes above stay inside today)
 const early=(await one(`SELECT extract(hour from now() at time zone 'Africa/Cairo')::int h`)).h===0;
 assert.deepEqual([(await row(old.id)).status,(await row(old.id)).robot],['approved',null],'an order from before stays as it was, by hand');

 // ---------- who may ----------
 await assert.rejects(()=>save({},'staff'),/owner only/);await assert.rejects(()=>rpc('laptop','ar_pay_order_save',[null,'vendor',4,50,5,null,true,true,true]),/permission denied/);
 await assert.rejects(()=>rpc('laptop','ar_pay_robot_claim',[BAD]),/bad key/);await assert.rejects(()=>rpc('laptop','ar_pay_robot_get',[BAD,1]),/bad key/);await assert.rejects(()=>rpc('laptop','ar_pay_robot_report',[BAD,1,null,null,null,null]),/bad key/);
 await assert.rejects(()=>rpc('owner','ar_pay_same_today',['vendor',50,5,null]),/permission denied/);
 assert.equal((await save({kind:'gift',party:5})).error,'kind');
 assert.equal((await save({amount:0})).error,'amount');assert.equal((await save({box:99})).error,'account');assert.equal((await save({party:99})).error,'party');
 // the old page's call (seven names) still works and asks nothing
 assert.equal((await as('owner',`SELECT public.ar_pay_order_save(p_id=>null,p_kind=>'expense',p_account=>1,p_party=>5,p_amount=>20,p_memo=>null,p_approve=>true) r`))[0].r.status,'approved');

 // ---------- his press: approved and asked in one go ----------
 assert.equal(await pays(),0);
 const a=await save({amount:500.5,memo:'تحت الحساب'});assert.equal(a.status,'approved');
 assert.deepEqual([(await row(a.id)).robot,await pays()],['asked',1]);
 // the same again today: asked, with the time; his «دي دفعة تانية» makes it
 const twice=await save({amount:500.5});assert.equal(twice.error,'same_today');assert.match(twice.at,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/);
 assert.equal((await save({amount:500.5,party:51})).ok,true,'another supplier is another payment');await db.exec(`UPDATE public.ar_pay_orders SET status='cancelled' WHERE vendor_id=51 AND amount=500.5`);
 // the laptop takes it, with the supplier's names
 let r=await claim();assert.equal(Number(r.id),Number(a.id));assert.deepEqual([r.vendor_short,Number(r.amount),r.account_id,r.robot],['TST',500.5,4,'running']);
 assert.equal((await act(a.id,'robot')).error,'running','one press is one run');
 // another payment of that supplier that comes meanwhile is not its difference
 await move(70,{ago:1});assert.equal((await row(a.id)).status,'approved');
 // cancel works until «حفظ» is told; from then on it does not
 assert.equal((await report(a.id,{state:'saved'})).error,'not_typed');
 assert.equal((await report(a.id,{typing:true})).ok,true);assert.equal((await act(a.id,'cancel')).error,'running');
 const done=await report(a.id,{state:'saved'});assert.deepEqual([done.ok,done.status,done.robot],[true,'approved','saved']);
 assert.equal((await act(a.id,'cancel')).error,'entered');assert.equal((await act(a.id,'robot')).error,'entered');assert.equal(await pays(),0);assert.equal(await claim(),null);
 assert.deepEqual(await asks(),[],'nothing to ask');
 // the pharmacy's data closes it
 const m1=await move(500.5);r=await row(a.id);assert.deepEqual([r.status,Number(r.move_id)],['matched',m1]);
 assert.equal((await report(a.id,{state:'stopped'})).error,'closed');

 // ---------- a second one of the same amount the same day: never closed by the first one's payment ----------
 assert.equal((await save({amount:500.5})).error,'same_today');
 const b=await save({amount:500.5,again:true});r=await row(b.id);assert.deepEqual([b.status,r.robot,r.again,r.skip.map(Number)],['approved','asked',true,[m1]]);
 // one he entered by hand a minute ago that the system already has
 if(!early){const h=await move(640,{ago:5}),x=await save({amount:640,again:true});assert.equal(x.status,'approved','the payment he already knows of does not close the new one');assert.deepEqual((await row(x.id)).skip.map(Number),[h]);await act(x.id,'cancel');}
 // cancelled before the laptop takes it, and while it only fills the screen
 await claim();assert.equal((await act(b.id,'cancel')).status,'cancelled');assert.equal((await report(b.id,{typing:true})).error,'closed','so «حفظ» is not pressed');assert.equal(await claim(),null);

 // ---------- it stops: a question with buttons, no name and no amount in the title ----------
 const c=await save({amount:800});await claim();await report(c.id,{state:'stopped',code:'screen',why:'شاشة فارمافلاي مش زي المتوقع. ما اتسجلتش حاجة'});
 let q=await asks();assert.equal(q.length,1);assert.equal(q[0].ref_id,String(c.id));assert.equal(q[0].title,'دفعة لمورد: الروبوت وقف');assert.doesNotMatch(q[0].title,/800|تجربة/);assert.match(q[0].details,/مخزن تجربة · 800 ج من احتياطي تجربة\. شاشة/);
 assert.deepEqual(q[0].options.map((o)=>o.key),['robot','cancel']);assert.equal(await pays(),0,'a stopped one waits for him');
 // his «جرّب تاني» on the question = the button in the account
 await assert.rejects(async()=>{const z=await rpc('staff','ar_robot_answer',[q[0].id,'robot',null]);if(!z.ok)throw new Error(z.error)},/owner-only/);
 assert.equal((await rpc('owner','ar_robot_answer',[q[0].id,null,'اعملها'])).error,'button','his own words are not an order about money');
 assert.equal((await rpc('owner','ar_robot_answer',[q[0].id,'robot',null])).status,'approved');assert.deepEqual([(await row(c.id)).robot,(await asks()).length],['asked',0]);
 // the copy shows the same payment today that the system did not know of
 await claim();await report(c.id,{state:'stopped',code:'same',why:'فيه دفعة زيها في فارمافلاي'});
 q=await asks();assert.equal(q[0].title,'دفعة لمورد: فيه دفعة زيها');assert.deepEqual(q[0].options.map((o)=>o.key),['robot_again','cancel']);
 assert.equal((await act(c.id,'robot_again')).ok,true);assert.deepEqual([(await row(c.id)).again,(await asks()).length],[true,0],'from the account the question closes by itself');
 // the first time: filled and left for his «حفظ»
 await claim();await report(c.id,{state:'stopped',code:'ready',why:'الشاشة متملية'});q=await asks();assert.match(q[0].title,/أول مرة/);assert.deepEqual(q[0].options.map((o)=>o.key),['seen','cancel']);
 assert.equal((await rpc('owner','ar_robot_answer',[q[0].id,'seen',null])).ok,true);assert.equal((await row(c.id)).robot,'stopped','«تمام» changes nothing in the payment');
 const m2=await move(800);r=await row(c.id);assert.deepEqual([r.status,Number(r.move_id)],['matched',m2],'his own «حفظ» closes it');

 // ---------- «حفظ» was pressed and nobody knows: only looked for, and cancelling is his ----------
 const d=await save({amount:910});await claim();await report(d.id,{typing:true});assert.equal(await claim(),null,'it waits for the copy');
 await db.query(`UPDATE public.ar_pay_orders SET updated_at=now()-interval '11 minutes' WHERE id=$1`,[d.id]);assert.equal(await pays(),1);r=await claim();assert.equal(r.robot_typed,true,'the laptop is told that it was pressed');
 await report(d.id,{state:'stopped',code:'unknown',why:'x'});q=await asks();assert.equal(q[0].options[0].label,'شوف تاني في الداتا');
 assert.equal((await rpc('owner','ar_robot_answer',[q[0].id,'cancel',null])).status,'cancelled');assert.deepEqual(await asks(),[]);

 // ---------- saved, and newer data does not have it: he is told, it is never asked again by itself ----------
 await db.exec(`UPDATE public.ar_cash_moves SET at=at-interval '2 hours'`);
 const e=await save({amount:333});await claim();await report(e.id,{typing:true});await report(e.id,{state:'saved'});
 await db.query(`UPDATE public.ar_pay_orders SET robot_saved_at=now()-interval '30 minutes', created_at=now()-interval '31 minutes' WHERE id=$1`,[e.id]);
 await move(15,{op:1,box:1,ago:27});assert.equal((await row(e.id)).robot,'saved','a move from before is no proof');
 await move(16,{op:1,box:1,ago:2});r=await row(e.id);assert.deepEqual([r.status,r.robot,r.code],['approved','stopped','missing']);assert.equal(await pays(),0);
 q=await asks();assert.equal(q[0].title,'دفعة لمورد محتاجة مراجعة');
 await move(333);assert.equal((await row(e.id)).status,'matched','it came late: closed, and the question with it');assert.deepEqual(await asks(),[]);

 // ---------- another box or amount in the data: a difference, his to judge, as before ----------
 const f=await save({amount:444,robot:false,approve:true});await move(444,{box:1});assert.equal((await row(f.id)).status,'mismatch');
 assert.equal((await act(f.id,'robot')).error,'mismatch','he says first whether that one is it');assert.equal((await act(f.id,'accept')).status,'matched');
 // stopped, and a payment of his own with another amount comes: the question about the robot closes, the difference is what he sees
 const f2=await save({amount:455});await claim();await report(f2.id,{state:'stopped',code:'screen',why:'x'});assert.equal((await asks()).length,1);
 const m3=await move(450);r=await row(f2.id);assert.deepEqual([r.status,Number(r.move_id),(await asks()).length],['mismatch',m3,0]);assert.equal((await act(f2.id,'robot')).error,'mismatch');
 assert.equal((await act(f2.id,'skip')).status,'approved');assert.equal((await asks()).length,1,'«مش هي»: the robot\'s question is back');
 // the same payment shows up from another box before he presses «جرّب تاني»: a difference; «مش هي» is his answer about it, so it is not asked a second time
 await move(455,{box:3});assert.equal((await row(f2.id)).status,'mismatch');await act(f2.id,'skip');assert.equal((await act(f2.id,'robot')).ok,true);await claim();await report(f2.id,{state:'stopped',code:'screen',why:'x'});
 // another order like it is written meanwhile: the question becomes the one about it
 const f3=await save({amount:455,robot:false,again:true});const z1=await act(f2.id,'robot');assert.equal(z1.error,'same_today');q=await asks();assert.deepEqual([q.length,q[0].options[0].key],[1,'robot_again']);await act(f3.id,'cancel');
 assert.equal((await rpc('owner','ar_robot_answer',[q[0].id,'robot_again',null])).ok,true);assert.deepEqual([(await row(f2.id)).robot,(await asks()).length],['asked',0]);await act(f2.id,'cancel');
 // he said he types it himself: the robot is not sent after him
 const h1=await save({amount:466,party:51,robot:false,approve:true});assert.equal((await act(h1.id,'robot')).error,'by_hand');await act(h1.id,'cancel');
 // a waiting one: approved with the robot from its card
 const g=await save({amount:222,robot:false});assert.equal(g.status,'waiting');assert.equal((await act(g.id,'robot')).status,'approved');assert.equal((await row(g.id)).robot,'asked');
 // twelve hours later it is not typed without him
 await db.query(`UPDATE public.ar_pay_orders SET robot_at=now()-interval '13 hours' WHERE id=$1`,[g.id]);assert.equal(await claim(),null);assert.deepEqual([(await row(g.id)).robot,(await row(g.id)).code],['stopped','old']);
 assert.equal((await act(g.id,'cancel')).ok,true);

 // ---------- the second look of 12-30: what could still go wrong ----------
 await db.exec(`UPDATE public.ar_cash_moves SET at=at-interval '3 days'; UPDATE public.ar_pay_orders SET created_at=created_at-interval '3 days', approved_at=approved_at-interval '3 days', robot_at=robot_at-interval '3 days', robot_saved_at=robot_saved_at-interval '3 days', closed_at=closed_at-interval '3 days'`);
 const back=(id,t)=>db.query(`UPDATE public.ar_pay_orders SET created_at=now()-$2::interval, approved_at=case when approved_at is null then null else now()-$2::interval end, again_at=case when again_at is null then null else now()-$2::interval end WHERE id=$1`,[id,t]);
 // written down with «another payment», paid by hand from another box days later, pressed after that: he is asked, and his word of days ago does not answer
 const k1=await save({amount:901,robot:false,again:true});await back(k1.id,'4 days');const h2=await move(901,{box:1});
 let y=await act(k1.id,'robot');assert.equal(y.error,'same_today');assert.equal((await row(k1.id)).status,'waiting');
 assert.equal((await act(k1.id,'robot_again')).status,'approved');r=await row(k1.id);assert.deepEqual([r.robot,r.skip.map(Number)],['asked',[h2]],'after his answer it is made, and that payment is not it');
 // stopped on the screen, «جرّب تاني»: what he answered about is not asked again; a payment that came after his answer is
 await claim();await report(k1.id,{state:'stopped',code:'screen',why:'x'});assert.equal((await act(k1.id,'robot')).ok,true);
 await claim();await report(k1.id,{state:'stopped',code:'screen',why:'x'});await db.query(`UPDATE public.ar_pay_orders SET approved_at=now() WHERE id=$1`,[k1.id]);const h3=await move(901,{box:3});assert.deepEqual([(await row(k1.id)).status,Number((await row(k1.id)).move_id)],['mismatch',h3],'the difference is that one, not a payment of the days before');await act(k1.id,'skip');assert.equal((await row(k1.id)).status,'approved');
 await db.query(`UPDATE public.ar_pay_orders SET skip=skip[1:1] WHERE id=$1`,[k1.id]);assert.equal((await act(k1.id,'robot')).error,'same_today');assert.match((await row(k1.id)).why,/النهارده الساعة \d+:\d\d [صم]/);await act(k1.id,'cancel');
 // written down on one day, paid by hand from the SAME box two days later, pressed after that: asked, never closed by the old one in silence
 const k2=await save({amount:902,robot:false});await back(k2.id,'4 days');await move(902,{ago:2*24*60});
 y=await act(k2.id,'robot');assert.equal(y.error,'same_today');assert.equal((await row(k2.id)).status,'waiting');
 y=await save({id:k2.id,amount:902});assert.equal(y.error,'same_today','from the form too');
 assert.equal((await save({id:k2.id,amount:903})).ok,true,'another amount is another payment');await act(k2.id,'cancel');
 // one like it that was another order's own payment on an earlier day asks nothing
 const k3=await save({amount:904});await move(904);await db.query(`UPDATE public.ar_cash_moves SET at=at-interval '2 days' WHERE amount=-904`);await back(k3.id,'2 days');await db.query(`UPDATE public.ar_pay_orders SET robot_at=now()-interval '2 days' WHERE id=$1`,[k3.id]);
 const k4=await save({amount:904});assert.equal(k4.ok,true);await act(k4.id,'cancel');
 // an older one that stopped does not take the payment the robot has just made for another order
 const p2=await save({amount:905});await claim();await report(p2.id,{state:'stopped',code:'screen',why:'x'});await back(p2.id,'5 minutes');
 const p3=await save({amount:905,again:true});await claim();await report(p3.id,{typing:true});await report(p3.id,{state:'saved'});const m5=await move(905);
 assert.deepEqual([(await row(p3.id)).status,Number((await row(p3.id)).move_id),(await row(p2.id)).status==='matched'],['matched',m5,false]);await act(p2.id,'cancel');
 // stopped after «typing» was told and before the click: not «he pressed»
 const u=await save({amount:906});await claim();await report(u.id,{typing:true});await report(u.id,{typing:false,state:'stopped',code:'screen',why:'x'});
 r=await row(u.id);assert.deepEqual([r.typed,r.robot],[false,'stopped']);assert.equal((await asks()).at(-1).options[0].label,'جرّب تاني');
 // PharmaFly is busy: said on his phone, still his to take back, and it goes when the typing starts
 await act(u.id,'robot');await claim();assert.equal((await report(u.id,{state:'wait',code:'busy'})).ok,true);r=await row(u.id);assert.deepEqual([r.robot,r.code,r.typed],['running','busy',false]);assert.equal(await pays(),1,'tried again');
 await claim();assert.equal((await row(u.id)).code,'busy');await report(u.id,{typing:true});assert.equal((await row(u.id)).code,null);assert.equal((await report(u.id,{state:'wait',code:'busy'})).error,'state','not once «حفظ» is told');
 // he had paid it by hand minutes before, and the copy came after the robot's: two went out, he is told once
 await report(u.id,{state:'saved'});await db.query(`INSERT INTO public.ar_cash_moves(id,account_id,at,op,kind,amount,who,dealer_id) VALUES (9001,1,(now() at time zone 'Africa/Cairo') - interval '1 second',9,'vendor',-906,'x',50),(9002,4,now() at time zone 'Africa/Cairo',9,'vendor',-906,'x',50)`);
 await db.exec(`SELECT public.ar_pay_match(); SELECT public.ar_pay_match();`);r=await row(u.id);assert.deepEqual([r.status,Number(r.move_id)],['matched',9002]);
 q=(await asks()).filter((w)=>w.ref_id===String(u.id));assert.equal(q.length,1);assert.equal(q[0].title,'دفعتين زي بعض لنفس المورد في يوم واحد');assert.doesNotMatch(q[0].title,/906|تجربة/);assert.deepEqual(q[0].options.map((w)=>w.key),['seen']);
 assert.equal((await rpc('owner','ar_robot_answer',[q[0].id,'seen',null])).ok,true);await db.exec(`SELECT public.ar_pay_match()`);assert.deepEqual(await asks(),[]);

 // ---------- «آدم» ----------
 const req=async()=>(await one(`WITH a AS (INSERT INTO public.ar_adam_requests(convo,body,status) VALUES ('t','x','done') RETURNING id) INSERT INTO public.ar_adam_requests(convo,body,status,answer,confirmed_at,confirm_of) SELECT 't','x','working','yes',now(),a.id FROM a RETURNING id`)).id;
 const adam=(q,o)=>rpc('laptop','ar_adam_do',[LAPTOP,q,o.action??'record_payment',JSON.stringify(o)]);
 const q1=await req();let z=await adam(q1,{party:'vendor',id:50,amount:77,box:4,seq:1});assert.deepEqual([z.ok,z.box_name],[true,'احتياطي تجربة']);
 r=await row(z.pay_id);assert.deepEqual([r.status,r.robot],['approved','asked'],'his spoken yes is the approval');
 assert.equal((await adam(q1,{party:'vendor',id:50,amount:77,box:4,seq:1})).error,'duplicate');
 const q2=await req();z=await adam(q2,{party:'vendor',id:50,amount:77,box:4,seq:1});assert.equal(z.error,'same_today');assert.match(z.at,/^\d\d:\d\d$/);
 assert.equal((await adam(q2,{party:'vendor',id:50,amount:78,box:99,seq:2})).error,'args','a box that does not exist');
 z=await adam(q2,{party:'vendor',id:50,amount:78,seq:3});assert.ok(z.op_id,'no box said: written down only, as before');
 const p1=(await one(`SELECT id FROM public.ar_pay_orders WHERE adam_request=$1`,[q1])).id;
 assert.equal((await adam(q2,{action:'cancel_op',target:'pay',id:p1})).ok,true);assert.equal((await row(p1)).status,'cancelled');
 assert.equal((await adam(q2,{action:'cancel_op',target:'pay',id:a.id})).error,'not_pending','only his own spoken ones that are still waiting');
 z=await adam(q2,{party:'customer',id:7,amount:50,box:4,seq:4});assert.equal(z.error,'args','a customer\'s payment keeps its two boxes');
 console.log('vendor-pay-robot-migration: ok');
})().catch((e)=>{console.error(e);process.exit(1)});
