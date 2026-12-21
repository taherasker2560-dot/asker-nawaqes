// «أجزا» (2026-12-21، «كل الشاشات تفضل مفتوحة مع بعض»): شباك رجع قدام بعد ما الحساب اتغيّر من شاشة تانية. بيجرب على دفتر مزيّف (مبالغ مصنوعة):
// التحصيل وسداد المورد بيتحدّثوا واللي اتكتب بيفضل، سؤال الحفظ القديم بيتقفل، بعد «نعم» الحساب بيتقرا قبل ما الفلوس تتسجل، الجرد بيقول «عدّ تاني»، جرد ومتابعة وبنود كل واحد
// في شباكه، كارت بيحمّل والشباك ورا مابياخدش المؤشر ولا المايك، وصنف متختار لفاتورة اتقفلت.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
const ITEMS=[{id:201,name_en:'DEMOFLU 20 TAB',name_ar:'ديموفلو',pack_parts:1,price:30,public_price:30,track_stock:false,active:true,onhand:16,onhand_units:16,batches:[],code:'201'},
  {id:203,name_en:'DEMOSYRUP 100ML',name_ar:'ديمو شراب',pack_parts:1,price:10,public_price:10,track_stock:false,active:true,onhand:4,onhand_units:4,batches:[],code:'203'}];
const db={cust:{balance:250,n:2,rows:[{doc_type:'sale',doc_id:21,no:'T-1',day:'2031-01-10',time:'10:00',value:150,discount:0,net:150,paid:0,rest:150},{doc_type:'sale',doc_id:22,no:'T-2',day:'2031-01-12',time:'11:30',value:100,discount:0,net:100,paid:0,rest:100}]},
  sup:{balance:900,rows:[{doc_type:'purchase',doc_id:11,no:'A-1',day:'2031-01-10',value:900,total:900}]},sales:12,expected:500,paid:[],spent:[],handed:[],mark:70,cardWait:0,unsWait:0,uns:0,unsFail:false,sups:0};
