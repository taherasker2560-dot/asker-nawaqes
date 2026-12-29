// «📦 الأوفر ستوك» (owner 2026-12-29): migration 202612292200 on an in-memory Postgres. His rule, item by item: the balance with its units, sold minus
// returned, the higher of the year's and the last three months' average, an item bought during the year, what is left out, the cost, the waiting stores in
// the total only; the record of a day; and the owner only. Made-up items and numbers.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migrations','202612292200_ar_overstock.sql'),'utf8');
const OWNER='ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c',STAFF='11111111-1111-1111-1111-111111111111';
(async()=>{
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
 CREATE SCHEMA cron; CREATE TABLE cron.job(jobid serial, jobname text, schedule text, command text);
 CREATE FUNCTION cron.schedule(n text, s text, c text) RETURNS int LANGUAGE sql AS $$ insert into cron.job(jobname,schedule,command) values (n,s,c) returning jobid $$;
 CREATE FUNCTION cron.unschedule(i int) RETURNS boolean LANGUAGE sql AS $$ delete from cron.job where jobid=i returning true $$;
 CREATE TABLE public.ar_stock(item_id bigint primary key, name text, arabic_name text, price numeric(12,2), packs numeric(12,2) not null default 0, units numeric(12,2) not null default 0, parts int, exp_near date, other jsonb not null default '[]');
 CREATE TABLE public.ar_stock_meta(id int primary key, data_at text);
 CREATE TABLE public.ar_item_sales_monthly(item_id int primary key, months jsonb not null default '{}');
 CREATE TABLE public.ar_vendor_moves(id bigint primary key, at timestamp not null, kind text not null, lines jsonb, updated_at timestamptz not null default now());`);
 const q=async(text,p)=>(await db.query(text,p)).rows;
 // months counted back from today, so the test does not age
 const now=(await q(`select (now() at time zone 'Africa/Cairo') t`))[0].t;
 const ago=(n,day=15)=>new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-n,day));
 const ym=(n)=>ago(n).toISOString().slice(0,7),at=(n)=>ago(n).toISOString().slice(0,19).replace('T',' ');
 const sales=(list)=>Object.fromEntries(list.map(([n,sold,back=0])=>[ym(n),[sold,back,0,1]]));
 const stock=(id,name,price,packs,{units=0,parts=null,exp=null,other=[]}={})=>db.query(`insert into public.ar_stock(item_id,name,price,packs,units,parts,exp_near,other) values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,[id,name,price,packs,units,parts,exp,JSON.stringify(other)]);
 const sold=(id,list)=>db.query(`insert into public.ar_item_sales_monthly values ($1,$2::jsonb)`,[id,JSON.stringify(sales(list))]);
 let move=0;
 const buy=(monthsAgo,lines,kind='purchase')=>db.query(`insert into public.ar_vendor_moves(id,at,kind,lines) values ($1,$2,$3,$4::jsonb)`,[++move,at(monthsAgo),kind,JSON.stringify(lines)]);

 // 1: an old item, 3 a month over the year (36/12) and 1 a month lately → the year wins; returns come off; the sale of 13 months ago is outside
 await stock(1,'STEADY',100,20,{exp:'2028-02-01',other:[{store:'w',packs:2,units:0}]});
 await sold(1,[[13,500],[11,20],[5,15,2],[1,3]]);
 // 2: selling lately: 30 in the last three months (10 a month) against 2.5 over the year → the last three win
 await stock(2,'RISING',10,35);
 await sold(2,[[2,9],[1,10],[0,11]]);
 // 3: first bought 4 months ago (5 calendar months with this one), 10 sold → 2 a month, not 10/12
 await stock(3,'NEWISH',50,9);
 await sold(3,[[3,10]]);
 // 4: bought last month → not counted however much there is; 5: one pack → not counted; 6: no price → not counted
 await stock(4,'JUST BOUGHT',20,40);
 await stock(5,'ONE PACK',500,1);
 await stock(6,'NO PRICE',0,30);
 // 7: loose units: 2 packs and 5 of 10 units, nothing sold → 1 over (2.5 − 1, floored); its last cost is far above the price → price × 0.77
 await stock(7,'UNITS',10,2,{units:5,parts:10});
 // 8: never bought on record → price × 0.77
 await stock(8,'NO BUY',100,3);
 await buy(20,[{i:1,c:70},{i:2,c:8},{i:5,c:400},{i:6,c:5},{i:7,c:9}]);
 await buy(14,[{i:1,c:80},{i:7,c:30}]);
 await buy(4,[{i:3,c:40}]);
 await buy(1,[{i:4,c:15}]);
 await buy(2,[{i:1,c:1}],'return');          // a return is not a purchase: the cost stays 80
 await db.query(`insert into public.ar_stock_meta values (1,'2026-01-02 03:04:05')`);

 await db.exec(sql);await db.exec(sql); // applied twice: safe
 await db.exec(`GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;`);

 const rows=Object.fromEntries((await q(`select * from public.ar_overstock_calc()`)).map((r)=>[r.name,r]));
 const over=(n)=>[rows[n].ex1,rows[n].ex2,rows[n].ex3];
 assert.deepEqual([Number(rows.STEADY.year_sales),Number(rows.STEADY.cost),...over('STEADY')],[36,80,17,14,11]);
 assert.deepEqual(over('RISING'),[25,15,5]);
 assert.deepEqual(over('NEWISH'),[7,5,3]);
 assert.deepEqual([over('JUST BOUGHT'),over('ONE PACK'),over('NO PRICE')],[[0,0,0],[0,0,0],[0,0,0]]);
 assert.deepEqual([Number(rows.UNITS.balance),Number(rows.UNITS.cost),...over('UNITS')],[2.5,7.7,1,1,1]);
 assert.deepEqual([Number(rows['NO BUY'].cost),...over('NO BUY')],[77,2,2,2]);
 assert.equal(Number(rows.STEADY.total_qty),22,'the waiting store is in the total, not in what is over');

 const sum=(n)=>Math.round(Object.values(rows).reduce((a,r)=>a+Number(r[n])*Number(r.cost),0)*100)/100;
 const total=Math.round(Object.values(rows).reduce((a,r)=>a+Number(r.total_qty)*Number(r.cost),0)*100)/100;
 // the record of today: one row, replaced by the next run
 assert.equal((await q(`select public.ar_overstock_record() r`))[0].r,true);
 const days=await q(`select * from public.ar_overstock_days`);
 assert.equal(days.length,1);
 assert.deepEqual([Number(days[0].total),Number(days[0].v1),days[0].n1,Number(days[0].v3),days[0].n3,days[0].data_at],[total,sum('ex1'),5,sum('ex3'),5,'2026-01-02 03:04:05']);
 assert.equal((await q(`select count(*)::int n from cron.job`))[0].n,2,'two jobs, not doubled by a second run');

 // the last costs are rebuilt only when a purchase changed
 assert.equal((await q(`select public.ar_last_buy_refresh() r`))[0].r,false);
 await buy(0,[{i:1,c:90}]);
 assert.equal((await q(`select public.ar_last_buy_refresh() r`))[0].r,true);
 assert.equal(Number((await q(`select cost from public.ar_item_last_buy where item_id=1`))[0].cost),90);
 await db.query(`delete from public.ar_vendor_moves where id=$1`,[3]); // the only purchase of item 3 is gone
 await q(`select public.ar_last_buy_refresh()`);
 assert.equal((await q(`select count(*)::int n from public.ar_item_last_buy where item_id=3`))[0].n,0);

 // the page: the owner gets it; a staff member, a stranger and anon get nothing; nobody reads the tables or runs the inner functions
 const as=async(role,uid,text)=>{await db.exec(`SET ROLE ${role}; SELECT set_config('test.uid','${uid}',false);`);try{return await q(text)}finally{await db.exec('RESET ROLE')}};
 const got=(await as('authenticated',OWNER,'select public.ar_overstock() r'))[0].r;
 assert.equal(got.data_at,'2026-01-02 03:04:05');
 assert.equal(got.rows.length,got.rows.filter((x)=>x[7]>0).length,'only what is over for one month is sent');
 assert.deepEqual(got.rows.find((x)=>x[0]===1).slice(0,5),[1,'STEADY',null,20,36]);
 assert.equal(got.rows.find((x)=>x[0]===1)[6],'2028-02-01');
 assert.equal(got.days.length,1);
 for(const [role,uid] of [['authenticated',STAFF],['authenticated','']])await assert.rejects(()=>as(role,uid,'select public.ar_overstock()'),/owner only/);
 await assert.rejects(()=>as('anon','','select public.ar_overstock()'),/permission denied/);
 for(const fn of ['ar_overstock_calc()','ar_overstock_record()','ar_last_buy_refresh()'])await assert.rejects(()=>as('authenticated',OWNER,`select public.${fn}`),/permission denied/);
 for(const t of ['ar_item_last_buy','ar_last_buy_state','ar_overstock_days'])await assert.rejects(()=>as('authenticated',OWNER,`select * from public.${t}`),/permission denied/);
 console.log('overstock migration: ok');
})().catch((e)=>{console.error(e);process.exit(1)});
