// The five cards of 2026-12-31 («أيوه، ابنيهم»): a purchase invoice approved from the chat, an item taken off the shortages, stickers, a line of a saved invoice corrected,
// a message to a customer. Nothing is written before his press; what the robot does waits in ar_item_ops as ONE operation per card. Made-up data only.
const {run,assert,ym,SOON,my,boot,propose,says,writes,rowsOf,off,go,shot,fits,lose,wait,LATER}=require('./ask-ops-kit.cjs');

// the server's part of these operations, as it answers
const five=(page)=>page.evaluate(([S,L])=>{
 const T=window.__tables,R=window.__fakeRpcs,iso=(x)=>x+'-28';
 T.ar_item_ops=[];T.ar_return_marks=[];T.ar_chats=[{id:'c1',customer_id:101,member_id:null},{id:'c2',customer_id:102,member_id:7}];T.ar_chat_messages=[];
 T.ar_vendor_moves=[{id:900,vendor_id:31,kind:'purchase',code:'11/26/500',total:640,inv_date:'2026-11-20',lines:[{i:1060,p:1,u:0,b:0,k:2,c:140,t:33.33,x:iso(L)},{i:7,p:5,u:0,b:0,k:1,c:100,t:0,x:null}]},
  {id:901,vendor_id:31,kind:'purchase',code:'11/26/501',total:300,inv_date:'2026-11-21',lines:[{i:1060,p:3,u:0,b:0,k:2,c:50,t:76.19,x:iso(S)},{i:1060,p:2,u:0,b:1,k:2,c:50,t:76.19,x:iso(L)}]}];
 const line=(n,q,c)=>({n,paper:'x',qty:q,disc:0,exp:'082029',id:1060,name:'ITEM ONE 14TAB',total:q*c});
 T.ar_invoice_reviews=[{id:21,batch:'b',ord:1,supplier:'مورد تجربة',doc_no:'777001',total:300,photos:[],lines:[line(1,1,100),line(2,2,100)],notes:[],answers:{},status:'ready',created_at:new Date().toISOString()},
  {id:22,batch:'b',ord:2,supplier:'مورد تاني',doc_no:'777002',total:100,photos:[],lines:[line(1,1,100)],notes:[{id:'n1',line:1,text:'الأمر 1 والمندوب باعت 3'}],answers:{},status:'held',created_at:new Date().toISOString()}];
 R.ar_item_op_request=(a)=>{const had=T.ar_item_ops.find((x)=>x.client_id===a.p_client);if(had)return {ok:true,id:had.id,dup:true};const id=T.ar_item_ops.length+1;T.ar_item_ops.push({id,client_id:a.p_client,kind:a.p_kind,item_id:a.p_item,item_name:a.p_name,qty:a.p_qty,args:a.p_args,status:'pending',why:null});return {ok:true,id}};
 R.ar_item_op_act=(a)=>{const r=T.ar_item_ops.find((x)=>x.id===a.p_id);if(r.status==='running')return {ok:false,error:'running'};r.status=a.p_action==='cancel'?'cancelled':'pending';r.why=null;return {ok:true,status:r.status}};
 R.ar_return_mark=(a)=>{const id='m'+(T.ar_return_marks.length+1);T.ar_return_marks.push({id,move_id:a.p_move,item_id:a.p_item,expiry:a.p_x,units:a.p_units,k:2,status:'marked',robot_state:null,robot_note:null});return {ok:true,id}};
 R.ar_return_unmark=(a)=>{T.ar_return_marks.find((x)=>x.id===a.p_id).status='cancelled';return {ok:true}};
 R.ar_chat_reply=(a)=>{const id=T.ar_chat_messages.length+1;T.ar_chat_messages.push({id,chat_id:a.p_chat,sender:'pharmacy',body:a.p_body,created_at:new Date().toISOString()});return {ok:true,id}};
 window.__told=1;window.__fakeInvokes['asker-chat']=async()=>({data:{ok:true,sent:window.__told},error:null});
 const bags={all:[{id:'1',name:'حقيبة تجربة'},{id:'2',name:'حقيبة تانية'}],list:[{id:'1',name:'حقيبة تجربة',items:[{id:1060,name:'ITEM ONE 14TAB'}]}]};
 window.AskerAlerts.load=async()=>{};window.AskerAlerts.data=()=>({bags});
},[SOON,LATER]);
const start=async(page)=>{await boot(page);await five(page)};
const set=(page,id,o)=>page.evaluate(([i,x])=>Object.assign(window.__tables.ar_item_ops.find((r)=>r.id===i),x),[id,o]);

