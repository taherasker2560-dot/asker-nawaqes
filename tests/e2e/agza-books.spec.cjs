// «أجزا» (2026-12-06): agza.html، البرنامج المجاني على الجهاز بقوايم فارما فلاي الـ8. الدفتر (/rest/v1) هنا مزيّف في الذاكرة:
// مفيش PostgreSQL ولا PostgREST ولا أي طلب بره. بيجرب: الدخول، القوايم وبنودها بأسماء فارما فلاي، الاختصار يفتح شباك البند،
// «عن البرنامج» بأرقام المقارنة، وزرار «حدّث الداتا دلوقتي» بيسجل طلب واحد. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const MODERN=process.env.AGZA_DESIGN==='modern',SIDE=MODERN?'#mdHot':'#homeSide';   // «مفاتيح البرنامج الهامة»: في القايمة على اليمين في «عصري» (agza-modern-same)
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

// الدفتر المزيّف: نفس ردود PostgREST للدوال والجداول اللي الصفحة بتستعملها
function fakeBooks(){
  const db={requests:[],calls:[],updBk:null,answers:[]};
  const about=()=>({last_import:{source:'pharmafly 2026-12-06 16:20:09',started_at:'2026-12-06T17:00:00+02:00',finished_at:'2026-12-06T17:09:00+02:00'},
    last_compare:{at:'2026-12-06T17:08:00+02:00',data_at:'2026-12-06T16:20:09+02:00',summary:{stock:{items:20510,differ:0,fixed_from_history:412},customers:{customers:1040,differ:0,fixed_from_history:7},
      suppliers:{suppliers:55,differ:3},cash:{boxes:4,differ:0,abs_diff:0,fixed_from_history:1,history_abs_diff:50}}},
    pending:db.requests.filter(r=>!r.done).map(r=>({kind:r.kind,asked_at:r.at,state:null})),last_done:null,last_sale_at:'2026-12-06T16:19:40+02:00'});
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    db.calls.push(req.method()+' '+p);
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(auth!=='Bearer tok-1')return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[about()]);
    if(p==='/rpc/health_state'&&db.health===401)return json(401,{message:'JWT expired'});if(p==='/rpc/health_state')return json(200,db.health===undefined?{at:new Date(Date.now()-36e5).toISOString(),checks:15,bad:[]}:db.health);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/vat_types_list')return json(200,[{id:1,name:'ضريبة تجربة',pct:14,active:true,on_purchases:true,on_sales:false,items:3}]);
    // «هل تود عمل نسخة احتياطية الان؟» بعد تحديث غيّر في الدفتر (ph.update_backup_due / update_backup_answer)
    if(p==='/rpc/update_backup_due')return json(200,db.updBk);
    if(p==='/rpc/update_backup_answer'){db.answers.push(body);db.updBk=null;return json(200,{answer:body.p_yes?'yes':'no',backup_id:body.p_yes?9:null,new:!!body.p_yes})}
    if(p==='/rpc/request_refresh'){
      const open=db.requests.find(r=>r.kind===body.p_kind&&!r.done);
      if(open)return json(200,{id:open.id,asked_at:open.at,repeat:true});
      const r={id:db.requests.length+1,kind:body.p_kind,at:'2026-12-06T17:30:00+02:00',done:false};db.requests.push(r);
      return json(200,{id:r.id,asked_at:r.at,repeat:false});
    }
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks();
    // الصفحة بتعرض الوقت بتوقيت الجهاز (اللاب على القاهرة)؛ CI على UTC، فنثبّت القاهرة
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    await page.goto(base+'agza.html');

    // الدخول: الغلط بيتقال، والصح بيفتح البرنامج
    await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','taher');await page.fill('#loginPass','wrong');await page.click('#loginForm button[type=submit]');
    await page.waitForFunction(()=>document.getElementById('loginErr').textContent==='اسم المستخدم أو كلمة السر المدخلة خطأ، حاول مرة اخرى');   // صياغة فارما فلاي
    await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#app:not(.hidden)');
    await page.waitForFunction(()=>/06\/12\/2026 16:20/.test(document.getElementById('stData').textContent));
    assert.match(await page.textContent('#stUser'),/م\. طاهر/);
    // الفحص الذاتي اليومي: سليم = سطر هادي
    await page.waitForFunction(()=>/الدفتر راجع حساباته: سليم/.test(document.getElementById('welcomeHealth').textContent));assert.equal(await page.$('#welcomeHealth .ag-gapwarn'),null);
    assert.match(await page.textContent('#pharmacyName'),/صيدلية تجربة/);
    assert.equal(await page.evaluate(()=>/بوت|دكتور|د\. طاهر/.test(document.body.innerText)),false,'لا «بوت» ولا «دكتور»');

    // الشاشة الرئيسية زي فارما فلاي: الساعة الكبيرة والتاريخ بالعربي، «مفاتيح البرنامج الهامة»، ومربع المستخدم تحت
    assert.equal(await page.isVisible(SIDE),true);
    assert.match(await page.textContent('#clockHM'),/^(0\d|1[0-2]):[0-5]\d$/);
    assert.match(await page.textContent('#clockAP'),/^(AM|PM)$/);
    assert.match(await page.textContent('#clockDate'),/^[\u0600-\u06FF]+[،,]?\s+\d{1,2}\s+[\u0600-\u06FF]+$/);
    const sideKeys=await page.$$eval('#sideKeys button',b=>b.map(x=>x.textContent.replace(/\s+/g,' ').trim()));
    assert.deepEqual(sideKeys,['[Control + S]تسجيل مبيعات','[Control + R]تسجيل مرتجعات','[Control + P]تسجيل مشتريات','[Control + I]برنامج الأصناف',
      '[Control + F3]تقرير النواقص','[Control + D]تسليم خزينة النقدية','[Control + F]متابعة خزينة النقدية','[Control + M]متابعة المبيعات','[Control + O]الموردين']);
    assert.match(await page.textContent('#userBox'),/المستخدم: taher/);
    assert.match(await page.textContent('#userBox'),/اخر وقت للدخول(: دلوقتى| منذ: \d+ (دقيقة|ساعة))/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-home-1366.png')});
    // دوسة على السطر = نفس المفتاح، والعمود بيفضل باين جنب الشباك زي فارما فلاي (2026-12-21؛ كان بيستخبى)
    await page.click('#sideKeys [data-side="ctrl+f3"]');
    assert.match(await page.textContent('.ag-win-bar b'),/تقرير النواقص/);
    assert.equal(await page.isVisible(SIDE),true,'الشاشة الرئيسية باينة والشباك مفتوح');
    await page.click('.ag-close');
    assert.equal(await page.isVisible(SIDE),true);

    // القوايم الـ8 بأسماء فارما فلاي وترتيبها
    const menus=await page.$$eval('.ag-menu-btn',b=>b.map(x=>x.textContent.trim()));
    assert.deepEqual(menus,['ملفات','الأصناف','مبيعات','مشتريات','معاملات النقدية','أدوات','تقارير','مساعدة']);
    await page.click('.ag-menu[data-menu="2"] .ag-menu-btn');
    assert.equal(await page.isVisible('.ag-menu[data-menu="2"] .ag-drop'),true);
    const sales=await page.$$eval('.ag-menu[data-menu="2"] > .ag-drop > .ag-item span',s=>s.map(x=>x.textContent));
    assert.deepEqual(sales.slice(0,2),['تسجيل مبيعات','تسجيل مرتجعات']);
    assert.match(await page.textContent('.ag-menu[data-menu="2"] .ag-drop'),/Ctrl\+S/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-menu-1366.png')});
    // الشمال في القوايم = اللي بعدها (عربي)، والسهم لتحت بيمشي جوه القايمة
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.isVisible('.ag-menu[data-menu="3"] .ag-drop'),true,'السهم الشمال بيفتح «مشتريات»');
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible('.ag-drop'),false);

    // البند بيفتح شباكه باسمه، والاختصار نفس فارما فلاي. «ضريبة القيمة المضافة» كانت آخر بند «لسه» (اتبنت 12-11، vat.js)
    await page.click('.ag-menu[data-menu="1"] .ag-menu-btn');
    await page.$eval('.ag-menu[data-menu="1"] .ag-item[data-path="1.7.3"]',b=>b.click());   // «عمليات أخرى ← ضريبة القيمة المضافة»
    assert.match(await page.textContent('.ag-win-bar b'),/ضريبة القيمة المضافة/);
    await page.waitForSelector('.vt-list tbody tr[data-k]');
    assert.deepEqual(await page.$$eval('.vt-list tbody tr[data-k] td',t=>t.map(x=>x.textContent.trim())),['ضريبة تجربة','14%','✓','—','3','شغالة']);
    assert.equal(await page.isVisible('.ag-soon-h'),false,'مفيش «الشاشة دي لسه»');
    await page.click('.ag-close');
    assert.equal(await page.isVisible('#welcome'),true);
    await page.keyboard.press('Control+S');
    assert.match(await page.textContent('.ag-win-bar b'),/تسجيل مبيعات/);
    await page.keyboard.press('Shift+F3');
    assert.match(await page.textContent('.ag-win-bar b'),/تقرير أرباح المبيعات/);
    await page.keyboard.press('Control+D');   // قايمة النقدية اتبنت (agza-cash.spec.cjs بيجربها كلها)
    assert.match(await page.textContent('.ag-win-bar b'),/جرد خزينة النقدية/);   // نفس اسم شباك فارما فلاي
    // قايمة فرعية: «مجموعات التصنيف» ← «بدائل الأصناف»
    await page.click('.ag-menu[data-menu="1"] .ag-menu-btn');
    await page.hover('.ag-menu[data-menu="1"] .ag-has-sub');
    await page.click('.ag-item[data-path="1.1.2"]');
    assert.match(await page.textContent('.ag-win-bar b'),/بدائل الأصناف/);

    // «مساعدة ← عن البرنامج»: الداتا لحد إمتى، وأرقام المقارنة، وزرار التحديث بيسجّل طلب واحد
    // «مفاتيح البرنامج الهامة» أول بند زي فارما فلاي: كل اختصار في القوايم، ودوسة على السطر = نفس المفتاح
    await page.click('.ag-menu[data-menu="7"] .ag-menu-btn');
    assert.deepEqual(await page.$$eval('.ag-menu[data-menu="7"] .ag-item',l=>l.map(x=>x.textContent.trim())),['مفاتيح البرنامج الهامة','تحديث البرنامج','عن البرنامج']);
    await page.click('.ag-item[data-path="7.0"]');
    assert.equal(await page.textContent('.ag-win-bar b'),'مفاتيح البرنامج الهامة');
    const keyRows=await page.$$eval('.ag-keys tbody tr',t=>t.map(r=>[...r.children].map(c=>c.textContent.trim())));
    assert.ok(keyRows.some(r=>r[0]==='Ctrl+S'&&r[1]==='تسجيل مبيعات'),JSON.stringify(keyRows.slice(0,5)));
    assert.ok(keyRows.some(r=>r[0]==='Shift+F3'&&/تقرير أرباح المبيعات/.test(r[1])));
    await page.click('.ag-keys tr[data-run="Ctrl+S"]');
    assert.match(await page.textContent('.ag-win-bar b'),/تسجيل مبيعات/);
    // «عن البرنامج»: رقم الإصدار (من علامة النسخة)، والداتا لحد إمتى، وأرقام المقارنة، وزرار التحديث بيسجّل طلب واحد
    await page.click('.ag-menu[data-menu="7"] .ag-menu-btn');
    await page.click('.ag-item[data-path="7.2"]');
    assert.match(await page.textContent('.ag-ver'),/^\d{4}\.\d{2}\.\d{2}(\.\w+)?$/);
    const ab=await page.textContent('.ag-win-body');
    assert.match(ab,/رقم الإصدار/);assert.match(ab,/06\/12\/2026 16:20/);assert.match(ab,/20,510/);
    assert.equal(await page.textContent('.ag-table tbody tr:nth-child(3) td:nth-child(3)'),'3');
    // الخزن: كام خزنة اتقارنت، وكام خزنة التاريخ لوحده ماوصلش لرصيدها، و«بعد التسوية» صفر
    assert.match(await page.textContent('.ag-table tbody tr:nth-child(4) td:nth-child(1)'),/الخزن/);
    assert.equal(await page.textContent('.ag-table tbody tr:nth-child(4) td:nth-child(2)'),'4');
    assert.equal(await page.textContent('.ag-table tbody tr:nth-child(4) td:nth-child(3)'),'1');
    assert.equal(await page.textContent('.ag-table tbody tr:nth-child(4) td:nth-child(4)'),'0');
    // الفرق الحقيقي للرصيد = «التاريخ لوحده ماوصلش»، و«بعد التسوية» صفر
    assert.equal(await page.textContent('.ag-table tbody tr:nth-child(1) td:nth-child(3)'),'412');
    assert.equal(await page.textContent('.ag-table tbody tr:nth-child(1) td:nth-child(4)'),'0');
    assert.equal(await page.textContent('.ag-table tbody tr:nth-child(2) td:nth-child(3)'),'7');
    assert.match(await page.textContent('.ag-table tbody tr:nth-child(3) td:nth-child(4)'),/مابتتسوّاش/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-about-1366.png'),fullPage:true});
    // تحديث الداتا بيمسح اللي اتسجل: بيسأل الأول. Esc = لا ومفيش طلب، وبعدها Enter على «نعم»
    await page.click('[data-refresh="data"]');await page.waitForSelector('.ag-wipe');
    await page.keyboard.press('Escape');await page.waitForSelector('.ag-wipe',{state:'detached'});
    assert.equal(books.db.requests.length,0,'من غير «نعم» مفيش طلب');
    await page.click('[data-refresh="data"]');await page.waitForSelector('.ag-wipe');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.ag-wait');
    assert.match(await page.textContent('.ag-wait'),/هيبدأ في خلال دقيقتين/);
    assert.equal(books.db.requests.length,1);assert.equal(books.db.requests[0].kind,'data');
    // «تحديث البرنامج» طلب لوحده
    await page.click('.ag-menu[data-menu="7"] .ag-menu-btn');await page.click('.ag-item[data-path="7.1"]');
    // طلب الداتا مستني فالصفحة بتسأل كل 15 ثانية: الزرار نفسه مايترسمش من جديد تحت إيد اللي بيدوس
    await page.evaluate(()=>{document.querySelector('[data-refresh="program"]').agTag=1});
    const vAbout=()=>books.db.calls.filter(c=>c==='GET /v_about').length,polls=vAbout();
    for(let i=0;i<40&&vAbout()===polls;i++)await page.waitForTimeout(500);
    assert.ok(vAbout()>polls,'الصفحة سألت تاني وهي مستنية');await page.waitForTimeout(300);
    assert.equal(await page.evaluate(()=>document.querySelector('[data-refresh="program"]').agTag),1,'نفس الزرار، مااترسمش من جديد');
    await page.click('[data-refresh="program"]');await page.waitForSelector('.ag-wait');
    assert.deepEqual(books.db.requests.map(r=>r.kind),['data','program']);

    // «شغلنا (السيستم)» بيفتح صفحة السيستم في شباك لوحده (مش جوه أجزا)
    // (الطلبات بره متقفولة في الاختبار، فبنسجّل اللي اتطلب بدل ما نفتحه)
    await page.evaluate(()=>{window.__opened=[];window.open=(u,n)=>{window.__opened.push([u,n]);return null}});
    await page.click('#systemLink');
    const opened=await page.evaluate(()=>window.__opened);
    assert.equal(opened.length,1);assert.match(opened[0][0],/^https:\/\/taherasker2560-dot\.github\.io\/asker-nawaqes\/asker-nawaqes-arabic\.html\?desk=1$/);
    assert.equal(opened[0][1],'agza-system');

    // «تم العثور على تحديث» زي فارما فلاي (تحميل / خروج): الجهاز جاب نسخة أحدث من البرنامج (علامة ?v= أكبر في صفحته)
    let newer='29991231z';
    await page.route(/\/agza\.html(\?.*)?$/,async route=>{const r=await route.fetch();const h=(await r.text()).replace(/(agza\/app\/agza\.js\?v=)\w+/,'$1'+newer);await route.fulfill({response:r,body:h})});
    assert.equal(await page.evaluate(()=>window.AgzaApp.checkUpdate()),true,'لقى نسخة أحدث');
    await page.waitForTimeout(200);
    assert.equal(await page.$('.ag-upd'),null,'مايطلعش فوق شاشة مفتوحة');
    // كل الشاشات تتقفل (اللي كانت مفتوحة ورا بترجع لما اللي قدامها يتقفل، زي فارما فلاي)
    while(await page.$('.ag-win'))await page.click('.ag-win .ag-close');
    assert.equal(await page.evaluate(()=>window.AgzaApp.checkUpdate()),true);
    await page.waitForSelector('.ag-upd');
    assert.equal(await page.textContent('.ag-upd .sa-popbar b'),'تم العثور على تحديث');
    assert.match(await page.textContent('.ag-upd .ag-upd-new'),/فيه نسخة جديدة من البرنامج ورقمها 2999\.12\.31\.z/);
    assert.deepEqual(await page.$$eval('.ag-upd button',b=>b.map(x=>x.textContent)),['تحميل','خروج']);
    assert.equal(await page.evaluate(()=>document.activeElement.textContent),'تحميل');
    if(shots)await page.screenshot({path:path.join(shots,'agza-update-found-1366.png')});
    await page.click('.ag-upd [data-u="get"]');   // «تحميل» = يفتح النسخة الجديدة
    await page.waitForFunction(()=>window.AgzaApp&&document.querySelector('#app:not(.hidden)'));
    await page.click('.ag-menu[data-menu="7"] .ag-menu-btn');await page.click('.ag-item[data-path="7.2"]');
    assert.equal(await page.textContent('.ag-ver'),'2999.12.31.z','شغال على النسخة الجديدة');
    await page.click('.ag-win .ag-close');
    assert.equal(await page.evaluate(()=>window.AgzaApp.checkUpdate()),false,'مفيش أحدث منها');
    // «خروج» = بعدين: مايسألش تاني في نفس الساعة
    newer='39991231z';
    assert.equal(await page.evaluate(()=>window.AgzaApp.checkUpdate()),true);
    await page.waitForSelector('.ag-upd');
    await page.click('.ag-upd [data-u="later"]');
    assert.equal(await page.$('.ag-upd'),null);
    await page.evaluate(()=>window.AgzaApp.checkUpdate());await page.waitForTimeout(200);
    assert.equal(await page.$('.ag-upd'),null,'«خروج» = يسأل بعد نص ساعة');
    await page.unroute(/\/agza\.html(\?.*)?$/);
    // بعد تحديث غيّر في الدفتر: «بعض تعديلات البرنامج الجديدة تحتاج لعمل نسخة احتياطية / هل تود عمل نسخة احتياطية الان؟» (نعم / لا)
    books.db.updBk={id:5,at:'2026-12-06T17:35:00+02:00',result:'تم: النسخة 1a2b3c4·2026-12-06_17:35'};
    await page.reload();await page.waitForSelector('.ag-updbk');
    assert.equal(await page.textContent('.ag-updbk .sa-popbar b'),'نسخة احتياطية بعد التحديث');
    assert.equal(await page.textContent('.ag-updbk .ag-updbk-q'),'بعض تعديلات البرنامج الجديدة تحتاج لعمل نسخة احتياطيةهل تود عمل نسخة احتياطية الان؟');
    assert.match(await page.textContent('.ag-updbk .ag-muted'),/التحديث: 06\/12\/2026 17:35 · النسخة بتتعمل في الخلفية/);
    assert.deepEqual(await page.$$eval('.ag-updbk button',b=>b.map(x=>x.textContent)),['نعم','لا']);
    assert.equal(await page.evaluate(()=>document.activeElement.textContent),'نعم');
    if(shots)await page.screenshot({path:path.join(shots,'agza-update-backup-1366.png')});
    await page.keyboard.press('Escape');assert.equal(await page.$('.ag-updbk'),null,'Esc = بعدين');
    assert.deepEqual(books.db.answers,[],'Esc مابيردّش');
    await page.reload();await page.waitForSelector('.ag-updbk');   // البرنامج اتفتح تاني: بيسأل تاني
    await page.click('.ag-updbk [data-b="no"]');await page.waitForSelector('.ag-updbk',{state:'detached'});
    assert.deepEqual(books.db.answers,[{p_id:5,p_yes:false}]);
    await page.reload();await page.waitForSelector('#app:not(.hidden)');await page.waitForTimeout(2200);
    assert.equal(await page.$('.ag-updbk'),null,'بعد «لا» مابيسألش');
    books.db.updBk={id:6,at:'2026-12-06T18:00:00+02:00',result:'تم: النسخة 5d6e7f8'};
    await page.reload();await page.waitForSelector('.ag-updbk');
    await page.click('.ag-updbk [data-b="yes"]');await page.waitForSelector('.ag-updbk',{state:'detached'});
    assert.deepEqual(books.db.answers.at(-1),{p_id:6,p_yes:true});
    assert.equal(await page.textContent('#agMsg'),'اتطلبت نسخة احتياطية كاملة: الجهاز بيعملها في خلال دقيقتين');    // الخروج يرجّع لشاشة الدخول ويمسح الجلسة
    // فاتورة بيع لسه مفتوحة: «لا يمكنك الخروج قبل اتمام المبيعات الظاهرة امامك» (فارما فلاي)، من غير زرار خروج
    await page.evaluate(()=>localStorage.setItem('agza.bills.taher',JSON.stringify({sale:{bills:[{lines:[{}]}],cur:0}})));
    await page.click('.ag-menu[data-menu="0"] .ag-menu-btn');await page.click('.ag-item[data-kind="logout"]');await page.waitForSelector('.ag-exit');
    assert.equal(await page.textContent('.ag-exit-open'),'لا يمكنك الخروج قبل اتمام المبيعات الظاهرة امامك');
    assert.deepEqual(await page.$$eval('.ag-exit-acts button',b=>b.map(x=>x.textContent)),['رجوع للمبيعات','رجــوع']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-exit-open-1366.png')});
    await page.click('.ag-exit [data-x="back"]');await page.waitForSelector('.ag-exit',{state:'detached'});
    await page.evaluate(()=>localStorage.removeItem('agza.bills.taher'));
    await page.click('.ag-menu[data-menu="0"] .ag-menu-btn');await page.click('.ag-item[data-kind="logout"]');   // «الخروج» بعد «تغيير كلمة السر» و«الدخول كمستخدم آخر»
    await page.waitForSelector('.ag-exit');await page.click('.ag-exit [data-x="out"]');   // شباك «الخروج من أجزا»
    await page.waitForSelector('#login:not(.hidden)');
    assert.equal(await page.evaluate(()=>localStorage.getItem('agza.session')),null);

    // الموبايل (412): القوايم بتتسحب، والبند بيفتح عادي
    await page.setViewportSize({width:412,height:915});
    books.db.updBk={id:7,at:'2026-12-06T18:10:00+02:00',result:'تم: النسخة 9a8b7c6'};
    books.db.health={at:'2026-12-06T03:10:00+00:00',checks:15,bad:[{name:'فلوس الخزن = المستندات',detail:'1 مستند: بيع S-2026-000001'}]};
    await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)');   // (بعد «تحميل» الصفحة اتفتحت من جديد: الاسم مش متكتب)
    await page.waitForSelector('.ag-updbk');   // السؤال بعد الدخول كمان
    if(shots)await page.screenshot({path:path.join(shots,'agza-update-backup-412.png')});
    await page.click('.ag-updbk [data-b="no"]');await page.waitForSelector('.ag-updbk',{state:'detached'});
    assert.equal(await page.isVisible(SIDE),false,'العمود مش في الموبايل');
    // الفحص الذاتي لقى فرق: تنبيه بالمستند على الشاشة الرئيسية
    await page.waitForSelector('#welcomeHealth .ag-gapwarn');assert.match(await page.textContent('#welcomeHealth'),/الفحص الذاتي لقى فرق في الحسابات.*فلوس الخزن = المستندات — 1 مستند: بيع S-2026-000001/);
    // آخر مراجعة قديمة: مابيتقالش «سليم»، وبعد أسبوع تنبيه
    const wasHealth=books.db.health,wasUpd=books.db.updBk;books.db.updBk=null;
    for(const [d,re,warn] of [[3,/^آخر مراجعة لحسابات الدفتر: /,false],[9,/الدفتر ماراجعش حساباته من 9 أيام/,true]]){
      books.db.health={at:new Date(Date.now()-d*864e5-6e4).toISOString(),checks:15,bad:[]};await page.reload();await page.waitForSelector('#app:not(.hidden)');
      await page.waitForFunction(()=>document.getElementById('welcomeHealth').textContent!=='');assert.match(await page.textContent('#welcomeHealth'),re);assert.equal(!!await page.$('#welcomeHealth .ag-gapwarn'),warn);
    }
    // the hourly question goes out with nobody at the keyboard: an expired sign-in there must not close the open screens
    books.db.health=401;const asked=page.waitForResponse(r=>/health_state/.test(r.url())&&r.status()===401);await page.reload();await asked;await page.waitForTimeout(150);
    assert.equal(await page.locator('#app').evaluate(e=>e.classList.contains('hidden')),false,'an expired sign-in on the self-check does not sign him out');assert.equal(await page.locator('#welcomeHealth').innerText(),'');
    books.db.health=wasHealth;await page.reload();await page.waitForSelector('#welcomeHealth .ag-gapwarn');books.db.updBk=wasUpd;
    assert.equal(await page.isVisible('#welcome'),true,'الخروج والشباك مفتوح مابيخبيش الترحيب عن اللي داخل بعده');
    if(shots)await page.screenshot({path:path.join(shots,'agza-home-412.png')});
    await page.click('.ag-menu[data-menu="2"] .ag-menu-btn');
    assert.equal(await page.isVisible('.ag-menu[data-menu="2"] .ag-drop'),true);
    const w=await page.evaluate(()=>document.documentElement.scrollWidth);assert.ok(w<=412,'مفيش سحب للجنب في الصفحة: '+w);
    if(shots)await page.screenshot({path:path.join(shots,'agza-menu-412.png')});
    await page.click('.ag-menu[data-menu="2"] .ag-item[data-path="2.0"]');
    assert.match(await page.textContent('.ag-win-bar b'),/تسجيل مبيعات/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-window-412.png')});

    assert.deepEqual(errs,[],'no page errors');
    console.log('PASS: agza.html menus, windows, about, refresh');
  }catch(e){console.error('FAIL: agza.html\n',e);process.exitCode=1}
  finally{await browser.close();srv.close()}
})();
