// «أجزا» (2026-12-09): «عروض وتخفيضات» (الأصناف ← عمليات أخرى) والعرض في شاشة البيع. الدفتر (/rest/v1) مزيّف بأصناف مصنوعة.
// بيجرب: القايمة الفاضية، «جديد» (البيان والنسبة والمدة، الصنف بالكود وبالاسم، «سعر متغيّر» مرفوض، «بعد الخصم» بيتحسب مع النسبة، Del)،
// «[F10] حفظ» (محفوظ مابدأش) و«ابدأ»، القايمة وتاب «اللي خلصت» (مقفول) و«كل العروض»، البيع بالعرض (عمود «خصم» والإجمالي واللي اتبعت)، «إيقاف العرض» والفاتورة المفتوحة بتتحدّث،
// عرض خلص والفاتورة مفتوحة (الدفتر بيقول والشاشة بتتعدّل)، الصيدلي مايفتحش، وعرض 412. AGZA_SHOTS=<فولدر>.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const ITEMS=[
  {id:101,name_en:'TEST ALPHA 20 TAB',name_ar:'تجربة ألفا',public_price:12.5,pack_parts:2,onhand_units:9,active:true,variable_price:false},
  {id:102,name_en:'TEST BETA SYRUP',name_ar:'تجربة بيتا',public_price:30,pack_parts:1,onhand_units:4,active:true,variable_price:false},
  {id:103,name_en:'TEST GAMMA LOOSE',name_ar:'تجربة جاما',public_price:5,pack_parts:1,onhand_units:3,active:true,variable_price:true}
];
function fakeBooks(){
  const db={calls:[],sales:[],offers:[{id:1,name:'عرض قديم',pct:5,from:'2026-01-01T00:00',to:'2026-01-31T23:59',state:'ended',items:[101]}]};
  const item=id=>ITEMS.find(i=>i.id===Number(id));
  const live=id=>db.offers.find(o=>o.state==='running'&&o.items.includes(Number(id)));
  const view=o=>({id:o.id,name:o.name,pct:o.pct,from:o.from,to:o.to,state:o.state,stopped_at:o.stopped_at||null,sold:0,
    items:o.items.map(id=>{const i=item(id);return {item_id:i.id,name_en:i.name_en,name_ar:i.name_ar,price:i.public_price,after:Math.round(i.public_price*(100-o.pct))/100}})});
  const pos=i=>{if(!i)return null;const o=live(i.id);return {id:i.id,name_en:i.name_en,name_ar:i.name_ar,pack_parts:i.pack_parts,pack_name:'علبة',unit_name:'شريط',sell_by_unit:true,
    price:i.public_price,variable_price:i.variable_price,pass_through:false,track_stock:true,is_controlled:false,needs_rx:false,active:i.active,onhand:i.onhand_units,
    batches:[{batch_id:i.id*10,expiry:'2028-01-31',qty:i.onhand_units*i.pack_parts}],offer:o?o.pct:0,offer_name:o?o.name:null,offer_to:o?o.to.replace('T',' '):null}};
  const lineC=(price,parts,packs,units)=>{const c=Math.round(price*100);return parts<=1||!units?(packs+units)*c:Math.ceil((packs*c+units*c/parts-0.5)/5-1e-7)*5};   // زي ph.line_value: لفوق لأقرب 5 قروش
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
    if(p==='/rpc/offer_list'){const old=!!(body.p&&body.p.old),all=!!(body.p&&body.p.all);db.calls.push(['list',body.p]);
      return json(200,db.offers.filter(o=>all||(old?/ended|stopped/.test(o.state):/running|soon|draft/.test(o.state))).map(o=>({id:o.id,name:o.name,pct:o.pct,from:o.from,to:o.to,items:o.items.length,state:o.state,user:'مالك تجربة'})))}
    if(p==='/rpc/offer_get')return json(200,view(db.offers.find(o=>o.id===body.p_id)));
    if(p==='/rpc/save_offer'){const s=body.p;db.calls.push(['save',s]);
      const bad=s.items.map(item).find(i=>i.variable_price);if(bad)return json(400,{message:'سعر '+bad.name_en+' بيتكتب ساعة البيع: مايدخلش في عرض'});
      let o=s.id&&db.offers.find(x=>x.id===s.id);
      if(!o){o={id:db.offers.length+1};db.offers.push(o)}
      // «[F10] حفظ» (draft): الجديد بيتحفظ مابدأش، واللي بدأ بيفضل شغال
      const draft=!!s.draft&&(!o.state||o.state==='draft');
      Object.assign(o,{name:s.name,pct:s.pct,from:s.from,to:s.to,items:s.items.map(Number),state:draft?'draft':'running'});
      return json(200,{id:o.id,repeat:false,draft})}
    if(p==='/rpc/stop_offer'){const o=db.offers.find(x=>x.id===body.p.id);db.calls.push(['stop',body.p.id]);o.state='stopped';o.stopped_at='2026-12-09T10:30';return json(200,{id:o.id,name:o.name})}
    if(p==='/rpc/pos_item')return json(200,pos(item(/^\d+$/.test(String(body.q))?body.q:0)));
    if(p==='/v_item_list'){
      const and=u.searchParams.get('and')||'';const word=(/name_en\.ilike\.\*?([^*,)]+)\*/.exec(and)||[])[1]||'';
      return json(200,ITEMS.filter(i=>i.name_en.toLowerCase().includes(word.toLowerCase())||i.name_ar.includes(word)));
    }
    // البيع بنفس قاعدة الدفتر: العرض لازم يبقى زي اللي الشاشة حسبت بيه، والقيمة × (1 − النسبة)
    if(p==='/rpc/post_sale'){const s=body.p;let sub=0;
      for(const l of s.lines){const it=item(l.item_id),o=live(l.item_id),pct=o&&!it.variable_price?o.pct:0;
        if(l.offer!=null&&l.offer!==pct)return json(400,{message:'العرض على '+it.name_en+' اتغيّر ('+pct+' ٪ دلوقتي): الإجمالي هيتعدّل'});
        const price=l.price!=null?l.price:it.public_price,v=lineC(price,it.pack_parts,l.packs||0,l.units||0);
        sub+=pct?Math.round(v*(100-pct)/100):v}
      const paid=(s.payments||[]).reduce((a,x)=>a+Math.round(x.amount*100),0);
      if(paid>sub)return json(400,{message:`المدفوع (${paid/100}) أكتر من الإجمالي (${sub/100}): سجّل اللي اتاخد بس`});
      if(sub-paid>0)return json(400,{message:`فاضل ${(sub-paid)/100} ومفيش عميل: اختار العميل أو كمّل الدفع`});
      db.sales.push(s);return json(200,{sale_id:db.sales.length,no:'S-'+db.sales.length,total:sub/100,paid:paid/100,on_credit:0,repeat:false})}
    if(p==='/v_customer_list'||p==='/customers'||p==='/v_customer_pick')return json(200,[]);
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
    const openOffers=async page=>{await page.evaluate(()=>{const it=window.AgzaApp.MENUS[1].items.find(x=>x.name==='عمليات أخرى').sub[1];
      document.querySelector('.ag-menu[data-menu="1"] .ag-menu-btn').click();
      [...document.querySelectorAll('.ag-menu[data-menu="1"] .ag-item')].find(b=>b.textContent.includes(it[0])).click()})};
    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    const msgHas=(re,sel='#ofMsg')=>page.waitForFunction(([s,q])=>new RegExp(s).test((document.querySelector(q)||{}).textContent||''),[re.source,sel]);
    const rows=()=>page.$$eval('.ag-win-body .sa-rows tr',t=>t.map(r=>[...r.children].map(c=>c.textContent.trim())));
    const nRows=n=>page.waitForFunction(n=>document.querySelectorAll('.ag-win-body .sa-rows tr').length===n,n);
    const item=async c=>{await page.fill('#ofItem',c);await page.press('#ofItem','Enter')};
    await login(page,'taher','test-pass-1');

    // القايمة فاضية (العرض القديم مش فيها، زي فارما فلاي)
    await openOffers(page);
    assert.match(await page.textContent('.ag-win-bar b'),/عروض خصومات/);
    await page.waitForFunction(()=>/مفيش عروض شغالة/.test(document.querySelector('.of-empty').textContent));
    assert.equal(await page.locator('.of-rows tr').count(),0);
    assert.equal(await page.isDisabled('[data-act="open"]'),true);

    // «جديد»: البيان ← Enter ← النسبة، والمدة جاهزة (النهارده لأسبوع)
    await page.click('[data-act="new"]');
    await page.waitForSelector('#ofName');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'ofName');
    await page.keyboard.type('عرض الشتا');await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'ofPct');
    await page.keyboard.type('10');
    assert.equal(await page.inputValue('#ofFromT'),'00:00');assert.equal(await page.inputValue('#ofToT'),'23:59');
    assert.match(await page.inputValue('#ofFromD'),/^\d{4}-\d\d-\d\d$/);
    // الصنف بالكود، وبالاسم من «بحث عن صنف»، و«سعر متغيّر» مرفوض
    await item('102');await nRows(1);
    let r=await rows();assert.deepEqual([r[0][1],r[0][2].startsWith('TEST BETA SYRUP'),r[0][3],r[0][4]],['102',true,'30.00','27.00']);
    await item('alpha');await page.waitForSelector('.sa-pop[data-name="find"] tbody tr');await page.keyboard.press('Enter');
    await nRows(2);r=await rows();assert.deepEqual([r[1][1],r[1][3],r[1][4]],['101','12.50','11.25']);
    await item('103');await msgHas(/بيتكتب ساعة البيع/);await nRows(2);
    await item('102');await msgHas(/في العرض فعلًا/);await nRows(2);
    // النسبة بتتغيّر ← «بعد الخصم» على طول
    await page.fill('#ofPct','20');await page.waitForFunction(()=>document.querySelector('.sa-rows tr td.of-after').textContent==='24.00');
    await page.fill('#ofPct','10');
    // Del بيشيل الصنف المختار
    await page.click('.sa-rows tr[data-k="1"] td:nth-child(3)');
    await page.keyboard.press('Delete');await nRows(1);
    await item('101');await nRows(2);
    if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,'agza-offers-form-1366.png')})}
    // Esc وفيه تغيير: «متأكد من الخروج بدون حفظ؟» («نعم» عليها المؤشر من 2026-12-14، فـ«لا» بحرف N = يفضل في العرض)
    await page.keyboard.press('Escape');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.equal(await page.textContent('.sa-qtext'),'متأكد من الخروج بدون حفظ؟');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-yes')),true);await page.keyboard.press('KeyN');assert.equal(await page.isVisible('#ofName'),true);await nRows(2);

    // «[F10] حفظ»: بيتحفظ ومابيبدأش («محفوظ (مابدأش)»)، و«إيقاف العرض» بقى «الغاء العرض»
    assert.match(await page.textContent('.it-bottom'),/حفظ\s*\[F10\]\s*ابدأ/);
    await page.click('#ofName');await page.keyboard.press('F10');
    await msgHas(/العرض اتحفظ ومابدأش: «ابدأ» يشغّله في البيع/);
    assert.equal(db.calls.filter(c=>c[0]==='save')[0][1].draft,true,'«حفظ» = draft');
    assert.match(await page.textContent('[data-s="state"]'),/محفوظ \(مابدأش\)/);
    assert.equal(await page.textContent('[data-act="stop"]'),'الغاء العرض');
    if(shots)await page.screenshot({path:path.join(shots,'agza-offers-draft-1366.png')});
    // «ابدأ» على المحفوظ: بيشغّله
    await page.click('[data-act="start"]');
    await msgHas(/العرض بدأ: شغال من دلوقتي في البيع/);
    const sent=db.calls.filter(c=>c[0]==='save').at(-1)[1];assert.equal(sent.draft,undefined,'«ابدأ» من غير draft');
    assert.equal(await page.textContent('[data-act="stop"]'),'إيقاف العرض');
    assert.equal(sent.name,'عرض الشتا');assert.equal(sent.pct,10);assert.deepEqual(sent.items,[102,101]);
    assert.match(sent.from,/^\d{4}-\d\d-\d\dT00:00$/);assert.match(sent.to,/^\d{4}-\d\d-\d\dT23:59$/);assert.ok(sent.client_uuid);
    assert.match(await page.textContent('[data-s="state"]'),/شغال/);
    assert.equal(await page.isDisabled('[data-act="stop"]'),false);

    // Esc ← القايمة فيها العرض، وتاب «اللي خلصت» فيه القديم ومقفول
    await page.keyboard.press('Escape');
    await page.waitForSelector('.of-rows tr');
    r=await page.$$eval('.of-rows tr',t=>t.map(x=>[...x.children].map(c=>c.textContent.trim())));
    assert.deepEqual([r[0][0],r[0][1],r[0][4],r[0][5],r[0][6]],['عرض الشتا','10%','2','شغال','مالك تجربة']);   // «المستخدم» زي فارما فلاي
    if(shots)await page.screenshot({path:path.join(shots,'agza-offers-list-1366.png')});
    // «كل العروض»: الشغال واللي خلص مع بعض
    await page.click('[data-tab="all"]');
    await page.waitForFunction(()=>/عرض قديم/.test(document.querySelector('.of-rows').textContent)&&/عرض الشتا/.test(document.querySelector('.of-rows').textContent));
    assert.deepEqual(db.calls.filter(c=>c[0]==='list').at(-1)[1],{old:false,all:true});
    assert.equal(await page.getAttribute('[data-tab="all"]','aria-selected'),'true');
    await page.click('[data-tab="old"]');
    await page.waitForFunction(()=>/عرض قديم/.test(document.querySelector('.of-rows').textContent)&&!/عرض الشتا/.test(document.querySelector('.of-rows').textContent));
    await page.keyboard.press('Enter');
    await page.waitForSelector('#ofName');
    assert.equal(await page.isDisabled('#ofName'),true,'العرض اللي خلص مقفول');
    assert.equal(await page.isDisabled('[data-act="start"]'),true);assert.equal(await page.isDisabled('[data-act="stop"]'),true);
    assert.equal(await page.isHidden('.of-entry'),true);
    assert.match(await page.textContent('[data-s="state"]'),/خلص/);
    await page.keyboard.press('Escape');await page.waitForSelector('.of-tabs');
    await page.click('[data-act="exit"]');await page.waitForSelector('.ag-win',{state:'detached'});

    // البيع: الشراب عليه عرض 10٪: «خصم» 10% والإجمالي 27، واللي اتبعت فيه النسبة
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    await page.keyboard.type('102');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1);
    r=await rows();assert.deepEqual([r[0][5],r[0][6],r[0][9]],['30.000','10%','27.000']);
    assert.equal(await page.textContent('.sa-total strong'),'27.00');
    assert.match(await page.textContent('.sa-info'),/عرض «عرض الشتا»: خصم 10%/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-offers-sale-1366.png')});
    await page.keyboard.press('KeyC');await page.waitForSelector('.sa-pop[data-name="cash"]');
    assert.equal(await page.inputValue('[data-paid]'),'27.00');
    await page.keyboard.press('Enter');
    await msgHas(/اتحفظت: فاتورة رقم S-1/,'.sa-msg');
    assert.deepEqual(db.sales[0].lines,[{item_id:102,packs:1,units:0,batch_id:1020,offer:10,vat:0,pp:30}]);
    assert.deepEqual(db.sales[0].payments,[{method:'cash',amount:27}]);

    // فاتورة مفتوحة والعرض اتوقف: لما شاشة البيع تتفتح تاني السعر بيرجع كامل
    await page.keyboard.press('Control+KeyS');
    await page.keyboard.type('102');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('.sa-total strong').textContent==='27.00');
    await page.keyboard.press('Escape');await page.waitForSelector('.ag-win',{state:'detached'});
    await openOffers(page);await page.waitForSelector('.of-rows tr');
    await page.dblclick('.of-rows tr[data-k="0"]');await page.waitForSelector('#ofName');
    await page.click('[data-act="stop"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-qtext'),/إيقاف العرض «عرض الشتا»/);
    await page.keyboard.press('KeyY');
    await msgHas(/العرض اتوقف: البيع رجع بالسعر كامل/);
    assert.match(await page.textContent('[data-s="state"]'),/اتوقف/);
    assert.equal(await page.isDisabled('#ofItem'),true);
    await page.click('[data-act="back"]');await page.waitForFunction(()=>/مفيش عروض شغالة/.test(document.querySelector('.of-empty').textContent));
    await page.click('[data-act="exit"]');
    // الفاتورة اللي فضلت مفتوحة لسه بالعرض على الشاشة: الحفظ ← الدفتر بيقول إن العرض خلص، والإجمالي بيرجع 30، والحفظ التاني من غير عرض
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    assert.equal(await page.textContent('.sa-total strong'),'27.00');
    await page.keyboard.press('KeyC');await page.waitForSelector('.sa-pop[data-name="cash"]');await page.keyboard.press('Enter');
    await msgHas(/عرض على صنف بدأ أو خلص من ساعة ما نزل/,'.sa-msg');
    await page.waitForFunction(()=>document.querySelector('.sa-total strong').textContent==='30.00');
    r=await rows();assert.equal(r[0][6],'0');
    await page.keyboard.press('KeyC');await page.waitForSelector('.sa-pop[data-name="cash"]');await page.keyboard.press('Enter');
    await msgHas(/اتحفظت: فاتورة رقم S-2/,'.sa-msg');
    assert.deepEqual(db.sales[1].lines,[{item_id:102,packs:1,units:0,batch_id:1020,vat:0,pp:30}]);

    // عرض بدأ والفاتورة على الشاشة: المدفوع بقى أكتر من الإجمالي ← الشاشة بتتحدّث بالعرض، والحفظ بالنسبة
    await page.keyboard.type('102');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('.sa-total strong').textContent==='30.00');
    db.offers.push({id:9,name:'عرض يوم',pct:20,from:'2026-12-01T00:00',to:'2026-12-31T23:59',state:'running',items:[102]});
    await page.keyboard.press('KeyC');await page.waitForSelector('.sa-pop[data-name="cash"]');await page.keyboard.press('Enter');
    await msgHas(/عرض على صنف بدأ أو خلص من ساعة ما نزل/,'.sa-msg');
    await page.waitForFunction(()=>document.querySelector('.sa-total strong').textContent==='24.00');
    await page.keyboard.press('KeyC');await page.waitForSelector('.sa-pop[data-name="cash"]');await page.keyboard.press('Enter');
    await msgHas(/اتحفظت: فاتورة رقم S-3/,'.sa-msg');
    assert.deepEqual(db.sales[2].lines,[{item_id:102,packs:1,units:0,batch_id:1020,offer:20,vat:0,pp:30}]);
    assert.deepEqual(db.sales[2].payments,[{method:'cash',amount:24}]);    await ctx.close();

    // الصيدلي مايفتحش العروض
    const c2=await newCtx(),p2=await c2.newPage();p2.on('pageerror',e=>errs.push(e.message));
    await login(p2,'phar','test-pass-3');await openOffers(p2);
    assert.match(await p2.textContent('.ag-win-body'),/للمالك والمدير/);
    await c2.close();

    // الموبايل: القايمة والعرض من غير سحب بالعرض
    const c3=await newCtx(412,860),p3=await c3.newPage();p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'taher','test-pass-1');await openOffers(p3);
    await p3.waitForSelector('.of-rows tr');
    const fits=()=>p3.evaluate(()=>document.documentElement.scrollWidth<=412&&[...document.querySelectorAll('.sa-grid')].every(g=>g.scrollWidth<=g.clientWidth+1));
    assert.equal(await fits(),true,'القايمة من غير سحب بالعرض');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-offers-list-412.png'),fullPage:true});
    await p3.click('[data-act="new"]');await p3.waitForSelector('#ofName');
    await p3.fill('#ofName','عرض موبايل');await p3.fill('#ofPct','15');
    await p3.fill('#ofItem','101');await p3.press('#ofItem','Enter');
    await p3.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1);
    assert.equal(await fits(),true,'العرض من غير سحب بالعرض');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-offers-form-412.png'),fullPage:true});
    await c3.close();
    assert.deepEqual(errs,[]);
    console.log('PASS: agza.html offers: list, new offer (code/name/variable refused/after-discount/Del), start, ended tab locked, sale with offer, stop + open bill refresh, offer ended while open, role, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
