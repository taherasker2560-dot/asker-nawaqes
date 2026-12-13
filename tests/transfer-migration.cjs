// «🔁 تحويل بين الخزن» (owner 2026-12-13): migration 202612131500 on an in-memory Postgres, after the cash one it builds on.
// Only his own signed-in account makes a request or sends a stopped one again; the laptop's key can only take it and report on it. One open request at a
// time, never the same box, «done» needs the laptop to have typed it, the same transfer within the hour is asked about, and a press older than 12 hours
// is never started by surprise. Made-up boxes only.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const dir=path.join(__dirname,'..','supabase','migrations');
const cash=fs.readFileSync(path.join(dir,'202611151900_ar_cash.sql'),'utf8');
const sql=fs.readFileSync(path.join(dir,'202612131500_ar_transfers.sql'),'utf8');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',STAFF='11111111-1111-1111-1111-111111111111';
(async()=>{
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
 CREATE TABLE public.ar_sync_keys(key_hash text PRIMARY KEY, last_used_at timestamptz);`);
 await db.exec(cash);
 await db.exec(sql);await db.exec(sql); // applied twice: safe
 await db.exec(`GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
  GRANT SELECT, INSERT, UPDATE ON public.ar_transfers TO anon, authenticated;`); // as Supabase grants: the row rules alone must stop a write
 const KEY='ab'.repeat(32),BAD='cd'.repeat(32);
 await db.query(`insert into public.ar_sync_keys values ($1,null)`,[crypto.createHash('sha256').update(KEY).digest('hex')]);
 await db.exec(`insert into public.ar_cash_accounts(id,name,type,balance) values (1,'درج خزينة النقدية',0,5000),(4,'احتياطى',1,100000),(7,'خزنة تجربة',1,0),(11,'محفظة تجربة',0,300)`);
 const one=async(q,p=[])=>(await db.query(q,p)).rows[0];
 const as=async(role,uid,q,p=[])=>{await db.exec(`set role ${role}; select set_config('test.uid','${uid}',false)`);try{return await one(q,p)}finally{await db.exec(`reset role`)}};
 const request=(uid,amount,from,to,again=false)=>as('authenticated',uid,`select public.ar_transfer_request($1,$2,$3,$4) r`,[amount,from,to,again]).then(x=>x.r);
 const act=(uid,id,action)=>as('authenticated',uid,`select public.ar_transfer_act($1,$2) r`,[id,action]).then(x=>x.r);
 // the laptop is not signed in: the anon role with its key
 const claim=(key=KEY)=>as('anon','',`select public.ar_transfer_claim($1) r`,[key]).then(x=>x.r);
 const get=(id,key=KEY)=>as('anon','',`select public.ar_transfer_get($1,$2) r`,[key,id]).then(x=>x.r);
 const report=(id,{typing=null,status=null,why=null}={},key=KEY)=>as('anon','',`select public.ar_transfer_report($1,$2,$3,$4,$5) r`,[key,id,typing,status,why]).then(x=>x.r);
 const row=(id)=>one(`select status, amount::float a, from_id, from_name, to_id, to_name, again, typed, why, closed_at from public.ar_transfers where id=$1`,[id]);

 // nobody but him makes a request: not a staff member, not a visitor, not the laptop's key
 await assert.rejects(()=>request(STAFF,1000,4,7),/owner only/);
 await assert.rejects(()=>request('',1000,4,7),/owner only/);
 await assert.rejects(()=>as('anon','',`select public.ar_transfer_request(1000,4,7,false) r`),/permission denied/);
 await assert.rejects(()=>as('anon','',`insert into public.ar_transfers (amount,from_id,from_name,to_id,to_name) values (1000,4,'x',7,'y')`),/row-level security/);
 await assert.rejects(()=>as('authenticated',OWNER,`insert into public.ar_transfers (amount,from_id,from_name,to_id,to_name) values (1000,4,'x',7,'y')`),/row-level security/);
 // the checks: whole pounds, two different boxes that exist (any of them, the drawer too)
 for(const a of [0,-5,1.5,500001,null]) assert.deepEqual(await request(OWNER,a,4,7),{ok:false,error:'amount'},'amount '+a);
 assert.deepEqual(await request(OWNER,1000,4,4),{ok:false,error:'same_box'});
 assert.deepEqual(await request(OWNER,1000,4,99),{ok:false,error:'account'});
 assert.deepEqual(await request(OWNER,1000,99,4),{ok:false,error:'account'});
 assert.deepEqual(await claim(),{ok:true,row:null});
 await assert.rejects(()=>db.exec(`insert into public.ar_transfers (amount,from_id,from_name,to_id,to_name) values (1000,4,'x',4,'x')`),/check/,'the table refuses the same box too');

 // his press, then the laptop
 const r=await request(OWNER,1000,4,7);assert.equal(r.ok,true);assert.equal(r.status,'requested');
 assert.deepEqual(await row(r.id),{status:'requested',a:1000,from_id:4,from_name:'احتياطى',to_id:7,to_name:'خزنة تجربة',again:false,typed:false,why:null,closed_at:null});
 assert.deepEqual(await request(OWNER,500,7,4),{ok:false,error:'open',id:r.id},'one at a time');
 await assert.rejects(()=>claim(BAD),/bad key/);
 await assert.rejects(()=>report(r.id,{status:'stopped'},BAD),/bad key/);
 await assert.rejects(()=>get(r.id,BAD),/bad key/);
 const c=await claim();assert.equal(c.row.id,r.id);assert.equal(c.row.status,'running');assert.equal(Number(c.row.amount),1000);assert.equal(c.row.from_id,4);assert.equal(c.row.to_id,7);
 assert.equal((await claim()).row.id,r.id,'an interrupted one is taken again (the laptop has its own never-twice journal)');
 // «done» only after the laptop said it typed; cancel only while it has typed nothing
 assert.deepEqual(await report(r.id,{status:'done'}),{ok:false,error:'not_typed'});
 for(const s of ['requested','running','cancelled','expired']) assert.deepEqual(await report(r.id,{status:s}),{ok:false,error:'status'},'the laptop cannot set '+s);
 assert.deepEqual(await report(r.id,{typing:true}),{ok:true,id:r.id,status:'running'});
 assert.deepEqual(await act(OWNER,r.id,'cancel'),{ok:false,error:'running'},'not while the laptop is typing');
 // it stops: only HIS «كمّل» sends it again
 assert.deepEqual(await report(r.id,{status:'stopped',why:'فيه شباك فوق فارمافلاي'}),{ok:true,id:r.id,status:'stopped'});
 assert.deepEqual(await claim(),{ok:true,row:null},'a stopped one is not taken');
 await assert.rejects(()=>act(STAFF,r.id,'resume'),/owner only/);
 await assert.rejects(()=>as('anon','',`select public.ar_transfer_act(1,'resume') r`),/permission denied/);
 assert.deepEqual(await act(OWNER,r.id,'resume'),{ok:true,id:r.id,status:'requested'});
 assert.deepEqual(await act(OWNER,r.id,'resume'),{ok:false,error:'not_stopped'});
 const c2=await claim();assert.equal(c2.row.typed,true);assert.equal(c2.row.why,null);assert.equal(c2.row.again,false,'an ordinary stop never turns into «a second one»');
 // stopped because the same transfer is already in PharmaFly: HIS «كمّل» is the yes to a second one
 await report(r.id,{status:'stopped',why:'نفس التحويل (المبلغ والخزنتين) ظاهر في فارمافلاي من أقل من ساعة: لو عايز واحد تاني دوس «كمّل»'});
 await act(OWNER,r.id,'resume');assert.equal((await claim()).row.again,true);
 assert.deepEqual(await report(r.id,{status:'done'}),{ok:true,id:r.id,status:'done'});
 assert.ok((await row(r.id)).closed_at);assert.equal((await row(r.id)).why,null);
 assert.deepEqual(await report(r.id,{typing:true}),{ok:false,error:'closed',status:'done'});
 assert.deepEqual(await act(OWNER,r.id,'cancel'),{ok:false,error:'closed'});
 assert.equal((await get(r.id)).row.status,'done');
 assert.deepEqual(await get(999),{ok:true,row:null});
 assert.deepEqual(await report(999,{status:'stopped'}),{ok:false,error:'no_request'});

 // the same amount between the same boxes within the hour is asked about once; the other way round, or another amount, is a different transfer
 assert.deepEqual(await request(OWNER,1000,4,7),{ok:false,error:'same_recent'});
 const other=await request(OWNER,1000,7,4);assert.equal(other.ok,true,'the other way round is another transfer');
 assert.deepEqual(await act(OWNER,other.id,'cancel'),{ok:true,id:other.id,status:'cancelled'});
 const r2=await request(OWNER,1000,4,7,true);assert.equal(r2.ok,true);assert.equal((await row(r2.id)).again,true);
 // a press nothing came of does not count as «the same one just done»
 await db.query(`update public.ar_transfers set created_at = now() - interval '2 hours' where id=$1`,[r.id]);
 // cancel: while nothing was typed, even after the laptop took it; the laptop then hears «closed»
 await claim();
 assert.deepEqual(await act(OWNER,r2.id,'cancel'),{ok:true,id:r2.id,status:'cancelled'});
 assert.deepEqual(await report(r2.id,{typing:true}),{ok:false,error:'closed',status:'cancelled'});
 assert.deepEqual(await act(OWNER,r2.id,'fly'),{ok:false,error:'action'});
 assert.deepEqual(await act(OWNER,999,'cancel'),{ok:false,error:'no_request'});
 assert.equal((await request(OWNER,1000,4,7)).ok,true,'more than an hour later the same transfer is no question');
 await act(OWNER,(await one(`select id from public.ar_transfers where status='requested'`)).id,'cancel');

 // older than 12 hours: nothing typed = expired; something typed = stopped, waiting for him
 const old=await request(OWNER,200,4,7);
 await db.query(`update public.ar_transfers set pressed_at = now() - interval '13 hours' where id=$1`,[old.id]);
 assert.deepEqual(await claim(),{ok:true,row:null});assert.equal((await row(old.id)).status,'expired');
 const half=await request(OWNER,300,4,7);await claim();await report(half.id,{typing:true});
 await db.query(`update public.ar_transfers set pressed_at = now() - interval '13 hours' where id=$1`,[half.id]);
 assert.deepEqual(await claim(),{ok:true,row:null});assert.equal((await row(half.id)).status,'stopped');
 assert.deepEqual(await request(OWNER,50,4,7),{ok:false,error:'open',id:half.id},'a half-done one is finished or closed by him first');

 // only he reads them
 assert.ok((await as('authenticated',OWNER,`select count(*)::int c from public.ar_transfers`)).c>=4);
 assert.equal((await as('authenticated',STAFF,`select count(*)::int c from public.ar_transfers`)).c,0);
 assert.equal((await as('anon','',`select count(*)::int c from public.ar_transfers`)).c,0);
 await assert.rejects(()=>as('authenticated',OWNER,`select public.ar_transfer_age()`),/permission denied/);
 assert.doesNotMatch(sql.replace(/--.*$/gm,''),/drop table|truncate|delete from/i);
 assert.doesNotMatch(sql,/using \(auth\.uid\(\)/,'policies use (select auth.uid())');
 console.log('PASS: transfer migration: only his press makes or resumes a request, the laptop takes and reports, one at a time, never the same box, done needs typed, same one asked, 12 hours');
})().catch((e)=>{console.error(e);process.exit(1)});
