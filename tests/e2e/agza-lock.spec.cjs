// «أجزا» (2026-12-30): كود التفعيل وشاشة الصيانة و«نسيت كلمة السر؟» في نسخة التسطيب (AGZA_EDITION.product). الدفتر مزيّف في الذاكرة بأسماء مصنوعة.
// بيجرب: الشريط الأصفر، شاشة الكود (المربع والرسالة والرد الغلط والصح والأرقام العربي)، القفل قبل الدخول وفي نص الشغل (الفاتورة المفتوحة ماتتقطعش)،
// مفيش مفتاح بيشتغل من ورا، شاشة الصيانة بالكيبورد وكل طلب من بابها بس، الدخول بيوزر عادي والرجوع، أول كلمة سر للمالك، والنسخة التانية (من غير قفل) زي ما هي.
// AGZA_SHOTS=<فولدر> = صور. MD_MODE و-r agza-modern-hook.cjs = «عصري»
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(u.pathname==='/agza/edition.js'&&/product/.test(q.headers.cookie||'')){r.writeHead(200,{'content-type':'application/javascript'});return r.end("window.AGZA_EDITION = { product: true, version: '1.2.3', wa: '201000000012' };")}
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
const CODE='7K3QM2XR9TBW4HNC8VDJ5ZPA6EFG1S0YK4M7Q2XT',PWCODE='PW3QM2XR9TBW4HNC8VDJ5ZPA6EFG1S0YK4M7Q2X9';

function fakeBooks(){
  const db={calls:[],lic:{on:false},login:{}};
  const users={mona:['pass-1','tok-owner','owner','مالك التجربة'],karim:['pass-2','tok-maint','maint','كريم الصيانة'],sara:['pass-3','tok-cash','cashier','سارة']};
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    const who=Object.values(users).find(x=>auth==='Bearer '+x[1]);
    db.calls.push([p,body,who&&who[2]]);
    if(p==='/rpc/lic_status')return json(200,db.lic);
    if(p==='/rpc/lic_activate'){if(String(body.p_code).replace(/\D/g,'')!=='5038891174')return json(400,{message:'الكود مش صح: راجعه مع الرسالة'});db.lic={on:true,device:'7K3QM',edition:'standalone',ready:true,cloud:false,pharmacy:db.lic.pharmacy,locked:false,hard:false};return json(200,db.lic)}
    if(p==='/rpc/lic_password_ask')return json(200,{code:PWCODE,at:'2026-12-30T12:00:00+02:00',pharmacy:'صيدلية التجربة',phone:'01000000123',device:'7K3QM',has:body.p_who==='owner'||!db.noMaint});
    if(p==='/rpc/lic_password_set'){if(body.p_code.replace(/\D/g,'')!=='5038891174')return json(400,{message:'الكود مش صح: راجعه مع الرسالة'});return json(200,{ok:true,username:body.p_who==='owner'?'mona':(body.p_username||'karim')})}
    if(p==='/rpc/login'){if(db.lic.hard)return json(423,{message:'أجزا محتاج كود تفعيل'});const x=users[body.username];if(!x||x[0]!==body.password)return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});return json(200,{token:x[1],name:x[3],role:x[2],menus:null,perms:{},log_id:5,must_change:x[2]==='owner'&&!!db.first})}
    if(!who)return json(401,{message:'JWT'});
    if(db.lic.hard)return json(423,{code:'PT423',message:'أجزا محتاج كود تفعيل'});
    if(p==='/rpc/log_out')return json(200,true);
    if(who[2]==='maint'){
      if(p==='/rpc/maint_users')return json(200,[{id:'u3',no:3,name:'سارة',username:'sara',role:'cashier'},{id:'u4',no:4,name:'هاني',username:'hany',role:'pharmacist'}]);
      if(p==='/rpc/maint_enter')return json(200,{token:'tok-cash',username:'sara',name:'سارة',role:'cashier',menus:['sales','returns','items'],perms:{},log_id:9,by:'كريم الصيانة'});
      if(p==='/rpc/maint_log_list')return json(200,[{at:'2026-12-30T12:05:00+02:00',who:'كريم الصيانة',what:'نسخة احتياطية'},{at:'2026-12-30T12:00:00+02:00',who:'كريم الصيانة',what:'دخول'}]);
      if(p==='/rpc/maint_tool'){
        if(body.p_name==='check')return json(200,[{name:'رصيد الأصناف = مجموع الحركات',ok:true},{name:'حسابات العملاء',ok:true},{name:'ترقيم الفواتير',ok:false}]);
        if(body.p_name==='settings_get')return json(200,{pharmacy_name:'صيدلية التجربة',backup_dirs:['D:\\AgzaBackups'],backup_every_hours:0,backup_keep:8,can_edit:false,backup_last:null,backup_pending:null});
        if(body.p_name==='restore_info')return json(200,{files:[{file:'Agza_2026-12-29_1000.dump',at:'2026-12-29T10:00:00+02:00',mb:1.5,dirs:'D:\\AgzaBackups'}],pending:null,last:null});
        if(body.p_name==='admin_refresh_stats')return json(200,true);
        return json(200,{});
      }
      return json(403,{message:'يوزر الصيانة مابيشوفش الشاشة دي'});
    }
    if(p==='/rpc/change_password')return json(200,{token:'tok-owner'});
    if(p==='/rpc/owner_phone'){if(who[2]!=='owner')return json(403,{message:'المالك بس'});const n=body&&body.p_phone;if(n!==undefined){if(!/^01\d{9}$/.test(n))return json(400,{message:'رقم الموبايل 11 رقم ويبدأ بـ 01'});db.phone=n}return json(200,db.phone||'01000000123')}
    if(p==='/rpc/maint_log_list')return json(200,[{at:'2026-12-30T12:00:00+02:00',who:'كريم الصيانة',what:'دخول'}]);
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية التجربة'}]);
    if(p==='/rpc/my_access')return json(200,{name:who[3],role:who[2],menus:null,perms:{}});
    if(p==='/rpc/fix_negative_batches')return json(200,{negative:0,fixed:0,nos:[]});
    if(p==='/rpc/settings_get')return json(200,{pharmacy_name:'صيدلية التجربة',backup_dirs:['D:\\AgzaBackups'],backup_every_hours:0,backup_keep:8,can_edit:who[2]==='owner',backup_last:null,backup_pending:null});
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}
const trial=(days,more)=>({on:true,device:'7K3QM',edition:'trial',ready:true,cloud:false,cloud_days:0,pharmacy:'صيدلية التجربة',phone:'01000000123',locked:false,hard:false,
  ask:Object.assign({code:CODE,until:'2027-01-06T05:00:00+02:00',days,reasons:[{kind:'trial',until:'2027-01-06T05:00:00+02:00',at:'2026-12-27T10:00:00+02:00'}],who:null,what:null},more)});
