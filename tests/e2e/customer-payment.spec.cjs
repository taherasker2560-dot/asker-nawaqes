// «💵 دفعة» (owner 2026-11-22/23: «ا، الدفعات», mockup customer_payment_2026-11-22): in a customer's statement, the amount (a tap selects the number), his balance before
// and after while typing, a note; the button puts a waiting payment in «البيع المؤقت» (kind 'payment', one «أصناف متنوعة» line at 0, paid = the amount)
// that the robot enters in PharmaFly. Since 2026-12-30 (his «أيوه، ابنيه», mockup payment_box_2026-12-30): the box it ends in (cash, Vodafone, Insta), his press is the
// robot's go-ahead too, and the payment and its transfer are followed in the same place. Made-up customers only: the repository is public.
const {run,assert}=require('./harness.cjs');
const shot=async(page,name)=>{if(process.env.SHOT_DIR)await page.screenshot({path:process.env.SHOT_DIR+'/'+name+'.png'})};
const fits=(page)=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth);
const live=(page,re)=>page.waitForFunction((r)=>{const n=document.getElementById('cuPayLive');return n&&new RegExp(r).test(n.textContent.replace(/\s+/g,' '))},re.source,{timeout:15000});
const sales=(page)=>page.evaluate(()=>JSON.parse(JSON.stringify(window.__tables.ar_temp_sales)));
const patch=(page,t,o)=>page.evaluate(([n,x])=>{Object.assign(window.__tables[n][window.__tables[n].length-1],x)},[t,o]);
const now=()=>new Date().toISOString();
async function open(page){
 await page.evaluate(([c,m])=>{const T=window.__tables;Object.assign(T,{ar_customers:c,ar_customer_moves:m,ar_customer_phones:[],ar_temp_sales:[],ar_stock:[],ar_transfers:[],ar_robot_reports:[]});window.__acts=[];
  const R=window.__fakeRpcs=window.__fakeRpcs||{};
  R.ar_transfer_act=(a)=>{window.__acts.push(a);const x=T.ar_transfers.find((r)=>r.id===a.p_id);x.status=a.p_action==='cancel'?'cancelled':'requested';if(a.p_action==='cancel')x.closed_at=new Date().toISOString();x.why=null;return {ok:true}};
  R.ar_robot_answer=(a)=>{window.__acts.push(a);T.ar_robot_reports.find((r)=>r.id===a.p_id).status='answered';return {ok:true}};
 },[CUSTOMERS,MOVES]);
 await page.evaluate(()=>window.AskerApp.showTab('customers'));await page.waitForSelector('#cuBox:not(.hidden)');await page.click('#cuChips [data-cu-view="all"]');
 await page.click('#cuRows [data-cu="101"]');await page.waitForSelector('#cuSt:not(.hidden) [data-cu-pay]');
 await page.click('#cuSt [data-cu-pay]');await page.waitForSelector('#cuPayAmt');
}
async function pay(page,amount,box){
 if(!(await page.$('#cuPayAmt'))){await page.click('#cuSt [data-cu-pay]');await page.waitForSelector('#cuPayAmt')}
 await page.fill('#cuPayAmt',String(amount));if(box)await page.click(`[data-cu-paybox="${box}"]`);await page.click('[data-cu-paygo]');
}
const CUSTOMERS=[{id:101,name:'أحمد محمود',credit_limit:5000,balance:1250,last_at:'2026-11-20T11:00:00',last_kind:'sale',moves:1}];
const MOVES=[{id:11,customer_id:101,at:'2026-11-20T11:00:00',kind:'sale',total:100,paid:0,balance:1250,items:[{n:'PANADOL EXTRA 24 TAB',p:1,u:0,k:1,s:100,d:0}]}];

