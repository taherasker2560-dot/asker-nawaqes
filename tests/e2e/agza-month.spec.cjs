// «أجزا» المرحلة 3 (2026-12-07): «نتيجة المبيعات الشهرية» (Ctrl+G). الدفتر (/rest/v1) مزيّف بأرقام مصنوعة: مفيش PostgreSQL ولا طلب بره.
// بيجرب: الشهر الحالي لوحده، أماكن الأيام (الأسبوع من السبت)، المجموع والمتوسط، «عدد الفواتير»، تغيير الشهر ونوع البيع،
// الطباعة، الصيدلي مايفتحهاش، وعرض 412 من غير سحب بالعرض. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={calls:[]};
  // يناير 2031 أوله أربعاء (4 خانات فاضية قبله)، و«الشهر الحالي» في الدفتر المزيّف
  const month=(y,m,kind)=>{
    const days=(y===2031&&m===1)?(kind==='credit'?[{d:2,amount:50,n:1}]:[{d:1,amount:91000.5,n:4},{d:2,amount:123456.75,n:6},{d:15,amount:999.75,n:2}]):[];
    const sum=k=>days.reduce((a,d)=>a+d[k],0);
    const hours=(y===2031&&m===1&&kind==='all')?[{h:0,amount:500,n:1},{h:9,amount:999.75,n:2},{h:21,amount:213957.25,n:9}]:[];
    return {year:y,month:m,kind,today:'2031-01-15',first_year:2029,days,hours,total:sum('amount'),n:sum('n'),active_days:days.length};
  };
  async function handle(route){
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
    if(p==='/rpc/month_sales'){db.calls.push(body);if(db.hold)await db.hold;return json(200,month(body.p_year||2031,body.p_month||1,body.p_kind||'all'))}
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
    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const total=t=>page.waitForFunction(x=>(document.querySelector('#msTotal')||{}).textContent===x,t);
    const day=d=>page.textContent(`.ms-day[data-d="${d}"] b`);
    await login(page,'taher','test-pass-1');
    await page.keyboard.press('Control+KeyG');
    assert.match(await page.textContent('.ag-win-bar b'),/نتيجة المبيعات الشهرية/);
    await total('215,457.00');
    assert.deepEqual(db.calls[0],{p_kind:'all'},'أول فتح من غير شهر: الدفتر بيقول الشهر الحالي');
    assert.equal(await page.inputValue('#msMonth'),'1');assert.equal(await page.inputValue('#msYear'),'2031');
    assert.deepEqual(await page.$$eval('#msYear option',o=>o.map(x=>x.value)),['2031','2030','2029']);
    assert.equal(await page.$$eval('.ms-days > div',d=>d.length),4+31,'4 خانات فاضية قبل أول الشهر (أربعاء)');
    assert.equal(await page.$$eval('.ms-blank',d=>d.length),4);
    assert.equal(await day(1),'91,000.50');assert.equal(await day(3),'');
    assert.equal(await page.getAttribute('.ms-day.today','data-d'),'15');
    assert.equal(await page.textContent('#msAvg'),'71,819.00','المجموع على 3 أيام فيها حركة');
    // السبت أول عمود على اليمين: يوم 4 (سبت) أبعد يمين من يوم 3 (جمعة)
    const x=async d=>(await page.locator(`.ms-day[data-d="${d}"]`).boundingBox()).x;
    assert.ok(await x(4)>await x(3));
    const save=await page.locator('.ms [data-act="exit"]').boundingBox();
    assert.ok(save.y+save.height<=768,'«خروج» باين على 1366×768');
    if(shots)await page.screenshot({path:path.join(shots,'agza-month-1366.png')});

    // «عدد الفواتير»: من غير طلب جديد
    const before=db.calls.length;
    await page.selectOption('#msShow','n');await total('12');
    assert.equal(await day(2),'6');assert.equal(await page.textContent('#msAvg'),'4');
    assert.equal(db.calls.length,before);
    await page.selectOption('#msShow','amount');await total('215,457.00');
    // «ساعات البيع» (زي فارما فلاي): مربع لكل ساعة فيه المبلغ وعدد الفواتير، والساعة الأكتر متعلّمة، من غير طلب جديد
    await page.selectOption('#msShow','hours');await page.waitForSelector('#msHours:not([hidden])');
    assert.equal(await page.isVisible('#msDays'),false);assert.equal(await page.isVisible('#msWeek'),false);
    assert.equal(await page.$$eval('.ms-hour',d=>d.length),24);
    assert.equal(await page.textContent('.ms-hour[data-h="21"] b'),'213,957.25');
    assert.equal(await page.textContent('.ms-hour[data-h="21"] span'),'9 م');assert.equal(await page.textContent('.ms-hour[data-h="0"] span'),'12 ص');
    assert.equal(await page.textContent('.ms-hour[data-h="9"] small'),'2 فاتورة');assert.equal(await page.textContent('.ms-hour[data-h="5"] b'),'');
    assert.equal(await page.getAttribute('.ms-hour.best','data-h'),'21');
    assert.equal(await page.textContent('#msTotal'),'215,457.00');assert.equal(await page.textContent('#msAvg'),'213,957.25');assert.equal(await page.textContent('#msAvgLabel'),'أكتر ساعة بيع (9 م)');
    assert.match(await page.textContent('#msTitle'),/ساعات البيع/);
    assert.equal(db.calls.length,before);
    if(shots)await page.screenshot({path:path.join(shots,'agza-month-hours-1366.png')});
    await page.selectOption('#msShow','amount');await total('215,457.00');
    assert.equal(await page.isVisible('#msDays'),true);assert.equal(await page.isVisible('#msHours'),false);

    // نوع البيع والشهر: طلب جديد
    await page.selectOption('#msKind','credit');await total('50.00');
    assert.deepEqual(db.calls.at(-1),{p_kind:'credit',p_year:2031,p_month:1});
    await page.selectOption('#msMonth','2');await total('0.00');
    assert.match(await page.textContent('#msMsg'),/مفيش مبيعات/);

    // «طباعة» بتطبع الشاشة وبترجع زي ما كانت
    await page.evaluate(()=>{window.__printed=[];window.print=()=>window.__printed.push(document.body.className+'|'+document.querySelector('.ms').className)});
    await page.click('.ms [data-act="print"]');
    assert.deepEqual(await page.evaluate(()=>window.__printed.map(s=>[/cd-printing/.test(s),/cd-print\b/.test(s.split('|')[1])])),[[true,true]]);
    assert.equal(await page.evaluate(()=>/cd-printing/.test(document.body.className)),false);
    // «طباعة» والشهر الجديد لسه بيتحسب: مابتطبعش أرقام الشهر اللي قبله
    let free;db.hold=new Promise(r=>{free=r});await page.selectOption('#msMonth','1');await page.click('.ms [data-act="print"]');
    assert.match(await page.textContent('#msMsg'),/لسه بحسب… استنى/);assert.equal(await page.evaluate(()=>window.__printed.length),1);
    db.hold=null;free();await total('50.00');await page.click('.ms [data-act="print"]');assert.equal(await page.evaluate(()=>window.__printed.length),2);
    await page.click('.ms [data-act="exit"]');await page.waitForSelector('.ag-win',{state:'detached'});
    await ctx.close();

    // الصيدلي
    const c2=await newCtx(),p2=await c2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'phar','test-pass-3');await p2.keyboard.press('Control+KeyG');
    assert.match(await p2.textContent('.ag-win-body'),/للمالك والمدير/);
    await c2.close();

    // الموبايل
    const c3=await newCtx(412,860),p3=await c3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'taher','test-pass-1');await p3.keyboard.press('Control+KeyG');
    await p3.waitForFunction(()=>(document.querySelector('#msTotal')||{}).textContent==='215,457.00');
    assert.deepEqual(await p3.evaluate(()=>[document.documentElement.scrollWidth<=412,
      [...document.querySelectorAll('.ms-day b')].every(b=>b.scrollWidth<=b.parentElement.clientWidth)]),[true,true],'مفيش رقم طالع بره خانته');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-month-412.png'),fullPage:true});
    await p3.selectOption('#msShow','hours');await p3.waitForSelector('#msHours:not([hidden])');
    assert.deepEqual(await p3.evaluate(()=>[document.documentElement.scrollWidth<=412,
      [...document.querySelectorAll('.ms-hour b')].every(b=>b.scrollWidth<=b.parentElement.clientWidth)]),[true,true],'ساعات البيع على الموبايل');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-month-hours-412.png'),fullPage:true});
    await c3.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html monthly sales (Ctrl+G): calendar from Saturday, totals, count view, sales hours, filters, print, role, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
