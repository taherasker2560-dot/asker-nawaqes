// The cards of «اسأل السيستم», part two (the first is ask-ops.spec.cjs): what must never happen twice. A lost answer is looked for before anything is said, the same order or
// the same stock correction is stopped, a cancelled one leaves nothing for the robot to type, and what closed meanwhile is said. Made-up data only: the repository is public.
const {run,assert,ym,my,boot,propose,says,rowsOf,off,go,shot,lose,wait,LATER,robotOps}=require('./ask-ops-kit.cjs');

run('Ask ops: a lost answer is never «not done». It is looked for first: found = shown as done, not found = he may press again; two cards of the same payment, or the same order, are never two',async({page})=>{
 await boot(page);
 // done, and its answer lost: found, once
 await lose(page,'ar_pay_order_save','after');
 let c=await propose(page,{kind:'pay',to:'vendor',party:[31],box:4,amount:700});await page.click(c+' [data-op-go]');await wait(page,c,/الروبوت هياخدها في أقل من دقيقة/);
 assert.equal((await rowsOf(page,'ar_pay_orders')).length,1);assert.equal(await page.$(c+' [data-op-go]'),null);
 // never arrived: said so, and a second press does it
 await lose(page,'ar_pay_order_save','before');
 c=await propose(page,{kind:'pay',to:'expense',party:[5],box:4,amount:90});await page.click(c+' [data-op-go]');await wait(page,c,/اتأكدت: ما وصلتش السيستم/);
 assert.equal((await rowsOf(page,'ar_pay_orders')).length,1);await go(page,c);assert.equal((await rowsOf(page,'ar_pay_orders')).length,2);
 // the net stays down: the card says it does not know, offers no «نفّذ», and finds it when the net is back
 await lose(page,'ar_transfer_request','after');
 c=await propose(page,{kind:'transfer',from:4,to:1,amount:200});await page.click(c+' [data-op-ok="drawer"]');
 await page.evaluate(()=>{const R=window.__fakeRpcs,f=R.ar_transfer_request;R.ar_transfer_request=(a)=>{const r=f(a);localStorage.setItem('__fakeFail','ar_transfers');return r}});
 await page.click(c+' [data-op-go]');await wait(page,c,/ولسه معرفش وصلت ولا لأ/);await shot(page,'ops-lost-phone');assert.equal(await page.$(c+' [data-op-go]'),null);
 await page.evaluate(()=>localStorage.removeItem('__fakeFail'));await page.click(c+' [data-op-look]');await wait(page,c,/اتبعت للروبوت ✓/);
 assert.equal((await rowsOf(page,'ar_transfers')).length,1);
 // two cards of the same order: the second one asks
 const a=await propose(page,{kind:'pay',to:'vendor',party:[31],box:4,amount:55}),b=await propose(page,{kind:'pay',to:'vendor',party:[31],box:4,amount:55});
 await go(page,a);await page.click(b+' [data-op-go]');await page.waitForSelector(b+' [data-op-ok="again"]');assert.equal((await rowsOf(page,'ar_pay_orders')).length,3,'he is asked before a second one');
 // and of the same customer's payment
 const p=await propose(page,{kind:'payment',customers:[101],amount:60}),q=await propose(page,{kind:'payment',customers:[101],amount:60});
 await go(page,p);await page.click(q+' [data-op-go]');await page.waitForSelector(q+' [data-op-ok="again"]');assert.equal((await rowsOf(page,'ar_temp_sales')).filter((r)=>r.kind==='payment').length,1);
 await page.click(q+' [data-op-ok="again"]');await go(page,q);assert.equal((await rowsOf(page,'ar_temp_sales')).filter((r)=>r.kind==='payment').length,2,'his word');
});

