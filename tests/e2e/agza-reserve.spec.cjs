// «أجزا» (2026-12-09): «حجز بضائع من عميل» (استمارة حجز بضائع). الدفتر (/rest/v1) مزيّف بأرقام مصنوعة: مفيش PostgreSQL ولا طلب بره.
// بيجرب: الصنف بالكود (علبة وأجزاء)، من غير اسم عميل مايتحفظش، مبلغ الحجز F2 والباقي، الحفظ (اللي اتبعت للدفتر)، «تسليم للعميل» (بيسأل، وبعدها
// الحجز مقفول: الخانات والأزرار مقفولة ومفيش سطر إدخال)، «بحث» بالحالة، حجز تاني و«إلغاء الحجز» (العربون راجع)، المسودة بعد إعادة التحميل،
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
  600:{id:600,name_en:'DEMO SYRUP',name_ar:'',pack_parts:1,unit_name:'زجاجة',price:50,variable_price:false,active:true}};
// زي ph.line_value: الوحدات بتترفع لفوق لأقرب 5 قروش
const lineTotal=(it,packs,units,price)=>{const c=Math.round(price*100),parts=it.pack_parts;return (parts<=1||!units?(packs+(units||0))*c:Math.ceil((packs*c+units*c/parts-0.5)/5-1e-7)*5)/100};