run('Ask ops: off the shortages. The card says where each item is; one that is in no list is left out; only his press sends it, and a stop is his to send again or cancel',async({page})=>{
 await start(page);
 const c=await propose(page,{kind:'unshort',items:[1060,7]},'شيل صنف تجربة من النواقص');
 const s=await says(page,c);
 assert.match(s,/🚫 شيل من النواقص/);assert.match(s,/الروبوت هيسجّلها في فارمافلاي/);assert.match(s,/متسجّل في: حقيبة تجربة/);assert.match(s,/مش في النواقص/);assert.match(s,/السيستم مش هيرجّعه لوحده، بس فارمافلاي نفسه أحيانًا بيرجّع الصنف بعد ما يتباع/);
 assert.deepEqual(await writes(page),[]);assert.ok(await fits(page));await shot(page,'five-unshort-phone');
 await page.$eval(c+' [data-op-go]',(b)=>{b.click();b.click()});await page.waitForSelector(c+' .ak-res');
 let t=await rowsOf(page,'ar_item_ops');assert.deepEqual(t.map((x)=>[x.kind,x.item_id]),[['unshort',1060]],'one operation, for the item that is in a list');
 await set(page,1,{status:'failed',why:'الشاشة مقفولة'});await wait(page,c,/الروبوت وقف: الشاشة مقفولة/);
 await page.click(c+' [data-op-again]');await page.waitForFunction(()=>window.__tables.ar_item_ops[0].status==='pending');
 await set(page,1,{status:'done'});await wait(page,c,/خلصت في فارمافلاي ✓/);assert.ok(!(await page.$(c+' [data-op-undo]')));
 // nothing to take off
 const d=await propose(page,{kind:'unshort',items:[7]});assert.match(await says(page,d),/الصنف مش في النواقص أصلًا/);assert.ok(await off(page,d));
});