run('Ask ops: stock is never corrected twice; a cancelled correction leaves nothing behind; what closed meanwhile is said; odd numbers are refused; a return shows the date it sends',async({page})=>{
 await boot(page);
 // two cards drawn before either is pressed
 const op={kind:'stock',lines:[{i:7,to:6}]},a=await propose(page,op),b=await propose(page,op);
 await go(page,a);await page.click(b+' [data-op-go]');await wait(page,b,/لسه مفتوح عند الروبوت/);await shot(page,'ops-hold-phone');assert.ok(await off(page,b));
 assert.equal((await rowsOf(page,'ar_count_apply')).length,1);assert.equal((await rowsOf(page,'ar_count_entries')).length,1);
 // cancelled: the difference is closed too, so «ظبط الفروقات» cannot type it later
 await page.evaluate(()=>{window.__fakeRpcs.ar_count_apply_cancel=(x)=>{window.__tables.ar_count_apply.find((r)=>r.entry_id===x.p_id).status='cancelled';return {ok:true}}});
 await page.click(a+' [data-op-undo]');await page.click(a+' [data-op-undo]');await wait(page,a,/اتلغت/);assert.deepEqual((await rowsOf(page,'ar_count_entries')).map((e)=>e.status),['cancelled']);
 // typed after the file was made: its stock here is old
 await page.evaluate(()=>{Object.assign(window.__tables.ar_count_apply[0],{item_id:7,status:'done',done_at:new Date().toISOString()})});
 let c=await propose(page,op);assert.match(await says(page,c),/ورصيده هنا ما اتحدثش/);assert.ok(await off(page,c));
 // the server refused: nothing stays behind either
 await page.evaluate(()=>{window.__fakeRpcs.ar_count_apply_request=()=>({ok:false,error:'ids'})});
 c=await propose(page,{kind:'stock',lines:[{i:1060,d:1,x:LATER}]});await page.click(c+' [data-op-go]');await wait(page,c,/ما اتنفذتش/);
 assert.ok((await rowsOf(page,'ar_count_entries')).every((e)=>e.status==='cancelled'));
 // «1.5» and «-3» are not counts
 for(const v of ['1.5','-3']){await page.fill(c+' [data-op-f="q0"]',v);assert.match(await says(page,c),/اكتب الكمية/);assert.ok(await off(page,c),v)}
 c=await propose(page,{kind:'sale',lines:[{i:7,q:1}]});await page.fill(c+' [data-op-f="q0"]','1.5');assert.ok(await off(page,c),'never 15');await page.fill(c+' [data-op-f="q0"]','2');assert.equal(await off(page,c),false);
 // the order line was closed by an invoice after the card was drawn: a new line, not a silent «اتضاف»
 await page.evaluate(()=>{window.__tables.ar_po_items=[{id:50,item_id:7,qty:2,status:'open'}]});
 c=await propose(page,{kind:'po',lines:[{i:7,q:5}]});await page.evaluate(()=>{window.__tables.ar_po_items[0].status='received'});await go(page,c);
 assert.deepEqual((await rowsOf(page,'ar_po_items')).map((r)=>[r.qty,r.status]),[[2,'received'],[5,'open']]);
 // the limit: one that waits gives its place to the new number; not while the robot types it; what the robot wrote is the limit now, before the customers' list comes
 await robotOps(page);const lim=async()=>(await rowsOf(page,'ar_item_ops')).map((r)=>[r.args.from,r.args.to,r.status]),state=(o)=>page.evaluate((x)=>Object.assign(window.__tables.ar_item_ops.slice(-1)[0],x),o);
 c=await propose(page,{kind:'limit',customers:[101],amount:1500});await go(page,c);
 c=await propose(page,{kind:'limit',customers:[101],amount:2000});assert.match(await says(page,c),/فيه طلب حد 1,500 ج لسه ما اتنفذش، وهيتبدل بده/);await go(page,c);assert.deepEqual(await lim(),[[1000,1500,'cancelled'],[1000,2000,'pending']]);
 await state({status:'running'});c=await propose(page,{kind:'limit',customers:[101],amount:3000});assert.match(await says(page,c),/الروبوت بيكتب له حد دلوقتي/);await page.click(c+' [data-op-go]');await page.waitForFunction((x)=>!document.querySelector(x+' [data-op-go]').disabled,c);assert.equal((await lim()).length,2,'not while the robot types');const held=c;
 await state({status:'done',done_at:new Date().toISOString()});c=await propose(page,{kind:'limit',customers:[101],amount:2000});assert.match(await says(page,c),/الحد دلوقتي 2,000 ج/);assert.match(await says(page,c),/ده نفس الحد/);assert.ok(await off(page,c));
 // the card that was held: read again on his press, the new limit is shown, and only a second press sends it
 await page.click(held+' [data-op-go]');await wait(page,held,/حده اتغيّر من ساعة ما الكارت اتفتح/);assert.match(await says(page,held),/الحد دلوقتي 2,000 ج/);assert.equal((await lim()).length,2);
 await page.fill(c+' [data-op-f="amount"]','0');await go(page,c);assert.deepEqual((await lim()).slice(-1),[[2000,0,'pending']],'0 = no limit');
 // his limit changed on another phone after the card was drawn: refused, nothing sent
 c=await propose(page,{kind:'limit',customers:[102],amount:700});await page.evaluate(()=>{window.__tables.ar_customers.find((x)=>x.id===102).credit_limit=50});await page.click(c+' [data-op-go]');await wait(page,c,/حده اتغيّر من ساعة ما الكارت اتفتح/);assert.equal((await lim()).length,3);
 // and cancelled from the chat as the robot's other operations
 c=await propose(page,{kind:'cancel',what:'op',id:3});assert.match(await says(page,c),/حد جديد للعميل/);assert.match(await says(page,c),/الحد الجديد مالوش حد/);await go(page,c);assert.equal((await lim())[2][2],'cancelled');
 // cancelling what was just received is refused, never «اتلغت»
 await page.evaluate(()=>{window.__tables.ar_po_items=[{id:60,item_id:7,item_name:'NO DATE ITEM',qty:2,status:'open'}]});
 c=await propose(page,{kind:'cancel',what:'po',id:60});await page.evaluate(()=>{window.__tables.ar_po_items[0].status='received'});await page.click(c+' [data-op-go]');await wait(page,c,/اتقفلت قبل كده/);assert.equal(await page.$(c+' .ak-res'),null);
 // a return whose date is not in the stock: written in its box where he sees it, with a word about it
 const OUT=ym(8);c=await propose(page,{kind:'return',customers:[101],lines:[{i:1060,q:1,x:OUT}]});
 assert.equal(await page.$eval(c+' [data-op-f="x0"]',(x)=>x.value),'new');assert.equal(await page.$eval(c+' [data-op-f="n0"]',(x)=>x.value),my(OUT));assert.match(await says(page,c),/الصلاحية دي مش في الرصيد/);await shot(page,'ops-return-phone');
 await page.selectOption(c+' [data-op-f="x0"]',LATER);assert.doesNotMatch(await says(page,c),/مش في الرصيد/);await page.selectOption(c+' [data-op-f="x0"]','new');await page.fill(c+' [data-op-f="n0"]','');assert.ok(await off(page,c));
 await page.fill(c+' [data-op-f="n0"]',my(OUT));await go(page,c);assert.match(JSON.stringify((await rowsOf(page,'ar_temp_sales')).find((r)=>r.kind==='return').items),new RegExp(OUT));
});

