// «✏️ تعديل الكارت» (2027-01-01): the card of a customer, a supplier and an item as PharmaFly has it, edited from its own page and by a card in «اسأل السيستم». Only what changed is sent, each with
// the value he saw; nothing is written before his press. The server is the made-up one of robot-ops-fake.cjs. Made-up data only: the repository is public.
const {run,assert,boot,propose,says,rowsOf,off,go,shot,fits,wait,robotOps}=require('./ask-ops-kit.cjs');
const CARDS=[
 {who:'cust',id:101,f:{name:'عميل تجربة أ',limit:'1000',disc:'5',address:'شارع التجربة',tel:'01000000001\n01000000002',sub:'1'}},
 {who:'cust',id:102,f:{name:'عميل تجربة ب'}},
 {who:'vendor',id:31,f:{name:'مورد تجربة',short:'TST',street:'شارع'}},{who:'vendor',id:32,f:{name:'مورد الروبوت',short:'ROB',lock:'1'}},{who:'vendor',id:33,f:{name:'مورد مقفول',short:'OLD',off:'1'}},
 {who:'cat',id:3,f:{name:'TABLETS'}},{who:'cat',id:8,f:{name:'DROPS'}},{who:'gen',id:4,f:{name:'DEMOCIN'}},{who:'gen',id:11,f:{name:'TESTAMOL'}},
 {who:'item',id:1060,f:{name:'ITEM ONE 14TAB',price:'210',units:'2',cat:'3',ven:'31',exp:'1',lab:'1',disc:'20',gen:'4 500'}},
 {who:'item',id:7,f:{name:'NO DATE ITEM',price:'5',units:'1',cost:'4'}},
 {who:'item',id:8,f:{name:'DEMO PAD',price:'3',units:'1'}},{who:'item',id:9,f:{name:'DEMO DRUG',price:'9',units:'1',exp:'1'}}];
const start=async(page)=>{await boot(page);await robotOps(page);await page.evaluate((c)=>{window.__tables.ar_card_fields=c;window.__tables.ar_stock=window.__tables.ar_stock.map((s)=>s.item_id===7?{...s,packs:0,units:0}:s)},CARDS)};
const S='#cardEdit:not([hidden])',at=(f)=>`#cardEdit [data-ce-f="${f}"]`;
const ready=(page)=>page.waitForSelector(S+' [data-ce-go]');
const asks=(page)=>page.evaluate(()=>(window.__cardAsks||[]).map((a)=>[a.p_who,a.p_id,a.p_set,a.p_mode]));
const look=(page)=>says(page,'#cardEdit');
const sent=async(page,n)=>{await page.click('#cardEdit [data-ce-go]');await page.waitForFunction((k)=>(window.__cardAsks||[]).length===k,n);await page.waitForFunction(()=>!/بيبعت/.test(document.querySelector('#cardEdit').textContent))};

