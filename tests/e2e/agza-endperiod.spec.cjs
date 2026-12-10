// «أجزا» (2026-12-10): «انهاء الفترة المالية» (أدوات) زي فارما فلاي (EndOfPeriod). الدفتر (/rest/v1) مزيّف في الذاكرة بفترات وأرقام مصنوعة:
// مفيش PostgreSQL ولا أي طلب بره. بيجرب: الفترات بأرقامها (الشغالة «لسه شغالة» فوق)، «لا» على السؤال الأول مابيقفلش حاجة، السؤالين ← الإنهاء
// ← رسالة بأرقام الفترة اللي اتقفلت والفترة الجديدة فوق، الصيدلي مايفتحهاش، وعرض 412. AGZA_SHOTS=<فولدر> = صور.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.json':'application/json'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
const clone=x=>JSON.parse(JSON.stringify(x));

function fakeBooks(){
  const db={ends:0,periods:[
    {no:2,from:'2026-11-01 09:00',to:null,open:true,days:39,starting_stock:50000,ending_stock:null,net_sales:null,purchases:null,expenses:null,revenues:null},
    {no:1,from:'2026-01-01 09:00',to:'2026-11-01 09:00',open:false,days:304,starting_stock:40000,ending_stock:50000,net_sales:900000.5,purchases:700000,expenses:30000,revenues:1200}]};
  const users={'taher':['test-pass-1','tok-owner','owner','مالك تجربة'],'sami':['test-pass-2','tok-sami','pharmacist','صيدلى تجربة']};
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
    if(p==='/rpc/fix_negative_batches')return json(200,{negative:0,fixed:0,nos:[]});
    if(who[2]!=='owner')return json(403,{message:'مش مسموح'});
    if(p==='/rpc/fiscal_periods_list')return json(200,clone(db.periods));
    if(p==='/rpc/end_fiscal_period'){
      db.ends++;
      const o=db.periods[0];Object.assign(o,{to:'2026-12-10 18:30',open:false,ending_stock:52000,net_sales:123456.5,purchases:98000,expenses:4500,revenues:300});
      db.periods.unshift({no:3,from:'2026-12-10 18:30',to:null,open:true,days:0,starting_stock:52000,ending_stock:null,net_sales:null,purchases:null,expenses:null,revenues:null});
      return json(200,{closed:{from:o.from,to:o.to,net_sales:o.net_sales,purchases:o.purchases,expenses:o.expenses,revenues:o.revenues,starting_stock:o.starting_stock,ending_stock:o.ending_stock,income:23256.5},
        open_since:'2026-12-10 18:30',backup:true,list:clone(db.periods)});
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
    const ctx=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png')})};
    const login=async(pg,u,p)=>{await pg.goto(base+'agza.html');await pg.waitForSelector('#login:not(.hidden)');
      await pg.fill('#loginUser',u);await pg.fill('#loginPass',p);await pg.click('#loginForm button[type=submit]');await pg.waitForSelector('#app:not(.hidden)')};
    const menu=(pg,text,m=5)=>pg.evaluate(([t,i])=>{document.querySelector(`.ag-menu[data-menu="${i}"] .ag-menu-btn`).click();
      [...document.querySelectorAll(`.ag-menu[data-menu="${i}"] .ag-item`)].find(b=>b.textContent.includes(t)).click()},[text,m]);
    const W='.ag-win[data-kind="endperiod"]';
    const rows=()=>page.$$eval(W+' .ep-list tbody tr[data-k]',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | ')));
    const ask=async re=>{await page.waitForSelector(W+' .sa-pop[aria-label="تأكيد"]');assert.match(await page.textContent(W+' .sa-pop[aria-label="تأكيد"] .sa-qtext'),re)};
    const noAsk=()=>page.waitForSelector(W+' .sa-pop[aria-label="تأكيد"]',{state:'detached'});

    await login(page,'taher','test-pass-1');
    await menu(page,'انهاء الفترة المالية');
    await page.waitForSelector(W+' .ep-list tbody tr[data-k]');
    assert.deepEqual(await rows(),['2 | 01/11/2026 09:00 | لسه شغالة | — | — | — | — | 50,000 | —',
      '1 | 01/01/2026 09:00 | 01/11/2026 09:00 | 900,000.5 | 700,000 | 30,000 | 1,200 | 40,000 | 50,000']);
    assert.equal(await page.textContent(W+' .ep-now'),'الفترة المالية الحالية: من 01/11/2026 09:00 (39 يوم)');
    await shot('agza-endperiod-1366');

    // «لا» على السؤال الأول: مفيش حاجة اتقفلت
    await page.click(W+' [data-act="end"]');await ask(/^متأكد من انهاء الفترة المالية الحالية؟$/);await page.keyboard.press('KeyN');await noAsk();
    assert.equal(db.ends,0);
    // السؤالين ← الإنهاء
    await page.click(W+' [data-act="end"]');await ask(/^متأكد من انهاء الفترة المالية الحالية؟$/);await page.keyboard.press('KeyY');
    await ask(/^انت على وشك البدء فى فترة مالية جديدة\. تكمل؟$/);await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>/اتقفلت الفترة/.test((document.querySelector('#tlMsg')||{}).textContent||''));
    assert.equal(db.ends,1);
    assert.equal(await page.textContent(W+' #tlMsg'),'اتقفلت الفترة من 01/11/2026 09:00 لـ 10/12/2026 18:30: صافى المبيعات 123,456.5 · المشتريات 98,000 · المصروفات 4,500 · صافى الدخل 23,256.5. والفترة الجديدة بدأت 10/12/2026 18:30، واتطلبت نسخة احتياطية كاملة');
    assert.deepEqual((await rows()).slice(0,2),['3 | 10/12/2026 18:30 | لسه شغالة | — | — | — | — | 52,000 | —',
      '2 | 01/11/2026 09:00 | 10/12/2026 18:30 | 123,456.5 | 98,000 | 4,500 | 300 | 50,000 | 52,000']);
    assert.equal(await page.textContent(W+' .ep-now'),'الفترة المالية الحالية: من 10/12/2026 18:30 (0 يوم)');
    await page.keyboard.press('ArrowDown');assert.equal(await page.$eval(W+' .ep-list tr.on',e=>e.getAttribute('data-k')),'1','الأسهم بتتنقل');
    await shot('agza-endperiod-done-1366');

    // الموبايل (412)
    await page.setViewportSize({width:412,height:860});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'مفيش سكرول بالعرض');
    await shot('agza-endperiod-412');
    await page.setViewportSize({width:1366,height:768});

    // الصيدلي: الشاشة للمالك والمشرف
    const ctx2=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
    await ctx2.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const p2=await ctx2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'sami','test-pass-2');await menu(p2,'انهاء الفترة المالية');
    await p2.waitForSelector('.ag-win[data-kind="endperiod-denied"]');
    assert.match(await p2.textContent('.ag-win[data-kind="endperiod-denied"]'),/الشاشة دي للمالك والمشرف/);
    assert.equal(db.ends,1);

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html «انهاء الفترة المالية» like PharmaFly: periods with figures, «لا» keeps it, two questions end it, new period on top, pharmacist denied, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
