// The free server is used as little as possible (owner 2026-12-31): after the first time a list is never read whole again, only its changed rows; and the open page asks ONE question a minute.
// Made-up items only: the repository is public.
const {run,assert}=require('./harness.cjs');
const D=(m)=>new Date(Date.UTC(2026,5,1,10,m)).toISOString();
const seed=(page,extra)=>page.evaluate(([t,extra])=>{
 const T={};
 T.ar_store_items=[{id:101,name:'BRUFEN 400MG 30TAB',arabic_name:'بروفين ٤٠٠ مجم',price:52,updated_at:t[0]},{id:201,name:'FLAGYL 125MG SYP',arabic_name:null,price:30,updated_at:t[1]},{id:301,name:'ZETA 10MG 10TAB',arabic_name:null,price:20,updated_at:t[2]}];
 T.ar_item_buys=[{item_id:201,supplier:'AMG',last_date:'2026-05-09',discount_pct:21,bonus:0,updated_at:t[1]}];
 T.ar_store_generic=[{item_id:101,gkey:'g1',confident:true,ingredients:'ibuprofen 400mg',form:'tab',updated_at:t[1]}];
 T.ar_stock=[101,201,301].map((id,i)=>({item_id:id,name:T.ar_store_items[i].name,arabic_name:T.ar_store_items[i].arabic_name,price:T.ar_store_items[i].price,packs:i+1,units:0,parts:1,exp_near:null,other:[],data_at:'2026-06-01 10:00:00',updated_at:t[i]}));
 localStorage.setItem('__fakeTables',JSON.stringify(T));localStorage.setItem('__fakeStamps','1');for(const k in extra||{})localStorage.setItem(k,extra[k]);
},[[D(0),D(1),D(40)],extra]);
const ready=(page)=>page.waitForFunction(()=>/\d/.test(document.getElementById('shStats')?.textContent||''));
const later=(page,min)=>page.evaluate((m)=>{if(!window.__realNow)window.__realNow=Date.now.bind(Date);window.__skew=(window.__skew||0)+m*60000;Date.now=()=>window.__realNow()+window.__skew},min);
const search=async(page,q)=>{await page.fill('#hsQ',q);await page.waitForFunction(()=>document.querySelectorAll('#hsItems .hs-item').length>0||/مفيش/.test(document.getElementById('hsStatus')?.textContent||''))};
// what was asked of a list since the last look: 'whole' (its columns alone), 'changed' (with the date), 'date' (the newest date only), 'count', 'ids'
const asks=(page,t)=>page.evaluate((t)=>{const a=(window.__asks||[]).filter(x=>x.table===t).map(x=>x.head?'count':x.cols==='updated_at'?'date':/,updated_at$/.test(x.cols)?'changed':/^(item_)?id$/.test(x.cols)?'ids':'whole');window.__asks=(window.__asks||[]).filter(x=>x.table!==t);return a},t);
const settle=(page)=>page.waitForTimeout(500);
const shows=async(page,q,want)=>{await page.fill('#hsQ',q);await page.waitForFunction((w)=>JSON.stringify([...document.querySelectorAll('#hsItems .hs-item strong')].map(e=>e.textContent.trim()))===w,JSON.stringify(want),{timeout:6000})};