run('Edit a card: the customer from his page, only what changed, the limit as its own operation, the robot\'s state, «رجوع»',async({page})=>{
 await start(page);await page.evaluate(()=>window.AskerApp.showTab('customers'));await page.click('#cuChips [data-cu-view="all"]');await page.click('#cuRows [data-cu="101"]');await page.click('#cuSt [data-cu-card]');await ready(page);
 let s=await look(page);assert.match(s,/✏️ تعديل الكارت/);assert.match(s,/عميل تجربة أ · كود 101/);assert.match(s,/غيّر أي حاجة في الكارت/);assert.ok(await page.$eval('#cardEdit [data-ce-go]',(b)=>b.disabled));
 assert.deepEqual(await page.$$eval('#cardEdit .ce-f.on,#cardEdit .ce-sw.on',(x)=>x.length),0);assert.equal(await page.inputValue(at('limit')),'1000');
 // the same value written another way is no change
 await page.fill(at('disc'),'5.0');assert.ok(await page.$eval('#cardEdit [data-ce-go]',(b)=>b.disabled));
 await page.fill(at('name'),'عميل تجربة جديد');await page.fill(at('disc'),'٧٫٥');
 assert.match(await look(page),/اكتبهم في فارمافلاي \(تغييرين\)/);assert.deepEqual(await page.$$eval('#cardEdit .ce-old:not([hidden])',(x)=>x.map((e)=>e.textContent)),['عميل تجربة أ','5%']);
 assert.ok(await fits(page));await shot(page,'card-cust-phone');
 // a value that cannot be: a line, nothing sent
 await page.fill(at('disc'),'150');await page.click('#cardEdit [data-ce-go]');assert.match(await look(page),/«نسبة الخصم»: القيمة دي مش مظبوطة/);assert.equal((await asks(page)).length,0);await page.fill(at('disc'),'7.5');
 await page.click('#cardEdit .ce-fold summary');await page.click('#cardEdit [data-ce-tick="sub"]');await page.fill(at('tel'),'0100 000 0003');await page.fill(at('limit'),'1,500');
 assert.match(await look(page),/اكتبهم في فارمافلاي \(5 تغييرات\)/);await shot(page,'card-cust-all-phone');await sent(page,1);
 assert.deepEqual(await asks(page),[['cust',101,{name:['عميل تجربة أ','عميل تجربة جديد'],disc:['5','7.5'],tel:['01000000001\n01000000002','01000000003'],sub:['1','']},null]]);
 assert.deepEqual((await rowsOf(page,'ar_item_ops')).map((r)=>[r.kind,r.item_id,r.status]),[['card',101,'pending'],['climit',101,'pending']]);assert.deepEqual((await rowsOf(page,'ar_item_ops'))[1].args,{from:1000,to:1500});
 s=await look(page);assert.match(s,/مستني الروبوت/);assert.match(s,/غيّر أي حاجة في الكارت/);await page.evaluate(()=>document.querySelector('#cardEdit .ce-card').scrollTo(0,0));await shot(page,'card-cust-sent-phone');
 // the robot did it: the page follows by itself
 await page.evaluate(()=>{const T=window.__tables,o=T.ar_item_ops[0],c=T.ar_card_fields.find((x)=>x.id===101);for(const [f,v] of Object.entries(o.args.set))c.f[f]=v[1];Object.assign(o,{status:'done',done_at:new Date().toISOString()});Object.assign(T.ar_item_ops[1],{status:'failed',why:'فارمافلاي مقفول'})});
 await page.waitForFunction(()=>/اتكتب في فارمافلاي ✓/.test(document.querySelector('#cardEdit').textContent),null,{timeout:15000});s=await look(page);assert.match(s,/عميل تجربة جديد · كود 101/);assert.match(s,/الروبوت وقف/);assert.match(s,/فارمافلاي مقفول/);assert.equal(await page.inputValue(at('disc')),'7.5');
 await page.goBack();await page.waitForSelector('#cardEdit',{state:'hidden'});assert.ok(await page.$('#cuSt:not(.hidden)'),'back on his page');
});

