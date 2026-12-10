// «أجزا» (2026-12-09): «عرض أسعار» و«الآلة الحاسبة» (Ctrl+Y) و«مبيعات توصيل لم تسلم» (Ctrl+E). الدفتر (/rest/v1) مزيّف بأرقام مصنوعة: مفيش PostgreSQL ولا طلب بره.
// بيجرب: الصنف بالكود (علبة وأجزاء)، صنف سعره متغيّر، الاسم + Enter = بحث، الخصم F2، كارت العميل «..»، الحفظ (اللي اتبعت للدفتر)، الطباعة، حذف السطر،
// المسودة بعد إعادة التحميل، «بحث» عن عرض قديم، «خروج» مرتين، الآلة الحاسبة فوق الشاشة (200+15% = 230) ومفاتيحها مابتوصلش للشاشة، رسالة Ctrl+E،
// الدور اللي مالوش، وعرض 412. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const ITEMS={
  500:{id:500,name_en:'DEMO TAB',name_ar:'',pack_parts:3,unit_name:'شريط',price:30,variable_price:false,active:true},
  600:{id:600,name_en:'DEMO SYRUP',name_ar:'',pack_parts:1,unit_name:'زجاجة',price:50,variable_price:false,active:true},
  9:{id:9,name_en:'DEMO OPEN PRICE',name_ar:'',pack_parts:1,unit_name:'',price:null,variable_price:true,active:true}};
const lineTotal=(it,packs,units,price)=>{const c=Math.round(price*100),u=it.pack_parts<=1?c:Math.round(c/(it.pack_parts*5))*5;return (packs*c+units*u)/100};

