// «أجزا» (2026-12-22): التصميم «عصري» جنب «كلاسيك» (modern.css، modern.js، وترتيب البيع في sales.js). الدفتر (/rest/v1) مزيّف بأصناف مصنوعة.
// بيجرب: القايمة على اليمين والرئيسية بكروتها (أعداد بس)، البحث اللي بيفتح الشاشة، الشاشات ثابتة وواحدة بس ظاهرة والباقي بحالته،
// «الرئيسية» والبيع مفتوح (المفاتيح ماتروحش للبيع)، البيع: السطور و− و+ والإجمالي الأحمر وفواتير كتير، الغامق، التحويل لكلاسيك
// والبيع مفتوح، دفتر قديم من غير أعداد، الموبايل بترتيبه، والطباعة بيضا في الغامق. AGZA_SHOTS=<فولدر> = صور.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}
const ITEMS=[{id:301,name_en:'DEMO ALPHA TAB',name_ar:'ديمو ألفا',pack_parts:3,price:30,onhand:7,batches:[{batch_id:1,expiry:'2029-03-31',qty:7}]},
  {id:302,name_en:'DEMO BETA SYRUP',name_ar:'ديمو بيتا',pack_parts:1,price:12.5,onhand:2,batches:[{batch_id:2,expiry:'2029-05-31',qty:2}]}];
