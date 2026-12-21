// «أجزا» الدفعة 133 (2026-12-12): «تبادل اصناف» (K) من شاشة البيع والمرتجعات زي فارما فلاي (frmPosExchange): الفاتورة بتتسجل «خروج بضائع» /
// «دخول بضائع» على عملية تبادل («اختيار حساب تبادل» أو عملية جديدة)، والفاتورة بتتشال، و«ايصال تبادل بضائع - صرف» من «طباعة آخر عملية بيع».
// الدفعة 134: «مبيعات آجلة مع الاستبدال» (عميل آجل بدل العملية) ومديونية التبادل. الصيدلي لأ («غير مسموح لك اجراء تبادل»). الدفتر (/rest/v1) مزيّف في الذاكرة بداتا مصنوعة. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const ITEMS={201:{id:201,name_en:'DEMOFLU 20 TAB',pack_parts:3,price:30,onhand:16,batches:[{batch_id:12,expiry:'2028-01-31',qty:16}]},
    203:{id:203,name_en:'DEMOSYRUP 100ML',pack_parts:1,price:10,onhand:40,batches:[{batch_id:31,expiry:'2027-09-30',qty:40}]},
    205:{id:205,name_en:'DEMO GAUZE',pack_parts:1,price:4,onhand:0,batches:[]},
    206:{id:206,name_en:'DEMO SERVICE',pack_parts:1,price:5,onhand:0,batches:[],pass:true}};
  const db={ops:[{id:1,name:'صيدلية تجربة أ',settled:false,out_total:120,in_total:45},{id:2,name:'صيدلية تجربة ب',settled:false,out_total:0,in_total:30},
    {id:3,name:'عملية قديمة',settled:true,out_total:10,in_total:10}],docs:[],newOps:[],n:0,custX:[]};
  // «مبيعات آجلة مع الاستبدال»: عملاء آجل، وكل عميل له عملية تبادل (المديونية = اللي قبل + المنصرف − المستلم)
  const CUSTS=[{id:9001,legacy_id:'501',name:'عميل تبادل تجربة',phone:'201000000501',active:true,credit_limit:500},
    {id:9002,legacy_id:'502',name:'عميل تبادل تاني',phone:'201000000502',active:true,credit_limit:0}];
  const CX={9001:{id:50,base:15},9002:{id:51,base:0}};
  const totOf=s=>s.lines.reduce((a,l)=>{const it=ITEMS[l.item_id];return a+Math.round(l.packs*it.price*100+l.units*it.price*100/it.pack_parts)},0)/100;
  const debtOf=cid=>{const x=CX[cid];return db.docs.filter(d=>d.exchange_id===x.id).reduce((a,d)=>a+(d.direction==='out'?1:-1)*totOf(d),x.base)};
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      if(body.username==='demo.pharm'&&body.password==='test-pass-3')return json(200,{token:'tok-3',name:'صيدلي تجربة',role:'pharmacist',perms:{}});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(!['Bearer tok-1','Bearer tok-3'].includes(auth))return json(401,{message:'JWT'});
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',lines:['','','شكرا لزيارتكم','',''],
      after_cash:false,after_credit:false,copies:1,order:'sale',max_discount:10,pay_methods:[],coupons:false,pin_in_sales:false});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/pos_item'){const it=ITEMS[Number(String(body.q).trim())];
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:null,pack_parts:it.pack_parts,pack_name:'علبة',unit_name:'شريط',sell_by_unit:true,price:it.price,variable_price:false,pass_through:!!it.pass,
        track_stock:!it.pass,is_controlled:false,needs_rx:false,active:true,onhand:it.onhand,batches:it.batches,supplier:null,expired_units:0,sale_blocked:false,has_serial:false,guaranty:null}:null)}
    if(p==='/v_customer_pick'){const qs=decodeURIComponent(u.search),code=qs.match(/legacy_id\.eq\.(\d+)/),ws=[...qs.matchAll(/name\.ilike\.\*([^*]+)\*/g)].map(m=>m[1]);
      return json(200,CUSTS.filter(c=>code?c.legacy_id===code[1]:ws.every(x=>c.name.includes(x))))}
    if(p==='/rpc/customer_exchange'){const c=CUSTS.find(x=>x.id===body.p.customer_id);db.custX.push(body.p);
      return json(200,{id:CX[c.id].id,name:'آجل مع الاستبدال: '+c.name,customer_id:c.id,customer:c.name,debt:debtOf(c.id)})}
    if(p==='/rpc/customer_exchange_debt')return json(200,{customer_id:body.p_id,debt:debtOf(body.p_id),ops:[]});
    if(p==='/rpc/exchange_list')return auth==='Bearer tok-3'?json(403,{message:'مش مسموح'}):json(200,db.ops);
    if(p==='/rpc/save_exchange'){const o={id:10+db.newOps.length,name:body.p.name.trim(),settled:false,out_total:0,in_total:0};db.newOps.push(body.p);db.ops.push(o);return json(200,{id:o.id,name:o.name})}
    // زي ph.save_exchange_doc: القيمة بسعر البيع (العلبة + الأجزاء بنصيبها)
    if(p==='/rpc/save_exchange_doc'){const s=body.p;db.docs.push(s);db.n+=1;
      return json(200,{id:db.n,no:(s.direction==='out'?'XO':'XI')+'-2031-00000'+db.n,total:totOf(s),repeat:false})}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const route=ctx=>ctx.route(/^https?:\/\//,r=>{const u=new URL(r.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(r);
      if(u.hostname==='127.0.0.1')return r.continue();return r.abort()});
    const login=async(ctx,user,pass)=>{const pg=front(await ctx.newPage());pg.on('pageerror',e=>errs.push(e.message));
      await pg.goto(base+'agza.html');await pg.waitForSelector('#login:not(.hidden)');
      await pg.fill('#loginUser',user);await pg.fill('#loginPass',pass);await pg.click('#loginForm button[type=submit]');
      await pg.waitForSelector('#app:not(.hidden)');return pg};
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx);
    const page=await login(ctx,'taher','test-pass-1');
    const X='.sa-pop[data-name="xch"]';
    const pop=name=>page.waitForSelector(`.sa-pop[data-name="${name}"]`);
    const gone=name=>page.waitForFunction(n=>!document.querySelector(`.sa-pop[data-name="${n}"]`),name);
    const msgHas=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.sa-msg').textContent),re.source);
    const nRows=n=>page.waitForFunction(n=>document.querySelectorAll('.sa-rows tr').length===n&&!document.querySelector('.sa-pop'),n);
    const add=async c=>{await page.keyboard.type(c);await page.keyboard.press('Enter')};
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');

    // فاتورة فاضية: K حرف بيتكتب في خانة الكود (بحث بالاسم) زي باقي الحروف، مش تبادل
    await page.keyboard.press('KeyK');await page.waitForTimeout(200);assert.equal(await page.$(X),null,'K على فاتورة فاضية مابيفتحش');
    assert.equal(await page.inputValue('#saCode'),'k');await page.keyboard.press('Escape');assert.equal(await page.inputValue('#saCode'),'');
    // شراب + علبة ديموفلو، و K: العمليات المفتوحة بس (القديمة لأ)، والقيمة بسعر البيع
    await add('203');await nRows(1);
    await add('201');await nRows(2);
    await page.keyboard.press('KeyK');await pop('xch');
    assert.match(await page.textContent(X+' .sa-fnote'),/هتطلع «خروج بضائع» على عملية التبادل، مش بيعة/);
    assert.deepEqual(await page.$$eval(X+' .sa-xlist tbody tr',t=>t.map(r=>[...r.cells].map(c=>c.textContent.trim()).join(' | '))),
      ['صيدلية تجربة أ | 120.00 | 45.00 | 75.00','صيدلية تجربة ب | 0.00 | 30.00 | -30.00']);
    assert.equal(await page.textContent(X+' .sa-docsum b'),'40.00','قيمة المنصرف بسعر البيع');
    if(shots){await page.screenshot({path:path.join(shots,'agza-pos-exchange-1366.png')});await page.setViewportSize({width:412,height:860});
      await page.screenshot({path:path.join(shots,'agza-pos-exchange-412.png')});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true,'مفيش سكرول بالعرض على 412');
      await page.setViewportSize({width:1366,height:768});}
    await page.keyboard.press('ArrowDown');assert.equal(await page.$eval(X+' .sa-xlist tr.on',r=>r.getAttribute('data-k')),'1');
    await page.keyboard.press('F10');await gone('xch');
    assert.equal(db.docs.length,1);
    const d1=db.docs[0];
    assert.equal(d1.exchange_id,2);assert.equal(d1.direction,'out');assert.match(d1.client_uuid,/^[0-9a-f-]{36}$/);
    assert.deepEqual(d1.lines.map(l=>[l.item_id,l.packs,l.units,l.price,l.expiry]),[[203,1,0,null,'2027-09'],[201,1,0,null,'2028-01']]);
    await msgHas(/اتسجلت: خروج بضائع رقم XO-2031-000001 على «صيدلية تجربة ب» · القيمة 40\.00/);
    await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===0,null);

    // «طباعة آخر عملية بيع» = «تبادل بضائع - صرف» باسم العملية
    await page.click('[data-opts]');await pop('opts');await page.keyboard.press('Digit4');await pop('ask');await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/تبادل بضائع - صرف/.test(f.contentDocument.body.innerText)&&/صيدلية تجربة ب/.test(f.contentDocument.body.innerText)});

    // عملية جديدة باسمها (من «انهاء ← تبادل اصناف»)، والصنف اللي مالوش رصيد مابيدخلش
    await add('206');await pop('price');await page.keyboard.type('5');await page.keyboard.press('Enter');await nRows(1);   // «أصناف متنوعة»: بيسأل السعر
    await page.keyboard.press('KeyK');await msgHas(/«DEMO SERVICE» مالوش رصيد في المخزن: مايدخلش في التبادل/);
    assert.equal(await page.$(X),null);
    await page.keyboard.press('Shift+KeyX');
    if(await page.$('.sa-pop[data-name="ask"]')){await page.keyboard.press('KeyY');}
    await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===0&&!document.querySelector('.sa-pop'));
    await add('203');await nRows(1);
    await page.click('[data-end]');await pop('end');assert.match(await page.textContent('.sa-pop[data-name="end"]'),/تبادل اصناف\s*K/);
    await page.keyboard.press('KeyK');await pop('xch');
    await page.fill(X+' [data-xname]','  صيدلية تجربة ج ');
    assert.equal(await page.$(X+' .sa-xlist tr.on'),null,'الاسم الجديد بيشيل الاختيار');
    await page.keyboard.press('Enter');await gone('xch');
    assert.deepEqual(db.newOps,[{name:'صيدلية تجربة ج'}]);
    assert.equal(db.docs.at(-1).exchange_id,10);
    await msgHas(/على «صيدلية تجربة ج»/);

    // المرتجعات: «دخول بضائع»، ومن غير عمليات مفتوحة المؤشر في الاسم
    await page.keyboard.press('Control+KeyR');await page.waitForFunction(()=>document.querySelector('.sa-h')&&document.querySelector('.sa-h').textContent==='مرتجعات');
    await page.waitForTimeout(300);
    await add('205');await nRows(1);
    await page.keyboard.press('KeyK');await pop('xch');
    assert.match(await page.textContent(X+' .sa-fnote'),/هتدخل «دخول بضائع» من عملية التبادل، مش مرتجع/);
    await page.click(X+' .sa-xlist tr[data-k="0"]');await page.keyboard.press('F10');await gone('xch');
    assert.deepEqual({e:db.docs.at(-1).exchange_id,d:db.docs.at(-1).direction,l:db.docs.at(-1).lines},{e:1,d:'in',l:[{item_id:205,packs:1,units:0,price:null,expiry:null}]});
    await msgHas(/اتسجلت: دخول بضائع رقم XI-2031-000003 على «صيدلية تجربة أ»/);

    // «مبيعات آجلة مع الاستبدال»: عميل آجل بالاسم (اتنين: يختار) بدل العملية، والحركة على عمليته ومديونية التبادل بعدها
    await page.keyboard.press('Control+KeyS');await page.waitForFunction(()=>document.querySelector('.sa-h')&&document.querySelector('.sa-h').textContent!=='مرتجعات');
    await page.waitForTimeout(300);
    await add('201');await nRows(1);
    await page.keyboard.press('KeyK');await pop('xch');
    await page.fill(X+' [data-xcust]','تبادل');await page.focus(X+' [data-xcust]');await page.keyboard.press('Enter');
    await page.waitForSelector(X+' .sa-xcusts:not([hidden]) tr[data-c]');
    assert.deepEqual(await page.$$eval(X+' .sa-xcusts tr',t=>t.map(r=>[...r.cells].map(c=>c.textContent.trim()).join(' | '))),
      ['501 | عميل تبادل تجربة | 201000000501','502 | عميل تبادل تاني | 201000000502']);
    await page.click(X+' .sa-xcusts tr[data-c="0"]');
    await page.waitForFunction(s=>{const o=document.querySelector(s+' [data-xdebt]');return o&&o.textContent==='15.00'},X);
    assert.match(await page.textContent(X+' [data-xwho]'),/العميل: عميل تبادل تجربة\s*501 · مديونية التبادل 15\.00/);
    assert.equal(await page.$(X+' .sa-xlist tr.on'),null,'العميل بيشيل اختيار العملية');
    assert.equal(await page.isHidden(X+' .sa-xcusts'),true);
    if(shots){await page.screenshot({path:path.join(shots,'agza-pos-exchange-cust-1366.png')});await page.setViewportSize({width:412,height:860});
      await page.screenshot({path:path.join(shots,'agza-pos-exchange-cust-412.png')});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true,'مفيش سكرول بالعرض على 412');
      await page.setViewportSize({width:1366,height:768});}
    await page.keyboard.press('F10');await gone('xch');
    assert.deepEqual(db.custX,[{customer_id:9001}]);
    assert.deepEqual({e:db.docs.at(-1).exchange_id,d:db.docs.at(-1).direction},{e:50,d:'out'});
    await msgHas(/اتسجلت: خروج بضائع رقم XO-2031-000004 على حساب عميل تبادل تجربة \(آجل مع الاستبدال\) · القيمة 30\.00 · مديونية التبادل 45\.00/);
    // مرتجع من العميل بالكود: «شيل العميل» بيرجّع اختيار العملية، والكود تاني بيختاره على طول
    await page.keyboard.press('Control+KeyR');await page.waitForFunction(()=>document.querySelector('.sa-h')&&document.querySelector('.sa-h').textContent==='مرتجعات');
    await page.waitForTimeout(300);
    await add('203');await pop('retx');await page.keyboard.press('Enter');await nRows(1);   // صلاحية المرتجع
    await page.keyboard.press('KeyK');await pop('xch');
    await page.fill(X+' [data-xcust]','502');await page.focus(X+' [data-xcust]');await page.keyboard.press('Enter');
    await page.waitForFunction(s=>/عميل تبادل تاني/.test((document.querySelector(s+' [data-xwho]')||{}).textContent||''),X);
    await page.click(X+' [data-xdrop]');assert.equal(await page.isHidden(X+' [data-xwho]'),true);
    assert.equal(await page.$eval(X+' .sa-xlist tr.on',r=>r.getAttribute('data-k')),'0','رجع اختيار العملية');
    await page.fill(X+' [data-xcust]','501');await page.focus(X+' [data-xcust]');await page.keyboard.press('Enter');
    await page.waitForFunction(s=>{const o=document.querySelector(s+' [data-xdebt]');return o&&o.textContent==='45.00'},X);
    await page.keyboard.press('Enter');await gone('xch');
    assert.deepEqual(db.custX.at(-1),{customer_id:9001});
    assert.deepEqual({e:db.docs.at(-1).exchange_id,d:db.docs.at(-1).direction},{e:51-1,d:'in'});
    await msgHas(/اتسجلت: دخول بضائع رقم XI-2031-000005 على حساب عميل تبادل تجربة \(آجل مع الاستبدال\) · القيمة 10\.00 · مديونية التبادل 35\.00/);

    // الصيدلي: «غير مسموح لك اجراء تبادل»
    const ctx2=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx2);
    const pg2=await login(ctx2,'demo.pharm','test-pass-3');
    await pg2.keyboard.press('Control+KeyS');await pg2.waitForSelector('#saCode');
    await pg2.keyboard.type('203');await pg2.keyboard.press('Enter');
    await pg2.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1&&!document.querySelector('.sa-pop'));
    await pg2.keyboard.press('KeyK');
    await pg2.waitForFunction(()=>/غير مسموح لك اجراء تبادل/.test(document.querySelector('.sa-msg').textContent));
    assert.equal(await pg2.$(X),null);
    await ctx2.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html «تبادل اصناف» (K) from sales and returns: pick or new exchange account, credit customer «آجل مع الاستبدال» with its exchange debt, out / in doc, bill cleared, exchange receipt, no-stock item refused, pharmacist refused, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
