// «أجزا» (2026-12-12): «مبيعات الجملة» زي فارما فلاي (wholeSales2): كود الفاتورة اللي جاي، العميل من عملاء الجملة بس، ومن كارته نوع التسعير
// وطريقة الدفع والمندوب والضريبة؛ خصم الصنف من «خصم الجملة / الموزع» (أو «خصم السطر»)، وتغيير نوع التسعير بيحسب الخصومات تاني؛ F2 خصم بالإيد؛
// تحت: اجمالي جمهور · الاجمالي · خصم اضافى · اضافة · قيمة مضافة · ضريبة المبيعات · قيمة الفاتورة (نفس حساب الدفتر)؛ الحفظ بـ post_sale (wholesale)،
// والدفتر لو حسب غير الشاشة الأسعار بتتحدّث؛ الطباعة زي InvoicePritingW4Discount؛ «بحث» بيفتح فاتورة قديمة؛ الصيدلي: نوع التسعير مقفول ومن غير
// «يمكنه اجراء خصم» مفيش F2. «عرض أسعار جملة» (Quotation): نفس الشاشة، الحفظ save_wholesale_quote والطباعة «عرض أسعار»، و«تحويل الى فاتورة»
// بيفتح «مبيعات الجملة» بنفس السطور والفاتورة بتعلّم على العرض. الدفتر (/rest/v1) مزيّف بأسماء وأرقام مصنوعة. AGZA_SHOTS=<فولدر> = صور.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const front=require('./agza-front.cjs');   // الشباك اللي قدام بس
const repo=path.resolve(__dirname,'..','..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png'};
function serve(){return new Promise(ok=>{const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const f=path.join(repo,decodeURIComponent(u.pathname));
  if(q.method==='GET'&&f.startsWith(repo)&&fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});return r.end(fs.readFileSync(f))}
  r.writeHead(404);r.end()});srv.listen(0,'127.0.0.1',()=>ok(srv))})}
function launchOpts(){try{if(fs.existsSync(chromium.executablePath()))return {}}catch(e){}return {channel:'chrome'}}

const ITEMS={801:{id:801,name_en:'DEMO WS TAB',name_ar:'',pack_parts:1,unit_name:'',price:100,variable_price:false,active:true,ws:10,dist:20,onhand:25},
  802:{id:802,name_en:'DEMO WS SYRUP',name_ar:'',pack_parts:10,unit_name:'شريط',price:50,variable_price:false,active:true,ws:0,dist:0,onhand:37}};