run('Ask ops: on the shortages. He chooses the list; an item that is in one already is left out; only his press sends it',async({page})=>{
 await start(page);
 await page.evaluate(()=>{const b=window.AskerAlerts.data().bags;b.all.push({id:'pv',name:'نواقص كل الشركات'},{id:'gs',name:'النواقص العامة'});window.AskerAlerts.data=()=>({bags:b})});
 const c=await propose(page,{kind:'short',items:[1060,7]},'ضيف الصنفين دول للنواقص');
 let s=await says(page,c);
 assert.match(s,/➕ ضيف للنواقص/);assert.match(s,/الروبوت هيسجّلها في فارمافلاي/);assert.match(s,/متسجّل في: حقيبة تجربة/);assert.match(s,/اختار يتضاف في أنهي قايمة/);assert.ok(await off(page,c),'no list chosen: nothing is guessed');
 assert.deepEqual(await page.$$eval(c+' [data-op-f="to"] option',(l)=>l.map((x)=>x.value)),['','pv','gs','1','2'],'the two lists first, then the suppliers’ bags');
 await page.selectOption(c+' [data-op-f="to"]','pv');assert.equal(await off(page,c),false);
 assert.deepEqual(await writes(page),[]);assert.ok(await fits(page));await shot(page,'short-add-phone');
 await page.$eval(c+' [data-op-go]',(b)=>{b.click();b.click()});await page.waitForSelector(c+' .ak-res');
 assert.deepEqual((await rowsOf(page,'ar_item_ops')).map((x)=>[x.kind,x.item_id,x.args]),[['short',7,{to:'pv'}]],'one operation, for the item that is in no list');
 assert.match(await says(page,c),/يتضاف في نواقص كل الشركات/);
 await set(page,1,{status:'failed',why:'الصنف متعلّم في النواقص العامة'});await wait(page,c,/الروبوت وقف: الصنف متعلّم في النواقص العامة/);
 // the list said in his words is chosen already; an item that is in one has nothing to do here
 const g=await propose(page,{kind:'short',items:[7],to:'gs'});assert.equal(await page.$eval(g+' [data-op-f="to"]',(x)=>x.value),'gs');assert.equal(await off(page,g),false);
 const d=await propose(page,{kind:'short',items:[1060],to:'pv'});assert.match(await says(page,d),/الصنف في النواقص أصلًا/);assert.ok(await off(page,d));
 // a supplier's bag straight away
 await page.evaluate(()=>{window.__tables.ar_item_ops=[]});const h=await propose(page,{kind:'short',items:[7],to:1},'ضيفه لحقيبة تجربة');assert.equal(await page.$eval(h+' [data-op-f="to"]',(x)=>x.value),'1');await shot(page,'short-bag-phone');await page.setViewportSize({width:1366,height:768});assert.ok(await fits(page));await shot(page,'short-bag-wide');await page.setViewportSize({width:412,height:915});
 await page.click(h+' [data-op-go]');await page.waitForSelector(h+' .ak-res');assert.deepEqual((await rowsOf(page,'ar_item_ops')).map((x)=>[x.kind,x.item_id,x.args]),[['short',7,{to:'1'}]]);assert.match(await says(page,h),/يتضاف في حقيبة تجربة/);
});

run('Ask ops: stickers. The count is needed, the expiry is chosen when the item has more than one, a lost answer never prints twice, and it can be taken back',async({page})=>{
 await start(page);
 const c=await propose(page,{kind:'barcode',lines:[{i:1060,q:12},{i:7}]},'اطبع 12 باركود لصنف تجربة');
 assert.match(await says(page,c),/🏷️ طباعة باركود/);assert.ok(await off(page,c));
 await page.selectOption(c+' [data-op-f="x0"]',LATER);assert.match(await says(page,c),/عدد الملصقات من 1 لـ 500/);
 await page.click(c+' [data-op-f="q1"]');await page.keyboard.type('3');assert.equal(await off(page,c),false);
 assert.deepEqual(await writes(page),[]);assert.ok(await fits(page));await shot(page,'five-barcode-phone');
 await lose(page,'ar_item_op_request','after');await page.click(c+' [data-op-go]');await page.waitForFunction((x)=>{const b=document.querySelector(x+' [data-op-go]');return b&&!b.disabled},c);
 await go(page,c);
 let t=await rowsOf(page,'ar_item_ops');assert.deepEqual(t.map((x)=>[x.kind,x.item_id,x.qty,x.args]),[['barcode',1060,12,{x:LATER}],['barcode',7,3,{}]],'each once');
 assert.match(await says(page,c),new RegExp(my(LATER)));
 await page.click(c+' [data-op-undo]');await page.click(c+' [data-op-undo]');await wait(page,c,/اتلغت/);
 t=await rowsOf(page,'ar_item_ops');assert.deepEqual(t.map((x)=>x.status),['cancelled','cancelled']);
});

