// «أجزا» المرحلة 3 (2026-12-07): «بدائل الأصناف». الدفتر (/rest/v1) مزيّف بأسماء وأصناف مصنوعة.
// بيجرب: القايمة والبحث بجزء من الاسم، اضافة وتعديل وحذف، «الاصناف المسجلة» (إضافة بالاسم وبالكود، وشيل)،
// الكاشير يشوف ومايعدلش، وعرض 412 من غير سحب بالعرض. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const ITEMS=[
  {id:201,name_en:'EXAMPLOL 500 20TAB',name_ar:'اكزامبلول',public_price:25,pack_parts:2,onhand_units:5,active:true},
  {id:202,name_en:'SAMPLEX 250 SYRUP',name_ar:'سامبلكس',public_price:18.5,pack_parts:1,onhand_units:0,active:true}
];
function fakeBooks(){
  const db={calls:[],names:[{id:23,name:'Testazolamide'},{id:24,name:'Testyclovir'},{id:25,name:'Mockacin'}],links:[{sci:23,item:201,concentration:500}],next:1000};
  const list=()=>db.names.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(s=>({id:s.id,name:s.name,n:db.links.filter(l=>l.sci===s.id).length}));
  const items=id=>db.links.filter(l=>l.sci===id).map(l=>{const i=ITEMS.find(x=>x.id===l.item);return {id:i.id,name_en:i.name_en,concentration:l.concentration,price:i.public_price,pack_parts:i.pack_parts,onhand:i.onhand_units,active:true}});
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'مالك تجربة',role:'owner'});
      if(body.username==='cash'&&body.password==='test-pass-2')return json(200,{token:'tok-cash',name:'كاشير',role:'cashier'});
      return json(401,{error:'غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/sci_list')return json(200,list());
    if(p==='/rpc/sci_items')return json(200,items(body.p_id));
    if(p==='/rpc/sci_save'){
      db.calls.push(['save',body]);
      if(db.names.some(s=>s.name.toLowerCase()===body.p_name.trim().toLowerCase()&&s.id!==body.p_id))return json(400,{message:'الاسم ده متسجل قبل كده'});
      let id=body.p_id;
      if(id==null){id=db.next++;db.names.push({id,name:body.p_name.trim()})}else db.names.find(s=>s.id===id).name=body.p_name.trim();
      return json(200,{id,list:list()});
    }
    if(p==='/rpc/sci_delete'){db.calls.push(['delete',body]);db.names=db.names.filter(s=>s.id!==body.p_id);db.links=db.links.filter(l=>l.sci!==body.p_id);return json(200,list())}
    if(p==='/rpc/sci_item_set'){
      db.calls.push(['item',body]);
      db.links=db.links.filter(l=>!(l.sci===body.p_sci&&String(l.item)===body.p_item));
      if(!body.p_remove)db.links.push({sci:body.p_sci,item:Number(body.p_item),concentration:body.p_concentration});
      return json(200,items(body.p_sci));
    }
    if(p==='/rpc/pos_item'){const i=ITEMS.find(x=>String(x.id)===body.q);return json(200,i?{id:i.id,name_en:i.name_en,price:i.public_price}:null)}
    if(p==='/v_item_list'){
      const word=(/name_en\.ilike\.\*?([^*,)]+)\*/.exec(u.searchParams.get('and')||'')||[])[1]||'';
      return json(200,ITEMS.filter(i=>i.name_en.toLowerCase().includes(word.toLowerCase())||i.name_ar.includes(word)));
    }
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
    const openSci=page=>page.evaluate(()=>{document.querySelector('.ag-menu[data-menu="1"] .ag-menu-btn').click();
      [...document.querySelectorAll('.ag-menu[data-menu="1"] .ag-item')].find(b=>b.textContent.includes('بدائل الأصناف')).click()});
    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const names=()=>page.$$eval('.sc-list tbody tr[data-k] td:first-child',c=>c.map(x=>x.textContent));
    const msg=t=>page.waitForFunction(x=>(document.querySelector('#scMsg')||{}).textContent===x,t);
    const rows=()=>page.$$eval('.sc-items tbody tr[data-k]',r=>r.map(x=>[...x.cells].map(c=>c.textContent)));
    await login(page,'taher','test-pass-1');
    await openSci(page);
    assert.match(await page.textContent('.ag-win-bar b'),/بدائل الأصناف/);
    await page.waitForSelector('.sc-list tbody tr[data-k]');
    assert.deepEqual(await names(),['Mockacin','Testazolamide','Testyclovir']);
    await page.keyboard.type('test');
    assert.deepEqual(await names(),['Testazolamide','Testyclovir'],'بجزء من الاسم');
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.textContent('.sc-list tr.on td'),'Testyclovir');
    await page.keyboard.press('ArrowUp');
    if(shots)await page.screenshot({path:path.join(shots,'agza-sci-1366.png')});

    // «الاصناف المسجلة»: إضافة بالاسم، وبالكود، وشيل
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sc-items tbody tr[data-k]');
    assert.deepEqual(await rows(),[['201','EXAMPLOL 500 20TAB','500','25.00','2 : 1']]);
    const itemErr=re=>page.waitForFunction(r=>new RegExp(r).test((document.querySelector('.sa-pop[data-name="items"] .sa-err')||{}).textContent||''),re.source);
    const nItemCalls=()=>db.calls.filter(c=>c[0]==='item').length;
    await page.keyboard.type('sample');
    await page.waitForSelector('.sc-found:not([hidden]) tr');
    // التركيز لازم زي فارما فلاي: Enter من غيره بيقول، وبعد ما يتكتب Enter بيضيف
    let before=nItemCalls();
    await page.keyboard.press('Enter');await itemErr(/يجب ادخال قيمة للتركيز/);
    assert.equal(nItemCalls(),before);assert.equal(await page.evaluate(()=>document.activeElement.matches('[data-conc]')),true);
    await page.keyboard.type('250');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelectorAll('.sc-items tbody tr[data-k]').length===2);
    assert.deepEqual(db.calls.at(-1),['item',{p_sci:23,p_item:'202',p_concentration:250}]);
    // نفس الصنف تاني تحت نفس الاسم: «تمت اضافته من قبل»
    await page.fill('[data-conc]','125');
    await page.focus('[data-find]');await page.keyboard.type('202');await page.keyboard.press('Enter');
    await itemErr(/الاسم العلمى المختار تمت اضافته من قبل لهذا الصنف/);
    assert.deepEqual(db.calls.at(-1),['item',{p_sci:23,p_item:'202',p_concentration:250}]);
    if(shots)await page.screenshot({path:path.join(shots,'agza-sci-items-1366.png')});
    await page.fill('[data-find]','');
    await page.keyboard.press('Delete');
    await page.waitForSelector('.sa-pop[data-name="ask"]');
    await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>document.querySelectorAll('.sc-items tbody tr[data-k]').length===1);
    assert.deepEqual(db.calls.at(-1),['item',{p_sci:23,p_item:'202',p_remove:true}]);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sa-pop',{state:'detached'});
    assert.equal(await page.locator('.ag-win').count(),1);

    // اضافة (والاسم المتكرر بيترفض)، تعديل، حذف
    await page.fill('#scQ','');
    await page.click('[data-act="add"]');
    await page.keyboard.type('testyclovir');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/متسجل/.test((document.querySelector('.sa-pop[data-name="name"] .sa-err')||{}).textContent||''));
    await page.fill('[data-sci]','Newmycin');await page.keyboard.press('Enter');
    await msg('اتحفظ');
    assert.equal(await page.textContent('.sc-list tr.on td'),'Newmycin','المؤشر على اللي اتضاف');
    await page.click('[data-act="edit"]');
    await page.keyboard.type('Newmycin Base');await page.keyboard.press('Enter');
    await msg('اتحفظ');await page.waitForSelector('.sa-pop',{state:'detached'});
    assert.equal(await page.textContent('.sc-list tr.on td'),'Newmycin Base');
    await page.click('[data-act="del"]');
    await page.keyboard.press('KeyN');
    assert.equal((await names()).length,4,'«لا» (N) مابيحذفش');   // «نعم» عليها المؤشر من 2026-12-14، فـ«لا» بحرف N
    await page.click('[data-act="del"]');await page.keyboard.press('KeyY');
    await msg('اتحذف');
    assert.deepEqual(await names(),['Mockacin','Testazolamide','Testyclovir']);
    await page.click('.sc [data-act="exit"]');await page.waitForSelector('.ag-win',{state:'detached'});
    await ctx.close();

    // الكاشير: يشوف ومايعدلش
    const c2=await newCtx(),p2=await c2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'cash','test-pass-2');await openSci(p2);
    await p2.waitForSelector('.sc-list tbody tr[data-k]');
    assert.deepEqual(await p2.$$eval('.sc-side button',b=>b.map(x=>x.disabled)),[true,true,true,false,false]);
    await p2.keyboard.press('Enter');await p2.waitForSelector('.sa-pop[data-name="items"]');
    assert.equal(await p2.locator('[data-find]').count(),0);
    await c2.close();

    // الموبايل
    const c3=await newCtx(412,860),p3=await c3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'taher','test-pass-1');await openSci(p3);
    await p3.waitForSelector('.sc-list tbody tr[data-k]');
    assert.equal(await p3.evaluate(()=>document.documentElement.scrollWidth<=412),true);
    if(shots)await p3.screenshot({path:path.join(shots,'agza-sci-412.png'),fullPage:true});
    await p3.click('.sc-list tbody tr[data-k="1"]');await p3.click('[data-act="items"]');
    await p3.waitForSelector('.sc-items tbody tr[data-k]');
    await p3.evaluate(()=>{document.body.getBoundingClientRect();return document.fonts.ready.then(()=>0)});   // الخط («ريدكس») يكون نزل قبل القياس: من غيره العرض بيتغيّر بعد ما الخط يوصل (وقعت على CI)
    assert.equal(await p3.evaluate(()=>{const l=document.querySelector('.sc-items');return l.scrollWidth<=l.clientWidth+1&&document.documentElement.scrollWidth<=412}),true,'جدول الأصناف داخل العرض');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-sci-items-412.png')});
    await c3.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html substitutes by scientific name: list, search, add/edit/delete, registered items, roles, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