const maintAsk=()=>trial(5,{reasons:[{kind:'maint',until:'2027-01-04T05:00:00+02:00',at:'2026-12-30T12:00:00+02:00',who:'كريم الصيانة'}],who:'كريم الصيانة',what:'دخول، نسخة احتياطية'});

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`,browser=await chromium.launch(launchOpts()),errs=[],shots=process.env.AGZA_SHOTS||'';
  try{
    const open=async(o)=>{o=o||{};const books=fakeBooks(),db=books.db;if(o.lic)db.lic=o.lic;
      const ctx=await browser.newContext({viewport:{width:o.w||1366,height:o.h||768},timezoneId:'Africa/Cairo'});
      if(!o.plain)await ctx.addCookies([{name:'product',value:'1',url:base}]);
      await ctx.route(/^https?:\/\//,r=>{const u=new URL(r.request().url());if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(r);
        if(u.pathname.startsWith('/drawer/'))return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(u.pathname.endsWith('ports')?{ok:true,printers:['Receipt 80']}:{ok:true})});
        if(u.hostname==='127.0.0.1')return r.continue();return r.abort()});
      const page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errs.push(e.message));await page.addInitScript(()=>{window.print=()=>{};window.__open=[]});
      const shot=async n=>{if(shots)await page.screenshot({path:path.join(shots,n+'.png')})};
      const go=async()=>{await page.goto(base+'agza.html')};
      const login=async(u,p)=>{await page.waitForSelector('#login:not(.hidden)');await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.press('#loginPass','Enter')};
      return {page,db,ctx,shot,go,login,text:s=>page.textContent(s),names:()=>db.calls.map(c=>c[0])}};
    // كل جزء ليه صفحته ودفتره، واتنين بيجروا مع بعض. LOCK_ONLY=5 = جزء واحد
    const parts=[],part=(n,fn)=>{if(!process.env.LOCK_ONLY||process.env.LOCK_ONLY.split(',').includes(String(n)))parts.push([n,fn])};
    const until=(page,fn,arg)=>page.waitForFunction(fn,arg,{timeout:15000});

    // 1. التجربة: شريط فوق، والكود بيتطلب بدري لو حابب
    part(1,async()=>{
      const t=await open({lic:trial(7)}),{page,db}=t;await t.go();
      assert.equal(await page.isVisible('#loginForgot'),true);await t.shot('login');
      await t.login('mona','pass-1');await page.waitForSelector('#lkBar');
      assert.match(await t.text('#lkBar'),/نسخة تجربة: فاضل 7 أيام\. بعدها أجزا مش هيفتح غير بكود التفعيل\./);
      assert.equal(await page.$('.lk'),null,'7 أيام: الشاشة مابتقاطعش');await page.waitForTimeout(300);await t.shot('trial');
      const over=()=>page.evaluate(()=>{const b=document.getElementById('lkBar').getBoundingClientRect(),d=document.querySelector('.ag-desk').getBoundingClientRect();return {bar:b.width>400&&b.height>=30&&b.top>=0,under:b.bottom<=d.top+1,desk:d.height>450&&d.bottom<=innerHeight+1,wide:document.documentElement.scrollWidth<=innerWidth}});
      const fine={bar:true,under:true,desk:true,wide:true};assert.deepEqual(await over(),fine,'الشريط بياخد مكانه من غير ما يغطي الشاشة ولا يزقها');
      await page.keyboard.press('Control+s');await page.waitForSelector('.ag-win[data-kind="sales"]');await page.waitForTimeout(500);await t.shot('trial-sale');assert.deepEqual(await over(),fine);
      const low=await page.evaluate(()=>[...document.querySelectorAll('.ag-win[data-kind="sales"] button')].filter(x=>x.offsetParent).map(x=>[x.textContent.trim().slice(0,30),x.getBoundingClientRect().bottom]).filter(x=>x[1]>innerHeight+1).map(x=>x[0]));assert.deepEqual(low,[],'زراير شاشة البيع كلها باينة والشريط موجود');
      await page.reload();await page.waitForSelector('#lkBar');
      await page.click('#lkBar button');await page.waitForSelector('.lk[data-kind="ask"]');await t.shot('code');
      assert.equal((await page.$$eval('.lk-code div',d=>d.map(x=>x.textContent))).join('|'),'7K3Q-M2XR|9TBW-4HNC|8VDJ-5ZPA|6EFG-1S0Y|K4M7-Q2XT');
      assert.equal(await page.$eval('.lk-sq svg',s=>s.viewBox.baseVal.width>40),true);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'lkReply');
      // المفاتيح مابتعدّيش للي ورا: F9 وCtrl+S وAlt+N
      for(const k of ['F9','Control+s','Alt+n','Shift+F9'])await page.keyboard.press(k);
      assert.equal(await page.$('.ag-win'),null,'مفيش شاشة اتفتحت من ورا الكود');
      // Tab وShift+Tab بيلفّوا جوه الشاشة بس، ومن غير غلطة
      const inside=()=>page.evaluate(()=>{const e=document.activeElement;return document.querySelector('.lk').contains(e)?e.id||e.textContent:'برّه'}),seen=[];
      for(const k of ['Tab','Tab','Tab','Tab','Tab','Shift+Tab','Shift+Tab']){await page.keyboard.press(k);seen.push(await inside())}
      assert.deepEqual(seen,['فعّل أجزا','بعدين، كمّل شغل','انسخ الرسالة','lkReply','فعّل أجزا','lkReply','انسخ الرسالة']);await page.focus('#lkReply');
      await page.keyboard.type('123');await page.keyboard.press('Enter');assert.equal(await t.text('.lk-err'),'كود الرد 10 أرقام');
      await page.fill('#lkReply','');await page.keyboard.type('1111111111');assert.equal(await page.inputValue('#lkReply'),'11111 11111');
      await page.keyboard.press('Enter');await until(page,()=>/الكود مش صح/.test(document.querySelector('.lk-err').textContent));
      await page.keyboard.type('٥٠٣٨٨٩١١٧٤');assert.equal(await page.inputValue('#lkReply'),'50388 91174','أرقام عربي');
      await page.keyboard.press('Enter');await page.waitForSelector('.lk[data-kind="done"]');await t.shot('done');
      assert.match(await t.text('.lk-card'),/أجزا اتفعّل.*مفتوح على طول على الجهاز ده/s);
      await page.keyboard.press('Enter');await until(page,()=>!document.querySelector('.lk'));
      assert.equal(await page.$('#lkBar'),null);assert.equal(db.lic.ask,undefined);
      await page.keyboard.press('Control+s');await page.waitForSelector('.ag-win[data-kind="sales"]');await t.ctx.close();
    });
    // الرسالة: السطور اللي السيرفر بيقراها، كاملة ومختصرة
    part(2,async()=>{
      const t=await open({lic:maintAsk()}),{page}=t;await t.go();await t.login('mona','pass-1');
      await page.waitForSelector('.lk[data-kind="ask"]');   // صيانة: بتظهر لوحدها أول ما يدخل
      assert.match(await t.text('.lk-why'),/اتعمله صيانة يوم 30\/12\/2026 الساعة 12:00 العصر.*فاضل 5 أيام، وبعدها مش هيفتح غير بالكود\./);
      await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:x=>{window.__copy=x;return Promise.resolve()}}})});
      await page.click('.lk-send > button');await until(page,()=>!!window.__copy);
      assert.equal(await page.evaluate(()=>window.__copy),['محتاج كود أجزا','الصيدلية: صيدلية التجربة','موبايل المالك: 01000000123','السبب: صيانة','مين: كريم الصيانة','إمتى: 2026-12-30 12:00','اتعمل إيه: دخول، نسخة احتياطية','الجهاز: 7K3QM',
        'الكود:','7K3Q-M2XR-9TBW-4HNC-8VDJ','5ZPA-6EFG-1S0Y-K4M7-Q2XT'].join('\n'));
      await page.keyboard.press('Escape');await until(page,()=>!document.querySelector('.lk'));assert.match(await t.text('#lkBar'),/محتاج كود تفعيل: فاضل 5 أيام\./);
      // المربع بيفتح واتساب على رقم أجزا، والرقم مكتوب للي هينسخ الرسالة
      await page.evaluate(()=>{const q=window.AgzaQr,f=q.svg;q.svg=x=>{window.__qr=x;return f(x)}});await page.click('#lkBar button');await page.waitForSelector('.lk[data-kind="ask"]');await t.shot('wa');
      assert.equal(await t.text('.lk-wa'),'رقم الواتساب: 01000000012');const m=new URL(await page.evaluate(()=>window.__qr));assert.equal(m.origin+m.pathname,'https://wa.me/201000000012');assert.match(m.searchParams.get('text'),/الكود: 7K3QM2XR/);await t.ctx.close();
    });
    // 2. المهلة خلصت: قبل الدخول، ومن غير «بعدين»
    part(3,async()=>{
      const t=await open({lic:Object.assign(trial(0),{locked:true,hard:true})}),{page}=t;await t.go();await page.waitForSelector('.lk[data-kind="locked"]');await t.shot('locked');
      assert.equal(await page.$('.lk [data-esc]'),null);await page.keyboard.press('Escape');assert.equal(await page.isVisible('.lk'),true);
      assert.match(await t.text('.lk-why'),/أيام التجربة خلصت.*أجزا مقفول لحد ما الكود يتكتب/);assert.match(await t.text('.lk-safe'),/الداتا والفواتير محفوظة زي ما هي/);
      await page.click('body',{position:{x:5,y:5}});await page.keyboard.type('5');   // دوسة برّه: المؤشر بيرجع للخانة
      await page.fill('#lkReply','50388 91174');await page.keyboard.press('Enter');await page.waitForSelector('.lk[data-kind="done"]');await page.keyboard.press('Enter');
      await until(page,()=>!document.querySelector('.lk')&&document.activeElement.id==='loginUser');await t.ctx.close();
    });
    // 3. المهلة خلصت والفاتورة مفتوحة: الشاشة بتستنى، والقفل الكامل من الدفتر (423) بيظهرها من غير ما يطلّعه من البرنامج
    part(4,async()=>{
      const t=await open({lic:trial(1)}),{page,db}=t;await t.go();await t.login('mona','pass-1');await page.waitForSelector('.lk[data-kind="ask"]');await page.keyboard.press('Escape');
      await page.evaluate(()=>localStorage.setItem('agza.bills.mona',JSON.stringify({sale:{bills:[{lines:[{id:1}]}]}})));
      db.lic=Object.assign(trial(0),{locked:true});await page.evaluate(()=>window.AgzaLock.look());assert.equal(await page.$('.lk'),null,'الفاتورة المفتوحة ماتتقطعش');
      // وأي شاشة مفتوحة (شرا، جرد…) بتخلص اللي فيها: القفل الكامل بعد نص ساعة
      await page.evaluate(()=>{localStorage.removeItem('agza.bills.mona');window.AgzaApp.open('purchases');});await page.waitForSelector('.ag-win[data-kind="purchases"]');await page.evaluate(()=>window.AgzaLock.look());assert.equal(await page.$('.lk'),null,'شاشة الشرا المفتوحة ماتتقطعش');
      await page.evaluate(()=>localStorage.setItem('agza.bills.mona',JSON.stringify({sale:{bills:[{lines:[{id:1}]}]}})));
      db.lic.hard=true;await page.evaluate(()=>window.AgzaApp.open('backup'));await page.waitForSelector('.lk[data-kind="locked"]');
      assert.equal(await page.evaluate(()=>!!JSON.parse(localStorage.getItem('agza.session')).token&&document.getElementById('login').classList.contains('hidden')),true,'مابيتسجلش خروج');
      assert.match(await page.evaluate(()=>localStorage.getItem('agza.bills.mona')),/"id":1/);await t.ctx.close();
    });
    // 4. شاشة الصيانة
    part(5,async()=>{for(const w of [1366,412]){
      const t=await open({lic:maintAsk(),w,h:w<500?915:768}),{page,db}=t;await t.go();await t.login('karim','pass-2');await page.waitForSelector('.lk-tiles');await page.waitForTimeout(200);await t.shot('maint-'+w);
      assert.deepEqual(await page.$$eval('.lk-tiles button',b=>b.map(x=>x.firstChild.textContent)),['نقل داتا برنامج قديم','مراجعة الأرقام','عمل نسخة احتياطية','تحديث البرنامج','فحص الدفتر','الطابعة والدرج والاسكانر','ادخل بيوزر عادي','سجل الصيانة','خروج']);
      assert.match(await t.text('.lk-why'),/دخولك اتسجّل\. أجزا هيطلب كود تفعيل جديد: فاضل 5 أيام\./);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual([...new Set(db.calls.filter(c=>c[2]==='maint').map(c=>c[0]))],[],'مفيش أي سؤال عن الشغل');
      // فحص الدفتر بالرقم، والأسهم
      await page.keyboard.press('5');await page.waitForSelector('.lk-list td.no');await t.shot('maint-check-'+w);assert.match(await t.text('.lk-note'),/فيه 1 من 3 محتاج يتراجع/);
      await page.keyboard.press('Enter');await page.waitForSelector('.ag-win[data-kind="admintools"] tr[data-run]');await t.shot('maint-tools-'+w);
      assert.equal(await page.evaluate(()=>[...document.querySelectorAll('#menubar, #homeSide, #welcome')].every(x=>!x.offsetParent)),true,'من غير قوايم ولا رئيسية');
      await page.keyboard.press('Escape');await page.waitForSelector('.lk-tiles');
      if(w>500){await page.keyboard.press('ArrowLeft');await page.keyboard.press('ArrowDown');assert.equal(await page.evaluate(()=>document.activeElement.firstChild.textContent),'فحص الدفتر');}
      // النسخة الاحتياطية والاسترجاع من باب الصيانة
      await page.keyboard.press('3');await page.waitForSelector('.ag-win[data-kind="backup"] .fl-dirs li[dir]');assert.equal(await page.isVisible('.ag-win [data-act="restore"]'),true,'الاسترجاع للصيانة');await t.shot('maint-backup-'+w);
      await page.click('.ag-win [data-act="run"]');await until(page,()=>/اتطلبت/.test(document.querySelector('.ag-win').textContent));
      assert.deepEqual(db.calls.filter(c=>c[2]==='maint'&&c[0]!=='/rpc/maint_tool'),[],'كله من ph.maint_tool');assert.equal(db.calls.some(c=>c[1]&&c[1].p_name==='request_refresh'&&c[1].p_args.p_kind==='backup'),true);
      // مفتاح بيع مابيفتحش حاجة
      await page.keyboard.press('Control+s');assert.equal(await page.$('.ag-win[data-kind="sales"]'),null);
      await page.click('.ag-win .ag-close');await page.waitForSelector('.lk-tiles');
      // الأجهزة
      await page.keyboard.press('6');await page.waitForSelector('#lkPrinter option[value="Receipt 80"]',{state:'attached'});await page.selectOption('#lkPrinter','Receipt 80');await page.check('#lkDrawer');await t.shot('maint-device-'+w);
      assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('agza.device.drawer'))),{on:true,port:'printer',printer:'Receipt 80'});
      await page.focus('#lkScan');await page.keyboard.type('6221234567890');await page.keyboard.press('Enter');assert.match(await t.text('.lk-note'),/الاسكانر شغال: قرا 6221234567890/);
      await page.click('text=اطبع ورقة تجربة');await page.waitForSelector('iframe.ag-receipt',{state:'attached'});assert.match(await page.$eval('iframe.ag-receipt',f=>f.contentDocument.body.textContent),/صيدلية التجربة.*ورقة تجربة للطابعة.*1234567890/s);
      await page.click('text=افتح الدرج دلوقتي');await until(page,()=>/الإشارة وصلت للدرج/.test(document.querySelector('.lk-note').textContent));
      await page.keyboard.press('Escape');await page.waitForSelector('.lk-tiles');await page.keyboard.press('8');await page.waitForSelector('.lk-list tbody td[dir=ltr]');assert.equal(await page.$$eval('.lk-list tbody tr',r=>r.length),2);await t.shot('maint-log-'+w);
      await page.keyboard.press('Escape');await page.waitForSelector('.lk-tiles');
      // «تحديث البرنامج»: دوسة واحدة، والبرنامج بيقف في النص (مفيش رد) وبيرجع لوحده. وبعدها: عندك آخر إصدار، ووقفة بسببها
      const jobs=[[200,{state:'running',step:'بينزّل التحديث: 1 من 3 ميجا',pct:40}],[502,{}],[503,{error:'أجزا بيقوم، ثواني'}],[200,{state:'done',pct:100,result:{version:'1.2.4',from:'1.2.3'}}]],asked=[];
      await page.route('**/setup/api/*',r=>{const p=new URL(r.request().url()).pathname.slice(11);asked.push([p,r.request().method(),r.request().headers().authorization]);const x=p==='update'?[200,{ok:true}]:jobs.length>1?jobs.shift():jobs[0];return r.fulfill({status:x[0],contentType:'application/json',body:JSON.stringify(x[1])})});
      await page.keyboard.press('4');await page.waitForSelector('.lk-prog');await until(page,()=>/بينزّل التحديث: 1 من 3/.test(document.querySelector('.lk-note').textContent));await t.shot('maint-update-'+w);await page.keyboard.press('Escape');assert.equal(await page.$('.lk-tiles'),null,'مابيتقفلش في النص');
      await until(page,()=>/بيقوم على الإصدار الجديد/.test(document.querySelector('.lk-note').textContent));await until(page,()=>/أجزا اتحدّث: الإصدار 1\.2\.4/.test((document.querySelector('.lk .lk-note.ok')||{}).textContent)&&!!document.querySelector('.lk-tiles'));
      assert.deepEqual(asked[0],['update','POST','Bearer tok-maint']);assert.equal(asked.filter(x=>x[0]==='update').length,1);
      jobs.splice(0,9,[200,{state:'done',result:{version:'1.2.3',same:true}}]);await page.keyboard.press('4');await page.waitForSelector('text=عندك آخر إصدار');await t.shot('maint-latest-'+w);await page.keyboard.press('Escape');await page.waitForSelector('.lk-tiles');assert.equal(await page.$('.lk .lk-note.ok'),null);
      jobs.splice(0,9,[200,{state:'failed',error:'التحديث نزل ناقص'}]);await page.keyboard.press('4');await page.waitForSelector('.lk-err >> text=التحديث نزل ناقص');assert.equal(await page.evaluate(()=>document.activeElement.textContent),'جرّب تاني');await t.shot('maint-updfail-'+w);await page.keyboard.press('Escape');await page.waitForSelector('.lk-tiles');await page.unroute('**/setup/api/*');
      // الشباك اتقفل والتحديث شغال: دوسة تانية بترجع لنفس الشريط
      let k=0;await page.route('**/setup/api/*',r=>{const p=new URL(r.request().url()).pathname.slice(11);return p==='update'?r.fulfill({status:409,contentType:'application/json',body:JSON.stringify({error:'فيه نقل شغال دلوقتي'})}):r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(k++<2?{kind:'update',state:'running',step:'بيركّب الجديد',pct:82}:{kind:'update',state:'done',result:{version:'1.2.3',same:true}})})});
      await page.keyboard.press('4');await until(page,()=>/بيركّب الجديد/.test((document.querySelector('.lk-prog ~ .lk-note')||{}).textContent));await page.waitForSelector('text=عندك آخر إصدار');await page.keyboard.press('Escape');await page.waitForSelector('.lk-tiles');await page.unroute('**/setup/api/*');
      // يدخل بيوزر كاشير: القوايم بتاعته، والشريط بيقول مين، والخروج بيرجّع لشاشة الصيانة
      await page.keyboard.press('7');await page.waitForSelector('.lk-go');await t.shot('maint-users-'+w);assert.equal(await page.$$eval('.lk-go',b=>b.length),2);
      await page.keyboard.press('Enter');await page.waitForSelector('#lkBar');assert.match(await t.text('#lkBar'),/صيانة: كريم الصيانة داخل بيوزر سارة\./);await page.waitForTimeout(300);await t.shot('maint-as-user-'+w);
      assert.equal(await page.$('.lk'),null);await page.keyboard.press('Control+s');await page.waitForSelector('.ag-win[data-kind="sales"]');
      await page.reload();await page.waitForSelector('#lkBar button');await page.click('#lkBar button');
      // الرجوع لشاشة الصيانة بكلمة سرها: اللي واقف قدام الجهاز مايدخلهاش
      await page.waitForSelector('#login:not(.hidden)');assert.equal(await page.$('.lk-tiles'),null);assert.match(await t.text('#loginErr'),/كلمة سر الصيانة/);assert.equal(await page.evaluate(()=>[localStorage.getItem('agza.session'),localStorage.getItem('agza.maint'),document.getElementById('loginPass').value,document.activeElement.id].join()),',,,loginPass');await t.shot('maint-back-'+w);
      assert.equal(await page.inputValue('#loginUser'),'karim');await page.keyboard.type('pass-2');await page.keyboard.press('Enter');await page.waitForSelector('.lk-tiles');assert.equal(await page.$('.ag-win'),null);
      assert.equal(db.calls.filter(c=>c[0]==='/rpc/log_out').length,1,'خروجه من يوزر سارة اتكتب');
      await page.keyboard.press('9');await page.waitForSelector('#login:not(.hidden)');assert.equal(await page.evaluate(()=>[localStorage.getItem('agza.session'),localStorage.getItem('agza.maint'),document.documentElement.className.includes('ag-maint')].join()),',,false');await t.ctx.close();
    }});
    // 5. المالك: أول دخول كلمة سر بتاعته، ومفيش استرجاع ولا أدوات ولا نقل داتا، وسجل الصيانة قدامه
    part(6,async()=>{
      const t=await open({lic:{on:true,device:'7K3QM',edition:'standalone',ready:true,cloud:false,pharmacy:'صيدلية التجربة',locked:false,hard:false}}),{page,db}=t;db.first=true;await t.go();await t.login('mona','pass-1');
      await page.waitForSelector('#lkNew');await t.shot('first-pass');assert.equal(await page.evaluate(()=>localStorage.getItem('agza.session')),null,'الدخول مابيتحفظش قبل كلمة السر');
      await page.fill('#lkNew','pass-1');await page.fill('#lkNew2','pass-1');await page.keyboard.press('Enter');assert.match(await t.text('.lk-err'),/نفس كلمة السر القديمة/);
      await page.fill('#lkNew','mine-22');await page.fill('#lkNew2','mine-22');await page.keyboard.press('Enter');await until(page,()=>!document.querySelector('.lk')&&!document.getElementById('app').classList.contains('hidden'));
      assert.deepEqual(db.calls.find(c=>c[0]==='/rpc/change_password')[1],{p_old:'pass-1',p_new:'mine-22'});assert.equal(await page.$('#lkBar'),null);
      await page.keyboard.press('Shift+F9');await page.waitForSelector('.ag-win[data-kind="backup"] .fl-dirs li[dir]');assert.equal(await page.isVisible('.ag-win [data-act="restore"]'),false,'الاسترجاع شغلانة الصيانة');
      await page.evaluate(()=>window.AgzaApp.open('admintools'));await page.waitForSelector('.ag-win[data-kind="admintools-denied"]');assert.match(await t.text('.ag-win[data-kind="admintools-denied"]'),/للصيانة: كلّم موظف أجزا/);
      await page.evaluate(()=>window.AgzaApp.open('about'));await page.waitForSelector('[data-mlog]');assert.equal(await page.$('[data-setup]'),null);await page.click('[data-mlog]');await page.waitForSelector('.lk-list tbody td[dir=ltr]');await page.keyboard.press('Escape');await until(page,()=>!document.querySelector('.lk'));
      await t.ctx.close();
    });
    // 6. «نسيت كلمة السر؟»: المالك، وموظف صيانة جديد
    part(7,async()=>{for(const w of [1366,412]){
      const t=await open({lic:trial(8),w,h:w<500?915:768}),{page,db}=t;db.noMaint=true;await t.go();await page.waitForSelector('#login:not(.hidden)');await page.click('#loginForgot');await page.waitForSelector('text=كلمة سر مين؟');await t.shot('forgot-'+w);
      await page.keyboard.press('Enter');await page.waitForSelector('#lkReply');await t.shot('forgot-owner-'+w);assert.match(await t.text('.lk-card'),/كود الرد بيوصل على موبايل المالك اللي آخره 123\./);
      await page.fill('#lkReply','5038891174');await page.fill('#lkNew','new-pass');await page.fill('#lkNew2','new-pasx');await page.keyboard.press('Enter');assert.match(await t.text('.lk-err'),/مش زي بعض/);
      await page.fill('#lkNew2','new-pass');await page.keyboard.press('Enter');await page.waitForSelector('text=كلمة السر اتغيّرت');await page.keyboard.press('Enter');
      await until(page,()=>document.activeElement.id==='loginPass'&&document.getElementById('loginUser').value==='mona');
      await page.click('#loginForgot');await page.click('text=موظف الصيانة');await page.waitForSelector('#lkUser');await t.shot('forgot-maint-'+w);await page.fill('#lkReply','5038891174');await page.fill('#lkName','نادر');await page.fill('#lkUser','Nader');await page.fill('#lkNew','p-1234');await page.fill('#lkNew2','p-1234');await page.keyboard.press('Enter');
      await page.waitForSelector('text=كلمة السر اتغيّرت');assert.deepEqual(db.calls.filter(c=>c[0]==='/rpc/lic_password_set').pop()[1],{p_who:'maint',p_code:'50388 91174',p_new:'p-1234',p_name:'نادر',p_username:'nader'});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await t.ctx.close();
    }});
    // الكود على الموبايل، والشهر السحابي قرب يخلص
    part(8,async()=>{
      const t=await open({lic:trial(2),w:412,h:915}),{page,db}=t;await t.go();await t.login('mona','pass-1');await page.waitForSelector('.lk[data-kind="ask"]');await t.shot('code-412');
      assert.equal(await page.evaluate(()=>[document.documentElement,document.querySelector('.lk')].every(x=>x.scrollWidth<=innerWidth)),true);await page.keyboard.press('Escape');
      db.lic={on:true,device:'7K3QM',edition:'cloud',ready:true,cloud:true,cloud_days:4,cloud_until:'2027-01-03T05:00:00+02:00',pharmacy:'صيدلية التجربة',locked:false,hard:false};await page.evaluate(()=>window.AgzaLock.look());
      assert.match(await t.text('#lkBar'),/النسخة السحابية: فاضل 3 أيام\. لو ما اتجددتش هترجع مستقلة/);assert.equal(await page.$('#lkBar button'),null);await t.shot('trial-412');await t.ctx.close();
    });
    // 7. النسخة التانية (دفتر صاحب البرنامج): مفيش قفل ولا أي سؤال عنه، والمالك أدواته زي ما هي
    part(9,async()=>{
      const t=await open({plain:true}),{page,db}=t;await t.go();await page.waitForSelector('#login:not(.hidden)');assert.equal(await page.isVisible('#loginForgot'),false);await t.login('mona','pass-1');await page.waitForSelector('#app:not(.hidden)');
      await page.keyboard.press('Shift+F9');await page.waitForSelector('.ag-win[data-kind="backup"] .fl-dirs li[dir]');assert.equal(await page.isVisible('.ag-win [data-act="restore"]'),true);
      await page.evaluate(()=>window.AgzaApp.open('admintools'));await page.waitForSelector('.ag-win[data-kind="admintools"]');
      assert.equal(await page.evaluate(()=>window.AgzaLock===null&&window.AgzaMaint===null&&!document.getElementById('lkBar')),true);assert.equal(t.names().some(n=>/lic_|maint_/.test(n)),false);
      await page.evaluate(()=>window.AgzaApp.open('passwd'));await page.waitForSelector('.ag-win[data-kind="passwd"] form');assert.equal(await page.$('#pwMob'),null,'موبايل المالك لنسخة التسطيب بس');await t.ctx.close();
    });
    // موبايل المالك (كود «نسيت كلمة السر؟» بيروحله) من «تغيير كلمة السر»، بالكيبورد
    part(10,async()=>{
      const t=await open({lic:trial(7)}),{page,db}=t;await t.go();await t.login('mona','pass-1');await page.waitForSelector('#app:not(.hidden)');
      await page.evaluate(()=>window.AgzaApp.open('passwd'));await until(page,()=>(document.getElementById('pwPhone')||{}).value==='01000000123');await t.shot('owner-phone');
      await page.focus('#pwPhone');await page.keyboard.press('Control+a');await page.keyboard.type('0100');await page.keyboard.press('Enter');await until(page,()=>/11 رقم/.test(document.querySelector('#pwMob .ag-pw-msg').textContent));assert.equal(db.phone,undefined);
      await page.keyboard.type('01100000456');await page.keyboard.press('Enter');await until(page,()=>document.querySelector('#pwMob .ag-pw-msg').textContent==='اتحفظ');assert.equal(db.phone,'01100000456');
      assert.equal(db.calls.some(c=>c[0]==='/rpc/change_password'),false,'كلمة السر مااتلمستش');await t.ctx.close();
      const c=await open({lic:trial(7)});await c.go();await c.login('sara','pass-3');await c.page.waitForSelector('#app:not(.hidden)');await c.page.evaluate(()=>window.AgzaApp.open('passwd'));await c.page.waitForSelector('.ag-win[data-kind="passwd"] form');
      assert.equal(await c.page.$('#pwMob'),null,'الكاشير مابيشوفهاش');await c.ctx.close();
    });
    const run=async()=>{for(let p;(p=parts.shift());)await p[1]().catch(e=>{e.message='جزء '+p[0]+': '+e.message;throw e})};
    await Promise.all([run(),run()]);
    assert.deepEqual(errs,[]);console.log('agza-lock: ok');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
