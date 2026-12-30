// «تصحيح حركة الخزنة» (owner 2026-12-30, mockups cash_fix_2026-12-30 / cash_fix_wide_2026-12-30, «أيوه، ابنيه»): the questions on top of «المدفوعات» (yes, no, taken back),
// the net in the tiles, on the move and in «الربح والهامش», the row on the home, a «دعم» tied by hand from «الخزن», the boxes unchanged, a refusal said in words, both widths.
// The server's functions are played here (the real ones: tests/cash-fixes-migration.cjs). Made-up boxes and numbers. SHOT_DIR=<folder> keeps pictures.
const {run,assert}=require('./harness.cjs');
const path=require('node:path');
const shot=async(page,name)=>{if(process.env.SHOT_DIR)await page.screenshot({path:path.join(process.env.SHOT_DIR,name+'.png'),fullPage:true})};
const texts=(page,sel)=>page.$$eval(sel,(b)=>b.map((x)=>{const w=document.createTreeWalker(x,NodeFilter.SHOW_TEXT),a=[];let n;while((n=w.nextNode()))a.push(n.nodeValue);return a.join(' ').replace(/\s+/g,' ').trim()}));
const setup=()=>{
 const T=window.__tables,p=(n)=>String(n).padStart(2,'0');
 const at=(ago,h,m,s)=>{const d=new Date(Date.now()-ago*864e5);return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(h)}:${p(m)}:${p(s||0)}`};
 T.ar_cash_accounts=[{id:3,name:'محفظة تجربة',type:0,balance:640,last_at:at(3,14,38)},{id:4,name:'احتياطي تجربة',type:1,balance:12000,last_at:at(2,21,15)}];
 T.ar_cash_cats=[{id:1,name:'مرتبات'}];T.ar_vendors=[];T.ar_pay_orders=[];T.ar_cash_fixes=[];
 T.ar_cash_moves=[
  {id:100,account_id:4,at:at(2,21,14,40),op:51,kind:'owner',amount:-1000,who:null,memo:'أحمد'},{id:101,account_id:4,at:at(2,21,15,5),op:50,kind:'other_in',amount:900,who:null,memo:null},
  {id:90,account_id:3,at:at(5,2,33),op:51,kind:'owner',amount:-612,who:null,memo:'اشتراك'},{id:91,account_id:3,at:at(5,2,34),op:50,kind:'other_in',amount:90.25,who:null,memo:null},{id:92,account_id:3,at:at(5,2,34),op:50,kind:'other_in',amount:171.35,who:null,memo:null},{id:93,account_id:3,at:at(5,2,35),op:50,kind:'other_in',amount:48,who:null,memo:null},
  {id:80,account_id:4,at:at(8,22,41),op:1001,kind:'expense',amount:-245,who:'مرتبات',memo:'شهر'},{id:81,account_id:4,at:at(8,22,45),op:50,kind:'other_in',amount:100,who:null,memo:null},
  {id:85,account_id:4,at:at(4,17,52),op:51,kind:'owner',amount:-575,who:null,memo:'عربون'},{id:86,account_id:4,at:at(4,19,26),op:51,kind:'owner',amount:-260,who:null,memo:'عربون'},{id:87,account_id:4,at:at(4,21,0),op:9,kind:'vendor',amount:-700,who:'مخزن تجربة',memo:null},
  {id:95,account_id:3,at:at(3,14,38),op:50,kind:'other_in',amount:185,who:null,memo:null}];
 const N=(v)=>Math.round(v*100)/100,M=()=>T.ar_cash_moves,F=()=>T.ar_cash_fixes,back=(id)=>F().filter((f)=>f.answer==='yes'&&f.out_id===id).reduce((s,f)=>s+M().find((m)=>m.id===f.in_id).amount,0);
 window.__setCalls=[];
 window.__fakeRpcs=Object.assign(window.__fakeRpcs||{},{
  ar_cash_fix_asks:()=>{const out={},ms=(x)=>new Date(x.at).getTime();
   for(const i of M().filter((m)=>m.op===50&&!m.memo&&!F().some((f)=>f.in_id===m.id)).sort((a,b)=>ms(a)-ms(b)||a.id-b.id)){
    const o=M().filter((m)=>['owner','expense'].includes(m.kind)&&m.account_id===i.account_id&&ms(m)<=ms(i)&&ms(i)-ms(m)<=6e5&&-m.amount-back(m.id)-((out[m.id]||{}).back||0)>=i.amount).sort((a,b)=>ms(b)-ms(a))[0];if(!o)continue;
    const g=out[o.id]=out[o.id]||{out:{...o,net:N(-o.amount-back(o.id))},back:0,ins:[]};g.back=N(g.back+i.amount);g.ins.push({id:i.id,at:i.at,amount:i.amount})}
   return Object.values(out).sort((a,b)=>b.out.at.localeCompare(a.out.at))},
  ar_cash_fix_set:(a)=>{window.__setCalls.push([a.p_in,a.p_out,a.p_answer]);if(window.__refuse){const e=window.__refuse;window.__refuse=null;return {ok:false,error:e}}
   T.ar_cash_fixes=F().filter((f)=>!a.p_in.includes(f.in_id));if(a.p_answer!=='undo')for(const i of a.p_in)T.ar_cash_fixes.push({in_id:i,out_id:a.p_out,answer:a.p_answer,at:new Date().toISOString()});return {ok:true}}});
};
const tiles=(page)=>texts(page,'#pyMain .py-tile b');
run('Cash correction: asked in «المدفوعات», counted only after his yes, taken back, refused, tied by hand from «الخزن», the same number in «الربح والهامش»',async({page,base})=>{
 await page.evaluate(setup);await page.evaluate(()=>window.AskerNotify.tick());
 // a line on the home; it neither rings nor puts a red number on the tab
 assert.match((await texts(page,'#todoList .todo-row')).join('|'),/3 فلوس رجعت للخزنة: تصحيح ولا فلوس تانية؟/);assert.ok(!(await page.$eval('[data-tab="pay"]',(b)=>b.dataset.badge)));
 await page.click('[data-group="accounts"]');await page.click('[data-tab="pay"]');await page.waitForSelector('#pyMain .fx-row[data-fx-ask]');
 // before he answers: the full amounts
 assert.deepEqual(await tiles(page),['700 ج','245 ج','2,447 ج']);
 assert.equal(await page.textContent('#pyMain .py-h .py-num'),'3');
 let q=await texts(page,'#pyMain [data-fx-ask]');assert.equal(q.length,2,'two on the phone, the rest by a press');
 assert.match(q[0],/^\d\d\/\d\d · 9:14 م · احتياطي تجربة لصاحب المنشأة · أحمد −1,000 رجعت لنفس الخزنة بعدها بدقيقة \+900 لو تصحيح، تتحسب 100 ج أيوه، تصحيح لأ، فلوس تانية$/);
 assert.match(q[1],/لصاحب المنشأة · اشتراك −612 رجعت لنفس الخزنة بعدها بدقيقة ، على 3 مرات \+309\.60 لو تصحيح، تتحسب 302\.40 ج/);
 await shot(page,'phone-asks');
 await page.click('#pyMain [data-fx-all]');q=await texts(page,'#pyMain [data-fx-ask]');assert.equal(q.length,3);assert.match(q[2],/مصروف · مرتبات · شهر −245 .*بعدها بـ 4 دقايق \+100 .*145 ج/);
 // yes: the tile, the move, and both ways back
 await page.click('#pyMain [data-fx-ask="100"] [data-fx-yes]');await page.waitForSelector('#pyMain [data-fx-move="100"]');
 assert.deepEqual(await page.evaluate(()=>window.__setCalls),[[[101],100,'yes']]);
 assert.deepEqual(await tiles(page),['700 ج','245 ج','1,547 ج']);assert.match((await texts(page,'#pyMain .py-tile'))[2],/5 مرة|4 مرة/);
 assert.match((await texts(page,'#pyMain [data-fx-move="100"]'))[0],/^لصاحب المنشأة · أحمد 100 ج \d\d\/\d\d · 9:14 م · احتياطي تجربة اتدخلت في فارمافلاي خرج 1,000 ورجع 900 · تصحيح أكّدته إنت رجّعها زي ما كانت$/);
 assert.match((await texts(page,'#pyMain .fx-said'))[0],/اتحسبت 100 ج بدل 1,000 ج\. رجّعها زي ما كانت صفحة «اليوم» بتتظبط مع تحديث اللاب الجاي\.$/);
 // three parts in one press
 await page.click('#pyMain [data-fx-ask="90"] [data-fx-yes]');await page.waitForSelector('#pyMain [data-fx-move="90"]');
 assert.deepEqual(await page.evaluate(()=>window.__setCalls[1]),[[91,92,93],90,'yes']);assert.deepEqual(await tiles(page),['700 ج','245 ج','1,237.40 ج']);
 await shot(page,'phone-yes');
 // no: nothing is taken off, and the question can come back
 await page.click('#pyMain [data-fx-ask="80"] [data-fx-no]');await page.waitForFunction(()=>!document.querySelector('#pyMain [data-fx-ask]'));
 assert.deepEqual(await tiles(page),['700 ج','245 ج','1,237.40 ج']);assert.match((await texts(page,'#pyMain .fx-said'))[0],/^اتسجّلت إنها فلوس تانية، ومش هتتخصم\. رجّع السؤال$/);
 await page.click('#pyMain .fx-said [data-fx-undo]');await page.waitForSelector('#pyMain [data-fx-ask="80"]');assert.equal((await texts(page,'#pyMain .fx-said')).length,0);
 // a refusal is said in words and nothing changes
 await page.evaluate(()=>{window.__refuse='answered'});await page.click('#pyMain [data-fx-ask="80"] [data-fx-yes]');await page.waitForFunction(()=>/مربوطة بحركة تانية/.test(document.getElementById('pyStatus').textContent));assert.ok(await page.$('#pyMain [data-fx-ask="80"]'));
 await page.click('#pyMain [data-fx-ask="80"] [data-fx-yes]');await page.waitForSelector('#pyMain [data-fx-move="80"]');assert.deepEqual(await tiles(page),['700 ج','145 ج','1,237.40 ج']);assert.equal((await page.textContent('#pyStatus')).trim(),'');
 // back as it was, from the move itself
 await page.click('#pyMain [data-fx-move="90"] [data-fx-undo]');await page.waitForSelector('#pyMain [data-fx-ask="90"]');assert.deepEqual(await tiles(page),['700 ج','145 ج','1,547 ج']);
 await page.click('#pyMain [data-fx-ask="90"] [data-fx-yes]');await page.waitForSelector('#pyMain [data-fx-move="90"]');

 // the corrections did not load: the page still opens, keeps what it had and says so
 await page.evaluate(()=>{localStorage.setItem('__fakeFail','ar_cash_fixes')});await page.click('#pyRefresh');await page.waitForFunction(()=>/تصحيحات الخزنة ما اتحمّلتش/.test(document.getElementById('pyStatus').textContent));assert.ok(await page.isVisible('#pyNew'));assert.deepEqual(await tiles(page),['700 ج','145 ج','1,237.40 ج']);
 await page.evaluate(()=>{localStorage.removeItem('__fakeFail')});await page.click('#pyRefresh');await page.waitForFunction(()=>!document.getElementById('pyStatus').textContent.trim());

 // ---------- «الخزن»: the balances and both moves stay; the marks; one tied by hand ----------
 await page.click('[data-tab="cash"]');await page.waitForSelector('#csList .cs-box');assert.match(await page.textContent('#csList [data-cs-open="4"]'),/12,000 ج/);
 await page.click('#csList [data-cs-open="4"]');await page.waitForSelector('#csStatement .cs-move');
 let r=await texts(page,'#csStatement .cs-move');
 assert.match(r[0],/^9:15 م دعم من صاحب المنشأة تصحيح أكّدته إنت · لصاحب المنشأة · أحمد · \d\d\/\d\d · 9:14 م رجّعها زي ما كانت \+900 12,000$/);
 assert.match(r[1],/^9:14 م لصاحب المنشأة أحمد رجع منها 900 ج · تصحيح أكّدته إنت −1,000 11,100$/);
 await page.click('#csStatement [data-cs-back]');await page.click('#csList [data-cs-open="3"]');await page.waitForSelector('#csStatement [data-fx-link="95"]');
 await page.click('#csStatement [data-fx-link="95"]');await page.waitForSelector('#csStatement .fx-pick');
 // only moves before it that hold the amount, any box, newest first, never a supplier's payment
 let c=await texts(page,'#csStatement .fx-pick');assert.deepEqual(c.map((x)=>x.replace(/\d\d\/\d\d/,'D')).sort(),['لصاحب المنشأة · عربون D · 5:52 م · احتياطي تجربة 575 ج','لصاحب المنشأة · عربون D · 7:26 م · احتياطي تجربة 260 ج','لصاحب المنشأة · اشتراك D · 2:33 ص · محفظة تجربة 302.40 ج'].sort());
 assert.ok(await page.$eval('#csStatement [data-fx-ok]',(b)=>b.disabled));
 await page.click('#csStatement [data-fx-pick="86"]');assert.match((await texts(page,'#csStatement .fx-sum'))[0],/^تتحسب 75 ج بدل 260 ج$/);await shot(page,'phone-link');
 await page.evaluate(()=>{window.__refuse='too_big'});await page.click('#csStatement [data-fx-ok]');await page.waitForSelector('#csStatement .fx-pickbox .status.bad');assert.match(await page.textContent('#csStatement .fx-pickbox .status.bad'),/أكبر من اللي فاضل/);
 await page.click('#csStatement [data-fx-ok]');await page.waitForFunction(()=>!document.querySelector('.fx-pickbox'));
 assert.deepEqual(await page.evaluate(()=>window.__setCalls.at(-1)),[[95],86,'yes']);assert.match((await texts(page,'#csStatement .fx-said'))[0],/^اتربطت، وبتتحسب 75 ج\. صفحة «اليوم» بتتظبط مع تحديث اللاب الجاي\.$/);
 r=await texts(page,'#csStatement .cs-move');assert.match(r[0],/2:38 م دعم من صاحب المنشأة تصحيح أكّدته إنت · لصاحب المنشأة · عربون · \d\d\/\d\d · 7:26 م رجّعها زي ما كانت \+185 640/);
 await page.click('#csStatement [data-fx-undo="95"]');await page.waitForSelector('#csStatement [data-fx-link="95"]');await page.click('#csStatement [data-fx-link="95"]');await page.waitForSelector('#csStatement .fx-pick');await page.click('#csStatement [data-fx-cancel]');assert.ok(!(await page.$('.fx-pickbox')));

 // ---------- «الربح والهامش»: the same net, and what was taken off ----------
 await page.evaluate(()=>{const p=(n)=>String(n).padStart(2,'0'),days={};for(let i=0;i<30;i++){const d=new Date(Date.now()-i*864e5),k=`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;days[k]={date:k,net_sales:1000,items_revenue:1000,cost:800,profit:200,margin:20,tickets:5,credit:{},hours:[],boxes:[{id:4,name:'احتياطي تجربة',in:900,out:1000,balance:null}],expenses:i===8?[{name:'مرتبات',amount:145}]:[],supplier_paid:0,owner_out:i===2?100:0,fixed:{owner:i===2?900:0,expenses:i===8?100:0},purchases:{},below_cost:{n:0,lines:[]}}}
  const t=Object.keys(days)[0];window.__storage=window.__storage||{};window.__storage['day/day.json']=JSON.stringify({v:2,generated_at:new Date().toISOString(),data_at:t+' 10:00:00',today:t,days,closes:{}})});
 await page.evaluate(()=>window.AskerApp.showTab('profit'));await page.waitForSelector('#pfMain');await page.evaluate(()=>window.AskerProfit.setKey('30'));await page.waitForSelector('#pfMain [data-pf-own]');
 assert.match((await texts(page,'#pfMain [data-pf-own]'))[0],/مسحوبات صاحب المنشأة لوحدها، مش مصروف بعد خصم 1,209\.6 رجعت للخزنة 1,237/);assert.match((await texts(page,'#pfMain [data-pf-head="0"]'))[0],/مرتبات بعد خصم 100 رجعت للخزنة 145/);
 await shot(page,'phone-profit');
 await page.click('#pfMain [data-pf-own]');await page.waitForSelector('#pfRows .dy-tk');assert.match((await texts(page,'#pfRows'))[0],/خرج 1,000 ورجع 900/);
 // «اليوم»: the net of that day, and what came back
 await page.evaluate(()=>window.AskerApp.showTab('day'));await page.evaluate(()=>{const p=(n)=>String(n).padStart(2,'0'),d=new Date(Date.now()-2*864e5);return window.AskerDay.show(`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`)});
 await page.waitForFunction(()=>/سحب المالك: 100 \(بعد خصم 900 رجعت للخزنة\)/.test(document.getElementById('dyMain').textContent.replace(/\s+/g,' ')));await shot(page,'phone-day');

 // ---------- the computer: one line each, under its heads ----------
 await page.setViewportSize({width:1366,height:800});await page.goto(base+'asker-nawaqes-arabic.html?desk=1');await page.waitForSelector('html.desk-in #deskSide .dk-sec');
 await page.evaluate(setup);await page.evaluate(()=>window.AskerApp.showTab('pay'));await page.waitForSelector('#pyMain .fx-row[data-fx-ask]');
 assert.equal((await texts(page,'#pyMain [data-fx-ask]')).length,3);assert.ok(await page.isVisible('#pyMain .fx-top'));assert.ok(!(await page.isVisible('#pyMain .fx-bl')));
 const row=await page.$eval('#pyMain [data-fx-ask="100"]',(x)=>{const h=x.getBoundingClientRect().height,t=[...x.querySelectorAll('.fx-when,.fx-who,.fx-o,.fx-b,.fx-n,.fx-acts')].map((e)=>e.getBoundingClientRect()),h2=[...document.querySelectorAll('.fx-top span')].map((e)=>e.getBoundingClientRect().right);return {h,right:t.map((e)=>Math.round(e.right)),heads:h2.map(Math.round),fits:document.documentElement.scrollWidth<=document.documentElement.clientWidth}});
 assert.ok(row.h<80,'one line ('+row.h+')');assert.deepEqual(row.right,row.heads,'every value sits under its head');assert.ok(row.fits,'nothing spills sideways');
 await shot(page,'desk-asks');
 await page.click('#pyMain [data-fx-ask="100"] [data-fx-yes]');await page.waitForSelector('#pyMain [data-fx-move="100"]');assert.deepEqual(await tiles(page),['700 ج','245 ج','1,547 ج']);await shot(page,'desk-yes');
});