run('Ask ops: a quantity on a saved invoice. Before and after are shown, the same number or a bonus line is refused, one operation goes to the robot',async({page})=>{
 await start(page);
 const c=await propose(page,{kind:'fixinv',do:'qty',move:900,item:1060,q:10},'الكمية على الفاتورة 10 مش 1');
 let s=await says(page,c);
 assert.match(s,/✏️ تصليح فاتورة شراء/);assert.match(s,/مورد تجربة/);assert.match(s,/الكمية 1 ← 10/);assert.match(s,/إجمالي الفاتورة 640 ← 1,900/);assert.match(s,/الرصيد/);
 assert.ok(await fits(page));await shot(page,'five-fix-phone');
 await page.fill(c+' [data-op-f="q"]','1');assert.match(await says(page,c),/نفس الكمية/);assert.ok(await off(page,c));
 await page.fill(c+' [data-op-f="q"]','2');assert.match(await says(page,c),/إجمالي الفاتورة 640 ← 780/);
 assert.deepEqual(await writes(page),[]);await go(page,c);
 let t=await rowsOf(page,'ar_item_ops');assert.deepEqual([t.length,t[0].kind,t[0].args],[1,'invqty',{move:900,x:LATER,from:1,to:2}]);
 // two lines of the same item: he chooses which; the one with a bonus is not the robot's
 const d=await propose(page,{kind:'fixinv',do:'qty',move:901,item:1060,q:4});assert.match(await says(page,d),/في أكتر من سطر/);assert.ok(await off(page,d));
 await page.selectOption(d+' [data-op-f="l"]','1');assert.match(await says(page,d),/بونص أو أجزاء/);
 await page.selectOption(d+' [data-op-f="l"]','0');assert.equal(await off(page,d),false);assert.match(await says(page,d),/الكمية 3 ← 4/);
 // an item that is not on the invoice
 const e=await propose(page,{kind:'fixinv',do:'qty',move:900,item:5,q:4});assert.match(await says(page,e),/الصنف ده مش على الفاتورة دي/);
});

run('Ask ops: a discount on a saved invoice. The cost and the total before and after are shown, the same one or an odd one is refused, and the labels are not sent again',async({page})=>{
 await start(page);
 const c=await propose(page,{kind:'fixinv',do:'disc',move:900,item:1060,q:50},'خصم صنف تجربة 50 مش 33.33');
 assert.match(await says(page,c),/✏️ تصليح فاتورة شراء/);assert.match(await says(page,c),/الخصم 33\.33% ← 50%/);assert.match(await says(page,c),/تكلفة العلبة 140 ← 105/);assert.match(await says(page,c),/إجمالي الفاتورة 640 ← 605/);assert.match(await says(page,c),/اللواصق مش بتتبعت تاني/);
 assert.ok(await fits(page));await shot(page,'fix-disc-phone');
 await page.fill(c+' [data-op-f="d"]','');assert.match(await says(page,c),/اكتب الخصم من 0 لـ 100/);assert.ok(await off(page,c));
 await page.fill(c+' [data-op-f="d"]','33.33');assert.match(await says(page,c),/ده نفس الخصم المتسجل/);assert.ok(await off(page,c));
 await page.fill(c+' [data-op-f="d"]','120');assert.ok(await off(page,c));
 await page.fill(c+' [data-op-f="d"]','21.3457');assert.equal(await off(page,c),false);assert.match(await says(page,c),/الخصم 33\.33% ← 21\.3457%/);
 assert.deepEqual(await writes(page),[]);await go(page,c);
 const t=await rowsOf(page,'ar_item_ops');assert.deepEqual([t.length,t[0].kind,t[0].args],[1,'invdisc',{move:900,x:LATER,from:33.33,to:21.3457}]);
 assert.match(await says(page,c),/الخصم 33\.33% ← 21\.3457%/);
 await set(page,1,{status:'done'});await wait(page,c,/خلصت في فارمافلاي ✓/);
 // the line with a bonus is not the robot's
 const d=await propose(page,{kind:'fixinv',do:'disc',move:901,item:1060,x:LATER,q:10});assert.match(await says(page,d),/بونص أو أجزاء/);assert.ok(await off(page,d));
});

