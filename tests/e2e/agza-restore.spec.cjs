// «أجزا» (2026-12-10): «استرجاع نسخة احتياطية» زي فارما فلاي (BackupRestore)، زرار في شاشة «عمل نسخة احتياطية» (Shift+F9) للمالك بس.
// الدفتر (/rest/v1) مزيّف في الذاكرة بأسماء وأرقام مصنوعة: مفيش PostgreSQL ولا أي طلب بره. بيجرب: النسخ الأحدث الأول، الاختيار بالأسهم،
// سؤالين قبل الطلب، و«ادخل كلمة السر الخاصة بهذه العملية» (كلمة سر المالك، والغلط بيتقال في نفس الشباك)، الطلب باسم الملف، متابعة الحالة (مستني ← شغال ← الدفتر واقف ثواني ← تم) من غير غلط على الشاشة، المشرف مايشوفش الزرار،
// وعرض 412. AGZA_SHOTS=<فولدر> = صور.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={calls:[],asked:null,polls:0};
  const users={'taher':['test-pass-1','tok-owner','owner','مالك تجربة'],'mona':['test-pass-2','tok-mona','manager','مشرف تجربة']};
  const FILES=[{file:'Agza_2026-12-04_1000.dump',at:'2026-12-04T10:00:00+02:00',mb:1.5,dirs:'D:\\AgzaBackups'},
               {file:'Agza_2026-12-03_1000.dump',at:'2026-12-03T10:00:00+02:00',mb:1.4,dirs:'D:\\AgzaBackups، E:\\Copy'}];
  function info(){
    if(!db.asked)return {files:FILES,pending:null,last:null};
    // الجهاز بيمشي خطوة مع كل سؤال: مستني ← شغال ← الدفتر واقف (التبديل) ← خلص
    const n=++db.polls;
    if(n===1)return {files:FILES,pending:{id:7,file:db.asked,asked_at:'2026-12-10T12:00:00+02:00',state:null},last:null};
    if(n===2)return {files:FILES,pending:{id:7,file:db.asked,asked_at:'2026-12-10T12:00:00+02:00',state:'شغال'},last:null};
    if(n===3)return 'down';
    return {files:FILES,pending:null,last:{file:db.asked,done_at:'2026-12-10T12:01:30+02:00',result:'تم: الدفتر رجع لنسخة 2026-12-03 10:00 ('+db.asked+')'}};
  }
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){const x=users[body.username];if(!x||x[0]!==body.password)return json(401,{error:'غلط'});return json(200,{token:x[1],name:x[3],role:x[2],menus:null,perms:{}})}
    const who=Object.values(users).find(x=>auth==='Bearer '+x[1]);
    if(!who)return json(401,{message:'JWT'});
    db.calls.push([p,body]);
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/my_access')return json(200,{name:who[3],role:who[2],menus:null,perms:{}});
    if(p==='/rpc/log_out')return json(200,true);
    if(p==='/rpc/fix_negative_batches')return json(200,{negative:0,fixed:0,nos:[]});
    if(p==='/rpc/backup_state')return json(200,{running:false,last_at:'2026-12-04T10:00:00+02:00',ok:true});
    if(p==='/rpc/settings_get')return json(200,{pharmacy_name:'صيدلية تجربة',backup_dirs:['D:\\AgzaBackups','E:\\Copy'],backup_every_hours:0,backup_keep:8,
      can_edit:who[2]==='owner',backup_last:{done_at:'2026-12-04T10:00:00+02:00',result:'تم: Agza_2026-12-04_1000.dump (1.5 ميجا) في D:\\AgzaBackups'},backup_pending:null});
    if(who[2]!=='owner')return json(403,{message:'مش مسموح'});
    if(p==='/rpc/restore_info'){const r=info();if(r==='down')return route.fulfill({status:503,body:''});return json(200,r)}
    if(p==='/rpc/request_restore'){if(body.p_password!=='test-pass-1')return json(400,{message:'كلمة السر المدخلة خطأ، حاول مرة اخرى'});if(db.asked)return json(400,{message:'فيه استرجاع مستني'});db.asked=body.p_file;return json(200,{id:7,file:body.p_file})}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const route=async ctx=>ctx.route(/^https?:\/\//,r=>{const u=new URL(r.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(r);
      if(u.hostname==='127.0.0.1')return r.continue();return r.abort()});
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx);
    const page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png')})};
    const login=async(pg,u,p)=>{await pg.goto(base+'agza.html');await pg.waitForSelector('#login:not(.hidden)');
      await pg.fill('#loginUser',u);await pg.fill('#loginPass',p);await pg.click('#loginForm button[type=submit]');await pg.waitForSelector('#app:not(.hidden)')};
    const W='.ag-win[data-kind="backup"]',P=W+' .sa-pop[aria-label="استرجاع نسخة احتياطية"]',Q=W+' .sa-pop[aria-label="تأكيد"]';
    const rows=()=>page.$$eval(P+' tbody tr',t=>t.map(r=>[...r.children].map(c=>c.textContent.trim()).join(' | ')));
    const sel=()=>page.$eval(P+' tr.on',e=>Number(e.getAttribute('data-k')));
    const state=()=>page.textContent(P+' .fl-rstate');
    const waitState=re=>page.waitForFunction(([s,r])=>new RegExp(r).test((document.querySelector(s)||{}).textContent||''),[P+' .fl-rstate',re.source],{timeout:20000});

    await login(page,'taher','test-pass-1');
    await page.keyboard.press('Shift+F9');
    await page.waitForSelector(W+' .fl-dirs li[dir]');
    assert.equal(await page.isVisible(W+' [data-act="restore"]'),true,'زرار الاسترجاع للمالك');
    await page.click(W+' [data-act="restore"]');
    await page.waitForSelector(P+' tbody tr[data-k]');
    // الأحدث الأول، بالتاريخ والحجم والمكان
    assert.deepEqual(await rows(),['2026-12-04 10:00 | 1.5 ميجا | D:\\AgzaBackups','2026-12-03 10:00 | 1.4 ميجا | D:\\AgzaBackups، E:\\Copy']);
    assert.equal(await sel(),0);
    assert.match(await page.textContent(P+' .fl-rnote'),/كل اللي اتسجل بعد وقت النسخة \(ولحد ما الاسترجاع يخلص\) هيروح من الدفتر/);
    assert.equal(await page.isDisabled(P+' [data-go]'),false);
    await shot('agza-restore-1366');

    // الأسهم بتختار، وEnter = استرجاع بسؤالين، والطلب باسم الملف
    await page.keyboard.press('ArrowDown');
    assert.equal(await sel(),1);
    await page.keyboard.press('Enter');
    await page.waitForSelector(Q);
    assert.match(await page.textContent(Q+' .sa-qtext'),/متأكد من استرجاع النسخة اللى اتعملت 2026-12-03 10:00؟ كل اللى اتسجل بعدها هيروح من الدفتر/);
    await page.click(Q+' [data-yes]');
    await page.waitForFunction(s=>/الاسترجاع بياخد كام دقيقة، وأي حاجة تتسجل لحد ما يخلص هتروح هي كمان/.test((document.querySelector(s)||{}).textContent||''),Q+' .sa-qtext');
    assert.equal(db.asked,null,'لسه ماتطلبش');
    await page.click(Q+' [data-yes]');
    // كلمة السر الخاصة بالعملية: فاضية، غلط (في نفس الشباك ومفيش طلب)، وبعدين صح بـEnter
    const K=W+' .sa-pop[aria-label="كلمة السر"]';
    await page.waitForSelector(K+' [data-op-pass]');
    assert.equal(await page.textContent(K+' .sa-f span'),'ادخل كلمة السر الخاصة بهذه العملية');
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('data-op-pass')),'','المؤشر في الخانة');
    await page.keyboard.press('Enter');assert.equal(await page.textContent(K+' .sa-err'),'ادخل كلمة السر الخاصة بهذه العملية');
    await page.keyboard.type('wrong-pass-1');await page.keyboard.press('Enter');
    await page.waitForFunction(s=>(document.querySelector(s)||{}).textContent==='كلمة السر المدخلة خطأ، حاول مرة اخرى',K+' .sa-err');
    assert.equal(db.asked,null,'لسه ماتطلبش');
    await shot('agza-restore-pass-1366');
    await page.keyboard.type('test-pass-1');await page.keyboard.press('Enter');
    await page.waitForSelector(K,{state:'detached'});
    await waitState(/اتطلب استرجاع نسخة 2026-12-03 10:00: هيبدأ في خلال دقيقتين/);
    assert.equal(db.asked,'Agza_2026-12-03_1000.dump');
    assert.equal(await page.isDisabled(P+' [data-go]'),true,'مفيش طلب تاني وهو مستني');
    await waitState(/يتم الان استرجاع قاعدة البيانات \(نسخة 2026-12-03 10:00\)/);
    await shot('agza-restore-running-1366');
    // الدفتر بيقف ثواني وقت التبديل: مفيش غلط على الشاشة، وبيكمل يسأل لحد ما يخلص
    await waitState(/آخر استرجاع \(2026-12-10 12:01\): تم: الدفتر رجع لنسخة 2026-12-03 10:00/);
    assert.equal(await page.textContent(P+' .sa-err'),'','وقفة الدفتر ماطلعتش غلط');
    assert.ok(db.polls>=4,'سأل لحد ما خلص: '+db.polls);
    assert.equal(await page.isDisabled(P+' [data-go]'),false);
    const n=db.polls;await page.waitForTimeout(5600);assert.equal(db.polls,n,'بعد ما خلص بطّل يسأل');
    await shot('agza-restore-done-1366');
    await page.keyboard.press('Escape');
    await page.waitForSelector(P,{state:'detached'});
    assert.equal(await page.isVisible(W+' .fl-dirs'),true,'رجع لشاشة النسخ');

    // عرض 412 (الموبايل)
    await page.setViewportSize({width:412,height:860});
    await page.click(W+' [data-act="restore"]');
    await page.waitForSelector(P+' tbody tr[data-k]');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=412),true,'مفيش سكرول بالعرض');
    await shot('agza-restore-412');
    await page.keyboard.press('Escape');
    await page.setViewportSize({width:1366,height:768});

    // المشرف: شاشة النسخ آه، الاسترجاع لأ
    const ctx2=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx2);
    const p2=await ctx2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'mona','test-pass-2');
    await p2.keyboard.press('Shift+F9');
    await p2.waitForSelector(W+' .fl-dirs li[dir]');
    await p2.waitForFunction(s=>{const b=document.querySelector(s);return b&&b.hidden},W+' [data-act="restore"]');
    assert.equal(await p2.isVisible(W+' [data-act="restore"]'),false,'المشرف مايشوفش زرار الاسترجاع');

    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html «استرجاع نسخة احتياطية» like PharmaFly: owner button in Shift+F9, newest first, arrows + Enter, two asks, operation password (the owner own one, wrong stays in the window), request by file name, waiting → running → books down a few seconds → done, manager cannot, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error('FAIL',e);process.exit(1)});
