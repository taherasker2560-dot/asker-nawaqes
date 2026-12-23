// «أجزا» المرحلة 3 (2026-12-07): «كروت الموردين» (Ctrl+O) وكروت العملاء: آجلون (Ctrl+Z) وتوصيل (Ctrl+H). الدفتر (/rest/v1) مزيّف في
// الذاكرة بموردين وعملاء مصنوعين: مفيش PostgreSQL ولا أي طلب بره. بيجرب: القايمة والبحث، الكارت (إضافة وتعديل وتليفونات و F10 والخروج
// من غير حفظ)، الحذف والاسترجاع، «خيارات مورد» وتقاريره (إجمالي واكسل)، «المديونية» و«تقرير كل المدينين»، الصيدلي والكاشير، وعرض 412.
// AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

// الدفتر المزيّف: 3 موردين (واحد في المحذوفة)، و3 عملاء (آجلين وتوصيل)، وكل الأرقام مصنوعة
function fakeBooks(){
  const db={calls:[],saves:[],actives:[],statements:[],lineCalls:[],
    suppliers:[
      {id:1,legacy_id:'11',short:'ALF',name:'مخزن الألف',phone:'201000000001',phones:['01000000001','034000001'],active:true,building:'5',street:'شارع التجربة',district:'حي أول',flat:'2',check_name:'شركة الألف',unsettled:900,balance:700},
      {id:2,legacy_id:'12',short:'BTA',name:'شركة بيتا للأدوية',phone:null,phones:[],active:true,unsettled:0,balance:0},
      {id:3,legacy_id:'13',short:'OLD',name:'مورد قديم',phone:null,phones:[],active:false,unsettled:0,balance:0}],
    customers:[
      {id:7,legacy_id:'70',name:'عميل تجربة أحمد',phone:'201000000007',other_phones:[],area:'حي أول',address:'عنوان تجربة',terms:'',credit_limit:500,max_ticket:100,discount_pct:5,is_credit:true,is_delivery:false,active:true,balance:120},
      {id:8,legacy_id:'80',name:'عميلة تجربة منى',phone:null,other_phones:[],area:'',address:'',terms:'',credit_limit:0,max_ticket:0,is_credit:true,is_delivery:true,active:true,balance:0},
      {id:9,legacy_id:'90',name:'توصيل تجربة',phone:'201000000009',other_phones:[],area:'',address:'برج 9',terms:'',credit_limit:0,max_ticket:0,is_credit:false,is_delivery:true,active:true,balance:0}]};
  const show=p=>String(p).replace(/^20(1[0125]\d{8})$/,'0$1');
  const sup=id=>db.suppliers.find(s=>s.id===id),cus=id=>db.customers.find(c=>c.id===id);
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),sp=u.searchParams;
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    db.calls.push(req.method()+' '+p+u.search);
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'م. طاهر',role:'owner'});
      if(body.username==='cash'&&body.password==='test-pass-2')return json(200,{token:'tok-cash',name:'كاشير',role:'cashier'});
      if(body.username==='phar'&&body.password==='test-pass-3')return json(200,{token:'tok-phar',name:'صيدلي',role:'pharmacist'});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    const owner=auth==='Bearer tok-owner';
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/suppliers')return json(200,db.suppliers.map(s=>({id:s.id,legacy_id:s.legacy_id,short:s.short,name:s.name,phone:s.phone,phones:s.phones,active:s.active})));
    if(p==='/customers'){
      const only=sp.get('is_delivery')==='eq.true'?'is_delivery':'is_credit';
      return json(200,db.customers.filter(c=>c[only]).map(c=>({id:c.id,legacy_id:c.legacy_id,name:c.name,phone:c.phone,other_phones:c.other_phones,active:c.active})));
    }
    if(p==='/rpc/supplier_card'){
      const s=sup(body.p_id);if(!s)return json(200,null);
      return json(200,{id:s.id,code:s.legacy_id,name:s.name,short:s.short,phones:s.phones,building:s.building||null,street:s.street||null,district:s.district||null,flat:s.flat||null,check_name:s.check_name||null,active:s.active,
        money:owner?{unsettled:s.unsettled,balance:s.balance,account:s.unsettled-s.balance}:null});
    }
    if(p==='/rpc/customer_card'){
      const c=cus(body.p_id);if(!c)return json(200,null);
      return json(200,{id:c.id,code:c.legacy_id,name:c.name,phones:[c.phone].concat(c.other_phones).filter(Boolean).map(show),area:c.area,address:c.address,terms:c.terms,
        credit_limit:c.credit_limit,max_ticket:c.max_ticket,discount_pct:c.discount_pct||0,is_credit:c.is_credit,is_delivery:c.is_delivery,active:c.active,balance:c.balance});
    }
    if(p==='/rpc/save_supplier'){
      const x=body.p;db.saves.push(x);
      if(db.suppliers.some(s=>s.name===x.name&&s.id!==x.id))return json(409,{message:'فيه مورد بالاسم ده: '+x.name});
      let s=x.id?sup(x.id):null;if(!s){s={id:20+db.saves.length,legacy_id:null,active:true,unsettled:0,balance:0};db.suppliers.push(s)}
      Object.assign(s,{name:x.name,short:x.short,phones:x.phones,phone:x.phones[0]||null,building:x.building,street:x.street,district:x.district,flat:x.flat,check_name:x.check_name});
      return json(200,{id:s.id,name:s.name});
    }
    if(p==='/rpc/save_customer'){
      const x=body.p;db.saves.push(x);
      let c=x.id?cus(x.id):null;if(!c){c={id:100+db.saves.length,legacy_id:null,active:true,balance:0,is_credit:!x.delivery,is_delivery:x.delivery};db.customers.push(c)}
      const dup=db.customers.find(o=>o!==c&&x.phones.some(n=>o.phone&&show(o.phone)===n));
      Object.assign(c,{name:x.name,phone:x.phones[0]||null,other_phones:x.phones.slice(1),area:x.area,address:x.address,terms:x.terms,credit_limit:x.credit_limit,max_ticket:x.max_ticket});if('discount_pct' in x)c.discount_pct=x.discount_pct;
      return json(200,{id:c.id,name:c.name,warn:dup?'الرقم '+x.phones[0]+' متسجل كمان على «'+dup.name+'»':null});
    }
    if(p==='/rpc/card_set_active'){
      if(!owner)return json(403,{message:'مش مسموح'});
      db.actives.push(body);(body.p_kind==='supplier'?sup(body.p_id):cus(body.p_id)).active=body.p_active;return json(204);
    }
    if(p==='/rpc/supplier_payments')return json(200,{n:2,total:150,rows:[
      {at:'2026-12-05T10:00:00+02:00',amount:100,account:'درج تجربة',receipt_no:'R-5',note:null},
      {at:'2026-11-20T10:00:00+02:00',amount:50,account:'درج تجربة',receipt_no:null,note:'دفعة'}]});
    if(p==='/rpc/supplier_items')return json(200,{n:2,rows:[
      {id:1001,name_en:'TEST DRUG 10 TAB',name_ar:'دوا تجربة',public_price:20,pack_parts:2,units:5},
      {id:1002,name_en:'SAMPLE SYRUP',name_ar:'شراب تجربة',public_price:35.5,pack_parts:1,units:3}]});
    if(p==='/rpc/supplier_discounts')return json(200,{rows:[{item_id:1001,name_en:'TEST DRUG 10 TAB',day:'2026-12-01',price:20,packs:10,bonus:1,disc:22.5}]});
    if(p==='/rpc/customer_statement'){
      db.statements.push(body);
      if(body.p_from==='2026-12-02'&&body.p_to==='2026-12-07')return void setTimeout(()=>json(200,{from:body.p_from,to:body.p_to,opening:777,balance:120,n:0,rows:[]}),700);   // رد بطيء لفترة اتغيّرت بعدها
      const short=body.p_from==='2026-12-01';
      return json(200,{from:body.p_from||'2026-09-08',to:body.p_to||'2026-12-07',opening:short?100:0,balance:120,n:short?1:2,rows:[
        ...(short?[]:[{id:1,at:'2026-10-01T10:00:00+03:00',day:'2026-10-01',type:'sale',amount:100,note:null,no:'S-2026-000001'}]),
        {id:2,at:'2026-12-02T10:00:00+02:00',day:'2026-12-02',type:'sale',amount:20,note:null,no:'S-2026-000002'}].map((r,i,a)=>({...r,after:(short?100:0)+a.slice(0,i+1).reduce((s,x)=>s+x.amount,0)}))});
    }
    if(p==='/rpc/customer_money')return json(200,owner?{unsettled:120,balance:100,account:20}:null);
    if(p==='/rpc/customer_lines'){
      db.lineCalls.push(body.p);
      const L=(no,kind,day,code,name,parts,qty,total,cost)=>({no,kind,day,time:'10:00',item_id:code,code,name,parts,qty,packs:Math.trunc(qty/parts),units:qty-Math.trunc(qty/parts)*parts,
        price:Math.round(total/qty*parts*100)/100,total,cost:owner?cost:null,profit:owner?total-cost:null});
      const rows=[L('S-2026-000002','مبيعات','2026-12-02',1001,'TEST DRUG 10 TAB',2,3,30,20),L('S-2026-000001','مبيعات','2026-10-01',1001,'TEST DRUG 10 TAB',2,2,20,14),
        L('S-2026-000001','مبيعات','2026-10-01',1002,'SAMPLE SYRUP',1,2,71,50)];
      return json(200,{from:body.p.unsettled?null:body.p.from,to:body.p.unsettled?null:body.p.to,n:rows.length,cost:owner,rows});
    }
    if(p==='/rpc/debtors_report')return json(200,{n:2,total:120,rows:db.customers.filter(c=>c.active&&c.is_credit).map(c=>({id:c.id,code:c.legacy_id||String(c.id),name:c.name,phone:c.phone?show(c.phone):null,balance:c.balance}))});
    if(p==='/rpc/firm_head')return json(200,{name:'صيدلية تجربة',name_en:null,address:'شارع تجربة',city:null,tel:null,tel2:null,logo:null});
    if(p==='/rpc/customer_unsettled')return json(200,{balance:100,n:2,rows:[{doc_type:'sale',doc_id:1,no:'S-1',day:'2031-01-01',rest:120,sub:null},{doc_type:'sale_return',doc_id:2,no:'SR-1',day:'2031-01-02',rest:-20,sub:null}]});
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const newCtx=async()=>{const c=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo',acceptDownloads:true});
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,p)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const shot=async(name,pg)=>{if(shots)await (pg||page).screenshot({path:path.join(shots,name+'.png')})};
    const namesAre=list=>page.waitForFunction(n=>JSON.stringify([...document.querySelectorAll('#cdRows tr td span')].map(s=>s.textContent))===JSON.stringify(n),list);
    const msgHas=re=>page.waitForFunction(s=>new RegExp(s).test((document.querySelector('#cdMsg')||{}).textContent||''),re.source);
    const layer=name=>page.waitForSelector(`.cd-layer[data-layer="${name}"]`);
    const noLayer=name=>page.waitForSelector(`.cd-layer[data-layer="${name}"]`,{state:'detached'});
    const inLayer=(name,sel)=>`.cd-layer[data-layer="${name}"] ${sel}`;
    // الأسهم في قايمة الخيارات (طلبه 2026-12-15): لتحت = الزرار اللي بعده، لفوق = اللي قبله، وأول زرار بيقف
    const optAt=name=>page.evaluate(n=>{const l=[...document.querySelectorAll(`.cd-layer[data-layer="${n}"] .cd-optbtns button`)].filter(b=>!b.disabled);return l.indexOf(document.activeElement)},name);
    const arrowsWalk=async name=>{
      await page.waitForFunction(()=>document.activeElement&&document.activeElement.closest('.cd-optbtns'));
      const n=await page.$$eval(inLayer(name,'.cd-optbtns button'),l=>l.filter(b=>!b.disabled).length);
      const from=await optAt(name);assert.ok(from>=0,'المؤشر على زرار من الخيارات');
      await page.keyboard.press('ArrowDown');assert.equal(await optAt(name),Math.min(from+1,n-1),'السهم لتحت');
      await page.keyboard.press('ArrowDown');assert.equal(await optAt(name),Math.min(from+2,n-1),'السهم لتحت تاني');
      for(let i=0;i<n+1;i++)await page.keyboard.press('ArrowUp');
      assert.equal(await optAt(name),0,'السهم لفوق لحد أول زرار ويقف');
      assert.ok(await page.$(inLayer(name,'.cd-optbtns')),'الخيارات لسه مفتوحة');
    };
    const val=(f)=>page.inputValue(inLayer('card',`[data-f="${f}"]`));
    const rowsText=name=>page.$$eval(inLayer(name,'tbody tr'),t=>t.map(r=>[...r.children].map(c=>c.textContent.trim())));
    await login(page,'taher','test-pass-1');

    // Ctrl+O: كروت الموردين، الحاليين بس، والبحث بالرمز والتليفون
    await page.keyboard.press('Control+KeyO');
    await namesAre(['مخزن الألف','شركة بيتا للأدوية']);
    assert.match(await page.textContent('.ag-win-bar b'),/الموردين/);
    assert.equal(await page.textContent('#cdCount'),'2 مورد');
    await shot('agza-cards-suppliers-1366');
    await page.fill('#cdQ','alf');await namesAre(['مخزن الألف']);
    await page.fill('#cdQ','4000001');await namesAre(['مخزن الألف']);
    await page.fill('#cdQ','الالف');await namesAre(['مخزن الألف']);            // الهمزة مش فارقة
    await page.fill('#cdQ','');await namesAre(['مخزن الألف','شركة بيتا للأدوية']);

    // «خيارات مورد»: التليفونات والمديونية = غير المسدد − رصيد بالحساب
    await page.click('[data-act="options"]');await layer('options');
    assert.equal(await page.textContent(inLayer('options','[data-m="unsettled"]')),'900.00');
    assert.equal(await page.textContent(inLayer('options','[data-m="account"]')),'200.00');
    assert.equal(await page.textContent(inLayer('options','[data-m="balance"]')),'700.00');
    await shot('agza-cards-options-1366');
    // تقرير المدفوعات: إجمالي، بحث، واكسل
    await page.click(inLayer('options','[data-opt="payments"]'));await layer('payments');
    assert.equal(await page.textContent(inLayer('payments','.cd-rn')),'Showing 2 out of 2');
    await page.click(inLayer('payments','[data-r="total"]'));
    assert.equal(await page.textContent(inLayer('payments','.cd-rtotal')),'المبلغ: 150.00');
    await page.fill(inLayer('payments','.cd-rq'),'دفعة');
    assert.equal(await page.textContent(inLayer('payments','.cd-rn')),'Showing 1 out of 2');
    const [dl]=await Promise.all([page.waitForEvent('download'),page.click(inLayer('payments','[data-r="csv"]'))]);
    const csv=fs.readFileSync(await dl.path(),'utf8');
    assert.ok(csv.startsWith('﻿"التاريخ","المبلغ"'),'اكسل بترميز عربي: '+csv.slice(0,40));
    assert.match(csv,/"20\/11\/2026","50\.00"/);
    await page.keyboard.press('Escape');await noLayer('payments');
    assert.ok(await page.$('.cd-layer[data-layer="options"]'),'Esc بيقفل التقرير بس');
    // الأصناف المسجلة (الموجود بالعلبة) والخصومات
    await page.click(inLayer('options','[data-opt="items"]'));await layer('items');
    assert.deepEqual((await rowsText('items'))[0],['1001','TEST DRUG 10 TAB','20.00','2.5']);
    await page.click(inLayer('items','button[data-x].it-btn'));await noLayer('items');
    await page.click(inLayer('options','[data-opt="discounts"]'));await layer('discounts');
    assert.deepEqual((await rowsText('discounts'))[0],['1001','TEST DRUG 10 TAB','01/12/2026','20.00','10','1','22.5']);
    await page.keyboard.press('Escape');await noLayer('discounts');
    await page.keyboard.press('Escape');await noLayer('options');
    assert.ok(await page.$('#cdRows'),'Esc التالت لسه في شاشة الموردين');

    // Enter على مورد = «خيارات مورد» زي فارما فلاي (طلبه 2026-12-15: «عممه على كل الحسابات»)، مش التعديل
    await page.keyboard.press('Enter');await layer('options');
    assert.equal(await page.$('.cd-layer[data-layer="card"]'),null,'مافتحش التعديل');
    await arrowsWalk('options');
    await page.keyboard.press('Escape');await noLayer('options');
    // تعديل مورد: زرار «تعديل»، رقم جديد بـ F2، والحفظ F10
    await page.click('[data-act="edit"]');await layer('card');
    assert.equal(await val('name'),'مخزن الألف');assert.equal(await val('short'),'ALF');assert.equal(await val('check_name'),'شركة الألف');
    assert.equal((await page.$$(inLayer('card','li[data-ph]'))).length,2);
    await page.fill(inLayer('card','.cd-phonein'),'010 0000 0002');await page.keyboard.press('F2');
    assert.equal((await page.$$(inLayer('card','li[data-ph]'))).length,3);
    await page.focus(inLayer('card','li[data-ph="1"]'));await page.keyboard.press('Delete');
    assert.equal((await page.$$(inLayer('card','li[data-ph]'))).length,2);
    await page.fill(inLayer('card','[data-f="district"]'),'حي تاني');
    await shot('agza-cards-supplier-card-1366');
    await page.keyboard.press('F10');await noLayer('card');await msgHas(/«مخزن الألف» اتحفظ/);
    let s=db.saves.at(-1);
    assert.deepEqual([s.id,s.short,s.district,s.phones],[1,'ALF','حي تاني',['01000000001','01000000002']]);

    // الخروج من كارت اتغيّر: بيسأل، «لا» يفضل فيه و«نعم» يقفل من غير حفظ
    await page.dblclick('#cdRows tr:nth-child(1)');await layer('card');
    await page.fill(inLayer('card','[data-f="street"]'),'شارع تاني');
    await page.keyboard.press('Escape');await page.waitForSelector(inLayer('card','.cd-cardask [data-no]'));
    await page.click(inLayer('card','.cd-cardask [data-no]'));assert.ok(await page.$('.cd-layer[data-layer="card"]'));
    const nSaves=db.saves.length;
    await page.click(inLayer('card','.it-bottom [data-x]'));await page.click(inLayer('card','.cd-cardask [data-yes]'));await noLayer('card');
    assert.equal(db.saves.length,nSaves,'مفيش حفظ');

    // مورد جديد: من غير اسم بيقول، واسم متكرر بيرجع رسالة الدفتر، وبعدين يتحفظ ويتعلّم عليه في القايمة
    await page.click('[data-act="new"]');await layer('card');
    await page.keyboard.press('F10');
    assert.equal(await page.textContent(inLayer('card','.cd-cardmsg')),'اكتب اسم المورد');
    await page.fill(inLayer('card','[data-f="name"]'),'شركة بيتا للأدوية');await page.keyboard.press('F10');
    // زي فارما فلاي: الاسم أو الرمز متسجل لمورد تاني بيترفض قبل الحفظ
    await page.waitForFunction(()=>/تمت اضافة اسم او اختصار هذا المورد من قبل \(«شركة بيتا للأدوية» BTA\)/.test(document.querySelector('.cd-cardmsg').textContent));
    await page.fill(inLayer('card','[data-f="name"]'),'مورد جديد للتجربة');await page.fill(inLayer('card','[data-f="short"]'),'alf');await page.keyboard.press('F10');
    await page.waitForFunction(()=>/تمت اضافة اسم او اختصار هذا المورد من قبل \(«مخزن الألف» ALF\)/.test(document.querySelector('.cd-cardmsg').textContent));
    await page.fill(inLayer('card','[data-f="short"]'),'');
    await page.fill(inLayer('card','.cd-phonein'),'01000000003');            // مكتوب ومااتضافش: يدخل مع الحفظ
    await page.click(inLayer('card','[data-save]'));await noLayer('card');
    await namesAre(['مخزن الألف','شركة بيتا للأدوية','مورد جديد للتجربة']);
    assert.deepEqual(db.saves.at(-1).phones,['01000000003']);
    assert.equal(await page.textContent('#cdRows tr.sel td span'),'مورد جديد للتجربة');

    // الحذف: بيقول المديونية ويسأل، وبعدين من «المحذوفة» يرجع
    await page.click('#cdRows tr:nth-child(1)');await page.click('[data-act="del"]');
    await page.waitForSelector('#cdAsk [data-ask="yes"]');
    assert.match(await page.textContent('#cdAsk'),/تحذف «مخزن الألف»؟ المديونية على حسابه 700\.00/);
    await page.keyboard.press('Escape');assert.equal(await page.innerHTML('#cdAsk'),'');assert.equal(db.actives.length,0);
    await page.click('[data-act="del"]');await page.click('#cdAsk [data-ask="yes"]');await msgHas(/راح للمحذوفة/);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'cdQ','المؤشر رجع لخانة البحث بعد «نعم»');
    await namesAre(['شركة بيتا للأدوية','مورد جديد للتجربة']);
    await page.click('[data-tab="off"]');await namesAre(['مخزن الألف','مورد قديم']);
    assert.equal(await page.textContent('[data-act="del"]'),'استرجاع');
    await page.click('#cdRows tr:nth-child(1)');await page.click('[data-act="del"]');await msgHas(/رجع للعمليات الحالية/);
    await namesAre(['مورد قديم']);
    assert.deepEqual(db.actives.map(a=>[a.p_kind,a.p_id,a.p_active]),[['supplier',1,false],['supplier',1,true]]);
    await page.keyboard.press('Escape');await page.waitForSelector('#cdRows',{state:'detached'});   // Esc من القايمة بيقفل الشاشة

    // Ctrl+Z: الآجلون بس
    await page.keyboard.press('Control+KeyZ');
    await namesAre(['عميل تجربة أحمد','عميلة تجربة منى']);
    assert.equal(await page.textContent('.ag-win-bar b'),'كروت العملاء الآجلون');
    await shot('agza-cards-credit-1366');
    // Insert = «اضافة» في كل شاشات القوايم (2026-12-23)، وعميل آجل بنفس اسم واحد موجود بيتسأل عليه، و«لا» = المؤشر يرجع للكارت ومفيش حفظ
    await page.keyboard.press('Insert');await layer('card');{const n=db.saves.length;
    await page.fill(inLayer('card','[data-f="name"]'),'عميل تجربة أحمد');await page.keyboard.press('F10');await page.waitForSelector(inLayer('card','.it-ask'));
    assert.match(await page.textContent(inLayer('card','.it-ask')),/فيه عميل بنفس الاسم: «عميل تجربة أحمد» كود 70/);
    await page.keyboard.press('Escape');await page.waitForSelector(inLayer('card','.it-ask'),{state:'detached'});assert.equal(db.saves.length,n,'«لا»: مااتحفظش');
    assert.ok(await page.evaluate(()=>!!document.activeElement.closest('.cd-layer[data-layer="card"]')),'المؤشر جوه الكارت')}
    await page.fill(inLayer('card','[data-f="name"]'),'');await page.keyboard.press('Escape');
    if(await page.$(inLayer('card','.it-ask')))await page.keyboard.press('KeyY');await noLayer('card');
    await page.click('#cdRows tr:nth-child(1)');await page.focus('#cdQ');
    // Enter على عميل آجل = «خيارات العميل» زي فارما فلاي (مش التعديل)
    await page.keyboard.press('Enter');await layer('copts');
    assert.equal(await page.textContent('.cd-layer[data-layer="copts"] .cd-who'),'عميل تجربة أحمد');
    assert.equal(await page.$('.cd-layer[data-layer="card"]'),null,'مافتحش التعديل');
    await arrowsWalk('copts');
    await page.keyboard.press('Escape');await noLayer('copts');
    // الكارت (زرار «تعديل»): الحدود والتليفونات؛ الرقم المربع بيتعلّم كله بالدوسة
    await page.click('[data-act="edit"]');await layer('card');
    assert.equal(await val('credit_limit'),'500.00');assert.equal(await val('max_ticket'),'100.00');
    await page.click(inLayer('card','[data-f="max_ticket"]'));await page.keyboard.type('250');
    assert.equal(await val('max_ticket'),'250');
    // «نسبة الخصم الممنوحة للعميل» (البيع الآجل بيتعمل بيها لوحده)
    assert.equal(await val('discount_pct'),'5');
    await page.fill(inLayer('card','[data-f="discount_pct"]'),'7.5');
    await page.fill(inLayer('card','[data-f="terms"]'),'يسدد أول كل شهر');
    assert.ok(await page.evaluate(()=>document.querySelector('.cd-layer [data-save]').getBoundingClientRect().bottom<=window.innerHeight),'«حفظ» باين من غير سكرول على 1366×768');
    await shot('agza-cards-customer-card-1366');
    await page.keyboard.press('F10');await noLayer('card');
    s=db.saves.at(-1);
    assert.deepEqual([s.id,s.credit_limit,s.max_ticket,s.discount_pct,s.terms,s.delivery,s.phones],[7,500,250,7.5,'يسدد أول كل شهر',undefined,['01000000007']]);

    // «المديونية»: الرصيد وكشف الفترة، وتغيير التاريخ بيجيب من الدفتر
    await page.click('#cdRows tr:nth-child(1)');await page.click('[data-act="debt"]');await layer('statement');
    assert.equal(await page.textContent(inLayer('statement','.cd-st b')),'120.00');
    let rows=await rowsText('statement');
    assert.deepEqual(rows.map(r=>[r[1],r[5]]),[['رصيد قبل الفترة','0.00'],['فاتورة بيع','100.00'],['فاتورة بيع','120.00']]);
    await page.fill(inLayer('statement','.cd-from'),'2026-12-01');
    await page.waitForFunction(()=>document.querySelectorAll('.cd-layer[data-layer="statement"] tbody tr').length===2);
    assert.deepEqual(db.statements.at(-1),{p_id:7,p_from:'2026-12-01',p_to:'2026-12-07'});
    await page.click(inLayer('statement','[data-r="total"]'));
    assert.equal(await page.textContent(inLayer('statement','.cd-rtotal')),'عليه: 20.00 · له: 0.00');
    await shot('agza-cards-statement-1366');
    // «من» وبعدها «إلى» بسرعة، ورد الأولى وصل بعد التانية: الجدول يفضل على اللي مكتوب في التاريخين (2026-12-23)
    await page.fill(inLayer('statement','.cd-from'),'2026-12-02');await page.fill(inLayer('statement','.cd-to'),'2026-12-05');await page.waitForTimeout(1100);
    assert.ok(db.statements.some(x=>x.p_from==='2026-12-02'&&x.p_to==='2026-12-07')&&db.statements.at(-1).p_to==='2026-12-05');
    assert.doesNotMatch(await page.textContent(inLayer('statement','tbody')),/777/,'رد الفترة القديمة ماغطّاش على الجديدة');
    await page.keyboard.press('Escape');await noLayer('statement');
    // «طباعة كشف حساب»: زرار واحد من القايمة بيفتح الكشف ويطبعه على طول
    await page.evaluate(()=>{window.__printed=0;window.print=()=>{window.__printed+=1}});
    await page.click('[data-act="stprint"]');await layer('statement');
    await page.waitForFunction(()=>window.__printed===1);
    assert.equal(await page.textContent(inLayer('statement','.cd-st b')),'120.00');
    await page.keyboard.press('Escape');await noLayer('statement');
    // «مطالبة العميل» (فارما فلاي CustomerMotalba): الفواتير اللي لسه وإجمالي المطالبة بالحروف
    await page.click('[data-act="claim"]');await layer('claim');
    await page.fill('.cd-layer[data-layer="claim"] .cd-upto','2031-01-01');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt'),b=f&&f.contentDocument&&f.contentDocument.body;return b&&/مطالبة المبيعات الغير مسددة/.test(b.innerText)});
    const claim=await page.$eval('iframe.ag-receipt',f=>f.contentDocument.body.innerText.replace(/\s+/g,' '));
    // اللي بعد التاريخ ده مش في المطالبة، والرصيد رصيد اليوم ده من كشف الحساب
    assert.match(claim,/حتى تاريخ 01\/01\/2031/);assert.match(claim,/S-1 01\/01\/2031 120\.00 مبيعات آجلة/);assert.doesNotMatch(claim,/SR-1/);
    assert.match(claim,/اجمالى المبيعات 120\.00 رصيد بالحساب 0\.00 اجمالى المطالبة 120\.00/);
    assert.equal(db.statements.at(-1).p_to,'2031-01-01');
    await page.evaluate(()=>document.querySelector('iframe.ag-receipt').remove());
    // «خيارات عميل آجل» زي فارما فلاي: الأزرار بكلامهم، والمديونية على الجنب
    await page.click('[data-act="copts"]');await layer('copts');
    assert.deepEqual(await page.$$eval('.cd-layer[data-layer="copts"] .cd-optbtns .it-btn',b=>b.map(x=>x.textContent.replace(/\s+/g,' ').trim())),
      ['متابعة المبيعات لهذا العميل','متابعة مدفوعات هذا العميل','كشف حساب للعميل','طباعة كشف حساب مجمع بالأصناف للمبيعات الغير مسددة',
       'تقرير مبيعات مجمع بالأصناف للمبيعات الغير مسددة','طباعة الحركة بالأصناف للمبيعات الغير مسددة','تقرير الارباح للمبيعات',
       'جدولة المديونية','اقساط مستحقة على العملاء','عملاء تابعون','مديونية التبادل','خروج']);
    assert.deepEqual(await page.$$eval('.cd-layer[data-layer="copts"] .cd-money dd',d=>d.map(x=>x.textContent)),['120.00','20.00','100.00']);
    await shot('agza-cards-custoptions-1366');
    // «تقرير مبيعات مجمع بالأصناف»: الصنف مرة واحدة بمجموعه (3 + 2 شريط من علبة 2 = علبتين وشريط)، من غير طباعة
    await page.evaluate(()=>{window.__printed=0});
    await page.click('[data-copt="group"]');await layer('cgroup');
    assert.deepEqual(db.lineCalls.at(-1),{customer_id:7,unsettled:true});
    assert.deepEqual((await rowsText('cgroup')).map(r=>r.join('|')),['1002|SAMPLE SYRUP|2|0|71.00','1001|TEST DRUG 10 TAB|2|1|50.00']);
    assert.equal(await page.evaluate(()=>window.__printed),0);
    await page.keyboard.press('Escape');await noLayer('cgroup');
    // «طباعة الحركة بالأصناف»: كل سطر، وبتطبع على طول
    await page.click('[data-copt="lines"]');await layer('clines');
    // المطبوع بشكل «كشف لحركة المبيعات الغير مسددة و المدفوعات»: كل عملية وتحتها أصنافها
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt'),b=f&&f.contentDocument&&f.contentDocument.body;return b&&/كشف لحركة المبيعات الغير مسددة و المدفوعات/.test(b.innerText)});
    const moves=await page.$eval('iframe.ag-receipt',f=>f.contentDocument.body.innerText.replace(/\s+/g,' '));
    assert.match(moves,/رصيد ومدفوعات قبل العمليات دي 0\.00|01\/01\/2031 فاتورة بيع رقم S-1/);assert.match(moves,/مرتجع رقم SR-1/);assert.match(moves,/الرصيد 100\.00/);
    await page.evaluate(()=>document.querySelector('iframe.ag-receipt').remove());
    assert.equal((await rowsText('clines')).length,3);
    await page.keyboard.press('Escape');await noLayer('clines');
    // «تقرير الارباح للمبيعات»: فترة من أول الشهر، والتكلفة والربح
    await page.click('[data-copt="profit"]');await layer('cprofit');
    assert.equal(db.lineCalls.at(-1).unsettled,undefined);assert.match(db.lineCalls.at(-1).from,/^\d{4}-\d{2}-01$/);
    await page.click(inLayer('cprofit','[data-r="total"]'));
    assert.equal(await page.textContent(inLayer('cprofit','.cd-rtotal')),'قيمة البيع: 121.00 · خصم الفاتورة: 0.00 · التكلفة: 84.00 · الربح: 37.00');
    await page.keyboard.press('Escape');await noLayer('cprofit');
    await page.keyboard.press('Escape');await noLayer('copts');
    // «تقرير كل المدينين»
    await page.click('[data-act="debtors"]');await layer('debtors');
    assert.equal(await page.textContent(inLayer('debtors','.cd-rn')),'Showing 2 out of 2');
    await page.click(inLayer('debtors','[data-r="total"]'));
    assert.equal(await page.textContent(inLayer('debtors','.cd-rtotal')),'قيمة الدين: 120.00');
    await page.keyboard.press('Escape');await noLayer('debtors');
    await page.keyboard.press('Escape');

    // Ctrl+H: توصيل الطلبات، وكارت جديد برقم متسجل على عميل تاني = يتحفظ مع تنبيه
    await page.keyboard.press('Control+KeyH');
    await namesAre(['عميلة تجربة منى','توصيل تجربة']);
    assert.equal(await page.$('[data-act="debt"]'),null);
    await page.click('[data-act="new"]');await layer('card');
    assert.equal(await page.$(inLayer('card','[data-f="credit_limit"]')),null);
    await page.fill(inLayer('card','[data-f="name"]'),'عميل توصيل جديد');
    await page.fill(inLayer('card','.cd-phonein'),'01000000009');await page.keyboard.press('Enter');
    // العنوان ناقص: «لم تدخل … هل تود الحفظ؟»، و«نعم» جاهزة
    await page.click(inLayer('card','[data-save]'));await page.waitForSelector('.cd-cask [data-yes]');
    assert.match(await page.textContent('.cd-cask'),/لم تدخل رقم المبنى واسم الشارع واسم الحى \(المنطقة\) ورقم الطابق ورقم الشقة، هل تود الحفظ؟/);
    await page.click('.cd-cask [data-yes]');await noLayer('card');
    await msgHas(/«عميل توصيل جديد» اتحفظ\. تنبيه: الرقم 01000000009 متسجل كمان على «توصيل تجربة»/);
    assert.equal(db.saves.at(-1).delivery,true);

    // الموبايل (412): القايمة والكارت والتقرير من غير سكرول بالعرض
    await page.keyboard.press('Escape');
    await page.setViewportSize({width:412,height:860});
    const fits=async what=>{const w=await page.evaluate(()=>{const el=[...document.querySelectorAll('.cd-layer')].pop()||document.documentElement;
      const inner=[...el.querySelectorAll('.cd-rwrap,.cd-gridwrap')].map(x=>x.scrollWidth-x.clientWidth);return Math.max(document.documentElement.scrollWidth-window.innerWidth,el===document.documentElement?0:el.scrollWidth-el.clientWidth,...inner)});
      assert.ok(w<=1,'مفيش سكرول بالعرض في '+what+': '+w)};
    await page.keyboard.press('Control+KeyO');await namesAre(['شركة بيتا للأدوية','مخزن الألف','مورد جديد للتجربة'].sort((a,b)=>db.suppliers.findIndex(x=>x.name===a)-db.suppliers.findIndex(x=>x.name===b)));
    await fits('قايمة الموردين');await shot('agza-cards-suppliers-412');
    await page.click('[data-act="options"]');await layer('options');await fits('خيارات مورد');await shot('agza-cards-options-412');
    await page.click(inLayer('options','[data-opt="discounts"]'));await layer('discounts');await fits('تقرير الخصومات');await shot('agza-cards-discounts-412');
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');await page.keyboard.press('Escape');
    await page.keyboard.press('Control+KeyZ');await namesAre(['عميل تجربة أحمد','عميلة تجربة منى','عميل توصيل جديد'].slice(0,2));
    await page.click('[data-act="edit"]');await layer('card');await fits('كارت العميل');await shot('agza-cards-customer-card-412');
    const [yTerms,yLimit]=await page.evaluate(()=>[document.querySelector('[data-f="terms"]').getBoundingClientRect().top,document.querySelector('[data-f="credit_limit"]').getBoundingClientRect().top]);
    assert.ok(yLimit>yTerms,'على الموبايل العمودين تحت بعض');
    await page.keyboard.press('Escape');await page.click('[data-act="debt"]');await layer('statement');await fits('المديونية');await shot('agza-cards-statement-412');
    await page.keyboard.press('Escape');await noLayer('statement');
    await page.click('[data-act="copts"]');await layer('copts');await fits('خيارات عميل آجل');await shot('agza-cards-custoptions-412');
    await ctx.close();

    // الصيدلي: الموردين قراية (من غير فلوس ولا إضافة)، والعملاء يعدّل فيهم بس مايحذفش
    const ctx3=await newCtx(),p3=await ctx3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'phar','test-pass-3');
    await p3.keyboard.press('Control+KeyO');await p3.waitForSelector('#cdRows tr');
    await p3.click('[data-act="new"]');
    assert.match(await p3.textContent('#cdMsg'),/إضافة المورد للمالك أو المدير/);
    await p3.click('[data-act="options"]');await p3.waitForSelector('.cd-layer[data-layer="options"]');
    assert.equal(await p3.$('.cd-money'),null);
    assert.equal(await p3.isDisabled('[data-opt="payments"]'),true);
    await p3.keyboard.press('Escape');
    await p3.click('[data-act="edit"]');await p3.waitForSelector('.cd-layer[data-layer="card"]');
    assert.equal(await p3.isDisabled('[data-save]'),true);
    await p3.keyboard.press('Escape');await p3.keyboard.press('Escape');
    await p3.keyboard.press('Control+KeyZ');await p3.waitForSelector('#cdRows tr');
    const nActive=db.actives.length;
    await p3.click('[data-act="del"]');
    assert.match(await p3.textContent('#cdMsg'),/للمالك أو المدير/);
    assert.equal(db.actives.length,nActive);
    await ctx3.close();

    // الكاشير: مايفتحش الكروت، ومفيش طلب للدفتر
    const ctx2=await newCtx(),p2=await ctx2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'cash','test-pass-2');
    const before=db.calls.filter(c=>/suppliers|customers/.test(c)).length;
    await p2.keyboard.press('Control+KeyO');await p2.waitForSelector('.ag-soon-h');
    assert.match(await p2.textContent('.ag-soon-h'),/الشاشة دي للمالك والمدير والصيدلي/);
    assert.equal(db.calls.filter(c=>/suppliers|customers/.test(c)).length,before,'الكاشير ماطلبش حاجة من الدفتر');
    await ctx2.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html cards screens (Ctrl+O / Ctrl+Z / Ctrl+H): list, search, card save, phones, delete/restore, supplier options + reports, statement, debtors, roles, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