run('Ask ops: an expiry on a saved invoice. Old and new are shown and the total stays; one that was sold from, has a return mark or has no expiry is refused',async({page})=>{
 await start(page);
 const NEW=ym(20);
 const c=await propose(page,{kind:'fixinv',do:'exp',move:900,item:1060,to:NEW},'صلاحية صنف تجربة غلط');
 const s=await says(page,c);assert.match(s,new RegExp('الصلاحية '+my(LATER)+' ← '+my(NEW)));assert.match(s,/إجمالي الفاتورة زي ما هو/);assert.match(s,/اللواصق مش بتتبعت تاني/);
 assert.ok(await fits(page));await shot(page,'fix-exp-phone');
 await page.fill(c+' [data-op-f="e"]',my(LATER));assert.match(await says(page,c),/دي نفس الصلاحية المتسجلة/);assert.ok(await off(page,c));
 await page.fill(c+' [data-op-f="e"]','13/2029');assert.match(await says(page,c),/اكتب الصلاحية شهر\/سنة/);assert.ok(await off(page,c));
 await page.fill(c+' [data-op-f="e"]',my(ym(-2)));assert.match(await says(page,c),/منتهية/);assert.equal(await off(page,c),false);
 await page.fill(c+' [data-op-f="e"]',my(NEW));assert.deepEqual(await writes(page),[]);await go(page,c);
 const t=await rowsOf(page,'ar_item_ops');assert.deepEqual([t.length,t[0].kind,t[0].args],[1,'invexp',{move:900,x:LATER,to:NEW}]);
 // three boxes came with this expiry and less than that is left of it
 const d=await propose(page,{kind:'fixinv',do:'exp',move:901,item:1060,x:SOON,to:NEW});assert.match(await says(page,d),/خرج منه بالصلاحية القديمة/);assert.ok(await off(page,d));
 const e=await propose(page,{kind:'fixinv',do:'exp',move:900,item:7,to:NEW});assert.match(await says(page,e),/متسجل من غير صلاحية/);assert.ok(await off(page,e));
 await page.evaluate((x)=>{window.__tables.ar_return_marks.push({id:'m9',move_id:900,item_id:1060,expiry:x+'-01',units:2,k:2,status:'marked',robot_state:null})},LATER);
 const g=await propose(page,{kind:'fixinv',do:'exp',move:900,item:1060,to:NEW});assert.match(await says(page,g),/عليه علامة مرتجع/);assert.ok(await off(page,g));
});

run('Ask ops: an expiry on a saved invoice while the dates file cannot be read: nothing is claimed about boxes sold, the laptop looks again itself',async({page})=>{
 await start(page);
 await page.evaluate(()=>{delete window.__storage['count/stock.json']});
 const c=await propose(page,{kind:'fixinv',do:'exp',move:900,item:1060,to:ym(20)});
 assert.doesNotMatch(await says(page,c),/خرج منه/);assert.match(await says(page,c),new RegExp(my(ym(20))));assert.equal(await off(page,c),false);
});

run('Ask ops: a return mark on a saved invoice: the whole line by itself or the number he says; taken off here while the robot has not entered it, by the robot after',async({page})=>{
 await start(page);
 const c=await propose(page,{kind:'fixinv',do:'return',move:901,item:1060,x:SOON},'رجّع صنف تجربة من الفاتورة');
 assert.equal(await page.$eval(c+' [data-op-f="q"]',(b)=>b.value),'3');await page.fill(c+' [data-op-f="q"]','4');assert.match(await says(page,c),/أكتر من اللي على الفاتورة/);
 await page.fill(c+' [data-op-f="q"]','1');await page.fill(c+' [data-op-f="w"]','1');await shot(page,'five-return-phone');await go(page,c);
 let m=await rowsOf(page,'ar_return_marks');assert.deepEqual([m.length,m[0].units,m[0].expiry.slice(0,7)],[1,3,SOON]);
 const d=await propose(page,{kind:'fixinv',do:'unreturn',move:901,item:1060,x:SOON},'شيل المرتجع');await go(page,d);assert.match(await says(page,d),/اتشالت العلامة ✓/);
 assert.equal((await rowsOf(page,'ar_return_marks'))[0].status,'cancelled');assert.equal((await rowsOf(page,'ar_item_ops')).length,0);
 const e=await propose(page,{kind:'fixinv',do:'unreturn',move:901,item:1060,x:SOON},'شيله تاني');await go(page,e);
 const t=await rowsOf(page,'ar_item_ops');assert.deepEqual([t[0].kind,t[0].args],['unreturn',{move:901,x:SOON}],'it is in PharmaFly already: the robot takes it off');
});