run('Edit a card: the supplier from its page; the short name the robot knows stays; an item: its price with stock, its lists, an item by its cost; a name that is taken',async({page})=>{
 await start(page);await page.evaluate(()=>window.AskerApp.showTab('vendors'));await page.waitForSelector('#veChips [data-ve-view="all"], [data-ve-view="all"]');await page.click('[data-ve-view="all"]');await page.click('[data-ve-open="31"]');await page.click('[data-ve-card]');await ready(page);
 await page.fill(at('name'),'مورد الروبوت');await page.fill(at('cheque'),'شركة التجربة');await page.fill(at('short'),'new');await shot(page,'card-vendor-phone');await sent(page,1);
 assert.match(await look(page),/«الاسم.*» ده متسجّل على كارت تاني/);assert.equal((await rowsOf(page,'ar_item_ops')).length,0);assert.equal(await page.inputValue(at('cheque')),'شركة التجربة','what he typed stays');
 await page.fill(at('name'),'مورد تجربة');await sent(page,2);assert.deepEqual((await asks(page))[1],['vendor',31,{short:['TST','NEW'],cheque:['','شركة التجربة']},null]);
 await page.keyboard.press('Escape');await page.waitForSelector('#cardEdit',{state:'hidden'});
 await page.evaluate(()=>window.AskerCardEdit.open('vendor',32,''));await ready(page);assert.ok(await page.$eval(at('short'),(i)=>i.readOnly||i.disabled));assert.match(await look(page),/الرمز ده الروبوت بيعرف بيه المورد/);await page.keyboard.press('Escape');

 // an item with stock: the price asks him; the units wait
 await page.evaluate(()=>window.AskerCardEdit.open('item',1060,''));await ready(page);let s=await look(page);assert.match(s,/✏️ كارت الصنف في فارمافلاي/);assert.match(s,/كود 1060/);assert.match(s,/الوحدات بتتغيّر لما الرصيد يبقى صفر/);
 assert.ok(!(await page.$(at('cost'))),'its cost comes from its discount');await page.fill(at('price'),'240');s=await look(page);assert.match(s,/عندك رصيد بالسعر القديم: 4 علبة و1 وحدة/);assert.ok(await fits(page));await shot(page,'card-item-phone');
 await page.click('#cardEdit [data-ce-go]');assert.match(await look(page),/اختار تعمل إيه في السعر/);assert.equal((await asks(page)).length,2);
 await page.click('#cardEdit [data-ce-mode="copy"]');await page.fill(at('name'),'ITEM ONE NEW 14TAB');await page.click('#cardEdit [data-ce-go]');assert.match(await look(page),/الكارت الجديد بيتعمل بالسعر بس/);
 await page.fill(at('name'),'ITEM ONE 14TAB');await sent(page,3);assert.deepEqual((await asks(page))[2],['item',1060,{price:['210','240']},'copy']);
 // active ingredients: one more and its strength, one taken off
 await page.evaluate(()=>{window.__tables.ar_item_ops.length=0;window.__cardAsks=[]});await page.evaluate(()=>window.AskerCardEdit.open('item',1060,''));await ready(page);await page.click('#cardEdit .ce-fold summary');
 await page.selectOption('#cardEdit [data-ce-add="gen"]','11');await page.fill('#cardEdit [data-ce-ln="gen:1:1"]','2.5');await page.click('#cardEdit [data-ce-rm="gen:0"]');await page.selectOption(at('cat'),'8');await page.evaluate(()=>document.querySelector('#cardEdit [data-ce-w="gen"]').scrollIntoView({block:'center'}));await shot(page,'card-item-gen-phone');await sent(page,1);
 assert.deepEqual((await asks(page))[0],['item',1060,{cat:['3','8'],gen:['4 500','11 2.5']},null]);
 // components of an item by its cost: found by name, one with an expiry is refused on the spot
 await page.evaluate(()=>{window.__cardAsks=[]});await page.evaluate(()=>window.AskerCardEdit.open('item',7,''));await ready(page);await page.click('#cardEdit .ce-fold summary');assert.ok(!(await page.$(at('disc'))));assert.equal(await page.inputValue(at('cost')),'4');
 await page.fill('#cardEdit [data-ce-find]','demo');await page.waitForSelector('#cardEdit [data-ce-hit="8"]');assert.ok(await page.$eval('#cardEdit [data-ce-hit="9"]',(b)=>b.disabled));await page.click('#cardEdit [data-ce-hit="8"]');await page.fill('#cardEdit [data-ce-ln="comp:0:1"]','2');
 await page.click('#cardEdit [data-ce-tick="made"]');await page.click('#cardEdit [data-ce-tick="kit"]');await page.fill(at('price'),'6');assert.ok(!(await page.$('#cardEdit .ce-ask')),'no stock: no question');await sent(page,1);
 assert.deepEqual((await asks(page))[0],['item',7,{price:['5','6'],kit:['','1'],comp:['','8 2 0']},null],'one of the two marks');
});

