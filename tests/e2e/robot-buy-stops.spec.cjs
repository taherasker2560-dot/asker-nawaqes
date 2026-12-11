// What the PURCHASE robot needs the owner to see (owner 2026-11-25, mockup mockups/robot_stops_on_review_2026-11-25, his «ابنيها»): when the robot on the laptop stops on an invoice, or types
// it all and waits for the check, the stop is a card at the top of «🧾 مراجعة الفواتير» (the same table as the sales robot's questions, job «purchases»), the invoice's own card says so,
// the home row + the ring + the sentence said out loud tell him, and a card the robot will not type (job «purchases_wait») is shown quietly (never rung). The sales box does not show them.
// Made-up suppliers and invoices only: the repository is public.
const {run,assert}=require('./harness.cjs');
const flat=(x)=>{const w=document.createTreeWalker(x,NodeFilter.SHOW_TEXT),a=[];let n;while((n=w.nextNode()))a.push(n.nodeValue);return a.join(' ').replace(/\s+/g,' ').trim()};
const texts=(page,sel)=>page.$$eval(sel,(b,f)=>b.map(new Function('x','return ('+f+')(x)')),flat.toString());
const seed=(page)=>page.evaluate(()=>{
 const mk=(id,ord,sup,no,total,status)=>({id,batch:'2026-11-25',ord,supplier:sup,doc_no:no,paper_date:'2026-11-24',total,photos:[],lines:[{n:1,paper:'دوا مثال',qty:2,disc:25,exp:'082029',id:101,name:'EXAMPLE 10MG 20 TAB',total}],notes:[],answers:{},owner_note:null,status,result:null,created_at:new Date().toISOString(),done_at:null});
 window.__tables.ar_invoice_reviews=[mk(31,1,'مورد أ','900001',100,'entering'),mk(32,2,'مورد ب','900002',200,'approved'),mk(33,3,'مورد ج','900003',300,'approved'),mk(34,4,'مورد د','900004',400,'ready')];
 window.__tables.ar_stock=[];window.__tables.ar_customers=[];window.__tables.ar_temp_sales=[];
 const at=(m)=>new Date(Date.now()-m*60000).toISOString();
 window.__tables.ar_robot_reports=[
  {id:7,created_at:at(30),job:'sales',ref_id:'x1',title:'بيعة 14 متجاوزة الحد',details:null,options:[],status:'open'},
  {id:22,created_at:at(20),job:'purchases_wait',ref_id:'card:32:needs_helper',title:'مورد ب 900002',details:'فيه صنف جديد من غير أمر تجهيز',options:[],status:'open'},
  {id:21,created_at:at(10),job:'purchases',ref_id:'card:31:stop',title:'مورد أ 900001',details:'السطر 7: الخصم على الشاشة 33 والمفروض 38\nمحادثة الفواتير ماسكاها ✓',options:[],status:'open'},
  {id:23,created_at:at(50),job:'purchases',ref_id:'card:33:stop',title:'مورد ج 900003',details:'اتحلّت',options:[],status:'done'}];
 window.__said=[];Object.defineProperty(window,'speechSynthesis',{value:{speak:(u)=>window.__said.push(u.text),getVoices:()=>[],cancel(){}},configurable:true});window.SpeechSynthesisUtterance=function(t){this.text=t};
});

run('Purchase robot stops: the home row, the ring and the sentence; the helper\'s waiting card never rings; the sales box does not show them',async({page})=>{
 await seed(page);
 await page.evaluate(()=>{localStorage.setItem('asker-notify-seen',JSON.stringify({robot:1,robotbuy:0}))});
 await page.evaluate(()=>window.AskerNotify.tick());
 await page.waitForFunction(()=>/الروبوت وقف عند فاتورة/.test(document.getElementById('todoList')?.textContent||''));
 const todo=await texts(page,'#todoList .todo-row');
 assert.ok(todo.some(x=>/^1\s*🤖 الروبوت محتاج رأيك/.test(x)),'the sales question still counts 1 (the purchase stops are not in it): '+todo.join('|'));
 assert.ok(todo.some(x=>/^1\s*🤖 الروبوت وقف عند فاتورة/.test(x)),'one stop counts, the helper\'s waiting card and the done one do not: '+todo.join('|'));
 await page.waitForFunction(()=>window.__said.includes('الروبوت وقف عند فاتورة'),null,{timeout:4000});
 assert.equal(await page.evaluate(()=>window.__said.includes('الروبوت محتاج رأيك')),false,'the sales robot did not ring: it had nothing new');
 // «البيع المؤقت»: only the sales robot's question
 await page.click('[data-group="sales"]');await page.click('.subbar [data-tab="tempsale"]');
 await page.waitForSelector('#rbBox:not(.hidden) .rb-card');
 assert.deepEqual(await page.$$eval('#rbBox .rb-card .rb-title',x=>x.map(e=>e.textContent)),['بيعة 14 متجاوزة الحد']);
},{home:true});