run('lists: read whole once, then only what changed: a new item, a new price and a name fixed elsewhere all arrive, also after a reload',async({page})=>{
 await seed(page);await page.reload();await ready(page);
 await search(page,'BRUFEN');await settle(page);
 assert.deepEqual(await asks(page,'ar_store_items'),['date','whole']);assert.deepEqual(await asks(page,'ar_item_buys'),['date','whole']);
 // on the server: a name changed, an item added
 await page.evaluate((t)=>{const S=window.__tables.ar_store_items;Object.assign(S.find(x=>x.id===101),{arabic_name:'بروفين اقراص',updated_at:t});S.push({id:55,name:'ALFA 5MG 20TAB',arabic_name:'ألفا',price:9,updated_at:t})},D(90));
 await later(page,35);await search(page,'ALFA ');
 await page.waitForFunction(()=>/ألفا/.test(document.getElementById('hsItems').textContent));await settle(page);
 assert.deepEqual(await asks(page,'ar_store_items'),['changed'],'only the changed rows');
 await shows(page,'BRUFEN',['بروفين اقراص']);
 assert.deepEqual(await page.evaluate(async()=>{const c=await window.AskerCache.get('hs-catalog-v1');return c.rows.map(r=>r.id).join()+'|'+Object.keys(c.rows[0]).join()}),'55,101,201,301|id,name,arabic_name,price','kept in order, without the date');
 // nothing changed: one small question, nothing kept again
 const at=await page.evaluate(async()=>(await window.AskerCache.get('hs-catalog-v1')).at);
 await later(page,35);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await settle(page);
 assert.deepEqual(await asks(page,'ar_store_items'),['changed']);assert.equal(await page.evaluate(async()=>(await window.AskerCache.get('hs-catalog-v1')).at),at);
 // a week later the whole list is read once more
 await later(page,8*24*60);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await settle(page);
 assert.deepEqual(await asks(page,'ar_store_items'),['date','whole']);
},{home:true});

run('lists: the kept copy of an earlier opening is brought up to date with the changed rows only; an ended login or a cut line never empties it',async({page})=>{
 await seed(page);await page.reload();await ready(page);await search(page,'BRUFEN');await settle(page);
 // the copy is an hour old when the page opens again
 await page.evaluate(async()=>{const c=await window.AskerCache.get('hs-catalog-v1');c.at-=3600e3;await window.AskerCache.set('hs-catalog-v1',c);const T=JSON.parse(localStorage.getItem('__fakeTables'));Object.assign(T.ar_store_items[1],{price:44,updated_at:'2026-06-01T12:00:00.000Z'});localStorage.setItem('__fakeTables',JSON.stringify(T))});
 await page.reload();await ready(page);await search(page,'FLAGYL');await settle(page);
 assert.deepEqual(await asks(page,'ar_store_items'),['changed']);
 assert.equal(await page.evaluate(async()=>(await window.AskerCache.get('hs-catalog-v1')).rows.find(r=>r.id===201).price),44);
 // the login ended: the server answers no rows
 await page.evaluate(()=>{window.__keep=window.__tables.ar_store_items;window.__tables.ar_store_items=[]});
 await later(page,35);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await settle(page);
 assert.deepEqual(await asks(page,'ar_store_items'),['changed'],'not read whole over an empty answer');
 await shows(page,'BRUFEN',['بروفين ٤٠٠ مجم']);   // what we hold stays
 // the line is down
 await page.evaluate(()=>{window.__tables.ar_store_items=window.__keep;localStorage.setItem('__fakeFail','ar_store_items')});
 await later(page,6);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await settle(page);
 assert.deepEqual(await asks(page,'ar_store_items'),['changed'],'a bad line does not start a whole reading');
 await page.evaluate(()=>localStorage.removeItem('__fakeFail'));
},{home:true});

run('the stock: the changed quantities only, and an item that ended leaves; the kept copy alone is never shown',async({page})=>{
 await seed(page);await page.reload();await ready(page);
 const rows=()=>page.evaluate(async()=>(await window.AskerStock.ensure()).map(r=>r.item_id+':'+r.packs).join());
 assert.equal(await rows(),'101:1,201:2,301:3');await settle(page);
 assert.deepEqual(await asks(page,'ar_stock'),['date','whole']);
 // sold one, one item ended, one came in
 await page.evaluate((t)=>{let S=window.__tables.ar_stock;Object.assign(S.find(x=>x.item_id===301),{packs:2,updated_at:t});S=window.__tables.ar_stock=S.filter(x=>x.item_id!==201);S.push({item_id:150,name:'ALFA 5MG',arabic_name:null,price:9,packs:7,units:0,parts:1,exp_near:null,other:[],data_at:'2026-06-01 12:00:00',updated_at:t})},D(90));
 await later(page,11);assert.equal(await rows(),'101:1,150:7,301:2');
 assert.deepEqual(await asks(page,'ar_stock'),['changed','count','ids']);
 // the newest row itself ended and nothing else changed
 await page.evaluate(()=>{window.__tables.ar_stock=window.__tables.ar_stock.filter(x=>x.item_id===101)});
 await later(page,11);assert.equal(await rows(),'101:1');
 assert.deepEqual(await asks(page,'ar_stock'),['changed','date','changed','count','ids']);
 // nothing changed: no ids
 await later(page,11);assert.equal(await rows(),'101:1');
 assert.deepEqual((await asks(page,'ar_stock')).slice(-1),['count']);
 // opened again: the quantities on the screen come after the server's answer
 await page.evaluate(()=>{const T=JSON.parse(localStorage.getItem('__fakeTables'));T.ar_stock=[{...T.ar_stock[0],packs:9,updated_at:'2026-06-01T13:00:00.000Z'}];localStorage.setItem('__fakeTables',JSON.stringify(T))});
 await page.reload();await ready(page);assert.equal(await rows(),'101:9');
},{home:true});