run('Edit a card: the item\'s button, the card in «اسأل السيستم», the computer, English; staff have no button',async({page,base})=>{
 await start(page);
 let c=await propose(page,{kind:'card',who:'cust',ids:[101],set:{name:'عميل تجربة جديد',disc:'7'},add:{tel:['01000000005']}}),s=await says(page,c);
 assert.match(s,/✏️ تعديل كارت عميل/);assert.match(s,/الروبوت هيسجّلها في فارمافلاي|الروبوت هيكتبها في فارمافلاي/);assert.match(s,/عميل تجربة أ عميل تجربة جديد/);assert.match(s,/باقي الكارت زي ما هو/);assert.ok(await fits(page));await shot(page,'card-chat-phone');
 assert.equal((await asks(page)).length,0,'nothing before «نفّذ»');await go(page,c);
 assert.deepEqual(await asks(page),[['cust',101,{name:['عميل تجربة أ','عميل تجربة جديد'],disc:['5','7'],tel:['01000000001\n01000000002','01000000001\n01000000002\n01000000005']},null]]);
 await page.evaluate(()=>{window.__tables.ar_item_ops[0].status='running'});await wait(page,c,/الروبوت بيكتبه دلوقتي/);await page.evaluate(()=>{Object.assign(window.__tables.ar_item_ops[0],{status:'done',done_at:new Date().toISOString()})});await wait(page,c,/اتكتب في فارمافلاي ✓/);
 // the price of an item with stock: the card asks before «نفّذ»
 c=await propose(page,{kind:'card',who:'item',ids:[1060],set:{price:'240'}});assert.match(await says(page,c),/عندك رصيد بالسعر القديم/);assert.ok(await off(page,c));await shot(page,'card-chat-price-phone');
 await page.selectOption(c+' [data-op-f="way"]','card');await go(page,c);assert.deepEqual((await asks(page))[1],['item',1060,{price:['210','240']},'card']);
 // nothing to change, and a card that is not there
 c=await propose(page,{kind:'card',who:'cust',ids:[102],set:{name:'عميل تجربة ب'}});assert.match(await says(page,c),/مفيش تغيير/);assert.ok(await off(page,c));
 // the item's own sheet
 await page.evaluate(()=>{window.__fakeRpcs.ar_is_staff=()=>true;window.AskerItemMedia.open('1060','صنف تجربة','ITEM ONE 14TAB')});await page.waitForSelector('#imSheet:not([hidden]) #imEditBtn');await page.click('#imEditBtn');await page.waitForSelector('#imCard');await page.click('#imCard');await ready(page);
 assert.match(await look(page),/كود 1060/);await page.keyboard.press('Escape');assert.ok(await page.$('#imSheet:not([hidden])'),'the item sheet is still there');
 // the computer
 await page.setViewportSize({width:1366,height:768});await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await page.waitForFunction(()=>window.__tables&&window.AskerApp&&window.AskerApp.client);await start(page);
 c=await propose(page,{kind:'card',who:'vendor',ids:[31],set:{name:'مورد تجربة الجديد'}});await shot(page,'card-chat-desk');
 await page.evaluate(()=>window.AskerCardEdit.open('item',1060,''));await ready(page);await page.fill(at('price'),'240');await page.click('#cardEdit .ce-fold summary');assert.ok(await fits(page));await shot(page,'card-item-desk');await page.keyboard.press('Escape');
 await page.evaluate(()=>window.AskerCardEdit.open('cust',101,''));await ready(page);await page.fill(at('name'),'عميل تجربة جديد');await shot(page,'card-cust-desk');await page.keyboard.press('Escape');
 // English: no Arabic of the page's own is left
 await Promise.all([page.waitForNavigation(),page.evaluate(()=>{setTimeout(()=>window.AskerI18n.set('en'),0)})]);await page.waitForFunction(()=>window.AskerI18n&&window.AskerI18n.lang()==='en'&&window.AskerCardEdit&&window.AskerApp&&window.AskerApp.client&&window.__tables);await start(page);
 await page.evaluate(()=>window.AskerCardEdit.open('item',1060,''));await ready(page);await page.fill(at('price'),'240');await page.click('#cardEdit .ce-fold summary');await page.waitForTimeout(300);
 const left=await page.evaluate(()=>{const w=document.createTreeWalker(document.querySelector('#cardEdit'),NodeFilter.SHOW_TEXT),a=[];let n;while((n=w.nextNode()))if(/[\u0600-\u06FF]/.test(n.nodeValue)&&!n.parentElement.closest('.notr,option'))a.push(n.nodeValue.trim());return a});assert.deepEqual(left,[]);
 // staff: no button, and the sheet does not open
 await page.evaluate(()=>{window.AskerCardEdit.close();window.AskerStaff.isStaff=()=>true;return window.AskerCardEdit.open('cust',101,'')});assert.ok(!(await page.$(S)));
});