function books(route,o){
  const u=new URL(route.request().url()),p=u.pathname.replace(/^\/rest\/v1/,''),body=route.request().postData()?JSON.parse(route.request().postData()):null;
  const json=(j,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(j)});
  o.calls.push(p);
  if(p==='/rpc/login')return json(o.role==='cashier'?{token:'tok-2',name:'كاشير تجربة',role:'cashier',perms:{sell_zero_stock:false}}:{token:'tok-1',name:'م. تجربة',role:'owner'});
  if(p==='/settings')return json([{pharmacy_name:'صيدلية تجربة'}]);
  if(p==='/v_about')return json([{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
  if(p==='/rpc/receipt_info')return json({pharmacy_name:'صيدلية تجربة',lines:['','','','',''],pay_methods:[]});
  if(p==='/rpc/home_counts')return o.old?json({message:'not found'},404):json({day:'2026-12-22',sales:41,last_at:new Date(Date.now()-4*60000).toISOString(),deliveries:3,expiring:o.role==='cashier'?null:6});
  if(p==='/rpc/home_shortages')return o.old?json({message:'not found'},404):json(19);
  if(p==='/rpc/pos_item'){const i=ITEMS.find(x=>String(x.id)===String(body.q).trim());
    return json(i?{...i,pack_name:'علبة',unit_name:'شريط',sell_by_unit:true,variable_price:false,pass_through:false,track_stock:true,is_controlled:false,needs_rx:false,active:true,supplier:'مخزن تجربة',expired_units:0,sale_blocked:false,has_serial:false,guaranty:null}:null)}
  if(p.startsWith('/rpc/'))return json(null);
  return json([]);
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts()),errs=[],shots=process.env.AGZA_SHOTS||'';
  const open=async(w,h,look={},o={})=>{
    o.calls=[];
    const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo'});
    await c.addInitScript(l=>{if(!localStorage.getItem('agza.device.look'))localStorage.setItem('agza.device.look',JSON.stringify(l))},{v:2,skin:'blue',opacity:0,multi:true,tips:true,design:'modern',color:'calmsky',own:'#217bab',touch:'gold',...look});
    await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
      if(u.hostname==='127.0.0.1'&&u.port===String(srv.address().port)&&u.pathname.startsWith('/rest/v1/'))return books(route,o);
      if(u.hostname==='127.0.0.1'&&u.port===String(srv.address().port))return route.continue();return route.abort()});
    const page=await c.newPage();page.setDefaultTimeout(8000);page.on('pageerror',e=>errs.push(e.message));
    await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
    await page.fill('#loginUser','demo');await page.fill('#loginPass','demo-pass');await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#app:not(.hidden)');
    return {c,page,o};
  };
  const cls=page=>page.evaluate(()=>['royal','modern'].filter(d=>document.documentElement.classList.contains('ag-d-'+d)).concat(document.documentElement.classList.contains('ag-dark')?['dark']:[]).join(' '));
  const box=(page,s)=>page.$eval(s,e=>{const b=e.getBoundingClientRect();return {x:Math.round(b.left),r:Math.round(b.right),y:Math.round(b.top),b:Math.round(b.bottom),w:Math.round(b.width),h:Math.round(b.height)}});
  const css=(page,s,k)=>page.$eval(s,(e,k)=>getComputedStyle(e)[k],k);
  const shot=(page,n)=>shots?page.screenshot({path:path.join(shots,n)}):null;
  const add=async(page,code)=>{const n=await page.locator('.ag-slot.on .sa-rows tr').count();await page.fill('#saCode',code);await page.keyboard.press('Enter');await page.waitForFunction(n=>document.querySelectorAll('.ag-slot.on .sa-rows tr').length===n+1,n)};
  try{
    // ---------------- الرئيسية (1366)
    const {c,page,o}=await open(1366,768);
    assert.equal(await cls(page),'modern');
    await page.waitForSelector('.md-stat');
    const side=await box(page,'.ag-top');
    assert.deepEqual([side.r,side.h,side.w<240],[1366,768,true],'القايمة على اليمين بطول الشاشة');
    assert.equal((await page.$$('.ag-menu-btn .md-ic')).length,8,'القوايم التمانية بأيقوناتها');
    assert.equal(await page.isHidden('#homeSide'),true,'عمود الساعة بتاع كلاسيك مش هنا');
    assert.match(await page.textContent('#mdHello'),/^(صباح|مساء) الخير يا باشمهندس$/);
    await page.waitForFunction(()=>document.querySelectorAll('.md-stat').length===4);
    assert.deepEqual(await page.$$eval('.md-stat',e=>e.map(x=>x.querySelector('span').textContent+'='+x.querySelector('b').textContent)),['فواتير النهارده=41','أصناف ناقصة=19','صلاحيتها قربت=6','طلبات توصيل=3']);
    assert.doesNotMatch(await page.textContent('#welcome'),/جنيه|ج\.م|\d\.\d\d/,'مفيش مبالغ على الرئيسية');
    await page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='mdQ');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight),'الصفحة قطعة واحدة');
    await shot(page,'agza-modern-home-1366.png');
    // القايمة بتفتح جنب اسمها وجوه الشاشة
    for(const i of [2,6]){await page.click(`.ag-menu[data-menu="${i}"] > .ag-menu-btn`);const d=await box(page,`.ag-menu[data-menu="${i}"] > .ag-drop`);
      assert.ok(d.r<=side.x&&d.y>=0&&d.b<=768,'القايمة '+i+' جنب العمود وكلها باينة');await page.click(`.ag-menu[data-menu="${i}"] > .ag-menu-btn`)}
    // البحث: اسم شاشة بيفتحها، وكلام تاني بيدوّر في الأصناف
    await page.fill('#mdQ','تسجيل مرتجعات');await page.waitForSelector('.md-hits li.on');await page.keyboard.press('Enter');
    await page.waitForSelector('.ag-slot.on .ag-win[data-kind="returns"]');
    assert.equal(await page.isHidden('#welcome'),true,'الشاشة مالية المكان');
    await page.click('#mdHome');await page.waitForSelector('#welcome:not(.hidden)');
    await page.fill('#mdQ','demo alpha');await page.keyboard.press('Enter');
    await page.waitForSelector('.ag-slot.on .ag-win[data-kind="items"]');assert.equal(await page.inputValue('.ag-slot.on .it-q'),'demo alpha','البحث راح لشاشة الأصناف');

    // ---------------- الشاشات ثابتة وواحدة بس ظاهرة
    const w=await box(page,'.ag-slot.on > .ag-win');assert.deepEqual([w.x,w.y,w.r,w.b],[0,0,side.x,768],'الشاشة مالية كل اللي جنب القايمة');
    assert.equal(await page.$$eval('.ag-slot',s=>s.filter(x=>getComputedStyle(x).visibility==='visible').length),1);
    assert.deepEqual(await page.$$eval('#mdOpen .ag-tab span',e=>e.length),2,'الشاشتين في «الشاشات المفتوحة»');
    await page.mouse.move(400,30);await page.mouse.down();await page.mouse.move(520,140);await page.mouse.up();
    assert.deepEqual(await box(page,'.ag-slot.on > .ag-win'),w,'مابتتسحبش');
    await page.hover('#mdOpen .ag-tab.on');await page.click('#mdOpen .ag-tab.on .md-x');await page.waitForSelector('.ag-win[data-kind="items"]',{state:'detached'});
    assert.equal(await page.$eval('.ag-slot.on .ag-win',e=>e.dataset.kind),'returns','اللي تحتها جت قدام');
    await page.hover('#mdOpen .ag-tab.on');await page.click('#mdOpen .ag-tab.on .md-x');await page.waitForSelector('#welcome:not(.hidden)');
    assert.equal(await page.isHidden('#mdOpen'),true,'مفيش شاشات = الرئيسية');

    // ---------------- البيع
    await page.click('#mdNew');await page.waitForSelector('.ag-slot.on .sa-md');
    assert.equal(await page.isVisible('.ag-slot.on .md-empty'),true);assert.equal(await page.evaluate(()=>document.activeElement.id),'saCode');
    await add(page,'301');await add(page,'302');
    assert.deepEqual(await page.$$eval('.ag-slot.on .sa-md thead th',e=>e.map(x=>x.textContent)),['م','الكود','اسم الصنف','الكمية','أجزاء','سعر البيع','خصم','الصلاحية','Vat','المجموع'],'نفس أعمدة كلاسيك كلها (2026-12-22: كان الكود والأجزاء والضريبة ناقصين)');
    assert.deepEqual(await page.$$eval('.ag-slot.on .sa-md thead th',e=>e.filter(x=>x.getBoundingClientRect().width<20||x.scrollWidth>x.clientWidth+1).map(x=>x.textContent)),[],'وكلها باينة');
    assert.equal(await css(page,'.ag-slot.on .sa-md table','direction'),'ltr','جدول الأصناف من الشمال لليمين');
    assert.equal(await page.getAttribute('.ag-slot.on .sa-rows tr:first-child .md-u','data-have'),'الموجود 2 و1 شريط');
    const total=()=>page.textContent('.ag-slot.on .sa-total strong');
    assert.equal(await total(),'42.50');
    assert.equal(await css(page,'.ag-slot.on .sa-total strong','color'),'rgb(196, 22, 28)','الإجمالي أحمر');
    const card=await box(page,'.ag-slot.on .md-tot'),num=await page.$eval('.ag-slot.on .sa-total strong',e=>{const r=document.createRange();r.selectNodeContents(e);const b=r.getBoundingClientRect();return (b.left+b.right)/2});
    assert.ok(Math.abs((card.x+card.r)/2-num)<6,'وفي نص الكارت');
    const entry=await box(page,'.ag-slot.on .md-entry'),grid=await box(page,'.ag-slot.on .sa-grid');
    assert.ok(entry.y>=grid.b&&entry.b<=768&&grid.h>400,'خانة الكود تحت الأصناف وجوه الشاشة');
    // + و− على السطر، والزيادة عن الموجود بتسأل
    await page.click('.ag-slot.on .sa-rows tr:nth-child(2) [data-step="1"]');assert.equal(await total(),'55.00');
    await page.click('.ag-slot.on .sa-rows tr:nth-child(2) [data-step="1"]');
    await page.waitForSelector('.ag-slot.on .sa-pop [data-yes], .ag-slot.on .sa-acts [data-yes]');assert.equal(await total(),'55.00','لسه ماتزودتش');
    await page.keyboard.press('Escape');await page.waitForSelector('.ag-slot.on .sa-shade',{state:'detached'});
    await page.click('.ag-slot.on .sa-rows tr:nth-child(2) [data-step="-1"]');assert.equal(await total(),'42.50');
    assert.equal(await page.isDisabled('.ag-slot.on .sa-rows tr:nth-child(2) [data-step="-1"]'),true,'أقل من واحدة = حذف الصنف مش −');
    // «+» من الكيبورد = «بيع بالوحدات» زي كلاسيك
    await page.click('.ag-slot.on .sa-rows tr:first-child td:first-child');await page.focus('#saCode');await page.keyboard.press('+');await page.waitForSelector('.ag-slot.on .sa-pop');await page.keyboard.press('Escape');await page.waitForSelector('.ag-slot.on .sa-shade',{state:'detached'});
    await shot(page,'agza-modern-sale-1366.png');
    // فاتورة تانية: أزرار فوق بدل شبابيك فوق بعض
    await page.keyboard.press('Control+s');await page.waitForFunction(()=>document.querySelectorAll('.ag-slot.on .md-bill[data-bill]:not(.add)').length===2);
    assert.equal(await page.$('.sa-g'),null,'مفيش شبابيك ورا');assert.equal(await total(),'0.00');
    await page.click('.ag-slot.on .md-bill[data-bill="0"]');assert.equal(await total(),'42.50','رجع للأولى بأصنافها');

    // ---------------- المشتريات ومرتجعها: كلها في شاشة واحدة، و«انهاء» زرار كبير جنب الإجمالي (وفي كلاسيك مستخبي)
    for(const [kind,name] of [['purchases','انهاء الفاتورة'],['preturns','انهاء الاشعار']]){
      await page.evaluate(k=>window.AgzaApp.open(k),kind);await page.waitForSelector(`.ag-slot.on .ag-win[data-kind="${kind}"] .md-end`);
      const S='.ag-slot.on .pu',end=await box(page,S+' > .md-end'),tot=await box(page,S+' .sa-total'),g=await box(page,S+' > .sa-grid'),top=await box(page,S+' > .pu-top'),keysB=await box(page,S+' > .sa-keys');
      assert.equal(await page.textContent(S+' > .md-end span'),name);
      assert.ok(top.b<=g.y&&g.b<=end.y&&g.h>200&&end.r<=tot.x&&Math.abs(end.y-tot.y)<3&&end.b<=keysB.y&&keysB.b<=768,'ترتيب '+kind+': '+JSON.stringify([top,g,tot,end,keysB]));
      assert.equal(await page.isHidden(S+' .sa-keys [data-key="end"]'),true);
      await shot(page,`agza-modern-${kind}-1366.png`);
      await page.hover('#mdOpen .ag-tab.on');await page.click('#mdOpen .ag-tab.on .md-x');await page.waitForSelector(`.ag-win[data-kind="${kind}"]`,{state:'detached'});
    }
    await page.waitForSelector('.ag-slot.on .sa-md');assert.equal(await total(),'42.50','البيع رجع قدام بحالته');

    // ---------------- باقي الشاشات: القايمة بتملا طول الشاشة، والصفحة نفسها مابتتسحبش، على المقاسين
    for(const [w,h] of [[1366,768],[1280,720]]){
      await page.setViewportSize({width:w,height:h});
      for(const [kind,list] of [['cat-main','.sc-list'],['creditcards','.cd-gridwrap'],['suppliers','.cd-gridwrap'],['accounts','.cd-gridwrap'],['adjust','.aj-grid'],['quotes','.qt-grid'],['salesfollow','.sf-listwrap'],['items','.it-gridwrap'],['notes','.tl-list'],['undelivered','.sc-list'],['labeldesign','.ld-list']]){
        await page.evaluate(k=>window.AgzaApp.open(k),kind);await page.waitForSelector(`.ag-slot.on .ag-win-body ${list}`);
        const r=await page.evaluate(l=>{const b=document.querySelector('.ag-slot.on .ag-win-body'),e=b.querySelector(l).getBoundingClientRect();let last=0;b.querySelectorAll('.it-bottom,.cd-tabs,.sa-msg,.it-msg,.tl-acts').forEach(x=>{last=Math.max(last,x.getBoundingClientRect().bottom)});
          return {scroll:b.scrollHeight-b.clientHeight,h:e.height,gap:innerHeight-Math.max(last,e.bottom)}},list);
        assert.ok(r.scroll<=1&&r.h>=170&&r.gap>=0&&r.gap<70,'القايمة بتملا الطول: '+kind+' على '+w+' '+JSON.stringify(r));
        await page.hover('#mdOpen .ag-tab.on');await page.click('#mdOpen .ag-tab.on .md-x');await page.waitForSelector('.ag-slot.on .sa-md');   // البيع اللي تحتها بيرجع قدام
      }
    }
    await page.setViewportSize({width:1366,height:768});await page.waitForSelector('.ag-slot.on .sa-md');

    // ---------------- «الرئيسية» والبيع مفتوح: المفاتيح ماتروحش للبيع، والرجوع بحالته
    await page.click('#mdHome');await page.waitForSelector('#welcome:not(.hidden)');
    assert.equal(await page.$('.ag-slot.on'),null);await page.keyboard.press('+');await page.keyboard.press('F2');
    assert.equal(await page.$('.sa-pop'),null,'مفتاح البيع مافتحش حاجة من الرئيسية');
    await page.keyboard.press('Escape');   // F2 من الرئيسية = الآلة الحاسبة زي كلاسيك
    await page.fill('#mdQ','');await page.click('#mdOpen .ag-tab');await page.waitForSelector('.ag-slot.on .sa-md');assert.equal(await total(),'42.50');

    // ---------------- الغامق من القايمة: بيتحفظ للجهاز، والورق المطبوع أبيض
    await page.click('#mdMode');assert.equal(await cls(page),'modern dark');
    assert.equal(await css(page,'body','backgroundColor'),'rgb(33, 33, 33)');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('agza.device.look')).mode),'dark');
    await shot(page,'agza-modern-sale-dark-1366.png');
    await page.emulateMedia({media:'print'});assert.notEqual(await css(page,'body','backgroundColor'),'rgb(33, 33, 33)','الطباعة مش غامقة');await page.emulateMedia({media:'screen'});
    // «كلاسيك» والبيع مفتوح: نفس الفاتورة بترتيب فارما فلاي، والغامق مابيتطبقش عليه، وبيرجع
    await page.evaluate(()=>window.AgzaDevice.save({design:'royal'}));assert.equal(await cls(page),'royal');
    await page.waitForSelector('.ag-slot.on .sa.sa-pos');assert.equal(await total(),'42.50');
    assert.equal(await page.isVisible('#homeSide'),true);assert.equal(await page.isHidden('#mdNew'),true);
    await page.evaluate(()=>window.AgzaApp.open('purchases'));await page.waitForSelector('.ag-slot.on .pu');assert.equal(await page.isHidden('.ag-slot.on .pu > .md-end'),true,'كلاسيك من غير الزرار الجديد');await page.click('.ag-slot.on > .ag-win > .ag-win-bar .ag-close');await page.waitForSelector('.ag-slot.on .sa.sa-pos');
    assert.equal(await page.$eval('#agTabs',e=>e.closest('#mdOpen')===null),true);
    await page.evaluate(()=>window.AgzaDevice.save({design:'modern'}));await page.waitForSelector('.ag-slot.on .sa.sa-md');assert.equal(await cls(page),'modern dark');assert.equal(await total(),'42.50');
    await page.click('#mdMode');assert.equal(await cls(page),'modern');
    assert.equal(o.calls.filter(x=>x==='/rpc/home_shortages').length,1,'النواقص حسبتها أتقل: مرة واحدة');
    await c.close();

    // ---------------- الكاشير: من غير كروت مش بتاعته. ودفتر قديم من غير الأعداد: من غير كروت ومن غير رسالة
    const k=await open(1536,730,{mode:'dark',color:'orange'},{role:'cashier'});await k.page.waitForSelector('.md-stat');
    assert.deepEqual(await k.page.$$eval('.md-stat span',e=>e.map(x=>x.textContent)).then(x=>x.includes('صلاحيتها قربت')),false);
    await shot(k.page,'agza-modern-home-dark-1536.png');await k.c.close();
    const old=await open(1366,768,{},{old:true});await old.page.waitForFunction(()=>document.activeElement&&document.activeElement.id==='mdQ');await old.page.waitForTimeout(300);
    assert.equal(await old.page.$('.md-stat'),null);await old.c.close();

    // ---------------- الفاتح بيتغيّر كله مع «الوان النوافذ» زي «كلاسيك»، و«لمسة اللون» (دهبي، فضي، نفس اللون) شرط رفيعة. الغامق مالوش دعوة (2026-12-22)
    const l=await open(1366,768);await l.page.evaluate(()=>window.AgzaApp.open('sales'));await l.page.waitForSelector('.ag-slot.on .sa-md');await add(l.page,'301');await add(l.page,'302');
    const paint=look=>l.page.evaluate(k=>{window.AgzaDevice.applyLook({design:'modern',mode:'light',...k});const c=(s,p,q)=>getComputedStyle(document.querySelector(s),q)[p],S='.ag-slot.on .sa-md ';
      return {side:c('.ag-top','backgroundColor'),page:c('body','backgroundColor'),head:c(S+'thead th','backgroundColor'),title:c(S+'.sa-h','color'),name:c(S+'.sa-rows td.sa-name > span','color'),main:c(S+'.md-end','backgroundColor'),
        grid:c(S+'.sa-grid','backgroundColor'),total:c(S+'.sa-total strong','color'),mark:c(S+'tr.on td:first-child','boxShadow'),bar:c(S+'.sa-h','backgroundColor','::after'),drawn:c(S+'.sa-h','content','::after')!=='none',
        barH:c(S+'.sa-h','height','::after'),meta:document.querySelector('meta[name="theme-color"]').content}},look);
    const seenC=[];for(const color of ['calmsky','emerald','crimson','purple','orange'])seenC.push(await paint({color,touch:'gold'}));
    for(const k of ['side','page','head','title','name','main','meta'])assert.equal(new Set(seenC.map(x=>x[k])).size,5,'«'+k+'» بيتغيّر مع كل لون');
    assert.deepEqual([...new Set(seenC.map(x=>x.grid+' '+x.total))],['rgb(255, 255, 255) rgb(196, 22, 28)'],'مساحة الأصناف بيضا والإجمالي أحمر في كل الألوان');
    const tch=[];for(const touch of ['gold','silver','same'])tch.push(await paint({color:'calmsky',touch}));
    assert.deepEqual(tch.slice(0,2).map(x=>x.bar),['rgb(197, 162, 83)','rgb(174, 182, 191)'],'دهبي وفضي');assert.equal(new Set(tch.map(x=>x.bar)).size,3,'و«نفس اللون» درجة تالتة');
    assert.ok(tch.every(x=>x.drawn&&x.barH==='2px'&&(x.mark.includes(x.bar)||x.bar.startsWith('color('))),'شرطة رفيعة تحت العنوان، وأول السطر المتعلّم بنفس اللمسة: '+JSON.stringify(tch.map(x=>[x.bar,x.barH,x.mark])));
    for(const k of ['side','page','head','main','grid'])assert.equal(new Set(tch.map(x=>x[k])).size,1,'اللمسة مابتغيّرش الأرضيات: '+k);
    await shot(l.page,'agza-modern-touch-1366.png');
    const dk=[await paint({mode:'dark',color:'calmsky',touch:'gold'}),await paint({mode:'dark',color:'crimson',touch:'silver'})];
    assert.ok(dk.every(x=>x.side==='rgb(23, 23, 23)'&&x.page==='rgb(33, 33, 33)'&&!x.drawn),'الغامق زي ما هو');
    // ---------------- «ملوّن» (طلبه 2026-12-26): الاختيار التالت. الأرضية هي اللون زي ما اتختار، والأصناف وأماكن الكتابة بيضا، والكتابة بتتقري، والفاتح زي ما هو بعده
    const light0=await paint({color:'calmsky',touch:'gold'});
    const rgb=s=>{const m=/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(s);return m?m.slice(1,4).map(x=>Number(x)*255):s.match(/[\d.]+/g).slice(0,3).map(Number)};
    const lum=s=>{const c=rgb(s).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]},con=(x,y)=>{const [h,w]=[lum(x),lum(y)].sort((p,q)=>q-p);return (h+.05)/(w+.05)};
    const HEXES={calmsky:'rgb(33, 123, 171)',emerald:'rgb(0, 121, 107)',crimson:'rgb(125, 16, 40)',purple:'rgb(91, 58, 140)'};
    for(const color of ['calmsky','emerald','crimson','purple','orange','own']){
      const f=await paint({mode:'color',color,own:'#ffd400',touch:'gold'}),ink=await l.page.evaluate(()=>{const g=s=>getComputedStyle(document.querySelector(s)),S='.ag-slot.on .sa-md ';
        return {menu:g('.ag-menu-btn').color,th:g(S+'thead th').color,name:g(S+'.sa-rows td.sa-name > span').color,inp:g('#saCode').color,inpBg:g(S+'.sa-grid').backgroundColor,full:document.documentElement.classList.contains('ag-full'),dark:document.documentElement.classList.contains('ag-dark')}});
      if(HEXES[color])assert.equal(f.page,HEXES[color],'الأرضية هي اللون نفسه: '+color);
      if(color==='own')assert.equal(f.page,'rgb(255, 212, 0)','«لون من اختيارك» زي ما هو');
      assert.deepEqual([ink.full,ink.dark,f.grid],[true,false,'rgb(255, 255, 255)'],color+': مساحة الأصناف بيضا');
      assert.ok(con(ink.menu,f.side)>=4&&con(f.title,f.page)>=4&&con(ink.name,f.grid)>=6&&con(ink.inp,f.grid)>=7,color+': الكتابة بتتقري '+JSON.stringify([con(ink.menu,f.side),con(f.title,f.page),con(ink.name,f.grid),con(ink.inp,f.grid)]));
    }
    assert.deepEqual(await paint({color:'calmsky',touch:'gold'}),light0,'الفاتح زي ما كان بالظبط بعد الملوّن');
    // زرار القمر: من الملوّن للغامق وبيرجع للملوّن، والاختيار بيتحفظ
    await l.page.evaluate(()=>window.AgzaDevice.save({mode:'color'}));assert.equal(await l.page.evaluate(()=>document.documentElement.classList.contains('ag-full')),true);
    await shot(l.page,'agza-modern-color-1366.png');
    await l.page.emulateMedia({media:'print'});assert.notEqual(await css(l.page,'body','backgroundColor'),'rgb(33, 123, 171)','الطباعة مش ملوّنة');await l.page.emulateMedia({media:'screen'});
    await l.page.click('#mdMode');assert.equal(await cls(l.page),'modern dark');assert.equal(await l.page.evaluate(()=>document.documentElement.classList.contains('ag-full')),false);
    await l.page.click('#mdMode');assert.equal(await l.page.evaluate(()=>document.documentElement.classList.contains('ag-full')),true);assert.equal(await l.page.evaluate(()=>window.AgzaDevice.conf().mode),'color');
    await l.page.evaluate(()=>window.AgzaDevice.save({design:'royal'}));assert.equal(await cls(l.page),'royal');assert.equal(await l.page.evaluate(()=>document.documentElement.classList.contains('ag-full')),false,'كلاسيك مالوش دعوة');
    await l.page.evaluate(()=>window.AgzaDevice.save({design:'modern',mode:'light'}));
    await l.c.close();

    // ---------------- الموبايل: ترتيبه زي ما هو، والألوان بس
    const m=await open(412,860,{mode:'dark'});
    assert.equal(await cls(m.page),'modern dark');assert.equal(await m.page.isHidden('#mdNew'),true);assert.equal(await m.page.isHidden('#mdStart'),true);
    await m.page.evaluate(()=>window.AgzaApp.open('sales'));await m.page.waitForSelector('.ag-slot.on .sa.sa-pos');
    assert.ok(await m.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'من غير سحب بالعرض');
    await shot(m.page,'agza-modern-sale-412.png');
    await m.page.evaluate(()=>window.AgzaApp.open('salesfollow'));await m.page.waitForSelector('.ag-slot.on .sf-main');
    assert.equal(await m.page.$eval('.ag-slot.on .sf-main',e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1,'متابعة المبيعات: السطور تحت القايمة');
    await m.c.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('agza-modern OK');
  }catch(e){console.error(e);process.exitCode=1}
  finally{await browser.close();srv.close()}
})();
