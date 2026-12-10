// «أجزا» (2026-12-10): «ادوات ادارية للصيانة» (Shift+Ctrl+F1) زي فارما فلاي (AdminUtilities). الدفتر (/rest/v1) مزيّف في الذاكرة بأرقام مصنوعة:
// مفيش PostgreSQL ولا أي طلب بره. بيجرب: قايمة فارما فلاي بترتيبها، اللي مش في أجزا بيقول ليه، تحديث البيانات بسؤال، الموبايلات القديمة
// بتتعرض الأول وبعدين تتعدل، الأرصدة السالبة، المالك بس، وعرض 412. AGZA_SHOTS=<فولدر> = صور.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
const clone=x=>JSON.parse(JSON.stringify(x));

function fakeBooks(){
  const db={stats:0,neg:0,armed:false,mobApplied:0};
  const users={'taher':['test-pass-1','tok-owner','owner','مالك تجربة'],'sami':['test-pass-2','tok-sami','pharmacist','صيدلى تجربة']};
  const LIST=[{kind:'عميل',who:'عميل تجربة',old:'20109876543',new:'201009876543',taken:false},{kind:'عميل',who:'عميل تاني تجربة',old:'20123456789',new:'201223456789',taken:true}];
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){const x=users[body.username];if(!x||x[0]!==body.password)return json(401,{error:'غلط'});return json(200,{token:x[1],name:x[3],role:x[2],menus:null,perms:{}})}
    const who=Object.values(users).find(x=>auth==='Bearer '+x[1]);
    if(!who)return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/my_access')return json(200,{name:who[3],role:who[2],menus:null,perms:{}});
    if(p==='/rpc/log_out')return json(200,true);
    if(p==='/rpc/fix_negative_batches'){if(!db.armed)return json(200,{negative:0,fixed:0,nos:[]});db.neg++;return json(200,{negative:3,fixed:2,nos:[]})}
    if(who[2]!=='owner')return json(403,{message:'مش مسموح'});
    if(p==='/rpc/admin_refresh_stats'){db.stats++;return json(200,{tables:120,ms:900})}
    if(p==='/rpc/admin_mobiles'){
      if(body.p_apply){db.mobApplied++;return json(200,{count:2,taken:1,applied:1,list:[]})}
      return json(200,db.mobApplied?{count:0,taken:0,applied:0,list:[]}:{count:2,taken:1,applied:0,list:LIST});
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
    const route=async ctx=>ctx.route(/^https?:\/\//,r=>{const u=new URL(r.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(r);
      if(u.hostname==='127.0.0.1')return r.continue();return r.abort()});
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx);
    const page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png')})};
    const login=async(pg,u,p)=>{await pg.goto(base+'agza.html');await pg.waitForSelector('#login:not(.hidden)');
      await pg.fill('#loginUser',u);await pg.fill('#loginPass',p);await pg.click('#loginForm button[type=submit]');await pg.waitForSelector('#app:not(.hidden)')};
    const W='.ag-win[data-kind="admintools"]';
    const msg=()=>page.textContent(W+' #tlMsg');
    const sel=()=>page.$eval(W+' .adm-list tr.on',e=>Number(e.getAttribute('data-k')));
    const runOff=()=>page.$eval(W+' [data-act="run"]',b=>b.disabled||b.classList.contains('is-off')||b.getAttribute('aria-disabled')==='true');
    const ask=async re=>{await page.waitForSelector(W+' .sa-pop[aria-label="تأكيد"]');assert.match(await page.textContent(W+' .sa-pop[aria-label="تأكيد"] .sa-qtext'),re)};
    const waitMsg=re=>page.waitForFunction(r=>new RegExp(r).test((document.querySelector('.ag-win[data-kind="admintools"] #tlMsg')||{}).textContent||''),re.source);

    await login(page,'taher','test-pass-1');
    // Shift+Ctrl+F1 زي فارما فلاي
    await page.keyboard.press('Control+Shift+F1');
    await page.waitForSelector(W+' .adm-list tbody tr[data-k]');
    const rows=await page.$$eval(W+' .adm-list tbody tr',r=>r.map(x=>x.cells[0].textContent.trim()+(x.hasAttribute('data-run')?' ▶':'')));
    assert.equal(rows.length,14,'نفس قايمة فارما فلاي');
    assert.deepEqual(rows.filter(r=>r.endsWith('▶')),['عمل تحديث لبيانات للبرنامج ▶','تعديل ارقام الموبايلات المسجلة حسب الانظمة الجديدة ▶','ادخال اصناف من ملف اكسل ▶','محاولة تعديل الارصدة السالبة ▶']);
    assert.equal(rows[0],'ادخال جملة SQL على قاعدة البيانات');
    await shot('agza-admintools-1366');

    // اللي مش في أجزا: «تنفيذ» مقفول، و Enter بيقول ليه
    assert.equal(await sel(),0);assert.equal(await runOff(),true);
    await page.keyboard.press('Enter');
    assert.equal(await msg(),'ادخال جملة SQL على قاعدة البيانات: مش في أجزا عمدًا: جملة واحدة غلط بتبوظ الدفتر ومالهاش رجوع');
    // تحديث بيانات البرنامج
    await page.keyboard.press('ArrowDown');assert.equal(await sel(),1);assert.equal(await runOff(),false);
    await page.keyboard.press('Enter');await ask(/^متأكد من «عمل تحديث لبيانات للبرنامج»؟$/);await page.keyboard.press('KeyN');
    assert.equal(db.stats,0,'«لا» مابيعملش حاجة');
    await page.keyboard.press('Enter');await ask(/عمل تحديث لبيانات للبرنامج/);await page.keyboard.press('KeyY');
    await waitMsg(/اتحدثت/);assert.equal(await msg(),'اتحدثت بيانات البرنامج: 120 جدول');assert.equal(db.stats,1);

    // الموبايلات القديمة: بيوري الأول وبعدين «تعديل»
    await page.click(W+' .adm-list tr[data-k="9"] td');assert.equal(await sel(),9);
    await page.click(W+' [data-act="run"]');
    await page.waitForSelector(W+' .sa-pop .adm-mob');
    assert.match(await page.textContent(W+' .sa-pop .sa-qtext'),/^2 رقم قديم \(1 منهم رقمه الجديد لعميل تاني فهيفضل زي ما هو\):$/);
    assert.deepEqual(await page.$$eval(W+' .adm-mob tbody tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | '))),
      ['عميل | عميل تجربة | 20109876543 | 201009876543','عميل | عميل تاني تجربة | 20123456789 | متاخد']);
    await shot('agza-admintools-mobiles-1366');
    assert.equal(db.mobApplied,0,'العرض بس لحد ما يدوس «تعديل»');
    await page.keyboard.press('Enter');
    await waitMsg(/اتعدل/);assert.equal(await msg(),'اتعدل 1 رقم للنظام الجديد، و1 فضلوا زي ما هما');assert.equal(db.mobApplied,1);
    // مرة تانية: مفيش قديم
    await page.click(W+' [data-act="run"]');await waitMsg(/مفيش أرقام/);
    assert.equal(await msg(),'مفيش أرقام موبايل قديمة: كل الأرقام على النظام الجديد');

    // محاولة تعديل الأرصدة السالبة (دبل كليك)
    db.armed=true;
    await page.dblclick(W+' .adm-list tr[data-k="13"] td');await ask(/محاولة تعديل الارصدة السالبة/);await page.keyboard.press('KeyY');
    await waitMsg(/عدد المدخلات/);assert.equal(await msg(),'عدد المدخلات ولها أرصدة سالبة: 3 · عدد المدخلات التى تم ضبطها: 2');assert.equal(db.neg,1);
    db.armed=false;

    // الموبايل (412)
    await page.setViewportSize({width:412,height:860});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'مفيش سكرول بالعرض');
    await shot('agza-admintools-412');

    // الصيدلي: للمالك بس
    const ctx2=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});await route(ctx2);
    const p2=await ctx2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'sami','test-pass-2');await p2.keyboard.press('Control+Shift+F1');
    await p2.waitForSelector('.ag-win[data-kind="admintools-denied"]');
    assert.match(await p2.textContent('.ag-win[data-kind="admintools-denied"]'),/الشاشة دي للمالك بس/);
    assert.equal(db.stats,1);

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html «ادوات ادارية للصيانة» like PharmaFly: Shift+Ctrl+F1, PharmaFly\'s list, what is not in Agza says why, refresh stats, old mobiles shown then fixed, negative stock, owner only, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
