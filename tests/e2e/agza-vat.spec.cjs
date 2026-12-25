// «أجزا» (2026-12-11): «ضريبة القيمة المضافة» زي فارما فلاي: شاشة الأنواع (الأصناف ← عمليات أخرى) وعمود «ضريبة» في فاتورة الشرا.
// الدفتر (/rest/v1) مزيّف في الذاكرة بأصناف وموردين مصنوعين: مفيش PostgreSQL ولا أي طلب بره. بيجرب: الأنواع (اضافة وتعديل وايقاف
// ورسالة الدفتر)، والفاتورة: ضريبة العلبة جاهزة من نسبة نوع الصنف (جوه السعر بعد الخصم زي فارما فلاي: × 14 ÷ 114)، وبتمشي مع الخصم لحد ما تتكتب بإيد، وعنوان
// «ضريبة» بدوسة بيوقف المؤشر عندها، وتحت الجدول «المجموع الأساسى» و«ضريبة» و«1% ضريبة» و«المجموع الكلى»، و«انهاء» بـ«الاجمالى بدون
// ضرائب» و«ضريبة ارباح تجارية»، واللي اتبعت للدفتر، والفاتورة المحفوظة بعمود الضريبة، و«تعديل» بيرجّعها. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
const cairoDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo'}).format(new Date());
const r2=x=>Math.round(x*100)/100;

