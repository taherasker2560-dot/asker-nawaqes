// «أجزا» (2026-12-08): «التصنيف الأساسي / الفرعي»، «حساب معدل استهلاك صنف»، «بيانات المخازن». الدفتر (/rest/v1) مزيّف ببيانات مصنوعة.
// بيجرب: القوايم والبحث، اضافة/تعديل/حذف/استرجاع، «اصناف هذه الفئة» في جدول التقارير والرجوع، تحويل الأصناف، Ctrl+J بالكود وبالاسم،
// Shift+F11 وأزرار المخازن وقيمة المخزون، الكاشير يشوف ومايعدلش، وعرض 412 من غير سحب بالعرض. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const ITEMS=[
  {id:201,name_en:'EXAMPLOL 500 20TAB',name_ar:'اكزامبلول',public_price:25,pack_parts:2,units:5,cat:2},
  {id:202,name_en:'SAMPLEX 250 SYRUP',name_ar:'سامبلكس',public_price:18,pack_parts:1,units:0,cat:2}
];
function fakeBooks(){
  const db={calls:[],
    main:[{id:1,no:1,name:'غير مخصص',active:true},{id:2,no:2,name:'نوع قديم',active:false}],
    sub:[{id:1,no:2,name:'DROPS',active:true},{id:2,no:3,name:'TABLETS',active:true},{id:3,no:8,name:'فئة فاضية',active:true}],
    stores:[{id:1,no:1,name:'المخزن الرئيسي',expired:false,default:true},{id:2,no:2,name:'مخزن الهالك',expired:true,default:false}],
    next:20};
  const cats=k=>(k==='main'?db.main:db.sub).map(c=>({...c,items:k==='main'?(c.id===1?2:0):ITEMS.filter(i=>i.cat===c.id).length}));
  const stores=()=>db.stores.map(s=>({...s}));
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
    if(p==='/rpc/cat_list')return json(200,cats(body.p_kind));
    if(p==='/rpc/cat_save'){
      db.calls.push(['save',body]);
      const list=body.p_kind==='main'?db.main:db.sub;
      if(list.some(c=>c.active&&c.name.toLowerCase()===body.p_name.trim().toLowerCase()&&c.id!==body.p_id))return json(400,{message:'الاسم ده متسجل قبل كده'});
      let id=body.p_id;
      if(id==null){id=db.next++;list.push({id,no:id,name:body.p_name.trim(),active:true})}else list.find(c=>c.id===id).name=body.p_name.trim();
      return json(200,{id,list:cats(body.p_kind)});
    }
    if(p==='/rpc/cat_active'){db.calls.push(['active',body]);(body.p_kind==='main'?db.main:db.sub).find(c=>c.id===body.p_id).active=body.p_active;return json(200,cats(body.p_kind))}
    if(p==='/rpc/cat_items')return json(200,ITEMS.filter(i=>i.cat===body.p_id).map(i=>({code:i.id,name:i.name_en,price:i.public_price,supplier:'مورد تجربة',pack_parts:i.pack_parts,units:i.units,
      sales:Math.round(i.units/i.pack_parts*i.public_price*100)/100,cost:i.units?40:0})));
    if(p==='/rpc/cat_move'){db.calls.push(['move',body]);const mv=ITEMS.filter(i=>i.cat===body.p_from);const n=mv.length;mv.forEach(i=>{i.cat=body.p_to});const r=cats('sub');mv.forEach(i=>{i.cat=body.p_from});return json(200,{moved:n,list:r})}
    if(p==='/rpc/pos_item'){const i=ITEMS.find(x=>String(x.id)===body.q);return json(200,i?{id:i.id,name_en:i.name_en,price:i.public_price}:null)}
    if(p==='/v_item_list'){
      const word=(/name_en\.ilike\.\*?([^*,)]+)\*/.exec(u.searchParams.get('and')||'')||[])[1]||'';
      return json(200,ITEMS.filter(i=>i.name_en.toLowerCase().includes(word.toLowerCase())||i.name_ar.includes(word)));
    }
    if(p==='/rpc/shortage_move'){db.calls.push(['reorder',body]);return json(200,{n:body.p.ids.length,to:body.p.to,bag:null})}
    if(p==='/rpc/item_consumption'){
      db.calls.push(['consume',body]);
      const i=ITEMS.find(x=>x.id===body.p_item);
      return json(200,{id:i.id,name:i.name_en,supplier:'مورد تجربة',price:i.public_price,discount:25,extra:0,tax:0.5,cost:/cash/.test(auth)?null:18.9,cost_basis:/cash/.test(auth)?null:(i.id===201?'law':'card'),
        pack_parts:i.pack_parts,units:i.units,months:[3,0,4,1,0,-2],month:'2026-12-01'});
    }
    if(p==='/rpc/store_list')return json(200,stores());
    if(p==='/rpc/store_save'){db.calls.push(['store',body]);let id=body.p_id;if(id==null){id=db.next++;db.stores.push({id,no:3,name:body.p_name.trim(),expired:false,default:false})}else db.stores.find(s=>s.id===id).name=body.p_name.trim();return json(200,{id,list:stores()})}
    if(p==='/rpc/store_delete'){db.calls.push(['sdel',body]);db.stores=db.stores.filter(s=>s.id!==body.p_id);return json(200,stores())}
    if(p==='/rpc/store_default'){db.calls.push(['sdef',body]);db.stores.forEach(s=>{s.default=s.id===body.p_id});return json(200,stores())}
    if(p==='/rpc/store_hide'){db.calls.push(['hide',body]);db.stores.find(s=>s.id===body.p_id).hidden=body.p_on;return json(200,stores())}
    if(p==='/rpc/store_expired'){db.calls.push(['sexp',body]);db.stores.find(s=>s.id===body.p_id).expired=body.p_on;return json(200,stores())}
    if(p==='/rpc/store_value')return json(200,[{no:1,name:'المخزن الرئيسي',expired:false,items:2,sales:150,cost:90.5},{no:2,name:'مخزن الهالك',expired:true,items:1,sales:50,cost:30}]);
    // «تقرير المخزون» (F7): المخزن الافتراضى، أو المخزن المبعوت (من «بيانات المخازن»)
    if(p==='/rpc/report_stock'){db.calls.push(['stock',body]);const s=body.p_store==null?db.stores.find(x=>x.default):db.stores.find(x=>x.id===body.p_store);
      return json(200,{method:body.p_method,store_id:s.id,store:s.name,rows:[{code:5,name:'DEMO TAB',price:30,packs:2,units:0,value:60,cost:40,profit:20,margin:33.33,store:s.name}]})}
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
    const menu=(page,text)=>page.evaluate(t=>{document.querySelector('.ag-menu[data-menu="1"] .ag-menu-btn').click();
      [...document.querySelectorAll('.ag-menu[data-menu="1"] .ag-item')].find(b=>!b.classList.contains('ag-has-sub')&&b.textContent.includes(t)).click()},text);
    const ctx=await newCtx(),page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name)})};
    const names=(col=1)=>page.$$eval('.sc-list tbody tr[data-k] td:nth-child('+col+')',c=>c.map(x=>x.textContent));
    const msg=(id,t)=>page.waitForFunction(([i,x])=>((document.querySelector(i)||{}).textContent||'').includes(x),[id,t]);
    await login(page,'taher','test-pass-1');

    // ---------------- التصنيف الأساسي: الحالية والمحذوفة
    await menu(page,'الأساسي');
    await page.waitForSelector('.sc-list tbody tr[data-k]');
    assert.match(await page.textContent('.ag-win-bar b'),/التصنيف الأساسي/);
    // زي فارما فلاي: الأساسي «ID | اسم النوع»
    assert.deepEqual(await page.$$eval('.sc-list thead th',h=>h.map(x=>x.textContent)),['ID','اسم النوع','الأصناف']);
    assert.deepEqual(await names(2),['غير مخصص']);
    await page.click('[data-tab="gone"]');
    assert.deepEqual(await names(2),['نوع قديم']);
    assert.equal(await page.textContent('[data-act="del"]'),'استرجاع');
    assert.equal(await page.isDisabled('[data-act="add"]'),true);
    await page.click('[data-act="del"]');await page.keyboard.press('KeyY');
    await msg('#ctMsg','رجع');
    assert.deepEqual(db.calls.at(-1),['active',{p_kind:'main',p_id:2,p_active:true}]);
    await page.click('[data-tab="now"]');
    assert.deepEqual(await names(2),['غير مخصص','نوع قديم']);

    // ---------------- التصنيف الفرعي: اضافة وتعديل وحذف
    await menu(page,'الفرعي');
    await page.waitForSelector('.sc-list tbody tr[data-k]');
    assert.deepEqual(await names(),['DROPS','TABLETS','فئة فاضية']);
    await page.click('[data-act="add"]');
    await page.keyboard.type('drops');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/متسجل/.test((document.querySelector('.sa-pop .sa-err')||{}).textContent||''));
    await page.fill('[data-name]','CREAMS');await page.keyboard.press('Enter');
    await msg('#ctMsg','اتحفظ');
    assert.equal(await page.textContent('.sc-list tr.on td'),'CREAMS');
    await page.click('[data-act="del"]');await page.keyboard.press('KeyY');
    await msg('#ctMsg','اتحذف');
    assert.deepEqual(await names(),['DROPS','TABLETS','فئة فاضية']);
    await shot('agza-cat-sub-1366.png');

    // «اصناف هذه الفئة» (Enter) في جدول التقارير، و«خروج» بيرجع على نفس السطر
    await page.click('.sc-list tbody tr[data-k="1"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.rg-table tbody td');
    assert.match(await page.textContent('.rg-sub'),/الأصناف المسجلة تحت تصنيف TABLETS/);
    assert.equal(await page.textContent('#rgCount'),'Showing 2 out of 2');
    const first=await page.$$eval('.rg-table tbody tr:first-child td',c=>c.map(x=>x.textContent));
    assert.deepEqual(first,['201','EXAMPLOL 500 20TAB','25.00','مورد تجربة','2','1','62.50','40.00','36']);
    await shot('agza-cat-items-1366.png');
    await page.click('[data-g="back"]');
    await page.waitForSelector('.sc-list tr.on');
    assert.equal(await page.textContent('.sc-list tr.on td'),'TABLETS');

    // تحويل الأصناف: «نعم» عليها المؤشر من 2026-12-14، فـ«لا» بحرف N
    await page.click('[data-act="move"]');await page.keyboard.press('KeyN');
    assert.equal(db.calls.filter(c=>c[0]==='move').length,0);
    await page.click('[data-act="move"]');await page.keyboard.press('KeyY');
    await page.waitForSelector('.ct-pick tr');
    // زي فارما فلاي: بحث بجزء من الاسم فوق القايمة، وبعد الاختيار «لن يمكن الرجوع فى هذا التغيير» («نعم» عليها المؤشر من 2026-12-14، فـ«لا» بحرف N)
    assert.equal(await page.getAttribute('.ct-find','placeholder'),'اكتب جزء من الاسم المراد البحث عنه');
    await page.keyboard.type('zzzz');assert.equal(await page.$$eval('.ct-pick tr',t=>t.length),0);
    await page.fill('.ct-find','');assert.ok(await page.$$eval('.ct-pick tr',t=>t.length)>0);
    await page.keyboard.press('Enter');
    assert.match(await page.textContent('.sa-pop:last-child .sa-qtext, .sa-shade:last-child .sa-qtext'),/لن يمكن الرجوع فى هذا التغيير/);
    await page.keyboard.press('KeyN');assert.equal(db.calls.filter(c=>c[0]==='move').length,0);
    await page.keyboard.press('Enter');await page.keyboard.press('KeyY');
    await msg('#ctMsg','اتحول 2 صنف');
    assert.deepEqual(db.calls.at(-1),['move',{p_from:2,p_to:1}]);

    // ---------------- معدل الاستهلاك: Ctrl+J بالكود وبالاسم
    await page.keyboard.press('Control+j');
    await page.waitForSelector('#cuQ');
    assert.equal(await page.isDisabled('[data-act="reorder"]'),true,'Show in Reorder مستني صنف');
    await page.keyboard.type('201');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/EXAMPLOL/.test(document.querySelector('#cuName').textContent));
    const val=id=>page.textContent('#'+id);
    assert.deepEqual([await val('cuVendor'),await val('cuPrice'),await val('cuDisc'),await val('cuExtra'),await val('cuTax'),await val('cuCost')],['مورد تجربة','25','25','0','0.5','18.9']);
    assert.match(await page.textContent('.cu-note'),/آخر فاتورة شرا/);
    const pair=k=>page.$$eval(`[data-pair="${k}"] output`,o=>o.map(x=>x.textContent));
    assert.deepEqual(await pair('hand'),['2','1']);
    assert.deepEqual(await pair('m0'),['1','1']);
    assert.deepEqual(await pair('m2'),['2','0']);
    assert.deepEqual(await pair('m5'),['-1','0']);
    assert.equal(await page.textContent('[data-pair="m0"] small'),'ديسمبر');
    assert.equal(await page.textContent('[data-pair="m5"] small'),'يوليو');
    assert.equal(await page.inputValue('#cuQ'),'','الخانة بتفضى للصنف اللي بعده');
    // [Shft-R] «Show in Reorder»: الصنف يرجع لنواقص اليوم زي فارما فلاي
    assert.equal(await page.isDisabled('[data-act="reorder"]'),false);
    await page.keyboard.press('Shift+R');
    await page.waitForFunction(()=>document.querySelector('#cuMsg').textContent==='تمت الأضافة');
    assert.deepEqual(db.calls.at(-1),['reorder',{p:{ids:[201],to:'normal',bag_id:null}}]);
    assert.equal(await page.inputValue('#cuQ'),'','Shift+R ماكتبش في الخانة');
    // R كبيرة أول اسم صنف: بتتكتب كلها، والصنف المعروض مابيتضافش للنواقص (2026-12-23)
    const moves=db.calls.filter(c=>c[0]==='reorder').length;
    await page.keyboard.press('Shift+R');await page.keyboard.type('ivo');await page.waitForTimeout(400);
    assert.equal(await page.inputValue('#cuQ'),'Rivo');
    assert.equal(db.calls.filter(c=>c[0]==='reorder').length,moves,'الاسم مش أمر');
    await page.fill('#cuQ','');await page.waitForTimeout(300);
    await shot('agza-consume-1366.png');
    await page.keyboard.type('sample');
    await page.waitForSelector('.cu-found:not([hidden]) tr');
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/SAMPLEX/.test(document.querySelector('#cuName').textContent));
    assert.match(await page.textContent('.cu-note'),/من كارت الصنف/);
    await page.keyboard.press('Escape');await page.waitForSelector('.cu-note',{state:'detached'});

    // ---------------- بيانات المخازن: Shift+F11
    await page.keyboard.press('Shift+F11');
    await page.waitForSelector('.st-list tbody tr[data-k]');
    assert.deepEqual(await page.$$eval('.st-list tbody tr[data-k]',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()))),
      [['المخزن الرئيسي افتراضى','1','مخزن عادى'],['مخزن الهالك','2','منتهى الصلاحية']]);
    assert.equal(await page.isDisabled('[data-act="del"]'),true,'الافتراضى مايتحذفش');
    await page.fill('#stFind','هالك');
    assert.deepEqual(await page.$$eval('.st-list tbody tr[data-k] td:first-child',c=>c.map(x=>x.textContent)),['مخزن الهالك'],'البحث بجزء من الاسم');
    await page.fill('#stFind','');
    assert.equal(await page.isDisabled('[data-act="move"]'),false,'«تحويل بضائع المخزن الى آخر» بيفتح شاشة التحويل (agza-stock-screens)');
    await page.click('[data-act="add"]');await page.keyboard.type('مخزن جديد');await page.keyboard.press('Enter');
    await msg('#stMsg','اتحفظ');
    assert.deepEqual(db.calls.at(-1),['store',{p_id:null,p_name:'مخزن جديد'}]);
    // «اخفاء / اظهار محتويات المخزن» (فارما فلاي): المخفي مايبقاش افتراضى
    await page.click('[data-act="hide"]');assert.match(await page.textContent('.sa-qtext'),/متأكد من اخفاء محتويات المخزن «مخزن جديد»/);await page.keyboard.press('KeyY');
    await msg('#stMsg','اتخفت');
    assert.deepEqual(db.calls.at(-1),['hide',{p_id:db.stores.at(-1).id,p_on:true}]);
    assert.equal(await page.textContent('[data-act="hide"]'),'اظهار محتويات المخزن');
    assert.equal(await page.isDisabled('[data-act="def"]'),true,'المخفي مايبقاش افتراضى');
    await page.click('[data-act="hide"]');await page.keyboard.press('KeyY');
    await msg('#stMsg','ظهرت');
    await page.click('[data-act="def"]');await page.keyboard.press('KeyY');
    await msg('#stMsg','الافتراضى');
    assert.deepEqual(db.calls.at(-1),['sdef',{p_id:db.stores.at(-1).id}],'المخزن الجديد هو اللي متعلّم عليه');
    await page.click('.st-list tbody tr[data-k="0"]');
    await page.click('[data-act="exp"]');await page.keyboard.press('KeyY');
    await msg('#stMsg','اتعدل');
    assert.deepEqual(db.calls.at(-1),['sexp',{p_id:1,p_on:true}]);
    assert.equal(await page.textContent('[data-act="exp"]'),'رجّعه مخزن عادى');
    await page.click('[data-act="del"]');await page.keyboard.press('KeyY');
    await msg('#stMsg','اتحذف');
    await shot('agza-stores-1366.png');
    await page.click('[data-act="value"]');
    await page.waitForSelector('.st-value tfoot th');
    assert.deepEqual(await page.$$eval('.st-value tfoot tr > *',c=>c.map(x=>x.textContent)),['الاجمالى','3','200.00','120.50']);
    await shot('agza-stores-value-1366.png');
    await page.keyboard.press('Escape');await page.waitForSelector('.sa-pop',{state:'detached'});
    assert.equal(await page.locator('.ag-win').count(),1,'Esc قفل الشباك الصغير بس');
    // زي فارما فلاي: «تقرير قيمة المخزون» بيوصل لشاشة «تقرير المخزون» بالأصناف (3 أسس، طباعة، اكسل)
    await page.click('[data-act="value"]');await page.waitForSelector('.st-value tfoot th');
    // على المخزن المختار في القايمة بس (طلبه 2026-12-12: المخازن التانية بتتفتح من المخازن نفسها، وF7 لوحده = الافتراضى)
    const pick=await page.evaluate(()=>{const t=document.querySelector('.st-list tr.on td');return t.firstChild.textContent.trim()});
    assert.equal(await page.textContent('.sa-pop [data-items] span'),pick,'الزرار باسم المخزن المختار');
    await page.click('.sa-pop [data-items]');await page.waitForSelector('input[name="rpHow"]');
    assert.equal(await page.isChecked('input[name="rpHow"][value="invoices"]'),true);
    assert.equal(await page.locator('.ag-win').count(),1);assert.match(await page.textContent('.ag-win'),/تقرير المخزون/);
    assert.equal(await page.textContent('#rpStore'),pick,'التقرير مكتوب فيه المخزن');
    await page.click('[data-act="show"]');await page.waitForFunction(()=>/المخزن: /.test((document.querySelector('.rg-sub')||{}).textContent||''));
    const pickId=db.stores.find(s=>s.name===pick).id;
    assert.deepEqual(db.calls.at(-1),['stock',{p_method:'invoices',p_store:pickId}]);
    assert.match(await page.textContent('.rg-sub'),new RegExp(' - المخزن: '+pick+'$'));
    await ctx.close();

    // ---------------- الكاشير: يشوف ومايعدلش ومفيش تكلفة
    const c2=await newCtx(),p2=front(await c2.newPage());p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'cash','test-pass-2');await menu(p2,'الفرعي');
    await p2.waitForSelector('.sc-list tbody tr[data-k]');
    assert.deepEqual(await p2.$$eval('.sc-side button',b=>b.map(x=>x.disabled)),[true,true,true,false,true,false]);
    await menu(p2,'بيانات المخازن');
    await p2.waitForSelector('.st-list tbody tr[data-k]');
    assert.deepEqual(await p2.$$eval('.sc-side button',b=>b.map(x=>x.disabled)),[true,true,true,true,true,true,true,true,false]);
    await menu(p2,'معدل استهلاك');await p2.keyboard.type('201');await p2.keyboard.press('Enter');
    await p2.waitForFunction(()=>/EXAMPLOL/.test(document.querySelector('#cuName').textContent));
    assert.equal(await p2.textContent('#cuCost'),'');
    await c2.close();

    // ---------------- الموبايل: من غير سحب بالعرض
    const c3=await newCtx(412,860),p3=front(await c3.newPage());p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'taher','test-pass-1');
    const fits=()=>p3.evaluate(()=>document.documentElement.scrollWidth<=412&&[...document.querySelectorAll('.ag-win-body')].every(b=>b.scrollWidth<=b.clientWidth+1));
    for(const [item,ready,name] of [['الأساسي','.sc-list tbody tr[data-k]','cat-main'],['الفرعي','.sc-list tbody tr[data-k]','cat-sub'],['بيانات المخازن','.st-list tbody tr[data-k]','stores']]){
      await menu(p3,item);await p3.waitForSelector(ready);
      assert.equal(await fits(),true,name+' داخل العرض');
      if(shots)await p3.screenshot({path:path.join(shots,`agza-${name}-412.png`),fullPage:true});
    }
    await menu(p3,'معدل استهلاك');await p3.fill('#cuQ','201');await p3.press('#cuQ','Enter');
    await p3.waitForFunction(()=>/EXAMPLOL/.test(document.querySelector('#cuName').textContent));
    assert.equal(await fits(),true,'الاستهلاك داخل العرض');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-consume-412.png'),fullPage:true});
    await c3.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html item groups, consumption and stores: lists, add/edit/delete, items grid, move, Ctrl+J, Shift+F11, roles, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