run('the Arabic names and the cancelled lists: whole once, then the changes; a name taken off leaves; the long list only when its date moved',async({page})=>{
 await seed(page);await page.evaluate((t)=>{const T=JSON.parse(localStorage.getItem('__fakeTables'));
  T.ar_names=[{name_key:'BRUFEN 400MG 30TAB',english_name:'BRUFEN 400MG 30TAB',arabic_name:'بروفين',status:'approved',updated_at:t},{name_key:'FLAGYL 125MG SYP',english_name:'FLAGYL 125MG SYP',arabic_name:'فلاجيل',status:'approved',updated_at:t}];
  T.ar_item_cancel_sets=[{kind:'word',ids:'201:20260101',updated_at:t},{kind:'idle',ids:'',updated_at:t},{kind:'dup',ids:'',updated_at:t}];localStorage.setItem('__fakeTables',JSON.stringify(T))},D(5));
 await page.reload();await ready(page);await search(page,'BRUFEN');await settle(page);
 assert.deepEqual(await asks(page,'ar_names'),['changed'],'the whole reading brings the dates: one question');
 const kept=()=>page.evaluate(async()=>(await window.AskerCache.get('ar-names-v1')).rows.map(r=>r.arabic_name).join());assert.equal(await kept(),'بروفين,فلاجيل');
 const cols=()=>page.evaluate(()=>{const a=(window.__asks||[]).filter(x=>x.table==='ar_item_cancel_sets').map(x=>x.cols);window.__asks=(window.__asks||[]).filter(x=>x.table!=='ar_item_cancel_sets');return a});await cols();
 // meanwhile a name was fixed, one was taken off; the lists are the same
 await page.evaluate(()=>{const T=JSON.parse(localStorage.getItem('__fakeTables'));T.ar_names=[{...T.ar_names[0],arabic_name:'بروفين جديد',updated_at:'2026-06-01T12:00:00.000Z'}];localStorage.setItem('__fakeTables',JSON.stringify(T))});
 await page.reload();await ready(page);await search(page,'BRUFEN');await settle(page);
 assert.deepEqual(await asks(page,'ar_names'),['changed','count','whole']);assert.equal(await kept(),'بروفين جديد');
 assert.deepEqual(await cols(),['kind,updated_at']);
 // one list changed
 await page.evaluate(()=>{const T=JSON.parse(localStorage.getItem('__fakeTables'));Object.assign(T.ar_item_cancel_sets[0],{ids:'101:20260101',updated_at:'2026-06-02T12:00:00.000Z'});localStorage.setItem('__fakeTables',JSON.stringify(T))});
 await page.reload();await ready(page);await search(page,'BRUFEN');await settle(page);
 assert.deepEqual(await cols(),['kind,updated_at','kind,ids,updated_at']);
 assert.equal(await page.evaluate(async()=>(await window.AskerCache.get('hs-cancel-v1')).rows.find(r=>r.kind==='word').ids),'101:20260101');
},{home:true});