function fakeBooks(){
  const db={vats:[{id:1,name:'ضريبة تجربة',pct:14,active:true,on_purchases:true,on_sales:false,items:2}],vatSaves:[],buys:[],edits:[],items:[
    {id:301,name_en:'DEMOVAT GEL',name_ar:'ديمو جل',pack_parts:1,price:100,vat_pct:14,onhand:4,has_expiry:true,last:{day:'2026-11-20',supplier_id:10001,supplier:'مخزن تجربة',same_supplier:true,price:100,packs:2,bonus:0,pack_cost:80,disc:20}},
    {id:302,name_en:'DEMOPLAIN TAB',name_ar:'ديمو أقراص',pack_parts:2,price:50,vat_pct:0,onhand:0,has_expiry:null,last:null}],
    sups:[{id:10001,name:'مخزن تجربة',legacy_id:'9001',kind:'warehouse',active:true,short:'DMX'}],locs:[{id:1,name:'Main - الرئيسي',is_default_sale:true}]};
  const item=id=>db.items.find(i=>i.id===Number(id));
  // زي ph.purchase_line_costs: السطر اللي معاه تكلفته («cost») بتكلفته، وغيره من الخصم
  const lineCost=l=>l.cost!=null?r2(l.packs*l.cost+1e-9):Math.round(l.packs*l.price*(100-l.disc)*(100-l.disc2)/100)/100;
  // ضريبة الفاتورة زي ph.write_purchase_vat: Σ ضريبة العلبة × العلب، و«1% ضريبة» = 1% من مجموع السطور
  const vatOf=s=>{const sum=s.lines.reduce((a,l)=>a+lineCost(l),0),vat=r2(s.lines.reduce((a,l)=>a+r2((l.tax||0)*(l.packs+(l.bonus||0))+1e-9),0)),one=s.one_pct?r2(sum/100):0;return {sum,vat,one}};
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),sp=u.searchParams;
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(auth!=='Bearer tok-1')return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/locations')return json(200,db.locs);
    if(p==='/suppliers'){const or=sp.get('or');let rows=db.sups;if(or){const t=/legacy_id\.eq\.(\d+)/.exec(or)[1];rows=rows.filter(s=>s.legacy_id===t||String(s.id)===t)}return json(200,rows)}
    // «ضريبة القيمة المضافة» (ph.vat_types_list / ph.save_vat_type) بقواعد الدفتر
    if(p==='/rpc/vat_types_list')return json(200,db.vats);
    if(p==='/rpc/save_vat_type'){const x=body.p,name=String(x.name||'').trim(),pct=Number(x.pct);db.vatSaves.push(x);
      if(!name)return json(400,{message:'اكتب اسم نوع الضريبة'});
      if(!(pct>=0&&pct<=100))return json(400,{message:'النسبة من 0 لـ 100'});
      if(db.vats.some(v=>v.id!==x.id&&v.name===name))return json(400,{message:'فيه نوع ضريبة بنفس الاسم'});
      let v=db.vats.find(y=>y.id===x.id);
      if(!v){v={id:db.vats.length+1,items:0};db.vats.push(v)}
      Object.assign(v,{name,pct,active:x.active!==false,on_purchases:x.on_purchases!==undefined?!!x.on_purchases:v.on_purchases!==false,on_sales:x.on_sales!==undefined?!!x.on_sales:!!v.on_sales});
      return json(200,{id:v.id,list:db.vats})}
    if(p==='/rpc/purchase_item'){const it=/^\d+$/.test(String(body.q).trim())&&item(body.q);if(!it)return json(200,null);
      return json(200,{id:it.id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:it.pack_parts,unit_name:'شريط',price:it.price,active:true,track_stock:true,pass_through:false,
        onhand:it.onhand,has_expiry:it.has_expiry,last:it.last,batches:[],supplier:'مخزن تجربة',negative:false,vat_pct:it.vat_pct})}
    if(p==='/rpc/purchase_po_items')return json(200,[]);
    if(p==='/rpc/purchase_doc_used')return json(200,null);
    if(p==='/rpc/labels_data')return json(200,{pharmacy:'صيدلية تجربة',designs:[],bag:[]});
    if(p==='/rpc/labels_bag_add')return json(200,{added:0,in_bag:0});
    if(p==='/rpc/save_purchase'){const s=body.p;db.buys.push(s);const v=vatOf(s);
      return json(200,{purchase_id:db.buys.length,no:'PI-'+db.buys.length,total:s.net_total,repeat:false,vat_total:v.vat,one_pct:!!s.one_pct,one_pct_value:v.one,total_taxless:r2(s.net_total-v.vat+v.one)})}
    if(p==='/rpc/purchase_find'){const q=String(body.p.q||'').trim().toLowerCase();
      const rows=db.buys.map((s,i)=>({id:i+1,code:s.supplier_doc_no,our_no:'PI-'+(i+1),day:s.invoice_date,supplier_id:s.supplier_id,supplier:'مخزن تجربة',value:s.net_total})).filter(r=>!q||r.code.toLowerCase()===q);
      return json(200,{how:rows.length?(q?'exact':'last'):'none',rows})}
    const now=id=>{const e=db.edits.filter(x=>x.purchase_id===id).pop();return e||db.buys[id-1]};
    if(p==='/rpc/purchase_view'){const s=now(body.p_id);if(!s)return json(200,null);const v=vatOf(s);
      const lines=s.lines.map(l=>({code:l.item_id,name:item(l.item_id).name_en,packs:l.packs,bonus:l.bonus,price:l.price,disc:Math.round((1-(lineCost(l)+r2((l.tax||0)*l.packs+1e-9))/(l.packs*l.price))*1e6)/1e4,cost:lineCost(l)/l.packs,
        total:lineCost(l),expiry:l.expiry,returned:false,tax:l.tax||0}));
      return json(200,{kind:'purchase',id:body.p_id,code:s.supplier_doc_no,our_no:'PI-'+body.p_id,day:s.invoice_date,supplier:'مخزن تجربة',supplier_no:'9001',location:'Main - الرئيسي',
        by:'م. طاهر',at:s.invoice_date+' 10:00',total:s.net_total,adjust:r2(s.net_total-v.sum),settled:false,source:'ph',edit_block:null,edits:0,
        vat_total:v.vat,one_pct_value:v.one,total_taxless:r2(s.net_total-v.vat+v.one),lines})}
    if(p==='/rpc/purchase_edit_load'){const s=now(body.p_id),v=vatOf(s);
      const lines=s.lines.map((l,i)=>({line_id:101+i,item_id:l.item_id,name:item(l.item_id).name_en,ar:item(l.item_id).name_ar,parts:item(l.item_id).pack_parts,unit:'شريط',
        packs:l.packs,bonus:l.bonus,price:l.price,disc:Math.round((1-lineCost(l)/(l.packs*l.price))*1e6)/1e4,cost_total:lineCost(l),expiry:l.expiry,returned:false,card_price:item(l.item_id).price,has_expiry:item(l.item_id).has_expiry,onhand:0,tax:l.tax||0,vat_pct:l.vat_pct||0}));
      return json(200,{id:body.p_id,no:'PI-'+body.p_id,code:s.supplier_doc_no,day:s.invoice_date,location_id:1,supplier:{id:10001,name:'مخزن تجربة',no:'9001'},
        note:s.note,total:s.net_total,adjust:r2(s.net_total-v.sum),has_return:false,vat_total:v.vat,one_pct:!!s.one_pct,one_pct_value:v.one,lines})}
    if(p==='/rpc/edit_purchase'){const s=body.p,old=now(s.purchase_id);db.edits.push(Object.assign({},s,{invoice_date:old.invoice_date}));
      return json(200,{purchase_id:s.purchase_id,no:'PI-'+s.purchase_id,code:s.supplier_doc_no,total:s.net_total,old_total:old.net_total,changes:1,repeat:false})}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const vtRows=()=>page.$$eval('.vt-list tbody tr[data-k]',t=>t.map(r=>[...r.children].map(c=>c.textContent.trim()).join(' | ')));
    const vtMsg=re=>page.waitForFunction(s=>new RegExp(s).test(document.getElementById('vtMsg').textContent),re.source);
    const vtPop=()=>page.waitForSelector('.ag-win[data-kind="vat"] .sa-pop');
    const vtNoPop=()=>page.waitForFunction(()=>!document.querySelector('.ag-win[data-kind="vat"] .sa-pop'));
    const rows=()=>page.$$eval('.sa-rows tr',t=>t.map(r=>Object.fromEntries([...r.children].map(c=>[c.dataset.c,c.textContent.trim()]))));
    const nRows=n=>page.waitForFunction(n=>document.querySelectorAll('.sa-rows tr').length===n,n);
    const pop=name=>page.waitForSelector(`.sa-pop[data-name="${name}"]`);
    const noPop=()=>page.waitForFunction(()=>!document.querySelector('.sa-pop'));
    const msgHas=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.sa-msg').textContent),re.source);
    const focusIs=sel=>page.waitForFunction(s=>document.activeElement&&document.activeElement.matches(s),sel);
    const step=s=>focusIs(`.sa-entry input[data-s="${s}"]`);
    const type=async(t,key='Enter')=>{await page.keyboard.type(t);await page.keyboard.press(key)};
    const under=()=>page.$$eval('.pu-vat [data-v]',b=>Object.fromEntries(b.filter(x=>!x.closest('[hidden]')&&!['pub','np'].includes(x.dataset.v)).map(x=>[x.dataset.v,x.textContent])));
    const pubNp=()=>page.$$eval('.pu-pubt [data-v="pub"], .pu-pubt [data-v="np"]',b=>b.map(x=>x.textContent));   // «إجمالى سعر الجمهور» و«نسبة الخصم الصافية» (2026-12-14)   // اللي ظاهر بس («خصم اضافى» و«تكاليف اضافية» لما يبقوا موجودين)
    await page.goto(base+'agza.html');
    await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#app:not(.hidden)');

    // ------------------------------------------------ شاشة «ضريبة القيمة المضافة» من «الأصناف ← عمليات أخرى»
    await page.click('.ag-menu[data-menu="1"] .ag-menu-btn');
    await page.$eval('.ag-menu[data-menu="1"] .ag-item[data-path="1.7.3"]',b=>b.click());
    await page.waitForSelector('.vt-list tbody tr[data-k]');
    assert.match(await page.textContent('.ag-win-bar b'),/ضريبة القيمة المضافة/);
    assert.deepEqual(await page.$$eval('.vt-list thead th',h=>h.map(x=>x.textContent)),['اسم نوع الضريبة','النسبة','على المشتريات','على المبيعات','الأصناف','الحالة']);
    assert.deepEqual(await vtRows(),['ضريبة تجربة | 14% | ✓ | — | 2 | شغالة']);
    // Insert «اضافة»: شباك فارما فلاي (VatData)؛ من غير اسم = رسالة الدفتر في الشباك
    await page.keyboard.press('Insert');await vtPop();
    assert.match(await page.textContent('.ag-win[data-kind="vat"] .sa-popbar'),/اضافة نوع ضريبة/);
    assert.equal(await page.isChecked('.sa-pop [data-f="on_purchases"]'),true,'الجديد على المشتريات');assert.equal(await page.isChecked('.sa-pop [data-f="on_sales"]'),false);
    assert.match(await page.textContent('.sa-pop .vt-eg'),/مثال: علبة تكلفتها 100\.00 ← ضريبتها 14\.00 والعلبة بـ 114\.00/);
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/اكتب اسم نوع الضريبة/.test(document.querySelector('.sa-pop .sa-err').textContent));
    await page.fill('.sa-pop [data-f="name"]','ضريبة مخفضة');await page.fill('.sa-pop [data-f="pct"]','5');
    assert.match(await page.textContent('.sa-pop .vt-eg'),/ضريبتها 5\.00 والعلبة بـ 105\.00/,'المثال ماشي مع النسبة');
    await page.check('.sa-pop [data-f="on_sales"]');
    if(shots)await page.screenshot({path:path.join(shots,'agza-vat-add-1366.png')});
    await page.focus('.sa-pop [data-f="pct"]');await page.keyboard.press('Enter');await vtNoPop();await vtMsg(/اتحفظ/);
    assert.deepEqual(db.vatSaves.pop(),{id:null,name:'ضريبة مخفضة',pct:'5',on_purchases:true,on_sales:true,active:true});
    assert.deepEqual(await vtRows(),['ضريبة تجربة | 14% | ✓ | — | 2 | شغالة','ضريبة مخفضة | 5% | ✓ | ✓ | 0 | شغالة']);
    assert.equal(await page.getAttribute('.vt-list tbody tr.on','data-k'),'1','الجديد هو المختار');
    // Enter «تعديل» على المختار: النسبة 7
    await page.keyboard.press('Enter');await vtPop();
    assert.equal(await page.inputValue('.sa-pop [data-f="name"]'),'ضريبة مخفضة');assert.equal(await page.inputValue('.sa-pop [data-f="pct"]'),'5');
    await page.fill('.sa-pop [data-f="pct"]','7');await page.click('.sa-pop [data-ok]');await vtNoPop();
    assert.equal(db.vatSaves.pop().id,2);
    // «ايقاف» بسؤال: النوع موقوف (والزرار بقى «تشغيل»)
    await page.click('.ag-win[data-kind="vat"] [data-act="stop"]');await vtPop();
    assert.match(await page.textContent('.sa-pop .sa-qtext'),/ايقاف نوع الضريبة «ضريبة مخفضة»؟/);
    await page.keyboard.press('KeyY');await vtNoPop();await vtMsg(/اتوقف/);
    assert.equal(db.vatSaves.pop().active,false);
    assert.deepEqual(await vtRows(),['ضريبة تجربة | 14% | ✓ | — | 2 | شغالة','ضريبة مخفضة | 7% | ✓ | ✓ | 0 | موقوفة']);
    assert.equal(await page.textContent('.ag-win[data-kind="vat"] [data-act="stop"]'),'تشغيل');
    if(shots)await page.screenshot({path:path.join(shots,'agza-vat-1366.png')});
    await page.setViewportSize({width:412,height:860});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)<=1,'412: شاشة الأنواع من غير سكرول بالعرض');
    if(shots)await page.screenshot({path:path.join(shots,'agza-vat-412.png'),fullPage:true});
    await page.setViewportSize({width:1366,height:768});
    await page.click('.ag-close');await page.waitForFunction(()=>!document.querySelector('.ag-win'));

    // ------------------------------------------------ فاتورة الشرا: عمود «ضريبة» بعد «سعر البيع» زي فارما فلاي
    await page.keyboard.press('Control+KeyP');await page.waitForSelector('#puCode');
    assert.deepEqual(await page.$$eval('.pu-grid thead th',h=>h.map(x=>x.textContent)),
      ['م','الكود','اسم الصنف','الكمية','أجزاء','سعر البيع','ضريبة','خصم أساسي','خصم إضافي','التكلفة','الصلاحية','رقم التشغيلة','بونص','إجمالي التكلفة']);
    await focusIs('#puDoc');await type('T-200');await focusIs('#puDay');await page.keyboard.press('Enter');await focusIs('#puSup');await type('9001');await focusIs('#puCode');
    // الصنف عليه نوع 14%: الضريبة جاهزة من جوه السعر = 80 × 14 ÷ 114 = 9.825 (التكلفة 70.175)، والمؤشر مابيقفش عندها
    await type('301');await step('qty');
    assert.match(await page.textContent('.sa-info'),/ضريبة القيمة المضافة 14%/);
    assert.equal(await page.inputValue('.sa-entry input[data-s="tax"]'),'9.825');
    assert.equal(await page.isDisabled('.sa-entry input[data-s="tax"]'),true,'الضريبة مقفولة لحد ما عنوانها يتداس');
    await type('2');await step('d1');await page.keyboard.press('Enter');await step('x');await type('052028');await nRows(1);await focusIs('#puCode');
    let r=await rows();
    assert.deepEqual([r[0].qty,r[0].price,r[0].tax,r[0].d1,r[0].cost,r[0].total],['2','100.00','9.825','20','70.175','140.35']);
    assert.deepEqual(await under(),{base:'140.35',vat:'19.65',one:'',all:'160.00'});
    // الإجمالي = اللي على الورقة (160) والضريبة جواه؛ الجمهور 2 × 100 = 200 → (200 − 160) ÷ 200 = 20% زي الخصم
    assert.deepEqual(await pubNp(),['200.00','20.00%']);
    assert.equal(await page.textContent('.sa-total small'),'المجموع الكلى');assert.equal(await page.textContent('.sa-total strong'),'160.00');
    // عنوان «ضريبة» بدوسة: * والمؤشر بيقف عندها؛ صنف من غير نوع = 0، وتتكتب بإيد (فوق سعر البيع = غلط)
    await page.click('th[data-col="tax"]');assert.equal(await page.textContent('th[data-col="tax"]'),'ضريبة *');
    await page.click('#puCode');await type('302');await step('qty');await type('1');await step('tax');
    assert.equal(await page.inputValue('.sa-entry input[data-s="tax"]'),'0');
    await page.fill('.sa-entry input[data-s="tax"]','60');await page.keyboard.press('Enter');
    await msgHas(/الضريبة على العلبة من 0 لحد سعر البيع \(50\.00\)/);await step('tax');
    await page.fill('.sa-entry input[data-s="tax"]','3');await page.keyboard.press('Enter');await step('d1');
    await type('10');await step('x');await type('122029');await nRows(2);
    r=await rows();assert.deepEqual([r[1].tax,r[1].cost,r[1].total],['3.000','42.000','42.00']);
    assert.deepEqual(await under(),{base:'182.35',vat:'22.65',one:'',all:'205.00'});
    // ☐ «1% ضريبة» (ضريبة ارباح تجارية): 1% من المجموع الأساسى بتتخصم
    await page.click('#puOne');await focusIs('#puCode');
    assert.deepEqual(await under(),{base:'182.35',vat:'22.65',one:'-1.82',all:'203.18'});
    // Home على السطر الأول: الضريبة المحسوبة بتمشي مع الخصم (25% = 75 × 14 ÷ 114 = 9.211)
    // زي فارما فلاي: المؤشر على السطر الفاضي، سهم لفوق مرتين = السطر الأول
    await page.keyboard.press('ArrowUp');await page.keyboard.press('ArrowUp');await page.keyboard.press('Home');await step('qty');await page.keyboard.press('Enter');await step('tax');
    assert.equal(await page.inputValue('.sa-entry input[data-s="tax"]'),'9.825');await page.keyboard.press('Enter');await step('d1');
    await page.fill('.sa-entry input[data-s="d1"]','25');await page.dispatchEvent('.sa-entry input[data-s="d1"]','input');
    assert.equal(await page.inputValue('.sa-entry input[data-s="tax"]'),'9.211','الضريبة اتحسبت تاني مع الكتابة');
    await page.keyboard.press('Enter');await step('x');await page.keyboard.press('Enter');await focusIs('#puCode');
    r=await rows();assert.deepEqual([r[0].tax,r[0].cost,r[0].total],['9.211','65.789','131.58']);
    assert.deepEqual(await under(),{base:'173.58',vat:'21.42',one:'-1.74',all:'193.26'});
    if(shots)await page.screenshot({path:path.join(shots,'agza-vat-purchase-1366.png')});
    const fits=await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,Math.round(document.querySelector('.sa-keys').getBoundingClientRect().bottom-innerHeight)]);
    assert.ok(fits[0]<=1,'1366: من غير سكرول بالعرض: '+fits[0]);assert.ok(fits[1]<=0,'1366: الأزرار جوه الشاشة: '+fits[1]);
    // Esc «انهاء»: الإجمالي الجاهز = الأساسى + الضريبة − 1%، و«الاجمالى بدون ضرائب» ماشي مع الإجمالي
    await page.keyboard.press('Escape');await pop('finish');
    const fin=s=>page.textContent('.sa-pop[data-name="finish"] '+s);
    assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-net]'),'193.26');
    assert.equal(await fin('[data-vat]'),'21.42');assert.equal(await fin('[data-one]'),'-1.74');assert.equal(await fin('[data-taxless]'),'173.58');
    assert.equal(await fin('[data-diff]'),'0.00','الفرق غير الضرايب');
    assert.match(await fin('.sa-acct'),/ضريبة القيمة المضافة21\.42ضريبة ارباح تجارية \(1%\)-1\.74الاجمالى بدون ضرائب173\.58/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-vat-finish-1366.png')});
    await page.keyboard.press('Enter');await focusIs('.sa-pop [data-note]');await page.keyboard.press('Enter');
    // «ارسال الاصناف الى حقيبة اللواصق؟» لا، و«هل تود سداد هذه الفاتورة؟» لا
    await page.waitForSelector('.ag-lbl .lb-ask');await page.keyboard.press('KeyN');
    await pop('ask');await page.keyboard.press('KeyN');await noPop();   // «نعم» عليها المؤشر (طلبه 2026-12-14)، فـ«لا» بحرف N
    await msgHas(/اتحفظت: فاتورة مشتريات رقم PI-1 · الإجمالي 193\.26/);
    const s=db.buys[0];
    assert.equal(s.net_total,193.26);assert.equal(s.one_pct,true);assert.equal(s.invoice_date,cairoDay());
    assert.deepEqual(s.lines.map(l=>[l.item_id,l.packs,l.disc,l.tax,l.vat_pct,l.cost]),[[301,2,25,9.211,14,65.79],[302,1,10,3,0,42]]);
    await nRows(0);assert.deepEqual(await under(),{base:'0.00',vat:'0.00',one:'',all:'0.00'},'الفاتورة الجديدة من غير «1% ضريبة»');

    // ------------------------------------------------ الفاتورة المحفوظة (F3): عمود «ضريبة» وصفوف الضريبة تحت
    await page.keyboard.press('F3');await pop('find');await page.fill('#puFindQ','T-200');await page.keyboard.press('Enter');await pop('pview');
    assert.deepEqual(await page.$$eval('.pu-vtab thead th',h=>h.map(x=>x.textContent)),['م','الكود','اسم الصنف','الكمية','سعر البيع','ضريبة','الخصم','التكلفة','الصلاحية','بونص','إجمالي التكلفة']);
    assert.deepEqual(await page.$$eval('.pu-vtab tbody tr',t=>t.map(r=>[...r.children].map(c=>c.textContent).join(' | '))),[
      '1 | 301 | DEMOVAT GEL | 2 | 100.00 | 9.211 | 25 | 65.790 | 05/2028 |  | 131.58','2 | 302 | DEMOPLAIN TAB | 1 | 50.00 | 3.000 | 10 | 42.000 | 12/2029 |  | 42.00']);
    assert.equal(await page.textContent('.pu-vsum'),'مجموع السطور173.58ضريبة القيمة المضافة21.42ضريبة ارباح تجارية (1%)-1.74اجمالي الفاتورة193.26الاجمالى بدون ضرائب173.58إجمالى سعر الجمهور250.00نسبة الخصم الصافية22.00%');
    if(shots)await page.screenshot({path:path.join(shots,'agza-vat-view-1366.png')});
    // «تعديل الفاتورة»: الضريبة و«1% ضريبة» راجعين، والإجمالي الجاهز زي ما هو؛ شيل الـ1% = الإجمالي من غيرها
    await page.click('.sa-pop[data-name="pview"] [data-edit]');await noPop();await nRows(2);await focusIs('#puDoc');await page.focus('#puCode');
    assert.equal(await page.isChecked('#puOne'),true);
    r=await rows();assert.deepEqual(r.map(x=>x.tax),['9.211','3.000']);
    assert.deepEqual(await under(),{base:'173.58',vat:'21.42',one:'-1.74',all:'193.26'});
    await page.keyboard.press('Escape');await pop('finish');assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-net]'),'193.26','مفيش حاجة اتغيرت = نفس الإجمالي');
    await page.keyboard.press('Escape');await noPop();
    await page.click('#puOne');assert.deepEqual(await under(),{base:'173.58',vat:'21.42',one:'',all:'195.00'});
    await page.keyboard.press('Escape');await pop('finish');assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-net]'),'195.00');
    await page.keyboard.press('Enter');await focusIs('.sa-pop [data-note]');await page.keyboard.press('Enter');
    await msgHas(/اتعدّلت: فاتورة مشتريات رقم T-200 · الإجمالي 195\.00 بدل 193\.26/);
    await page.waitForSelector('.ag-lbl .lb-ask');await page.keyboard.press('KeyN');await page.waitForSelector('.ag-lbl',{state:'detached'});   // التعديل بيسأل عن اللواصق زي فارما فلاي
    const e=db.edits[0];assert.equal(e.purchase_id,1);assert.equal(e.one_pct,false);assert.equal(e.net_total,195);
    assert.deepEqual(e.lines.map(l=>[l.line_id,l.disc,l.tax,l.vat_pct,l.cost]),[[101,25,9.211,14,65.79],[102,10,3,0,42]]);

    // الموبايل 412: سطر الضريبة تحت الجدول من غير سكرول بالعرض
    await page.setViewportSize({width:412,height:860});
    await focusIs('#puDoc');await type('T-201');await focusIs('#puDay');await page.keyboard.press('Enter');await focusIs('#puSup');await type('9001');await focusIs('#puCode');
    await type('301');await step('qty');await type('1');await step('tax');await page.keyboard.press('Enter');await step('d1');await page.keyboard.press('Enter');
    await step('x');await type('052028');await nRows(1);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)<=1,'412: فاتورة الشرا من غير سكرول بالعرض');
    assert.deepEqual(await under(),{base:'70.17',vat:'9.83',one:'',all:'80.00'});
    if(shots)await page.screenshot({path:path.join(shots,'agza-vat-purchase-412.png'),fullPage:true});

    // البونص عليه ضريبة كمان زي فارما فلاي: 1 + 1 بونص بخصم 20 = 80 على الورقة + ضريبة البونص 9.83 (ضريبة الفاتورة 9.825 × 2 = 19.65)
    await page.setViewportSize({width:1366,height:768});
    await page.click('th[data-col="bonus"]');assert.equal(await page.textContent('th[data-col="bonus"]'),'بونص *');
    await page.click('#puCode');await type('301');await step('qty');await type('1');await step('tax');await page.keyboard.press('Enter');await step('d1');await page.keyboard.press('Enter');
    await step('x');await type('062028');await step('bonus');await type('1');await nRows(2);
    assert.deepEqual(await under(),{base:'140.34',vat:'29.48',one:'',all:'169.82'});
    // ضريبة مكتوبة بإيد أكبر من السعر بعد الخصم = رسالة على خانة الخصم، ومابتنزلش
    await type('302');await step('qty');await type('1');await step('tax');await page.fill('.sa-entry input[data-s="tax"]','30');await page.keyboard.press('Enter');await step('d1');
    await type('50');await msgHas(/الضريبة المكتوبة \(30\) أكبر من السعر بعد الخصم \(25\.000\)/);await step('d1');await nRows(2);
    await page.fill('.sa-entry input[data-s="d1"]','20');await page.keyboard.press('Enter');await step('x');await type('122029');await step('bonus');await page.keyboard.press('Enter');await nRows(3);
    assert.deepEqual(await under(),{base:'150.34',vat:'59.48',one:'',all:'209.82'});

    // إجمالي الورقة بكسور والكتابة سريعة جدًا: رقم مش باركود، والباركود اللي من غير كسور بيترفض والخانة بترجع
    await page.keyboard.press('Escape');await pop('finish');const net='.sa-pop[data-name="finish"] [data-net]',was=await page.inputValue(net);
    await page.keyboard.type('6221234567890',{delay:2});await page.keyboard.press('Enter');assert.equal(await page.inputValue(net),was,'الباركود مش إجمالي');
    await page.focus(net);await page.keyboard.type('2345.67',{delay:2});await page.keyboard.press('Enter');await focusIs('.sa-pop [data-note]');
    assert.equal(Number((await page.inputValue(net)).replace(/,/g,'')),2345.67,'الإجمالي المكتوب بسرعة فضل زي ما اتكتب');
    await page.keyboard.press('Escape');await noPop();

    // فاتورة سعر بيعها نزل بعد الشرا (التكلفة + الضريبة أكبر من السعر): فتحها للتعديل مابينقصش إجماليها. والضريبة المحسوبة لوحدها بتتحسب تاني لو الخصم اتغيّر
    const saved=(no,net,lines)=>db.buys.push({supplier_id:10001,supplier_doc_no:no,invoice_date:cairoDay(),net_total:net,note:null,lines:lines.map(l=>Object.assign({bonus:0,disc:0,disc2:0,expiry:'2028-05-28',vat_pct:14},l))});
    saved('T-LOW',1000,[{item_id:301,packs:10,price:95,cost:87.719,tax:12.281}]);saved('T-AUTO',1712.65,[{item_id:301,packs:10,price:238.53,cost:150.2325,tax:21.032}]);
    const edit=async no=>{await page.click('#puCode');await page.keyboard.press('F3');await pop('find');await page.fill('#puFindQ',no);await page.keyboard.press('Enter');await pop('pview');await page.click('.sa-pop[data-name="pview"] [data-edit]');
      await noPop();await nRows(1);await focusIs('#puDoc')};
    const drop=async()=>{await page.focus('#puCode');await page.keyboard.press('Shift+KeyX');await pop('ask');await page.keyboard.press('KeyY');await noPop();await nRows(0)};
    await drop();
    await edit('T-LOW');assert.deepEqual(await under(),{base:'877.19',vat:'122.81',one:'',all:'1000.00'},'الإجمالي زي المحفوظ');
    await page.focus('#puCode');await page.keyboard.press('Escape');await pop('finish');assert.equal(await page.inputValue('.sa-pop[data-name="finish"] [data-net]'),'1000.00');await page.keyboard.press('Escape');await noPop();
    await drop();await edit('T-AUTO');assert.equal((await under()).all,'1712.65');
    await page.focus('#puCode');await page.keyboard.press('ArrowUp');await page.keyboard.press('Enter');await step('qty');await page.keyboard.press('Enter');await step('tax');await page.keyboard.press('Enter');await step('d1');
    await page.fill('.sa-entry input[data-s="d1"]','35');await page.keyboard.press('Enter');await step('x');await page.keyboard.press('Enter');
    for(let i=0;i<3&&await page.$('.sa-entry input[data-s]');i++){await page.keyboard.press('Enter');await page.waitForTimeout(80)}
    r=await rows();assert.equal(r[0].tax,'19.041','الضريبة المحسوبة مشيت مع الخصم الجديد');assert.deepEqual(await under(),{base:'1360.04',vat:'190.41',one:'',all:'1550.45'});

    // ضريبة مكتوبة بإيد بتفضل زي ما اتكتبت لو الخصم اتغيّر بعدها، والرجوع عليها بـEnter مابيغيّرهاش
    const again=async()=>{await page.focus('#puCode');await page.keyboard.press('ArrowUp');await page.keyboard.press('Enter');await step('qty');await page.keyboard.press('Enter');await step('tax')};
    const rest=async d=>{await step('d1');await page.fill('.sa-entry input[data-s="d1"]',d);await page.keyboard.press('Enter');await step('x');await page.keyboard.press('Enter');
      for(let i=0;i<3&&await page.$('.sa-entry input[data-s]');i++){await page.keyboard.press('Enter');await page.waitForTimeout(80)}};
    await again();await page.fill('.sa-entry input[data-s="tax"]','19');await page.keyboard.press('Enter');await rest('30');r=await rows();assert.equal(r[0].tax,'19.000','المكتوبة بإيد فضلت');
    await again();await page.keyboard.press('Enter');await rest('28');r=await rows();assert.equal(r[0].tax,'19.000','وبعد Enter عليها من غير كتابة');

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('AGZA VAT OK');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
