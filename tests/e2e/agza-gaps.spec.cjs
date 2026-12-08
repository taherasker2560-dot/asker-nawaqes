// «أجزا» (2026-12-08): «فجوات الترقيم» (مبيعات) وتنبيهها على الشاشة الرئيسية. الدفتر (/rest/v1) مزيّف بأرقام مصنوعة: مفيش PostgreSQL ولا طلب بره.
// بيجرب: التنبيه بيفتح الشاشة، المربعات التلاتة (البيع/المرتجع/فارما فلاي)، الرقم الناقص بالأحمر واللي قبله واللي بعده ووقتهم،
// الفلترة بالنوع والسنة، «ضاعت» مش «اتمسحت»، الدفتر السليم أخضر ومن غير تنبيه، اكسل وطباعة، الصيدلي مايشوفهاش، وعرض 412. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={calls:[],clean:false};
  const gaps=()=>db.clean?{agza:[],counts:{sale:0,return:0},pf:[],pf_missing:0,today:'2031-01-15'}:{
    agza:[
      {kind:'sale',year:2031,from:121,to:122,before_no:'S-2031-000120',before_at:'2031-01-14T18:05:00+02:00',after_no:null,after_at:null},
      {kind:'return',year:2031,from:7,to:7,before_no:'SR-2031-000006',before_at:'2031-01-10T11:00:00+02:00',after_no:'SR-2031-000008',after_at:'2031-01-12T20:30:00+02:00'}],
    counts:{sale:2,return:1},
    pf:[{from:90005,to:90005,before_at:'2031-01-13T23:01:00+02:00',after_at:'2031-01-13T23:09:00+02:00'},
        {from:40001,to:40002,before_at:'2029-06-01T10:00:00+03:00',after_at:'2029-06-01T10:40:00+03:00'}],   // الصيف: +03:00
    pf_missing:3,today:'2031-01-15'};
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
    if(p==='/rpc/gap_alert'){
      if(auth!=='Bearer tok-owner')return json(200,null);
      return json(200,db.clean?{agza:0,pf_week:0}:{agza:3,pf_week:1});
    }
    if(p==='/rpc/number_gaps'){db.calls.push(body);
      if(auth!=='Bearer tok-owner')return json(403,{message:'مش مسموح: دورك (pharmacist) مايقدرش يعمل كده'});
      return json(200,gaps())}
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const books=fakeBooks(),db=books.db;
    const newCtx=async(w=1366,h=768)=>{const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo',acceptDownloads:true});
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,p)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const menu=(page,text,m=2)=>page.evaluate(([t,i])=>{document.querySelector(`.ag-menu[data-menu="${i}"] .ag-menu-btn`).click();
      [...document.querySelectorAll(`.ag-menu[data-menu="${i}"] .ag-item`)].find(b=>b.textContent.includes(t)).click()},[text,m]);
    const rowsText=page=>page.$$eval('.gp-grid tbody tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | ')));

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');
    // التنبيه على الشاشة الرئيسية
    await page.waitForSelector('.ag-gapwarn');
    const warn=await page.textContent('.ag-gapwarn');
    assert.match(warn,/3 أرقام ناقصة في ترقيم البيع والمرتجع/);assert.match(warn,/· تذكرة فارما فلاي ضاعت قبل الحفظ آخر 7 أيام/);
    assert.doesNotMatch(warn,/اتمسح/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-gaps-home-1366.png')});
    await page.click('.ag-gapwarn');
    await page.waitForSelector('.gp-grid tbody tr[data-kind]');
    assert.match(await page.textContent('.ag-win-bar b'),/فجوات الترقيم/);
    assert.deepEqual(db.calls[0],{p:{}});
    // المربعات
    const facts=await page.$$eval('#gpFacts > div',d=>d.map(x=>[x.className,x.textContent]));
    assert.deepEqual(facts.map(f=>f[0]),['gp-bad','gp-bad','gp-bad']);
    assert.match(facts[0][1],/ترقيم البيعرقمين ناقصين/);assert.match(facts[1][1],/ترقيم المرتجعرقم واحد ناقص/);
    assert.match(facts[2][1],/3 تذاكر ضاعت قبل الحفظالسنة دي 1/);
    assert.equal(await page.isVisible('#gpOk'),false);
    // الصفوف: أجزا الأول، بعدين فارما فلاي (الأحدث الأول)
    const rows=await rowsText(page);
    assert.deepEqual(rows,[
      'البيع | S-2031-000121 → 000122 (رقمين) | S-2031-000120 | 2031-01-14 18:05 | مفيش بعده | — | اتاخد رقم ومستنده مش في الدفتر',
      'المرتجع | SR-2031-000007 | SR-2031-000006 | 2031-01-10 11:00 | SR-2031-000008 | 2031-01-12 20:30 | اتاخد رقم ومستنده مش في الدفتر',
      'تذاكر فارما فلاي | 90005 | 90004 | 2031-01-13 23:01 | 90006 | 2031-01-13 23:09 | ضاعت قبل الحفظ (غالبًا الكهربا قطعت)',
      'تذاكر فارما فلاي | 40001 → 40002 (رقمين) | 40000 | 2029-06-01 10:00 | 40003 | 2029-06-01 10:40 | ضاعت قبل الحفظ (غالبًا الكهربا قطعت)']);
    assert.equal(await page.$eval('.gp-miss',e=>getComputedStyle(e).color),'rgb(180, 83, 42)','الرقم الناقص بالأحمر');
    assert.doesNotMatch(await page.textContent('.gp'),/اتمسح/,'فارما فلاي مابيمسحش: «ضاعت»');
    // «من → لحد» بيتقري من الشمال لليمين: الرقم الأول على الشمال (الصفحة RTL)
    assert.deepEqual(await page.$$eval('.gp-miss',cells=>cells.filter(c=>c.textContent.includes('→')).map(c=>{
      const t=c.firstChild,s=t.textContent,box=i=>{const r=document.createRange();r.setStart(t,i);r.setEnd(t,i+1);return r.getBoundingClientRect().left};
      return box(0)<box(s.indexOf('→')+2)})),[true,true]);
    const exit=await page.locator('.gp [data-act="exit"]').boundingBox();
    assert.ok(exit.y+exit.height<=768,'«خروج» باين على 1366×768');
    if(shots)await page.screenshot({path:path.join(shots,'agza-gaps-1366.png')});
    // الفلترة
    assert.deepEqual(await page.$$eval('#gpYear option',o=>o.map(x=>x.value)),['all','2031','2029']);
    await page.selectOption('#gpKind','pf');assert.equal((await rowsText(page)).length,2);
    await page.selectOption('#gpYear','2029');assert.deepEqual((await rowsText(page)).map(r=>r.split(' | ')[1]),['40001 → 40002 (رقمين)']);
    await page.selectOption('#gpKind','return');assert.deepEqual(await rowsText(page),['مفيش فجوات هنا']);
    await page.selectOption('#gpKind','all');await page.selectOption('#gpYear','2031');assert.equal((await rowsText(page)).length,3);
    assert.equal(db.calls.length,1,'الفلترة من غير طلب جديد');
    // اكسل وطباعة
    const [dl]=await Promise.all([page.waitForEvent('download'),page.click('.gp [data-act="excel"]')]);
    assert.equal(dl.suggestedFilename(),'فجوات الترقيم '+(await page.evaluate(()=>{const d=new Date(),p=x=>(x<10?'0':'')+x;return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())}))+'.xlsx');
    await page.evaluate(()=>{window.__printed=[];window.print=()=>window.__printed.push(document.body.className+'|'+document.querySelector('.gp').className)});
    await page.click('.gp [data-act="print"]');
    assert.deepEqual(await page.evaluate(()=>window.__printed.map(s=>[/cd-printing/.test(s),/cd-print\b/.test(s.split('|')[1])])),[[true,true]]);
    await page.click('.gp [data-act="exit"]');await page.waitForSelector('.ag-win',{state:'detached'});

    // الدفتر السليم: أخضر، ومن غير تنبيه
    db.clean=true;
    await page.reload();await page.waitForSelector('#app:not(.hidden)');
    await page.waitForFunction(()=>window.__gapChecked||true);
    await page.waitForTimeout(300);
    assert.equal(await page.$('.ag-gapwarn'),null,'مفيش تنبيه');
    await menu(page,'فجوات الترقيم');
    await page.waitForSelector('#gpOk:not([hidden])');
    assert.equal(await page.textContent('#gpOk'),'✓ ترقيم البيع والمرتجع في أجزا سليم: مفيش ولا رقم ناقص');
    assert.deepEqual(await page.$$eval('#gpFacts > div',d=>d.map(x=>x.className)),['gp-good','gp-good','gp-good']);
    assert.deepEqual(await rowsText(page),['مفيش فجوات هنا']);
    await ctx.close();
    db.clean=false;

    // الصيدلي: مفيش تنبيه، والشاشة للمالك والمدير
    const c2=await newCtx(),p2=await c2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'phar','test-pass-3');await p2.waitForTimeout(300);
    assert.equal(await p2.$('.ag-gapwarn'),null);
    await menu(p2,'فجوات الترقيم');
    assert.match(await p2.textContent('.ag-win-body'),/للمالك والمدير/);
    await c2.close();

    // الموبايل
    const c3=await newCtx(412,860),p3=await c3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'taher','test-pass-1');await p3.waitForSelector('.ag-gapwarn');
    assert.ok(await p3.evaluate(()=>document.documentElement.scrollWidth<=412),'التنبيه جوه الشاشة');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-gaps-home-412.png')});
    await p3.click('.ag-gapwarn');await p3.waitForSelector('.gp-grid tbody tr[data-kind]');
    assert.ok(await p3.evaluate(()=>document.documentElement.scrollWidth<=412),'الجدول بيتسحب جوه مكانه بس');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-gaps-412.png'),fullPage:true});
    await c3.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html number gaps: home warning, sale/return/PharmaFly boxes, red missing numbers with neighbours, filters, clean books, excel, print, role, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
