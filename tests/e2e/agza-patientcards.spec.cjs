// «أجزا» (2026-12-12): «كروت العملاء ← عملاء المستشفى» زي فارما فلاي «بيانات عميل مستشفى» (PatientData): اللقب، الإسم، سنة الميلاد، الجنسية،
// العنوان، المدينة، والاسم المكرر مرفوض («يوجد عميل مسجل بنفس الأسم من قبل يجب ادخال اسم اخر»). لمستنا: السن جنب الاسم وجنب سنة الميلاد،
// اللقب والجنسية والمدينة بيكمّلوا من اللي اتكتب قبل كده، و«تمكين العميل من الشراء نقدا»، وكارت بباركود. الدفتر (/rest/v1) مزيّف بأسماء مصنوعة.
// AGZA_SHOTS=<فولدر> = صور.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={customers:[
      {id:41,legacy_id:'4101',name:'مريض أول',phone:'201001410001',other_phones:[],active:true,title:'أستاذ',birth_year:1985,nationality:'جنسية أولى',city:'مدينة أولى',address:'عنوان أول',is_cash:true},
      {id:42,legacy_id:null,name:'مريضة تانية',phone:null,other_phones:[],active:true,title:null,birth_year:null,nationality:'جنسية تانية',city:null,address:null,is_cash:false}],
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
      assert.equal(sp.get('is_patient'),'eq.true','القايمة عملاء المستشفى بس');
      assert.match(sp.get('select'),/title,birth_year,nationality,city/,'القايمة بتجيب السن والجنسية');
      return json(200,db.customers.map(c=>({id:c.id,legacy_id:c.legacy_id,name:c.name,phone:c.phone,other_phones:c.other_phones,active:c.active,
        title:c.title,birth_year:c.birth_year,nationality:c.nationality,city:c.city})));
    }
    if(p==='/rpc/customer_card'){const c=cust(body.p_id);return json(200,{id:c.id,code:c.legacy_id||String(c.id),name:c.name,phones:[c.phone].concat(c.other_phones).filter(Boolean).map(x=>'0'+x.slice(2)),
      address:c.address,city:c.city,title:c.title,birth_year:c.birth_year,nationality:c.nationality,discount_pct:0,is_patient:true,is_cash:c.is_cash,is_credit:false,active:true,balance:0})}
    if(p==='/rpc/save_customer'){const x=body.p;db.saved.push(x);let c=x.id?cust(x.id):null;
      if(!c){c={id:50+db.saved.length,legacy_id:null,active:true,other_phones:[]};db.customers.push(c)}
      Object.assign(c,{name:x.name,phone:x.phones[0]?'20'+x.phones[0].slice(1):null,title:x.title||null,birth_year:x.birth_year?Number(x.birth_year):null,
        nationality:x.nationality||null,city:x.city||null,address:x.address||null,is_cash:x.cash_ok});
      return json(200,{id:c.id,name:x.name,warn:null})}
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة'});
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
    // «مبيعات ← كروت العملاء ← عملاء المستشفى»
    const openScreen=async(page)=>{await page.evaluate(()=>{const it=[...document.querySelectorAll('.ag-item')].find(x=>/^عملاء المستشفى/.test(x.textContent.trim()));
      it.closest('.ag-menu').querySelector('.ag-menu-btn').click();it.click()});await page.waitForSelector('#cdRows tr')};
    const CL='.cd-layer[data-layer="card"]';
    const namesAre=(page,list)=>page.waitForFunction(n=>JSON.stringify([...document.querySelectorAll('#cdRows tr td span')].map(s=>s.textContent))===JSON.stringify(n),list);
    const msgIs=(page,re)=>page.waitForFunction(r=>new RegExp(r).test(document.querySelector('.cd-cardmsg').textContent),re.source);
    const fits=async(page,what)=>{const w=await page.evaluate(()=>{const el=[...document.querySelectorAll('.cd-layer,.sa-shade')].pop()||document.documentElement;
      return Math.max(document.documentElement.scrollWidth-window.innerWidth,el===document.documentElement?0:el.scrollWidth-el.clientWidth)});assert.ok(w<=1,'مفيش سكرول بالعرض في '+what+': '+w)};

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');

    // 1) القايمة: اللقب والسن والجنسية والمدينة تحت الاسم، و«طباعة كارت» و«متابعة المبيعات»
    await openScreen(page);
    assert.equal(await page.textContent('.ag-win-bar b'),'كروت عملاء المستشفى');
    await namesAre(page,['مريض أول','مريضة تانية']);
    assert.equal(await page.textContent('#cdRows tr:first-child .cd-where'),'أستاذ · السن 41 · جنسية أولى · مدينة أولى');
    assert.equal(await page.textContent('#cdRows tr:nth-child(2) .cd-where'),'جنسية تانية');
    assert.deepEqual(await page.$$eval('.cd-side [data-act]',b=>b.map(x=>x.getAttribute('data-act'))),['new','edit','del','cprint','csales','exit']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-patient-list-1366.png')});

    // 2) «اضافة»: خانات فارما فلاي بالترتيب، والجنسية بتكمّل من اللي اتكتب، والاسم المكرر والسنة الغلط مرفوضين
    await page.click('[data-act="new"]');await page.waitForSelector(CL);
    assert.equal(await page.textContent(CL+' .it-cardbar b'),'بيانات عميل مستشفى');
    assert.deepEqual(await page.$$eval(CL+' [data-f]',x=>x.map(e=>e.getAttribute('data-f'))),['title','name','birth_year','nationality','address','city']);
    assert.deepEqual(await page.$$eval('#cdPatNat option',o=>o.map(x=>x.value)),['جنسية أولى','جنسية تانية']);
    assert.equal(await page.getAttribute(CL+' [data-f="nationality"]','list'),'cdPatNat');
    assert.equal(await page.isChecked(CL+' [data-cashok]'),true,'«تمكين العميل من الشراء نقدا» متعلّمة من الأول');
    await page.fill(CL+' [data-f="name"]',' مريض اول ');await page.keyboard.press('F10');
    await msgIs(page,/يوجد عميل مسجل بنفس الأسم من قبل يجب ادخال اسم اخر/);
    await page.fill(CL+' [data-f="name"]','مريض جديد');await page.fill(CL+' [data-f="birth_year"]','1850');await page.keyboard.press('F10');
    await msgIs(page,/سنة الميلاد مش مظبوطة/);
    await page.fill(CL+' [data-f="birth_year"]','1990');
    assert.equal(await page.textContent(CL+' [data-age]'),'(السن 36)');
    await page.fill(CL+' [data-f="title"]','حاجة');await page.fill(CL+' [data-f="nationality"]','جنسية أولى');
    await page.fill(CL+' [data-f="address"]','عنوان جديد');await page.fill(CL+' [data-f="city"]','مدينة أولى');
    await page.fill(CL+' .cd-phonein','01004440004');await page.keyboard.press('F2');
    if(shots)await page.screenshot({path:path.join(shots,'agza-patient-card-1366.png')});
    await page.keyboard.press('F10');await page.waitForSelector(CL,{state:'detached'});
    let sv=db.saved.at(-1);
    assert.deepEqual(sv,{id:null,patient:true,name:'مريض جديد',phones:['01004440004'],title:'حاجة',birth_year:'1990',nationality:'جنسية أولى',address:'عنوان جديد',city:'مدينة أولى',cash_ok:true});
    await namesAre(page,['مريض أول','مريضة تانية','مريض جديد']);

    // 3) تعديل: الكارت بيجيب البيانات والسن، وشيل «الشراء نقدا»؛ مفيش خصم ولا حد أجل بيتبعتوا
    await page.click('#cdRows tr:has-text("مريض أول")');await page.click('[data-act="edit"]');await page.waitForSelector(CL);
    assert.deepEqual(await page.$$eval(CL+' [data-f]',x=>x.map(e=>e.value)),['أستاذ','مريض أول','1985','جنسية أولى','عنوان أول','مدينة أولى']);
    assert.equal(await page.textContent(CL+' [data-age]'),'(السن 41)');
    assert.match(await page.textContent(CL),/كود الكارت للاسكانر: 990000000041/);
    await page.uncheck(CL+' [data-cashok]');await page.keyboard.press('F10');await page.waitForSelector(CL,{state:'detached'});
    sv=db.saved.at(-1);assert.equal(sv.id,41);assert.equal(sv.cash_ok,false);assert.equal(sv.discount_pct,undefined);assert.equal(sv.credit_limit,undefined);

    // 4) «طباعة كارت للعميل»
    await page.click('#cdRows tr:has-text("مريض أول")');await page.click('[data-act="cprint"]');
    await page.waitForFunction(()=>/كارت «مريض أول» راح للطباعة/.test(document.querySelector('#cdMsg').textContent));
    await ctx.close();

    // 5) الصيدلي على الموبايل (412): يعدّل، والكارت جوه الشاشة
    const ctx3=await newCtx(412,860),p3=await ctx3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'saydaly','test-pass-2');
    await openScreen(p3);await namesAre(p3,['مريض أول','مريضة تانية','مريض جديد']);
    await fits(p3,'قايمة المستشفى');if(shots)await p3.screenshot({path:path.join(shots,'agza-patient-list-412.png')});
    await p3.click('#cdRows tr:has-text("مريضة تانية")');await p3.click('[data-act="edit"]');await p3.waitForSelector(CL);
    await fits(p3,'كارت المريض');if(shots)await p3.screenshot({path:path.join(shots,'agza-patient-card-412.png')});
    await p3.fill(CL+' [data-f="birth_year"]','2001');await p3.keyboard.press('F10');await p3.waitForSelector(CL,{state:'detached'});
    sv=db.saved.at(-1);assert.equal(sv.id,42);assert.equal(sv.birth_year,'2001');assert.equal(sv.patient,true);
    await p3.waitForFunction(()=>/السن 25/.test(document.querySelector('#cdRows tr:nth-child(2) .cd-where').textContent));
    await ctx3.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html hospital patient cards: list with title · age · nationality · city, «بيانات عميل مستشفى» fields like PharmaFly, duplicate name refused, birth year check + age, autocomplete, cash_ok, card print, pharmacist, 412');
  }catch(e){if(books)console.error('missing fake routes:',books.db.miss.join(', '));throw e}
  finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