run('Edit a card: after a lost answer the same press is the same order and another choice is another one; a list he is changing keeps the line the robot wrote meanwhile, and the box stays his',async({page})=>{
 await start(page);
 const lose=()=>page.evaluate(()=>{const c=window.AskerApp.client,r=c.rpc.bind(c);c.rpc=async(n,a)=>{if(n!=='ar_card_request')return r(n,a);c.rpc=r;await r(n,a);return {data:null,error:{message:'TypeError: Failed to fetch',code:''}}}});
 const ids=()=>page.evaluate(()=>(window.__cardAsks||[]).map((a)=>[a.p_client,a.p_mode]));
 const c=await propose(page,{kind:'card',who:'item',ids:[1060],set:{price:'240'}});await page.selectOption(c+' [data-op-f="way"]','card');await lose();await page.click(c+' [data-op-go]');await page.waitForFunction((x)=>{const b=document.querySelector(x+' [data-op-go]');return b&&!b.disabled&&(window.__cardAsks||[]).length===1},c);
 await page.selectOption(c+' [data-op-f="way"]','copy');await go(page,c);let l=await ids();assert.deepEqual(l.map((x)=>x[1]),['card','copy']);assert.notEqual(l[0][0],l[1][0],'the other way is another order');
 const d=await propose(page,{kind:'card',who:'cust',ids:[102],set:{disc:'3'}});await lose();await page.click(d+' [data-op-go]');await page.waitForFunction((x)=>{const b=document.querySelector(x+' [data-op-go]');return b&&!b.disabled&&window.__cardAsks.length===3},d);await go(page,d);l=await ids();assert.equal(l[2][0],l[3][0],'the same press is the same order');
 // the answer was lost and he picks another customer: the first one's order, if it arrived, is taken back; if the robot is on it he is told
 const e=await propose(page,{kind:'card',who:'cust',ids:[101,102],set:{fixed:'4'}}),pick=async(n)=>{await page.click(e+` [data-op-pick="${n}"]`);await page.waitForFunction((x)=>{const b=document.querySelector(x+' [data-op-go]');return b&&!b.disabled},e)},press=async(n)=>{await page.click(e+' [data-op-go]');await page.waitForFunction(([x,k])=>{const b=document.querySelector(x+' [data-op-go]');return b&&!b.disabled&&window.__cardAsks.length===k},[e,n])};
 await pick(101);await lose();await press(5);await pick(102);await go(page,e);assert.deepEqual((await rowsOf(page,'ar_item_ops')).filter((r)=>r.args.set.fixed).map((r)=>[r.item_id,r.status]),[[101,'cancelled'],[102,'pending']]);
 // a slip that still waits is corrected, not added to; and back to what the card says = nothing waits
 await page.evaluate(()=>window.AskerCardEdit.open('cust',101,''));await ready(page);await page.click('#cardEdit .ce-fold summary');const n0=(await asks(page)).length;
 await page.fill(at('tel'),'01000000001\n01000000002\n01000000008');await sent(page,n0+1);assert.equal(await page.inputValue(at('tel')),'01000000001\n01000000002\n01000000008','what waits is in the box');await page.fill(at('tel'),'01000000001\n01000000002\n01000000007');await sent(page,n0+2);
 const last=async()=>{const l=(await rowsOf(page,'ar_item_ops')).filter((r)=>r.item_id===101);return [l[l.length-1].status,l[l.length-1].args.set]};assert.deepEqual(await last(),['pending',{tel:['01000000001\n01000000002','01000000001\n01000000002\n01000000007']}]);
 await page.fill(at('tel'),'01000000001\n01000000002');await sent(page,n0+3);assert.equal((await last())[0],'cancelled');assert.doesNotMatch(await look(page),/مستني الروبوت/);await page.keyboard.press('Escape');
 // the discount from the chat after the name from the form: one operation, and «الغيها» takes back the discount only; the first card follows its change into the later one
 await page.evaluate(()=>{window.__tables.ar_item_ops.length=0;window.__cardAsks=[];return window.AskerCardEdit.open('cust',102,'')});await ready(page);await page.fill(at('name'),'عميل تجربة ت');await sent(page,1);await page.keyboard.press('Escape');
 const g=await propose(page,{kind:'card',who:'cust',ids:[102],set:{disc:'9'}});await go(page,g);const h=await propose(page,{kind:'card',who:'cust',ids:[102],set:{max:'300'}});await go(page,h);await page.evaluate(()=>{const l=window.__tables.ar_item_ops;l[l.length-1].status='running'});await wait(page,g,/الروبوت بيكتبه دلوقتي/);
 await page.evaluate(()=>{const l=window.__tables.ar_item_ops;l[l.length-1].status='pending'});await wait(page,g,/مستني|هيكتب/);await page.click(g+' [data-op-undo]');await page.click(g+' [data-op-undo]');await wait(page,g,/اتلغ/);
 const left=(await rowsOf(page,'ar_item_ops')).filter((r)=>r.status==='pending');assert.deepEqual(left.map((r)=>r.args.set),[{name:['عميل تجربة ب','عميل تجربة ت'],max:['','300']}]);
 // the form: he writes a number while the robot writes another one, asked from another screen after this one was opened
 await page.evaluate(()=>{const T=window.__tables;T.ar_item_ops.push({id:91,kind:'climit',item_id:101,item_name:'x',args:{from:1000,to:1200},status:'pending'});return window.AskerCardEdit.open('cust',101,'')});await ready(page);await page.click('#cardEdit .ce-fold summary');
 await page.evaluate(()=>{window.__tables.ar_item_ops.push({id:90,kind:'card',item_id:101,item_name:'x',args:{who:'cust',set:{tel:['01000000001\n01000000002','01000000001\n01000000002\n01000000009']}},status:'running'})});
 await page.fill(at('tel'),'01000000002\n01000000004');await page.evaluate(()=>{const T=window.__tables;T.ar_card_fields.find((x)=>x.id===101).f.tel='01000000001\n01000000002\n01000000009';Object.assign(T.ar_item_ops.find((x)=>x.id===90),{status:'done',done_at:new Date().toISOString()})});
 await page.waitForFunction((s)=>/01000000009/.test(document.querySelector(s).value),at('tel'),{timeout:15000});assert.equal(await page.inputValue(at('tel')),'01000000002\n01000000009\n01000000004');assert.ok(await page.$eval(at('tel'),(x)=>x===document.activeElement),'he goes on typing in it');
 await page.evaluate(()=>{window.__cardAsks=[]});await sent(page,1);assert.deepEqual((await asks(page))[0][2],{tel:['01000000001\n01000000002\n01000000009','01000000002\n01000000004\n01000000009']});
});