run('Ask ops: a purchase invoice. All that wait are shown, one with a question for him is not approved and opens its page, the approval is taken back while nobody started',async({page})=>{
 await start(page);
 const c=await propose(page,{kind:'invoice'},'إيه الفواتير المستنية');
 let s=await says(page,c);assert.match(s,/🧾 فاتورة شراء/);assert.match(s,/777001/);assert.match(s,/777002/);assert.match(s,/فيها 1 سؤال ليك/);assert.match(s,/افتح مراجعة الفواتير/);
 assert.ok(await fits(page));await shot(page,'five-invoice-phone');
 await go(page,c);let t=await rowsOf(page,'ar_invoice_reviews');assert.deepEqual(t.map((x)=>x.status),['approved','held'],'the one that asks him something stays');
 s=await says(page,c);assert.match(s,/وافقت عليها ✓/);assert.doesNotMatch(s,/777002/);
 await page.click(c+' [data-op-undo]');await page.click(c+' [data-op-undo]');await wait(page,c,/رجعت مستنية موافقتك/);assert.equal((await rowsOf(page,'ar_invoice_reviews'))[0].status,'ready');
 await page.evaluate(()=>{window.__tables.ar_invoice_reviews[0].status='entered'});
 const d=await propose(page,{kind:'invoice',ids:[21]});assert.match(await says(page,d),/خلصت في فارمافلاي ✓/);assert.ok(!(await page.$(d+' [data-op-go]')),'entered already: nothing to press');
});

run('Ask ops: a message. On his own page when he has a conversation there, said honestly whether a notification reached him, never twice; WhatsApp and his press for the rest',async({page})=>{
 await start(page);await page.evaluate(()=>{window.__tables.ar_customer_phones=[{customer_id:102,phone:'201000000000',contact_name:''}];window.__wa=[];window.AskerApp.openWhatsApp=(t,p)=>{window.__wa.push([t,p])}});
 const c=await propose(page,{kind:'message',customers:[101],text:'الدوا بتاعك وصل'},'ابعت لعميل تجربة إن الدوا وصل');
 let s=await says(page,c);assert.match(s,/💬 رسالة لعميل/);assert.match(s,/السيستم بيبعتها/);assert.match(s,/على صفحة حسابه/);assert.equal(await page.$eval(c+' [data-op-go]',(b)=>b.textContent.trim()),'ابعت');
 assert.ok(await fits(page));await shot(page,'five-message-phone');assert.deepEqual(await rowsOf(page,'ar_chat_messages'),[]);
 await lose(page,'ar_chat_reply','after');await page.click(c+' [data-op-go]');await page.waitForSelector(c+' .ak-res',{timeout:20000});
 const t=await rowsOf(page,'ar_chat_messages');assert.deepEqual([t.length,t[0].chat_id,t[0].body],[1,'c1','الدوا بتاعك وصل'],'found, not sent again');assert.match(await says(page,c),/وصله إشعار/);
 await page.evaluate(()=>{window.__told=0});
 const d=await propose(page,{kind:'message',customers:[101],text:'تجربة تانية'});await go(page,d);assert.match(await says(page,d),/هيشوفها أول ما يفتح صفحته/);
 // no conversation of his own (somebody of his house has one): WhatsApp opens and he presses send
 const e=await propose(page,{kind:'message',customers:[102],text:'أهلا'});s=await says(page,e);assert.match(s,/مالوش محادثة مفتوحة/);assert.doesNotMatch(s,/السيستم بيبعتها/);await go(page,e);
 assert.deepEqual(await page.evaluate(()=>window.__wa),[['أهلا','201000000000']]);assert.equal((await rowsOf(page,'ar_chat_messages')).length,2);
});

