// «أجزا» (طلب صاحب الصيدلية 2026-12-21): كل الشاشات بتفتح مع بعض على سطح البرنامج زي فارما فلاي، ومفيش شاشة بتلغي التانية.
// الدفتر (/rest/v1) مزيّف بأصناف مصنوعة: مفيش PostgreSQL ولا طلب بره. بيجرب: خمس شاشات مفتوحين والشاشة الرئيسية باينة، المفاتيح
// والكتابة للي قدام بس، دوسة على شباك ورا بتجيبه قدام وتوصل للخانة، أسماء الشاشات فوق وCtrl+F6، فواتير البيع والمرتجع مابيمسحوش بعض،
// Alt+N / Alt+R بين الشباكين، قفل شباك بيسيب الباقي، كذا تقرير جنب بعض، كارت العميل فوق قايمته، مفيش شباك برّه الشاشة، والموبايل (412).
// AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
const ITEMS=[{id:201,name_en:'DEMOFLU 20 TAB',name_ar:'ديموفلو',pack_parts:1,price:30,track_stock:false,active:true,onhand:16,batches:[],code:'201'},
  {id:203,name_en:'DEMOSYRUP 100ML',name_ar:'ديمو شراب',pack_parts:1,price:10,track_stock:false,active:true,onhand:4,batches:[],code:'203'}];
