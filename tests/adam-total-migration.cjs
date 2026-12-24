// Migration 202612250300: the total of a sale «آدم» writes is PharmaFly's: the exact values added up, half a piaster dropped, ONE rise to the
// next 5 piasters. Runs on an in-memory Postgres. Made-up keys, people, items.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',OTHER='00000000-0000-4000-8000-0000000000e1';
const sha=(k)=>crypto.createHash('sha256').update(k).digest('hex');
const PHONE='a'.repeat(64),LAPTOP='b'.repeat(64);
(async()=>{
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA IF NOT EXISTS auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
 GRANT USAGE ON SCHEMA auth TO authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
 CREATE TABLE public.ar_customers(id bigint primary key, name text, balance numeric(14,2));
 CREATE TABLE public.ar_vendors(id bigint primary key, name text, short text, balance numeric(14,2));
 CREATE TABLE public.ar_customer_stops(customer_id bigint primary key, stopped_at timestamptz not null default now(), stopped_by uuid default auth.uid());
 CREATE TABLE public.ar_stock(item_id bigint primary key, name text not null, price numeric(12,2), packs numeric(12,2) not null default 0, units numeric(12,2) not null default 0, parts integer);
 INSERT INTO public.ar_customers VALUES (7,'عميل تجربة',120.50),(8,'عميل تاني',0);
 INSERT INTO public.ar_vendors VALUES (50,'مخزن تجربة','TST',45000.25);
 INSERT INTO public.ar_stock VALUES (1,'PANADOL TEST 24TAB',50,10,0,2),(2,'FLAGYL TEST',30,5,0,1),(3,'EMPTY TEST',20,0,0,1),(4,'NOPRICE TEST',null,5,0,1),(11,'THIRD A',100,9,0,3),(12,'THIRD B',100,9,0,3),(13,'THIRD C',100,9,0,3),(14,'ODD PRICE',47.99,9,0,1),(15,'HALF PIASTER',0.10,9,0,2);`);
 for(const f of ['202611122330_ar_temp_sales','202611130030_ar_temp_sales_kind','202611130600_ar_temp_sales_adjust','202611150100_ar_adam','202611150400_ar_adam_ops','202612250300_ar_adam_total_like_pf']){
  const sql=fs.readFileSync('supabase/migrations/'+f+'.sql','utf8');await db.exec(sql);
  if(f.endsWith('ops')||f.endsWith('like_pf')) await db.exec(sql); // applied twice: safe
 }
 await db.exec(`GRANT USAGE ON SCHEMA public TO anon, authenticated; GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated; GRANT ALL ON public.ar_ops, public.ar_temp_sales TO authenticated;
 INSERT INTO public.ar_adam_keys(key_hash,role,label) VALUES ('${sha(PHONE)}','phone','p'),('${sha(LAPTOP)}','laptop','l');`);
 const as=async(role,uid,q,params)=>{await db.exec(`RESET ROLE; SELECT set_config('test.uid','${uid||''}',false); SET ROLE ${role};`);try{return (await db.query(q,params)).rows}finally{await db.exec('RESET ROLE')}};
 const rpc=async(name,args)=>{const ph=args.map((_,i)=>'$'+(i+1)).join(',');const r=await as('anon','',`SELECT public.${name}(${ph}) AS r`,args);return r[0].r};
 const J=JSON.stringify;
 // a confirmed request: the phone asked, the laptop answered with a proposal, the owner said yes, the laptop took the yes
 let n=0;
 async function confirmed(){
  const convo='c'+(++n);
  const a=await rpc('ar_adam_ask',[PHONE,convo,'سجّل',null,null]);const c=await rpc('ar_adam_claim',[LAPTOP]);
  await rpc('ar_adam_answer',[LAPTOP,c.id,true,J({speak:'x',confirm:{say:'x',do:[{type:'record_payment'}],done_say:'تمام'}})]);
  const y=await rpc('ar_adam_ask',[PHONE,convo,'أيوه',c.id,'yes']);const t=await rpc('ar_adam_claim',[LAPTOP]);
  assert.equal(t.id,y.id);return t.id;
 }
 const doit=(req,action,args)=>rpc('ar_adam_do',[LAPTOP,req,action,J(args)]);
 const total=async(lines,kind='sale')=>{await db.exec("UPDATE public.ar_adam_requests SET created_at=created_at-interval '2 minutes'"); // the phone may ask 20 times a minute
  const q=await confirmed();const r=await doit(q,'record_sale',{kind,lines});assert.equal(r.ok,true,J(r));await rpc('ar_adam_answer',[LAPTOP,q,true,'{}']);
  const s=(await as('authenticated',OWNER,`SELECT total,items FROM public.ar_temp_sales WHERE no=${r.no}`))[0];assert.equal(Number(s.total),r.total);return [r.total,s.items]};
 const u=(item_id,qty=1)=>({item_id,qty,unit:'unit'}),b=(item_id,qty=1)=>({item_id,qty});
 for(const [lines,want,why] of [
  [[u(11)],33.35,'one strip of a 100.00 box'],[[u(11,2)],66.7,'two strips'],[[u(11,3)],100,'three strips = the box'],
  [[u(11),u(12),u(13)],100,'three strips of three boxes: raised once, not per line'],[[b(11),u(12)],133.35,'a box and a strip'],
  [[b(14)],48,'47.99'],[[u(15)],0.05,'5 piasters stay 5'],[[b(1,2),u(1,3),b(2)],205,'whole pounds stay as they are']]){
  assert.equal((await total(lines))[0],want,why);
  assert.equal((await total(lines,'return'))[0],want,'a return: '+why);
 }
 assert.deepEqual((await total([u(11,2)]))[1],[{c:11,n:'THIRD A',q:2,u:'unit',p:33.33}],'the line itself is written as before');
 console.log('PASS: adam total: like PharmaFly, one rise to 5 piasters for the whole bill, sale and return');
 process.exit(0);
})().catch((e)=>{console.error(e);process.exit(1)});
