// A customer's, a supplier's or an item's card changed from the system (owner 2027-01-01): migration 202701012300 on an in-memory Postgres, after the operations it builds on.
// Only his own signed-in account asks; what the card says now is what he must have seen; a name follows the item to the shortages, its Arabic, its orders and the suppliers' lists.
// Made-up cards, names and numbers only.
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
 CREATE TABLE public.ar_stock(item_id bigint primary key, name text, packs numeric not null default 0, units numeric not null default 0);
 CREATE TABLE public.ar_item_ops(id bigint generated always as identity primary key, kind text not null, item_id bigint not null, item_name text, qty int not null default 1, status text not null default 'pending', result jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), done_at timestamptz, args jsonb not null default '{}', why text, client_id uuid unique,
  constraint ar_item_ops_kind_check check (kind in ('barcode','climit')), constraint ar_item_ops_args_check check (jsonb_typeof(args)='object' and octet_length(args::text)<=1000));
 CREATE TABLE public.ar_names(name_key text primary key, english_name text not null, arabic_name text not null, status text not null default 'approved', updated_at timestamptz default now(), created_by uuid, spoken_name text);
 CREATE TABLE public.ar_answers(id int generated always as identity primary key, alias_key text not null, read_text text, name_key text not null, decision text not null, unique(alias_key,name_key));
 CREATE TABLE public.ar_shortages(id int generated always as identity primary key, name_key text not null unique, product_name text not null, is_active boolean not null default true, suggested_qty numeric, order_qty numeric);
 CREATE TABLE public.ar_orders(id int generated always as identity primary key, name_key text not null, product_name text not null);
 CREATE TABLE public.ar_supplier_aliases(supplier text, name_norm text, item_id bigint not null, pharmafly_name text not null, primary key(supplier,name_norm));
 CREATE TABLE public.ar_supplier_items(id int generated always as identity primary key, item_id bigint, pharmafly_name text);
 CREATE TABLE public.ar_po_items(id int generated always as identity primary key, item_id bigint, item_name text, status text);
 CREATE TABLE public.ar_waitlist(id int generated always as identity primary key, item_id bigint, item_name text not null, status text);
 CREATE TABLE public.ar_customer_regular(customer_id bigint, item_id bigint, name text not null);
 CREATE TABLE public.ar_photo_wanted(item_id bigint primary key, name text not null);
 insert into public.ar_stock values (1,'ALPHA 10MG TAB',3,0),(2,'BETA CREAM',0,0);`);
 await db.exec(read('202701012300_ar_card_edit.sql'));await db.exec(read('202701012300_ar_card_edit.sql')); // applied twice: safe
 await db.exec(`GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;`);
 await db.query(`insert into public.ar_sync_keys values ($1,null)`,[crypto.createHash('sha256').update(KEY).digest('hex')]);
 const as=async(role,uid,q,p=[])=>{await db.exec(`set role ${role}; select set_config('test.uid','${uid}',false)`);try{return (await db.query(q,p)).rows}finally{await db.exec('reset role')}};
 const ask=(c,who,id,set,mode=null,uid=OWNER)=>as('authenticated',uid,'select public.ar_card_request($1,$2,$3,$4,$5) r',[cid(c),who,id,JSON.stringify(set),mode]).then((x)=>x[0].r);
 const get=(who,id,uid=OWNER)=>as('authenticated',uid,'select public.ar_card_get($1,$2) r',[who,id]).then((x)=>x[0].r);
 const sync=(rows,gone=[],at=new Date(),k=KEY)=>as('anon','','select public.ar_card_fields_sync($1,$2,$3,$4) r',[k,JSON.stringify(rows),JSON.stringify(gone),at.toISOString()]).then((x)=>x[0].r);
 const row=async(id)=>(await db.query('select kind,item_id::int i,item_name n,args,status,result from public.ar_item_ops where id=$1',[id])).rows[0];
 const now=async(who,id)=>(await db.query('select public.ar_card_now($1,$2) v',[who,id])).rows[0].v;
 const ago=(m)=>new Date(Date.now()-m*60000);
 const C=(i,f)=>({w:'cust',i,f}),V=(i,f)=>({w:'vendor',i,f}),I=(i,f)=>({w:'item',i,f});

 // ---------- the cards come from the laptop, by its key only, and the owner alone reads them ----------
 await assert.rejects(()=>sync([C(101,{name:'عميل تجربة'})],[],new Date(),BAD),/bad key/);
 const base=[C(101,{name:'عميل تجربة',disc:'5',tel:'01000000001'}),C(102,{name:'عميل تاني'}),C(103,{name:'عميل مقفول',off:'1'}),V(31,{name:'شركة تجربة',short:'TST'}),V(32,{name:'شركة تانية',short:'TWO'}),V(33,{name:'شركة قديمة',short:'OLD',off:'1'}),
  I(1,{name:'ALPHA 10MG TAB',price:'50',units:'2',lab:'1',cat:'3'}),I(2,{name:'BETA CREAM',price:'20',units:'1',refs:'6220000000017\n6220000000024'}),I(3,{name:'GAMMA 5% SYRUP LONG NAME FOR CHILDREN',price:'30',units:'1'}),
  {w:'cat',i:3,f:{name:'TABLETS'}},{w:'cat',i:8,f:{name:'SYRUPS'}},{w:'gen',i:1,f:{name:'MADEUPINE'}}];
 const t0=ago(60);
 assert.deepEqual(await sync(base,[],t0),{ok:true,sent:12,changed:12,gone:0,renamed:0,by_hand:0});
 assert.equal((await sync(base,[],t0)).changed,0,'nothing is written twice');
 assert.equal((await sync([C(101,{name:'قديم'})],[],ago(90))).old,true,'an older copy never writes over a newer one');
 assert.equal((await now('cust',101)).name,'عميل تجربة');
 assert.equal((await as('authenticated',OWNER,'select count(*)::int n from public.ar_card_fields'))[0].n,12);
 assert.equal((await as('authenticated',STAFF,'select count(*)::int n from public.ar_card_fields'))[0].n,0);
 await assert.rejects(()=>as('anon','','select * from public.ar_card_fields'),/permission denied/);
 await assert.rejects(()=>as('authenticated',OWNER,"update public.ar_card_fields set f='{}'"),/permission denied/);
 for(const uid of [STAFF,'']){await assert.rejects(()=>get('cust',101,uid),/owner only/);await assert.rejects(()=>ask(1,'cust',101,{disc:['5','6']},null,uid),/owner only/)}
 await assert.rejects(()=>as('anon','','select public.ar_card_get($1,$2)',['cust',101]),/permission denied/);

 // ---------- what a field may hold ----------
 const val=async(w,f,v)=>(await db.query('select public.ar_card_value($1,$2,$3) v',[w,f,v])).rows[0].v;
 for(const [w,f,v,want] of require('./card-edit-cases.cjs'))assert.equal(await val(w,f,v),want,`${w}.${f} «${v}»`);

 // ---------- asking ----------
 const a=await ask(10,'cust',101,{name:['عميل تجربة','عميل تجربة الجديد'],disc:['5','7.50']});
 assert.equal(a.ok,true);assert.deepEqual(await row(a.id),{kind:'card',i:101,n:'عميل تجربة',args:{who:'cust',set:{name:['عميل تجربة','عميل تجربة الجديد'],disc:['5','7.5']}},status:'pending',result:null});
 assert.deepEqual([(await ask(10,'cust',101,{disc:['5','9']})).id,(await ask(11,'cust',101,{name:['عميل تجربة','عميل تجربة الجديد'],disc:['5','7.5']})).id],[a.id,a.id],'the same card twice is one operation');
 const e=async(w,i,s,m)=>{const r=await ask(900+Math.floor(Math.random()*90000),w,i,s,m);return [r.error,r.field].filter(Boolean).join(':')};
 assert.equal(await e('cust',102,{}),'same');assert.equal(await e('cust',102,{disc:['','0']}),'same');assert.equal(await e('cust',102,{disc:['5','7']}),'changed:disc');assert.equal(await e('cust',102,{disc:['','200']}),'value:disc');
 assert.equal(await e('cust',102,{price:['','2']}),'value:price');assert.equal(await e('cust',102,{disc:'7'}),'args');assert.equal(await e('cust',999,{disc:['','7']}),'card');assert.equal(await e('user',101,{disc:['','7']}),'card');
 assert.equal(await e('cust',102,{name:['عميل تاني','عميل تجربة']}),'taken:name');assert.equal(await e('cust',102,{name:['عميل تاني','عميل مقفول']}),'','a name of a closed card is free');
 assert.equal(await e('cust',103,{name:['عميل مقفول','عميل مفتوح']}),'off');
 assert.equal(await e('vendor',31,{short:['TST','two']}),'taken:short');assert.equal(await e('vendor',31,{short:['TST','old']}),'');
 assert.equal(await e('item',2,{cat:['','9']}),'value:cat');assert.equal(await e('item',2,{ven:['','33']}),'value:ven');assert.equal(await e('item',2,{ven:['','31'],cat:['','8']}),'');
 // the cost of an item is typed, or comes from its discount: one of the two is on its card
 await sync([I(50,{name:'DEMO BY COST',price:'75',cost:'63.5'}),I(51,{name:'DEMO PAD',price:'10'}),I(52,{name:'DEMO DRUG',price:'10',exp:'1'}),I(53,{name:'DEMO OFFER',price:'18'}),I(54,{name:'DEMO SHELF',price:'9'}),V(34,{name:'مورد الروبوت',short:'ROB',lock:'1'}),{w:'gen',i:4,f:{name:'DEMOCIN'}},{w:'gen',i:11,f:{name:'TESTAMOL'}}],[],t0);
 await db.exec("insert into public.ar_stock values (54,'DEMO SHELF',2,0)");
 assert.equal(await e('item',50,{disc:['','20']}),'by_cost:disc');assert.equal(await e('item',2,{cost:['','20']}),'by_disc:cost');assert.equal(await e('item',50,{cost:['63.5','0']}),'value:cost');assert.equal(await e('item',50,{cost:['63.5','60.255']}),'');
 // the short name the purchase robot knows a supplier by
 assert.equal(await e('vendor',34,{short:['ROB','NEW']}),'short_used:short');assert.equal(await e('vendor',34,{cheque:['','اسم الشيك']}),'');
 // active ingredients, and what an item is made of
 assert.equal(await e('item',51,{gen:['','99 5']}),'value:gen');const gi=await ask(40,'item',51,{gen:['','11 500\n4']});assert.deepEqual((await row(gi.id)).args.set,{gen:['','11 500\n4']});
 const offer={kit:['','1'],comp:['','51 2 0']};
 assert.equal(await e('item',53,{comp:['','51 2 0']}),'comp_mark:comp');assert.equal(await e('item',53,{kit:['','1']}),'comp_mark:comp');assert.equal(await e('item',53,{...offer,made:['','1']}),'comp_mark:comp');
 assert.equal(await e('item',53,{kit:['','1'],comp:['','52 1 0']}),'comp_exp:comp');assert.equal(await e('item',53,{kit:['','1'],comp:['','53 1 0']}),'value:comp');assert.equal(await e('item',53,{kit:['','1'],comp:['','999 1 0']}),'value:comp');
 assert.equal(await e('item',54,offer),'kit_stock:kit');const of=await ask(41,'item',53,offer);assert.equal(of.ok,true);
 await db.query("update public.ar_item_ops set status='done',done_at=now() where id=$1",[of.id]);assert.deepEqual([(await now('item',53)).comp,(await now('item',53)).kit],['51 2 0','1']);
 assert.equal(await e('item',53,{comp:['51 2 0','']}),'comp_mark:comp');assert.equal(await e('item',53,{comp:['51 2 0',''],kit:['1','']}),'','both off together');
 // the price of what is on the shelf: he says which way; units never with a stock
 assert.equal(await e('item',1,{price:['50','60']}),'price_way');assert.equal(await e('item',1,{units:['2','3']}),'units_stock');assert.equal(await e('item',1,{price:['50','60'],name:['ALPHA 10MG TAB','ALPHA 10 TAB']},'copy'),'copy_alone');
 assert.equal(await e('item',1,{price:['50','0']},'card'),'value:price');
 const cp=await ask(20,'item',1,{price:['50','60']},'copy');assert.deepEqual((await row(cp.id)).args,{who:'item',mode:'copy',set:{price:['50','60']}});
 const cd=await ask(21,'item',1,{price:['50','61']},'card');assert.deepEqual([(await row(cp.id)).status,(await row(cd.id)).args],['cancelled',{who:'item',mode:'card',set:{price:['50','61']}}],'the other way takes its place, and his choice is kept');
 assert.equal((await ask(22,'item',2,{price:['20','25'],units:['1','2']})).ok,true,'nothing on the shelf: no question');

 // ---------- he changes his mind, or adds to what waits ----------
 const b=await ask(12,'cust',101,{disc:['7.5','8'],max:['','1000']});
 assert.deepEqual([(await row(a.id)).status,(await row(b.id)).args.set],['cancelled',{name:['عميل تجربة','عميل تجربة الجديد'],disc:['5','8'],max:['','1000']}],'one operation, with the newest of each');
 await db.query("update public.ar_item_ops set status='running' where id=$1",[b.id]);assert.equal(await e('cust',101,{disc:['5','9']}),'running');
 await db.query("update public.ar_item_ops set status='failed' where id=$1",[b.id]);
 const b2=await ask(13,'cust',101,{sub:['','1']});assert.deepEqual([(await row(b.id)).status,(await row(b2.id)).args.set],['failed',{sub:['','1']}],'a stopped one stays for him to send again');
 const b3=await ask(14,'cust',101,{disc:['5','6']});assert.deepEqual([(await row(b.id)).status,(await row(b.id)).args.set,(await row(b2.id)).status,(await row(b3.id)).args.set],['failed',{name:['عميل تجربة','عميل تجربة الجديد'],max:['','1000']},'cancelled',{sub:['','1'],disc:['5','6']}],'only what was asked again leaves the one that stopped');await db.query("update public.ar_item_ops set status='cancelled' where id=$1",[b.id]);

 // ---------- the card between the robot and the next copy ----------
 await db.query("update public.ar_item_ops set status='done',done_at=now() where id=$1",[b3.id]);
 assert.deepEqual(await now('cust',101),{name:'عميل تجربة',disc:'6',sub:'1',tel:'01000000001'});
 const g=await get('cust',101);assert.deepEqual([g.ok,g.f.disc,g.ops.length,g.ops[0].status,g.stock],[true,'6',1,'done',false]);
 const b4=await ask(15,'cust',101,{disc:['6','5'],sub:['1','0']});assert.equal(b4.ok,true);await db.query("update public.ar_item_ops set status='done',done_at=now()+interval '1 second' where id=$1",[b4.id]);
 assert.deepEqual(await now('cust',101),{name:'عميل تجربة',disc:'5',tel:'01000000001'},'there and back');
 await db.query("update public.ar_item_ops set done_at=now()-interval '30 minutes' where id in ($1,$2)",[b3.id,b4.id]);
 await sync([C(101,{name:'عميل تجربة',disc:'12'})],[],ago(10));assert.equal((await now('cust',101)).disc,'12','a newer copy is what counts');
 // asked for, and then typed by hand
 await db.exec("update public.ar_item_ops set status='cancelled' where status='pending'");const h=await ask(16,'cust',102,{disc:['','3'],tel:['','01000000009']});
 assert.equal((await sync([C(102,{name:'عميل تاني',disc:'3'})],[],new Date(Date.now()+2*60000))).by_hand,0,'half of it is not it');
 assert.equal((await sync([C(102,{name:'عميل تاني',disc:'3',tel:'01000000009'})],[],new Date(Date.now()+3*60000))).by_hand,1);assert.deepEqual([(await row(h.id)).status,(await row(h.id)).result],['done',{by:'hand'}]);

 // ---------- what the review of 2027-01-01 found ----------
 await db.exec("update public.ar_item_ops set status='cancelled' where status in ('pending','failed')");
 await sync([C(110,{name:'عميل القوايم',tel:'01000000001\n01000000002'}),I(60,{name:'DEMO LIST',price:'10',gen:'4 500'}),I(61,{name:'DEMO ODD PRICE',price:'12.345'}),I(62,{name:'DEMO LATE STOCK',price:'10'}),I(63,{name:'DEMO PAIR',price:'10'}),I(64,{name:'DEMO WAS قديم',price:'10'}),I(65,{name:'DEMO COST',price:'20',cost:'15'})],[],new Date(Date.now()+3.5*60000));
 // he sees what waits in the form and changes it there: one more number beside it, a slip corrected, one taken off, and back to what the card says
 const l1=await ask(50,'cust',110,{tel:['01000000001\n01000000002','01000000001\n01000000002\n01000000003']}),tels=(l)=>l.map((x)=>'0100000000'+x).join('\n');
 assert.deepEqual([(await get('cust',110)).f.tel,(await get('cust',110)).w],[tels([1,2]),{tel:tels([1,2,3])}]);assert.equal(await e('cust',110,{tel:[tels([1,2]),tels([1,2,4])]}),'changed:tel','a screen that did not see it yet');
 const l2=await ask(51,'cust',110,{tel:[tels([1,2,3]),tels([1,2,4])]});assert.deepEqual([(await row(l1.id)).status,(await row(l2.id)).args.set.tel],['cancelled',[tels([1,2]),tels([1,2,4])]],'the wrong number is not written');assert.deepEqual(l2.set,(await row(l2.id)).args.set,'and he is told the whole of it');
 const l6=await ask(501,'cust',110,{tel:[tels([1,2,4]),tels([1,2])]});assert.deepEqual([l6.ok,l6.status,(await row(l2.id)).status,(await get('cust',110)).w],[true,'cancelled','cancelled',{}],'back to the card: nothing waits');
 const l3=await ask(52,'item',60,{gen:['4 500','4 500\n11 2']}),l4=await ask(53,'item',60,{gen:['11 2\n4 500','11 2\n4 250']});assert.deepEqual([(await row(l3.id)).status,(await row(l4.id)).args.set.gen],['cancelled',['4 500','11 2\n4 250']],'one name, one line');
 const l5=await ask(54,'item',60,{gen:['11 2\n4 250','11 2']});assert.deepEqual((await row(l5.id)).args.set.gen,['4 500','11 2']);
 // what stopped keeps nothing of it; the same again while it waits loses nothing of another that waits
 await db.query("update public.ar_item_ops set status='failed' where id=$1",[l5.id]);const l7=await ask(502,'item',60,{gen:['4 500','11 3']});assert.deepEqual([(await row(l5.id)).status,(await row(l7.id)).args.set.gen],['cancelled',['4 500','11 3']]);
 const d1=await ask(503,'cust',110,{name:['عميل القوايم','عميل القوايم الجديد']});await db.query("update public.ar_item_ops set status='failed' where id=$1",[d1.id]);const d2=await ask(504,'cust',110,{max:['','700']});await db.query("update public.ar_item_ops set status='pending' where id=$1",[d1.id]);
 const d3=await ask(505,'cust',110,{max:['','700']});assert.deepEqual([d3.ok,d3.dup,d3.id,(await row(d1.id)).status,(await row(d2.id)).status],[true,true,d2.id,'pending','pending']);await db.query("update public.ar_item_ops set status='cancelled' where id in ($1,$2)",[d1.id,d2.id]);
 // the answer of the first was lost, and he picks the other way: another order, with what the card said when he looked
 await db.exec("insert into public.ar_stock values (61,'DEMO ODD PRICE',2,0)");const k1=await ask(520,'item',61,{price:['12.345','14']},'card'),k2=await ask(521,'item',61,{price:['12.345','14']},'copy');assert.deepEqual([(await row(k1.id)).status,(await row(k2.id)).args],['cancelled',{who:'item',mode:'copy',set:{price:['12.345','14']}}]);
 const k3=await ask(522,'item',61,{price:['12.345','15']},'card'),k4=await ask(523,'item',61,{price:['12.345','16']},'card');assert.deepEqual([(await row(k2.id)).status,(await row(k3.id)).status,(await row(k4.id)).args.set.price],['cancelled','cancelled',['12.345','16']]);await db.query("update public.ar_item_ops set status='cancelled' where id=$1",[k4.id]);await db.exec('delete from public.ar_stock where item_id=61');
 // a number whose operation stopped stays to be sent again when another one is added, and goes when he writes it himself. What goes on inside a later operation says where
 const u1=await ask(530,'cust',110,{tel:[tels([1,2]),tels([1,2,5])]});await db.query("update public.ar_item_ops set status='failed' where id=$1",[u1.id]);const u2=await ask(531,'cust',110,{tel:[tels([1,2]),tels([1,2,6])]});assert.deepEqual([(await row(u1.id)).status,(await row(u1.id)).args.set.tel[1]],['failed',tels([1,2,5])]);
 const u3=await ask(532,'cust',110,{tel:[tels([1,2,6]),tels([1,2,5,6])]});assert.deepEqual([(await row(u1.id)).status,(await row(u2.id)).status,(await row(u2.id)).result],['cancelled','cancelled',{in:u3.id}]);
 const u6=await ask(535,'cust',102,{max:['','20']}),u7=await ask(536,'cust',102,{max:['20','30']}),u8=await ask(537,'cust',102,{sub:['','1']});assert.deepEqual([(await row(u6.id)).result,(await row(u7.id)).result,(await row(u8.id)).args.set],[null,{in:u8.id},{max:['','30'],sub:['','1']}],'a value that was replaced did not go on');await db.query("update public.ar_item_ops set status='cancelled' where id=$1",[u8.id]);
 // the chat takes back only its own: what the form changed goes on
 const u4=await ask(533,'cust',110,{max:['','900']}),u5=await ask(534,'cust',110,{max:['900','']});assert.deepEqual([(await row(u4.id)).args.set.tel[1],(await row(u5.id)).args.set],[tels([1,2,5,6]),{tel:[tels([1,2]),tels([1,2,5,6])]}]);await db.query("update public.ar_item_ops set status='cancelled' where id=$1",[u5.id]);
 // the mark and the components as they will be, with what waits
 await sync([I(66,{name:'DEMO MADE',price:'9',made:'1',comp:'60 1 0'})],[],new Date(Date.now()+3.55*60000));const m1=await ask(506,'item',66,{comp:['60 1 0','60 1 0\n61 1 0']});assert.equal(m1.ok,true);assert.equal(await e('item',66,{made:['1','']}),'comp_mark:comp','a component is left without a mark');
 const m2=await ask(507,'item',66,{made:['1',''],comp:['60 1 0\n61 1 0','']});assert.deepEqual([(await row(m1.id)).status,(await row(m2.id)).args.set],['cancelled',{made:['1',''],comp:['60 1 0','']}]);
 // a new card that stopped may be there: no other price until it is sent again or taken back; the rest of the card goes on
 await db.exec("insert into public.ar_stock values (61,'DEMO ODD PRICE',2,0)");const c1=await ask(508,'item',61,{price:['12.345','14']},'copy');await db.query("update public.ar_item_ops set status='failed' where id=$1",[c1.id]);assert.equal(await e('item',61,{price:['12.345','15']},'copy'),'copy_waits');assert.equal(await e('item',61,{price:['12.345','15']},'card'),'copy_waits');
 const c2=await ask(509,'item',61,{memo:['','ملاحظة']});assert.deepEqual([c2.ok,(await row(c1.id)).status],[true,'failed']);await db.query("update public.ar_item_ops set status='cancelled' where id in ($1,$2)",[c1.id,c2.id]);await db.exec('delete from public.ar_stock where item_id=61');
 // one that waits for the pharmacy's data lets the others pass, then has its turn
 const turn=async()=>(await as('anon','','select public.ar_item_op_claim($1) v',[KEY]))[0].v.row;await db.exec("update public.ar_item_ops set status='cancelled' where status in ('pending','failed')");const w1=await ask(510,'cust',110,{max:['','5']}),w2=await ask(511,'cust',102,{max:['','6']});await db.query("update public.ar_item_ops set created_at=now()-interval '10 minutes',updated_at=now() where id=$1",[w1.id]);
 assert.equal((await turn()).id,w2.id);await db.query("update public.ar_item_ops set status='done',done_at=now()-interval '1 hour' where id=$1",[w2.id]);assert.equal((await turn()).id,w1.id,'alone: again and again');await db.query("update public.ar_item_ops set status='cancelled' where id=$1",[w1.id]);
 // a price asked with nothing on the shelf, then a stock came: what he adds does not carry that price with it, and the same price asks him now
 const s1=await ask(55,'item',62,{price:['10','12']});await db.exec("insert into public.ar_stock values (62,'DEMO LATE STOCK',5,0)");const s2=await ask(56,'item',62,{memo:['','ملاحظة']});
 assert.deepEqual([(await row(s1.id)).status,(await row(s1.id)).args,(await row(s2.id)).args],['pending',{who:'item',set:{price:['10','12']}},{who:'item',set:{memo:['','ملاحظة']}}]);assert.equal(await e('item',62,{price:['10','12']}),'price_way');
 const s3=await ask(57,'item',62,{price:['10','12']},'card');assert.deepEqual([(await row(s1.id)).status,(await row(s2.id)).status,(await row(s3.id)).args],['cancelled','cancelled',{who:'item',mode:'card',set:{price:['10','12'],memo:['','ملاحظة']}}]);
 const s4=await ask(58,'item',62,{memo:['ملاحظة','غيرها']});assert.deepEqual((await row(s4.id)).args,{who:'item',mode:'card',set:{price:['10','12'],memo:['','غيرها']}},'his choice goes with the price');
 // a pair has one new card: the copied one is «قديم» from that moment, before the copy of the pharmacy shows it
 const p1=await ask(59,'item',63,{price:['10','14']},'copy');await db.query("update public.ar_item_ops set status='done',done_at=now()+interval '4 minutes' where id=$1",[p1.id]);assert.deepEqual(await now('item',63),{name:'DEMO PAIR قديم',price:'10'});
 await db.exec("insert into public.ar_stock values (63,'DEMO PAIR',1,0),(64,'DEMO WAS',1,0)");assert.equal(await e('item',63,{price:['10','14']},'copy'),'copy_old');assert.equal(await e('item',64,{price:['10','14']},'copy'),'copy_old');assert.equal(await e('item',64,{price:['10','14']},'card'),'');
 // a value that cannot be written is compared as it is; what he saw must be it
 assert.equal(await e('item',61,{price:['99.999','13']}),'changed:price');assert.equal(await e('item',61,{price:['12.345','13']}),'');
 // the name another card is on its way to
 const n1=await ask(61,'cust',110,{name:['عميل القوايم','اسم واحد']});assert.equal(n1.ok,true);assert.equal(await e('cust',102,{name:['عميل تاني','اسم واحد']}),'taken:name');
 // a cost over the price
 assert.equal(await e('item',65,{price:['20','2']}),'cost_over');assert.equal(await e('item',65,{cost:['15','150']}),'cost_over');assert.equal(await e('item',65,{price:['20','10'],cost:['15','8']}),'');
 // a clock gone wrong
 await assert.rejects(()=>sync([],[],new Date(Date.now()+60*60000)),/in the future/);
 await db.exec("update public.ar_item_ops set status='cancelled' where status in ('pending','failed')");

 // ---------- a new name of an item ----------
 await db.exec(`insert into public.ar_names(name_key,english_name,arabic_name,spoken_name) values ('ALPHA 10MG TAB','ALPHA 10MG TAB','الفا 10','الفا عشرة'),('BETA CREAM','BETA CREAM','بيتا كريم',null),('GAMMA 5% SYRUP LONG NAME','GAMMA 5% SYRUP LONG NAME','جاما شراب',null);
  insert into public.ar_shortages(name_key,product_name,is_active,suggested_qty,order_qty) values ('ALPHA 10MG TAB','ALPHA 10MG TAB',true,4,6),('GAMMA 5% SYRUP LONG NAME','GAMMA 5% SYRUP LONG NAME',true,2,null),('BETA CREAM','BETA CREAM',true,1,3);
  insert into public.ar_answers(alias_key,read_text,name_key,decision) values ('الفا','الفا','ALPHA 10MG TAB','yes'),('الفه','الفه','ALPHA 10MG TAB','no'),('الفا','الفا','ALPHA 20 TAB','yes');
  insert into public.ar_orders(name_key,product_name) values ('ALPHA 10MG TAB','ALPHA 10MG TAB');
  insert into public.ar_supplier_aliases values ('S','alfa',1,'ALPHA 10MG TAB'),('S','beta',2,'BETA CREAM');insert into public.ar_supplier_items(item_id,pharmafly_name) values (1,'ALPHA 10MG TAB'),(2,'BETA CREAM');
  insert into public.ar_po_items(item_id,item_name,status) values (1,'ALPHA 10MG TAB','open'),(1,'ALPHA 10MG TAB','received');insert into public.ar_waitlist(item_id,item_name,status) values (1,'ALPHA 10MG TAB','waiting');
  insert into public.ar_customer_regular values (101,1,'ALPHA 10MG TAB');insert into public.ar_photo_wanted values (1,'ALPHA 10MG TAB');`);
 const t1=(m)=>new Date(Date.now()+m*60000);
 const r1=await sync([I(1,{name:'ALPHA 20 TAB',price:'61',units:'2',lab:'1',cat:'3'}),I(3,{name:'GAMMA SYRUP',price:'30',units:'1'})],[],t1(4));assert.equal(r1.renamed,2);
 const names=async()=>(await db.query('select name_key k,arabic_name a,spoken_name s from public.ar_names order by 1')).rows.map((x)=>[x.k,x.a,x.s]);
 assert.deepEqual(await names(),[['ALPHA 20 TAB','الفا 10','الفا عشرة'],['BETA CREAM','بيتا كريم',null],['GAMMA SYRUP','جاما شراب',null]],'the Arabic name goes with it, the one cut at 25 letters too');
 const sh=async()=>(await db.query('select name_key k,is_active a,suggested_qty::float s,order_qty::float o from public.ar_shortages order by 1')).rows.map((x)=>[x.k,x.a,x.s,x.o]);
 assert.deepEqual(await sh(),[['ALPHA 20 TAB',true,4,6],['BETA CREAM',true,1,3],['GAMMA SYRUP',true,2,null]],'nothing leaves the shortages, and his quantity stays');
 assert.deepEqual((await db.query('select alias_key a,name_key k,decision d from public.ar_answers order by 1,2')).rows.map((x)=>[x.a,x.k,x.d]),[['الفا','ALPHA 20 TAB','yes'],['الفه','ALPHA 20 TAB','no']]);
 for(const [q,want] of [['select product_name v from public.ar_orders',['ALPHA 20 TAB']],['select pharmafly_name v from public.ar_supplier_aliases order by item_id',['ALPHA 20 TAB','BETA CREAM']],['select pharmafly_name v from public.ar_supplier_items order by item_id',['ALPHA 20 TAB','BETA CREAM']],
  ['select item_name v from public.ar_po_items order by id',['ALPHA 20 TAB','ALPHA 10MG TAB']],['select item_name v from public.ar_waitlist',['ALPHA 20 TAB']],['select name v from public.ar_customer_regular',['ALPHA 20 TAB']],['select name v from public.ar_photo_wanted',['ALPHA 20 TAB']]])
  assert.deepEqual((await db.query(q)).rows.map((x)=>x.v),want,q);
 // a new card at the new price took the name, the old one is marked: the shortage and the Arabic name stay with the name, and the old card knows its Arabic too
 await sync([I(2,{name:'BETA CREAM قديم',price:'20',units:'1'}),I(4,{name:'BETA CREAM',price:'25',units:'1'})],[],t1(5));
 assert.deepEqual((await names()).filter((x)=>x[0].startsWith('BETA')),[['BETA CREAM','بيتا كريم',null],['BETA CREAM قديم','بيتا كريم',null]]);assert.deepEqual((await sh()).filter((x)=>x[0].startsWith('BETA')),[['BETA CREAM',true,1,3]]);
 // the new name was in the shortages already
 await db.exec("insert into public.ar_shortages(name_key,product_name,is_active) values ('ALPHA 30 TAB','ALPHA 30 TAB',false)");await sync([I(1,{name:'ALPHA 30 TAB',units:'2'})],[],t1(6));
 assert.deepEqual((await sh()).filter((x)=>x[0].startsWith('ALPHA')),[['ALPHA 20 TAB',false,4,null],['ALPHA 30 TAB',true,4,6]]);
 // the old name cut at 25 letters is the new one: its shortage and its answers stay where they are
 await sync([I(70,{name:'DELTA DEMO SYRUP 100 ML X EXTRA'})],[],t1(6.2));await db.exec("insert into public.ar_shortages(name_key,product_name,is_active,order_qty) values ('DELTA DEMO SYRUP 100 ML X','DELTA DEMO SYRUP 100 ML X',true,7);insert into public.ar_answers(alias_key,name_key,decision) values ('دلتا','DELTA DEMO SYRUP 100 ML X','yes')");
 await sync([I(70,{name:'DELTA DEMO SYRUP 100 ML X'})],[],t1(6.4));assert.deepEqual((await sh()).filter((x)=>x[0].startsWith('DELTA')),[['DELTA DEMO SYRUP 100 ML X',true,null,7]]);assert.equal((await db.query("select count(*)::int n from public.ar_answers where name_key like 'DELTA%'")).rows[0].n,1);
 // gone from PharmaFly
 assert.equal((await sync([],[{w:'item',i:4}],t1(7))).gone,1);assert.equal(await now('item',4),null);
 await assert.rejects(()=>as('authenticated',OWNER,"select public.ar_item_name_moved(1,'A','B')"),/permission denied/);
 console.log('PASS: editing cards (the owner only, what each field holds, price and units of what is on the shelf, one operation a card, a renamed item keeps its Arabic, its shortage and its matches)');
 await db.close();
})().catch((e)=>{console.error(e);process.exit(1)});