run('the look of every minute: one question; «الوارد» read again only when it changed; the notes and the age of the data come with it',async({page})=>{
 await seed(page,{__fakePulse:'1'});await page.reload();await ready(page);await page.waitForFunction(()=>window.__pulses>0);await page.waitForTimeout(1500);
 const minute=async()=>{await page.evaluate(()=>{window.__asks=[];window.__pulses=0});await page.evaluate(()=>window.AskerNotify.tick());await page.waitForTimeout(300);return page.evaluate(()=>({p:window.__pulses,t:[...new Set(window.__asks.map(x=>x.table))]}))};
 await minute();   // the first one after opening reads «الوارد» once more
 assert.deepEqual(await minute(),{p:1,t:[]},'one question and nothing else');
 // a message arrives, a document, a robot question, a note; and he is in the pharmacy
 await page.evaluate(()=>{const now=new Date().toISOString();window.__tables.ar_inbox=(window.__tables.ar_inbox||[]).concat({id:'n9',received_at:now,sender:'مخزن تجربة',supplier:'مخزن تجربة',kind:'text',status:'new',rows:[],sure:0,review:0});
  window.__tables.ar_documents=[{id:'d1',status:'new'}];window.__tables.ar_robot_reports=[{id:1,job:'sales',status:'open'}];window.__tables.ar_notes=[{id:7,text:'ملاحظة تجربة',place:'pharmacy',status:'open',created_at:now}];window.__tables.ar_presence=[{id:1,at_pharmacy:true,since:now,checked_at:now}]});
 const m=await minute();assert.equal(m.p,1);assert.deepEqual(m.t.sort(),['ar_inbox','ar_robot_reports'],'the list that changed, and the new question of the robot for its box');
 assert.match(await page.textContent('#inboxList'),/مخزن تجربة/);assert.match(await page.textContent('#ntList'),/ملاحظة تجربة/);assert.match(await page.textContent('#ntPresence'),/انت في الصيدلية/);
 const c=await page.evaluate(()=>window.AskerNotify.counts());assert.deepEqual([c.docs,c.robot,c.robotbuy],[1,1,0]);
 assert.deepEqual(await minute(),{p:1,t:[]});
 // his own tick on a note is not undone by an answer that was asked before it
 await page.click('#ntList [data-nt-done="7"]');await page.waitForFunction(()=>!document.querySelector('#ntList .nt-row'));
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('asker-pulse',{detail:{asked:Date.now()-5000,notes:[{id:7,text:'x',place:'any',status:'open',created_at:new Date().toISOString()}]}})));
 assert.equal(await page.$$eval('#ntList .nt-row',r=>r.length),0);
 // the line is down: nothing else is asked over it and the numbers stay
 await page.evaluate(()=>localStorage.setItem('__fakePulse','down'));
 assert.deepEqual(await minute(),{p:1,t:[]});assert.equal((await page.evaluate(()=>window.AskerNotify.counts())).docs,1);
},{home:true});

run('the look of every minute: before the server has it, everything is asked the old way, and the new question is asked once only',async({page})=>{
 await seed(page);await page.reload();await ready(page);await page.waitForTimeout(1500);
 await page.evaluate(()=>{window.__asks=[];window.__tables.ar_documents=[{id:'d1',status:'new'}]});await page.evaluate(()=>window.AskerNotify.tick());
 const r=await page.evaluate(()=>({p:window.__pulses,t:[...new Set(window.__asks.map(x=>x.table))]}));
 assert.equal(r.p,1);for(const t of ['ar_inbox','ar_documents','ar_robot_reports','ar_pay_orders'])assert.ok(r.t.includes(t),t);
 assert.equal((await page.evaluate(()=>window.AskerNotify.counts())).docs,1);
},{home:true});