function handle(route){
  const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),body=req.postData()?JSON.parse(req.postData()):{};
  const json=(status,j,wait)=>new Promise(ok=>setTimeout(ok,wait||0)).then(()=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)})).catch(()=>{});
  if(p==='/rpc/login')return json(200,{token:'tok-1',name:'مالك تجربة',role:'owner'});
  if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
  if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
  if(p==='/rpc/firm_head')return json(200,{name:'صيدلية تجربة'});
  if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',lines:['','','','',''],copies:1,order:'sale',max_discount:10,pay_methods:[]});
  if(p==='/rpc/handover_info')return json(200,{drawer:'درج تجربة',drawer_id:7,safe:'خزنة تجربة',shift_no:42,since:'2031-01-15T06:00:00Z',sales:db.sales,keep:0,expected:db.expected,mark:db.mark});
  if(p==='/rpc/cash_handover'){db.handed.push(body.p);return json(200,{shift_no:42,repeat:false,counted:body.p.counted,left:0,safe:'خزنة تجربة',expected:db.expected,diff:0})}
  if(p==='/rpc/shift_list')return json(200,{drawer:'درج تجربة',rows:[{id:9,no:42,open:true,start:'2031-01-15T06:00:00Z',expected:db.expected}]});
  if(p==='/rpc/cash_accounts_list')return json(200,[{id:7,name:'درج تجربة',tab:'cash',active:true,drawer:true,balance:500},{id:8,name:'خزنة تجربة',tab:'cash',active:true,safe:true,balance:2000}]);
  if(p==='/rpc/cash_categories_list')return json(200,[{id:1,name:'كهرباء تجربة',kind:'out',active:true}]);
  if(p==='/v_customer_pick')return json(200,[{id:5,name:'عميل تجربة',phone:'01000000000',balance:db.cust.balance,legacy_id:'77',active:true}]);
  if(p==='/rpc/customer_unsettled'){db.uns+=1;return db.unsFail?json(500,{message:'الدفتر مش بيرد (تجربة)'}):json(200,db.cust,db.unsWait)}
  if(p==='/rpc/collect_customer'){db.paid.push(body.p);db.cust={balance:0,n:0,rows:[]};return json(200,{no:'RC-2031-000002',settled:body.p.settle.length,settlement:'ST-1',balance:0})}
  if(p==='/suppliers')return json(200,[{id:3,name:'مورد تجربة',legacy_id:'9',active:true}]);
  if(p==='/rpc/supplier_unsettled'){db.sups+=1;return json(200,db.sup)}
  if(p==='/rpc/supplier_card')return json(200,{id:3,code:'9',name:'مورد تجربة',phones:[],active:true,money:{unsettled:900,account:0,balance:900}});
  if(p==='/rpc/pay_supplier'){db.spent.push(body.p);return json(200,{no:'PY-1',settled:0,balance:0})}
  if(p==='/customers')return json(200,[{id:5,legacy_id:'77',name:'عميل تجربة',phone:'01000000000',other_phones:[],active:true}]);
  if(p==='/rpc/customer_card')return json(200,{id:5,code:'77',name:'عميل تجربة',phones:['01000000000'],credit_limit:0,max_ticket:0,discount_pct:0,is_credit:true,active:true,balance:250},db.cardWait);
  if(p==='/rpc/pos_item'){const it=ITEMS.find(i=>String(i.id)===String(body.q).trim());return json(200,it||null)}
  if(p==='/v_item_list')return json(200,ITEMS);
  if(/^\/v_|^\/[a-z_]+$/.test(p))return json(200,[]);
  return json(200,/_list|search|rows|items|parties|find/.test(p)?[]:{});
}
(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];
  try{
    const c=await browser.newContext({viewport:{width:1536,height:730},locale:'ar-EG',timezoneId:'Africa/Cairo'});
    await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const page=await c.newPage();page.on('pageerror',e=>errs.push(e.message));await page.goto(base+'agza.html');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)');
    const menu=async s=>{await page.click(`.ag-menu[data-menu="${s.split('.')[0]}"] > .ag-menu-btn`);await page.click(`[data-path="${s}"]`)};
    const kinds=()=>page.$$eval('.ag-slot > .ag-win',a=>a.map(w=>w.dataset.kind));
    const front=k=>page.waitForSelector(`.ag-slot.on > .ag-win[data-kind="${k}"]`);
    const tab=async(name,k)=>{await page.click(`#agTabs .ag-tab >> text=${name}`);await front(k)};
    const msg=re=>page.waitForFunction(r=>new RegExp(r).test((document.querySelector('.ag-slot.on #csMsg')||{}).textContent||''),re.source);
    const F=s=>'.ag-slot.on '+s;
    const closeFront=async k=>{await page.click(F('> .ag-win > .ag-win-bar .ag-close'));const ask=await page.waitForSelector(F('.sa-pop[data-name="ask"]'),{timeout:400}).catch(()=>null);if(ask)await page.keyboard.press('KeyY');await page.waitForSelector(`.ag-win[data-kind="${k}"]`,{state:'detached'})};

    // 1) التحصيل: فاتورة متعلّمة ورقم إيصال مكتوب، والحساب اتغيّر والشباك ورا
    await menu('4.4');await front('cash-collect');await page.fill(F('#ccQ'),'عميل');await page.waitForSelector(F('#ccHits:not(.hidden) button'));await page.press(F('#ccQ'),'Enter');
    await page.click(F('#ccRows tr[data-k="sale:21"]'));await page.fill(F('#ccReceipt'),'R-55');
    assert.equal(await page.inputValue(F('#ccPaid')),'150');
    await page.keyboard.press('Control+KeyZ');await front('creditcards');
    let n=db.uns;await tab('تصفية مبيعات','cash-collect');await page.waitForFunction(()=>true);
    for(let i=0;i<40&&db.uns===n;i++)await page.waitForTimeout(25);await page.waitForTimeout(80);
    assert.equal(db.uns,n+1,'الحساب بيتقرا من الدفتر تاني');assert.equal(await page.textContent(F('#csMsg')),'','مفيش تغيير: مفيش رسالة');
    assert.equal(await page.inputValue(F('#ccReceipt')),'R-55');assert.equal(await page.isChecked(F('#ccRows tr[data-k="sale:21"] input')),true,'اللي اتعلّم فضل');
    // سؤال الحفظ مفتوح، وبعدين الحساب اتغيّر من شاشة تانية
    await page.click(F('[data-act="save"]'));await page.waitForSelector(F('.sa-pop[data-name="ask"]'));
    await tab('كروت','creditcards');
    db.cust={balance:300,n:3,rows:db.cust.rows.concat({doc_type:'sale',doc_id:23,no:'T-3',day:'2031-01-13',time:'09:00',value:50,discount:0,net:50,paid:0,rest:50})};
    await tab('تصفية مبيعات','cash-collect');await msg(/الحساب اتغيّر من شاشة تانية/);
    assert.equal(await page.$(F('.sa-pop')),null,'سؤال الحفظ القديم اتقفل');assert.equal(db.paid.length,0);
    assert.match(await page.textContent(F('#ccWho')),/المديونية 300\.00/);assert.equal((await page.$$(F('#ccRows tr[data-k]'))).length,3);
    assert.equal(await page.inputValue(F('#ccReceipt')),'R-55');assert.equal(await page.inputValue(F('#ccPaid')),'150');
    // الفاتورة المتعلّمة اتحصلت من جهاز تاني: علامتها بتروح، والحفظ اللي اتداس وقت القراية مايتحفظش على القديم
    await tab('كروت','creditcards');db.cust={balance:150,n:2,rows:db.cust.rows.slice(1)};db.unsWait=400;
    await tab('تصفية مبيعات','cash-collect');await page.click(F('[data-act="save"]'));await page.waitForFunction(()=>document.querySelectorAll('.ag-slot.on #ccRows tr[data-k]').length===2);await page.waitForTimeout(60);db.unsWait=0;
    assert.equal(await page.$(F('.sa-pop')),null);assert.equal(db.paid.length,0);assert.equal(await page.textContent(F('#ccN')),'0');
    // «نعم» والحساب اتغيّر من جهاز تاني والسؤال مفتوح: مايتسجلش، والأرقام بتتحدّث
    const noMsg=()=>page.evaluate(()=>{document.querySelector('.ag-slot.on #csMsg').textContent=''});
    const askSave=async()=>{await page.click(F('[data-act="save"]'));await page.waitForSelector(F('.sa-pop[data-name="ask"]'))};
    await page.click(F('#ccRows tr[data-k="sale:22"]'));await askSave();
    db.cust={balance:190,n:2,rows:[db.cust.rows[1],Object.assign({},db.cust.rows[0],{value:90,net:90,rest:90})]};await noMsg();
    await page.keyboard.press('KeyY');await msg(/الحساب اتغيّر من شاشة تانية/);assert.equal(db.paid.length,0,'مااتسجلش على الأرقام القديمة');assert.match(await page.textContent(F('#ccWho')),/المديونية 190\.00/);
    // القراية فشلت: مايتسجلش، والدوسة اللي بعدها بتقرا تاني
    db.unsFail=true;await askSave();await page.keyboard.press('KeyY');await msg(/مش بيرد/);assert.equal(db.paid.length,0);db.unsFail=false;await noMsg();
    // من غير تغيير: القراية بطيئة والدوس على «حفظ» تاني وتالت: بتتسجل مرة واحدة
    db.unsWait=400;await askSave();await page.keyboard.press('KeyY');
    await page.evaluate(()=>{const b=document.querySelector('.ag-slot.on [data-act="save"]');b.click();b.click()});assert.equal(await page.$(F('.sa-pop')),null,'الحفظ شغال: مفيش سؤال تاني');
    await msg(/تمت الاضافة بنجاح/);db.unsWait=0;assert.equal(db.paid.length,1);assert.equal(db.paid[0].amount,90);assert.deepEqual(db.paid[0].settle,[{doc_type:'sale',doc_id:22}]);
    await closeFront('cash-collect');

    // 2) سداد المورد
    await menu('4.2');await front('cash-supplier');await page.fill(F('#cpQ'),'مورد');await page.waitForSelector(F('#cpHits:not(.hidden) button'));await page.press(F('#cpQ'),'Enter');
    await page.waitForSelector(F('#cpRows tr[data-k]'));await page.fill(F('#cpPaid'),'400');await page.fill(F('#cpNote'),'دفعة');
    await tab('كروت','creditcards');db.sup={balance:1200,rows:db.sup.rows.concat({doc_type:'purchase',doc_id:12,no:'A-2',day:'2031-01-14',value:300,total:300})};
    await tab('تصفية مشتريات','cash-supplier');await msg(/الحساب اتغيّر من شاشة تانية/);
    assert.match(await page.textContent(F('#cpWho')),/المديونية 1,200\.00/);assert.equal(await page.inputValue(F('#cpPaid')),'400');assert.equal(await page.inputValue(F('#cpNote')),'دفعة');
    assert.equal(await page.textContent(F('#cpAfter')),'800.00');
    // «سداد مشتريات» من كارت المورد وشباك السداد مفتوح وسؤال الحفظ عليه: بيسأل على الخروج مش على الدفع، وشباك واحد بأرقامه هو
    await page.keyboard.press('Control+KeyO');await front('suppliers');await page.waitForSelector(F('tbody tr'));await page.click(F('tbody tr >> nth=0'));
    await tab('تصفية مشتريات','cash-supplier');await askSave();await tab('الموردين','suppliers');
    const payB='.cd-layer[data-layer="options"] [data-opt="pay"]';
    await page.click(F('[data-act="options"]'));await page.click(F(payB));
    await page.waitForFunction(()=>/متأكد من الخروج وعدم الحفظ/.test((document.querySelector('.ag-slot.on .sa-qtext')||{}).textContent||''));assert.equal((await page.$$(F('.sa-pop'))).length,1);
    await page.keyboard.press('KeyY');await page.waitForFunction(()=>{const q=document.querySelector('.ag-slot.on #cpNote');return q&&q.value===''&&document.querySelectorAll('.ag-slot.on #cpRows tr[data-k]').length===2});
    assert.equal((await kinds()).filter(k=>k==='cash-supplier').length,1);assert.equal(db.spent.length,0,'مفيش دفع');
    // ونفس الحكاية والشباك القديم مفيهوش حاجة: بيتقفل من غير ما يقرا الدفتر فوق الجديد
    await tab('الموردين','suppliers');await page.waitForSelector(F(payB));n=db.sups;await page.click(F(payB));await front('cash-supplier');
    await page.waitForFunction(()=>document.querySelectorAll('.ag-slot.on #cpRows tr[data-k]').length===2);await page.waitForTimeout(120);assert.equal(db.sups,n+1,'الشباك الجديد بس قرا');
    await closeFront('cash-supplier');
    await front('suppliers');await page.keyboard.press('Escape');await page.waitForSelector(F('.cd-layer'),{state:'detached'});await closeFront('suppliers');

    // 3) الجرد: بيع اتسجل بعد العد. والمتابعة والجرد كل واحد في شباكه
    await page.keyboard.press('Control+KeyD');await front('cash-handover');await page.waitForFunction(()=>document.querySelector('#chSales').textContent==='12');
    await page.fill(F('#chCounted'),'500');await page.click(F('[data-act="follow"]'));await front('cash-follow');await page.waitForSelector(F('.sa-pop'));await page.keyboard.press('Enter');await page.waitForSelector(F('.sa-pop'),{state:'detached'});   // عدد الورديات
    assert.ok((await kinds()).includes('cash-handover'),'الجرد لسه مفتوح');
    db.sales=13;db.expected=530;await page.click(F('[data-act="hand"]'));await front('cash-handover');await msg(/عدّ الدرج تاني/);
    assert.equal(await page.textContent(F('#chSales')),'13');assert.equal(await page.inputValue(F('#chCounted')),'500');assert.match(await page.textContent(F('#chLine')),/المتوقع 530\.00 · عجز 30\.00/);
    assert.equal((await kinds()).filter(k=>k==='cash-handover').length,1,'نفس الشباك');
    // الكاشير مابيشوفش المتوقع: مرتجع اتسجل وعدد المبيعات زي ما هو. والعد لسه في «شاشة عد النقدية»
    db.expected=null;await tab('متابعة','cash-follow');await tab('جرد','cash-handover');await msg(/عدّ الدرج تاني/);
    await page.fill(F('#chCounted'),'');await page.click(F('[data-act="denoms"]'));await page.fill(F('.sa-pop[data-name="denoms"] input[data-d="0"]'),'2');await noMsg();
    db.mark=71;await tab('متابعة','cash-follow');await tab('جرد','cash-handover');await msg(/عدّ الدرج تاني/);
    assert.equal(await page.inputValue(F('.sa-pop[data-name="denoms"] input[data-d="0"]')),'2','اللي اتعد فضل');await page.click(F('.sa-pop[data-name="denoms"] [data-take]'));
    // حركة بعد ما السؤال اتفتح: الوردية ماتتقفلش عليها
    await askSave();db.mark=72;await noMsg();await page.keyboard.press('KeyY');await msg(/عدّ الدرج تاني/);assert.equal(db.handed.length,0);
    await askSave();await page.keyboard.press('KeyY');await msg(/اتقفلت الوردية 42/);assert.equal(db.handed.length,1);
    await closeFront('cash-handover');await closeFront('cash-follow');

    // 4) «تعريف المجالات» من «صرف نقدية» في شباكها، والمبلغ اللي اتكتب فاضل
    await menu('4.3');await front('cash-pay');await page.fill(F('#cmAmount'),'75');await page.click(F('[data-act="cats"]'));await front('cash-cats');
    assert.ok(await page.$eval(F('input[name="ckKind"]'),e=>!!e.form),'نوع البند في مجموعة لوحده');
    await closeFront('cash-cats');await front('cash-pay');assert.equal(await page.inputValue(F('#cmAmount')),'75');await closeFront('cash-pay');

    // 5) كارت بيحمّل والمستخدم راح للبيع: المؤشر يفضل في البيع، والكارت مقفول على الكتابة لحد ما شباكه يرجع
    db.cardWait=500;await front('creditcards');await page.waitForSelector(F('.cd-rows tr, tbody tr'));await page.dblclick(F('tbody tr >> nth=0'));
    await page.keyboard.press('Control+KeyS');await front('sales');await page.waitForSelector('.ag-win[data-kind="creditcards"] > .cd-layer',{state:'attached'});db.cardWait=0;
    assert.equal(await page.evaluate(()=>document.activeElement.id),'saCode','المؤشر في البيع');
    assert.equal(await page.$eval('.ag-win[data-kind="creditcards"] > .cd-layer',e=>e.inert),true);
    await page.keyboard.type('201');await page.keyboard.press('Enter');await page.waitForFunction(()=>/DEMOFLU/.test(document.querySelector('.ag-slot.on .sa-rows').textContent));
    await tab('كروت','creditcards');
    assert.equal(await page.evaluate(()=>!!document.activeElement.closest('.ag-slot.on .cd-layer')),true,'المؤشر في الكارت مش في القايمة اللي وراه');
    await page.keyboard.press('Escape');await page.waitForSelector('.cd-layer',{state:'detached'});

    // 6) «شاشة الأصناف» لفاتورة البيع، والفاتورة اتقفلت قبل الاختيار: بترجع تتفتح بأصنافها والصنف نازل
    await tab('مبيعات','sales');await page.keyboard.type('demo');await page.keyboard.press('Enter');await page.waitForSelector(F('.sa-pop[data-name="search"] tbody tr'));await page.keyboard.press('F6');
    await front('items');await page.waitForSelector(F('#itRows tr'));
    await tab('مبيعات','sales');await closeFront('sales');await tab('الأصناف','items');
    await page.click(F('#itRows tr >> nth=1'));await page.click(F('[data-act="pick"]'));await front('sales');
    await page.waitForFunction(()=>{const t=document.querySelector('.ag-slot.on .sa-rows').textContent;return /DEMOFLU/.test(t)&&/DEMOSYRUP/.test(t)});
    // نفس الشباك وشباك السداد مفتوح في الفاتورة: الصنف ماينزلش من تحته
    await page.keyboard.type('demo');await page.keyboard.press('Enter');await page.waitForSelector(F('.sa-pop[data-name="search"] tbody tr'));await page.keyboard.press('F6');await front('items');await page.waitForSelector(F('#itRows tr'));
    await tab('مبيعات','sales');await page.click(F('[data-end]'));await page.waitForSelector(F('.sa-pop[data-name="end"]'));
    const lines=()=>page.$$eval('.ag-win[data-kind="sales"] .sa-rows tr',r=>r.length),had=await lines();
    await tab('الأصناف','items');await page.click(F('#itRows tr >> nth=1'));await page.click(F('[data-act="pick"]'));await front('sales');
    await page.waitForFunction(()=>/اقفل الشباك المفتوح/.test(document.querySelector('.ag-slot.on .sa-msg').textContent));assert.equal(await lines(),had);

    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html windows brought back to the front: money screens re-read the books, stale question closed, books re-read after yes, no payment on old numbers, own windows, back card inert, item pick reopens the sale');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
