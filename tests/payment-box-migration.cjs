// «دفعة لخزنة» (owner 2026-12-30): migration 202612301100 on an in-memory Postgres, over the migrations it builds on.
// A customer's payment may end in Vodafone's or Insta's box: the database makes its transfer the moment the ROBOT saved the payment, once, and only when the payment is
// his (his row, his ask, his spoken yes to Adam). A staff member's one, or one entered by hand, waits for his word. His own transfer button keeps its rules.
// Made-up keys, people and boxes only.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const read=(n)=>fs.readFileSync(path.join(__dirname,'..','supabase','migrations',n+'.sql'),'utf8');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',STAFF='00000000-0000-4000-8000-0000000000f1';
const sha=(k)=>crypto.createHash('sha256').update(k).digest('hex');
const KEY='a'.repeat(64),BAD='b'.repeat(64),PHONE='c'.repeat(64),LAPTOP='d'.repeat(64);
const uid=(n)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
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
 INSERT INTO public.ar_customers VALUES (7,'عميل تجربة',5000,1200),(8,'عميل تاني',0,50);
 INSERT INTO public.ar_vendors VALUES (50,'مخزن تجربة','TST',45000);`);
 for(const f of ['202611122330_ar_temp_sales','202611130030_ar_temp_sales_kind','202611130600_ar_temp_sales_adjust','202611150100_ar_adam','202611150400_ar_adam_ops','202611151900_ar_cash']) await db.exec(read(f));
 await db.exec(`ALTER TABLE public.ar_temp_sales ADD COLUMN created_by uuid DEFAULT auth.uid();`);   // 202611130200
 for(const f of ['202611220100_ar_robot_limits','202611220300_ar_robot_laptop','202611221500_ar_robot_ask','202611230100_ar_temp_sales_payment','202612131500_ar_transfers']) await db.exec(read(f));
 // a request of his own from before: the change must not touch it
 await db.exec(`INSERT INTO public.ar_cash_accounts(id,name,type,balance) VALUES (1,'درج تجربة',0,900),(3,'محفظة فودافون تجربة',0,10),(4,'احتياطي تجربة',1,100),(11,'محفظة انستا تجربة',0,20);
  INSERT INTO public.ar_transfers(amount,from_id,from_name,to_id,to_name,status,typed) VALUES (500,1,'درج تجربة',4,'احتياطي تجربة','done',true);`);
 const sql=read('202612301100_ar_payment_box');
 await db.exec(sql);await db.exec(sql); // applied twice: safe
 await db.exec(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated; GRANT SELECT, INSERT, UPDATE ON public.ar_transfers, public.ar_robot_reports TO anon;
  CREATE POLICY "test staff" ON public.ar_temp_sales FOR ALL TO authenticated USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid() and status = 'pending');
  INSERT INTO public.ar_adam_keys(key_hash,role,label) VALUES ('${sha(PHONE)}','phone','p'),('${sha(LAPTOP)}','laptop','l');`);
 const one=async(q,p=[])=>(await db.query(q,p)).rows[0];
 const as=async(who,q,p=[])=>{await db.exec(`RESET ROLE; SELECT set_config('test.uid','${who==='owner'?OWNER:who==='staff'?STAFF:''}',false); SET ROLE ${who==='laptop'?'anon':'authenticated'}`);try{return (await db.query(q,p)).rows}finally{await db.exec(`RESET ROLE; SELECT set_config('test.uid','',false)`)}};
 const rpc=async(who,name,args)=>(await as(who,`SELECT public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) r`,args))[0].r;
 let n=100;
 const ITEM=JSON.stringify([{c:1,n:'أصناف متنوعة',q:1,u:'pack',p:0}]);
 // a payment as the page writes it (the ask is part of the same row)
 const pay=async(who,{amount=300,box=null,ask=false,customer=7}={})=>{const id=uid(++n);
  await as(who,`INSERT INTO public.ar_temp_sales(id,sold_at,kind,customer_id,customer_name,items,total,paid,status,pay_box,robot_ask_at) VALUES ($1,now(),'payment',$2,'عميل تجربة',$3,0,$4,'pending',$5,$6)`,[id,customer,ITEM,amount,box,ask?new Date().toISOString():null]);return id};
 const mark=(id,ticket=null,hand=undefined)=>rpc('laptop','ar_robot_sale_mark',hand===undefined?[KEY,id,ticket]:[KEY,id,ticket,hand]);
 const xf=(sale)=>one(`SELECT id,status,amount::float a,from_id,to_id,from_name,to_name,typed,why FROM public.ar_transfers WHERE sale_id=$1`,[sale]);
 const asks=async()=>(await db.query(`SELECT ref_id,title,details,options,status FROM public.ar_robot_reports WHERE job='transfer' AND status='open' ORDER BY id`)).rows;
 const claim=()=>rpc('laptop','ar_transfer_claim',[KEY]).then((r)=>r.row);
 const report=(id,o={})=>rpc('laptop','ar_transfer_report',[KEY,id,o.typing??null,o.status??null,o.why??null]);
 const act=(id,a,who='owner')=>rpc(who,'ar_transfer_act',[id,a]);
 assert.equal((await one(`SELECT status FROM public.ar_transfers WHERE sale_id IS NULL`)).status,'done','what was there stays');

 // ---------- the box is only for a customer's payment, and only the two we know ----------
 for(const b of [1,4,99]) await assert.rejects(()=>pay('owner',{box:b}),/pay_box/,'box '+b);
 await assert.rejects(()=>as('owner',`INSERT INTO public.ar_temp_sales(id,sold_at,kind,items,total,status,pay_box) VALUES ($1,now(),'sale',$2,10,'pending',3)`,[uid(1),ITEM]),/pay_box/,'never on a sale');

 // ---------- his cash payment: as before, no transfer ----------
 const cash=await pay('owner',{ask:true});assert.equal((await mark(cash)).ok,true);assert.equal(await xf(cash),undefined);

 // ---------- his payment to Vodafone: the ask goes with the row, and the transfer is ready the moment the robot saved it ----------
 const v=await pay('owner',{amount:300.5,box:3,ask:true});
 let row=(await rpc('laptop','ar_robot_sales_poll',[KEY])).rows.find((r)=>r.id===v);
 assert.equal(row.ask,true,'his press = the ask, in the same insert');assert.equal(row.pay_box,3);
 assert.equal(await xf(v),undefined,'nothing before PharmaFly has the payment');
 assert.equal((await rpc('laptop','ar_robot_sales_poll',[KEY])).transfers,0);
 assert.equal((await mark(v)).ok,true);
 let t=await xf(v);assert.deepEqual({...t,id:0},{id:0,status:'requested',a:300.5,from_id:1,to_id:3,from_name:'درج تجربة',to_name:'محفظة فودافون تجربة',typed:false,why:null},'the payment\'s own amount, piastres too');
 assert.equal((await rpc('laptop','ar_robot_sales_poll',[KEY])).transfers,1);
 assert.deepEqual(await asks(),[],'nothing to ask him');
 // the ticket written later changes nothing: once per payment
 assert.equal((await mark(v,555)).ok,true);assert.equal((await one(`SELECT count(*)::int c FROM public.ar_transfers WHERE sale_id=$1`,[v])).c,1);
 let c=await claim();assert.equal(c.id,t.id);assert.equal(c.sale_id,v);assert.ok(c.sale_at,'when the payment went in');
 assert.ok((await rpc('laptop','ar_transfer_get',[KEY,t.id])).row.sale_at);
 // it stops: the question reaches him with two buttons, no name in the title
 await report(t.id,{typing:true});await report(t.id,{status:'stopped',why:'فيه شباك فوق فارمافلاي'});
 let q=await asks();assert.equal(q.length,1);assert.equal(q[0].ref_id,String(t.id));assert.match(q[0].title,/^دفعة \d+: التحويل وقف$/);assert.match(q[0].details,/عميل تجربة · 300\.5 ج من درج تجربة إلى محفظة فودافون تجربة/);assert.match(q[0].details,/فيه شباك فوق فارمافلاي/);
 assert.deepEqual(q[0].options.map((o)=>o.key),['resume','cancel']);
 assert.equal((await one(`SELECT status FROM public.ar_temp_sales WHERE id=$1`,[v])).status,'entered','the payment itself stays entered');
 // from the account: «كمّل» closes the question by itself
 await assert.rejects(()=>act(t.id,'resume','staff'),/owner only/);
 assert.equal((await act(t.id,'resume')).status,'requested');assert.deepEqual(await asks(),[]);
 c=await claim();assert.equal(c.id,t.id);assert.equal((await report(t.id,{typing:true,status:'done'})).status,'done');
 assert.equal((await xf(v)).status,'done');assert.deepEqual(await asks(),[]);

 // ---------- a payment that does not touch the box stays free of every new thing; two payments' transfers may wait together, his own button beside them ----------
 const a1=await pay('owner',{amount:100,box:11}),a2=await pay('owner',{amount:100,box:11});
 await mark(a1);await mark(a2);
 assert.deepEqual([(await xf(a1)).status,(await xf(a2)).status],['requested','requested'],'his own row is his yes, also when he did not press the robot');
 const own=await rpc('owner','ar_transfer_request',[1000,4,1,false]);assert.equal(own.ok,true,'his button is not held by a payment\'s transfer');
 assert.equal((await rpc('owner','ar_transfer_request',[1000,4,1,true])).error,'open','his own ones: still one at a time');
 assert.equal((await rpc('owner','ar_transfer_request',[1.5,4,1,true])).error,'amount','his own ones: still whole pounds');
 await assert.rejects(()=>db.exec(`INSERT INTO public.ar_transfers(amount,from_id,from_name,to_id,to_name) VALUES (1.5,4,'x',1,'y')`),/check/);
 assert.equal((await claim()).id,(await xf(a1)).id,'a payment\'s one first');
 assert.equal((await claim()).id,(await xf(a1)).id,'the one already taken comes back first');
 await report((await xf(a1)).id,{typing:true,status:'done'});assert.equal((await claim()).id,(await xf(a2)).id);
 await report((await xf(a2)).id,{typing:true,status:'done'});assert.equal((await claim()).id,own.id);
 await report(own.id,{status:'stopped',why:'x'});assert.deepEqual(await asks(),[],'his own button\'s stop stays on its own card');
 assert.equal((await act(own.id,'cancel')).status,'cancelled');

 // ---------- a staff member: his ask is wiped, the robot may enter the payment, the transfer waits for the owner ----------
 const s1=await pay('staff',{amount:80,box:3,ask:true});
 assert.equal((await one(`SELECT robot_ask_at FROM public.ar_temp_sales WHERE id=$1`,[s1])).robot_ask_at,null);
 await mark(s1);t=await xf(s1);assert.equal(t.status,'waiting');assert.equal(await claim(),null,'the laptop never takes it');
 q=await asks();assert.equal(q.length,1);assert.match(q[0].title,/التحويل مستني موافقتك$/);
 // answered on the robot's question: the same yes. Only a button counts
 const rid=(await one(`SELECT id FROM public.ar_robot_reports WHERE job='transfer' AND status='open'`)).id;
 assert.equal((await rpc('staff','ar_robot_answer',[rid,'resume',null])).error,'owner-only');
 assert.equal((await rpc('owner','ar_robot_answer',[rid,null,'كمل'])).error,'button');
 assert.equal((await rpc('owner','ar_robot_answer',[rid,'other',null])).error,'option');
 assert.equal((await rpc('owner','ar_robot_answer',[rid,'resume',null])).ok,true);
 assert.equal((await xf(s1)).status,'requested');
 const done=await one(`SELECT status,answer_key,answered_by FROM public.ar_robot_reports WHERE id=$1`,[rid]);assert.deepEqual(done,{status:'done',answer_key:'resume',answered_by:OWNER});
 assert.equal((await rpc('laptop','ar_robot_report_poll',[KEY])).rows.filter((r)=>r.job==='transfer').length,0,'nothing is left for the laptop to read');
 c=await claim();await report(c.id,{typing:true,status:'done'});
 // the owner's ask on a staff member's payment before it is entered = the yes for both
 const s2=await pay('staff',{amount:81,box:3});await as('owner',`UPDATE public.ar_temp_sales SET robot_ask_at=now() WHERE id=$1`,[s2]);await mark(s2);
 assert.equal((await xf(s2)).status,'requested');c=await claim();await report(c.id,{typing:true,status:'done'});
 // a staff member cannot dress his row as Adam's
 const s3=uid(++n);await as('staff',`INSERT INTO public.ar_temp_sales(id,sold_at,kind,customer_id,items,total,paid,status,pay_box,adam_request,adam_seq) VALUES ($1,now(),'payment',7,$2,0,82,'pending',3,999,1)`,[s3,ITEM]);
 await mark(s3);assert.equal((await xf(s3)).status,'waiting');assert.equal((await act((await xf(s3)).id,'cancel')).status,'cancelled');assert.deepEqual(await asks(),[]);
 assert.equal((await act((await xf(s3)).id,'resume')).error,'not_stopped','left in the drawer is final');

 // ---------- entered by hand: asked first, on both roads («اتدخلت في فارمافلاي» on the page, «أيوه اتدخلت، علّمها» to the robot) ----------
 const h1=await pay('owner',{amount:60,box:11});await as('owner',`UPDATE public.ar_temp_sales SET status='entered',entered_at=now() WHERE id=$1`,[h1]);assert.equal((await xf(h1)).status,'waiting');
 const h2=await pay('owner',{amount:61,box:11,ask:true});await mark(h2,777,true);assert.equal((await xf(h2)).status,'waiting');
 assert.equal((await asks()).length,2);
 for(const h of [h1,h2]) await act((await xf(h)).id,'cancel');
 // the robot's mark that comes only with the ticket (the first one was lost on the way) is still the robot's
 const late=await pay('owner',{amount:62,box:11,ask:true});await mark(late,778);assert.equal((await xf(late)).status,'requested');
 // a cancelled payment never moves
 const gone=await pay('owner',{amount:63,box:11});await as('owner',`UPDATE public.ar_temp_sales SET status='cancelled' WHERE id=$1`,[gone]);assert.equal((await mark(gone)).ok,false);assert.equal(await xf(gone),undefined);

 // ---------- the robot has started typing: no cancel, no delete, on any road; one that went in is never called cancelled ----------
 const setSt=(id,st)=>rpc('laptop','ar_robot_sale_state',[KEY,id,st]);
 const ty=await pay('owner',{amount:65,box:11,ask:true});assert.equal((await setSt(ty,'typing')).ok,true,'the robot takes it');
 await assert.rejects(()=>as('owner',`UPDATE public.ar_temp_sales SET status='cancelled' WHERE id=$1`,[ty]),/الروبوت بيكتبها/);
 await assert.rejects(()=>as('owner',`DELETE FROM public.ar_temp_sales WHERE id=$1`,[ty]),/الروبوت بيكتبها/);
 await as('owner',`UPDATE public.ar_temp_sales SET robot_ask_at=now(),robot_state=null,robot_state_at=null WHERE id=$1`,[ty]);assert.equal((await one(`SELECT robot_state FROM public.ar_temp_sales WHERE id=$1`,[ty])).robot_state,'typing','a stale «ادخلها دلوقتي» does not lift it');
 await assert.rejects(()=>as('owner',`UPDATE public.ar_temp_sales SET status='cancelled' WHERE id=$1`,[ty]),/الروبوت بيكتبها/);
 await mark(ty);await assert.rejects(()=>as('owner',`UPDATE public.ar_temp_sales SET status='cancelled' WHERE id=$1`,[ty]),/دخلت فارمافلاي/,'a list that is old on his phone');
 await assert.rejects(()=>as('owner',`DELETE FROM public.ar_temp_sales WHERE id=$1`,[ty]),/بتتحوّل/);
 assert.equal((await act((await xf(ty)).id,'cancel')).status,'cancelled','not typed yet: he may still leave it in the drawer');
 // cancelled first: the robot is told «no» before it types
 const cx=await pay('owner',{amount:66,box:11,ask:true});await as('owner',`UPDATE public.ar_temp_sales SET status='cancelled' WHERE id=$1`,[cx]);assert.equal((await setSt(cx,'typing')).ok,false);
 // a typing that went quiet does not hold it for ever
 const old=await pay('owner',{amount:67,ask:true});await setSt(old,'typing');await db.query(`UPDATE public.ar_temp_sales SET robot_state_at=now()-interval '11 minutes' WHERE id=$1`,[old]);
 await as('owner',`UPDATE public.ar_temp_sales SET status='cancelled' WHERE id=$1`,[old]);assert.equal((await one(`SELECT status FROM public.ar_temp_sales WHERE id=$1`,[old])).status,'cancelled');

 // ---------- his word is for that amount, that box, that customer: a staff member who changes one needs it again ----------
 for(const [set,ex] of [['paid=5000',null],['pay_box=3',null],['customer_id=8',null],['note=\'x\'','kept'],['paid=paid','kept']]){
  const e1=await pay('staff',{amount:90,box:11});await as('owner',`UPDATE public.ar_temp_sales SET robot_ask_at=now() WHERE id=$1`,[e1]);await as('staff',`UPDATE public.ar_temp_sales SET ${set} WHERE id=$1`,[e1]);
  assert.equal(!!(await one(`SELECT robot_ask_by b FROM public.ar_temp_sales WHERE id=$1`,[e1])).b,ex==='kept',set);
  await as('owner',`UPDATE public.ar_temp_sales SET status='cancelled' WHERE id=$1`,[e1]);
 }
 const e2=await pay('owner',{amount:91,ask:true});await as('owner',`UPDATE public.ar_temp_sales SET paid=92 WHERE id=$1`,[e2]);assert.ok((await one(`SELECT robot_ask_by b FROM public.ar_temp_sales WHERE id=$1`,[e2])).b,'his own change keeps it');

 // ---------- the laptop was off all night: a payment's transfer that was never typed still waits; one left half typed is asked about ----------
 t=await xf(late);await db.query(`UPDATE public.ar_transfers SET pressed_at=now()-interval '20 hours' WHERE id=$1`,[t.id]);
 assert.equal((await claim()).id,t.id);await report(t.id,{typing:true});assert.equal(await claim(),null);assert.equal((await xf(late)).status,'stopped');assert.equal((await asks()).length,1);
 await act(t.id,'cancel');

 // ---------- one whose «حفظ» was pressed and waits for the copy does not hold the others ----------
 const w1=await pay('owner',{amount:68,box:3,ask:true}),w2=await pay('owner',{amount:69,box:3,ask:true});await mark(w1);await mark(w2);const x1=(await xf(w1)).id,x2=(await xf(w2)).id;
 assert.equal((await claim()).id,x1);await report(x1,{typing:true});
 assert.equal((await rpc('laptop','ar_robot_sales_poll',[KEY])).transfers,1,'the pressed one is not asked about every minute');
 assert.equal((await claim()).id,x2,'the next one goes on');await report(x2,{typing:true,status:'done'});assert.equal((await claim()).id,x1,'then it is looked at again');
 await db.query(`UPDATE public.ar_transfers SET updated_at=now()-interval '11 minutes' WHERE id=$1`,[x1]);assert.equal((await rpc('laptop','ar_robot_sales_poll',[KEY])).transfers,1);
 assert.equal((await act(x1,'cancel')).error,'running');await report(x1,{status:'done'});

 // ---------- a box that is not what the page called it: never guessed ----------
 await db.exec(`UPDATE public.ar_cash_accounts SET name='خزنة تانية' WHERE id=11`);
 const odd=await pay('owner',{amount:64,box:11,ask:true});assert.equal((await mark(odd)).ok,true,'the payment itself is never held');
 t=await xf(odd);assert.equal(t.status,'stopped');assert.match(t.why,/اتغير/);await act(t.id,'cancel');
 await db.exec(`UPDATE public.ar_cash_accounts SET name='محفظة انستا تجربة' WHERE id=11`);

 // ---------- a check question («transfer_check») is only seen ----------
 await rpc('laptop','ar_robot_report_add',[KEY,'transfer_check','9','دفعة 5: التحويل مش باين في فارمافلاي','x',JSON.stringify([{key:'seen',label:'تمام، هشوفها'}])]);
 const chk=(await one(`SELECT id FROM public.ar_robot_reports WHERE job='transfer_check'`)).id;
 assert.equal((await rpc('owner','ar_robot_answer',[chk,'seen',null])).ok,true);assert.equal((await one(`SELECT status FROM public.ar_robot_reports WHERE id=$1`,[chk])).status,'done');
 // the sales robot's own questions are answered as before
 await rpc('laptop','ar_robot_report_add',[KEY,'sales',v,'x','y','[]']);const sr=(await one(`SELECT id FROM public.ar_robot_reports WHERE job='sales'`)).id;
 assert.equal((await rpc('owner','ar_robot_answer',[sr,null,'كمل'])).ok,true);assert.equal((await one(`SELECT status FROM public.ar_robot_reports WHERE id=$1`,[sr])).status,'answered');

 // ---------- «آدم»: after the spoken yes the payment waits like his own, asked already; the robot's save makes the transfer ----------
 const J=JSON.stringify;let k=0;
 const confirmed=async()=>{const convo='c'+(++k);await rpc('laptop','ar_adam_ask',[PHONE,convo,'سجّل',null,null]);const a=await rpc('laptop','ar_adam_claim',[LAPTOP]);
  await rpc('laptop','ar_adam_answer',[LAPTOP,a.id,true,J({speak:'x',confirm:{say:'x',do:[{type:'record_payment'}],done_say:'تمام'}})]);
  await rpc('laptop','ar_adam_ask',[PHONE,convo,'أيوه',a.id,'yes']);return (await rpc('laptop','ar_adam_claim',[LAPTOP])).id};
 const doit=(req,args)=>rpc('laptop','ar_adam_do',[LAPTOP,req,'record_payment',J(args)]);
 const req=await confirmed();
 let r=await doit(req,{party:'customer',id:7,amount:250,note:'نقدي',box:11});
 assert.equal(r.ok,true);assert.equal(r.name,'عميل تجربة');assert.equal(r.amount,250);assert.equal(r.box,11);
 const ar=await one(`SELECT kind,status,paid::float p,total::float t,pay_box,note,robot_ask_by,robot_ask_at,created_by,customer_name,items FROM public.ar_temp_sales WHERE id=$1`,[r.id]);
 assert.deepEqual([ar.kind,ar.status,ar.p,ar.t,ar.pay_box,ar.note,ar.robot_ask_by,ar.created_by,ar.customer_name],['payment','pending',250,0,11,'آدم نقدي',OWNER,null,'عميل تجربة']);assert.ok(ar.robot_ask_at);
 assert.deepEqual(ar.items,[{c:1,n:'أصناف متنوعة',q:1,u:'pack',p:0}]);
 assert.equal((await one(`SELECT count(*)::int c FROM public.ar_ops`)).c,0,'no second place');
 assert.equal((await doit(req,{party:'customer',id:7,amount:250,box:11})).error,'duplicate','one yes = one payment');
 await mark(r.id);assert.equal((await xf(r.id)).status,'requested','his spoken yes covers the transfer');
 for(const bad of [{party:'customer',id:7,amount:5,box:4},{party:'vendor',id:50,amount:5,box:3},{party:'customer',id:7,amount:5,box:'x'}]) assert.equal((await doit(req,{...bad,seq:5})).error,'args');
 const plain=await doit(req,{party:'customer',id:7,amount:20,seq:2});assert.equal(plain.box,null,'no box = the drawer');
 const undo=(seq)=>rpc('laptop','ar_adam_do',[LAPTOP,req,'cancel_op',J({target:'sale',id:plain.no,seq})]);
 await setSt(plain.id,'typing');assert.equal((await undo(8)).error,'not_pending','while the robot types it Adam cannot cancel it');await setSt(plain.id,null);assert.equal((await undo(9)).ok,true);
 assert.equal((await doit(req,{party:'vendor',id:50,amount:1000,seq:3})).ok,true);assert.equal((await one(`SELECT kind FROM public.ar_ops`)).kind,'vendor_payment','a supplier\'s stays where it was');
 // the ask inside Adam's call never leaks to the next statement
 const s4=await pay('staff',{amount:83,ask:true});assert.equal((await one(`SELECT robot_ask_at FROM public.ar_temp_sales WHERE id=$1`,[s4])).robot_ask_at,null);

 // ---------- keys and rights ----------
 await assert.rejects(()=>rpc('laptop','ar_robot_sale_mark',[BAD,s4,null]),/bad key/);
 await assert.rejects(()=>as('laptop',`SELECT public.ar_payment_to_box()`),/permission denied|trigger/);
 await assert.rejects(()=>as('owner',`INSERT INTO public.ar_transfers(amount,from_id,from_name,to_id,to_name,sale_id) VALUES (5,1,'x',3,'y',$1)`,[s4]),/row-level security/,'the page never makes one');
 console.log('ok payment-box-migration');
})().catch((e)=>{console.error(e);process.exit(1)});
