// «أجزا» (2026-12-13): التصميمات («ملكي» الأساسي + الأربعة) والألوان (looks.css + device.js). الدفتر (/rest/v1) مزيّف فاضي: مفيش PostgreSQL ولا طلب بره.
// بيجرب لكل تصميم على 1366×768: الهيدر/العمود/الشريط في مكانهم، شاشة البيع على قد الشاشة وأعمدة فارما فلاي زي ما هي، مفيش سحب بالعرض،
// وعلى 412 مفيش حاجة طالعة بره. «كاشير عصري»: الإجمالي في العمود الغامق على شمال الجدول. «شريط أوامر»: بنود التبويب ظاهرة، والدوسة
// على تبويب تاني بتغيّرها. «شريط جانبي»: القوايم عمود على اليمين والقايمة بتفتح على شماله. AGZA_SHOTS=<فولدر> = صور.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
function books(route){
  const u=new URL(route.request().url()),p=u.pathname.replace(/^\/rest\/v1/,'');
  const json=j=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(j)});
  if(p==='/rpc/login')return json({token:'tok-1',name:'مالك تجربة',role:'owner'});
  if(p==='/settings')return json([{pharmacy_name:'صيدلية تجربة'}]);
  if(p==='/v_about')return json([{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
  if(p==='/rpc/receipt_info')return json({pharmacy_name:'صيدلية تجربة',lines:['','','','',''],pay_methods:[]});
  if(p.startsWith('/rpc/'))return json(null);
  return json([]);
}
const COLS=['م','الكود','اسم الصنف','الكمية','أجزاء','سعر البيع','خصم','تاريخ الصلاحية','Vat','المجموع'];

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  const open=async(design,w,h,color='calmsky',saved=true)=>{
    const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo'});
    if(saved)await c.addInitScript(([d,col])=>localStorage.setItem('agza.device.look',JSON.stringify({v:2,skin:'blue',opacity:0,multi:true,tips:true,design:d,color:col,own:'#217bab',touch:'gold'})),[design,color]);
    await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books(route);
      if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
    const page=await c.newPage();page.on('pageerror',e=>errs.push(design+': '+e.message));
    await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','demo');await page.fill('#loginPass','demo-pass');await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#app:not(.hidden)');
    return {c,page};
  };
  const box=(page,s)=>page.$eval(s,e=>{const b=e.getBoundingClientRect();return {x:Math.round(b.left),r:Math.round(b.right),y:Math.round(b.top),b:Math.round(b.bottom),w:Math.round(b.width),h:Math.round(b.height)}});
  try{
    for(const d of ['royal','classic','side','pos','ribbon']){
      const {c,page}=await open(d,1366,768);
      assert.equal(await page.evaluate(x=>document.documentElement.classList.contains('ag-d-'+x),d),true,d+': class على <html>');
      assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.ag-emb')).display!=='none'),true,d+': شعار «أ»');
      const top=await box(page,'.ag-top');
      if(d==='side'){
        assert.ok(top.r>=1350&&top.h===768&&top.w<260,d+': القوايم عمود على اليمين بطول الشاشة '+JSON.stringify(top));
        const desk=await box(page,'#desk');assert.ok(desk.r<=top.x+1,d+': الشغل على شمال العمود');
      }else{
        assert.ok(top.y===0&&top.w>=1340,d+': الهيدر فوق بعرض الشاشة');
      }
      if(shots)await page.screenshot({path:path.join(shots,`agza-look-${d}-home-1366.png`)});
      // القايمة
      await page.click('.ag-menu[data-menu="6"] .ag-menu-btn');
      const drop=await box(page,'.ag-menu[data-menu="6"] > .ag-drop');
      assert.ok(drop.b<=768,d+': «تقارير» كلها جوه الشاشة '+JSON.stringify(drop));
      if(d==='side')assert.ok(drop.r<=top.x+1,d+': القايمة على شمال العمود');
      if(d==='ribbon'){
        assert.ok(drop.w>1000&&drop.y>=top.y,d+': البنود في شريط بعرض الشاشة');
        await page.click('.ag-menu[data-menu="1"] .ag-menu-btn');
        assert.equal(await page.isVisible('.ag-menu[data-menu="1"] > .ag-drop'),true);assert.equal(await page.isVisible('.ag-menu[data-menu="6"] > .ag-drop'),false,'تبويب واحد ظاهر');
        await page.mouse.click(700,500);
        assert.equal(await page.isVisible('.ag-menu[data-menu="1"] > .ag-drop'),true,'الشريط فاضل ظاهر بعد ما القايمة اتقفلت');
        assert.equal((await page.$eval('.ag-menu[data-menu="1"] .ag-item[data-kind="items"]',e=>getComputedStyle(e,'::before').maskImage||getComputedStyle(e,'::before').webkitMaskImage)).startsWith('url('),true,'أيقونة البند');
      }else{
        await page.keyboard.press('Escape');await page.mouse.click(700,600);
      }
      // البيع
      await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
      assert.deepEqual(await page.$$eval('.sa-grid thead th',t=>t.map(x=>x.textContent.trim())),COLS,d+': أعمدة فارما فلاي');
      const win=await box(page,'.ag-win[data-kind="sales"]'),grid=await box(page,'.sa-grid'),keys=await box(page,'.sa-keys');
      assert.ok(win.b<=768&&keys.b<=768,d+': الفاتورة على قد الشاشة '+JSON.stringify({win,keys}));
      assert.ok(grid.h>=(d==='ribbon'?250:330),d+': مساحة الأصناف '+grid.h);
      if(d==='pos'){
        const side=await box(page,'.sa-under');
        assert.ok(side.r<=grid.x&&side.h>grid.h,d+': الإجمالي عمود على شمال الجدول '+JSON.stringify({side,grid}));
        assert.equal((await page.$eval('.sa-under',e=>getComputedStyle(e).backgroundImage)).startsWith('linear-gradient'),true);
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,d+': مفيش سحب بالعرض');
      if(shots)await page.screenshot({path:path.join(shots,`agza-look-${d}-sale-1366.png`)});
      await c.close();
      // الموبايل
      const m=await open(d,412,860);
      await m.page.keyboard.press('Control+KeyS');await m.page.waitForSelector('#saCode');
      assert.equal(await m.page.evaluate(()=>document.documentElement.scrollWidth<=412),true,d+': 412 من غير سحب بالعرض');
      if(shots)await m.page.screenshot({path:path.join(shots,`agza-look-${d}-sale-412.png`)});
      await m.c.close();
    }
    // «ملكي» هو الأساسي: جهاز مفيش عليه شكل محفوظ، أو محفوظ عليه تصميم قبل 12-13 (من غير v)، بيفتح عليه
    for(const old of [null,{skin:'blue',design:'side',color:'emerald'}]){
      const c=await browser.newContext({viewport:{width:1536,height:864},timezoneId:'Africa/Cairo'});
      if(old)await c.addInitScript(o=>localStorage.setItem('agza.device.look',JSON.stringify(o)),old);
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
      const page=await c.newPage();page.on('pageerror',e=>errs.push('default: '+e.message));
      await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('ag-d-royal')),true,'«ملكي» الأساسي '+JSON.stringify(old));
      if(old)assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--accent')),'#00796b','اللون المحفوظ فضل');
      // «استايل عام فى كل شاشات البرنامج»: شاشة الدخول كمان (خلفية غامقة باللون وكارت ببرواز دهب)
      assert.match(await page.$eval('.ag-login',e=>getComputedStyle(e).backgroundImage),/linear-gradient/,'الدخول بشكل «ملكي»');
      await page.fill('#loginUser','demo');await page.fill('#loginPass','demo-pass');await page.click('#loginForm button[type=submit]');
      await page.waitForSelector('#app:not(.hidden)');
      // على الشاشة العريضة: شباك البيع على الشمال، والاسم والساعة والمفاتيح ظاهرين على يمينه زي فارما فلاي
      await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
      const side=await box(page,'#homeSide'),win=await box(page,'.ag-win[data-kind="sales"]');
      assert.ok(side.w>200&&win.r<=side.x,'اللوحة جنب البيع '+JSON.stringify({side,win}));
      assert.ok(win.b<=864,'الفاتورة على قد الشاشة');
      if(shots)await page.screenshot({path:path.join(shots,'agza-look-royal-sale-1536.png')});
      await c.close();
    }
    // اللون بيتغير في كل حتة: الراس والسطر المتعلّم ولون شريط الموبايل
    const {c,page}=await open('classic',1366,768,'emerald');
    assert.equal(await page.$eval('.ag-top',e=>getComputedStyle(e).backgroundColor),'rgb(0, 121, 107)');
    assert.equal(await page.getAttribute('meta[name="theme-color"]','content'),'#00796b');
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    assert.equal(await page.$eval('.ag-win > .ag-win-bar',e=>getComputedStyle(e).backgroundColor),'rgb(0, 121, 107)');
    await c.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html designs (royal default, classic, side, pos, ribbon) + colours: layout, PharmaFly columns, invoice fits 1366x768, 412, royal side panel at 1536');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