function fakeBooks(){
  const db={saves:[],lists:[],posQ:[],quote:null};
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'مالك تجربة',role:'owner'});
      if(body.username==='bot'&&body.password==='test-pass-9')return json(200,{token:'tok-bot',name:'حساب تاني',role:'delivery'});
      return json(401,{error:'غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/gap_alert')return json(200,null);
    if(p==='/items')return json(200,[]);
    if(p==='/rpc/pos_item'){db.posQ.push(body.q);const it=ITEMS[body.q]||(body.q==='6220000000017'?ITEMS[500]:null);return json(200,it)}
    if(p==='/v_item_list')return json(200,[{id:500,name_en:'DEMO TAB',name_ar:'',public_price:30,onhand_units:9}]);
    if(p==='/v_customer_pick')return json(200,[{id:100001,name:'عميل تجربة',phone:'01000000009',legacy_id:'77'}]);
    if(p==='/rpc/save_quote'){const q=body.p;db.saves.push(q);
      const lines=q.lines.map(l=>{const it=ITEMS[l.item_id],price=it.variable_price?l.price:it.price;
        return {item_id:it.id,name_en:it.name_en,name_ar:'',pack_parts:it.pack_parts,unit_name:it.unit_name,variable:it.variable_price,packs:l.packs,units:l.units,price,line_total:lineTotal(it,l.packs,l.units,price)}});
      const sub=lines.reduce((s,l)=>s+l.line_total,0);
      db.quote={id:5,no:'QT-2031-000001',date:q.date,customer_id:q.customer_id,customer:q.customer_id?'عميل تجربة':(q.customer_name||null),customer_name:q.customer_id?null:q.customer_name,
        subtotal:sub,discount:q.discount,total:Math.round((sub-q.discount)*100)/100,note:q.note,lines};
      return json(200,{id:5,no:db.quote.no,total:db.quote.total,repeat:false})}
    if(p==='/rpc/quote_get')return body.p_id===5&&db.quote?json(200,db.quote):json(400,{message:'العرض ده مش موجود'});
    if(p==='/rpc/quote_list'){db.lists.push(body.p);return json(200,db.quote?[{id:5,no:db.quote.no,date:db.quote.date,customer:db.quote.customer,lines:db.quote.lines.length,total:db.quote.total}]:[])}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const newCtx=async(w=1366,h=768)=>{const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo'});
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,p)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const menu=(page,text,m=2)=>page.evaluate(([t,i])=>{document.querySelector(`.ag-menu[data-menu="${i}"] .ag-menu-btn`).click();
      [...document.querySelectorAll(`.ag-menu[data-menu="${i}"] .ag-item`)].find(b=>b.textContent.includes(t)).click()},[text,m]);
    const rows=page=>page.$$eval('.qt-grid tbody tr[data-i]',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | ')));
    const step=async(page,s,v)=>{const sel=`.qt .aj-in[data-step="${s}"]`;await page.waitForSelector(sel);await page.fill(sel,v);await page.press(sel,'Enter')};
    const msg=page=>page.textContent('#qtMsg');

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');
    // F2 في الشاشة الرئيسية (مفيش شاشة مفتوحة) = الآلة الحاسبة، وF2 تاني وهي متعلّمة بيقفلها
    await page.keyboard.press('F2');await page.waitForSelector('.ca');
    await page.keyboard.press('F2');await page.waitForSelector('.ca',{state:'detached'});
    // النهارده بساعة القاهرة زي الصفحة (الـCI على UTC)
    const today=await page.evaluate(()=>{const d=new Date(),p=x=>(x<10?'0':'')+x;return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())});
    await menu(page,'عرض أسعار');
    await page.waitForSelector('.ag-win[data-kind="quotes"] .qt');
    assert.equal(await page.textContent('.ag-win-bar b'),'عرض أسعار');
    assert.equal(await page.textContent('[data-s="no"]'),'جديد');
    assert.equal(await page.inputValue('#qtDate'),today);
    assert.deepEqual(await page.$$eval('.qt-grid thead th',t=>t.map(x=>x.textContent)),['م','الكود*','اسم الصنف','الكمية','أجزاء','سعر البيع','المجموع']);
    // صنف بعلبة وأجزاء: الكمية ← الأجزاء
    await step(page,'code','500');await step(page,'qty','2');await step(page,'parts','1');
    // نفس الصنف بالباركود (الأجزاء صفر)، وصنف من غير أجزاء: الكمية بس
    await step(page,'code','6220000000017');await step(page,'qty','1');await step(page,'parts','0');
    await step(page,'code','600');assert.equal(await page.$('.qt .aj-in[data-step="parts"]'),null);await step(page,'qty','1');
    // سعره متغيّر: السعر الأول
    await step(page,'code','9');
    // الرسالة بتيجي بعد رد pos_item: نستناها (كانت بتتقري قبلها ساعات على الـCI)
    await page.waitForFunction(()=>/سعره متغيّر: اكتب سعر العلبة/.test(document.querySelector('#qtMsg').textContent));
    await step(page,'price','12.5');await step(page,'qty','1');
    assert.deepEqual(await rows(page),['1 | 500 | DEMO TAB | 2 | 1 | 30.00 | 70.00','2 | 500 | DEMO TAB | 1 | 0 | 30.00 | 30.00',
      '3 | 600 | DEMO SYRUP | 1 | 0 | 50.00 | 50.00','4 | 9 | DEMO OPEN PRICE | 1 | 0 | 12.50 | 12.50']);
    assert.deepEqual(db.posQ,['500','6220000000017','600','9']);
    // حذف السطر التاني (دوسة + Del)
    await page.click('.qt-grid tr[data-i="1"]');await page.keyboard.press('Delete');
    assert.equal((await rows(page)).length,3);
    assert.equal(await page.textContent('[data-s="sub"]'),'132.50');
    // الاسم + Enter = «بحث عن صنف»، وEsc يرجع
    await step(page,'code','demo');
    await page.waitForSelector('.sa-pop[data-name="find"] tbody tr.on');
    assert.equal(await page.inputValue('#qtFindQ'),'demo');
    await page.keyboard.press('Escape');await page.waitForSelector('.sa-pop[data-name="find"]',{state:'detached'});
    assert.equal(db.posQ.length,4,'اسم مش كود: مفيش نداء pos_item');
    // الخصم F2
    await page.keyboard.press('F2');assert.equal(await page.evaluate(()=>document.activeElement.id),'qtDisc');
    await page.keyboard.type('5');assert.equal(await page.textContent('[data-s="total"]'),'127.50');
    await page.keyboard.press('Enter');assert.equal(await page.inputValue('#qtDisc'),'5.00');
    assert.ok(await page.evaluate(()=>document.activeElement.classList.contains('aj-in')),'Enter يرجّع لخانة الكود');
    // العميل: «..»
    await page.click('.qt [data-act="cust"]');await page.waitForSelector('.sa-pop[data-name="cust"]');
    await page.fill('#qtFindQ','عميل');await page.waitForSelector('.sa-pop[data-name="cust"] tbody tr.on');
    await page.keyboard.press('Enter');
    assert.equal(await page.inputValue('#qtCust'),'عميل تجربة');
    assert.ok(await page.$eval('#qtCust',e=>e.classList.contains('qt-card')));
    await page.fill('#qtNote','صالح لمدة أسبوع');
    if(shots)await page.screenshot({path:path.join(shots,'agza-quotes-1366.png')});
    // الحفظ، وبعده «هل تود طباعة عرض السعر؟» زي فارما فلاي (Enter = نعم = طباعة)
    await page.evaluate(()=>{window.__printed=[];window.print=()=>window.__printed.push(document.querySelector('.qt-sheet').textContent+'|'+document.body.className)});
    await page.click('.qt [data-act="save"]');
    await page.waitForFunction(()=>/اتحفظ العرض/.test(document.querySelector('#qtMsg').textContent));
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await page.textContent('.sa-pop[data-name="ask"] .sa-qtext'),'هل تود طباعة عرض السعر؟');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-yes')),true,'نعم متعلّمة');
    await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[data-name="ask"]',{state:'detached'});
    assert.equal(await page.evaluate(()=>window.__printed.length),1,'اتطبع من السؤال');
    assert.deepEqual(db.saves[0],{id:null,client_uuid:db.saves[0].client_uuid,date:today,customer_id:100001,customer_name:'',discount:5,note:'صالح لمدة أسبوع',
      lines:[{item_id:500,packs:2,units:1,price:null},{item_id:600,packs:1,units:0,price:null},{item_id:9,packs:1,units:0,price:12.5}]});
    assert.match(db.saves[0].client_uuid,/^[0-9a-f-]{36}$/);
    assert.equal(await page.textContent('[data-s="no"]'),'QT-2031-000001');
    assert.match(await msg(page),/اتحفظ العرض QT-2031-000001 — الاجمالي النهائي 127.50/);
    // حفظ تاني من غير تعديل: مفيش نداء
    await page.click('.qt [data-act="save"]');assert.equal(db.saves.length,1);assert.match(await msg(page),/متحفظ ومفيهوش تعديل/);
    // الطباعة بالزرار
    await page.click('.qt [data-act="print"]');
    assert.equal(await page.evaluate(()=>window.__printed.length),2);
    const printed=await page.evaluate(()=>window.__printed[1]);
    assert.match(printed,/^صيدلية تجربةعرض أسعار رقم QT-2031-000001/);assert.match(printed,/السيد\/ عميل تجربة/);
    assert.match(printed,/2 و1 شريط/);assert.match(printed,/الاجمالي النهائي: 127.50/);assert.match(printed,/ملاحظات: صالح لمدة أسبوع/);assert.match(printed,/cd-printing/);
    const exitBox=await page.locator('.qt [data-act="exit"]').boundingBox();
    assert.ok(exitBox.y+exitBox.height<=768,'«خروج» باين على 1366×768');

    // الآلة الحاسبة فوق العرض: مفاتيحها مابتوصلش لخانة الكود
    await page.keyboard.press('Control+KeyY');
    await page.waitForSelector('.ca');
    assert.ok(await page.evaluate(()=>document.querySelector('.ca').contains(document.activeElement)));
    await page.keyboard.type('200+15%');assert.equal(await page.textContent('.ca-res'),'230');
    await page.keyboard.press('Enter');
    await page.keyboard.type('*3');await page.keyboard.press('Enter');assert.equal(await page.textContent('.ca-res'),'690');
    await page.keyboard.press('Delete');await page.keyboard.type('200*15%=');assert.equal(await page.textContent('.ca-res'),'30');
    await page.keyboard.type('7/0=');assert.equal(await page.textContent('.ca-res'),'العملية مش كاملة');
    await page.keyboard.press('Backspace');await page.keyboard.type('2=');assert.equal(await page.textContent('.ca-res'),'3.5');
    assert.deepEqual(await page.$$eval('.ca-tape li',l=>l.map(x=>x.textContent)),['7÷2= 3.5','200×15%= 30','230×3= 690','200+15%= 230']);
    await page.keyboard.type('S');   // «S» في شاشة تانية = حفظ: مايوصلش
    assert.equal(await page.inputValue('.qt .aj-in[data-step="code"]'),'');
    assert.equal(db.saves.length,1);
    assert.equal(await page.$$eval('.ag-win',w=>w.length),1,'العرض لسه مفتوح تحتها');
    if(shots)await page.screenshot({path:path.join(shots,'agza-calc-1366.png')});
    // بالماوس
    await page.click('.ca [data-k="C"]');await page.click('.ca [data-k="1"]');await page.click('.ca [data-k="+"]');await page.click('.ca [data-k="2"]');await page.click('.ca [data-k="="]');
    assert.equal(await page.textContent('.ca-res'),'3');
    await page.keyboard.press('Control+KeyY');await page.waitForSelector('.ca',{state:'detached'});
    await page.keyboard.press('Control+KeyY');await page.waitForSelector('.ca');await page.keyboard.press('Escape');
    await page.waitForSelector('.ca',{state:'detached'});
    assert.equal(await page.$$eval('.ag-win[data-kind="quotes"]',w=>w.length),1,'Esc قفل الآلة بس');
    // F2 = «الآلة الحاسبة» برّه الشاشات اللي بتستعمل F2: في عرض الأسعار F2 = الخصم، فمابتفتحش
    await page.keyboard.press('F2');await page.waitForTimeout(150);assert.equal(await page.$('.ca'),null,'F2 في عرض الأسعار = الخصم');

    // «مبيعات توصيل لم تسلم»: رسالة فارما فلاي، والشاشة اللي تحتها مابتتقفلش
    await page.keyboard.press('Control+KeyE');
    await page.waitForSelector('.ag-msgbox');
    assert.equal(await page.textContent('.ag-msgbox p'),'لا توجد طلبات غير منتهية');
    if(shots)await page.screenshot({path:path.join(shots,'agza-undelivered-1366.png')});
    await page.keyboard.press('Escape');await page.waitForSelector('.ag-msgshade',{state:'detached'});
    assert.equal(await page.$$eval('.ag-win[data-kind="quotes"]',w=>w.length),1);

    // تعديل بعد الحفظ، والمسودة بتفضل بعد إعادة التحميل
    await page.click('.qt-grid tr[data-i="2"]');await page.keyboard.press('Delete');
    assert.equal(await page.textContent('[data-s="no"]'),'QT-2031-000001 (اتعدّل)');
    await page.reload();await page.waitForSelector('#app:not(.hidden)');
    await menu(page,'عرض أسعار');await page.waitForSelector('.qt-grid tbody tr[data-i]');
    assert.equal((await rows(page)).length,2);assert.match(await msg(page),/فيه تعديل لسه ماتحفظش/);
    // «بحث»: العرض القديم (فيه تعديل: يسأل الأول)
    await page.click('.qt [data-act="find"]');await page.waitForSelector('.sa-pop[data-name="quotes"] tbody tr.on');
    assert.deepEqual(await page.$$eval('.qt-found tbody tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent).join(' | '))),['QT-2031-000001 | '+today+' | عميل تجربة | 3 | 127.50']);
    assert.ok(db.lists[0].from&&db.lists[0].to===today&&db.lists[0].q==='');
    await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop[data-name="ask"]');
    await page.click('.sa-pop[data-name="ask"] [data-yes]');
    await page.waitForFunction(()=>document.querySelectorAll('.qt-grid tbody tr[data-i]').length===3);
    assert.equal(await page.textContent('[data-s="no"]'),'QT-2031-000001');
    // «تحويل الى فاتورة بيع» (زي فارما فلاي «انهاء العملية وتحويلها الى مبيعات»): أصناف العرض بكمياتها في فاتورة بيع جديدة، والعرض بيفضى
    const saves0=db.saves.length;
    await page.click('.qt [data-act="tosale"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await page.textContent('.sa-pop[data-name="ask"] .sa-qtext'),'انهاء العملية وتحويلها الى مبيعات؟');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.ag-win[data-kind="sales"]');
    await page.waitForFunction(()=>/اتنقل 3 صنف من عرض أسعار رقم QT-2031-000001/.test((document.querySelector('.sa-msg')||{}).textContent||''));
    assert.match(await page.textContent('.sa-msg'),/خصم العرض ماتنقلش: F2/);
    const saleRows=await page.$$eval('.sa-rows tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim())).map(c=>[c[1],c[3],c[4],c[5]].join(' | ')));
    assert.deepEqual(saleRows,['500 | 2 | 1 | 30.000','600 | 1 | 0 | 50.000','9 | 1 | 0 | 12.500'],'الكميات والسعر المتغيّر من العرض');
    assert.equal(await page.textContent('.sa-total strong'),'132.50');
    assert.match(await page.textContent('.sa-bill'),/فيها مذكرة/);
    assert.equal(db.saves.length,saves0,'العرض متحفظ ومفيهوش تعديل: مااتحفظش تاني');
    if(shots)await page.screenshot({path:path.join(shots,'agza-quote-tosale-1366.png')});
    // العرض فضي: «بحث» يجيبه تاني
    await menu(page,'عرض أسعار');await page.waitForSelector('.ag-win[data-kind="quotes"] .qt');
    assert.equal(await page.textContent('[data-s="no"]'),'جديد');assert.equal((await rows(page)).length,0);
    await page.click('.qt [data-act="find"]');await page.waitForSelector('.sa-pop[data-name="quotes"] tbody tr.on');
    await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.qt-grid tbody tr[data-i]').length===3);
    // «خروج»: الأولى تفضّي (العرض متحفظ)، والتانية تقفل
    await page.click('.qt [data-act="exit"]');
    assert.equal((await rows(page)).length,0);assert.equal(await page.textContent('[data-s="no"]'),'جديد');assert.equal(await page.inputValue('#qtCust'),'');
    // زي فارما فلاي: البيع كان مفتوح ورا العرض (شاشتين مع بعض)، والخروج من العرض بيرجّعه بفاتورته
    await page.click('.qt [data-act="exit"]');await page.waitForSelector('.ag-win[data-kind="quotes"]',{state:'detached'});
    await page.waitForSelector('.ag-win[data-kind="sales"]');assert.equal((await page.$$('.sa-rows tr')).length>=3,true,'فاتورة البيع لسه فيها أصناف العرض');
    await ctx.close();

    // دور مالوش البيع
    const c2=await newCtx(),p2=await c2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'bot','test-pass-9');await menu(p2,'عرض أسعار');
    assert.match(await p2.textContent('.ag-win-body'),/الشاشة دي للي بيبيع/);
    await c2.close();

    // الموبايل
    const c3=await newCtx(412,860),p3=await c3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'taher','test-pass-1');await menu(p3,'عرض أسعار');
    await step(p3,'code','500');await step(p3,'qty','1');await step(p3,'parts','2');
    await step(p3,'code','600');await step(p3,'qty','2');
    assert.equal(await p3.textContent('[data-s="total"]'),'150.00');
    assert.ok(await p3.evaluate(()=>document.documentElement.scrollWidth<=412),'جوه الشاشة');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-quotes-412.png'),fullPage:true});
    await menu(p3,'الآلة الحاسبة',5);await p3.waitForSelector('.ca');
    const ca=await p3.locator('.ca').boundingBox();
    assert.ok(ca.x>=0&&ca.x+ca.width<=412,'الآلة جوه الشاشة');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-calc-412.png')});
    await c3.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html quotes (code/barcode/variable price/search/discount/customer/save + print question/print/draft/find/to sale/exit), calculator Ctrl+Y over the screen, Ctrl+E message, role, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
