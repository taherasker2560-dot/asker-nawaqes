// «أجزا» (2026-12-16): تصميم واحد «ملكي» مبسّط (looks.css + device.js). الدفتر (/rest/v1) مزيّف فاضي: مفيش PostgreSQL ولا طلب بره.
// بيجرب: أي تصميم كان محفوظ (حتى الأربعة اللي اتشالوا) بيفتح على «ملكي»، الهيدر وراس الجدول سادة، الشباك بخط رفيع، الإجمالي أحمر
// وأصغر من أكبر مقاس يدخل، شاشة البيع على قد 1366×768 بأعمدة فارما فلاي، 412 من غير سحب، واللوحة جنب البيع على 1536. AGZA_SHOTS=<فولدر> = صور.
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
const COLS=['م','الكود','اسم الصنف','الكمية','أجزاء','سعر البيع','خصم','الصلاحية','Vat','المجموع'];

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
    // أي تصميم كان محفوظ على الجهاز (حتى الأربعة اللي اتشالوا) بيفتح على «ملكي»
    for(const d of ['royal','ribbon','side']){
      const {c,page}=await open(d,1366,768);
      assert.deepEqual(await page.evaluate(()=>['royal','classic','side','pos','ribbon'].filter(x=>document.documentElement.classList.contains('ag-d-'+x))),['royal'],d+': «ملكي» بس');
      await c.close();
    }
    const {c:c1,page}=await open('royal',1366,768);
    assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.ag-emb')).display!=='none'),true,'شعار «أ»');
    const top=await box(page,'.ag-top');
    assert.ok(top.y===0&&top.w>=1340,'الهيدر فوق بعرض الشاشة');
    // الشريط اللي فوق (2026-12-16 «بلون جراي … رصاصي اغمق شوية من سطح البرنامج»): رمادي سادة أغمق سنة من السطح، وكتابته غامقة
    const bar=await page.evaluate(()=>{const t=getComputedStyle(document.querySelector('.ag-top')),b=getComputedStyle(document.body),m=getComputedStyle(document.querySelector('.ag-menu-btn'));
      const L=c=>{const v=c.match(/\d+/g).slice(0,3).map(Number);return (v[0]+v[1]+v[2])/3};return {img:t.backgroundImage,bg:t.backgroundColor,gray:(([r,g,bl])=>Math.max(r,g,bl)-Math.min(r,g,bl)<=12)(t.backgroundColor.match(/\d+/g).map(Number)),
        darker:L(t.backgroundColor)<L(b.backgroundColor)&&L(b.backgroundColor)-L(t.backgroundColor)<=30,ink:L(m.color)<80}});
    assert.deepEqual([bar.img,bar.gray,bar.darker,bar.ink],['none',true,true,true],'الشريط اللي فوق رمادي أغمق سنة من السطح وكتابته غامقة '+JSON.stringify(bar));
    if(shots)await page.screenshot({path:path.join(shots,'agza-look-royal-home-1366.png')});
    // القايمة
    await page.click('.ag-menu[data-menu="6"] .ag-menu-btn');
    const drop=await box(page,'.ag-menu[data-menu="6"] > .ag-drop');
    assert.ok(drop.b<=await page.evaluate(()=>innerHeight),'«تقارير» كلها جوه الشاشة '+JSON.stringify(drop));
    await page.keyboard.press('Escape');await page.mouse.click(700,600);
    // البيع
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    assert.deepEqual(await page.$$eval('.sa-grid thead th',t=>t.map(x=>x.textContent.trim())),COLS,'أعمدة فارما فلاي');
    const win=await box(page,'.ag-win[data-kind="sales"]'),grid=await box(page,'.sa-grid'),keys=await box(page,'.sa-keys');
    assert.ok(Math.max(win.b,keys.b)<=await page.evaluate(()=>innerHeight),'الفاتورة على قد الشاشة '+JSON.stringify({win,keys}));
    assert.ok(grid.h>=330,'مساحة الأصناف '+grid.h);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'مفيش سحب بالعرض');
    // 2026-12-20 «احدد الشاشات … الهيد زى فارما … ترخيمة»: برواز نحاسي، عنوان شريطة، رخام، وزرار قفل أحمر. راس الجدول والزراير سادة و«انهاء» بس بلون البرنامج
    const look=await page.evaluate(async()=>{const cs=s=>getComputedStyle(document.querySelector(s));const w=cs('.ag-win[data-kind="sales"]');
      return {border:w.borderTopWidth,frame:w.borderTopColor,marble:w.backgroundImage.includes('marble.webp'),file:(await fetch('agza/img/marble.webp')).ok,
        head:cs('.ag-win[data-kind="sales"] > .ag-win-bar b').clipPath.startsWith('polygon'),close:cs('.ag-win[data-kind="sales"] > .ag-win-bar .ag-close').backgroundImage.startsWith('linear-gradient'),
        th:cs('.sa-grid thead th').backgroundImage,btn:cs('.sa-btns .it-btn:not([data-end])').backgroundImage,end:cs('.sa-btns [data-end]').backgroundColor}});
    assert.ok(parseFloat(look.border)>=1,'برواز '+look.border);delete look.border;   // أعرض من 1 على أي تصغير (fit.js)
    assert.deepEqual(look,{frame:'rgb(185, 130, 95)',marble:true,file:true,head:true,close:true,th:'none',btn:'none',end:'rgb(33, 123, 171)'},'شكل الشباك '+JSON.stringify(look));
    // الإجمالي: أحمر غامق، وأصغر شوية من أكبر مقاس يدخل (كان حوالي 89 على 1366)
    const tot=await page.$eval('.sa-sum .sa-total strong',e=>{const s=getComputedStyle(e);return {color:s.color,fs:parseFloat(s.fontSize)}});
    assert.equal(tot.color,'rgb(196, 22, 28)','الإجمالي أحمر');
    assert.ok(tot.fs>=40&&tot.fs<=72,'مقاس الإجمالي '+tot.fs);
    if(shots)await page.screenshot({path:path.join(shots,'agza-look-royal-sale-1366.png')});
    await c1.close();
    // الموبايل
    const m=await open('royal',412,860);
    await m.page.keyboard.press('Control+KeyS');await m.page.waitForSelector('#saCode');
    assert.equal(await m.page.evaluate(()=>document.documentElement.scrollWidth<=412),true,'412 من غير سحب بالعرض');
    assert.equal(await m.page.$eval('.sa-total strong',e=>getComputedStyle(e).color),'rgb(196, 22, 28)','الإجمالي أحمر على الموبايل كمان');
    if(shots)await m.page.screenshot({path:path.join(shots,'agza-look-royal-sale-412.png')});
    await m.c.close();
    // «ملكي» هو الأساسي: جهاز مفيش عليه شكل محفوظ، أو محفوظ عليه تصميم قديم من غير v، بيفتح عليه واللون المحفوظ فاضل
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
      assert.match(await page.$eval('.ag-login',e=>getComputedStyle(e).backgroundImage),/linear-gradient/,'الدخول بخلفية اللون الغامق');
      await page.fill('#loginUser','demo');await page.fill('#loginPass','demo-pass');await page.click('#loginForm button[type=submit]');
      await page.waitForSelector('#app:not(.hidden)');
      // على الشاشة العريضة: شباك البيع على الشمال، والاسم والساعة والمفاتيح ظاهرين على يمينه زي فارما فلاي، من غير صندوق غامق
      await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
      const side=await box(page,'#homeSide'),win=await box(page,'.ag-win[data-kind="sales"]');
      assert.ok(side.w>200&&win.r<=side.x,'اللوحة جنب البيع '+JSON.stringify({side,win}));
      assert.ok(win.b<=864,'الفاتورة على قد الشاشة');
      assert.equal(await page.$eval('#homeSide',e=>getComputedStyle(e).backgroundImage),'none','اللوحة من غير صندوق غامق');
      if(shots)await page.screenshot({path:path.join(shots,'agza-look-royal-sale-1536.png')});
      await c.close();
    }
    // اللون بيتغير في راس الجدول ولون شريط الموبايل، والشريط اللي فوق فاضل رمادي (2026-12-16)
    const {c,page:p2}=await open('royal',1366,768,'emerald');
    assert.equal(await p2.$eval('.ag-top',e=>getComputedStyle(e).backgroundColor),bar.bg,'الشريط اللي فوق رمادي مع أي لون');
    assert.equal(await p2.getAttribute('meta[name="theme-color"]','content'),'#00796b');
    await p2.keyboard.press('Control+KeyS');await p2.waitForSelector('#saCode');
    assert.equal(await p2.$eval('.sa-grid thead th',e=>getComputedStyle(e).backgroundColor),'rgb(0, 121, 107)');
    await c.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html one design «ملكي» simplified (any saved design opens on it) + colours: flat header/heads, copper frame + ribbon title + marble, dark red smaller total, PharmaFly columns, invoice fits 1366x768, 412, side panel at 1536');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
