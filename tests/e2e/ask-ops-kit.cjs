// The confirmation cards of «اسأل السيستم» (owner 2026-12-30: «ابنيها» … «انا عاوز كل العمليات»): the answer brings a proposal (ids and numbers only), the page reads the
// names, balances and stock itself and shows a card; NOTHING is written before «نفّذ», once per card, the same way the operation's own screen writes it. The fake function
// answers here: no brain and no server are ever called. Made-up data only: the repository is public.
const {run,assert}=require('./harness.cjs');
const ym=(m)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+m);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`};
const SOON=ym(3),LATER=ym(14);
const my=(x)=>x.slice(5)+'/'+x.slice(0,4);
const T0='2026-11-12 22:00:00';
const STOCK=[
 {item_id:1060,name:'ITEM ONE 14TAB',arabic_name:'صنف تجربة',price:210,packs:4,units:1,parts:2,exp_near:SOON+'-28',other:[],data_at:T0},
 {item_id:7,name:'NO DATE ITEM',arabic_name:'صنف من غير تاريخ',price:5,packs:4,units:0,parts:1,exp_near:null,other:[],data_at:T0}];
const COUNT={generated_at:new Date().toISOString(),data_at:'2026-11-21T13:19:17',store:1,sections:[],items:[{i:1060,n:'ITEM ONE 14TAB',s:1,p:2,v:210,b:[{x:SOON,k:1,u:1},{x:LATER,k:3,u:0}]},{i:7,n:'NO DATE ITEM',s:1,p:1,v:5,b:[{x:null,k:4,u:0}]}]};
const CUSTOMERS=[{id:101,name:'عميل تجربة أ',credit_limit:1000,balance:800},{id:102,name:'عميل تجربة ب',credit_limit:0,balance:-50}];
const BOXES=[{id:1,name:'درج الكاشير',balance:900},{id:4,name:'احتياطى',balance:5000}];
const VENDORS=[{id:31,name:'مورد تجربة',short:'مورد',balance:2000}];
const seed=(page)=>page.evaluate(([s,c,f,b,v])=>{
 Object.assign(window.__tables,{ar_stock:s,ar_customers:c,ar_cash_accounts:b,ar_vendors:v,ar_cash_cats:[{id:5,name:'كهرباء'}],ar_customer_stops:[],ar_customer_phones:[],ar_customer_moves:[],ar_temp_sales:[],ar_po_items:[],ar_pay_orders:[],ar_transfers:[],ar_count_entries:[],ar_count_apply:[],ar_limit_requests:[],ar_notes:[],ar_bag_moves:[],ar_store_items:[]});
 window.__storage['count/stock.json']=JSON.stringify(f);localStorage.removeItem('asker-ts-queue');
 window.__ask=[];window.__op=null;
 window.__fakeInvokes={'asker-adam':async(body)=>{window.__ask.push(JSON.parse(JSON.stringify(body)));if(body.action==='poll')return {data:{ok:true,status:'done',text:'راجع الكارت ودوس «نفّذ».',op:window.__op},error:null};return {data:{ok:true,text:'',handoff:true,id:5,laptop_ok:true},error:null}}};
 // the server's functions, as they answer (only what these cards call)
 const T=window.__tables,R=window.__fakeRpcs=window.__fakeRpcs||{};
 R.ar_transfer_request=(a)=>{if(T.ar_transfers.length&&!a.p_again)return {ok:false,error:'same_recent'};const id=T.ar_transfers.length+1;T.ar_transfers.push({id,status:'requested',amount:a.p_amount,from_id:a.p_from,to_id:a.p_to});return {ok:true,id}};
 R.ar_transfer_act=(a)=>{T.ar_transfers.find((x)=>x.id===a.p_id).status='cancelled';return {ok:true}};
 R.ar_pay_order_save=(a)=>{const id=T.ar_pay_orders.length+1,now=new Date().toISOString();T.ar_pay_orders.push({id,kind:a.p_kind,account_id:a.p_account,vendor_id:a.p_kind==='vendor'?a.p_party:null,cat_id:a.p_kind==='expense'?a.p_party:null,amount:a.p_amount,status:'approved',approved_at:now,updated_at:now,robot:a.p_robot?'asked':null,robot_at:a.p_robot?now:null});return {ok:true,id}};
 R.ar_pay_order_act=(a)=>{const o=T.ar_pay_orders.find((x)=>x.id===a.p_id);if(!o||o.robot==='running')return {ok:false,error:o?'running':'no_order'};o.status='cancelled';return {ok:true,id:o.id,status:o.status}};
 R.ar_count_apply_request=(a)=>{for(const e of a.p_ids)T.ar_count_apply.push({entry_id:e,item_id:T.ar_count_entries.find((x)=>x.id===e).item_id,status:'requested'});return {ok:true}};
 R.ar_waitlist_add=()=>({ok:true,id:1});
},[STOCK,CUSTOMERS,COUNT,BOXES,VENDORS]);
const boot=async(page)=>{await seed(page);await page.evaluate(()=>window.AskerApp.showTab('ask'));await page.waitForSelector('#askPanel:not(.hidden)')};
// he asks; the proposal comes back with the answer; the last card
const propose=async(page,op,text)=>{const n=await page.$$eval('#akChat .ak-op',(x)=>x.length);await page.evaluate((o)=>{window.__op=o;document.activeElement&&document.activeElement.blur()},op);await page.waitForSelector('#askPanel:not(.ak-typing)');await page.fill('#akInput',text||'اعمل العملية');await page.click('#akSend');
 await page.waitForFunction((k)=>document.querySelectorAll('#akChat .ak-op').length===k+1,n,{timeout:20000});const id=await page.$$eval('#akChat .ak-op',(x)=>x[x.length-1].dataset.op);const c=`#akChat .ak-op[data-op="${id}"]`;
 await page.waitForFunction((s)=>!/بيجيب البيانات/.test(document.querySelector(s).textContent),c,{timeout:20000});return c};
