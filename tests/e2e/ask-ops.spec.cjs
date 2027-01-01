// The confirmation cards of «اسأل السيستم» (owner 2026-12-30: «ابنيها» … «انا عاوز كل العمليات»): the answer brings a proposal (ids and numbers only), the page reads the
// names, balances and stock itself and shows a card; NOTHING is written before «نفّذ», once per card, the same way the operation's own screen writes it. The fake function
// answers here: no brain and no server are ever called. Made-up data only: the repository is public.
const {run,assert,SOON,boot,propose,says,writes,rowsOf,off,go,shot,fits,wait,LATER,robotOps}=require('./ask-ops-kit.cjs');

run('Ask ops: a payment. Two names wait for his tap; the balance before and after; nothing before «نفّذ», one bill after it, even on a double press; cancelling it; the next question tells what became of it',async({page})=>{
 await boot(page);await page.evaluate(()=>{window.__fakeWrites.length=0});
 const c=await propose(page,{kind:'payment',customers:[101,102],amount:300,note:'',name:'اسم من العقل مش من السيستم'},'سجل دفعة 300 لعميل تجربة');
 let s=await says(page,c);
 assert.match(s,/💵 دفعة من عميل/);assert.match(s,/الروبوت هيسجّلها في فارمافلاي/);assert.match(s,/تقصد مين؟/);assert.doesNotMatch(s,/اسم من العقل/,'names come from the system only');
 assert.ok(await off(page,c),'no name yet');
 await page.click(c+' [data-op-pick="101"]');await page.waitForFunction((x)=>/بعدها/.test(document.querySelector(x).textContent),c);
 s=await says(page,c);assert.match(s,/دلوقتي عليه 800 ج/);assert.match(s,/بعدها عليه 500 ج/);
 // a changed amount works its line out again and the box keeps his fingers
 await page.click(c+' [data-op-f="amount"]');await page.keyboard.press('Control+A');await page.keyboard.type('250.5');
 assert.equal(await page.evaluate(()=>document.activeElement.dataset.opF),'amount');
 assert.match(await says(page,c),/بعدها عليه 549\.50 ج/);
 await page.keyboard.press('Control+A');await page.keyboard.type('abc');assert.ok(await off(page,c),'not an amount');
 await page.keyboard.press('Control+A');await page.keyboard.type('250');assert.equal(await off(page,c),false);
 assert.deepEqual(await writes(page),[],'nothing is written before «نفّذ»');
 assert.ok(await fits(page));await shot(page,'ops-pay-phone');
 await page.$eval(c+' [data-op-go]',(b)=>{b.click();b.click()});await page.waitForSelector(c+' .ak-res');
 const t=await rowsOf(page,'ar_temp_sales');
 assert.equal(t.length,1,'one payment');assert.deepEqual([t[0].kind,t[0].customer_id,t[0].customer_name,t[0].paid,t[0].total],['payment',101,'عميل تجربة أ',250,0]);
 assert.equal(await page.$(c+' [data-op-go]'),null,'a card that was done cannot be done again');
 // his «نفّذ» is the robot's go-ahead; until it starts, «الغيها» with a second tap takes it back
 assert.ok(t[0].robot_ask_at);assert.ok(!t[0].pay_box);assert.match(await says(page,c),/طلبك وصل للروبوت/);
 await page.evaluate(()=>{window.__tables.ar_temp_sales[0].status='pending'});
 await page.click(c+' [data-op-undo]');assert.match(await says(page,c),/متأكد؟ الغيها/);assert.equal((await rowsOf(page,'ar_temp_sales'))[0].status,'pending');
 await page.click(c+' [data-op-undo]');await page.waitForFunction((x)=>/اتلغت/.test(document.querySelector(x).textContent),c);
 assert.equal((await rowsOf(page,'ar_temp_sales'))[0].status,'cancelled');
 await propose(page,{kind:'note',text:'x'},'سؤال تاني');
 const sent=await page.evaluate(()=>window.__ask.filter((b)=>b.text).map((b)=>b.cards));
 assert.equal(sent[0],undefined);assert.equal(sent[1],'payment=done '+t[0].id,'the brain is told what became of the card: no name, no amount');
});