run('Purchase robot stops: the cards at the top of «مراجعة الفواتير», the invoice\'s chip, a tap opens its card, a finished stop goes',async({page})=>{
 await seed(page);
 await page.click('[data-pgroup="orders"]');await page.click('[data-tab="docs"]');await page.waitForSelector('#rvMain .rv-card');
 await page.waitForSelector('#rvStops .rb-card');
 // the stopped one first, then the helper's; the done one and the sales question are not here
 assert.deepEqual(await texts(page,'#rvStops .rb-title'),['🤖 الروبوت وقف عند فاتورة','🤖 الروبوت محتاج المساعد']);
 const d=await texts(page,'#rvStops .rb-details');
 assert.match(d[0],/مورد أ 900001/);assert.match(d[0],/السطر 7: الخصم على الشاشة 33 والمفروض 38/);assert.match(d[0],/محادثة الفواتير ماسكاها ✓/);
 assert.match(d[1],/مورد ب 900002/);assert.match(d[1],/فيه صنف جديد من غير أمر تجهيز/);
 // the box is above the invoices
 assert.equal(await page.evaluate(()=>{const s=document.getElementById('rvStops'),c=document.querySelector('#rvMain .rv-card');return !!(s.compareDocumentPosition(c)&Node.DOCUMENT_POSITION_FOLLOWING)}),true);
 // the invoices' own chips: the stop, the helper's wait, the others as before
 const chip=(id)=>page.$eval(`[data-rv="${id}"] .rv-chip`,x=>x.textContent.trim());
 assert.equal(await chip(31),'وقف عندها الروبوت');assert.equal(await chip(32),'مستنية المساعد');
 assert.equal(await chip(33),'اتوافق عليها، بتستنى اللاب','a card with no stop keeps its own words (its stop is done)');
 // a tap on the stop opens that invoice's card
 assert.equal(await page.$eval('[data-rv="31"]',x=>x.classList.contains('open')),false);
 await page.click('#rvStops [data-rv-stop="31"]');
 await page.waitForSelector('[data-rv="31"].open');
 // the laptop finishes the invoice: the stop is done and goes at the next look (and the chip goes back to its own words)
 await page.evaluate(()=>{window.__tables.ar_robot_reports.find(r=>r.id===21).status='done';return window.AskerInvReview.load()});
 await page.waitForFunction(()=>document.querySelectorAll('#rvStops .rb-card').length===1);
 assert.deepEqual(await texts(page,'#rvStops .rb-title'),['🤖 الروبوت محتاج المساعد']);
 assert.equal(await chip(31),'بتتدخل…');
 await page.evaluate(()=>{window.__tables.ar_robot_reports.find(r=>r.id===22).status='done';return window.AskerInvReview.load()});
 await page.waitForFunction(()=>!document.getElementById('rvStops'));
});