const says=(page,c)=>page.$eval(c,(x)=>{const w=document.createTreeWalker(x,NodeFilter.SHOW_TEXT),a=[];let n;while((n=w.nextNode()))a.push(n.nodeValue);return a.join(' ').replace(/\s+/g,' ').trim()});
const writes=(page)=>page.evaluate(()=>window.__fakeWrites.filter((w)=>w.table?!/seen|usage|log|push/.test(w.table):/request|save|add|act/.test(w.rpc)).map((w)=>w.table||w.rpc));
const rowsOf=(page,t)=>page.evaluate((x)=>JSON.parse(JSON.stringify(window.__tables[x]||[])),t);
const off=(page,c)=>page.$eval(c+' [data-op-go]',(b)=>b.disabled);
const go=async(page,c)=>{await page.click(c+' [data-op-go]');await page.waitForSelector(c+' .ak-res')};
const shot=async(page,name)=>{if(process.env.SHOT_DIR)await page.screenshot({path:process.env.SHOT_DIR+'/'+name+'.png'})};
const fits=(page)=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth);
// the answer of the next call of this function is lost: before = it never arrived, after = it was done and only its answer was lost
const lose=(page,name,when)=>page.evaluate(([n,w])=>{const c=window.AskerApp.client,o=c.__rpc||(c.__rpc=c.rpc);let once=true;c.rpc=async(f,a)=>{if(f!==n||!once)return o(f,a);once=false;if(w==='after')await o(f,a);return {data:null,error:{message:'TypeError: Failed to fetch',code:''}}}},[name,when]);
const wait=(page,c,re)=>page.waitForFunction(([s,r])=>new RegExp(r).test(document.querySelector(s).textContent.replace(/\s+/g,' ')),[c,re.source],{timeout:15000});

const robotOps=require('./robot-ops-fake.cjs');
module.exports={robotOps,run,assert,ym,SOON,my,T0,STOCK,COUNT,CUSTOMERS,BOXES,VENDORS,seed,boot,propose,says,writes,rowsOf,off,go,shot,fits,lose,wait,LATER};