run('Ask ops: a payment to a box he named: the card opens on it, he may change it, and after the payment its transfer is followed and answered on the card',async({page})=>{
 await boot(page);
 const c=await propose(page,{kind:'payment',customers:[101],amount:300,box:'insta'},'ادفعلي دفعة 300 من حساب عميل تجربة لصالح خزنة انستا');
 assert.equal(await page.$eval(c+' [data-op-box][aria-pressed="true"]',(b)=>b.dataset.opBox),'insta');assert.match(await says(page,c),/يحوّلها من الدرج لمحفظة انستا/);
 await page.click(c+' [data-op-box="vodafone"]');assert.match(await says(page,c),/لمحفظة فودافون/);await page.click(c+' [data-op-box="insta"]');
 assert.deepEqual(await rowsOf(page,'ar_temp_sales'),[]);assert.ok(await fits(page));await shot(page,'ops-box-phone');
 await go(page,c);const r=(await rowsOf(page,'ar_temp_sales'))[0];assert.deepEqual([r.paid,r.pay_box],[300,11]);assert.ok(r.robot_ask_at);
 await page.evaluate((s)=>{Object.assign(window.__tables.ar_temp_sales[0],{status:'entered',entered_at:new Date().toISOString()});window.__tables.ar_transfers.push({id:7,sale_id:s,status:'stopped',why:'فيه رسالة مفتوحة'})},r.id);
 await wait(page,c,/فيه رسالة مفتوحة/);await shot(page,'ops-box-stop-phone');
 await page.evaluate(()=>{window.__fakeRpcs.ar_transfer_act=(a)=>{window.__tables.ar_transfers[0].status=a.p_action==='resume'?'running':'cancelled';return {ok:true}}});
 await page.click(c+' [data-op-resume]');await wait(page,c,/بيحوّلها لمحفظة انستا/);
 await page.evaluate(()=>{window.__tables.ar_transfers[0].status='done'});await wait(page,c,/دخلت فارمافلاي، واتحوّلت لانستا ✓/);
 assert.equal((await rowsOf(page,'ar_temp_sales')).length,1);
});

run('Ask ops: the same payment again in a day, a sale over the limit and a stopped customer need his «موافق»; a changed amount asks again; the expiry is his to choose',async({page})=>{
 await boot(page);
 await page.evaluate(()=>{window.__tables.ar_temp_sales.push({id:'old',kind:'payment',customer_id:101,paid:300,total:0,items:[],status:'entered',sold_at:new Date().toISOString()})});
 let c=await propose(page,{kind:'payment',customers:[101],amount:300});
 assert.match(await says(page,c),/اتسجّلت له دفعة بنفس المبلغ \(300 ج\)/);assert.ok(await off(page,c));
 await page.click(c+' [data-op-ok="again"]');assert.equal(await off(page,c),false);
 await page.fill(c+' [data-op-f="amount"]','200');assert.doesNotMatch(await says(page,c),/بنفس المبلغ/);
 await page.fill(c+' [data-op-f="amount"]','300');assert.ok(await off(page,c),'the agreement was for that press only');
 await page.click(c+' [data-op-no]');assert.match(await says(page,c),/اتسابت، ومفيش حاجة اتنفذت/);
 // the sale
 await page.evaluate(()=>{window.__tables.ar_customer_stops=[{customer_id:101}]});
 c=await propose(page,{kind:'sale',customers:[101],lines:[{i:1060,q:2},{i:7,q:1}]},'بيع لعميل تجربة 2 صنف تجربة');
 let s=await says(page,c);
 assert.match(s,/🧾 بيعة/);assert.match(s,/الإجمالي 425 ج/);assert.match(s,/اختار الصلاحية لكل صنف/);assert.ok(await off(page,c));
 await page.selectOption(c+' [data-op-f="x0"]',LATER);
 s=await says(page,c);assert.match(s,/هيعدّي الحد بـ 225 ج/);assert.match(s,/الآجل بتاع العميل ده موقوف/);assert.match(s,/بعدها عليه 1,225 ج/);
 await shot(page,'ops-sale-phone');
 assert.ok(await off(page,c));await page.click(c+' [data-op-ok="stopped"]');assert.ok(await off(page,c),'both need his word');await page.click(c+' [data-op-ok="over"]');
 // an emptied quantity is not «one»
 await page.fill(c+' [data-op-f="q1"]','');assert.ok(await off(page,c));await page.fill(c+' [data-op-f="q1"]','1');
 await page.click(c+' [data-op-drop="1"]');assert.match(await says(page,c),/الإجمالي 420 ج/);
 for(const k of ['stopped','over'])await page.click(c+` [data-op-ok="${k}"]`);
 await go(page,c);
 const r=(await rowsOf(page,'ar_temp_sales')).find((x)=>x.kind==='sale');
 assert.deepEqual([r.customer_id,r.total,r.paid,r.limit_over,r.items.length,r.items[0].c,r.items[0].q],[101,420,null,220,1,1060,2]);assert.match(JSON.stringify(r.items[0]),new RegExp(LATER),'with the expiry he chose');
 assert.ok(await fits(page));
});