run('Purchase robot stops answered from the page: what happened, nothing saved, the helper, the screen picture, the buttons and their help, his words, the answered card, «off» and «on»',async({page})=>{
 await seed(page);
 await page.evaluate(()=>{
  const at=(m)=>new Date(Date.now()-m*60000).toISOString();
  window.__storage['robot/stop_31_20261126132900.json']=JSON.stringify({type:'image/jpeg',b64:'cGljdHVyZQ=='});
  window.__tables.ar_robot_reports=[
   {id:31,created_at:at(5),job:'purchases',ref_id:'card:31:stop',title:'مورد أ 900001',details:'التاريخ اتكتب غلط\nالمساعد: مش شغال من 10:41 ص\nSAFE:1\nSHOT:robot/stop_31_20261126132900.json',status:'open',
    options:[{key:'retry',label:'🔁 جرّب تاني'},{key:'manual',label:'🙋 أنا هدخلها بإيدي'},{key:'helper',label:'🧑‍💻 ابعتها للمساعد'},{key:'off',label:'⏸️ وقّف الروبوت'}]},
   {id:32,created_at:at(3),job:'purchases_wait',ref_id:'robot:off',title:'الروبوت',details:'مفيش فاتورة هتتكتب لوحدها.',status:'open',options:[{key:'on',label:'▶️ شغّل الروبوت'}]}];
  window.__answers=[];
  window.__fakeRpcs=Object.assign(window.__fakeRpcs||{},{ar_robot_answer:(a)=>{window.__answers.push(a);const r=window.__tables.ar_robot_reports.find(x=>x.id===a.p_id);if(!r||r.status!=='open')return {ok:false,error:'state'};r.status='answered';r.answer_key=a.p_key;r.answer_text=a.p_text;return {ok:true}}});
 });
 await page.click('[data-pgroup="orders"]');await page.click('[data-tab="docs"]');await page.waitForSelector('#rvStops .rb-card .rv-opt');
 const first='#rvStops [data-rv-card="31"]';
 assert.match((await texts(page,first))[0],/🤖 الروبوت وقف عند فاتورة مورد أ 900001 التاريخ اتكتب غلط المساعد: مش شغال من 10:41 ص ✓ ما اتحفظش حاجة في فارمافلاي/);
 assert.equal(await page.$$eval(first+' .rv-who-off',x=>x.length),1,'the helper that is off is marked');
 await page.waitForSelector(first+' .rv-snap img',{state:'attached'});
 assert.equal(await page.$eval(first+' .rv-snap img',x=>x.getAttribute('src')),'data:image/jpeg;base64,cGljdHVyZQ==','the picture comes out of its JSON');
 assert.deepEqual(await page.$$eval(first+' .rv-opt b',x=>x.map(e=>e.textContent)),['🔁 جرّب تاني','🙋 أنا هدخلها بإيدي','🧑‍💻 ابعتها للمساعد','⏸️ وقّف الروبوت']);
 assert.match((await texts(page,first+' .rv-opt small'))[0],/أول ما شاشة المشتريات تتقفل/);
 // the picture opens big and closes
 await page.click(first+' .rv-snap');await page.waitForSelector('.rv-shot .rv-snap-big img',{state:'attached'});await page.click('.rv-shot [data-rv-close]');
 assert.equal(await page.$$eval('.rv-shot',x=>x.length),0);
 // typed words stay through a redraw
 await page.fill(first+' [data-rv-say]','دخّلها بعد الضهر');
 await page.evaluate(()=>{document.activeElement.blur();window.__tables.ar_robot_reports[0].title='مورد أ 900001 ';return window.AskerInvReview.load()});
 assert.equal(await page.inputValue(first+' [data-rv-say]'),'دخّلها بعد الضهر');
 await page.click(first+' [data-rv-answer="31|manual"]');
 await page.waitForSelector(first+' .rv-answered');
 assert.deepEqual(await page.evaluate(()=>window.__answers),[{p_id:31,p_key:'manual',p_text:null}]);
 assert.match((await texts(page,first))[0],/🙋 إنت هتدخلها.*رديت: «🙋 أنا هدخلها بإيدي» ✓ سابها ومستني الحفظ/);
 assert.equal(await page.$$eval(first+' .rv-opt',x=>x.length),0,'one answer: the buttons leave');
 assert.equal(await page.$eval('[data-rv="31"] .rv-chip',x=>x.textContent.trim()),'رديت على الروبوت');
 // «off» card: one button, no box for words
 const off='#rvStops [data-rv-card="32"]';
 assert.match((await texts(page,off))[0],/⏸️ الروبوت واقف بأمرك الروبوت مفيش فاتورة هتتكتب لوحدها/);
 assert.equal(await page.$$eval(off+' [data-rv-say]',x=>x.length),0);
 await page.click(off+' [data-rv-answer="32|on"]');
 await page.waitForSelector(off+' .rv-answered');
 assert.equal((await page.evaluate(()=>window.__answers))[1].p_key,'on');
});
run('A paper in another pharmacy\'s name: rejected by the laptop, first at the top of «مراجعة الفواتير», a home row and the sentence out loud, two buttons and no box for words',async({page})=>{
 await seed(page);
 await page.evaluate(()=>{
  window.__tables.ar_robot_reports.push({id:51,created_at:new Date().toISOString(),job:'purchases_reject',ref_id:'paper:00000000-0000-4000-8000-000000000051:notours',title:'مورد هـ 900009',details:'الورقة مكتوب عليها «صيدلية مثال»، مش باسمنا. ما اتجهزتش ومش هتتدخل.',status:'open',options:[{key:'drop',label:'✓ تمام، مش بتاعتنا'},{key:'ours',label:'↩️ لأ، دي بتاعتنا'}]});
  window.__answers=[];window.__fakeRpcs=Object.assign(window.__fakeRpcs||{},{ar_robot_answer:(a)=>{window.__answers.push(a);const r=window.__tables.ar_robot_reports.find(x=>x.id===a.p_id);r.status='answered';r.answer_key=a.p_key;return {ok:true}}});
  localStorage.setItem('asker-notify-seen',JSON.stringify({robot:1,robotbuy:1,notours:0}));
 });
 await page.evaluate(()=>window.AskerNotify.tick());
 await page.waitForFunction(()=>/ورقة مش بتاعتنا اترفضت/.test(document.getElementById('todoList')?.textContent||''));
 const todo=await texts(page,'#todoList .todo-row');
 assert.match(todo[0],/^1\s*🚫 ورقة مش بتاعتنا اترفضت/);
 assert.ok(todo.some(x=>/^1\s*🤖 الروبوت وقف عند فاتورة/.test(x)),'the robot\'s stop still counts by itself: '+todo.join('|'));
 await page.waitForFunction(()=>window.__said.includes('فيه ورقة مش بتاعتنا، اترفضت'),null,{timeout:4000});
 await page.click('[data-group="purchases"]');await page.click('[data-pgroup="orders"]');await page.click('[data-tab="docs"]');await page.waitForSelector('#rvStops .rb-card .rv-opt');
 assert.equal((await texts(page,'#rvStops .rb-title'))[0],'🚫 ورقة مش بتاعتنا، رفضتها');
 const box='#rvStops [data-rv-card="51"]';
 assert.match((await texts(page,box))[0],/مورد هـ 900009 الورقة مكتوب عليها «صيدلية مثال»/);
 assert.deepEqual(await page.$$eval(box+' .rv-opt b',x=>x.map(e=>e.textContent)),['✓ تمام، مش بتاعتنا','↩️ لأ، دي بتاعتنا']);
 assert.equal(await page.$$eval(box+' [data-rv-say]',x=>x.length),0,'no box for words');
 assert.equal(await page.$$eval(box+' .rv-safe',x=>x.length),0);
 await page.click(box+' [data-rv-answer="51|ours"]');
 await page.waitForSelector(box+' .rv-answered');
 assert.deepEqual(await page.evaluate(()=>window.__answers),[{p_id:51,p_key:'ours',p_text:null}]);
 assert.match((await texts(page,box))[0],/↩️ هتتجهز.*هتتجهز خلال دقايق/);
},{home:true});
run('Purchase robot stops: his own words without a button',async({page})=>{
 await seed(page);
 await page.evaluate(()=>{
  window.__tables.ar_robot_reports=[{id:41,created_at:new Date().toISOString(),job:'purchases',ref_id:'card:31:check',title:'مورد أ 900001',details:'مستني المراجعة\nالمساعد: شغال ✓\nSAFE:1',status:'open',options:[{key:'manual',label:'🙋 أنا هراجعها وأحفظها'}]}];
  window.__answers=[];window.__fakeRpcs=Object.assign(window.__fakeRpcs||{},{ar_robot_answer:(a)=>{window.__answers.push(a);window.__tables.ar_robot_reports[0].status='answered';return {ok:true}}});
 });
 await page.click('[data-pgroup="orders"]');await page.click('[data-tab="docs"]');await page.waitForSelector('#rvStops [data-rv-say]');
 await page.click('#rvStops [data-rv-send="41"]');
 assert.equal((await page.evaluate(()=>window.__answers)).length,0,'nothing is sent empty');
 await page.fill('#rvStops [data-rv-say="41"]','سيبها للصبح');await page.press('#rvStops [data-rv-say="41"]','Enter');
 await page.waitForSelector('#rvStops .rv-answered');
 assert.deepEqual(await page.evaluate(()=>window.__answers),[{p_id:41,p_key:null,p_text:'سيبها للصبح'}]);
 assert.match((await texts(page,'#rvStops .rb-card'))[0],/✍️ كلامك اتبعت.*رديت: «سيبها للصبح» ✓/);
});
