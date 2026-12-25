// «أجزا» (2026-12-11): «عملاء تابعون» زي فارما فلاي: «رقم الموظف» و«اسم الموظف» في شباك «مبيعات آجلة» (الرقم بيجيب الاسم، F5 = اختيار من القايمة،
// والاسم بيتكتب حر على أي عميل آجل)، الموظف على الإيصال، و«تطبيق أعضاء تابعون» على كارت العميل الآجل وشاشة «عملاء تابعون» (اضافة / تعديل / حذف /
// رجوع، مبيعات كل موظف، والمكتوبين على الفواتير ومش في القايمة). الدفتر (/rest/v1) مزيّف بأسماء وأرقام مصنوعة. AGZA_SHOTS=<فولدر> = صور 1366 و412.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

function fakeBooks(){
  const db={items:[{id:301,name_en:'DEMOTAB 10',name_ar:'ديمو تاب',price:40,onhand:20,batches:[{batch_id:71,expiry:'2028-04-30',qty:20}]},
      {id:302,name_en:'DEMOSYR 60',name_ar:'ديمو شراب',price:25,onhand:9,batches:[{batch_id:72,expiry:'2028-06-30',qty:9}]}],
    customers:[{id:7001,legacy_id:'77',name:'شركة تجربة',phone:'201001112223',credit_limit:0,balance:0,max_ticket:0,discount_pct:0,has_subs:true,is_credit:true,active:true},
      {id:7002,legacy_id:'78',name:'عميل آجل عادي',phone:'201005556667',credit_limit:0,balance:0,max_ticket:0,discount_pct:0,has_subs:false,is_credit:true,active:true}],
    subs:[{id:1,customer_id:7001,no:'501',name:'موظف تجربة أول',active:true,sales_n:3,total:120,last_at:'2031-01-15T09:30:00Z'},
      {id:2,customer_id:7001,no:'502',name:'موظفة تجربة تانية',active:true,sales_n:1,total:25,last_at:'2031-01-20T18:00:00Z'},
      {id:3,customer_id:7001,no:'509',name:'موظف قديم',active:false,sales_n:0,total:0,last_at:null}],
    billOnly:{7001:[{id:null,no:null,name:'موظف من الفواتير',active:true,sales_n:2,total:60,last_at:'2031-01-10T12:00:00Z'}]},
    posted:[],saved:[],subSaves:[],calls:[],miss:[]};
  const item=id=>db.items.find(i=>i.id===Number(id));
  const cust=id=>db.customers.find(c=>c.id===Number(id));
  const subsOf=id=>{const own=db.subs.filter(x=>x.customer_id===Number(id)).sort((a,b)=>(b.active-a.active)||a.name.localeCompare(b.name,'ar'));
    return own.concat(db.billOnly[id]||[]).map(x=>({id:x.id,no:x.no,name:x.name,active:x.active,sales_n:x.sales_n,total:x.total,last_at:x.last_at}))};
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),m=req.method(),sp=u.searchParams;
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    db.calls.push({m,p,body});
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    if(auth!=='Bearer tok-1')return json(401,{message:'JWT'});
    if(p==='/rpc/receipt_info')return json(200,{pharmacy_name:'صيدلية تجربة',address:'شارع تجربة',tel:null,tel2:null,cashier_name:'POS',
      lines:['','','شكرا لزيارتكم','',''],after_cash:false,after_credit:true,copies:1,order:'sale',max_discount:3,pay_methods:[],coupons:false,cash_customers:false,cash_customer_must:false});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(p==='/rpc/pos_item'){const it=item(String(body.q).trim());
      return json(200,it?{id:it.id,name_en:it.name_en,name_ar:it.name_ar,pack_parts:1,pack_name:'علبة',unit_name:'علبة',sell_by_unit:false,price:it.price,variable_price:false,
        pass_through:false,track_stock:true,is_controlled:false,needs_rx:false,active:true,onhand:it.onhand,batches:it.batches,supplier:null,expired_units:0,sale_blocked:false}:null)}
    if(p==='/rpc/pos_subs')return json(200,[]);
    if(p==='/v_customer_pick'){let r=db.customers.slice();
      assert.match(sp.get('select'),/has_subs/,'الاختيار بيجيب «تطبيق أعضاء تابعون»');
      if(sp.get('active')==='eq.true')r=r.filter(c=>c.active);
      const or=sp.get('or');if(or){const x=/legacy_id\.eq\.(\d+),id\.eq\.(\d+)/.exec(or);r=r.filter(c=>String(c.legacy_id)===x[1]||String(c.id)===x[2])}
      const and=sp.get('and');if(and){const ws=[...and.matchAll(/name\.ilike\.\*([^*]+)\*/g)].map(x=>x[1]);r=r.filter(c=>ws.every(w=>c.name.includes(w)||String(c.phone||'').includes(w)))}
      return json(200,r.map(c=>({id:c.id,name:c.name,phone:c.phone,credit_limit:c.credit_limit,balance:c.balance,active:c.active,legacy_id:c.legacy_id,max_ticket:c.max_ticket,
        discount_pct:c.discount_pct,has_subs:c.has_subs})))}
    if(p==='/rpc/customer_subs_list'&&db.slow)await new Promise(r=>setTimeout(r,db.slow));
    if(p==='/rpc/customer_subs_list')return json(200,{has_subs:!!(cust(body.p_customer)||{}).has_subs,rows:subsOf(body.p_customer)});
    if(p==='/rpc/save_customer_sub'){const x=body.p;db.subSaves.push(x);
      if(x.id!=null){const s=db.subs.find(y=>y.id===x.id);
        if(x.name!=null){const twin=db.subs.find(y=>y.id!==s.id&&y.customer_id===s.customer_id&&x.no&&y.no===x.no);if(twin)return json(400,{message:'رقم الموظف '+x.no+' متسجل لـ «'+twin.name+'»'});s.name=x.name;s.no=x.no||null}
        if(x.active!=null)s.active=x.active;return json(200,{id:s.id,name:s.name,no:s.no,active:s.active})}
      const twin=db.subs.find(y=>y.customer_id===x.customer_id&&x.no&&y.no===x.no);if(twin)return json(400,{message:'رقم الموظف '+x.no+' متسجل لـ «'+twin.name+'»'});
      const s={id:db.subs.length+10,customer_id:x.customer_id,no:x.no||null,name:x.name,active:true,sales_n:0,total:0,last_at:null};db.subs.push(s);
      if(db.billOnly[x.customer_id])db.billOnly[x.customer_id]=db.billOnly[x.customer_id].filter(y=>y.name!==x.name);
      return json(200,{id:s.id,name:s.name,no:s.no,active:true})}
    // «كروت العملاء ← آجلون»
    if(p==='/customers'){assert.equal(sp.get('is_credit'),'eq.true');
      return json(200,db.customers.map(c=>({id:c.id,legacy_id:c.legacy_id,name:c.name,phone:c.phone,other_phones:[],active:c.active})))}
    if(p==='/rpc/customer_card'){const c=cust(body.p_id);if(!c)return json(200,null);
      return json(200,{id:c.id,code:c.legacy_id,name:c.name,phones:['0'+c.phone.slice(2)],area:null,address:null,terms:null,credit_limit:c.credit_limit,max_ticket:c.max_ticket,
        discount_pct:c.discount_pct,city:null,email:null,is_credit:true,is_delivery:false,is_cash:false,active:c.active,balance:0,has_subs:c.has_subs,
        subs_n:db.subs.filter(x=>x.customer_id===c.id&&x.active).length})}
    if(p==='/rpc/customer_money')return json(200,{unsettled:0,account:0,balance:0});
    if(p==='/rpc/save_customer'){const x=body.p;db.saved.push(x);const c=cust(x.id);if(x.subs!=null)c.has_subs=x.subs;return json(200,{id:c.id,name:x.name,warn:null})}
    if(p==='/rpc/post_sale'){const s=body.p;
      const total=s.lines.reduce((a,l)=>a+(l.packs||0)*Math.round(item(l.item_id).price*100),0)-Math.round((s.discount||0)*100);
      const paid=(s.payments||[]).reduce((a,x)=>a+Math.round(x.amount*100),0);
      if((s.sub_no||s.sub_name)&&!s.customer_id)return json(400,{message:'رقم واسم الموظف بيتكتبوا مع عميل آجل'});
      let sname=s.sub_name||null;if(!sname&&s.sub_no){const x=db.subs.find(y=>y.customer_id===s.customer_id&&y.no===s.sub_no);sname=x?x.name:null}
      db.posted.push(s);const id=db.posted.length;
      return json(200,{sale_id:id,no:'S-2031-'+String(id).padStart(6,'0'),total:total/100,paid:paid/100,on_credit:(total-paid)/100,unpaid:0,sub_no:s.sub_no||null,sub_name:sname,repeat:false})}
    db.miss.push(m+' '+p);
    return json(404,{message:'not here: '+p});
  }
  return {db,handle};
}

