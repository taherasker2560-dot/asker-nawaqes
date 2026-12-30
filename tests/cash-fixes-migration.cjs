// «تصحيح حركة الخزنة» (owner 2026-12-30): migration 202612301700 on an in-memory Postgres, over the migrations it builds on.
// A «دعم من صاحب المنشأة» that comes back to the box right after a withdrawal or an expense is asked about; only his yes takes it off what was spent; it can be undone,
// refused or tied by hand to another move; it never exceeds the move, never touches a supplier's payment, and the payment orders' matching keeps to his answers. Made-up numbers only.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const read=(n)=>fs.readFileSync(path.join(__dirname,'..','supabase','migrations',n+'.sql'),'utf8');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',STAFF='00000000-0000-4000-8000-0000000000f1';
const sha=(k)=>crypto.createHash('sha256').update(k).digest('hex');
const KEY='a'.repeat(64),BAD='b'.repeat(64);
(async()=>{
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
 GRANT USAGE ON SCHEMA public, auth TO anon, authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
 ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
 CREATE TABLE public.ar_sync_keys(key_hash text PRIMARY KEY, last_used_at timestamptz); INSERT INTO public.ar_sync_keys(key_hash) VALUES ('${sha(KEY)}');
 CREATE FUNCTION public.ar_invoice_review_auth(p_key text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
 BEGIN IF p_key IS NULL OR NOT EXISTS (SELECT 1 FROM public.ar_sync_keys k WHERE k.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')) THEN RAISE EXCEPTION 'bad key' USING errcode = '28000'; END IF; END $f$;
 CREATE TABLE public.ar_vendors(id bigint primary key, name text, short text, balance numeric(14,2));
 INSERT INTO public.ar_vendors VALUES (50,'مخزن تجربة','TST',45000);`);
 for(const f of ['202611151900_ar_cash','202611190300_ar_pay_orders','202611190400_ar_pay_owner','202611190930_ar_pay_fix']) await db.exec(read(f));
 const sql=read('202612301700_ar_cash_fixes');
 await db.exec(sql);await db.exec(sql); // applied twice: safe
 await db.exec(`INSERT INTO public.ar_cash_accounts(id,name,type,balance) VALUES (3,'محفظة تجربة',0,1000),(4,'احتياطي تجربة',1,9000); INSERT INTO public.ar_cash_cats(id,name) VALUES (5,'نور');`);
 const one=async(q,p=[])=>(await db.query(q,p)).rows[0];
 const as=async(who,q,p=[])=>{await db.exec(`RESET ROLE; SELECT set_config('test.uid','${who==='owner'?OWNER:who==='staff'?STAFF:''}',false); SET ROLE ${who==='laptop'?'anon':'authenticated'}`);try{return (await db.query(q,p)).rows}finally{await db.exec('RESET ROLE')}};
 const rpc=async(who,name,args)=>(await as(who,`SELECT public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) r`,args))[0].r;
 const asks=async(who='owner')=>rpc(who,'ar_cash_fix_asks',[]);
 const set=(ins,out,a,who='owner')=>rpc(who,'ar_cash_fix_set',[ins,out,a]);
 const spend=async(id)=>{const r=(await as('owner',`SELECT back,net,fixes FROM public.ar_cash_spend WHERE id=$1`,[id]))[0];return r&&[Number(r.back),Number(r.net),r.fixes.length]};
 // PharmaFly's moves: $min minutes after 10:00 on a day $ago days back
 const put=async(id,op,amount,min,{box=4,ago=2,who=null,memo=null,dealer=null}={})=>db.query(`INSERT INTO public.ar_cash_moves(id,account_id,at,op,kind,amount,who,memo) VALUES ($1::bigint,$2::int,((now() at time zone 'Africa/Cairo')::date - $3::int) + time '10:00' + make_interval(mins => $4::int),$5::int,$6::text,$7::numeric,$8::text,$9::text)`,
  [id,box,ago,min,op,op===51?'owner':op===50?'other_in':op===9?'vendor':'expense',amount,who,memo]);
 await put(100,51,-1000,0,{memo:'سحب'});await put(101,50,900,1);                                                            // the plain case: asked
 await put(110,1005,-612,30,{box:3,who:'نور'});await put(111,50,90.25,31,{box:3});await put(112,50,171.35,31,{box:3});await put(113,50,48,32,{box:3});  // three parts of one
 await put(120,51,-2000,60);await put(121,50,500,61,{memo:'ارباح'});                                                          // a note: never asked
 await put(130,51,-300,90);await put(131,50,300,101);                                                                          // 11 minutes: by hand only
 await put(140,51,-370,120);await put(141,50,835,121);                                                                         // more than the move
 await put(150,9,-5000,150,{who:'مخزن تجربة'});await put(151,50,500,151);                                                     // a supplier's payment
 await put(160,51,-700,180);await put(161,50,100,181,{box:3});                                                                 // another box
 await put(170,51,-60,210);await put(171,51,-900,212);await put(172,50,50,213);await put(173,50,55,214);                      // the nearest before it; the second one falls on the one that still holds it

 // ---------- what is asked ----------
 let a=await asks();
 assert.deepEqual(a.map((x)=>[x.out.id,Number(x.back),x.ins.map((i)=>i.id)]),[[171,105,[172,173]],[110,309.6,[111,112,113]],[100,900,[101]]],'newest first; the note, the late one, the bigger one, the supplier and the other box are not asked');
 assert.deepEqual([a[2].out.kind,a[2].out.memo,Number(a[2].out.amount),a[2].out.account_id],['owner','سحب',-1000,4]);assert.match(a[2].out.at,/^\d{4}-\d\d-\d\dT10:00:00$/);
 // nothing is counted before he answers
 assert.deepEqual(await spend(100),[0,1000,0]);
 // ---------- who may ----------
 assert.deepEqual(await asks('staff'),[]);await assert.rejects(()=>asks('laptop'),/permission denied/);
 await assert.rejects(()=>set([101],100,'yes','staff'),/owner only/);await assert.rejects(()=>set([101],100,'yes','laptop'),/permission denied/);
 assert.equal((await as('staff','SELECT * FROM public.ar_cash_spend')).length,0,'the view keeps the owner-only rule');assert.equal((await as('staff','SELECT * FROM public.ar_cash_fixes')).length,0);
 await assert.rejects(()=>as('laptop','SELECT * FROM public.ar_cash_spend'),/permission denied/);await assert.rejects(()=>as('owner',`INSERT INTO public.ar_cash_fixes(in_id,answer) VALUES (1,'no')`),/permission denied/);
 // ---------- yes ----------
 let r=await set([101],100,'yes');assert.deepEqual([r.ok,Number(r.net)],[true,100]);
 assert.deepEqual(await spend(100),[900,100,1]);assert.deepEqual((await asks()).map((x)=>x.out.id),[171,110]);
 assert.equal((await set([101],100,'yes')).ok,true,'the same press twice is one answer');assert.deepEqual(await spend(100),[900,100,1]);
 r=await one(`SELECT by::text u,answer FROM public.ar_cash_fixes WHERE in_id=101`);assert.deepEqual([r.u,r.answer],[OWNER,'yes']);
 // the box's own statement did not change
 assert.equal(Number((await one(`SELECT sum(amount) s FROM public.ar_cash_moves WHERE id IN (100,101)`)).s),-100);
 // three parts in one press
 assert.equal((await set([111,112,113],110,'yes')).ok,true);assert.deepEqual(await spend(110),[309.6,302.4,3]);
 // ---------- never more than the move, never moved in silence ----------
 r=await set([131],100,'yes');assert.deepEqual([r.error,Number(r.left)],['too_big',100],'only 100 of it is left');
 assert.equal((await set([131],120,'yes')).ok,true,'tied by hand to another move of that day');assert.deepEqual(await spend(120),[300,1700,1]);
 assert.equal((await set([131],130,'yes')).error,'answered');assert.equal((await set([131],null,'no')).error,'answered');assert.deepEqual(await spend(120),[300,1700,1]);
 assert.equal((await set([131],null,'undo')).n,1);assert.deepEqual(await spend(120),[0,2000,0]);assert.equal((await set([131],130,'yes')).ok,true);assert.deepEqual(await spend(130),[300,0,1]);
 assert.equal((await set([121],160,'yes')).error,'before','money cannot come back before it went out');
 assert.equal((await set([151],150,'yes')).error,'no_out','a supplier\'s payment is not corrected here');assert.equal((await set([151],999,'yes')).error,'no_out');assert.equal((await set([151],null,'yes')).error,'no_out');
 assert.equal((await set([100],110,'yes')).error,'no_move','only a «دعم»');assert.equal((await set([101,999],100,'yes')).error,'no_move');assert.equal((await set([],100,'yes')).error,'no_move');assert.equal((await set([101],100,'x')).error,'answer');
 // another box, and one with a note, by hand: his word
 assert.equal((await set([161],160,'yes')).ok,true);assert.deepEqual(await spend(160),[100,600,1]);
 assert.equal((await set([121],120,'yes')).ok,true);assert.deepEqual(await spend(120),[500,1500,1]);
 // ---------- no, and changing his mind ----------
 assert.equal((await set([172,173],171,'no')).ok,true);assert.deepEqual(await asks(),[]);assert.deepEqual(await spend(171),[0,900,0],'other money takes nothing off');
 assert.equal((await set([172],171,'yes')).ok,true);assert.deepEqual(await spend(171),[50,850,1]);
 assert.equal((await set([173],null,'undo')).n,1);assert.deepEqual((await asks()).map((x)=>[x.out.id,Number(x.back)]),[[171,55]],'undone = asked again');
 assert.equal((await set([101],null,'undo')).n,1);assert.deepEqual((await asks()).map((x)=>x.out.id),[171,100]);assert.deepEqual(await spend(100),[0,1000,0]);
 await set([101],100,'yes');
 // ---------- PharmaFly's own change: a move that is gone counts nothing; one made smaller never goes below zero ----------
 await db.exec(`UPDATE public.ar_cash_moves SET amount=-40 WHERE id=171`);assert.deepEqual(await spend(171),[40,0,1]);await db.exec(`UPDATE public.ar_cash_moves SET amount=-900 WHERE id=171`);
 await db.exec(`DELETE FROM public.ar_cash_moves WHERE id=172`);assert.deepEqual(await spend(171),[0,900,0]);
 // ---------- the laptop's day file ----------
 r=await rpc('laptop','ar_cash_fixed_days',[KEY,120]);assert.deepEqual(r.map((x)=>[x.id,x.kind,x.cat,Number(x.back)]),[[100,'owner',null,900],[110,'expense',5,309.6],[120,'owner',null,500],[130,'owner',null,300],[160,'owner',null,100]]);assert.match(r[0].date,/^\d{4}-\d\d-\d\d$/);
 assert.deepEqual(await rpc('laptop','ar_cash_fixed_days',[KEY,1]),[],'older than asked');await assert.rejects(()=>rpc('laptop','ar_cash_fixed_days',[BAD,120]),/bad key/);
 // ---------- the payment orders' matching keeps to his answers ----------
 const order=async(amount)=>(await rpc('owner','ar_pay_order_save',[null,'owner',4,null,amount,null,true])).id;const st=async(id)=>one(`SELECT status,move_id,fix_ids FROM public.ar_pay_orders WHERE id=$1`,[id]);
 await db.exec(`DELETE FROM public.ar_cash_moves WHERE id>=100;DELETE FROM public.ar_cash_fixes`);
 const now=async(id,op,amount,min)=>db.query(`INSERT INTO public.ar_cash_moves(id,account_id,at,op,kind,amount) VALUES ($1::bigint,4,(now() at time zone 'Africa/Cairo') + make_interval(secs => $2::int),$3::int,$4::text,$5::numeric)`,[id,min,op,op===51?'owner':'other_in',amount]);
 // he said «other money»: the order does not close on it
 await now(200,51,-1000,10);await now(201,50,250,20);await set([201],200,'no');let o=await order(750);assert.equal((await st(o)).status,'mismatch');
 // undone, the order closes by itself as before, and the question stays for the same move only
 await set([201],null,'undo');await db.exec('SELECT public.ar_pay_match()');let x=await st(o);assert.deepEqual([x.status,Number(x.move_id),x.fix_ids.map(Number)],['matched',200,[201]]);
 assert.deepEqual((await asks()).map((q)=>q.out.id),[200]);await now(202,51,-900,15);assert.deepEqual((await asks()).map((q)=>q.out.id),[200],'a nearer move does not take the order\'s own correction');
 assert.equal((await set([201],202,'yes')).error,'order');assert.equal((await set([201],200,'yes')).ok,true);assert.deepEqual(await spend(200),[250,750,1]);
 // tied to one move, it cannot close an order on another
 await now(210,51,-590,30);await now(211,51,-600,31);await now(212,50,100,40);await set([212],210,'yes');o=await order(500);x=await st(o);assert.equal(x.status,'mismatch','600 out with 100 back is not this order: the 100 belongs to the other move');
 await set([212],null,'undo');await db.exec('SELECT public.ar_pay_match()');x=await st(o);assert.deepEqual([x.status,Number(x.move_id),x.fix_ids.map(Number)],['matched',211,[212]]);
 // ---------- an order of his that closed on a late «دعم» is asked about too; «no» opens it again, taken back it closes again ----------
 await db.exec(`DELETE FROM public.ar_cash_moves WHERE id>=100;DELETE FROM public.ar_cash_fixes;DELETE FROM public.ar_pay_orders`);
 o=await order(120);await now(300,51,-1020,5);await now(301,50,900,1805);x=await st(o);assert.deepEqual([x.status,x.fix_ids.map(Number)],['matched',[301]]);
 assert.deepEqual((await asks()).map((q)=>[q.out.id,Number(q.back)]),[[300,900]],'30 minutes later, but the order says what it is');
 assert.equal((await set([301],300,'no')).ok,true);x=await st(o);assert.deepEqual([x.status,x.fix_ids],['mismatch',[]],'he says it is other money: the order is open again');assert.deepEqual(await spend(300),[0,1020,0]);
 assert.equal((await set([301],null,'undo')).ok,true);x=await st(o);assert.deepEqual([x.status,x.fix_ids.map(Number)],['matched',[301]]);
 assert.equal((await set([301],300,'yes')).ok,true);assert.deepEqual(await spend(300),[900,120,1]);assert.equal((await st(o)).status,'matched');assert.deepEqual(await asks(),[]);
 // ---------- a supplier's payment in between that could hold it: not asked as the withdrawal's; one too small for it changes nothing ----------
 await db.exec(`DELETE FROM public.ar_cash_moves WHERE id>=100;DELETE FROM public.ar_cash_fixes;DELETE FROM public.ar_pay_orders`);
 await put(400,51,-600,0);await put(401,9,-500,4,{who:'مخزن تجربة'});await put(402,50,450,5);assert.deepEqual(await asks(),[]);assert.equal((await set([402],400,'yes')).ok,true,'by hand he still can');
 await put(410,51,-610,60);await put(411,9,-70,61,{who:'مخزن تجربة'});await put(412,50,455,62);assert.deepEqual((await asks()).map((q)=>q.out.id),[410]);
 await put(420,9,-900,119,{who:'مخزن تجربة'});await put(421,51,-620,120);await put(422,50,460,121);assert.deepEqual((await asks()).map((q)=>q.out.id),[421,410],'one before the withdrawal does not matter');
 console.log('cash fixes migration: ok');
})().catch((e)=>{console.error(e);process.exit(1)});