const db={posted:[],back:[]};
function handle(route){
  const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),body=req.postData()?JSON.parse(req.postData()):{};
  const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
  if(p==='/rpc/login')return json(200,{token:'tok-1',name:'مالك تجربة',role:'owner'});
  if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
  if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
  if(p==='/rpc/firm_head')return json(200,{name:'صيدلية تجربة'});
  if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',lines:['','','','',''],copies:1,order:'sale',max_discount:10,pay_methods:[]});
  if(p==='/rpc/pos_item'){const it=ITEMS.find(i=>String(i.id)===String(body.q).trim());return json(200,it||null)}
  if(p==='/v_item_list')return json(200,ITEMS);
  if(p==='/rpc/post_sale'){db.posted.push(body.p);return json(200,{id:1,no:'S-2031-000001',total:30,lines:body.p.lines.length})}
  if(/^\/v_|^\/[a-z_]+$/.test(p))return json(200,[]);
  return json(200,/_list|search|rows|items|parties|find/.test(p)?[]:{});
}
(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  try{
    const open=async(w,h)=>{const c=await browser.newContext({viewport:{width:w,height:h},locale:'ar-EG',timezoneId:'Africa/Cairo'});
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
      const page=await c.newPage();page.on('pageerror',e=>errs.push(e.message));await page.goto(base+'agza.html');
      await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)');
      return {c,page}};
    const {c,page}=await open(1536,730);
    const wins=()=>page.$$eval('.ag-slot',a=>a.map(s=>s.firstElementChild.dataset.kind+(s.classList.contains('on')?'*':'')));
    const front=k=>page.waitForSelector(`.ag-slot.on > .ag-win[data-kind="${k}"]`);
    const rows=k=>page.$eval(`.ag-win[data-kind="${k}"]`,w=>[...w.querySelectorAll('.sa-rows tr')].map(r=>(r.textContent.match(/DEMO[A-Z]+/)||[])[0]).filter(Boolean));
    const nRows=(k,n)=>page.waitForFunction(([k,n])=>[...document.querySelectorAll(`.ag-win[data-kind="${k}"] .sa-rows tr`)].filter(r=>/DEMO/.test(r.textContent)).length===n,[k,n]);
    const code=async s=>{await page.keyboard.type(s);await page.keyboard.press('Enter')};
    const inside=async w=>{const bad=await page.$$eval('.ag-slot > .ag-win',(a,w)=>a.map(x=>[x.dataset.kind,x.getBoundingClientRect()]).filter(([,r])=>r.left<0||r.right>w||r.top<40).map(([k,r])=>k+' '+[r.left,r.top,r.right]),w);assert.deepEqual(bad,[],'مفيش شباك برّه الشاشة')};

    // 1) خمس شاشات مع بعض، والشاشة الرئيسية باينة
    await page.keyboard.press('Control+KeyS');await front('sales');await page.waitForSelector('.ag-slot.on #saCode');
    assert.equal(await page.isVisible('#agTabs'),false,'شاشة واحدة: من غير أسماء');
    await code('201');await nRows('sales',1);
    await page.keyboard.press('Control+KeyR');await front('returns');await page.waitForSelector('.ag-slot.on #saCode');
    await page.keyboard.press('Control+KeyP');await front('purchases');
    await page.keyboard.press('Control+KeyI');await front('items');
    await page.keyboard.press('Control+KeyZ');await front('creditcards');
    assert.deepEqual(await wins(),['sales','returns','purchases','items','creditcards*'],'مفيش شاشة لغت التانية');
    for(const k of ['sales','returns','purchases','items','creditcards'])assert.equal(await page.isVisible(`.ag-win[data-kind="${k}"]`),true,k+' باينة');
    assert.equal(await page.isVisible('#homeSide'),true,'الشاشة الرئيسية باينة');
    assert.deepEqual(await page.$$eval('#agTabs .ag-tab',b=>b.map(x=>x.textContent.replace('▭','').trim())),['مبيعات','مرتجعات','فواتير مشتريات','الأصناف','كروت العملاء الآجلون']);
    await inside(1536);
    if(shots)await page.screenshot({path:path.join(shots,'agza-windows-1536.png')});

    // 2) المفاتيح والكتابة للي قدام بس: + وShift+X والكود مايوصلوش لفاتورة البيع اللي ورا
    await page.focus('.ag-slot.on #cdQ');await code('203');await page.keyboard.press('NumpadAdd');await page.keyboard.press('Shift+KeyX');
    assert.deepEqual(await rows('sales'),['DEMOFLU']);assert.equal(await page.$('.sa-pop'),null,'مفيش رسالة في شباك ورا');
    // كارت العميل فوق قايمته، والشاشات باينة وراه، والهيدر شغال
    await page.fill('.ag-slot.on #cdQ','');await page.click('.ag-slot.on [data-act="new"]');await page.waitForSelector('.cd-layer .cd-card');
    const card=await page.$eval('.cd-layer .cd-card',e=>{const r=e.getBoundingClientRect(),b=e.querySelector('[data-save]').getBoundingClientRect();return {top:r.top,save:b.bottom}});
    assert.ok(card.top>=56&&card.save<=730,'الكارت تحت الهيدر و«حفظ» باين '+JSON.stringify(card));
    assert.equal(await page.$eval('.cd-layer',e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)','اللي وراه باين');
    if(shots)await page.screenshot({path:path.join(shots,'agza-windows-card-1536.png')});
    await page.keyboard.press('Escape');await page.waitForSelector('.cd-layer',{state:'detached'});await front('creditcards');

    // 3) دوسة على اسم الشاشة، وCtrl+F6، ودوسة على الشباك نفسه: بييجي قدام بحالته والمؤشر مكان ما كان
    await page.click('#agTabs .ag-tab >> text=مبيعات');await front('sales');
    await page.waitForFunction(()=>document.activeElement.id==='saCode'&&!!document.activeElement.closest('.ag-slot.on'));
    await code('203');await nRows('sales',2);assert.deepEqual(await rows('returns'),[]);
    await page.keyboard.press('Control+F6');assert.notEqual((await wins()).at(-1),'sales*','Ctrl+F6 جاب غيرها');
    const spot=await page.evaluate(()=>{const w=document.querySelector('.ag-win[data-kind="sales"]').getBoundingClientRect();
      for(let y=w.top+60;y<w.bottom-10;y+=12)for(let x=w.left+4;x<w.right-4;x+=12){const e=document.elementFromPoint(x,y);if(e&&e.classList.contains('ag-win')&&e.dataset.kind==='sales')return [x,y]}return null});
    assert.ok(spot,'جزء من شباك البيع باين ورا');await page.mouse.click(spot[0],spot[1]);await front('sales');
    assert.deepEqual(await rows('sales'),['DEMOFLU','DEMOSYRUP'],'زي ما سابها');

    // 4) المرتجع والبيع في نفس التخزين من غير ما واحد يمسح التاني، وAlt+N / Alt+R بين الشباكين
    await page.keyboard.press('Alt+KeyR');await front('returns');
    await page.keyboard.press('Alt+KeyN');await front('sales');await page.waitForFunction(()=>/فاتورة 2 من 2/.test(document.querySelector('.ag-slot.on .sa-bill').textContent));
    await code('203');await nRows('sales',1);
    const keep=await page.evaluate(()=>Object.entries(localStorage).filter(([k])=>/bills|sale|pos/i.test(k)).map(([,v])=>v).join('\n'));
    assert.ok((keep.match(/DEMOFLU/g)||[]).length>=1&&(keep.match(/DEMOSYRUP/g)||[]).length>=2,'الفاتورتين محفوظين');
    await page.keyboard.press('PageDown');await nRows('sales',2);

    // 5) قفل شباك بيسيب الباقي، والفاتورة بترجع زي ما هي بعد القفل والفتح وبعد تحديث الصفحة
    await page.click('.ag-slot.on > .ag-win > .ag-win-bar .ag-close');await page.waitForSelector('.ag-win[data-kind="sales"]',{state:'detached'});
    assert.equal((await wins()).length,4,'الباقي مفتوح');
    await page.keyboard.press('Control+KeyS');await front('sales');await nRows('sales',2);
    await page.reload();await page.waitForSelector('#app:not(.hidden)');await page.keyboard.press('Control+KeyR');await front('returns');
    await page.keyboard.press('Control+KeyS');await front('sales');await nRows('sales',2);

    // 6) كذا تقرير مع بعض: كل واحد شباك، ومفيش واحد برّه الشاشة
    for(const k of ['Control+F2','Control+Shift+F3','Control+F9'])await page.keyboard.press(k);
    await page.waitForFunction(()=>document.querySelectorAll('.ag-slot').length===5);await inside(1536);
    assert.equal(await page.$$eval('.ag-slot',a=>new Set(a.map(s=>s.style.zIndex)).size),5);
    if(shots)await page.screenshot({path:path.join(shots,'agza-windows-reports-1536.png')});
    // ومفيش شباك مفتوح فوق غيره نازل تحت سطر الحالة (كارت صنف أو بيانات وصلت بعد الفتح بتطوّل الشباك: بيطلع لفوق)
    await page.waitForFunction(()=>{const f=document.querySelector('footer.ag-status').getBoundingClientRect().top;return [...document.querySelectorAll('.ag-slot > .ag-win')].every(w=>w.getBoundingClientRect().bottom<=f+1)},null,{timeout:4000});
    // Esc بيقفل اللي قدام بس، واحدة واحدة لحد الشاشة الرئيسية
    for(let i=4;i>=0;i--){await page.keyboard.press('Escape');await page.waitForFunction(n=>document.querySelectorAll('.ag-slot').length===n,i)}
    assert.equal(await page.isVisible('#welcome'),true);assert.equal(await page.isVisible('#agTabs'),false);
    // آخر بند في «رسومات بيانية توضيحية» باين كله
    await page.click('.ag-menu-btn >> text=تقارير');await page.hover('.ag-has-sub >> text=رسومات بيانية توضيحية');
    const low=await page.$eval('.ag-menu.open .ag-drop-sub .ag-item:last-child',e=>e.getBoundingClientRect().bottom);assert.ok(low<=await page.evaluate(()=>innerHeight),'آخر بند باين: '+low);
    await c.close();

    // 7) الموبايل: شاشة واحدة قدام زي ما كان، والبيع مستني تحت باسمه
    const m=await open(412,915);
    await m.page.keyboard.press('Control+KeyS');await m.page.waitForSelector('#saCode');await m.page.keyboard.press('Control+KeyZ');await m.page.waitForSelector('#cdQ');
    assert.equal(await m.page.isVisible('.ag-win[data-kind="sales"]'),false);assert.match(await m.page.textContent('#agTabs'),/مبيعات/);
    assert.ok(await m.page.evaluate(()=>document.documentElement.scrollWidth<=412),'من غير سحب بالعرض');
    if(shots)await m.page.screenshot({path:path.join(shots,'agza-windows-412.png')});
    await m.page.keyboard.press('Escape');await m.page.waitForSelector('#saCode');await m.c.close();

    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html several windows together (sale, return, purchase, items, cards, reports): front-only keys, click a back window, names, drafts kept, close one, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
