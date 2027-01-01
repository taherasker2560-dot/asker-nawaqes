// «أجزا» المرحلة 3 (2026-12-07): «تعديل المخزون» (Ctrl+B). الدفتر (/rest/v1) مزيّف في الذاكرة بأصناف مصنوعة: مفيش PostgreSQL ولا أي طلب
// بره. بيجرب: الكود ← اختيار العملية ← الصلاحية ← الكمية والأجزاء، الإضافة بصلاحية جديدة (وسؤال القرب)، التصفير، الهالك، رفض أكتر من
// الموجود، حذف سطر، «خروج» ← «حفظ؟» ← «الغاء المدخلات؟»، السطور بتفضل بعد قفل الشباك، الصيدلي مايفتحهاش، وعرض 412. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const items={
    '501':{id:501,name_en:'TEST TAB 30',name_ar:'أقراص تجربة',price:60,supplier:'DEMO VENDOR',pack_parts:3,active:true,track_stock:true,onhand:13,has_expiry:true,batches:[{expiry:'2028-01',qty:4},{expiry:'2029-05',qty:9}]},
    '502':{id:502,name_en:'SAMPLE CREAM',name_ar:'كريم تجربة',price:25,pack_parts:1,active:true,track_stock:true,onhand:2,has_expiry:false,batches:[{expiry:null,qty:2}]},
    '503':{id:503,name_en:'EMPTY SYRUP',name_ar:'',price:40,pack_parts:1,active:true,track_stock:true,onhand:0,has_expiry:true,batches:[]},
    '1':{id:1,name_en:'MISC ITEMS',name_ar:'أصناف متنوعة',price:0,pack_parts:1,active:true,track_stock:false,onhand:0,has_expiry:null,batches:[]}};
  const db={saves:[],fail:false,asks:[]};
  function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,'');
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-owner',name:'م. طاهر',role:'owner'});
      if(body.username==='phar'&&body.password==='test-pass-3')return json(200,{token:'tok-phar',name:'صيدلي',role:'pharmacist'});
      return json(401,{error:'غلط'});
    }
    if(!/^Bearer tok-/.test(auth))return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/adjust_item'){db.asks.push(body);return json(200,items[body.q]||null)}
    if(p==='/rpc/store_list')return json(200,[{id:1,no:1,name:'المخزن الرئيسي',expired:false,default:true},{id:2,no:2,name:'مخزن الهالك',expired:true,default:false}]);
    if(p==='/rpc/save_stock_adjust'){
      if(db.fail)return json(400,{message:'سطر 1: «TEST TAB 30» الكمية أكتر من الموجود بنفس تاريخ الصلاحية'});
      db.saves.push(body.p);const w=body.p.lines.some(l=>l.op==='waste');
      return json(200,{no:'ADJ-2026-000001',waste_no:w?'ADJ-2026-000002':null,lines:body.p.lines.length,repeat:false});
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
    const newCtx=async()=>{const c=await browser.newContext({viewport:{width:1366,height:768},timezoneId:'Africa/Cairo'});
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,p)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png')})};
    const step=s=>page.waitForFunction(x=>document.activeElement&&document.activeElement.getAttribute('data-step')===x,s);
    const type=async(s,v)=>{await step(s);await page.keyboard.type(v);await page.keyboard.press('Enter')};
    const pop=name=>page.waitForSelector(`.sa-pop[data-name="${name}"]`);
    const noPop=()=>page.waitForSelector('.sa-pop',{state:'detached'});
    const msgHas=re=>page.waitForFunction(s=>new RegExp(s).test((document.querySelector('#ajMsg')||{}).textContent||''),re.source);
    const lines=()=>page.$$eval('.aj-grid tr[data-i]',t=>t.map(r=>[1,4,5,6,7].map(i=>r.children[i].textContent.trim())));
    const info=()=>page.$$eval('.aj-info b',b=>b.map(x=>x.textContent));
    await login(page,'taher','test-pass-1');
    await page.keyboard.press('Control+KeyB');
    assert.match(await page.textContent('.ag-win-bar b'),/تعديل المخزون/);
    // «المخزن» زي فارما فلاي: «المخزن الافتراضى - …»
    await page.waitForFunction(()=>document.querySelector('[data-i="store"]').textContent==='المخزن الافتراضى - المخزن الرئيسي');

    // كود مش موجود، وصنف مالوش رصيد
    await type('code','999');await msgHas(/مفيش صنف/);
    await page.fill('.aj-in','1');await page.keyboard.press('Enter');await msgHas(/مالوش رصيد في المخزن/);

    // خصم: العملية ← الصلاحية ← علب ثم أجزاء. فوق بيانات الصنف
    await page.fill('.aj-in','501');await page.keyboard.press('Enter');await pop('op');
    assert.deepEqual(await info(),['TEST TAB 30','4 : 1','Yes','3','60.00','DEMO VENDOR']);   // سعر البيع والمورد الأساسي زي فارما فلاي
    await shot('agza-adjust-op-1366');
    await page.keyboard.press('Enter');await pop('expiry');
    await shot('agza-adjust-expiry-1366');
    await page.keyboard.press('Enter');
    await type('qty','2');await type('parts','0');await pop('msg');      // 6 وحدات والصلاحية فيها 4: رسالة زي فارما فلاي، مش سطر
    assert.match(await page.textContent('.sa-pop[data-name="msg"]'),/الكمية المدخلة اكبر من الكمية الموجودة ولها نفس تاريخ الصلاحية/);
    await page.keyboard.press('Enter');await noPop();
    await page.keyboard.press('Control+KeyA');await type('qty','1');await type('parts','1');
    await page.waitForSelector('.aj-grid tr[data-i="0"]');
    assert.deepEqual(await lines(),[['501','خصم','1','1','01/2028']]);

    // نفس الصلاحية تاني: الباقي بعد السطر اللي فات (0 : 0 خلاص) فمابتتعرضش
    await page.fill('.aj-in','501');await page.keyboard.press('Enter');await pop('op');await page.keyboard.press('Enter');await pop('expiry');
    assert.deepEqual(await page.$$eval('.sa-pop tbody tr',t=>t.map(r=>r.textContent)),['05/202930']);
    await page.keyboard.press('Escape');await noPop();

    // اضافة: صلاحية قريبة بتسأل، «نعم» عليها المؤشر
    await page.fill('.aj-in','501');await page.keyboard.press('Enter');await pop('op');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
    await type('qty','2');await type('parts','0');
    await type('exp','13/2029');await msgHas(/شهر وسنة/);
    // صلاحية فاتت: «تاريخ الصلاحية المدخل انتهى بالفعل» (زي فارما فلاي) والخانة بتفضى
    await page.keyboard.press('Control+KeyA');await type('exp','112026');await msgHas(/تاريخ الصلاحية المدخل انتهى بالفعل/);
    // الشهر الجاي بساعة الصفحة (كان 01/2027 مكتوب بالإيد، فوقع أول ما السنة دخلت)
    const next=await page.evaluate(()=>{const d=new Date(),n=new Date(d.getFullYear(),d.getMonth()+1,1);return String(n.getMonth()+1).padStart(2,'0')+'/'+n.getFullYear();});
    await page.keyboard.press('Control+KeyA');await type('exp',next.replace('/',''));await pop('ask');
    assert.match(await page.textContent('.sa-qtext'),/متبقى على انتهاء صلاحيته 1 شهر/);
    await page.keyboard.press('Enter');await noPop();
    assert.deepEqual((await lines())[1],['501','اضافة','2','',next]);

    // الهالك (4) على صنف من غير صلاحية: مفيش اختيار صلاحية
    await page.fill('.aj-in','502');await page.keyboard.press('Enter');await pop('op');await page.keyboard.press('4');
    await type('qty','1');
    await page.waitForSelector('.aj-grid tr[data-i="2"]');
    assert.deepEqual((await lines())[2],['502','هادر','1','','']);

    // التصفير (3): صنف رصيده صفر أصلًا بيقول
    await page.fill('.aj-in','503');await page.keyboard.press('Enter');await pop('op');await page.keyboard.press('3');await msgHas(/رصيده صفر أصلًا/);
    await page.fill('.aj-in','503');await page.keyboard.press('Enter');await pop('op');await page.keyboard.press('Enter');await msgHas(/مفيش رصيد تخصم منه/);

    // Delete على السطر المختار
    await page.click('.aj-grid tr[data-i="1"]');await page.keyboard.press('Delete');
    await page.waitForFunction(()=>document.querySelectorAll('.aj-grid tr[data-i]').length===2);
    await shot('agza-adjust-lines-1366');

    // قفل الشباك من × : السطور بتفضل
    await page.click('.ag-win-bar .ag-close');await page.keyboard.press('Control+KeyB');
    await page.waitForFunction(()=>document.querySelectorAll('.aj-grid tr[data-i]').length===2);await msgHas(/2 سطر لسه ماتحفظوش/);

    // «خروج» ← «لا» ← «لا» = يفضل. وبعدين «نعم» والدفتر يرفض: السطور بتفضل بالرسالة
    await page.click('[data-act="exit"]');await pop('ask');assert.match(await page.textContent('.sa-qtext'),/حفظ هذه التعديلات على المخزون/);
    await page.keyboard.press('KeyN');await page.waitForFunction(()=>/الغاء المدخلات/.test((document.querySelector('.sa-qtext')||{}).textContent||''));
    await page.keyboard.press('KeyN');await noPop();assert.equal(db.saves.length,0);
    // «جديد» زي فارما فلاي: فيه سطور ماتحفظتش = نفس السؤالين، و«لا» «لا» بيسيبها
    await page.click('[data-act="new"]');await pop('ask');assert.match(await page.textContent('.sa-qtext'),/حفظ هذه التعديلات على المخزون/);
    await page.keyboard.press('KeyN');await page.waitForFunction(()=>/الغاء المدخلات/.test((document.querySelector('.sa-qtext')||{}).textContent||''));
    await page.keyboard.press('KeyN');await noPop();assert.equal((await lines()).length,2);
    db.fail=true;await page.click('[data-act="exit"]');await page.keyboard.press('Enter');await msgHas(/ماتحفظش: سطر 1/);
    assert.equal((await lines()).length,2);
    db.fail=false;await page.click('[data-act="exit"]');await page.keyboard.press('Enter');await msgHas(/اتحفظ ADJ-2026-000001 وADJ-2026-000002 \(الهادر\)/);
    assert.equal((await lines()).length,0);
    const p=db.saves[0];
    assert.match(p.client_uuid,/^[0-9a-f-]{36}$/);
    assert.equal(p.location_id,null,'المخزن الافتراضي');assert.equal(db.asks[0].p_store,null);
    assert.deepEqual(p.lines,[{item_id:501,op:'deduct',units:4,expiry:'2028-01'},{item_id:502,op:'waste',units:1,expiry:null}]);
    // «جديد» على شاشة فاضية: يبدأ على طول ويستنى الكود
    await page.click('[data-act="new"]');await msgHas(/اكتب كود الصنف/);assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('data-step')),'code');
    // زرار «..» يختار مخزن تاني: الرصيد والصلاحيات والحفظ على المخزن ده
    await page.click('[data-act="store"]');await pop('store');
    assert.deepEqual(await page.$$eval('.sa-pop[data-name="store"] tbody tr',t=>t.map(r=>r.textContent.trim())),['المخزن الرئيسي (الافتراضى)','مخزن الهالك']);
    if(shots)await shot('agza-adjust-store-1366');
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await noPop();
    assert.equal(await page.textContent('[data-i="store"]'),'مخزن الهالك');await msgHas(/المخزن: مخزن الهالك/);
    await page.fill('.aj-in','501');await page.keyboard.press('Enter');await pop('op');
    assert.equal(db.asks.at(-1).p_store,2,'الصنف برصيده في المخزن المختار');
    await page.keyboard.press('3');await pop('ask');await page.keyboard.press('KeyY');await page.waitForSelector('.aj-grid tr[data-i="0"]');
    await page.click('[data-act="store"]');await msgHas(/احفظ السطور اللي فوق الأول/);   // فيه سطر ماتحفظش: مايتغيرش
    await page.click('[data-act="exit"]');await pop('ask');await page.keyboard.press('Enter');await msgHas(/اتحفظ ADJ-2026-000001/);
    assert.equal(db.saves.at(-1).location_id,2,'الحفظ على مخزن الهالك');
    assert.equal(await page.textContent('[data-i="store"]'),'مخزن الهالك','المخزن بيفضل للتعديل اللي بعده');
    await page.click('[data-act="store"]');await pop('store');await page.keyboard.press('1');await noPop();   // يرجع للافتراضي
    assert.equal(await page.textContent('[data-i="store"]'),'المخزن الافتراضى - المخزن الرئيسي');
    await page.click('[data-act="exit"]');await page.waitForSelector('.aj-grid',{state:'detached'});   // فاضية: بتقفل على طول

    // إلغاء المدخلات
    await page.keyboard.press('Control+KeyB');await page.fill('.aj-in','501');await page.keyboard.press('Enter');await pop('op');await page.keyboard.press('3');
    // التصفير بيسأل زي فارما فلاي (من 2026-12-14 «نعم» عليها المؤشر)
    await pop('ask');assert.match(await page.textContent('.sa-qtext'),/متأكد من تصفير الكمية الموجودة بالمخزن للصنف .*ستتحول الى صفر/);
    await page.keyboard.press('KeyY');
    await page.waitForSelector('.aj-grid tr[data-i="0"]');assert.deepEqual(await lines(),[['501','تصفير','4','1','']]);
    await page.keyboard.press('Escape');await pop('ask');await page.keyboard.press('KeyN');await page.keyboard.press('KeyY');
    await page.waitForSelector('.aj-grid',{state:'detached'});assert.equal(db.saves.length,2,'«الغاء المدخلات» ماحفظش (الاتنين اللي قبل: الافتراضي والهالك)');

    // الموبايل (412): مفيش سكرول للصفحة بالعرض، والجدول بيتسحب جوه مربعه وخانة الكتابة باينة
    await page.setViewportSize({width:412,height:860});
    await page.keyboard.press('Control+KeyB');await page.fill('.aj-in','501');await page.keyboard.press('Enter');await pop('op');
    await shot('agza-adjust-op-412');
    await page.keyboard.press('Enter');await pop('expiry');await page.keyboard.press('Enter');await step('qty');
    const w=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
    assert.ok(w<=1,'مفيش سكرول بالعرض: '+w);
    const seen=await page.evaluate(()=>{const r=document.activeElement.getBoundingClientRect();return r.left>=0&&r.right<=window.innerWidth});
    assert.ok(seen,'خانة الكمية باينة على الموبايل');
    const inner=await page.evaluate(()=>{const g=document.querySelector('.aj-grid');return g.scrollWidth-g.clientWidth});
    assert.ok(inner<=1,'الجدول من غير سحب بالعرض على الموبايل: '+inner);
    await shot('agza-adjust-qty-412');
    await ctx.close();

    const ctx3=await newCtx(),p3=await ctx3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'phar','test-pass-3');
    await p3.keyboard.press('Control+KeyB');await p3.waitForSelector('.ag-soon-h');
    assert.match(await p3.textContent('.ag-soon-h'),/الشاشة دي للمالك والمدير/);
    await ctx3.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html stock adjustment screen (Ctrl+B): deduct, add, waste, zero, limits, delete line, kept draft, save/cancel, role, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