function fakeBooks(){
  const db={customers:[
      {id:61,legacy_id:'6101',name:'عميل جملة أول',phone:'201001610001',active:true,city:'مدينة أولى',area:'منطقة أولى',address:'عنوان أول',pricing_type:2,pay_method:'credit',
        sales_rep_id:1,credit_limit:5000,line_discount:5,extra_discount:2,extra_charge:1,fixed_fee:3,tax_enabled:true,balance:120},
      {id:62,legacy_id:null,name:'عميل جملة تاني',phone:null,active:true,city:null,area:null,address:null,pricing_type:1,pay_method:'cash',
        sales_rep_id:null,credit_limit:0,line_discount:0,extra_discount:0,extra_charge:0,fixed_fee:0,tax_enabled:false,balance:0}],
    posts:[],edits:[],docs:{},lines:[],bad:1,miss:[],saved:null,quotes:[],qdocs:{},dones:[],qlists:[]};
  const cust=id=>db.customers.find(c=>c.id===Number(id));
  const discOf=(c,it,pr)=>pr===2&&it.ws?it.ws:pr===3&&it.dist?it.dist:c.line_discount;
  async function handle(route){
    const req=route.request(),u=new URL(req.url()),p=u.pathname.replace(/^\/rest\/v1/,''),sp=u.searchParams;
    const body=req.postData()?JSON.parse(req.postData()):null,auth=req.headers()['authorization']||'';
    const json=(status,j)=>route.fulfill({status,contentType:'application/json',body:j===undefined?'':JSON.stringify(j)});
    if(p==='/rpc/login'){
      if(body.username==='taher'&&body.password==='test-pass-1')return json(200,{token:'tok-1',name:'م. طاهر',role:'owner'});
      if(body.username==='saydaly'&&body.password==='test-pass-2')return json(200,{token:'tok-2',name:'صيدلي تجربة',role:'pharmacist',menus:null,perms:{sales_discount:false}});
      return json(401,{error:'اسم المستخدم أو كلمة السر غلط'});
    }
    const role=auth==='Bearer tok-1'?'owner':auth==='Bearer tok-2'?'pharmacist':null;
    if(!role)return json(401,{message:'JWT'});
    if(p==='/v_about')return json(200,[{last_import:null,last_compare:null,pending:[],last_done:null,last_sale_at:null}]);
    if(p==='/settings')return json(200,[{pharmacy_name:'صيدلية تجربة'}]);
    if(['/rpc/my_access','/rpc/gap_alert','/rpc/cheques_due','/rpc/backup_state'].includes(p))return json(200,null);
    if(p==='/items'||p==='/v_item_list'||p==='/item_pics')return json(200,[]);
    if(p==='/rpc/wholesale_setup')return json(200,{pay_methods:[{code:'credit',name:'آجل'},{code:'cash',name:'كاش'}],reps:[{id:1,no:701,name:'مندوب أول'},{id:2,no:702,name:'مندوب تاني'}],
      locations:[{id:1,name:'المخزن الرئيسي',default:true},{id:2,name:'مخزن تاني',default:false}],tax_pct:14,next_code:String(5+db.posts.length)});
    if(p==='/customers'){
      assert.equal(sp.get('is_wholesale'),'eq.true','الاختيار من عملاء الجملة بس');
      return json(200,db.customers.map(c=>({id:c.id,legacy_id:c.legacy_id,name:c.name,phone:c.phone,city:c.city,area:c.area,pricing_type:c.pricing_type})));
    }
    if(p==='/rpc/customer_card'){const c=cust(body.p_id);return json(200,Object.assign({},c,{code:c.legacy_id||String(c.id),is_wholesale:true}))}
    if(p==='/rpc/wholesale_line'){db.lines.push([body.p_q,body.p_pricing]);const it=ITEMS[body.p_q];if(!it)return json(200,null);
      return json(200,Object.assign({},it,{disc:discOf(cust(body.p_customer),it,body.p_pricing)}))}
    if(p==='/rpc/post_sale'){const x=body.p;
      if(db.bad){db.bad=0;return json(400,{message:'حساب الفاتورة اتغيّر (الاجمالي 290.00 دلوقتي): راجع الأسعار والخصومات'})}
      db.posts.push(x);
      const c=cust(x.customer_id),w=x.wholesale;
      db.saved={sale_id:900,no:'S-2026-000900',code:w.code,date:w.date,customer_id:c.id,customer:c.name,customer_code:c.legacy_id,address:c.address,city:c.city,
        pricing_type:w.pricing_type,pay_method:w.pay_method,pay_name:'آجل',rep_id:w.sales_rep_id,rep:'مندوب أول',location_id:x.location_id,tax_enabled:w.tax,tax_pct:14,
        tax:34.50,extra_disc_pct:2,discount:4.98,charge_pct:1,charge:2.44,fixed_fee:3,subtotal:249,total:w.total,paid:0,on_credit:w.total,
        lines:[{n:1,item_id:801,name_en:'DEMO WS TAB',name_ar:'',pack_parts:1,unit_name:'',packs:2,units:0,price:100,disc:10,hand:false,value:180,public_value:200,expiry:'05/28'},
          {n:2,item_id:802,name_en:'DEMO WS SYRUP',name_ar:'',pack_parts:10,unit_name:'شريط',packs:1,units:5,price:50,disc:8,hand:true,value:69,public_value:75}]};
      db.docs[900]=db.saved;
      return json(200,{sale_id:900,no:'S-2026-000900',total:w.total,on_credit:w.total,paid:0,invoice_code:w.code,repeat:false})}
    if(p==='/rpc/wholesale_get')return json(200,db.docs[body.p_id]||null);
    if(p==='/rpc/wholesale_edit'){const x=body.p;db.edits.push(x);const old=db.docs[x.sale_id];old.replaced=true;old.replaced_by='S-2026-000901';
      db.docs[901]=Object.assign({},old,{sale_id:901,no:'S-2026-000901',total:x.wholesale.total,on_credit:x.wholesale.total,edit_of:old.no,replaced:false,replaced_by:null,
        lines:old.lines.concat([{n:3,item_id:801,name_en:'DEMO WS TAB',name_ar:'',pack_parts:1,unit_name:'',packs:1,units:0,price:100,disc:10,hand:false,value:90,public_value:100}])});
      return json(200,{sale_id:901,no:'S-2026-000901',total:x.wholesale.total,on_credit:x.wholesale.total,paid:0,invoice_code:old.code,edit_of:old.no,return_no:'SR-2026-000001',repeat:false})}
    if(p==='/rpc/save_wholesale_quote'){const x=body.p,w=x.wholesale,c=cust(x.customer_id);db.quotes.push(x);
      db.qdocs[31]={quote_id:31,no:'QT-2026-000031',date:w.date,customer_id:c.id,customer:c.name,customer_code:c.legacy_id,address:c.address,city:c.city,
        pricing_type:w.pricing_type,pay_method:w.pay_method,pay_name:'آجل',rep_id:w.sales_rep_id,rep:'مندوب أول',location_id:x.location_id,tax_enabled:w.tax,tax_pct:14,
        tax:34.50,extra_disc_pct:2,discount:4.98,charge_pct:1,charge:2.44,fixed_fee:3,subtotal:249,total:283.96,sale_id:null,sale_code:null,
        lines:[{n:1,item_id:801,name_en:'DEMO WS TAB',name_ar:'',pack_parts:1,unit_name:'',packs:2,units:0,price:100,disc:10,hand:false,variable:false,value:180,public_value:200},
          {n:2,item_id:802,name_en:'DEMO WS SYRUP',name_ar:'',pack_parts:10,unit_name:'شريط',packs:1,units:5,price:50,disc:8,hand:true,variable:false,value:69,public_value:75}]};
      return json(200,{id:31,no:'QT-2026-000031',total:283.96,repeat:false})}
    if(p==='/rpc/wholesale_quote_get')return json(200,db.qdocs[body.p_id]||null);
    if(p==='/rpc/wholesale_quote_done'){db.dones.push(body);const q=db.qdocs[body.p_quote];q.sale_id=body.p_sale;q.sale_code=db.docs[body.p_sale].code;
      return json(200,{quote_id:31,no:q.no,sale_id:body.p_sale,code:q.sale_code})}
    if(p==='/rpc/quote_list'){db.qlists.push(body.p);return json(200,Object.values(db.qdocs).map(q=>({id:q.quote_id,no:q.no,date:q.date,customer:q.customer,lines:q.lines.length,total:q.total,sale_code:q.sale_code})))}
    if(p==='/rpc/wholesale_list')return json(200,db.saved?[{sale_id:900,code:db.saved.code,date:db.saved.date,customer:db.saved.customer,lines:2,total:db.saved.total}]:[]);
    db.miss.push(req.method()+' '+p);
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
      await c.clock.setFixedTime(new Date('2026-12-12T12:00:00+02:00'));
      await c.route(/^https?:\/\//,route=>{const u=new URL(route.request().url());
        if(u.hostname==='127.0.0.1'&&u.pathname.startsWith('/rest/v1/'))return books.handle(route);
        if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});return c};
    const login=async(page,u,pw)=>{await page.goto(base+'agza.html');await page.waitForSelector('#login:not(.hidden)');
      await page.fill('#loginUser',u);await page.fill('#loginPass',pw);await page.click('#loginForm button[type=submit]');await page.waitForSelector('#app:not(.hidden)')};
    const openScreen=async(page,name='مبيعات الجملة')=>{await page.evaluate(n=>{const it=[...document.querySelectorAll('.ag-item')].find(x=>x.textContent.trim().startsWith(n));
      it.closest('.ag-menu').querySelector('.ag-menu-btn').click();it.click()},name);await page.waitForSelector('.ws .sa-entry .aj-in');
      await page.waitForFunction(()=>document.querySelector('#wsPay').options.length>1)};
    const msgIs=(page,re)=>page.waitForFunction(r=>new RegExp(r).test(document.querySelector('#wsMsg').textContent),re.source);
    const val=(page,k)=>page.textContent('.ws [data-s="'+k+'"]');
    const type=async(page,step,text)=>{const s='.ws .aj-in[data-step="'+step+'"]';await page.waitForSelector(s);await page.fill(s,text);await page.keyboard.press('Enter')};
    const rows=page=>page.$$eval('.ws .sa-rows tr[data-i]',t=>t.map(r=>[...r.querySelectorAll('td')].map(d=>d.textContent.trim()).join('|')));
    const pickCust=async(page,name)=>{await page.waitForSelector('.sa-pop[data-name="cust"] tbody tr[data-k]');await page.click('.sa-pop[data-name="cust"] tr:has-text("'+name+'")');
      await msgIs(page,/العميل: /)};
    const fits=async(page,what)=>{const w=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);assert.ok(w<=1,'مفيش سكرول بالعرض في '+what+': '+w)};

    const ctx=await newCtx(),page=front(await ctx.newPage());page.on('pageerror',e=>errs.push(e.message));
    await login(page,'taher','test-pass-1');
    await page.evaluate(()=>{window.__printed=[];window.print=()=>window.__printed.push(document.querySelector('.ws-sheet').textContent+'|'+document.body.className)});

    // 1) الشاشة: كود الفاتورة اللي جاي والتاريخ والمخزن الأساسي، والصنف قبل العميل بيفتح اختيار عميل الجملة
    await openScreen(page);
    assert.equal(await page.textContent('.ag-win-bar b'),'مبيعات الجملة');
    assert.equal(await page.inputValue('#wsCode'),'5');
    assert.equal(await page.inputValue('#wsDate'),'2026-12-12');
    assert.equal(await page.inputValue('#wsLoc'),'1');
    assert.deepEqual(await page.$$eval('.ws thead th',t=>t.map(x=>x.textContent)),['م','الكود','اسم الصنف','الكمية','أجزاء','سعر الجمهور','خصم%','القيمة']);
    await type(page,'code','801');
    await msgIs(page,/يجب اختيار عميل أولا/);
    await pickCust(page,'عميل جملة أول');
    assert.deepEqual([await page.inputValue('#wsCust'),await page.inputValue('#wsPrice'),await page.inputValue('#wsPay'),await page.inputValue('#wsRep'),await page.isChecked('#wsTax')],
      ['عميل جملة أول','2','credit','1',true],'من كارت العميل');
    assert.match(await page.textContent('.ws [data-s="facts"]'),/عنوان أول · مدينة أولى · حد الائتمان 5000\.00 · المديونية 120\.00/);

    // 2) السطور: 801 بخصم الجملة 10٪، و802 علبة و5 شرايط بـ«خصم السطر» 5٪، والحساب زي الدفتر (286.50)
    await type(page,'code','801');await type(page,'qty','2');
    await type(page,'code','802');await type(page,'qty','1');await type(page,'parts','5');
    assert.deepEqual(await rows(page),['1|801|DEMO WS TAB|2|0|100.00|10|180.00','2|802|DEMO WS SYRUP|1|5|50.00|5|71.25']);
    assert.deepEqual(await Promise.all(['pub','sub','disc','chg','fixed','tax','total'].map(k=>val(page,k))),['275.00','251.25','5.03','2.46','3.00','34.82','286.50']);
    assert.equal(await val(page,'xdl'),'خصم اضافى 2%');assert.equal(await val(page,'tpl'),'ضريبة المبيعات 14%');

    // 3) «سعر الموزع»: الخصومات بتتحسب تاني (801 = 20٪)، والرجوع لسعر الجملة
    await page.selectOption('#wsPrice','3');await msgIs(page,/الخصومات اتحسبت على سعر الموزع/);
    assert.deepEqual(await rows(page),['1|801|DEMO WS TAB|2|0|100.00|20|160.00','2|802|DEMO WS SYRUP|1|5|50.00|5|71.25']);
    await page.selectOption('#wsPrice','2');await msgIs(page,/الخصومات اتحسبت على سعر الجملة/);

    // 4) F2 على 802: 150٪ مرفوضة، و8٪ بالإيد (علامة *)
    await page.click('.ws .sa-rows tr[data-i="1"]');await page.keyboard.press('F2');await page.waitForSelector('.sa-pop[data-name="disc"]');
    await page.fill('.sa-pop [data-disc]','150');await page.keyboard.press('Enter');await msgIs(page,/لا يمكن ادخال نسبة خصم اكبر من 100%/);
    await page.fill('.sa-pop [data-disc]','8');await page.keyboard.press('Enter');await msgIs(page,/خصم DEMO WS SYRUP: 8%/);
    assert.deepEqual(await rows(page),['1|801|DEMO WS TAB|2|0|100.00|10|180.00','2|802|DEMO WS SYRUP|1|5|50.00|8*|69.00']);
    assert.equal(await val(page,'total'),'283.96');
    const btm=await page.evaluate(()=>document.querySelector('.ws [data-act="save"]').getBoundingClientRect().bottom);
    // زراير الشريط اللي تحت في سطر واحد
    const tops=await page.evaluate(()=>[...new Set([...document.querySelectorAll('.ws .it-bottom .it-btn')].map((b)=>Math.round(b.getBoundingClientRect().top)))]);
    assert.ok(btm<=await page.evaluate(()=>innerHeight),'زرار الحفظ باين من غير سكرول: '+btm+' '+JSON.stringify(tops));
    assert.equal(tops.length,1,'زراير الشريط اللي تحت في سطر واحد: '+JSON.stringify(tops));
    if(shots)await page.screenshot({path:path.join(shots,'agza-wholesale-1366.png')});

    // 5) الحفظ: الدفتر حسب غير الشاشة أول مرة (الأسعار بتتحدّث)، والتانية بتتحفظ وتسأل عن الطباعة
    await page.keyboard.press('F10');await msgIs(page,/حساب الفاتورة اتغيّر[\s\S]*الأسعار اتحدّثت/);
    await page.keyboard.press('F10');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/هل تود طباعة الفاتورة؟/);
    assert.deepEqual(db.posts[0],{client_uuid:db.posts[0].client_uuid,customer_id:61,location_id:1,
      lines:[{item_id:801,packs:2,units:0},{item_id:802,packs:1,units:5,disc:8}],
      wholesale:{code:'5',date:'2026-12-12',pricing_type:2,pay_method:'credit',sales_rep_id:1,tax:true,total:283.96}});
    await page.keyboard.press('Enter');   // «نعم» أول اختيار
    await page.waitForFunction(()=>window.__printed.length===1);
    const printed=await page.evaluate(()=>window.__printed[0]);
    assert.doesNotMatch(printed,/أصل الفاتورة/,'نسخة واحدة من غير عنوان');
    for(const t of ['الصلاحية','05/28','فاتورة مبيعات رقم 5','اسم العميل','عميل جملة أول','تاريخ الفاتورة','اسم المندوب','مندوب أول','طريقة الدفع','آجل','اجمالى جمهور','ضريبة المبيعات','الأجمالى','283.96'])
      assert.ok(printed.includes(t),'الطباعة فيها '+t);
    assert.match(printed,/cd-printing/);
    await msgIs(page,/اتحفظت فاتورة الجملة 5 — 283\.96 على حساب العميل/);
    assert.equal(await page.$('.ws .sa-entry'),null,'الفاتورة المتحفظة مقفولة');
    assert.equal(await page.isDisabled('#wsPay'),true);
    // «عدد نسخ فاتورة الجملة»: كل نسخة بعنوانها (فارما فلاي WholeSalesPrinting)
    await page.evaluate(()=>{localStorage.setItem('agza.device.bigprint',JSON.stringify({copies:2}))});
    await page.click('.ws [data-act="print"]');await page.waitForFunction(()=>window.__printed.length===2);
    const two=await page.evaluate(()=>window.__printed.pop());
    assert.match(two,/أصل الفاتورة[\s\S]*صورة الفاتورة/);assert.doesNotMatch(two,/صورة للمخزن/);
    await page.evaluate(()=>{localStorage.removeItem('agza.device.bigprint')});

    // 6) «مبيعات» = فاتورة جديدة بالكود اللي بعده، و«بحث» بيفتح فاتورة 5 تاني
    await page.click('.ws [data-act="new"]');await page.waitForFunction(()=>document.querySelector('#wsCode').value==='6');
    assert.equal(await page.inputValue('#wsCust'),'');
    await page.click('.ws [data-act="find"]');await page.waitForSelector('.sa-pop[data-name="found"] tbody tr[data-k]');
    assert.match(await page.textContent('.sa-pop[data-name="found"] tbody'),/5[\s\S]*عميل جملة أول[\s\S]*283\.96/);
    await page.keyboard.press('Enter');await msgIs(page,/فاتورة 5 \(S-2026-000900\)/);
    assert.equal(await val(page,'total'),'283.96');assert.equal(await page.inputValue('#wsCode'),'5');

    // 7) «تعديل»: الفاتورة المتحفظة بتتفتح للكتابة، الخصم اللي كان بالإيد بيفضل، والحفظ بيروح wholesale_edit بنفس الكود
    await page.click('.ws [data-act="edit"]');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/تعديل فاتورة الجملة 5؟ القديمة هترجع كلها/);
    await page.click('.sa-pop[data-name="ask"] [data-yes]');
    await msgIs(page,/الخصم اللي كان بالإيد فضل/);
    assert.match(await page.textContent('.ws [data-s="facts"]'),/تعديل فاتورة 5 \(S-2026-000900\)/);
    assert.deepEqual(await rows(page),['1|801|DEMO WS TAB|2|0|100.00|10|180.00','2|802|DEMO WS SYRUP|1|5|50.00|8*|69.00']);
    await type(page,'code','801');await type(page,'qty','1');
    assert.equal(await val(page,'total'),'385.52');
    if(shots)await page.screenshot({path:path.join(shots,'agza-wholesale-edit-1366.png')});
    await page.keyboard.press('F10');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.deepEqual(db.edits[0],{sale_id:900,client_uuid:db.edits[0].client_uuid,customer_id:61,location_id:1,
      lines:[{item_id:801,packs:2,units:0},{item_id:802,packs:1,units:5,disc:8},{item_id:801,packs:1,units:0}],
      wholesale:{code:'5',date:'2026-12-12',pricing_type:2,pay_method:'credit',sales_rep_id:1,tax:true,total:385.52}});
    await page.click('.sa-pop[data-name="ask"] [data-no]');
    await msgIs(page,/اتعدّلت فاتورة الجملة 5 \(القديمة رجعت كلها SR-2026-000001\)/);
    assert.match(await page.textContent('.ws [data-s="facts"]'),/فاتورة 5 متحفظة \(S-2026-000901\) تعديل لـ S-2026-000900/);

    // 8) «عرض أسعار جملة»: نفس الشاشة، رقم العرض «جديد»، رصيد المخزون للصنف، الحفظ مابيحرّكش حاجة، والطباعة «عرض أسعار»
    await page.evaluate(()=>{window.print=()=>window.__printed.push(document.querySelector('.ws-sheet').textContent+'|'+document.body.className)});
    await openScreen(page,'عرض أسعار جملة');
    assert.equal(await page.textContent('.ag-win-bar b'),'عرض أسعار جملة');
    assert.equal(await page.inputValue('#wsCode'),'جديد');assert.equal(await page.getAttribute('#wsCode','readonly'),'');
    assert.match(await page.textContent('.ws .it-bottom'),/عرض جديد[\s\S]*طباعة العرض[\s\S]*تحويل الى فاتورة/);
    assert.doesNotMatch(await page.textContent('.ws .it-bottom'),/مرتجعات|تعديل/);
    await type(page,'code','801');await pickCust(page,'عميل جملة أول');
    await type(page,'code','801');await msgIs(page,/خصم سعر الجملة: 10% · رصيد المخزون 25/);await type(page,'qty','2');
    await type(page,'code','802');await msgIs(page,/رصيد المخزون 3 و7 شريط/);await type(page,'qty','1');await type(page,'parts','5');
    await page.click('.ws .sa-rows tr[data-i="1"]');await page.keyboard.press('F2');await page.waitForSelector('.sa-pop[data-name="disc"]');
    await page.fill('.sa-pop [data-disc]','8');await page.keyboard.press('Enter');await msgIs(page,/خصم DEMO WS SYRUP: 8%/);
    assert.equal(await val(page,'total'),'283.96');
    assert.match(await page.textContent('.ws .qt-final'),/قيمة العرض/);
    if(shots)await page.screenshot({path:path.join(shots,'agza-wsquote-1366.png')});
    await page.keyboard.press('F10');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.match(await page.textContent('.sa-pop[data-name="ask"]'),/هل تود طباعة عرض السعر؟/);
    assert.deepEqual(db.quotes[0],{id:null,client_uuid:db.quotes[0].client_uuid,customer_id:61,location_id:1,
      lines:[{item_id:801,packs:2,units:0},{item_id:802,packs:1,units:5,disc:8}],
      wholesale:{date:'2026-12-12',pricing_type:2,pay_method:'credit',sales_rep_id:1,tax:true}});
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>window.__printed.length===2);
    const qprinted=await page.evaluate(()=>window.__printed[1]);
    for(const x of ['عرض أسعار رقم QT-2026-000031','تاريخ العرض','قيمة العرض','عميل جملة أول','283.96'])assert.ok(qprinted.includes(x),'طباعة العرض فيها '+x);
    assert.ok(!qprinted.includes('فاتورة مبيعات'),'العرض مش فاتورة');
    await msgIs(page,/اتحفظ عرض الأسعار QT-2026-000031 — 283\.96$/);
    assert.match(await page.textContent('.ws [data-s="facts"]'),/عرض أسعار QT-2026-000031 متحفظ/);
    assert.equal(await page.inputValue('#wsCode'),'QT-2026-000031');
    assert.ok(await page.$('.ws .sa-entry'),'العرض المتحفظ بيتعدّل');

    // 9) «تحويل الى فاتورة»: «مبيعات الجملة» بنفس العميل والسطور (الخصم اللي بالإيد بيفضل)، والحفظ بيعلّم على العرض
    await page.click('.ws [data-act="convert"]');
    await page.waitForFunction(()=>document.querySelector('.ag-win-bar b').textContent==='مبيعات الجملة');
    await msgIs(page,/فاتورة جملة من عرض الأسعار QT-2026-000031: راجع واحفظ/);
    assert.match(await page.textContent('.ws [data-s="facts"]'),/من عرض الأسعار QT-2026-000031/);
    assert.equal(await page.inputValue('#wsCode'),'6');assert.equal(await page.inputValue('#wsCust'),'عميل جملة أول');
    assert.deepEqual(await rows(page),['1|801|DEMO WS TAB|2|0|100.00|10|180.00','2|802|DEMO WS SYRUP|1|5|50.00|8*|69.00']);
    assert.equal(await val(page,'total'),'283.96');
    await page.keyboard.press('F10');await page.waitForSelector('.sa-pop[data-name="ask"]');
    assert.deepEqual(db.posts[1].lines,[{item_id:801,packs:2,units:0},{item_id:802,packs:1,units:5,disc:8}]);
    assert.equal(db.posts[1].wholesale.code,'6');
    await page.click('.sa-pop[data-name="ask"] [data-no]');
    await msgIs(page,/اتحفظت فاتورة الجملة 6 من عرض الأسعار QT-2026-000031/);
    assert.deepEqual(db.dones,[{p_quote:31,p_sale:900}]);

    // 10) العرض بعد ما اتحوّل: البحث بيقول الفاتورة، ومايتعدّلش ولا يتحوّل تاني
    await openScreen(page,'عرض أسعار جملة').catch(()=>{});
    await page.waitForFunction(()=>document.querySelector('.ag-win-bar b').textContent==='عرض أسعار جملة');
    await page.click('.ws [data-act="find"]');await page.waitForSelector('.sa-pop[data-name="found"] tbody tr[data-k]');
    assert.equal(db.qlists[0].kind,'wholesale');
    assert.match(await page.textContent('.sa-pop[data-name="found"] tbody'),/QT-2026-000031[\s\S]*عميل جملة أول[\s\S]*283\.96[\s\S]*6/);
    await page.keyboard.press('Enter');await msgIs(page,/عرض الأسعار QT-2026-000031: اتحوّل لفاتورة جملة 6/);
    assert.equal(await page.$('.ws .sa-entry'),null,'العرض اللي اتحوّل مقفول');
    await page.click('.ws [data-act="convert"]');await msgIs(page,/اتحوّل قبل كده لفاتورة جملة 6/);
    await ctx.close();

    // 7) الصيدلي على الموبايل (412): نوع التسعير مقفول، ومن غير «يمكنه اجراء خصم» مفيش F2
    const ctx3=await newCtx(412,860),p3=front(await ctx3.newPage());p3.on('pageerror',e=>errs.push(e.message));
    await login(p3,'saydaly','test-pass-2');
    await openScreen(p3);
    await type(p3,'code','801');await pickCust(p3,'عميل جملة أول');
    assert.equal(await p3.isDisabled('#wsPrice'),true,'نوع التسعير للمالك والمدير');
    await type(p3,'code','801');await type(p3,'qty','1');
    await p3.click('.ws .sa-rows tr[data-i="0"]');await p3.keyboard.press('F2');await msgIs(p3,/غير مصرح لك بعمل خصم/);
    await fits(p3,'مبيعات الجملة');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-wholesale-412.png'),fullPage:true});
    await openScreen(p3,'عرض أسعار جملة').catch(()=>{});await p3.waitForFunction(()=>document.querySelector('.ag-win-bar b').textContent==='عرض أسعار جملة');
    await fits(p3,'عرض أسعار جملة');
    if(shots)await p3.screenshot({path:path.join(shots,'agza-wsquote-412.png'),fullPage:true});
    await ctx3.close();

    assert.deepEqual(errs,[],'مفيش أخطاء في الصفحة');
    console.log('PASS: agza.html wholesale invoice: next code, wholesale customers only, pricing / pay method / rep / tax from the card, wholesale / distributor / line discounts, re-price on pricing change, F2 hand discount, totals like the books, stale total refreshed, save + print like PharmaFly, new + find, edit (same code, hand discounts kept), wholesale quotation (stock shown, save + print, convert to invoice, marked and locked), pharmacist locked at 412');
  }catch(e){if(books)console.error('missing fake routes:',books.db.miss.join(', '));throw e}
  finally{await browser.close();srv.close()}
})().catch(e=>{console.error(e);process.exit(1)});
