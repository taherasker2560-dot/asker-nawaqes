// «حساب معدّي الحد اتحرك» (owner 2026-12-21): the tap on the notification opens that account with its last movement on top (on a fresh page and on
// an open one); «عدّوا الحد» shows the ones that moved today first; several accounts = the tap opens that list. Made-up customers only: the repository is public.
const {run,text,assert}=require('./harness.cjs');
const pad=n=>String(n).padStart(2,'0');
const at=(d,h,m)=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(h)}:${pad(m)}:00`;
const today=new Date(),old=new Date(Date.now()-40*864e5);
const CUSTOMERS=[
 {id:201,name:'سامي التجربة',credit_limit:1000,balance:1400,last_at:at(old,9,0),last_kind:'sale',moves:1},
 {id:202,name:'هدى التجربة',credit_limit:500,balance:900,last_at:at(today,0,1),last_kind:'sale',moves:2},
 {id:203,name:'منى التجربة',credit_limit:1000,balance:100,last_at:at(today,0,1),last_kind:'sale',moves:1},
];
const MOVES=[
 {id:31,customer_id:202,at:at(old,12,0),kind:'payment',total:0,paid:100,balance:780,items:null},
 {id:32,customer_id:202,at:at(today,0,1),kind:'sale',total:120,paid:0,balance:900,items:[{n:'PANADOL EXTRA 24 TAB',p:1,u:0,k:1,s:120,d:0}]},
 {id:33,customer_id:201,at:at(old,9,0),kind:'sale',total:400,paid:0,balance:1400,items:null},
];
const names=(page)=>page.$$eval('#cuRows .cu-row strong',s=>s.map(x=>x.textContent));
run('Over limit: a tap on the notification (the system closed) opens that account, the last movement on top',async({page,base})=>{
 await page.evaluate(([c,m])=>localStorage.setItem('__fakeTables',JSON.stringify({ar_customers:c,ar_customer_moves:m})),[CUSTOMERS,MOVES]);
 await page.goto(base+'asker-nawaqes-arabic.html?tab=customers&view=202');
 await page.waitForSelector('#cuSt:not(.hidden) .cu-last .cu-mv');
 assert.equal(await text(page,'#cuSt .cu-name'),'هدى التجربة كود 202');
 assert.equal(await text(page,'#cuSt .cu-last-tag'),'آخر عملية · النهارده');
 assert.equal(await text(page,'#cuSt .cu-last .cu-k'),'فاتورة بيع 120 ج');
 // nobody else over his limit moved today: no list of others
 assert.equal(await page.$('#cuSt .cu-others'),null);
 // it is in sight without scrolling (a phone 412x915)
 const box=await page.locator('#cuSt .cu-last').boundingBox();
 assert.ok(box.y>0&&box.y+box.height<915-80,'above the bottom bar: '+JSON.stringify(box));
 // the address is cleaned, and the items open in the card too
 assert.doesNotMatch(page.url(),/view=/);
 await page.click('#cuSt .cu-last [data-cu-items="32"]');
 assert.equal((await page.$$('#cuSt .cu-last .cu-items div')).length,1);
},{home:true});
// owner 2026-12-29: «بيظهرلى اخر حساب معدى فقط … لو فى التحديثه 2 او تلاته مش بشوفهم»
const THREE=[...CUSTOMERS.slice(0,2),{id:204,name:'كريم التجربة',credit_limit:300,balance:350,last_at:at(today,0,2),last_kind:'payment',moves:1},{id:205,name:'ليلى التجربة',credit_limit:100,balance:260,last_at:at(today,0,3),last_kind:'sale',moves:1},
 {id:206,name:'توصيل التجربة',credit_limit:100,balance:300,last_at:at(today,0,4),last_kind:'sale',moves:1,kind:'pickup'}];
const inSight=(page,sel)=>page.$$eval(sel,(els)=>els.map(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight-80}));
run('Over limit: several accounts moved: the list of all of them is in sight after the tap, and one account shows the others',async({page,base})=>{
 await page.evaluate(([c,m])=>localStorage.setItem('__fakeTables',JSON.stringify({ar_customers:c,ar_customer_moves:m})),[THREE,MOVES]);
 await page.goto(base+'asker-nawaqes-arabic.html?tab=customers&view=over');
 await page.waitForFunction(()=>/اتحركوا النهارده/.test(document.getElementById('cuRows').textContent)&&scrollY>0);
 assert.deepEqual((await names(page)).slice(0,3),['ليلى التجربة','كريم التجربة','هدى التجربة']);
 assert.deepEqual((await inSight(page,'#cuRows .cu-row')).slice(0,3),[true,true,true]);
 // one account: the other two under its last movement, in sight; not itself, not the one of 40 days ago, not a pickup customer
 await page.evaluate(()=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{tab:'customers',view:'205'}})));
 await page.waitForSelector('#cuSt .cu-others .cu-row');
 assert.deepEqual(await page.$$eval('#cuSt .cu-others .cu-row strong',s=>s.map(x=>x.textContent)),['كريم التجربة','هدى التجربة']);
 // a tap on one of them opens his account, with the rest under it
 await page.click('#cuSt .cu-others [data-cu="202"]');
 await page.waitForFunction(()=>/هدى التجربة/.test(document.querySelector('#cuSt .cu-name')?.textContent||''));
 await page.waitForSelector('#cuSt .cu-last .cu-mv');
 assert.deepEqual(await page.$$eval('#cuSt .cu-others .cu-row strong',s=>s.map(x=>x.textContent)),['ليلى التجربة','كريم التجربة']);
 await page.evaluate(()=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{tab:'customers',view:'202'}})));
 await page.waitForFunction(()=>scrollY>0&&document.querySelector('#cuSt .cu-last .cu-mv'));
 assert.deepEqual(await inSight(page,'#cuSt .cu-last, #cuSt .cu-others .cu-row'),[true,true,true]);
},{home:true});
run('Over limit: the tap with the system open, several accounts, and «اتحركوا النهارده»',async({page})=>{
 await page.evaluate(([c,m])=>{window.__tables.ar_customers=c;window.__tables.ar_customer_moves=m},[CUSTOMERS,MOVES]);
 const tap=(view)=>page.evaluate((view)=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{tab:'customers',view}})),view);
 await tap('over');
 await page.waitForSelector('#cuBox:not(.hidden) .cu-row');
 await page.waitForFunction(()=>/اتحركوا النهارده/.test(document.getElementById('cuRows').textContent));
 // the one over his limit that moved today is first, under its own title; the rest of the accounts over after it; under the limit is not there
 assert.deepEqual(await page.$$eval('#cuRows h3.al-h',h=>h.map(x=>x.textContent.replace(/\s+/g,' ').trim())),['اتحركوا النهارده 1','باقي اللي عدّوا الحد 1']);
 assert.deepEqual(await names(page),['هدى التجربة','سامي التجربة']);
 // a tap on him there shows his last movement on top too; one with nothing today does not
 await page.click('#cuRows [data-cu="202"]');
 await page.waitForSelector('#cuSt:not(.hidden) .cu-last');
 await page.click('#cuSt [data-cu-back]');
 await page.click('#cuRows [data-cu="201"]');
 await page.waitForSelector('#cuSt:not(.hidden) .cu-mv');
 assert.equal(await page.$('#cuSt .cu-last'),null);
 // the notification of one account while another is open: his account
 await tap('202');
 await page.waitForFunction(()=>/هدى التجربة/.test(document.querySelector('#cuSt .cu-name')?.textContent||''));
 await page.waitForSelector('#cuSt .cu-last .cu-mv');
 // nothing is written
 assert.deepEqual(await page.evaluate(()=>window.__fakeWrites.filter(w=>/customer/.test(w.table||w.rpc||''))),[]);
},{home:true});
