// «أجزا» (2026-12-12): «كروت العملاء ← عملاء الجملة» زي فارما فلاي «بيانات عميل» (CustomersWholeSalesData): الإسم، نوع التسعير وطريقة الدفع (لازم)،
// مندوب البيع والتوزيع (لمستنا: من كروت الموظفين)، حد الائتمان، خصم السطر، خصم اضافى، اضافة، قيمة مضافة، «تطبيق ضريبة مبيعات على هذا العميل»،
// «تفضيل اخر سعر بيع لهذا العميل ان وجد»، العنوان والمدينة والمنطقة والتليفونات؛ والاسم المكرر مرفوض («تم تسجيل اسم هذا العميل من قبل»).
// الصيدلي: نوع التسعير والخصومات والضريبة مقفولين. الدفتر (/rest/v1) مزيّف بأسماء مصنوعة. AGZA_SHOTS=<فولدر> = صور.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={customers:[
      {id:61,legacy_id:'6101',name:'عميل جملة أول',phone:'201001610001',other_phones:[],active:true,city:'مدينة أولى',area:'منطقة أولى',address:'عنوان أول',pricing_type:2,pay_method:'credit',
        sales_rep_id:1,dist_rep_id:null,credit_limit:5000,line_discount:4.5,extra_discount:2,extra_charge:0,fixed_fee:3,tax_enabled:true,prefer_last_price:false},
      {id:62,legacy_id:null,name:'عميل جملة تاني',phone:null,other_phones:[],active:true,city:null,area:null,address:null,pricing_type:1,pay_method:'cash',
        sales_rep_id:null,dist_rep_id:null,credit_limit:0,line_discount:0,extra_discount:0,extra_charge:0,fixed_fee:0,tax_enabled:false,prefer_last_price:false}],
    lists:{pay_methods:[{code:'credit',name:'آجل'},{code:'cash',name:'كاش'}],reps:[{id:1,no:701,name:'مندوب أول'},{id:2,no:702,name:'مندوب تاني'}]},
    saved:[],miss:[]};
  const cust=id=>db.customers.find(c=>c.id===Number(id));
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),sp=u.searchParams;
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      if(body.username==='saydaly'&&body.password==='test-pass-2')return json(200,{token:'tok-2',name:'صيدلي تجربة',role:'pharmacist',menus:null,perms:{}});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    const role=auth==='Bearer tok-1'?'owner':auth==='Bearer tok-2'?'pharmacist':null;
    if(!role)return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(['/rpc/my_access','/rpc/gap_alert','/rpc/cheques_due','/rpc/backup_state'].includes(p))return json(200,null);
    if(p==='/customers'){
      assert.equal(sp.get('is_wholesale'),'eq.true','القايمة عملاء الجملة بس');
      assert.match(sp.get('select'),/city,area,pricing_type/);
      return json(200,db.customers.map(c=>({id:c.id,legacy_id:c.legacy_id,name:c.name,phone:c.phone,other_phones:c.other_phones,active:c.active,city:c.city,area:c.area,pricing_type:c.pricing_type})));
    }
    if(p==='/rpc/wholesale_lists')return json(200,db.lists);
    if(p==='/rpc/rep_debts')return json(200,[{id:1,name:'عميل جملة أول',rep:'مندوب أول',area:'منطقة أ',phone:null,balance:120},{id:2,name:'عميل جملة تاني',rep:'مندوب أول',area:null,phone:null,balance:30.5}].filter(()=>!body.p_rep||body.p_rep===db.lists.reps[0].id));
    if(p==='/rpc/customer_card'){const c=cust(body.p_id);return json(200,Object.assign({},c,{code:c.legacy_id||String(c.id),phones:[c.phone].concat(c.other_phones).filter(Boolean).map(x=>'0'+x.slice(2)),
      is_wholesale:true,is_credit:false,balance:0}))}
    if(p==='/rpc/customer_money')return json(200,{unsettled:0,account:0,balance:0});
    if(p==='/rpc/save_customer'){const x=body.p;db.saved.push(x);let c=x.id?cust(x.id):null;
      if(!c){c={id:70+db.saved.length,legacy_id:null,active:true,other_phones:[]};db.customers.push(c)}
      Object.assign(c,{name:x.name,phone:x.phones[0]?'20'+x.phones[0].slice(1):null,city:x.city||null,area:x.area||null,address:x.address||null,pricing_type:x.pricing_type,pay_method:x.pay_method,
        sales_rep_id:x.sales_rep_id,dist_rep_id:x.dist_rep_id,credit_limit:x.credit_limit,line_discount:x.line_discount,extra_discount:x.extra_discount,extra_charge:x.extra_charge,
        fixed_fee:x.fixed_fee,tax_enabled:x.tax_enabled,prefer_last_price:x.prefer_last_price});
      return json(200,{id:c.id,name:x.name,warn:null})}
    db.miss.push(req.method()+' '+p);
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  let books;
  try{
    books=fakeBooks();const db=books.db;
    const newCtx=async(w=1366,h=768)=>{const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo'});
      await c.clock.setFixedTime(new Date('2026-12-12T12:00:00+02:00'));
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,pw)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',pw);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const openScreen=async(page)=>{await page.evaluate(()=>{const it=[...document.querySelectorAll('.ag-item')].find(x=>/^عملاء الجملة/.test(x.textContent.trim()));
      it.closest('.ag-menu').querySelector('.ag-menu-btn').click();it.click()});await page.waitForSelector('#cdRows tr')};
    const CL='.cd-layer[data-layer="card"]';
    const namesAre=(page,list)=>page.waitForFunction(n=>JSON.stringify([...document.querySelectorAll('#cdRows tr td span')].map(s=>s.textContent))===JSON.stringify(n),list);
    const msgIs=(page,re)=>page.waitForFunction(r=>new RegExp(r).test(document.querySelector('.cd-cardmsg').textContent),re.source);
    const fits=async(page,what)=>{const w=await page.evaluate(()=>{const el=[...document.querySelectorAll('.cd-layer,.sa-shade')].pop()||document.documentElement;
      return Math.max(document.documentElement.scrollWidth-window.innerWidth,el===document.documentElement?0:el.scrollWidth-el.clientWidth)});assert.ok(w<=1,'مفيش سكرول بالعرض في '+what+': '+w)};

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');

    // 1) القايمة: نوع التسعير والمنطقة والمدينة تحت الاسم، و«المديونية» و«طباعة كشف حساب» و«متابعة المبيعات»
    await openScreen(page);
    assert.equal(await page.textContent('.ag-win-bar b'),'كروت عملاء الجملة');
    await namesAre(page,['عميل جملة أول','عميل جملة تاني']);
    assert.equal(await page.textContent('#cdRows tr:first-child .cd-where'),'سعر الجملة · منطقة أولى · مدينة أولى');
    assert.deepEqual(await page.$$eval('.cd-side [data-act]',b=>b.map(x=>x.getAttribute('data-act'))),['new','edit','del','debt','stprint','claim','copts','repdebt','csales','exit']);
    await page.click('.cd-side [data-act="repdebt"]');await page.waitForSelector('[data-layer="repdebt"] .cd-rtable tbody tr td[dir="ltr"]');
    assert.equal(await page.$$eval('[data-layer="repdebt"] .cd-rtable tbody tr',r=>r.length),2);
    if(shots){const v=page.viewportSize();await page.screenshot({path:path.join(shots,'agza-repdebt-1366.png')});await page.setViewportSize({width:412,height:860});await page.screenshot({path:path.join(shots,'agza-repdebt-412.png')});await page.setViewportSize(v);}
    await page.click('[data-layer="repdebt"] [data-r="total"]');assert.match(await page.textContent('[data-layer="repdebt"] .cd-rtotal'),/150\.50/);
    await page.click('[data-layer="repdebt"] .it-bottom [data-x]');await page.waitForSelector('[data-layer="repdebt"]',{state:'detached'});
    // Enter = «خيارات العميل» زي الآجل والموردين (طلبه 2026-12-15: «عممه على كل الحسابات، الموردين والجملة»)، مش التعديل
    await page.keyboard.press('Enter');await page.waitForSelector('.cd-layer[data-layer="copts"]');
    assert.equal(await page.textContent('.cd-layer[data-layer="copts"] .it-cardbar b'),'خيارات عميل جملة');
    assert.equal(await page.textContent('.cd-layer[data-layer="copts"] .cd-who'),'عميل جملة أول');
    assert.equal(await page.$(CL),null,'مافتحش التعديل');
    if(shots)await page.screenshot({path:path.join(shots,'agza-wholesale-options-1366.png')});
    await page.keyboard.press('Escape');await page.waitForSelector('.cd-layer[data-layer="copts"]',{state:'detached'});

    // 2) «اضافة»: خانات فارما فلاي، وطريقة الدفع آجل من الأول، والاسم المكرر وطريقة الدفع الفاضية والنسبة الغلط مرفوضين
    await page.click('[data-act="new"]');await page.waitForSelector(CL);
    assert.equal(await page.textContent(CL+' .it-cardbar b'),'بيانات عميل جملة');
    assert.deepEqual(await page.$$eval(CL+' [data-f]',x=>x.map(e=>e.getAttribute('data-f'))),
      ['name','address','city','area','pricing_type','pay_method','sales_rep_id','dist_rep_id','credit_limit','line_discount','extra_discount','extra_charge','fixed_fee']);
    assert.equal(await page.inputValue(CL+' [data-f="pricing_type"]'),'1');
    assert.equal(await page.inputValue(CL+' [data-f="pay_method"]'),'credit');
    assert.deepEqual(await page.$$eval(CL+' [data-f="sales_rep_id"] option',o=>o.map(x=>x.textContent)),['—','مندوب أول (701)','مندوب تاني (702)']);
    assert.match(await page.textContent(CL),/تطبيق ضريبة مبيعات على هذا العميل[\s\S]*تفضيل اخر سعر بيع لهذا العميل ان وجد/);
    await page.fill(CL+' [data-f="name"]','عميل جملة اول');await page.keyboard.press('F10');
    await msgIs(page,/تم تسجيل اسم هذا العميل من قبل/);
    await page.fill(CL+' [data-f="name"]','عميل جملة جديد');await page.selectOption(CL+' [data-f="pay_method"]','');await page.keyboard.press('F10');
    await msgIs(page,/لم يتم اختيار طريقة الدفع/);
    await page.selectOption(CL+' [data-f="pay_method"]','credit');await page.fill(CL+' [data-f="extra_discount"]','150');await page.keyboard.press('F10');
    await msgIs(page,/لا يمكن ادخال نسبة اكبر من 100%/);
    await page.fill(CL+' [data-f="extra_discount"]','1.5');
    await page.selectOption(CL+' [data-f="pricing_type"]','3');await page.selectOption(CL+' [data-f="sales_rep_id"]','2');await page.selectOption(CL+' [data-f="dist_rep_id"]','1');
    await page.fill(CL+' [data-f="credit_limit"]','2000');await page.fill(CL+' [data-f="line_discount"]','5');await page.fill(CL+' [data-f="fixed_fee"]','2');
    await page.check(CL+' [data-tax]');await page.check(CL+' [data-plast]');
    await page.fill(CL+' [data-f="address"]','عنوان جديد');await page.fill(CL+' [data-f="city"]','مدينة تانية');await page.fill(CL+' [data-f="area"]','منطقة تانية');
    await page.fill(CL+' .cd-phonein','01006660006');await page.keyboard.press('F2');
    await page.waitForTimeout(400);assert.match(await page.textContent(CL+' .cd-phones'),/01006660006/,'الرقم الجديد ظاهر في القايمة');
    if(shots)await page.screenshot({path:path.join(shots,'agza-wholesale-card-1366.png')});
    await page.keyboard.press('F10');await page.waitForSelector(CL,{state:'detached'});
    let sv=db.saved.at(-1);
    assert.deepEqual(sv,{id:null,wholesale:true,name:'عميل جملة جديد',phones:['01006660006'],address:'عنوان جديد',city:'مدينة تانية',area:'منطقة تانية',credit_limit:2000,
      pay_method:'credit',sales_rep_id:2,dist_rep_id:1,pricing_type:3,line_discount:5,extra_discount:1.5,extra_charge:0,fixed_fee:2,tax_enabled:true,prefer_last_price:true});
    await namesAre(page,['عميل جملة أول','عميل جملة تاني','عميل جملة جديد']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-wholesale-list-1366.png')});
    await ctx.close();

    // 3) الصيدلي على الموبايل (412): الكارت بيجيب البيانات، ونوع التسعير والخصومات والضريبة مقفولين ومبعوتين زي ما هما
    const ctx3=await newCtx(412,860),p3=await ctx3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'saydaly','test-pass-2');
    await openScreen(p3);await namesAre(p3,['عميل جملة أول','عميل جملة تاني','عميل جملة جديد']);
    await fits(p3,'قايمة الجملة');
    await p3.click('#cdRows tr:has-text("عميل جملة أول")');await p3.click('[data-act="edit"]');await p3.waitForSelector(CL);
    assert.deepEqual(await p3.$$eval(CL+' [data-f]',x=>x.map(e=>e.value)),['عميل جملة أول','عنوان أول','مدينة أولى','منطقة أولى','2','credit','1','','5000.00','4.5','2','0','3.00']);
    assert.match(await p3.textContent(CL+' .cd-phones'),/01001610001/,'التليفون في الكارت (مايتمسحش)');
    for(const k of ['pricing_type','line_discount','extra_discount','extra_charge','fixed_fee'])assert.equal(await p3.isDisabled(CL+` [data-f="${k}"]`),true,k+' للمالك والمدير');
    assert.equal(await p3.isDisabled(CL+' [data-tax]'),true);assert.equal(await p3.isChecked(CL+' [data-tax]'),true);
    await fits(p3,'كارت الجملة');if(shots)await p3.screenshot({path:path.join(shots,'agza-wholesale-card-412.png')});
    await p3.selectOption(CL+' [data-f="sales_rep_id"]','');await p3.fill(CL+' [data-f="city"]','مدينة جديدة');await p3.keyboard.press('F10');await p3.waitForSelector(CL,{state:'detached'});
    sv=db.saved.at(-1);
    assert.deepEqual([sv.id,sv.sales_rep_id,sv.city,sv.pricing_type,sv.line_discount,sv.extra_discount,sv.fixed_fee,sv.tax_enabled],[61,null,'مدينة جديدة',2,4.5,2,3,true],'المقفول اتبعت زي ما هو');
    await ctx3.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html wholesale customer cards: list with pricing type · area · city, «بيانات عميل» fields like PharmaFly (pricing type, payment method, reps from employees, discounts, tax, prefer last price), duplicate name + missing payment method + bad percent refused, pharmacist locked money fields, 412');
  }catch(e){if(books)console.error('missing fake routes:',books.db.miss.join(', '));throw e}
  finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
