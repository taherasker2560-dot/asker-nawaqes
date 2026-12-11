// «أجزا» (2026-12-11): «كوبونات الهدايا» (قايمة مبيعات) زي فارما فلاي GiftCards. الدفتر (/rest/v1) مزيّف بأرقام مصنوعة: مفيش PostgreSQL ولا طلب بره.
// بيجرب: القايمة (اللي عليه رصيد بس، و«كل الكوبونات»)، اجمالى الرصيد الشغال، «اضافة» (القيمة غلط، هدية من غير فلوس، الرقم لوحده) وطباعة الكوبون
// بباركود رقمه، «تعديل» (الرصيد الحالى مايعدّيش الأفتتاحى: رسالة فارما فلاي)، «الحركة» (F4)، البحث بالاسم، والكاشير قراية بس، وعرض 412. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const ACCOUNTS=[{id:1,name:'درج تجربة',kind:'drawer',active:true},{id:2,name:'خزنة تجربة',kind:'safe',active:true}];
function fakeBooks(){
  const db={saves:[],lists:[],cards:[
    {id:1,serial:'1001',holder:'عميل تجربة',initial:100,balance:40,issued_at:'2031-01-01T10:00:00+02:00',by:'مالك تجربة',expires_on:null,account_id:1,account:'درج تجربة',state:'active'},
    {id:2,serial:'1000',holder:'عميل قديم',initial:20,balance:0,issued_at:'2030-12-01T10:00:00+02:00',by:'مالك تجربة',expires_on:null,account_id:1,account:'درج تجربة',state:'used'}]};
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'مالك تجربة',role:'owner'});
      if(body.username==='kash'&&body.password==='test-pass-2')return json(200,{token:'tok-cash',name:'كاشير تجربة',role:'cashier',menus:['sales','coupons']});
      return json(401,{error:'غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/gap_alert')return json(200,null);
    if(p==='/items')return json(200,[]);
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة'});
    if(p==='/rpc/cash_accounts_list')return auth==='Bearer tok-owner'?json(200,ACCOUNTS):json(403,{message:'مش مسموح'});
    if(p==='/rpc/gift_card_list'){db.lists.push(body.p);return json(200,db.cards.filter(c=>body.p.all||c.state==='active').slice().sort((a,b)=>b.id-a.id))}
    if(p==='/rpc/gift_card_save'){const g=body.p;db.saves.push(g);
      if(auth!=='Bearer tok-owner')return json(403,{message:'مش مسموح: دورك (cashier) مايقدرش يعمل كده'});
      if(g.id){const c=db.cards.find(x=>x.id===g.id);
        if(Number(g.balance)>c.initial)return json(400,{message:'الرصيد الحالى للكوبون أكبر من الرصيد الأفتتاحى'});
        Object.assign(c,{serial:g.serial,holder:g.holder||null,expires_on:g.expires_on||null,balance:Number(g.balance)});c.state=c.balance>0?'active':'used';
        return json(200,Object.assign({},c,{repeat:false}))}
      const serial=g.serial||String(Math.max(...db.cards.map(c=>Number(c.serial)||1000))+1);
      if(db.cards.some(c=>c.serial===serial))return json(400,{message:'تمت اضافة كوبون له هذاالرقم المتسلسل من قبل'});
      const acc=ACCOUNTS.find(a=>a.id===g.account_id);
      const c={id:db.cards.length+1,serial,holder:g.holder||null,initial:Number(g.value),balance:Number(g.value),issued_at:'2031-01-03T12:00:00+02:00',by:'مالك تجربة',
        expires_on:g.expires_on||null,account_id:acc?acc.id:null,account:acc?acc.name:null,state:'active'};
      db.cards.push(c);return json(200,Object.assign({},c,{repeat:false}))}
    if(p==='/rpc/gift_card_moves_list')return json(200,body.p_id===1?[
      {at:'2031-01-01T10:00:00+02:00',kind:'issue',amount:100,note:'اتدفع تمنه في درج تجربة',no:null,by:'مالك تجربة',after:100},
      {at:'2031-01-02T11:00:00+02:00',kind:'sale',amount:-60,note:null,no:'S-2031-000007',by:'كاشير تجربة',after:40}]:[]);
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
    const menu=(page,text,m=2)=>page.evaluate(([t,i])=>{document.querySelector(`.ag-menu[data-menu="${i}"] .ag-menu-btn`).click();
      [...document.querySelectorAll(`.ag-menu[data-menu="${i}"] .ag-item`)].find(b=>b.textContent.includes(t)).click()},[text,m]);
    const rows=page=>page.$$eval('.gc-list tbody tr[data-k]',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | ')));
    const nRows=(page,n)=>page.waitForFunction(n=>document.querySelectorAll('.gc-list tbody tr[data-k]').length===n,n);
    const msg=page=>page.textContent('#gcMsg');
    const off=(page,a)=>page.$eval(`[data-act="${a}"]`,b=>b.disabled);

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');
    await menu(page,'كوبونات الهدايا');
    await page.waitForSelector('.ag-win[data-kind="coupons"] .gc');
    assert.equal(await page.textContent('.ag-win-bar b'),'كوبونات الهدايا');
    await nRows(page,1);
    assert.deepEqual(await rows(page),['1001 | عميل تجربة | 100.00 | 40.00 | 2031-01-01 | —'],'اللي عليه رصيد بس');
    assert.match(await page.textContent('.gc-list tfoot'),/اجمالى الرصيد الشغال \(1 كوبون\)\s*40\.00/);
    assert.equal(db.lists.at(-1).all,false);
    // «كل الكوبونات»: حتى اللي خلص رصيده، بحالته
    await page.check('#gcAll');await nRows(page,2);
    assert.match((await rows(page))[0],/^1000 \| عميل قديم خلص رصيده \| 20\.00 \| 0\.00/);
    assert.equal(db.lists.at(-1).all,true);
    await page.uncheck('#gcAll');await nRows(page,1);

    // «اضافة» (Ins): القيمة غلط، وبعدين كوبون هدية من الصيدلية من غير فلوس والرقم لوحده
    await page.keyboard.press('Insert');await page.waitForSelector('.sa-pop [data-value]');
    assert.equal(await page.$eval('.sa-pop [data-acc]',s=>s.value),'1','الدرج أول اختيار');
    assert.deepEqual(await page.$$eval('.sa-pop [data-acc] option',o=>o.map(x=>x.textContent)),['درج تجربة','خزنة تجربة','هدية من الصيدلية (من غير فلوس)']);
    await page.keyboard.type('abc');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('.sa-pop .sa-err').textContent==='اكتب قيمة الكوبون');
    assert.equal(db.saves.length,0,'ماتبعتش');
    await page.fill('.sa-pop [data-value]','50');await page.fill('.sa-pop [data-holder]','هدية عيد');await page.selectOption('.sa-pop [data-acc]','');
    if(shots)await page.screenshot({path:path.join(shots,'agza-coupons-add-1366.png')});
    await page.click('.sa-pop [data-ok]');
    await page.waitForFunction(()=>/تطبع الكوبون رقم 1002؟/.test((document.querySelector('.sa-qtext')||{}).textContent||''));
    const sv=db.saves.at(-1);
    assert.deepEqual([sv.serial,sv.holder,sv.value,sv.account_id,sv.expires_on],['','هدية عيد','50',null,''],'اللي اتبعت للدفتر');
    assert.match(sv.client_uuid,/^[0-9a-f-]{36}$/);
    assert.equal(await msg(page),'اتعمل الكوبون رقم 1002 (هدية)');
    // طباعة الكوبون: اسم الصيدلية، «كوبون هدية»، القيمة، الاسم، والرقم بباركود
    await page.keyboard.press('KeyY');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-coupon');return f&&/1002/.test(f.contentDocument.body.textContent)});
    const card=await page.$eval('iframe.ag-coupon',f=>({t:f.contentDocument.body.innerText.replace(/\s+/g,' ').trim(),bars:f.contentDocument.querySelectorAll('svg path').length,
      d:(f.contentDocument.querySelector('svg path')||{getAttribute:()=>''}).getAttribute('d').length}));
    assert.match(card.t,/صيدلية تجربة كوبون هدية 50\.00 ج هدية عيد 1002/);
    assert.ok(card.bars===1&&card.d>50,'باركود رقم الكوبون');
    if(shots)await page.$eval('iframe.ag-coupon',f=>f.contentDocument.documentElement.outerHTML).then(h=>fs.writeFileSync(path.join(shots,'agza-coupon-card.html'),h));
    await nRows(page,2);
    assert.match((await rows(page))[0],/^1002 \| هدية عيد هدية \| 50\.00 \| 50\.00/,'الجديد فوق ومتعلّم «هدية»');

    // «تعديل» (Enter): الرصيد الحالى أكبر من الأفتتاحى مرفوض (رسالة فارما فلاي)، والأفتتاحى مقفول
    await page.click('.gc-list tbody tr[data-k="1"]');
    await page.keyboard.press('Enter');await page.waitForSelector('.sa-pop [data-balance]');
    assert.equal(await page.$eval('.sa-pop [data-value]',x=>x.disabled),true,'الأفتتاحى مابيتغيرش');
    assert.match(await page.textContent('.sa-pop .ag-muted'),/اتدفع تمنه في درج تجربة · أصدره مالك تجربة/);
    await page.fill('.sa-pop [data-balance]','150');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('.sa-pop .sa-err').textContent==='الرصيد الحالى للكوبون أكبر من الرصيد الأفتتاحى');
    const n=db.saves.length;
    await page.fill('.sa-pop [data-balance]','30');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>!document.querySelector('.sa-pop'));
    assert.equal(db.saves.length,n+1);assert.deepEqual([db.saves[n].id,db.saves[n].serial,db.saves[n].balance],[1,'1001','30']);
    await page.waitForFunction(()=>/^1001.*30\.00/.test(document.querySelector('.gc-list tbody tr.on').textContent.replace(/\s+/g,' ')));

    // «الحركة» (F4): الإصدار والفاتورة اللي اتدفعت بيه والرصيد بعد كل حركة
    await page.keyboard.press('F4');await page.waitForSelector('.gc-moves tbody tr:nth-child(2)');
    assert.deepEqual(await page.$$eval('.gc-moves tbody tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | '))),
      ['2031-01-01 | اصدار | 100.00 | 100.00 | اتدفع تمنه في درج تجربة | مالك تجربة','2031-01-02 | بيع | -60.00 | 40.00 | فاتورة S-2031-000007 | كاشير تجربة']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-coupons-moves-1366.png')});
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.sa-pop'));

    // البحث بالاسم أو الرقم
    await page.fill('#gcFind','عيد');await nRows(page,1);assert.match((await rows(page))[0],/^1002/);
    await page.fill('#gcFind','');await nRows(page,2);
    if(shots){await page.screenshot({path:path.join(shots,'agza-coupons-1366.png')});await page.setViewportSize({width:412,height:860});
      await page.waitForTimeout(150);await page.screenshot({path:path.join(shots,'agza-coupons-412.png')});await page.setViewportSize({width:1366,height:768})}
    await ctx.close();

    // الكاشير: بيشوف الرصيد ويطبع، ومابيصدرش ولا بيعدّل
    const ctx2=await newCtx(),pg2=await ctx2.newPage();pg2.on('pageerror',e=>errs.push(e.message));
    await login(pg2,'kash','test-pass-2');
    await menu(pg2,'كوبونات الهدايا');await nRows(pg2,2);
    assert.deepEqual([await off(pg2,'add'),await off(pg2,'edit'),await off(pg2,'print'),await off(pg2,'moves')],[true,true,false,true]);
    const before=db.saves.length;
    await pg2.keyboard.press('Insert');await pg2.keyboard.press('Enter');await pg2.waitForTimeout(200);
    assert.equal(await pg2.$('.sa-pop'),null,'مفيش شباك اضافة أو تعديل');assert.equal(db.saves.length,before);
    await ctx2.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html «كوبونات الهدايا»: list, all, total, add (gift, auto number), print with barcode, edit (PharmaFly balance rule), moves, search, cashier read-only');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
