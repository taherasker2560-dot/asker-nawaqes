// «أجزا» المرحلة 3 (2026-12-07): «أعدادات الأصناف سريعة البيع» و«*» في شاشة البيع. الدفتر (/rest/v1) مزيّف بأصناف مصنوعة.
// بيجرب: الشبكة من الشمال لليمين والتابات تحت، «أعداد صنف» (بالاسم وبالكود)، اسم الزرار، «مسح»، «تغيير اسم الفئة»،
// «بيانات الصنف»، الأسهم وPageDown، «*» في البيع (أسهم/Enter/ضغطة) بينزّل الصنف، الصيدلي مايفتحش الإعدادات، وعرض 412. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const ITEMS=[
  {id:101,name_en:'TEST ALPHA 20 TAB',name_ar:'تجربة ألفا',public_price:12.5,pack_parts:2,onhand_units:9,active:true},
  {id:102,name_en:'TEST BETA SYRUP',name_ar:'تجربة بيتا',public_price:30,pack_parts:1,onhand_units:4,active:true},
  {id:103,name_en:'TEST GAMMA PACK',name_ar:'تجربة جاما',public_price:7,pack_parts:1,onhand_units:0,active:true}
];
function fakeBooks(){
  const db={calls:[],pages:[1,2,3,4,5,6].map(n=>({page:n,name:'صفحة '+n})),items:[{page:1,row:0,col:0,item_id:101,label:'زرار ألفا'},{page:1,row:0,col:5,item_id:102,label:null},{page:2,row:1,col:1,item_id:103,label:'جاما'}]};
  const grid=()=>({pages:db.pages,items:db.items.map(q=>{const i=ITEMS.find(x=>x.id===q.item_id);return {page:q.page,row:q.row,col:q.col,item_id:q.item_id,label:q.label||i.name_en,name_en:i.name_en,price:i.public_price,active:i.active}})});
  const pos=i=>i&&{id:i.id,name_en:i.name_en,name_ar:i.name_ar,pack_parts:i.pack_parts,pack_name:'علبة',unit_name:'شريط',sell_by_unit:true,price:i.public_price,variable_price:false,pass_through:false,track_stock:true,is_controlled:false,needs_rx:false,active:i.active,onhand:i.onhand_units,
    batches:i.onhand_units>0?[{batch_id:i.id*10,expiry:'2027-06-30',qty:i.onhand_units}]:[]};   // الموجود على تشغيلة واحدة (من غير رصيد = البيع بيسأل)
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'مالك تجربة',role:'owner'});
      if(body.username==='phar'&&body.password==='test-pass-3')return json(200,{token:'tok-phar',name:'صيدلي',role:'pharmacist'});
      return json(401,{error:'غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/quick_grid')return json(200,grid());
    if(p==='/rpc/quick_set'){
      db.calls.push(body);
      db.items=db.items.filter(q=>!(q.page===body.p_page&&q.row===body.p_row&&q.col===body.p_col));
      if(body.p_item)db.items.push({page:body.p_page,row:body.p_row,col:body.p_col,item_id:Number(body.p_item),label:body.p_label||null});
      return json(200,grid());
    }
    if(p==='/rpc/quick_page_name'){db.calls.push(body);db.pages=db.pages.map(x=>x.page===body.p_page?{page:x.page,name:body.p_name}:x);return json(200,grid())}
    // «بيانات الصنف»: الاستهلاك بالشهور (وحدات)، والمواد الفعالة، والمكونات
    if(p==='/rpc/item_consumption')return json(200,{id:body.p_item,pack_parts:2,months:[9,6,3,0,0,0]});
    if(p==='/item_sci')return json(200,[{sci_id:1,concentration:500},{sci_id:2,concentration:null}]);
    if(p==='/rpc/sci_list')return json(200,[{id:1,name:'DEMOCETAMOL'},{id:2,name:'SAMPLEINE'}]);
    if(p==='/item_contents')return json(200,[]);
    // «ملاحظات» الصنف (كارت الصنف ← أخرى): 101 ليه ملاحظة بسطرين
    if(p==='/items'&&u.searchParams.get('select')==='notes')return json(200,u.searchParams.get('id')==='eq.101'?[{notes:'DEMO: يتحفظ في التلاجة\nبعد الفتح شهر'}]:[{notes:null}]);
    if(p==='/rpc/pos_item')return json(200,pos(ITEMS.find(i=>String(i.id)===body.q))||null);
    if(p==='/v_item_list'){
      const and=u.searchParams.get('and')||'';const word=(/name_en\.ilike\.\*?([^*,)]+)\*/.exec(and)||[])[1]||'';
      return json(200,ITEMS.filter(i=>i.name_en.toLowerCase().includes(word.toLowerCase())||i.name_ar.includes(word)));
    }
    if(p==='/v_customer_list'||p==='/customers')return json(200,[]);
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
    const openSetup=async page=>{await page.evaluate(()=>{const it=window.AgzaApp.MENUS[1].items.find(x=>x.name==='عمليات أخرى').sub[0];
      document.querySelector('.ag-menu[data-menu="1"] .ag-menu-btn').click();
      [...document.querySelectorAll('.ag-menu[data-menu="1"] .ag-item')].find(b=>b.textContent.includes(it[0])).click()})};
    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const cell=(r,c)=>page.locator(`.ag-win-body > .qk .qk-cell[data-r="${r}"][data-c="${c}"]`);
    const on=()=>page.$eval('.ag-win-body > .qk .qk-cell.on',b=>[+b.dataset.r,+b.dataset.c]);
    const msg=t=>page.waitForFunction(x=>(document.querySelector('#qkMsg')||{}).textContent===x,t);
    await login(page,'taher','test-pass-1');
    await openSetup(page);
    assert.match(await page.textContent('.ag-win-bar b'),/أعدادات الأصناف سريعة البيع/);
    await page.waitForSelector('.qk-cell span');
    assert.equal(await page.locator('.ag-win-body .qk-cell').count(),36);
    assert.equal(await cell(0,0).textContent(),'زرار ألفا12.500');
    assert.equal(await cell(0,5).textContent(),'TEST BETA SYRUP30.000','من غير اسم زرار = اسم الصنف');
    const x=async(r,c)=>(await cell(r,c).boundingBox()).x;
    assert.ok(await x(0,0)<await x(0,5),'العمود 0 على الشمال');
    const tab=async n=>(await page.locator(`.ag-win-body .qk-tabs [data-page="${n}"]`).boundingBox());
    assert.ok((await tab(1)).x<(await tab(2)).x,'أول صفحة على الشمال');
    assert.ok((await tab(1)).y>(await cell(5,0).boundingBox()).y,'التابات تحت الشبكة');
    assert.deepEqual(await on(),[0,0]);
    if(shots)await page.screenshot({path:path.join(shots,'agza-quick-1366.png')});

    // الأسهم من الشمال لليمين
    await page.keyboard.press('ArrowRight');assert.deepEqual(await on(),[0,1]);
    await page.keyboard.press('ArrowDown');assert.deepEqual(await on(),[1,1]);
    await page.keyboard.press('ArrowLeft');assert.deepEqual(await on(),[1,0]);
    assert.equal(await page.isDisabled('[data-act="clear"]'),true,'خانة فاضية: مفيش مسح');

    // «أعداد صنف» بالاسم ← اسم الزرار
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="find"]');
    await page.keyboard.type('gamma');
    await page.waitForSelector('.sa-pop[data-name="find"] tbody tr');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="label"]');
    assert.equal(await page.inputValue('.sa-pop[data-name="label"] [data-label]'),'TEST GAMMA PACK');
    await page.keyboard.type('جاما تحت');
    await page.keyboard.press('Enter');
    await msg('اتحفظ');
    assert.deepEqual(db.calls.at(-1),{p_page:1,p_row:1,p_col:0,p_item:'103',p_label:'جاما تحت'});
    assert.equal(await cell(1,0).textContent(),'جاما تحت7.000');
    // خانة مليانة: «يجب مسح المحتويات اولا» (زي فارما فلاي)، ومفيش شباك بحث
    await page.keyboard.press('Enter');await msg('يجب مسح المحتويات اولا («مسح» Del)');
    assert.equal(await page.$('.sa-pop[data-name="find"]'),null);

    // بالكود، والاسم زي ما هو بيتبعت فاضي
    await cell(2,2).click();
    await page.click('[data-act="set"]');
    await page.keyboard.type('102');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop[data-name="label"]');
    await page.keyboard.press('Enter');
    await msg('اتحفظ');
    assert.deepEqual(db.calls.at(-1),{p_page:1,p_row:2,p_col:2,p_item:'102',p_label:''});

    // «بيانات الصنف»
    await cell(0,0).click();
    await page.click('[data-act="info"]');
    await page.waitForSelector('.sa-pop[data-name="info"]');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="info"] output',o=>o.map(x=>x.textContent)),['TEST ALPHA 20 TAB','101','12.500','4 : 1']);
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="info"] [data-cons] td:nth-child(3)'));
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="info"] [data-cons] td',t=>t.map(x=>x.textContent)),['4 : 1','3 : 0','1 : 1'],'استهلاك الشهر ده واللي فات واللي قبله');
    await page.waitForFunction(()=>!/…/.test(document.querySelector('.sa-pop[data-name="info"] [data-sci]').textContent+document.querySelector('.sa-pop[data-name="info"] [data-parts]').textContent));
    assert.equal(await page.textContent('.sa-pop[data-name="info"] [data-sci]'),'DEMOCETAMOL 500 + SAMPLEINE');
    assert.equal(await page.textContent('.sa-pop[data-name="info"] [data-parts]'),'لا يوجد');
    await page.waitForSelector('.sa-pop[data-name="info"] [data-notes]:not([hidden])');
    assert.equal(await page.textContent('.sa-pop[data-name="info"] [data-notes]'),'📝 DEMO: يتحفظ في التلاجة\nبعد الفتح شهر','ملاحظات الصنف فوق');
    assert.equal(await page.locator('.sa-pop[data-name="info"] .ph.big').count(),1,'صورة الصنف');
    if(shots)await page.screenshot({path:path.join(shots,'agza-quick-info-1366.png')});
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sa-pop',{state:'detached'});
    assert.equal(await page.locator('.ag-win').count(),1,'Esc قفل الشباك الصغير بس');

    // «مسح» بتأكيد («نعم» عليها المؤشر من 2026-12-14، فـ«لا» بحرف N)
    const n=db.calls.length;
    await page.keyboard.press('Delete');
    await page.keyboard.press('KeyN');
    assert.equal(db.calls.length,n,'«لا» (N) مابيمسحش');
    await page.keyboard.press('Delete');
    await page.keyboard.press('KeyY');
    await msg('اتمسح');
    assert.deepEqual(db.calls.at(-1),{p_page:1,p_row:0,p_col:0});
    assert.equal(await cell(0,0).textContent(),'');

    // «تغيير اسم الفئة»، وPageDown بيقلب الصفحة
    await page.click('[data-act="rename"]');
    await page.keyboard.type('أقراص تجربة');
    await page.keyboard.press('Enter');
    await msg('اسم الفئة اتغير');
    assert.equal(await page.textContent('.qk-tabs [data-page="1"]'),'أقراص تجربة');
    await page.keyboard.press('PageDown');
    assert.equal(await page.getAttribute('.qk-tabs button.on','data-page'),'2');
    await page.click('[data-act="exit"]');await page.waitForSelector('.ag-win',{state:'detached'});

    // «*» في شاشة البيع
    await page.keyboard.press('Control+KeyS');
    await page.waitForSelector('#saCode');
    await page.keyboard.press('NumpadMultiply');
    await page.waitForSelector('.sa-pop[data-name="quick"] .qk-cell span');
    if(shots)await page.screenshot({path:path.join(shots,'agza-quick-sale-1366.png')});
    for(let i=0;i<5;i++)await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sa-pop',{state:'detached'});
    await page.waitForFunction(()=>/TEST BETA SYRUP/.test(document.querySelector('.sa-rows').textContent));
    // بتتفتح على نفس الخانة، و«2» بتقلب للصفحة التانية، والضغطة بتنزّل
    await page.keyboard.press('NumpadMultiply');
    await page.waitForSelector('.sa-pop[data-name="quick"] .qk-cell.on[data-r="0"][data-c="5"]');
    await page.keyboard.press('Digit2');
    await page.click('.sa-pop[data-name="quick"] .qk-cell[data-r="1"][data-c="1"]');
    await page.waitForFunction(()=>/TEST GAMMA PACK/.test(document.querySelector('.sa-rows').textContent));
    // الصنف ده مالوش رصيد: البيع بيسأل زي فارما فلاي، و«نعم» يكمّل
    await page.waitForSelector('.sa-pop[data-name="ask"]');assert.match(await page.textContent('.sa-qtext'),/لا يوجد رصيد مسجل لهذا الصنف/);
    await page.keyboard.press('KeyY');await page.waitForSelector('.sa-pop',{state:'detached'});
    assert.equal(await page.locator('.sa-pop').count(),0);
    assert.equal(await page.inputValue('#saCode'),'','مفيش حروف نزلت في خانة الكود');
    await ctx.close();

    // الصيدلي: مايفتحش الإعدادات، بس «*» شغالة
    const c2=await newCtx(),p2=await c2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'phar','test-pass-3');await openSetup(p2);
    assert.match(await p2.textContent('.ag-win-body'),/للمالك والمدير/);
    await p2.keyboard.press('Control+KeyS');await p2.waitForSelector('#saCode');
    await p2.keyboard.press('Shift+Digit8');
    await p2.waitForSelector('.sa-pop[data-name="quick"] .qk-cell span');
    await c2.close();

    // الموبايل
    const c3=await newCtx(412,860),p3=await c3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'taher','test-pass-1');await openSetup(p3);
    await p3.waitForSelector('.qk-cell span');
    assert.equal(await p3.evaluate(()=>document.documentElement.scrollWidth<=412&&document.querySelector('.qk-grid').scrollWidth<=document.querySelector('.qk-grid').clientWidth),true,'من غير سحب بالعرض');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-quick-412.png'),fullPage:true});
    await c3.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html quick-sale items: grid left to right, set/clear/rename/info, keys, «*» in sales, role, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