(async()=>{
  const srv=await serve(),base=`http://127.0.0.1:${srv.address().port}/`;
  const browser=await chromium.launch(launchOpts());const errs=[];const shots=process.env.AGZA_SHOTS||'';
  let books;
  try{
    books=fakeBooks();const db=books.db;
    const newCtx=async(w=1366,h=768)=>{const c=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Africa/Cairo'});
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser','taher');await page.fill('#loginPass','test-pass-1');await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const menu=(page,text,m)=>page.evaluate(([t,i])=>{document.querySelector(`.ag-menu[data-menu="${i}"] .ag-menu-btn`).click();
      [...document.querySelectorAll(`.ag-menu[data-menu="${i}"] .ag-item`)].find(b=>b.textContent.trim()===t||b.querySelector('span')&&b.querySelector('span').textContent.trim()===t).click()},[text,m]);
    const CP='.sa-pop[data-name="credit"]';
    const active=(page,attr)=>page.evaluate(a=>document.activeElement&&document.activeElement.hasAttribute(a),attr);
    const rcText=page=>page.evaluate(()=>{const f=document.querySelector('iframe.ag-receipt');return f?f.contentDocument.body.textContent.replace(/\s+/g,''):''});
    const addLine=async(page,code)=>{const n=await page.$$eval('.sa-rows tr',r=>r.length);await page.focus('#saCode');await page.keyboard.type(code);await page.keyboard.press('Enter');
      await page.waitForFunction(k=>document.querySelectorAll('.sa-rows tr').length>k,n)};
    // استنى الدفتر يسجّل والفاتورة تفضى قبل الصنف الجاي
    const saved=async(pg,n)=>{for(let i=0;i<400&&db.posted.length<n;i++)await pg.waitForTimeout(25);assert.equal(db.posted.length,n,'اتحفظت');
      await pg.waitForFunction(()=>document.querySelectorAll('.sa-rows tr').length===0)};
    const subCalls=()=>db.calls.filter(c=>c.p==='/rpc/customer_subs_list').length;

    const ctx=await newCtx(),page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
    await login(page);

    // 1) «مبيعات آجلة» لشركة عليها «تطبيق أعضاء تابعون»: المؤشر في رقم الموظف، والرقم بيجيب الاسم من القايمة
    await page.keyboard.press('Control+KeyS');await page.waitForSelector('#saCode');
    await addLine(page,'301');
    await page.keyboard.press('KeyR');await page.waitForSelector(CP+' [data-code]');
    for(const s of ['[data-sno]','[data-sname]','[data-subpick]'])assert.ok(await page.$(CP+' '+s),'في شباك الآجل '+s);
    await page.keyboard.type('77');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] input[data-name]').value==='شركة تجربة');
    await page.waitForFunction(()=>document.activeElement&&document.activeElement.hasAttribute('data-sno'));
    await page.waitForFunction(()=>!document.querySelector('.sa-pop[data-name="credit"] [data-subpick]').disabled);
    assert.deepEqual(db.calls.filter(c=>c.p==='/rpc/customer_subs_list').at(-1).body,{p_customer:7001});
    // قبل ما أسامي الموظفين توصل: F5 بيستناها (مش «مالوش موظفين متسجلين»)، والرقم وEnter برضه (2026-12-25)
    {db.slow=400;await page.click(CP+' [data-code]');await page.keyboard.press('Control+A');await page.keyboard.type('78');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] input[data-code]').value==='78');
      await page.click(CP+' [data-code]');await page.keyboard.press('Control+A');await page.keyboard.type('77');await page.keyboard.press('Enter');await page.keyboard.press('F5');
      await page.waitForSelector(CP+' .sa-shits:not(.hidden) [data-sh]');assert.doesNotMatch(await page.textContent(CP),/مالوش موظفين|اختار العميل الأول/);
      // F5 وبعدها كمّل كتابة المدفوع والأسامي لسه بتوصل: القايمة مابتسحبش المؤشر من تحت إيده (2026-12-25)
      for(const c of ['78','77']){await page.click(CP+' [data-code]');await page.keyboard.press('Control+A');await page.keyboard.type(c);await page.keyboard.press('Enter');await page.waitForFunction(()=>!document.activeElement.hasAttribute('data-code'))}
      await page.keyboard.press('F5');await page.click(CP+' [data-paid]');await page.keyboard.press('Control+A');await page.keyboard.type('12.50',{delay:130});await page.waitForTimeout(300);
      assert.equal(await page.inputValue(CP+' [data-paid]'),'12.50');assert.equal(await active(page,'data-paid'),true,'المؤشر لسه في المدفوع');
      await page.fill(CP+' [data-paid]','');
      await page.click(CP+' [data-sno]');db.slow=0}
    await page.keyboard.type('501');await page.keyboard.press('Enter');
    assert.equal(await page.inputValue(CP+' [data-sname]'),'موظف تجربة أول');
    assert.equal(await active(page,'data-note'),true,'بعد الموظف: الملاحظات');
    if(shots)await page.screenshot({path:path.join(shots,'agza-subs-credit-1366.png')});
    await page.keyboard.press('Enter');await page.keyboard.press('Enter');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>!document.querySelector('.sa-pop'));await saved(page,1);
    let sent=db.posted.at(-1);
    assert.deepEqual([sent.customer_id,sent.sub_no,sent.sub_name],[7001,'501','موظف تجربة أول']);
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/الموظف:/.test(f.contentDocument.body.textContent)});
    assert.match(await rcText(page),/شركةتجربة/);assert.match(await rcText(page),/الموظف:موظفتجربةأول·501/);

    // 2) F5 = «اختيار» من «عملاء تابعون» (المحذوف مش فيها، واللي من الفواتير فيها)، وتغيير العميل بيمسح الموظف
    await addLine(page,'302');
    await page.keyboard.press('KeyR');await page.waitForSelector(CP+' [data-code]');
    await page.keyboard.type('77');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.activeElement&&document.activeElement.hasAttribute('data-sno'));
    await page.waitForFunction(()=>!document.querySelector('.sa-pop[data-name="credit"] [data-subpick]').disabled);
    await page.keyboard.press('F5');
    await page.waitForSelector(CP+' .sa-shits:not(.hidden) [data-sh]');
    const picks=await page.$$eval(CP+' .sa-shits [data-sh] span',s=>s.map(x=>x.textContent));
    assert.deepEqual(picks,['موظف تجربة أول','موظفة تجربة تانية','موظف من الفواتير'],'المحذوف مش في الاختيار');
    assert.match(await page.textContent(CP+' .sa-shits'),/من الفواتير/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-subs-pick-1366.png')});
    await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
    assert.deepEqual([await page.inputValue(CP+' [data-sno]'),await page.inputValue(CP+' [data-sname]')],['502','موظفة تجربة تانية']);
    // الاسم بيتكتب بجزء منه ويطلّع اقتراحات
    await page.fill(CP+' [data-sno]','');await page.fill(CP+' [data-sname]','');await page.focus(CP+' [data-sname]');await page.keyboard.type('تانية');
    await page.waitForSelector(CP+' .sa-shits:not(.hidden) [data-sh]');
    assert.deepEqual(await page.$$eval(CP+' .sa-shits [data-sh] span',s=>s.map(x=>x.textContent)),['موظفة تجربة تانية']);
    await page.keyboard.press('Enter');assert.equal(await page.inputValue(CP+' [data-sno]'),'502');
    // عميل تاني: الموظف بيتمسح، والعميل اللي من غير «تطبيق أعضاء تابعون»: المؤشر على المدفوع
    const n0=subCalls();
    await page.fill(CP+' [data-code]','78');await page.focus(CP+' [data-code]');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] input[data-name]').value==='عميل آجل عادي');
    assert.deepEqual([await page.inputValue(CP+' [data-sno]'),await page.inputValue(CP+' [data-sname]')],['','']);
    assert.equal(await active(page,'data-paid'),true,'من غير «تطبيق أعضاء تابعون»: المدفوع');
    for(let i=0;i<40&&subCalls()===n0;i++)await page.waitForTimeout(50);
    await page.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] [data-subpick]').disabled);
    await page.keyboard.press('F5');
    await page.waitForFunction(()=>/مالوش موظفين متسجلين/.test(document.querySelector('.sa-pop[data-name="credit"] .sa-err').textContent));
    // الاسم حر على أي عميل آجل (فارما فلاي كده)
    await page.fill(CP+' [data-sname]','موظف حر');await page.focus(CP+' [data-paid]');await page.keyboard.press('Enter');await page.keyboard.press('Enter');
    await page.waitForFunction(()=>!document.querySelector('.sa-pop'));await saved(page,2);
    sent=db.posted.at(-1);
    assert.deepEqual([sent.customer_id,'sub_no' in sent,sent.sub_name],[7002,false,'موظف حر']);
    await page.waitForFunction(()=>{const f=document.querySelector('iframe.ag-receipt');return f&&/الموظف:موظفحر/.test(f.contentDocument.body.textContent.replace(/\s+/g,''))});

    // 3) «كروت العملاء ← آجلون»: «تطبيق أعضاء تابعون» على الكارت وزرار «عملاء تابعون»
    await menu(page,'آجلون',2);await page.waitForSelector('.ag-win[data-kind="creditcards"] #cdRows tr');
    assert.ok(await page.$('[data-act="csubs"]'),'زرار «عملاء تابعون»');
    await page.click('#cdRows tr:has-text("عميل آجل عادي")');await page.click('[data-act="edit"]');await page.waitForSelector('.cd-layer[data-layer="card"]');
    assert.equal(await page.isChecked('.cd-layer[data-layer="card"] [data-subs]'),false);
    assert.doesNotMatch(await page.textContent('.cd-layer[data-layer="card"]'),/«تطبيق أعضاء تابعون».*لسه/,'مبقاش «لسه»');
    await page.check('.cd-layer[data-layer="card"] [data-subs]');await page.keyboard.press('F10');
    await page.waitForSelector('.cd-layer[data-layer="card"]',{state:'detached'});
    assert.equal(db.saved.at(-1).subs,true);
    await page.click('#cdRows tr:has-text("شركة تجربة")');await page.click('[data-act="edit"]');await page.waitForSelector('.cd-layer[data-layer="card"]');
    assert.equal(await page.isChecked('.cd-layer[data-layer="card"] [data-subs]'),true);
    assert.equal((await page.textContent('[data-subsopen]')).trim(),'عملاء تابعون (2)');
    if(shots)await page.screenshot({path:path.join(shots,'agza-subs-card-1366.png')});
    await page.click('[data-subsopen]');await page.waitForSelector('.cd-layer[data-layer="subs"] .cd-subrows tr[data-r]');
    const rows=()=>page.$$eval('.cd-layer[data-layer="subs"] .cd-subrows tr',t=>t.map(r=>[...r.cells].slice(0,5).map(c=>c.textContent.trim()).join(' | ').trim()));
    assert.deepEqual(await rows(),['501 | موظف تجربة أول | 3 | 120.00 | 15/01/2031','502 | موظفة تجربة تانية | 1 | 25.00 | 20/01/2031',
      '509 | موظف قديم (محذوف) | 0 | 0.00 |','| موظف من الفواتير (مكتوب على الفواتير) | 2 | 60.00 | 10/01/2031']);
    if(shots)await page.screenshot({path:path.join(shots,'agza-subs-list-1366.png')});
    const SL='.cd-layer[data-layer="subs"]',subMsg=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.cd-layer[data-layer="subs"] .cd-submsg').textContent),re.source);
    // اضافة: الرقم مكرر بيترفض برسالة الدفتر، وبعدين رقم جديد
    await page.fill(SL+' [data-f="sub_no"]','501');await page.fill(SL+' [data-f="sub_name"]','موظف مكرر');await page.click(SL+' [data-subsave]');
    await subMsg(/رقم الموظف 501 متسجل لـ «موظف تجربة أول»/);
    await page.fill(SL+' [data-f="sub_no"]','٥٠٤');await page.focus(SL+' [data-f="sub_no"]');await page.keyboard.press('Enter');
    assert.equal(await active(page,'data-f'),true);await page.keyboard.press('Control+A');await page.keyboard.type('موظف جديد');await page.keyboard.press('Enter');
    await subMsg(/«موظف جديد» اتحفظ/);
    assert.deepEqual(db.subSaves.at(-1),{customer_id:7001,no:'504',name:'موظف جديد'},'الأرقام العربي بتتحول');
    assert.equal(await page.inputValue(SL+' [data-f="sub_no"]'),'','الخانات فضيت');
    // تعديل، حذف، رجوع، واللي من الفواتير يتضاف للقايمة
    await page.click(SL+' [data-ed="0"]');assert.equal(await page.inputValue(SL+' [data-f="sub_name"]'),'موظف تجربة أول');
    assert.equal((await page.textContent(SL+' [data-subsave]')).trim(),'حفظ التعديل');
    await page.fill(SL+' [data-f="sub_name"]','موظف تجربة الأول');await page.click(SL+' [data-subsave]');await subMsg(/«موظف تجربة الأول» اتحفظ/);
    assert.deepEqual(db.subSaves.at(-1),{id:1,no:'501',name:'موظف تجربة الأول'});
    const rowOf=async name=>(await rows()).findIndex(r=>r.includes(name));
    await page.click(`${SL} [data-off="${await rowOf('موظفة تجربة تانية')}"]`);await subMsg(/اتحذف/);assert.deepEqual(db.subSaves.at(-1),{id:2,active:false});
    await page.click(`${SL} [data-on="${await rowOf('موظف قديم')}"]`);await subMsg(/رجع/);assert.deepEqual(db.subSaves.at(-1),{id:3,active:true});
    await page.click(`${SL} [data-add="${await rowOf('موظف من الفواتير')}"]`);await subMsg(/اتضاف للقايمة/);
    assert.deepEqual(db.subSaves.at(-1),{customer_id:7001,no:'',name:'موظف من الفواتير'});
    assert.equal(await page.$$eval(SL+' .cd-subrows tr',t=>t.filter(r=>/مكتوب على الفواتير/.test(r.textContent)).length),0);
    await page.keyboard.press('Escape');await page.waitForSelector(SL,{state:'detached'});
    await page.keyboard.press('Escape');await page.waitForSelector('.cd-layer[data-layer="card"]',{state:'detached'});
    // من الزرار الجانبي على العميل المختار
    await page.click('#cdRows tr:has-text("شركة تجربة")');await page.click('[data-act="csubs"]');await page.waitForSelector(SL+' .cd-subrows tr[data-r]');
    await page.keyboard.press('Escape');await page.waitForSelector(SL,{state:'detached'});
    // ومن «خيارات العميل» (زي فارما فلاي)
    await page.click('[data-act="copts"]');await page.waitForSelector('.cd-layer[data-layer="copts"] [data-copt="subs"]');
    await page.click('[data-copt="subs"]');await page.waitForSelector(SL+' .cd-subrows tr[data-r]');
    assert.match(await page.textContent(SL+' .cd-who'),/شركة تجربة/);
    await page.keyboard.press('Escape');await page.waitForSelector(SL,{state:'detached'});await page.keyboard.press('Escape');
    await ctx.close();

    // 4) الموبايل (412): شباك الآجل بالموظف وشاشة «عملاء تابعون» جوه الشاشة
    const ctx2=await newCtx(412,860),pg=await ctx2.newPage();pg.on('pageerror',e=>errs.push(e.message));
    await login(pg);
    await pg.keyboard.press('Control+KeyS');await pg.waitForSelector('#saCode');
    await addLine(pg,'301');
    await pg.keyboard.press('KeyR');await pg.waitForSelector(CP+' [data-code]');
    await pg.keyboard.type('77');await pg.keyboard.press('Enter');
    await pg.waitForFunction(()=>document.activeElement&&document.activeElement.hasAttribute('data-sno'));
    await pg.keyboard.type('501');await pg.keyboard.press('Enter');   // 502 اتحذف في 3
    await pg.waitForFunction(()=>document.querySelector('.sa-pop[data-name="credit"] [data-sname]').value!=='');
    assert.equal(await pg.inputValue(CP+' [data-sname]'),'موظف تجربة الأول');
    const out=await pg.evaluate(()=>[...document.querySelectorAll('.sa-pop[data-name="credit"] [data-sno], .sa-pop[data-name="credit"] [data-sname], .sa-pop[data-name="credit"] [data-subpick]')]
      .some(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>window.innerWidth+1}));
    assert.equal(out,false,'خانات الموظف جوه 412');
    if(shots)await pg.screenshot({path:path.join(shots,'agza-subs-credit-412.png')});
    await pg.keyboard.press('Escape');await pg.waitForFunction(()=>!document.querySelector('.sa-pop'));
    await menu(pg,'آجلون',2);await pg.waitForSelector('.ag-win[data-kind="creditcards"] #cdRows tr');
    await pg.click('#cdRows tr:has-text("شركة تجربة")');await pg.click('[data-act="csubs"]');await pg.waitForSelector(SL+' .cd-subrows tr[data-r]');
    const wide=await pg.evaluate(()=>{const c=document.querySelector('.cd-layer[data-layer="subs"] .cd-card').getBoundingClientRect();return c.left<-1||c.right>window.innerWidth+1});
    assert.equal(wide,false,'«عملاء تابعون» جوه 412');
    if(shots)await pg.screenshot({path:path.join(shots,'agza-subs-list-412.png')});
    await ctx2.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html «عملاء تابعون»: employee no./name in «مبيعات آجلة» (no. fills name, F5 pick, free name, cleared on customer change), receipt, card checkbox, list add/edit/delete/restore/add-from-bills, 412');
  }catch(e){if(books)console.error('missing fake routes:',books.db.miss.join(', '));throw e}
  finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