run('Ask ops: money between the boxes, a supplier payment and a stock correction go through the same server functions, with the drawer and the repeat asked about',async({page})=>{
 await boot(page);
 let c=await propose(page,{kind:'transfer',from:1,to:4,amount:500},'حول 500 من الدرج للاحتياطى');
 let s=await says(page,c);assert.match(s,/درج الكاشير 400 ج/);assert.match(s,/احتياطى 5,500 ج/);assert.match(s,/ده تحويل على درج الكاشير/);assert.ok(await off(page,c));
 await page.fill(c+' [data-op-f="amount"]','950');assert.match(await says(page,c),/الرصيد في الخزنة أقل من المبلغ/);
 await page.fill(c+' [data-op-f="amount"]','500');await page.click(c+' [data-op-ok="drawer"]');await go(page,c);
 assert.equal((await rowsOf(page,'ar_transfers')).length,1);assert.match(await says(page,c),/اتبعت للروبوت ✓/);
 c=await propose(page,{kind:'transfer',from:4,to:null,amount:500});assert.match(await says(page,c),/اختار الخزنة/);
 await page.selectOption(c+' [data-op-f="to"]','1');await page.click(c+' [data-op-ok="drawer"]');await page.click(c+' [data-op-go]');
 await page.waitForSelector(c+' [data-op-ok="again"]');assert.equal((await rowsOf(page,'ar_transfers')).length,1,'the server asked: not done yet');
 await page.click(c+' [data-op-ok="again"]');await go(page,c);assert.equal((await rowsOf(page,'ar_transfers')).length,2);
 await page.click(c+' [data-op-undo]');await page.click(c+' [data-op-undo]');await page.waitForFunction((x)=>/اتلغت/.test(document.querySelector(x).textContent),c);
 // a supplier: the robot types it, his «نفّذ» is the go-ahead; so are an expense and his own withdrawal
 c=await propose(page,{kind:'pay',to:'vendor',party:[31],box:4,amount:700});s=await says(page,c);
 assert.match(s,/الروبوت هيسجّلها في فارمافلاي/);assert.match(s,/ليه عندنا 2,000 ج/);assert.match(s,/ليه عندنا 1,300 ج/);
 await go(page,c);assert.deepEqual((await rowsOf(page,'ar_pay_orders')).map((o)=>[o.kind,o.vendor_id,o.amount,o.robot]),[['vendor',31,700,'asked']]);assert.match(await says(page,c),/الروبوت هياخدها في أقل من دقيقة/);
 c=await propose(page,{kind:'pay',to:'expense',party:[5],box:4,amount:70});assert.match(await says(page,c),/الروبوت هيسجّلها في فارمافلاي/);
 await go(page,c);assert.match(await says(page,c),/الروبوت هياخدها في أقل من دقيقة/);
 c=await propose(page,{kind:'pay',to:'owner',box:4,amount:80,note:'لفلان'});assert.match(await says(page,c),/مسحوبات صاحب المنشأة/);
 await go(page,c);assert.deepEqual((await rowsOf(page,'ar_pay_orders')).map((o)=>[o.kind,o.vendor_id||o.cat_id,o.amount,o.robot]).slice(1),[['expense',5,70,'asked'],['owner',null,80,'asked']]);
 // stock: the difference is the page's own sum, on the expiry he chooses
 c=await propose(page,{kind:'stock',lines:[{i:1060,to:4}]},'رصيد صنف تجربة الصح 4 علب');s=await says(page,c);
 assert.match(s,/الرصيد الصح/);assert.match(s,/بيتصلّح من الفاتورة نفسها/);assert.ok(await off(page,c),'which expiry?');
 await page.selectOption(c+' [data-op-f="x0"]',SOON);assert.match(await says(page,c),/ناقص 1 وحدة|ناقص .*من صلاحية/);await shot(page,'ops-stock-phone');
 await page.fill(c+' [data-op-f="q0"]','1');assert.match(await says(page,c),/الصلاحية دي فيها أقل من كده/);await page.fill(c+' [data-op-f="q0"]','4');
 await go(page,c);const e=(await rowsOf(page,'ar_count_entries'))[0];
 assert.deepEqual([e.item_id,e.diffs,e.result],[1060,[{x:SOON,d:-1}],'diff']);assert.deepEqual((await rowsOf(page,'ar_count_apply')).map((x)=>x.entry_id),[e.id]);
});