run('Customer payment: «💵 دفعة» in his statement, the balance after while typing, «سجّل الدفعة» = a waiting payment in «البيع المؤقت»',async({page})=>{
 await page.evaluate(([c,m])=>{window.__tables.ar_customers=c;window.__tables.ar_customer_moves=m;window.__tables.ar_customer_phones=[];window.__tables.ar_temp_sales=[];window.__tables.ar_stock=[]},[CUSTOMERS,MOVES]);
 await page.click('[data-group="accounts"]');await page.waitForSelector('#cuBox:not(.hidden)');await page.click('#cuChips [data-cu-view="all"]');
 await page.click('#cuRows [data-cu="101"]');await page.waitForSelector('#cuSt:not(.hidden) [data-cu-pay]');
 await page.click('#cuSt [data-cu-pay]');await page.waitForSelector('#cuPayAmt');
 assert.ok(await page.$eval('[data-cu-paygo]',(b)=>b.disabled),'no amount: the button waits');
 await page.click('#cuPayAmt');await page.keyboard.type('500');
 await page.waitForFunction(()=>/بعد الدفعة/.test(document.getElementById('cuPayAfter').textContent));
 const after=await page.$eval('#cuPayAfter',(x)=>x.textContent.replace(/\s+/g,' '));
 assert.match(after,/رصيده دلوقتي عليه 1,250 ج ← بعد الدفعة عليه 750 ج/);assert.doesNotMatch(after,/استلمها:/,'his own: nobody to name');
 assert.equal(await page.$eval('[data-cu-paybox][aria-pressed="true"]',(b)=>b.dataset.cuPaybox),'cash','the drawer first');
 assert.equal(await page.$eval('[data-cu-paygo]',(b)=>b.textContent.trim()),'🤖 سجّل ونفّذ دلوقتي');
 assert.equal(await page.evaluate(()=>document.activeElement&&document.activeElement.id),'cuPayAmt','the box he types in stays under his fingers');
 assert.equal(await page.$eval('[data-cu-paygo]',(b)=>b.disabled),false);
 await page.fill('#cuPayNote','باقي حساب الشهر');
 await page.click('[data-cu-paygo]');
 await page.waitForFunction(()=>window.__tables.ar_temp_sales.length===1);
 const r=await page.evaluate(()=>JSON.parse(JSON.stringify(window.__tables.ar_temp_sales[0])));
 assert.deepEqual([r.kind,r.customer_id,r.customer_name,r.total,r.paid,r.note,r.status||'pending'],['payment',101,'أحمد محمود',0,500,'باقي حساب الشهر','pending']);
 assert.deepEqual(r.items,[{c:1,n:'أصناف متنوعة',q:1,u:'pack',p:0}],'his own way in PharmaFly: one «أصناف متنوعة» line at 0');
 assert.ok(r.robot_ask_at,'his press is the go-ahead');assert.ok(!r.pay_box,'the drawer: no transfer');
 await live(page,/دفعة 500 ج · النقدية.*اتسجّلت ووافقت عليها.*الروبوت هياخدها في أقل من دقيقة/);
 // «البيع المؤقت»: the waiting payment with its tag and amount (the robot button is there for the owner)
 await page.click('[data-group="sales"]');await page.click('.subbar [data-tab="tempsale"]');await page.waitForSelector('#tempSalePanel:not(.hidden)');
 await page.click('[data-ts-view="list"]').catch(()=>{});
 await page.waitForSelector('.ts-sale .ts-st.p');
 const row=await page.$eval('.ts-sale',(x)=>x.textContent.replace(/\s+/g,' '));
 assert.match(row,/أحمد محمود/);assert.match(row,/💵 دفعة/);assert.match(row,/دفع 500 ج/);
});

run('Customer payment to a box: one press records it and sends the robot; the payment, then its transfer, are followed in the account; a stop is answered there and the payment is never repeated',async({page})=>{
 await open(page);
 await page.fill('#cuPayAmt','300');await page.click('[data-cu-paybox="vodafone"]');
 assert.equal(await page.inputValue('#cuPayAmt'),'300','the pick keeps what he typed');
 await page.waitForFunction(()=>/الروبوت يحوّلها من الدرج لمحفظة فودافون/.test(document.getElementById('cuSt').textContent));
 assert.equal((await sales(page)).length,0,'nothing before the press');assert.ok(await fits(page));await shot(page,'pay-pick-phone');
 await page.$eval('[data-cu-paygo]',(b)=>{b.click();b.click()});
 await live(page,/دفعة 300 ج · فودافون/);
 let r=await sales(page);assert.equal(r.length,1,'a double press is one payment');assert.equal(r[0].pay_box,3);assert.ok(r[0].robot_ask_at);
 await shot(page,'pay-sent-phone');
 // the robot types it, saves it; the database makes the transfer; the card follows by itself
 await patch(page,'ar_temp_sales',{status:'pending',robot_state:'typing',robot_state_at:now()});await live(page,/الروبوت بيكتبها في فارمافلاي/);assert.equal(await page.$('#cuPayLive [data-pb-act="undo"]'),null);
 const id=r[0].id;
 await patch(page,'ar_temp_sales',{status:'entered',entered_at:now(),robot_state:null});await page.evaluate((s)=>window.__tables.ar_transfers.push({id:7,sale_id:s,status:'running',from_id:1,to_id:3,amount:300}),id);
 await live(page,/دخلت فارمافلاي.*بيحوّلها لمحفظة فودافون/);await shot(page,'pay-moving-phone');
 // it stops: the reason, and his two answers in the same place
 await patch(page,'ar_transfers',{status:'stopped',why:'فيه رسالة مفتوحة في فارمافلاي'});await live(page,/التحويل وقف.*فيه رسالة مفتوحة/);
 assert.match(await page.$eval('#cuPayLive',(x)=>x.textContent),/الدفعة نفسها تمام، مش هتتكرر/);await shot(page,'pay-stop-phone');
 await page.click('#cuPayLive [data-pb-act="resume"]');await live(page,/هيحوّلها لمحفظة فودافون/);
 assert.deepEqual(await page.evaluate(()=>window.__acts),[{p_id:7,p_action:'resume'}]);
 await patch(page,'ar_transfers',{status:'done',closed_at:now()});await live(page,/دخلت فارمافلاي، واتحوّلت لفودافون/);
 assert.equal((await sales(page)).length,1,'the payment was never sent again');await shot(page,'pay-done-phone');
 // «سيب الفلوس في الدرج»
 await pay(page,120,'insta');await live(page,/دفعة 120 ج · انستا/);const two=(await sales(page))[1];assert.equal(two.pay_box,11);
 await patch(page,'ar_temp_sales',{status:'entered',entered_at:now()});await page.evaluate((s)=>window.__tables.ar_transfers.push({id:8,sale_id:s,status:'stopped',why:'x',from_id:1,to_id:11,amount:120}),two.id);
 await live(page,/التحويل وقف/);await page.click('#cuPayLive [data-pb-act="leave"]');await live(page,/الفلوس فضلت في الدرج/);
});

