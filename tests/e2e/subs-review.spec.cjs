// «🔁 مراجعة البدائل» (owner only, 2026-12-15, ar/subs-review.js): the substitute groups the system is not sure of, one at a time. The note under the search («فيه N مجموعة …»), the panel,
// the queue (a suggested member + one in stock + one with no stock; the biggest sales of the ones with no stock first), ✓ صح / ✕ مش نفس الصنف / ✓ كلهم صح / بعدين, the exact writes
// (one update or delete on ar_store_generic by item_id, nothing else), the copy ar/home.js holds following at once, an error shown and never silent, and the computer's wide face.
// SUBS_SHOTS=<folder> saves a screenshot of each width there. Made-up items only.
const {run,assert}=require('./harness.cjs');
const path=require('node:path');
const shot=async(page,name)=>{if(process.env.SUBS_SHOTS)await page.screenshot({path:path.join(process.env.SUBS_SHOTS,name+'.png')})};
const ready=(page)=>page.waitForFunction(()=>window.__tables&&/\d/.test(document.getElementById('shStats')?.textContent||''));
const seed=(page)=>page.evaluate(()=>{
 const mk=(id,name,ar)=>({id,name,arabic_name:ar||null,price:10,status:'available',is_listed:true,hidden:false});
 const T={};
 T.ar_store_items=[mk(1,'ALPHADOL 10MG 20TAB','ألفادول ١٠ مجم'),mk(2,'ALPHACOL 10MG 20TAB'),mk(3,'ALPHAZIN 10MG 20TAB'),mk(7,'ALPHAMOL 10MG 10TAB'),
  mk(4,'BETASYRUP 5MG/5ML 100ML','بيتاسيروب ٥ مجم'),mk(5,'BETACOL SYRUP 100ML'),mk(6,'BETAFLU SYRUP 60ML','بيتافلو شراب'),mk(8,'GAMMAGEL 1% 30G'),mk(9,'GAMMACARE GEL 30G')];
 const st=(item_id,name,packs,units)=>({item_id,name,arabic_name:null,price:10,packs,units:units||0,parts:1,exp_near:null,other:null,data_at:'2026-11-28 10:45:00'});
 T.ar_stock=[st(2,'ALPHACOL 10MG 20TAB',5),st(3,'ALPHAZIN 10MG 20TAB',0,2),st(7,'ALPHAMOL 10MG 10TAB',1),st(5,'BETACOL SYRUP 100ML',3),st(9,'GAMMACARE GEL 30G',4)];
 const g=(item_id,ing,form,confident)=>({item_id,gkey:form+'|'+ing,confident,ingredients:ing,form});
 T.ar_store_generic=[
  g(1,'alphadol 10mg','tab',true),g(2,'alphadol 10mg','tab',true),g(3,'alphadol 10mg','tab',false),g(7,'alphadol 10mg','tab',false),   // A: no stock 1; in stock 2, 3, 7; suggested 3, 7
  g(4,'betasyrup 5mg/5ml','syrup',false),g(5,'betasyrup 5mg/5ml','syrup',true),g(6,'betasyrup 5mg/5ml','syrup',false),                 // B: no stock 4, 6 (both suggested); in stock 5
  g(8,'gammagel 1%','gel',false),g(9,'gammagel 1%','gel',true)];                                                                      // C: no stock 8 (suggested); in stock 9
 // the sales (packs sold, packs returned, value, invoices) by month: B sells most, A a little (a month 14 months back is out of the window), C nothing
 const key=(back)=>{const n=new Date(),d=new Date(n.getFullYear(),n.getMonth()-back,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
 T.ar_item_sales_monthly=[{item_id:1,months:{[key(1)]:[12,0,1,1],[key(14)]:[500,0,1,1]},updated_at:new Date().toISOString()},
  {item_id:4,months:{[key(0)]:[30,0,1,1]},updated_at:new Date().toISOString()},{item_id:6,months:{[key(2)]:[8,3,1,1]},updated_at:new Date().toISOString()}];
 localStorage.setItem('__fakeTables',JSON.stringify(T));
});
// records what the page asks of the table's writes: the call (update / delete), its payload, its filter and what it asks back
const record=(page)=>page.evaluate(()=>{window.__gw=[];const c=window.AskerApp.client,f=c.from.bind(c);
 c.from=(t)=>{const b=f(t);if(t!=='ar_store_generic')return b;const rec={};
  for(const m of ['update','delete']){const o=b[m].bind(b);b[m]=(...a)=>{rec.op=m;if(a.length)rec.payload=a[0];return o(...a)}}
  for(const m of ['eq','in']){const o=b[m].bind(b);b[m]=(...a)=>{rec.filter=[m,...a];return o(...a)}}
  const s=b.select.bind(b);b.select=(...a)=>{if(rec.op)rec.select=a[0];return s(...a)};
  const th=b.then.bind(b);b.then=(...a)=>{if(rec.op&&!rec.done){rec.done=true;window.__gw.push(rec)}return th(...a)};
  return b}});
const calls=(page)=>page.evaluate(()=>window.__gw.map(w=>({op:w.op,filter:w.filter,select:w.select,confident:w.payload?w.payload.confident:null,stamped:/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test((w.payload||{}).updated_at||'')||w.op==='delete'})));
const writes=(page)=>page.evaluate(()=>window.__fakeWrites.filter(w=>w.table==='ar_store_generic'));
const txt=(page,sel)=>page.evaluate((s)=>(document.querySelector(s)?.textContent||'').replace(/\s+/g,' ').trim(),sel);
const card=(page)=>page.evaluate(()=>({pos:document.querySelector('.sr-pos')?.textContent.trim(),why:document.querySelector('.sr-why')?.textContent.replace(/\s+/g,' ').trim(),
 prog:[...document.querySelectorAll('.sr-prog span')].map(s=>s.textContent.trim()),
 members:[...document.querySelectorAll('.sr-m')].map(m=>({id:m.dataset.id,name:m.querySelector('.sr-nm').textContent.trim(),tags:[...m.querySelectorAll('.tag')].map(t=>t.textContent.trim()),btns:[...m.querySelectorAll('button[data-sr]')].map(b=>b.dataset.sr)}))}));
const pressed=(page,sel)=>page.click(sel);
const openPanel=async(page)=>{await page.evaluate(()=>window.AskerApp.showTab('subsreview'));await page.waitForSelector('#subsReviewPanel:not(.hidden) .sr-group, #subsReviewPanel:not(.hidden) .status',{timeout:20000})};
const ISO=/^\d{4}-\d\d-\d\dT/;
const CARD_B={pos:'مجموعة 1 من 3',why:'السيستم شايفهم نفس المادة والتركيز والشكل: betasyrup 5mg/5ml · شراب',prog:['فاضل 3 مجموعة']};

run('substitutes review: the note, the queue by sales, ✓ ✕ «كلهم صح» «بعدين», the exact writes, the copy held follows, the empty queue',async({page})=>{
 await seed(page);await page.reload();await ready(page);
 // the note under the search: owner only, the number of groups that need him (3 here), and nothing for a staff member
 assert.equal(await page.isHidden('#hsSubsRev'),true,'nothing typed yet: the note belongs under the search results');
 await page.fill('#hsQ','ALPHA');
 await page.waitForFunction(()=>!document.getElementById('hsSubsRev').classList.contains('hidden'));
 assert.equal(await txt(page,'#hsSubsRev'),'🔁 فيه 3 مجموعة بدائل محتاجة مراجعتك · راجعها');
 await page.evaluate(()=>{window.__realStaff=window.AskerStaff.isStaff;window.AskerStaff.isStaff=()=>true;window.AskerHome.draw()});
 await page.waitForFunction(()=>document.getElementById('hsSubsRev').classList.contains('hidden'));
 await page.evaluate(()=>{window.AskerStaff.isStaff=window.__realStaff;window.AskerHome.draw()});
 await page.waitForFunction(()=>!document.getElementById('hsSubsRev').classList.contains('hidden'));
 // a tap opens the panel; it opens on the group whose members with no stock sold most (B: 35 packs, A: 12, C: none)
 await page.setViewportSize({width:412,height:860});
 await page.click('#hsSubsRev');
 await page.waitForSelector('#subsReviewPanel:not(.hidden) .sr-group');
 assert.equal(await page.isHidden('.topsearch'),true,'the search is put away on this page; «‹ رجوع» brings it back');
 assert.equal(await txt(page,'#subsReviewPanel h2'),'🔁 مراجعة البدائل');
 let c=await card(page);
 assert.equal(c.pos,CARD_B.pos);assert.equal(c.why,CARD_B.why);assert.deepEqual(c.prog,CARD_B.prog);
 // the suggested first (by name), then the confirmed; the name is the Arabic one when it has one; the stock mark and the badge on each
 assert.deepEqual(c.members,[
  {id:'4',name:'بيتاسيروب ٥ مجم',tags:['ملوش رصيد','مقترح'],btns:['ok','no']},
  {id:'6',name:'بيتافلو شراب',tags:['ملوش رصيد','مقترح'],btns:['ok','no']},
  {id:'5',name:'BETACOL SYRUP 100ML',tags:['في رصيدك','مؤكد'],btns:[]}]);
 assert.equal(await page.$$eval('.sr-m button[data-im]',b=>b.length),3,'a photo box on every member (a tap opens the item sheet)');
 await shot(page,'subs-review-phone');
 await record(page);
 // ✓ on item 4: one update by item_id, nothing else written; the card stays (6 still waits), 4 is «مؤكد» now
 await pressed(page,'[data-sr="ok"][data-id="4"]');
 await page.waitForFunction(()=>document.querySelector('.sr-m[data-id="4"] .tag.none'));
 assert.deepEqual(await calls(page),[{op:'update',filter:['eq','item_id',4],select:'item_id',confident:true,stamped:true}]);
 assert.deepEqual(await writes(page),[{table:'ar_store_generic',k:'update',v:[4]}]);
 assert.equal(await page.evaluate(()=>window.__tables.ar_store_generic.find(r=>r.item_id===4).confident),true);
 c=await card(page);
 assert.equal(c.pos,CARD_B.pos);assert.deepEqual(c.members.find(m=>m.id==='4'),{id:'4',name:'بيتاسيروب ٥ مجم',tags:['ملوش رصيد','مؤكد'],btns:[]});
 // ✕ on item 6: its line is deleted (not that ingredient); B has no suggested member left and leaves, A is next («مجموعة 2 من 3»)
 await pressed(page,'[data-sr="no"][data-id="6"]');
 await page.waitForFunction(()=>/^مجموعة 2 من 3$/.test(document.querySelector('.sr-pos')?.textContent.trim()));
 assert.deepEqual((await calls(page)).slice(1),[{op:'delete',filter:['eq','item_id',6],select:'item_id',confident:null,stamped:true}]);
 assert.deepEqual((await writes(page)).slice(1),[{table:'ar_store_generic',k:'delete',v:[6]}]);
 assert.equal(await page.evaluate(()=>window.__tables.ar_store_generic.some(r=>r.item_id===6)),false);
 c=await card(page);
 assert.equal(c.why,'السيستم شايفهم نفس المادة والتركيز والشكل: alphadol 10mg · قرص');assert.deepEqual(c.prog,['فاضل 2 مجموعة']);
 assert.deepEqual(c.members.map(m=>m.id),['7','3','1','2'],'the suggested first (7, 3, by name), then the one with no stock (1), then the one in stock (2)');
 // «بعدين» skips A for this visit (nothing saved): C shows; skip it too and only the two skipped ones are left, «راجعها دلوقتي» brings A back
 await pressed(page,'[data-sr="later"]');
 await page.waitForFunction(()=>/^مجموعة 3 من 3$/.test(document.querySelector('.sr-pos')?.textContent.trim()));
 assert.deepEqual((await card(page)).prog,['فاضل 1 مجموعة','أجّلت 1']);
 await pressed(page,'[data-sr="later"]');
 await page.waitForSelector('[data-sr="again"]');
 assert.equal(await txt(page,'#srMain .status'),'باقي 2 مجموعة أجّلتها.');
 assert.equal((await writes(page)).length,2,'skipping wrote nothing');
 await pressed(page,'[data-sr="again"]');
 await page.waitForFunction(()=>/^مجموعة 2 من 3$/.test(document.querySelector('.sr-pos')?.textContent.trim()));
 // «✓ كلهم صح»: every suggested member of the group in ONE update (3 and 7); the group leaves, C is next
 await pressed(page,'[data-sr="all"]');
 await page.waitForFunction(()=>/^مجموعة 3 من 3$/.test(document.querySelector('.sr-pos')?.textContent.trim()));
 assert.deepEqual((await calls(page)).slice(2),[{op:'update',filter:['in','item_id',[3,7]],select:'item_id',confident:true,stamped:true}]);
 assert.deepEqual((await writes(page)).slice(2),[{table:'ar_store_generic',k:'update',v:[3,7]}]);
 assert.equal(await txt(page,'.sr-prog'),'فاضل 1 مجموعة');
 // the last one: ✓ on 8; the queue is empty
 await pressed(page,'[data-sr="ok"][data-id="8"]');
 await page.waitForFunction(()=>/مفيش مجموعات محتاجة مراجعتك دلوقتي\./.test(document.getElementById('srMain').textContent));
 assert.equal((await writes(page)).length,4,'four decisions, four writes');
 assert.deepEqual(await page.evaluate(()=>window.__fakeWrites.filter(w=>w.table!=='ar_store_generic'&&w.table)),[],'nothing else was written');
 assert.deepEqual(await page.evaluate(()=>window.__tables.ar_store_generic.map(r=>[r.item_id,r.confident]).sort((a,b)=>a[0]-b[0])),[[1,true],[2,true],[3,true],[4,true],[5,true],[7,true],[8,true],[9,true]]);
 // the copy ar/home.js holds followed each decision (and the one kept on the phone): item 6 is gone, 4 is sure
 assert.deepEqual(await page.evaluate(()=>{const s=window.AskerHome.subs();return [s.byItem.has('6'),s.byItem.get('4').sure,s.byItem.get('3').sure,s.byItem.size]}),[false,true,true,8]);
 assert.deepEqual(await page.evaluate(async()=>{const c=await window.AskerCache.get('hs-subs-v1');return [c.rows.length,c.rows.some(r=>r.item_id===6),c.rows.every(r=>r.confident)]}),[8,false,true]);
 // «‹ رجوع» returns to the search, and no note any more (nothing needs him)
 await page.click('[data-sr="back"]');
 await page.waitForSelector('#subsReviewPanel.hidden',{state:'attached'});
 assert.equal(await page.isVisible('.topsearch'),true);assert.equal(await page.isVisible('#homePanel'),true);
 await page.fill('#hsQ','ALPHA');await page.waitForFunction(()=>/صنف/.test(document.getElementById('hsStatus').textContent));
 assert.equal(await page.isHidden('#hsSubsRev'),true);
},{home:true});

run('substitutes review: a refusal or an error is said under the card, never silent; the next try works',async({page})=>{
 await seed(page);await page.reload();await ready(page);
 await openPanel(page);
 await page.waitForSelector('.sr-group');
 const stub=(res)=>page.evaluate((r)=>{const c=window.AskerApp.client;if(!window.__origFrom)window.__origFrom=c.from;const f=window.__origFrom.bind(c);
  c.from=(t)=>{if(t!=='ar_store_generic')return f(t);const b={};for(const m of ['update','delete','eq','in','select','order','range','limit'])b[m]=()=>b;b.then=(ok,no)=>Promise.resolve(r).then(ok,no);return b}},res);
 // the database refuses
 await stub({data:null,error:{message:'denied'}});
 await pressed(page,'[data-sr="ok"][data-id="4"]');
 await page.waitForFunction(()=>/ما اتحفظش: denied/.test(document.getElementById('srErr').textContent));
 assert.equal(await page.$eval('#srErr',e=>e.classList.contains('bad')),true);
 assert.equal(await page.$$eval('button[data-sr]:disabled',b=>b.length),0,'the buttons are free again');
 assert.deepEqual((await card(page)).members.find(m=>m.id==='4').tags,['ملوش رصيد','مقترح'],'nothing changed on the card');
 // a policy that answers «no error, no row»
 await stub({data:[],error:null});
 await pressed(page,'[data-sr="no"][data-id="6"]');
 await page.waitForFunction(()=>/مفيش حاجة اتغيّرت/.test(document.getElementById('srErr').textContent));
 assert.equal(await page.evaluate(()=>window.AskerHome.subs().byItem.has('6')),true,'the copy held is not touched either');
 // the line is back to normal: it works, and the error line is empty
 await page.evaluate(()=>{window.AskerApp.client.from=window.__origFrom.bind(window.AskerApp.client)});
 await pressed(page,'[data-sr="ok"][data-id="4"]');
 await page.waitForFunction(()=>document.querySelector('.sr-m[data-id="4"] .tag.none'));
 assert.equal(await txt(page,'#srErr'),'');
 assert.deepEqual(await writes(page),[{table:'ar_store_generic',k:'update',v:[4]}]);
},{home:true});

run('substitutes review: the computer\'s wide face (1366 px): two columns of members, nothing spills sideways',async({page,base})=>{
 await seed(page);
 await page.setViewportSize({width:1366,height:768});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');
 await ready(page);
 await page.waitForSelector('html.desk-in #deskSide .dk-sec');
 await openPanel(page);
 await page.waitForSelector('.sr-group');
 const g=await page.evaluate(()=>{const m=[...document.querySelectorAll('.sr-m')].map(x=>x.getBoundingClientRect()),side=document.getElementById('deskSide').getBoundingClientRect(),p=document.getElementById('subsReviewPanel').getBoundingClientRect();
  return {n:m.length,sameRow:m.length>1&&Math.abs(m[0].top-m[1].top)<2,distinct:m.length>1&&m[0].left!==m[1].left,w:innerWidth,fits:document.documentElement.scrollWidth<=document.documentElement.clientWidth,panelRight:p.right,sideLeft:side.left,panelW:p.width}});
 assert.equal(g.n,3);assert.equal(g.sameRow,true,'the first two members sit side by side');assert.equal(g.distinct,true);
 assert.ok(g.fits,'nothing spills sideways');assert.ok(g.panelRight<=g.sideLeft+1,'the page never goes under the side list');
 await shot(page,'subs-review-desk');
 // a decision works the same on this face
 await record(page);
 await pressed(page,'[data-sr="ok"][data-id="4"]');
 await page.waitForFunction(()=>document.querySelector('.sr-m[data-id="4"] .tag.none'));
 assert.deepEqual(await writes(page),[{table:'ar_store_generic',k:'update',v:[4]}]);
 // opened as a tab of «المخزون» (2026-12-29), not from the note under the search: «‹ رجوع» goes to «المخزون»
 await page.click('[data-sr="back"]');
 await page.waitForSelector('#stockPanel:not(.hidden)');
 assert.equal(await page.isHidden('#subsReviewPanel'),true);
},{home:true});
