// «⬇ تنزيل من الحساب» (owner 2026-12-05): migration 202612051300 on an in-memory Postgres, after the cash one it builds on.
// Only his own signed-in account makes a request or sends a stopped one again; the laptop's key can only take it and report on it. One open request at a
// time, a saved step never goes back, «done» needs the three steps, and a press older than 12 hours is never started by surprise.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const dir=path.join(__dirname,'..','supabase','migrations');
const cash=fs.readFileSync(path.join(dir,'202611151900_ar_cash.sql'),'utf8');
const sql=fs.readFileSync(path.join(dir,'202612051300_ar_drawdowns.sql'),'utf8');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',STAFF='11111111-1111-1111-1111-111111111111';
(async()=>{
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
 CREATE TABLE public.ar_sync_keys(key_hash text PRIMARY KEY, last_used_at timestamptz);`);
 await db.exec(cash);
 await db.exec(sql);await db.exec(sql); // applied twice: safe
 await db.exec(`GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
  GRANT SELECT, INSERT, UPDATE ON public.ar_drawdowns TO anon, authenticated;`); // as Supabase grants: the row rules alone must stop a write
 const KEY='ab'.repeat(32),BAD='cd'.repeat(32);
 await db.query(`insert into public.ar_sync_keys values ($1,null)`,[crypto.createHash('sha256').update(KEY).digest('hex')]);
 await db.exec(`insert into public.ar_cash_accounts(id,name,type,balance) values (1,'درج خزينة النقدية',0,5000),(4,'احتياطى',1,100000),(7,'احمد ربيع',1,0)`);
 const one=async(q,p=[])=>(await db.query(q,p)).rows[0];
 const as=async(role,uid,q,p=[])=>{await db.exec(`set role ${role}; select set_config('test.uid','${uid}',false)`);try{return await one(q,p)}finally{await db.exec(`reset role`)}};
 const request=(uid,amount,account,again=false)=>as('authenticated',uid,`select public.ar_drawdown_request($1,$2,$3) r`,[amount,account,again]).then(x=>x.r);
 const act=(uid,id,action)=>as('authenticated',uid,`select public.ar_drawdown_act($1,$2) r`,[id,action]).then(x=>x.r);
 // the laptop is not signed in: the anon role with its key
 const claim=(key=KEY)=>as('anon','',`select public.ar_drawdown_claim($1) r`,[key]).then(x=>x.r);
 const get=(id,key=KEY)=>as('anon','',`select public.ar_drawdown_get($1,$2) r`,[key,id]).then(x=>x.r);
 const report=(id,{step=null,state=null,doc=null,status=null,why=null}={},key=KEY)=>as('anon','',`select public.ar_drawdown_report($1,$2,$3,$4,$5,$6,$7) r`,[key,id,step,state,doc,status,why]).then(x=>x.r);
 const row=(id)=>one(`select status, amount::float a, account_id, account_name, again, steps, why, closed_at from public.ar_drawdowns where id=$1`,[id]);

 // nobody but him makes a request: not a staff member, not a visitor, not the laptop's key
 await assert.rejects(()=>request(STAFF,1000,4),/owner only/);
 await assert.rejects(()=>request('',1000,4),/owner only/);
 await assert.rejects(()=>as('anon','',`select public.ar_drawdown_request(1000,4,false) r`),/permission denied/);
 await assert.rejects(()=>as('anon','',`insert into public.ar_drawdowns (amount,account_id,account_name) values (1000,4,'x')`),/row-level security/);
 await assert.rejects(()=>as('authenticated',OWNER,`insert into public.ar_drawdowns (amount,account_id,account_name) values (1000,4,'x')`),/row-level security/);
 // the checks
 for(const a of [0,-5,1.5,500001,null]) assert.deepEqual(await request(OWNER,a,4),{ok:false,error:'amount'},'amount '+a);
 assert.deepEqual(await request(OWNER,1000,1),{ok:false,error:'account'},'never into the drawer it comes from');
 assert.deepEqual(await request(OWNER,1000,99),{ok:false,error:'account'});
 assert.deepEqual(await claim(),{ok:true,row:null});

 // his press, then the laptop
 const r=await request(OWNER,1000,4);assert.equal(r.ok,true);assert.equal(r.status,'requested');
 assert.deepEqual(await row(r.id),{status:'requested',a:1000,account_id:4,account_name:'احتياطى',again:false,steps:{},why:null,closed_at:null});
 assert.deepEqual(await request(OWNER,500,7),{ok:false,error:'open',id:r.id},'one at a time');
 await assert.rejects(()=>claim(BAD),/bad key/);
 await assert.rejects(()=>report(r.id,{status:'stopped'},BAD),/bad key/);
 await assert.rejects(()=>get(r.id,BAD),/bad key/);
 const c=await claim();assert.equal(c.row.id,r.id);assert.equal(c.row.status,'running');assert.equal(Number(c.row.amount),1000);assert.equal(c.row.account_id,4);
 assert.equal((await claim()).row.id,r.id,'an interrupted one is taken again (each step has its own never-twice journal)');
 assert.deepEqual(await report(r.id,{step:'purchase',state:'typing'}),{ok:true,id:r.id,status:'running'});
 assert.deepEqual(await act(OWNER,r.id,'cancel'),{ok:false,error:'running'},'not while the laptop is typing');
 assert.deepEqual(await report(r.id,{step:'purchase',state:'done',doc:'12/26/11'}),{ok:true,id:r.id,status:'running'});
 assert.deepEqual(await report(r.id,{step:'purchase',state:'typing'}),{ok:false,error:'done_already'},'a saved step never goes back');
 assert.deepEqual(await report(r.id,{step:'pay',state:'done'}),{ok:false,error:'step'});
 assert.deepEqual(await report(r.id,{step:'sale'}),{ok:false,error:'step'});
 assert.deepEqual(await report(r.id,{status:'done'}),{ok:false,error:'not_all_done'});
 for(const s of ['requested','running','cancelled','expired']) assert.deepEqual(await report(r.id,{status:s}),{ok:false,error:'status'},'the laptop cannot set '+s);
 // it stops: only HIS «كمّل» sends it again, and what was saved stays saved
 assert.deepEqual(await report(r.id,{step:'sale',state:'stopped',status:'stopped',why:'فيه شباك فوق فارمافلاي'}),{ok:true,id:r.id,status:'stopped'});
 assert.deepEqual(await claim(),{ok:true,row:null},'a stopped one is not taken');
 await assert.rejects(()=>act(STAFF,r.id,'resume'),/owner only/);
 await assert.rejects(()=>as('anon','',`select public.ar_drawdown_act(1,'resume') r`),/permission denied/);
 assert.deepEqual(await act(OWNER,r.id,'resume'),{ok:true,id:r.id,status:'requested'});
 assert.deepEqual(await act(OWNER,r.id,'resume'),{ok:false,error:'not_stopped'});
 const c2=await claim();assert.equal(c2.row.steps.purchase.state,'done');assert.equal(c2.row.steps.purchase.doc,'12/26/11');assert.equal(c2.row.why,null);
 assert.equal(c2.row.again,false,'an ordinary stop never turns into «a second one»');
 // stopped because the amount already went in today: HIS «كمّل» is the yes to a second one
 await report(r.id,{step:'sale',state:'stopped',status:'stopped',why:'فيه تنزيل بنفس المبلغ النهارده على فارما مول (12/26/10): لو عايز واحد تاني دوس «كمّل»'});
 await act(OWNER,r.id,'resume');assert.equal((await claim()).row.again,true);
 await report(r.id,{step:'sale',state:'done',doc:'387900'});
 await report(r.id,{step:'transfer',state:'done'});
 assert.deepEqual(await report(r.id,{status:'done'}),{ok:true,id:r.id,status:'done'});
 assert.ok((await row(r.id)).closed_at);
 assert.deepEqual(await report(r.id,{step:'transfer',state:'done'}),{ok:false,error:'closed',status:'done'});
 assert.deepEqual(await act(OWNER,r.id,'cancel'),{ok:false,error:'closed'});
 assert.equal((await get(r.id)).row.status,'done');
 assert.deepEqual(await get(999),{ok:true,row:null});
 assert.deepEqual(await report(999,{status:'stopped'}),{ok:false,error:'no_request'});

 // the same amount again the same day is asked about once
 assert.deepEqual(await request(OWNER,1000,7),{ok:false,error:'same_today'});
 const r2=await request(OWNER,1000,7,true);assert.equal(r2.ok,true);assert.equal((await row(r2.id)).again,true);
 // cancel: while nothing was typed, even after the laptop took it; the laptop then hears «closed»
 await claim();
 assert.deepEqual(await act(OWNER,r2.id,'cancel'),{ok:true,id:r2.id,status:'cancelled'});
 assert.deepEqual(await report(r2.id,{step:'purchase',state:'typing'}),{ok:false,error:'closed',status:'cancelled'});
 assert.deepEqual(await act(OWNER,r2.id,'fly'),{ok:false,error:'action'});
 assert.deepEqual(await act(OWNER,999,'cancel'),{ok:false,error:'no_request'});

 // older than 12 hours: nothing typed = expired; something saved = stopped, waiting for him
 const old=await request(OWNER,200,4);
 await db.query(`update public.ar_drawdowns set pressed_at = now() - interval '13 hours' where id=$1`,[old.id]);
 assert.deepEqual(await claim(),{ok:true,row:null});assert.equal((await row(old.id)).status,'expired');
 const half=await request(OWNER,300,4);await claim();await report(half.id,{step:'purchase',state:'done',doc:'12/26/12'});
 await db.query(`update public.ar_drawdowns set pressed_at = now() - interval '13 hours' where id=$1`,[half.id]);
 assert.deepEqual(await claim(),{ok:true,row:null});assert.equal((await row(half.id)).status,'stopped');
 assert.deepEqual(await request(OWNER,50,4),{ok:false,error:'open',id:half.id},'a half-done one is finished or closed by him first');

 // only he reads them
 assert.ok((await as('authenticated',OWNER,`select count(*)::int c from public.ar_drawdowns`)).c>=4);
 assert.equal((await as('authenticated',STAFF,`select count(*)::int c from public.ar_drawdowns`)).c,0);
 assert.equal((await as('anon','',`select count(*)::int c from public.ar_drawdowns`)).c,0);
 await assert.rejects(()=>as('authenticated',OWNER,`select public.ar_drawdown_age()`),/permission denied/);
 assert.doesNotMatch(sql.replace(/--.*$/gm,''),/drop table|truncate|delete from/i);
 assert.doesNotMatch(sql,/using \(auth\.uid\(\)/,'policies use (select auth.uid())');
 console.log('PASS: drawdown migration: only his press makes or resumes a request, the laptop takes and reports, one at a time, steps never go back, 12 hours');
})().catch((e)=>{console.error(e);process.exit(1)});