run('Ask ops: the order, credit, limit, number, note, WhatsApp, waiting list; what is not a proposal shows no card; the computer; English',async({page,base})=>{
 await boot(page);
 let c=await propose(page,{kind:'po',lines:[{i:1060,q:3},{i:7,q:2}]});await go(page,c);
 assert.deepEqual((await rowsOf(page,'ar_po_items')).map((p)=>[p.item_id,p.qty,p.status]),[[1060,3,'open'],[7,2,'open']]);
 c=await propose(page,{kind:'po',lines:[{i:7,q:5}]});assert.match(await says(page,c),/موجود في الطلبية بكمية 2/);await go(page,c);
 assert.deepEqual((await rowsOf(page,'ar_po_items')).map((p)=>p.qty),[3,5],'changed, never a second line');
 c=await propose(page,{kind:'credit',customers:[101],on:false});await go(page,c);assert.deepEqual((await rowsOf(page,'ar_customer_stops')).map((r)=>r.customer_id),[101]);
 c=await propose(page,{kind:'credit',customers:[101],on:false});assert.match(await says(page,c),/موقوف أصلًا/);assert.ok(await off(page,c));
 c=await propose(page,{kind:'credit',customers:[101],on:true});await go(page,c);assert.equal((await rowsOf(page,'ar_customer_stops')).length,0);
 await robotOps(page);c=await propose(page,{kind:'limit',customers:[101],amount:1500});assert.match(await says(page,c),/الروبوت هيسجّلها في فارمافلاي/);assert.match(await says(page,c),/الحد دلوقتي 1,000 ج/);await shot(page,'limit-phone');await go(page,c);
 assert.deepEqual((await rowsOf(page,'ar_item_ops')).map((r)=>[r.kind,r.item_id,r.item_name,r.args]),[['climit',101,'عميل تجربة أ',{from:1000,to:1500}]]);assert.match(await says(page,c),/اتبعت للروبوت/);
 c=await propose(page,{kind:'whatsapp',customers:[101],text:'السلام عليكم'});assert.match(await says(page,c),/مفيش رقم متسجل له/);assert.ok(await off(page,c));
 c=await propose(page,{kind:'phone',customers:[101],phone:'010 0000 0000',name:'الابن'});await go(page,c);
 assert.deepEqual((await rowsOf(page,'ar_customer_phones')).map((r)=>[r.customer_id,r.phone,r.contact_name]),[[101,'201000000000','الابن']]);
 c=await propose(page,{kind:'whatsapp',customers:[101],text:'السلام عليكم\nسطر تاني'});
 await page.evaluate(()=>{window.__wa=[];window.AskerApp.openWhatsApp=(t,p)=>window.__wa.push([t,p])});await page.click(c+' [data-op-go]');
 assert.deepEqual(await page.evaluate(()=>window.__wa),[['السلام عليكم\nسطر تاني','201000000000']]);
 c=await propose(page,{kind:'note',text:'اتصل بالمحاسب',place:'pharmacy'});await go(page,c);assert.deepEqual((await rowsOf(page,'ar_notes')).map((r)=>[r.text,r.place,r.status]),[['اتصل بالمحاسب','pharmacy','open']]);
 c=await propose(page,{kind:'waitlist',item:1060,phone:'01000000000',person:'عميل',qty:2});await go(page,c);assert.match(await says(page,c),/اتسجّل في الانتظار ✓/);
 assert.deepEqual(await page.evaluate(()=>window.__fakeWrites.filter((w)=>w.rpc==='ar_waitlist_add').map((w)=>w.args)),[{p_item_id:1060,p_item_name:'ITEM ONE 14TAB',p_phone:'01000000000',p_name:'عميل',p_qty:2,p_vendor_id:null}]);
 // cancelling an old one: he sees what it is first
 await page.evaluate(()=>{window.__tables.ar_transfers=[{id:9,amount:250,from_name:'احتياطى',to_name:'درج الكاشير',status:'done'}]});
 c=await propose(page,{kind:'cancel',what:'transfer',id:9});assert.match(await says(page,c),/اتقفلت قبل كده/);assert.ok(await off(page,c),'a finished one cannot be cancelled');
 // an unknown customer; and what is not a proposal
 c=await propose(page,{kind:'payment',customers:[999],amount:5});assert.match(await says(page,c),/مش لاقي البيانات في السيستم/);assert.equal(await page.$(c+' [data-op-go]'),null);
 const n=await page.$$eval('#akChat .ak-op',(x)=>x.length),polls=()=>page.evaluate(()=>window.__ask.filter((b)=>b.action==='poll').length),p0=await polls();
 await page.evaluate(()=>{window.__op={kind:'drop_everything',id:1}});await page.fill('#akInput','اعمل حاجة');await page.click('#akSend');
 await page.waitForFunction((k)=>window.__ask.filter((b)=>b.action==='poll').length>k,p0,{timeout:20000});await page.waitForTimeout(400);
 assert.equal(await page.$$eval('#akChat .ak-op',(x)=>x.length),n,'no card');
 // the computer's face, then English
 await page.setViewportSize({width:1366,height:768});
 await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await page.waitForFunction(()=>window.__tables&&window.AskerApp&&window.AskerApp.client);await boot(page);
 c=await propose(page,{kind:'sale',customers:[102],lines:[{i:1060,q:1}],paid:50});await page.selectOption(c+' [data-op-f="x0"]',LATER);
 assert.match(await says(page,c),/بعدها عليه 110 ج/);assert.ok(await fits(page));await shot(page,'ops-sale-desk');
 await page.evaluate(()=>localStorage.setItem('asker-lang','en'));
 await page.goto(base+'asker-nawaqes-arabic.html');await page.waitForFunction(()=>window.__tables&&window.AskerApp&&window.AskerApp.client);await boot(page);
 for(const op of [{kind:'payment',customers:[101,102],amount:300},{kind:'sale',customers:[101],lines:[{i:1060,q:9}]},{kind:'transfer',from:1,to:4,amount:100},{kind:'stock',lines:[{i:1060,d:1}]},{kind:'pay',to:'vendor',party:[31],box:4,amount:7}]){
  c=await propose(page,op);
  // the names he keeps in Arabic are marked «notr»; the lists' own names (boxes) stay as they are
  const left=()=>page.$eval(c,(x)=>{const k=x.cloneNode(true);k.querySelectorAll('.notr,option:not([value=""])').forEach((n)=>n.remove());return k.textContent.replace(/\s+/g,' ').trim()});
  await page.waitForTimeout(150);assert.doesNotMatch(await left(),/[\u0600-\u06ff]/,op.kind);
 }
});