run('Ask ops: a bill whose sending lost its answer is taken back from the server too, not only from the phone; one that never arrived is looked for twice before «اتلغت»',async({page})=>{
 await boot(page);
 // sends fail: done = the row did reach the server and only its answer was lost
 await page.evaluate(()=>{const c=window.AskerApp.client,f=c.from.bind(c);window.__down='done';c.from=(t)=>{const b=f(t);if(t!=='ar_temp_sales')return b;const u=b.upsert.bind(b);
  b.upsert=(v,o)=>{const w=window.__down;if(!w)return u(v,o);const lost={data:null,error:{message:'TypeError: Failed to fetch',code:''}},p=(w==='done'?Promise.resolve(u(v,o)):Promise.resolve()).then(()=>lost);p.select=()=>p;return p};return b}});
 let c=await propose(page,{kind:'payment',customers:[101],amount:40});await go(page,c);await wait(page,c,/متسجلة على الموبايل/);
 assert.deepEqual((await rowsOf(page,'ar_temp_sales')).map((r)=>r.status),['pending']);
 await page.click(c+' [data-op-undo]');await page.click(c+' [data-op-undo]');await wait(page,c,/اتلغت\./);
 assert.deepEqual((await rowsOf(page,'ar_temp_sales')).map((r)=>r.status),['cancelled'],'the robot will not type it');
 await page.evaluate(()=>{window.__down='no'});
 c=await propose(page,{kind:'payment',customers:[102],amount:41});await go(page,c);await wait(page,c,/متسجلة على الموبايل/);
 await page.click(c+' [data-op-undo]');await page.click(c+' [data-op-undo]');await wait(page,c,/بتأكد إنها ما وصلتش السيستم/);await wait(page,c,/اتلغت\./);
 assert.equal((await rowsOf(page,'ar_temp_sales')).length,1);assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('asker-ts-queue')||'[]').length),0);
});