run('the ready files of the laptop: downloaded again only when the server has another copy, also after the page is opened again; an unknown one is downloaded plainly',async({page})=>{
 await seed(page,{__fakePulse:'1'});await page.reload();await ready(page);
 const put=(n,v)=>page.evaluate(([n,v])=>{window.__storage[n]=JSON.stringify({v});window.__fakeFiles={...(window.__fakeFiles||{}),[n]:'t'+v}},[n,v]);
 const get=(n)=>page.evaluate(async(n)=>{const {data,error}=await window.AskerApp.client.storage.from('asker-private').download(n);return error?null:JSON.parse(await data.text()).v},n);
 const downs=(n)=>page.evaluate((n)=>{const k=(window.__downs||[]).filter(x=>x===n).length;window.__downs=(window.__downs||[]).filter(x=>x!==n);return k},n);
 const look=()=>page.evaluate(()=>window.AskerNotify.tick());
 await put('day/x.json',1);await look();
 assert.equal(await get('day/x.json'),1);assert.equal(await get('day/x.json'),1);assert.equal(await downs('day/x.json'),1);
 await put('day/x.json',2);await look();assert.equal(await get('day/x.json'),2);assert.equal(await get('day/x.json'),2);assert.equal(await downs('day/x.json'),1);
 // the file server still gives the copy before at the plain address: the new one is what is shown and kept
 await page.evaluate(()=>{window.__staleFiles={'day/x.json':JSON.stringify({v:2})}});await put('day/x.json',3);await look();
 assert.equal(await get('day/x.json'),3);assert.equal(await get('day/x.json'),3);assert.equal(await downs('day/x.json'),1);
 await page.evaluate(()=>{window.__staleFiles=null});await put('day/x.json',2);await look();assert.equal(await get('day/x.json'),2);await downs('day/x.json');
 // the minute's look is old (the line was down): the file is downloaded, never an old copy shown as today's
 await later(page,3);assert.equal(await get('day/x.json'),2);assert.equal(await downs('day/x.json'),1);
 // a file the look does not name, and a file that is not there
 await page.evaluate(()=>{window.__storage['robot/y.json']='{"v":5}'});await look();assert.equal(await get('robot/y.json'),5);assert.equal(await get('robot/y.json'),5);assert.equal(await downs('robot/y.json'),2);
 assert.equal(await get('day/none.json'),null);
 // opened again
 await page.waitForTimeout(300);await page.reload();await ready(page);await put('day/x.json',2);await look();
 assert.equal(await get('day/x.json'),2);assert.equal(await downs('day/x.json'),0,'the kept copy is the same one');
 // «خروج» forgets them
 await page.evaluate(()=>window.AskerCache.clear());assert.equal(await get('day/x.json'),2);assert.equal(await downs('day/x.json'),1);
},{home:true});

run('«المدفوعات» while the robot types one: only the orders are read again; everything once it ended',async({page})=>{
 await seed(page,{__fakePulse:'1'});await page.evaluate(()=>{const T=JSON.parse(localStorage.getItem('__fakeTables')),at=new Date().toISOString();
  T.ar_cash_accounts=[{id:1,name:'خزنة تجربة',balance:500}];T.ar_vendors=[{id:9,name:'شركة تجربة',short:null,balance:100,active:true}];T.ar_cash_cats=[];T.ar_cash_moves=[];
  T.ar_pay_orders=[{id:1,kind:'vendor',vendor_id:9,cat_id:null,account_id:1,account_name:'خزنة تجربة',who:'شركة تجربة',amount:10,memo:null,status:'approved',created_at:at,approved_at:at,updated_at:at,closed_at:null,move_id:null,move:null,robot:'running',robot_at:at}];localStorage.setItem('__fakeTables',JSON.stringify(T))});
 await page.reload();await ready(page);await page.click('[data-group="accounts"]');await page.click('[data-tab="pay"]');
 const reads=()=>page.evaluate(()=>{const a=(window.__asks||[]).map(x=>x.table).filter(t=>/^ar_(pay_orders|cash_|vendors)/.test(t));window.__asks=[];return a});
 await page.waitForFunction(()=>(window.__asks||[]).some(x=>x.table==='ar_cash_moves'));await page.waitForTimeout(500);await reads();
 await page.waitForFunction(()=>(window.__asks||[]).some(x=>x.table==='ar_pay_orders'),null,{timeout:9000});await page.waitForTimeout(200);
 assert.deepEqual([...new Set(await reads())],['ar_pay_orders']);
 await page.evaluate(()=>{Object.assign(window.__tables.ar_pay_orders[0],{status:'done',closed_at:new Date().toISOString()})});
 await page.waitForFunction(()=>(window.__asks||[]).some(x=>x.table==='ar_cash_moves'),null,{timeout:9000});
 await page.waitForTimeout(300);await reads();await page.waitForTimeout(6500);assert.deepEqual(await reads(),[],'nothing moves any more: not asked again');
},{home:true});
