// «أجزا» (2026-12-11): «كروت العملاء - توصيل طلبات» و«كروت مندوبين توصيل الطلبات» زي فارما فلاي:
// «بحث عن حساب» بخانتين (جزء من الأسم + رقم التليفون) والعنوان تحت الاسم؛ الكارت «حساب جديد» (اللقب، الإسم، رقم المبنى، إسم الشارع، المنطقة،
// رقم الدور، رقم الشقة، معلومات اخرى، أرقام التليفون، خصم، «تمكين العميل من الشراء نقدا»)؛ كارت المندوب «مندوب توصيل طلبات» (الاسم، وقت بداية
// العمل 09:00، عدد ساعات العمل، ايام العطلات) و«في الخدمة» في القايمة. الدفتر (/rest/v1) مزيّف بأسماء وأرقام مصنوعة. AGZA_SHOTS=<فولدر> = صور.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={customers:[
      {id:21,legacy_id:'2101',name:'عميل توصيل أول',phone:'201001110001',other_phones:[],active:true,title:'أستاذ',building:'12',street:'شارع التجربة',floor:'3',flat:'5',area:'حي أول',address:'جنب المدرسة',discount_pct:5,is_cash:true},
      {id:22,legacy_id:'2102',name:'عميلة توصيل تانية',phone:'201002220002',other_phones:['201002229999'],active:true,title:null,building:null,street:'شارع تاني',floor:null,flat:null,area:null,address:null,discount_pct:0,is_cash:false}],
    emps:[{id:1,no:701,kind:'delivery',name:'مندوب الجمعة',active:true,start_time:'09:00:00',work_hours:8,weekly_off:'جمعة',phone:'01011110000',phones:['01011110000'],joined_on:'2025-01-02',salary:2500},
      {id:2,no:702,kind:'delivery',name:'مندوب السبت',active:true,start_time:'09:00:00',work_hours:8,weekly_off:'السبت',phone:null,phones:[]},
      {id:3,no:703,kind:'delivery',name:'مندوب الليل',active:true,start_time:'20:00:00',work_hours:8,weekly_off:null,phone:null,phones:[]}],
    saved:[],emp:[],miss:[]};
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
      assert.equal(sp.get('is_delivery'),'eq.true');
      assert.match(sp.get('select'),/title,building,street,floor,flat,area/,'قايمة التوصيل بتجيب العنوان');
      return json(200,db.customers.map(c=>({id:c.id,legacy_id:c.legacy_id,name:c.name,phone:c.phone,other_phones:c.other_phones,active:c.active,
        title:c.title,building:c.building,street:c.street,floor:c.floor,flat:c.flat,area:c.area})));
    }
    if(p==='/rpc/customer_card'){const c=cust(body.p_id);return json(200,{id:c.id,code:c.legacy_id,name:c.name,phones:[c.phone].concat(c.other_phones).filter(Boolean).map(x=>'0'+x.slice(2)),
      area:c.area,address:c.address,terms:'شروط قديمة',credit_limit:500,max_ticket:0,discount_pct:c.discount_pct,is_credit:false,is_delivery:true,is_cash:c.is_cash,active:true,balance:0,
      title:c.title,building:c.building,street:c.street,floor:c.floor,flat:c.flat})}
    if(p==='/rpc/save_customer'){const x=body.p;db.saved.push(x);let c=x.id?cust(x.id):null;
      if(!c){c={id:30+db.saved.length,legacy_id:null,active:true,other_phones:[]};db.customers.push(c)}
      Object.assign(c,{name:x.name,phone:x.phones[0]?'20'+x.phones[0].slice(1):null,title:x.title||null,building:x.building||null,street:x.street||null,floor:x.floor||null,flat:x.flat||null,
        area:x.area||null,address:x.address||null,is_cash:x.cash_ok});
      return json(200,{id:c.id,name:x.name,warn:null})}
    if(p==='/rpc/emp_list')return json(200,{jobs:[],rows:db.emps.filter(e=>e.kind===body.p_kind)});
    if(p==='/rpc/emp_save'){const b=body.p;db.emp.push(b);let id=b.id;
      if(id==null){id=db.emps.length+1;db.emps.push({id,no:700+id,kind:b.kind,active:true})}
      Object.assign(db.emps.find(e=>e.id===id),{name:b.name,start_time:b.start_time?b.start_time+':00':null,work_hours:b.work_hours===''?null:Number(b.work_hours),weekly_off:b.weekly_off||null,phones:b.phones,phone:b.phones[0]||null});
      return json(200,{id,list:{jobs:[],rows:db.emps.filter(e=>e.kind===b.kind)}})}
    db.miss.push(req.method()+' '+p);
    if(p==='/rpc/hd_customers_report'){return json(200,[{name:'عميل توصيل أول',street:'شارع النيل',area:'المركز',active:true,address:null,phones:['01000000001'],sales_n:2,total:150.5}])}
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
    // الجمعة 11 ديسمبر 2026 الساعة 12 الضهر (بتوقيت القاهرة): مندوب الجمعة عطلته، ومندوب السبت في الخدمة، ومندوب الليل لسه
    const newCtx=async(w=1366,h=768)=>{const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo'});
      await c.clock.setFixedTime(new Date('2026-12-11T12:00:00+02:00'));
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,pw)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',pw);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const CL='.cd-layer[data-layer="card"]';
    const names=page=>page.$$eval('#cdRows tr td span',s=>s.map(x=>x.textContent));
    const namesAre=(page,list)=>page.waitForFunction(n=>JSON.stringify([...document.querySelectorAll('#cdRows tr td span')].map(s=>s.textContent))===JSON.stringify(n),list);
    const fits=async(page,what)=>{const w=await page.evaluate(()=>{const el=[...document.querySelectorAll('.cd-layer,.sa-shade')].pop()||document.documentElement;
      return Math.max(document.documentElement.scrollWidth-window.innerWidth,el===document.documentElement?0:el.scrollWidth-el.clientWidth)});assert.ok(w<=1,'مفيش سكرول بالعرض في '+what+': '+w)};

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');

    // 1) Ctrl+H: «بحث عن حساب» بخانتين، والعنوان تحت الاسم
    await page.keyboard.press('Control+KeyH');
    await namesAre(page,['عميل توصيل أول','عميلة توصيل تانية']);
    assert.match(await page.textContent('.cd-hdfind'),/جزء من الأسم[\s\S]*رقم التليفون/);
    assert.equal(await page.textContent('#cdRows tr:first-child .cd-where'),'12 شارع التجربة · الدور 3 · شقة 5 · حي أول');
    // «تقرير عملاء التوصيل»
    await page.click('[data-act="hdreport"]');await page.waitForSelector('.cd-layer[data-layer="hdrep"] tbody tr');
    assert.deepEqual(await page.$$eval('.cd-layer[data-layer="hdrep"] tbody td',c=>c.map(x=>x.textContent)),['عميل توصيل أول','شارع النيل','المركز','2','150.50','','01000000001']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-hd-report-1366.png')});
    await page.click('.cd-layer[data-layer="hdrep"] .it-bottom [data-x]');await page.waitForSelector('.cd-layer[data-layer="hdrep"]',{state:'detached'});
    await page.fill('#cdTel','0222');await namesAre(page,['عميلة توصيل تانية']);
    await page.fill('#cdTel','01002229999');await namesAre(page,['عميلة توصيل تانية']);   // الرقم التاني بتاعها
    await page.fill('#cdTel','');await page.fill('#cdQ','أول');await namesAre(page,['عميل توصيل أول']);
    await page.fill('#cdQ','توصيل');await page.fill('#cdTel','0111');await namesAre(page,['عميل توصيل أول']);
    await page.fill('#cdQ','');await page.fill('#cdTel','');await namesAre(page,['عميل توصيل أول','عميلة توصيل تانية']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-hd-list-1366.png')});

    // 2) «حساب جديد»: خانات فارما فلاي بالترتيب، و«تمكين العميل من الشراء نقدا» متعلّمة من الأول
    await page.click('[data-act="new"]');await page.waitForSelector(CL);
    assert.equal(await page.textContent(CL+' .it-cardbar b'),'حساب جديد');
    assert.deepEqual(await page.$$eval(CL+' [data-f]',x=>x.map(e=>e.getAttribute('data-f'))),['title','name','building','street','area','floor','flat','address','discount_pct']);
    assert.equal(await page.$(CL+' [data-f="credit_limit"]'),null,'مفيش حد أجل في كارت التوصيل');
    assert.equal(await page.isChecked(CL+' [data-cashok]'),true);
    await page.fill(CL+' [data-f="title"]','دكتور');await page.fill(CL+' [data-f="name"]','عميل توصيل جديد');
    await page.fill(CL+' [data-f="building"]','7');await page.fill(CL+' [data-f="street"]','شارع جديد');await page.fill(CL+' [data-f="area"]','حي تالت');
    await page.fill(CL+' [data-f="floor"]','2');await page.fill(CL+' [data-f="flat"]','4');await page.fill(CL+' [data-f="address"]','البوابة التانية');
    await page.fill(CL+' .cd-phonein','01003330003');await page.keyboard.press('F2');
    await page.fill(CL+' [data-f="discount_pct"]','150');await page.keyboard.press('F10');
    await page.waitForFunction(()=>/لا يمكن ادخال نسبة خصم اكبر من 100%/.test(document.querySelector('.cd-cardmsg').textContent));
    await page.fill(CL+' [data-f="discount_pct"]','3');
    if(shots)await page.screenshot({path:path.join(shots,'agza-hd-card-1366.png')});
    await page.keyboard.press('F10');await page.waitForSelector(CL,{state:'detached'});
    let sv=db.saved.at(-1);
    assert.deepEqual(sv,{id:null,delivery:true,name:'عميل توصيل جديد',phones:['01003330003'],title:'دكتور',building:'7',street:'شارع جديد',area:'حي تالت',floor:'2',flat:'4',
      address:'البوابة التانية',cash_ok:true,discount_pct:3});
    await namesAre(page,['عميل توصيل أول','عميلة توصيل تانية','عميل توصيل جديد']);

    // 3) تعديل: الكارت بيجيب العنوان، وشيل «تمكين العميل من الشراء نقدا»
    await page.click('#cdRows tr:has-text("عميل توصيل أول")');await page.click('[data-act="edit"]');await page.waitForSelector(CL);
    assert.equal(await page.textContent(CL+' .it-cardbar b'),'بيانات عميل توصيل');
    assert.deepEqual(await page.$$eval(CL+' [data-f]',x=>x.map(e=>e.value)),['أستاذ','عميل توصيل أول','12','شارع التجربة','حي أول','3','5','جنب المدرسة','5']);
    assert.equal(await page.isChecked(CL+' [data-cashok]'),true);
    await page.uncheck(CL+' [data-cashok]');await page.keyboard.press('F10');await page.waitForSelector(CL,{state:'detached'});
    sv=db.saved.at(-1);assert.equal(sv.id,21);assert.equal(sv.cash_ok,false);assert.equal(sv.terms,undefined,'شروط التعاقد مش مبعوتة');
    await ctx.close();

    // 4) المندوبين: «كروت مندوبين توصيل الطلبات»، و«في الخدمة» دلوقتي
    const ctx2=await newCtx(),pg=await ctx2.newPage();pg.on('pageerror',e=>errs.push(e.message));
    await login(pg,'taher','test-pass-1');
    await pg.evaluate(()=>{document.querySelector('.ag-menu[data-menu="0"] .ag-menu-btn').click();document.querySelector('.ag-item[data-path="0.2.2"]').click()});
    await pg.waitForSelector('.fl-list tbody tr[data-k]');
    assert.equal(await pg.textContent('.ag-win-bar b'),'كروت مندوبين توصيل الطلبات');
    const duty=await pg.$$eval('.fl-list tbody tr',t=>t.map(r=>r.querySelector('span').textContent+(r.querySelector('.fl-duty')?' ✓':'')));
    assert.deepEqual(duty,['مندوب الجمعة','مندوب السبت ✓','مندوب الليل'],'الجمعة 12 الضهر: مندوب السبت بس في الخدمة');
    assert.match(await pg.textContent('.fl-list tbody tr:first-child small'),/من 09:00 · 8 ساعات · عطلة: الجمعة · 01011110000/);
    // كارت جديد: «مندوب توصيل طلبات» و09:00 من الأول
    await pg.click('[data-act="add"]');await pg.waitForSelector('.sa-pop');
    assert.equal(await pg.textContent('.sa-pop .sa-popbar b'),'مندوب توصيل طلبات');
    assert.match(await pg.textContent('.sa-pop'),/اسم مندوب توصيل الطلبات[\s\S]*وقت بداية العمل[\s\S]*عدد ساعات العمل[\s\S]*ايام العطلات/);
    assert.equal(await pg.inputValue('.sa-pop [data-f="start_time"]'),'09:00');
    assert.deepEqual(await pg.$$eval('.fl-days tbody td:last-child',t=>t.map(x=>x.textContent)),['السبت','الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة']);
    await pg.fill('.sa-pop [data-f="name"]','مندوب جديد');await pg.fill('.sa-pop [data-f="work_hours"]','30');
    await pg.check('.fl-days [data-day="6"]');await pg.check('.fl-days [data-day="0"]');
    await pg.fill('.sa-pop [data-tel]','01044440004');await pg.keyboard.press('Enter');
    await pg.keyboard.press('F10');await pg.waitForFunction(()=>/ساعات العمل من 0 لـ 24/.test(document.querySelector('.sa-pop .sa-err').textContent));
    await pg.fill('.sa-pop [data-f="work_hours"]','8');
    if(shots)await pg.screenshot({path:path.join(shots,'agza-hd-boy-1366.png')});
    await pg.keyboard.press('F10');await pg.waitForSelector('.sa-pop',{state:'detached'});
    let b=db.emp.at(-1);
    assert.deepEqual([b.kind,b.id,b.name,b.start_time,b.work_hours,b.weekly_off,b.phones],['delivery',null,'مندوب جديد','09:00','8','سبت،جمعة',['01044440004']]);
    // تعديل مندوب جاي من فارما فلاي: الخانات اللي مش في كارته بتتبعت زي ما هي
    await pg.click('.fl-list tbody tr:has-text("مندوب الجمعة")');await pg.click('[data-act="edit"]');await pg.waitForSelector('.sa-pop');
    assert.equal(await pg.isChecked('.fl-days [data-day="6"]'),true,'«جمعة» اتقرت');
    await pg.uncheck('.fl-days [data-day="6"]');await pg.check('.fl-days [data-day="1"]');
    await pg.keyboard.press('F10');await pg.waitForSelector('.sa-pop',{state:'detached'});
    b=db.emp.at(-1);
    assert.deepEqual([b.id,b.weekly_off,b.joined_on,b.salary,b.start_time],[1,'أحد','2025-01-02',2500,'09:00']);
    await ctx2.close();

    // 5) الصيدلي على الموبايل (412): الخصم مقفول، والكروت جوه الشاشة
    const ctx3=await newCtx(412,860),p3=await ctx3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'saydaly','test-pass-2');
    await p3.keyboard.press('Control+KeyH');await namesAre(p3,['عميل توصيل أول','عميلة توصيل تانية','عميل توصيل جديد']);
    await fits(p3,'قايمة التوصيل');if(shots)await p3.screenshot({path:path.join(shots,'agza-hd-list-412.png')});
    await p3.click('#cdRows tr:has-text("عميلة توصيل تانية")');await p3.click('[data-act="edit"]');await p3.waitForSelector(CL);
    assert.equal(await p3.isDisabled(CL+' [data-f="discount_pct"]'),true,'الخصم للمالك والمدير');
    await fits(p3,'كارت التوصيل');if(shots)await p3.screenshot({path:path.join(shots,'agza-hd-card-412.png')});
    await p3.fill(CL+' [data-f="floor"]','6');await p3.keyboard.press('F10');
    // لو أجزاء العنوان ناقصة بيتسأل قبل الحفظ (ومن غير سؤال لو «العنوان» مكتوب)
    if(await p3.$(CL+' .cd-cask [data-yes]'))await p3.keyboard.press('Enter');
    await p3.waitForSelector(CL,{state:'detached'});
    sv=db.saved.at(-1);assert.equal(sv.floor,'6');assert.equal(sv.discount_pct,undefined,'الصيدلي مابيبعتش الخصم');assert.equal(sv.cash_ok,false);
    await ctx3.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html delivery cards: «بحث عن حساب» (name part + phone), address under the name, «حساب جديد» fields like PharmaFly, «تمكين العميل من الشراء نقدا», delivery boy card (09:00, hours, days off) + «في الخدمة», pharmacist, 412');
  }catch(e){if(books)console.error('missing fake routes:',books.db.miss.join(', '));throw e}
  finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