run('Customer payment: the same amount again asks first; a wrong one is taken back before the robot starts; the robot\'s question about it is answered in the account',async({page})=>{
 await open(page);
 await pay(page,200,'cash');await live(page,/دفعة 200 ج/);await patch(page,'ar_temp_sales',{status:'pending'});
 await pay(page,200,'cash');await page.waitForFunction(()=>/اتسجّلت له دفعة بنفس المبلغ من يوم أو أقل/.test(document.getElementById('cuSt').textContent));
 assert.equal((await sales(page)).length,1,'asked before a second one');
 // taken back: two presses, then it is out of his sight
 await page.waitForSelector('#cuPayLive [data-pb-act="undo"]');await page.click('#cuPayLive [data-pb-act="undo"]');await live(page,/متأكد؟ الغيها/);assert.equal((await sales(page))[0].status,'pending');
 await page.click('#cuPayLive [data-pb-act="undo"]');await page.waitForFunction(()=>!document.querySelector('#cuPayLive [data-pb]'));assert.equal((await sales(page))[0].status,'cancelled');
 // the robot got there first: said, not cancelled
 await pay(page,90,'cash');await live(page,/دفعة 90 ج/);await patch(page,'ar_temp_sales',{status:'pending'});await page.click('#cuPayLive [data-pb-act="undo"]');
 await patch(page,'ar_temp_sales',{status:'entered',entered_at:now()});await page.click('#cuPayLive [data-pb-act="undo"]').catch(()=>{});
 await live(page,/دخلت فارمافلاي/);assert.equal((await sales(page))[1].status,'entered');
 // his question: «جرّب تاني» sends the robot again at once
 await pay(page,75,'vodafone');await live(page,/دفعة 75 ج/);const q=(await sales(page))[2];
 await page.evaluate((s)=>window.__tables.ar_robot_reports.push({id:5,job:'sales',ref_id:s,title:'دفعة 3',details:'فيه شباك مفتوح',status:'open',options:[{key:'retry',label:'جرّب تاني'},{key:'by_hand',label:'دخّلتها بإيدي'}]}),q.id);
 await patch(page,'ar_temp_sales',{status:'pending',robot_state:'stopped',robot_state_at:now(),robot_ask_at:null});
 await live(page,/الروبوت وقف.*فيه شباك مفتوح/);await shot(page,'pay-robot-stop-phone');await page.click('#cuPayLive [data-pb-key="retry"]');await live(page,/الروبوت هياخدها في أقل من دقيقة/);
 assert.ok((await sales(page))[2].robot_ask_at,'asked again');assert.deepEqual(await page.evaluate(()=>window.__acts),[{p_id:5,p_key:'retry',p_text:null}]);
});

run('Customer payment: a staff member picks the box and records; no word to the robot, no button of the owner; on the computer the box fits too',async({page,base})=>{
 await page.evaluate(()=>{window.AskerStaff.isStaff=()=>true});await open(page);
 assert.equal(await page.$eval('[data-cu-paygo]',(b)=>b.textContent.trim()),'💵 سجّل الدفعة');
 await pay(page,60,'insta');await live(page,/دفعة 60 ج · انستا.*مستنية تدخل فارمافلاي/);
 const r=(await sales(page))[0];assert.equal(r.pay_box,11);assert.ok(!r.robot_ask_at,'the robot waits for the owner');
 assert.equal(await page.$('#cuPayLive [data-pb-act]'),null);
 await page.setViewportSize({width:1366,height:768});await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await page.waitForFunction(()=>window.__tables&&window.AskerApp&&window.AskerApp.client);await page.waitForSelector('html.desk-in #deskSide .dk-sec');
 await open(page);await page.fill('#cuPayAmt','300');await page.click('[data-cu-paybox="insta"]');await shot(page,'pay-pick-desk');await page.click('[data-cu-paygo]');await live(page,/دفعة 300 ج · انستا/);await shot(page,'pay-sent-desk');assert.ok(await fits(page));
});