run('Ask ops: an operation of the robot that waits is cancelled from the chat',async({page})=>{
 await start(page);await page.evaluate(()=>{window.__tables.ar_item_ops=[{id:4,kind:'barcode',item_id:1060,item_name:'ITEM ONE 14TAB',qty:12,args:{},status:'pending',why:null}]});
 const c=await propose(page,{kind:'cancel',what:'op',id:4},'الغي الباركود');assert.match(await says(page,c),/طباعة باركود/);assert.match(await says(page,c),/ITEM ONE/);
 await go(page,c);assert.equal((await rowsOf(page,'ar_item_ops'))[0].status,'cancelled');
});

// most of the shortages have no stock, and the stock table holds only what has some: such an item is found by its name (2026-12-31, the first look at the live cards)
run('Ask ops: an item with no stock. It comes off the general shortages, goes on the order, and its stock is corrected with its own parts; its stock is never said as a number',async({page})=>{
 await start(page);
 await page.evaluate(()=>{
  const T=window.__tables;T.ar_store_items=[{id:8,name:'ZERO ITEM 20TAB',arabic_name:'صنف خلصان',price:44},{id:9,name:'OLD ITEM',arabic_name:null,price:9}];
  const f=JSON.parse(window.__storage['count/stock.json']);f.z=[{i:8,n:'ZERO ITEM 20TAB',sp:44,p:2,e:false}];window.__storage['count/stock.json']=JSON.stringify(f);
  const b=window.AskerAlerts.data().bags;b.gs=['8'];b.all.push({id:'gs',name:'النواقص العامة'});window.AskerAlerts.data=()=>({bags:b});
 });
 const c=await propose(page,{kind:'unshort',items:[8]},'شيل صنف خلصان من النواقص'),s=await says(page,c);
 assert.match(s,/صنف خلصان مش في قايمة الرصيد/);assert.match(s,/متسجّل في: النواقص العامة/);assert.doesNotMatch(s,/الرصيد \d|مش في النواقص/);
 assert.deepEqual(await writes(page),[]);assert.ok(await fits(page));await shot(page,'five-zero-phone');
 await go(page,c);assert.deepEqual((await rowsOf(page,'ar_item_ops')).map((x)=>[x.kind,x.item_id,x.item_name]),[['unshort',8,'ZERO ITEM 20TAB']]);
 const p=await propose(page,{kind:'po',lines:[{i:8,q:3},{i:1060,q:2}]});assert.match(await says(page,p),/صنف خلصان مش في قايمة الرصيد .*صنف تجربة الرصيد 4/);
 await go(page,p);assert.deepEqual((await rowsOf(page,'ar_po_items')).map((x)=>[x.item_id,x.item_name,x.qty]),[[8,'ZERO ITEM 20TAB',3],[1060,'ITEM ONE 14TAB',2]],'the order he named');
 const k=await propose(page,{kind:'stock',lines:[{i:8,to:1,u:'pack'},{i:9,to:1,u:'pack'}]});
 assert.ok(await page.$(k+' [data-op-f="w0"]'),'a split item asks for its units too');assert.ok(!(await page.$(k+' [data-op-f="q1"]')),'one the count file does not know is not corrected here');
 assert.match(await says(page,k),/الصنف ده بيتظبط من شاشة الجرد/);
});
