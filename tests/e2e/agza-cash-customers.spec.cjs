// «أجزا» (2026-12-11): «كروت العملاء - نقدا» (قايمة مبيعات ← كروت العملاء ← نقدا): «بيانات عميل نقدى» بالمدينة والبريد وخصمه،
// «طباعة كارت للعميل» بباركود، «تقرير العملاء النقدي»، و«استخدام العملاء النقدى» في الإعدادات، وشباك «مبيعات نقدية» بكود واسم العميل وخصمه من كارته،
// والاسكانر على كارت العميل في شاشة البيع. الدفتر (/rest/v1) مزيّف بأسماء وأرقام مصنوعة. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={items:[{id:301,name_en:'DEMOTAB 10',name_ar:'ديمو تاب',price:100,onhand:9,batches:[{batch_id:71,expiry:'2028-04-30',qty:9}]},
      {id:302,name_en:'DEMOSYR 60',name_ar:'ديمو شراب',price:50,onhand:5,batches:[{batch_id:72,expiry:'2028-06-30',qty:5}]}],
    customers:[{id:100045,legacy_id:'45',name:'عميلة نقدي تجربة',phone:'201001112223',other_phones:[],address:'شارع تجربة',city:'مدينة تجربة',email:null,discount_pct:5,is_cash:true,active:true},
      {id:100046,legacy_id:null,name:'عميل نقدي بدون خصم',phone:null,other_phones:[],address:null,city:null,email:null,discount_pct:0,is_cash:true,active:true},
      {id:100050,legacy_id:'50',name:'عميل آجل تجربة',phone:null,other_phones:[],address:null,city:null,email:null,discount_pct:10,is_cash:false,active:true}],
    cashOn:false,must:false,posted:[],saved:[],calls:[],settings:null};
  const item=id=>db.items.find(i=>i.id===Number(id));
  const cust=id=>db.customers.find(c=>c.id===Number(id));
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),m=req.method(),sp=u.searchParams;
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    db.calls.push(m+' '+p+u.search);
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      if(body.username==='saydaly'&&body.password==='test-pass-2')return json(200,{token:'tok-2',name:'صيدلي تجربة',role:'pharmacist',menus:['sales','cashcards'],perms:{}});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(!['Bearer tok-1','Bearer tok-2'].includes(auth))return json(401,{message:'JWT'});
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',
      lines:['','','شكرا لزيارتكم','',''],after_cash:true,after_credit:false,copies:1,order:'sale',max_discount:3,pay_methods:[],coupons:false,
      cash_customers:db.cashOn,cash_customer_must:db.must});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/pos_item'){const it=item(String(body.q).trim());
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:1,pack_name:'علبة',unit_name:'علبة',sell_by_unit:false,price:it.price,variable_price:false,
        pass_through:false,track_stock:true,is_controlled:false,needs_rx:false,active:true,onhand:it.onhand,batches:it.batches,supplier:null,expired_units:0,sale_blocked:false}:null)}
    if(p==='/rpc/pos_subs')return json(200,[]);
    // اختيار العميل في البيع (ph.v_customer_pick): نقدي بس، بالكود أو رقمه في أجزا، أو بجزء من الاسم
    if(p==='/v_customer_pick'){let r=db.customers.slice();
      if(sp.get('is_cash')==='eq.true')r=r.filter(c=>c.is_cash);
      if(sp.get('active')==='eq.true')r=r.filter(c=>c.active);
      if(sp.get('id'))r=r.filter(c=>'eq.'+c.id===sp.get('id'));
      const or=sp.get('or');if(or){const x=/legacy_id\.eq\.(\d+),id\.eq\.(\d+)/.exec(or);r=r.filter(c=>String(c.legacy_id)===x[1]||String(c.id)===x[2])}
      const and=sp.get('and');if(and){const ws=[...and.matchAll(/name\.ilike\.\*([^*]+)\*/g)].map(x=>x[1]);r=r.filter(c=>ws.every(w=>c.name.includes(w)||String(c.phone||'').includes(w)))}
      return json(200,r.map(c=>({id:c.id,name:c.name,phone:c.phone,credit_limit:0,balance:0,active:c.active,legacy_id:c.legacy_id,max_ticket:0,discount_pct:c.discount_pct,is_cash:c.is_cash})))}
    // «كروت العملاء ← نقدا»
    if(p==='/customers'){assert.equal(sp.get('is_cash'),'eq.true','القايمة للعملاء النقديين بس');
      return json(200,db.customers.filter(c=>c.is_cash).map(c=>({id:c.id,legacy_id:c.legacy_id,name:c.name,phone:c.phone,other_phones:c.other_phones,active:c.active})))}
    if(p==='/rpc/customer_card'){const c=cust(body.p_id);if(!c)return json(200,null);
      return json(200,{id:c.id,code:c.legacy_id||String(c.id),name:c.name,phones:c.phone?['0'+c.phone.slice(2)]:[],area:null,address:c.address,terms:null,credit_limit:0,max_ticket:0,
        discount_pct:c.discount_pct,city:c.city,email:c.email,is_credit:false,is_delivery:false,is_cash:c.is_cash,active:c.active,balance:0})}
    if(p==='/rpc/save_customer'){const x=body.p;db.saved.push(x);
      if(!x.cash)return json(400,{message:'كارت النقدي لازم cash'});
      if(x.discount_pct!=null&&auth!=='Bearer tok-1')return json(400,{message:'نسبة خصم العميل للمالك والمدير بس'});
      let c=x.id?cust(x.id):null;
      if(!c){c={id:100100+db.saved.length,legacy_id:null,other_phones:[],is_cash:true,active:true,discount_pct:0};db.customers.push(c)}
      Object.assign(c,{name:x.name,address:x.address||null,city:x.city||null,email:x.email||null,phone:(x.phones||[])[0]?'20'+String(x.phones[0]).slice(1):null},x.discount_pct!=null?{discount_pct:x.discount_pct}:{});
      return json(200,{id:c.id,name:c.name,warn:null})}
    if(p==='/rpc/cash_customers_report'){const f=body.p||{};
      return json(200,db.customers.filter(c=>c.is_cash).map(c=>({id:c.id,code:c.legacy_id||String(c.id),name:c.name,phone:c.phone?'0'+c.phone.slice(2):null,address:c.address,city:c.city,
        email:c.email,discount_pct:c.discount_pct,active:c.active,sales_n:f.from?0:(c.id===100045?3:0),returns_n:0,total:f.from?0:(c.id===100045?285:0),last_at:c.id===100045&&!f.from?'2031-01-15T09:30:00Z':null})))}
    if(p==='/rpc/settings_get')return json(200,Object.assign({pharmacy_name:'صيدلية تجربة',can_edit:true,day_starts_at:6,backup_dirs:['D:\\AgzaBackups'],backup_every_hours:0,backup_keep:8,
      backup_idle_minutes:0,receipt_after_cash:true,receipt_after_credit:false,receipt_copies:1,receipt_lines:['','','','',''],drawer_keep:0},{use_cash_customers:db.cashOn,cash_customer_must:db.must}));
    if(p==='/rpc/save_settings'){db.settings=body.p;db.cashOn=!!body.p.use_cash_customers;db.must=db.cashOn&&!!body.p.cash_customer_must;return json(200,{pharmacy_name:body.p.pharmacy_name})}
    if(p==='/rpc/post_sale'){const s=body.p;
      const sub=s.lines.reduce((a,l)=>a+(l.packs||0)*Math.round(item(l.item_id).price*100),0),total=sub-Math.round((s.discount||0)*100);
      const paid=(s.payments||[]).reduce((a,x)=>a+Math.round(x.amount*100),0);
      if(paid!==total)return json(400,{message:'المدفوع غير الإجمالي'});
      db.posted.push(s);const id=db.posted.length,no='S-2031-'+String(id).padStart(6,'0');
      return json(200,{sale_id:id,no,total:total/100,paid:paid/100,on_credit:0,unpaid:0,repeat:false})}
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
      await c.addInitScript(()=>{window.print=()=>{}});   // المتصفح بيتجاهل الدوسة وهو بيطبع، والاختبار بيدوس في نفس اللحظة
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,p)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',p);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const menu=(page,text,m)=>page.evaluate(([t,i])=>{document.querySelector(`.ag-menu[data-menu="${i}"] .ag-menu-btn`).click();
      [...document.querySelectorAll(`.ag-menu[data-menu="${i}"] .ag-item`)].find(b=>b.textContent.trim()===t||b.querySelector('span')&&b.querySelector('span').textContent.trim()===t).click()},[text,m]);
    const openCash=async page=>{await menu(page,'نقدا',2);await page.waitForSelector('.ag-win[data-kind="cashcards"] #cdRows tr')};
    const names=page=>page.$$eval('#cdRows tr td:first-child span',s=>s.map(x=>x.textContent));
    const cdMsg=(page,re)=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('#cdMsg').textContent),re.source);
    // Enter = حفظ: استنى الدفتر يسجّل والفاتورة تفضى قبل الصنف الجاي (من غيرها الصنف بيتكتب على الفاتورة اللي لسه بتتحفظ)
    const sold=async pg=>{const n=db.posted.length;await pg.keyboard.press('Enter');await pg.waitForFunction(()=>!document.querySelector('.sa-pop'));
      for(let i=0;i<400&&db.posted.length===n;i++)await pg.waitForTimeout(25);assert.equal(db.posted.length,n+1,'اتحفظت');
      await pg.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===0)};
    const rcText=page=>page.evaluate(()=>{const f=document.querySelector('iframe.ag-receipt');return f?f.contentDocument.body.textContent.replace(/\s+/g,''):''});

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');

    // 1) «كروت العملاء ← نقدا»: النقديين بس، والأزرار بتاعة الشاشة دي
    await openCash(page);
    assert.equal(await page.textContent('.ag-win[data-kind="cashcards"] .ag-win-bar b'),'كروت العملاء النقدي');
    assert.deepEqual(await names(page),['عميلة نقدي تجربة','عميل نقدي بدون خصم']);
    for(const a of ['cprint','cprintall','creport','csales'])assert.ok(await page.$(`[data-act="${a}"]`),'زرار '+a);
    assert.equal(await page.$('[data-act="debt"]'),null,'مفيش «المديونية» في كروت النقدي');
    // كارت جديد: «بيانات عميل نقدى» بالعنوان والمدينة والبريد والخصم والتليفون
    await page.click('[data-act="new"]');await page.waitForSelector('.cd-layer[data-layer="card"]');
    assert.equal(await page.textContent('.cd-layer[data-layer="card"] .it-cardbar b'),'بيانات عميل نقدى');
    await page.fill('[data-f="name"]','عميل نقدي جديد');await page.fill('textarea[data-f="address"]','عنوان تجربة');
    await page.fill('[data-f="city"]','مدينة جديدة');await page.fill('[data-f="email"]','بريد غلط');await page.fill('[data-f="discount_pct"]','7');
    await page.fill('.cd-phonein','01009998887');
    await page.keyboard.press('F10');
    await page.waitForFunction(()=>/البريد الالكترونى مش مظبوط/.test(document.querySelector('.cd-cardmsg').textContent));
    await page.fill('[data-f="email"]','new@example.com');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cashcust-card-1366.png')});
    await page.keyboard.press('F10');await page.waitForSelector('.cd-layer[data-layer="card"]',{state:'detached'});
    const sv=db.saved.at(-1);
    assert.deepEqual([sv.cash,sv.name,sv.address,sv.city,sv.email,sv.discount_pct,sv.phones],[true,'عميل نقدي جديد','عنوان تجربة','مدينة جديدة','new@example.com',7,['01009998887']]);
    await cdMsg(page,/«عميل نقدي جديد» اتحفظ/);
    // كود الكارت للاسكانر في الكارت المفتوح
    await page.click('#cdRows tr:has-text("عميلة نقدي تجربة")');await page.click('[data-act="edit"]');await page.waitForSelector('.cd-layer[data-layer="card"]');
    assert.equal(await page.inputValue('[data-f="city"]'),'مدينة تجربة');assert.equal(await page.inputValue('[data-f="discount_pct"]'),'5');
    assert.match(await page.textContent('.cd-layer[data-layer="card"]'),/990000100045/);
    await page.keyboard.press('Escape');await page.waitForSelector('.cd-layer[data-layer="card"]',{state:'detached'});

    // 2) «طباعة كارت للعميل»: كارت قد كارت البنك فيه اسم الصيدلية والعميل وخصمه وباركود 99 + رقمه
    await page.click('#cdRows tr:has-text("عميلة نقدي تجربة")');await page.click('[data-act="cprint"]');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/كارتعميل/.test(f.contentDocument.body.textContent.replace(/\s+/g,''))});
    const card=await rcText(page);
    assert.match(card,/صيدليةتجربة/);assert.match(card,/عميلةنقديتجربة/);assert.match(card,/خصم5%/);assert.match(card,/990000100045/);assert.match(card,/كودالعميل:45/);
    assert.ok(await page.evaluate(()=>!!document.querySelector('iframe.ag-receipt').contentDocument.querySelector('.cc svg path')),'باركود على الكارت');
    if(shots){const h=await page.evaluate(()=>document.querySelector('iframe.ag-receipt').contentDocument.documentElement.outerHTML);
      const pv=await ctx.newPage();await pv.setViewportSize({width:340,height:220});await pv.setContent(h);await pv.screenshot({path:path.join(shots,'agza-cashcust-printed-card.png')});await pv.close();}
    // «كل العملاء»: سؤال بالعدد، وبعده كارت لكل عميل شغال
    await page.click('[data-act="cprintall"]');await page.waitForSelector('#cdAsk [data-ask="yes"]');
    assert.match(await page.textContent('#cdAsk'),/تطبع 3 كارت/);
    await page.click('#cdAsk [data-ask="yes"]');
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&f.contentDocument.querySelectorAll('.cc').length===3});

    // 3) «تقرير العملاء النقدي»: المبيعات وعدد الفواتير وآخر شرا، وبفترة
    await page.click('[data-act="creport"]');await page.waitForSelector('.cd-layer[data-layer="cashrep"] tbody tr');
    const rep=await page.$$eval('.cd-layer[data-layer="cashrep"] tbody tr',r=>r.map(x=>[...x.cells].map(c=>c.textContent.trim()).join(' | ')));
    assert.ok(rep.some(r=>/عميلة نقدي تجربة/.test(r)&&/285\.00/.test(r)&&/5%/.test(r)&&/15\/01\/2031/.test(r)),rep.join('\n'));
    await page.fill('.cd-layer[data-layer="cashrep"] .cd-from','2031-02-01');await page.dispatchEvent('.cd-layer[data-layer="cashrep"] .cd-from','change');
    await page.waitForFunction(()=>![...document.querySelectorAll('.cd-layer[data-layer="cashrep"] tbody tr')].some(r=>/285\.00/.test(r.textContent)));
    assert.equal(JSON.parse(db.calls.filter(c=>c.includes('cash_customers_report')).length>0),true);
    if(shots)await page.screenshot({path:path.join(shots,'agza-cashcust-report-1366.png')});
    await page.keyboard.press('Escape');

    // 4) الإعدادات: «استخدام العملاء النقدى» و«لازم يتختار»
    await menu(page,'اعدادات فلاى',0);await page.waitForSelector('[data-st="run"]');await page.click('[data-st="run"]');
    await page.waitForSelector('[data-c="use_cash_customers"]');assert.equal(await page.isChecked('[data-c="use_cash_customers"]'),false);
    await page.check('[data-c="use_cash_customers"]');await page.check('[data-c="cash_customer_must"]');await page.click('[data-act="save"]');
    await page.waitForFunction(()=>!document.querySelector('[data-c="use_cash_customers"]'));
    assert.deepEqual([db.settings.use_cash_customers,db.settings.cash_customer_must],[true,true]);

    // 5) شباك «مبيعات نقدية»: كود العميل (إجباري)، وخصمه من كارته بيتحط لوحده (أعلى من «أقصى نسبة خصم» عادي: ده خصم المالك للعميل)
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    await page.keyboard.type('301');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelector('.sa-total strong').textContent==='100.00');
    await page.keyboard.press('KeyC');await page.waitForSelector('.sa-pop[data-name="cash"] [data-ccode]');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-ccode')),true,'«لازم يتختار»: المؤشر في كود العميل');
    await page.click('.sa-pop[data-name="cash"] [data-ok]');
    await page.waitForFunction(()=>/لازم تختار العميل النقدى/.test(document.querySelector('.sa-pop[data-name="cash"] .sa-err').textContent));
    await page.fill('.sa-pop[data-name="cash"] [data-ccode]','50');await page.focus('.sa-pop[data-name="cash"] [data-ccode]');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/مفيش عميل نقدي بالكود ده/.test(document.querySelector('.sa-pop[data-name="cash"] .sa-err').textContent));   // 50 عميل آجل مش نقدي
    await page.fill('.sa-pop[data-name="cash"] [data-ccode]','45');await page.focus('.sa-pop[data-name="cash"] [data-ccode]');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/خصمه 5% على الفاتورة/.test(document.querySelector('.sa-pop[data-name="cash"] [data-ccst]').textContent));
    assert.equal(await page.inputValue('.sa-pop[data-name="cash"] [data-cname]'),'عميلة نقدي تجربة');
    assert.equal(await page.textContent('.sa-pop[data-name="cash"] [data-v]'),'95.00');
    assert.equal(await page.inputValue('.sa-pop[data-name="cash"] [data-paid]'),'95.00');
    assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-paid')),true,'بعد العميل: المدفوع');
    if(shots)await page.screenshot({path:path.join(shots,'agza-cashcust-sale-1366.png')});
    await sold(page);
    let sent=db.posted.at(-1);
    assert.deepEqual([sent.customer_id,sent.discount,sent.payments],[100045,5,[{method:'cash',amount:95}]]);
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/عميلةنقديتجربة/.test(f.contentDocument.body.textContent.replace(/\s+/g,''))});

    // 6) بالاسم: عميل من غير خصم، والفاتورة بقيمتها
    await page.keyboard.type('302');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1);
    await page.keyboard.press('KeyC');await page.waitForSelector('.sa-pop[data-name="cash"] [data-cname]');
    await page.fill('.sa-pop[data-name="cash"] [data-cname]','بدون');
    await page.waitForSelector('.sa-pop[data-name="cash"] .sa-chits:not(.hidden) [data-h="0"]');
    assert.match(await page.textContent('.sa-pop[data-name="cash"] .sa-chits'),/عميل نقدي بدون خصم/);
    assert.doesNotMatch(await page.textContent('.sa-pop[data-name="cash"] .sa-chits'),/آجل/,'العميل الآجل مش في قايمة النقدي');
    await page.focus('.sa-pop[data-name="cash"] [data-cname]');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/مالوش خصم على كارته/.test(document.querySelector('.sa-pop[data-name="cash"] [data-ccst]').textContent));
    assert.equal(await page.textContent('.sa-pop[data-name="cash"] [data-v]'),'50.00');
    await sold(page);
    sent=db.posted.at(-1);assert.equal(sent.customer_id,100046);assert.equal(sent.discount,0);

    // 7) الاسكانر على كارت العميل في خانة الصنف: العميل على الفاتورة، وخصمه بيتحط في «مبيعات نقدية»، و× بيشيله
    await page.keyboard.type('990000100045');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/عميل نقدي: عميلة نقدي تجربة · خصم 5%/.test(document.querySelector('.sa-bill').textContent));
    await page.waitForFunction(()=>/العميل النقدي: عميلة نقدي تجربة · خصمه 5%/.test(document.querySelector('.sa-msg').textContent));
    assert.equal(await page.$$eval('.sa-rows tr',r=>r.length),0,'الكارت مش صنف');
    await page.click('[data-ccx]');await page.waitForFunction(()=>!/عميل نقدي:/.test(document.querySelector('.sa-bill').textContent));
    await page.focus('#saCode');await page.keyboard.type('990000100045');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>/عميل نقدي: عميلة نقدي تجربة/.test(document.querySelector('.sa-bill').textContent));
    await page.focus('#saCode');await page.keyboard.type('301');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1);
    await page.keyboard.press('KeyC');await page.waitForSelector('.sa-pop[data-name="cash"] [data-ccode]');
    assert.equal(await page.inputValue('.sa-pop[data-name="cash"] [data-ccode]'),'45');
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="cash"] [data-v]').textContent==='95.00');
    await sold(page);
    sent=db.posted.at(-1);assert.deepEqual([sent.customer_id,sent.discount],[100045,5]);
    // «مبيعات نقدية» بكود الكارت المطبوع نفسه في خانة كود العميل
    await page.keyboard.type('302');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1);
    await page.keyboard.press('KeyC');await page.waitForSelector('.sa-pop[data-name="cash"] [data-ccode]');
    await page.keyboard.type('990000100045');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="cash"] [data-v]').textContent==='47.50');
    await page.keyboard.press('Escape');
    await ctx.close();

    // 8) الصيدلي: يضيف ويعدّل الكارت، وخانة الخصم مقفولة ومابتتبعتش
    const ctx2=await newCtx(412,860),pg2=await ctx2.newPage();pg2.on('pageerror',e=>errs.push(e.message));
    await login(pg2,'saydaly','test-pass-2');
    await openCash(pg2);
    if(shots)await pg2.screenshot({path:path.join(shots,'agza-cashcust-list-412.png')});
    await pg2.click('#cdRows tr:has-text("عميلة نقدي تجربة")');await pg2.click('[data-act="edit"]');await pg2.waitForSelector('.cd-layer[data-layer="card"]');
    assert.equal(await pg2.isDisabled('[data-f="discount_pct"]'),true,'الخصم للمالك والمدير');
    await pg2.fill('[data-f="city"]','مدينة تانية');await pg2.keyboard.press('F10');await pg2.waitForSelector('.cd-layer[data-layer="card"]',{state:'detached'});
    const s2=db.saved.at(-1);assert.equal(s2.city,'مدينة تانية');assert.equal('discount_pct' in s2,false);
    // شباك «مبيعات نقدية» على الموبايل
    await pg2.keyboard.press('Control+KeyS');await pg2.waitForSelector('#saCode');
    await pg2.keyboard.type('301');await pg2.keyboard.press('Enter');await pg2.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===1);
    await pg2.keyboard.press('KeyC');await pg2.waitForSelector('.sa-pop[data-name="cash"] [data-ccode]');
    await pg2.keyboard.type('45');await pg2.keyboard.press('Enter');
    await pg2.waitForFunction(()=>document.querySelector('.sa-pop[data-name="cash"] [data-v]').textContent==='95.00');
    const over=await pg2.evaluate(()=>{const p=document.querySelector('.sa-pop[data-name="cash"]').getBoundingClientRect();return p.left<0||p.right>window.innerWidth+1});
    assert.equal(over,false,'الشباك جوه الشاشة على 412');
    if(shots)await pg2.screenshot({path:path.join(shots,'agza-cashcust-sale-412.png')});
    await sold(pg2);
    assert.deepEqual([db.posted.at(-1).customer_id,db.posted.at(-1).discount],[100045,5],'خصم الكارت مش محتاج صلاحية خصم البياع');
    await ctx2.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html cash customers: «كروت العملاء ← نقدا» (card, city/email/discount, printed card + barcode, all cards, report), settings, cash sale by code / name / card scan with the card discount, pharmacist, 412');
  }finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