function fakeBooks(){
  const db={saves:[],lists:[],delivers:[],cancels:[],res:{},next:7};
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
    if(p==='/rpc/pos_item')return json(200,ITEMS[body.q]||null);
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',lines:['','','شكرا لزيارتكم','',''],copies:2,order:'sale'});
    if(p==='/v_item_list')return json(200,[{id:500,name_en:'DEMO TAB',name_ar:'',public_price:30,onhand_units:9}]);
    if(p==='/v_customer_pick')return json(200,[{id:100001,name:'عميل تجربة',phone:'01000000009',legacy_id:'77'}]);
    if(p==='/rpc/save_reservation'){const q=body.p;db.saves.push(q);
      const lines=q.lines.map(l=>{const it=ITEMS[l.item_id];
        return {item_id:it.id,name_en:it.name_en,name_ar:'',pack_parts:it.pack_parts,unit_name:it.unit_name,variable:false,packs:l.packs,units:l.units,price:it.price,line_total:lineTotal(it,l.packs,l.units,it.price)}});
      const id=q.id||db.next++,total=lines.reduce((s,l)=>s+l.line_total,0);
      db.res[id]={id,no:'RS-2031-00000'+(id-6),date:q.date,customer_id:q.customer_id,customer:q.customer_id?'عميل تجربة':q.customer_name,customer_name:q.customer_id?null:q.customer_name,
        deposit:q.deposit,total,note:q.note,status:'open',sale_no:null,lines};
      return json(200,{id,no:db.res[id].no,total,deposit:q.deposit,repeat:false})}
    if(p==='/rpc/reservation_get')return db.res[body.p_id]?json(200,{due:db.res[body.p_id].status==='open'?(db.due!==undefined?db.due:db.res[body.p_id].total):null,...db.res[body.p_id]}):json(400,{message:'الحجز ده مش موجود'});
    if(p==='/rpc/reservation_list'){db.lists.push(body.p);
      return json(200,Object.values(db.res).map(r=>({id:r.id,no:r.no,date:r.date,customer:r.customer,lines:r.lines.length,total:r.total,deposit:r.deposit,status:r.status})))}
    if(p==='/rpc/deliver_reservation'){db.delivers.push(body.p);const r=db.res[body.p.id];r.status='delivered';r.sale_no='S-2031-000009';
      return json(200,{id:r.id,sale_no:r.sale_no,total:r.total,deposit:r.deposit,collect:Math.round((r.total-r.deposit)*100)/100,repeat:false})}
    if(p==='/rpc/cancel_reservation'){db.cancels.push(body.p);const r=db.res[body.p.id];r.status='cancelled';return json(200,{id:r.id,no:r.no,refund:r.deposit})}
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
    const rows=page=>page.$$eval('.rs .qt-grid tbody tr[data-i]',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | ')));
    const step=async(page,s,v)=>{const sel=`.rs .aj-in[data-step="${s}"]`;await page.waitForSelector(sel);await page.fill(sel,v);await page.press(sel,'Enter')};
    const msg=page=>page.textContent('#rsMsg');
    const yes=async page=>{await page.waitForSelector('.sa-pop[data-name="ask"]');await page.click('.sa-pop[data-name="ask"] [data-yes]')};

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');
    const today=await page.evaluate(()=>{const d=new Date(),p=x=>(x<10?'0':'')+x;return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())});
    await menu(page,'حجز بضائع من عميل');
    await page.waitForSelector('.ag-win[data-kind="reserve"] .rs');
    assert.equal(await page.textContent('.ag-win-bar b'),'استمارة حجز بضائع');
    assert.equal(await page.textContent('[data-s="no"]'),'جديد');
    assert.equal(await page.inputValue('#rsDate'),today);
    assert.deepEqual(await page.$$eval('.rs .qt-top .sa-f > span:first-child',t=>t.map(x=>x.textContent)),['رقم الحجز','اسم العميل','التاريخ','مبلغ الحجز F2']);
    // الأصناف: علبتين وشريط (70) + زجاجة (50)
    await step(page,'code','500');await step(page,'qty','2');await step(page,'parts','1');
    await step(page,'code','600');await step(page,'qty','1');
    assert.deepEqual(await rows(page),['1 | 500 | DEMO TAB | 2 | 1 | 30.00 | 70.00','2 | 600 | DEMO SYRUP | 1 | 0 | 50.00 | 50.00']);
    assert.equal(await page.textContent('[data-s="sub"]'),'120.00');
    // من غير اسم عميل مايتحفظش
    await page.click('.rs [data-act="save"]');
    assert.match(await msg(page),/اكتب اسم العميل/);assert.equal(db.saves.length,0);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'rsCust');
    await page.keyboard.type('زبون تجربة');
    // مبلغ الحجز F2: الباقي بيتحسب وهو بيكتب
    await page.keyboard.press('F2');assert.equal(await page.evaluate(()=>document.activeElement.id),'rsDep');
    await page.keyboard.type('150');assert.match(await msg(page),/مبلغ الحجز أكبر من اجمالى الاصناف/);
    await page.keyboard.press('Backspace');await page.keyboard.press('Backspace');await page.keyboard.type('0');   // 10
    await page.fill('#rsDep','50');
    assert.equal(await page.textContent('[data-s="dep"]'),'50.00');assert.equal(await page.textContent('[data-s="left"]'),'70.00');
    await page.keyboard.press('Enter');assert.equal(await page.inputValue('#rsDep'),'50.00');
    assert.ok(await page.evaluate(()=>document.activeElement.classList.contains('aj-in')),'Enter يرجّع لخانة الكود');
    await page.fill('#rsNote','يعدّي بكرة');
    if(shots)await page.screenshot({path:path.join(shots,'agza-reserve-1366.png')});
    // الإيصال بيطلع برقم الحجز: قبل الحفظ مفيش طباعة
    await page.click('.rs [data-act="print"]');
    assert.match(await msg(page),/احفظ الحجز الأول عشان الإيصال يطلع برقمه/);
    assert.equal(await page.$('iframe.ag-receipt'),null);
    // الحفظ
    await page.click('.rs [data-act="save"]');
    await page.waitForFunction(()=>/اتحفظ الحجز/.test(document.querySelector('#rsMsg').textContent));
    assert.deepEqual(db.saves[0],{id:null,client_uuid:db.saves[0].client_uuid,date:today,customer_id:null,customer_name:'زبون تجربة',deposit:50,note:'يعدّي بكرة',
      lines:[{item_id:500,packs:2,units:1,price:null},{item_id:600,packs:1,units:0,price:null}]});
    assert.match(db.saves[0].client_uuid,/^[0-9a-f-]{36}$/);
    assert.equal(await page.textContent('[data-s="no"]'),'RS-2031-000001');
    assert.equal(await page.textContent('[data-s="state"]'),'محجوز');
    assert.match(await msg(page),/اتحفظ الحجز RS-2031-000001 — العربون 50.00 والباقي 70.00/);
    // «طباعة» = إيصال الحجز زي فارما فلاي (PreOrderReceipt، 80 مم): رقم الحجز واسم العميل ومبلغ الحجز والباقي، نسخة واحدة
    await page.click('.rs [data-act="print"]');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/RS-2031-000001/.test(f.contentDocument.body.innerText)});
    const printed=await page.$eval('iframe.ag-receipt',f=>f.contentDocument.body.innerText.replace(/\s+/g,' '));
    assert.match(printed,/صيدلية تجربة/);assert.match(printed,/حجز بضائع/);assert.match(printed,/رقم الحجز: RS-2031-000001/);assert.match(printed,/زبون تجربة/);
    assert.match(printed,/120\.00 المجموع 50\.00 مبلغ الحجز 70\.00 الباقى/);assert.match(printed,/شكرا لزيارتكم/);
    assert.equal(await page.$eval('iframe.ag-receipt',f=>f.contentDocument.querySelectorAll('.rc').length),1,'نسخة واحدة');
    assert.match(await msg(page),/اتبعت إيصال الحجز RS-2031-000001 للطابعة/);
    if(shots){const h=await page.$eval('iframe.ag-receipt',f=>f.contentDocument.documentElement.outerHTML);const pg=await page.context().newPage();await pg.setViewportSize({width:340,height:700});await pg.setContent(h);await pg.screenshot({path:path.join(shots,'agza-reserve-receipt.png'),fullPage:true});await pg.close();}
    const exitBox=await page.locator('.rs [data-act="exit"]').boundingBox();
    assert.ok(exitBox.y+exitBox.height<=768,'«خروج» باين على 1366×768');
    // «تسليم للعميل»: المبلغ اللي بيتقال من الدفتر (سعر وضريبة وعرض دلوقتي)، ومن غير سعر مابيسألش
    db.due=125;await page.click('.rs [data-act="deliver"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-pop[data-name="ask"] .sa-qtext'),/بسعر النهارده: 125\.00 \(كان 120\.00 وقت الحجز\).*تحصّل منه 75\.00/);
    await page.keyboard.press('Escape');await page.waitForSelector('.sa-pop[data-name="ask"]',{state:'detached'});
    db.due=30;await page.click('.rs [data-act="deliver"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-pop[data-name="ask"] .sa-qtext'),/ترجّعله 20\.00/);await page.keyboard.press('Escape');await page.waitForSelector('.sa-pop[data-name="ask"]',{state:'detached'});
    // حماية الاسكانر لكل الشاشات (agza.js): علبة اتمررت والسؤال مفتوح مابتتحسبش «نعم»، والمبلغ مابيبقاش باركود
    const scan=code=>page.evaluate(async c=>{const key=(k,code)=>{const el=document.activeElement;return el.dispatchEvent(new KeyboardEvent('keydown',{key:k,code,bubbles:true,cancelable:true}))};
        for(const ch of c){const el=document.activeElement;if(key(ch,'Digit'+ch)&&el.matches('input')){el.value+=ch;el.dispatchEvent(new Event('input',{bubbles:true}))}await new Promise(r=>setTimeout(r,4))}
        const el=document.activeElement;if(key('Enter','Enter')&&el.matches('button'))el.click()},code);
    {delete db.due;await page.click('.rs [data-act="deliver"]');await page.waitForSelector('.sa-pop[data-name="ask"]');await scan('6221234567890');
      assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/ده باركود/);assert.equal(db.delivers.length,0,'الباركود مش «نعم»');
      for(const c of ['12345','301']){await scan(c);assert.equal(db.delivers.length,0,'ولا لاصقة عليها كود الصنف')}
      await page.keyboard.press('Escape');await page.waitForSelector('.sa-pop[data-name="ask"]',{state:'detached'});
      const dep=await page.inputValue('#rsDep');await page.focus('#rsDep');await scan('6221234567890');assert.equal(await page.inputValue('#rsDep'),dep,'والعربون زي ما كان');assert.match(await msg(page),/ده باركود/)}
    db.due=null;await page.click('.rs [data-act="deliver"]');await page.waitForFunction(()=>/مالوش سعر/.test(document.querySelector('#rsMsg').textContent));assert.equal(db.delivers.length,0);delete db.due;
    // بيسأل، وبعدها فاتورة والحجز مقفول
    await page.click('.rs [data-act="deliver"]');
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-pop[data-name="ask"] .sa-qtext'),/تسليم الحجز RS-2031-000001 للعميل؟.*تحصّل منه 70.00/);
    await page.click('.sa-pop[data-name="ask"] [data-yes]');
    await page.waitForFunction(()=>/اتسلّم الحجز في فاتورة/.test(document.querySelector('#rsMsg').textContent));
    assert.deepEqual(db.delivers[0],{id:7,client_uuid:db.delivers[0].client_uuid});assert.match(db.delivers[0].client_uuid,/^[0-9a-f-]{36}$/);
    assert.match(await msg(page),/اتسلّم الحجز في فاتورة S-2031-000009 — حصّل من العميل 70.00 \(الفاتورة 120.00 والعربون 50.00\)/);
    assert.equal(await page.textContent('[data-s="state"]'),'اتسلّم · S-2031-000009');
    assert.equal(await page.$('.rs .aj-in'),null,'مفيش سطر إدخال في حجز مقفول');
    assert.deepEqual(await page.$$eval('.rs [data-edit]',b=>b.map(x=>x.disabled)),[true,true,true,true]);
    assert.ok(await page.$eval('#rsCust',e=>e.disabled));assert.ok(await page.$eval('#rsDep',e=>e.disabled));
    const exit2=await page.locator('.rs [data-act="exit"]').boundingBox();assert.ok(exit2.y+exit2.height<=768,'«خروج» باين بعد التسليم');
    if(shots)await page.screenshot({path:path.join(shots,'agza-reserve-delivered-1366.png')});
    // حجز تاني بكارت عميل، وإلغاؤه
    await page.click('.rs [data-act="new"]');
    assert.equal(await page.textContent('[data-s="no"]'),'جديد');assert.equal(await page.textContent('[data-s="state"]'),'');
    await step(page,'code','600');await page.waitForSelector('.rs .aj-in[data-step="qty"]');
    {const q=await page.inputValue('.rs .aj-in[data-step="qty"]');await scan('6221234567890');assert.equal(await page.inputValue('.rs .aj-in[data-step="qty"]'),q,'والكمية مابتبقاش باركود');assert.match(await msg(page),/ده باركود/)}
    await step(page,'qty','2');
    await page.click('.rs [data-act="cust"]');await page.waitForSelector('.sa-pop[data-name="cust"]');
    await page.fill('#rsFindQ','عميل');await page.waitForSelector('.sa-pop[data-name="cust"] tbody tr.on');await page.keyboard.press('Enter');
    assert.equal(await page.inputValue('#rsCust'),'عميل تجربة');
    await page.fill('#rsDep','20');
    await page.click('.rs [data-act="save"]');await page.waitForFunction(()=>/RS-2031-000002/.test(document.querySelector('#rsMsg').textContent));
    assert.equal(db.saves.at(-1).customer_id,100001);
    await page.click('.rs [data-act="cancel"]');
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-pop[data-name="ask"] .sa-qtext'),/إلغاء الحجز RS-2031-000002؟ العربون \(20.00\) بيرجع للعميل/);
    await page.click('.sa-pop[data-name="ask"] [data-yes]');
    await page.waitForFunction(()=>/اتلغى الحجز/.test(document.querySelector('#rsMsg').textContent));
    assert.deepEqual(db.cancels,[{id:8}]);
    assert.match(await msg(page),/اتلغى الحجز RS-2031-000002 — رجّع للعميل 20.00/);
    assert.equal(await page.textContent('[data-s="state"]'),'اتلغى');
    // «بحث»: الحجوزات بحالتها
    await page.click('.rs [data-act="find"]');await page.waitForSelector('.sa-pop[data-name="found"] tbody tr.on');
    assert.deepEqual(await page.$$eval('.qt-found tbody tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent).join(' | '))),
      ['RS-2031-000001 | '+today+' | زبون تجربة | 2 | 120.00 | 50.00 | اتسلّم','RS-2031-000002 | '+today+' | عميل تجربة | 1 | 100.00 | 20.00 | اتلغى']);
    assert.ok(db.lists[0].from&&db.lists[0].to===today&&db.lists[0].q==='');
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('[data-s="no"]').textContent==='RS-2031-000001');
    assert.equal((await rows(page)).length,2);
    // مسودة جديدة بتفضل بعد إعادة التحميل
    await page.click('.rs [data-act="new"]');await step(page,'code','600');await step(page,'qty','1');
    await page.reload();await page.waitForSelector('#app:not(.hidden)');
    await menu(page,'حجز بضائع من عميل');await page.waitForSelector('.rs .qt-grid tbody tr[data-i]');
    assert.equal((await rows(page)).length,1);assert.match(await msg(page),/فيه 1 صنف في حجز لسه ماتحفظش/);
    // «خروج»: يسأل عن الحفظ، «لا» ← «الغاء المدخلات» ← نعم
    await page.click('.rs [data-act="exit"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    await page.click('.sa-pop[data-name="ask"] [data-no]');await yes(page);
    assert.equal((await rows(page)).length,0);
    await page.click('.rs [data-act="exit"]');await page.waitForSelector('.ag-win',{state:'detached'});
    await ctx.close();

    // دور مالوش البيع
    const c2=await newCtx(),p2=await c2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'bot','test-pass-9');await menu(p2,'حجز بضائع من عميل');
    assert.match(await p2.textContent('.ag-win-body'),/الشاشة دي للي بيبيع/);
    await c2.close();

    // الموبايل
    const c3=await newCtx(412,860),p3=await c3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'taher','test-pass-1');await menu(p3,'حجز بضائع من عميل');
    await step(p3,'code','500');await step(p3,'qty','1');await step(p3,'parts','2');
    await step(p3,'code','600');await step(p3,'qty','2');
    await p3.fill('#rsCust','زبون');await p3.fill('#rsDep','30');
    assert.equal(await p3.textContent('[data-s="left"]'),'120.00');
    assert.ok(await p3.evaluate(()=>document.documentElement.scrollWidth<=412),'جوه الشاشة');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-reserve-412.png'),fullPage:true});
    await c3.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html reservation (code/parts/customer required/deposit F2/save/print/deliver locks it/new with card + cancel/find by status/draft/exit), role, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
